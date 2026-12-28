import { describe, expect, it, vi } from "vitest";
import type { CatalogOverride } from "@/lib/catalog-overrides";

// Catalog-live.ts merges admin overrides onto src/data/catalog.ts's static catalogItems. Replace
// listOverrides with a controllable fake rather than pulling in the whole ~2,500-item real catalog
// and Blob store, and only check the merge logic itself.
let overrides: CatalogOverride[] = [];
vi.mock("@/lib/catalog-overrides", () => ({
  listOverrides: async () => overrides,
}));

// Category-level visibility (src/lib/category-overrides.ts) is checked separately from per-item
// overrides above; stub it so this file can also check a category toggle hides/shows an item live.
let activeCategoryIds = new Set(["chairs"]);
vi.mock("@/lib/category-overrides", () => ({
  getActiveCategoryIds: async () => activeCategoryIds,
}));

vi.mock("@/data/vendors", () => ({
  vendors: [],
  isInServiceArea: () => true,
}));

const base = {
  id: "gold-chiavari",
  name: "Gold Chiavari Chair",
  category: "Chairs",
  categoryId: "chairs",
  unit: "each",
  specs: "",
  description: "A gold chiavari chair.",
  vendorPrice: 4,
  vendorId: "vendor-a",
  priceSource: "listed" as const,
  altOffers: [],
  backupVendorIds: [],
  priceCheckedAt: "2026-01-01",
  keywords: ["gold chiavari chair rental chicago"],
  featured: false,
};

vi.mock("@/data/catalog", () => ({
  catalogItems: [base],
  categories: [{ id: "chairs", name: "Chairs" }],
}));

describe("getLiveCatalogItems", () => {
  it("returns the base catalog untouched when there are no overrides", async () => {
    overrides = [];
    const { getLiveCatalogItems } = await import("@/lib/catalog-live");
    expect(await getLiveCatalogItems()).toEqual([{ ...base, imageType: "representative", visualRisk: "medium", vendorPhotoUrls: [], hidden: false }]);
  });

  it("applies a vendor price edit without touching anything else", async () => {
    overrides = [{ id: "gold-chiavari", vendorPrice: 9, updated_at: "2026-02-01" }];
    const { getLiveCatalogItems } = await import("@/lib/catalog-live");
    const [item] = await getLiveCatalogItems();
    expect(item.vendorPrice).toBe(9);
    expect(item.name).toBe(base.name);
  });

  it("hides an item when showOnSite is set to false, but keeps it in the full list", async () => {
    overrides = [{ id: "gold-chiavari", showOnSite: false, updated_at: "2026-02-01" }];
    const { getLiveCatalogItems, getLiveVisibleCatalogItems } = await import("@/lib/catalog-live");
    expect((await getLiveCatalogItems())[0].hidden).toBe(true);
    expect(await getLiveVisibleCatalogItems()).toEqual([]);
  });

  it("adds a brand-new, admin-created product that has no base catalog row", async () => {
    overrides = [{ id: "new-thing", isNew: true, name: "New Thing", vendorPrice: 3, updated_at: "2026-02-01" }];
    const { getLiveCatalogItems } = await import("@/lib/catalog-live");
    const items = await getLiveCatalogItems();
    expect(items).toHaveLength(2);
    const added = items.find((i) => i.id === "new-thing");
    expect(added?.name).toBe("New Thing");
    expect(added?.vendorPrice).toBe(3);
  });

  it("falls back to the base catalog when the override store comes back empty (e.g. unreadable)", async () => {
    // catalog-overrides.ts's listOverrides() never throws — a Blob outage surfaces as an empty
    // list, which this layer already treats the same as "no overrides yet".
    overrides = [];
    const { getLiveCatalogItems } = await import("@/lib/catalog-live");
    expect(await getLiveCatalogItems()).toEqual([{ ...base, imageType: "representative", visualRisk: "medium", vendorPhotoUrls: [], hidden: false }]);
  });

  it("hides every item in a category the admin has turned off live, with no per-item override needed", async () => {
    overrides = [];
    activeCategoryIds = new Set(); // "chairs" (this item's category) is off
    const { getLiveCatalogItems } = await import("@/lib/catalog-live");
    expect((await getLiveCatalogItems())[0].hidden).toBe(true);
    activeCategoryIds = new Set(["chairs"]); // reset for later tests
  });
});
