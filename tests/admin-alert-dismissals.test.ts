import { beforeEach, describe, expect, it, vi } from "vitest";

// admin-alert-dismissals.ts's Blob store, replaced with an in-memory fake, same approach as
// tests/catalog-overrides.test.ts uses.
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

describe("dismissAlert / listDismissedAlertIds", () => {
  it("hides an id once dismissed", async () => {
    const { dismissAlert, listDismissedAlertIds } = await import("@/lib/admin-alert-dismissals");
    await dismissAlert("prop-abc123");
    expect(await listDismissedAlertIds()).toEqual(new Set(["prop-abc123"]));
  });

  it("lists more than one dismissed id", async () => {
    const { dismissAlert, listDismissedAlertIds } = await import("@/lib/admin-alert-dismissals");
    await dismissAlert("prop-abc123");
    await dismissAlert("unpaid-xyz789");
    expect(await listDismissedAlertIds()).toEqual(new Set(["prop-abc123", "unpaid-xyz789"]));
  });

  it("rejects an empty id", async () => {
    const { dismissAlert } = await import("@/lib/admin-alert-dismissals");
    await expect(dismissAlert("")).rejects.toThrow();
  });
});

describe("undismissAlert", () => {
  it("brings a dismissed alert back", async () => {
    const { dismissAlert, undismissAlert, listDismissedAlertIds } = await import("@/lib/admin-alert-dismissals");
    await dismissAlert("prop-abc123");
    await undismissAlert("prop-abc123");
    expect(await listDismissedAlertIds()).toEqual(new Set());
  });
});

describe("never throws when the store is unreadable", () => {
  it("shows every alert instead of failing the page", async () => {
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
    const { listDismissedAlertIds } = await import("@/lib/admin-alert-dismissals");
    await expect(listDismissedAlertIds()).resolves.toEqual(new Set());
  });
});

describe("local fallback (no Blob store configured)", () => {
  it("still saves and reads dismissals, from a local file instead of Blob", async () => {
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
    const { dismissAlert, listDismissedAlertIds } = await import("@/lib/admin-alert-dismissals");
    await dismissAlert("prop-abc123");
    expect(await listDismissedAlertIds()).toEqual(new Set(["prop-abc123"]));
  });
});
