import "server-only";
import { catalogItems as baseCatalogItems, categories, type CatalogItem } from "@/data/catalog";
import { isInServiceArea, vendors } from "@/data/vendors";
import { listOverrides, type CatalogOverride } from "./catalog-overrides";
import { getActiveCategoryIds } from "./category-overrides";
import { defaultVisualRisk, type VisualRisk } from "./visual-risk";

/** Whether an item's vendor is outside the 75-mile service area, or is one whose full-inventory rows
 * Angad hid (hiddenFromSite, same rule as buildInventory in src/data/catalog.ts) — the OTHER reason an item can be
 * hidden (see src/data/catalog.ts), kept separate from the category-active reason so a live admin
 * toggle on a category (below) can override just its own reason without undoing this one. */
function vendorAreaHidden(item: CatalogItem): boolean {
  const vendor = vendors.find((v) => v.id === item.vendorId);
  if (!vendor) return false;
  return !isInServiceArea(vendor) || (Boolean(vendor.hiddenFromSite) && !item.featured);
}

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
    backupVendorIds: [],
    keywords: [`${name.toLowerCase()} rental chicago`],
    featured: false,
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
  const [overrides, activeCategoryIds] = await Promise.all([listOverrides(), getActiveCategoryIds()]);
  const byId = new Map(overrides.map((o) => [o.id, o]));

  const base = baseCatalogItems.map((i) => applyOverride(i, byId.get(i.id)));
  const mergedIds = new Set(base.map((i) => i.id));
  const added = overrides.filter((o) => o.isNew && !mergedIds.has(o.id)).map(newItemFromOverride);

  // Three independent reasons an item can be hidden: its vendor is outside the service area, its
  // category is off (checked live against src/lib/category-overrides.ts, not just the code default
  // it was deployed with — so a category admin flips back on shows up here right away), or admin set
  // "Show on the website" off for this one item. Any one of them hides it.
  return [...base, ...added].map((i) => ({
    ...i,
    hidden: vendorAreaHidden(i) || !activeCategoryIds.has(i.categoryId) || byId.get(i.id)?.showOnSite === false,
  }));
}

/** Only the items customers should see: drops anything admin hid with "Show on the website" off. */
export async function getLiveVisibleCatalogItems(): Promise<LiveCatalogItem[]> {
  return (await getLiveCatalogItems()).filter((i) => !i.hidden);
}
