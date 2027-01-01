import { beforeEach, describe, expect, it, vi } from "vitest";
import { madeUpLeads } from "./fixtures/made-up-leads";

const db = { url: "", statements: [] as string[], answer: {} as Record<string, unknown> };
vi.mock("@neondatabase/serverless", () => ({
  neon: (url: string) => {
    db.url = url;
    return {
      query: (q: string) => (q.startsWith("select") ? Promise.resolve([db.answer]) : q),
      transaction: async (qs: string[]) => { db.statements = qs; },
    };
  },
}));
const files = { count: 0 };
vi.mock("@/lib/lead-backup", () => ({ backupCountLeads: async () => files.count }));
vi.mock("@/lib/store", () => ({ listLeads: async () => madeUpLeads }));
vi.mock("@/lib/catalog-live", () => ({ getLiveCatalogItems: async () => [] }));
vi.mock("@/lib/catalog-overrides", () => ({ listOverrides: async () => [] }));

import { expectedCheck } from "@/lib/db-copy";
import { practiceBlocked, runPracticeCopy } from "@/lib/practice-copy";

const real = "postgresql://u:p@ep-real-one-123-pooler.c-18.us-east-1.aws.neon.tech/neondb";
const realDirect = "postgresql://u:p@ep-real-one-123.c-18.us-east-1.aws.neon.tech/neondb";
const practice = "postgresql://u:p@ep-wild-sound-bmhq5hzw.c-18.us-east-1.aws.neon.tech/neondb";

describe("practice copy to Neon", () => {
  beforeEach(() => {
    db.statements = [];
    files.count = madeUpLeads.length;
    db.answer = { ...expectedCheck({ leads: madeUpLeads, items: [], vendors: [] }) };
    vi.stubEnv("DATABASE_URL", real);
    vi.stubEnv("DATABASE_URL_UNPOOLED", realDirect);
    vi.stubEnv("NEON_PRACTICE_URL", practice);
  });

  it("refuses the real database, by its pooled or direct address", () => {
    expect(practiceBlocked(realDirect, [real])).toContain("real database");
    expect(practiceBlocked(real, [realDirect])).toContain("real database");
    expect(practiceBlocked(practice, [real, realDirect])).toBeUndefined();
  });
  it("refuses any other Neon database, including another address for the real one", () => {
    for (const host of ["ep-other-business-1", "ep-real-one-123-rrf", "ep-real-one-123-rrf-pooler"]) {
      expect(practiceBlocked(`postgresql://u:p@${host}.c-18.us-east-1.aws.neon.tech/neondb`, [real, realDirect])).toContain("different database");
    }
  });
  it("accepts the practice branch's pooled address", () => {
    expect(practiceBlocked(practice.replace("bmhq5hzw.", "bmhq5hzw-pooler."), [real, realDirect])).toBeUndefined();
  });
  it("refuses when an address is missing or isn't Neon", () => {
    expect(practiceBlocked(undefined, [real])).toBeTruthy();
    expect(practiceBlocked("not a url", [real])).toBeTruthy();
    expect(practiceBlocked(practice, [])).toBeTruthy();
    expect(practiceBlocked(practice, [real, undefined])).toBeTruthy();
  });
  it("writes nothing when it refuses", async () => {
    vi.stubEnv("NEON_PRACTICE_URL", real);
    expect((await runPracticeCopy()).ok).toBe(false);
    expect(db.statements).toEqual([]);
  });
  it("copies to the practice address and reports a match", async () => {
    expect(await runPracticeCopy()).toMatchObject({ ok: true, message: "Everything matches. Product edits included: 0." });
    expect(db.url).toBe(practice);
    expect(db.statements.length).toBeGreaterThan(5);
  });
  it("reports a customer file that couldn't be read, and a wrong total", async () => {
    files.count += 1;
    db.answer.payments = "1.00";
    const r = await runPracticeCopy();
    expect(r.ok).toBe(false);
    expect(r.checks!.filter((c) => !c.match).map((c) => c.name)).toEqual(["customer files read from storage", "payments"]);
  });
});
