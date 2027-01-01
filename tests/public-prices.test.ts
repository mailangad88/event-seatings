// Customers never see a price on the website (Angad, Jan 1 2027): what an item costs depends on which
// rental company is free and what it charges, so prices only appear in the quote we send.
//
// Every catalog item gets a made-up vendor price here, then every public page is rendered the way the server
// does it. A page fails if it shows a dollar amount that isn't listed below, or passes price or vendor fields
// to code that runs in the browser.
//
// Blog articles are checked from their text at the end of this file. Left out: posts written in the blog editor,
// and the private pages: a customer's quote,
// event details and account, a vendor's confirmation link, and admin.
import { readFileSync } from "node:fs";
import { createElement, type ReactNode } from "react";
import { renderToReadableStream } from "react-dom/server.edge";
import { beforeAll, describe, expect, it, vi } from "vitest";

const VENDOR_PRICE = 8123.45;

const spy = vi.hoisted(() => ({ browserComponents: new Map<unknown, string>(), leaks: new Set<string>() }));

// Watches what each page hands to components that run in the browser: that data can be read in the page source.
vi.mock("react/jsx-dev-runtime", async (original) => {
  const real = await original<typeof import("react/jsx-dev-runtime")>();
  const isElement = (v: unknown) => typeof v === "object" && v !== null && "$$typeof" in v;
  return {
    ...real,
    jsxDEV: (...args: Parameters<typeof real.jsxDEV>) => {
      const name = spy.browserComponents.get(args[0]);
      if (name) {
        const data = JSON.stringify(args[1], (_k, v) => (isElement(v) ? undefined : v));
        const found = /"(vendorPrice|vendor_price|vendorId|backupVendorIds)"|8123\.45/.exec(data);
        if (found) spy.leaks.add(`${name} is given ${found[0]}`);
      }
      return real.jsxDEV(...args);
    },
  };
});
vi.mock("@/data/catalog", async (original) => {
  const real = await original<typeof import("@/data/catalog")>();
  for (const item of real.catalogItems) item.vendorPrice = 8123.45;
  return real;
});
vi.mock("next/navigation", () => {
  const go = (to: string) => {
    throw new Error(`redirect ${to}`);
  };
  return {
    useRouter: () => ({}),
    usePathname: () => "/",
    useSearchParams: () => new URLSearchParams(),
    useParams: () => ({}),
    notFound: () => go("404"),
    redirect: go,
    permanentRedirect: go,
  };
});
vi.mock("next/font/local", () => ({ default: () => ({ variable: "", className: "" }) }));

// Dollar amounts that are not the price of a rental. `page` limits one to pages that start with it.
const allowed: { page?: string; text: RegExp }[] = [
  { text: /\$50 off orders over \$1,000/g }, // first-booking offer
  { text: /at least \$100\b/g }, // smallest deposit
  { page: "/pricing", text: /Say your quote comes to \$4,000.*?<\/div>/g }, // made-up payment example, Angad asked to keep it
  { text: /the \$45 application fee/g }, // Chicago Park District permit
  { page: "/partners", text: /About \$[\d,]+ to \$[\d,]+ (?:a month|for each customer contact|a click)/g }, // what ads and directories cost a rental company
  { page: "/tools/budget-splitter", text: /\$\d[\d,.]*/g }, // splits the visitor's own budget
  { page: "/embed/budget-splitter", text: /\$\d[\d,.]*/g },
];

const PRIVATE = /^\/(admin|studio|account|proposal|event-details|vendor\/confirm|blog\/\[slug\])(\/|$)/;
// Switched off: these send visitors to the quote page or show "not found".
const SWITCHED_OFF = /^\/(chair-rental-cost|planning-assistant|render)(\/|$)/;

// Families of pages written from one template (a page per town, chair or guest count), where a spread of 12 is enough.
// Every other page is checked, each rental item included.
const SPREAD = /^\/(chair-rentals|party-rentals|seating-layouts|chair-fit|chair-comparisons|blog\/topic)\/\[/;
const spread = <T>(list: T[], n = 12) => (list.length <= n ? list : Array.from({ length: n }, (_, i) => list[Math.floor((i * (list.length - 1)) / (n - 1))]));

type Params = Record<string, string>;
type PageModule = {
  default: (props: { params: Promise<Params>; searchParams: Promise<object> }) => ReactNode | Promise<ReactNode>;
  generateStaticParams?: (arg: object) => Params[] | Promise<Params[]>;
};
const pageFiles = import.meta.glob<PageModule>("../src/app/**/page.tsx");
const routes = Object.entries(pageFiles)
  .map(([file, load]) => ({ route: file.slice("../src/app".length, -"/page.tsx".length) || "/", load }))
  .filter(({ route }) => !PRIVATE.test(route));

async function html(node: ReactNode): Promise<string> {
  const errors: unknown[] = [];
  const stream = await renderToReadableStream(node, { onError: (e) => void errors.push(e) });
  await stream.allReady;
  if (errors.length) throw errors[0];
  return (await new Response(stream).text()).replaceAll("<!-- -->", "");
}

/** What looks like a price in a page's HTML or text, after taking out the allowed amounts. */
function pricesIn(text: string, page: string): string[] {
  for (const a of allowed) if (!a.page || page.startsWith(a.page)) text = text.replace(a.text, "");
  return [
    ...text.matchAll(/.{0,60}(?:\$|USD)\s?\d[\d,.]*.{0,30}/g), // $12
    ...text.matchAll(/.{0,60}"(?:low|high|min|max)?price"\s*:\s*"?(?!0(?:\.0+)?[",}])[\d.]+/gi), // structured data for Google, except 0 (our free tools)
    ...text.matchAll(/.{0,60}(?:8,?123\.45|11,?375|11,?372\.83)/g), // the made-up price, with no dollar sign
  ].map((m) => m[0]);
}

let Providers: (p: { children: ReactNode }) => ReactNode;

beforeAll(async () => {
  for (const [file, load] of Object.entries(import.meta.glob<Record<string, unknown>>(["../src/components/**/*.tsx", "../src/app/**/*.tsx", "!../src/**/admin/**", "!../src/app/studio/**"]))) {
    if (!/^(\s|\/\/.*\n)*["']use client["']/.test(readFileSync(new URL(file, import.meta.url), "utf8"))) continue;
    for (const [name, value] of Object.entries(await load())) if (typeof value === "function") spy.browserComponents.set(value, name);
  }
  Providers = (await import("@/components/VoteProvider")).VoteProvider;
}, 60_000);

describe("no prices on public pages", () => {
  it("finds the pages and the browser code", () => {
    expect(routes.length).toBeGreaterThan(80);
    expect(spy.browserComponents.size).toBeGreaterThan(30);
  });

  it("notices a price when there is one", () => {
    expect(pricesIn("<p>From $12 each</p>", "/rentals")).toHaveLength(1);
    expect(pricesIn('{"@type":"Offer","price":"12.00"}', "/rentals")).toHaveLength(1);
    expect(pricesIn("Take $50 off orders over $1,000", "/rentals")).toEqual([]);
  });

  it.each(routes)("$route", { timeout: 60_000 }, async ({ route, load }) => {
    const page = await load();
    const all = page.generateStaticParams ? await page.generateStaticParams({ params: {} }) : [{}];
    expect(all.length).toBeGreaterThan(0);
    const problems: string[] = [];
    for (const params of SPREAD.test(route) ? spread(all) : all) {
      const url = Object.entries(params).reduce((u, [k, v]) => u.replace(`[${k}]`, v), route);
      spy.leaks.clear();
      try {
        const body = await page.default({ params: Promise.resolve(params), searchParams: Promise.resolve({}) });
        problems.push(...pricesIn(await html(createElement(Providers, null, body)), url).map((p) => `${url}: ${p}`));
        problems.push(...[...spy.leaks].map((l) => `${url}: ${l}`));
      } catch (e) {
        if (!(SWITCHED_OFF.test(route) && /^Error: redirect (\/quote|404)$/.test(String(e)))) throw new Error(`${url} did not render`, { cause: e });
      }
    }
    expect(problems.slice(0, 10)).toEqual([]);
  });

  it("the header, footer and pop-ups around every page", async () => {
    const { default: Layout } = await import("@/app/layout");
    expect(pricesIn(await html(createElement(Layout as typeof Providers, null, "page")), "/")).toEqual([]);
  });

  it.each(["llms.txt", "llms-full.txt"])("/%s", async (name) => {
    const { GET } = name === "llms.txt" ? await import("@/app/llms.txt/route") : await import("@/app/llms-full.txt/route");
    expect(pricesIn(await (await GET()).text(), `/${name}`)).toEqual([]);
  });

  it("the site search file", () => {
    expect(pricesIn(readFileSync(new URL("../public/search-index.json", import.meta.url), "utf8"), "/search")).toEqual([]);
  });

  it("uses the made-up price", async () => {
    const { visibleCatalogItems } = await import("@/data/catalog");
    expect(visibleCatalogItems.every((i) => i.vendorPrice === VENDOR_PRICE)).toBe(true);
  });
});

// Articles whose dollar amounts are fees, fines, venues, food, music, photos or whole-event budgets.
const NO_RENTAL_PRICES = [
  "backyard-party-vs-venue-cost",
  "beach-events-chicago-park-district",
  "bucktown-party-planning-chicago",
  "catering-cost-per-person-chicago",
  "chicago-event-delivery-parking-loading-zones",
  "chicago-park-district-event-permit",
  "chicago-special-event-permit-guide",
  "corporate-event-budget-per-person",
  "dj-vs-band-cost-and-choice",
  "event-guest-welcome-bags-and-hotel-logistics",
  "event-photographer-cost-and-hiring",
  "event-venue-rental-cost-chicago",
  "forest-preserves-cook-county-picnic-permit",
  "gold-coast-party-planning-chicago",
  "how-much-does-a-quinceanera-cost-chicago",
  "how-to-measure-event-roi",
  "illinois-alcohol-rules-private-events",
  "party-planning-andersonville-chicago",
  "party-planning-lakeview-chicago",
  "party-planning-lincoln-park-chicago",
  "party-planning-west-loop-chicago",
  "planning-an-event-in-aurora-il",
  "river-north-party-planning-chicago",
  "south-loop-party-planning-chicago",
  "tent-permit-chicago-suburbs",
  "the-loop-corporate-event-rentals-chicago",
  "white-elephant-party-chair-rental",
];

describe("no rental prices in blog articles", () => {
  const articles = Object.entries(import.meta.glob<string>("../content/blog/*.md", { query: "?raw", import: "default", eager: true })).map(
    ([file, text]) => ({ slug: file.slice("../content/blog/".length, -3), lines: text.split("\n").filter((l) => /\$\s?\d/.test(l)) }),
  );

  it("only articles on the list mention dollar amounts", () => {
    expect(articles.length).toBeGreaterThan(700);
    expect(articles.filter((a) => a.lines.length && !NO_RENTAL_PRICES.includes(a.slug)).map((a) => `${a.slug}: ${a.lines[0]}`)).toEqual([]);
  });

  it("no article puts a price next to one of our items", () => {
    const priced = /\]\(\/(?:chairs|rentals)\/[^)]*\)[^.;|]{0,40}\$\d|\brents? for\b[^.]*\$\d|\bour estimates?\b[^.]*\$\d/i;
    expect(articles.flatMap((a) => a.lines.filter((l) => priced.test(l)).map((l) => `${a.slug}: ${l}`))).toEqual([]);
  });
});
