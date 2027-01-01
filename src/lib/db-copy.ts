import { createHash } from "node:crypto";
import type { QuoteLine, Vendor as BaseVendor } from "./catalog-types";
import type { Lead } from "./store";

// Turns what we keep today (customers in Vercel Blob, products and vendors in the code plus admin's
// edits) into rows for the Neon tables in migrations/0001_initial_schema.sql. It only builds rows and
// SQL text: it doesn't read Blob or connect to a database. Ids are worked out from the old id, so running
// the copy twice gives the same rows and never a duplicate.

export type Row = Record<string, unknown>;
/** Tables in the order they have to be filled. */
export const COPY_TABLES = [
  "vendors", "vendor_contacts", "products", "vendor_offers", "customers", "orders",
  "order_items", "order_fee_lines", "order_activity", "order_vendor_confirmations", "order_payments",
] as const;
export type CopyTable = (typeof COPY_TABLES)[number];
/**
 * Whether a request ever had a real quote. Angad, Jan 1: prices on the other requests are old automatic estimates,
 * so they're left blank in the database. The untouched original stays in orders.legacy_lead.
 */
const hasQuote = (l: Lead) => Boolean(l.proposal_token || l.quote_priced_at || l.fee_status === "paid");

/** An unpaid deposit on a lost request: the customer never took the quote, so there is nothing to collect. */
const owesNothing = (l: Lead) => l.status === "lost" && l.fee_status === "unpaid";

/** Something the copy changed, left out or couldn't match, for a person to look at. Uses ids, never names. */
export type CopyProblem = { leadId?: string; problem: string };

export type CopyVendor = BaseVendor & { address?: string; distanceFromChicagoMi?: number; categories?: string[]; hiddenFromSite?: boolean };
export type CopyItem = {
  id: string; name: string; categoryId: string; description?: string; specs?: string; unit: string;
  image?: string; imageAlt?: string; minQty?: number; perGuest?: number; chairSlug?: string;
  hidden?: boolean; imageType?: string; visualRisk?: string; vendorId: string; vendorPrice: number; vendorPhotoUrls?: string[];
};
/** Pass no vendors for the real copy: Angad adds each one in admin once a deal is signed (Jan 1). */
export type CopySource = { leads: Lead[]; items: CopyItem[]; vendors: CopyVendor[]; resolveItemId?: (id: string) => string };

const uuid = (key: string) => {
  const h = createHash("sha256").update(`beyond-chiavari:${key}`).digest("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-5${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
};
const text = (s: unknown) => (typeof s === "string" && s.trim() ? s.trim() : null);
const cents = (n: number) => Math.round(n * 100) / 100;
const money = (n: unknown) => (typeof n === "number" && Number.isFinite(n) ? cents(n) : null);
const price = (n: unknown) => (typeof n === "number" && n > 0 ? cents(n) : null); // 0 means "no price yet"
const when = (s: unknown) => (typeof s === "string" && !Number.isNaN(Date.parse(s)) ? new Date(s).toISOString() : null);
const day = (s: unknown) => {
  if (typeof s !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(s) ? s : null;
};

const STATUS: Record<string, string> = {
  new: "new_request", contacted: "contacted", consult_booked: "checking_vendors", quote_sent: "quote_sent",
  follow_up: "follow_up", vendor_confirmed: "booked", booked: "booked", completed: "completed",
  future_season: "contacted", lost: "lost",
};
const ACTIVITY = ["note", "status", "call", "email", "text", "vendor", "follow_up"];
const CONFIRMATION = ["not_sent", "sent", "confirmed", "scheduled", "delivered", "picked_up", "cancelled"];
const PAYMENT: Record<string, string> = { paid: "paid", refunded: "refunded", unpaid: "pending" };
const FEE_KEYS = ["delivery", "setup", "teardown", "waiver", "tax"];

export function buildCopy({ leads, items, vendors, resolveItemId = (id) => id }: CopySource) {
  const rows = Object.fromEntries(COPY_TABLES.map((t) => [t, [] as Row[]])) as Record<CopyTable, Row[]>;
  const problems: CopyProblem[] = [];
  const vendorIds = new Set(vendors.map((v) => v.id));
  const itemById = new Map(items.map((i) => [i.id, i]));

  for (const v of vendors) {
    const vendor_id = uuid(`vendor:${v.id}`);
    rows.vendors.push({
      vendor_id, slug: v.id, name: v.name, website: text(v.website), address: text(v.address) ?? text(v.city),
      service_area: v.serviceArea?.join(", ") ?? null, distance_from_chicago_mi: v.distanceFromChicagoMi ?? null,
      categories: v.categories ?? null, hidden_from_site: v.hiddenFromSite ?? false, notes: text(v.notes),
    });
    if (text(v.phone) || text(v.email))
      rows.vendor_contacts.push({
        vendor_contact_id: uuid(`contact:${v.id}`), vendor_id, name: "Main office",
        email: text(v.email), phone: text(v.phone), is_primary: true,
      });
  }

  for (const i of items) {
    const product_id = uuid(`product:${i.id}`);
    rows.products.push({
      product_id, slug: i.id, name: i.name, category: i.categoryId, description: text(i.description),
      specs: { text: text(i.specs), minQty: i.minQty, perGuest: i.perGuest, chairSlug: i.chairSlug },
      unit: i.unit, images: i.image ? [{ url: i.image, alt: i.imageAlt }] : [], status: i.hidden ? "hidden" : "active",
      image_type: i.imageType ?? null, visual_risk: i.visualRisk ?? null,
    });
    // Who carries it. The price stays empty unless admin typed in one the vendor gave us.
    if (vendorIds.has(i.vendorId))
      rows.vendor_offers.push({
        offer_id: uuid(`offer:${i.id}:${i.vendorId}`), product_id, vendor_id: uuid(`vendor:${i.vendorId}`),
        our_cost: price(i.vendorPrice), vendor_photo_urls: i.vendorPhotoUrls?.length ? i.vendorPhotoUrls : null,
      });
    else if (i.vendorPrice > 0) problems.push({ problem: `product ${i.id}: has a vendor price but no known vendor` });
  }

  const customers = new Map<string, Row>();
  // Oldest first, so the newest request has the last word on a repeat customer's name and phone.
  for (const l of [...leads].sort((a, b) => (a.created_at < b.created_at ? -1 : a.created_at > b.created_at ? 1 : 0))) {
    const flag = (problem: string) => problems.push({ leadId: l.id, problem });
    if (l.kind === "partner") {
      flag("not copied: this is a rental company, not a customer");
      continue;
    }
    const created_at = when(l.created_at);
    if (!created_at) flag("no usable created date");
    const email = text(l.email);
    const key = email ? `email:${email.toLowerCase()}` : `lead:${l.id}`;
    let c = customers.get(key);
    if (!c) {
      c = { customer_id: uuid(`customer:${key}`), full_name: null, email, phone: null, email_marketing_opt_in: false, sms_opt_in: false, email_opted_out_at: null, ...(created_at && { created_at }) };
      customers.set(key, c);
      rows.customers.push(c);
    }
    c.full_name = text(l.name) ?? c.full_name;
    c.phone = text(l.phone) ?? c.phone;
    c.email_opted_out_at ??= when(l.opted_out_at);
    c.email_marketing_opt_in = (c.email_marketing_opt_in || l.email_consent === true) && !c.email_opted_out_at;
    c.sms_opt_in = c.sms_opt_in || l.sms_consent === true;
    if (!c.full_name && !c.email && !c.phone) {
      c.full_name = "No name given";
      flag("no name, email or phone");
    }

    const order_id = uuid(`order:${l.id}`);
    const status = STATUS[l.status ?? "new"];
    if (!status) flag(`unknown status "${l.status}", copied as a new request`);
    if (l.event_date && !day(l.event_date)) flag("event date isn't a real date, left empty");
    if (l.follow_up_at && !day(l.follow_up_at)) flag("follow-up date isn't a real date, left empty");
    const guests = typeof l.guest_count === "number" && Number.isFinite(l.guest_count) ? Math.round(l.guest_count) : null;
    rows.orders.push({
      order_id, customer_id: c.customer_id, status: status ?? "new_request", event_date: day(l.event_date),
      occasion: text(l.event_type), guest_count: guests, venue_name: text(l.venue), venue_city: text(l.city),
      customer_message: text(l.message), discount_amount: money(l.discount_amount),
      terms_accepted_at: when(l.terms_accepted_at), terms_version: text(l.terms_version), internal_notes: text(l.admin_notes),
      proposal_token: text(l.proposal_token), proposal_created_at: when(l.proposal_created_at), quote_notes: text(l.quote_notes),
      priced_at: when(l.quote_priced_at), follow_up_on: day(l.follow_up_at), lost_reason: text(l.lost_reason),
      archived_at: when(l.archived_at), legacy_lead_id: l.id, legacy_lead: l,
      ...(created_at && { created_at, updated_at: when(l.updated_at) ?? created_at }),
    });

    const paid = l.fee_status === "paid";
    const quoted = hasQuote(l);
    (l.items ?? []).forEach((line: QuoteLine, n) => {
      const item = itemById.get(line.id) ?? itemById.get(resolveItemId(line.id));
      const cost = quoted ? price(line.vendor_price) : null;
      const customerPrice = quoted ? price(line.unit_price) : null;
      // A vendor only counts as chosen once someone priced the quote, it was paid, or the vendor was asked.
      const chosen = vendorIds.has(line.vendor_id) && Boolean(l.quote_priced_at || paid || l.vendor_orders?.[line.vendor_id]);
      const locked = paid && chosen && cost !== null && customerPrice !== null;
      if (paid && !locked) flag(`item ${n + 1}: paid, but its vendor or price is missing, so it isn't locked`);
      if (quoted && typeof line.line_total === "number" && cents(line.qty * (line.unit_price || 0)) !== cents(line.line_total))
        flag(`item ${n + 1}: saved total doesn't equal quantity times price`);
      rows.order_items.push({
        order_item_id: uuid(`item:${l.id}:${n}`), order_id, product_id: item ? uuid(`product:${item.id}`) : null,
        // Keep the name the customer saw whenever it isn't the product's name today.
        custom_item_name: item && item.name === line.name ? null : (text(line.name) ?? line.id),
        variant: text(line.variant), unit: text(line.unit), vendor_photo_url: text(line.photo_url),
        vendor_id: chosen ? uuid(`vendor:${line.vendor_id}`) : null,
        quoted_vendor_cost: cost, quoted_customer_price: customerPrice, is_locked: locked,
        locked_vendor_cost: locked ? cost : null, locked_customer_price: locked ? customerPrice : null,
        qty: line.qty, ...(created_at && { created_at }),
      });
    });
    const sum = cents((l.items ?? []).reduce((s, i) => s + cents(i.qty * (i.unit_price || 0)), 0));
    if (quoted && typeof l.quote_subtotal === "number" && cents(l.quote_subtotal) !== sum) flag("saved quote subtotal doesn't equal its items");

    (l.fee_lines ?? []).forEach((f, n) =>
      rows.order_fee_lines.push({
        order_fee_line_id: uuid(`fee:${l.id}:${n}`), order_id, line_key: f.id && FEE_KEYS.includes(f.id) ? f.id : null,
        label: f.label, amount: cents(f.amount), note: text(f.note), sort_order: n,
      }));

    (l.activity ?? []).forEach((a, n) => {
      const known = ACTIVITY.includes(a.type);
      if (!known) flag(`timeline entry ${n + 1}: unknown type "${a.type}", copied as a note`);
      const occurred_at = when(a.at) ?? created_at;
      rows.order_activity.push({
        order_activity_id: uuid(`activity:${l.id}:${n}`), order_id, activity_type: known ? a.type : "note",
        body: a.text ?? "", body_html: text(a.html), is_manual: a.manual === true, ...(occurred_at && { occurred_at }),
      });
    });

    for (const [vendorId, o] of Object.entries(l.vendor_orders ?? {})) {
      if (!vendorIds.has(vendorId)) {
        flag(`confirmation for unknown vendor ${vendorId} not copied`);
        continue;
      }
      const token = text(o.token);
      if (token && token.length < 32) flag(`${vendorId}: confirmation link is too short to keep, needs a new one`);
      rows.order_vendor_confirmations.push({
        order_vendor_confirmation_id: uuid(`confirmation:${l.id}:${vendorId}`), order_id, vendor_id: uuid(`vendor:${vendorId}`),
        token: token && token.length >= 32 ? token : null, status: CONFIRMATION.includes(o.status) ? o.status : "not_sent",
        sent_at: when(o.sent_at), opened_at: when(o.opened_at), answered_at: when(o.answered_at), answer: o.answer ?? null,
        decline_reason: text(o.decline_reason), delivery_date: day(o.delivery_date), delivery_window: text(o.delivery_window),
        pickup_date: day(o.pickup_date), pickup_window: text(o.pickup_window), vendor_total: money(o.vendor_total),
        note: text(o.note), paid_at: when(o.paid_at),
      });
    }

    // A lost request owes nothing, so its unpaid deposit isn't carried over.
    if (l.fee_status && typeof l.fee_amount === "number" && !owesNothing(l))
      rows.order_payments.push({
        order_payment_id: uuid(`payment:${l.id}`), order_id, stage: "deposit", amount: cents(l.fee_amount),
        status: PAYMENT[l.fee_status] ?? "pending", paid_at: when(l.fee_paid_at), reference_note: text(l.stripe_session_id),
      });
    else if (paid || l.fee_status === "refunded") flag(`marked ${l.fee_status} with no amount, so no payment was copied`);
  }
  return { rows, problems };
}

function literal(v: unknown, column: string): string {
  if (v === null || v === undefined) return "null";
  if (typeof v === "number" || typeof v === "boolean") return String(v);
  // Postgres can't store a zero character. With standard_conforming_strings on, only ' needs escaping.
  const quote = (s: string) => `'${s.replaceAll("\u0000", "").replaceAll("'", "''")}'`;
  if (typeof v === "string") return quote(v);
  if (column === "categories") return `array[${(v as string[]).map(quote).join(",")}]::text[]`;
  // In JSON a zero character is written \u0000, which jsonb refuses.
  return `${quote(JSON.stringify(v, (_, x) => (typeof x === "string" ? x.replaceAll("\u0000", "") : x)))}::jsonb`;
}

/** INSERT statements, `size` rows each. Rows that are already there are left alone. */
export function toSql(rows: Record<CopyTable, Row[]>, size = 200): string[] {
  const out: string[] = [];
  for (const table of COPY_TABLES) {
    const columns = [...new Set(rows[table].flatMap((r) => Object.keys(r)))];
    for (let i = 0; i < rows[table].length; i += size) {
      const values = rows[table].slice(i, i + size).map((r) => `(${columns.map((c) => (c in r ? literal(r[c], c) : "default")).join(",")})`);
      out.push(`insert into ${table} (${columns.join(",")}) values\n${values.join(",\n")}\non conflict do nothing;`);
    }
  }
  return out;
}

/** One row of counts and totals to read back from the database after the copy. */
export const CHECK_SQL = `select
${COPY_TABLES.map((t) => `  (select count(*)::int from ${t}) as ${t}`).join(",\n")},
  (select count(*)::int from products where status = 'active') as active_products,
  (select count(distinct legacy_lead_id)::int from orders) as lead_ids,
  (select count(*)::int from orders where proposal_token is not null) as quote_links,
  (select coalesce(json_object_agg(status, n order by status), '{}') from (select status, count(*)::int n from orders group by 1) s) as by_status,
  (select coalesce(sum(round(qty * quoted_customer_price, 2)), 0)::text from order_items) as customer_total,
  (select coalesce(sum(round(qty * quoted_vendor_cost, 2)), 0)::text from order_items) as vendor_total,
  (select coalesce(sum(amount), 0)::text from order_fee_lines) as fees,
  (select coalesce(sum(amount), 0)::text from order_payments) as payments;`;

/** What CHECK_SQL should return, worked out from the original records and not from the copied rows. */
export function expectedCheck({ leads, items, vendors }: CopySource) {
  const kept = leads.filter((l) => l.kind !== "partner");
  const quoted = kept.filter(hasQuote);
  const total = (f: (l: Lead) => number, from = kept) => cents(from.reduce((s, l) => s + f(l), 0)).toFixed(2);
  const by_status: Record<string, number> = {};
  for (const l of kept) {
    const s = STATUS[l.status ?? "new"] ?? "new_request";
    by_status[s] = (by_status[s] ?? 0) + 1;
  }
  return {
    vendors: vendors.length,
    products: items.length,
    active_products: items.filter((i) => !i.hidden).length,
    orders: kept.length,
    lead_ids: new Set(kept.map((l) => l.id)).size,
    customers: new Set(kept.map((l) => l.email?.trim().toLowerCase() || l.id)).size,
    quote_links: kept.filter((l) => l.proposal_token).length,
    by_status,
    order_items: kept.reduce((s, l) => s + (l.items?.length ?? 0), 0),
    order_activity: kept.reduce((s, l) => s + (l.activity?.length ?? 0), 0),
    customer_total: total((l) => (l.items ?? []).reduce((s, i) => s + cents(i.qty * (i.unit_price || 0)), 0), quoted),
    vendor_total: total((l) => (l.items ?? []).reduce((s, i) => s + cents(i.qty * (i.vendor_price || 0)), 0), quoted),
    fees: total((l) => (l.fee_lines ?? []).reduce((s, f) => s + f.amount, 0)),
    payments: total((l) => (l.fee_status && !owesNothing(l) ? (l.fee_amount ?? 0) : 0)),
  };
}
