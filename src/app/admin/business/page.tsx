import type { Metadata } from "next";
import Link from "@/components/Link";
import { AdminHeader, Tile } from "@/components/admin/AdminUi";
import { adminSnapshot } from "@/lib/admin-snapshot";
import { partnerStatuses } from "@/lib/store";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Business", robots: { index: false } };

type Tab = {
  id: string;
  label: string;
  href: string;
  intro: string;
  tiles: { label: string; value: React.ReactNode }[];
};

export default async function BusinessPage(props: PageProps<"/admin/business">) {
  const sp = await props.searchParams;
  const tab = typeof sp.tab === "string" ? sp.tab : "vendors";
  const snap = await adminSnapshot();

  const paidLeads = snap.leads.filter((l) => l.fee_status === "paid");
  const unpaidWithProposal = snap.leads.filter((l) => l.proposal_token && l.fee_status !== "paid");
  const withOrders = snap.leads.filter((l) => l.vendor_orders && Object.keys(l.vendor_orders).length > 0);
  const withReferral = snap.leads.filter((l) => l.referral_code);
  const signedPartners = snap.partners.filter((p) => p.status === "signed").length;
  const booked = snap.leads.filter((l) => l.status === "booked");
  const completed = snap.leads.filter((l) => l.status === "completed");

  const tabs: Tab[] = [
    {
      id: "calendar",
      label: "Calendar",
      href: "/admin/calendar/events",
      intro: "Booked and completed customers on a year, month, week or day calendar, color-coded so you can see what's upcoming and what's done.",
      tiles: [
        { label: "Booked", value: booked.length },
        { label: "Completed", value: completed.length },
      ],
    },
    {
      id: "vendors",
      label: "Vendors",
      href: "/admin/vendors",
      intro: "The rental companies you refer orders to: contact details, referral terms and how each one is going.",
      tiles: [
        { label: "Rental partners", value: snap.partners.length },
        { label: "Referral deal signed", value: signedPartners },
      ],
    },
    {
      id: "applications",
      label: "Applications",
      href: "/admin/applications",
      intro: "Rental companies that applied to join. Review and approve or decline each one.",
      tiles: [
        { label: "Waiting on you", value: snap.pendingApplications },
        { label: "Total applications", value: snap.applications.length },
      ],
    },
    {
      id: "orders",
      label: "Orders",
      href: "/admin/orders",
      intro: "Every booked order, grouped by which rental company is fulfilling it — confirmation links, delivery and pickup.",
      tiles: [{ label: "Orders with a vendor assigned", value: withOrders.length }],
    },
    {
      id: "payments",
      label: "Payments & invoices",
      href: "/admin/payments",
      intro: "Deposits and fees customers have paid, and the monthly referral-fee statements you send each rental partner.",
      tiles: [
        { label: "Fees paid", value: paidLeads.length },
        { label: "Sent, not yet paid", value: unpaidWithProposal.length },
      ],
    },
    {
      id: "reports",
      label: "Reports",
      href: "/admin/reports",
      intro: "Revenue, margin and conversion over time — the full breakdown lives on its own page.",
      tiles: [],
    },
    {
      id: "reviews",
      label: "Reviews",
      href: "/admin/reviews",
      intro: "Customer reviews, including any waiting on your approval before they go on the site.",
      tiles: [
        { label: "Waiting on you", value: snap.pendingReviews },
        { label: "Total reviews", value: snap.reviews.length },
      ],
    },
    {
      id: "referrals",
      label: "Referrals",
      href: "/admin/referrals",
      intro: "Customers who came in through someone else's referral link.",
      tiles: [{ label: "From a referral link", value: withReferral.length }],
    },
  ];

  const current = tabs.find((t) => t.id === tab) ?? tabs[0];
  const href = (id: string) => `/admin/business?tab=${id}`;

  return (
    <div className="container-x py-10">
      <AdminHeader
        group="Business"
        title="Business"
        intro="Everything about running the business day to day, in one place: vendors, applications, orders, money and reputation."
      />

      <nav className="mt-8 flex flex-wrap gap-2" aria-label="Business sections">
        {tabs.map((t) => (
          <Link key={t.id} href={href(t.id)} className={t.id === current.id ? "chip-active" : "chip"}>{t.label}</Link>
        ))}
      </nav>

      <section className="card mt-4 p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <p className="max-w-2xl text-sm text-muted">{current.intro}</p>
          <Link href={current.href} className="btn-primary btn-sm shrink-0">Open {current.label} →</Link>
        </div>
        {current.tiles.length > 0 && (
          <div className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
            {current.tiles.map((t) => (
              <Tile key={t.label} tone="blue" label={t.label} value={t.value} />
            ))}
          </div>
        )}
        {current.id === "vendors" && (
          <p className="mt-6 text-xs text-muted">
            Statuses: {partnerStatuses.map((s) => s.label).join(", ")}.
          </p>
        )}
      </section>
    </div>
  );
}
