import type { NextConfig } from "next";
import moved from "./src/data/moved-items.json";
import renamed from "./src/data/renamed-items.json";

const nextConfig: NextConfig = {
  // Canonical URLs never have a trailing slash. Next doesn't normalize this on its own, so a stray
  // "/foo/" would otherwise serve as a separate, uncanonicalized duplicate of "/foo".
  trailingSlash: false,
  // Items that moved category keep their old URLs working (e.g. inflatables once listed under tables).
  async redirects() {
    return [
      // Normalize any trailing-slash URL to its slash-less canonical form (single hop, no chains).
      { source: "/:path+/", destination: "/:path+", permanent: true },
      ...moved.moved.map((m) => ({
        source: `/rentals/${m.from}/${m.id}`,
        destination: `/rentals/${m.to}/${m.id}`,
        permanent: true,
      })),
      // Items whose id used to bake the vendor's price into the slug (2026-12-27); see src/data/renamed-items.json.
      ...renamed.renamed.map((r) => ({
        source: `/rentals/${r.category}/${r.from}`,
        destination: `/rentals/${r.category}/${r.to}`,
        permanent: true,
      })),
      // Retired Nov 4 2026 when customer prices became our own prices.
      { source: "/how-we-work", destination: "/how-it-works", permanent: true },
      // Retired Dec 28 2026: the call list and "new phone call" form folded into Customers.
      { source: "/admin/calls", destination: "/admin/customers", permanent: true },
      { source: "/admin/calls/new", destination: "/admin/customers", permanent: true },
      // Retired Jan 1 2027: read-only margin view, unreachable from the nav, stale since the flat-markup model was dropped.
      { source: "/admin/pricing", destination: "/admin/catalog", permanent: true },
      { source: "/admin/pricing/:path*", destination: "/admin/catalog", permanent: true },
      // Retired Jan 1 2027: both unreachable from the nav. Messages served the renter-accounts feature,
      // off sitewide since Dec 28; week mostly duplicated Home's "This week" card.
      { source: "/admin/messages", destination: "/admin/customers", permanent: true },
      { source: "/admin/week", destination: "/admin", permanent: true },
      // Retired Jan 1 2027: unreachable, and only replayed activity already logged/sent elsewhere.
      { source: "/admin/communications", destination: "/admin/customers", permanent: true },
      // Retired Jan 1 2027: rental companies email us to join. Sign-ups saved by the old forms are partner leads.
      { source: "/vendor-listings", destination: "/partners#apply", permanent: true },
      { source: "/partners/onboard", destination: "/partners", permanent: true },
      { source: "/partners/status/:token", destination: "/partners", permanent: true },
      { source: "/admin/applications", destination: "/admin/vendors", permanent: true },
      { source: "/admin/applications/:path*", destination: "/admin/vendors", permanent: true },
      // Retired Jan 1 2027: the same people as Customers. Each customer's own page stays at /admin/leads/<id>.
      { source: "/admin/leads", destination: "/admin/customers", permanent: true },
      // Retired Jan 1 2027: built from prices on rental companies' websites, which we no longer use.
      { source: "/rental-cost", destination: "/quote", permanent: true },
      { source: "/rental-cost/:category", destination: "/quote", permanent: true },
      { source: "/data/chicago-rental-prices", destination: "/quote", permanent: true },
      { source: "/data/chicago-rental-prices.csv", destination: "/quote", permanent: true },
    ];
  },
  // Security headers. The CSP is deliberately minimal (no script-src) so analytics, experiments and Stripe keep
  // working; it only blocks plugins, <base> hijacking and framing by other sites.
  async headers() {
    const common = [
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), browsing-topics=()" },
      { key: "Strict-Transport-Security", value: "max-age=31536000" },
    ];
    const noStore = [{ key: "Cache-Control", value: "no-store" }];
    return [
      {
        // Everything except /embed/*, which other sites are meant to show in an iframe.
        source: "/((?!embed/).*)",
        headers: [
          ...common,
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Content-Security-Policy", value: "frame-ancestors 'self'; object-src 'none'; base-uri 'self'" },
        ],
      },
      {
        source: "/embed/:path*",
        headers: [...common, { key: "Content-Security-Policy", value: "frame-ancestors *; object-src 'none'; base-uri 'self'" }],
      },
      {
        // Images and fonts in public/ (not /_next/*, which is already cached for good). Browsers keep them a day and
        // refresh in the background for a week, so repeat visits don't re-download them. Only file URLs match, so
        // pages like /rentals/chairs are untouched.
        source: "/:dir(rentals|chairs|images|brand|social|blog|looks|answers|fonts)/:file*(webp|png|jpg|jpeg|avif|svg|woff2)",
        headers: [{ key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=604800" }],
      },
      { source: "/admin", headers: noStore },
      { source: "/admin/:path*", headers: noStore },
      { source: "/api/cron/:path*", headers: noStore },
      { source: "/api/unsubscribe", headers: noStore },
    ];
  },
  // AVIF first (smaller files for browsers that support it), WebP as the fallback.
  images: {
    formats: ["image/avif", "image/webp"],
  },
  // The planning assistant searches the guides at request time, so ship the Markdown with its function.
  outputFileTracingIncludes: {
    "/api/assistant": ["./content/blog/**/*.md"],
  },
};

export default nextConfig;
