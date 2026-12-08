import 'server-only'

import type { SiteContext } from '@/lib/cms/context'
import type { CmsLink, MenuDoc, NavItem } from '@/lib/cms/types'
import { mediaUrl } from '@/lib/utils/media'

import { resolveCmsLink, type ResolvedLink } from './links'
import { href } from './locale'
import { buildMenuTree, type MenuNode } from './menus'
import { resolveThemeRoute } from './resolve'

/**
 * CMS navigation → theme URLs.
 *
 * Supports both:
 * 1. Named navigation trees (`menus` collection, grouped by `parentKey` and sorted by
 *    `menuOrder`, published items only), and
 * 2. The `header`/`footer` per-site singletons (`navItems[]`).
 */

export type NavLink = {
  children?: NavLink[]
  current: boolean
  external: boolean
  href: string
  label: string
  newTab: boolean
}

const localizedCurrentPath = (currentPath: string, ctx: SiteContext): string => {
  const first = currentPath.split(/[/?#]/u)[1] ?? ''
  return first === ctx.locale && ctx.locale !== ctx.site.defaultLocale
    ? currentPath
    : href(currentPath, ctx.locale, ctx.site)
}

/**
 * A menu item's target, through the one link resolver every CMS link uses
 * (`links.ts`): references by id, section bindings, validated custom URLs, and the
 * locale prefix applied exactly once.
 */
export const linkHref = async (link: CmsLink | null | undefined, ctx: SiteContext): Promise<null | string> =>
  (await resolveCmsLink(link, ctx))?.href ?? null

export const navLinks = async (
  items: NavItem[] | null | undefined,
  ctx: SiteContext,
  currentPath: string,
): Promise<NavLink[]> => {
  const here = localizedCurrentPath(currentPath, ctx)
  const resolved = await Promise.all(
    (items ?? []).map(async (item) => {
      const link = item.link
      const target = await resolveCmsLink(link, ctx)
      if (!target) return null
      const label = (link?.label ?? '').trim() || labelFromUrl(target.href)
      return {
        current: !target.external && samePath(target.href, here),
        external: target.external,
        href: target.href,
        label,
        newTab: target.newTab,
      } satisfies NavLink
    }),
  )
  return resolved.filter((entry): entry is NavLink => Boolean(entry))
}

const toNavLink = (node: MenuNode): NavLink => ({
  ...(node.children.length > 0 ? { children: node.children.map(toNavLink) } : {}),
  current: node.current,
  external: node.external,
  href: node.href,
  label: node.label,
  newTab: node.newTab,
})

/**
 * Resolve a named `menus` document into nested `NavLink[]`, honoring `status === 'published'`,
 * `parentKey` hierarchy, `menuOrder` sibling sorting, and same-site published reference checks.
 */
export const menuNavLinks = async (
  menu: MenuDoc | null | undefined,
  ctx: SiteContext,
  currentPath: string,
): Promise<NavLink[]> => {
  if (!menu || menu.isActive === false || !menu.items || menu.items.length === 0) return []
  const here = localizedCurrentPath(currentPath, ctx)

  const resolvedMap = new Map<string, ResolvedLink>()
  await Promise.all(
    menu.items.map(async (item) => {
      if (!item || item.status !== 'published' || !item.key) return
      const resolved = await resolveCmsLink(
        {
          newTab: item.newTab,
          reference: item.reference,
          type: item.type ?? (item.reference ? 'reference' : 'custom'),
          url: item.url,
        },
        ctx,
      )
      if (resolved) resolvedMap.set(item.key.trim(), resolved)
    }),
  )

  const tree = buildMenuTree(menu.items, (item) => {
    const target = resolvedMap.get(item.key.trim())
    if (!target) return null
    return {
      current: !target.external && samePath(target.href, here),
      external: target.external,
      fallbackLabel: labelFromUrl(target.href),
      href: target.href,
      newTab: target.newTab,
    }
  })

  return tree.map(toNavLink)
}

const labelFromUrl = (url: string): string => {
  try {
    const pathname = url.startsWith('http') ? new URL(url).pathname : url
    const last = pathname.split('/').filter(Boolean).at(-1) ?? ''
    return decodeURIComponent(last)
  } catch {
    return url
  }
}

/** Compares only the pathname (query strings must not affect "current"). */
export const samePath = (a: string, b: string): boolean => {
  const path = (value: string): string => {
    try {
      return (value.startsWith('http') ? new URL(value).pathname : value.split('?')[0] ?? value).replace(/\/$/, '') || '/'
    } catch {
      return value
    }
  }
  return path(a) === path(b)
}

/**
 * Logo URLs for the chrome, both slots resolved: `primary` for the desktop header,
 * `compact` for phones/tablets (each falls back to the other when only one asset was
 * uploaded — `Logo` then renders a single image). Never bundled artwork.
 */
export const brandLogo = (ctx: SiteContext) => {
  const branding = ctx.site.branding
  const origin = ctx.site.media.origin
  const compact = mediaUrl(branding?.compactLogo ?? branding?.logoCompact ?? null, origin)
  const primary = mediaUrl(branding?.primaryLogo ?? branding?.logo ?? null, origin)
  const home = mediaUrl(branding?.homeLogo ?? null, origin)
  return { compact: compact ?? primary, home: home ?? primary, primary }
}

/** Route helper reused by `generateMetadata` and page bodies. */
export const routePathFor = (segments: string[], ctx: SiteContext): string => {
  const route = resolveThemeRoute(segments, ctx.site)
  return href('/', route.locale, ctx.site)
}
