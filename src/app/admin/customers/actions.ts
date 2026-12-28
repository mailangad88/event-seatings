"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { checkAdmin } from "@/lib/admin-auth";
import { scoreLead } from "@/lib/lead-score";
import { archiveLead, deleteLead, getLead, isLeadStatus, saveNewLead, statusLabel, unarchiveLead, updateLead, type Lead, type LeadActivity, type NewLead } from "@/lib/store";

async function requireAdmin() {
  if (checkAdmin((await headers()).get("authorization")) !== "ok") throw new Error("Unauthorized");
}

const text = (v: FormDataEntryValue | null, max = 2000) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const ids = (v: FormDataEntryValue | null) => (typeof v === "string" ? v.split(",").map((s) => s.trim()).filter(Boolean) : []);

function revalidate() {
  revalidatePath("/admin/customers");
  revalidatePath("/admin");
}

// Manually adds someone who called, texted, or was referred, instead of filling out the website form.
// Needs just a name and one way to reach them. Never sends them anything — it only saves the record.
export async function addCustomer(formData: FormData) {
  await requireAdmin();
  const name = text(formData.get("name"), 120);
  const phone = text(formData.get("phone"), 40);
  const email = text(formData.get("email"), 160);
  const event_date = text(formData.get("event_date"), 10);
  const notes = text(formData.get("notes"), 2000);
  if (!name || !(phone || email)) redirect("/admin/customers/new?error=contact");

  const now = new Date().toISOString();
  const lead: NewLead = {
    kind: "call",
    source: "manual:admin",
    name,
    phone: phone || undefined,
    email, // Lead.email can't be blank in the database; phone-only customers get "" until they give one.
    event_date: event_date || undefined,
    call_consent: !!phone,
    email_consent: false,
    consent_at: now,
    status: "contacted",
    message: notes || "Added by hand.",
    activity: [{ at: now, type: "note", text: notes ? `Added by hand. ${notes}` : "Added by hand." }],
  };
  const score = scoreLead({ ...lead, id: "", created_at: now } as Lead);
  lead.lead_score = score.grade;
  lead.lead_score_reasons = score.reasons.join(", ");

  await saveNewLead(lead);
  revalidate();
  redirect("/admin/customers");
}

export async function setStatus(formData: FormData) {
  await requireAdmin();
  const id = text(formData.get("id"), 64);
  const status = formData.get("status");
  const lead = await getLead(id);
  if (!lead || !isLeadStatus(status) || status === (lead.status ?? "new")) return;
  const log: (Omit<LeadActivity, "at"> & { at?: string })[] = [{ type: "status", text: `Stage: ${statusLabel(lead.status)} → ${statusLabel(status)}` }];
  await updateLead(id, { status }, log);
  revalidate();
}

// The free-text "Notes" field on the customer list — not logged to the timeline (it's one field admin
// keeps current, not a running log of separate entries like the lead detail page's notes).
export async function saveNotes(formData: FormData) {
  await requireAdmin();
  const id = text(formData.get("id"), 64);
  const admin_notes = text(formData.get("admin_notes"), 4000);
  const lead = await getLead(id);
  if (!lead || admin_notes === (lead.admin_notes ?? "")) return;
  await updateLead(id, { admin_notes });
  revalidate();
}

export async function archiveOne(formData: FormData) {
  await requireAdmin();
  await archiveLead(text(formData.get("id"), 64));
  revalidate();
}

export async function unarchiveOne(formData: FormData) {
  await requireAdmin();
  await unarchiveLead(text(formData.get("id"), 64));
  revalidate();
}

export async function deleteOne(formData: FormData) {
  await requireAdmin();
  const id = text(formData.get("id"), 64);
  const result = await deleteLead(id);
  revalidate();
  if (!result.deleted) redirect(`/admin/customers?error=${encodeURIComponent(result.reason ?? "Couldn't delete that customer.")}`);
}

export async function bulkArchive(formData: FormData) {
  await requireAdmin();
  for (const id of ids(formData.get("ids"))) await archiveLead(id);
  revalidate();
}

export async function bulkDelete(formData: FormData) {
  await requireAdmin();
  let blocked = 0;
  for (const id of ids(formData.get("ids"))) {
    const result = await deleteLead(id);
    if (!result.deleted) {
      // Has a payment or booking on record: archived instead, so the bulk action still clears it
      // from the active list without ever losing a money record.
      await archiveLead(id);
      blocked++;
    }
  }
  revalidate();
  if (blocked > 0) {
    redirect(
      `/admin/customers?error=${encodeURIComponent(`${blocked} of the selected customers had a payment or booking on record, so ${blocked === 1 ? "it was" : "those were"} archived instead of deleted.`)}`,
    );
  }
}
