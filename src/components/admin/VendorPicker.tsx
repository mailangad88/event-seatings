"use client";

import { AutoSubmitSelect } from "./AutoSubmitSelect";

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
  return (
    <div className="max-w-sm">
      <label className="label" htmlFor="assigned_vendor">Assigned to</label>
      <AutoSubmitSelect
        id="assigned_vendor"
        name="assigned_vendor"
        hidden={{ id: leadId }}
        defaultValue={assignedVendor}
        options={[{ value: "", label: "Not assigned" }, ...vendorOptions.map((v) => ({ value: v.id, label: v.name }))]}
        action={action}
        className="field"
        ariaLabel="Assigned to"
      />
    </div>
  );
}
