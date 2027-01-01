import type { OfficeNavGroup } from "@/components/office/OfficeNav";

// The admin sidebar, simplified to 4 pages (Dec 27 redesign): Customers, Catalog, Business, Settings.
// Every page that used to have its own nav entry still exists at its old URL (nothing removed, see
// next.config.ts for the handful of truly-gone pages that redirect) — this just stops listing each one
// separately. /admin/business and /admin/settings are hubs with tabs that link through to them.
// Dec 31: added a Home entry pointing at the Today dashboard (/admin), which was previously reachable
// only by clicking the brand logo — it now carries the booked/completed calendar too.
export const adminNav: OfficeNavGroup[] = [
  {
    group: "Home",
    items: [{ href: "/admin", label: "Home", icon: "home" }],
  },
  {
    group: "Customers",
    items: [{ href: "/admin/customers", label: "Customers", icon: "users" }],
  },
  {
    group: "Catalog",
    items: [{ href: "/admin/catalog", label: "Catalog", icon: "chart" }],
  },
  {
    group: "Business",
    items: [{ href: "/admin/business", label: "Business", icon: "route" }],
  },
  {
    group: "Settings",
    items: [{ href: "/admin/settings", label: "Settings", icon: "sliders" }],
  },
];
