import "server-only";

// Admin edits to the rental catalog, kept separate from that static data so Angad can edit a
// product's details or its vendor price himself, with no deploy. The actual Blob-store read/write
// logic lives in ./catalog-overrides-core (no "server-only" guard there) so that scripts/
// sync-catalog-overrides.ts — a plain Node/tsx script, not a Next.js Server Component — can import
// it directly; "server-only" throws unconditionally outside Next's RSC bundling (it only resolves
// to its no-op empty.js under the "react-server" export condition Next's webpack config sets), so
// a build-time script that imported this file directly would crash immediately. App code should
// keep importing from here, not from catalog-overrides-core, so this guard still applies to it.
export * from "./catalog-overrides-core";
