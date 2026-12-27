import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "@/components/Link";
import { adminNav } from "@/components/admin/AdminNav";
import { OfficeShell } from "@/components/office/OfficeShell";
import type { NavCounts } from "@/components/office/OfficeNav";
import { checkAdmin } from "@/lib/admin-auth";
import { adminSnapshot } from "@/lib/admin-snapshot";
import { configChecks } from "@/lib/config-checks";

// robots.txt already disallows /admin, but that's advisory only — a crawler that ignores it (or a stray
// inbound link) shouldn't be able to index these pages, so set noindex directly too.
export const metadata: Metadata = { robots: { index: false, follow: false } };

// Back office shell: dark sidebar, top bar with lead search and the notifications bell, light canvas.
// The password check lives in src/proxy.ts (pages) and in each Server Action. This layout checks it again
// (before loading any lead data) so a change to the proxy matcher can't quietly open the back office.
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  if (checkAdmin((await headers()).get("authorization")) !== "ok") {
    return <p className="mx-auto max-w-xl px-4 py-24 text-center text-muted">Please sign in with the admin password.</p>;
  }
  const snap = await adminSnapshot().catch(() => undefined);
  const counts: NavCounts = {};
  if (snap) {
    // New leads and calls to make both need attention on the Customers list; applications and reviews
    // waiting on a decision both live under the Business hub now, so their counts combine there too.
    counts["/admin/customers"] = { n: snap.newLeads + snap.calls, tone: "amber" };
    counts["/admin/business"] = { n: snap.pendingApplications + snap.pendingReviews, tone: "amber" };
  }
  const missing = configChecks().filter((c) => !c.ok);
  return (
    <OfficeShell
      portal="Staff"
      root="/admin"
      nav={adminNav}
      counts={counts}
      person={{ name: process.env.ADMIN_NAME ?? "Angad Singh", role: "Owner" }}
      search={{ action: "/admin/leads", placeholder: "Search leads by name, email or phone" }}
      bell={snap ? { href: "/admin/alerts", count: snap.counts.needYou, urgent: snap.counts.urgent > 0 } : undefined}
    >
      {missing.length > 0 && (
        <div className="border-b border-amber/40 bg-amber/10 px-4 py-2.5 text-sm sm:px-6">
          <p>
            <strong>{missing.length} setting{missing.length === 1 ? "" : "s"} needs attention:</strong>{" "}
            {missing.map((m) => m.label).join(", ")} — {missing[0].why}
            {missing.length > 1 ? " (and more)." : "."}{" "}
            <Link href="/admin/settings" className="underline">See what&apos;s off and how to fix it</Link>.
          </p>
        </div>
      )}
      {children}
    </OfficeShell>
  );
}
