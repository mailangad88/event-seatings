import type { Metadata } from "next";
import Link from "@/components/Link";
import { notFound } from "next/navigation";
import { ChairArt } from "@/components/ChairArt";
import { Reveal } from "@/components/Reveal";
import { Breadcrumbs } from "@/components/geo/Breadcrumbs";
import { CallButton, CallCta } from "@/components/geo/CallCta";
import { Emphasis } from "@/components/geo/Emphasis";
import { FaqList } from "@/components/geo/FaqList";
import { JsonLd } from "@/components/geo/JsonLd";
import { RecommendedChairs } from "@/components/geo/RecommendedChairs";
import Image from "next/image";
import { Callout, ReadMore } from "@/components/ui";
import { LaunchOffer } from "@/components/LaunchOffer";
import { sceneFor } from "@/lib/scenes";
import { getChair } from "@/data/chairs";
import { PAYMENT_SCHEDULE } from "@/lib/catalog-types";
import { eventPath, eventTypes, getEventType, locationPath, locations } from "@/data/geo";
import { getPosts } from "@/lib/blog";
import { site } from "@/lib/site";
import { seo } from "@/lib/seo";

export const dynamicParams = false;

export function generateStaticParams() {
  return eventTypes.map((e) => ({ slug: e.slug }));
}

export async function generateMetadata(props: PageProps<"/events/[slug]">): Promise<Metadata> {
  const ev = getEventType((await props.params).slug);
  if (!ev) return {};
  const path = eventPath(ev);
  return seo({
    title: ev.metaTitle,
    description: ev.metaDescription,
    alternates: {
      canonical: path,
      ...(ev.slug === "quinceaneras" && { languages: { "en-US": path, "es-US": "/es/quinceaneras" } }),
      ...(ev.slug === "weddings" && { languages: { "en-US": path, "es-US": "/es/bodas" } }),
    },
    openGraph: { title: `${ev.metaTitle} | ${site.name}`, description: ev.metaDescription, url: path },
  });
}

// Big event types that get the one-quote callout.
const BIG_EVENTS = new Set(["weddings", "south-asian-weddings", "quinceaneras", "galas-fundraisers"]);
// Angad, Dec 28 2026: reserve the free call as the lead CTA for corporate/gala events, not ordinary ones.
const CALL_FIRST_EVENTS = new Set(["corporate-events", "galas-fundraisers"]);

export default async function EventPage(props: PageProps<"/events/[slug]">) {
  const ev = getEventType((await props.params).slug);
  if (!ev) notFound();

  const heroChairs = ev.recommendedChairs.flatMap((r) => {
    const c = getChair(r.slug);
    return c ? [c] : [];
  });
  const posts = (await getPosts()).filter((p) => ev.relatedPosts.includes(p.slug)).slice(0, 3);
  // Lead with Chicago and the county guides, then towns where this event is popular. Capped so the
  // page stays readable now that we cover ~300 areas; the full list lives on /chair-rentals.
  const areas = locations.filter((l) => l.popularEvents.includes(ev.slug) && l.kind !== "county");
  const otherAreas = locations.filter((l) => l.kind === "county" || l.slug === "chicago").filter((l) => !areas.includes(l));
  const shownAreas = [...otherAreas, ...areas].slice(0, 60);
  const others = eventTypes.filter((e) => e.slug !== ev.slug);

  return (
    <>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "Service",
          name: ev.name,
          serviceType: `${ev.shortName} chair rental`,
          description: ev.metaDescription,
          url: `${site.url}${eventPath(ev)}`,
          provider: { "@id": `${site.url}/#business` },
          areaServed: [
            { "@type": "City", name: "Chicago, IL" },
            ...locations.filter((l) => l.kind === "county").map((l) => ({ "@type": "AdministrativeArea", name: `${l.name}, IL` })),
          ],
        }}
      />
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "HowTo",
          name: `How to plan seating for ${ev.shortName.toLowerCase()}`,
          step: ev.checklist.map((s, i) => ({ "@type": "HowToStep", position: i + 1, text: s })),
        }}
      />
      <div className="container-x pt-14">
        <Breadcrumbs
          items={[
            { href: "/events", label: "Events" },
            { href: eventPath(ev), label: ev.shortName },
          ]}
        />

        <section className="mt-10 grid items-center gap-14 md:grid-cols-[1.1fr_1fr] md:gap-16">
          <div className="animate-rise">
            <p className="eyebrow">Chicago &amp; suburbs · {ev.shortName}</p>
            <h1 className="display-1 mt-6">
              <Emphasis text={ev.headline} />
            </h1>
            <p className="mt-8 max-w-xl text-lg leading-8 text-muted">{ev.intro}</p>
            <div className="mt-10 flex flex-wrap items-center gap-6">
              <Link href="/quote?from=local-page" className="btn-primary">
                Get a free quote
              </Link>
              {CALL_FIRST_EVENTS.has(ev.slug) && <CallButton label="Or book a free call" className="link-line" />}
            </div>
            <LaunchOffer from={`events-${ev.slug}`} />
          </div>
          {/* Chair trio collage */}
          <div className="animate-rise relative grid grid-cols-2 gap-4 [animation-delay:200ms]">
            {heroChairs[0] && (
              <ChairArt chair={heroChairs[0]} priority className="row-span-2 aspect-[3/5] h-full" />
            )}
            {heroChairs.slice(1, 3).map((c) => (
              <ChairArt key={c.slug} chair={c} className="aspect-square" />
            ))}
            <span className="absolute -bottom-4 left-6 bg-bg px-3 font-heading font-semibold text-sm text-gold">
              {heroChairs.map((c) => c.name.split(" ")[0]).join(" · ")}
            </span>
          </div>
        </section>

        {BIG_EVENTS.has(ev.slug) && (
          <Callout kind="tip" title="Big guest list?" className="mt-16 max-w-3xl">
            For 120+ guests you&apos;ll likely need chairs, tables, linens and often a tent and floor. We put it all on one written
            quote, with delivery and setup lined up in the right order. No separate booking fee, and
            you book with a {PAYMENT_SCHEDULE.firstShare * 100}% deposit, then the rest in stages.{" "}
            <Link href="/pricing" className="link">See how pricing works</Link>.
          </Callout>
        )}

        {/* Seating math */}
        <section className="mt-28">
          <p className="eyebrow">Seating math</p>
          <dl className="mt-8 grid border-t border-gold/40 sm:grid-cols-2 lg:grid-cols-4">
            {ev.seatingMath.map((m, i) => (
              <Reveal key={m.label} delay={i * 90} className="border-b border-line py-8 sm:px-6 sm:first:pl-0 lg:not-last:border-r">
                <dt className="text-xs tracking-[0.2em] text-muted uppercase">{m.label}</dt>
                <dd className="headline mt-3 text-2xl leading-snug text-ink">{m.value}</dd>
              </Reveal>
            ))}
          </dl>
        </section>

        {/* Pain points */}
        <section className="mt-32">
          <p className="eyebrow">What usually goes wrong</p>
          <h2 className="display-2 mt-6 max-w-3xl">
            Common seating <em className="text-gold">problems</em> and fixes
          </h2>
          <div className="mt-14 grid gap-6 md:grid-cols-2">
            {ev.painPoints.map((p, i) => (
              <Reveal key={p.problem} delay={(i % 2) * 120}>
                <article className="h-full border border-line bg-surface p-8">
                  <p className="text-xs tracking-[0.2em] text-muted uppercase">The problem</p>
                  <h3 className="display-3 mt-3">{p.problem}</h3>
                  <p className="mt-6 border-t border-gold/40 pt-5 text-xs tracking-[0.2em] text-gold uppercase">
                    How we help
                  </p>
                  <p className="mt-2 leading-7 text-muted">{p.solution}</p>
                </article>
              </Reveal>
            ))}
          </div>
        </section>

        <RecommendedChairs
          picks={ev.recommendedChairs}
          eyebrow="Our picks"
          heading={
            <>
              Chairs we&apos;d choose for <em className="text-gold">{ev.shortName.toLowerCase()}</em>
            </>
          }
        />

        <section className="mt-32 grid gap-14 md:grid-cols-[1.4fr_1fr] md:gap-20">
          <div>
            <p className="eyebrow">Planning notes</p>
            <ReadMore className="prose-post mt-8" label={`More on ${ev.shortName.toLowerCase()}`} lead={ev.story.slice(0, 1).map((p) => <p key={p.slice(0, 24)}>{p}</p>)}>
              {ev.story.length > 1 && ev.story.slice(1).map((p) => <p key={p.slice(0, 24)}>{p}</p>)}
            </ReadMore>
          </div>
          <div className="md:pt-14">
            <h2 className="display-2">Your seating checklist</h2>
            <ol className="relative mt-6 border-l border-gold/40 pl-8">
              {ev.checklist.map((s, i) => (
                <li key={s} className="relative pb-6 last:pb-0">
                  <span className="absolute top-0.5 -left-[2.65rem] grid h-5 w-5 place-items-center rounded-full border border-gold bg-bg text-xs text-gold">
                    {i + 1}
                  </span>
                  <p className="leading-7">{s}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>
      </div>

      {/* Areas */}
      <section className="paper mt-32">
        <div className="container-x py-24">
          <p className="eyebrow">Where we deliver</p>
          <h2 className="display-2 mt-6">
            {ev.shortName} across <em className="text-gold">Chicagoland</em>
          </h2>
          <ul className="mt-10 flex flex-wrap gap-3">
            {shownAreas.map((l) => (
              <li key={l.slug}>
                <Link
                  href={locationPath(l)}
                  className={`chip transition-colors hover:border-gold hover:text-ink ${areas.includes(l) ? "border-gold/70 text-ink" : ""}`}
                >
                  {l.name}
                </Link>
              </li>
            ))}
            <li>
              <Link href="/chair-rentals" className="chip border-gold/60 text-gold hover:text-ink">
                All {locations.length} areas →
              </Link>
            </li>
          </ul>
        </div>
      </section>

      <div className="container-x">
        {posts.length > 0 && (
          <section className="mt-32">
            <p className="eyebrow">From the journal</p>
            <ul className="mt-8 grid gap-6 md:grid-cols-3">
              {posts.map((p) => {
                const img = p.image && !p.image.endsWith(".svg") ? { src: p.image, alt: p.imageAlt ?? `Cover image for the guide: ${p.title}` } : sceneFor(p.slug);
                return (
                  <li key={p.slug}>
                    <Link href={`/blog/${p.slug}`} className="group card card-hover block h-full overflow-hidden">
                      <span className="relative block aspect-[4/3] bg-surface-2">
                        <Image src={img.src} alt={img.alt} fill sizes="(min-width: 768px) 30vw, 100vw" className="object-cover" />
                      </span>
                      <span className="block p-5">
                        <span className="display-3 block transition-colors group-hover:text-accent">{p.title}</span>
                        <span className="mt-2 line-clamp-2 block text-sm leading-6 text-muted">{p.description}</span>
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        )}

        <FaqList
          faqs={ev.faqs}
          title={
            <>
              {ev.shortName} seating <em className="text-gold">questions</em>
            </>
          }
        />
      </div>

      <CallCta
        heading={
          <>
            Let&apos;s talk <em className="text-gold">{ev.shortName.toLowerCase()}</em> seating
          </>
        }
        callFirst={CALL_FIRST_EVENTS.has(ev.slug)}
      />

      <section className="container-x mt-24">
        <p className="eyebrow">More occasions</p>
        <ul className="mt-6 flex flex-wrap gap-3">
          {others.map((e) => (
            <li key={e.slug}>
              <Link href={eventPath(e)} className="chip transition-colors hover:border-gold hover:text-ink">
                {e.shortName}
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
