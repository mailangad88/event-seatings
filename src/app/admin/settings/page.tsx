import type { Metadata } from "next";
import Link from "@/components/Link";
import { AdminHeader, Panel } from "@/components/admin/AdminUi";
import { PAYMENT_SCHEDULE } from "@/lib/catalog-types";
import { site } from "@/lib/site";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Site settings", robots: { index: false } };

const on = (...keys: string[]) => keys.every((k) => !!process.env[k]);

// What is switched on. Only on/off is shown here, never the values.
const groups: { title: string; rows: { name: string; what: string; ok: boolean; keys: string }[] }[] = [
  {
    title: "Saving and alerts",
    rows: [
      { name: "Lead and catalog storage", what: "Private Vercel Blob store. Where every customer request and catalog edit lives today.", ok: on("BLOB_READ_WRITE_TOKEN") || on("BLOB_STORE_ID"), keys: "BLOB_STORE_ID or BLOB_READ_WRITE_TOKEN (Vercel > Storage > Blob, Private)" },
      { name: "Database (Neon)", what: "The multi-vendor pricing, vendor and payment database. Nothing on the site reads it yet: customers and products still come from the storage above.", ok: on("DATABASE_URL") || on("POSTGRES_URL"), keys: "DATABASE_URL (Vercel > Storage > Create Database > Neon)" },
      { name: "Daily lead check", what: "Sends any lead alert that didn't go out and moves backup leads into the database.", ok: on("CRON_SECRET"), keys: "CRON_SECRET" },
      { name: "Email sending", what: "Confirmations to customers and new-lead alerts to you.", ok: on("RESEND_API_KEY", "NOTIFY_FROM"), keys: "RESEND_API_KEY, NOTIFY_FROM" },
      { name: "Your alert inbox", what: "Where new requests and paid fees are sent.", ok: on("NOTIFY_EMAIL"), keys: "NOTIFY_EMAIL" },
      { name: "Automatic follow-ups", what: "Daily follow-up emails after someone sends a form.", ok: process.env.FOLLOWUPS_ENABLED === "true" && on("CRON_SECRET"), keys: "FOLLOWUPS_ENABLED=true, CRON_SECRET" },
      { name: "Automatic event emails", what: "Two-weeks-out, day-before and thank-you emails to customers, and order details to rental partners.", ok: process.env.EVENT_EMAILS_ENABLED === "true" && on("CRON_SECRET"), keys: "EVENT_EMAILS_ENABLED=true, CRON_SECRET" },
      { name: "Google review request", what: "5 days after each event, asks the customer for a Google review. Sent as one of the automatic event emails above, so it also needs those on. See who got one on Scheduled emails and on the lead's own page.", ok: on("NEXT_PUBLIC_GOOGLE_REVIEW_URL"), keys: "NEXT_PUBLIC_GOOGLE_REVIEW_URL (your Google Business Profile's \"Get more reviews\" link)" },
      { name: "Reminder emails", what: "Daily reminders from what people click after sending a form: unfinished quote list, an item they keep viewing, an event date coming up.", ok: process.env.REMINDERS_ENABLED === "true" && on("CRON_SECRET"), keys: "REMINDERS_ENABLED=true, CRON_SECRET" },
      { name: "Admin password", what: "Locks this back office.", ok: on("ADMIN_PASSWORD"), keys: "ADMIN_PASSWORD" },
      { name: "Renter accounts", what: "Real sign-in for /account (emailed link). Turned off sitewide for now (2026-12-28) — set NEXT_PUBLIC_CUSTOMER_ACCOUNTS=on and redeploy to bring it back, on top of the database and the keys below.", ok: process.env.NEXT_PUBLIC_CUSTOMER_ACCOUNTS === "on" && on("ACCOUNT_SECRET") && on("RESEND_API_KEY", "NOTIFY_FROM"), keys: "NEXT_PUBLIC_CUSTOMER_ACCOUNTS=on, ACCOUNT_SECRET, RESEND_API_KEY, NOTIFY_FROM" },
    ],
  },
  {
    title: "Money",
    rows: [
      { name: "Card payments (Stripe)", what: "Customers pay the deposit on their proposal.", ok: on("STRIPE_SECRET_KEY"), keys: "STRIPE_SECRET_KEY" },
      { name: "Stripe payment alerts", what: "Marks a fee paid even if the customer closes the tab.", ok: on("STRIPE_WEBHOOK_SECRET"), keys: "STRIPE_WEBHOOK_SECRET" },
    ],
  },
  {
    title: "Calls and contact",
    rows: [
      { name: "Booking link", what: "The 15-minute call scheduler on /book and in emails.", ok: on("NEXT_PUBLIC_BOOKING_URL"), keys: "NEXT_PUBLIC_BOOKING_URL" },
      { name: "Phone number", what: `Shown in the header, footer and emails. Now ${site.phone}${process.env.NEXT_PUBLIC_PHONE ? "" : " (default in lib/site.ts)"}.`, ok: true, keys: "NEXT_PUBLIC_PHONE (optional, overrides the default)" },
      { name: "Business hours", what: "Lets the site promise a reply within an hour during those hours.", ok: on("NEXT_PUBLIC_BUSINESS_HOURS"), keys: "NEXT_PUBLIC_BUSINESS_HOURS" },
      { name: "HubSpot", what: "Copies each lead into HubSpot.", ok: on("HUBSPOT_ACCESS_TOKEN"), keys: "HUBSPOT_ACCESS_TOKEN" },
    ],
  },
  {
    title: "Search and tracking",
    rows: [
      { name: "Google Analytics", what: "Visitor numbers and form sends in GA4.", ok: on("NEXT_PUBLIC_GA_ID"), keys: "NEXT_PUBLIC_GA_ID" },
      { name: "Google Search Console", what: "Proves you own the site to Google.", ok: on("NEXT_PUBLIC_GSC_VERIFICATION"), keys: "NEXT_PUBLIC_GSC_VERIFICATION" },
      { name: "Bing Webmaster", what: "Proves you own the site to Bing.", ok: on("NEXT_PUBLIC_BING_VERIFICATION"), keys: "NEXT_PUBLIC_BING_VERIFICATION" },
      { name: "Planning assistant", what: "The AI chat helper on the planning pages.", ok: process.env.NEXT_PUBLIC_PLANNING_ASSISTANT === "on", keys: "NEXT_PUBLIC_PLANNING_ASSISTANT=on" },
    ],
  },
];

const automatedEmails = [
  { href: "/admin/scheduled", label: "Email schedule", what: "Every automated email sent or due, across every customer." },
  { href: "/admin/followups", label: "Follow-up emails", what: "The daily follow-up sequence after someone sends a form." },
  { href: "/admin/reminders", label: "Reminder emails", what: "Reminders built from what people click after sending a form: an unfinished quote, an item they keep viewing, an event date coming up." },
  { href: "/admin/emails", label: "Email previews", what: "See exactly how each automated email looks before it goes out." },
] as const;

export default async function SettingsPage(props: PageProps<"/admin/settings">) {
  const sp = await props.searchParams;
  const tab = sp.tab === "emails" ? "emails" : "site";
  const all = groups.flatMap((g) => g.rows);
  const ready = all.filter((r) => r.ok).length;
  return (
    <div className="container-x py-10">
      <AdminHeader
        group="Settings"
        title="Settings"
        intro={
          tab === "site" ? (
            <>
              {ready} of {all.length} switched on. To change one, open Vercel, go to the project&apos;s Settings, then Environment Variables, add the
              name shown, and redeploy.
            </>
          ) : (
            "Every email the site sends on its own, with no one clicking send."
          )
        }
        actions={<a href="https://vercel.com/dashboard" target="_blank" rel="noopener" className="btn-ghost btn-sm">Open Vercel</a>}
      />

      <nav className="mt-8 flex flex-wrap gap-2" aria-label="Settings sections">
        <Link href="/admin/settings" className={tab === "site" ? "chip-active" : "chip"}>Site settings</Link>
        <Link href="/admin/settings?tab=emails" className={tab === "emails" ? "chip-active" : "chip"}>Automated emails</Link>
      </nav>

      {tab === "emails" ? (
        <div className="mt-8 grid gap-4 lg:grid-cols-2">
          {automatedEmails.map((e) => (
            <Panel key={e.href} title={e.label}>
              <p className="text-sm text-muted">{e.what}</p>
              <Link href={e.href} className="mt-3 inline-block text-sm text-accent">Open {e.label} →</Link>
            </Panel>
          ))}
        </div>
      ) : (
      <div className="mt-8 grid gap-6 lg:grid-cols-2">
        {groups.map((g) => (
          <Panel key={g.title} title={g.title}>
            {g.title === "Saving and alerts" && (
              <p className="mb-2 text-xs text-muted">
                Automatic follow-ups, event emails and reminders show &quot;Off&quot; on purpose — paused since November, not broken. Ask to turn them back on when you&apos;re ready.
              </p>
            )}
            <ul className="divide-y divide-line">
              {g.rows.map((r) => (
                <li key={r.name} className="flex items-start justify-between gap-4 py-3">
                  <div className="min-w-0">
                    <p className="font-medium">{r.name}</p>
                    <p className="text-xs text-muted">{r.what}</p>
                    {!r.ok && <p className="mt-1 font-mono text-xs text-muted [overflow-wrap:anywhere]">{r.keys}</p>}
                  </div>
                  <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs ${r.ok ? "bg-sage text-white" : "bg-surface-2 text-muted"}`}>{r.ok ? "On" : "Off"}</span>
                </li>
              ))}
            </ul>
          </Panel>
        ))}

        <Panel title="Business details">
          <dl className="space-y-2 text-sm">
            <div className="flex justify-between gap-3"><dt className="text-muted">Name</dt><dd>{site.name}</dd></div>
            <div className="flex justify-between gap-3"><dt className="text-muted">Website</dt><dd className="[overflow-wrap:anywhere]">{site.url}</dd></div>
            <div className="flex justify-between gap-3"><dt className="text-muted">Our margin</dt><dd className="text-right">Set per quote on <Link href="/admin/customers" className="text-accent">each customer&apos;s quote</Link> — depends on the vendor&apos;s terms, no fixed rate. Deposit {Math.round(PAYMENT_SCHEDULE.firstShare * 100)}% to book, then stages</dd></div>
          </dl>
          <p className="mt-3 text-xs text-muted">Name, address and service area live in src/lib/site.ts. Ask Claude to change them.</p>
        </Panel>

        <Panel title="Shortcuts">
          <ul className="space-y-2 text-sm">
            <li><a href="/admin/export" className="text-accent">Download every lead (CSV)</a></li>
            <li><Link href="/admin/settings/practice-copy" className="text-accent">Practice copy to Neon</Link></li>
            <li><Link href="/booking-promise" className="text-accent">Booking Promise page</Link></li>
            <li><Link href="/how-it-works" className="text-accent">How it works page</Link></li>
            <li><Link href="/partners" className="text-accent">Rental partner sign-up page</Link></li>
          </ul>
        </Panel>
      </div>
      )}
    </div>
  );
}
