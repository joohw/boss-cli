import Link from 'next/link'
import { REPO } from '@/lib/site'
import Dropdown from './Dropdown'
import GitHubLink from './GitHubLink'

const feedbackEmail = 'sungizhow@gmail.com'

export default function Navbar() {
  return <header className="site-nav">
    <nav aria-label="主导航">
      <Link href="/" className="wordmark">boss-cli</Link>
      <Link href="/skill">Skill</Link>
      <Link href="/blog">博客</Link>
      <Dropdown className="relative group">
        <summary className="flex cursor-pointer items-center gap-1 hover:text-teal-400 [&::-webkit-details-marker]:hidden">
          反馈
          <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true" className="group-open:rotate-180">
            <path d="m3 6 5 5 5-5" />
          </svg>
        </summary>
        <div className="absolute right-0 top-full z-20 mt-3 w-56 rounded-xl border border-slate-700 bg-slate-900 p-1.5 text-sm shadow-xl">
          <a className="block rounded-lg px-3 py-2.5 hover:bg-slate-800" href={`${REPO}/issues/new`}>提交 GitHub Issue</a>
          <a className="block rounded-lg px-3 py-2.5 hover:bg-slate-800" href={`mailto:${feedbackEmail}`}>
            邮件反馈
            <span className="block text-slate-400">{feedbackEmail}</span>
          </a>
        </div>
      </Dropdown>
      <GitHubLink />
    </nav>
  </header>
}
