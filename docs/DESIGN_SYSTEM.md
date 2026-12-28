# Beyond Chiavari design system

The site is a premium, highly visual **event rental marketplace** for Chicago and the suburbs: light, airy,
spring-garden pages (near-white paper, ink type, soft purple actions, orchid accents, pastel lilac bands and clear
status colours), white product cards, rounded imagery and soft plum bands for conversion moments. Everything is
built from tokens and a small UI kit so that every thread's pages look like one site.

**Rule of thumb:** build pages from `@/components/ui` and the utility classes below. Do not hard-code colours or
invent new card/button styles. If you need something new, add it to the kit.

## 1. Tokens (`src/app/globals.css`)

| Token | Light (default) | Use |
|---|---|---|
| `bg` | `#fdfbfc` near-white | page background |
| `surface` | `#ffffff` | cards, inputs |
| `surface-2` | `#f3eef8` lilac | image wells, lilac bands |
| `ink` | `#241f2c` | text |
| `muted` | `#5f5769` | secondary text (AA) |
| `line` | `#e3dcee` | borders, dividers |
| `wine` / `wine-deep` / `wine-soft` | `#834ea0` / `#6a3480` / `#f3e8f7` | **primary**: main buttons, eyebrows, links, selected states, prices |
| `accent` / `accent-deep` / `accent-soft` | wine on light pages, orchid on dark bands | use these in shared components so they flip inside `tone-dark` |
| `gold` / `gold-soft` | `#9a66ae` / `#f6eef9` | orchid accents, ornaments, icon wells, tips |
| `espresso` | `#4a2f5c` | dark bands (soft plum, kept light so it never reads as black) |
| `green` / `green-soft` | `#2d6a3e` / `#e2efe0` | money in, paid, booked, done (`sage` is an alias) |
| `amber` / `amber-soft` | `#9a4f0a` / `#fbeacd` | waiting, balance owed, needs a reply |
| `rose` / `rose-soft` | `#a3302b` / `#f9e1dd` | problems, overdue, form errors |
| `blue` / `blue-soft` | `#2b5878` / `#e1ebf3` | info, dates, events |

**Colour means the same thing everywhere** (public site and admin): wine = the main action, green = money in or done,
amber = waiting, rose = problem, blue = dates and info, gold = accent. Every text colour passes WCAG AA on `bg`,
`surface`, `surface-2` and its own `-soft` tint.

Use them as Tailwind colours: `bg-surface`, `text-muted`, `border-line`, `text-gold`, `bg-gold-soft`…

**Tone scopes** re-theme everything inside them, no extra classes needed:

- `tone-dark` (or any `bg-espresso…` class): soft plum band, light text, orchid buttons.
- `tone-sand` (alias `.paper`): lilac band.

### Fonts (Nov 3: readability first)

- **Inter** for everything people read: headings, body, buttons, prices, numbers, admin. Clear, even digits, so a
  price like `$21,175` can't be misread. One variable file (`src/app/fonts/inter-latin-wght-normal.woff2`) covers
  every weight. Use `font-heading` (or `headline` / `display-*`) for headings, `font-sans` is the default.
- **Cormorant Garamond 500** only for the logo wordmark (`font-brand`, in `Logo` in `src/components/Header.tsx`).
  Never use it for headings, prices or numbers. `font-serif` is banned by the design check.
- No slanted type: `<em>` inside a heading shows as colour (`text-gold`), not italics.
- Prices, totals and table columns use `tabular-nums` (tables, `.tabular` and `[data-price]` get it automatically), so
  digits line up.
- Weights: 400 body, 500 labels and small UI, 600 headings, buttons and prices. Nothing lighter than 400.

### Type scale: the only font sizes

| Class | Size | Use |
|---|---|---|
| `text-xs` | 12px | eyebrows, badges, stat labels, captions in tight spots |
| `text-sm` | 14px | secondary text, buttons, nav, form hints |
| `text-base` | 16px | body copy (never smaller on phones) |
| `text-lg` | 18px | `lede` intro text, long-form articles on desktop |
| `text-xl` | 20px | small headings, `display-3` on phones |
| `text-2xl` | 24px | card headings (`display-3`) |
| `text-3xl` / `text-4xl` | 30 / 36px | section headings (`display-2`), stat numbers |
| `text-5xl` / `text-6xl` | 48 / 56px | page titles (`display-1` steps 36 → 48 → 56) |

`text-7xl` and `text-8xl` are capped at 56px. Prefer the roles over raw sizes: `display-1` for the one H1,
`display-2` for H2s, `display-3` for card and block headings, `lede` for intros, `eyebrow` for labels.

### Spacing

Tailwind's 4px scale only (`2` = 8px, `3` = 12px, `4` = 16px, `6` = 24px, `8` = 32px, `12` = 48px, `16` = 64px). Cards
use `p-5`/`p-6`, sections use `section-y`, page width uses `container-x`. No `p-[13px]`-style one-offs.

### The design check (CI)

`npm run check:design` (`scripts/check-design.mjs`) fails the build on: font sizes off the scale (`text-[15px]`),
`text-7xl`/`text-8xl`, `font-serif`, hex colours in classes (`bg-[#efe9df]`), raw Tailwind palette colours
(`text-red-400`, use `text-rose`), and one-off spacing (`p-[18px]`). A real exception can stay if the line explains
why and includes `design-ok`.

## 2. Utility classes

| Class | What |
|---|---|
| `container-x` / `container-narrow` | page width (7xl) / reading width (3xl) |
| `section-y` | standard vertical section padding |
| `display-1` / `display-2` / `display-3` | headings: page H1 / section H2 / card H3 (Inter 600, sizes from the scale) |
| `headline` | heading base (font, weight, tracking); prefer a `display-*` role over custom sizes |
| `lede` | large muted intro paragraph |
| `eyebrow` | small brass uppercase label above headings |
| `cta-row` | wrapper for hero/section buttons: full-width stacked buttons on phones, inline from `sm` |
| `btn-primary` | wine pill (orchid on dark bands), main action ("Build your quote") |
| `btn-accent` | orchid pill, secondary highlight action |
| `btn-ghost` | outline pill, secondary action |
| `btn-light` | white pill on images |
| `btn-sm` / `btn-lg` | size modifiers |
| `link-line` / `link` | underlined text links |
| `card` + `card-hover` | white rounded card with soft shadow, lift on hover |
| `well` | lilac rounded panel |
| `media` | rounded image frame with lilac fill |
| `field` / `label` / `hint` | form inputs, labels, helper text |
| `chip` / `chip-active` / `badge` | filter chips, tags, small labels |
| `badge-wine` / `badge-green` / `badge-amber` / `badge-rose` / `badge-blue` | status pills, colour = meaning (see above) |
| `stat-card` + `stat-label` + `stat-value` | white card with a coloured 4px top border and a big coloured number (dashboards, admin) |
| `stat-wine` / `stat-green` / `stat-gold` / `stat-amber` / `stat-blue` / `stat-rose` | pick a stat card's colour (also used by `StatRow`) |
| `prose-post` | long-form article typography (markdown output) |

## 3. Components (`import { … } from "@/components/ui"`)

| Component | Use it for |
|---|---|
| `PageHero` | top of every inner page: breadcrumbs, eyebrow, H1, intro, actions and **media** (always pass a visual) |
| `Section` | standard section with eyebrow/title/intro/action; `tone="sand" \| "dark" \| "white"` |
| `Breadcrumbs` | trail + BreadcrumbList JSON-LD (Home is added for you) |
| `ProductCard` + `ProductGrid` | catalog items: 1:1 image, name, category, `price` (customer price, already marked up), unit, badges, `action` slot for "Add to quote" |
| `PriceTag` / `formatPrice` | any displayed price. Never pass vendor cost |
| `CategoryTile` | category entry points: photo tile (with `image`) or icon tile |
| `FaqList` | accordion FAQs + FAQPage JSON-LD (`schema={false}` if the page already emits FAQPage) |
| `StepFlow` | crawlable flowchart (ordered list) for processes, 3 to 5 steps |
| `Figure` | image + visible caption; `ratio="4/5"` to crop |
| `ArticleLayout` | guides, blog and SEO content pages: breadcrumbs, centred title, 16:9 hero, sticky TOC, sidebar |
| `QuoteCard` | sidebar CTA for content pages |
| `QuoteCta` | inset dark conversion card, near the end of a page |
| `Callout` | tips, notes and key takeaways inside content |
| `TrustBar` | four value props under a hero |
| `StatRow` | big numbers (real figures only) |
| `Icon` | 37 line icons (`chair`, `table`, `linen`, `plate`, `glass`, `flatware`, `tent`, `light`, `sofa`, `arch`, `floor`, `candle`, `chafer`, `heat`, `truck`, `quote`…) |
| `JsonLd` | any other schema.org block |

Older shared pieces still work and now match: `CallCta` (full-bleed dark band, wrap in `-mb-32` to sit on the
footer), `ProcessFlow`, `WaitlistForm`, `ChairArt`, `ChairCard`.

## 4. Page recipes

**Catalog category** (`/rentals/[category]`): `PageHero` (16:9 scene image from the render manifest) → chips for
filters → `ProductGrid` of `ProductCard` → `FaqList` → `QuoteCta`.

**Item page** (`/rentals/[category]/[item]`): `Breadcrumbs` → two columns: `media` 1:1 gallery | name (`display-2`),
`PriceTag size="lg"`, quantity + "Add to quote" (`btn-primary btn-lg`), spec list in a `well` → related
`ProductGrid` → `FaqList` → `QuoteCta`. Emit Product + Offer JSON-LD with the customer price.

**Content / SEO page**: `ArticleLayout` with `hero`, `toc` and `aside={<QuoteCard source="…" />}`; body in
`prose-post`, with at least one `Figure`, `StepFlow` or table, a `Callout`, and a `FaqList`. End with `QuoteCta`.

**Quote builder** (`/quote`): `field`/`label` inputs, `chip`/`chip-active` for selections, `ProductCard`-style
rows, a sticky `card` summary with `PriceTag` totals and a `btn-primary btn-lg` submit.

## 5. Imagery

- Product images: 1:1, warm light seamless backdrop (`#EFE9DF`), ~12% padding, under
  `public/rentals/<category>/<slug>.webp`, read through `src/data/rental-images.ts`.
- Scene images: 16:9 or 4:5 styled tablescapes. Current Blender scenes live in `src/lib/scenes.ts`
  (`scenes.blushGarden`, `scenes.midnightGold`, … and `sceneFor(slug)` for a stable fallback).
- Every image needs descriptive alt text that names what is in the frame and uses `site.name` where natural.
- The interactive 3D chair studio (`src/components/three`) uses the same light gallery look; re-render chair stills
  with `ALLOW_RENDER=1 npm run start` then `npm run render:chairs`.

## 6. UX checks (run before merging visual changes)

```bash
npm run build && npm run start          # in one shell
npm run audit:ux -- --out out/ux-audit  # screenshots at 390px + 1440px, axe-core, design lint
npx lighthouse http://localhost:3000/ --chrome-flags="--headless --no-sandbox"  # optional, CHROME_PATH=/opt/pw-browsers/...
```

Rules the audit enforces: zero serious axe violations (contrast, labels, focusable scroll regions), one H1, no
horizontal scroll at 390px, tap targets at least 24px (buttons are 44px via `btn`), body copy 16px+ on phones.
Sticky bottom bars on phones get `data-bottom-bar` so the chat button lifts above them.

## 7. Voice and honesty

Short, warm, specific. Lead with the answer. Prices are customer prices (vendor price + markup) and are labelled as
estimates until confirmed. No fake reviews, ratings or counts.
