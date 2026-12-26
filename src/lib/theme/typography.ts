import type { Locale, ResponsiveFontSizeLayer, ResponsiveFontSizeSettingValue, ThemeSettingValue } from '@/lib/cms/types'

/**
 * Typography theme settings → CSS custom properties.
 *
 * Supports both:
 * 1. The CMS responsive typography standard (`type: "responsiveFontSize"`,
 *    manifest `contractVersion: 1`, `unit: "px"`): px values per breakpoint (`desktop` >= 1024px, `tablet`
 *    768–1023px, `mobile` < 768px) and optional per-locale overrides (`fa`, `en`).
 *    When edited away from the manifest default, overrides the role's `--text-*` custom
 *    property (multiplied by `--size-locale` so global locale scale still composes).
 * 2. Legacy percent scalars (`50–200`, `100` = unchanged) for backward compatibility
 *    with older CMS deployments. A scalar is never reinterpreted as px.
 *
 * Untouched sites (or settings equal to their manifest defaults) emit `''`, preserving
 * the exact fluid `clamp()` design scale from `tokens.css` with zero extra CSS.
 *
 * Every value is re-validated here and written as a bare finite number, so a stored
 * setting can never inject CSS even if the CMS returned unexpected data.
 */

export type SizeSetting = {
  cssVar: string
  defaultPx: ResponsiveFontSizeLayer
  key: string
  max: number
  min: number
  step: number
  textVar: string
}

export type WeightSetting = { cssVar: string; defaultWeight: number; key: string }

/** Legacy percent scale bounds; 100 = unchanged. */
export const SIZE_DEFAULT = 100
export const SIZE_MIN = 50
export const SIZE_MAX = 200

export const RESPONSIVE_TYPOGRAPHY_LOCALES = ['fa', 'en'] as const

export const SIZE_SETTINGS: readonly SizeSetting[] = [
  { key: 'sizeDisplay', cssVar: '--size-display', textVar: '--text-display', defaultPx: { desktop: 68, tablet: 48, mobile: 36 }, min: 24, max: 120, step: 1 },
  { key: 'sizeTitle', cssVar: '--size-title', textVar: '--text-title', defaultPx: { desktop: 42, tablet: 34, mobile: 28 }, min: 18, max: 80, step: 1 },
  { key: 'sizeHeading', cssVar: '--size-heading', textVar: '--text-heading', defaultPx: { desktop: 28, tablet: 24, mobile: 21 }, min: 16, max: 60, step: 1 },
  { key: 'sizeSubheading', cssVar: '--size-subheading', textVar: '--text-subheading', defaultPx: { desktop: 22, tablet: 20, mobile: 18 }, min: 14, max: 48, step: 1 },
  { key: 'sizeLead', cssVar: '--size-body-lg', textVar: '--text-body-lg', defaultPx: { desktop: 19, tablet: 18, mobile: 17 }, min: 13, max: 36, step: 1 },
  { key: 'sizeBody', cssVar: '--size-body', textVar: '--text-body', defaultPx: { desktop: 16, tablet: 16, mobile: 16 }, min: 12, max: 32, step: 1 },
  { key: 'sizeSummary', cssVar: '--size-summary', textVar: '--text-summary', defaultPx: { desktop: 15, tablet: 15, mobile: 15 }, min: 11, max: 28, step: 1 },
  { key: 'sizeUi', cssVar: '--size-ui', textVar: '--text-ui', defaultPx: { desktop: 14, tablet: 14, mobile: 14 }, min: 11, max: 28, step: 1 },
  { key: 'sizeNav', cssVar: '--size-nav', textVar: '--text-nav', defaultPx: { desktop: 14, tablet: 14, mobile: 14 }, min: 11, max: 28, step: 1 },
  { key: 'sizeButton', cssVar: '--size-button', textVar: '--text-button', defaultPx: { desktop: 14, tablet: 14, mobile: 14 }, min: 11, max: 28, step: 1 },
  { key: 'sizeCardTitle', cssVar: '--size-card-title', textVar: '--text-card-title', defaultPx: { desktop: 14, tablet: 14, mobile: 14 }, min: 11, max: 32, step: 1 },
  { key: 'sizeHomeMenu', cssVar: '--size-home-menu', textVar: '--text-home-menu', defaultPx: { desktop: 44, tablet: 34, mobile: 24 }, min: 16, max: 80, step: 1 },
  { key: 'sizeMobileMenu', cssVar: '--size-mobile-menu', textVar: '--text-mobile-menu', defaultPx: { desktop: 22, tablet: 20, mobile: 18 }, min: 14, max: 44, step: 1 },
  { key: 'sizeLabel', cssVar: '--size-label', textVar: '--text-label', defaultPx: { desktop: 13, tablet: 13, mobile: 13 }, min: 10, max: 24, step: 1 },
  { key: 'sizeMeta', cssVar: '--size-meta', textVar: '--text-meta', defaultPx: { desktop: 13, tablet: 13, mobile: 13 }, min: 10, max: 24, step: 1 },
  { key: 'sizeCaption', cssVar: '--size-caption', textVar: '--text-caption', defaultPx: { desktop: 12, tablet: 12, mobile: 12 }, min: 10, max: 24, step: 1 },
]

/** Whole-scale multipliers per language, applied on top of every role. */
export const LOCALE_SIZE_SETTINGS = [
  { key: 'sizeScaleFa', locale: 'fa' },
  { key: 'sizeScaleEn', locale: 'en' },
] as const

/** Defaults mirror the applied weights in `tokens.css`. */
export const WEIGHT_SETTINGS: readonly WeightSetting[] = [
  { key: 'weightDisplay', cssVar: '--weight-display', defaultWeight: 500 },
  { key: 'weightTitle', cssVar: '--weight-title', defaultWeight: 500 },
  { key: 'weightHeading', cssVar: '--weight-heading', defaultWeight: 500 },
  { key: 'weightBody', cssVar: '--weight-body', defaultWeight: 400 },
  { key: 'weightSummary', cssVar: '--weight-summary', defaultWeight: 300 },
  { key: 'weightUi', cssVar: '--weight-ui', defaultWeight: 500 },
  { key: 'weightNav', cssVar: '--weight-nav', defaultWeight: 500 },
  { key: 'weightButton', cssVar: '--weight-button', defaultWeight: 500 },
  { key: 'weightCardTitle', cssVar: '--weight-card-title', defaultWeight: 500 },
  { key: 'weightHomeMenu', cssVar: '--weight-home-menu', defaultWeight: 300 },
  { key: 'weightMobileMenu', cssVar: '--weight-mobile-menu', defaultWeight: 500 },
  { key: 'weightLabel', cssVar: '--weight-label', defaultWeight: 500 },
  { key: 'weightMeta', cssVar: '--weight-meta', defaultWeight: 400 },
  { key: 'weightStrong', cssVar: '--weight-strong', defaultWeight: 600 },
]

export const TYPOGRAPHY_SETTING_KEYS: readonly string[] = [
  ...SIZE_SETTINGS.map((setting) => setting.key),
  ...LOCALE_SIZE_SETTINGS.map((setting) => setting.key),
  ...WEIGHT_SETTINGS.map((setting) => setting.key),
]

type Settings = Record<string, ThemeSettingValue> | null | undefined

const numeric = (value: unknown): null | number => {
  const parsed = typeof value === 'number' ? value : typeof value === 'string' && value.trim() ? Number(value) : NaN
  return Number.isFinite(parsed) ? parsed : null
}

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === 'object' && !Array.isArray(value)

/** A legacy percent setting as a multiplier, or null when unset or at 100%. */
const sizeFactor = (value: unknown): null | number => {
  if (isPlainObject(value)) return null
  const percent = numeric(value)
  if (percent === null) return null
  const clamped = Math.min(SIZE_MAX, Math.max(SIZE_MIN, percent))
  if (clamped === SIZE_DEFAULT) return null
  return Math.round(clamped * 100) / 10000
}

/** Strict finite px value clamped to the role's declared `[min, max]` range. */
const pxValue = (value: unknown, min: number, max: number): null | number => {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null
  const clamped = Math.min(max, Math.max(min, value))
  return Math.round(clamped * 100) / 100
}

const resolveLayer = (
  raw: Record<string, unknown>,
  fallback: ResponsiveFontSizeLayer,
  min: number,
  max: number,
): null | ResponsiveFontSizeLayer => {
  const desktopExplicit = pxValue(raw.desktop, min, max)
  const tabletExplicit = pxValue(raw.tablet, min, max)
  const mobileExplicit = pxValue(raw.mobile, min, max)
  if (desktopExplicit === null && tabletExplicit === null && mobileExplicit === null) return null

  const desktop = desktopExplicit ?? fallback.desktop
  const tablet = tabletExplicit ?? (desktopExplicit ?? fallback.tablet)
  const mobile = mobileExplicit ?? (tabletExplicit ?? desktopExplicit ?? fallback.mobile)
  return { desktop, mobile, tablet }
}

const layersEqual = (a: ResponsiveFontSizeLayer, b: ResponsiveFontSizeLayer): boolean =>
  a.desktop === b.desktop && a.tablet === b.tablet && a.mobile === b.mobile

const pxDecl = (textVar: string, px: number): string =>
  `${textVar}:calc(${px}px * var(--size-locale, 1))`

/** A weight setting, or null when unset, at its default, or not a 100–900 step. */
const weightValue = (value: unknown, fallback: number): null | number => {
  const weight = numeric(value)
  if (weight === null || weight < 100 || weight > 900 || weight % 100 !== 0) return null
  return weight === fallback ? null : weight
}

/**
 * The declarations for the operator's typography settings. `html:root` outranks the
 * plain `:root` in `tokens.css`, so the result wins wherever the `<style>` lands.
 * Returns an empty string when every setting is at its default.
 */
export const typographyCss = (settings: Settings): string => {
  const values = settings ?? {}
  const root: string[] = []
  const tabletRoot: string[] = []
  const mobileRoot: string[] = []
  const localeDesktop: Record<Locale, string[]> = { en: [], fa: [] }
  const localeTablet: Record<Locale, string[]> = { en: [], fa: [] }
  const localeMobile: Record<Locale, string[]> = { en: [], fa: [] }

  for (const spec of SIZE_SETTINGS) {
    const raw = values[spec.key]
    if (isPlainObject(raw)) {
      const typed = raw as ResponsiveFontSizeSettingValue
      const base = resolveLayer(typed as Record<string, unknown>, spec.defaultPx, spec.min, spec.max)
      const effectiveBase = base ?? spec.defaultPx
      const baseChanged = base !== null && !layersEqual(base, spec.defaultPx)

      if (baseChanged) {
        root.push(pxDecl(spec.textVar, base.desktop))
        if (base.tablet !== base.desktop) tabletRoot.push(pxDecl(spec.textVar, base.tablet))
        if (base.mobile !== base.tablet) mobileRoot.push(pxDecl(spec.textVar, base.mobile))
      }

      if (isPlainObject(typed.locales)) {
        for (const locale of RESPONSIVE_TYPOGRAPHY_LOCALES) {
          const rawLocale = typed.locales[locale]
          if (!isPlainObject(rawLocale)) continue
          const resolvedLocale = resolveLayer(rawLocale as Record<string, unknown>, effectiveBase, spec.min, spec.max)
          if (!resolvedLocale || layersEqual(resolvedLocale, effectiveBase)) continue
          localeDesktop[locale].push(pxDecl(spec.textVar, resolvedLocale.desktop))
          if (resolvedLocale.tablet !== resolvedLocale.desktop || baseChanged) {
            localeTablet[locale].push(pxDecl(spec.textVar, resolvedLocale.tablet))
          }
          if (resolvedLocale.mobile !== resolvedLocale.tablet || baseChanged) {
            localeMobile[locale].push(pxDecl(spec.textVar, resolvedLocale.mobile))
          }
        }
      }
      continue
    }

    // Legacy percent scalar path (older CMS deployments or pre-migration settings).
    const factor = sizeFactor(raw)
    if (factor !== null) root.push(`${spec.cssVar}:${factor}`)
  }

  for (const { cssVar, defaultWeight, key } of WEIGHT_SETTINGS) {
    const weight = weightValue(values[key], defaultWeight)
    if (weight !== null) root.push(`${cssVar}:${weight}`)
  }

  const rules: string[] = []
  if (root.length) rules.push(`html:root{${root.join(';')}}`)
  if (tabletRoot.length) rules.push(`@media (max-width:1023px){html:root{${tabletRoot.join(';')}}}`)
  if (mobileRoot.length) rules.push(`@media (max-width:767px){html:root{${mobileRoot.join(';')}}}`)

  for (const { key, locale } of LOCALE_SIZE_SETTINGS) {
    const factor = sizeFactor(values[key])
    if (factor !== null) localeDesktop[locale].unshift(`--size-locale:${factor}`)
  }

  for (const locale of RESPONSIVE_TYPOGRAPHY_LOCALES) {
    if (localeDesktop[locale].length) {
      rules.push(`html[lang='${locale}']:root{${localeDesktop[locale].join(';')}}`)
    }
    if (localeTablet[locale].length) {
      rules.push(`@media (max-width:1023px){html[lang='${locale}']:root{${localeTablet[locale].join(';')}}}`)
    }
    if (localeMobile[locale].length) {
      rules.push(`@media (max-width:767px){html[lang='${locale}']:root{${localeMobile[locale].join(';')}}}`)
    }
  }

  return rules.join('')
}
