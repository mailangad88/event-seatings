// Which integrations are configured, by env var presence only (never their values) — for the admin
// "Needs attention" banner (src/app/admin/layout.tsx). Deliberately leaves out CRON_SECRET: Angad paused
// the 4 daily email cron jobs on purpose (Nov 17) by leaving it unset, so this never nags about that. A
// separate, differently-gated set of checks already covers CRON_SECRET for monitoring: /api/health.
import "server-only";

const set = (...names: string[]) => names.every((n) => Boolean(process.env[n]?.trim()));

export type ConfigCheck = { key: string; label: string; ok: boolean; why: string };

export function configChecks(): ConfigCheck[] {
  return [
    { key: "supabase", label: "Database", ok: set("SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY"), why: "leads only save to the Blob backup, not the real database" },
    { key: "resend", label: "Customer & owner email", ok: set("RESEND_API_KEY", "NOTIFY_EMAIL"), why: "no follow-up, reminder or lead-alert emails can send" },
    { key: "notifyFrom", label: "Sender address", ok: set("NOTIFY_FROM"), why: "visitor-facing emails (quotes, confirmations) have no configured sender and won't send" },
    { key: "stripe", label: "Online payment", ok: set("STRIPE_SECRET_KEY"), why: "customers can't pay online; deposits must be recorded by hand" },
    { key: "stripeWebhook", label: "Payment webhook", ok: !set("STRIPE_SECRET_KEY") || set("STRIPE_WEBHOOK_SECRET"), why: "a payment can go through without the fee marking paid if the customer closes the tab" },
  ];
}
