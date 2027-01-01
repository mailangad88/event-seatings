import { vendorPageRobots } from "@/lib/vendor-pages";
import type { Metadata } from "next";
import Link from "@/components/Link";
import { Callout, FaqList, Figure, PageHero, Section, StepFlow, type Faq } from "@/components/ui";
import { PARTNER_TERMS } from "@/lib/partner-terms";
import { scenes } from "@/lib/scenes";
import { site } from "@/lib/site";
import { seo } from "@/lib/seo";

export const metadata: Metadata = seo({
  title: "Rental Partner Terms on One Page",
  description: `How it works for Chicago-area rental companies that take orders from ${site.name}. We agree terms with each company before the first order and pay you for every order. No monthly fee, no exclusivity.`,
  alternates: { canonical: "/partners/terms" },
  // For rental companies only: kept out of search and AI answers so customers don't land here (see src/lib/vendor-pages.ts).
  robots: vendorPageRobots,
});

const T = PARTNER_TERMS;

const groups: { title: string; rows: [string, string][] }[] = [
  {
    title: "Money",
    rows: [
      ["Joining", "Free. No setup fee and no monthly fee."],
      ["Our terms with you", "We agree terms with each rental company and put them in writing before the first order."],
      ["Orders you turn down", "No charge."],
    ],
  },
  {
    title: "Prices and customers",
    rows: [
      ["Your prices", `You give us your price sheet and we agree the rates we pay you. Quotes are good for ${T.quoteValidDays} days. Give us ${T.noticeDays} days' notice of price changes.`],
      ["Who pays you", `${site.name} does. We place each order and pay your usual deposit when it's confirmed and the balance before the event. Customers book and pay with us, at our own prices.`],
      ["Our customers", `Customers on our orders stay ours for ${T.attributionMonths} months, including their next events. Please don't contact them about anything but their delivery, or offer to book them direct.`],
      ["Customer details", "Used only for delivering that order. Please don't add them to your marketing."],
    ],
  },
  {
    title: "Orders",
    rows: [
      ["How an order reaches you", "An email with a quote ID (BC-YYYY-####), the date, venue, guest count and exact items and quantities."],
      ["Reply time", `Yes, no or yes with changes within ${T.replyHours} business hours. Same day for events less than 14 days out.`],
      ["Status", "A short weekly update on open orders: booked, quoted, or lost and why."],
      ["If you have to cancel", "Tell us right away, return what we paid for that order, and help us find a replacement. What we promise our customer is ours to keep, not yours."],
      ["Your work", "Delivery, setup, pickup, damage, cleaning and the taxes on your rentals, including the Chicago lease tax, stay with you."],
    ],
  },
  {
    title: "Listings, photos and leaving",
    rows: [
      ["Insurance", "A general liability certificate on file before your first booking."],
      ["Your listing", `We show your item names, sizes and prices. Ask us to change or remove anything and it's done within ${T.removalDays} business days.`],
      ["Photos", "Only with your written OK, credited to you. You can take that back any time."],
      ["Exclusivity", "None either way."],
      ["Quality", "Two confirmed customer complaints in 90 days pauses new orders until we've sorted it out together."],
      ["Length", `12 months, renewing on its own. Either of us can stop with ${T.noticeDays} days' notice. Orders placed before then still go ahead.`],
      ["Changes to these terms", "60 days' written notice before any change to the terms we agreed."],
    ],
  },
];

const steps = [
  { icon: "chat" as const, title: "Order email", text: `Items, date, venue, quote ID. Reply within ${T.replyHours} hours.` },
  { icon: "users" as const, title: "We place the order", text: "Confirmed in writing, and we pay your deposit." },
  { icon: "calendar" as const, title: "We pay the balance", text: "Before the event, at the rates we agreed." },
  { icon: "truck" as const, title: "You deliver", text: "Delivery, setup and pickup at the times we agree." },
];

const faqs: Faq[] = [
  {
    q: "What are the terms on money?",
    a: "They're different for each rental company. We go through them with you on a call and put them in writing before the first order.",
  },
  {
    q: "Do I sign something?",
    a: "Yes, a short agreement with what's on this page plus the rates and terms we agree with you. Reply to our email saying you agree, or sign the PDF we send.",
  },
  {
    q: "What if a customer we already know comes through you?",
    a: "Tell us when the order arrives. If they were your customer in the last 12 months, we'll sort out that order with you before it goes ahead.",
  },
  {
    q: "Can I leave?",
    a: `Any time, with ${T.noticeDays} days' notice. We'll remove your listing within ${T.removalDays} business days.`,
  },
];

export default function PartnerTermsPage() {
  return (
    <>
      <PageHero
        breadcrumbs={[
          { name: "Rental partners", href: "/partners" },
          { name: "Terms", href: "/partners/terms" },
        ]}
        eyebrow="For rental companies"
        title="Rental partner terms"
        intro={`Everything a Chicago-area rental company agrees to when it takes orders from ${site.name}, on one page. We agree the rates and terms with you before the first order.`}
        actions={
          <>
            <Link href="/partners#apply" className="btn-primary">Email us to join</Link>
            <Link href="/partners/faq" className="btn-ghost">Partner FAQ</Link>
          </>
        }
        media={<Figure {...scenes.gildedIvory} ratio="4/5" sizes="(max-width: 1024px) 100vw, 40vw" className="mx-auto max-w-md" />}
      />

      <Section eyebrow="How an order works" title="From order email to delivery">
        <StepFlow
          steps={steps}
          caption={`How an order moves between ${site.name} and a rental partner: an order email with a quote ID, we place the order and pay the deposit, we pay the balance before the event, then the rental company delivers.`}
        />
        <p className="mt-8 max-w-3xl leading-7 text-muted">
          See what customers see: the <Link href="/rentals" className="link-line">rental catalog</Link>, the{" "}
          <Link href="/quote" className="link-line">quote builder</Link>, <Link href="/pricing" className="link-line">what customers pay us</Link>, and{" "}
          <Link href="/partners/faq" className="link-line">the partner FAQ</Link>.
        </p>
      </Section>

      {groups.map((g, i) => (
        <Section key={g.title} tone={i % 2 === 0 ? "sand" : undefined} title={g.title}>
          <dl className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">
            {g.rows.map(([k, v]) => (
              <div key={k} className="grid gap-1 px-5 py-4 sm:grid-cols-[14rem_1fr] sm:gap-6 sm:px-6">
                <dt className="font-medium">{k}</dt>
                <dd className="leading-7 text-muted">{v}</dd>
              </div>
            ))}
          </dl>
        </Section>
      ))}

      <Section eyebrow="Questions" title="About these terms">
        <FaqList faqs={faqs} className="max-w-3xl" />
        <Callout kind="note" title="Questions before you sign?" className="mt-8 max-w-3xl">
          Email <a href={`mailto:${site.email}`} className="link">{site.email}</a> and we&apos;ll go through them with you. Ready to join?{" "}
          <Link href="/partners#apply" className="link">See what to send us</Link>.
        </Callout>
      </Section>
    </>
  );
}
