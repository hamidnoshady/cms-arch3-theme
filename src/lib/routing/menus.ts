import type { MenuItemDoc } from '@/lib/cms/types'

/**
 * Pure named-menu tree builder (`menus` collection).
 *
 * Rules mirrored from `docs/themes/cms-api.md` §6 (`menus`):
 * - Render only items whose `status` is `'published'`.
 * - Drop any item whose reference fails to resolve to a published same-site target.
 * - Group items by `parentKey` (empty/null = root) and sort siblings by `menuOrder`.
 * - Guard against cycles or dangling parents safely.
 */

export type ResolvedMenuItemTarget = {
  current: boolean
  external: boolean
  fallbackLabel?: string
  href: string
  newTab: boolean
}

export type MenuNode = {
  children: MenuNode[]
  cssClasses: string[]
  current: boolean
  description: null | string
  external: boolean
  href: string
  key: string
  label: string
  newTab: boolean
}

const parseCssClasses = (raw: MenuItemDoc['cssClasses']): string[] => {
  if (Array.isArray(raw)) {
    return raw.filter((value): value is string => typeof value === 'string' && value.trim().length > 0).map((value) => value.trim())
  }
  if (typeof raw === 'string' && raw.trim()) {
    return raw.trim().split(/\s+/u).filter(Boolean)
  }
  return []
}

export const orderPublishedMenuItems = (
  items: readonly MenuItemDoc[] | null | undefined,
): MenuItemDoc[] => {
  if (!items || items.length === 0) return []
  return items
    .map((item, index) => ({ index, item }))
    .filter(({ item }) => item && item.status === 'published' && typeof item.key === 'string' && item.key.trim().length > 0)
    .sort((a, b) => {
      const orderDiff = (a.item.menuOrder ?? 0) - (b.item.menuOrder ?? 0)
      return orderDiff !== 0 ? orderDiff : a.index - b.index
    })
    .map(({ item }) => item)
}

export const buildMenuTree = (
  items: readonly MenuItemDoc[] | null | undefined,
  resolveItem: (item: MenuItemDoc) => null | ResolvedMenuItemTarget,
): MenuNode[] => {
  const published = orderPublishedMenuItems(items)
  if (published.length === 0) return []

  const nodesByKey = new Map<string, MenuNode>()
  const parentByKey = new Map<string, null | string>()
  const orderedKeys: string[] = []

  for (const item of published) {
    const key = item.key.trim()
    if (nodesByKey.has(key)) continue
    const target = resolveItem(item)
    if (!target) continue

    const label = (item.label ?? '').trim() || (target.fallbackLabel ?? '').trim() || target.href
    nodesByKey.set(key, {
      children: [],
      cssClasses: parseCssClasses(item.cssClasses),
      current: target.current,
      description: item.description?.trim() || null,
      external: target.external,
      href: target.href,
      key,
      label,
      newTab: target.newTab,
    })
    const parent = typeof item.parentKey === 'string' && item.parentKey.trim() ? item.parentKey.trim() : null
    parentByKey.set(key, parent === key ? null : parent)
    orderedKeys.push(key)
  }

  const wouldCycle = (key: string, candidateParent: string): boolean => {
    const visited = new Set<string>([key])
    let cursor: null | string = candidateParent
    while (cursor) {
      if (visited.has(cursor)) return true
      visited.add(cursor)
      cursor = parentByKey.get(cursor) ?? null
    }
    return false
  }

  const roots: MenuNode[] = []
  for (const key of orderedKeys) {
    const node = nodesByKey.get(key)!
    const parentKey = parentByKey.get(key) ?? null
    if (!parentKey) {
      roots.push(node)
      continue
    }
    const parent = nodesByKey.get(parentKey)
    if (parent && !wouldCycle(key, parentKey)) {
      parent.children.push(node)
    }
    // If parent was unpublished/dropped, omit orphaned descendants so unpublished subtrees do not leak.
  }

  return roots
}

export const flattenMenuTree = (nodes: readonly MenuNode[]): MenuNode[] => {
  const out: MenuNode[] = []
  const walk = (list: readonly MenuNode[]) => {
    for (const node of list) {
      out.push(node)
      if (node.children.length > 0) walk(node.children)
    }
  }
  walk(nodes)
  return out
}
