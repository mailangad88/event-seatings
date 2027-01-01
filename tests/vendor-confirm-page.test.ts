import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Lead, LeadPatch } from "@/lib/store";

// The private link a vendor gets for its part of an order, on an order split between two vendors.
let lead: Lead;
vi.mock("server-only", () => ({}));
vi.mock("@/lib/notify", () => ({ sendEmail: async () => true }));
vi.mock("@/lib/alerts", () => ({ sendAlert: async () => true }));
vi.mock("@/lib/store", () => ({
  findLeadIdByVendorToken: async (token: string) => (Object.values(lead.vendor_orders ?? {}).some((o) => o?.token === token) ? lead.id : undefined),
  getLead: async () => lead,
  updateLead: async (_id: string, patch: LeadPatch) => {
    lead = { ...lead, ...patch } as Lead;
  },
}));

const { ensurePartLink, getPartByToken, recordPartAnswer } = await import("@/lib/vendor-confirm");
const { default: Page } = await import("@/app/vendor/confirm/[token]/page");
const line = (id: string, vendor_id: string, vendor_price: number) => ({ id, name: `Item ${id}`, category: "Chairs", unit: "each", qty: 10, unit_price: 77.77, line_total: 777.7, vendor_id, vendor_price });
const show = async (token: string) =>
  renderToStaticMarkup(await Page({ params: Promise.resolve({ token }), searchParams: Promise.resolve({}) }));

beforeEach(() => {
  lead = { id: "x", created_at: "2027-01-01T00:00:00Z", kind: "quote", email: "a@example.com", name: "Test Person", items: [line("mine", "arlington-rental", 3), line("theirs", "halls-rental", 41.5)], quote_subtotal: 1555.4, quote_cost: 445 } as Lead;
});

describe("vendor confirmation link", () => {
  it("gives each vendor its own random 128-bit token", async () => {
    const a = (await ensurePartLink(lead, "arlington-rental"))!.token!;
    const b = (await ensurePartLink(lead, "halls-rental"))!.token!;
    expect(a).toMatch(/^[a-f0-9]{32}$/);
    expect(b).toMatch(/^[a-f0-9]{32}$/);
    expect(a).not.toBe(b);
  });

  it("shows a vendor only its own items and cost, never the other vendor or what the customer pays", async () => {
    const a = (await ensurePartLink(lead, "arlington-rental"))!.token!;
    const b = (await ensurePartLink(lead, "halls-rental"))!.token!;
    // The page's own random token can contain any digits, so leave it out of the search.
    const html = (await show(a)).replaceAll(a, "");
    expect(html).toContain("Item mine");
    expect(html).toContain("$30.00");
    for (const secret of ["Item theirs", "Hall", "halls-rental", "415", "445", "77.77", "777", "1,555", b]) expect(html).not.toContain(secret);
  });

  it("saves an answer for that vendor only", async () => {
    const a = (await ensurePartLink(lead, "arlington-rental"))!.token!;
    await ensurePartLink(lead, "halls-rental");
    expect(await recordPartAnswer(a, { answer: "yes", delivery_window: "8 to 10am", pickup_window: "11pm", vendor_total: 50 })).toBe(true);
    expect(lead.vendor_orders?.["arlington-rental"]?.answer).toBe("yes");
    expect(lead.vendor_orders?.["halls-rental"]?.answer).toBeUndefined();
    expect(await recordPartAnswer(a, { answer: "no", reason: "again" })).toBe(false);
  });

  it("finds nothing for a wrong token", async () => {
    await ensurePartLink(lead, "arlington-rental");
    expect(await getPartByToken("0".repeat(32))).toBeUndefined();
    expect(await getPartByToken("x")).toBeUndefined();
  });
});
