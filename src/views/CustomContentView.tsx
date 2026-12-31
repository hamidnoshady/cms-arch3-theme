import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'

import { RichText } from '@/components/blocks/RichText'
import { CommentsSection } from '@/components/comments/CommentsSection'
import { ContentContainer } from '@/components/design/Container'
import { Pagination } from '@/components/design/Pagination'
import { Rule } from '@/components/design/Rule'
import { SectionHeader } from '@/components/design/SectionHeader'
import { FramedMedia } from '@/components/media/CmsImage'
import { Gallery } from '@/components/media/Gallery'
import { EmptyState } from '@/components/states/States'
import type { SiteContext } from '@/lib/cms/context'
import {
  getCommentsForTarget,
  getContentEntries,
  getContentEntryById,
  getContentEntryBySlug,
  getContentRelations,
  getContentTypeDefinitions,
  getEntryTermRelations,
  getTaxonomyDefinitions,
  getTaxonomyTerms,
} from '@/lib/cms/endpoints'
import type {
  ContentEntryDoc,
  ContentFieldSchema,
  ContentRelationDoc,
  ContentTypeDefinitionDoc,
  Locale,
  Media,
  MediaRef,
  TaxonomyDefinitionDoc,
  TaxonomyTermDoc,
} from '@/lib/cms/types'
import { sectionLabel, type Crumb } from '@/lib/routing/breadcrumbs'
import {
  customContentArchivePath,
  customContentEntryPath,
  matchCustomContentRoute,
  taxonomyArchivePath,
  taxonomyTermPath,
} from '@/lib/routing/customContent'
import { referenceHref } from '@/lib/routing/links'
import { href } from '@/lib/routing/locale'
import { THEME_ROUTES } from '@/lib/routing/paths'
import { safeCustomUrl } from '@/lib/routing/safeUrl'
import { formatNumber } from '@/lib/runtime'
import { metadataFor } from '@/lib/seo/metadata'
import { labels as dictionary } from '@/lib/theme/labels'
import { dateText } from '@/lib/utils/dates'
import { isMedia, lightboxItem, type LightboxItem } from '@/lib/utils/media'
import { InteriorPage } from '@/views/InteriorPage'

/**
 * Custom content types & taxonomies renderer (`content-type-definitions`,
 * `content-entries`, `taxonomy-definitions`, `taxonomy-terms`, `entry-term-relations`,
 * `content-relations`).
 *
 * Keeps the exact architectural hairline grammar: square corners, pure white canvas,
 * black ink, logical utilities only, `dateText` / `formatNumber` formatting, and zero
 * raw HTML injection (`preservedHtml` is always rendered as plain text).
 */

const PAGE_LIMIT = 12

const idOf = (value: unknown): null | string => {
  if (!value) return null
  if (typeof value === 'string') return value
  if (typeof value === 'object' && 'id' in (value as Record<string, unknown>)) {
    const id = (value as { id?: unknown }).id
    return typeof id === 'string' || typeof id === 'number' ? String(id) : null
  }
  return null
}

const typePluralLabel = (def: ContentTypeDefinitionDoc): string =>
  (def.pluralLabel ?? def.label ?? def.singularLabel ?? def.key).trim()

const taxonomyPluralLabel = (def: TaxonomyDefinitionDoc): string =>
  (def.pluralLabel ?? def.label ?? def.singularLabel ?? def.key).trim()

const homeCrumb = (ctx: SiteContext): Crumb => ({
  href: href(THEME_ROUTES.home, ctx.locale, ctx.site),
  label: sectionLabel('home', ctx.locale),
})

export type ResolvedCustomContent =
  | { kind: 'contentArchive'; contentType: ContentTypeDefinitionDoc }
  | { kind: 'contentEntry'; contentType: ContentTypeDefinitionDoc; entry: ContentEntryDoc }
  | { kind: 'taxonomyArchive'; taxonomy: TaxonomyDefinitionDoc }
  | { kind: 'taxonomyTerm'; taxonomy: TaxonomyDefinitionDoc; term: TaxonomyTermDoc }

export const resolveCustomContent = async (
  segments: readonly string[],
  locale: Locale,
  draft = false,
): Promise<null | ResolvedCustomContent> => {
  const [contentTypes, taxonomies] = await Promise.all([
    getContentTypeDefinitions(locale),
    getTaxonomyDefinitions(locale),
  ])
  const match = matchCustomContentRoute(segments, contentTypes, taxonomies)
  if (!match) return null

  if (match.kind === 'contentArchive') {
    return { contentType: match.contentType, kind: 'contentArchive' }
  }

  if (match.kind === 'taxonomyArchive') {
    return { kind: 'taxonomyArchive', taxonomy: match.taxonomy }
  }

  if (match.kind === 'taxonomyTerm') {
    const terms = await getTaxonomyTerms(locale, {
      limit: 1,
      where: {
        and: [
          { taxonomy: { equals: match.taxonomy.id } },
          { slug: { equals: match.termSlug } },
        ],
      },
    })
    const term = terms[0]
    if (!term) return null
    return { kind: 'taxonomyTerm', taxonomy: match.taxonomy, term }
  }

  if (match.kind === 'contentEntry') {
    const entry =
      match.by === 'id'
        ? await getContentEntryById(match.key, locale, draft)
        : await getContentEntryBySlug(match.contentType.id, match.key, locale, draft)
    if (!entry) return null
    const entryTypeId = idOf(entry.contentType)
    if (entryTypeId && entryTypeId !== String(match.contentType.id)) return null
    return { contentType: match.contentType, entry, kind: 'contentEntry' }
  }

  if (match.kind === 'rootEntryCandidates') {
    for (const candidate of match.candidates) {
      const entry =
        candidate.by === 'id'
          ? await getContentEntryById(match.key, locale, draft)
          : await getContentEntryBySlug(candidate.contentType.id, match.key, locale, draft)
      if (entry) {
        const entryTypeId = idOf(entry.contentType)
        if (!entryTypeId || entryTypeId === String(candidate.contentType.id)) {
          return { contentType: candidate.contentType, entry, kind: 'contentEntry' }
        }
      }
    }
  }

  return null
}

export const customContentMetadata = async (
  resolved: ResolvedCustomContent,
  ctx: SiteContext,
): Promise<Metadata> => {
  if (resolved.kind === 'contentArchive') {
    const path = customContentArchivePath(resolved.contentType)
    if (!path) return {}
    return metadataFor({
      context: ctx,
      description: resolved.contentType.description ?? null,
      path,
      title: typePluralLabel(resolved.contentType),
    })
  }
  if (resolved.kind === 'taxonomyArchive') {
    const path = taxonomyArchivePath(resolved.taxonomy)
    if (!path) return {}
    return metadataFor({
      context: ctx,
      description: resolved.taxonomy.description ?? null,
      path,
      title: taxonomyPluralLabel(resolved.taxonomy),
    })
  }
  if (resolved.kind === 'taxonomyTerm') {
    const path = taxonomyTermPath(resolved.taxonomy, resolved.term)
    if (!path) return {}
    return metadataFor({
      context: ctx,
      description: resolved.term.description ?? resolved.taxonomy.description ?? null,
      path,
      title: `${resolved.term.name} — ${taxonomyPluralLabel(resolved.taxonomy)}`,
    })
  }

  const { contentType, entry } = resolved
  const path = customContentEntryPath(contentType, entry)
  if (!path) return {}
  const image = isMedia(entry.ogImage) ? entry.ogImage : isMedia(entry.heroImage) ? entry.heroImage : null
  const meta = metadataFor({
    context: ctx,
    description: entry.metaDescription ?? entry.excerpt ?? null,
    image,
    path,
    title: entry.metaTitle?.trim() || entry.title,
    type: 'article',
  })
  if (entry.noindex) {
    return { ...meta, robots: { follow: false, index: false } }
  }
  return meta
}

const formatFieldValue = (
  field: ContentFieldSchema,
  raw: unknown,
  ctx: SiteContext,
): null | { href?: string; text: string } => {
  if (raw === null || raw === undefined || raw === '') return null
  const t = dictionary(ctx.locale)

  if (field.fieldType === 'boolean') {
    return { text: raw === true ? t.yes : t.no }
  }
  if (field.fieldType === 'number') {
    const num = typeof raw === 'number' ? raw : Number(raw)
    if (!Number.isFinite(num)) return null
    return { text: formatNumber(num, ctx.locale) }
  }
  if (field.fieldType === 'date') {
    const formatted = dateText(String(raw), ctx.locale)
    return formatted ? { text: formatted } : { text: String(raw) }
  }
  if (field.fieldType === 'url') {
    const safe = safeCustomUrl(String(raw), ctx.locale, ctx.site)
    return safe ? { href: safe.href, text: String(raw) } : null
  }
  if (field.fieldType === 'multiselect' && Array.isArray(raw)) {
    const parts = raw.map((item) => String(item ?? '').trim()).filter(Boolean)
    return parts.length > 0 ? { text: parts.join('، ') } : null
  }
  if (typeof raw === 'string' || typeof raw === 'number') {
    const text = String(raw).trim()
    return text ? { text } : null
  }
  return null
}

const EntryCard = ({
  context,
  entry,
  entryHref,
}: {
  context: SiteContext
  entry: ContentEntryDoc
  entryHref: string
}) => {
  const hero = isMedia(entry.heroImage) ? entry.heroImage : null
  const date = dateText(entry.publishedAt ?? null, context.locale)

  return (
    <article className="flex flex-col border-t border-line-structural pt-4">
      <Link className="group block" href={entryHref}>
        {hero ? (
          <FramedMedia aspect="4/3" cap={48} media={hero} origin={context.site.media.origin} size="content" />
        ) : null}
        <h2 className="type-ui mt-3 group-hover:underline group-hover:underline-offset-4">{entry.title}</h2>
      </Link>
      {entry.excerpt ? <p className="type-summary mt-2 line-clamp-2">{entry.excerpt}</p> : null}
      {date ? <p className="type-meta mt-2">{date}</p> : null}
    </article>
  )
}

export const CustomContentArchiveView = async ({
  contentType,
  ctx,
  page = 1,
}: {
  contentType: ContentTypeDefinitionDoc
  ctx: SiteContext
  page?: number
}) => {
  const t = dictionary(ctx.locale)
  const title = typePluralLabel(contentType)
  const archivePath = customContentArchivePath(contentType)
  if (!archivePath) notFound()
  const localizedArchive = href(archivePath, ctx.locale, ctx.site)

  const [entriesResult, allTaxonomies] = await Promise.all([
    getContentEntries(
      ctx.locale,
      {
        depth: 1,
        limit: PAGE_LIMIT,
        page,
        where: { contentType: { equals: contentType.id } },
      },
      ctx.draft,
    ),
    getTaxonomyDefinitions(ctx.locale),
  ])

  const typeTaxonomyIds = new Set(
    (contentType.taxonomies ?? []).map(idOf).filter((id): id is string => Boolean(id)),
  )
  const linkedTaxonomies = allTaxonomies.flatMap((tax) => {
    const path = taxonomyArchivePath(tax)
    return path && typeTaxonomyIds.has(String(tax.id)) ? [{ tax, path }] : []
  })
  const linkedEntries = entriesResult.docs.flatMap((entry) => {
    const path = customContentEntryPath(contentType, entry)
    return path ? [{ entry, path }] : []
  })

  const crumbs: Crumb[] = [homeCrumb(ctx), { current: true, label: title }]

  return (
    <InteriorPage context={ctx} crumbs={crumbs} currentPath={archivePath} label={t.breadcrumb}>
      <SectionHeader
        actions={
          linkedTaxonomies.length > 0 ? (
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
              {linkedTaxonomies.map(({ tax, path }) => (
                <Link
                  className="link-inline type-ui"
                  href={href(path, ctx.locale, ctx.site)}
                  key={tax.id}
                >
                  {taxonomyPluralLabel(tax)}
                </Link>
              ))}
            </div>
          ) : null
        }
        lede={contentType.description ?? null}
        title={title}
      />
      <ContentContainer className="pb-16">
        {linkedEntries.length === 0 ? (
          <EmptyState locale={ctx.locale} />
        ) : (
          <>
            <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-3">
              {linkedEntries.map(({ entry, path }) => (
                <EntryCard
                  context={ctx}
                  entry={entry}
                  entryHref={href(path, ctx.locale, ctx.site)}
                  key={entry.id}
                />
              ))}
            </div>
            <Pagination
              basePath={localizedArchive}
              className="mt-12"
              currentPage={entriesResult.page}
              label={t.pagination}
              labels={{ next: t.next, previous: t.previous }}
              locale={ctx.locale}
              totalPages={entriesResult.totalPages}
            />
          </>
        )}
      </ContentContainer>
    </InteriorPage>
  )
}

const resolveRelationLink = async (
  relation: ContentRelationDoc,
  ctx: SiteContext,
  contentTypes: readonly ContentTypeDefinitionDoc[],
): Promise<null | { href: string; label: string }> => {
  if (relation.targetCollection === 'content-entries' && relation.targetEntry) {
    const entry =
      typeof relation.targetEntry === 'object'
        ? relation.targetEntry
        : await getContentEntryById(relation.targetEntry, ctx.locale, ctx.draft)
    if (!entry || (entry.status && entry.status !== 'published' && !ctx.draft)) return null
    const typeId = idOf(entry.contentType)
    const def = contentTypes.find((item) => String(item.id) === typeId)
    const path = def && customContentEntryPath(def, entry)
    if (!path) return null
    return {
      href: href(path, ctx.locale, ctx.site),
      label: entry.title,
    }
  }
  if (relation.targetCollection === 'posts' && relation.targetPost) {
    const targetHref = await referenceHref({ relationTo: 'posts', value: relation.targetPost }, ctx)
    if (!targetHref) return null
    const title = typeof relation.targetPost === 'object' ? relation.targetPost.title : null
    return { href: targetHref, label: title || targetHref }
  }
  if (relation.targetCollection === 'pages' && relation.targetPage) {
    const targetHref = await referenceHref({ relationTo: 'pages', value: relation.targetPage }, ctx)
    if (!targetHref) return null
    const title = typeof relation.targetPage === 'object' ? relation.targetPage.title : null
    return { href: targetHref, label: title || targetHref }
  }
  return null
}

export const CustomContentEntryView = async ({
  contentType,
  ctx,
  entry,
}: {
  contentType: ContentTypeDefinitionDoc
  ctx: SiteContext
  entry: ContentEntryDoc
}) => {
  const t = dictionary(ctx.locale)
  const archivePath = customContentArchivePath(contentType)
  const entryPath = customContentEntryPath(contentType, entry)
  if (!entryPath) notFound()

  const [termRelations, contentRelations, comments, allTaxonomies, allTypes] = await Promise.all([
    getEntryTermRelations(ctx.locale, { where: { entry: { equals: entry.id } } }),
    getContentRelations(entry.id, ctx.locale),
    !entry.status || entry.status === 'published'
      ? getCommentsForTarget('content-entries', entry.id, ctx.locale)
      : Promise.resolve([]),
    getTaxonomyDefinitions(ctx.locale),
    getContentTypeDefinitions(ctx.locale),
  ])

  const taxonomyById = new Map(allTaxonomies.map((tax) => [String(tax.id), tax]))
  const termLinks: { href: string; id: string; label: string }[] = []
  for (const rel of termRelations) {
    if (!rel.term || typeof rel.term !== 'object') continue
    const term = rel.term
    const taxId = idOf(rel.taxonomy) ?? idOf(term.taxonomy)
    const tax = taxId ? taxonomyById.get(taxId) : undefined
    const path = tax && taxonomyTermPath(tax, term)
    if (!path) continue
    termLinks.push({
      href: href(path, ctx.locale, ctx.site),
      id: term.id,
      label: term.name,
    })
  }

  const relatedLinks = (
    await Promise.all(contentRelations.map((rel) => resolveRelationLink(rel, ctx, allTypes)))
  ).filter((item): item is { href: string; label: string } => Boolean(item))

  // Typed facts from `fieldSchema` + `fieldValues` only (never rawPayload / unmappedMeta).
  const facts: { href?: string; key: string; label: string; text: string }[] = []
  const fieldValues = entry.fieldValues ?? {}
  for (const field of contentType.fieldSchema ?? []) {
    const formatted = formatFieldValue(field, fieldValues[field.key], ctx)
    if (!formatted) continue
    facts.push({
      href: formatted.href,
      key: field.key,
      label: field.label?.trim() || field.key,
      text: formatted.text,
    })
  }

  const hero = isMedia(entry.heroImage) ? entry.heroImage : null
  const galleryItems: LightboxItem[] = (entry.gallery ?? [])
    .map((row): MediaRef => (row && typeof row === 'object' && 'image' in row ? row.image : (row as MediaRef)))
    .filter((item): item is Media => isMedia(item))
    .map((item, idx, list) => lightboxItem(item, ctx.site.media.origin, t.photoAt(idx + 1, list.length)))
    .filter((item): item is LightboxItem => Boolean(item))

  const crumbs: Crumb[] = [
    homeCrumb(ctx),
    ...(archivePath && contentType.hasArchive !== false
      ? [{ href: href(archivePath, ctx.locale, ctx.site), label: typePluralLabel(contentType) }]
      : []),
    { current: true, label: entry.title },
  ]

  return (
    <InteriorPage context={ctx} crumbs={crumbs} currentPath={entryPath} label={t.breadcrumb}>
      <ContentContainer>
        <article>
          <header className={hero ? 'project-head' : 'project-head project-head--text'}>
            <div>
              <h1 className="type-title max-w-[26ch]">{entry.title}</h1>
              <p className="type-meta mt-4 flex flex-wrap items-center gap-x-4 gap-y-1">
                {entry.authorName ? <span>{entry.authorName}</span> : null}
                {dateText(entry.publishedAt ?? null, ctx.locale) ? (
                  <span>{dateText(entry.publishedAt ?? null, ctx.locale)}</span>
                ) : null}
              </p>
              {facts.length > 0 ? (
                <dl aria-label={t.details} className="mt-6 border-t border-line-structural">
                  {facts.map((fact) => (
                    <div
                      className="grid grid-cols-[minmax(0,9rem)_minmax(0,1fr)] gap-4 border-b border-line-structural py-3"
                      key={fact.key}
                    >
                      <dt className="type-label text-ink-secondary">{fact.label}</dt>
                      <dd className="type-ui">
                        {fact.href ? (
                          <a className="link-inline" href={fact.href} rel="noreferrer" target="_blank">
                            {fact.text}
                          </a>
                        ) : (
                          fact.text
                        )}
                      </dd>
                    </div>
                  ))}
                </dl>
              ) : null}
              {entry.excerpt ? <p className="project-lede type-summary">{entry.excerpt}</p> : null}
              {termLinks.length > 0 ? (
                <ul aria-label={t.taxonomyTerms} className="mt-5 flex flex-wrap gap-3">
                  {termLinks.map((term) => (
                    <li key={term.id}>
                      <Link
                        className="type-label inline-block border border-line-structural px-3 py-1 hover:bg-ink hover:text-surface"
                        href={term.href}
                      >
                        {term.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
            {hero ? <FramedMedia cap={78} media={hero} origin={ctx.site.media.origin} priority size="wide" /> : null}
          </header>

          {entry.body ? (
            <div className="mt-12">
              <RichText anchorScope={null} content={entry.body as never} context={ctx} fallbackDir={ctx.dir} />
            </div>
          ) : entry.preservedHtml ? (
            <div className="prose mt-12">
              <p className="type-body whitespace-pre-line">{entry.preservedHtml}</p>
            </div>
          ) : null}

          {galleryItems.length > 0 ? (
            <section aria-labelledby="entry-gallery" className="mt-12">
              <Rule className="mb-8" />
              <h2 className="type-heading mb-6" id="entry-gallery">
                {t.gallery}
              </h2>
              <Gallery
                items={galleryItems}
                labels={{ close: t.close, next: t.next, previous: t.previous, title: t.gallery }}
                locale={ctx.locale}
              />
            </section>
          ) : null}
        </article>
      </ContentContainer>

      <CommentsSection comments={comments} context={ctx} />

      {relatedLinks.length > 0 ? (
        <ContentContainer className="pb-16 pt-12">
          <Rule className="mb-8" />
          <h2 className="type-heading mb-6">{t.relatedEntries}</h2>
          <ul className="grid gap-6 md:grid-cols-3">
            {relatedLinks.map((item) => (
              <li className="border-t border-line-structural pt-4" key={item.href}>
                <Link className="link-inline type-ui target-standalone" href={item.href}>
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </ContentContainer>
      ) : null}
    </InteriorPage>
  )
}

export const TaxonomyArchiveView = async ({
  ctx,
  taxonomy,
}: {
  ctx: SiteContext
  taxonomy: TaxonomyDefinitionDoc
}) => {
  const t = dictionary(ctx.locale)
  const title = taxonomyPluralLabel(taxonomy)
  const path = taxonomyArchivePath(taxonomy)
  if (!path) notFound()
  const terms = await getTaxonomyTerms(ctx.locale, {
    where: { taxonomy: { equals: taxonomy.id } },
  })
  const linkedTerms = terms.flatMap((term) => {
    const termPath = taxonomyTermPath(taxonomy, term)
    return termPath ? [{ term, termPath }] : []
  })

  const crumbs: Crumb[] = [homeCrumb(ctx), { current: true, label: title }]

  return (
    <InteriorPage context={ctx} crumbs={crumbs} currentPath={path} label={t.breadcrumb}>
      <SectionHeader lede={taxonomy.description ?? null} title={title} />
      <ContentContainer className="pb-16">
        {linkedTerms.length === 0 ? (
          <EmptyState locale={ctx.locale} />
        ) : (
          <ul className="max-w-[52rem] border-b border-line-structural">
            {linkedTerms.map(({ term, termPath }) => (
              <li className="border-t border-line-structural py-5" key={term.id}>
                <Link
                  className="link-inline type-subheading"
                  href={href(termPath, ctx.locale, ctx.site)}
                >
                  {term.name}
                </Link>
                {term.description ? <p className="type-summary mt-2">{term.description}</p> : null}
              </li>
            ))}
          </ul>
        )}
      </ContentContainer>
    </InteriorPage>
  )
}

export const TaxonomyTermView = async ({
  ctx,
  taxonomy,
  term,
}: {
  ctx: SiteContext
  taxonomy: TaxonomyDefinitionDoc
  term: TaxonomyTermDoc
}) => {
  const t = dictionary(ctx.locale)
  const taxPath = taxonomyArchivePath(taxonomy)
  const termPath = taxonomyTermPath(taxonomy, term)
  if (!taxPath || !termPath) notFound()

  const [relations, contentTypes] = await Promise.all([
    getEntryTermRelations(ctx.locale, { where: { term: { equals: term.id } } }),
    getContentTypeDefinitions(ctx.locale),
  ])

  const typeById = new Map(contentTypes.map((def) => [String(def.id), def]))
  const entries: { entry: ContentEntryDoc; path: string }[] = []

  for (const rel of relations) {
    const entry =
      rel.entry && typeof rel.entry === 'object'
        ? rel.entry
        : typeof rel.entry === 'string'
          ? await getContentEntryById(rel.entry, ctx.locale, ctx.draft)
          : null
    if (!entry) continue
    if (!ctx.draft && entry.status && entry.status !== 'published') continue
    const typeId = idOf(entry.contentType)
    const contentType = typeId ? typeById.get(typeId) : undefined
    const path = contentType && customContentEntryPath(contentType, entry)
    if (!path) continue
    entries.push({ entry, path })
  }

  const crumbs: Crumb[] = [
    homeCrumb(ctx),
    ...(taxonomy.hasArchive !== false
      ? [{ href: href(taxPath, ctx.locale, ctx.site), label: taxonomyPluralLabel(taxonomy) }]
      : []),
    { current: true, label: term.name },
  ]

  return (
    <InteriorPage context={ctx} crumbs={crumbs} currentPath={termPath} label={t.breadcrumb}>
      <SectionHeader lede={term.description ?? null} title={term.name} />
      <ContentContainer className="pb-16">
        {entries.length === 0 ? (
          <EmptyState locale={ctx.locale} />
        ) : (
          <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-3">
            {entries.map(({ entry, path }) => (
              <EntryCard
                context={ctx}
                entry={entry}
                entryHref={href(path, ctx.locale, ctx.site)}
                key={entry.id}
              />
            ))}
          </div>
        )}
      </ContentContainer>
    </InteriorPage>
  )
}
