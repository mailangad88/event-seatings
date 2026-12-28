import type { Metadata } from "next";
import { QuoteForm, type QuoteItem, type StarterPreset } from "@/components/QuoteForm";
import { EventPlanner } from "@/components/planner/EventPlanner";
import { SavedListNotice } from "@/components/SavedListNotice";
import { ideaScene } from "@/components/party-ideas/parts";
import { getIdea, plannerIdeas } from "@/data/party-ideas";
import { rentalAlt, rentalImagePath, similarAlt } from "@/components/rentals/RentalVisual";
import { similarPhoto } from "@/data/similar-photo";
import { Figure, FaqList, JsonLd, PageHero, StepFlow, type Faq } from "@/components/ui";
import { getLiveVisibleCatalogItems } from "@/lib/catalog-live";
import { events, getEventPreset, getLook, looks } from "@/data/quote-presets";
import { imagesFor, rentalImage } from "@/data/rental-images";
import { isPhotoFirst, photosForItem } from "@/data/stock-photos";
import { toPublicItem, usd } from "@/lib/catalog-types";
import { ORDER_MINIMUM } from "@/lib/fees";
import { scenes } from "@/lib/scenes";
import { site } from "@/lib/site";
import { readyPackages } from "@/lib/packages";
import { seo } from "@/lib/seo";
import { resolveItemId } from "@/lib/legacy-item-ids";

export const metadata: Metadata = seo({
  title: "Event Rental Quote: Chairs, Tables, Linens & More",
  description: `Build your event rental list and send it to us for a price. Chairs, tables, linens, tableware, tents and more for weddings and events in ${site.market} and the suburbs.`,
  alternates: { canonical: "/quote" },
});

const faqs: Faq[] = [
  {
    q: "How is my quote put together?",
    a: "We price your list for your date and venue, then add delivery, setup, damage waiver and tax. You'll see the full breakdown in the proposal we send you, usually within one business day.",
  },
  {
    q: "Do I pay anything when I send a quote request?",
    a: "No. Sending the form only saves your list. Nothing is charged or reserved until you approve a final proposal.",
  },
  {
    q: "Who delivers and sets up the rentals?",
    a: `We coordinate delivery and setup through our vetted rental partners across ${site.market} and the suburbs, so you deal with one team for chairs, tables, linens and the rest of your list.`,
  },
  {
    q: "How fast will I hear back?",
    a: "Usually within one business day. If you'd like to talk it through sooner, you can book a free 15-minute call after you send your list.",
  },
  {
    q: "What if I don't see an item I need?",
    a: "Add it to the notes. We source most event rentals, from tents and dance floors to specialty linens and lounge furniture.",
  },
  {
    q: "Is there a minimum order?",
    a: `Our delivery partners set a ${usd(ORDER_MINIMUM, 0)} minimum for coordinated delivery and setup. That doesn't stop you from sending a smaller request: tell us what you need and we'll tell you what's possible for your order and address.`,
  },
  {
    q: "How many chairs and tables do I need?",
    a: "Enter your guest count and the builder suggests quantities: one chair and place setting per guest, and one 60-inch round per eight guests. Adjust anything you like.",
  },
];

const steps = [
  { title: "Pick your rentals", text: "Choose items and quantities for your event.", icon: "chair" as const },
  { title: "Send your list", text: "Add your date and venue. No payment, no commitment.", icon: "calendar" as const },
  { title: "Get a confirmed proposal", text: "We check availability for your date, usually within a day.", icon: "quote" as const },
  { title: "Delivered and set up", text: "Everything arrives, gets set up and is picked up after.", icon: "truck" as const },
];

export default async function QuotePage(props: PageProps<"/quote">) {
  const sp = await props.searchParams;
  const catalogItems = await getLiveVisibleCatalogItems();
  const str = (v: unknown) => (typeof v === "string" ? v : undefined);
  const list = (v: unknown) => str(v)?.split(",") ?? [];
  const ids = new Set(catalogItems.map((i) => i.id));

  // Home page "Shop the look" and event tiles pass ?look= or ?event= to start from a typical list.
  const preset = getLook(str(sp.look)) ?? getEventPreset(str(sp.event));

  // Old links pass chair slugs (?chairs=ghost,bentwood); catalog pages pass ids (?items=round-60).
  const initial = [
    ...list(sp.chairs).map((s) => catalogItems.find((i) => i.chairSlug === s)?.id),
    ...list(sp.items).map(resolveItemId),
  ].filter((id): id is string => !!id && ids.has(id));

  const guestsParam = Math.min(5000, Math.max(0, Math.floor(Number(sp.guests) || 0)));
  const guests = guestsParam || (preset ? 100 : 0);
  // Where the visitor clicked through from, saved on the lead as the form source.
  const from = (str(sp.from) ?? (preset && `${str(sp.look) ? "look" : "event"}-${preset.id}`))
    ?.replace(/[^\w-]/g, "")
    .slice(0, 60);

  // Only customer-safe fields reach the browser; vendor names and costs stay on the server.
  // The ~2,500 non-featured inventory rows are sent lean (no description, image only when rendered)
  // to keep the page payload small.
  const items: QuoteItem[] = catalogItems.map((i) => {
    // Items with an accurate real photo show it instead of their 3D render (and drop render colour swatches).
    const photoFirst = isPhotoFirst(i.id) && !rentalImage(i.id)?.ai;
    const own = photoFirst ? undefined : (i.image ?? rentalImage(i.id)?.src ?? rentalImagePath(i.id, i.categoryId));
    // No photo of its own: the studio photo of the same kind of piece, labelled "Similar item" on the card.
    const similar = own || i.chairSlug ? undefined : similarPhoto(i);
    const image = own ?? similar?.src;
    const variants = (photoFirst ? [] : imagesFor(i.id))
      .filter((img) => img.kind === "variant" && img.variant)
      .map((img) => ({ key: img.variant!, label: img.variant!.replace(/-/g, " "), src: img.src, alt: img.alt }));
    // price dropped here: the planner/builder never show or need it (the server recomputes the
    // real price from id + qty when a quote request is submitted), so it never reaches the browser.
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { price, ...pub } = toPublicItem(i);
    const item: QuoteItem = {
      ...pub,
      ...(!i.featured && { description: undefined }),
      categoryId: i.categoryId,
      featured: i.featured,
      image,
      imageAlt: similar ? similarAlt(similar, i.name) : image ? (i.imageAlt ?? rentalImage(i.id)?.alt ?? rentalAlt(i.name, i.specs)) : undefined,
      ...(similar && { similar: true }),
      // No render: a real photo of the same item type (sent as a short key; the client builds the URL).
      ...(!image && !i.chairSlug && photosForItem(i).matched && { photo: photosForItem(i).photos[0].key }),
      // Rendered colour/finish options, shown as swatches on the item card.
      ...(variants.length > 0 && { variants }),
    };
    // Drop empty fields: React serializes each undefined key as "$undefined", which adds up over 2,500 items.
    return Object.fromEntries(Object.entries(item).filter(([, v]) => v !== undefined && v !== "")) as QuoteItem;
  });

  // Starter lists shown as tappable cards: the three home page looks (with their tablescape renders) and event types.
  const lookScene = { "blush-garden": scenes.blushGarden, "midnight-gold": scenes.midnightGold, "gilded-ivory": scenes.gildedIvory } as const;
  const starters: StarterPreset[] = [
    ...looks.map((l) => {
      const sc = lookScene[l.id as keyof typeof lookScene];
      return { ...l, kind: "look" as const, image: sc && { src: sc.src, alt: sc.alt } };
    }),
    ...events.map((e) => ({ ...e, kind: "event" as const })),
  ].map((st) => ({ ...st, lines: st.lines.filter((l) => ids.has(l.id)) }));

  const hero = scenes.gildedIvory;

  // The step-by-step planner is the default. Links that already know what they want (?items=, ?chairs=, ?look=)
  // and "browse the full catalog" (?browse=1) open the full builder instead. ?event= starts the planner at that occasion.
  const eventId = str(sp.event);
  const plannerEvent = eventId === "gala" ? "corporate" : eventId;
  const planner = !str(sp.browse) && !str(sp.look) && initial.length === 0;
  // Party ideas shown as picks on the planner's Add-ons step; ?idea=<slug> (from /party-ideas pages) preselects one.
  const ideaOptions = plannerIdeas().map((i) => {
    const sc = ideaScene(getIdea(i.slug)!.scene, i.alt);
    return { ...i, image: sc.src };
  });
  const ideaParam = str(sp.idea)?.replace(/[^\w-]/g, "");

  return (
    <>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "OfferCatalog",
          name: `${site.name} event rental catalog`,
          itemListElement: items.slice(0, 60).map((i) => ({
            "@type": "Offer",
            itemOffered: { "@type": "Product", name: i.name, category: i.category },
            // No price shown publicly (quoted per order); priceSpecification satisfies schema.org's
            // Offer requirement without a number, same as the validity check in scripts/seo-audit.mjs.
            priceCurrency: "USD",
            priceSpecification: { "@type": "UnitPriceSpecification", priceCurrency: "USD", valueAddedTaxIncluded: false },
            areaServed: site.market,
          })),
        }}
      />
      <PageHero
        eyebrow={planner ? "Free event planner" : "Request a quote"}
        title={planner ? "Plan your event in a few taps" : "Build your event rental list"}
        intro={
          planner ? (
            <>
              Tell us the occasion, guest count and style, or pick a ready-made package. We&apos;ll build your rental list
              with pictures<span className="hidden sm:inline">, then give you a free plan: checklist, floor plan and budget</span>.
              No payment, no commitment.
            </>
          ) : (
          <>
            Pick chairs, tables, linens, tableware and more and set quantities. Send it when
            you&apos;re ready and we&apos;ll confirm availability and price with a personal proposal. No payment, no commitment.
          </>
          )
        }
        breadcrumbs={[{ name: "Get a quote", href: "/quote" }]}
        // Hidden on phones: the builder below is full of pictures, and the hero image pushed it off the first screen.
        media={<div className="hidden lg:block"><Figure src={hero.src} alt={hero.alt} caption={hero.caption} width={hero.width} height={hero.height} ratio="4/3" priority /></div>}
      />

      <div className="container-x section-y">
        {planner ? (
          <>
          <SavedListNotice />
          <EventPlanner
            items={items.filter((i) => i.featured)}
            initialEvent={plannerEvent}
            from={str(sp.from)?.replace(/[^\w-]/g, "").slice(0, 40)}
            ideas={ideaOptions}
            initialIdea={ideaParam}
            initialGuests={guestsParam || undefined}
            initialSetting={str(sp.setting)}
            initialStyle={str(sp.style)}
            packages={readyPackages.map((p) => ({
              id: p.id,
              name: p.name,
              event: p.event,
              setting: p.setting,
              style: p.style,
              guests: p.guests,
              image: p.image,
              alt: p.alt,
              href: p.href,
              styleName: p.styleName,
              settingName: p.settingName,
            }))}
          />
          </>
        ) : (
        <div>
          {!str(sp.look) && initial.length === 0 && (
            <p className="mb-6 text-sm text-muted">
              Not sure what you need? <a href="/quote" className="text-accent underline">Use the step-by-step planner</a>.
            </p>
          )}
          <QuoteForm
            items={items}
            initialItems={initial}
            initialGuests={guests}
            starters={starters}
            initialPreset={preset?.id}
            from={from}
          />
        </div>
        )}

        <section className="mt-24" aria-labelledby="quote-next">
          <p className="eyebrow">After you send it</p>
          <h2 id="quote-next" className="display-2 mt-3">What happens next</h2>
          <StepFlow steps={steps} className="mt-10" caption="How a quote works: pick rentals, send your list, get a proposal, delivered and set up." />
        </section>

        <section className="mt-24" aria-labelledby="quote-faq">
          <p className="eyebrow">Questions</p>
          <h2 id="quote-faq" className="display-2 mt-3">Before you send your list</h2>
          <FaqList faqs={faqs} className="mt-8 max-w-3xl" />
        </section>
      </div>
    </>
  );
}
