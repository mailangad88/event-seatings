import type { Metadata } from "next";
import Link from "@/components/Link";
import { notFound } from "next/navigation";
import { AdminHeader } from "@/components/admin/AdminUi";
import { CustomerTabs } from "@/components/admin/CustomerTabs";
import { getCatalogItem, vendors } from "@/data/catalog";
import { getVendor, isInServiceArea, MAX_VENDOR_SERVICE_DISTANCE_MI, type Vendor } from "@/data/vendors";
import { VendorContact } from "@/components/admin/VendorContact";
import { VendorPicker } from "@/components/admin/VendorPicker";
import { usd, type QuoteLine } from "@/lib/catalog-types";
import { vendorDetails } from "@/lib/intake";
import { getLead, listPartners, type Lead } from "@/lib/store";
import { assignVendor } from "../../actions";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Vendor", robots: { index: false } };

const day = (d?: string) =>
  d ? new Date(`${d.slice(0, 10)}T12:00:00`).toLocaleDateString("en-US", { weekday: "short", month: "long", day: "numeric", year: "numeric" }) : "—";

// Groups a quote by the vendor that carries each line, with backup vendors that carry the same items.
function byVendor(lines: QuoteLine[]) {
  const groups = new Map<string, QuoteLine[]>();
  for (const l of lines) groups.set(l.vendor_id, [...(groups.get(l.vendor_id) ?? []), l]);
  return [...groups].map(([id, ls]) => {
    const backupIds = new Set<string>();
    for (const l of ls) {
      const item = getCatalogItem(l.id);
      for (const b of item?.backupVendorIds ?? []) backupIds.add(b);
    }
    backupIds.delete(id);
    const vendor = getVendor(id) ?? { id, name: id };
    const nearbyBackups = [...backupIds]
      .map(getVendor)
      .filter((v): v is Vendor => !!v && isInServiceArea(v))
      .sort((a, b) => a.distanceFromChicagoMi - b.distanceFromChicagoMi);
    const vendorIsNearby = isInServiceArea(vendor as Vendor);
    const suggestions = (vendorIsNearby ? [vendor as Vendor, ...nearbyBackups] : nearbyBackups).slice(0, 2);
    return {
      vendor,
      lines: ls,
      cost: ls.reduce((s, l) => s + l.vendor_price * l.qty, 0),
      value: ls.reduce((s, l) => s + l.line_total, 0),
      suggestions,
      outOfArea: !vendorIsNearby,
    };
  });
}

// A plain-text order the owner can paste into an email to the rental partner.
function vendorOrder(lead: Lead, lines: QuoteLine[]) {
  return [
    `Event: ${lead.event_type ?? "Event"} on ${day(lead.event_date)}`,
    `Location: ${[lead.venue, lead.city].filter(Boolean).join(", ") || "TBD"}`,
    `Guests: ${lead.guest_count ?? "TBD"}`,
    ...vendorDetails(lead),
    "",
    ...lines.map((l) => `${l.qty} × ${l.name} (${l.unit})`),
    "",
    "Please confirm availability, delivery and setup fees. We'll send the street address and the on-site contact once it's booked.",
  ].join("\n");
}

export default async function VendorTabPage(props: PageProps<"/admin/leads/[id]/vendor">) {
  const { id } = await props.params;
  const [lead, partnerRows] = await Promise.all([getLead(id), listPartners()]);
  if (!lead) notFound();
  const partners = new Map(partnerRows.map((p) => [p.vendor_id, p]));
  const lines = lead.items ?? [];
  const assigned = lead.assigned_vendor ? getVendor(lead.assigned_vendor) : undefined;
  const groups = byVendor(lines);
  if (assigned && !groups.some((g) => g.vendor.id === assigned.id)) {
    const assignedIsNearby = isInServiceArea(assigned);
    groups.push({
      vendor: assigned,
      lines: [],
      cost: 0,
      value: 0,
      suggestions: assignedIsNearby ? [assigned] : [],
      outOfArea: !assignedIsNearby,
    });
  }

  return (
    <div className="container-x py-10">
      <Link href={`/admin/leads/${lead.id}`} className="text-sm text-accent">← Back to {lead.name || lead.email}</Link>
      <div className="mt-3">
        <AdminHeader group="Customers" title="Vendor" intro="Who supplies this order, and who to contact to book it." />
      </div>
      <CustomerTabs leadId={lead.id} current="vendor" />

      <section className="card mt-6 p-6">
        <h2 className="display-3">Rental partner</h2>
        <div className="mt-3">
          <VendorPicker leadId={lead.id} assignedVendor={lead.assigned_vendor ?? ""} vendorOptions={vendors} action={assignVendor} />
        </div>
      </section>

      {(lines.length > 0 || assigned) ? (
        <section className="card mt-6 p-6" aria-labelledby="who-to-contact">
          <h2 id="who-to-contact" className="display-3">Who to contact</h2>
          <p className="mt-1 text-sm text-muted">
            {lines.length > 0
              ? "Each rental company that supplies items on this list, with its order. Call, email the order, or copy it into their website form."
              : "The rental partner this lead is assigned to."}
          </p>
          <div className="mt-5 space-y-6">
            {groups.map((g) => (
              <div key={g.vendor.id} className="rounded-xl border border-line p-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h3 className="font-heading font-semibold text-xl">
                    {g.lines.length > 0 ? `${g.lines.length} item${g.lines.length === 1 ? "" : "s"}` : "Assigned vendor"}
                  </h3>
                  {g.lines.length > 0 && <span className="text-sm text-muted tabular-nums">{g.value || g.cost ? `our cost ${usd(g.cost)} · customer ${usd(g.value)}` : "No prices yet"}</span>}
                </div>
                {g.lines.length > 0 && (
                  <ul className="mt-2 text-sm">
                    {g.lines.map((l) => (
                      <li key={l.id + (l.variant ?? "")} className="flex justify-between gap-3 border-b border-line py-1 last:border-0">
                        <span>{l.qty.toLocaleString()} × {l.name}</span>
                        <span className="text-muted tabular-nums">{l.vendor_price ? `${usd(l.vendor_price)} ea` : "No price yet"}</span>
                      </li>
                    ))}
                  </ul>
                )}
                {g.outOfArea && (
                  <p className="mt-3 text-xs text-muted">
                    {g.vendor.name} is {Math.round((g.vendor as Vendor).distanceFromChicagoMi ?? 0)} miles from Chicago, outside our {MAX_VENDOR_SERVICE_DISTANCE_MI}-mile service area, so we don&apos;t suggest calling them.
                  </p>
                )}
                <div className="mt-3 space-y-4">
                  {g.suggestions.length > 0 ? (
                    g.suggestions.map((v, i) => (
                      <div key={v.id}>
                        <p className="text-xs font-semibold tracking-wide text-muted uppercase">
                          Suggestion {i + 1}
                          {lead.assigned_vendor === v.id && <span className="ml-2 text-accent">· Assigned</span>}
                        </p>
                        <div className="mt-1">
                          <VendorContact
                            vendor={v}
                            partner={partners.get(v.id)}
                            order={vendorOrder(lead, g.lines)}
                            subject={`Availability for ${day(lead.event_date)}${lead.city ? ` in ${lead.city}` : ""}`}
                            compact
                          />
                        </div>
                      </div>
                    ))
                  ) : (
                    <p className="text-sm text-muted">
                      No rental partner within {MAX_VENDOR_SERVICE_DISTANCE_MI} miles of Chicago carries this yet. Source it directly or quote it by hand.
                    </p>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      ) : (
        <section className="card mt-6 p-6">
          <p className="text-sm text-muted">No items on the quote yet, so there&apos;s nothing to route to a vendor. Build the quote first.</p>
        </section>
      )}
    </div>
  );
}
