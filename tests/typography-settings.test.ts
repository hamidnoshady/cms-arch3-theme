import { readFileSync } from 'node:fs'

import { describe, expect, it } from 'vitest'

import type { ResponsiveFontSizeSettingValue, ThemeSettingValue } from '@/lib/cms/types'
import {
  LOCALE_SIZE_SETTINGS,
  SIZE_DEFAULT,
  SIZE_SETTINGS,
  TYPOGRAPHY_SETTING_KEYS,
  typographyCss,
  WEIGHT_SETTINGS,
} from '@/lib/theme/typography'

type Setting = {
  category?: string
  default: ThemeSettingValue
  locales?: string[]
  max?: number
  min?: number
  options?: { value: string }[]
  section?: string
  step?: number
  type: string
  unit?: string
}

const manifest = JSON.parse(readFileSync(new URL('../eshobe.theme.json', import.meta.url), 'utf8')) as {
  settings: Record<string, Setting>
}
const tokens = readFileSync(new URL('../src/styles/tokens.css', import.meta.url), 'utf8')

describe('typography settings', () => {
  it('declares every setting the code reads, with responsiveFontSize for roles and defaults that change nothing', () => {
    for (const key of TYPOGRAPHY_SETTING_KEYS) expect(manifest.settings[key], key).toBeDefined()
    for (const spec of SIZE_SETTINGS) {
      expect(manifest.settings[spec.key]).toMatchObject({
        category: 'typography',
        default: spec.defaultPx,
        locales: ['fa', 'en'],
        max: spec.max,
        min: spec.min,
        step: spec.step,
        type: 'responsiveFontSize',
        unit: 'px',
      })
    }
    for (const { key } of LOCALE_SIZE_SETTINGS) {
      expect(manifest.settings[key]).toMatchObject({ type: 'number', default: SIZE_DEFAULT, min: 50, max: 200 })
    }
    for (const { defaultWeight, key } of WEIGHT_SETTINGS) {
      const setting = manifest.settings[key]!
      expect(setting.type).toBe('select')
      expect(setting.default).toBe(String(defaultWeight))
      expect(setting.options!.map((option) => option.value)).toEqual(['100', '200', '300', '400', '500', '600', '700', '800', '900'])
    }
  })

  it('drives variables the tokens actually read', () => {
    expect(tokens).toContain('var(--size-locale, 1)')
    for (const { cssVar, textVar } of SIZE_SETTINGS) {
      expect(tokens, cssVar).toContain(`var(${cssVar}, 1)`)
      expect(tokens, textVar).toContain(`${textVar}:`)
    }
    for (const { cssVar } of WEIGHT_SETTINGS) expect(tokens, cssVar).toMatch(new RegExp(`${cssVar}:`, 'u'))
  })

  it('emits nothing for an untouched site or manifest defaults', () => {
    expect(typographyCss(null)).toBe('')
    expect(typographyCss({})).toBe('')
    const defaults = Object.fromEntries(
      TYPOGRAPHY_SETTING_KEYS.map((key) => [key, manifest.settings[key]!.default]),
    )
    expect(typographyCss(defaults)).toBe('')
  })

  it('emits responsive px overrides across desktop, tablet, mobile, and locale layers', () => {
    const title: ResponsiveFontSizeSettingValue = {
      desktop: 52,
      locales: {
        en: { desktop: 46, mobile: 30 },
        fa: { desktop: 56, mobile: 34, tablet: 42 },
      },
      mobile: 32,
      tablet: 40,
    }
    const css = typographyCss({ sizeTitle: title })
    expect(css).toContain('html:root{--text-title:calc(52px * var(--size-locale, 1))}')
    expect(css).toContain('@media (max-width:1023px){html:root{--text-title:calc(40px * var(--size-locale, 1))}}')
    expect(css).toContain('@media (max-width:767px){html:root{--text-title:calc(32px * var(--size-locale, 1))}}')
    expect(css).toContain("html[lang='fa']:root{--text-title:calc(56px * var(--size-locale, 1))}")
    expect(css).toContain("@media (max-width:1023px){html[lang='fa']:root{--text-title:calc(42px * var(--size-locale, 1))}}")
    expect(css).toContain("@media (max-width:767px){html[lang='fa']:root{--text-title:calc(34px * var(--size-locale, 1))}}")
    expect(css).toContain("html[lang='en']:root{--text-title:calc(46px * var(--size-locale, 1))}")
    expect(css).toContain("@media (max-width:767px){html[lang='en']:root{--text-title:calc(30px * var(--size-locale, 1))}}")
  })

  it('preserves legacy percent scalars as multipliers (never reinterpreting percent as px)', () => {
    const css = typographyCss({ sizeTitle: 120, sizeNav: '90', weightTitle: '700', sizeScaleFa: 110, sizeScaleEn: 100 })
    expect(css).toBe("html:root{--size-title:1.2;--size-nav:0.9;--weight-title:700}html[lang='fa']:root{--size-locale:1.1}")
    expect(css).not.toContain('px')
  })

  it('rejects malicious or out-of-range inputs and clamps numeric bounds safely', () => {
    const css = typographyCss({
      sizeBody: '1;}body{display:none',
      sizeCaption: 10,
      sizeHeading: { desktop: 999, mobile: 2 } as ResponsiveFontSizeSettingValue,
      sizeTitle: 999,
      weightBody: '450',
      weightMeta: 'bold',
      weightStrong: 1000,
    })
    expect(css).not.toContain('display:none')
    expect(css).toContain('--size-title:2')
    expect(css).toContain('--size-caption:0.5')
    // sizeHeading min=16, max=60
    expect(css).toContain('--text-heading:calc(60px * var(--size-locale, 1))')
    expect(css).toContain('@media (max-width:767px){html:root{--text-heading:calc(16px * var(--size-locale, 1))}}')
  })

  it('wires the horizontal home menu to the typography tokens', () => {
    const components = readFileSync(new URL('../src/styles/components.css', import.meta.url), 'utf8')
    const label = components.match(/\n {2}\.home-hmenu__label \{([^}]*)\}/)![1]!
    expect(label).toContain('var(--size-home-menu, 1)')
    expect(label).toContain('var(--size-locale, 1)')
    expect(label).toContain('var(--weight-home-menu)')
  })
})
