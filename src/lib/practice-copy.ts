import "server-only";
import { isDeepStrictEqual } from "node:util";
import { neon } from "@neondatabase/serverless";
import { vendors } from "@/data/vendors";
import { getLiveCatalogItems } from "./catalog-live";
import { listOverrides } from "./catalog-overrides";
import { buildCopy, CHECK_SQL, expectedCheck, toSql, type CopyProblem } from "./db-copy";
import { backupCountLeads } from "./lead-backup";
import { resolveItemId } from "./legacy-item-ids";
import { listLeads } from "./store";

// Copies the real customers, products and vendors into a Neon PRACTICE branch, so the counts can be checked
// before anything goes into the real database. It only reads from Blob. Remove this once the switch to Neon is done.

export type PracticeResult = {
  ok: boolean;
  message: string;
  checks?: { name: string; expected: string; copied: string; match: boolean }[];
  problems?: CopyProblem[];
};

/** The practice-real-customers branch in Neon. The copy may write here and nowhere else. */
const PRACTICE_ENDPOINT = "ep-wild-sound-bmhq5hzw";

/** Neon's id for the computer behind a connection address. Pooled and direct addresses share it. */
function endpoint(url: string | undefined): string | undefined {
  try {
    const host = new URL(url ?? "").hostname;
    return host.endsWith(".neon.tech") ? host.split(".")[0].replace(/-pooler$/, "") : undefined;
  } catch {
    return undefined;
  }
}

/** Why the copy must not run, or undefined when the practice address is safely not the real database. */
export function practiceBlocked(practice: string | undefined, real: (string | undefined)[]): string | undefined {
  if (!practice) return "The practice branch address (NEON_PRACTICE_URL) isn't set in Vercel yet.";
  const target = endpoint(practice);
  if (!target) return "NEON_PRACTICE_URL isn't a Neon address.";
  const live = real.map(endpoint);
  // If we can't tell what the real database is, we can't be sure this isn't it.
  if (!live.length || live.some((e) => !e)) return "The real database address can't be read, so the copy can't be sure it's using the practice branch.";
  if (live.includes(target)) return "NEON_PRACTICE_URL points at the real database. Use the practice branch's address instead.";
  if (target !== PRACTICE_ENDPOINT) return "NEON_PRACTICE_URL points at a different database. Use the address of the practice-real-customers branch.";
  return undefined;
}

export const practiceStatus = () => practiceBlocked(process.env.NEON_PRACTICE_URL, [process.env.DATABASE_URL, process.env.DATABASE_URL_UNPOOLED]);

const show = (v: unknown) =>
  v && typeof v === "object" ? Object.entries(v).sort(([a], [b]) => a.localeCompare(b)).map(([k, n]) => `${k.replaceAll("_", " ")} ${n}`).join(", ") || "none" : String(v ?? "missing");

export async function runPracticeCopy(): Promise<PracticeResult> {
  const blocked = practiceStatus();
  if (blocked) return { ok: false, message: blocked };

  const [leads, files, items, edits] = await Promise.all([listLeads(), backupCountLeads(), getLiveCatalogItems(), listOverrides()]);
  const source = { leads, items, vendors, resolveItemId };
  const { rows, problems } = buildCopy(source);

  const sql = neon(process.env.NEON_PRACTICE_URL!);
  // One transaction: either everything goes in or nothing does.
  await sql.transaction(toSql(rows).map((q) => sql.query(q)));
  const [copied] = await sql.query(CHECK_SQL);

  const checks: NonNullable<PracticeResult["checks"]> = Object.entries(expectedCheck(source)).map(([name, expected]) => ({
    name: name.replaceAll("_", " "), expected: show(expected), copied: show(copied[name]), match: isDeepStrictEqual(expected, copied[name]),
  }));
  checks.unshift({ name: "customer files read from storage", expected: String(files), copied: String(leads.length), match: files === leads.length });
  const ok = checks.every((c) => c.match);
  return { ok, message: ok ? `Everything matches. Product edits included: ${edits.length}.` : "Some numbers don't match. Nothing in the real database or your saved customers was changed.", checks, problems };
}
