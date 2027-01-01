import { describe, expect, it } from "vitest";
import { buildCopy, expectedCheck, toSql, type CopySource } from "@/lib/db-copy";
import { madeUpLeads } from "./fixtures/made-up-leads";

const source: CopySource = {
  leads: madeUpLeads,
  vendors: [{ id: "halls-rental", name: "Vendor A", phone: "555-0100", distanceFromChicagoMi: 20, categories: ["chairs"] }],
  items: [
    { id: "ghost", name: "Ghost chair", categoryId: "chairs", unit: "each", vendorId: "halls-rental", vendorPrice: 0 },
    { id: "crossback", name: "Cross-back chair", categoryId: "chairs", unit: "each", vendorId: "nobody", vendorPrice: 0, hidden: true },
  ],
};
const { rows, problems } = buildCopy(source);
const order = (id: string) => rows.orders.find((o) => o.legacy_lead_id === id)!;
const itemsOf = (id: string) => rows.order_items.filter((i) => i.order_id === order(id).order_id);

describe("copying saved customers into the database", () => {
  it("makes one customer from two requests with the same email, and keeps both orders", () => {
    expect(order("madeup-0001").customer_id).toBe(order("madeup-0002").customer_id);
    expect(rows.customers.find((c) => c.customer_id === order("madeup-0001").customer_id)).toMatchObject({ full_name: "Test O'Brien", phone: "555-0102" });
  });
  it("copies every customer request once and leaves rental companies out", () => {
    const expected = expectedCheck(source);
    expect(rows.orders).toHaveLength(expected.orders);
    expect(rows.customers).toHaveLength(expected.customers);
    expect(problems).toContainEqual({ leadId: "madeup-partner", problem: "not copied: this is a rental company, not a customer" });
  });
  it("locks items only on a paid order and keeps the exact prices", () => {
    expect(itemsOf("madeup-0002")[0]).toMatchObject({ is_locked: true, locked_customer_price: 10.35, locked_vendor_cost: 7.25 });
    expect(itemsOf("madeup-0001")[0]).toMatchObject({ is_locked: false, vendor_id: null, quoted_customer_price: null });
  });
  it("leaves prices blank on a request that never had a quote, and keeps the original record", () => {
    const line = { id: "ghost", name: "Ghost chair", category: "Chairs", unit: "each", vendor_id: "halls-rental", qty: 10, unit_price: 5, line_total: 50, vendor_price: 4 };
    const estimate = { id: "estimate", kind: "quote" as const, created_at: "2026-12-01T10:00:00Z", email: "a@example.com", quote_subtotal: 50, items: [line] };
    const withLead = (lead: object) => {
      const s = { ...source, leads: [{ ...estimate, ...lead }] as CopySource["leads"] };
      return { copy: buildCopy(s), expected: expectedCheck(s) };
    };
    const blank = withLead({});
    expect(blank.copy.rows.order_items).toEqual([expect.objectContaining({ qty: 10, quoted_customer_price: null, quoted_vendor_cost: null })]);
    expect(blank.copy.rows.orders[0].legacy_lead).toMatchObject({ quote_subtotal: 50 });
    expect(blank.expected).toMatchObject({ order_items: 1, customer_total: "0.00", vendor_total: "0.00" });
    for (const quote of [{ proposal_token: "a".repeat(32) }, { quote_priced_at: "2026-12-02T10:00:00Z" }]) {
      const kept = withLead(quote);
      expect(kept.copy.rows.order_items[0]).toMatchObject({ quoted_customer_price: 5, quoted_vendor_cost: 4 });
      expect(kept.expected).toMatchObject({ customer_total: "50.00", vendor_total: "40.00" });
    }
  });
  it("doesn't carry over an unpaid deposit on a lost request", () => {
    const payments = (lead: object) => {
      const s = { ...source, leads: [{ id: "x", kind: "quote", created_at: "2026-12-01T10:00:00Z", proposal_token: "a".repeat(32), fee_amount: 100, ...lead }] as CopySource["leads"] };
      return [buildCopy(s).rows.order_payments.map((p) => p.status), expectedCheck(s).payments];
    };
    expect(payments({ status: "lost", fee_status: "unpaid" })).toEqual([[], "0.00"]);
    expect(payments({ status: "quote_sent", fee_status: "unpaid" })).toEqual([["pending"], "100.00"]);
    expect(payments({ status: "lost", fee_status: "refunded" })).toEqual([["refunded"], "100.00"]);
  });
  it("copies no vendors, offers or vendor links when given none, and keeps hidden products hidden", () => {
    const { rows: r } = buildCopy({ ...source, vendors: [] });
    expect([r.vendors, r.vendor_contacts, r.vendor_offers, r.order_vendor_confirmations]).toEqual([[], [], [], []]);
    expect(r.order_items.every((i) => i.vendor_id === null && i.is_locked === false)).toBe(true);
    expect(r.products.map((p) => p.status)).toEqual(["active", "hidden"]);
  });
  it("keeps the name of an item added by hand", () => {
    expect(itemsOf("madeup-0002")[1]).toMatchObject({ product_id: null, custom_item_name: "Arch built by hand" });
  });
  it("leaves a bad date empty and says so", () => {
    expect(order("madeup-0003").event_date).toBeNull();
    expect(problems.some((p) => p.leadId === "madeup-0003" && p.problem.includes("event date"))).toBe(true);
  });
  it("never puts a price on a vendor that hasn't given one", () => {
    expect(rows.vendor_offers).toEqual([expect.objectContaining({ our_cost: null })]);
  });
  it("gives the same rows every time and escapes quotes", () => {
    expect(toSql(buildCopy(source).rows)).toEqual(toSql(rows));
    expect(toSql(rows).join("\n")).toContain("'Test O''Brien'");
  });
});
