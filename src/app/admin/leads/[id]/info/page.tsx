import type { Metadata } from "next";
import Link from "@/components/Link";
import { notFound } from "next/navigation";
import { AdminHeader } from "@/components/admin/AdminUi";
import { CustomerTabs } from "@/components/admin/CustomerTabs";
import { LeadSource } from "@/components/admin/LeadJourney";
import { buildLeadAlert } from "@/lib/lead-alert";
import { getLead, trackingFields } from "@/lib/store";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Additional information", robots: { index: false } };

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  if (children === undefined || children === null || children === "") return null;
  return (
    <div className="grid grid-cols-[9rem_1fr] gap-3 py-1.5">
      <dt className="text-muted">{label}</dt>
      <dd className="min-w-0 [overflow-wrap:anywhere]">{children}</dd>
    </div>
  );
}

export default async function AdditionalInfoPage(props: PageProps<"/admin/leads/[id]/info">) {
  const { id } = await props.params;
  const lead = await getLead(id);
  if (!lead) notFound();
  const alert = buildLeadAlert(lead);

  return (
    <div className="container-x py-10">
      <Link href={`/admin/leads/${lead.id}`} className="text-sm text-accent">← Back to {lead.name || lead.email}</Link>
      <div className="mt-3">
        <AdminHeader group="Customers" title="Additional information" intro="Where this customer came from — the ad, search or link that brought them." />
      </div>
      <CustomerTabs leadId={lead.id} current="info" />

      <section className="card mt-6 p-6">
        <h2 className="display-3">Where they came from</h2>
        <div className="mt-3"><LeadSource alert={alert} /></div>
        <details className="mt-3 text-sm">
          <summary className="cursor-pointer text-muted">All tracking fields</summary>
          <dl className="mt-2">
            <Row label="Form">{lead.source}</Row>
            <Row label="Email set">{lead.sequence}</Row>
            {trackingFields.map((f) => (
              <Row key={f} label={f.replace(/_/g, " ")}>{lead[f]}</Row>
            ))}
          </dl>
        </details>
      </section>
    </div>
  );
}
