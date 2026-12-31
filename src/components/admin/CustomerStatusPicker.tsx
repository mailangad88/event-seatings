"use client";

import { customerStatuses } from "@/lib/admin-view";
import { AutoSubmitSelect } from "./AutoSubmitSelect";

// Auto-submits on change, same pattern as the status picker on /admin/customers.
export function CustomerStatusPicker({ leadId, status, action }: { leadId: string; status: string; action: (fd: FormData) => void | Promise<void> }) {
  return (
    <AutoSubmitSelect
      name="status"
      hidden={{ id: leadId }}
      defaultValue={status}
      options={customerStatuses.map((s) => ({ value: s.id, label: s.label }))}
      action={action}
      className="field min-h-9 py-1"
      ariaLabel="Status"
    />
  );
}
