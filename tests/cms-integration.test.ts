import { describe, expect, it } from 'vitest'

import { buildCommentThreads, clampRating, countCommentThreads } from '@/lib/comments/tree'
import { fixtureRaw } from '@/lib/cms/fixtures.encode'
import {
  FIXTURE_CONTENT_ENTRIES,
  FIXTURE_CONTENT_TYPES,
  FIXTURE_MENUS,
  FIXTURE_REDIRECTS,
  FIXTURE_TAXONOMIES,
} from '@/lib/cms/fixtures.data'
import type { CommentDoc, ContentTypeDefinitionDoc, MenuItemDoc, RedirectDoc, TaxonomyDefinitionDoc } from '@/lib/cms/types'
import {
  archiveSlugFor,
  customContentArchivePath,
  customContentEntryPath,
  matchCustomContentRoute,
  taxonomyArchivePath,
  taxonomyTermPath,
} from '@/lib/routing/customContent'
import { buildMenuTree, flattenMenuTree, orderPublishedMenuItems } from '@/lib/routing/menus'
import {
  matchRedirectRule,
  normalizeRedirectPath,
  resolveCustomRedirectUrl,
  resolveRedirectTarget,
} from '@/lib/routing/redirects'

describe('per-site redirects', () => {
  it('normalizes incoming and rule paths consistently', () => {
    expect(normalizeRedirectPath('')).toBe('/')
    expect(normalizeRedirectPath('/')).toBe('/')
    expect(normalizeRedirectPath('old-studio/')).toBe('/old-studio')
    expect(normalizeRedirectPath('/old-studio//team/?a=1#top')).toBe('/old-studio/team')
  })

  it('matches normalized rules and decodes percent-encoded paths', () => {
    const rules: RedirectDoc[] = [
      { id: 'r1', from: '/legacy-studio/', to: { type: 'custom', url: '/about' } },
      { id: 'r2', from: '/آرشیو-قدیمی', to: { type: 'custom', url: '/projects' } },
    ]
    expect(matchRedirectRule('/legacy-studio', rules)?.id).toBe('r1')
    expect(matchRedirectRule('/%D8%A2%D8%B1%D8%B4%DB%8C%D9%88-%D9%82%D8%AF%DB%8C%D9%85%DB%8C/', rules)?.id).toBe('r2')
    expect(matchRedirectRule('/non-existent', rules)).toBeNull()
  })

  it('preserves incoming query strings without duplicating existing target queries and ignores self-rules', () => {
    expect(resolveCustomRedirectUrl('/about', '/legacy-studio', '?ref=2')).toBe('/about?ref=2')
    expect(resolveCustomRedirectUrl('/about?tab=team', '/legacy-studio', '?ref=2')).toBe('/about?tab=team')
    expect(resolveCustomRedirectUrl('/about#bio', '/legacy-studio', '?ref=2')).toBe('/about?ref=2#bio')
    expect(resolveCustomRedirectUrl('/same-path/', '/same-path', '')).toBeNull()
  })

  it('rejects backslashes, controls, and whitespace in redirect paths and targets', () => {
    for (const unsafe of ['/\\example.test', '/old\\page', '/old\tpage', '/old\u0000page', '/old\u007fpage', '/old page', ' /old', '/old\n']) {
      expect(normalizeRedirectPath(unsafe), JSON.stringify(unsafe)).toBeNull()
      expect(resolveCustomRedirectUrl(unsafe, '/source'), JSON.stringify(unsafe)).toBeNull()
    }
    expect(resolveCustomRedirectUrl('https://partner.example/a\\b', '/source')).toBeNull()
    expect(resolveCustomRedirectUrl('/new?q=some%20text', '/source')).toBe('/new?q=some%20text')
  })

  it('does not match unsafe paths or accidentally match two rejected decoded paths', () => {
    const rules: RedirectDoc[] = [
      { id: 'invalid', from: '/old\tpage', to: { type: 'custom', url: '/about' } },
      { id: 'encoded', from: '/old%5Cpage', to: { type: 'custom', url: '/about' } },
    ]
    expect(matchRedirectRule('/old\tpage', rules)).toBeNull()
    expect(matchRedirectRule('/other%5Cpage', rules)).toBeNull()
  })

  it('rejects unsafe redirect schemes and resolves references', () => {
    expect(resolveCustomRedirectUrl('javascript:alert(1)', '/a')).toBeNull()
    expect(resolveCustomRedirectUrl('data:text/html,hi', '/a')).toBeNull()
    expect(resolveCustomRedirectUrl('//evil.example/phish', '/a')).toBeNull()
    expect(resolveCustomRedirectUrl('https://partner.example/page', '/a', '?x=1')).toBe('https://partner.example/page?x=1')

    const refRule: RedirectDoc = {
      id: 'r-ref',
      from: '/old-work',
      to: {
        reference: { relationTo: 'pages', value: { id: 'p1', slug: 'projects' } },
        type: 'reference',
      },
    }
    expect(
      resolveRedirectTarget(refRule, {
        incomingPathname: '/old-work',
        incomingSearch: '?page=2',
        resolveReferenceHref: () => '/projects',
      }),
    ).toBe('/projects?page=2')
  })
})

describe('named menu trees', () => {
  const sampleItems: MenuItemDoc[] = [
    { key: 'k-2', label: 'Second', menuOrder: 20, status: 'published', type: 'custom', url: '/second' },
    { key: 'k-1', label: 'First', menuOrder: 10, status: 'published', type: 'custom', url: '/first' },
    { key: 'k-child-b', label: 'Child B', menuOrder: 20, parentKey: 'k-1', status: 'published', type: 'custom', url: '/first/b' },
    { key: 'k-child-a', label: 'Child A', menuOrder: 10, parentKey: 'k-1', status: 'published', type: 'custom', url: '/first/a' },
    { key: 'k-draft', label: 'Draft Parent', menuOrder: 30, status: 'draft', type: 'custom', url: '/draft' },
    { key: 'k-orphan', label: 'Orphan Under Draft', menuOrder: 10, parentKey: 'k-draft', status: 'published', type: 'custom', url: '/draft/child' },
    { key: 'k-unresolved', label: 'Broken Ref', menuOrder: 40, status: 'published', type: 'reference' },
  ]

  it('filters to published items sorted by menuOrder', () => {
    const ordered = orderPublishedMenuItems(sampleItems)
    expect(ordered.map((item) => item.key)).toEqual(['k-1', 'k-child-a', 'k-orphan', 'k-2', 'k-child-b', 'k-unresolved'])
  })

  it('builds nested trees, drops unresolved targets, and hides orphans under draft parents', () => {
    const tree = buildMenuTree(sampleItems, (item) => {
      if (!item.url) return null
      return { current: item.url === '/first', external: false, href: item.url, newTab: false }
    })
    expect(tree.map((node) => node.key)).toEqual(['k-1', 'k-2'])
    expect(tree[0]!.children.map((child) => child.key)).toEqual(['k-child-a', 'k-child-b'])
    expect(flattenMenuTree(tree).map((node) => node.key)).toEqual(['k-1', 'k-child-a', 'k-child-b', 'k-2'])
  })

  it('guards against circular parentKey graphs without throwing', () => {
    const cyclic: MenuItemDoc[] = [
      { key: 'a', label: 'A', menuOrder: 1, parentKey: 'b', status: 'published', type: 'custom', url: '/a' },
      { key: 'b', label: 'B', menuOrder: 2, parentKey: 'a', status: 'published', type: 'custom', url: '/b' },
    ]
    const tree = buildMenuTree(cyclic, (item) => ({ current: false, external: false, href: item.url!, newTab: false }))
    expect(tree).toEqual([])
  })
})

describe('custom content types & taxonomies routing', () => {
  const types: ContentTypeDefinitionDoc[] = [
    { archiveSlug: 'exhibitions', hasArchive: true, id: 'ct-1', key: 'exhibition', label: 'Exhibitions', permalinkTemplate: '/{archive}/{slug}' },
    { archiveSlug: 'awards', hasArchive: true, id: 'ct-2', key: 'award', label: 'Awards', permalinkTemplate: '/{archive}/{id}' },
    { hasArchive: false, id: 'ct-3', key: 'landing', label: 'Landing', permalinkTemplate: '/{slug}' },
    { hasArchive: false, id: 'ct-4', key: 'record', label: 'Record', permalinkTemplate: '/{id}' },
  ]
  const taxonomies: TaxonomyDefinitionDoc[] = [
    { archiveSlug: 'disciplines', hasArchive: true, id: 'tx-1', key: 'discipline', label: 'Disciplines' },
  ]

  it('builds canonical paths across all 4 permalink templates and taxonomies', () => {
    expect(archiveSlugFor(types[0]!)).toBe('exhibitions')
    expect(customContentArchivePath(types[0]!)).toBe('/exhibitions')
    expect(customContentEntryPath(types[0]!, { id: 'e1', slug: 'light-study' })).toBe('/exhibitions/light-study')
    expect(customContentEntryPath(types[1]!, { id: 'a42', slug: 'prize' })).toBe('/awards/a42')
    expect(customContentEntryPath(types[2]!, { id: 'l1', slug: 'manifesto' })).toBe('/manifesto')
    expect(customContentEntryPath(types[3]!, { id: 'rec-9', slug: 'nine' })).toBe('/rec-9')
    expect(taxonomyArchivePath(taxonomies[0]!)).toBe('/disciplines')
    expect(taxonomyTermPath(taxonomies[0]!, { slug: 'spatial-study' })).toBe('/disciplines/spatial-study')
  })

  it('matches content archives, entries, taxonomy archives, terms, and root entry candidates', () => {
    expect(matchCustomContentRoute(['exhibitions'], types, taxonomies)).toMatchObject({ kind: 'contentArchive' })
    expect(matchCustomContentRoute(['exhibitions', 'light-study'], types, taxonomies)).toMatchObject({
      by: 'slug',
      key: 'light-study',
      kind: 'contentEntry',
    })
    expect(matchCustomContentRoute(['awards', 'a42'], types, taxonomies)).toMatchObject({
      by: 'id',
      key: 'a42',
      kind: 'contentEntry',
    })
    expect(matchCustomContentRoute(['disciplines'], types, taxonomies)).toMatchObject({ kind: 'taxonomyArchive' })
    expect(matchCustomContentRoute(['disciplines', 'spatial-study'], types, taxonomies)).toMatchObject({
      kind: 'taxonomyTerm',
      termSlug: 'spatial-study',
    })
    const rootMatch = matchCustomContentRoute(['manifesto'], types, taxonomies)
    expect(rootMatch?.kind).toBe('rootEntryCandidates')
  })

  it('omits archive-derived paths without a usable slug, but retains independent root paths', () => {
    const entry = { id: 'entry-id', slug: 'entry-slug' }
    const missingKey = { id: 'legacy' } as ContentTypeDefinitionDoc
    const blank = { id: 'blank', archiveSlug: '/ /', key: ' ' }
    for (const def of [missingKey, blank]) {
      expect(archiveSlugFor(def)).toBeNull()
      expect(customContentArchivePath(def)).toBeNull()
      expect(customContentEntryPath(def, entry)).toBeNull()
      expect(customContentEntryPath({ ...def, permalinkTemplate: '/{archive}/{id}' }, entry)).toBeNull()
      expect(taxonomyArchivePath(def)).toBeNull()
      expect(taxonomyTermPath(def, entry)).toBeNull()
      expect(customContentEntryPath({ ...def, permalinkTemplate: '/{slug}' }, entry)).toBe('/entry-slug')
      expect(customContentEntryPath({ ...def, permalinkTemplate: '/{id}' }, entry)).toBe('/entry-id')
    }
    expect(customContentEntryPath({ ...missingKey, archiveSlug: ' /featured/ ' }, entry)).toBe('/featured/entry-slug')
  })

  it('skips missing archive fallbacks without hiding valid routes', () => {
    // CMS JSON is typed at the call site but may omit the key at runtime.
    const missingKey = { id: 'legacy' } as ContentTypeDefinitionDoc
    const emptyKey = { id: 'blank', archiveSlug: ' // ', key: ' ' }
    const fallback = { id: 'ct-localized', key: ' پروژه ' }
    const explicit = { id: 'ct-explicit', archiveSlug: ' /featured/ ' } as ContentTypeDefinitionDoc
    const nonString = { id: 'legacy-number', archiveSlug: 123, key: 456 } as unknown as ContentTypeDefinitionDoc
    const malformed = [missingKey, emptyKey, nonString]
    const definitions = [...malformed, ...types, fallback, explicit]
    const taxonomyDefinitions = [...malformed, ...taxonomies]
    expect(matchCustomContentRoute(['exhibitions'], definitions, taxonomyDefinitions)).toMatchObject({ kind: 'contentArchive', contentType: types[0] })
    expect(matchCustomContentRoute(['awards', 'a42'], definitions, taxonomyDefinitions)).toMatchObject({ kind: 'contentEntry', by: 'id' })
    expect(matchCustomContentRoute(['disciplines'], definitions, taxonomyDefinitions)).toMatchObject({ kind: 'taxonomyArchive', taxonomy: taxonomies[0] })
    expect(matchCustomContentRoute(['disciplines', 'design'], definitions, taxonomyDefinitions)).toMatchObject({ kind: 'taxonomyTerm', termSlug: 'design' })
    expect(matchCustomContentRoute([encodeURIComponent('پروژه')], definitions, taxonomyDefinitions)).toMatchObject({ kind: 'contentArchive', contentType: fallback })
    expect(matchCustomContentRoute(['featured'], definitions, taxonomyDefinitions)).toMatchObject({ kind: 'contentArchive', contentType: explicit })
    expect(matchCustomContentRoute(['manifesto'], definitions, taxonomyDefinitions)).toMatchObject({ kind: 'rootEntryCandidates' })
    expect(matchCustomContentRoute(['unknown'], malformed, malformed)).toBeNull()
    expect(matchCustomContentRoute([''], malformed, malformed)).toBeNull()
  })
})

describe('approved comments & reviews tree', () => {
  it('excludes pending, spam, and trash comments and builds chronological threaded replies', () => {
    const raw: CommentDoc[] = [
      { id: 'c2', authorName: 'Reply', body: null, parent: 'c1', status: 'approved', submittedAt: '2026-02-02T10:00:00Z', targetCollection: 'posts' },
      { id: 'c1', authorName: 'Reader', body: null, rating: 5, status: 'approved', submittedAt: '2026-02-01T10:00:00Z', targetCollection: 'posts' },
      { id: 'c-pending', authorName: 'Waiting', body: null, status: 'pending', submittedAt: '2026-02-03T10:00:00Z', targetCollection: 'posts' },
      { id: 'c-spam', authorName: 'Bot', body: null, status: 'spam', submittedAt: '2026-02-04T10:00:00Z', targetCollection: 'posts' },
      { id: 'c-trash', authorName: 'Deleted', body: null, status: 'trash', submittedAt: '2026-02-05T10:00:00Z', targetCollection: 'posts' },
    ]
    const tree = buildCommentThreads(raw)
    expect(tree).toHaveLength(1)
    expect(tree[0]!.comment.id).toBe('c1')
    expect(tree[0]!.replies.map((reply) => reply.comment.id)).toEqual(['c2'])
    expect(countCommentThreads(tree)).toBe(2)
  })

  it('validates review ratings strictly within [0, 5]', () => {
    expect(clampRating(4.5)).toBe(4.5)
    expect(clampRating(5)).toBe(5)
    expect(clampRating(-1)).toBeNull()
    expect(clampRating(6)).toBeNull()
    expect(clampRating(Number.NaN)).toBeNull()
  })

  it('omits authorEmail from public /api/comments responses', async () => {
    const response = await fixtureRaw('/api/comments', { where: { status: { equals: 'approved' } } }, 'http://localhost:3000')
    expect(response.body).not.toContain('authorEmail')
    expect(response.body).not.toContain('@example.com')
  })
})

describe('new CMS collection fixtures', () => {
  it('serves menus, redirects, comments, custom content, and taxonomies via fixtureRaw', async () => {
    const menusRes = await fixtureRaw('/api/menus', { where: { isActive: { equals: 'true' } } }, 'http://localhost:3000')
    expect(menusRes.status).toBe(200)
    expect((JSON.parse(menusRes.body) as { docs: unknown[] }).docs.length).toBe(
      FIXTURE_MENUS.filter((menu) => menu.isActive).length,
    )

    const redirectsRes = await fixtureRaw('/api/redirects', {}, 'http://localhost:3000')
    expect((JSON.parse(redirectsRes.body) as { docs: unknown[] }).docs.length).toBe(FIXTURE_REDIRECTS.length)

    const commentsRes = await fixtureRaw('/api/comments', { where: { status: { equals: 'approved' } } }, 'http://localhost:3000')
    const approvedDocs = (JSON.parse(commentsRes.body) as { docs: { status: string }[] }).docs
    expect(approvedDocs.length).toBeGreaterThan(0)
    expect(approvedDocs.every((doc) => doc.status === 'approved')).toBe(true)

    const typesRes = await fixtureRaw('/api/content-type-definitions', {}, 'http://localhost:3000')
    expect((JSON.parse(typesRes.body) as { docs: unknown[] }).docs.length).toBe(FIXTURE_CONTENT_TYPES.length)

    const entriesRes = await fixtureRaw('/api/content-entries', { where: { status: { equals: 'published' } } }, 'http://localhost:3000')
    const publishedEntries = (JSON.parse(entriesRes.body) as { docs: { status: string }[] }).docs
    expect(publishedEntries.length).toBe(FIXTURE_CONTENT_ENTRIES.filter((entry) => entry.status === 'published').length)

    const taxRes = await fixtureRaw('/api/taxonomy-definitions', {}, 'http://localhost:3000')
    expect((JSON.parse(taxRes.body) as { docs: unknown[] }).docs.length).toBe(FIXTURE_TAXONOMIES.length)

    const termsRes = await fixtureRaw('/api/taxonomy-terms', {}, 'http://localhost:3000')
    expect((JSON.parse(termsRes.body) as { docs: unknown[] }).docs.length).toBeGreaterThan(0)

    const relTermsRes = await fixtureRaw('/api/entry-term-relations', {}, 'http://localhost:3000')
    expect((JSON.parse(relTermsRes.body) as { docs: unknown[] }).docs.length).toBeGreaterThan(0)

    const relContentRes = await fixtureRaw('/api/content-relations', {}, 'http://localhost:3000')
    expect((JSON.parse(relContentRes.body) as { docs: unknown[] }).docs.length).toBeGreaterThan(0)
  })
})
