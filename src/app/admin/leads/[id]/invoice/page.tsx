import type { Metadata } from "next";
import Link from "@/components/Link";
import { notFound } from "next/navigation";
import { AdminHeader } from "@/components/admin/AdminUi";
import { CustomerTabs } from "@/components/admin/CustomerTabs";
import { money2 } from "@/lib/admin-view";
import { amountDue, chargeLabel, stripeEnabled } from "@/lib/payments";
import { getLead } from "@/lib/store";
import { setFeeStatus } from "../../actions";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Invoice", robots: { index: false } };

export default async function InvoicePage(props: PageProps<"/admin/leads/[id]/invoice">) {
  const { id } = await props.params;
  const lead = await getLead(id);
  if (!lead) notFound();

  return (
    <div className="container-x py-10">
      <Link href={`/admin/leads/${lead.id}`} className="text-sm text-accent">← Back to {lead.name || lead.email}</Link>
      <div className="mt-3">
        <AdminHeader group="Customers" title="Invoice" intro="What the customer owes and what's been recorded as paid." />
      </div>
      <CustomerTabs leadId={lead.id} current="invoice" />

      <section className="card mt-6 p-6">
        <h2 className="display-3">Customer payment</h2>
        <p className="mt-1 text-sm text-muted">
          {stripeEnabled() ? "Stripe Checkout is on, so most payments record themselves." : "Stripe is off (no STRIPE_SECRET_KEY), so send a payment link yourself and mark it paid here."}
        </p>
        <dl className="mt-4 text-sm">
          <div className="grid grid-cols-[9rem_1fr] gap-3 py-1.5">
            <dt className="text-muted">{chargeLabel()}</dt>
            <dd>{money2(lead.fee_amount ?? amountDue(lead))}</dd>
          </div>
          <div className="grid grid-cols-[9rem_1fr] gap-3 py-1.5">
            <dt className="text-muted">Status</dt>
            <dd>
              <strong>{lead.fee_status === "paid" ? "Paid" : lead.fee_status === "refunded" ? "Refunded" : "Not paid"}</strong>
              {lead.fee_paid_at && ` · ${new Date(lead.fee_paid_at).toLocaleDateString("en-US", { timeZone: "America/Chicago" })}`}
            </dd>
          </div>
        </dl>
        {!lead.proposal_token && <p className="mt-3 text-sm text-muted">No proposal link yet — create one on the Quote tab first.</p>}
        <div className="mt-4 flex flex-wrap gap-2">
          {lead.fee_status === "paid" ? (
            <form action={setFeeStatus}>
              <input type="hidden" name="id" value={lead.id} />
              <input type="hidden" name="fee_status" value="refunded" />
              <button type="submit" className="btn-ghost">Mark refunded</button>
            </form>
          ) : (
            <form action={setFeeStatus}>
              <input type="hidden" name="id" value={lead.id} />
              <input type="hidden" name="fee_status" value="paid" />
              <button type="submit" className="btn-ghost">Mark paid</button>
            </form>
          )}
        </div>
      </section>

      <section className="card mt-6 p-6">
        <h2 className="display-3">Rental company payment</h2>
        <p className="mt-2 text-sm text-muted">
          Tracking what each rental company is owed, per item, needs the multi-vendor price database that&apos;s still in design — not built yet. This tab will get that once it&apos;s ready.
        </p>
      </section>
    </div>
  );
}
