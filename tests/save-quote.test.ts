import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Lead, LeadPatch } from "@/lib/store";

// Saving the quote page: requests arrive with no prices, so fees, tax and the discount wait for them.
let lead: Lead;
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("@/lib/admin-auth", () => ({ checkAdmin: () => "ok" }));
vi.mock("@/lib/notify", () => ({}));
vi.mock("@/lib/store", () => ({
  getLead: async () => lead,
  updateLead: async (_id: string, patch: LeadPatch) => {
    lead = { ...lead, ...patch } as Lead;
  },
}));

const { saveQuote } = await import("@/app/admin/leads/[id]/quote/actions");
const line = (id: string, qty: number) => ({ id, name: id, category: "Chairs", unit: "each", qty, unit_price: 0, line_total: 0, vendor_id: "arlington-rental", vendor_price: 0 });
const save = (fields: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries({ id: "x", qty_0: "100", qty_1: "10", ...fields })) f.set(k, v);
  return saveQuote(f);
};

beforeEach(() => {
  lead = { id: "x", created_at: "2027-01-01T00:00:00Z", kind: "quote", email: "a@example.com", items: [line("chair", 100), line("table", 10)], quote_subtotal: 0, quote_cost: 0 } as Lead;
});

describe("saveQuote", () => {
  it("keeps the quote unsendable and leaves fees alone while a price is missing", async () => {
    await save({ price_0: "12", vendor_price_0: "8", price_1: "", vendor_price_1: "" });
    expect(lead.quote_subtotal).toBe(1200);
    expect(lead.quote_priced_at).toBeUndefined();
    expect(lead.fee_lines).toBeUndefined();
    expect(lead.discount_amount).toBeUndefined();
  });

  it("fills in fees, tax and the first-booking discount once every item has a price", async () => {
    await save({ price_0: "12", price_1: "" });
    await save({ price_0: "12", price_1: "20" });
    expect(lead.quote_subtotal).toBe(1400);
    expect(lead.quote_priced_at).toBeTruthy();
    expect(lead.fee_lines?.find((f) => f.id === "tax")?.amount).toBe(143.5);
    expect(lead.fee_lines?.some((f) => f.id === "delivery")).toBe(true);
    expect(lead.discount_amount).toBe(50);
  });

  it("keeps fees already on a saved quote", async () => {
    lead = { ...lead, fee_lines: [{ id: "delivery", label: "Delivery fee", amount: 90 }], quote_priced_at: "2027-01-01" };
    await save({ price_0: "12", price_1: "20", fee_count: "1", fee_label_0: "Delivery fee", fee_amount_0: "90", discount_amount: "0" });
    expect(lead.fee_lines).toMatchObject([{ id: "delivery", amount: 90 }]);
    expect(lead.discount_amount).toBe(0);
  });
});
