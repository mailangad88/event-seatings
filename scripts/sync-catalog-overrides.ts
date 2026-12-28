// Runs before every build (npm prebuild) so admin's saved catalog/category edits (Vercel Blob,
// src/lib/catalog-overrides-core.ts + category-overrides-core.ts) show up on the public, statically
// generated pages once the site is next deployed — those pages stay static; this just refreshes the
// data they're built from. Writes src/data/generated/catalog-sync.generated.json, read by
// src/lib/catalog-sync-read.ts from src/data/catalog-products.ts and src/data/catalog.ts.
//
// Imports catalog-overrides-core.ts / category-overrides-core.ts directly, NOT catalog-overrides.ts /
// category-overrides.ts — those re-export the same functions behind `import "server-only"`, which
// throws unconditionally when imported outside Next's RSC webpack bundling (it only resolves to a
// no-op under the "react-server" export condition Next's own build sets). A plain tsx/Node script
// like this one has no such condition, so it must import the unguarded "-core" module instead.
//
// Safety: only ever writes an explicit ALLOWLIST of customer-safe fields (never vendor names, vendor
// prices, or partner photo URLs — those stay in Blob, read only by src/lib/catalog-live.ts for
// /admin and /quote). Any failure (Blob unreachable, not configured, malformed data) is caught and
// logged; the script exits 0 and leaves the previous generated file (or its absence) untouched, so a
// build never fails or ships broken data because of this step — callers already fall back to the
// code-committed default when the generated file is missing or unreadable.
import { promises as fs } from "fs";
import path from "path";
import { listOverrides, type CatalogOverride } from "../src/lib/catalog-overrides-core";
import { getCategoryOverrides } from "../src/lib/category-overrides-core";

// Deliberately an allowlist, not a denylist: a new field added to CatalogOverride in the future does
// NOT cross into public data unless someone deliberately adds it here. In particular this must never
// include vendorPrice, vendorId or vendorPhotoUrls.
const ALLOWED_ITEM_FIELDS = ["name", "description", "specs", "image", "imageAlt", "unit", "imageType", "visualRisk", "showOnSite"] as const;

function pickSafeFields(o: CatalogOverride): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const key of ALLOWED_ITEM_FIELDS) {
    const value = (o as unknown as Record<string, unknown>)[key];
    if (value !== undefined) out[key] = value;
  }
  return out;
}

/** Pure build of the sync payload from whatever the override stores return — no file I/O, so
 * tests can exercise the allowlist/skip behavior directly (tests/sync-catalog-overrides.test.ts). */
export async function buildSyncPayload(): Promise<{ categories: Record<string, boolean>; items: Record<string, Record<string, unknown>> }> {
  let categorySync: Record<string, boolean> = {};
  const itemSync: Record<string, Record<string, unknown>> = {};

  try {
    categorySync = await getCategoryOverrides();
  } catch (e) {
    console.warn("sync-catalog-overrides: couldn't read category overrides, leaving category sync empty:", e);
  }

  try {
    const overrides = await listOverrides();
    for (const o of overrides) {
      if (!o || typeof o.id !== "string" || !o.id) {
        console.warn("sync-catalog-overrides: skipping a malformed override with no id");
        continue;
      }
      // A brand-new admin-added product (isNew) has no base catalog row for the public static data
      // to merge onto, and adding one here would need the same unsafe fields we're excluding
      // (vendorPrice/vendorId) just to make it orderable — out of scope for this sync, so skip it;
      // it still works fully in /admin and /quote via the live, Blob-backed path.
      if (o.isNew) continue;
      try {
        itemSync[o.id] = pickSafeFields(o);
      } catch (e) {
        console.warn(`sync-catalog-overrides: skipping malformed override for item ${o.id}:`, e);
      }
    }
  } catch (e) {
    console.warn("sync-catalog-overrides: couldn't read item overrides, leaving item sync empty:", e);
  }

  return { categories: categorySync, items: itemSync };
}

async function main() {
  const outPath = path.join(process.cwd(), "src", "data", "generated", "catalog-sync.generated.json");
  const payload = await buildSyncPayload();

  try {
    await fs.mkdir(path.dirname(outPath), { recursive: true });
    await fs.writeFile(outPath, JSON.stringify(payload, null, 2));
    const itemCount = Object.keys(payload.items).length;
    const categoryCount = Object.keys(payload.categories).length;
    console.log(`sync-catalog-overrides: wrote ${itemCount} item override(s), ${categoryCount} category override(s) to ${outPath}`);
  } catch (e) {
    // Never fail the build over this step. Leave whatever generated file already exists (or doesn't)
    // in place; every reader already falls back to the code-committed default either way.
    console.warn("sync-catalog-overrides: couldn't write the generated sync file, build will use code defaults:", e);
  }
}

// Only run when executed directly (tsx scripts/sync-catalog-overrides.ts), not when imported by tests.
if (process.argv[1] && process.argv[1].endsWith("sync-catalog-overrides.ts")) {
  main().catch((e) => {
    console.warn("sync-catalog-overrides: unexpected error, build will use code defaults:", e);
  });
}
