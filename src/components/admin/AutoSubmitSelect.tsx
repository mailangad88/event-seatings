"use client";

import { useState, useTransition } from "react";

// A <select> that saves itself on change, same shape as a one-field auto-submit form, but calls the
// Server Action directly (startTransition) instead of binding it to <form action>, so a failure can be
// caught and shown instead of silently doing nothing. Matters most right after a new deploy: Next.js
// rotates each Server Action's id on every deployment, so a tab left open from before a deploy can submit
// a reference the new build doesn't recognize ("Failed to find Server Action") — this surfaces that as a
// clear "couldn't save, reload" message instead of a dropdown that looks like it did nothing.
export function AutoSubmitSelect({
  id,
  name,
  hidden,
  defaultValue,
  options,
  action,
  className,
  ariaLabel,
}: {
  id?: string;
  name: string;
  hidden: Record<string, string>;
  defaultValue: string;
  options: { value: string; label: string }[];
  action: (fd: FormData) => void | Promise<void>;
  className?: string;
  ariaLabel?: string;
}) {
  const [pending, startTransition] = useTransition();
  const [failed, setFailed] = useState(false);

  return (
    <div>
      <select
        id={id}
        name={name}
        defaultValue={defaultValue}
        aria-label={ariaLabel}
        disabled={pending}
        className={className}
        onChange={(e) => {
          const value = e.target.value;
          setFailed(false);
          startTransition(async () => {
            try {
              const fd = new FormData();
              for (const [k, v] of Object.entries(hidden)) fd.set(k, v);
              fd.set(name, value);
              await action(fd);
            } catch {
              setFailed(true);
            }
          });
        }}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>{o.label}</option>
        ))}
      </select>
      {failed && (
        <p className="mt-1 text-xs text-rose">
          Couldn&apos;t save that.{" "}
          <button type="button" className="underline" onClick={() => window.location.reload()}>Reload the page and try again</button>
        </p>
      )}
    </div>
  );
}
