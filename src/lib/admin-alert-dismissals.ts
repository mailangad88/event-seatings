import { promises as fs } from "fs";
import path from "path";
import { del, list, put } from "@vercel/blob";
import { isTransient, withRetry } from "./retry";

// Lets Angad clear a notification from /admin/alerts once he's dealt with it himself (sent an
// email outside admin, made the call, etc.) — the alert's own condition (lib/admin-alerts.ts)
// never goes away on its own in that case, so without this it would sit there forever. One empty
// marker file per dismissed alert id, on the same private Vercel Blob store leads and catalog
// overrides already use (lib/lead-backup.ts, lib/catalog-overrides-core.ts), with the same local
// JSON fallback when no Blob store is connected.
//
// Alert ids are mostly stable for the same underlying reason (e.g. `prop-<leadId>`), so a
// dismissal keeps hiding that alert until the condition behind it changes and a different alert
// fires. A few ids embed a timestamp (e.g. `auto-<leadId>-<at>`) and naturally stop recurring on
// their own, so dismissing those just clears them a little early.

const PREFIX = process.env.VERCEL_ENV === "production" ? "admin-dismissed-alerts/" : "admin-dismissed-alerts-preview/";
const blobPath = (id: string) => `${PREFIX}${encodeURIComponent(id)}.json`;
// Alert ids are built from lead/vendor/application ids and short literal prefixes (see admin-alerts.ts),
// never from free text, so this is generous but still bounded.
const safeId = (id: string) => typeof id === "string" && id.length > 0 && id.length <= 200;

export const dismissalsConfigured = () => Boolean(process.env.BLOB_READ_WRITE_TOKEN || process.env.BLOB_STORE_ID);

const retry = <T>(fn: () => Promise<T>) => withRetry(fn, { attempts: 3, baseMs: 300, shouldRetry: isTransient });

const localFile = path.join(process.cwd(), ".data", "admin-dismissed-alerts.json");

async function readLocalAll(): Promise<Record<string, string>> {
  try {
    return JSON.parse(await fs.readFile(localFile, "utf8"));
  } catch {
    return {};
  }
}

async function writeLocalAll(all: Record<string, string>) {
  await fs.mkdir(path.dirname(localFile), { recursive: true });
  await fs.writeFile(localFile, JSON.stringify(all, null, 2));
}

export async function dismissAlert(id: string): Promise<void> {
  if (!safeId(id)) throw new Error(`bad alert id ${id}`);
  const dismissedAt = new Date().toISOString();
  if (dismissalsConfigured()) {
    await retry(() =>
      put(blobPath(id), JSON.stringify({ id, dismissedAt }), {
        access: "private",
        addRandomSuffix: false,
        allowOverwrite: true,
        contentType: "application/json",
        cacheControlMaxAge: 60,
      }),
    );
    return;
  }
  const all = await readLocalAll();
  all[id] = dismissedAt;
  await writeLocalAll(all);
}

export async function undismissAlert(id: string): Promise<void> {
  if (!safeId(id)) return;
  if (dismissalsConfigured()) {
    await retry(() => del(blobPath(id)));
    return;
  }
  const all = await readLocalAll();
  delete all[id];
  await writeLocalAll(all);
}

/**
 * Every dismissed alert id. Never throws: a Blob hiccup must not take down the alerts page —
 * callers get no dismissals back and every alert shows again, which is the safe direction to fail in.
 */
export async function listDismissedAlertIds(): Promise<Set<string>> {
  try {
    if (!dismissalsConfigured()) return new Set(Object.keys(await readLocalAll()));
    const ids: string[] = [];
    let cursor: string | undefined;
    do {
      const page = await retry(() => list({ prefix: PREFIX, cursor, limit: 1000 }));
      for (const b of page.blobs) ids.push(decodeURIComponent(b.pathname.slice(PREFIX.length).replace(/\.json$/, "")));
      cursor = page.hasMore ? page.cursor : undefined;
    } while (cursor);
    return new Set(ids);
  } catch (e) {
    console.error("dismissed alerts list failed, showing every alert", e);
    return new Set();
  }
}
