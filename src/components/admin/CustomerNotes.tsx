"use client";

import { useState } from "react";

// Free-text notes on a customer, editable right on the page (no "Edit customer" mode needed).
export function CustomerNotes({ leadId, notes, action }: { leadId: string; notes: string; action: (fd: FormData) => void | Promise<void> }) {
  const [value, setValue] = useState(notes);
  const [saved, setSaved] = useState(true);
  return (
    <form action={action} onSubmit={() => setSaved(true)} className="mt-2">
      <input type="hidden" name="id" value={leadId} />
      <label className="sr-only" htmlFor="admin_notes">Notes</label>
      <textarea
        id="admin_notes"
        name="admin_notes"
        rows={3}
        value={value}
        onChange={(e) => {
          setValue(e.target.value);
          setSaved(false);
        }}
        placeholder="Add a note…"
        className="field w-full resize-y"
      />
      {!saved && <button type="submit" className="btn-ghost btn-sm mt-2">Save notes</button>}
    </form>
  );
}
