'use client'

import { useEffect, useState, useSyncExternalStore } from 'react'

// The extension sets this immutable flag at document_start, before hydration.
const subscribe = () => () => {}
const inBoss = () => '__BOSS_CLI__' in window && window.__BOSS_CLI__ === true
const action = 'inline-flex min-h-11 items-center justify-center gap-2 whitespace-nowrap rounded-full border px-3 py-2 text-sm font-semibold min-[480px]:px-5 min-[480px]:py-3 min-[480px]:text-base'

export default function SkillActions({ instruction }: { instruction: string }) {
  const showBoss = useSyncExternalStore(subscribe, inBoss, () => false)
  const [toast, setToast] = useState<{ message: string; error: boolean } | null>(null)

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(null), toast.error ? 6000 : 3000)
    return () => window.clearTimeout(timer)
  }, [toast])

  async function copy() {
    try {
      await navigator.clipboard.writeText(instruction)
      setToast({ message: '已复制安装指令，请粘贴到 AI 助手的对话中。', error: false })
    } catch {
      setToast({ message: '复制失败，请检查剪贴板权限或展开下方原文手动复制。', error: true })
    }
  }
  return <div className="mt-4 flex flex-wrap items-center justify-start gap-3">
    <button type="button" onClick={copy} className={`${action} cursor-pointer border-transparent bg-teal-400 text-slate-950 hover:bg-teal-300`}>
      <svg className="max-[400px]:hidden" width="18" height="18" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.8" fill="none" aria-hidden="true">
        <rect x="8" y="8" width="13" height="13" rx="3" />
        <path d="M15 5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2" />
      </svg>
      复制安装指令
    </button>
    {showBoss && (
      <a href="https://www.zhipin.com/" className={`${action} border-teal-400/50 hover:bg-teal-400/10`}>
        打开 BOSS 直聘
        <svg className="max-[400px]:hidden" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M4 12h16m-7-7 7 7-7 7" />
        </svg>
      </a>
    )}
    <div role="status" className="pointer-events-none fixed inset-x-4 bottom-8 z-50 flex justify-center">
      {toast && (
        <div className={`rounded-xl border bg-slate-900 px-5 py-3 text-sm text-white shadow-lg ${toast.error ? 'border-rose-400' : 'border-teal-400'}`}>
          {toast.message}
        </div>
      )}
    </div>
  </div>
}
