import type { Metadata } from 'next'
import Link from 'next/link'
import ArchiveNotice from '@/components/ArchiveNotice'
import StructuredData from '@/components/StructuredData'
import { getAllBlogPosts } from '@/lib/blog'
import { SITE_URL, SOCIAL_IMAGE } from '@/lib/site'

const blogTitle = 'boss-cli 博客：Boss直聘招聘自动化实践'
const blogDescription =
  'boss-cli 博客：Boss直聘招聘自动化、候选人管理、批量消息发送与 AI Agent 集成实践。'

export const metadata: Metadata = {
  title: blogTitle,
  description: blogDescription,
  alternates: {
    canonical: `${SITE_URL}/blog`,
  },
  openGraph: {
    type: 'website',
    url: `${SITE_URL}/blog`,
    title: blogTitle,
    description: blogDescription,
    locale: 'zh_CN',
    images: [SOCIAL_IMAGE],
  },
  twitter: {
    card: 'summary_large_image',
    title: blogTitle,
    description: blogDescription,
    images: [SOCIAL_IMAGE],
  },
}

export default function BlogIndexPage() {
  const posts = getAllBlogPosts()
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Blog',
    '@id': `${SITE_URL}/blog#blog`,
    url: `${SITE_URL}/blog`,
    name: 'boss-cli 博客',
    description: 'Boss直聘招聘自动化教程、HR 效率技巧与产品实践。',
    inLanguage: 'zh-CN',
    blogPost: posts.map((post) => ({
      '@type': 'BlogPosting',
      headline: post.title,
      description: post.description,
      datePublished: post.date,
      url: `${SITE_URL}/blog/${post.slug}`,
    })),
  }

  return (
    <>
      <StructuredData data={jsonLd} />
      <main className="mx-auto max-w-5xl px-5 py-12 sm:px-12 sm:py-20">
        <h1 className="mb-6 text-4xl font-bold tracking-tight sm:text-5xl">boss-cli 博客</h1>
        <ArchiveNotice />
        {posts.length === 0 ? (
          <p className="mt-10 text-slate-400">暂无文章。</p>
        ) : (
          <ul className="mt-10 divide-y divide-slate-800 border-y border-slate-800">
            {posts.map((post) => (
              <li key={post.slug}>
                <Link
                  href={`/blog/${post.slug}`}
                  className="group grid grid-cols-[1fr_auto] gap-x-4 gap-y-3 py-8 sm:grid-cols-[8rem_1fr_auto] sm:py-10"
                >
                  {post.date && <time className="font-mono text-sm text-slate-400 sm:pt-1">{post.date}</time>}
                  <div className="col-start-1 sm:col-start-2">
                    <h2 className="text-xl font-semibold transition-colors group-hover:text-teal-300 sm:text-2xl">
                      {post.title}
                    </h2>
                    {post.description && <p className="mt-3 leading-7 text-slate-400">{post.description}</p>}
                  </div>
                  <span aria-hidden="true" className="col-start-2 row-start-1 text-2xl leading-6 text-teal-400 motion-safe:transition-transform group-hover:translate-x-1 sm:col-start-3">→</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </main>
    </>
  )
}
