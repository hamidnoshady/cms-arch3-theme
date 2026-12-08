import 'server-only'

import type { SiteContext } from '@/lib/cms/context'
import { getActiveMenuForLocation, getFooter, getHeader } from '@/lib/cms/endpoints'
import { brandLogo, menuNavLinks, navLinks, type NavLink } from '@/lib/routing/nav'
import { switchTargets, switchTargetsForPath, type SwitchTarget, type TranslatedDoc } from '@/lib/seo/translations'

/**
 * Page chrome (navigation, footer, logo, language switch), assembled once per render.
 *
 * For both `header` and `footer` locations, checks the active named menu declared in
 * `site.menus` (`menus` collection) first and falls back transparently to the per-site
 * `header`/`footer` singletons when no active menu is assigned or populated.
 */
export type Chrome = {
  footerLinks: NavLink[]
  headerLinks: NavLink[]
  logo: { compact: null | string; primary: null | string }
  switchTargets: SwitchTarget[]
}

export const getHeaderNavLinks = async (ctx: SiteContext, currentPath: string): Promise<NavLink[]> => {
  const activeMenu = await getActiveMenuForLocation('header', ctx.site, ctx.locale, ctx.draft)
  if (activeMenu) {
    const links = await menuNavLinks(activeMenu, ctx, currentPath)
    if (links.length > 0) return links
  }
  const header = await getHeader(ctx.locale, ctx.draft)
  return navLinks(header?.navItems, ctx, currentPath)
}

export const getFooterNavLinks = async (ctx: SiteContext, currentPath: string): Promise<NavLink[]> => {
  const activeMenu = await getActiveMenuForLocation('footer', ctx.site, ctx.locale, ctx.draft)
  if (activeMenu) {
    const links = await menuNavLinks(activeMenu, ctx, currentPath)
    if (links.length > 0) return links
  }
  const footer = await getFooter(ctx.locale, ctx.draft)
  return navLinks(footer?.navItems, ctx, currentPath)
}

export const getChrome = async (
  ctx: SiteContext,
  currentPath: string,
  currentDoc?: TranslatedDoc,
  /** Locale-neutral query (e.g. `?q=…`) kept by a path-based language switch. */
  switchQuery = '',
): Promise<Chrome> => {
  const [headerLinks, footerLinks] = await Promise.all([
    getHeaderNavLinks(ctx, currentPath),
    getFooterNavLinks(ctx, currentPath),
  ])

  return {
    footerLinks,
    headerLinks,
    logo: brandLogo(ctx),
    switchTargets: currentDoc
      ? await switchTargets(ctx, currentDoc)
      : switchTargetsForPath(ctx, () => currentPath, switchQuery),
  }
}
