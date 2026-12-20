import GitHubLink from './GitHubLink'

export default function Footer() {
  return <footer className="site-foot">
    <div>
      <strong>boss-cli</strong>
      <span>仅供学习交流</span>
      <a className="whitespace-nowrap" href="https://xhs-cli.com/?ref=boss-cli">另见 xhs-cli</a>
      <GitHubLink />
    </div>
  </footer>
}
