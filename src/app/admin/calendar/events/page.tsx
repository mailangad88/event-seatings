import type { Metadata } from "next";
import Link from "@/components/Link";
import { Icon } from "@/components/ui/Icon";
import { AdminHeader, Empty } from "@/components/admin/AdminUi";
import { chicagoDay, eventLine, prettyDay } from "@/lib/admin-view";
import { listLeads, type Lead } from "@/lib/store";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Booked & completed calendar", robots: { index: false } };

type View = "year" | "month" | "week" | "day";
const views: View[] = ["year", "month", "week", "day"];
const weekdays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const pad = (n: number) => String(n).padStart(2, "0");
const isDay = (d: unknown): d is string => typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d);
const addDays = (day: string, n: number) => new Date(Date.parse(`${day}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
const monthOf = (day: string) => day.slice(0, 7);
const yearOf = (day: string) => day.slice(0, 4);
const startOfWeek = (day: string) => addDays(day, -new Date(`${day}T12:00:00Z`).getUTCDay());

function monthDates(month: string) {
  const [y, m] = month.split("-").map(Number);
  const first = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return { first, dates: Array.from({ length: days }, (_, i) => `${month}-${pad(i + 1)}`) };
}
const prevMonth = (month: string) => {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m - 2, 1)).toISOString().slice(0, 7);
};
const nextMonth = (month: string) => {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 7);
};
const monthTitle = (month: string) => new Date(`${month}-15T12:00:00Z`).toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" });
const monthShort = (month: string) => new Date(`${month}-15T12:00:00Z`).toLocaleDateString("en-US", { month: "short", timeZone: "UTC" });

// Booked = purple (our primary accent, upcoming). Completed = sage green with a checkmark, done.
const tone = (status?: string) =>
  status === "completed"
    ? { dot: "bg-green", ring: "ring-green/40", badge: "badge-green", label: "Completed", icon: "check" as const }
    : { dot: "bg-wine", ring: "ring-wine/40", badge: "badge-wine", label: "Booked", icon: undefined };

function Legend() {
  return (
    <div className="flex flex-wrap items-center gap-4 text-xs text-muted">
      <span className="flex items-center gap-1.5">
        <span className="inline-block size-3 rounded-full bg-wine" /> Booked (upcoming)
      </span>
      <span className="flex items-center gap-1.5">
        <span className="grid size-3 place-items-center rounded-full bg-green text-white">
          <Icon name="check" size={9} strokeWidth={2.5} />
        </span>
        Completed
      </span>
    </div>
  );
}

function EventChip({ l }: { l: Lead }) {
  const t = tone(l.status);
  return (
    <Link href={`/admin/leads/${l.id}`} className="flex items-center gap-1.5 truncate rounded-md px-1.5 py-0.5 text-xs hover:bg-surface-2">
      {t.icon ? (
        <span className="grid size-3.5 shrink-0 place-items-center rounded-full bg-green text-white">
          <Icon name={t.icon} size={9} strokeWidth={2.5} />
        </span>
      ) : (
        <span className="size-2 shrink-0 rounded-full bg-wine" />
      )}
      <span className="truncate">{l.name || l.email}</span>
    </Link>
  );
}

function EventRow({ l }: { l: Lead }) {
  const t = tone(l.status);
  return (
    <li className="flex items-start justify-between gap-3 py-2.5">
      <div className="min-w-0">
        <Link href={`/admin/leads/${l.id}`} className="font-medium text-accent">{l.name || l.email}</Link>
        <p className="text-xs text-muted">{[eventLine(l), l.venue].filter(Boolean).join(" · ") || l.kind}</p>
      </div>
      <span className={`${t.badge} shrink-0 whitespace-nowrap`}>{t.label}</span>
    </li>
  );
}

function ViewTabs({ view, date }: { view: View; date: string }) {
  return (
    <nav className="flex flex-wrap gap-2" aria-label="Calendar view">
      {views.map((v) => (
        <Link key={v} href={`/admin/calendar/events?view=${v}&date=${date}`} className={v === view ? "chip-active" : "chip"}>
          {v[0].toUpperCase() + v.slice(1)}
        </Link>
      ))}
    </nav>
  );
}

export default async function EventsCalendarPage(props: PageProps<"/admin/calendar/events">) {
  const sp = await props.searchParams;
  const today = chicagoDay();
  const view: View = views.includes(sp.view as View) ? (sp.view as View) : "month";
  const date = isDay(sp.date) ? sp.date : today;

  const leads = (await listLeads()).filter((l) => l.kind !== "partner" && !l.archived_at);
  const events = leads.filter((l) => (l.status === "booked" || l.status === "completed") && isDay(l.event_date));
  const noDate = leads.filter((l) => l.status === "booked" && !isDay(l.event_date));
  const byDay = new Map<string, Lead[]>();
  for (const l of events) byDay.set(l.event_date!, [...(byDay.get(l.event_date!) ?? []), l]);

  const href = (v: View, d: string) => `/admin/calendar/events?view=${v}&date=${d}`;

  let prevHref = "";
  let nextHref = "";
  let title = "";
  if (view === "year") {
    const year = yearOf(date);
    prevHref = href("year", `${Number(year) - 1}-01-01`);
    nextHref = href("year", `${Number(year) + 1}-01-01`);
    title = year;
  } else if (view === "month") {
    const month = monthOf(date);
    prevHref = href("month", `${prevMonth(month)}-01`);
    nextHref = href("month", `${nextMonth(month)}-01`);
    title = monthTitle(month);
  } else if (view === "week") {
    const start = startOfWeek(date);
    prevHref = href("week", addDays(start, -7));
    nextHref = href("week", addDays(start, 7));
    title = `Week of ${prettyDay(start, { month: "long", day: "numeric", year: "numeric" })}`;
  } else {
    prevHref = href("day", addDays(date, -1));
    nextHref = href("day", addDays(date, 1));
    title = prettyDay(date, { weekday: "long", month: "long", day: "numeric", year: "numeric" });
  }

  return (
    <div className="container-x py-10">
      <AdminHeader
        group="Business"
        title="Booked & completed calendar"
        intro="Every customer once they're Booked or Completed, by event date. Click a name to open the customer."
      />

      <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
        <ViewTabs view={view} date={date} />
        <div className="flex items-center gap-2">
          <Link href={prevHref} className="btn-ghost btn-sm">← Back</Link>
          <Link href={href(view, today)} className="btn-ghost btn-sm">Today</Link>
          <Link href={nextHref} className="btn-ghost btn-sm">Next →</Link>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="display-3">{title}</h2>
        <Legend />
      </div>

      {noDate.length > 0 && (
        <section className="card mt-6 border-amber/40 bg-amber-soft/40 p-5">
          <h3 className="text-sm font-semibold text-amber">Booked with no event date set ({noDate.length})</h3>
          <p className="mt-1 text-xs text-muted">These won&apos;t show on the calendar until an event date is added on the customer page.</p>
          <ul className="mt-2 divide-y divide-line">
            {noDate.map((l) => <EventRow key={l.id} l={l} />)}
          </ul>
        </section>
      )}

      {view === "year" && <YearView year={yearOf(date)} byDay={byDay} />}
      {view === "month" && <MonthView month={monthOf(date)} byDay={byDay} today={today} selected={date} />}
      {view === "week" && <WeekView start={startOfWeek(date)} byDay={byDay} today={today} />}
      {view === "day" && <DayView day={date} items={byDay.get(date) ?? []} />}

      <section className="card mt-6 p-6">
        <h2 className="display-3">How to read this</h2>
        <div className="mt-3"><Legend /></div>
        <ul className="mt-4 list-disc space-y-2 pl-5 text-sm">
          <li>Only customers marked Booked or Completed show here, on their event date.</li>
          <li>Click a customer&apos;s name to open their page. Click a date number to see the full day.</li>
          <li>Looking for who to block days or check capacity against? See the <Link href="/admin/calendar" className="text-accent">capacity calendar</Link>.</li>
        </ul>
      </section>
    </div>
  );
}

function YearView({ year, byDay }: { year: string; byDay: Map<string, Lead[]> }) {
  const months = Array.from({ length: 12 }, (_, i) => `${year}-${pad(i + 1)}`);
  return (
    <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {months.map((month) => {
        const { first, dates } = monthDates(month);
        const hasAny = dates.some((d) => byDay.has(d));
        return (
          <div key={month} className="card p-3">
            <div className="flex items-center justify-between px-1">
              <Link href={`/admin/calendar/events?view=month&date=${month}-01`} className="text-sm font-semibold hover:text-accent">{monthShort(month)}</Link>
              {!hasAny && <span className="text-[10px] text-muted">—</span>}
            </div>
            <div className="mt-2 grid grid-cols-7 gap-0.5 text-center text-[10px] text-muted">
              {weekdays.map((w) => <span key={w}>{w[0]}</span>)}
            </div>
            <div className="mt-0.5 grid grid-cols-7 gap-0.5">
              {Array.from({ length: first }, (_, i) => <div key={`b${i}`} />)}
              {dates.map((d, i) => {
                const items = byDay.get(d) ?? [];
                const hasCompleted = items.some((l) => l.status === "completed");
                const hasBooked = items.some((l) => l.status === "booked");
                return (
                  <Link
                    key={d}
                    href={`/admin/calendar/events?view=day&date=${d}`}
                    aria-label={`${prettyDay(d)}: ${items.length} event${items.length === 1 ? "" : "s"}`}
                    className="relative grid aspect-square place-items-center rounded text-[11px] hover:bg-surface-2"
                  >
                    <span>{i + 1}</span>
                    {(hasBooked || hasCompleted) && (
                      <span className="absolute bottom-0 flex gap-0.5">
                        {hasBooked && <span className="size-1 rounded-full bg-wine" />}
                        {hasCompleted && <span className="size-1 rounded-full bg-green" />}
                      </span>
                    )}
                  </Link>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function MonthView({ month, byDay, today, selected }: { month: string; byDay: Map<string, Lead[]>; today: string; selected: string }) {
  const { first, dates } = monthDates(month);
  return (
    <div className="card mt-6 overflow-hidden p-0">
      <div className="grid grid-cols-7 border-b border-line bg-surface-2 text-center text-xs font-semibold tracking-wider text-muted uppercase">
        {weekdays.map((w) => <span key={w} className="py-2.5">{w}</span>)}
      </div>
      <div className="grid grid-cols-7">
        {Array.from({ length: first }, (_, i) => <div key={`b${i}`} className="min-h-24 border-r border-b border-line bg-surface-2" />)}
        {dates.map((date, i) => {
          const items = byDay.get(date) ?? [];
          const shown = items.slice(0, 3);
          const more = items.length - shown.length;
          return (
            <div
              key={date}
              className={`min-h-24 border-r border-b border-line p-1.5 ${date === selected || date === today ? "bg-wine-soft/40" : ""}`}
            >
              <Link
                href={`/admin/calendar/events?view=day&date=${date}`}
                className={`text-xs font-semibold hover:text-accent ${date === today ? "text-accent" : ""}`}
              >
                {i + 1}
              </Link>
              <div className="mt-1 space-y-0.5">
                {shown.map((l) => <EventChip key={l.id} l={l} />)}
                {more > 0 && <p className="px-1.5 text-[11px] text-muted">+{more} more</p>}
              </div>
            </div>
          );
        })}
        {Array.from({ length: (7 - ((first + dates.length) % 7)) % 7 }, (_, i) => <div key={`a${i}`} className="min-h-24 border-r border-b border-line bg-surface-2" />)}
      </div>
    </div>
  );
}

function WeekView({ start, byDay, today }: { start: string; byDay: Map<string, Lead[]>; today: string }) {
  const dates = Array.from({ length: 7 }, (_, i) => addDays(start, i));
  return (
    <div className="mt-6 grid gap-3 md:grid-cols-7">
      {dates.map((date, i) => {
        const items = byDay.get(date) ?? [];
        return (
          <div key={date} className={`card p-3 ${date === today ? "ring-2 ring-accent ring-inset" : ""}`}>
            <Link href={`/admin/calendar/events?view=day&date=${date}`} className="text-xs font-semibold hover:text-accent">
              {weekdays[i]} {prettyDay(date, { month: "short", day: "numeric" })}
            </Link>
            <div className="mt-2 space-y-1">
              {items.length ? items.map((l) => <EventChip key={l.id} l={l} />) : <p className="text-xs text-muted">No events</p>}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function DayView({ day, items }: { day: string; items: Lead[] }) {
  return (
    <section className="card mt-6 p-6">
      {items.length ? (
        <ul className="divide-y divide-line">{items.map((l) => <EventRow key={l.id} l={l} />)}</ul>
      ) : (
        <Empty>Nothing booked or completed on {prettyDay(day)}.</Empty>
      )}
    </section>
  );
}
