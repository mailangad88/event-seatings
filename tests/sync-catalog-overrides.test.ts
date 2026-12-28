import { beforeEach, describe, expect, it, vi } from "vitest";

// Same in-memory Blob fake tests/catalog-overrides.test.ts uses.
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

describe("buildSyncPayload — the allowlist that crosses from admin's Blob overrides into public data", () => {
  it("never lets vendorPrice, vendorId or vendorPhotoUrls through for an item", async () => {
    const { putOverride } = await import("@/lib/catalog-overrides");
    await putOverride("gold-chiavari", {
      name: "Gold Chiavari Chair",
      vendorPrice: 999,
      vendorId: "halls-rental",
      vendorPhotoUrls: ["https://example.com/halls-rental-photo.jpg"],
      imageType: "vendor_actual",
    });

    const { buildSyncPayload } = await import("../scripts/sync-catalog-overrides");
    const payload = await buildSyncPayload();

    expect(payload.items["gold-chiavari"]).toEqual({ name: "Gold Chiavari Chair", imageType: "vendor_actual" });
    expect(payload.items["gold-chiavari"]).not.toHaveProperty("vendorPrice");
    expect(payload.items["gold-chiavari"]).not.toHaveProperty("vendorId");
    expect(payload.items["gold-chiavari"]).not.toHaveProperty("vendorPhotoUrls");
    // Belt and suspenders: nothing in the serialized payload mentions the vendor at all.
    expect(JSON.stringify(payload)).not.toContain("halls-rental");
    expect(JSON.stringify(payload)).not.toContain("999");
  });

  it("skips a brand-new admin-added product (isNew) rather than inventing unsafe fields for it", async () => {
    const { putOverride } = await import("@/lib/catalog-overrides");
    await putOverride("brand-new-widget", { isNew: true, name: "Something new", vendorPrice: 10, vendorId: "halls-rental" });

    const { buildSyncPayload } = await import("../scripts/sync-catalog-overrides");
    const payload = await buildSyncPayload();

    expect(payload.items["brand-new-widget"]).toBeUndefined();
  });

  it("carries a category on/off override through untouched", async () => {
    const { setCategoryActive } = await import("@/lib/category-overrides");
    await setCategoryActive("lounge", true); // admin turning a hidden-at-launch category back on

    const { buildSyncPayload } = await import("../scripts/sync-catalog-overrides");
    const payload = await buildSyncPayload();

    expect(payload.categories.lounge).toBe(true);
  });

  it("falls back to empty when the override store can't be read, never throwing", async () => {
    delete process.env.BLOB_READ_WRITE_TOKEN; // not configured, and no local .data file either
    const { buildSyncPayload } = await import("../scripts/sync-catalog-overrides");
    await expect(buildSyncPayload()).resolves.toEqual({ categories: {}, items: {} });
  });

  it("skips one malformed override without losing the others", async () => {
    const { putOverride } = await import("@/lib/catalog-overrides");
    await putOverride("gold-chiavari", { name: "Gold Chiavari Chair" });
    await putOverride("silver-chiavari", { name: "Silver Chiavari Chair" });
    // Corrupt one override's stored blob directly so listOverrides() hits bad JSON for just that id.
    const prefix = [...blobs.keys()].find((k) => k.includes("silver-chiavari"))!;
    blobs.set(prefix, "{ not valid json");

    const { buildSyncPayload } = await import("../scripts/sync-catalog-overrides");
    const payload = await buildSyncPayload();

    expect(payload.items["gold-chiavari"]).toEqual({ name: "Gold Chiavari Chair" });
    expect(payload.items["silver-chiavari"]).toBeUndefined();
  });
});
