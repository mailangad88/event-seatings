import type { Metadata } from "next";
import Link from "@/components/Link";
import { AdminHeader, Tile } from "@/components/admin/AdminUi";
import { CustomersTable, type CustomerRow } from "@/components/admin/CustomersTable";
import { chicagoDay, money0, prettyDay } from "@/lib/admin-view";
import { hasMoneyOnRecord, leadStatuses, listLeads, type Lead } from "@/lib/store";
import { archiveOne, bulkArchive, bulkDelete, deleteOne, saveNotes, setStatus, unarchiveOne } from "./actions";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Customers", robots: { index: false } };

const row = (l: Lead): CustomerRow => ({
  id: l.id,
  name: l.name || l.email || l.phone || "Unknown",
  email: l.email,
  phone: l.phone,
  eventLine: [l.event_date && prettyDay(l.event_date), l.city].filter(Boolean).join(" · ") || "–",
  amount: l.quote_subtotal ? money0(l.quote_subtotal) : "–",
  status: l.status ?? "new",
  notes: l.admin_notes ?? "",
  archived: Boolean(l.archived_at),
  hasMoney: hasMoneyOnRecord(l),
  scriptHref: `/admin/leads/${l.id}/script#ask`,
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
      (!statusFilter || (l.status ?? "new") === statusFilter),
  );

  const upcoming = active.filter((l) => l.event_date && l.event_date >= today).length;
  const openValue = active.filter((l) => !["completed", "lost"].includes(l.status ?? "new")).reduce((s, l) => s + (l.quote_subtotal ?? 0), 0);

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
        intro="Every customer in one list: a status you can set yourself, a note you can keep current, and a quick way to call, text or email."
        actions={
          <>
            <Link href="/admin/calls/new" className="btn-ghost btn-sm">Add a customer who called</Link>
            <a href="/admin/export" className="btn-ghost btn-sm">Download CSV</a>
          </>
        }
      />

      <div className="mt-8 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Tile tone="blue" label="Active customers" value={active.length.toLocaleString()} />
        <Tile tone="gold" label="Events coming up" value={upcoming} />
        <Tile tone="green" label="Open quote value" value={money0(openValue)} note="Not yet completed or lost" />
        <Tile tone="amber" label="Archived" value={archived.length} />
      </div>

      {error && <p className="mt-6 rounded-lg bg-amber-soft px-4 py-3 text-sm">{error}</p>}

      <div className="mt-8 flex flex-wrap items-center gap-3">
        <nav aria-label="Filter by status" className="flex flex-wrap gap-2">
          <Link href={href({ status: "" })} className={!statusFilter ? "chip-active" : "chip"}>All</Link>
          {leadStatuses.map((s) => (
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
          statuses={leadStatuses}
          actions={{ setStatus, saveNotes, archiveOne, unarchiveOne, deleteOne, bulkArchive, bulkDelete }}
        />
        {shown.length > 300 && <p className="mt-3 text-xs text-muted">Showing the 300 most recent. Search to narrow it down.</p>}
      </section>
    </div>
  );
}
