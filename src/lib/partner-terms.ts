// Rental partner (vendor) terms in one place, read by the partner pages and the admin commission statements.
// Money terms are agreed with each company (Angad, Jan 1 2027), so the partner pages never show rate, freeOrders,
// rateLockMonths or perOrderFallback. The admin statements still use rate and freeOrders until each vendor's own
// terms are stored in the database. Pricing options and the reasoning: /mnt/project-files/plans/pricing-research-2026-11-04.md.
export const PARTNER_TERMS = {
  /** Referral fee on the rental subtotal of orders we send that book. */
  rate: 0.08,
  /** A partner's first N booked orders after signing are free. */
  freeOrders: 2,
  /** The rate is locked for this many months from signing. */
  rateLockMonths: 12,
  /** Statements are due this many days after we send them. */
  netDays: 15,
  /** A customer we introduce counts as ours for this long, including repeat events. */
  attributionMonths: 24,
  /** How fast we ask partners to answer an availability request. */
  replyHours: 4,
  /** How long a quote from the partner's price list stays valid. */
  quoteValidDays: 14,
  /** Notice either side gives to leave, and notice of price changes. */
  noticeDays: 30,
  /** How fast we remove a company's prices or photos on request. */
  removalDays: 2,
  /** Fallback for a company that won't do a percentage: a flat amount per order it accepts. */
  perOrderFallback: 35,
} as const;
