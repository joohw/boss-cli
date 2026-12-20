import Download from './Download'

export default function Hero() {
  return <section className="intro">
    <div className="intro-copy">
      <span className="release"><b>开源项目</b> Windows · macOS</span>
      <h1>让 AI 帮你<br />操作 <em>BOSS 直聘</em></h1>
      <p>用一句话告诉 AI 你想做什么。boss-cli 让它读懂当前页面，帮你对比候选人、筛选职位，或起草回复。发送前，由你确认。</p>
      <Download />
    </div>
    <svg className="globe" viewBox="0 0 400 340" fill="none" aria-hidden="true">
      <defs>
        <pattern id="dots" width="14" height="14" patternUnits="userSpaceOnUse">
          <circle cx="2" cy="2" r="1" fill="#334155"/>
        </pattern>
        <radialGradient id="sea" cx="30%" cy="25%" r="80%">
          <stop stopColor="#115e59"/><stop offset="1" stopColor="#020617"/>
        </radialGradient>
      </defs>
      <rect width="400" height="340" fill="url(#dots)"/>
      <g transform="translate(198 170) rotate(-23)" stroke="#14b8a6" strokeWidth="1">
        <circle r="136" fill="url(#sea)"/>
        {[32,64,92,115,130].map(r => <ellipse key={r} rx={r} ry="136" />)}
        {[-120,-96,-66,-34,0,34,66,96,120].map(y => {
          const x = Math.sqrt(136**2-y*y)
          return <path key={y} d={`M ${-x} ${y} Q 0 ${y + x*.32} ${x} ${y}`}/>
        })}
        <path d="M0 -136V136"/>
        <path className="orbit" pathLength="1" d="M-125 -55 C-256 -39 -180 37 0 37 S255 -39 125 -55" stroke="#99f6e4" strokeWidth="2"/>
        <circle cx="-167" cy="5" r="7" fill="#99f6e4"/>
      </g>
      <path className="globe-pointer" d="M264 190L371 241 326 253 355 300 332 314 303 265 273 300Z" stroke="#020617" strokeWidth="6" strokeLinejoin="round" fill="#f8fafc"/>
    </svg>
  </section>
}
