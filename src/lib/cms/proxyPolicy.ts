/** Query policy for public reads relayed by `src/app/api/[...path]/route.ts`. */

/**
 * Collections with Payload drafts (`_status: 'published'`). The site key can read
 * drafts, and this relay adds the key to a visitor's query, so a public read of these
 * is pinned to published documents. Payload ANDs top-level `where` keys, so the
 * visitor's own conditions (including an `or` group) can only narrow the published
 * set, never widen it.
 */
const VERSIONED = new Set(['pages', 'posts'])

/**
 * Collections with an explicit public visibility status enforced server-side for
 * anonymous reads, which a site key would otherwise bypass:
 * - `content-entries` uses WordPress-shaped `status: 'published'`
 * - `comments` uses moderation `status: 'approved'`
 * - `menus` uses `isActive: true`
 */
const PINNED_STATUS: Record<string, string> = {
  comments: 'approved',
  'content-entries': 'published',
}

const ACTIVE_ONLY = new Set(['menus'])

/**
 * Query parameters a public read may never carry through the key: `draft` (latest
 * draft instead of published), `trash` (soft-deleted documents), any visitor-written
 * `_status` condition, and status/active overrides on collections pinned by policy.
 */
const isPrivilegedParam = (key: string, resource: string): boolean => {
  if (key === 'draft' || key === 'trash' || /^where(?:\[[^\]]*\])*\[_status\]/u.test(key)) return true
  if (resource in PINNED_STATUS && /^where(?:\[[^\]]*\])*\[status\]/u.test(key)) return true
  if (ACTIVE_ONLY.has(resource) && /^where(?:\[[^\]]*\])*\[isActive\]/u.test(key)) return true
  return false
}

export const publicReadSearch = (search: string, resource: string): string => {
  const params = new URLSearchParams(search)
  for (const key of [...params.keys()]) {
    if (isPrivilegedParam(key, resource)) params.delete(key)
  }
  if (VERSIONED.has(resource)) params.set('where[_status][equals]', 'published')
  if (resource in PINNED_STATUS) params.set('where[status][equals]', PINNED_STATUS[resource]!)
  if (ACTIVE_ONLY.has(resource)) params.set('where[isActive][equals]', 'true')
  const query = params.toString()
  return query ? `?${query}` : ''
}
