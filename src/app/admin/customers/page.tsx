import type { Metadata } from "next";
import Link from "@/components/Link";
import { AdminHeader, Tile } from "@/components/admin/AdminUi";
import { CustomersTable, type CustomerRow } from "@/components/admin/CustomersTable";
import { addDays, chicagoDay, customerStatuses, normalizeCustomerStatus, prettyDay } from "@/lib/admin-view";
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

const whenOptions = [
  { id: "week", label: "This week" },
  { id: "month", label: "This month" },
  { id: "3months", label: "Next 3 months" },
  { id: "past", label: "Past" },
] as const;

export default async function CustomersPage(props: PageProps<"/admin/customers">) {
  const sp = await props.searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim().toLowerCase() : "";
  // Older links use stage names that are now shown under one of the customer statuses.
  const statusFilter = typeof sp.status === "string" && sp.status ? normalizeCustomerStatus(sp.status as Lead["status"]) : "";
  const showArchived = sp.archived === "1";
  const error = typeof sp.error === "string" ? sp.error : "";
  const when = typeof sp.when === "string" ? sp.when : "";
  const from = typeof sp.from === "string" ? sp.from : "";
  const to = typeof sp.to === "string" ? sp.to : "";
  const sortByEvent = sp.sort === "event_date";
  const today = chicagoDay();
  const weekEnd = addDays(today, 7);
  const monthEnd = addDays(today, 30);
  const threeMonthEnd = addDays(today, 90);

  const all = (await listLeads()).filter((l) => l.kind !== "partner");
  const active = all.filter((l) => !l.archived_at);
  const archived = all.filter((l) => l.archived_at);
  const base = showArchived ? archived : active;

  const matchesWhen = (l: Lead) => {
    const d = l.event_date;
    if (when === "past") return Boolean(d && d < today);
    if (when === "week") return Boolean(d && d >= today && d <= weekEnd);
    if (when === "month") return Boolean(d && d >= today && d <= monthEnd);
    if (when === "3months") return Boolean(d && d >= today && d <= threeMonthEnd);
    if (when === "custom") return Boolean(d && (!from || d >= from) && (!to || d <= to));
    return true;
  };

  let shown = base.filter(
    (l) =>
      (!q || [l.name, l.email, l.phone, l.city, l.venue, l.event_type].some((v) => v?.toLowerCase().includes(q))) &&
      (!statusFilter || normalizeCustomerStatus(l.status) === statusFilter) &&
      matchesWhen(l),
  );
  if (sortByEvent) shown = [...shown].sort((a, b) => (a.event_date ?? "9999").localeCompare(b.event_date ?? "9999"));

  const upcoming = active.filter((l) => l.event_date && l.event_date >= today).length;

  const href = (p: Record<string, string>) => {
    const u = new URLSearchParams({
      ...(q && { q }),
      ...(statusFilter && { status: statusFilter }),
      ...(showArchived && { archived: "1" }),
      ...(when && { when }),
      ...(from && { from }),
      ...(to && { to }),
      ...(sortByEvent && { sort: "event_date" }),
      ...p,
    });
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
          {when && <input type="hidden" name="when" value={when} />}
          {sortByEvent && <input type="hidden" name="sort" value="event_date" />}
          <label htmlFor="q" className="sr-only">Search customers</label>
          <input id="q" name="q" defaultValue={q} placeholder="Name, email, phone, town" className="field min-h-10 py-2" />
          <button type="submit" className="btn-ghost btn-sm">Search</button>
        </form>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-3">
        <nav aria-label="Filter by event date" className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-muted">Event date:</span>
          <Link href={href({ when: "" })} className={!when ? "chip-active" : "chip"}>All</Link>
          {whenOptions.map((w) => (
            <Link key={w.id} href={href({ when: w.id, from: "", to: "" })} className={when === w.id ? "chip-active" : "chip"}>{w.label}</Link>
          ))}
        </nav>
        <form className="flex items-center gap-2" action="/admin/customers">
          {q && <input type="hidden" name="q" value={q} />}
          {statusFilter && <input type="hidden" name="status" value={statusFilter} />}
          {showArchived && <input type="hidden" name="archived" value="1" />}
          {sortByEvent && <input type="hidden" name="sort" value="event_date" />}
          <input type="hidden" name="when" value="custom" />
          <label htmlFor="from" className="sr-only">From date</label>
          <input id="from" type="date" name="from" defaultValue={when === "custom" ? from : ""} className="field min-h-10 py-1 text-sm" />
          <span className="text-xs text-muted">to</span>
          <label htmlFor="to" className="sr-only">To date</label>
          <input id="to" type="date" name="to" defaultValue={when === "custom" ? to : ""} className="field min-h-10 py-1 text-sm" />
          <button type="submit" className="btn-ghost btn-sm">Go</button>
        </form>
        <Link href={href({ sort: sortByEvent ? "" : "event_date" })} className={sortByEvent ? "chip-active" : "chip"}>
          Sort by event date
        </Link>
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
