"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { checkAdmin } from "@/lib/admin-auth";
import { deleteOverride, getOverride, putOverride, undoOverride } from "@/lib/catalog-overrides";
import { getCatalogItem } from "@/data/catalog";

// Server Actions can be POSTed to from any URL, so each one checks the admin password itself.
async function requireAdmin() {
  if (checkAdmin((await headers()).get("authorization")) !== "ok") throw new Error("Unauthorized");
}

const text = (v: FormDataEntryValue | null, max = 2000) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const num = (v: FormDataEntryValue | null) => {
  const n = Number(text(v, 20));
  return Number.isFinite(n) && n >= 0 ? n : undefined;
};
const cents = (n: number) => Math.round(n * 100) / 100;
const revalidateCatalog = () => {
  revalidatePath("/admin/catalog");
  revalidatePath("/quote");
};

const slugify = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60) || "product";

// Products tab: name, category, description, photo URL, and whether it shows on the website. Never
// touches price — that's the Prices tab's `saveVendorPrice`, kept separate so a product edit can
// never accidentally change what a customer is charged.
export async function saveProduct(formData: FormData) {
  await requireAdmin();
  const id = text(formData.get("id"), 80);
  if (!id) return;
  await putOverride(id, {
    name: text(formData.get("name"), 120) || undefined,
    category: text(formData.get("category"), 60) || undefined,
    description: text(formData.get("description"), 2000) || undefined,
    image: text(formData.get("image"), 500) || undefined,
    showOnSite: formData.get("show_on_site") === "on",
  });
  revalidateCatalog();
}

// Prices tab: just the rental company's price. The customer price and margin are always computed
// from it (src/lib/catalog-types.ts), never stored separately, so they can't drift out of sync.
export async function saveVendorPrice(formData: FormData) {
  await requireAdmin();
  const id = text(formData.get("id"), 80);
  const vendorPrice = num(formData.get("vendor_price"));
  if (!id || vendorPrice === undefined) return;
  await putOverride(id, { vendorPrice: cents(vendorPrice) });
  revalidateCatalog();
}

// Undoes the item's most recent edit (one step), whichever tab made it.
export async function undoItem(formData: FormData) {
  await requireAdmin();
  const id = text(formData.get("id"), 80);
  if (!id) return;
  await undoOverride(id);
  revalidateCatalog();
}

// A brand-new product that isn't in the base catalog at all. Existing catalog items can only be
// edited or hidden, never deleted here, since the underlying row still ships in the code — only a
// product admin added this way can be removed outright.
export async function addProduct(formData: FormData) {
  await requireAdmin();
  const name = text(formData.get("name"), 120);
  const category = text(formData.get("category"), 60) || "Decor";
  const vendorPrice = num(formData.get("vendor_price")) ?? 0;
  const unit = text(formData.get("unit"), 40) || "each";
  if (!name) return;
  let id = slugify(name);
  if (getCatalogItem(id) || (await getOverride(id))) id = `${id}-${Math.random().toString(36).slice(2, 6)}`;
  await putOverride(id, { name, category, vendorPrice: cents(vendorPrice), unit, isNew: true, showOnSite: true });
  revalidateCatalog();
}

// Removes a product admin added (isNew only) entirely, including its price. A base catalog item
// should be hidden instead (the "Show on the website" toggle on the Products tab), not deleted here.
export async function removeNewProduct(formData: FormData) {
  await requireAdmin();
  const id = text(formData.get("id"), 80);
  if (!id) return;
  const o = await getOverride(id);
  if (!o?.isNew) return;
  await deleteOverride(id);
  revalidateCatalog();
}
