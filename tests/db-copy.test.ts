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
