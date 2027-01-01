import type { Metadata } from "next";
import Image from "next/image";
import Link from "@/components/Link";
import { AdminHeader, Empty, Table, Tile } from "@/components/admin/AdminUi";
import { vendors } from "@/data/vendors";
import { getLiveCatalogItems, type LiveCatalogItem } from "@/lib/catalog-live";
import { getCategoriesWithLiveState } from "@/lib/category-overrides";
import { getOverride } from "@/lib/catalog-overrides";
import { customerPrice, MARKUP } from "@/lib/catalog-types";
import { money2 } from "@/lib/admin-view";
import { addProduct, removeNewProduct, saveProduct, saveVendorPrice, setCategoryVisibility, undoItem } from "./actions";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Catalog", robots: { index: false } };

const vendorName = (id?: string) => vendors.find((v) => v.id === id)?.name ?? id ?? "";

function Thumb({ src, alt }: { src?: string; alt: string }) {
  return (
    <div className="media h-12 w-12 shrink-0 overflow-hidden rounded-lg bg-line/40">
      {src && <Image src={src} alt={alt} width={48} height={48} className="h-full w-full object-cover" />}
    </div>
  );
}

export default async function CatalogPage(props: PageProps<"/admin/catalog">) {
  const sp = await props.searchParams;
  const tab = sp.tab === "prices" ? "prices" : "products";
  const q = typeof sp.q === "string" ? sp.q.trim().toLowerCase() : "";
  const category = typeof sp.category === "string" ? sp.category : "";
  const editId = typeof sp.edit === "string" ? sp.edit : "";

  const items = await getLiveCatalogItems();
  const categories = [...new Set(items.map((i) => i.category))].sort();
  const filtered = items.filter(
    (i) =>
      (!q || `${i.name} ${i.category} ${i.id}`.toLowerCase().includes(q)) &&
      (!category || i.category === category),
  );
  const hiddenCount = items.filter((i) => i.hidden).length;
  const liveCategories = await getCategoriesWithLiveState();
  const hiddenCategories = liveCategories.filter((c) => !c.liveActive);

  const href = (p: Record<string, string>) => {
    const u = new URLSearchParams({ tab, ...(q && { q }), ...(category && { category }), ...p });
    for (const [k, v] of [...u]) if (!v) u.delete(k);
    return `/admin/catalog${u.size ? `?${u}` : ""}`;
  };

  const editing = editId && editId !== "new" ? items.find((i) => i.id === editId) : undefined;
  const editingOverride = editing ? await getOverride(editing.id) : undefined;

  return (
    <div className="container-x py-10">
      <AdminHeader
        group="Catalog"
        title="Catalog"
        intro={
          <>
            What you sell (Products) and what it costs (Prices). Edit either yourself &mdash; changes to Products
            and Prices show up here and in the quote builder right away, with no deploy needed. A product&apos;s
            name, description, specs, photo, unit or on/off switch also reaches the public catalog pages (the
            Rentals menu, the category pages, search and the homepage) the next time the site is redeployed
            &mdash; never on its own, and never before then. The rental company&apos;s price never does; that
            stays here and in the quote builder, same as always.          </>
        }
      />

      <div className="mt-8 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Tile tone="wine" label="Items" value={items.length.toLocaleString()} />
        <Tile tone="amber" label="Hidden from the website" value={hiddenCount.toLocaleString()} />
        <Tile tone="gold" label="Starting customer price" value={`+${Math.round(MARKUP * 100)}%`} note="Added to the vendor price on new quotes. Set the real price on each quote" />
      </div>

      <details className="card mt-4 p-4 text-sm text-muted" open={hiddenCategories.length > 0}>
        <summary className="cursor-pointer font-medium text-ink">
          {hiddenCategories.length > 0
            ? `${hiddenCategories.length} ${hiddenCategories.length === 1 ? "category is" : "categories are"} off for launch`
            : "All categories are on"}
        </summary>
        <p className="mt-2">
          Turning a category off or on here takes effect right away in your quote builder picker and on this
          Catalog page &mdash; nothing is deleted, and you can switch it back any time. It reaches the Rentals
          menu, homepage, category pages and search the next time the site is redeployed, not before &mdash; so
          the quote builder and this page can be a step ahead of what customers see on the rest of the site
          until the next deploy goes out.        </p>
        <ul className="mt-3 divide-y divide-line">
          {liveCategories.map((c) => (
            <li key={c.id} className="flex items-center justify-between gap-4 py-2">
              <span>
                {c.name}
                {c.overridden && <span className="ml-2 text-xs text-gold">(admin override)</span>}
              </span>
              <form action={setCategoryVisibility}>
                <input type="hidden" name="id" value={c.id} />
                <input type="hidden" name="active" value={c.liveActive ? "off" : "on"} />
                <button type="submit" className={c.liveActive ? "btn-ghost btn-sm" : "btn-primary btn-sm"}>
                  {c.liveActive ? "Turn off" : "Turn on"}
                </button>
              </form>
            </li>
          ))}
        </ul>
      </details>

      <nav aria-label="Catalog tab" className="mt-8 flex flex-wrap gap-2">
        <Link href={href({ tab: "products", edit: "" })} className={tab === "products" ? "chip-active" : "chip"}>Products</Link>
        <Link href={href({ tab: "prices", edit: "" })} className={tab === "prices" ? "chip-active" : "chip"}>Prices</Link>
      </nav>

      <form action="/admin/catalog" className="mt-4 flex flex-wrap items-center gap-3">
        <input type="hidden" name="tab" value={tab} />
        <label className="min-w-0 flex-1 sm:max-w-xs">
          <span className="label">Search</span>
          <input name="q" defaultValue={q} placeholder="Name, category or id" className="field" />
        </label>
        <label>
          <span className="label">Category</span>
          <select name="category" defaultValue={category} className="field w-auto">
            <option value="">All categories</option>
            {categories.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </label>
        <button type="submit" className="btn-primary btn-sm">Filter</button>
        {(q || category) && <Link href={href({ q: "", category: "" })} className="btn-ghost btn-sm">Clear</Link>}
      </form>

      {tab === "products" && (
        <>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link href={href({ edit: "new" })} className="btn-primary btn-sm">+ Add product</Link>
          </div>

          {editId === "new" && (
            <form action={addProduct} className="card mt-4 flex max-w-xl flex-col gap-3 p-5">
              <div className="font-medium">New product</div>
              <label><span className="label">Name</span><input name="name" required className="field w-full" /></label>
              <label>
                <span className="label">Category</span>
                <select name="category" className="field w-full">
                  {categories.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </label>
              <label><span className="label">Unit</span><input name="unit" defaultValue="each" className="field w-full" /></label>
              <label><span className="label">Rental company&apos;s price</span><input name="vendor_price" type="number" min={0} step="0.01" className="field w-full" /></label>
              <div className="flex gap-2">
                <button type="submit" className="btn-primary btn-sm">Add product</button>
                <Link href={href({ edit: "" })} className="btn-ghost btn-sm">Cancel</Link>
              </div>
            </form>
          )}

          {editing && (
            <form action={saveProduct} className="card mt-4 flex max-w-xl flex-col gap-3 p-5">
              <input type="hidden" name="id" value={editing.id} />
              <div className="font-medium">Editing &mdash; {editing.name}</div>
              <label><span className="label">Name</span><input name="name" defaultValue={editing.name} className="field w-full" /></label>
              <label><span className="label">Category</span><input name="category" defaultValue={editing.category} className="field w-full" /></label>
              <label><span className="label">Description</span><textarea name="description" defaultValue={editing.description} className="field min-h-24 w-full" /></label>
              <label><span className="label">Photo URL</span><input name="image" defaultValue={editing.image} className="field w-full" /></label>
              <label className="flex items-center gap-2 text-sm font-medium">
                <input type="checkbox" name="show_on_site" defaultChecked={!editing.hidden} /> Show on the website
              </label>
              <p className="-mt-2 text-xs text-muted">
                Takes effect here and in the quote builder right away. Reaches the public Rentals catalog pages
                the next time the site is redeployed, not before.              </p>
              <label>
                <span className="label">Photo type</span>
                <select name="image_type" defaultValue={editing.imageType ?? "representative"} className="field w-full">
                  <option value="representative">Representative (shows the &quot;Representative image&quot; note)</option>
                  <option value="vendor_actual">Real partner photo (no disclaimer shown)</option>
                </select>
              </label>
              <label>
                <span className="label">Visual risk</span>
                <select name="visual_risk" defaultValue={editing.visualRisk ?? ""} className="field w-full">
                  <option value="">Use the category default</option>
                  <option value="low">Low &mdash; standard piece, little variation</option>
                  <option value="medium">Medium &mdash; some variation by vendor</option>
                  <option value="high">High &mdash; one-of-a-kind decor, shows &quot;Style inspiration&quot;</option>
                </select>
              </label>
              <label>
                <span className="label">Real partner photos (one URL per line)</span>
                <textarea
                  name="vendor_photo_urls"
                  defaultValue={(editing.vendorPhotoUrls ?? []).join("\n")}
                  placeholder="Paste photo links the partner sent you"
                  className="field min-h-20 w-full"
                />
                <span className="mt-1 block text-xs text-muted">
                  Never shown to the customer as text or a link &mdash; only the image itself can be attached to a quote.
                </span>
              </label>
              <div className="flex flex-wrap gap-2">
                <button type="submit" className="btn-primary btn-sm">Save</button>
                <Link href={href({ edit: "" })} className="btn-ghost btn-sm">Cancel</Link>
              </div>
            </form>
          )}
          {editing && editingOverride?.previous && (
            <form action={undoItem} className="mt-2">
              <input type="hidden" name="id" value={editing.id} />
              <button type="submit" className="btn-ghost btn-sm">Undo this item&apos;s last edit</button>
            </form>
          )}
          {editing && editingOverride?.isNew && (
            <form action={removeNewProduct} className="mt-2">
              <input type="hidden" name="id" value={editing.id} />
              <button type="submit" className="btn-ghost btn-sm text-rose">Remove this product</button>
            </form>
          )}

          <div className="mt-6">
            {filtered.length === 0 ? (
              <Empty>No products match that search.</Empty>
            ) : (
              <Table head={["", "Product", "Category", "Status", ""]}>
                {filtered.slice(0, 300).map((i) => (
                  <tr key={i.id}>
                    <td><Thumb src={i.image} alt={i.imageAlt ?? i.name} /></td>
                    <td className="font-medium">{i.name}</td>
                    <td className="text-muted">{i.category}</td>
                    <td>{i.hidden ? <span className="badge">Hidden</span> : <span className="badge-green">Live</span>}</td>
                    <td><Link href={href({ edit: i.id })} className="btn-ghost btn-sm">Edit</Link></td>
                  </tr>
                ))}
              </Table>
            )}
            {filtered.length > 300 && <p className="mt-3 text-xs text-muted">Showing the first 300 of {filtered.length.toLocaleString()} matching products. Search to narrow it down.</p>}
          </div>
        </>
      )}

      {tab === "prices" && (
        <div className="mt-6">
          <p className="card mb-4 border-wine/30 p-4 text-sm">
            A price is blank until a rental company gives it to you. Type it in here when they do.{" "}
            Changing a price here changes what <strong>new</strong> quotes use, starting the moment you save. It never
            touches a quote you&apos;ve already sent &mdash; that stays locked at the price it had when you built it. To
            fix a price on a quote already out, open that customer under Leads and edit the quote directly, same as today.
          </p>
          {filtered.length === 0 ? (
            <Empty>No items match that search.</Empty>
          ) : (
            <Table head={["Item", "Vendor", "Vendor price", "Starting customer price", ""]} right={[2, 3]}>
              {filtered.slice(0, 300).map((i) => (
                <PriceEditRow key={i.id} item={i} />
              ))}
            </Table>
          )}
          {filtered.length > 300 && <p className="mt-3 text-xs text-muted">Showing the first 300 of {filtered.length.toLocaleString()} matching items. Search to narrow it down.</p>}
        </div>
      )}
    </div>
  );
}

async function PriceEditRow({ item }: { item: LiveCatalogItem }) {
  const override = await getOverride(item.id);
  return (
    <tr>
      <td className="font-medium">{item.name}</td>
      <td className="text-muted">{vendorName(item.vendorId)}</td>
      <td className="text-right">
        <form action={saveVendorPrice} className="flex items-center justify-end gap-2">
          <input type="hidden" name="id" value={item.id} />
          <input name="vendor_price" type="number" min={0} step="0.01" defaultValue={item.vendorPrice || ""} placeholder="No price" className="field w-24 py-1.5 text-right" />
          <button type="submit" className="btn-ghost btn-sm">Save</button>
        </form>
      </td>
      <td className="text-right font-semibold">{item.vendorPrice ? money2(customerPrice(item)) : "–"}</td>
      <td>
        {override?.previous && (
          <form action={undoItem}>
            <input type="hidden" name="id" value={item.id} />
            <button type="submit" className="btn-ghost btn-sm">Undo</button>
          </form>
        )}
      </td>
    </tr>
  );
}
