import type { LinkReference, RedirectDoc } from '@/lib/cms/types'

/**
 * Pure per-site redirect matching and target resolution (`redirects` collection).
 *
 * Rules mirrored from `docs/themes/cms-api.md` §6 (`redirects`) and `docs/themes/standard.md` §4.6:
 * - Normalize incoming and rule `from` paths (leading `/`, no query/hash, no trailing
 *   slash except `/` itself).
 * - Match the normalized path; follow exactly one hop per request.
 * - Ignore exact self-rules (`from === normalizedTarget`).
 * - Preserve the incoming query string when the resolved target has none.
 * - Reject unsafe custom schemes (`javascript:`, `data:`, protocol-relative `//…`)
 *   and characters that URL parsers could strip or treat as path separators.
 */

const UNSAFE_REDIRECT_CHAR = /[\p{Cc}\s\\]/u

export const normalizeRedirectPath = (raw: string): null | string => {
  if (UNSAFE_REDIRECT_CHAR.test(raw)) return null
  const withoutHash = raw.split('#')[0] ?? ''
  const withoutQuery = withoutHash.split('?')[0] ?? ''
  const collapsed = withoutQuery.replace(/\/{2,}/g, '/')
  const withLeading = collapsed.startsWith('/') ? collapsed : `/${collapsed}`
  if (withLeading.length > 1 && withLeading.endsWith('/')) {
    return withLeading.slice(0, -1)
  }
  return withLeading || '/'
}

const safeDecode = (path: string): string => {
  try {
    return decodeURIComponent(path)
  } catch {
    return path
  }
}

export const matchRedirectRule = (
  pathname: string,
  rules: readonly RedirectDoc[],
): RedirectDoc | null => {
  if (rules.length === 0) return null
  const normalized = normalizeRedirectPath(pathname)
  if (normalized === null) return null
  const decoded = normalizeRedirectPath(safeDecode(pathname))

  for (const rule of rules) {
    if (!rule || typeof rule.from !== 'string' || !rule.from) continue
    const ruleFrom = normalizeRedirectPath(rule.from)
    if (ruleFrom === null) continue
    if (ruleFrom === normalized || ruleFrom === decoded) return rule
    if (decoded !== null && normalizeRedirectPath(safeDecode(ruleFrom)) === decoded) return rule
  }
  return null
}

const isSafeAbsoluteHttp = (value: string): boolean => {
  try {
    const parsed = new URL(value)
    return parsed.protocol === 'http:' || parsed.protocol === 'https:'
  } catch {
    return false
  }
}

const appendQueryIfAbsent = (target: string, incomingSearch: string): string => {
  const search = incomingSearch.startsWith('?') ? incomingSearch : incomingSearch ? `?${incomingSearch}` : ''
  if (!search) return target
  const [beforeHash, hash] = target.split('#')
  if ((beforeHash ?? '').includes('?')) return target
  return `${beforeHash}${search}${hash !== undefined ? `#${hash}` : ''}`
}

export const resolveCustomRedirectUrl = (
  value: null | string | undefined,
  incomingPathname: string,
  incomingSearch = '',
): null | string => {
  if (!value || UNSAFE_REDIRECT_CHAR.test(value)) return null

  if (/^https?:\/\//iu.test(value)) {
    if (!isSafeAbsoluteHttp(value)) return null
    return appendQueryIfAbsent(value, incomingSearch)
  }

  // Reject protocol-relative URLs and non-http schemes (javascript:, data:, mailto:, etc.)
  if (value.startsWith('//') || /^[a-zA-Z][a-zA-Z\d+.-]*:/u.test(value)) {
    return null
  }

  const [beforeHash, hash] = value.split('#')
  const [pathPart, queryPart] = (beforeHash ?? '').split('?')
  const normalizedTarget = normalizeRedirectPath(pathPart ?? '/')
  const normalizedIncoming = normalizeRedirectPath(incomingPathname)
  if (normalizedTarget === null || normalizedIncoming === null) return null

  // Ignore exact self-rules so a misconfigured redirect cannot loop.
  if (normalizedTarget === normalizedIncoming && !queryPart) return null

  const rebuilt = `${normalizedTarget}${queryPart ? `?${queryPart}` : ''}${hash !== undefined ? `#${hash}` : ''}`
  return appendQueryIfAbsent(rebuilt, incomingSearch)
}

export type ResolveRedirectOptions = {
  incomingPathname: string
  incomingSearch?: string
  resolveReferenceHref?: (reference: LinkReference) => null | string
}

export const resolveRedirectTarget = (
  rule: RedirectDoc,
  options: ResolveRedirectOptions,
): null | string => {
  const to = rule.to
  if (!to) return null
  const incomingSearch = options.incomingSearch ?? ''

  const isReference = to.type === 'reference' || (!to.type && Boolean(to.reference))
  if (isReference) {
    if (!to.reference || !options.resolveReferenceHref) return null
    const resolved = options.resolveReferenceHref(to.reference)
    if (!resolved) return null
    return resolveCustomRedirectUrl(resolved, options.incomingPathname, incomingSearch)
  }

  return resolveCustomRedirectUrl(to.url, options.incomingPathname, incomingSearch)
}
