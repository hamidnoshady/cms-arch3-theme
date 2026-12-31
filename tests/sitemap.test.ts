import { describe, expect, it, vi } from 'vitest'

import sitemap from '@/app/sitemap'

vi.mock('@/lib/cms/client', () => ({ cmsEnv: () => ({}) }))
vi.mock('@/lib/cms/endpoints', () => ({
  getCategories: async () => [],
  getPages: async () => ({ docs: [] }),
  getPosts: async () => ({ docs: [] }),
  getSiteOrNull: async () => ({
    domain: 'arch2.example.test', status: 'active', availableLocales: ['fa', 'en'], defaultLocale: 'fa',
  }),
  getContentTypeDefinitions: async () => [
    { id: 'legacy' },
    { id: 'blank', archiveSlug: '/ /', key: ' ' },
    { id: 'explicit', archiveSlug: ' /featured/ ' },
    { id: 'root-slug', permalinkTemplate: '/{slug}' },
    { id: 'root-id', permalinkTemplate: '/{id}' },
    { id: 'hidden-archive', key: 'hidden-archive', hasArchive: false },
  ],
  getContentEntries: async () => ({ docs: [
    { id: 'a', contentType: 'legacy', slug: 'orphan' },
    { id: 'b', contentType: 'blank', slug: 'blank-entry' },
    { id: 'c', contentType: 'explicit', slug: 'example' },
    { id: 'd', contentType: 'root-slug', slug: 'standalone' },
    { id: 'record', contentType: 'root-id', slug: 'ignored-slug' },
    { id: 'e', contentType: 'explicit', slug: 'noindex-item', noindex: true },
  ] }),
}))

describe('custom routes in the sitemap', () => {
  it('omits unroutable archives and entries but keeps canonical paths per locale', async () => {
    const paths = (await sitemap()).map(({ url }) => new URL(url).pathname)
    expect(paths.filter((path) => path === '/')).toHaveLength(1)
    expect(paths.filter((path) => path === '/en')).toHaveLength(1)
    expect(paths.some((path) => /\/\/|orphan|blank-entry|hidden-archive|noindex-item/.test(path))).toBe(false)
    expect(paths).toEqual(expect.arrayContaining([
      '/featured', '/featured/example', '/standalone', '/record',
      '/en/featured', '/en/featured/example', '/en/standalone', '/en/record',
    ]))
  })
})
