import "server-only";
import { get, list, put } from "@vercel/blob";
import { randomBytes } from "crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { isTransient, withRetry } from "./retry";
import type {
  ApplicationActivity,
  NewVendorApplication,
  VendorApplication,
} from "./vendor-application-types";

export * from "./vendor-application-types";

// Vendor sign-ups from /partners/onboard. Stored in the Supabase table vendor_applications (supabase/schema.sql)
// when Supabase is connected, otherwise in the same private Vercel Blob store as leads (lib/lead-backup.ts) —
// NOT a local file. Supabase has never been connected in production (see MEMORY.md), so every submission so
// far has gone through this Blob path. An earlier version of this file fell back to writing `.data/db.json`
// under process.cwd(), which doesn't persist on Vercel's read-only deployment filesystem — submissions through
// that path would either fail outright or silently vanish on the next deploy. Fixed 2027-01-01, found during
// an admin-UI cleanup pass, before any real loss was confirmed either way.

let supabase: SupabaseClient | null | undefined;
function sb() {
  if (supabase === undefined) {
    const url = process.env.SUPABASE_URL;
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
    supabase = url && key ? createClient(url, key, { auth: { persistSession: false } }) : null;
  }
  return supabase;
}

// Same preview/production split as lead-backup.ts, so a PR preview never reads or writes real applications.
const PREFIX = process.env.VERCEL_ENV === "production" ? "vendor-applications/" : "vendor-applications-preview/";
const blobPath = (id: string) => `${PREFIX}${id}.json`;
const retry = <T>(fn: () => Promise<T>) => withRetry(fn, { attempts: 3, baseMs: 300, shouldRetry: isTransient });

async function blobPutApplication(app: VendorApplication) {
  await retry(() =>
    put(blobPath(app.id), JSON.stringify(app), {
      access: "private",
      addRandomSuffix: false,
      allowOverwrite: true,
      contentType: "application/json",
      cacheControlMaxAge: 60,
    }),
  );
}
async function blobGetApplication(id: string): Promise<VendorApplication | undefined> {
  const res = await retry(() => get(blobPath(id), { access: "private", useCache: false }));
  if (!res || res.statusCode !== 200) return undefined;
  return JSON.parse(await new Response(res.stream).text()) as VendorApplication;
}
async function blobListApplications(): Promise<VendorApplication[]> {
  const ids: string[] = [];
  let cursor: string | undefined;
  do {
    const page = await retry(() => list({ prefix: PREFIX, cursor, limit: 1000 }));
    for (const b of page.blobs) ids.push(b.pathname.slice(PREFIX.length).replace(/\.json$/, ""));
    cursor = page.hasMore ? page.cursor : undefined;
  } while (cursor);
  const out: VendorApplication[] = [];
  for (let i = 0; i < ids.length; i += 24) {
    const batch = ids.slice(i, i + 24);
    const apps = await Promise.all(batch.map((id) => blobGetApplication(id).catch(() => undefined)));
    for (const a of apps) if (a) out.push(a);
  }
  return out.sort((a, b) => b.created_at.localeCompare(a.created_at));
}

// The table doesn't exist until schema.sql is re-run. Callers treat that as "not set up" rather than an error.
export class ApplicationsTableMissing extends Error {}
const missing = (e: { code?: string; message: string }) => e.code === "42P01" || e.code === "PGRST205" || /vendor_applications/.test(e.message);

export async function addVendorApplication(input: NewVendorApplication): Promise<VendorApplication> {
  const row: VendorApplication = {
    ...input,
    id: crypto.randomUUID(),
    created_at: new Date().toISOString(),
    status: "submitted",
    status_token: randomBytes(16).toString("hex"),
    activity: [],
  };
  const client = sb();
  if (client) {
    const { error } = await client.from("vendor_applications").insert(row);
    if (error) throw missing(error) ? new ApplicationsTableMissing(error.message) : error;
    return row;
  }
  await blobPutApplication(row);
  return row;
}

export async function listVendorApplications(): Promise<VendorApplication[]> {
  const client = sb();
  if (client) {
    const { data, error } = await client.from("vendor_applications").select("*").order("created_at", { ascending: false }).limit(2000);
    if (error) {
      if (missing(error)) return [];
      throw error;
    }
    return data ?? [];
  }
  return blobListApplications();
}

export async function getVendorApplication(id: string): Promise<VendorApplication | undefined> {
  if (!/^[0-9a-f-]{36}$/.test(id)) return undefined;
  const client = sb();
  if (client) {
    const { data, error } = await client.from("vendor_applications").select("*").eq("id", id).maybeSingle();
    if (error) {
      if (missing(error)) return undefined;
      throw error;
    }
    return data ?? undefined;
  }
  return blobGetApplication(id);
}

// The vendor's own status page looks the application up by its random token, so the link is the key.
export async function getVendorApplicationByToken(token: string): Promise<VendorApplication | undefined> {
  if (!/^[a-f0-9]{32}$/.test(token)) return undefined;
  const client = sb();
  if (client) {
    const { data, error } = await client.from("vendor_applications").select("*").eq("status_token", token).maybeSingle();
    if (error) {
      if (missing(error)) return undefined;
      throw error;
    }
    return data ?? undefined;
  }
  return (await blobListApplications()).find((a) => a.status_token === token);
}

export type ApplicationPatch = Partial<Pick<VendorApplication, "status" | "linked_vendor_id" | "admin_notes">>;

// Saves admin edits and appends `log` to the application's activity timeline.
export async function updateVendorApplication(id: string, patch: ApplicationPatch, log: Omit<ApplicationActivity, "at">[] = []) {
  const current = await getVendorApplication(id);
  if (!current) throw new Error(`Application ${id} not found`);
  const now = new Date().toISOString();
  const changes: Record<string, unknown> = {
    updated_at: now,
    activity: [...(current.activity ?? []), ...log.map((a) => ({ ...a, at: now }))],
  };
  for (const [k, v] of Object.entries(patch)) changes[k] = v === undefined || v === "" ? null : v;

  const client = sb();
  if (client) {
    const { error } = await client.from("vendor_applications").update(changes).eq("id", id);
    if (error) throw error;
    return;
  }
  const next = { ...current, ...changes } as Record<string, unknown>;
  for (const k of Object.keys(next)) if (next[k] === null) delete next[k];
  await blobPutApplication(next as VendorApplication);
}
