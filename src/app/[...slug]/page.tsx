import { CatchAllView, catchAllMetadata } from '@/views/CatchAllView'

type Params = Promise<{ slug?: string[] }>
type SearchParams = Promise<{ page?: string }>

export const generateMetadata = async ({ params }: { params: Params }) => {
  const { slug = [] } = await params
  return catchAllMetadata('fa', slug)
}

export default async function Page({
  params,
  searchParams,
}: {
  params: Params
  searchParams: SearchParams
}) {
  const [{ slug = [] }, query] = await Promise.all([params, searchParams])
  const page = Math.max(1, Number(query.page ?? 1) || 1)
  return <CatchAllView locale="fa" page={page} segments={slug} />
}
