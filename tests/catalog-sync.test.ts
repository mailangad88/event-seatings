import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// src/data/catalog.ts and catalog-products.ts read src/data/generated/catalog-sync.generated.json
// (via src/lib/catalog-sync-read.ts) as a plain static JSON import, so it bundles cleanly into
// client components too (see that file's comment for why — no `fs`). A static import is resolved
// once per module graph, so to exercise different sync contents per test we mock the JSON module
// itself with vi.doMock (not the hoisted vi.mock) rather than rewriting the real file on disk —
// that's also closer to how it actually behaves in production: the real file is only ever read
// once, at the start of a single `next build`, never swapped mid-process.
beforeEach(() => {
  vi.resetModules();
});

afterEach(() => {
  vi.doUnmock("@/data/generated/catalog-sync.generated.json");
});

describe("catalog.ts merging the build-time sync file", () => {
  it("never un-hides an out-of-area (Wisconsin) item, even though a safe field from the sync file still applies", async () => {
    // A real full-inventory row whose only vendor is Easy Breezy Bash Co. (out of the 75-mile
    // service area) — hidden today regardless of any admin edit; see hide-wisconsin-items-dec28.
    const wisconsinId = "peacock-chair-rental-sweetheart-chairs-in-adaline-brielle-in";
    vi.doMock("@/data/generated/catalog-sync.generated.json", () => ({
      default: { categories: {}, items: { [wisconsinId]: { name: "Renamed by admin" } } },
    }));

    const { catalogItems } = await import("@/data/catalog");
    const item = catalogItems.find((i) => i.id === wisconsinId);
    expect(item).toBeDefined();
    expect(item!.hidden).toBe(true);
    expect(item!.name).toBe("Renamed by admin");
  });

  it("hides an otherwise-visible item when the sync file carries showOnSite: false for it", async () => {
    vi.doMock("@/data/generated/catalog-sync.generated.json", () => ({
      default: { categories: {}, items: { "gold-chiavari": { showOnSite: false } } },
    }));

    const { catalogItems } = await import("@/data/catalog");
    const item = catalogItems.find((i) => i.id === "gold-chiavari");
    expect(item?.hidden).toBe(true);
  });

  it("leaves an item visible when the sync file has nothing for it", async () => {
    vi.doMock("@/data/generated/catalog-sync.generated.json", () => ({ default: { categories: {}, items: {} } }));

    const { catalogItems } = await import("@/data/catalog");
    const item = catalogItems.find((i) => i.id === "gold-chiavari");
    expect(item?.hidden).toBeFalsy();
  });

  it("falls back to empty when the sync module's shape is unexpected (e.g. hand-corrupted)", async () => {
    vi.doMock("@/data/generated/catalog-sync.generated.json", () => ({ default: "not an object" }));

    const { catalogItems } = await import("@/data/catalog");
    const item = catalogItems.find((i) => i.id === "gold-chiavari");
    expect(item?.hidden).toBeFalsy();
  });

  it("a category override can turn a launch-hidden category back on", async () => {
    vi.doMock("@/data/generated/catalog-sync.generated.json", () => ({
      default: { categories: { lounge: true }, items: {} },
    }));

    const { activeCategories } = await import("@/data/catalog-products");
    expect(activeCategories.some((c) => c.id === "lounge")).toBe(true);
  });

  it("a category override can turn an active category off", async () => {
    vi.doMock("@/data/generated/catalog-sync.generated.json", () => ({
      default: { categories: { chairs: false }, items: {} },
    }));

    const { activeCategories } = await import("@/data/catalog-products");
    expect(activeCategories.some((c) => c.id === "chairs")).toBe(false);
  });
});
