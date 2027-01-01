// The rental catalog: every product, and the rental companies that carry it.
//
// - There are no prices here. Angad, 2026-12-31: only use prices a rental company gives us, never
//   ones read from their websites. Until a company gives us a price, `vendorPrice` is 0, which means
//   "no price yet". Prices typed in /admin/catalog are added on top by src/lib/catalog-live.ts.
// - Vendor names and vendor prices are back-end data. Never pass `catalogItems` or `vendors`
//   to a client component; map items through toPublicItem() from @/lib/catalog-types.

import { type CatalogItem as BaseItem } from "@/lib/catalog-types";
import { activeCategories, categories, products, type CategoryId, type Product } from "./catalog-products";
import inventory from "./catalog-inventory.json";
import { isInServiceArea, vendors, type Vendor } from "./vendors";
import { resolveItemId } from "@/lib/legacy-item-ids";
import { readCatalogSync } from "@/lib/catalog-sync-read";

export { vendors, categories, activeCategories, products };
export type { Vendor, CategoryId, Product };

/** When the product list last changed, for the sitemap. */
export const CATALOG_UPDATED_AT = "2026-11-02";

/** A catalog item with the extra fields the /rentals pages use. Assignable to catalog-types' CatalogItem. */
export type CatalogItem = BaseItem & {
  categoryId: CategoryId;
  unit: string;
  specs: string;
  description: string;
  /** Other vendors that carry this item or its category (for rerouting). */
  backupVendorIds: string[];
  keywords: string[];
  /** Curated items (hand-written copy, sample budgets, renders). False for full vendor inventory rows. */
  featured: boolean;
  /** Vendor's own section heading, for grouping full-inventory items on category pages. */
  section?: string;
  /**
   * True when this item's only source is a vendor outside the 75-mile service area (see
   * isInServiceArea in ./vendors) — currently the ~161 decor/photo-booth/lighting/etc. rows
   * sourced solely from Easy Breezy Bash Co. (Oak Creek, WI). Dropped from everything customers
   * see (catalog pages, search, sitemap, structured data, the quote builder, ready-made packages)
   * but kept in the data and in `catalogItems`/getCatalogItem, so a saved quote or past lead that
   * already includes one still opens, and admin's Catalog page still lists it, marked hidden.
   * Reverses itself automatically if a nearer vendor ever supplies the same row.
   */
  hidden?: boolean;
};

/** Rental companies that carry each of our own products. No prices: those only come from the company itself. */
const carriedBy: Record<string, string[]> = {
  "gold-chiavari": ["arlington-rental", "easy-breezy-bash-co", "playhouse-party-rentals", "house-of-rental", "halls-rental"],
  "silver-chiavari": ["easy-breezy-bash-co", "halls-rental"],
  "clear-chiavari": ["playhouse-party-rentals", "halls-rental"],
  "white-chiavari": ["easy-breezy-bash-co", "playhouse-party-rentals", "halls-rental", "house-of-rental"],
  "white-folding": ["arlington-rental", "house-of-rental", "halls-rental"],
  "white-resin-folding": ["arlington-rental", "playhouse-party-rentals", "halls-rental"],
  "black-padded-folding": ["halls-rental"],
  "crossback": ["easy-breezy-bash-co"],
  "ghost": ["halls-rental"],
  "bentwood": ["halls-rental"],
  "louis-medallion": ["halls-rental"],
  "garden-folding": ["halls-rental"],
  "kids-chair": ["arlington-rental", "easy-breezy-bash-co", "house-of-rental", "halls-rental"],
  "throne-chair": ["easy-breezy-bash-co"],
  "bar-stool": ["arlington-rental"],
  "round-48": ["arlington-rental"],
  "round-60": ["arlington-rental", "house-of-rental"],
  "round-72": ["arlington-rental", "house-of-rental"],
  "banquet-6ft": ["arlington-rental", "house-of-rental"],
  "banquet-8ft": ["arlington-rental", "house-of-rental"],
  "cocktail-highboy": ["arlington-rental", "easy-breezy-bash-co"],
  "cocktail-lowboy": ["arlington-rental"],
  "farm-table": ["easy-breezy-bash-co", "halls-rental"],
  "sweetheart-table": ["easy-breezy-bash-co"],
  "kids-table": ["easy-breezy-bash-co"],
  "round-floor-length": ["arlington-rental", "house-of-rental"],
  "round-lap-length": ["arlington-rental", "house-of-rental"],
  "banquet-floor-length": ["arlington-rental", "house-of-rental"],
  "banquet-lap-length": ["arlington-rental", "house-of-rental"],
  "cloth-napkins": ["arlington-rental", "house-of-rental"],
  "chair-sash": ["arlington-rental", "house-of-rental"],
  "chair-cover": ["house-of-rental"],
  "charger-plate": ["halls-rental"],
  "dinner-plate": ["arlington-rental", "halls-rental"],
  "salad-plate": ["arlington-rental", "halls-rental"],
  "bread-plate": ["arlington-rental", "halls-rental"],
  "soup-bowl": ["arlington-rental"],
  "coffee-cup-saucer": ["arlington-rental"],
  "dinner-fork": ["arlington-rental", "halls-rental"],
  "salad-fork": ["arlington-rental"],
  "dinner-knife": ["arlington-rental", "halls-rental"],
  "teaspoon": ["arlington-rental"],
  "gold-flatware": ["halls-rental"],
  "water-goblet": ["arlington-rental", "halls-rental"],
  "wine-glass": ["arlington-rental", "halls-rental"],
  "champagne-flute": ["arlington-rental", "halls-rental"],
  "rocks-glass": ["arlington-rental", "halls-rental"],
  "highball-glass": ["arlington-rental", "halls-rental"],
  "pilsner-glass": ["arlington-rental", "halls-rental"],
  "chafing-dish": ["halls-rental"],
  "beverage-dispenser": ["arlington-rental", "halls-rental"],
  "coffee-urn": ["arlington-rental", "halls-rental"],
  "serving-tray": ["arlington-rental"],
  "cake-stand": ["arlington-rental", "halls-rental"],
  "champagne-wall": ["easy-breezy-bash-co"],
  "portable-bar": ["arlington-rental", "halls-rental"],
  "canopy-10x10": ["arlington-rental"],
  "frame-tent-20x20": ["arlington-rental", "house-of-rental"],
  "frame-tent-20x40": ["arlington-rental"],
  "frame-tent-30x60": ["arlington-rental"],
  "pole-tent-40x60": ["arlington-rental"],
  "tent-sidewall": ["arlington-rental"],
  "dance-floor": ["arlington-rental"],
  "stage-deck": ["arlington-rental"],
  "uplight": ["easy-breezy-bash-co"],
  "chandelier": ["easy-breezy-bash-co"],
  "pipe-and-drape": ["arlington-rental"],
  "patio-heater": ["arlington-rental", "house-of-rental", "halls-rental"],
  "tent-heater": ["arlington-rental"],
  "lounge-sofa": ["playhouse-party-rentals"],
  "lounge-armchair": ["house-of-rental", "halls-rental"],
  "ceremony-arch": ["playhouse-party-rentals", "easy-breezy-bash-co"],
  "flower-wall": ["easy-breezy-bash-co"],
  "marquee-letters": ["easy-breezy-bash-co"],
  "neon-sign": ["easy-breezy-bash-co"],
  "photo-booth-360": ["easy-breezy-bash-co"],
  "mirror-photo-booth": ["easy-breezy-bash-co"],
  "bounce-house": ["house-of-rental", "playhouse-party-rentals"],
  "popcorn-machine": ["easy-breezy-bash-co", "playhouse-party-rentals", "house-of-rental"],
  "snow-cone-machine": ["easy-breezy-bash-co", "playhouse-party-rentals"],
  "nacho-cheese-warmer": ["house-of-rental", "the-jumper-store"],
  "hot-dog-roller": ["house-of-rental", "the-jumper-store"],
  "cotton-candy-machine": ["easy-breezy-bash-co", "playhouse-party-rentals", "house-of-rental"],
  "hand-wash-station": ["house-of-rental"],
  "cable-ramp": ["house-of-rental"],
  "stanchion": ["house-of-rental", "halls-rental"],
  "barricade": ["house-of-rental"],
  "generator-7kw": ["house-of-rental"],
  "pa-system": ["house-of-rental", "playhouse-party-rentals"],
  "wireless-microphone": ["arlington-rental"],
  "projector": ["arlington-rental"],
  "projection-screen": ["arlington-rental", "house-of-rental"],
  "podium": ["arlington-rental", "playhouse-party-rentals"],
  "tv-with-stand": ["playhouse-party-rentals"],
  "yard-games": ["arlington-rental"],
  "soft-play": ["easy-breezy-bash-co"],
};

/**
 * Who gets the lead for an item no company is known to carry: the specialist for that category.
 * Edit freely as partnerships are signed.
 */
const preferredQuoteVendor: Partial<Record<CategoryId, string>> = {
  chairs: "bowery-and-bash",
  tables: "bowery-and-bash",
  linens: "windy-city-linen",
  dinnerware: "tablescapes",
  flatware: "tablescapes",
  glassware: "tablescapes",
  "catering-equipment": "tablescapes",
  tents: "big-tent-events",
  "dance-floors-staging": "big-tent-events",
  lighting: "big-tent-events",
  "heating-cooling": "big-tent-events",
  lounge: "bowery-and-bash",
  decor: "tablescapes",
  "games-kids": "playhouse-party-rentals",
  concessions: "playhouse-party-rentals",
  "photo-booths": "easy-breezy-bash-co",
  "av-sound": "complete-weddings-events",
  "restrooms-power": "ez-tent-rentals",
  "fencing-crowd-control": "playhouse-party-rentals",
};

const categoryName = (id: CategoryId) => categories.find((c) => c.id === id)!.name;

/** Quote-only partners carrying a category, in a stable order (most complete first), nearest Chicago vendors only. */
function quoteOnlyVendorsFor(category: CategoryId) {
  const pref = preferredQuoteVendor[category];
  const rank = (v: Vendor) => (v.id === pref ? -1 : Number(v.verifiedVia !== "own website"));
  return vendors
    .filter((v) => isInServiceArea(v) && (v.id === pref || (v.priceTransparency !== "public-list" && v.categories.includes(category))))
    .sort((a, b) => rank(a) - rank(b) || a.distanceFromChicagoMi - b.distanceFromChicagoMi)
    .map((v) => v.id);
}

const milesAway = (id: string) => vendors.find((v) => v.id === id)?.distanceFromChicagoMi ?? Infinity;

function build(p: Product): CatalogItem {
  // Nearest company first.
  const carriers = (carriedBy[p.id] ?? [])
    .filter((id) => isInServiceArea({ distanceFromChicagoMi: milesAway(id) }))
    .sort((a, b) => milesAway(a) - milesAway(b));
  const [vendorId, ...backupVendorIds] = [...new Set([...carriers, ...quoteOnlyVendorsFor(p.category)])];
  return {
    id: p.id,
    name: p.name,
    category: categoryName(p.category),
    categoryId: p.category,
    unit: p.unit,
    specs: p.specs,
    description: p.description,
    vendorPrice: 0,
    vendorId: vendorId ?? "unassigned",
    backupVendorIds,
    ...(p.minQty && { minQty: p.minQty }),
    ...(p.perGuest && { perGuest: p.perGuest }),
    ...(p.chairSlug && { chairSlug: p.chairSlug }),
    keywords: p.keywords,
    featured: true,
  };
}

/**
 * The wider product list: names, sizes and the company that carries each one.
 */
type InventoryRow = {
  id: string;
  categoryId: CategoryId;
  name: string;
  specs: string;
  unit: string;
  section: string;
  vendorId: string;
};

function buildInventory(r: InventoryRow): CatalogItem {
  const cat = categories.find((c) => c.id === r.categoryId)!;
  const vendor = vendors.find((v) => v.id === r.vendorId);
  return {
    id: r.id,
    name: r.name,
    category: cat.name,
    categoryId: r.categoryId,
    unit: r.unit,
    specs: r.specs,
    description: `${r.name}${r.specs ? ` (${r.specs})` : ""}, from our ${cat.name.toLowerCase()} range for events in Chicago and the suburbs. ${cat.blurb}.`,
    vendorPrice: 0,
    vendorId: r.vendorId,
    backupVendorIds: quoteOnlyVendorsFor(r.categoryId).filter((id) => id !== r.vendorId),
    keywords: [`${r.name.toLowerCase()} rental chicago`],
    featured: false,
    section: r.section,
    hidden: vendor ? !isInServiceArea(vendor) || Boolean(vendor.hiddenFromSite) : false,
  };
}

const curated = products.map(build);
const curatedIds = new Set(curated.map((i) => i.id));

const activeCategoryIds = new Set(activeCategories.map((c) => c.id));

// scripts/sync-catalog-overrides.ts's build-time output of admin's saved edits — only the fields it
// allowlisted as safe for public data (name/description/specs/image/imageAlt/unit, plus whether the
// item is shown at all). Never vendor names, vendor prices or partner photo URLs — those stay in the
// Blob store, read only by src/lib/catalog-live.ts for /admin and /quote. See src/lib/catalog-sync-read.ts.
const itemSync = readCatalogSync().items;

export const catalogItems: CatalogItem[] = [
  ...curated,
  ...(inventory.items as InventoryRow[]).filter((r) => !curatedIds.has(r.id)).map(buildInventory),
].map((i) => {
  const sync = itemSync[i.id];
  const merged: CatalogItem = sync
    ? {
        ...i,
        ...(sync.name !== undefined && { name: sync.name }),
        ...(sync.description !== undefined && { description: sync.description }),
        ...(sync.specs !== undefined && { specs: sync.specs }),
        ...(sync.image !== undefined && { image: sync.image }),
        ...(sync.imageAlt !== undefined && { imageAlt: sync.imageAlt }),
        ...(sync.unit !== undefined && { unit: sync.unit }),
      }
    : i;
  // Three independent reasons an item can be hidden, same as the live admin view in catalog-live.ts:
  // its vendor is outside the service area (set on `i.hidden` above in buildInventory/build), its
  // category isn't active at launch (activeCategoryIds, already merged with any live admin override
  // above), or admin turned "Show on the website" off for this one item (sync.showOnSite === false).
  // Each can only ever ADD `hidden: true` — nothing here can turn an already-hidden item back on, so
  // a synced edit can never un-hide an out-of-area (e.g. Wisconsin-only) item.
  const hidden = Boolean(merged.hidden) || !activeCategoryIds.has(merged.categoryId) || sync?.showOnSite === false;
  return hidden === merged.hidden ? merged : { ...merged, hidden };
});
/** Everything customers should see: catalog pages, search, sitemap, structured data, the quote
 * builder and ready-made packages all read this, not `catalogItems`. Admin, saved quotes and past
 * leads still need the full list (via `catalogItems`/getCatalogItem) so an already-sent quote that
 * includes a now-hidden item still opens. */
export const visibleCatalogItems: CatalogItem[] = catalogItems.filter((i) => !i.hidden);

export const getCatalogItem = (id: string) => {
  const resolved = resolveItemId(id);
  return catalogItems.find((i) => i.id === resolved);
};

/** Group requested item ids by the vendor that should receive the lead. */
export function routeItems(itemIds: string[]) {
  const byVendor = new Map<string, { vendor: Vendor | undefined; items: CatalogItem[] }>();
  for (const id of itemIds) {
    const item = getCatalogItem(id);
    if (!item) continue;
    const entry = byVendor.get(item.vendorId) ?? { vendor: vendors.find((v) => v.id === item.vendorId), items: [] };
    entry.items.push(item);
    byVendor.set(item.vendorId, entry);
  }
  return [...byVendor.values()];
}

/**
 * Some price lists carry the same item twice (same name and specs, for example two colour rows that
 * read identically). The first one is the canonical page; later copies point their canonical to it
 * and stay out of the sitemap, so search engines see one page per real item.
 */
const firstByKey = new Map<string, CatalogItem>();
// Hidden rows never become the canonical page for a duplicate (that would canonicalize a visible
// item to a URL that just redirects away); a hidden row's own duplicates, if any, still get it.
for (const i of catalogItems) {
  if (i.hidden) continue;
  const key = `${i.categoryId}|${i.name.toLowerCase()}|${(i.specs ?? "").toLowerCase()}`;
  if (!firstByKey.has(key)) firstByKey.set(key, i);
}
for (const i of catalogItems) {
  const key = `${i.categoryId}|${i.name.toLowerCase()}|${(i.specs ?? "").toLowerCase()}`;
  if (!firstByKey.has(key)) firstByKey.set(key, i);
}
export function canonicalItem(i: CatalogItem): CatalogItem {
  return firstByKey.get(`${i.categoryId}|${i.name.toLowerCase()}|${(i.specs ?? "").toLowerCase()}`) ?? i;
}
