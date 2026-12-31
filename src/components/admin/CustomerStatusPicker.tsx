"use client";

import { useRef } from "react";
import { customerStatuses } from "@/lib/admin-view";

// Auto-submits on change, same pattern as the status picker on /admin/customers.
export function CustomerStatusPicker({ leadId, status, action }: { leadId: string; status: string; action: (fd: FormData) => void | Promise<void> }) {
  const formRef = useRef<HTMLFormElement>(null);
  return (
    <form ref={formRef} action={action}>
      <input type="hidden" name="id" value={leadId} />
      <select name="status" defaultValue={status} className="field min-h-9 py-1" onChange={() => formRef.current?.requestSubmit()}>
        {customerStatuses.map((s) => (
          <option key={s.id} value={s.id}>{s.label}</option>
        ))}
      </select>
    </form>
  );
}
