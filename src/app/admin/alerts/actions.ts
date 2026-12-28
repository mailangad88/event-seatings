"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { checkAdmin } from "@/lib/admin-auth";
import { dismissAlert } from "@/lib/admin-alert-dismissals";

async function requireAdmin() {
  if (checkAdmin((await headers()).get("authorization")) !== "ok") throw new Error("Unauthorized");
}

// Clears one notification for good, for when Angad has already dealt with it himself (sent an
// email, made the call) and the site has no way to see that. The alert itself is never stored —
// this just remembers that this id should stop showing, until the underlying reason changes and
// a new one fires. See lib/admin-alert-dismissals.ts.
export async function dismissAlertAction(id: string) {
  await requireAdmin();
  if (typeof id !== "string" || !id) throw new Error("Missing alert id");
  await dismissAlert(id);
  revalidatePath("/admin/alerts");
  revalidatePath("/admin");
}
