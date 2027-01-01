import type { Lead } from "./store";

// Small date and money helpers shared by the /admin pages. All days are Chicago days (YYYY-MM-DD).

export const TZ = "America/Chicago";
export const chicagoDay = (d: Date | string = new Date()) => new Date(d).toLocaleDateString("en-CA", { timeZone: TZ });
export const addDays = (day: string, n: number) => new Date(Date.parse(`${day}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10);

export const prettyDay = (d?: string, opts: Intl.DateTimeFormatOptions = { weekday: "short", month: "short", day: "numeric" }) =>
  d ? new Date(`${d.slice(0, 10)}T12:00:00`).toLocaleDateString("en-US", opts) : "";

export const ago = (iso?: string) => {
  if (!iso) return "";
  const h = (Date.now() - new Date(iso).getTime()) / 36e5;
  return h < 1 ? `${Math.max(1, Math.round(h * 60))} min ago` : h < 48 ? `${Math.round(h)} h ago` : `${Math.round(h / 24)} days ago`;
};

// How long a new person has waited for a first reply. People who hear back within minutes book far more
// often, so the Today page colours the wait: amber after 15 minutes, red after an hour.
export const waitMinutes = (iso?: string, now = Date.now()) => (iso ? Math.max(0, (now - new Date(iso).getTime()) / 6e4) : 0);
export const waitClass = (min: number) => (min >= 60 ? "font-semibold text-rose" : min >= 15 ? "font-semibold text-amber" : "text-muted");

export const money0 = (n = 0) => n.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
export const money2 = (n = 0) => n.toLocaleString("en-US", { style: "currency", currency: "USD" });

// The 8 stages shown on the customer page and the customer list's status picker (Angad, Dec 31). Fewer
// than the full leadStatuses list in lib/store.ts — a few old stages fold into the closest one here so
// nothing on an existing customer is lost; picking a new one from this list saves its real underlying id.
export const customerStatuses = [
  { id: "new", label: "New request" },
  { id: "contacted", label: "Contacted" },
  { id: "consult_booked", label: "Checking vendors" },
  { id: "quote_sent", label: "Quote sent" },
  { id: "follow_up", label: "Follow up" },
  { id: "booked", label: "Booked" },
  { id: "completed", label: "Completed" },
  { id: "lost", label: "Lost" },
] as const;
const legacyStatus: Record<string, string> = { vendor_confirmed: "booked", future_season: "contacted" };
// The id to preselect in the status picker for a stage that isn't one of the 8 above.
export const normalizeCustomerStatus = (s?: string) => (customerStatuses.some((x) => x.id === s) ? s! : legacyStatus[s ?? ""] ?? "new");
export const customerStatusLabel = (s?: string) => customerStatuses.find((x) => x.id === normalizeCustomerStatus(s))?.label ?? "New request";

// Stages that mean the event is happening (a rental partner has it, or it already took place).
export const confirmedStatuses = ["vendor_confirmed", "booked", "completed"] as const;
export const isConfirmed = (l: Lead) => (confirmedStatuses as readonly string[]).includes(l.status ?? "new");
export const isClosed = (l: Lead) => ["completed", "lost"].includes(l.status ?? "new");
/** Has a quote link, hasn't paid, and could still pay. A lost request owes nothing. */
export const awaitingDeposit = (l: Lead) => Boolean(l.proposal_token) && (l.fee_status ?? "unpaid") === "unpaid" && l.status !== "lost";
/** Deposit status in words, for one request. */
export const depositLabel = (l: Lead) =>
  l.fee_status === "paid" ? "Paid" : l.fee_status === "refunded" ? "Refunded" : l.status === "lost" ? "Nothing owed (request lost)" : "Not paid";
export const stage = (l: Lead) => l.status ?? "new";

// One line about the event, for lists: "Wedding · 120 guests · Naperville".
export const eventLine = (l: Lead) =>
  [l.event_type, l.guest_count && `${l.guest_count} guests`, l.city].filter(Boolean).join(" · ");

// ISO timestamp n days ago (kept out of components so render code stays pure).
export const isoDaysAgo = (n: number) => new Date(Date.now() - n * 864e5).toISOString();
