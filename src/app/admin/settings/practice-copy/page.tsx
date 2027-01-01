import type { Metadata } from "next";
import { AdminHeader, Panel } from "@/components/admin/AdminUi";
import { PracticeCopy } from "@/components/admin/PracticeCopy";
import { practiceStatus } from "@/lib/practice-copy";

export const dynamic = "force-dynamic";
export const maxDuration = 60;
export const metadata: Metadata = { title: "Practice copy", robots: { index: false } };

export default function PracticeCopyPage() {
  const blocked = practiceStatus();
  return (
    <div className="container-x py-10">
      <AdminHeader
        group="Settings"
        title="Practice copy to Neon"
        intro="Copies your customers, products and vendors to the practice branch, then compares the numbers. The real database and your saved customers aren't changed."
      />
      <div className="mt-8 max-w-3xl">
        <Panel title="Run the practice copy">{blocked ? <p className="text-sm text-muted">{blocked}</p> : <PracticeCopy />}</Panel>
      </div>
    </div>
  );
}
