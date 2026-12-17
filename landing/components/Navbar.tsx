import Link from 'next/link'
import GitHubLink from './GitHubLink'

export default function Navbar() {
  return <header className="site-nav">
    <nav aria-label="主导航">
      <Link href="/" className="wordmark">boss-cli</Link>
      <Link href="/skill">Skill</Link>
      <Link href="/blog">博客</Link>
      <GitHubLink />
    </nav>
  </header>
}
