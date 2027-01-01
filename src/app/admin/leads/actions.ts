"use server";

import { randomUUID } from "crypto";
import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { vendors } from "@/data/catalog";
import { checkAdmin } from "@/lib/admin-auth";
import { callLogText, isCallOutcome } from "@/lib/call-list";
import { proposalEmail } from "@/lib/intake";
import { QUOTE_BCC, renderEmailHtml, sendEmail } from "@/lib/notify";
import { amountDue, newProposalToken } from "@/lib/payments";
import { markFeePaid } from "@/lib/proposals";
import { site } from "@/lib/site";
import { archiveLead, getLead, isLeadStatus, statusLabel, unarchiveLead, updateLead, deleteLead, type LeadActivity, type LeadPatch } from "@/lib/store";

// Sender for the "Email the quote" button below. Hardcoded (not NOTIFY_FROM) so this always goes out
// as Beyond Chiavari's own address, whatever NOTIFY_FROM is set to for other visitor emails (Angad, 2026-11-09).
const QUOTE_FROM = "Beyond Chiavari <hello@beyondchiavari.com>";

// A real calendar day (2026-02-31 passes a pattern check but the database date column refuses it).
const realDate = (d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(`${d}T00:00:00Z`)) && new Date(`${d}T00:00:00Z`).toISOString().startsWith(d);

async function requireAdmin() {
  if (checkAdmin((await headers()).get("authorization")) !== "ok") throw new Error("Unauthorized");
}

const text = (v: FormDataEntryValue | null, max = 2000) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const noteTypes: LeadActivity["type"][] = ["note", "call", "email", "text", "vendor"];
const cents = (n: number) => Math.round(n * 100) / 100;

// Saves the CRM panel on a lead page: stage, vendor, follow-up date, lost reason and an optional note.
// Every change is written to the lead's timeline so there's a full history of who did what, when.
export async function saveLead(formData: FormData) {
  await requireAdmin();
  const id = text(formData.get("id"), 64);
  const lead = await getLead(id);
  if (!lead) throw new Error("Lead not found");

  const patch: LeadPatch = {};
  const log: (Omit<LeadActivity, "at"> & { at?: string })[] = [];

  // Every field below is optional on this form (the Log activity box on /admin/leads/<id> only submits
  // id + the note fields), so a missing field must leave that column untouched rather than reading as
  // "cleared" — only act on a field the form actually included.
  if (formData.has("status")) {
    const status = formData.get("status");
    if (isLeadStatus(status) && status !== (lead.status ?? "new")) {
      patch.status = status;
      log.push({ type: "status", text: `Stage: ${statusLabel(lead.status)} → ${statusLabel(status)}` });
    }
  }

  if (formData.has("assigned_vendor")) {
    const vendor = text(formData.get("assigned_vendor"), 64);
    if (vendor !== (lead.assigned_vendor ?? "") && (vendor === "" || vendors.some((v) => v.id === vendor))) {
      patch.assigned_vendor = vendor;
      const name = vendors.find((v) => v.id === vendor)?.name;
      log.push({ type: "vendor", text: name ? `Assigned to ${name}` : "Vendor unassigned" });
    }
  }

  if (formData.has("follow_up_at")) {
    const followUp = text(formData.get("follow_up_at"), 10);
    if (followUp !== (lead.follow_up_at ?? "") && (followUp === "" || realDate(followUp))) {
      patch.follow_up_at = followUp;
      log.push({ type: "follow_up", text: followUp ? `Follow-up set for ${followUp}` : "Follow-up cleared" });
    }
  }

  if (formData.has("lost_reason")) {
    const lost = text(formData.get("lost_reason"), 300);
    if (lost !== (lead.lost_reason ?? "")) patch.lost_reason = lost;
  }

  const note = text(formData.get("note"));
  const t = formData.get("note_type") as LeadActivity["type"];
  const outcome = formData.get("outcome");
  // Logging a call that already happened (e.g. caught up on paperwork before writing it down) —
  // leave blank and it's stamped now like every other entry.
  const loggedAt = text(formData.get("logged_at"), 25);
  const at = loggedAt && !Number.isNaN(Date.parse(loggedAt)) ? new Date(loggedAt).toISOString() : undefined;

  if (t === "call" && isCallOutcome(outcome)) {
    log.push({ type: "call", text: note ? `${callLogText("new", outcome)}\n${note}` : callLogText("new", outcome), at, manual: true, id: randomUUID() });
  } else if (note) {
    log.push({ type: noteTypes.includes(t) ? t : "note", text: note, at, manual: true, id: randomUUID() });
  }

  if (Object.keys(patch).length || log.length) await updateLead(id, patch, log);
  revalidatePath(`/admin/leads/${id}`);
  revalidatePath("/admin/customers");
}

// One-click "Mark contacted" from the pipeline list.
export async function markContacted(formData: FormData) {
  await requireAdmin();
  const id = text(formData.get("id"), 64);
  const lead = await getLead(id);
  if (!lead) return;
  if ((lead.status ?? "new") === "new") {
    await updateLead(id, { status: "contacted" }, [{ type: "status", text: "Stage: New lead → Contacted" }]);
  }
  revalidatePath("/admin/customers");
  revalidatePath("/admin");
}

// Creates the customer proposal link (/proposal/<token>) for a lead. The link names the rental partner; contact details follow the fee.
export async function createProposal(formData: FormData) {
  await requireAdmin();
  const id = text(formData.get("id"), 64);
  const lead = await getLead(id);
  if (!lead || lead.proposal_token) return;
  if (!lead.quote_priced_at) {
    await updateLead(id, {}, [{ type: "note", text: "Proposal not created: set real prices on the quote first — there's no default markup to fall back to." }]);
    revalidatePath(`/admin/leads/${id}`);
    return;
  }
  // Stripe needs at least $0.50; leads without priced items (waitlist, call, chat) have no fee to charge.
  if (amountDue(lead) < 0.5) {
    await updateLead(id, {}, [{ type: "note", text: "Proposal not created: this lead has no priced items, so there is no fee to charge." }]);
    revalidatePath(`/admin/leads/${id}`);
    return;
  }
  await updateLead(
    id,
    { proposal_token: newProposalToken(), proposal_created_at: new Date().toISOString(), fee_status: "unpaid", fee_amount: amountDue(lead) },
    [{ type: "note", text: "Proposal link created." }],
  );
  revalidatePath(`/admin/leads/${id}`);
  revalidatePath("/admin/proposals");
}

// Emails the customer their quote/proposal link, through Resend — never opens the admin's own mail app.
// Was a plain mailto: link, which only works if the admin's computer has a mail account configured
// (Angad hit this: clicking it opened macOS Mail's "Add Account" screen instead of sending anything).
export async function sendProposalEmail(formData: FormData) {
  await requireAdmin();
  const id = text(formData.get("id"), 64);
  const lead = await getLead(id);
  if (!lead || !lead.proposal_token || !lead.email) redirect(`/admin/leads/${id}`);

  const { subject, body } = proposalEmail(lead, `${site.url}/proposal/${lead.proposal_token}`, process.env.OWNER_NAME || "Angad");
  const html = await renderEmailHtml(subject, body);
  const ok = await sendEmail({ to: lead.email, subject, text: body, from: QUOTE_FROM, bcc: QUOTE_BCC, html, idempotencyKey: `proposal-email/${lead.id}/${Date.now()}` });

  if (!ok) {
    await updateLead(id, {}, [{ type: "note", text: "Couldn't email the quote: Resend isn't configured or refused the send. Check RESEND_API_KEY in Vercel and that beyondchiavari.com is a verified sending domain in Resend." }]);
    revalidatePath(`/admin/leads/${id}`);
    redirect(`/admin/leads/${id}?email=failed`);
  }

  // Logged in full (not just "sent") so the timeline doubles as a record of what the customer was told,
  // without the admin having to dig through Resend's own dashboard (Angad, 2026-11-09). The rendered
  // HTML is kept too, so the admin can preview exactly what the email looked like.
  await updateLead(id, {}, [{ type: "email", text: `To: ${lead.email}\nSubject: ${subject}\n\n${body}`, html }]);
  revalidatePath(`/admin/leads/${id}`);
  redirect(`/admin/leads/${id}?email=sent`);
}

// Manual override for fees paid outside Stripe (bank transfer, Zelle) or refunds.
export async function setFeeStatus(formData: FormData) {
  await requireAdmin();
  const id = text(formData.get("id"), 64);
  const status = text(formData.get("fee_status"), 16);
  const lead = await getLead(id);
  if (!lead) return;
  if (status === "paid") await markFeePaid(lead, "manual (marked in admin)");
  else if (status === "unpaid" || status === "refunded") {
    await updateLead(id, { fee_status: status, fee_paid_at: "" }, [{ type: "note", text: `Deposit marked ${status}.` }]);
  }
  revalidatePath(`/admin/leads/${id}`);
  revalidatePath("/admin/proposals");
  revalidatePath("/admin/payments");
  revalidatePath("/admin");
}

// The free-text "Notes" field on the customer page — one field admin keeps current, not a running
// log of separate entries like the timeline below it.
export async function saveNotes(formData: FormData) {
  await requireAdmin();
  const id = text(formData.get("id"), 64);
  const admin_notes = text(formData.get("admin_notes"), 4000);
  const lead = await getLead(id);
  if (!lead || admin_notes === (lead.admin_notes ?? "")) return;
  await updateLead(id, { admin_notes });
  revalidatePath(`/admin/leads/${id}`);
  revalidatePath("/admin/customers");
}

// Fixes a wrong detail on the customer (Edit customer on /admin/leads/<id>) — name, contact info, event
// basics and the next follow-up date. Item quantities and pricing stay on the Quote tab, which is the
// only place that recomputes totals and respects the post-deposit lock.
export async function updateCustomerDetails(formData: FormData) {
  await requireAdmin();
  const id = text(formData.get("id"), 64);
  const lead = await getLead(id);
  if (!lead) throw new Error("Lead not found");

  const patch: LeadPatch = {};
  const changes: string[] = [];
  const day = (v: FormDataEntryValue | null) => text(v, 10);

  const name = text(formData.get("name"), 120);
  if (name !== (lead.name ?? "")) {
    patch.name = name;
    changes.push("name");
  }
  const phone = text(formData.get("phone"), 40);
  if (phone !== (lead.phone ?? "")) {
    patch.phone = phone;
    changes.push("phone");
  }
  const email = text(formData.get("email"), 160);
  // Email can't be blank in the database, so an emptied box keeps the one we have.
  if (email && email !== lead.email) {
    patch.email = email;
    changes.push("email");
  }
  const eventDate = day(formData.get("event_date"));
  if (eventDate !== (lead.event_date ?? "") && (eventDate === "" || realDate(eventDate))) {
    patch.event_date = eventDate;
    changes.push("event date");
  }
  const city = text(formData.get("city"), 120);
  if (city !== (lead.city ?? "")) {
    patch.city = city;
    changes.push("city");
  }
  const venue = text(formData.get("venue"), 160);
  if (venue !== (lead.venue ?? "")) {
    patch.venue = venue;
    changes.push("venue");
  }
  const guestRaw = day(formData.get("guest_count"));
  const guest = guestRaw ? Math.max(0, Math.floor(Number(guestRaw))) : undefined;
  if (guestRaw === "" || Number.isFinite(guest)) {
    if ((guest ?? undefined) !== lead.guest_count) {
      patch.guest_count = guest;
      changes.push("guest count");
    }
  }
  const followUp = day(formData.get("follow_up_at"));
  if (followUp !== (lead.follow_up_at ?? "") && (followUp === "" || realDate(followUp))) {
    patch.follow_up_at = followUp;
    changes.push(followUp ? `follow-up set for ${followUp}` : "follow-up cleared");
  }
  const requested = day(formData.get("created_at"));
  if (requested && realDate(requested) && requested !== lead.created_at.slice(0, 10)) {
    patch.created_at = `${requested}T12:00:00.000Z`;
    changes.push("date requested");
  }

  if (changes.length) {
    await updateLead(id, patch, [{ type: "note", text: `Customer details updated: ${changes.join(", ")}.` }]);
    revalidatePath(`/admin/leads/${id}`);
    revalidatePath("/admin/customers");
  }
  redirect(`/admin/leads/${id}`);
}

// Quantity edits from the Order details card on the Customer tab. Only touches qty (never price or
// vendor), and only on items that already came from a built quote — a lead with no quote yet has no
// per-item quantities to edit here, just the request list. Locked the same way the Quote tab is once
// the deposit is paid, so a paid customer's quote never changes under them.
export async function updateOrderQuantities(formData: FormData) {
  await requireAdmin();
  const id = text(formData.get("id"), 64);
  const lead = await getLead(id);
  if (!lead || lead.fee_status === "paid" || !lead.items?.length) redirect(`/admin/leads/${id}`);

  const changes: string[] = [];
  const lines = lead.items
    .map((l, i) => {
      const raw = Math.floor(Number(text(formData.get(`qty_${i}`), 20)));
      const qty = Number.isFinite(raw) && raw > 0 ? Math.min(10_000, raw) : l.qty;
      if (qty !== l.qty) changes.push(`${l.name}: qty ${l.qty} → ${qty}`);
      return { ...l, qty, line_total: cents(l.unit_price * qty) };
    });

  if (!changes.length) redirect(`/admin/leads/${id}`);

  const quote_subtotal = cents(lines.reduce((s, l) => s + l.line_total, 0));
  const quote_cost = cents(lines.reduce((s, l) => s + l.vendor_price * l.qty, 0));
  await updateLead(id, { items: lines, quote_subtotal, quote_cost }, [
    { type: "note", text: `Order quantities updated: ${changes.join(", ")}. Review the Quote tab before sending or resending the quote.` },
  ]);
  revalidatePath(`/admin/leads/${id}`);
  revalidatePath(`/admin/leads/${id}/quote`);
  redirect(`/admin/leads/${id}`);
}

// The vendor picker on the Vendor tab. Kept separate from saveLead so submitting just this one field
// never clears the follow-up date or lost reason those forms also carry.
export async function assignVendor(formData: FormData) {
  await requireAdmin();
  const id = text(formData.get("id"), 64);
  const lead = await getLead(id);
  if (!lead) return;
  const vendor = text(formData.get("assigned_vendor"), 64);
  if (vendor === (lead.assigned_vendor ?? "") || (vendor !== "" && !vendors.some((v) => v.id === vendor))) return;
  const name = vendors.find((v) => v.id === vendor)?.name;
  await updateLead(id, { assigned_vendor: vendor }, [{ type: "vendor", text: name ? `Assigned to ${name}` : "Vendor unassigned" }]);
  revalidatePath(`/admin/leads/${id}`);
  revalidatePath(`/admin/leads/${id}/vendor`);
}

// Edit or remove a timeline entry admin typed in by hand. Automatic records (status changes, sent
// emails, quote edits, payments) have no `manual` flag and can't be touched here.
export async function editActivityNote(formData: FormData) {
  await requireAdmin();
  const id = text(formData.get("id"), 64);
  const activityId = text(formData.get("activity_id"), 64);
  const newText = text(formData.get("text"), 2000);
  const lead = await getLead(id);
  if (!lead || !newText) return;
  const activity = (lead.activity ?? []).map((a) => (a.manual && a.id === activityId ? { ...a, text: newText } : a));
  await updateLead(id, { activity });
  revalidatePath(`/admin/leads/${id}`);
}

export async function deleteActivityNote(formData: FormData) {
  await requireAdmin();
  const id = text(formData.get("id"), 64);
  const activityId = text(formData.get("activity_id"), 64);
  const lead = await getLead(id);
  if (!lead) return;
  const activity = (lead.activity ?? []).filter((a) => !(a.manual && a.id === activityId));
  await updateLead(id, { activity });
  revalidatePath(`/admin/leads/${id}`);
}

// Archive / delete, right from the customer page, same rule as /admin/customers: a lead with a payment
// or booking on record can only be archived.
export async function archiveCustomer(formData: FormData) {
  await requireAdmin();
  await archiveLead(text(formData.get("id"), 64));
  revalidatePath("/admin/customers");
  revalidatePath(`/admin/leads/${text(formData.get("id"), 64)}`);
}

export async function unarchiveCustomer(formData: FormData) {
  await requireAdmin();
  await unarchiveLead(text(formData.get("id"), 64));
  revalidatePath("/admin/customers");
  revalidatePath(`/admin/leads/${text(formData.get("id"), 64)}`);
}

export async function deleteCustomer(formData: FormData) {
  await requireAdmin();
  const id = text(formData.get("id"), 64);
  const result = await deleteLead(id);
  revalidatePath("/admin/customers");
  if (!result.deleted) redirect(`/admin/leads/${id}?error=${encodeURIComponent(result.reason ?? "Couldn't delete that customer.")}`);
  redirect("/admin/customers");
}
