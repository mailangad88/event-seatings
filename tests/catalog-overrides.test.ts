import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CatalogOverride } from "@/lib/catalog-overrides";

// catalog-overrides.ts's Blob store, replaced with an in-memory fake, same approach as
// tests/store-fallback.test.ts uses for leads.
const blobs = new Map<string, string>();
vi.mock("@vercel/blob", () => ({
  put: async (pathname: string, value: string) => void blobs.set(pathname, value),
  get: async (pathname: string) => {
    const value = blobs.get(pathname);
    if (value === undefined) return { statusCode: 404, stream: undefined };
    return { statusCode: 200, stream: new Response(value).body };
  },
  del: async (pathname: string) => void blobs.delete(pathname),
  list: async ({ prefix }: { prefix: string }) => ({
    blobs: [...blobs.keys()]
      .filter((k) => k.startsWith(prefix))
      .map((pathname) => ({ pathname, uploadedAt: new Date() })),
    hasMore: false,
  }),
}));

beforeEach(() => {
  vi.resetModules();
  blobs.clear();
  process.env.BLOB_READ_WRITE_TOKEN = "blob";
});

describe("putOverride / getOverride", () => {
  it("saves a partial edit and reads it back", async () => {
    const { putOverride, getOverride } = await import("@/lib/catalog-overrides");
    await putOverride("gold-chiavari", { vendorPrice: 5.5 });
    const o = await getOverride("gold-chiavari");
    expect(o?.vendorPrice).toBe(5.5);
  });

  it("merges a second edit onto the first instead of replacing it", async () => {
    const { putOverride, getOverride } = await import("@/lib/catalog-overrides");
    await putOverride("gold-chiavari", { vendorPrice: 5.5 });
    await putOverride("gold-chiavari", { name: "Gold Chiavari Chair" });
    const o = await getOverride("gold-chiavari");
    expect(o?.vendorPrice).toBe(5.5);
    expect(o?.name).toBe("Gold Chiavari Chair");
  });

  it("rejects an unsafe id", async () => {
    const { putOverride } = await import("@/lib/catalog-overrides");
    await expect(putOverride("../../etc/passwd", { name: "x" })).rejects.toThrow();
  });
});

describe("undoOverride", () => {
  it("restores the value from right before the last edit", async () => {
    const { putOverride, undoOverride, getOverride } = await import("@/lib/catalog-overrides");
    await putOverride("gold-chiavari", { vendorPrice: 5 });
    await putOverride("gold-chiavari", { vendorPrice: 9 });
    expect(await undoOverride("gold-chiavari")).toBe(true);
    const o = await getOverride("gold-chiavari");
    expect(o?.vendorPrice).toBe(5);
  });

  it("does nothing on an item with no previous edit", async () => {
    const { putOverride, undoOverride } = await import("@/lib/catalog-overrides");
    await putOverride("gold-chiavari", { vendorPrice: 5 });
    expect(await undoOverride("gold-chiavari")).toBe(false);
  });

  it("is false for an item with no override at all", async () => {
    const { undoOverride } = await import("@/lib/catalog-overrides");
    expect(await undoOverride("never-edited")).toBe(false);
  });
});

describe("deleteOverride / listOverrides", () => {
  it("lists every saved override and drops one on delete", async () => {
    const { putOverride, deleteOverride, listOverrides } = await import("@/lib/catalog-overrides");
    await putOverride("gold-chiavari", { vendorPrice: 5 });
    await putOverride("silver-chiavari", { vendorPrice: 6 });
    expect((await listOverrides()).map((o) => o.id).sort()).toEqual(["gold-chiavari", "silver-chiavari"]);
    await deleteOverride("gold-chiavari");
    expect((await listOverrides()).map((o) => o.id)).toEqual(["silver-chiavari"]);
  });

  it("never throws when the store is unreadable, returning no overrides instead", async () => {
    vi.doMock("@vercel/blob", () => ({
      put: async () => {},
      get: async () => {
        throw new Error("network error");
      },
      del: async () => {},
      list: async () => {
        throw new Error("network error");
      },
    }));
    const { listOverrides } = await import("@/lib/catalog-overrides");
    await expect(listOverrides()).resolves.toEqual([]);
  });
});

describe("local fallback (no Blob store configured)", () => {
  it("still saves and reads overrides, from a local file instead of Blob", async () => {
    delete process.env.BLOB_READ_WRITE_TOKEN;
    delete process.env.BLOB_STORE_ID;
    vi.doMock("fs", async (importOriginal) => {
      const actual = await importOriginal<typeof import("fs")>();
      const store = new Map<string, string>();
      return {
        ...actual,
        promises: {
          ...actual.promises,
          mkdir: async () => {},
          readFile: async (p: string) => {
            const v = store.get(String(p));
            if (v === undefined) throw Object.assign(new Error("not found"), { code: "ENOENT" });
            return v;
          },
          writeFile: async (p: string, data: string) => void store.set(String(p), data),
        },
      };
    });
    const { putOverride, getOverride } = await import("@/lib/catalog-overrides");
    await putOverride("gold-chiavari", { vendorPrice: 5.5 } satisfies Partial<CatalogOverride>);
    const o = await getOverride("gold-chiavari");
    expect(o?.vendorPrice).toBe(5.5);
  });
});
