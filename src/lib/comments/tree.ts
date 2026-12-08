import type { CommentDoc } from '@/lib/cms/types'

/**
 * Pure comment filtering and threading helpers (`comments` collection).
 *
 * Defense-in-depth: filters strictly to `status === 'approved'` so pending, spam, or
 * trashed comments can never enter the rendered tree even if an upstream caller missed
 * a query filter.
 */

export type CommentThreadNode = {
  comment: CommentDoc
  replies: CommentThreadNode[]
}

const parentIdOf = (parent: CommentDoc['parent']): null | string => {
  if (!parent) return null
  if (typeof parent === 'string') return parent.trim() || null
  if (typeof parent === 'object' && typeof parent.id === 'string') return parent.id.trim() || null
  return null
}

export const clampRating = (value: unknown): null | number => {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null
  if (value < 0 || value > 5) return null
  return Math.round(value * 10) / 10
}

export const buildCommentThreads = (
  comments: readonly CommentDoc[] | null | undefined,
): CommentThreadNode[] => {
  if (!comments || comments.length === 0) return []

  const approved = comments
    .filter((comment) => comment && comment.status === 'approved' && typeof comment.id === 'string' && comment.id.length > 0)
    .sort((a, b) =>
      String(a.submittedAt ?? a.createdAt ?? '').localeCompare(String(b.submittedAt ?? b.createdAt ?? '')),
    )

  const nodes = new Map<string, CommentThreadNode>()
  const parents = new Map<string, null | string>()
  for (const comment of approved) {
    if (nodes.has(comment.id)) continue
    nodes.set(comment.id, { comment, replies: [] })
    const parentId = parentIdOf(comment.parent)
    parents.set(comment.id, parentId === comment.id ? null : parentId)
  }

  const wouldCycle = (id: string, parentId: string): boolean => {
    const visited = new Set<string>([id])
    let cursor: null | string = parentId
    while (cursor) {
      if (visited.has(cursor)) return true
      visited.add(cursor)
      cursor = parents.get(cursor) ?? null
    }
    return false
  }

  const roots: CommentThreadNode[] = []
  for (const [id, node] of nodes) {
    const parentId = parents.get(id) ?? null
    const parent = parentId ? nodes.get(parentId) : undefined
    if (parent && parentId && !wouldCycle(id, parentId)) {
      parent.replies.push(node)
    } else {
      roots.push(node)
    }
  }

  return roots
}

export const countCommentThreads = (nodes: readonly CommentThreadNode[]): number =>
  nodes.reduce((sum, node) => sum + 1 + countCommentThreads(node.replies), 0)
