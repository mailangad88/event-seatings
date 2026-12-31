"use client";

import { useRef } from "react";

export function VendorPicker({
  leadId,
  assignedVendor,
  vendorOptions,
  action,
}: {
  leadId: string;
  assignedVendor: string;
  vendorOptions: { id: string; name: string }[];
  action: (fd: FormData) => void | Promise<void>;
}) {
  const formRef = useRef<HTMLFormElement>(null);
  return (
    <form ref={formRef} action={action} className="max-w-sm">
      <input type="hidden" name="id" value={leadId} />
      <label className="label" htmlFor="assigned_vendor">Assigned to</label>
      <select
        id="assigned_vendor"
        name="assigned_vendor"
        defaultValue={assignedVendor}
        className="field"
        onChange={() => formRef.current?.requestSubmit()}
      >
        <option value="">Not assigned</option>
        {vendorOptions.map((v) => (
          <option key={v.id} value={v.id}>{v.name}</option>
        ))}
      </select>
    </form>
  );
}
