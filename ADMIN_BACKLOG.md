# Deferred admin modules (actionable backlog)

The database (`migrations/0001_initial_schema.sql`) creates all 16 tables now, in one pass, while Neon is empty and costs nothing.
Admin UI for this week builds only 3 core screens: Customers & Orders, Vendors & Offers, Quoting & Availability. The Vendors screen includes a per-vendor "Orders" sub-tab (that vendor's upcoming and closed orders) — no extra tables needed, part of core scope.
Everything below is backed by tables that already exist, so any one of these can be picked up on its own, in any order, without touching the others.

**Not yet decided, not on this list:** where Reports, Reviews, and Referrals (today under admin's Business page) land in the new nav. Not blocked by the database — just waiting on Angad's call.

**Needs reconciling when B2/B5 are built, not now:** `src/lib/fees.ts` currently hardcodes sitewide setup/teardown/delivery fees (e.g. `CHAIR_SETUP_PER_CHAIR`, `CHAIR_TEARDOWN_PER_CHAIR`, `DELIVERY_MINIMUM_ORDER`) and a flat sales tax rate. Once `vendors.setup_fee_amount`/`teardown_fee_amount`/`delivery_fee_default` and `tax_rates` are live and driving real quotes, these sitewide constants need to be retired rather than kept alongside the per-vendor/per-jurisdiction values — otherwise there are two sources of truth for the same fee.

**Vendor prices start empty (Angad, Dec 31):** only prices a vendor gives us go into `vendor_offers`. Do not import the prices in `src/data/catalog.ts`, `src/data/catalog-inventory.json` or `docs/vendor-data/`; they came from rental companies' websites.

Status: all `queued`. Tell Claude which one to build next by its tag (e.g. "build B3 now").

## [B1] Vendor Document Uploader
Upload, store privately, and version `signed_terms`, `insurance_coi`, and `other` files.
- Tables: `vendor_documents`
- Scope: upload to private storage, `is_current` flag flips old version off (enforced by a partial unique index already in the schema), list/download per vendor.

## [B2] Order Payments & Vendor Payout Ledger
Stage customer installments (20/30/50), log processor fees, generate vendor invoices with deposit/balance/cancellation cutoffs, log partial payouts/refunds.
- Tables: `order_payments`, `vendor_invoices`, `vendor_invoice_payments`
- Scope: payment schedule UI on the Order view, vendor invoice creation + partial-payment logging, ACH/card + processor fee fields. Also covers the Home alert "vendor payments due" and "unconfirmed vendor items" once built — those ride along with this module rather than being separate.

## [B3] Delivery Confirmations & Setup Photos
Log timestamped delivery/setup photos and condition checks per vendor.
- Tables: `delivery_confirmations`
- Scope: photo upload (2-3 per delivery), `condition_ok` toggle, timestamp, notes. Also covers the Home alert "setup photos not received" once built.

## [B4] Vendor Performance Notes & Reliability Rollup
Manual 1-5 internal ratings and notes for response time, punctuality, cleanliness; live average readout.
- Tables: `vendor_performance_notes` (+ `vendor_reliability_scores` view, already in the schema)
- Scope: rate-this-vendor form per order, running average shown on the vendor's main page.

## [B5] Tax Rules & Charge Categories Editor
Manage jurisdictions, effective dates, `verified_by_accountant` toggles, taxable categories, once the Illinois CPA signs off.
- Tables: `tax_rates`, `taxable_charge_categories`, `order_taxes`
- Scope: CRUD for rates/jurisdictions, taxable-category checkboxes, manual per-order override (works even with no matching `tax_rates` row, since `order_taxes.tax_rate_id` is nullable).

## [B6] Business Settings Editor
UI to manage sitewide constants.
- Tables: `business_settings`
- Scope: simple key/value editor. No sitewide order minimum lives here — that's an order-by-order call, not a stored setting.

## [B7] Services Catalog & Time-Slot Scheduling
Enable the `item_type = service` tab, `pricing_unit`/`package_includes`, multi-tier offers, and overlap blocking.
- Tables: `products`, `vendor_offers`, `availability_checks`
- Scope: Services tab in Products & Services nav, package/tier editor (`offer_label`), `service_starts_at`/`service_ends_at` capture, and the double-booking check at confirm time (a vendor's other confirmed bookings on the same date can't overlap).

---
Design doc: https://claude.ai/artifact/GNrLcShFbn3dfZM1SKCMW5
