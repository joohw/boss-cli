import { readFile } from 'node:fs/promises'
import path from 'node:path'
import Image from 'next/image'
import Navbar from '@/components/Navbar'
import Footer from '@/components/Footer'
import { SITE_URL } from '@/lib/site'
import CopySkill from './CopySkill'

const agents = [
  { name: 'Claude Code', icon: 'claudecode' },
  { name: 'Cursor', icon: 'cursor' },
  { name: 'Gemini CLI', icon: 'gemini' },
  { name: 'GitHub Copilot', icon: 'copilot' },
  { name: 'Codex', icon: 'codex' },
  { name: 'OpenCode', icon: 'opencode' },
]

export const metadata = {
  title: '浏览器 Skill',
  description: '使用 boss-cli 的 Skill，让 AI 助手在当前标签页比较职位、整理会话或起草回复。',
  alternates: { canonical: SITE_URL + '/skill' },
  openGraph: { title: '浏览器 Skill | boss-cli', url: SITE_URL + '/skill' },
}

export default async function SkillPage() {
  const skill = await readFile(path.resolve('..', 'skills/boss-cli/SKILL.md'), 'utf8')
  if (!skill.trim()) throw new Error('skills/boss-cli/SKILL.md 为空')
  return <div className="landing">
    <Navbar />
    <main>
      <section className="flex min-h-[calc(100svh-154px)] flex-col justify-center">
        <h1>
          <span className="flex items-center gap-[0.35em]">
            让您的<span className="sr-only">AI 助手</span>
            <span aria-hidden="true" className="flex items-center gap-[0.2em] rounded-full bg-white px-[0.3em] py-[0.15em]">
              {agents.map(({ name, icon }) => (
                <Image key={icon} src={`/agent-icons/${icon}.svg`} alt="" title={name}
                  width={48} height={48} unoptimized
                  className="size-[0.6em]" />
              ))}
            </span>
          </span>
          学会 <em>Boss-cli</em>
        </h1>
        <CopySkill skill={skill} />
        <details className="mt-10 border-t border-slate-800 pt-5">
          <summary className="cursor-pointer text-slate-400 hover:text-teal-400">查看 Skill 原文</summary>
          <pre className="mt-4 whitespace-pre-wrap break-words text-sm">{skill}</pre>
        </details>
      </section>
    </main>
    <Footer />
  </div>
}
