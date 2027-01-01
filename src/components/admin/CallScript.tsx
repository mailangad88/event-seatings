"use client";

import type { IntakeField, IntakeValue } from "@/lib/intake";

// Shared with EventDetailsForm.tsx (the public /event-details/<token> page customers fill in
// themselves) — kept after the admin call script was removed, since that's a separate feature.

export function FieldInput({ f, value, onChange }: { f: IntakeField; value: IntakeValue | undefined; onChange: (v: IntakeValue) => void }) {
  const name = `f_${f.id}`;
  const id = `q-${f.id}`;
  const str = typeof value === "string" ? value : "";
  if (f.type === "choices") {
    const picked = Array.isArray(value) ? value : [];
    return (
      <div className="flex flex-wrap gap-2" role="group" aria-labelledby={`${id}-label`}>
        {(f.options ?? []).map((o) => {
          const on = picked.includes(o);
          return (
            <label key={o} className={`${on ? "chip-active" : "chip"} cursor-pointer text-sm select-none has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-accent/40`}>
              <input
                type="checkbox"
                name={name}
                value={o}
                checked={on}
                onChange={() => onChange(on ? picked.filter((p) => p !== o) : [...picked, o])}
                className="sr-only"
              />
              {o}
            </label>
          );
        })}
      </div>
    );
  }
  if (f.type === "select") {
    return (
      <select id={id} name={name} value={str} onChange={(e) => onChange(e.target.value)} className="field">
        <option value="">Pick one</option>
        {(f.options ?? []).map((o) => (
          <option key={o} value={o}>{o}</option>
        ))}
        {/* Keep an older saved value that is no longer in the list. */}
        {str && !(f.options ?? []).includes(str) && <option value={str}>{str}</option>}
      </select>
    );
  }
  if (f.type === "textarea") {
    return <textarea id={id} name={name} rows={3} value={str} onChange={(e) => onChange(e.target.value)} placeholder={f.placeholder} className="field resize-y" />;
  }
  const list = f.suggest ? `${id}-list` : undefined;
  return (
    <>
      <input
        id={id}
        name={name}
        type={f.type === "number" ? "number" : f.type}
        inputMode={f.type === "number" ? "numeric" : f.type === "tel" ? "tel" : undefined}
        min={f.type === "number" ? 1 : undefined}
        value={str}
        onChange={(e) => onChange(e.target.value)}
        placeholder={f.placeholder}
        list={list}
        autoComplete="off"
        className="field"
      />
      {list && (
        <datalist id={list}>
          {f.suggest!.map((s) => (
            <option key={s} value={s} />
          ))}
        </datalist>
      )}
    </>
  );
}

