import Image from "next/image";
import type { Metadata } from "next";
import Link from "@/components/Link";
import { AddToQuoteButton } from "@/components/AddToQuoteButton";
import { AvailabilityHint } from "@/components/AvailabilityHint";
import { notFound, redirect } from "next/navigation";
import { CallCta } from "@/components/CallCta";
import { RecentlyViewedStrip } from "@/components/RecentlyViewedStrip";
import { RecordRecentlyViewed } from "@/components/RecordRecentlyViewed";
import { SaveIdea } from "@/components/myevents/SaveIdea";
import { RentalVisual, rentalAlt, rentalImagePath } from "@/components/rentals/RentalVisual";
import { Breadcrumb, Faqs, JsonLd, RentalCard, faqJsonLd, itemHref } from "@/components/rentals/parts";
import { canonicalItem, catalogItems, customerPrice, getCatalogItem, visibleCatalogItems, type CatalogItem } from "@/data/catalog";
import { getCategory } from "@/data/catalog-products";
import { categoryPhotos, isPhotoFirst, photosForItem, stockAlt, stockImageJsonLd, stockSrc } from "@/data/stock-photos";
import { imagesFor, originalImage, rentalImage, rentalImageJsonLd, soloImage, styledImage } from "@/data/rental-images";
import { ExampleChip, PhotoCredit, StockImg } from "@/components/rentals/StockPhoto";
import { PriceDisclaimer } from "@/components/ui";
import { site } from "@/lib/site";
import { seo } from "@/lib/seo";
import { defaultVisualRisk } from "@/lib/visual-risk";

// About 2,560 item pages. The featured items and the categories people browse most are built ahead; every other
// item renders in full on its first visit and is then cached like a built page (ISR), so it still returns a 200
// with the whole page for visitors and search engines. Ids that aren't in the catalog still 404 (see `load`).
const PREBUILT_CATEGORIES = new Set(["chairs", "tables", "linens", "tents"]);
export function generateStaticParams() {
  return visibleCatalogItems
    .filter((i) => i.featured || PREBUILT_CATEGORIES.has(i.categoryId))
    .map((i) => ({ category: i.categoryId, item: i.id }));
}

async function load(props: PageProps<"/rentals/[category]/[item]">) {
  const { category, item } = await props.params;
  const i = getCatalogItem(item);
  return i && i.categoryId === category ? i : undefined;
}

const unitLabel = (i: CatalogItem) => (i.unit === "each" ? "each" : i.unit);
// Item names are used as written mid-sentence ("Rent a Stainless Steel Table"). Lowercasing them broke
// brand and style names (Igloo, Americana, Imperial Onyx) and left half-lowercased names before.
const lower = (s: string) => s;
/** "a" or "an" for a phrase: "an oblong table", "an 8' banquet table", "a uniform cover". */
const article = (s: string) => (/^(8|11|18)\b|^(?!one|uni|use|eu)[aeiou]/i.test(s) ? "an" : "a");
const withArticle = (s: string) => `${article(s)} ${s}`;

// Names shared by several items (sizes or finishes of one product) get their specs in the title,
// so every page has a unique title in search results.
const nameCounts = catalogItems.reduce((m, x) => m.set(x.name, (m.get(x.name) ?? 0) + 1), new Map<string, number>());
const titleName = (i: CatalogItem) => {
  if ((nameCounts.get(i.name) ?? 0) < 2 || !i.specs) return i.name;
  // The spec goes first so it survives when a long title is cut to fit search results.
  const raw = i.specs.replace(/^group:\s*/i, "");
  const spec = raw.length > 40 ? `${raw.slice(0, 38).replace(/[\s,;]+\S*$/, "")}…` : raw;
  return `${spec} ${i.name}`;
};
const plural = (s: string) => (/(s|x|ch|sh)$/.test(s) ? `${s}es` : `${s}s`);

const wc = (s: string) => s.split(/\s+/).filter(Boolean).length;

/**
 * The rest of the direct answer under the H1: the item description, then planning facts until the
 * answer reaches about 40-60 words (what the SEO audit checks for answer engines).
 */
function answerExtras(i: CatalogItem): string {
  const qty = i.perGuest ? Math.max(i.minQty ?? 1, Math.ceil(100 * i.perGuest)) : 0;
  const extras = [
    i.description ?? "",
    qty ? `A 100-guest event needs about ${qty.toLocaleString()}.` : "",
    i.minQty ? `The minimum order is ${i.minQty}.` : "",
    "Delivery, setup and pickup are added to the same itemized quote, and the quote is free.",
    `Delivered, set up and picked up across ${site.market} and the suburbs.`,
  ].filter(Boolean);
  let out = "";
  const lead = 12; // words in "Rent a … in Chicago and the suburbs for $x each."
  for (const e of extras) {
    if (wc(out) + lead >= 40 && wc(out) + wc(e) + lead > 60) break;
    out = out ? `${out} ${e}` : e;
  }
  return out;
}

export async function generateMetadata(props: PageProps<"/rentals/[category]/[item]">): Promise<Metadata> {
  const i = await load(props);
  if (!i || i.hidden) return {};
  const img = isPhotoFirst(i.id) && !rentalImage(i.id)?.ai ? undefined : rentalImagePath(i.id, i.categoryId);
  const real = photosForItem(i);
  const og = img
    ? { url: img, alt: rentalAlt(i.name, i.specs, i.id) }
    : real.matched
      ? { url: stockSrc(real.photos[0], 1200, 630), width: 1200, height: 630, alt: stockAlt(real.photos[0], i.name, true, site.market) }
      : undefined;
  return seo({
    title: `${titleName(i)} Rental ${site.market}: Get a Free Quote`,
    description: `Rent ${withArticle(lower(titleName(i)))} in ${site.market} and the suburbs. ${i.specs}. ${i.description} Delivery and setup available, with your price in a free quote.`,
    alternates: { canonical: itemHref(canonicalItem(i)) },
    ...(og && { openGraph: { images: [og] } }),
  });
}

/** Quantities to show in the "how many" table: by guest count when the item scales with guests. */
function quantityRows(i: CatalogItem) {
  if (i.perGuest) {
    return [50, 100, 150, 200, 250].map((g) => {
      const qty = Math.max(i.minQty ?? 1, Math.ceil(g * i.perGuest!));
      return { label: `${g} guests`, qty };
    });
  }
  const base = i.minQty ?? 1;
  const steps = customerPrice(i) >= 100 ? [1, 2, 3, 4] : customerPrice(i) >= 10 ? [1, 5, 10, 20] : [25, 50, 100, 200];
  return steps.map((n) => {
    const qty = Math.max(n, base);
    return { label: i.unit === "each" ? `${qty} ${qty === 1 ? "unit" : "units"}` : `${qty} × ${i.unit.replace(/^per /, "")}`, qty };
  });
}

function itemFaqs(i: CatalogItem) {
  const c = getCategory(i.categoryId)!;
  const faqs = [
    {
      q: `How much does it cost to rent ${withArticle(lower(i.name))} in ${site.market}?`,
      a: `It depends on quantity and your date, so we price it in a free quote. On top of the rental rate, delivery, setup, a damage waiver and Illinois sales tax are itemized on the same quote before you book. Multi-day rentals are quoted on request.`,
    },
  ];
  if (i.perGuest) {
    const qty100 = Math.max(i.minQty ?? 1, Math.ceil(100 * i.perGuest));
    faqs.push({
      q: `How many ${plural(lower(i.name))} do I need for 100 guests?`,
      a: `About ${qty100}. Add 5-10% spares for anything guests handle, such as plates, glasses and napkins.`,
    });
  }
  faqs.push(
    {
      q: `Can you deliver ${withArticle(lower(i.name))} to my venue?`,
      a: `Yes. We arrange delivery, setup and pickup anywhere in ${site.marketLong}, including ${site.serviceArea.slice(1, 6).join(", ")} and nearby towns. Tell us about stairs, elevators or load-in windows and we include them in the quote.`,
    },
    {
      q: `How far ahead should I reserve?`,
      a: `For May to October weekends, reserve 2-4 months ahead; tents, specialty chairs and dance floors go first. For other dates, 2-4 weeks is usually enough. Your quote holds nothing until you approve it.`,
    },
    ...c.faqs.slice(0, 2),
  );
  return faqs;
}

export default async function ItemPage(props: PageProps<"/rentals/[category]/[item]">) {
  const i = await load(props);
  if (!i) notFound();
  // Hidden items (sole-sourced from a vendor outside the service area) keep their data for saved
  // quotes/leads, but an old link to the page itself goes to the category instead of showing it.
  if (i.hidden) redirect(`/rentals/${i.categoryId}`);
  const c = getCategory(i.categoryId)!;
  // Static catalog photos are representative until admin swaps in a real partner photo for this item
  // in /admin/catalog (src/lib/catalog-overrides.ts imageType), which takes effect at the next deploy
  // the same as any other catalog edit to this page.
  const imageType = "representative" as const;
  const visualRisk = defaultVisualRisk(i.categoryId);
  const price = customerPrice(i);
  const rows = quantityRows(i);
  const faqs = itemFaqs(i);
  // Related: the next items in the same category (wrapping round), so every item links to different
  // neighbours instead of every page showing the same first four.
  const siblings = visibleCatalogItems.filter((x) => x.categoryId === i.categoryId);
  const at = siblings.findIndex((x) => x.id === i.id);
  const related = [1, 2, 3, 4].map((n) => siblings[(at + n) % siblings.length]).filter((x, n, a) => x.id !== i.id && a.indexOf(x) === n);
  const pageUrl = `${site.url}${itemHref(i)}`;
  const img = isPhotoFirst(i.id) && !rentalImage(i.id)?.ai ? undefined : rentalImagePath(i.id, i.categoryId);
  // Real event photos: the same item type when we have it, otherwise general photos of the category.
  const real = photosForItem(i);
  const gallery = (real.matched ? real.photos : categoryPhotos(i.categoryId)).slice(0, 3);
  const galleryAlt = (p: (typeof gallery)[number]) => stockAlt(p, i.name, real.matched, site.market);
  // The hero is the realistic product photo; the event scene and the single-piece shot come second.
  const lead = rentalImage(i.id);
  const sceneImg = styledImage(i.id);
  const scene = sceneImg && sceneImg.src !== lead?.src ? sceneImg : undefined;
  const solo = soloImage(i.id);
  const plain = !scene && sceneImg ? originalImage(i.id) : undefined;
  // One photo row under the hero, three at most, all the same shape. Our own pictures when we have them;
  // example photos only when we don't, so one row never mixes two different photo styles.
  const own = [scene, solo, plain].filter((m): m is NonNullable<typeof m> => !!m).slice(0, 3);
  const shownStock = own.length ? [] : gallery.slice(0, 3);

  const jsonLd = [
    {
      "@context": "https://schema.org",
      "@type": "Product",
      name: `${i.name} rental`,
      description: `${i.description} ${i.specs}.`,
      url: pageUrl,
      category: `${c.name} rental`,
      brand: { "@type": "Brand", name: site.name },
      image: [
        ...(img
          ? rentalImage(i.id)
            ? imagesFor(i.id).map((m) => rentalImageJsonLd(m))
            : [{ "@type": "ImageObject", url: `${site.url}${img}`, caption: rentalAlt(i.name, i.specs, i.id) }]
          : []),
        ...own.map((m) => rentalImageJsonLd(m)),
        ...shownStock.map((p) => stockImageJsonLd(p, galleryAlt(p))),
      ],
      offers: {
        "@type": "Offer",
        availability: "https://schema.org/InStock",
        businessFunction: "http://purl.org/goodrelations/v1#LeaseOut",
        areaServed: site.serviceArea.map((name) => ({ "@type": "City", name })),
        seller: { "@id": `${site.url}/#business` },
        url: pageUrl,
        priceCurrency: "USD",
        // No price shown publicly (quoted per order); priceSpecification satisfies schema.org's
        // Offer requirement without a number, same as the validity check in scripts/seo-audit.mjs.
        priceSpecification: { "@type": "UnitPriceSpecification", priceCurrency: "USD", valueAddedTaxIncluded: false },
      },
    },
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Home", item: site.url },
        { "@type": "ListItem", position: 2, name: "Rentals", item: `${site.url}/rentals` },
        { "@type": "ListItem", position: 3, name: c.name, item: `${site.url}/rentals/${c.id}` },
        { "@type": "ListItem", position: 4, name: i.name, item: pageUrl },
      ],
    },
    faqJsonLd(faqs),
  ];

  const facts: [string, string][] = [
    ["Specs", i.specs],
    ...(i.unit === "each" ? [] : ([["Priced", unitLabel(i)]] as [string, string][])),
    ["Category", c.name],
    ...(i.minQty ? ([["Minimum", `${i.minQty} ${i.unit === "each" ? "" : i.unit}`.trim()]] as [string, string][]) : []),
    ...(i.perGuest
      ? ([["Suggested", i.perGuest >= 1 ? `${i.perGuest} per guest` : `About ${Math.ceil(i.perGuest * 100)} per 100 guests`]] as [string, string][])
      : []),
    ["Delivery", `Across ${site.marketLong}`],
  ];

  return (
    <>
      <div className="container-x py-14">
        <JsonLd data={jsonLd} />
        <RecordRecentlyViewed item={{ id: i.id, name: i.name, price, unit: unitLabel(i), href: itemHref(i), image: img }} />
        <Breadcrumb trail={[{ name: "Rentals", href: "/rentals" }, { name: c.name, href: `/rentals/${c.id}` }, { name: i.name }]} />

        <div className="mt-10 grid gap-12 md:grid-cols-[1.1fr_1fr] md:gap-20">
          <div className="relative md:sticky md:top-32 md:self-start">
            <RentalVisual item={i} priority photoWidth={720} className="aspect-square" sizes="(max-width: 768px) 100vw, 50vw" />
            {img && (
              <SaveIdea idea={{ src: img, alt: rentalAlt(i.name, i.specs, i.id), caption: i.name, href: `/rentals/${c.id}/${i.id}` }} className="absolute top-3 right-3 z-10" />
            )}
            {imageType === "representative" &&
              (visualRisk === "high" ? (
                <p className="mt-3 rounded-lg bg-gold-soft px-4 py-3 text-sm leading-6 text-ink">
                  <strong className="font-medium">Style inspiration</strong> &middot; Multiple local options available; we&rsquo;ll
                  send exact photos of what&rsquo;s available on your date.
                </p>
              ) : (
                <p className="mt-3 text-xs leading-5 text-muted">
                  Representative image. Exact finish and real inventory photos for your date are confirmed with your
                  custom quote.
                </p>
              ))}
          </div>
          <div className="md:py-4">
            <p className="font-heading font-semibold text-lg text-gold">{c.name} rental · {site.market}</p>
            <h1 className="display-1 mt-4">{i.name}</h1>
            <p className="mt-6 text-lg leading-8" data-answer>
              Rent {withArticle(lower(i.name))} in {site.market} and the suburbs. {answerExtras(i)}
            </p>

            <div className="mt-8 flex items-baseline gap-3 border-y border-line py-5">
              <span className="headline text-2xl">Get your price in a free quote</span>
            </div>

            <div className="mt-8 flex flex-wrap gap-4">
              <AddToQuoteButton id={i.id} minQty={i.minQty} perGuest={!!i.perGuest} from={`item-${i.id}`} />
            </div>
            <AvailabilityHint />
            <div className="mt-6 rounded-xl border border-line bg-surface p-5 text-sm">
              <p className="font-medium">What&apos;s in your quote</p>
              <p className="mt-2 leading-6 text-muted">
                Your quote itemizes the rental, delivery fee, setup fee, teardown fee, a damage waiver and Illinois
                sales tax, and is labeled as an estimate until you approve it for your date and venue. Delivery is one
                charge per order, so it shrinks per item as your list grows.
              </p>
              <PriceDisclaimer className="mt-2" vendorLink />
            </div>

            <dl className="mt-10 border-t border-line text-sm">
              {facts.map(([k, v]) => (
                <div key={k} className="grid grid-cols-[130px_1fr] gap-4 border-b border-line py-4">
                  <dt className="text-xs tracking-[0.2em] text-muted uppercase">{k}</dt>
                  <dd>{v}</dd>
                </div>
              ))}
            </dl>
            {i.chairSlug && (
              <p className="mt-6 text-sm">
                <Link href={`/chairs/${i.chairSlug}`} className="link-line">
                  See finishes, styling and 3D view
                </Link>
              </p>
            )}
            <p className="mt-8 text-sm leading-7 text-muted">
              Our vetted Chicago partners deliver, set up and pick up the {i.name.toLowerCase()} on your event day, so you are not driving to a warehouse or returning it yourself.
              {i.minQty && i.minQty > 1 ? ` Orders start at ${i.minQty} ${i.unit === "each" ? "units" : i.unit.replace(/^per /, "")}.` : ""} Tell us about stairs, elevators, grass or gravel at your venue
              and we plan the setup around it before your date.
            </p>
          </div>
        </div>

        {own.length + shownStock.length > 0 && (
          <section className="mt-24" aria-labelledby="at-an-event">
            <h2 id="at-an-event" className="display-2">
              {i.name} at an event
            </h2>
            {shownStock.length > 0 && (
              <p className="mt-3 max-w-2xl text-sm text-muted">
                Example photos help you picture it. The exact piece and finish can differ, so ask
                for a photo of the actual item with your quote.
              </p>
            )}
            <div className="mt-8 grid gap-6 sm:grid-cols-3">
              {own.map((m) => (
                <figure key={m.src}>
                  <div className="media relative aspect-[4/3] overflow-hidden">
                    <Image src={m.src} alt={m.alt} fill unoptimized={m.src.endsWith(".svg") || /^https?:/.test(m.src)} sizes="(max-width: 640px) 100vw, 50vw" className="object-cover" />
                  </div>
                  <figcaption className="mt-2 text-xs text-muted">{m.caption}</figcaption>
                </figure>
              ))}
              {shownStock.map((p) => (
                <figure key={p.key}>
                  <div className="media relative aspect-[4/3] overflow-hidden">
                    <StockImg photo={p} alt={galleryAlt(p)} width={480} height={360} />
                    <ExampleChip />
                  </div>
                  <figcaption className="mt-2 text-xs text-muted">
                    {p.alt}. <PhotoCredit photo={p} />
                  </figcaption>
                </figure>
              ))}
            </div>
          </section>
        )}

        <section className="mt-28 max-w-3xl" aria-labelledby="howmany">
          <figure>
            <p className="eyebrow">Quantity</p>
            <h2 id="howmany" className="headline mt-6 text-4xl">
              {i.perGuest ? `How many you need` : "Common order sizes"}
            </h2>
            <figcaption className="mt-3 text-sm text-muted">
              {i.perGuest
                ? "Suggested quantity by guest count. Get your price for any of these in a free quote."
                : "Common quantities for this item. Get your price for any of these in a free quote."}
            </figcaption>
            <table className="mt-6 w-full text-sm">
              <thead>
                <tr className="text-left text-xs tracking-[0.18em] text-muted uppercase">
                  <th className="pb-2 font-medium">{i.perGuest ? "Event size" : "Quantity"}</th>
                  <th className="pb-2 text-right font-medium">Qty</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.label} className="border-t border-line">
                    <td className="py-3">{r.label}</td>
                    <td className="py-3 text-right tabular-nums">{r.qty}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </figure>
        </section>

        <section className="mt-28 max-w-4xl" aria-labelledby="faq">
          <p className="eyebrow">Questions</p>
          <h2 id="faq" className="headline mt-6 mb-8 text-4xl sm:text-5xl">
            {i.name} rental FAQs
          </h2>
          <Faqs faqs={faqs} />
        </section>

        {related.length > 0 && (
          <section className="mt-28" aria-labelledby="related">
            <h2 id="related" className="headline text-4xl">
              More {c.name.toLowerCase()}
            </h2>
            <div className="mt-8 grid grid-cols-2 gap-x-3 gap-y-10 sm:mt-10 sm:gap-x-8 sm:gap-y-14 lg:grid-cols-4">
              {related.map((r) => (
                <RentalCard key={r.id} item={r} />
              ))}
            </div>
            <p className="mt-10">
              <Link href={`/rentals/${c.id}`} className="link-line">
                All {c.name.toLowerCase()}
              </Link>
            </p>
          </section>
        )}

        <RecentlyViewedStrip excludeId={i.id} className="mt-28" />

        {/* Phones: keep the price and "Add to my quote" in reach while reading specs and FAQs. */}
        <div className="sticky bottom-0 z-40 -mx-4 mt-16 flex items-center gap-3 border-t border-line bg-surface/95 py-3 pr-20 pl-4 backdrop-blur md:hidden">
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm">{i.name}</span>
            <span className="text-xs text-muted">Get your price in a free quote</span>
          </span>
          <AddToQuoteButton id={i.id} minQty={i.minQty} perGuest={!!i.perGuest} from={`item-bar-${i.id}`} compact className="btn-primary shrink-0 !px-4 !py-2.5 text-sm" />
        </div>
      </div>
      <div className="mt-24 -mb-32">
        <CallCta title={<>Need help planning your <em className="text-gold">{c.name.toLowerCase()}</em>?</>} source={`item-${i.id}`} />
      </div>
    </>
  );
}
