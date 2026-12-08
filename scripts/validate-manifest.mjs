import { readFileSync } from 'node:fs'

const fail = (message) => {
  console.error(`eshobe.theme.json: ${message}`)
  process.exitCode = 1
}

let manifest
try {
  manifest = JSON.parse(readFileSync(new URL('../eshobe.theme.json', import.meta.url), 'utf8'))
} catch (error) {
  fail(error instanceof Error ? error.message : 'is not valid JSON')
  process.exit()
}

const build = manifest.build
if (!build || typeof build !== 'object') fail('build must be an object')
if (!Number.isInteger(Number(build?.port)) || Number(build?.port) < 1 || Number(build?.port) > 65535) {
  fail('build.port must be an integer from 1 to 65535')
}
if (build?.healthCheckPath !== '/api/health') fail('build.healthCheckPath must be /api/health')
if (build?.buildPack !== 'dockerfile' || build?.dockerfileLocation !== 'Dockerfile') {
  fail('build must use the repository Dockerfile')
}

const deployment = manifest.deployment
const expectedImage = 'ghcr.io/hamidnoshady/cms-arch3-theme'
if (!deployment || typeof deployment !== 'object') fail('deployment must be an object')
if (deployment?.strategy !== 'registry_image') fail('deployment.strategy must be registry_image')
if (deployment?.registryProvider !== 'ghcr') fail('deployment.registryProvider must be ghcr')
if (deployment?.registryImageRepository !== expectedImage) {
  fail(`deployment.registryImageRepository must be ${expectedImage}`)
}
if (!['public', 'private'].includes(deployment?.registryVisibility)) {
  fail('deployment.registryVisibility must be public or private')
}

const SHOWCASE_DATASETS = { 'cafe-menu': 'store', architecture: 'portfolio', retail: 'store', portfolio: 'portfolio', business: 'business' }
if (!manifest.showcase || typeof manifest.showcase !== 'object') {
  fail('showcase.dataset is required for the automatic demo')
} else {
  const key = manifest.showcase.dataset
  if (typeof key !== 'string' || !/^[a-z][a-z0-9-]{0,60}$/.test(key)) fail('showcase.dataset is invalid')
  const expectedType = SHOWCASE_DATASETS[key]
  if (!expectedType) fail(`showcase.dataset ${key} is not a known dataset`)
  if (!Array.isArray(manifest.siteTypes) || !manifest.siteTypes.includes(expectedType)) {
    fail(`showcase.dataset ${key} requires siteTypes to include ${expectedType}`)
  }
}

if (!manifest.proxiesApi) fail('proxiesApi must be true for direct/Coolify deployments')
if (!manifest.settings || Array.isArray(manifest.settings) || typeof manifest.settings !== 'object') {
  fail('settings must be an object keyed by setting name')
} else {
  const entries = Object.entries(manifest.settings)
  if (entries.length > 50) fail(`settings exceeds 50-entry limit (${entries.length})`)
  const SETTING_TYPES = new Set(['boolean', 'number', 'select', 'text', 'responsiveFontSize'])
  const CATEGORIES = new Set(['typography', 'colors', 'layout', 'navigation', 'motion', 'advanced'])
  const SECTION_RE = /^[a-z][a-zA-Z0-9-]{0,31}$/
  const KEY_RE = /^[a-z][A-Za-z0-9]{0,63}$/
  const ALLOWED_LOCALES = new Set(['fa', 'en'])
  const ALLOWED_BREAKPOINTS = new Set(['desktop', 'tablet', 'mobile'])

  for (const [key, setting] of entries) {
    if (!KEY_RE.test(key)) fail(`setting key ${key} is invalid`)
    if (!setting || typeof setting !== 'object' || !SETTING_TYPES.has(setting.type)) {
      fail(`setting ${key} has unsupported type ${String(setting?.type)}`)
      continue
    }
    if (setting.category !== undefined && !CATEGORIES.has(setting.category)) {
      fail(`setting ${key} has unknown category ${String(setting.category)}`)
    }
    if (setting.section !== undefined && (typeof setting.section !== 'string' || !SECTION_RE.test(setting.section))) {
      fail(`setting ${key} has invalid section ${String(setting.section)}`)
    }
    if (setting.advanced !== undefined && typeof setting.advanced !== 'boolean') {
      fail(`setting ${key}.advanced must be boolean`)
    }
    if (setting.type === 'responsiveFontSize') {
      if (setting.unit !== undefined && setting.unit !== 'px') {
        fail(`setting ${key}.unit must be "px"`)
      }
      if (typeof setting.min !== 'number' || typeof setting.max !== 'number' || setting.min >= setting.max) {
        fail(`setting ${key} requires numeric min < max`)
      }
      const step = setting.step ?? 1
      if (typeof step !== 'number' || step < 0.5 || step > 50) {
        fail(`setting ${key}.step must be between 0.5 and 50`)
      }
      if (!setting.default || typeof setting.default !== 'object' || Array.isArray(setting.default)) {
        fail(`setting ${key}.default must be an object with desktop px`)
      } else {
        for (const bp of Object.keys(setting.default)) {
          if (!ALLOWED_BREAKPOINTS.has(bp)) fail(`setting ${key}.default has unknown breakpoint ${bp}`)
        }
        if (typeof setting.default.desktop !== 'number') {
          fail(`setting ${key}.default.desktop is required`)
        }
        for (const bp of ['desktop', 'tablet', 'mobile']) {
          const val = setting.default[bp]
          if (val === undefined) continue
          if (typeof val !== 'number' || !Number.isFinite(val) || val < setting.min || val > setting.max) {
            fail(`setting ${key}.default.${bp} (${val}) out of bounds [${setting.min}, ${setting.max}]`)
          }
        }
      }
      if (setting.locales !== undefined) {
        if (!Array.isArray(setting.locales) || setting.locales.some((loc) => !ALLOWED_LOCALES.has(loc))) {
          fail(`setting ${key}.locales must be a subset of ["fa", "en"]`)
        }
      }
      if (setting.options !== undefined) {
        fail(`setting ${key} (responsiveFontSize) must not declare options`)
      }
    }
  }
}

if (process.exitCode) process.exit(process.exitCode)
console.log('eshobe.theme.json is valid for the Eshobe registry-image contract')
