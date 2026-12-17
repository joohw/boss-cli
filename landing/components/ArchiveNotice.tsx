import Link from 'next/link'

export default function ArchiveNotice() {
  return (
    <aside className="flex flex-wrap items-center gap-x-5 gap-y-2 border-l-2 border-teal-400 bg-teal-400/5 px-4 py-3 text-sm leading-6 text-slate-300">
      文章中的命令适用于旧版 boss-cli。
      <Link href="/#start" className="text-teal-300 hover:underline">查看新版使用指南 →</Link>
    </aside>
  )
}
