"use client";

import { useRef, useState } from "react";
import Link from "@/components/Link";

export type StatusOption = { id: string; label: string };

export type CustomerRow = {
  id: string;
  name: string;
  email: string;
  phone?: string;
  eventLine: string;
  amount: string;
  status: string;
  notes: string;
  archived: boolean;
  hasMoney: boolean;
  scriptHref: string;
};

type Actions = {
  setStatus: (fd: FormData) => void | Promise<void>;
  saveNotes: (fd: FormData) => void | Promise<void>;
  archiveOne: (fd: FormData) => void | Promise<void>;
  unarchiveOne: (fd: FormData) => void | Promise<void>;
  deleteOne: (fd: FormData) => void | Promise<void>;
  bulkArchive: (fd: FormData) => void | Promise<void>;
  bulkDelete: (fd: FormData) => void | Promise<void>;
};

function StatusSelect({ id, status, statuses, action }: { id: string; status: string; statuses: readonly StatusOption[]; action: Actions["setStatus"] }) {
  const formRef = useRef<HTMLFormElement>(null);
  return (
    <form ref={formRef} action={action}>
      <input type="hidden" name="id" value={id} />
      <select
        name="status"
        defaultValue={status}
        className="field min-h-8 py-1 text-sm"
        onChange={() => formRef.current?.requestSubmit()}
      >
        {statuses.map((s) => (
          <option key={s.id} value={s.id}>{s.label}</option>
        ))}
      </select>
    </form>
  );
}

function NotesField({ id, notes, action }: { id: string; notes: string; action: Actions["saveNotes"] }) {
  const [value, setValue] = useState(notes);
  const [saved, setSaved] = useState(true);
  return (
    <form
      action={action}
      onSubmit={() => setSaved(true)}
      className="flex items-start gap-2"
    >
      <input type="hidden" name="id" value={id} />
      <input
        name="admin_notes"
        value={value}
        onChange={(e) => {
          setValue(e.target.value);
          setSaved(false);
        }}
        placeholder="Add a note…"
        className="field min-h-8 py-1 text-sm"
      />
      {!saved && <button type="submit" className="btn-ghost btn-sm shrink-0">Save</button>}
    </form>
  );
}

function DeleteButton({ id, hasMoney, action }: { id: string; hasMoney: boolean; action: Actions["deleteOne"] }) {
  if (hasMoney) {
    return (
      <span className="btn-ghost btn-sm pointer-events-none opacity-40" title="Has a payment or booking on record — archive instead">
        Delete
      </span>
    );
  }
  return (
    <form
      action={action}
      onSubmit={(e) => {
        if (!confirm("Delete this customer for good? This can't be undone.")) e.preventDefault();
      }}
    >
      <input type="hidden" name="id" value={id} />
      <button type="submit" className="btn-ghost btn-sm text-rose">Delete</button>
    </form>
  );
}

export function CustomersTable({ rows, statuses, actions }: { rows: CustomerRow[]; statuses: readonly StatusOption[]; actions: Actions }) {
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const anySelected = selected.size > 0;
  const idsCsv = [...selected].join(",");

  const toggle = (id: string) =>
    setSelected((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  return (
    <div>
      {anySelected && (
        <div className="mb-3 flex flex-wrap items-center gap-2 rounded-lg bg-amber-soft px-3 py-2 text-sm">
          <span>{selected.size} selected</span>
          <form
            action={actions.bulkArchive}
            onSubmit={() => setTimeout(() => setSelected(new Set()), 0)}
          >
            <input type="hidden" name="ids" value={idsCsv} />
            <button type="submit" className="btn-ghost btn-sm">Archive selected</button>
          </form>
          <form
            action={actions.bulkDelete}
            onSubmit={(e) => {
              if (!confirm(`Delete ${selected.size} selected customers for good? This can't be undone (any with a payment or booking on record get archived instead).`)) {
                e.preventDefault();
                return;
              }
              setTimeout(() => setSelected(new Set()), 0);
            }}
          >
            <input type="hidden" name="ids" value={idsCsv} />
            <button type="submit" className="btn-ghost btn-sm text-rose">Delete selected</button>
          </form>
        </div>
      )}

      <div className="overflow-x-auto">
        <table className="w-full text-sm" style={{ minWidth: 980 }}>
          <thead className="text-left text-muted">
            <tr className="border-b border-line">
              <th className="w-8 py-2" />
              <th className="py-2 pr-4 font-medium">Name</th>
              <th className="py-2 pr-4 font-medium">Event</th>
              <th className="py-2 pr-4 text-right font-medium">Quote</th>
              <th className="py-2 pr-4 font-medium">Status</th>
              <th className="py-2 pr-4 font-medium">Notes</th>
              <th className="py-2 pr-4 font-medium">Contact</th>
              <th className="py-2 font-medium" />
            </tr>
          </thead>
          <tbody className="[&>tr]:border-b [&>tr]:border-line [&>tr:last-child]:border-0 [&_td]:py-2.5 [&_td]:pr-4 [&_td]:align-top">
            {rows.map((r) => (
              <tr key={r.id} className={r.archived ? "opacity-60" : ""}>
                <td>
                  <input type="checkbox" checked={selected.has(r.id)} onChange={() => toggle(r.id)} aria-label={`Select ${r.name}`} />
                </td>
                <td>
                  <Link href={`/admin/leads/${r.id}`} className="font-medium text-accent">{r.name}</Link>
                  {r.archived && <div className="text-xs text-muted">Archived</div>}
                </td>
                <td className="whitespace-nowrap">{r.eventLine}</td>
                <td className="text-right tabular-nums whitespace-nowrap">{r.amount}</td>
                <td><StatusSelect id={r.id} status={r.status} statuses={statuses} action={actions.setStatus} /></td>
                <td className="min-w-[180px]"><NotesField id={r.id} notes={r.notes} action={actions.saveNotes} /></td>
                <td className="whitespace-nowrap">
                  <div className="flex flex-wrap gap-1.5">
                    {r.phone && <a href={`tel:${r.phone}`} className="btn-ghost btn-sm">Call</a>}
                    {r.phone && <a href={`sms:${r.phone}`} className="btn-ghost btn-sm">Text</a>}
                    <Link href={r.scriptHref} className="btn-ghost btn-sm">Email</Link>
                  </div>
                </td>
                <td className="text-right whitespace-nowrap">
                  <div className="flex justify-end gap-1.5">
                    {r.archived ? (
                      <form action={actions.unarchiveOne}>
                        <input type="hidden" name="id" value={r.id} />
                        <button type="submit" className="btn-ghost btn-sm">Unarchive</button>
                      </form>
                    ) : (
                      <form action={actions.archiveOne}>
                        <input type="hidden" name="id" value={r.id} />
                        <button type="submit" className="btn-ghost btn-sm">Archive</button>
                      </form>
                    )}
                    <DeleteButton id={r.id} hasMoney={r.hasMoney} action={actions.deleteOne} />
                  </div>
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={8} className="py-8 text-center text-muted">No one matches.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
