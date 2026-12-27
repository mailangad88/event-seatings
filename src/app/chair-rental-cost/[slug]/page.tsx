import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { costFamily } from "@/lib/guide-content";
import { guideRoute } from "@/lib/guide-route";
import { priceComparisonPagesEnabled } from "@/lib/price-pages";

// Hidden behind priceComparisonPagesEnabled() (2026-12-27, Angad): every page in this family is a
// per-chair-style price ladder. While the flag is off it 302s to /quote. Left intact so flipping
// the flag back on in Vercel (no redeploy) brings it straight back.
const r = guideRoute(costFamily);
export const generateStaticParams = r.generateStaticParams;
export async function generateMetadata(props: Parameters<typeof r.generateMetadata>[0]): Promise<Metadata> {
  if (!priceComparisonPagesEnabled()) return {};
  return r.generateMetadata(props);
}
export default async function ChairRentalCostPage(props: Parameters<typeof r.Page>[0]) {
  if (!priceComparisonPagesEnabled()) redirect("/quote");
  return r.Page(props);
}
