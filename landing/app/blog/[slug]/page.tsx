import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import ArchiveNotice from '@/components/ArchiveNotice'
import StructuredData from '@/components/StructuredData'
import { blogBySlug, BLOG_POSTS, buildBlogPostingJsonLd, getBlogPost } from '@/lib/blog'
import { renderMarkdown } from '@/lib/markdown'
import { SITE_URL, SOCIAL_IMAGE } from '@/lib/site'

type PageProps = {
  params: Promise<{ slug: string }>
}

export const dynamicParams = false

export function generateStaticParams() {
  return BLOG_POSTS.map((post) => ({ slug: post.slug }))
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params
  const post = getBlogPost(slug)
  if (!post) return {}

  const url = `${SITE_URL}/blog/${post.slug}`

  return {
    title: post.title,
    description: post.description || undefined,
    alternates: {
      canonical: url,
    },
    openGraph: {
      type: 'article',
      url,
      title: post.title,
      description: post.description || undefined,
      locale: 'zh_CN',
      publishedTime: post.date || undefined,
      images: [SOCIAL_IMAGE],
    },
    twitter: {
      card: 'summary_large_image',
      title: post.title,
      description: post.description || undefined,
      images: [SOCIAL_IMAGE],
    },
  }
}

export default async function BlogPostPage({ params }: PageProps) {
  const { slug } = await params
  if (!blogBySlug(slug)) notFound()

  const post = getBlogPost(slug)
  if (!post) notFound()

  const html = await renderMarkdown(post.body)
  const jsonLd = buildBlogPostingJsonLd(slug)

  return (
    <>
      <StructuredData data={jsonLd} />
      <main className="mx-auto max-w-3xl px-5 py-10 sm:px-8 sm:py-16">
        <Link href="/blog" className="text-sm text-slate-400 hover:text-white transition-colors">
          ← 返回博客
        </Link>
        <article className="mt-6">
          <header className="mb-9">
            <h1 className="mb-4 text-3xl font-bold leading-snug text-balance sm:text-4xl">{post.title}</h1>
            {post.date ? <time className="font-mono text-sm text-slate-400">{post.date}</time> : null}
            {post.description ? (
              <p className="my-6 text-lg leading-8 text-slate-300">{post.description}</p>
            ) : null}
            <ArchiveNotice />
          </header>
          <div className="blog-prose" dangerouslySetInnerHTML={{ __html: html }} />
        </article>
      </main>
    </>
  )
}
