import { RichText } from '@/components/blocks/RichText'
import { ContentContainer } from '@/components/design/Container'
import { Rule } from '@/components/design/Rule'
import type { SiteContext } from '@/lib/cms/context'
import type { CommentDoc } from '@/lib/cms/types'
import { buildCommentThreads, clampRating, countCommentThreads, type CommentThreadNode } from '@/lib/comments/tree'
import { labels as dictionary } from '@/lib/theme/labels'
import { dateText } from '@/lib/utils/dates'

/**
 * Approved comments & reviews (`comments` collection).
 *
 * Read-only by contract (there is no anonymous submission endpoint). Renders strictly
 * approved comments in chronological threaded order using the architectural hairline
 * scale. Staff-only fields (`authorEmail`, provenance, customer PII) are never read or
 * displayed. Returns `null` when there are no approved comments so documents without
 * discussion remain completely clean.
 */

const CommentItem = ({
  context,
  depth,
  node,
}: {
  context: SiteContext
  depth: number
  node: CommentThreadNode
}) => {
  const { comment, replies } = node
  const t = dictionary(context.locale)
  const author = comment.authorName?.trim() || t.anonymousAuthor
  const date = dateText(comment.submittedAt ?? comment.createdAt ?? null, context.locale)
  const rating = comment.commentType === 'review' ? clampRating(comment.rating) : null

  return (
    <li className={depth === 0 ? 'border-t border-line-structural py-6' : 'mt-4 border-s border-line-structural ps-5 pt-4'}>
      <article>
        <header className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
          <span className="type-ui">{author}</span>
          {date ? <time className="type-meta" dateTime={comment.submittedAt ?? comment.createdAt ?? undefined}>{date}</time> : null}
          {rating !== null ? (
            <span className="type-label border border-line-structural px-2 py-0.5">{t.reviewRating(rating)}</span>
          ) : null}
        </header>
        {comment.body ? (
          <div className="mt-3">
            <RichText anchorScope={null} content={comment.body as never} context={context} fallbackDir={context.dir} />
          </div>
        ) : null}
      </article>
      {replies.length > 0 ? (
        <ol className="mt-4">
          {replies.map((reply) => (
            <CommentItem context={context} depth={depth + 1} key={reply.comment.id} node={reply} />
          ))}
        </ol>
      ) : null}
    </li>
  )
}

export const CommentsSection = ({
  comments,
  context,
}: {
  comments: readonly CommentDoc[]
  context: SiteContext
}) => {
  const threads = buildCommentThreads(comments)
  if (threads.length === 0) return null

  const t = dictionary(context.locale)
  const total = countCommentThreads(threads)

  return (
    <ContentContainer className="pt-12">
      <section aria-labelledby="comments-heading">
        <Rule className="mb-8" />
        <div className="mb-6 flex max-w-[52rem] flex-wrap items-baseline justify-between gap-4">
          <h2 className="type-heading" id="comments-heading">
            {t.comments}
          </h2>
          <span className="type-meta">{t.commentCount(total)}</span>
        </div>
        <ol className="max-w-[52rem] border-b border-line-structural">
          {threads.map((node) => (
            <CommentItem context={context} depth={0} key={node.comment.id} node={node} />
          ))}
        </ol>
      </section>
    </ContentContainer>
  )
}
