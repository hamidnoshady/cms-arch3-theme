# Typography

How the theme loads, maps and applies type. The implementation is
[`src/lib/theme/fonts.ts`](../src/lib/theme/fonts.ts) (loading and the weight map) and
[`src/styles/typography.css`](../src/styles/typography.css) +
[`src/styles/tokens.css`](../src/styles/tokens.css) (roles and values).

## Families

| Locale | Family | Source | Weights |
| --- | --- | --- | --- |
| Persian (`fa`, default) | **Shazde** | Licensed Shazde Pro WOFF2, installed by the deployment under `public/fonts/shazde/` | 300–900 (the licensed family has no 100/200) |
| Persian fallback | **Vazirmatn Variable** | OFL, shipped in `public/fonts/` | 100–900, variable |
| English (`en`) | **Inter Variable** | OFL, shipped in `public/fonts/` | 100–900, variable |

`--font-fa` lists `'Shazde', 'Vazirmatn Variable', …`; `--font-en` lists Inter. English body
copy stays on Inter — Shazde's Latin glyphs are not used for English body text until
`ENGLISH_USES_BRAND_FONT` in `src/lib/theme/fonts.ts` is flipped after a Latin-cut review.

## Installed Shazde files and their real weights

The loader looks for exact filenames at build time; the physical cut placed in each slot
was verified against the font's `OS/2.usWeightClass` (see `public/fonts/shazde/README.md`):

| CSS weight | Installed file | Supplied cut | `usWeightClass` |
| --- | --- | --- | --- |
| 300 | `Shazde-Light.woff2` | Light | 300 |
| 400 | `Shazde-Regular.woff2` | Regular | 400 |
| 500 | `Shazde-Medium.woff2` | Medium | 500 |
| 600 | `Shazde-SemiBold.woff2` | SemiBold | 600 |
| 700 | `Shazde-Bold.woff2` | Bold | 700 |
| 800 | `Shazde-ExtraBold.woff2` | **UltraBold** | 800 |
| 900 | `Shazde-Black.woff2` | Black | 900 |

**Thin (100) and ExtraLight (200) do not exist in the licensed family.** The loader reports
them missing through its local diagnostics and one development-only console line; the health
route is intentionally limited to process readiness and has no font/CMS dependency. The
browser resolves a request below 300 to the nearest installed weight (Light 300).
No weight is ever synthesised, and no file is silently mapped onto another weight.

## Roles and values

Semantic tokens own every text treatment; components never declare raw `font-size` or
family stacks:

The [manifest](../eshobe.theme.json) groups 16 `responsiveFontSize` settings under
`category: "typography"`. Each `section` groups related controls in the CMS.
The defaults below are editor values in pixels (`unit: "px"`), not fixed sizes
on an untouched site. The theme keeps its fluid scale until a role changes.

| Section | Setting | CSS token | Desktop | Tablet | Mobile |
| --- | --- | --- | ---: | ---: | ---: |
| headings | `sizeDisplay` | `--text-display` | 68 | 48 | 36 |
| headings | `sizeTitle` | `--text-title` | 42 | 34 | 28 |
| headings | `sizeHeading` | `--text-heading` | 28 | 24 | 21 |
| headings | `sizeSubheading` | `--text-subheading` | 22 | 20 | 18 |
| body | `sizeLead` | `--text-body-lg` | 19 | 18 | 17 |
| body | `sizeBody` | `--text-body` | 16 | 16 | 16 |
| body | `sizeSummary` | `--text-summary` | 15 | 15 | 15 |
| interface | `sizeUi` | `--text-ui` | 14 | 14 | 14 |
| navigation | `sizeNav` | `--text-nav` | 14 | 14 | 14 |
| interface | `sizeButton` | `--text-button` | 14 | 14 | 14 |
| interface | `sizeCardTitle` | `--text-card-title` | 14 | 14 | 14 |
| navigation | `sizeHomeMenu` | `--text-home-menu` | 44 | 34 | 24 |
| navigation | `sizeMobileMenu` | `--text-mobile-menu` | 22 | 20 | 18 |
| metadata | `sizeLabel` | `--text-label` | 13 | 13 | 13 |
| metadata | `sizeMeta` | `--text-meta` | 13 | 13 | 13 |
| metadata | `sizeCaption` | `--text-caption` | 12 | 12 | 12 |

- Persian line height is 1.8 (1.85 for large body); English tightens it in
  `html[lang='en']`.
- Letter-spacing is pinned to `normal` on `html[lang='fa']`; label tracking is Latin-only.
- Dates and digits go through `@eshobe/site-runtime` formatters, and numeral strings are
  isolated per the locale helpers — no raw font family switching in components.

## Operator settings (size and weight)

Size and weight are adjustable per site from the theme settings in the CMS, without a
code change. The settings are declared in `eshobe.theme.json` and applied by
[`src/lib/theme/typography.ts`](../src/lib/theme/typography.ts):

### Responsive sizes

For example, saving `sizeTitle` as `{ "desktop": 46, "tablet": 36, "mobile": 30 }`
sets `--text-title` on `html:root` to `calc(46px * var(--size-locale, 1))`.
The desktop rule is the base (≥1024px). At tablet widths (768–1023px),
`max-width: 1023px` switches to 36px. On mobile (<768px), the later
`max-width: 767px` rule switches to 30px. Adjacent equal base sizes share a rule.

Each layer accepts finite numbers within the role's range; the renderer clamps
outliers. An explicit desktop value fills missing tablet and mobile sizes, and
an explicit tablet value fills a missing mobile size. Other gaps use the
corresponding manifest default or, for a locale, the resolved base size.

Use `locales.fa` or `locales.en` inside a role for language-specific sizes.
For example, adding `"locales": { "fa": { "mobile": 32 } }` to the title above
changes only Persian mobile titles. Language rules use `html[lang='fa']:root`
or `html[lang='en']:root` after the base rules. `sizeScaleFa` and `sizeScaleEn`
remain percentage controls for the whole language, including px overrides.
When all settings match their defaults, the renderer emits no extra CSS.

### Compatibility and weights

For compatibility with [eshobe-cms#209](https://github.com/hamidnoshady/eshobe-cms/issues/209),
[#210](https://github.com/hamidnoshady/eshobe-cms/issues/210) and
[#212](https://github.com/hamidnoshady/eshobe-cms/issues/212), the theme accepts
both responsive objects and legacy percentage scalars. A saved scalar `100`
means unchanged, never `100px`. Scalars are limited to 50–200%; for example,
`sizeTitle: 110` sets `--size-title` to `1.1`, preserving the fluid curve.

Weight controls accept 100–900 in steps of 100. Shazde has no 100/200 cuts,
so Persian text resolves those requests to 300.

New or changed settings appear in the CMS only after the theme package is re-synced from
GitHub and the site is redeployed.

## Loading

- `src/app/layout.tsx` emits the `@font-face` CSS by hand (a conditional
  `next/font/local` call would fail the build wherever the licensed files are absent) and
  preloads **one** Persian file (Regular, or the first installed Shazde weight) plus
  nothing else — never all nine weights.
- `font-display: swap`; the skeleton geometry reserves text space so a late font swap does
  not shift layout.
- Missing files never block a build: `fontReport()` is diagnostics, not a gate.

## Verification

- Browser: every installed `Shazde-*.woff2` loads (HTTP 200) and
  `getComputedStyle(body).fontFamily` starts with `Shazde` on the Persian site
  (2026-10-04, against the live `eshobe-cms` dev server).
- `fontReport()` remains a local diagnostic for partial installs; `/api/health` is kept
  process-only so deployment health never depends on fonts or the CMS.
- The scale/screenshots in `docs/QA.md` were captured on Vazirmatn before the licensed
  files were installed; the hero is re-checked after any weight-set change (see
  `docs/LIMITATIONS.md` §1).
