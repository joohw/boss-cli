'use client'

import { useEffect, useRef } from 'react'

const downloads = 'https://downloads.boss-cli.com/desktop/latest/'

const packages = [
  ['Windows', 'x64', 'BossCLI-win-x64.exe'],
  ['macOS', 'Apple 芯片', 'BossCLI-mac-arm64.dmg'],
  ['macOS', 'Intel', 'BossCLI-mac-x64.dmg'],
]

export default function Download() {
  const menu = useRef<HTMLDetailsElement>(null)
  useEffect(() => {
    const el = menu.current!
    function closeOutside(event: Event) {
      if (!el.contains(event.target as Node)) el.open = false
    }
    document.addEventListener('pointerdown', closeOutside)
    document.addEventListener('focusin', closeOutside)
    return () => {
      document.removeEventListener('pointerdown', closeOutside)
      document.removeEventListener('focusin', closeOutside)
    }
  }, [])

  return <details className="download" id="download" ref={menu} onKeyDown={event => {
    if (event.key === 'Escape') {
      event.currentTarget.open = false
      event.currentTarget.querySelector('summary')?.focus()
    }
  }}>
    <summary>
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4"/>
      </svg>
      下载客户端
      <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="m3 6 5 5 5-5"/></svg>
    </summary>
    <div>
      {packages.map(([os, arch, file]) => <a key={file} href={downloads + file}
        onClick={() => { menu.current!.open = false }}>
        <b>{os}</b><span>{arch}</span>
      </a>)}
    </div>
  </details>
}
