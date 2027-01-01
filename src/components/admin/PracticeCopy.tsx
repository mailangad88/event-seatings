"use client";

import { useActionState } from "react";
import { practiceCopy } from "@/app/admin/settings/practice-copy/actions";
import type { PracticeResult } from "@/lib/practice-copy";

export function PracticeCopy() {
  const [result, run, pending] = useActionState<PracticeResult | null>(practiceCopy, null);
  return (
    <div className="text-sm">
      <form action={run}>
        <button className="btn-primary btn-sm" disabled={pending}>{pending ? "Copying, about a minute…" : "Run practice copy"}</button>
      </form>
      <div aria-live="polite">{result && <p className="mt-4 font-medium">{result.message}</p>}</div>
      {result?.checks && (
        <table className="mt-4 w-full text-left">
          <thead className="text-xs text-muted">
            <tr><th className="py-2 pr-3">What</th><th className="py-2 pr-3">Saved today</th><th className="py-2 pr-3">In Neon</th><th className="py-2">Match</th></tr>
          </thead>
          <tbody className="divide-y divide-line">
            {result.checks.map((c) => (
              <tr key={c.name}>
                <td className="py-2 pr-3">{c.name}</td>
                <td className="py-2 pr-3">{c.expected}</td>
                <td className="py-2 pr-3">{c.copied}</td>
                <td className="py-2">{c.match ? "Yes" : "No"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {!!result?.problems?.length && (
        <>
          <p className="mt-6 font-medium">Worth a look ({result.problems.length})</p>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            {result.problems.map((p, i) => (
              <li key={i}>
                {p.leadId && <><a href={`/admin/leads/${p.leadId}`} className="text-accent">Open customer</a>: </>}
                {p.problem}
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
