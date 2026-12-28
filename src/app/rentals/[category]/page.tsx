import type { Metadata } from "next";
import Image from "next/image";
import Link from "@/components/Link";
import { notFound } from "next/navigation";
import { CallCta } from "@/components/CallCta";
import { PlanningLoop } from "@/components/myevents/PlanningLoop";
import { BudgetExample } from "@/components/rentals/BudgetExample";
import { RentalIcon } from "@/components/rentals/RentalIcon";
import { RentalVisual, rentalAlt, rentalImagePath, similarAlt } from "@/components/rentals/RentalVisual";
import { similarPhoto } from "@/data/similar-photo";
import { Breadcrumb, Faqs, JsonLd, RentalCard, Steps, faqJsonLd, itemHref } from "@/components/rentals/parts";
import { PriceList, type PriceListRow } from "@/components/rentals/PriceList";
import { activeCategories, categories, visibleCatalogItems } from "@/data/catalog";
import { getCategory } from "@/data/catalog-products";
import { categoryPhotos, photosForItem, stockAlt, stockImageJsonLd, stockSrc } from "@/data/stock-photos";
import { ExampleChip, PhotoCredit, StockImg } from "@/components/rentals/StockPhoto";
import { sampleBudgets } from "@/data/sample-budgets";
import { categoryScene } from "@/lib/scenes";
import { Icon } from "@/components/ui";
import { site } from "@/lib/site";
import { seo } from "@/lib/seo";

export function generateStaticParams() {
  return categories.map((c) => ({ category: c.id }));
}
export const dynamicParams = false;

const itemsIn = (id: string) => visibleCatalogItems.filter((i) => i.categoryId === id);

export async function generateMetadata(props: PageProps<"/rentals/[category]">): Promise<Metadata> {
  const c = getCategory((await props.params).category);
  if (!c) return {};
  if (c.active === false) {
    return seo({
      title: `${c.name} Rental ${site.market}: Available by Custom Request`,
      description: `${c.name} for events in ${site.market} and the suburbs, sourced through established Chicago-area rental companies for full-event orders. Add it to your quote notes.`,
      alternates: { canonical: `/rentals/${c.id}` },
    });
  }
  const items = itemsIn(c.id);
  const first = items.map((i) => rentalImagePath(i.id, i.categoryId)).find(Boolean);
  const photo = categoryPhotos(c.id)[0];
  const og = first
    ? { url: first, alt: `${c.name} for rent in ${site.market}` }
    : { url: stockSrc(photo, 1200, 630), width: 1200, height: 630, alt: `${photo.alt}: ${c.name} for rent in ${site.market}` };
  return seo({
    title: `${c.name} Rental ${site.market}: Get a Free Quote`,
    description: `${c.name} for rent in ${site.market} and the suburbs: ${c.blurb.toLowerCase()}. ${items.length} options, with sizing guides and FAQs. Get one itemized quote.`,
    alternates: { canonical: `/rentals/${c.id}` },
    openGraph: { images: [og] },
  });
}

export default async function CategoryPage(props: PageProps<"/rentals/[category]">) {
  const c = getCategory((await props.params).category);
  if (!c) notFound();
  if (c.active === false) {
    const name = c.name.toLowerCase();
    const crossSell = activeCategories.slice(0, 6).filter((x) => x.id !== c.id);
    const fallbackFaqs = [
      {
        q: `Can I still rent ${name} through ${site.name}?`,
        a: `Yes. ${c.name} isn&rsquo;t part of our regular browsable catalog right now, so we source it per order through an established Chicago-area rental partner instead of stocking it ourselves. Mention it in your quote notes and we&rsquo;ll add pricing and availability for your date.`,
      },
      ...c.faqs,
      {
        q: `Why isn&rsquo;t ${name} shown as its own category?`,
        a: `We&rsquo;re keeping the main catalog focused on our core rental categories for now. ${c.name} is still something we can arrange, just by custom request rather than a standard listing.`,
      },
    ];
    return (
      <div className="container-x py-14">
        <Breadcrumb trail={[{ name: "Rentals", href: "/rentals" }, { name: c.name }]} />
        <JsonLd data={faqJsonLd(fallbackFaqs)} />
        <div className="mx-auto mt-10 max-w-3xl text-center">
          <div className="mx-auto grid h-24 w-24 place-items-center rounded-2xl bg-gold-soft">
            <RentalIcon category={c.id} className="h-12 w-12 text-gold" title={`${c.name} icon`} />
          </div>
          <p className="eyebrow mt-6">{c.name}</p>
          <h1 className="display-2 mt-4">Available by custom request</h1>
          <p className="answer mt-5 text-lg leading-8 text-muted" data-answer>
            Yes &mdash; {site.name} can still arrange {name} for your Chicago-area event. It isn&rsquo;t part of our
            standard browsable catalog right now, so we source it per order through an established local rental
            partner. Add a note when you request your quote and we&rsquo;ll include pricing and availability for
            your date.
          </p>
          <p className="mt-5 leading-7 text-muted">{c.intro}</p>
          <p className="mt-5 leading-7 text-muted">
            Tell us the guest count, date and venue for your event, and whether you need {name} delivered, set up or
            just picked up, and we&rsquo;ll check it against what our Chicago-area partners have open that week.
            There&rsquo;s no cost to ask, and you&rsquo;re never charged until you approve the itemized quote we send
            back.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-4">
            <Link href="/quote?from=rentals-custom-request" className="btn-primary">
              Start a quote
            </Link>
            <Link href="/rentals" className="btn-ghost">
              Browse what we offer
            </Link>
          </div>
        </div>

        <section className="mx-auto mt-20 max-w-3xl">
          <h2 className="headline text-2xl">Planning {name}</h2>
          <div className="mt-6">
            <Steps steps={c.planning} compact />
          </div>
        </section>

        <section className="mx-auto mt-16 max-w-3xl" aria-labelledby="custom-request-faq">
          <h2 id="custom-request-faq" className="headline text-2xl">
            {c.name} FAQs
          </h2>
          <div className="mt-6">
            <Faqs faqs={fallbackFaqs} />
          </div>
        </section>

        <section className="mx-auto mt-20 max-w-3xl" aria-labelledby="more">
          <h2 id="more" className="headline text-2xl">
            What we do carry
          </h2>
          <ul className="mt-6 flex flex-wrap justify-center gap-3">
            {crossSell.map((x) => (
              <li key={x.id}>
                <Link href={`/rentals/${x.id}`} className="inline-flex items-center gap-3 border border-line px-4 py-3 text-sm hover:border-gold">
                  <RentalIcon category={x.id} className="h-6 w-6 text-gold" />
                  {x.name}
                </Link>
              </li>
            ))}
          </ul>
          <p className="mt-6 text-center text-sm text-muted">
            Or see every town we deliver to on <Link href="/party-rentals" className="underline hover:text-gold">party rentals near you</Link>.
          </p>
        </section>
      </div>
    );
  }
  const items = itemsIn(c.id);
  const featured = items.filter((i) => i.featured);
  const inventory = items.filter((i) => !i.featured);
  const inventoryCount = inventory.length;
  const sections = [...Map.groupBy(inventory, (i) => i.section ?? c.name)].sort((a, b) => a[0].localeCompare(b[0]));
  // Full price list rows, with each item's thumbnail resolved to a plain image URL (or none, for the
  // icon fallback) so the client-side search and sort in PriceList doesn't need the server-only helpers.
  const priceListRows: PriceListRow[] = inventory.map((i) => {
    const own = rentalImagePath(i.id, i.categoryId);
    const similar = own ? undefined : similarPhoto(i);
    const thumb = own || similar ? undefined : photosForItem(i);
    const thumbSrc = own ?? similar?.src ?? (thumb?.matched ? stockSrc(thumb.photos[0], 44) : undefined);
    // A larger version for the hover/long-press zoom; the vendor render and similar-item photo are
    // already full quality, only the stock photo thumbnail needs a bigger fetch.
    const zoomSrc = own ?? similar?.src ?? (thumb?.matched ? stockSrc(thumb.photos[0], 480) : undefined);
    const thumbAlt = own
      ? rentalAlt(i.name, i.specs, i.id)
      : similar
        ? similarAlt(similar, i.name)
        : thumb?.matched
          ? stockAlt(thumb.photos[0], i.name, true, site.market)
          : undefined;
    return {
      id: i.id,
      name: i.name,
      specs: i.specs,
      unit: i.unit,
      href: itemHref(i),
      section: i.section ?? c.name,
      thumbSrc,
      thumbAlt,
      zoomSrc,
    };
  });
  const hero = items.find((i) => rentalImagePath(i.id, i.categoryId));
  const budget = sampleBudgets.find((b) => b.lines.some(([id]) => items.some((i) => i.id === id)));
  const url = `${site.url}/rentals/${c.id}`;
  const photos = categoryPhotos(c.id);
  // Category FAQs from the data, plus two pricing/booking questions every category gets.
  const name = c.name.toLowerCase();
  const faqs = [
    ...c.faqs,
    {
      q: `How much does ${name} rental cost?`,
      a: `It depends on quantity and your date, so we price it in a free quote. On top of the rental, a delivered order adds a delivery fee, a setup fee, a teardown fee, a damage waiver and Illinois sales tax, all itemized on the same quote before you book.`,
    },
    {
      q: `How far ahead should I book ${name} in ${site.market}?`,
      a: `For Saturdays from May to October, book 3 to 6 months ahead, because the most popular items sell out first. Weekday and winter events can often be booked 2 to 4 weeks out. Send a quote and we confirm availability before you pay anything.`,
    },
  ].slice(0, Math.max(c.faqs.length, 5));
  const photoAlt = (p: (typeof photos)[number]) => `${p.alt}: example of ${c.name.toLowerCase()} rentals at a real event (photo by ${p.by} on Unsplash)`;

  const jsonLd = [
    {
      "@context": "https://schema.org",
      "@type": "ItemList",
      name: `${c.name} for rent in ${site.market}`,
      url,
      numberOfItems: items.length,
      itemListElement: items.map((i, n) => ({
        "@type": "ListItem",
        position: n + 1,
        url: `${site.url}${itemHref(i)}`,
        name: i.name,
      })),
    },
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Home", item: site.url },
        { "@type": "ListItem", position: 2, name: "Rentals", item: `${site.url}/rentals` },
        { "@type": "ListItem", position: 3, name: c.name, item: url },
      ],
    },
    faqJsonLd(faqs),
    ...(categoryScene(c.id) || hero ? [] : photos.slice(0, 1)).map((p) => ({ "@context": "https://schema.org", ...stockImageJsonLd(p, photoAlt(p)) })),
  ];

  return (
    <>
      <div className="container-x py-14">
        <JsonLd data={jsonLd} />
        <Breadcrumb trail={[{ name: "Rentals", href: "/rentals" }, { name: c.name }]} />

        <header className="mt-10 grid items-center gap-10 md:grid-cols-[1.5fr_1fr]">
          <div>
            <p className="eyebrow">{c.name} rental · {site.marketLong}</p>
            <h1 className="display-1 mt-6">
              {c.name} <em className="text-gold">rental</em> in {site.market}
            </h1>
            <p className="mt-6 max-w-2xl text-lg leading-8 text-muted">{c.intro}</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <span className="chip">{items.length} options</span>
              <span className="chip">Get your price in a free quote</span>
              <span className="chip">Delivery across {site.marketLong}</span>
            </div>
            <div className="mt-8 flex flex-wrap gap-4">
              <Link href={`/quote?from=rentals-${c.id}`} className="btn-primary">
                Get a {c.name.toLowerCase()} quote
              </Link>
            </div>
          </div>
          {categoryScene(c.id) ? (
            <figure>
              <div className="media relative aspect-[4/3] shadow-lift">
                <Image
                  src={categoryScene(c.id)!.src}
                  alt={categoryScene(c.id)!.alt}
                  fill
                  priority
                  fetchPriority="high"
                  sizes="40vw"
                  className="object-cover"
                />
              </div>
              <figcaption className="mt-3 text-sm text-muted">{categoryScene(c.id)!.caption}</figcaption>
            </figure>
          ) : hero ? (
            <RentalVisual item={hero} priority className="hidden aspect-square md:block" sizes="40vw" />
          ) : (
            <figure>
              <div className="media relative aspect-[4/3] overflow-hidden shadow-lift">
                <StockImg photo={photos[0]} alt={photoAlt(photos[0])} width={720} height={540} priority />
                <ExampleChip />
              </div>
              <figcaption className="mt-3 text-sm text-muted">
                {photos[0].alt}. <PhotoCredit photo={photos[0]} />
              </figcaption>
            </figure>
          )}
        </header>

        <section className="mt-20" aria-labelledby="items">
          <h2 id="items" className="headline text-4xl">
            {c.name} we rent
          </h2>
          <div className="mt-8 grid grid-cols-2 gap-x-3 gap-y-10 sm:mt-10 sm:gap-x-8 sm:gap-y-14 lg:grid-cols-4">
            {featured.map((i) => (
              <RentalCard key={i.id} item={i} />
            ))}
          </div>
        </section>

        {sections.length > 0 && (
          <section className="mt-20" aria-labelledby="full-list">
            <details className="group/fl rounded-2xl border border-line bg-surface p-6 sm:p-8">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-4 [&::-webkit-details-marker]:hidden">
              <span>
                <span className="eyebrow">Full selection</span>
                <span id="full-list" className="display-2 mt-3 block">
                  See all {inventoryCount} more {c.name.toLowerCase()} options
                </span>
              </span>
              <Icon name="plus" size={22} className="shrink-0 text-accent transition-transform group-open/fl:rotate-45" />
            </summary>
            <p className="mt-3 max-w-2xl text-muted">
              {inventoryCount} more styles, sizes and finishes. Add any of these to your quote and we&apos;ll send you the price,
              with delivery, setup, teardown, a damage waiver and tax itemized.
            </p>
            <div className="mt-10">
              <PriceList rows={priceListRows} category={c.id} />
            </div>
            </details>
          </section>
        )}

        <section className="mt-6" aria-labelledby="plan">
          <details className="group/pl rounded-2xl border border-line bg-surface p-6 sm:p-8">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-4 [&::-webkit-details-marker]:hidden">
              <span>
                <span className="eyebrow">Plan it</span>
                <span id="plan" className="display-2 mt-3 block">How many you need and what it costs</span>
              </span>
              <Icon name="plus" size={22} className="shrink-0 text-accent transition-transform group-open/pl:rotate-45" />
            </summary>
            <div className="mt-8">
              <Steps steps={c.planning} />
            </div>
            {budget && (
              <div className="mt-12 max-w-xl">
                <h3 className="display-3 mb-6">Worked example</h3>
                <BudgetExample budget={budget} />
              </div>
            )}
          </details>
        </section>

        <section className="mt-28 max-w-4xl" aria-labelledby="faq">
          <p className="eyebrow">Questions</p>
          <h2 id="faq" className="headline mt-6 mb-8 text-4xl sm:text-5xl">
            {c.name} rental FAQs
          </h2>
          <Faqs faqs={faqs} />
        </section>

        <section className="mt-28" aria-labelledby="more">
          <h2 id="more" className="headline text-3xl">
            Complete your event
          </h2>
          <ul className="mt-8 flex flex-wrap gap-3">
            {categories
              .filter((x) => x.id !== c.id)
              .map((x) => (
                <li key={x.id}>
                  <Link href={`/rentals/${x.id}`} className="inline-flex items-center gap-3 border border-line px-4 py-3 text-sm hover:border-gold">
                    <RentalIcon category={x.id} className="h-6 w-6 text-gold" />
                    {x.name}
                  </Link>
                </li>
              ))}
          </ul>
        </section>
      </div>
      <div className="container-x mt-16">
        <PlanningLoop text={c.name} />
      </div>
      <div className="mt-24 -mb-32">
        <CallCta title={<>Planning {c.name.toLowerCase()} for your <em className="text-gold">event</em>?</>} source={`rentals-${c.id}`} />
      </div>
    </>
  );
}
