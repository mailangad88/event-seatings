import type { Metadata } from "next";
import Link from "@/components/Link";
import { Empty, FeePill, StagePill } from "@/components/admin/AdminUi";
import { OfficeTabs, pickTab } from "@/components/office/OfficeTabs";
import { Icon } from "@/components/ui/Icon";
import { adminSnapshot } from "@/lib/admin-snapshot";
import { addDays, ago, chicagoDay, eventLine, isClosed, money0, prettyDay, stage, waitClass, waitMinutes } from "@/lib/admin-view";
import { eventsByDay, monthDates } from "@/lib/calendar-events";
import type { Lead } from "@/lib/store";
import { markContacted } from "./leads/actions";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Home", robots: { index: false } };

const scoreRank = (l: Lead) => ({ A: 0, B: 1, C: 2 })[l.lead_score as "A" | "B" | "C"] ?? 3;

function LeadRow({ l, right, action }: { l: Lead; right?: React.ReactNode; action?: React.ReactNode }) {
  return (
    <li className="flex flex-wrap items-start justify-between gap-3 py-3">
      <div className="min-w-0">
        <Link href={`/admin/leads/${l.id}`} className="font-medium text-ink hover:text-accent">{l.name || l.email}</Link>
        {l.lead_score && <span className="ml-2 text-xs text-muted" title={l.lead_score_reasons}>{l.lead_score}</span>}
        <p className="text-xs text-muted">{[eventLine(l), l.event_date && prettyDay(l.event_date)].filter(Boolean).join(" · ") || l.kind}</p>
      </div>
      <div className="flex shrink-0 items-center gap-3 text-sm">
        {right}
        {action}
      </div>
    </li>
  );
}

const weekdays = ["S", "M", "T", "W", "T", "F", "S"];

// This month at a glance: Booked (purple) and Completed (sage green, checked) customers by event date,
// with a link through to the full year/month/week/day calendar at /admin/calendar/events.
function HomeCalendar({ leads, today }: { leads: Lead[]; today: string }) {
  const month = today.slice(0, 7);
  const byDay = eventsByDay(leads);
  const { first, dates } = monthDates(month);
  const monthTitle = new Date(`${month}-15T12:00:00Z`).toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" });
  const monthItems = dates.flatMap((d) => byDay.get(d) ?? []);
  const booked = monthItems.filter((l) => l.status === "booked").length;
  const completed = monthItems.filter((l) => l.status === "completed").length;

  return (
    <section className="office-card min-w-0 p-5" aria-labelledby="home-calendar">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="home-calendar" className="text-lg font-semibold">{monthTitle}</h2>
        <Link href="/admin/calendar/events" className="text-sm text-accent">Full calendar →</Link>
      </div>
      <p className="mt-1 flex flex-wrap items-center gap-3 text-xs text-muted">
        <span className="flex items-center gap-1.5"><span className="inline-block size-2.5 rounded-full bg-wine" /> {booked} booked</span>
        <span className="flex items-center gap-1.5">
          <span className="grid size-2.5 place-items-center rounded-full bg-green text-white"><Icon name="check" size={7} strokeWidth={3} /></span>
          {completed} completed
        </span>
      </p>
      <div className="mt-4 grid grid-cols-7 gap-1 text-center text-[11px] text-muted">
        {weekdays.map((w, i) => <span key={i}>{w}</span>)}
      </div>
      <div className="mt-1 grid grid-cols-7 gap-1">
        {Array.from({ length: first }, (_, i) => <div key={`b${i}`} />)}
        {dates.map((d, i) => {
          const items = byDay.get(d) ?? [];
          const hasBooked = items.some((l) => l.status === "booked");
          const hasCompleted = items.some((l) => l.status === "completed");
          return (
            <Link
              key={d}
              href={`/admin/calendar/events?view=day&date=${d}`}
              aria-label={`${prettyDay(d)}: ${items.length} event${items.length === 1 ? "" : "s"}`}
              className={`relative grid aspect-square place-items-center rounded-lg text-xs hover:bg-surface-2 ${d === today ? "bg-wine-soft font-semibold text-accent" : ""}`}
            >
              <span>{i + 1}</span>
              {(hasBooked || hasCompleted) && (
                <span className="absolute bottom-1 flex gap-0.5">
                  {hasBooked && <span className="size-1.5 rounded-full bg-wine" />}
                  {hasCompleted && <span className="size-1.5 rounded-full bg-green" />}
                </span>
              )}
            </Link>
          );
        })}
      </div>
    </section>
  );
}

const workTabs = ["new", "followups", "unpaid"] as const;

export default async function TodayPage(props: PageProps<"/admin">) {
  const sp = await props.searchParams;
  const tab = pickTab(sp.tab, workTabs);
  const { leads } = await adminSnapshot();
  const today = chicagoDay();
  const weekEnd = addDays(today, 7);
  const people = leads.filter((l) => l.kind !== "partner");

  const fresh = people.filter((l) => stage(l) === "new").sort((a, b) => scoreRank(a) - scoreRank(b) || a.created_at.localeCompare(b.created_at));
  const due = people.filter((l) => !isClosed(l) && l.follow_up_at && l.follow_up_at <= today).sort((a, b) => a.follow_up_at!.localeCompare(b.follow_up_at!));
  const thisWeek = people.filter((l) => l.event_date && l.event_date >= today && l.event_date <= weekEnd && stage(l) !== "lost").sort((a, b) => a.event_date!.localeCompare(b.event_date!));
  const unpaid = people.filter((l) => l.proposal_token && (l.fee_status ?? "unpaid") === "unpaid");

  const tabs = [
    { id: "new", label: "New people", count: fresh.length, tone: "rose" as const },
    { id: "followups", label: "Follow-ups", count: due.length, tone: "amber" as const },
    { id: "unpaid", label: "Waiting on payment", count: unpaid.length },
  ];

  return (
    <div className="space-y-6 px-4 py-6 sm:px-6 lg:px-8">
      <h1 className="sr-only">Home</h1>

      <section className="office-card min-w-0 p-5" aria-labelledby="work">
        <h2 id="work" className="text-lg font-semibold">To do</h2>
        <div className="mt-3">
          <OfficeTabs base="/admin" current={tab} tabs={tabs} label="To do" />
        </div>
        <div className="mt-4">
          {tab === "new" &&
            (fresh.length === 0 ? (
              <Empty>Everyone has had a reply.</Empty>
            ) : (
              <ul className="divide-y divide-line">
                {fresh.slice(0, 20).map((l) => (
                  <LeadRow
                    key={l.id}
                    l={l}
                    right={
                      <span className="text-xs">
                        <span className={waitClass(waitMinutes(l.created_at))}>waiting {ago(l.created_at).replace(" ago", "")}</span>
                        <span className="text-muted">{l.quote_subtotal ? ` · ${money0(l.quote_subtotal)}` : ""}</span>
                      </span>
                    }
                    action={
                      <form action={markContacted}>
                        <input type="hidden" name="id" value={l.id} />
                        <button type="submit" className="btn-ghost btn-sm">Mark contacted</button>
                      </form>
                    }
                  />
                ))}
              </ul>
            ))}

          {tab === "followups" &&
            (due.length === 0 ? (
              <Empty>No follow-ups due. Set a follow-up date on any lead and it shows up here on that day.</Empty>
            ) : (
              <ul className="divide-y divide-line">
                {due.slice(0, 20).map((l) => (
                  <LeadRow
                    key={l.id}
                    l={l}
                    right={
                      <>
                        <span className={`text-xs ${l.follow_up_at! < today ? "text-rose" : "text-muted"}`}>{l.follow_up_at! < today ? `Overdue since ${prettyDay(l.follow_up_at)}` : "Today"}</span>
                        <StagePill status={l.status} />
                      </>
                    }
                  />
                ))}
              </ul>
            ))}

          {tab === "unpaid" &&
            (unpaid.length === 0 ? (
              <Empty>No proposals waiting. Create one from a lead with a priced quote.</Empty>
            ) : (
              <ul className="divide-y divide-line">
                {unpaid
                  .sort((a, b) => (a.proposal_created_at ?? "").localeCompare(b.proposal_created_at ?? ""))
                  .slice(0, 20)
                  .map((l) => (
                    <LeadRow
                      key={l.id}
                      l={l}
                      right={
                        <>
                          <span className="text-xs text-muted">sent {ago(l.proposal_created_at)}</span>
                          <span className="tabular-nums">{money0(l.fee_amount)}</span>
                          <FeePill status={l.fee_status} />
                        </>
                      }
                    />
                  ))}
              </ul>
            ))}
        </div>
      </section>

      <div className="grid gap-6 xl:grid-cols-3">
        <div className="xl:col-span-2"><HomeCalendar leads={people} today={today} /></div>
        <section className="office-card min-w-0 p-5" aria-labelledby="this-week">
          <div className="flex items-baseline justify-between gap-2">
            <h2 id="this-week" className="text-lg font-semibold">This week</h2>
            <Link href="/admin/calendar/events" className="text-sm text-accent">Full calendar →</Link>
          </div>
          {thisWeek.length === 0 ? (
            <div className="mt-4"><Empty>No events in the next 7 days.</Empty></div>
          ) : (
            <ul className="mt-2 divide-y divide-line">
              {thisWeek.slice(0, 5).map((l) => (
                <li key={l.id} className="py-2.5">
                  <p className="text-xs font-semibold tracking-wider text-blue uppercase">{prettyDay(l.event_date)}</p>
                  <Link href={`/admin/leads/${l.id}`} className="font-medium hover:text-accent">{l.name || l.email}</Link>
                  <p className="text-xs text-muted">{eventLine(l)}</p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
