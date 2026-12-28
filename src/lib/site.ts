// Central business settings. Edit these and the whole site updates.
export const site = {
  name: "Beyond Chiavari",
  domain: "beyondchiavari.com",
  url: process.env.NEXT_PUBLIC_SITE_URL ?? "https://beyondchiavari.com",
  tagline: "Every event rental in Chicago, one quote",
  // Primary market shown in titles and copy.
  market: "Chicago",
  marketLong: "Chicago & suburbs",
  description:
    "Beyond Chiavari rents chairs, tables, linens, dinnerware, glassware, tents, dance floors, lighting and more for events in Chicago. Build one quote, send a free request, and we coordinate delivery and setup across Chicago and the suburbs.",
  // Where the business is based (used for the LocalBusiness address).
  city: "St. Charles, IL",
  locality: "St. Charles",
  region: "IL",
  // Chicago first: it is the primary market.
  serviceArea: [
    "Chicago",
    "Evanston",
    "Oak Park",
    "Oak Brook",
    "Schaumburg",
    "Naperville",
    "Wheaton",
    "Aurora",
    "St. Charles",
    "Geneva",
    "Batavia",
    "Elgin",
  ],
  email: "hello@beyondchiavari.com",
  // Founder, shown on /press and in the Organization schema.
  owner: { name: "Isha Kaur" },
  // Number to call or text. Hidden sitewide for now (Nov 9 2026) — empty unless NEXT_PUBLIC_PHONE is set in
  // Vercel. Every call/text button, "call us" line and the telephone schema field already checks site.phone
  // truthiness, so setting NEXT_PUBLIC_PHONE in Vercel (then redeploying) brings the phone number back
  // everywhere at once. To go back to the old number, set NEXT_PUBLIC_PHONE=(630) 360-1795.
  phone: process.env.NEXT_PUBLIC_PHONE?.trim() || "",
  instagram: "https://instagram.com/beyondchiavari",
  pinterest: "https://pinterest.com/beyondchiavari",
  // Calendly / Cal.com / Google booking page for the free seating call.
  // When empty, /book shows a call-request form instead.
  bookingUrl: process.env.NEXT_PUBLIC_BOOKING_URL ?? "",
  callLength: "15-minute",
  // When someone is actually answering enquiries, e.g. "Mon–Sat, 9am–6pm". Set NEXT_PUBLIC_BUSINESS_HOURS only once those
  // hours are covered: with it set the site promises a reply within one business hour in those hours; without it,
  // the promise is "within one business day".
  hours: process.env.NEXT_PUBLIC_BUSINESS_HOURS?.trim() ?? "",
  // Booking is open now: we deliver year-round (business-model plan, Nov 2 2026).
  // Quote requests for dates before firstEventDate get a "we're not delivering yet" note, so keep it in the past
  // unless booking ever has to pause.
  launch: {
    seasonLabel: "Now booking holidays & 2027",
    firstEventDate: "2026-11-02",
  },
  // The free 15-minute seating consult every form and email points to.
  // Set NEXT_PUBLIC_BOOKING_URL to a HubSpot Meetings, Calendly or Cal.com link. Until it's set, booking buttons stay hidden.
  booking: {
    url: process.env.NEXT_PUBLIC_BOOKING_URL ?? "",
    label: "Book a free 15-minute seating consult",
  },
  // Direct link to leave a Google review (Google Business Profile > Ask for reviews > Share review form).
  // Empty until the profile is set up; the automatic review-request email only sends once this is set.
  googleReviewUrl: process.env.NEXT_PUBLIC_GOOGLE_REVIEW_URL?.trim() || "",
};

export type Site = typeof site;

// The reply-time promise used in trust copy. Only promises a one-hour reply when business hours are configured.
export const replyPromise = site.hours
  ? `replies within one business hour (${site.hours}, Central time)`
  : "replies within one business day";
