import { NextResponse, type NextRequest } from 'next/server'

import type {
  ContentTypeDefinitionDoc,
  RedirectDoc,
  TaxonomyDefinitionDoc,
} from '@/lib/cms/types'
import { matchCustomContentRoute } from '@/lib/routing/customContent'
import { matchRedirectRule, resolveRedirectTarget } from '@/lib/routing/redirects'

/**
 * Request-time routing facts that must be decided **before** the app streams.
 *
 * Why a proxy and not the page: with a `loading.tsx` boundary the app flushes an HTML
 * shell (200) before the page body resolves, and a `redirect()`/`notFound()` thrown
 * afterwards can no longer change the status code. Redirects and 404s are exactly the
 * cases where the status matters, so they are decided here, in front of the renderer:
 *
 *  - tenant-scoped `redirects` resolve first (308 Permanent Redirect, single hop, query
 *    preserved when target has none, bypassed in draft preview);
 *  - the CMS's reserved `/posts…` paths redirect (307) to this theme's `/blog…`;
 *  - `/home` redirects to `/`;
 *  - a locale prefix the deployment does not serve, or a generic path that matches
 *    neither a published CMS page nor a custom content type / taxonomy route, rewrites
 *    (status 404) to the theme's own 404 route — a real status with the designed page.
 *
 * Everything else is left alone and rendered by the app, which repeats the guards as a
 * second line of defence (`src/lib/cms/pageContext.ts`).
 */

const KNOWN_LOCALES = ['fa', 'en']
const SECTIONS = new Set(['about', 'blog', 'contact', 'education', 'projects', 'posts', 'search'])
const NOT_FOUND_ROUTE = '/arch-not-found'

const servedLocales = (): string[] => {
  const raw = process.env.ESHOBE_LOCALES
  const parsed = (raw ? raw.split(',') : KNOWN_LOCALES).map((value) => value.trim()).filter(Boolean)
  return parsed.length > 0 ? parsed : KNOWN_LOCALES
}

const defaultLocale = (): string => {
  const value = process.env.ESHOBE_DEFAULT_LOCALE?.trim()
  return value && value.length > 0 ? value : 'fa'
}

const isDevFixtures = (): boolean =>
  process.env.NODE_ENV !== 'production' && process.env.ESHOBE_DEV_FIXTURES === '1'

const cmsConfig = () => ({
  apiKey: process.env.ESHOBE_API_KEY ?? process.env.ESHOBE_SITE_API_KEY ?? null,
  cmsUrl: (process.env.ESHOBE_CMS_URL ?? process.env.ESHOBE_API_URL ?? '').replace(/\/+$/, '') || null,
})

const fetchCmsJson = async <T>(
  path: string,
  params: Record<string, string>,
): Promise<T | null> => {
  const { apiKey, cmsUrl } = cmsConfig()
  if (!cmsUrl) return null

  const url = new URL(`${cmsUrl}${path}`)
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value)

  try {
    const response = await fetch(url, {
      headers: {
        accept: 'application/json',
        ...(apiKey ? { authorization: `Bearer ${apiKey}` } : {}),
      },
      next: { revalidate: 30 },
      signal: AbortSignal.timeout(4000),
    })
    if (!response.ok) return null
    return (await response.json()) as T
  } catch {
    return null
  }
}

const fetchRedirects = async (): Promise<RedirectDoc[]> => {
  if (isDevFixtures()) {
    const { FIXTURE_REDIRECTS } = await import('@/lib/cms/fixtures.data')
    return FIXTURE_REDIRECTS as unknown as RedirectDoc[]
  }
  const data = await fetchCmsJson<{ docs?: RedirectDoc[] }>('/api/redirects', {
    depth: '1',
    limit: '500',
  })
  return data?.docs ?? []
}

const fetchCustomDefinitions = async (
  locale: string,
): Promise<{ contentTypes: ContentTypeDefinitionDoc[]; taxonomies: TaxonomyDefinitionDoc[] } | null> => {
  if (isDevFixtures()) {
    const { FIXTURE_CONTENT_TYPES, FIXTURE_TAXONOMIES } = await import('@/lib/cms/fixtures.data')
    return {
      contentTypes: FIXTURE_CONTENT_TYPES as unknown as ContentTypeDefinitionDoc[],
      taxonomies: FIXTURE_TAXONOMIES as unknown as TaxonomyDefinitionDoc[],
    }
  }
  const [typesRes, taxRes] = await Promise.all([
    fetchCmsJson<{ docs?: ContentTypeDefinitionDoc[] }>('/api/content-type-definitions', {
      depth: '0',
      fallbackLocale: 'false',
      limit: '100',
      locale,
    }),
    fetchCmsJson<{ docs?: TaxonomyDefinitionDoc[] }>('/api/taxonomy-definitions', {
      depth: '0',
      fallbackLocale: 'false',
      limit: '100',
      locale,
    }),
  ])
  if (!typesRes && !taxRes) return null
  return {
    contentTypes: typesRes?.docs ?? [],
    taxonomies: taxRes?.docs ?? [],
  }
}

/** `null` when the CMS cannot answer (then the app decides, not the proxy). */
const pageExists = async (slug: string, locale: string): Promise<boolean | null> => {
  if (isDevFixtures()) {
    const { FIXTURE_PAGES } = await import('@/lib/cms/fixtures.data')
    return FIXTURE_PAGES.some((page) => page.slug === slug)
  }

  const data = await fetchCmsJson<{ docs?: unknown[] }>('/api/pages', {
    fallbackLocale: 'false',
    limit: '1',
    locale,
    'where[_status][equals]': 'published',
    'where[slug][equals]': slug,
  })
  if (!data) return null
  return (data.docs?.length ?? 0) > 0
}

const customRouteMayExist = async (segments: string[], locale: string): Promise<boolean | null> => {
  const defs = await fetchCustomDefinitions(locale)
  if (!defs) return null
  const match = matchCustomContentRoute(segments, defs.contentTypes, defs.taxonomies)
  if (!match) return false

  // Archives always resolve when their definition exists; entries/terms are verified by CatchAllView
  // (and in dev fixtures we can also verify directly so 404 probes return a true 404).
  if (match.kind === 'contentArchive' || match.kind === 'taxonomyArchive') return true

  if (isDevFixtures()) {
    const { FIXTURE_CONTENT_ENTRIES, FIXTURE_TAXONOMY_TERMS } = await import('@/lib/cms/fixtures.data')
    if (match.kind === 'taxonomyTerm') {
      return FIXTURE_TAXONOMY_TERMS.some(
        (term) => term.taxonomy === match.taxonomy.id && term.slug === match.termSlug,
      )
    }
    if (match.kind === 'contentEntry') {
      return FIXTURE_CONTENT_ENTRIES.some(
        (entry) =>
          entry.status === 'published' &&
          entry.contentType === match.contentType.id &&
          (match.by === 'id' ? entry.id === match.key : entry.slug === match.key),
      )
    }
    if (match.kind === 'rootEntryCandidates') {
      return match.candidates.some((candidate) =>
        FIXTURE_CONTENT_ENTRIES.some(
          (entry) =>
            entry.status === 'published' &&
            entry.contentType === candidate.contentType.id &&
            (candidate.by === 'id' ? entry.id === match.key : entry.slug === match.key),
        ),
      )
    }
  }

  // Live CMS: let CatchAllView perform the authoritative entry/term lookup and return 404 if absent.
  return true
}

const withRouteHeaders = (request: NextRequest, locale: string, pathname: string): Headers => {
  const headers = new Headers(request.headers)
  headers.set('x-arch-locale', locale)
  headers.set('x-arch-pathname', pathname)
  return headers
}

const notFound = (request: NextRequest): NextResponse => {
  const url = request.nextUrl.clone()
  url.pathname = NOT_FOUND_ROUTE
  // A real 404 status with the theme's own designed page.
  return NextResponse.rewrite(url, { status: 404 })
}

const localizedPrefix = (prefix: null | string): string =>
  prefix && prefix !== defaultLocale() ? `/${prefix}` : ''

export const proxy = async (request: NextRequest): Promise<NextResponse> => {
  const { pathname, search } = request.nextUrl
  const isPreview = Boolean(process.env.ESHOBE_PREVIEW_SECRET)
  const segments = pathname.split('/').filter(Boolean)
  const [first] = segments

  const locales = servedLocales()
  const prefix = first && KNOWN_LOCALES.includes(first) ? first : null
  const locale = prefix && locales.includes(prefix) ? prefix : defaultLocale()
  const rest = prefix ? segments.slice(1) : segments

  // Per-site permanent redirects run before locale/content routing (bypassed in preview).
  if (!isPreview) {
    const redirects = await fetchRedirects()
    const localeStripPath = prefix ? `/${rest.join('/')}` : pathname
    const matched =
      matchRedirectRule(pathname, redirects) ??
      (prefix && locales.includes(prefix) ? matchRedirectRule(localeStripPath, redirects) : null)

    if (matched) {
      const target = resolveRedirectTarget(matched, {
        incomingPathname: pathname,
        incomingSearch: search,
        resolveReferenceHref: (reference) => {
          const doc = typeof reference.value === 'object' && reference.value ? reference.value : null
          const slug = doc?.slug?.trim()
          if (!slug) return null
          const base = localizedPrefix(prefix && locales.includes(prefix) ? prefix : null)
          if (reference.relationTo === 'posts') return `${base}/blog/${encodeURIComponent(slug)}`
          if (slug === 'home') return base || '/'
          return `${base}/${encodeURIComponent(slug)}`
        },
      })
      if (target) {
        const destination = /^https?:\/\//iu.test(target) ? target : new URL(target, request.url)
        return NextResponse.redirect(destination, 308)
      }
    }
  }

  // A locale the deployment does not serve is a 404, never a silent fallback.
  if (prefix && !locales.includes(prefix)) return notFound(request)

  const routeHeaders = (): Headers => withRouteHeaders(request, locale, pathname)

  // The CMS reserves `/posts…`; this theme's canonical blog lives at `/blog…`.
  if (rest[0] === 'posts') {
    const url = request.nextUrl.clone()
    const target = rest.slice(1).join('/')
    url.pathname = `${localizedPrefix(prefix)}/blog${target ? `/${target}` : ''}`
    return NextResponse.redirect(url, 307)
  }

  if (rest.length === 1 && rest[0] === 'home') {
    const url = request.nextUrl.clone()
    url.pathname = localizedPrefix(prefix) || '/'
    return NextResponse.redirect(url, 307)
  }

  // Unknown non-section routes: verify against published CMS pages AND custom content /
  // taxonomy routes before answering a real 404 status.
  if (rest.length === 1 && rest[0] && !SECTIONS.has(rest[0]) && !isPreview) {
    const slug = decodeURIComponent(rest[0])
    const exists = await pageExists(slug, locale)
    if (exists === false) {
      const customExists = await customRouteMayExist(rest, locale)
      if (customExists === false) return notFound(request)
    }
  } else if (rest.length > 1 && !SECTIONS.has(rest[0] ?? '') && !isPreview) {
    const customExists = await customRouteMayExist(rest, locale)
    if (customExists !== true) return notFound(request)
  }

  const response = NextResponse.next({ request: { headers: routeHeaders() } })
  if (process.env.ESHOBE_SHOWCASE === 'true') {
    response.headers.set('x-robots-tag', 'noindex, nofollow')
  }
  return response
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|api/|fonts/|favicon.ico|robots.txt|sitemap.xml|qa/).*)'],
}

export default proxy
