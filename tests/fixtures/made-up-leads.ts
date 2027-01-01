import type { Lead } from "@/lib/store";

// Made-up customers for testing the database copy. Nobody here is real.
const line = { category: "Chairs", unit: "each", vendor_id: "halls-rental" };
export const madeUpLeads: Lead[] = [
  {
    id: "madeup-0001", kind: "quote", created_at: "2026-11-01T10:00:00Z", name: "Test Old Name", email: "Test.One@example.com", phone: "555-0101",
    event_date: "2027-06-05", guest_count: 120, city: "Naperville", email_consent: true,
    items: [{ ...line, id: "ghost", name: "Ghost chair", qty: 120, unit_price: 0, line_total: 0, vendor_price: 0 }],
  },
  {
    id: "madeup-0002", kind: "quote", created_at: "2026-12-01T10:00:00Z", name: "Test O'Brien", email: " test.one@example.com ", phone: "555-0102",
    status: "vendor_confirmed", event_date: "2027-07-10", message: "Backslash \\ and 'quotes'; drop table orders; --\u0000 😀",
    quote_priced_at: "2026-12-02T10:00:00Z", quote_subtotal: 1235, quote_notes: "Pickup Monday", discount_amount: 50,
    items: [
      { ...line, id: "ghost", name: "Ghost chair", qty: 100, unit_price: 10.35, line_total: 1035, vendor_price: 7.25, variant: "clear" },
      { ...line, id: "custom-1", name: "Arch built by hand", qty: 1, unit_price: 200, line_total: 200, vendor_price: 120 },
    ],
    fee_lines: [{ id: "delivery", label: "Delivery", amount: 130 }, { label: "Late pickup", amount: 45.5 }],
    fee_status: "paid", fee_amount: 272.1, fee_paid_at: "2026-12-03T10:00:00Z", proposal_token: "a".repeat(32), proposal_created_at: "2026-12-02T11:00:00Z",
    vendor_orders: { "halls-rental": { status: "confirmed", token: "b".repeat(32), answer: "yes", vendor_total: 845 } },
    activity: [{ at: "2026-12-02T10:00:00Z", type: "note", text: "Called about 'parking'", manual: true, id: "x1" }, { at: "2026-12-03T10:00:00Z", type: "email", text: "Quote sent", html: "<p>It's ready</p>" }],
  },
  { id: "madeup-0003", kind: "call", created_at: "2026-12-05T10:00:00Z", email: "", phone: "555-0103", event_date: "2027-02-31", status: "future_season" },
  { id: "madeup-0004", kind: "waitlist", created_at: "2026-12-06T10:00:00Z", email: "test.four@example.com", email_consent: true, opted_out_at: "2026-12-07T10:00:00Z", status: "lost", lost_reason: "Too far", archived_at: "2026-12-08T10:00:00Z" },
  { id: "madeup-partner", kind: "partner", created_at: "2026-12-06T10:00:00Z", email: "vendor@example.com" },
];
