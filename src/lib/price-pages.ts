// The chair rental cost guides (/chair-rental-cost) show our own estimated ranges. Angad asked for every
// public price to come down, so they send visitors to /quote unless this is switched on (needs a redeploy).
export function priceComparisonPagesEnabled(): boolean {
  return process.env.NEXT_PUBLIC_PRICE_COMPARISON_PAGES === "on";
}
