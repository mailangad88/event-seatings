import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { RentalCard } from "@/components/rentals/parts";
import { visibleCatalogItems } from "@/data/catalog";
import { SHOW_LIVE_PRICING } from "@/lib/catalog-types";

// Customers only see prices in a quote we send (Angad, Dec 2026). If this fails, someone turned public
// prices on: ask Angad before changing the test.
describe("SHOW_LIVE_PRICING", () => {
  it("is off", () => {
    expect(SHOW_LIVE_PRICING).toBe(false);
  });

  it("keeps the price off a rental card even when a page asks for it and the item has one", () => {
    const html = renderToStaticMarkup(createElement(RentalCard, { item: { ...visibleCatalogItems[0], vendorPrice: 10 }, showPrice: true }));
    expect(html).toContain("Get your price in a free quote");
    expect(html).not.toMatch(/\$\d/);
  });
});
