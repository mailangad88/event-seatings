import "server-only";

// Admin's "is this category on for launch" switch. The actual Blob-store logic lives in
// ./category-overrides-core (no "server-only" guard) so scripts/sync-catalog-overrides.ts — a
// plain Node/tsx script, not a Next.js Server Component — can read it directly at build time.
// See the matching comment in ./catalog-overrides.ts for why "server-only" can't be imported there.
export * from "./category-overrides-core";
