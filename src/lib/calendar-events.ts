import type { Lead } from "./store";

// Shared by the Home dashboard's mini calendar and the full /admin/calendar/events page.

export const isDay = (d: unknown): d is string => typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d);
export const pad = (n: number) => String(n).padStart(2, "0");

export function monthDates(month: string) {
  const [y, m] = month.split("-").map(Number);
  const first = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return { first, dates: Array.from({ length: days }, (_, i) => `${month}-${pad(i + 1)}`) };
}

// Booked = purple (our primary accent, upcoming). Completed = sage green with a checkmark, done.
export const calendarTone = (status?: string) =>
  status === "completed"
    ? { dot: "bg-green", badge: "badge-green", label: "Completed" as const, icon: "check" as const }
    : { dot: "bg-wine", badge: "badge-wine", label: "Booked" as const, icon: undefined };

// Booked and completed customers, keyed by event date. Leaves out rental-partner applications, archived
// customers and anything with no event date yet (callers that need those should check separately).
export function eventsByDay(leads: Lead[]) {
  const map = new Map<string, Lead[]>();
  for (const l of leads) {
    if (l.kind === "partner" || l.archived_at) continue;
    if ((l.status === "booked" || l.status === "completed") && isDay(l.event_date)) {
      map.set(l.event_date!, [...(map.get(l.event_date!) ?? []), l]);
    }
  }
  return map;
}
