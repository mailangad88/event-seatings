import type { Metadata } from "next";
import Link from "@/components/Link";
import { notFound } from "next/navigation";
import { vendors } from "@/data/vendors";
import { AdminHeader } from "@/components/admin/AdminUi";
import { CustomerTabs } from "@/components/admin/CustomerTabs";
import { eventLine, money2, prettyDay } from "@/lib/admin-view";
import { allPriced, paymentPlanFor } from "@/lib/catalog-types";
import { getOverride } from "@/lib/catalog-overrides";
import { feeLinesFor, sumFeeLines } from "@/lib/fees";
import { discountFor } from "@/lib/offers";
import { amountDue, chargeLabel } from "@/lib/payments";
import { site } from "@/lib/site";
import { getLead } from "@/lib/store";
import { createProposal } from "../../actions";
import { previewQuote, saveQuote, sendQuote } from "./actions";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Edit quote", robots: { index: false } };

export default async function EditQuotePage(props: PageProps<"/admin/leads/[id]/quote">) {
  const { id } = await props.params;
  const sp = await props.searchParams;
  const lead = await getLead(id);
  if (!lead) notFound();
  const lines = lead.items ?? [];
  const locked = lead.fee_status === "paid";
  const subtotal = lead.quote_subtotal ?? 0;
  const feeLines = feeLinesFor(lead, subtotal);
  const feesTotal = sumFeeLines(feeLines);
  const grandTotal = Math.round((subtotal + feesTotal) * 100) / 100;
  // Delivery, setup, the waiver, tax and the discount are worked out from the item prices, so they wait for them.
  const feesWaiting = !lead.fee_lines && !lead.quote_priced_at && !allPriced(lines);
  const discount = discountFor(lead, paymentPlanFor(subtotal, lead.event_date)[0]?.amount ?? 0, subtotal);
  const vendorName = (v: string) => vendors.find((x) => x.id === v)?.name ?? v;
  // Real partner photos saved for each line's item (src/lib/catalog-overrides.ts vendorPhotoUrls), so
  // admin can attach one to this customer's quote. Shown to admin only as "Photo 1/2/3" — never the
  // URL itself — and the customer never sees anything but the picture.
  const linePhotoOptions = await Promise.all(lines.map((l) => getOverride(l.id).then((o) => o?.vendorPhotoUrls ?? [])));

  return (
    <div className="container-x py-10">
      <Link href={`/admin/leads/${lead.id}`} className="text-sm text-accent">← Back to {lead.name || lead.email}</Link>
      <div className="mt-3">
        <AdminHeader
          group="Sell"
          title="Edit quote"
          intro={
            <>
              {[eventLine(lead), lead.event_date && prettyDay(lead.event_date)].filter(Boolean).join(" · ")}. Prices are blank until you
              add them. Put in the rental company&apos;s price after you talk to them, and set what the customer pays for each item yourself — it depends on that
              vendor&apos;s terms, so there&apos;s no fixed markup. A quote can&apos;t be sent until every line has a customer price.
              {lead.proposal_token && ` The proposal link updates as soon as you save${locked ? "" : `, and the ${chargeLabel().toLowerCase()} recalculates`}.`}
            </>
          }
        />
      </div>
      <CustomerTabs leadId={lead.id} current="quote" />

      {locked && (
        <p className="card mt-6 border-rose/40 p-4 text-sm">
          The deposit is paid, so items are locked. Delivery, setup, teardown, the damage waiver, tax, the discount and the notes below can
          still be corrected once you know the real charge — that only changes the balance due later, not what&apos;s already been charged.
        </p>
      )}

      <form action={saveQuote} className="card mt-6 p-6">
        <input type="hidden" name="id" value={lead.id} />
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-sm">
            <thead className="text-left text-muted">
              <tr className="border-b border-line">
                <th className="py-2 pr-4 font-medium">Item</th>
                <th className="py-2 pr-4 font-medium">Qty</th>
                <th className="py-2 pr-4 font-medium">Vendor price each</th>
                <th className="py-2 pr-4 font-medium">Customer price each</th>
                <th className="py-2 pr-4 text-right font-medium">Line total</th>
                <th className="py-2 font-medium">Remove</th>
              </tr>
            </thead>
            <tbody>
              {lines.map((l, i) => (
                <tr key={`${l.id}-${i}`} className="border-b border-line align-top">
                  <td className="py-2.5 pr-4">
                    {l.name}
                    <div className="text-xs text-muted">{[l.variant, l.unit, vendorName(l.vendor_id)].filter(Boolean).join(" · ")}</div>
                    {linePhotoOptions[i].length > 0 && (
                      <label className="mt-1 block text-xs">
                        <span className="sr-only">Partner photo for {l.name}</span>
                        <select name={`photo_${i}`} disabled={locked} defaultValue={l.photo_url ?? ""} className="field py-1 text-xs">
                          <option value="">No partner photo attached</option>
                          {linePhotoOptions[i].map((url, n) => (
                            <option key={url} value={url}>Partner photo {n + 1}</option>
                          ))}
                        </select>
                      </label>
                    )}
                  </td>
                  <td className="py-2.5 pr-4">
                    <label className="sr-only" htmlFor={`qty_${i}`}>Quantity of {l.name}</label>
                    <input id={`qty_${i}`} name={`qty_${i}`} type="number" min={0} max={10000} defaultValue={l.qty} disabled={locked} className="field w-24 py-1.5" />
                  </td>
                  <td className="py-2.5 pr-4">
                    <label className="sr-only" htmlFor={`vendor_price_${i}`}>Vendor price for {l.name}</label>
                    <input id={`vendor_price_${i}`} name={`vendor_price_${i}`} type="number" min={0} step="0.01" defaultValue={l.vendor_price || ""} disabled={locked} className="field w-28 py-1.5" />
                  </td>
                  <td className="py-2.5 pr-4">
                    <label className="sr-only" htmlFor={`price_${i}`}>Customer price for {l.name}</label>
                    <input id={`price_${i}`} name={`price_${i}`} type="number" min={0} step="0.01" defaultValue={l.unit_price || (lead.quote_priced_at ? 0 : "")} disabled={locked} className="field w-28 py-1.5" />
                  </td>
                  <td className="py-2.5 pr-4 text-right tabular-nums">{l.line_total || lead.quote_priced_at ? money2(l.line_total) : "–"}</td>
                  <td className="py-2.5">
                    <label className="flex items-center gap-2"><input type="checkbox" name={`remove_${i}`} disabled={locked} /> <span className="sr-only">Remove {l.name}</span></label>
                  </td>
                </tr>
              ))}
              {lines.length === 0 && (
                <tr><td colSpan={6} className="py-3 text-muted">No items yet. Add the first one below.</td></tr>
              )}
            </tbody>
          </table>
        </div>

        <dl className="mt-4 ml-auto max-w-xs space-y-1 text-sm">
          <div className="flex justify-between"><dt className="text-muted">Rentals</dt><dd className="tabular-nums">{money2(subtotal)}</dd></div>
          <div className="flex justify-between"><dt className="text-muted">Rental companies charge</dt><dd className="tabular-nums">{money2(lead.quote_cost)}</dd></div>
          <div className="flex justify-between font-medium border-t border-line pt-1"><dt>Customer total</dt><dd className="tabular-nums">{money2(grandTotal)}</dd></div>
          <div className="flex justify-between font-medium"><dt>{chargeLabel()}</dt><dd className="tabular-nums">{money2(lead.fee_amount ?? amountDue(lead))}</dd></div>
          {discount > 0 && (
            <div className="flex justify-between text-xs text-muted"><dt>Discount applied to the {chargeLabel().toLowerCase()}</dt><dd className="tabular-nums">-{money2(discount)}</dd></div>
          )}
        </dl>

        <fieldset className="mt-6 border-t border-line pt-5">
          <legend className="font-heading font-semibold text-xl">Delivery, setup, teardown, waiver & tax</legend>
          {feesWaiting ? (
            <p className="text-sm text-muted">Add a customer price for every item and save. These lines fill in after that, and you can change them.</p>
          ) : (
          <>
          <p className="text-xs text-muted">Pre-filled with the estimate. Change any amount or label, or remove a line, after you confirm the real charge with the rental company.</p>
          <input type="hidden" name="fee_count" value={feeLines.length} />
          <div className="mt-3 space-y-2">
            {feeLines.map((f, i) => (
              <div key={f.id ?? i} className="grid grid-cols-[1fr_8rem_auto] items-end gap-3">
                <div>
                  <label className="sr-only" htmlFor={`fee_label_${i}`}>Fee label {i + 1}</label>
                  <input id={`fee_label_${i}`} name={`fee_label_${i}`} defaultValue={f.label} className="field" />
                </div>
                <div>
                  <label className="sr-only" htmlFor={`fee_amount_${i}`}>Fee amount {i + 1}</label>
                  <input id={`fee_amount_${i}`} name={`fee_amount_${i}`} type="number" min={0} step="0.01" defaultValue={f.amount} className="field" />
                </div>
                <label className="flex items-center gap-2 pb-2.5 text-xs text-muted">
                  <input type="checkbox" name={`fee_remove_${i}`} /> Remove
                </label>
              </div>
            ))}
          </div>
          <div className="mt-4 grid grid-cols-[1fr_8rem] gap-3">
            <div>
              <label className="label" htmlFor="new_fee_label">Add a fee or charge</label>
              <input id="new_fee_label" name="new_fee_label" className="field" placeholder="Rush delivery" />
            </div>
            <div>
              <label className="label" htmlFor="new_fee_amount">Amount</label>
              <input id="new_fee_amount" name="new_fee_amount" type="number" min={0} step="0.01" className="field" />
            </div>
          </div>
          <div className="mt-4 max-w-xs">
            <label className="label" htmlFor="discount_amount">Discount (e.g. the $50 first-booking offer)</label>
            <input id="discount_amount" name="discount_amount" type="number" min={0} step="0.01" defaultValue={discount} className="field" />
            <p className="mt-1 text-xs text-muted">Comes off the {chargeLabel().toLowerCase()}. Set to 0 to remove it for this customer.</p>
          </div>
          </>
          )}
        </fieldset>

        <fieldset className="mt-6 border-t border-line pt-5">
          <legend className="font-heading font-semibold text-xl">Additional notes</legend>
          <p className="text-xs text-muted">Shown to the customer on their proposal page and in the &quot;Send quote to customer&quot; email below.</p>
          <label className="sr-only" htmlFor="quote_notes">Additional notes</label>
          <textarea
            id="quote_notes"
            name="quote_notes"
            rows={3}
            defaultValue={lead.quote_notes ?? ""}
            placeholder="e.g. pickup is the Monday after your event, not the Sunday"
            className="field mt-3 w-full"
          />
        </fieldset>

        {!locked && (
          <fieldset className="mt-6 border-t border-line pt-5">
            <legend className="font-heading font-semibold text-xl">Add an item</legend>
            <p className="text-xs text-muted">For a catalog item quantity, or anything the rental company adds that isn&apos;t in the catalog.</p>
            <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
              <div className="lg:col-span-2">
                <label className="label" htmlFor="new_name">Item</label>
                <input id="new_name" name="new_name" className="field" placeholder="Delivery and pickup" />
              </div>
              <div>
                <label className="label" htmlFor="new_qty">Qty</label>
                <input id="new_qty" name="new_qty" type="number" min={1} defaultValue={1} className="field" />
              </div>
              <div>
                <label className="label" htmlFor="new_vendor_price">Vendor price each</label>
                <input id="new_vendor_price" name="new_vendor_price" type="number" min={0} step="0.01" className="field" />
              </div>
              <div>
                <label className="label" htmlFor="new_price">Customer price each</label>
                <input id="new_price" name="new_price" type="number" min={0} step="0.01" className="field" />
              </div>
              <div>
                <label className="label" htmlFor="new_unit">Unit</label>
                <input id="new_unit" name="new_unit" className="field" placeholder="each" />
              </div>
              <div className="sm:col-span-2 lg:col-span-6">
                <label className="label" htmlFor="new_vendor_id">Rental company</label>
                <select id="new_vendor_id" name="new_vendor_id" defaultValue={lead.assigned_vendor ?? lines[0]?.vendor_id ?? ""} className="field">
                  <option value="">Choose one</option>
                  {vendors.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
                </select>
              </div>
            </div>
          </fieldset>
        )}

        <div className="mt-6 flex flex-wrap gap-3">
          <button type="submit" className="btn-primary">Save quote</button>
          <Link href={`/admin/leads/${lead.id}`} className="btn-ghost">Cancel</Link>
        </div>
      </form>

      <section className="card mt-6 p-6">
        <h2 className="display-3">Quote sent</h2>
        {sp.email === "sent" && <p className="mt-2 text-sm text-gold">Quote emailed to the customer.</p>}
        {sp.email === "failed" && (
          <p className="mt-2 text-sm text-rose">
            Couldn&apos;t send that email. Check RESEND_API_KEY in Vercel and that beyondchiavari.com is verified in Resend, or that this lead has an email address and priced items — see the note on the timeline.
          </p>
        )}
        {sp.preview === "failed" && (
          <p className="mt-2 text-sm text-rose">Couldn&apos;t open a preview: this lead has no priced items, so there is no quote to show.</p>
        )}
        {lead.proposal_token ? (
          <p className="mt-2 break-all rounded-lg bg-gold-soft/40 p-3 font-mono text-xs">{`${site.url}/proposal/${lead.proposal_token}`}</p>
        ) : (
          <p className="mt-2 text-sm text-muted">No proposal link yet — Preview or Send creates one.</p>
        )}
        <div className="mt-3 flex flex-wrap gap-3">
          <form action={previewQuote}>
            <input type="hidden" name="id" value={lead.id} />
            <button type="submit" className="btn-ghost">Preview quote</button>
          </form>
          {lead.email ? (
            <form action={sendQuote}>
              <input type="hidden" name="id" value={lead.id} />
              <button type="submit" className="btn-ghost">Send quote to customer</button>
            </form>
          ) : (
            <p className="text-sm text-muted self-center">Add an email address for this lead before you can send the quote.</p>
          )}
          {!lead.proposal_token && lead.quote_priced_at && (
            <form action={createProposal}>
              <input type="hidden" name="id" value={lead.id} />
              <button type="submit" className="btn-ghost">Create proposal link</button>
            </form>
          )}
        </div>
        {!lead.proposal_token && !lead.quote_priced_at && (
          <p className="mt-3 text-sm text-muted">Add a customer price for every item above and save. Then you can preview or send the quote.</p>
        )}
        <p className="mt-3 text-xs text-muted">
          Fee: <strong>{lead.fee_status === "paid" ? "Paid" : lead.fee_status === "refunded" ? "Refunded" : "Not paid"}</strong> · mark it paid or refunded on the Invoice tab.
        </p>
      </section>
    </div>
  );
}
