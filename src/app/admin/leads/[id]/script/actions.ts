"use server";

import { createHash } from "crypto";
import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { addDays, chicagoDay } from "@/lib/admin-view";
import { checkAdmin } from "@/lib/admin-auth";
import { changedAnswers, intakeText, parseIntakeForm, prefillIntake, splitAnswers, type Intake } from "@/lib/intake";
import { log as logLine } from "@/lib/log";
import { sendEmail } from "@/lib/notify";
import { getLead, statusLabel, updateLead, type LeadActivity, type LeadPatch } from "@/lib/store";

// Server Actions can be POSTed to from any URL, so each one checks the admin password itself.
async function requireAdmin() {
  if (checkAdmin((await headers()).get("authorization")) !== "ok") throw new Error("Unauthorized");
}

const text = (v: FormDataEntryValue | null, max = 120) => (typeof v === "string" ? v.trim().slice(0, max) : "");

function revalidateLead(id: string) {
  for (const p of ["/admin/pipeline", "/admin/leads", "/admin/customers", "/admin", "/admin/week", `/admin/leads/${id}`, `/admin/leads/${id}/script`]) revalidatePath(p);
}

// True when Supabase refused the write because supabase/schema.sql hasn't been re-run (no leads.intake yet).
const missingColumn = (e: unknown) => {
  const err = e as { code?: string; message?: string } | null;
  return !!err && (err.code === "PGRST204" || err.code === "42703" || /column/i.test(err.message ?? ""));
};

// Saves the call script on an existing lead. Answers with their own column (name, date, guests, town...) update
// that column; the rest go in leads.intake. The timeline gets a note listing what was added or changed.
export async function saveCallScript(formData: FormData) {
  await requireAdmin();
  const id = text(formData.get("id"), 64);
  const lead = await getLead(id);
  if (!lead || lead.kind === "partner") throw new Error("Lead not found");

  const before = prefillIntake(lead);
  const answers = parseIntakeForm(formData);
  const { core, extra } = splitAnswers(answers);
  const changed = changedAnswers(before, answers);

  const patch: LeadPatch = {};
  for (const [k, v] of Object.entries(core) as [keyof typeof core, string | number][]) {
    const prev = lead[k] ?? "";
    // Email can't be blank in the database, so an emptied email box keeps the one we have.
    if (k === "email" && !v) continue;
    if (String(prev).slice(0, k === "event_date" || k === "follow_up_at" ? 10 : undefined) !== String(v)) {
      (patch as Record<string, unknown>)[k] = v;
    }
  }
  const intake: Intake = { answers: extra, saved_at: new Date().toISOString(), calls: (lead.intake?.calls ?? 0) + 1 };
  patch.intake = intake;

  const log: Omit<LeadActivity, "at">[] = [];
  const summary = intakeText(answers, changed);
  log.push({ type: "call", text: summary ? `Call script saved. New or changed:\n${summary}` : "Call script saved. Nothing new." });
  if (patch.follow_up_at !== undefined) log.push({ type: "follow_up", text: patch.follow_up_at ? `Follow-up set for ${patch.follow_up_at}` : "Follow-up cleared" });
  if ((lead.status ?? "new") === "new") {
    patch.status = "contacted";
    log.push({ type: "status", text: `Stage: ${statusLabel(lead.status)} → ${statusLabel("contacted")}` });
  }

  try {
    await updateLead(id, patch, log);
  } catch (e) {
    if (!missingColumn(e)) throw e;
    // Database without the intake column: keep every answer on the timeline instead, so nothing is lost.
    logLine.warn("call_script_no_intake_column", { leadId: id, fix: "re-run supabase/schema.sql" });
    delete patch.intake;
    await updateLead(id, patch, [...log, { type: "note", text: `Call script answers (saved here until the database is updated):\n${intakeText(extra)}` }]);
  }
  revalidateLead(id);
  redirect(`/admin/leads/${id}/script?saved=1`);
}

// Sends the "a few quick questions" email from the call script and logs it on the timeline.
export async function sendDetailsEmail(formData: FormData) {
  await requireAdmin();
  const id = text(formData.get("id"), 64);
  const subject = text(formData.get("subject"), 200);
  const body = typeof formData.get("body") === "string" ? String(formData.get("body")).trim().slice(0, 6000) : "";
  const lead = await getLead(id);
  if (!lead || !lead.email || !subject || !body) redirect(`/admin/leads/${id}/script?sent=no#ask`);
  const ok = await sendEmail({ to: lead.email, subject, text: body, idempotencyKey: `details-ask/${id}/${createHash("sha256").update(subject + body).digest("hex").slice(0, 16)}` });
  if (!ok) redirect(`/admin/leads/${id}/script?sent=no#ask`);
  const patch: LeadPatch = {};
  const log: Omit<LeadActivity, "at">[] = [{ type: "email", text: `Sent "${subject}":\n${body}` }];
  if ((lead.status ?? "new") === "new") {
    patch.status = "contacted";
    log.push({ type: "status", text: `Stage: ${statusLabel(lead.status)} → ${statusLabel("contacted")}` });
  }
  if (!lead.follow_up_at) {
    patch.follow_up_at = addDays(chicagoDay(), 2);
    log.push({ type: "follow_up", text: `Follow-up set for ${patch.follow_up_at}` });
  }
  await updateLead(id, patch, log);
  revalidateLead(id);
  redirect(`/admin/leads/${id}/script?sent=1`);
}
