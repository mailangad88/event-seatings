import { costFamily } from "@/lib/guide-content";
import { guideHub } from "@/lib/guide-route";

const h = guideHub(costFamily, "Event chair rental in Chicago is priced by style: folding chairs cost the least, with Chiavari, cross-back and ghost chairs above that. These guides show how the cost compares for every chair style from 25 to 200 chairs, with delivery, setup and tax quoted separately on your itemized quote.");
export const metadata = h.metadata;
export default h.Page;
