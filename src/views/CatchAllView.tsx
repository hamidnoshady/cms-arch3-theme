import type { Metadata } from 'next'
import { notFound, redirect } from 'next/navigation'

import { getPageBySlug, getSiteOrNull } from '@/lib/cms/endpoints'
import { loadPageContext } from '@/lib/cms/pageContext'
import { canonicalRedirect } from '@/lib/routing/canonical'
import { href } from '@/lib/routing/locale'
import { resolveThemeRoute } from '@/lib/routing/resolve'
import type { Locale } from '@/lib/cms/types'
import {
  CustomContentArchiveView,
  CustomContentEntryView,
  TaxonomyArchiveView,
  TaxonomyTermView,
  customContentMetadata,
  resolveCustomContent,
} from '@/views/CustomContentView'
import { PageView } from '@/views/PageView'
import { StateView } from '@/views/StateView'

/**
 * The catch-all resolves everything that is not a fixed section route: CMS pages, the
 * CMS's reserved `/posts…` paths (aliased onto the theme's `/blog`), canonical-URL
 * redirects for bound pages reached through their own slug, and custom content types &
 * taxonomies (`/{archiveSlug}`, entry permalink templates, `/{taxonomyArchive}`,
 * `/{taxonomyArchive}/{term}`).
 */
export const CatchAllView = async ({
  locale,
  page = 1,
  segments,
}: {
  locale: Locale
  page?: number
  segments: string[]
}) => {
  const site = await getSiteOrNull()
  if (!site) return <StateView locale={locale} outcome={{ ok: false, state: 'unreachable' }} />

  const route = resolveThemeRoute(segments, site)

  if (route.kind === 'alias') redirect(href(route.to, locale, site))

  if (route.kind === 'page') {
    const ctx = await contextFor(locale, route.slug)
    const target = await canonicalRedirect(route, ctx)
    if (target) redirect(target)
    const cmsPage = await getPageBySlug(route.slug, locale, ctx.draft)
    if (cmsPage) return <PageView locale={locale} slug={route.slug} />
    // On a CMS-page miss, check custom content types & taxonomies before 404ing.
    return renderCustomOrNotFound(locale, segments, page)
  }

  // Sections reached through the catch-all (should be handled by their own route files)
  // are redirected so there is exactly one URL shape per section.
  const sectionPath =
    route.kind === 'projects'
      ? '/projects'
      : route.kind === 'education'
        ? '/education'
        : route.kind === 'blog'
          ? '/blog'
          : route.kind === 'about'
            ? '/about'
            : route.kind === 'contact'
              ? '/contact'
              : route.kind === 'search'
                ? '/search'
                : null

  if (sectionPath) redirect(href(sectionPath, locale, site))
  if (route.kind === 'home') redirect(href('/', locale, site))

  return renderCustomOrNotFound(locale, segments, page)
}

const renderCustomOrNotFound = async (locale: Locale, segments: string[], page: number) => {
  const path = `/${segments.join('/')}`
  const outcome = await loadPageContext(locale, path)
  if (!outcome.ok) return <StateView locale={locale} outcome={outcome} />

  const resolved = await resolveCustomContent(segments, locale, outcome.ctx.draft)
  if (!resolved) notFound()

  if (resolved.kind === 'contentArchive') {
    return <CustomContentArchiveView contentType={resolved.contentType} ctx={outcome.ctx} page={page} />
  }
  if (resolved.kind === 'contentEntry') {
    return <CustomContentEntryView contentType={resolved.contentType} ctx={outcome.ctx} entry={resolved.entry} />
  }
  if (resolved.kind === 'taxonomyArchive') {
    return <TaxonomyArchiveView ctx={outcome.ctx} taxonomy={resolved.taxonomy} />
  }
  return <TaxonomyTermView ctx={outcome.ctx} taxonomy={resolved.taxonomy} term={resolved.term} />
}

const contextFor = async (locale: Locale, slug: string) => {
  const { getSiteContext } = await import('@/lib/cms/context')
  return getSiteContext(locale, `/${slug}`)
}

/**
 * Metadata runs **before** the streamed shell is flushed, so this is the one place a
 * missing document can still produce a real HTTP 404 instead of a soft 200.
 */
export const catchAllMetadata = async (locale: Locale, segments: string[]): Promise<Metadata> => {
  const site = await getSiteOrNull()
  if (!site) return { robots: { follow: false, index: false } }
  const route = resolveThemeRoute(segments, site)

  if (route.kind === 'page') {
    const ctx = await contextFor(locale, route.slug)
    const page = await getPageBySlug(route.slug, locale, ctx.draft)
    if (page) return { title: page.title }
  } else if (route.kind !== 'notFound') {
    return { robots: { follow: false, index: true } }
  }

  const outcome = await loadPageContext(locale, `/${segments.join('/')}`)
  if (!outcome.ok) return { robots: { follow: false, index: false } }
  const resolved = await resolveCustomContent(segments, locale, outcome.ctx.draft)
  if (!resolved) notFound()
  return customContentMetadata(resolved, outcome.ctx)
}
