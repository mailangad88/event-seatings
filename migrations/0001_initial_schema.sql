-- Beyond Chiavari — Neon Postgres schema, full build (all 16 tables), one pass.
-- Design doc: https://claude.ai/artifact/GNrLcShFbn3dfZM1SKCMW5
-- NOT YET RUN ANYWHERE. Review before applying to a real Neon database.
-- Safe to re-run: every statement is create-if-not-exists / idempotent.

-- ============================================================
-- Lookup: tax types (fix #1 — no FK from taxable_charge_categories
-- to tax_rates.tax_type, since tax_rates.tax_type isn't unique
-- across jurisdictions/dates; use this small lookup instead)
-- ============================================================
create table if not exists tax_types (
  tax_type text primary key
);
insert into tax_types (tax_type) values
  ('sales_tax'), ('lease_tax'), ('other')
on conflict do nothing;

-- ============================================================
-- Customers & Orders
-- ============================================================
create table if not exists customers (
  customer_id uuid primary key default gen_random_uuid(),
  full_name text not null,
  email text,
  phone text,
  customer_type text, -- diy_host / corporate / other
  email_marketing_opt_in boolean not null default false,
  sms_opt_in boolean not null default false,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists orders (
  order_id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references customers (customer_id),
  status text not null default 'new_request'
    check (status in (
      'new_request','contacted','checking_vendors','quote_sent',
      'follow_up','booked','completed','lost','cancelled'
    )),
  event_date date,
  occasion text,
  guest_count int,
  venue_name text,
  venue_address text,
  venue_city text,
  venue_zip text,
  service_area_tag text,
  customer_message text,
  promo_code text,
  discount_amount numeric(10,2), -- fix #7: reduces customer total only, never vendor_invoices.amount_owed
  terms_accepted_at timestamptz,
  terms_version text,
  quoted_at timestamptz, -- fix #7
  quote_expires_at timestamptz, -- fix #7
  internal_notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists orders_status_idx on orders (status);
create index if not exists orders_event_date_idx on orders (event_date);

-- ============================================================
-- Catalog: Products (products AND services, item_type distinguishes them)
-- ============================================================
create table if not exists products (
  product_id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  category text,
  description text,
  specs jsonb,
  images jsonb,
  status text not null default 'hidden' check (status in ('active','hidden')),
  item_type text not null default 'product' check (item_type in ('product','service')),
  image_type text,
  visual_risk text check (visual_risk in ('low','medium','high')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ============================================================
-- Vendors + sub-tables
-- ============================================================
create table if not exists vendors (
  vendor_id uuid primary key default gen_random_uuid(),
  name text not null,
  address text,
  relationship_status text not null default 'talking'
    check (relationship_status in ('talking','active','paused','blocked')),
  service_area text,
  terms_type text check (terms_type in ('markup','commission')),
  terms_rate numeric(6,4), -- e.g. 0.20 for 20%
  terms_effective_at date,
  terms_confirmed boolean not null default false,
  hidden_from_site boolean not null default true,
  delivery_fee_default numeric(10,2),
  setup_fee_type text check (setup_fee_type in ('flat','per_item', null)),
  setup_fee_amount numeric(10,2),
  teardown_fee_type text check (teardown_fee_type in ('flat','per_item', null)),
  teardown_fee_amount numeric(10,2),
  damage_waiver_pct numeric(5,4),
  order_minimum numeric(10,2), -- vendor's own minimum, unaffected by the sitewide-minimum decision
  coi_required boolean not null default true, -- fix #6
  coi_on_file boolean not null default false,
  coi_expires_at date,
  coi_coverage_amount numeric(12,2),
  agreement_signed_at timestamptz,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists vendor_contacts (
  vendor_contact_id uuid primary key default gen_random_uuid(),
  vendor_id uuid not null references vendors (vendor_id) on delete cascade,
  name text not null,
  title text,
  email text,
  phone text,
  is_primary boolean not null default false,
  notes text,
  created_at timestamptz not null default now()
);
-- fix #7: only one primary contact per vendor
create unique index if not exists vendor_contacts_one_primary_idx
  on vendor_contacts (vendor_id) where is_primary;

create table if not exists vendor_documents (
  vendor_document_id uuid primary key default gen_random_uuid(),
  vendor_id uuid not null references vendors (vendor_id) on delete cascade,
  doc_type text not null check (doc_type in ('signed_terms','insurance_coi','other')),
  file_url text not null,
  is_current boolean not null default true,
  uploaded_at timestamptz not null default now(),
  notes text
);
-- fix #7: only one current document per (vendor_id, doc_type)
create unique index if not exists vendor_documents_one_current_idx
  on vendor_documents (vendor_id, doc_type) where is_current;

create table if not exists vendor_performance_notes (
  performance_note_id uuid primary key default gen_random_uuid(),
  vendor_id uuid not null references vendors (vendor_id) on delete cascade,
  order_id uuid references orders (order_id),
  category text not null check (category in ('response_time','punctuality','cleanliness','other')),
  rating int not null check (rating between 1 and 5),
  note text,
  recorded_at timestamptz not null default now()
);

-- fix #7: reliability_score is a computed rollup, never a stored column
create or replace view vendor_reliability_scores as
select vendor_id, round(avg(rating)::numeric, 2) as reliability_score, count(*) as rating_count
from vendor_performance_notes
group by vendor_id;

create table if not exists vendor_area_rules (
  vendor_area_rule_id uuid primary key default gen_random_uuid(),
  vendor_id uuid not null references vendors (vendor_id) on delete cascade,
  area text not null,
  minimum_amount numeric(10,2), -- falls back to vendors.order_minimum when null
  delivery_fee_amount numeric(10,2) -- falls back to vendors.delivery_fee_default when null
);

create table if not exists vendor_offers (
  offer_id uuid primary key default gen_random_uuid(),
  product_id uuid not null references products (product_id),
  vendor_id uuid not null references vendors (vendor_id),
  offer_label text not null default 'standard', -- fix #5: multiple tiers/packages per vendor+product
  vendor_listed_price numeric(10,2),
  our_cost numeric(10,2),
  customer_price numeric(10,2),
  customer_price_override numeric(10,2),
  pricing_unit text not null default 'per_item'
    check (pricing_unit in ('per_item','per_hour','per_event','per_package')),
  package_includes text,
  setup_fee_type text check (setup_fee_type in ('flat','per_item', null)),
  setup_fee_amount numeric(10,2),
  teardown_fee_type text check (teardown_fee_type in ('flat','per_item', null)),
  teardown_fee_amount numeric(10,2),
  vendor_sku text,
  vendor_item_name text,
  pack_size int, -- products only, informational; leave null for services
  max_qty_inventory int, -- products only; leave null for services
  max_concurrent_bookings int not null default 1, -- fix #5: services, future multi-crew vendors
  vendor_photo_urls jsonb,
  priority text check (priority in ('primary','backup')),
  active boolean not null default true,
  last_verified_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (product_id, vendor_id, offer_label) -- fix #5
);

-- ============================================================
-- Locking a vendor in
-- ============================================================
create table if not exists availability_checks (
  check_id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders (order_id),
  offer_id uuid not null references vendor_offers (offer_id),
  event_date date not null,
  qty_requested numeric(10,2), -- items for products; hours or 1 for services
  service_starts_at timestamptz, -- fix #5: timestamptz, not bare start_time+duration (midnight-safe)
  service_ends_at timestamptz,
  status text not null default 'asked' check (status in ('asked','confirmed','declined','expired')),
  asked_at timestamptz not null default now(),
  resolved_at timestamptz,
  notes text
);
create index if not exists availability_checks_offer_date_idx
  on availability_checks (offer_id, event_date);
-- Double-booking check for services (a vendor can't play two overlapping events) is app-level logic,
-- run at confirm time against this vendor's other confirmed checks/order items for an overlapping
-- service_starts_at/service_ends_at on the same event_date — not enforced by a DB constraint.

create table if not exists order_items (
  order_item_id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders (order_id),
  product_id uuid not null references products (product_id),
  vendor_id uuid references vendors (vendor_id), -- fix #2: nullable, set once locked
  offer_id uuid references vendor_offers (offer_id), -- fix #2: nullable, set once locked
  is_locked boolean not null default false, -- fix #2
  locked_vendor_cost numeric(10,2),
  locked_customer_price numeric(10,2),
  locked_terms_type text check (locked_terms_type in ('markup','commission', null)),
  locked_terms_rate numeric(6,4),
  locked_commission_amount numeric(10,2),
  locked_pricing_unit text check (locked_pricing_unit in ('per_item','per_hour','per_event','per_package', null)),
  locked_start_time timestamptz,
  locked_duration_hours numeric(6,2),
  qty numeric(10,2) not null default 1,
  vendor_billed_qty numeric(10,2), -- fix #4: defaults to qty; set only when the vendor bills differently (e.g. by the rack)
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists order_vendor_fees (
  order_vendor_fee_id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders (order_id),
  vendor_id uuid not null references vendors (vendor_id),
  items_subtotal numeric(10,2) not null default 0,
  locked_delivery_fee numeric(10,2),
  locked_setup_fee numeric(10,2),
  locked_teardown_fee numeric(10,2),
  locked_waiver_amount numeric(10,2),
  minimum_order_met boolean
);

-- ============================================================
-- Tax — provisional until an accountant signs off
-- ============================================================
create table if not exists tax_rates (
  tax_rate_id uuid primary key default gen_random_uuid(),
  jurisdiction text not null,
  tax_type text not null references tax_types (tax_type),
  rate numeric(6,4) not null,
  effective_from date not null,
  effective_to date,
  verified_by_accountant boolean not null default false,
  source_note text
);

create table if not exists taxable_charge_categories (
  tax_type text not null references tax_types (tax_type),
  charge_category text not null
    check (charge_category in ('rental_items','delivery','setup','teardown','damage_waiver','services')),
  taxable boolean not null default false,
  primary key (tax_type, charge_category)
);

create table if not exists order_taxes (
  order_tax_id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders (order_id),
  tax_rate_id uuid references tax_rates (tax_rate_id), -- nullable: allows a fully manual override
  jurisdiction_label text,
  tax_type text,
  applied_rate numeric(6,4),
  jurisdiction_confirmed_by text,
  taxable_amount numeric(10,2),
  tax_amount numeric(10,2)
);

-- ============================================================
-- Money in, money out
-- ============================================================
create table if not exists order_payments (
  order_payment_id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders (order_id),
  stage text not null check (stage in ('deposit','progress','balance','full')),
  amount numeric(10,2) not null,
  status text not null default 'pending' check (status in ('pending','paid','refunded','failed')),
  paid_at timestamptz,
  refund_window_expires_at timestamptz,
  payment_method text check (payment_method in ('ach','card','check','other', null)),
  processor_fee numeric(10,2),
  reference_note text
);

create table if not exists vendor_invoices (
  vendor_invoice_id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders (order_id),
  vendor_id uuid not null references vendors (vendor_id),
  amount_owed numeric(10,2) not null,
  status text not null default 'open' check (status in ('open','partially_paid','paid','cancelled')),
  created_at timestamptz not null default now(),
  vendor_deposit_amount numeric(10,2), -- fix #3
  vendor_deposit_due_at timestamptz,   -- fix #3
  vendor_balance_due_at timestamptz,   -- fix #3
  vendor_cancellation_cutoff_at timestamptz
);

create table if not exists vendor_invoice_payments (
  vendor_invoice_payment_id uuid primary key default gen_random_uuid(),
  vendor_invoice_id uuid not null references vendor_invoices (vendor_invoice_id),
  type text not null check (type in ('payout','refund','adjustment')),
  amount numeric(10,2) not null,
  paid_at timestamptz not null default now(),
  reference_note text
);

-- ============================================================
-- Business Settings (generic key/value; no sitewide order minimum lives here)
-- ============================================================
create table if not exists business_settings (
  setting_key text primary key,
  value text,
  updated_at timestamptz not null default now(),
  updated_by text
);

-- ============================================================
-- Delivery Confirmations
-- ============================================================
create table if not exists delivery_confirmations (
  delivery_confirmation_id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders (order_id),
  vendor_id uuid not null references vendors (vendor_id),
  photo_urls jsonb, -- fix #7: nullable
  confirmed_at timestamptz,
  condition_ok boolean,
  notes text
);
