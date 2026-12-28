import type { CategoryId } from "@/data/catalog-products";

export type VisualRisk = "low" | "medium" | "high";

// How much a representative (non-photo) image could differ from the real piece a customer gets.
// Standard, mass-produced pieces vary the least; one-of-a-kind decor varies the most. Admin can
// override any single item in the catalog override (src/lib/catalog-overrides.ts visualRisk).
const categoryDefault: Partial<Record<CategoryId, VisualRisk>> = {
  tables: "low",
  tents: "low",
  linens: "low",
  chairs: "medium",
  "dance-floors-staging": "medium",
  dinnerware: "medium",
  flatware: "low",
  glassware: "low",
  lighting: "medium",
  decor: "high",
};

export function defaultVisualRisk(categoryId: CategoryId): VisualRisk {
  return categoryDefault[categoryId] ?? "medium";
}
