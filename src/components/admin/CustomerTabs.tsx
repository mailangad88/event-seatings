import Link from "@/components/Link";

export type CustomerTab = "customer" | "vendor" | "quote" | "invoice" | "info";

const tabs: { id: CustomerTab; label: string; path: string }[] = [
  { id: "customer", label: "Customer", path: "" },
  { id: "vendor", label: "Vendor", path: "/vendor" },
  { id: "quote", label: "Quote", path: "/quote" },
  { id: "invoice", label: "Invoice", path: "/invoice" },
  { id: "info", label: "Additional information", path: "/info" },
];

// The tab bar for everything about one customer, replacing the old step-by-step "Call script -> Quote
// -> Proposal" strip (Angad, Dec 31: simplify the customer page).
export function CustomerTabs({ leadId, current }: { leadId: string; current: CustomerTab }) {
  return (
    <nav aria-label="Customer sections" className="mt-6 flex flex-wrap gap-2 border-b border-line pb-3">
      {tabs.map((t) => (
        <Link
          key={t.id}
          href={`/admin/leads/${leadId}${t.path}`}
          aria-current={current === t.id ? "page" : undefined}
          className={current === t.id ? "chip-active" : "chip"}
        >
          {t.label}
        </Link>
      ))}
    </nav>
  );
}
