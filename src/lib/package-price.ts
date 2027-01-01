// Sizes a ready-made package for any guest count, in the browser or on the server. It never carries
// prices: whatever is passed to a card ends up in the page code.
import { recommend, type ExtraId, type SettingId, type StyleId } from "@/lib/event-plan";

/** The few facts a package needs about each catalog item it can use. */
export type PackageItemInfo = { name: string };

export type PackageShape = { event: string; setting: SettingId; style: StyleId; extras: ExtraId[] };

export type PackageQuote = { guests: number; itemCount: number; highlights: string[] };

export const MIN_GUESTS = 1;
export const MAX_GUESTS = 2000;
export const clampGuests = (n: number) => Math.max(MIN_GUESTS, Math.min(MAX_GUESTS, Math.round(Number(n)) || MIN_GUESTS));

export function quotePackage(p: PackageShape, guests: number, items: Record<string, PackageItemInfo>): PackageQuote {
  const g = clampGuests(guests);
  const lines = recommend({ event: p.event, guests: g, style: p.style, setting: p.setting, extras: p.extras }).filter((l) => items[l.id]);
  const highlights = lines.slice(0, 4).map((l) => `${items[l.id].name} × ${l.qty.toLocaleString()}`);
  return { guests: g, itemCount: lines.length, highlights };
}

/** Planner link for a package at a guest count. */
export function packageHref(p: PackageShape & { id: string }, guests: number) {
  const params = new URLSearchParams({ event: p.event, guests: String(clampGuests(guests)), setting: p.setting, style: p.style, from: `package-${p.id}` });
  return `/quote?${params}`;
}
