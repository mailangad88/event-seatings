import { vendorPageRobots } from "@/lib/vendor-pages";
import type { Metadata } from "next";
import Link from "@/components/Link";
import { EmailUs } from "@/components/EmailUs";
import { FaqList, Figure, Icon, JsonLd, PageHero, Section, StepFlow, type Faq, type IconName } from "@/components/ui";
import { scenes } from "@/lib/scenes";
import { site } from "@/lib/site";
import { seo } from "@/lib/seo";

export const metadata: Metadata = seo({
  title: "For Rental Companies: How We List Prices, and How to Opt Out",
  description: `How ${site.name} uses Chicago-area rental companies' published rates, why your company name is never shown, and how to correct or remove your items by email.`,
  alternates: { canonical: "/vendor-listings" },
  // For rental companies only: kept out of search and AI answers so customers don't land here (see src/lib/vendor-pages.ts).
  robots: vendorPageRobots,
});

const facts: { icon: IconName; title: string; text: string }[] = [
  {
    icon: "search",
    title: "Only published rates",
    text: "Item prices come from price lists rental companies publish on their own websites, with the date we checked them. Where no price is published we show a market estimate, marked Est.",
  },
  {
    icon: "shield",
    title: "Your name is never shown",
    text: "We don't display rental company names, logos or photos on item pages. Customers see the item, our price and a note that the rental company confirms the final quote.",
  },
  {
    icon: "quote",
    title: "Our fee is shown separately",
    text: "Customers see our own prices, not your price list, and never your company name.",
  },
  {
    icon: "chat",
    title: "Listing doesn't mean partnership",
    text: "Most companies whose rates we use have not signed anything with us. If we place an order with you, we pay your normal price on your normal terms.",
  },
];

const steps = [
  { title: "Email us", text: "Tell us what to remove or correct. No reason needed.", icon: "quote" as const },
  { title: "We act", text: "Removals happen within 2 business days, across every item and estimate.", icon: "check" as const },
  { title: "We confirm", text: "You get an email when it's done. We won't use your rates again unless you ask.", icon: "chat" as const },
];

const faqs: Faq[] = [
  {
    q: "Did you get permission to use our prices?",
    a: "Not in advance from most companies. The rates are ones you publish publicly, and we only use them to estimate a customer's budget. If you'd rather we didn't, tell us and we'll remove them, no questions asked.",
  },
  {
    q: "Will customers think we're affiliated with you?",
    a: "We don't name you, show your logo or use your photos on our pages, and we don't say a rental company has partnered with us unless it has. Our site says every final quote is confirmed by the rental company.",
  },
  {
    q: "Do you still send us bookings if we opt out?",
    a: "Only if you want them. Opting out removes your rates from our price estimates. You can still receive bookings from us at your normal terms, or join as a Founding Partner.",
  },
  {
    q: "A price is out of date. Can you fix it?",
    a: "Yes. Email us the right price or a current price sheet, and we'll update it within 2 business days.",
  },
];

export default function VendorListingsPage() {
  return (
    <>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "WebPage",
          name: "For rental companies: how we list prices, and how to opt out",
          url: `${site.url}/vendor-listings`,
          publisher: { "@type": "Organization", name: site.name, url: site.url },
        }}
      />
      <PageHero
        breadcrumbs={[
          { name: "Partners", href: "/partners" },
          { name: "Listings & opt-out", href: "/vendor-listings" },
        ]}
        eyebrow="For rental companies"
        title="Your rates, your call."
        intro={`${site.name} estimates customer budgets from Chicago-area rental companies' published price lists. If you'd like your items corrected or removed, send us one email.`}
        actions={
          <>
            <a href="#request" className="btn-primary">Correct or remove my items</a>
            <Link href="/partners" className="btn-ghost">Become a partner</Link>
          </>
        }
        media={<Figure {...scenes.gildedIvory} ratio="4/5" priority sizes="(max-width: 1024px) 100vw, 40vw" className="mx-auto max-w-md" />}
      />

      <Section eyebrow="How listings work" title="What we use, and what we don't">
        <ul className="grid gap-5 sm:grid-cols-2">
          {facts.map((f) => (
            <li key={f.title} className="card p-7">
              <span className="grid h-12 w-12 place-items-center rounded-full bg-gold-soft text-gold">
                <Icon name={f.icon} size={24} />
              </span>
              <h3 className="display-3 mt-5">{f.title}</h3>
              <p className="mt-3 leading-7 text-muted">{f.text}</p>
            </li>
          ))}
        </ul>
      </Section>

      <Section tone="sand" eyebrow="Opt out" title="Three steps, no questions">
        <StepFlow steps={steps} caption="How a listing removal works: email us, we remove your items within 2 business days, and we email you to confirm." />
      </Section>

      <Section id="request" eyebrow="Request" title="Email us to correct or remove your items">
        <EmailUs
          subject="Listing request"
          button="Email us your request"
          items={["Company name and website", "What you'd like: remove everything, remove some items, or correct a price", "The items or prices, if it's only some of them", "Your name and role at the company"]}
          note="We make the change within 2 business days and email you when it's done."
        />
      </Section>

      <Section tone="sand" eyebrow="Questions" title="Listing FAQ">
        <FaqList faqs={faqs} />
      </Section>
    </>
  );
}
