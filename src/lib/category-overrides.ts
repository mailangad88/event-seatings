import "server-only";
import { promises as fs } from "fs";
import path from "path";
import { get, put } from "@vercel/blob";
import { isTransient, withRetry } from "./retry";
import { categories, type CategoryId } from "@/data/catalog-products";

// Admin's "is this category on for launch" switch, stored separately from the code default (the
// `active` field on each Category in src/data/catalog-products.ts) so Angad can flip a category back
// on from the Admin Console with no deploy, the same way src/lib/catalog-overrides.ts lets him edit a
// single product with no deploy. One JSON file for all categories (there are only ~19, so unlike
// per-item overrides there's no need for one blob per id). Falls back to a local JSON file with no
// Blob store connected, same as catalog-overrides.ts.

type CategoryOverrides = Partial<Record<CategoryId, boolean>>;

const overridesConfigured = () => Boolean(process.env.BLOB_READ_WRITE_TOKEN || process.env.BLOB_STORE_ID);
const retry = <T>(fn: () => Promise<T>) => withRetry(fn, { attempts: 3, baseMs: 300, shouldRetry: isTransient });

const PREFIX = process.env.VERCEL_ENV === "production" ? "catalog-overrides/" : "catalog-overrides-preview/";
const blobPath = `${PREFIX}_categories.json`;
const localFile = path.join(process.cwd(), ".data", "category-overrides.json");

async function readLocal(): Promise<CategoryOverrides> {
  try {
    return JSON.parse(await fs.readFile(localFile, "utf8"));
  } catch {
    return {};
  }
}

async function writeLocal(value: CategoryOverrides) {
  await fs.mkdir(path.dirname(localFile), { recursive: true });
  await fs.writeFile(localFile, JSON.stringify(value, null, 2));
}

/** Every category's admin override, if any. Never throws — a Blob hiccup falls back to the code default. */
export async function getCategoryOverrides(): Promise<CategoryOverrides> {
  try {
    if (!overridesConfigured()) return await readLocal();
    const res = await retry(() => get(blobPath, { access: "private", useCache: false })).catch(() => undefined);
    if (!res || res.statusCode !== 200) return {};
    return JSON.parse(await new Response(res.stream).text()) as CategoryOverrides;
  } catch (e) {
    console.error("category overrides read failed, falling back to the code default", e);
    return {};
  }
}

/** Sets whether a category is on, overriding its code default until changed again or the override is cleared. */
export async function setCategoryActive(id: CategoryId, active: boolean): Promise<void> {
  const current = await getCategoryOverrides();
  const next: CategoryOverrides = { ...current, [id]: active };
  if (overridesConfigured()) {
    await retry(() =>
      put(blobPath, JSON.stringify(next), {
        access: "private",
        addRandomSuffix: false,
        allowOverwrite: true,
        contentType: "application/json",
        cacheControlMaxAge: 60,
      }),
    );
    return;
  }
  await writeLocal(next);
}

/** Clears a category's admin override, reverting it to the code default in src/data/catalog-products.ts. */
export async function clearCategoryOverride(id: CategoryId): Promise<void> {
  const current = await getCategoryOverrides();
  if (!(id in current)) return;
  const next = { ...current };
  delete next[id];
  if (overridesConfigured()) {
    await retry(() =>
      put(blobPath, JSON.stringify(next), {
        access: "private",
        addRandomSuffix: false,
        allowOverwrite: true,
        contentType: "application/json",
        cacheControlMaxAge: 60,
      }),
    );
    return;
  }
  await writeLocal(next);
}

/** Every category id that's on right now: the code default from catalog-products.ts, overridden by any admin edit. */
export async function getActiveCategoryIds(): Promise<Set<CategoryId>> {
  const overrides = await getCategoryOverrides();
  const ids = categories
    .filter((c) => (overrides[c.id] ?? c.active ?? true) !== false)
    .map((c) => c.id);
  return new Set(ids);
}

/** Every category, with its live (override-aware) `active` state — for the admin toggle list. */
export async function getCategoriesWithLiveState(): Promise<(typeof categories[number] & { liveActive: boolean; overridden: boolean })[]> {
  const overrides = await getCategoryOverrides();
  return categories.map((c) => ({
    ...c,
    liveActive: (overrides[c.id] ?? c.active ?? true) !== false,
    overridden: c.id in overrides,
  }));
}
