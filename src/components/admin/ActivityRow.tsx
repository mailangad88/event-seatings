"use client";

import { useState } from "react";
import { ActivityEntryBody } from "./ActivityEntry";
import type { LeadActivity } from "@/lib/store";

// One timeline row. Entries admin typed in by hand (manual: true) get Edit/Delete; automatic records
// (status changes, sent emails, quote edits, payments) are a permanent history and stay as they are.
export function ActivityRow({
  entry,
  leadId,
  onEdit,
  onDelete,
}: {
  entry: LeadActivity;
  leadId: string;
  onEdit: (fd: FormData) => void | Promise<void>;
  onDelete: (fd: FormData) => void | Promise<void>;
}) {
  const [editing, setEditing] = useState(false);

  if (entry.manual && entry.id && editing) {
    return (
      <form
        action={onEdit}
        onSubmit={() => setEditing(false)}
        className="flex items-start gap-2"
      >
        <input type="hidden" name="id" value={leadId} />
        <input type="hidden" name="activity_id" value={entry.id} />
        <textarea name="text" defaultValue={entry.text} rows={2} className="field flex-1 resize-y text-sm" />
        <div className="flex shrink-0 flex-col gap-1">
          <button type="submit" className="btn-ghost btn-sm">Save</button>
          <button type="button" onClick={() => setEditing(false)} className="btn-ghost btn-sm">Cancel</button>
        </div>
      </form>
    );
  }

  return (
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0 flex-1">
        <ActivityEntryBody entry={entry} />
      </div>
      {entry.manual && entry.id && (
        <div className="flex shrink-0 gap-1">
          <button type="button" onClick={() => setEditing(true)} className="btn-ghost btn-sm">Edit</button>
          <form
            action={onDelete}
            onSubmit={(e) => {
              if (!confirm("Delete this note?")) e.preventDefault();
            }}
          >
            <input type="hidden" name="id" value={leadId} />
            <input type="hidden" name="activity_id" value={entry.id} />
            <button type="submit" className="btn-ghost btn-sm text-rose">Delete</button>
          </form>
        </div>
      )}
    </div>
  );
}
