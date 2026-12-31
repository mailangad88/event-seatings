import type { Metadata } from "next";
import Link from "@/components/Link";
import { AdminHeader, Tile } from "@/components/admin/AdminUi";
import { CustomersTable, type CustomerRow } from "@/components/admin/CustomersTable";
import { chicagoDay, customerStatuses, normalizeCustomerStatus, prettyDay } from "@/lib/admin-view";
import { hasMoneyOnRecord, listLeads, type Lead } from "@/lib/store";
import { archiveOne, bulkArchive, bulkDelete, deleteOne, setStatus, unarchiveOne } from "./actions";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Customers", robots: { index: false } };

const row = (l: Lead): CustomerRow => ({
  id: l.id,
  name: l.name || l.email || l.phone || "Unknown",
  eventDate: l.event_date ? prettyDay(l.event_date) : "",
  status: normalizeCustomerStatus(l.status),
  archived: Boolean(l.archived_at),
  hasMoney: hasMoneyOnRecord(l),
});

export default async function CustomersPage(props: PageProps<"/admin/customers">) {
  const sp = await props.searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim().toLowerCase() : "";
  const statusFilter = typeof sp.status === "string" ? sp.status : "";
  const showArchived = sp.archived === "1";
  const error = typeof sp.error === "string" ? sp.error : "";
  const today = chicagoDay();

  const all = (await listLeads()).filter((l) => l.kind !== "partner");
  const active = all.filter((l) => !l.archived_at);
  const archived = all.filter((l) => l.archived_at);
  const base = showArchived ? archived : active;

  const shown = base.filter(
    (l) =>
      (!q || [l.name, l.email, l.phone, l.city].some((v) => v?.toLowerCase().includes(q))) &&
      (!statusFilter || normalizeCustomerStatus(l.status) === statusFilter),
  );

  const upcoming = active.filter((l) => l.event_date && l.event_date >= today).length;

  const href = (p: Record<string, string>) => {
    const u = new URLSearchParams({ ...(q && { q }), ...(statusFilter && { status: statusFilter }), ...(showArchived && { archived: "1" }), ...p });
    for (const [k, v] of [...u]) if (!v) u.delete(k);
    return `/admin/customers${u.size ? `?${u}` : ""}`;
  };

  return (
    <div className="container-x py-10">
      <AdminHeader
        group="Customers"
        title="Customers"
        intro="Every customer in one list, with a status you can set yourself."
        actions={
          <>
            <Link href="/admin/customers/new" className="btn-primary btn-sm">Add customer</Link>
            <a href="/admin/export" className="btn-ghost btn-sm">Download CSV</a>
          </>
        }
      />

      <div className="mt-8 grid grid-cols-2 gap-4 lg:grid-cols-3">
        <Tile tone="blue" label="Active customers" value={active.length.toLocaleString()} href={showArchived ? href({ archived: "" }) : undefined} />
        <Tile tone="gold" label="Events coming up" value={upcoming} />
        <Tile
          tone="amber"
          label="Archived"
          value={archived.length}
          note={showArchived ? "Showing the archived list" : "Click to see the archived list"}
          href={href({ archived: showArchived ? "" : "1" })}
        />
      </div>

      {error && <p className="mt-6 rounded-lg bg-amber-soft px-4 py-3 text-sm">{error}</p>}

      <div className="mt-8 flex flex-wrap items-center gap-3">
        <nav aria-label="Filter by status" className="flex flex-wrap gap-2">
          <Link href={href({ status: "" })} className={!statusFilter ? "chip-active" : "chip"}>All</Link>
          {customerStatuses.map((s) => (
            <Link key={s.id} href={href({ status: s.id })} className={statusFilter === s.id ? "chip-active" : "chip"}>{s.label}</Link>
          ))}
          <Link href={href({ archived: showArchived ? "" : "1" })} className={showArchived ? "chip-active" : "chip"}>
            Archived ({archived.length})
          </Link>
        </nav>
        <form className="ml-auto flex gap-2" action="/admin/customers">
          {statusFilter && <input type="hidden" name="status" value={statusFilter} />}
          {showArchived && <input type="hidden" name="archived" value="1" />}
          <label htmlFor="q" className="sr-only">Search customers</label>
          <input id="q" name="q" defaultValue={q} placeholder="Name, email, phone, town" className="field min-h-10 py-2" />
          <button type="submit" className="btn-ghost btn-sm">Search</button>
        </form>
      </div>

      <section className="card mt-4 p-6">
        <CustomersTable
          rows={shown.slice(0, 300).map(row)}
          statuses={customerStatuses}
          actions={{ setStatus, archiveOne, unarchiveOne, deleteOne, bulkArchive, bulkDelete }}
        />
        {shown.length > 300 && <p className="mt-3 text-xs text-muted">Showing the 300 most recent. Search to narrow it down.</p>}
      </section>
    </div>
  );
}
