import { vendorPageRobots } from "@/lib/vendor-pages";
import type { Metadata } from "next";
import Link from "@/components/Link";
import { EmailUs } from "@/components/EmailUs";
import { Callout, FaqList, Figure, Icon, PageHero, Section, StepFlow, type Faq, type IconName } from "@/components/ui";
import { scenes } from "@/lib/scenes";
import { getPackage } from "@/lib/packages";
import { PARTNER_TERMS } from "@/lib/partner-terms";
import { site } from "@/lib/site";
import { seo } from "@/lib/seo";

export const metadata: Metadata = seo({
  title: "Become a Rental Partner: Chicago Event Rental Leads",
  description: `Chicago-area rental companies: get event bookings with items and quantities already listed from ${site.name}. We agree terms with each company before the first order. No monthly fee, no exclusivity.`,
  alternates: { canonical: "/partners" },
  // For rental companies only: kept out of search and AI answers so customers don't land here (see src/lib/vendor-pages.ts).
  robots: vendorPageRobots,
});

const reasons: { icon: IconName; title: string; text: string }[] = [
  {
    icon: "quote",
    title: "Orders with the details filled in",
    text: "Every enquiry arrives with the date, venue, guest count and exact items and quantities, confirmed on a call before it reaches you.",
  },
  {
    icon: "search",
    title: "Customers you don't reach today",
    text: "Our site has pages for thousands of Chicago-area searches, from town names to cultural celebrations. People find us there, and we send their orders to you.",
  },
  {
    icon: "calendar",
    title: "Fill the dates you want filled",
    text: "Tell us your open weekends, weekdays and slow months. We route those first.",
  },
  {
    icon: "shield",
    title: "Paid by us",
    text: "We place the order and pay you the rates we agreed. You never chase a customer for payment.",
  },
  {
    icon: "chat",
    title: "We handle the back-and-forth",
    text: "Questions, changes, venue paperwork and day-of calls come through one coordinator, so your team spends less time on the phone.",
  },
  {
    icon: "spark",
    title: "Your items listed for free",
    text: "Your items in our catalog with a style photo, a partner card, and reviews that say “Booked through Beyond Chiavari”.",
  },
];

const steps = [
  { icon: "users" as const, title: "Email us", text: "Tell us what you rent and where. We reply within one business day." },
  { icon: "quote" as const, title: "Share your price sheet", text: "Items, delivery zones, minimums and policies." },
  { icon: "chat" as const, title: "Get enquiries", text: "Availability requests with a quote ID. Reply yes, no or swap within 4 business hours." },
  { icon: "check" as const, title: "Deliver", text: "We place the order and pay you. Your crew delivers, sets up and picks up." },
];

const T = PARTNER_TERMS;

const terms = [
  ["Joining", "Free. No setup fee, no monthly fee."],
  ["Our terms with you", "We agree terms with each rental company, in writing, before the first order."],
  ["Your pricing", `You give us your price sheet and we agree the rates we pay you. Prices we've quoted from it stay valid ${T.quoteValidDays} days.`],
  ["Our customers", `Customers on our orders stay ours for ${T.attributionMonths} months, including their next events.`],
  ["Exclusivity", `None. Leave any time with ${T.noticeDays} days' notice.`],
  ["What we ask", `Availability replies within ${T.replyHours} business hours, weekly status on open orders, and an insurance certificate for our file.`],
];

// What rental companies already pay to find customers. Ranges reported by companies that pay them (Nov 2026).
const compare: [string, string, string][] = [
  ["Wedding directory listing", "About $200 to $450 a month in mid-size cities, more in Chicago, often on a 12-month contract", "Every month, booked or not"],
  ["Pay-per-lead apps", "About $20 to $100 for each customer contact", "For every contact, booked or not"],
  ["Search ads", "About $2 to $6 a click for rental searches", "For every click, booked or not"],
  [site.name, "We agree terms with you before the first order", "No monthly fee and no charge for enquiries"],
];

const asks: { icon: IconName; title: string; text: string }[] = [
  { icon: "quote", title: "Your price sheet", text: "Plus minimums, delivery zones, deposit and damage waiver." },
  { icon: "phone", title: "Who takes orders", text: "A name, cell and email for availability checks, and a backup person." },
  { icon: "calendar", title: "Quick replies", text: `Yes, no or a suggested swap within ${T.replyHours} business hours. Same day for events less than 14 days out.` },
  { icon: "shield", title: "An insurance certificate", text: "General liability, kept on file before your first booking." },
  { icon: "spark", title: "Photos, if you say yes", text: "Your own photos of your items, credited to you. Only with your written OK, and you can take them back any time." },
];

const faqs: Faq[] = [
  {
    q: "Why would a customer book with Beyond Chiavari?",
    a: "They pay for one itemized quote across every category, a coordinator who handles every vendor, and our Booking Promise. Most of our customers need four or five rental categories and don't want five phone calls.",
  },
  {
    q: "Do customers see our prices or our name?",
    a: "No. Customers book with us and see our prices. We pay you the rate we agreed, and your name stays between us.",
  },
  {
    q: "How are orders tracked?",
    a: "Every enquiry has a quote ID (BC-YYYY-####), and you update its status weekly. A customer on our orders stays ours for 24 months.",
  },
  {
    q: "What if we can't take an enquiry?",
    a: "Reply no or suggest a substitute. There's no charge for enquiries you decline, and declining doesn't affect your standing.",
  },
  {
    q: "Is there a contract?",
    a: "A one-page Founding Partner agreement covering the terms we agree with you, whose customer is whose, insurance and response times. No exclusivity and 30 days' notice to leave.",
  },
  {
    q: "Which areas and categories do you need?",
    a: `All of ${site.marketLong}: chairs, tables, linens, dinnerware, tents, lighting, decor and dance floors. Specialty items and tents are especially in demand.`,
  },
];

export default function PartnersPage() {
  const sample = getPackage("wedding-150");
  return (
    <>
      <PageHero
        breadcrumbs={[{ name: "Rental partners", href: "/partners" }]}
        eyebrow="For rental companies"
        title="Get booked Chicago events sent to you."
        intro={`${site.name} sends Chicago-area rental companies event orders with the items and quantities already listed. We agree terms with each company before the first order, and we pay you for every order. No monthly fees and no exclusivity.`}
        actions={
          <>
            <a href="#apply" className="btn-primary">Email us to join</a>
            <a href="#terms" className="btn-ghost">See the terms</a>
          </>
        }
        media={<Figure {...scenes.midnightLongTable} ratio="4/5" priority sizes="(max-width: 1024px) 100vw, 40vw" className="mx-auto max-w-md" />}
      />

      <Section eyebrow="Why partners join" title="New customers you don't pay to find">
        <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {reasons.map((r) => (
            <li key={r.title} className="card p-7">
              <span className="grid h-12 w-12 place-items-center rounded-full bg-gold-soft text-gold">
                <Icon name={r.icon} size={24} />
              </span>
              <h3 className="display-3 mt-5">{r.title}</h3>
              <p className="mt-3 leading-7 text-muted">{r.text}</p>
            </li>
          ))}
        </ul>
        <Callout kind="tip" title="Compare it with what you pay now" className="mt-8">
          A featured directory listing costs every month whether it books or not, and search ads charge for every
          click. With us there is no monthly fee and no charge for enquiries. We agree terms with you before the first order.
        </Callout>
      </Section>

      <Section tone="sand" eyebrow="How it works" title="From enquiry to delivery">
        <StepFlow
          steps={steps}
          caption={`How rental partners work with ${site.name}: email us, share a price sheet, receive itemized enquiries with a quote ID, then deliver orders we pay for.`}
        />
        <p className="mt-8 max-w-3xl leading-7 text-muted">
          See what customers see: the <Link href="/rentals" className="link-line">rental catalog</Link>, the{" "}
          <Link href="/quote" className="link-line">quote builder</Link>, <Link href="/how-it-works" className="link-line">how booking works</Link>,
          the <Link href="/booking-promise" className="link-line">Booking Promise</Link> and the{" "}
          <Link href="/chair-rentals" className="link-line">areas we serve</Link>.
        </p>
      </Section>

      <Section eyebrow="An example" title="What one order looks like">
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="card p-7">
            <p className="text-sm text-muted">A sample order (not a real customer). The email you get, subject line:</p>
            <p className="mt-1 font-medium">Availability: Saturday, June 12, Naperville, 150 guests</p>
            <ul className="mt-5 space-y-2 leading-7 text-muted">
              <li>Wedding reception at a banquet hall, ground floor, loading dock</li>
              <li>{sample?.highlights.slice(0, 3).join(", ") ?? "Chairs, tables and linens"}</li>
              <li>Delivery Friday after 2 pm, pickup Sunday morning</li>
            </ul>
            <p className="mt-5 leading-7">You reply <strong>yes</strong>, <strong>no</strong> or <strong>yes with changes</strong>. A no costs nothing.</p>
          </div>
          <div className="card p-7">
            <h3 className="display-3">Who pays what on that order</h3>
            <dl className="mt-5 divide-y divide-line">
              <div className="flex justify-between gap-4 py-3"><dt className="text-muted">The customer pays</dt><dd className="font-medium">Us, at our own prices</dd></div>
              <div className="flex justify-between gap-4 py-3"><dt className="text-muted">We pay you</dt><dd className="font-medium">The rates we agreed, plus your delivery and setup charges</dd></div>
              <div className="flex justify-between gap-4 py-3"><dt className="text-muted">If you turn an order down</dt><dd className="font-medium">No charge</dd></div>
            </dl>
            <p className="mt-4 text-sm text-muted">You see what we&apos;ll pay you before you say yes.</p>
          </div>
        </div>
      </Section>

      <Section tone="sand" eyebrow="Compare" title="What you pay now to find customers">
        <div className="overflow-x-auto rounded-2xl border border-line bg-surface">
          <table className="w-full min-w-[36rem] text-left">
            <thead className="border-b border-line text-sm text-muted">
              <tr><th className="px-5 py-3 font-medium">Where customers come from</th><th className="px-5 py-3 font-medium">Typical cost</th><th className="px-5 py-3 font-medium">When you pay</th></tr>
            </thead>
            <tbody className="divide-y divide-line">
              {compare.map(([k, cost, when], i) => (
                <tr key={k} className={i === compare.length - 1 ? "bg-gold-soft" : ""}>
                  <th scope="row" className="px-5 py-4 font-medium">{k}</th>
                  <td className="px-5 py-4 leading-7 text-muted">{cost}</td>
                  <td className="px-5 py-4 leading-7 text-muted">{when}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-4 text-sm text-muted">Directory, app and ad costs are ranges other rental and event companies report paying. Your own costs may differ.</p>
      </Section>

      <Section id="terms" eyebrow="Founding Partner terms" title="Terms we agree with you">
        <dl className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">
          {terms.map(([k, v]) => (
            <div key={k} className="grid gap-1 px-5 py-4 sm:grid-cols-[14rem_1fr] sm:gap-6 sm:px-6">
              <dt className="font-medium">{k}</dt>
              <dd className="leading-7 text-muted">{v}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-6 leading-7 text-muted">
          Every term fits on one page you can print or forward:{" "}
          <Link href="/partners/terms" className="link-line">read the one-page partner terms</Link>.
        </p>
      </Section>

      <Section eyebrow="What we need from you" title="Five things to get started">
        <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {asks.map((r) => (
            <li key={r.title} className="card p-6">
              <span className="grid h-11 w-11 place-items-center rounded-full bg-gold-soft text-gold">
                <Icon name={r.icon} size={22} />
              </span>
              <h3 className="mt-4 font-medium">{r.title}</h3>
              <p className="mt-2 leading-7 text-muted">{r.text}</p>
            </li>
          ))}
        </ul>
      </Section>

      <Section id="apply" tone="sand" eyebrow="Join us" title="Want to join? Email us" intro="Send us a few details and we'll reply within one business day.">
        <EmailUs
          subject="Rental partner"
          button="Email us to join"
          items={["Company name and website", "What you rent", "Areas you deliver to", "Price list, or a link to it", "Contact person and phone number"]}
          note={<>To have an item or price taken off our site, write to the same address and we&apos;ll do it within {T.removalDays} business days. Free to join, with no monthly fee. If you don&apos;t have a price list ready, you can fill in <a href="/dl/vendor-onboarding/price-list-template.csv" download className="link">our template</a>.</>}
        />
      </Section>

      <Section eyebrow="Questions" title="Partner FAQ">
        <FaqList faqs={faqs} className="max-w-3xl" />
        <p className="mt-8 text-sm text-muted">
          More answers on the <Link href="/partners/faq" className="link">full partner FAQ</Link>, and{" "}
          <Link href="/partners/terms" className="link">one-page partner terms</Link>.
        </p>
      </Section>
    </>
  );
}
