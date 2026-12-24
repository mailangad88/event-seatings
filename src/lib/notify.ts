import "server-only";
import { createHash } from "crypto";
import { createElement } from "react";
import { render } from "@react-email/render";
import { InvoiceEmail } from "@/emails/InvoiceEmail";
import { NewReviewEmail, TextEmail } from "@/emails/templates";
import { usd } from "./catalog-types";
import { feeLinesFor, sumFeeLines } from "./fees";
import { LeadAlertEmail } from "@/emails/LeadAlertEmail";
import { QuoteConfirmationEmail } from "@/emails/QuoteConfirmationEmail";
import { buildLeadAlert, leadAlertText } from "./lead-alert";
import { scheduleLines, type Invoice } from "./invoices";
import { site } from "./site";
import { accountsEnabled } from "./account-auth";
import type { Review } from "./reviews";
import { listLeadsByEmail, listPartners, type Lead } from "./store";
import { unsubscribeUrl } from "./unsubscribe";
import { log } from "@/lib/log";

// All email goes through Resend and only when RESEND_API_KEY is set. Owner alerts also need NOTIFY_EMAIL;
// anything sent to a visitor also needs NOTIFY_FROM on a verified sending domain (never the resend.dev test sender).
// Failures are logged, never shown to the visitor.

// idempotencyKey: Resend sends at most one email per key within 24 hours, so a retry (ours, or the daily
// recovery job's) can never send the same email twice. Use a stable key such as "lead-alert/<lead id>".
type Mail = { to: string; subject: string; text: string; from?: string; bcc?: string; unsubscribe?: string; html?: string; idempotencyKey?: string };

// So Angad gets a copy of every quote email in his own inbox, not just a log entry in admin (Nov 9).
export const QUOTE_BCC = "hello@beyondchiavari.com";

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

// Branded HTML (React Email, src/emails) built from the plain text, so every email looks like the site while
// the text part stays exactly as written. A caller can pass its own `html` instead. Exported so a sender that
// wants to log exactly what the email looked like (lib/store.ts LeadActivity.html) can render it once and
// both send and log that same markup, instead of sendEmail rendering it a second time internally.
export async function renderEmailHtml(subject: string, text: string, unsubscribe?: string) {
  try {
    return await render(createElement(TextEmail, { subject, text, unsubscribe }));
  } catch (err) {
    console.error("email html render failed", err);
    return undefined;
  }
}
const brandedHtml = renderEmailHtml;

export async function sendEmail({ to, subject, text, from, bcc, unsubscribe, html, idempotencyKey }: Mail) {
  const key = process.env.RESEND_API_KEY;
  if (!key) return false;
  html ??= await brandedHtml(subject, text, unsubscribe);
  const headers: Record<string, string> = {};
  if (unsubscribe?.startsWith("http")) {
    headers["List-Unsubscribe"] = `<${unsubscribe}>`;
    headers["List-Unsubscribe-Post"] = "List-Unsubscribe=One-Click";
  }
  const payload = JSON.stringify({
    from: from ?? process.env.NOTIFY_FROM ?? `${site.name} <onboarding@resend.dev>`,
    to,
    subject,
    text,
    ...(bcc ? { bcc } : {}),
    ...(html ? { html } : {}),
    // Replies from visitors land in the owner's inbox, not a no-reply box.
    ...(process.env.NOTIFY_EMAIL && to !== process.env.NOTIFY_EMAIL ? { reply_to: process.env.NOTIFY_EMAIL } : {}),
    ...(Object.keys(headers).length ? { headers } : {}),
  });
  // Up to 3 tries for rate limits, Resend outages and network errors (waits 0.5s, then 1.5s).
  // Wrong key, bad address or unverified domain (4xx) won't fix itself, so those stop at once.
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const res = await fetch(`${process.env.RESEND_API_URL ?? "https://api.resend.com"}/emails`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${key}`,
          "Content-Type": "application/json",
          ...(idempotencyKey ? { "Idempotency-Key": idempotencyKey.slice(0, 256) } : {}),
        },
        body: payload,
      });
      if (res.ok) return true;
      const detail = (await res.text()).slice(0, 300);
      const temporary = res.status === 429 || res.status >= 500;
      console.error("sendEmail failed", res.status, attempt, detail);
      if (!temporary || attempt === 3) return false;
    } catch (err) {
      console.error("sendEmail failed", attempt, err);
      if (attempt === 3) return false;
    }
    await wait(500 * 3 ** (attempt - 1));
  }
  return false;
}

const kindLabel: Record<Lead["kind"], string> = {
  quote: "Quote request",
  call: "Call request",
  chat: "Chat question",
  quiz: "Style quiz",
  waitlist: "Download / sign-up",
  partner: "Vendor application",
};

const prettyDate = (d?: string) =>
  d ? new Date(`${d}T12:00:00`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric" }) : undefined;

// The owner alert: who, what, how good, what to do first, consent, where they came from and every page they visited.
// Sent within seconds of the form. Returns true when Resend accepted it.
export async function notifyOwner(lead: Lead): Promise<boolean> {
  const to = process.env.NOTIFY_EMAIL;
  if (!process.env.RESEND_API_KEY || !to) return false;

  const [earlier, partners] = await Promise.all([
    listLeadsByEmail(lead.email).catch((err) => (log.warn("lead_alert_history_failed", { leadId: lead.id, err }), [] as Lead[])),
    listPartners().catch((err) => (log.warn("lead_alert_partners_failed", { leadId: lead.id, err }), [])),
  ]);
  const alert = buildLeadAlert(lead, { earlier, partners: new Map(partners.map((p) => [p.vendor_id, p])), siteUrl: site.url });
  const text = leadAlertText(alert);
  const html = await render(createElement(LeadAlertEmail, { alert, siteUrl: site.url })).catch((err) => {
    console.error("lead alert html render failed", err);
    return undefined;
  });

  return sendEmail({
    to,
    idempotencyKey: `lead-alert/${lead.id}`,
    subject: `[${alert.grade}] New ${kindLabel[lead.kind].toLowerCase()}: ${lead.name ?? lead.email}${lead.event_date ? ` · ${prettyDate(lead.event_date)}` : ""}${lead.quote_subtotal ? ` · ${usd(lead.quote_subtotal, 0)}` : ""}${earlier.length > 1 ? " · came back" : ""}`,
    text,
    html,
  });
}

function bookingLine(lead: Lead) {
  const url = process.env.NEXT_PUBLIC_BOOKING_URL;
  return url
    ? `Want to talk it through sooner? Pick a 15-minute time here: ${url}`
    : `Want to talk it through sooner? Reply with a good time to call${lead.phone ? "" : " and your number"}.`;
}

const signOff = (email: string) => [
  "",
  `The ${site.name} team`,
  site.url.replace(/^https?:\/\//, ""),
  "",
  `You're getting this because you contacted ${site.name}. Stop all automated emails: ${unsubscribeUrl(email)}`,
];

// Instant confirmation to the visitor for quotes, call requests and chat questions:
// what happens next, the booking link and what to have ready. Downloads have their own email below.
// What a sender returns once Resend accepts an email, so a caller can log exactly what went out
// (lib/store.ts LeadActivity.text/html) instead of just the subject.
export type SentEmail = { subject: string; text: string; html?: string };

export async function sendConfirmation(lead: Lead): Promise<SentEmail | undefined> {
  if (!process.env.NOTIFY_FROM || !["quote", "call", "chat"].includes(lead.kind) || lead.opted_out_at) return;
  // The name is whatever the visitor themselves typed into their own quote/call/chat form, so it's safe
  // (and friendlier) to greet them with it; React escapes it like any other text, so there's no injection risk.
  const greetName = lead.name?.trim().split(/\s+/)[0];
  const hi = greetName ? `Hi ${greetName},` : "Hi there,";
  const date = prettyDate(lead.event_date);
  const body: Record<string, string[]> = {
    quote: [
      `Thanks, we have your quote request${date ? ` for ${date}` : ""}${lead.quote_subtotal ? ` (estimate ${usd(lead.quote_subtotal, 0)})` : ""}.`,
      "",
      "What happens next:",
      "1. We check your date and every item on your list.",
      "2. You get one itemized proposal by email, usually within one business day.",
      "3. Nothing is charged or held until you approve it.",
      "",
      "To make the proposal exact, it helps to have ready:",
      "- Venue name and address, and whether it's indoors, outdoors or a tent",
      "- Delivery and pickup windows the venue allows",
      "- Any items you didn't see on the site",
      ...(accountsEnabled()
        ? ["", `Follow your quote, delivery times and messages any time: ${site.url}/account (sign in with this email address, no password).`]
        : []),
    ],
    call: [
      "Thanks for asking for a call. We'll reach out within one business day to set a time.",
      "",
      "To make the 15 minutes count, have ready if you can:",
      "- Your date, guest count and venue",
      "- A rough budget for rentals",
      "- Photos or links of a look you like",
    ],
    chat: [
      "Thanks for your question. We read every message and will reply by email, usually within one business day.",
      "",
      `While you wait, you can price everything for your date in one list: ${site.url}/quote`,
    ],
  };
  const subject = lead.kind === "quote" ? "We got your quote request" : lead.kind === "call" ? "We got your call request" : "We got your question";
  const unsubscribe = unsubscribeUrl(lead.email);
  // The quote confirmation gets its own visual layout (hero image, itemized list, summary card,
  // a visual "what happens next" and a CTA); call/chat keep the branded plain-text wrapper.
  const html =
    lead.kind === "quote" && lead.items?.length
      ? await render(
          createElement(QuoteConfirmationEmail, {
            name: lead.name,
            items: lead.items,
            subtotal: lead.quote_subtotal,
            eventDateLabel: date,
            guestCount: lead.guest_count,
            viewUrl: accountsEnabled() ? `${site.url}/account` : `${site.url}/quote`,
            unsubscribe,
          }),
        ).catch((err) => (log.warn("quote_confirmation_html_failed", { leadId: lead.id, err }), undefined))
      : undefined;
  const text = [hi, "", ...body[lead.kind], "", bookingLine(lead), ...signOff(lead.email)].join("\n");
  const ok = await sendEmail({ to: lead.email, subject, text, unsubscribe, html, idempotencyKey: `confirm/${lead.id}` });
  return ok ? { subject, text, html } : undefined;
}

/**
 * "Email me this list" from the quote builder (source "saved-list"): the items, the estimate and a link
 * that opens the same list on any device. Needs RESEND_API_KEY and NOTIFY_FROM like every visitor email.
 */
export async function sendSavedList(lead: Lead): Promise<SentEmail | undefined> {
  if (!process.env.NOTIFY_FROM || lead.opted_out_at || !lead.items?.length) return;
  const qs = new URLSearchParams({ items: lead.items.map((l) => l.id).slice(0, 80).join(","), browse: "1", from: "saved-list-email" });
  if (lead.guest_count) qs.set("guests", String(lead.guest_count));
  const unsubscribe = unsubscribeUrl(lead.email);
  const text = [
    "Hi,",
    "",
    "Here is the rental list you saved, so you can pick it up later:",
    "",
    ...lead.items.slice(0, 40).map((l) => `- ${l.qty.toLocaleString()} x ${l.name} (${usd(l.line_total, 0)})`),
    ...(lead.items.length > 40 ? [`- and ${lead.items.length - 40} more`] : []),
    "",
    lead.quote_subtotal ? `Rentals: about ${usd(lead.quote_subtotal, 0)}, before delivery, setup, damage waiver and tax.` : "",
    "",
    `Open your list: ${site.url}/quote?${qs.toString()}`,
    "",
    "When you have a date, send it from that page and we'll check it for you. Nothing is charged until you approve a final quote.",
    "",
    bookingLine(lead),
    ...signOff(lead.email),
  ].join("\n");
  const subject = "Your saved rental list";
  const html = await renderEmailHtml(subject, text, unsubscribe);
  const ok = await sendEmail({ to: lead.email, subject, text, unsubscribe, html, idempotencyKey: `saved-list/${lead.id}` });
  return ok ? { subject, text, html } : undefined;
}

/**
 * Emails a visitor the links to the free download they just unlocked (source "download:<slug>").
 * Needs RESEND_API_KEY and NOTIFY_FROM on a verified sending domain; without them the visitor still gets
 * the links on screen. This is also the first touch of the planning nurture sequence.
 */
export async function sendDownloadEmail(lead: Lead, title: string, files: { label: string; file: string }[]): Promise<SentEmail | undefined> {
  if (!process.env.NOTIFY_FROM || lead.opted_out_at) return;
  // Fixed greeting: the name comes from an unauthenticated form, so never echo it into an email to an arbitrary address.
  const hi = "Hi,";
  const unsubscribe = unsubscribeUrl(lead.email);
  const text = [
    hi,
    "",
    `Here is your free ${title}:`,
    ...files.map((f) => `- ${f.label}: ${site.url}${f.file}`),
    "",
    "Two things that save planners the most time:",
    `1. Price every rental on one list (chairs, tables, linens, tents, dishes): ${site.url}/quote`,
    `2. Talk it through on a free 15-minute planning call: ${site.url}/book`,
    "",
    `More free kits and spreadsheets: ${site.url}/downloads`,
    ...signOff(lead.email),
  ].join("\n");
  const subject = `Your free ${title}`;
  const html = await renderEmailHtml(subject, text, unsubscribe);
  const ok = await sendEmail({ to: lead.email, subject, text, unsubscribe, html, idempotencyKey: `download/${lead.id}` });
  return ok ? { subject, text, html } : undefined;
}

/**
 * Emails a customer their invoice: the order total and payment schedule, with a status on each stage.
 * Sent by hand from /admin/invoices/order/<id>. Needs RESEND_API_KEY and NOTIFY_FROM like every visitor email.
 */
export async function sendInvoiceEmail(lead: Lead, invoice: Invoice): Promise<string | undefined> {
  if (!process.env.NOTIFY_FROM || !lead.proposal_token) return;
  const eventLabel = [lead.event_type, prettyDate(lead.event_date)].filter(Boolean).join(" · ");
  const viewUrl = `${site.url}/proposal/${lead.proposal_token}`;
  const next = invoice.stages.find((s) => s.status !== "paid");
  const subject = next
    ? `Invoice ${invoice.number} · ${usd(next.amount - next.paidAmount, 0)} ${next.status === "overdue" ? "overdue" : "due"}`
    : `Invoice ${invoice.number} · paid in full`;
  const text = [
    lead.name ? `Hi ${lead.name.split(" ")[0]},` : "Hi,",
    "",
    `Here is invoice ${invoice.number} for your order${eventLabel ? ` (${eventLabel})` : ""}.`,
    "",
    "Payment schedule:",
    ...scheduleLines(invoice).map((l) => `- ${l}`),
    "",
    `Total: ${usd(invoice.total)}`,
    "",
    `View your order: ${viewUrl}`,
    ...signOff(lead.email),
  ].join("\n");
  const html = await render(createElement(InvoiceEmail, { number: invoice.number, invoice, name: lead.name, eventLabel, viewUrl })).catch((err) => (
    log.warn("invoice_email_render_failed", { leadId: lead.id, err }), undefined
  ));
  const ok = await sendEmail({ to: lead.email, subject, text, html, unsubscribe: unsubscribeUrl(lead.email) });
  return ok ? subject : undefined;
}

/**
 * Tells a customer their quote changed: the new rentals, fees and total, and a link back to their
 * proposal to review and pay. Sent by hand from "Send updated quote to customer" in
 * /admin/leads/<id>/quote after an edit. Needs RESEND_API_KEY + NOTIFY_FROM like every visitor email.
 */
export async function sendQuoteUpdateEmail(lead: Lead): Promise<SentEmail | undefined> {
  if (!process.env.NOTIFY_FROM || !lead.proposal_token || lead.opted_out_at) return;
  const subtotal = lead.quote_subtotal ?? (lead.items ?? []).reduce((s, l) => s + l.line_total, 0);
  const feeLines = feeLinesFor(lead, subtotal);
  const total = usd(subtotal + sumFeeLines(feeLines), 0);
  const eventLabel = [lead.event_type, prettyDate(lead.event_date)].filter(Boolean).join(" · ");
  const viewUrl = `${site.url}/proposal/${lead.proposal_token}`;
  const subject = "Your quote has been updated";
  const unsubscribe = unsubscribeUrl(lead.email);
  const text = [
    lead.name ? `Hi ${lead.name.split(" ")[0]},` : "Hi,",
    "",
    `We've updated your rental quote${eventLabel ? ` for ${eventLabel}` : ""}. New estimated total: ${total}.`,
    "",
    "Rentals and fees:",
    ...(lead.items ?? []).slice(0, 40).map((l) => `- ${l.qty.toLocaleString()} x ${l.name} (${usd(l.line_total, 0)})`),
    ...feeLines.map((f) => `- ${f.label}: ${usd(f.amount, 0)}`),
    ...(lead.quote_notes ? ["", lead.quote_notes] : []),
    "",
    `Review the full breakdown and your payment schedule here: ${viewUrl}`,
    "",
    bookingLine(lead),
    ...signOff(lead.email),
  ].join("\n");
  const html = await renderEmailHtml(subject, text, unsubscribe);
  // Keyed on the quote's own content (not the clock), so a double-click or a retried request after this
  // same edit can't send the customer the same update twice, but a later edit still gets its own email.
  const contentKey = createHash("sha1").update(text).digest("hex").slice(0, 16);
  const ok = await sendEmail({ to: lead.email, subject, text, bcc: QUOTE_BCC, unsubscribe, html, idempotencyKey: `quote-update/${lead.id}/${contentKey}` });
  return ok ? { subject, text, html } : undefined;
}

/** Tells the owner a review is waiting in /admin/reviews. */
export async function notifyOwnerOfReview(review: Review) {
  const to = process.env.NOTIFY_EMAIL;
  if (!process.env.RESEND_API_KEY || !to) return;
  const subject = `New ${review.rating}-star review from ${review.name} (waiting for approval)`;
  const text = [
    `${"★".repeat(review.rating)}${"☆".repeat(5 - review.rating)} from ${review.name}${review.verified ? " (verified booking)" : ""}`,
    "",
    review.body,
    "",
    `Publish or hide: ${site.url}/admin/reviews`,
  ].join("\n");
  const html = await render(createElement(NewReviewEmail, { rating: review.rating, name: review.name, body: review.body, verified: review.verified })).catch((err) => (log.warn("review_email_render_failed", { err }), undefined));
  await sendEmail({ to, subject, text, html });
}
