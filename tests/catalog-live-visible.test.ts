import { expect, it } from "vitest";
import { visibleCatalogItems } from "@/data/catalog";
import { getLiveVisibleCatalogItems } from "@/lib/catalog-live";

// The quote page reads the live catalog, the rest of the site reads the built one. With no admin edits they
// must show the same products, so an item hidden from the site can't still be picked on /quote.
it("shows the same products on the quote page as on the rest of the site", async () => {
  const live = (await getLiveVisibleCatalogItems()).map((i) => i.id).sort();
  expect(live).toEqual(visibleCatalogItems.map((i) => i.id).sort());
});
