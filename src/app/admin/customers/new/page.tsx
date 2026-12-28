import type { Metadata } from "next";
import Link from "@/components/Link";
import { AdminHeader } from "@/components/admin/AdminUi";
import { addCustomer } from "../actions";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Add customer", robots: { index: false } };

export default async function NewCustomerPage(props: PageProps<"/admin/customers/new">) {
  const sp = await props.searchParams;
  return (
    <div className="container-x max-w-xl py-10">
      <Link href="/admin/customers" className="text-sm text-accent">← Customers</Link>
      <div className="mt-3">
        <AdminHeader
          group="Customers"
          title="Add customer"
          intro="For someone who called, texted, or was referred, instead of using the website form. This only saves the record — it never emails them."
        />
      </div>
      {sp.error === "contact" && (
        <p role="alert" className="mt-6 rounded-xl bg-rose-soft px-4 py-3 text-sm text-rose">
          Add a name and at least a phone number or email so we can find them again.
        </p>
      )}
      <form action={addCustomer} className="card mt-6 space-y-4 p-6">
        <div>
          <label htmlFor="name" className="text-sm font-medium">Name</label>
          <input id="name" name="name" required className="field mt-1 w-full" />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="phone" className="text-sm font-medium">Phone</label>
            <input id="phone" name="phone" type="tel" className="field mt-1 w-full" />
          </div>
          <div>
            <label htmlFor="email" className="text-sm font-medium">Email</label>
            <input id="email" name="email" type="email" className="field mt-1 w-full" />
          </div>
        </div>
        <p className="text-xs text-muted">A phone number or email, at least one.</p>
        <div>
          <label htmlFor="event_date" className="text-sm font-medium">Event date</label>
          <input id="event_date" name="event_date" type="date" className="field mt-1 w-full sm:w-auto" />
        </div>
        <div>
          <label htmlFor="notes" className="text-sm font-medium">Notes</label>
          <textarea id="notes" name="notes" rows={3} className="field mt-1 w-full" />
        </div>
        <button type="submit" className="btn-primary">Add customer</button>
      </form>
    </div>
  );
}
