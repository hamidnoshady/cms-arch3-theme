import type { MetadataRoute } from 'next'

import { getSiteOrNull } from '@/lib/cms/endpoints'

/** Per-site robots. Unreachable or non-serving sites are closed entirely. */
export default async function robots(): Promise<MetadataRoute.Robots> {
  if (process.env.ESHOBE_SHOWCASE === 'true') {
    return { rules: [{ disallow: '/', userAgent: '*' }] }
  }
  const site = await getSiteOrNull()
  if (!site || site.status !== 'active') {
    return { rules: [{ disallow: '/', userAgent: '*' }] }
  }
  return {
    rules: [
      {
        disallow: ['/api/', '/search', '/en/search'],
        userAgent: '*',
      },
    ],
    sitemap: `https://${site.domain}/sitemap.xml`,
  }
}
