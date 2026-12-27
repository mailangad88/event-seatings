import renamed from "@/data/renamed-items.json";

/** Old item ids that used to bake a vendor's price into the slug, now pointing at the current id.
 * Lets an already-sent saved-list link, a stored lead, or a bookmark with the old id still resolve. */
export const LEGACY_ITEM_IDS: Record<string, string> = Object.fromEntries(
  renamed.renamed.map((r) => [r.from, r.to]),
);

export function resolveItemId(id: string): string {
  return LEGACY_ITEM_IDS[id] ?? id;
}
