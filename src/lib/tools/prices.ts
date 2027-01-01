import "server-only";
import { catalogItems, getCatalogItem } from "@/data/catalog";
import type { ToolPrice } from "@/components/tools/controls";

/** Names and units for a few catalog ids, for the calculators' "What to rent" box. No prices: this reaches the browser. */
export function toolPrices(ids: string[]): Record<string, ToolPrice> {
  const out: Record<string, ToolPrice> = {};
  for (const id of ids) {
    const item = getCatalogItem(id);
    if (!item) continue;
    out[id] = { id, name: item.name, unit: item.unit };
  }
  return out;
}

/** The same for every curated (featured) catalog item: the ids the planner can recommend. */
export function featuredPrices(): Record<string, ToolPrice> {
  return toolPrices(catalogItems.filter((i) => i.featured).map((i) => i.id));
}
