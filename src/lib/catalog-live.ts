import "server-only";
import { catalogItems as baseCatalogItems, categories, type CatalogItem } from "@/data/catalog";
import { listOverrides, type CatalogOverride } from "./catalog-overrides";
import { defaultVisualRisk, type VisualRisk } from "./visual-risk";

/** A catalog item with admin's edits applied, plus whether it's hidden from public pages. */
export type LiveCatalogItem = CatalogItem & {
  hidden?: boolean;
  /** 'vendor_actual' once admin has attached a real partner photo; defaults to 'representative'. */
  imageType?: "representative" | "vendor_actual";
  visualRisk?: VisualRisk;
  /** Real partner photos admin can attach to a customer's quote. Never show the URL/file name itself
   * to a customer — only render the image — so a partner's identity isn't exposed. */
  vendorPhotoUrls?: string[];
};

function categoryIdFor(name: string) {
  return categories.find((c) => c.name.toLowerCase() === name.toLowerCase())?.id ?? "decor";
}

function withDefaults(item: CatalogItem): LiveCatalogItem {
  return {
    ...item,
    imageType: "representative",
    visualRisk: defaultVisualRisk(item.categoryId),
    vendorPhotoUrls: [],
  };
}

function applyOverride(item: CatalogItem, o: CatalogOverride | undefined): LiveCatalogItem {
  const base = withDefaults(item);
  if (!o) return base;
  return {
    ...base,
    ...(o.name !== undefined && { name: o.name }),
    ...(o.category !== undefined && { category: o.category, categoryId: categoryIdFor(o.category) }),
    ...(o.description !== undefined && { description: o.description }),
    ...(o.specs !== undefined && { specs: o.specs }),
    ...(o.image !== undefined && { image: o.image }),
    ...(o.imageAlt !== undefined && { imageAlt: o.imageAlt }),
    ...(o.unit !== undefined && { unit: o.unit }),
    ...(o.vendorPrice !== undefined && { vendorPrice: o.vendorPrice }),
    ...(o.vendorId !== undefined && { vendorId: o.vendorId }),
    ...(o.imageType !== undefined && { imageType: o.imageType }),
    ...(o.visualRisk !== undefined && { visualRisk: o.visualRisk }),
    ...(o.vendorPhotoUrls !== undefined && { vendorPhotoUrls: o.vendorPhotoUrls }),
    // A row already hidden in the base catalog (its only source is out of the service area) stays
    // hidden even if this override doesn't itself set "Show on the website" to off.
    hidden: item.hidden || o.showOnSite === false,
  };
}

/** A brand-new product admin added in /admin/catalog, with no base catalog row at all. */
function newItemFromOverride(o: CatalogOverride): LiveCatalogItem {
  const category = o.category ?? "Decor";
  const name = o.name ?? "New product";
  return {
    id: o.id,
    name,
    category,
    categoryId: categoryIdFor(category),
    unit: o.unit ?? "each",
    specs: o.specs ?? "",
    description: o.description ?? name,
    image: o.image,
    imageAlt: o.imageAlt,
    vendorPrice: o.vendorPrice ?? 0,
    vendorId: o.vendorId ?? "unassigned",
    priceSource: "estimated",
    altOffers: [],
    backupVendorIds: [],
    priceCheckedAt: (o.updated_at ?? new Date().toISOString()).slice(0, 10),
    keywords: [`${name.toLowerCase()} rental chicago`],
    featured: false,
    hidden: o.showOnSite === false,
    imageType: o.imageType ?? "representative",
    visualRisk: o.visualRisk ?? defaultVisualRisk(categoryIdFor(category)),
    vendorPhotoUrls: o.vendorPhotoUrls ?? [],
  };
}

/**
 * The catalog with every admin edit applied (src/app/admin/catalog) — for anything that needs the
 * live product details and vendor prices rather than what shipped in the last deploy. Falls back to
 * the base, un-edited catalog if the override store can't be read, so a Blob hiccup never breaks a
 * page; it just serves the last deployed prices until the store is reachable again.
 */
export async function getLiveCatalogItems(): Promise<LiveCatalogItem[]> {
  const overrides = await listOverrides();
  if (overrides.length === 0) return baseCatalogItems.map(withDefaults);
  const byId = new Map(overrides.map((o) => [o.id, o]));
  const merged = baseCatalogItems.map((i) => applyOverride(i, byId.get(i.id)));
  const mergedIds = new Set(merged.map((i) => i.id));
  const added = overrides.filter((o) => o.isNew && !mergedIds.has(o.id)).map(newItemFromOverride);
  return [...merged, ...added];
}

/** Only the items customers should see: drops anything admin hid with "Show on the website" off. */
export async function getLiveVisibleCatalogItems(): Promise<LiveCatalogItem[]> {
  return (await getLiveCatalogItems()).filter((i) => !i.hidden);
}
