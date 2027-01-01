-- Beyond Chiavari — Neon Postgres schema, full build, one pass: 24 tables and 1 view.
-- Design doc: https://claude.ai/artifact/GNrLcShFbn3dfZM1SKCMW5
-- NOT YET RUN ANYWHERE. Review before applying to a real Neon database.
-- Safe to re-run: every statement is create-if-not-exists / idempotent. Runs as one transaction, so a
-- failure part way leaves nothing behind.
-- Deletes: every link is ON DELETE RESTRICT, except vendor_contacts and vendor_area_rules (plain vendor details).
-- CHECK lists never include null: a null in the list would make Postgres accept any value. Blank is still
-- allowed, because a CHECK passes when the column is null.

begin;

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
  full_name text, -- some requests arrive with only an email or phone
  email text check (email <> '' and email = btrim(email)), -- no email is null, never an empty string
  phone text,
  customer_type text check (customer_type in ('individual','corporate','planner','other')),
  email_marketing_opt_in boolean not null default false,
  sms_opt_in boolean not null default false,
  email_opted_out_at timestamptz, -- they unsubscribed: no automated email
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (full_name is not null or email is not null or phone is not null)
);
create unique index if not exists customers_email_lower_idx
  on customers (lower(email)) where email is not null;

create table if not exists orders (
  order_id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references customers (customer_id) on delete restrict,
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
  proposal_token text unique, -- the customer's private quote link, /proposal/<token>
  proposal_created_at timestamptz,
  quote_notes text, -- shown to the customer on the quote
  priced_at timestamptz, -- set once every item has a customer price
  follow_up_on date,
  lost_reason text,
  archived_at timestamptz,
  legacy_lead_id text unique, -- id of the lead in Blob, so the copy can be checked one by one
  legacy_lead jsonb, -- the whole original lead (source, pages visited, consent dates and so on)
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists orders_customer_id_idx on orders (customer_id);
create index if not exists orders_status_idx on orders (status);
create index if not exists orders_event_date_idx on orders (event_date);

-- The timeline on a customer's page: notes, calls, emails sent, status changes.
create table if not exists order_activity (
  order_activity_id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders (order_id) on delete restrict,
  activity_type text not null
    check (activity_type in ('note','status','call','email','text','vendor','follow_up')),
  body text not null,
  body_html text, -- the email as it was sent
  is_manual boolean not null default false, -- only hand-typed entries can be edited or deleted
  occurred_at timestamptz not null default now()
);
create index if not exists order_activity_order_id_idx on order_activity (order_id, occurred_at);

-- Fee lines the CUSTOMER sees on the quote (delivery, setup, waiver, tax). What a vendor charges us is
-- in order_vendor_fees.
create table if not exists order_fee_lines (
  order_fee_line_id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders (order_id) on delete restrict,
  line_key text, -- delivery / setup / teardown / waiver / tax; null for a fee typed by hand
  label text not null,
  amount numeric(10,2) not null,
  note text,
  sort_order int not null default 0
);
create index if not exists order_fee_lines_order_id_idx on order_fee_lines (order_id);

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
  unit text not null default 'each', -- shown to customers: each, set of 10, per 10' section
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
  slug text not null unique, -- today's vendor id in the code, e.g. arlington-rental
  name text not null,
  website text,
  address text,
  relationship_status text not null default 'talking'
    check (relationship_status in ('talking','active','paused','blocked')),
  service_area text,
  distance_from_chicago_mi numeric(6,1), -- only vendors within 75 miles are suggested
  categories text[], -- what they carry, e.g. chairs, tents
  terms_type text check (terms_type in ('markup','commission')),
  terms_rate numeric(6,4), -- e.g. 0.20 for 20%
  terms_effective_at date,
  terms_confirmed boolean not null default false,
  hidden_from_site boolean not null default true,
  delivery_fee_default numeric(10,2),
  setup_fee_type text check (setup_fee_type in ('flat','per_item')),
  setup_fee_amount numeric(10,2),
  teardown_fee_type text check (teardown_fee_type in ('flat','per_item')),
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
  vendor_id uuid not null references vendors (vendor_id) on delete restrict,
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
  vendor_id uuid not null references vendors (vendor_id) on delete restrict,
  order_id uuid references orders (order_id) on delete restrict,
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
  delivery_fee_amount numeric(10,2), -- falls back to vendors.delivery_fee_default when null
  unique (vendor_id, area)
);

create table if not exists vendor_offers (
  offer_id uuid primary key default gen_random_uuid(),
  product_id uuid not null references products (product_id) on delete restrict,
  vendor_id uuid not null references vendors (vendor_id) on delete restrict,
  offer_label text not null default 'standard', -- fix #5: multiple tiers/packages per vendor+product
  vendor_listed_price numeric(10,2),
  our_cost numeric(10,2),
  customer_price numeric(10,2),
  customer_price_override numeric(10,2),
  pricing_unit text not null default 'per_item'
    check (pricing_unit in ('per_item','per_hour','per_event','per_package')),
  package_includes text,
  setup_fee_type text check (setup_fee_type in ('flat','per_item')),
  setup_fee_amount numeric(10,2),
  teardown_fee_type text check (teardown_fee_type in ('flat','per_item')),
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
  unique (product_id, vendor_id, offer_label), -- fix #5
  unique (offer_id, vendor_id), -- lets order_items check that an offer belongs to its vendor
  unique (offer_id, product_id) -- and to its product
);
create index if not exists vendor_offers_product_id_idx on vendor_offers (product_id);
create index if not exists vendor_offers_vendor_id_idx on vendor_offers (vendor_id);

-- ============================================================
-- Locking a vendor in
-- ============================================================
create table if not exists availability_checks (
  check_id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders (order_id) on delete restrict,
  offer_id uuid not null references vendor_offers (offer_id) on delete restrict,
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
create index if not exists availability_checks_order_id_idx on availability_checks (order_id);
-- Double-booking check for services (a vendor can't play two overlapping events) is app-level logic,
-- run at confirm time against this vendor's other confirmed checks/order items for an overlapping
-- service_starts_at/service_ends_at on the same event_date — not enforced by a DB constraint.

create table if not exists order_items (
  order_item_id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders (order_id) on delete restrict,
  product_id uuid references products (product_id) on delete restrict, -- null for an item added by hand
  custom_item_name text check (btrim(custom_item_name) <> ''), -- the item added by hand
  variant text, -- colour or finish the customer picked
  unit text, -- as shown on the quote
  vendor_photo_url text, -- a vendor's photo attached to this quote; show the image, never the address
  vendor_id uuid references vendors (vendor_id) on delete restrict, -- fix #2: nullable, set once locked
  offer_id uuid, -- fix #2: nullable, set once locked; linked below together with its vendor and product
  quoted_vendor_cost numeric(10,2), -- typed on the quote before locking; null = no price yet
  quoted_customer_price numeric(10,2),
  is_locked boolean not null default false, -- fix #2
  locked_vendor_cost numeric(10,2),
  locked_customer_price numeric(10,2),
  locked_terms_type text check (locked_terms_type in ('markup','commission')),
  locked_terms_rate numeric(6,4),
  locked_commission_amount numeric(10,2),
  locked_pricing_unit text check (locked_pricing_unit in ('per_item','per_hour','per_event','per_package')),
  locked_service_starts_at timestamptz, -- services only, same as availability_checks
  locked_service_ends_at timestamptz,
  qty numeric(10,2) not null default 1,
  vendor_billed_qty numeric(10,2), -- fix #4: defaults to qty; set only when the vendor bills differently (e.g. by the rack)
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (product_id is not null or custom_item_name is not null),
  -- A locked item must say who supplies it and both prices.
  check (not is_locked or (vendor_id is not null and locked_vendor_cost is not null and locked_customer_price is not null)),
  -- An item's offer must be from the item's own vendor and for its own product. An item added by hand has no
  -- product, so it can't have an offer.
  check (offer_id is null or (vendor_id is not null and product_id is not null)),
  foreign key (offer_id, vendor_id) references vendor_offers (offer_id, vendor_id) on delete restrict,
  foreign key (offer_id, product_id) references vendor_offers (offer_id, product_id) on delete restrict
);
create index if not exists order_items_order_id_idx on order_items (order_id);

create table if not exists order_vendor_fees (
  order_vendor_fee_id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders (order_id) on delete restrict,
  vendor_id uuid not null references vendors (vendor_id) on delete restrict,
  items_subtotal numeric(10,2) not null default 0,
  locked_delivery_fee numeric(10,2),
  locked_setup_fee numeric(10,2),
  locked_teardown_fee numeric(10,2),
  locked_waiver_amount numeric(10,2),
  minimum_order_met boolean,
  unique (order_id, vendor_id)
);
create index if not exists order_vendor_fees_order_id_idx on order_vendor_fees (order_id);

-- One vendor's private confirmation link for its part of an order, and its answer. The page finds the row
-- by token and shows only the items on that order with the same vendor_id.
create table if not exists order_vendor_confirmations (
  order_vendor_confirmation_id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders (order_id) on delete restrict,
  vendor_id uuid not null references vendors (vendor_id) on delete restrict,
  token text unique check (length(token) >= 32), -- random, made by the app (128 bits)
  status text not null default 'not_sent'
    check (status in ('not_sent','sent','confirmed','scheduled','delivered','picked_up','cancelled')),
  sent_at timestamptz,
  opened_at timestamptz,
  answered_at timestamptz,
  answer text check (answer in ('yes','no')),
  decline_reason text,
  delivery_date date,
  delivery_window text,
  pickup_date date,
  pickup_window text,
  vendor_total numeric(10,2), -- the final total they say they will bill
  note text,
  paid_at timestamptz,
  updated_at timestamptz not null default now(),
  unique (order_id, vendor_id)
);

-- ============================================================
-- Tax — provisional until an accountant signs off
-- ============================================================
create table if not exists tax_rates (
  tax_rate_id uuid primary key default gen_random_uuid(),
  jurisdiction text not null,
  tax_type text not null references tax_types (tax_type) on delete restrict,
  rate numeric(6,4) not null,
  effective_from date not null,
  effective_to date,
  verified_by_accountant boolean not null default false,
  source_note text
);

create table if not exists taxable_charge_categories (
  tax_type text not null references tax_types (tax_type) on delete restrict,
  charge_category text not null
    check (charge_category in ('rental_items','delivery','setup','teardown','damage_waiver','services')),
  taxable boolean not null default false,
  primary key (tax_type, charge_category)
);

create table if not exists order_taxes (
  order_tax_id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders (order_id) on delete restrict,
  tax_rate_id uuid references tax_rates (tax_rate_id) on delete restrict, -- nullable: allows a fully manual override
  jurisdiction_label text,
  tax_type text references tax_types (tax_type) on delete restrict,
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
  order_id uuid not null references orders (order_id) on delete restrict,
  stage text not null check (stage in ('deposit','progress','balance','full')),
  amount numeric(10,2) not null,
  status text not null default 'pending' check (status in ('pending','paid','refunded','failed')),
  paid_at timestamptz,
  refund_window_expires_at timestamptz,
  payment_method text check (payment_method in ('ach','card','check','other')),
  processor_fee numeric(10,2),
  reference_note text
);
create index if not exists order_payments_order_id_idx on order_payments (order_id);

create table if not exists vendor_invoices (
  vendor_invoice_id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders (order_id) on delete restrict,
  vendor_id uuid not null references vendors (vendor_id) on delete restrict,
  amount_owed numeric(10,2) not null,
  status text not null default 'open' check (status in ('open','partially_paid','paid','refunded','cancelled')),
  created_at timestamptz not null default now(),
  vendor_deposit_amount numeric(10,2), -- fix #3
  vendor_deposit_due_at timestamptz,   -- fix #3
  vendor_balance_due_at timestamptz,   -- fix #3
  vendor_cancellation_cutoff_at timestamptz,
  unique (order_id, vendor_id)
);
create index if not exists vendor_invoices_order_id_idx on vendor_invoices (order_id);
create index if not exists vendor_invoices_vendor_id_idx on vendor_invoices (vendor_id);

create table if not exists vendor_invoice_payments (
  vendor_invoice_payment_id uuid primary key default gen_random_uuid(),
  vendor_invoice_id uuid not null references vendor_invoices (vendor_invoice_id) on delete restrict,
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
  order_id uuid not null references orders (order_id) on delete restrict,
  vendor_id uuid not null references vendors (vendor_id) on delete restrict,
  photo_urls jsonb, -- fix #7: nullable
  confirmed_at timestamptz,
  condition_ok boolean,
  notes text
);

commit;
