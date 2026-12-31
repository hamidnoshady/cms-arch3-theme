import type {
  ContentEntryDoc,
  ContentTypeDefinitionDoc,
  TaxonomyDefinitionDoc,
  TaxonomyTermDoc,
} from '@/lib/cms/types'

/**
 * Pure URL builders and route matcher for CMS custom content types & taxonomies.
 *
 * Mirrors the built-in CMS routes from `docs/themes/cms-api.md` §6 and `docs/themes/standard.md` §1:
 * - `/{archiveSlug}` → custom content type archive (`hasArchive !== false`)
 * - type's `permalinkTemplate`: `/{archive}/{slug}`, `/{archive}/{id}`, `/{slug}`, `/{id}`
 * - `/{taxonomyArchive}` → taxonomy archive
 * - `/{taxonomyArchive}/{term}` → taxonomy term archive
 */

export const archiveSlugFor = (definition: { archiveSlug?: null | string; key: string }): string => {
  const raw = typeof definition.archiveSlug === 'string'
    ? definition.archiveSlug.trim().replace(/^\/+|\/+$/gu, '')
    : ''
  // CMS JSON can omit the key even though the documented type requires it.
  return raw || (typeof definition.key === 'string' ? definition.key.trim() : '')
}

export const customContentArchivePath = (definition: Pick<ContentTypeDefinitionDoc, 'archiveSlug' | 'key'>): string =>
  `/${encodeURIComponent(archiveSlugFor(definition))}`

export const customContentEntryPath = (
  definition: Pick<ContentTypeDefinitionDoc, 'archiveSlug' | 'key' | 'permalinkTemplate'>,
  entry: Pick<ContentEntryDoc, 'id' | 'slug'>,
): string => {
  const archive = encodeURIComponent(archiveSlugFor(definition))
  const template = definition.permalinkTemplate ?? '/{archive}/{slug}'
  if (template === '/{archive}/{id}') return `/${archive}/${encodeURIComponent(entry.id)}`
  if (template === '/{slug}') return `/${encodeURIComponent(entry.slug)}`
  if (template === '/{id}') return `/${encodeURIComponent(entry.id)}`
  return `/${archive}/${encodeURIComponent(entry.slug)}`
}

export const taxonomyArchivePath = (taxonomy: Pick<TaxonomyDefinitionDoc, 'archiveSlug' | 'key'>): string =>
  `/${encodeURIComponent(archiveSlugFor(taxonomy))}`

export const taxonomyTermPath = (
  taxonomy: Pick<TaxonomyDefinitionDoc, 'archiveSlug' | 'key'>,
  term: Pick<TaxonomyTermDoc, 'slug'>,
): string => `/${encodeURIComponent(archiveSlugFor(taxonomy))}/${encodeURIComponent(term.slug)}`

export type CustomContentRouteMatch =
  | { kind: 'contentArchive'; contentType: ContentTypeDefinitionDoc }
  | { kind: 'contentEntry'; contentType: ContentTypeDefinitionDoc; by: 'id' | 'slug'; key: string }
  | { kind: 'taxonomyArchive'; taxonomy: TaxonomyDefinitionDoc }
  | { kind: 'taxonomyTerm'; taxonomy: TaxonomyDefinitionDoc; termSlug: string }
  | { kind: 'rootEntryCandidates'; candidates: { contentType: ContentTypeDefinitionDoc; by: 'id' | 'slug' }[]; key: string }

const safeDecodeSegment = (segment: string): string => {
  try {
    return decodeURIComponent(segment)
  } catch {
    return segment
  }
}

export const matchCustomContentRoute = (
  segments: readonly string[],
  contentTypes: readonly ContentTypeDefinitionDoc[],
  taxonomies: readonly TaxonomyDefinitionDoc[],
): null | CustomContentRouteMatch => {
  if (segments.length === 0 || segments.length > 2) return null

  const first = safeDecodeSegment(segments[0]!)
  if (!first) return null
  const second = segments[1] !== undefined ? safeDecodeSegment(segments[1]) : undefined

  if (segments.length === 1) {
    const typeArchive = contentTypes.find(
      (def) => def.hasArchive !== false && archiveSlugFor(def) === first,
    )
    if (typeArchive) return { contentType: typeArchive, kind: 'contentArchive' }

    const taxArchive = taxonomies.find(
      (def) => def.hasArchive !== false && archiveSlugFor(def) === first,
    )
    if (taxArchive) return { kind: 'taxonomyArchive', taxonomy: taxArchive }

    const candidates: { by: 'id' | 'slug'; contentType: ContentTypeDefinitionDoc }[] = []
    for (const def of contentTypes) {
      if (def.permalinkTemplate === '/{slug}') candidates.push({ by: 'slug', contentType: def })
      else if (def.permalinkTemplate === '/{id}') candidates.push({ by: 'id', contentType: def })
    }
    if (candidates.length > 0) {
      return { candidates, key: first, kind: 'rootEntryCandidates' }
    }
    return null
  }

  if (segments.length === 2 && second) {
    const typeMatch = contentTypes.find((def) => archiveSlugFor(def) === first)
    if (typeMatch) {
      const template = typeMatch.permalinkTemplate ?? '/{archive}/{slug}'
      if (template === '/{archive}/{slug}' || template === '/{archive}/{id}') {
        return {
          by: template === '/{archive}/{id}' ? 'id' : 'slug',
          contentType: typeMatch,
          key: second,
          kind: 'contentEntry',
        }
      }
    }

    const taxMatch = taxonomies.find((def) => archiveSlugFor(def) === first)
    if (taxMatch) {
      return { kind: 'taxonomyTerm', taxonomy: taxMatch, termSlug: second }
    }
  }

  return null
}
