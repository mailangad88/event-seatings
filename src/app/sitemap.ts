import { buyerPages } from "@/data/buyer-pages";
import type { MetadataRoute } from "next";
import { rentalImagePath } from "@/components/rentals/RentalVisual";
import { canonicalItem, categories, PRICES_CHECKED_AT, visibleCatalogItems } from "@/data/catalog";
import { chairImage, chairs, getChair } from "@/data/chairs";
import { eventPath, eventTypes, geoContentUpdated, locationPath, locations } from "@/data/geo";
import { imagesFor, rentalImages, soloImage, styledImage } from "@/data/rental-images";
import { categoryPhotos, isPhotoFirst, photosForItem, stockPhotos, stockSrc } from "@/data/stock-photos";
import { getPosts, topicSlug, topics } from "@/lib/blog";
import { looks } from "@/data/looks";
import { coverImage, downloads } from "@/data/downloads";
import { families } from "@/lib/guide-content";
import { GUIDES_UPDATED } from "@/lib/planning";
import { LOCAL_RENTALS_UPDATED, areaRentalsPath, localAreas, costCategories, costPath, activeLocalCategories, localCategoryPath } from "@/data/local-rentals";
import { site } from "@/lib/site";
import { isVendorPage } from "@/lib/vendor-pages";
import { ideaPath, ideas, PARTY_IDEAS_UPDATED, partyTypes, typePath } from "@/data/party-ideas";
import { toolSitemapEntries } from "@/lib/tools/sitemap";
import { venuePath, venues, VENUES_UPDATED } from "@/data/venues";
import { priceComparisonPagesEnabled } from "@/lib/price-pages";

export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const priority: Record<string, number> = { "": 1, "/chairs": 0.9, "/book": 0.9, "/quote": 0.8, "/faq": 0.7 };
  // The price index is hidden while NEXT_PUBLIC_PRICE_COMPARISON_PAGES isn't "on" (src/lib/price-pages.ts), same as /planning-assistant below.
  const pages = ["", "/chairs", "/book", "/quote", "/packages", "/faq", "/how-it-works", "/pricing", "/big-celebrations", "/venues-and-planners", "/booking-promise", "/looks", "/quiz", "/seating-planner", "/answers", "/tools", "/tools/seating-readiness", "/solutions", "/compare", "/glossary", "/ideas", "/my-events", "/vendor-guide", "/downloads", "/blog", "/about", "/press", ...(priceComparisonPagesEnabled() ? ["/data/chicago-rental-prices"] : []), "/privacy", "/terms", "/es", "/es/quinceaneras", "/es/bodas"].map((p) => ({
    url: `${site.url}${p}`,
    changeFrequency: "weekly" as const,
    priority: priority[p] ?? 0.5,
  }));
  // Reviews, referrals and the planning assistant (/tools/floor-plan and /tools/event-date come from toolSitemapEntries). The planning assistant is
  // listed only while NEXT_PUBLIC_PLANNING_ASSISTANT=on, because the page 404s otherwise.
  const featurePages = ["/reviews", "/refer", "/founding-customers", ...(process.env.NEXT_PUBLIC_PLANNING_ASSISTANT === "on" ? ["/planning-assistant"] : [])].map((p) => ({
    url: `${site.url}${p}`,
    changeFrequency: "weekly" as const,
    priority: p === "/planning-assistant" ? 0.7 : 0.5,
  }));
  // Image entries help Google Images and AI search find every chair photo.
  const img = (slug: string) => {
    const c = getChair(slug);
    const src = c && chairImage(c);
    return src ? [`${site.url}${src}`] : [];
  };
  const buyer = buyerPages.map((p) => ({ url: `${site.url}/${p.kind}/${p.slug}`, changeFrequency: "monthly" as const, priority: 0.7 }));
  const chairPages = chairs.map((c) => ({ url: `${site.url}/chairs/${c.slug}`, priority: 0.8, images: img(c.slug) }));
  const all = await getPosts();
  const posts = all.map((p) => ({
    url: `${site.url}/blog/${p.slug}`,
    lastModified: p.updated ?? p.date,
    images: p.image ? [`${site.url}${p.image}`] : img(p.chair),
  }));
  const downloadPages = downloads.map((d) => ({ url: `${site.url}/downloads/${d.slug}`, priority: 0.8, images: [`${site.url}${coverImage(d.slug)}`] }));
  const hubs = topics
    .filter((t) => all.some((p) => p.topic === t.name))
    .map((t) => ({ url: `${site.url}/blog/topic/${topicSlug(t.name)}`, changeFrequency: "weekly" as const, priority: 0.6 }));
  const rentalPages = [
    { url: `${site.url}/rentals`, priority: 0.9, lastModified: PRICES_CHECKED_AT },
    ...categories.map((c) => ({
      url: `${site.url}/rentals/${c.id}`,
      priority: 0.85,
      lastModified: PRICES_CHECKED_AT,
      // The category header and "real events" strip photos, then the item images shown in its grid.
      images: [
        ...categoryPhotos(c.id).slice(0, 4).map((p) => stockSrc(p, 1200, 800)),
        ...visibleCatalogItems
          .filter((i) => i.categoryId === c.id && (!isPhotoFirst(i.id) || !!rentalImagePath(i.id, i.categoryId)?.includes("/styled/")))
          .map((i) => rentalImagePath(i.id, i.categoryId))
          .filter((src): src is string => !!src)
          .map((src) => `${site.url}${src}`),
      ],
    })),
    ...visibleCatalogItems.filter((i) => canonicalItem(i) === i).map((i) => {
      // Every image on the item page: its own render (main, colour variants, second angle) unless a real
      // photo leads, the chair art, then the real event photos in its gallery.
      const own = isPhotoFirst(i.id) && !rentalImagePath(i.id, i.categoryId)?.includes("/styled/")
        ? []
        : imagesFor(i.id).length
          ? imagesFor(i.id).map((m) => `${site.url}${m.src}`)
          : [rentalImagePath(i.id, i.categoryId)].filter((src): src is string => !!src).map((src) => `${site.url}${src}`);
      const { photos, matched } = photosForItem(i);
      const gallery = (matched ? photos : categoryPhotos(i.categoryId)).slice(0, 3);
      return {
        url: `${site.url}/rentals/${i.categoryId}/${i.id}`,
        priority: 0.7,
        lastModified: i.priceCheckedAt,
        images: [
          ...own,
          ...(own.length || !i.chairSlug ? [] : img(i.chairSlug)),
          ...(soloImage(i.id) ? [`${site.url}${soloImage(i.id)!.src}`] : []),
          ...(styledImage(i.id) && styledImage(i.id)!.src !== rentalImagePath(i.id, i.categoryId) ? [`${site.url}${styledImage(i.id)!.src}`] : []),
          ...gallery.map((p) => stockSrc(p, 1200, 1200)),
        ],
      };
    }),
  ];
  const gallery = { url: `${site.url}/gallery`, priority: 0.7, images: rentalImages.map((i) => `${site.url}${i.src}`) };
  const credits = { url: `${site.url}/photo-credits`, priority: 0.3, images: Object.values(stockPhotos).map((p) => stockSrc(p, 1200, 800)) };
  const geoPages = [
    { url: `${site.url}/chair-rentals`, priority: 0.8, lastModified: geoContentUpdated },
    { url: `${site.url}/events`, priority: 0.8, lastModified: geoContentUpdated },
    ...locations.map((l) => ({ url: `${site.url}${locationPath(l)}`, priority: 0.7, lastModified: geoContentUpdated })),
    ...eventTypes.map((e) => ({ url: `${site.url}${eventPath(e)}`, priority: 0.7, lastModified: geoContentUpdated })),
  ];
  // The chair-rental-cost family is a price ladder, hidden the same way /rental-cost is above.
  const guidePages = families
    .filter((f) => f.key !== "cost" || priceComparisonPagesEnabled())
    .flatMap((f) => [
      { url: `${site.url}${f.base}`, lastModified: GUIDES_UPDATED, priority: 0.7 },
      ...f.slugs().map((s) => ({ url: `${site.url}${f.base}/${s}`, lastModified: GUIDES_UPDATED, priority: 0.5 })),
    ]);
  // "[item] rental [area]", "party rentals [area]" and "[item] rental cost" landing pages.
  const localPages = [
    { url: `${site.url}/party-rentals`, priority: 0.8, lastModified: LOCAL_RENTALS_UPDATED },
    ...localAreas.map((l) => ({ url: `${site.url}${areaRentalsPath(l.slug)}`, priority: 0.75, lastModified: LOCAL_RENTALS_UPDATED })),
    ...localAreas.flatMap((l) => activeLocalCategories.filter((c) => !c.thin).map((c) => ({ url: `${site.url}${localCategoryPath(l.slug, c)}`, priority: 0.6, lastModified: LOCAL_RENTALS_UPDATED }))),
    ...(priceComparisonPagesEnabled()
      ? [
          { url: `${site.url}/rental-cost`, priority: 0.75, lastModified: LOCAL_RENTALS_UPDATED },
          ...costCategories.map((c) => ({ url: `${site.url}${costPath(c.id)}`, priority: 0.7, lastModified: LOCAL_RENTALS_UPDATED })),
        ]
      : []),
  ];
  const lookPages = looks.map((l) => ({ url: `${site.url}/looks/${l.slug}`, priority: 0.8, images: img(l.heroChair) }));
  const venuePages = [
    { url: `${site.url}/venues`, priority: 0.7, lastModified: VENUES_UPDATED },
    ...venues.map((v) => ({ url: `${site.url}${venuePath(v)}`, priority: 0.6, lastModified: VENUES_UPDATED })),
  ];
  // Party ideas: hub, one page per party type, one per theme (with its scene image).
  const sceneUrl = (s: string) => `${site.url}${styledImage(s)?.src ?? `/rentals/scenes/${s}.webp`}`;
  const ideaPages = [
    { url: `${site.url}/party-ideas`, priority: 0.8, lastModified: PARTY_IDEAS_UPDATED },
    ...partyTypes.map((t) => ({ url: `${site.url}${typePath(t.slug)}`, priority: 0.75, lastModified: PARTY_IDEAS_UPDATED, images: [sceneUrl(t.scene)] })),
    ...ideas.map((i) => ({ url: `${site.url}${ideaPath(i)}`, priority: 0.7, lastModified: PARTY_IDEAS_UPDATED, images: [sceneUrl(i.scene)] })),
  ];
  // Free tools, countdown, comparison and vendor onboarding pages (src/lib/tools/sitemap.ts).
  const toolPages = toolSitemapEntries(["/countdown"]);
  // Crawler-facing plain-text files (llms.txt, llms-full.txt, humans.txt), so they stay
  // discoverable from the sitemap as well as robots.txt.
  const textFiles = ["/llms.txt", "/llms-full.txt", "/humans.txt"].map((p) => ({ url: `${site.url}${p}`, changeFrequency: "weekly" as const, priority: 0.3 }));
  const entries = [...pages, ...toolPages, ...featurePages, ...buyer, ...ideaPages, gallery, credits, ...lookPages, ...geoPages, ...localPages, ...guidePages, ...chairPages, ...rentalPages, ...venuePages, ...hubs, ...posts, ...downloadPages, ...textFiles];
  // Pages for rental companies are noindex, so they never belong in the sitemap.
  return entries.filter((e) => !isVendorPage(e.url.slice(site.url.length))).map(escapeSitemapUrls);
}

// Next.js writes our `url` and `images` strings straight into <loc> without XML-escaping them, so an
// unescaped "&" (every Unsplash image URL has one, e.g. "?auto=format&fit=crop") breaks the whole sitemap
// for Google and Bing. Escape them ourselves. (Our URLs never contain < > " ' so "&" is the only risk,
// but all five are escaped to be safe.)
const escapeXml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");

function escapeSitemapUrls<T extends { url: string; images?: string[] }>(entry: T): T {
  return { ...entry, url: escapeXml(entry.url), images: entry.images?.map(escapeXml) };
}
