import type { Metadata } from "next";
import Link from "@/components/Link";
import { notFound } from "next/navigation";
import { getChair } from "@/data/chairs";
import { getCatalogItem } from "@/data/catalog";
import { ActivityRow } from "@/components/admin/ActivityRow";
import { ArchiveDeleteButtons } from "@/components/admin/ArchiveDeleteButtons";
import { CustomerDetailsPanel, type CustomerDetails } from "@/components/admin/CustomerDetailsPanel";
import { CustomerNotes } from "@/components/admin/CustomerNotes";
import { CustomerStatusPicker } from "@/components/admin/CustomerStatusPicker";
import { CustomerTabs } from "@/components/admin/CustomerTabs";
import { RentalVisual } from "@/components/rentals/RentalVisual";
import { itemHref } from "@/components/rentals/parts";
import { customerStatusLabel, normalizeCustomerStatus } from "@/lib/admin-view";
import { callOutcomes } from "@/lib/call-list";
import { intakeText } from "@/lib/intake";
import { getLead, hasMoneyOnRecord, type Lead } from "@/lib/store";
import { setStatus } from "../../customers/actions";
import {
  archiveCustomer,
  deleteActivityNote,
  deleteCustomer,
  editActivityNote,
  saveLead,
  saveNotes,
  unarchiveCustomer,
  updateCustomerDetails,
  updateOrderQuantities,
} from "../actions";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Customer", robots: { index: false } };

function detailsFrom(lead: Lead): CustomerDetails {
  return {
    id: lead.id,
    name: lead.name ?? "",
    phone: lead.phone ?? "",
    email: lead.email ?? "",
    createdAt: lead.created_at.slice(0, 10),
    eventDate: lead.event_date ?? "",
    city: lead.city ?? "",
    venue: lead.venue ?? "",
    guestCount: lead.guest_count ? String(lead.guest_count) : "",
    followUpAt: lead.follow_up_at ?? "",
  };
}

export default async function LeadPage(props: PageProps<"/admin/leads/[id]">) {
  const { id } = await props.params;
  const lead = await getLead(id);
  if (!lead) notFound();

  const lines = lead.items ?? [];
  const orderLocked = lead.fee_status === "paid";
  const callNotes = lead.intake?.answers ? intakeText(lead.intake.answers) : "";

  return (
    <div className="container-x py-12">
      <Link href="/admin/customers" className="text-sm text-accent">← All customers</Link>
      <div className="mt-3 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">
            {lead.lead_score && <span title={lead.lead_score_reasons}>{lead.lead_score} lead · </span>}
            {customerStatusLabel(lead.status)} · {lead.kind}
          </p>
          <h1 className="display-2 mt-1">{lead.name ?? lead.email}</h1>
          <p className="mt-2 text-muted">
            Received {new Date(lead.created_at).toLocaleString("en-US", { timeZone: "America/Chicago" })} Chicago time
          </p>
        </div>
        <ArchiveDeleteButtons
          leadId={lead.id}
          archived={Boolean(lead.archived_at)}
          hasMoney={hasMoneyOnRecord(lead)}
          archiveAction={archiveCustomer}
          unarchiveAction={unarchiveCustomer}
          deleteAction={deleteCustomer}
        />
      </div>

      <CustomerTabs leadId={lead.id} current="customer" />

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_24rem]">
        <div className="space-y-6">
          <section className="card p-6">
            <h2 className="display-3">Customer</h2>
            <div className="mt-3">
              <CustomerDetailsPanel details={detailsFrom(lead)} action={updateCustomerDetails} />
            </div>
          </section>

          <section className="card p-6">
            <h2 className="display-3">Status</h2>
            <div className="mt-3">
              <CustomerStatusPicker leadId={lead.id} status={normalizeCustomerStatus(lead.status)} action={setStatus} />
            </div>
          </section>

          <section className="card p-6">
            <h2 className="display-3">Notes</h2>
            <CustomerNotes leadId={lead.id} notes={lead.admin_notes ?? ""} action={saveNotes} />
            {callNotes && (
              <div className="mt-4 border-t border-line pt-4">
                <h3 className="text-sm font-semibold">Notes from the call</h3>
                <p className="mt-2 whitespace-pre-line text-sm text-muted">{callNotes}</p>
              </div>
            )}
          </section>

          <section className="card p-6" aria-labelledby="order-details">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 id="order-details" className="display-3">Order details</h2>
              <Link href={`/admin/leads/${lead.id}/quote`} className="text-sm text-accent">Prices and editing →</Link>
            </div>
            {lines.length > 0 ? (
              <form action={updateOrderQuantities}>
                <input type="hidden" name="id" value={lead.id} />
                <ul className="mt-4 grid gap-3 sm:grid-cols-2">
                  {lines.map((l, i) => {
                    const item = getCatalogItem(l.id);
                    return (
                      <li key={l.id + (l.variant ?? "")} className="flex items-center gap-3 rounded-xl border border-line p-3">
                        {item ? (
                          <Link href={itemHref(item)} target="_blank" className="block h-14 w-14 shrink-0 overflow-hidden rounded-lg">
                            <RentalVisual item={item} className="h-14 w-14" sizes="56px" />
                          </Link>
                        ) : (
                          <span className="block h-14 w-14 shrink-0 rounded-lg bg-surface-2" />
                        )}
                        <div className="min-w-0 text-sm">
                          {item ? (
                            <Link href={itemHref(item)} target="_blank" className="text-accent">{l.name}</Link>
                          ) : (
                            <span>{l.name}</span>
                          )}
                          <div className="mt-1 flex items-center gap-2 text-muted">
                            {orderLocked ? (
                              l.qty.toLocaleString()
                            ) : (
                              <input
                                type="number"
                                name={`qty_${i}`}
                                defaultValue={l.qty}
                                min={1}
                                max={10000}
                                className="field w-20 py-1"
                                aria-label={`Quantity for ${l.name}`}
                              />
                            )}
                            <span>× {l.unit}</span>
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
                {orderLocked ? (
                  <p className="mt-3 text-xs text-muted">Items are locked once the deposit is paid. Edit them on the Quote tab if something still needs to change.</p>
                ) : (
                  <button type="submit" className="btn-primary btn-sm mt-3">Save quantities</button>
                )}
              </form>
            ) : lead.chairs?.length ? (
              <p className="mt-3 text-sm">Chairs: {lead.chairs.map((s) => getChair(s)?.name ?? s).join(", ")}</p>
            ) : (
              <p className="mt-3 text-sm text-muted">No items picked yet.</p>
            )}
            {lead.message && <p className="mt-4 border-l border-gold pl-4 text-sm leading-6 whitespace-pre-line">{lead.message}</p>}
            {lead.quiz_styles?.length ? <p className="mt-2 text-sm">Style quiz: {lead.quiz_styles.join(", ")}</p> : null}
          </section>
        </div>

        <aside className="space-y-6">
          <section className="card p-6">
            <h2 className="display-3">Timeline</h2>
            <p className="mt-1 text-sm text-muted">Status changes, emails sent, calls and notes, newest first.</p>
            <ol className="mt-4 space-y-3 text-sm">
              {[...(lead.activity ?? [])].reverse().map((a, i) => (
                <li key={a.id ?? i} className="grid grid-cols-[8.5rem_1fr] gap-3">
                  <span className="text-muted">
                    {new Date(a.at).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: "America/Chicago" })}
                  </span>
                  <div>
                    <span className="chip mr-2">{a.type.replace("_", "-")}</span>
                    <ActivityRow entry={a} leadId={lead.id} onEdit={editActivityNote} onDelete={deleteActivityNote} />
                  </div>
                </li>
              ))}
              {!lead.activity?.length && <li className="text-muted">No activity yet.</li>}
            </ol>
          </section>

          <form action={saveLead} className="card space-y-4 p-6">
            <h2 className="display-3">Log activity</h2>
            <input type="hidden" name="id" value={lead.id} />
            <div>
              <label className="label" htmlFor="note">Note</label>
              <select name="note_type" defaultValue="note" className="field mb-2" aria-label="Activity type">
                <option value="note">Note</option>
                <option value="call">Call</option>
                <option value="email">Email</option>
                <option value="text">Text</option>
                <option value="vendor">Vendor update</option>
              </select>
              <select name="outcome" defaultValue="" className="field mb-2" aria-label="Call outcome (if logging a call)">
                <option value="">Call outcome (if logging a call)…</option>
                {callOutcomes.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
              </select>
              <textarea id="note" name="note" rows={4} className="field resize-none" placeholder="Left voicemail, sent proposal, vendor confirmed 150 chairs…" />
              <label className="label mt-2" htmlFor="logged_at">When (leave blank for right now)</label>
              <input id="logged_at" name="logged_at" type="datetime-local" className="field" />
            </div>
            <button className="btn-primary w-full">Add to timeline</button>
          </form>
        </aside>
      </div>
    </div>
  );
}
