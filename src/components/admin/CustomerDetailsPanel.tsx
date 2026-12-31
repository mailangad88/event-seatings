"use client";

import { useState } from "react";

export type CustomerDetails = {
  id: string;
  name: string;
  phone: string;
  email: string;
  createdAt: string; // YYYY-MM-DD
  eventDate: string; // YYYY-MM-DD
  city: string;
  venue: string;
  guestCount: string;
  followUpAt: string; // YYYY-MM-DD
};

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  if (children === undefined || children === null || children === "") return null;
  return (
    <div className="grid grid-cols-[9rem_1fr] gap-3 py-1.5">
      <dt className="text-muted">{label}</dt>
      <dd className="min-w-0 [overflow-wrap:anywhere]">{children}</dd>
    </div>
  );
}

// Name, contact info, event basics and the next follow-up date — shown read-only, with one "Edit
// customer" button that turns the same fields into inputs. Item quantities and pricing live on the
// Quote tab instead, since that's the one place that recomputes totals and respects the deposit lock.
export function CustomerDetailsPanel({ details, action }: { details: CustomerDetails; action: (fd: FormData) => void | Promise<void> }) {
  const [editing, setEditing] = useState(false);
  const d = details;

  if (!editing) {
    return (
      <div>
        <dl className="text-sm">
          <Row label="Name">{d.name || "Unknown"}</Row>
          <Row label="Phone">{d.phone || "Not given"}</Row>
          <Row label="Email">{d.email || "Not given"}</Row>
          <Row label="Date requested">{d.createdAt}</Row>
          <Row label="Event date">{d.eventDate || "Not set"}</Row>
          <Row label="Location">{[d.venue, d.city].filter(Boolean).join(", ") || "Not set"}</Row>
          <Row label="Guests">{d.guestCount || "Not set"}</Row>
          <Row label="Next follow-up">{d.followUpAt || "Not set"}</Row>
        </dl>
        <button type="button" onClick={() => setEditing(true)} className="btn-ghost btn-sm mt-3">Edit customer</button>
      </div>
    );
  }

  return (
    <form action={action} onSubmit={() => setEditing(false)} className="grid gap-3 sm:grid-cols-2">
      <input type="hidden" name="id" value={d.id} />
      <div>
        <label className="label" htmlFor="name">Name</label>
        <input id="name" name="name" defaultValue={d.name} className="field" />
      </div>
      <div>
        <label className="label" htmlFor="phone">Phone</label>
        <input id="phone" name="phone" defaultValue={d.phone} className="field" />
      </div>
      <div>
        <label className="label" htmlFor="email">Email</label>
        <input id="email" name="email" type="email" defaultValue={d.email} className="field" />
      </div>
      <div>
        <label className="label" htmlFor="created_at">Date requested</label>
        <input id="created_at" name="created_at" type="date" defaultValue={d.createdAt} className="field" />
      </div>
      <div>
        <label className="label" htmlFor="event_date">Event date</label>
        <input id="event_date" name="event_date" type="date" defaultValue={d.eventDate} className="field" />
      </div>
      <div>
        <label className="label" htmlFor="guest_count">Guests</label>
        <input id="guest_count" name="guest_count" type="number" min={0} defaultValue={d.guestCount} className="field" />
      </div>
      <div>
        <label className="label" htmlFor="venue">Venue</label>
        <input id="venue" name="venue" defaultValue={d.venue} className="field" />
      </div>
      <div>
        <label className="label" htmlFor="city">City</label>
        <input id="city" name="city" defaultValue={d.city} className="field" />
      </div>
      <div>
        <label className="label" htmlFor="follow_up_at">Next follow-up</label>
        <input id="follow_up_at" name="follow_up_at" type="date" defaultValue={d.followUpAt} className="field" />
      </div>
      <div className="flex items-end gap-2 sm:col-span-2">
        <button type="submit" className="btn-primary btn-sm">Save</button>
        <button type="button" onClick={() => setEditing(false)} className="btn-ghost btn-sm">Cancel</button>
      </div>
    </form>
  );
}
