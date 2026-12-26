import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { POST as submitForm } from '@/app/api/form-submissions/route'
import { GET as proxyGet, POST as proxyPost } from '@/app/api/[...path]/route'
import { publicReadSearch } from '@/lib/cms/proxyPolicy'
import { readBoundedText } from '@/lib/http/body'

/**
 * The public API relay adds the **site key** to a visitor's request, and a site key
 * can read drafts and is not a visitor. So the relay — not the CMS's anonymous policy
 * — decides what a visitor may ask through it: published documents only, no `draft` or
 * `trash` switches, no content writes, and write bodies bounded in bytes.
 */

const ENV = { ...process.env }
const CMS = 'https://cms.example.test'
const seen: { method?: string; url: string }[] = []

beforeEach(() => {
  process.env = { ...ENV, ESHOBE_API_KEY: 'site-key-for-test', ESHOBE_CMS_URL: CMS }
  delete process.env.ESHOBE_DEV_FIXTURES
  seen.length = 0
  vi.stubGlobal('fetch', async (url: string | URL, init?: RequestInit) => {
    seen.push({ method: init?.method, url: String(url) })
    return new Response('{"docs":[]}', { headers: { 'content-type': 'application/json' }, status: 200 })
  })
})

afterEach(() => {
  process.env = { ...ENV }
  vi.unstubAllGlobals()
})

const context = (path: string[]) => ({ params: Promise.resolve({ path }) })

describe('public read policy', () => {
  it('pins versioned collections to published documents and drops privileged switches', () => {
    const params = new URLSearchParams(
      publicReadSearch('?draft=true&trash=true&where[_status][equals]=draft&where[slug][equals]=a&locale=en', 'posts').slice(1),
    )
    expect(params.get('draft')).toBeNull()
    expect(params.get('trash')).toBeNull()
    expect(params.getAll('where[_status][equals]')).toEqual(['published'])
    expect(params.get('where[slug][equals]')).toBe('a')
    expect(params.get('locale')).toBe('en')
  })

  it('pins menus to active, comments to approved, and content-entries to published', () => {
    const menus = new URLSearchParams(
      publicReadSearch('?where[isActive][equals]=false&where[slug][equals]=primary', 'menus').slice(1),
    )
    expect(menus.getAll('where[isActive][equals]')).toEqual(['true'])
    expect(menus.get('where[slug][equals]')).toBe('primary')

    const comments = new URLSearchParams(
      publicReadSearch('?where[status][equals]=pending&where[or][0][status][equals]=spam&limit=20', 'comments').slice(1),
    )
    expect(comments.getAll('where[status][equals]')).toEqual(['approved'])
    expect(comments.get('where[or][0][status][equals]')).toBeNull()
    expect(comments.get('limit')).toBe('20')

    const entries = new URLSearchParams(
      publicReadSearch('?draft=true&where[status][equals]=draft&where[slug][equals]=exhibit-1', 'content-entries').slice(1),
    )
    expect(entries.get('draft')).toBeNull()
    expect(entries.getAll('where[status][equals]')).toEqual(['published'])
    expect(entries.get('where[slug][equals]')).toBe('exhibit-1')
  })

  it('does not add a `_status` filter to collections that have none', () => {
    expect(publicReadSearch('?draft=true&limit=2', 'products')).toBe('?limit=2')
    expect(publicReadSearch('', 'header')).toBe('')
  })

  it('relays a draft request as a published read', async () => {
    await proxyGet(
      new Request('https://customer.example/api/pages?draft=true&where[or][0][_status][equals]=draft', {
        headers: { host: 'customer.example' },
      }),
      context(['pages']),
    )
    const url = new URL(seen[0]!.url)
    expect(url.searchParams.get('draft')).toBeNull()
    expect(url.searchParams.get('where[_status][equals]')).toBe('published')
  })

  it('allows read-only GET on new CMS collections and slot prefix while refusing POST writes', async () => {
    const getCases: string[][] = [
      ['menus'],
      ['comments'],
      ['content-entries'],
      ['content-type-definitions'],
      ['taxonomy-definitions'],
      ['taxonomy-terms'],
      ['entry-term-relations'],
      ['content-relations'],
      ['slot', 'home'],
    ]
    for (const path of getCases) {
      const response = await proxyGet(
        new Request(`https://customer.example/api/${path.join('/')}`, { headers: { host: 'customer.example' } }),
        context(path),
      )
      expect(response.status, path.join('/')).toBe(200)
    }

    for (const path of [['menus'], ['comments'], ['content-entries'], ['slot', 'home']]) {
      const write = await proxyPost(
        new Request(`https://customer.example/api/${path.join('/')}`, { body: '{}', method: 'POST' }),
        context(path),
      )
      expect(write.status, `POST ${path.join('/')}`).toBe(405)
    }
  })

  it('rejects unsafe GET path segments without making an upstream request', async () => {
    // Request URLs already normalize some paths, so exercise the catch-all params
    // directly rather than relying on the URL constructor to preserve them.
    const request = new Request('https://customer.example/api/slot/home')
    const paths = [
      ['checkout', '..', 'users'],
      ['slot', '..', '..', 'admin'],
      ['slot', '.', 'home'],
      ['slot', '%2e%2E', 'home'],
      ['slot', '%252e%252e', 'home'],
      ['slot', '%2f'],
      ['slot', '%5C'],
      ['slot', 'sub/path'],
      ['slot', 'sub\\path'],
      ['slot', 'sub\tpath'],
      ['slot', 'sub%00path'],
      ['slot', 'sub%C2%85path'],
      ['slot', 'home?ignored'],
      ['slot', 'home#ignored'],
    ]
    for (const path of paths) {
      const response = await proxyGet(request, context(path))
      expect(response.status, JSON.stringify(path)).toBe(403)
    }
    expect(seen).toHaveLength(0)
  })

  it('rejects unsafe checkout writes without contacting the CMS', async () => {
    const request = new Request('https://customer.example/api/checkout', { body: '{}', method: 'POST' })
    for (const path of [['checkout', '..', 'pages'], ['checkout', '%2e%2e', 'pages'], ['checkout', 'order%2Fdetails']]) {
      const response = await proxyPost(request, context(path))
      expect(response.status, JSON.stringify(path)).toBe(403)
    }
    expect(seen).toHaveLength(0)
  })

  it('relays allowed paths to the configured CMS, including literal filename dots', async () => {
    const mediaPath = ['media', 'file', 'hero.v2.jpg']
    const media = await proxyGet(new Request(`https://customer.example/api/${mediaPath.join('/')}`), context(mediaPath))
    expect(media.status).toBe(200)

    const paymentPath = ['payments', 'start']
    const payment = await proxyPost(
      new Request('https://customer.example/api/payments/start?order=1', { body: '{}', method: 'POST' }),
      context(paymentPath),
    )
    expect(payment.status).toBe(200)
    expect(seen).toEqual([
      { method: 'GET', url: `${CMS}/api/media/file/hero.v2.jpg` },
      { method: 'POST', url: `${CMS}/api/payments/start?order=1` },
    ])
  })

  it('strips authorEmail from relayed /api/comments responses', async () => {
    vi.stubGlobal('fetch', async () =>
      new Response(
        JSON.stringify({
          docs: [{ authorEmail: 'private@example.com', authorName: 'Reader', id: 'c1', status: 'approved' }],
        }),
        { headers: { 'content-type': 'application/json' }, status: 200 },
      ),
    )
    const response = await proxyGet(
      new Request('https://pii-check.example/api/comments?limit=7', { headers: { host: 'pii-check.example' } }),
      context(['comments']),
    )
    const body = await response.text()
    expect(body).toContain('Reader')
    expect(body).not.toContain('authorEmail')
    expect(body).not.toContain('private@example.com')
  })

  it('refuses content writes through the key and still relays checkout', async () => {
    const write = await proxyPost(
      new Request('https://customer.example/api/pages', { body: '{"title":"x"}', method: 'POST' }),
      context(['pages']),
    )
    expect(write.status).toBe(405)
    expect(seen).toHaveLength(0)

    const checkout = await proxyPost(
      new Request('https://customer.example/api/checkout', { body: '{"items":[]}', method: 'POST' }),
      context(['checkout']),
    )
    expect(checkout.status).toBe(200)
    expect(seen.map((entry) => entry.method)).toEqual(['POST'])
  })

  it('bounds relayed write bodies', async () => {
    const response = await proxyPost(
      new Request('https://customer.example/api/checkout', { body: 'x'.repeat(65 * 1024), method: 'POST' }),
      context(['checkout']),
    )
    expect(response.status).toBe(413)
    expect(seen).toHaveLength(0)
  })
})

describe('byte-bounded bodies', () => {
  it('counts bytes, not characters', async () => {
    // 40,000 Persian letters: under 64 Ki characters, ~80 KB of UTF-8.
    const persian = 'س'.repeat(40_000)
    expect(persian.length).toBeLessThan(64 * 1024)
    const response = await submitForm(
      new Request('https://studio.example.test/api/form-submissions', {
        body: JSON.stringify({ form: 'form-contact', submissionData: [{ field: 'message', value: persian }] }),
        headers: { 'content-type': 'application/json' },
        method: 'POST',
      }),
    )
    expect(response.status).toBe(413)
    expect(seen).toHaveLength(0)
  })

  it('stops reading a stream as soon as it passes the bound', async () => {
    let pulled = 0
    const stream = new ReadableStream<Uint8Array>({
      pull(controller) {
        pulled += 1
        if (pulled > 100) controller.close()
        else controller.enqueue(new Uint8Array(1024))
      },
    })
    const request = new Request('https://x.test', { body: stream, duplex: 'half', method: 'POST' } as RequestInit)
    await expect(readBoundedText(request, 4 * 1024)).resolves.toEqual({ ok: false, reason: 'too-large' })
    expect(pulled).toBeLessThan(100)
  })

  it('refuses a declared length over the bound before reading', async () => {
    const request = new Request('https://x.test', { body: 'short', headers: { 'content-length': '999999' }, method: 'POST' })
    await expect(readBoundedText(request, 1024)).resolves.toEqual({ ok: false, reason: 'too-large' })
  })

  it('returns the decoded text when within the bound', async () => {
    const request = new Request('https://x.test', { body: 'سلام', method: 'POST' })
    await expect(readBoundedText(request, 1024)).resolves.toEqual({ ok: true, text: 'سلام' })
  })
})
