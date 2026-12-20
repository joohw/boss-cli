'use client'

import { useEffect, useState, useSyncExternalStore } from 'react'
import Dropdown from './Dropdown'

const downloads = 'https://downloads.boss-cli.com/desktop/latest/'
const packages = [
  ['Windows', 'x64', 'BossCLI-win-x64.exe'],
  ['macOS', 'Apple 芯片', 'BossCLI-mac-arm64.dmg'],
  ['macOS', 'Intel', 'BossCLI-mac-x64.dmg'],
] as const

type OS = 'Windows' | 'macOS' | null
const subscribe = () => () => {}
function platform(): OS {
  if (navigator.platform.startsWith('Win')) return 'Windows'
  if (navigator.platform.startsWith('Mac') && navigator.maxTouchPoints < 2) return 'macOS'
  return null
}

function Icon({ os }: { os: OS }) {
  return <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    {os === 'Windows' ? <path d="M1 3.7 10 2.5V11H1zm10.5-1.4L23 .7V11H11.5zM1 12.5h9V21L1 19.8zm10.5 0H23v10.3l-11.5-1.6z"/>
      : os === 'macOS' ? <path d="M17.1 0c.2 1.5-.5 3-1.3 4-1 1.1-2.3 1.8-3.7 1.7-.2-1.4.5-2.9 1.4-3.9C14.4.8 16 0 17.1 0ZM21.5 17.6c-.5 1.5-1 2.4-1.8 3.6-1.1 1.6-2.3 2.8-3.9 2.8-1.5 0-2.1-1-4-1s-2.6 1-4 1c-1.5 0-2.7-1.4-3.8-3C.8 16.5.5 10 4.1 7.3c1.7-1.3 4-1.6 6.1-.8.8.3 1.3.6 1.9.6 1 0 2.9-1.3 5-1.1 1.8.1 3.3.9 4.3 2.3-3.8 2.2-3.6 7.4.1 9.3Z"/>
      : <path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4" fill="none" stroke="currentColor" strokeWidth="2"/>}
  </svg>
}

export default function Download() {
  const os = useSyncExternalStore(subscribe, platform, () => null)
  const [chip, setChip] = useState<string>()
  useEffect(() => {
    if (os !== 'macOS') return
    const { userAgentData } = navigator as Navigator & {
      userAgentData?: { getHighEntropyValues(keys: string[]): Promise<{architecture?: string}> }
    }
    userAgentData?.getHighEntropyValues(['architecture']).then(({ architecture }) => setChip(architecture),
      () => setChip(undefined))
  }, [os])
  const target = os === 'Windows' ? packages[0] : chip === 'arm' ? packages[1] : chip === 'x86' ? packages[2] : null
  const label = <><Icon os={os}/>{os ? '下载 ' + os + ' 版' : '下载客户端'}</>
  return <div className="download" id="download">
    {target && <a className="download-main" href={downloads + target[2]} title={target[0] + ' · ' + target[1]}>{label}</a>}
    <Dropdown className="download-options">
      <summary aria-label={target ? '选择其他版本' : undefined}>
        {!target && label}
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="m3 6 5 5 5-5"/></svg>
      </summary>
      <div>
        {packages.map(([system, arch, file]) => <a key={file} href={downloads + file}>
          <Icon os={system}/><b>{system}</b><span>{arch}</span>
        </a>)}
      </div>
    </Dropdown>
  </div>
}
