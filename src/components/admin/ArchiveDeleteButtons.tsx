"use client";

type Action = (fd: FormData) => void | Promise<void>;

export function ArchiveDeleteButtons({
  leadId,
  archived,
  hasMoney,
  archiveAction,
  unarchiveAction,
  deleteAction,
}: {
  leadId: string;
  archived: boolean;
  hasMoney: boolean;
  archiveAction: Action;
  unarchiveAction: Action;
  deleteAction: Action;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {archived ? (
        <form action={unarchiveAction}>
          <input type="hidden" name="id" value={leadId} />
          <button type="submit" className="btn-ghost btn-sm">Unarchive</button>
        </form>
      ) : (
        <form action={archiveAction}>
          <input type="hidden" name="id" value={leadId} />
          <button type="submit" className="btn-ghost btn-sm">Archive</button>
        </form>
      )}
      {hasMoney ? (
        <span className="btn-ghost btn-sm pointer-events-none opacity-40" title="Has a payment or booking on record — archive instead">
          Delete
        </span>
      ) : (
        <form
          action={deleteAction}
          onSubmit={(e) => {
            if (!confirm("Delete this customer for good? This can't be undone.")) e.preventDefault();
          }}
        >
          <input type="hidden" name="id" value={leadId} />
          <button type="submit" className="btn-ghost btn-sm text-rose">Delete</button>
        </form>
      )}
    </div>
  );
}
