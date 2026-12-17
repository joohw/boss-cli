'use client'

import { useEffect, useState } from 'react'

export default function CopySkill({ skill }: { skill: string }) {
  const [toast, setToast] = useState<{ message: string; error: boolean } | null>(null)

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(null), toast.error ? 6000 : 3000)
    return () => window.clearTimeout(timer)
  }, [toast])

  async function copy() {
    try {
      await navigator.clipboard.writeText(skill)
      setToast({ message: '已复制，请粘贴到助手的对话中。', error: false })
    } catch {
      setToast({ message: '复制失败，请检查剪贴板权限或展开下方原文手动复制。', error: true })
    }
  }
  return <div className="mt-4 flex flex-wrap items-center gap-3">
    <button type="button" onClick={copy} className="flex cursor-pointer items-center gap-2 rounded-full bg-teal-400 px-4 py-3 font-semibold text-slate-950 hover:bg-teal-300 sm:px-6">
      <svg width="18" height="18" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.8" fill="none" aria-hidden="true">
        <rect x="8" y="8" width="13" height="13" rx="3" />
        <path d="M15 5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2" />
      </svg>
      复制 Skill
    </button>
    <a href="https://www.zhipin.com/" className="flex items-center gap-2 rounded-full px-4 py-3 font-semibold ring-1 ring-inset ring-teal-500 hover:bg-teal-400/10 sm:px-6">
      立刻开始使用
      <svg width="18" height="18" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2" fill="none" aria-hidden="true">
        <path d="M4 12h16m-7-7 7 7-7 7" />
      </svg>
    </a>
    <div role="status" className="pointer-events-none fixed inset-x-4 bottom-8 z-50 flex justify-center">
      {toast && (
        <div className={`rounded-xl border bg-slate-900 px-5 py-3 text-sm text-white shadow-lg ${toast.error ? 'border-rose-400' : 'border-teal-400'}`}>
          {toast.message}
        </div>
      )}
    </div>
  </div>
}
