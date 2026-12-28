// Reads scripts/sync-catalog-overrides.ts's build-time output (src/data/generated/catalog-sync.generated.json)
// so the static catalog data (src/data/catalog-products.ts, src/data/catalog.ts) can reflect admin's
// saved Blob edits once the site is rebuilt, without those pages becoming dynamic. The generated file
// only ever holds the safe, customer-facing fields the sync script allowlisted — never vendor names,
// vendor prices, or partner photo URLs (see that script's ALLOWED_ITEM_FIELDS).
//
// A plain static JSON import, not fs.readFileSync: catalog-products.ts (which this feeds) is also
// imported by client components (e.g. MyEvents.tsx), so anything it pulls in has to bundle cleanly
// for the browser too — `fs` doesn't. A bundler-resolved JSON import works in every context and
// still only reads the file once, at build time, exactly like the existing
// `import inventory from "./catalog-inventory.json"` in catalog.ts. The file is committed with an
// empty placeholder ({"categories":{},"items":{}}) so this import always resolves — including before
// the prebuild script has ever run (local checkout, a tool that skips `npm run prebuild`) — and the
// prebuild script (npm script `prebuild`) overwrites it with the real synced data before `next build`
// bundles it. Not committing the real synced content back; only this placeholder is tracked by git.
import syncData from "@/data/generated/catalog-sync.generated.json";

export type SyncedItemFields = {
  name?: string;
  description?: string;
  specs?: string;
  image?: string;
  imageAlt?: string;
  unit?: string;
  imageType?: "representative" | "vendor_actual";
  visualRisk?: "low" | "medium" | "high";
  showOnSite?: boolean;
};

export type CatalogSync = {
  categories: Record<string, boolean>;
  items: Record<string, SyncedItemFields>;
};

const EMPTY: CatalogSync = { categories: {}, items: {} };

/** Never throws. The import above already resolves at build time; this just guards against a
 * shape that isn't what we expect (e.g. the placeholder was hand-edited into something else). */
export function readCatalogSync(): CatalogSync {
  try {
    const raw = syncData as unknown as Partial<CatalogSync>;
    return {
      categories: raw && typeof raw.categories === "object" && raw.categories ? raw.categories : {},
      items: raw && typeof raw.items === "object" && raw.items ? raw.items : {},
    };
  } catch {
    return EMPTY;
  }
}
