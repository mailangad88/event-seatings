import "server-only";
import { promises as fs } from "fs";
import path from "path";
import { del, get, list, put } from "@vercel/blob";
import { isTransient, withRetry } from "./retry";

// Admin edits to the rental catalog (src/data/catalog.ts), kept separate from that static data so
// Angad can edit a product's details or its vendor price himself, with no deploy. Lives on the same
// private Vercel Blob store leads already use (lib/lead-backup.ts), one JSON file per item under
// catalog-overrides/<id>.json. Falls back to a local JSON file with no Blob store connected, the same
// way lib/store.ts falls back for leads. See lib/catalog-live.ts for how these are merged onto the
// base catalog for a page to read.

export type CatalogOverride = {
  id: string;
  // Any of these replace the matching field from the base catalog item when set. A brand-new product
  // (isNew) has no base item, so it sets every field itself.
  name?: string;
  category?: string;
  description?: string;
  specs?: string;
  image?: string;
  imageAlt?: string;
  unit?: string;
  vendorPrice?: number;
  vendorId?: string;
  showOnSite?: boolean; // false hides it from public pages; unset (or true) shows it, same as today
  isNew?: boolean; // true = a product admin added that isn't in the base catalog at all
  // 'vendor_actual' once admin has swapped in a real partner photo for `image`; unset/'representative'
  // (the default for the current catalog photos) shows the "Representative image" caption on the item.
  imageType?: "representative" | "vendor_actual";
  // How much a representative image could differ from the real piece a customer gets. Defaults by
  // category when not set here (see src/lib/visual-risk.ts); admin can override per item.
  visualRisk?: "low" | "medium" | "high";
  // Real photos from the partner fulfilling this item, for admin to attach to a customer's quote.
  // Never show the file name or URL to a customer, only the image itself, so a partner's identity
  // isn't exposed (see src/lib/catalog-overrides.ts safeVendorPhotoName / admin quote editor).
  vendorPhotoUrls?: string[];
  updated_at: string;
  // This same override's value right before this edit, for one-step Undo. Never nested more than one deep.
  previous?: Omit<CatalogOverride, "previous">;
};

// Preview deployments share the same Blob store as production (Vercel sets BLOB_STORE_ID the same for
// both), so a different prefix keeps a PR preview's test edits from ever touching the real catalog, or
// a later preview read from ever showing a real edit it shouldn't yet. VERCEL_ENV is "production" only
// for the actual production deployment; every preview and local run gets its own sandboxed prefix.
const PREFIX = process.env.VERCEL_ENV === "production" ? "catalog-overrides/" : "catalog-overrides-preview/";
const blobPath = (id: string) => `${PREFIX}${id}.json`;
const safeId = (id: string) => /^[a-z0-9][a-z0-9-]{0,79}$/.test(id);

export const overridesConfigured = () => Boolean(process.env.BLOB_READ_WRITE_TOKEN || process.env.BLOB_STORE_ID);

const retry = <T>(fn: () => Promise<T>) => withRetry(fn, { attempts: 3, baseMs: 300, shouldRetry: isTransient });

const localFile = path.join(process.cwd(), ".data", "catalog-overrides.json");

async function readLocalAll(): Promise<Record<string, CatalogOverride>> {
  try {
    return JSON.parse(await fs.readFile(localFile, "utf8"));
  } catch {
    return {};
  }
}

async function writeLocalAll(all: Record<string, CatalogOverride>) {
  await fs.mkdir(path.dirname(localFile), { recursive: true });
  await fs.writeFile(localFile, JSON.stringify(all, null, 2));
}

// Parsed override files kept per server instance, the same caching lib/lead-backup.ts uses for leads:
// listing the store is one cheap call, only files that are new or changed get downloaded again.
const fileCache = new Map<string, { uploadedAt: number; override: CatalogOverride }>();

async function putBlob(id: string, value: CatalogOverride) {
  fileCache.delete(blobPath(id));
  await retry(() =>
    put(blobPath(id), JSON.stringify(value), {
      access: "private",
      addRandomSuffix: false,
      allowOverwrite: true,
      contentType: "application/json",
      cacheControlMaxAge: 60,
    }),
  );
}

export async function getOverride(id: string): Promise<CatalogOverride | undefined> {
  if (!safeId(id)) return undefined;
  if (overridesConfigured()) {
    const res = await retry(() => get(blobPath(id), { access: "private", useCache: false })).catch(() => undefined);
    if (!res || res.statusCode !== 200) return undefined;
    return JSON.parse(await new Response(res.stream).text()) as CatalogOverride;
  }
  return (await readLocalAll())[id];
}

/**
 * Saves a partial edit over whatever this item's override already was (or a fresh one, for a brand-new
 * product). Re-reads right before writing, so two edits to the SAME item landing close together (e.g. a
 * status field and a price field saving within the same second) still both land, one after the other,
 * rather than the second silently overwriting the first with a stale copy.
 */
export async function putOverride(id: string, patch: Partial<Omit<CatalogOverride, "id" | "updated_at" | "previous">>): Promise<CatalogOverride> {
  if (!safeId(id)) throw new Error(`bad catalog item id ${id}`);
  const current = await getOverride(id);
  const currentWithoutPrevious = { ...current };
  delete currentWithoutPrevious.previous;
  const next: CatalogOverride = {
    ...current,
    ...patch,
    id,
    updated_at: new Date().toISOString(),
    ...(current && { previous: currentWithoutPrevious as CatalogOverride }),
  };
  if (overridesConfigured()) {
    await putBlob(id, next);
    return next;
  }
  const all = await readLocalAll();
  all[id] = next;
  await writeLocalAll(all);
  return next;
}

/** Undoes the item's last edit (restores `previous`, one step only). False if there's nothing to undo. */
export async function undoOverride(id: string): Promise<boolean> {
  const current = await getOverride(id);
  if (!current?.previous) return false;
  const restored: CatalogOverride = { ...current.previous, id, updated_at: new Date().toISOString() };
  if (overridesConfigured()) {
    await putBlob(id, restored);
  } else {
    const all = await readLocalAll();
    all[id] = restored;
    await writeLocalAll(all);
  }
  return true;
}

export async function deleteOverride(id: string) {
  if (!safeId(id)) return;
  if (overridesConfigured()) {
    fileCache.delete(blobPath(id));
    await retry(() => del(blobPath(id)));
    return;
  }
  const all = await readLocalAll();
  delete all[id];
  await writeLocalAll(all);
}

/**
 * Every saved override. Never throws: a Blob hiccup must not take down a page that reads the catalog —
 * callers get no overrides back and fall back to the base catalog untouched (lib/catalog-live.ts).
 */
export async function listOverrides(): Promise<CatalogOverride[]> {
  try {
    if (!overridesConfigured()) return Object.values(await readLocalAll());
    const files: { pathname: string; id: string; uploadedAt: number }[] = [];
    let cursor: string | undefined;
    do {
      const page = await retry(() => list({ prefix: PREFIX, cursor, limit: 1000 }));
      for (const b of page.blobs)
        files.push({ pathname: b.pathname, id: b.pathname.slice(PREFIX.length).replace(/\.json$/, ""), uploadedAt: new Date(b.uploadedAt).getTime() });
      cursor = page.hasMore ? page.cursor : undefined;
    } while (cursor);

    const out: CatalogOverride[] = [];
    const toFetch: typeof files = [];
    for (const f of files) {
      const hit = fileCache.get(f.pathname);
      if (hit && hit.uploadedAt === f.uploadedAt) out.push(hit.override);
      else toFetch.push(f);
    }
    for (let i = 0; i < toFetch.length; i += 24) {
      const batch = toFetch.slice(i, i + 24);
      const rows = await Promise.all(batch.map((f) => getOverride(f.id).catch(() => undefined)));
      rows.forEach((o, j) => {
        if (!o) return;
        out.push(o);
        fileCache.set(batch[j].pathname, { uploadedAt: batch[j].uploadedAt, override: o });
      });
    }
    if (fileCache.size > files.length) {
      const live = new Set(files.map((f) => f.pathname));
      for (const k of fileCache.keys()) if (!live.has(k)) fileCache.delete(k);
    }
    return out;
  } catch (e) {
    console.error("catalog overrides list failed, falling back to the base catalog only", e);
    return [];
  }
}
