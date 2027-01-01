"use server";

import { headers } from "next/headers";
import { checkAdmin } from "@/lib/admin-auth";
import { runPracticeCopy, type PracticeResult } from "@/lib/practice-copy";

export async function practiceCopy(): Promise<PracticeResult> {
  if (checkAdmin((await headers()).get("authorization")) !== "ok") throw new Error("Unauthorized");
  try {
    return await runPracticeCopy();
  } catch (e) {
    // Only the error code: a database message can repeat a customer's details or the address it connected to.
    const code = (e as { code?: unknown })?.code;
    console.error("practice copy failed", typeof code === "string" ? code : (e as Error)?.name);
    return { ok: false, message: `The copy stopped and nothing was saved${typeof code === "string" ? ` (code ${code})` : ""}. Send this message to Claude.` };
  }
}
