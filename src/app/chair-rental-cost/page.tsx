import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { costFamily } from "@/lib/guide-content";
import { guideHub } from "@/lib/guide-route";
import { priceComparisonPagesEnabled } from "@/lib/price-pages";

// Hidden behind priceComparisonPagesEnabled() (2026-12-27, Angad): this whole guide family is a
// per-chair-style price ladder. While the flag is off it 302s to /quote. Left intact so flipping
// the flag back on in Vercel (no redeploy) brings it straight back.
const h = guideHub(costFamily, "Event chair rental in Chicago is priced by style: folding chairs cost the least, with Chiavari, cross-back and ghost chairs above that. These guides show how the cost compares for every chair style from 25 to 200 chairs, with delivery, setup and tax quoted separately on your itemized quote.");
export const metadata: Metadata = priceComparisonPagesEnabled() ? h.metadata : {};
export default function ChairRentalCostHub() {
  if (!priceComparisonPagesEnabled()) redirect("/quote");
  return <h.Page />;
}
