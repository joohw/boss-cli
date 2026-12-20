import { readSkill } from '@/lib/skill'
import Image from 'next/image'
import Navbar from '@/components/Navbar'
import Demo from '@/components/Demo'
import Footer from '@/components/Footer'
import { SITE_URL } from '@/lib/site'
import SkillActions from './SkillActions'

const skillUrl = SITE_URL + '/skills/boss-cli/SKILL.md'
const installPrompt = `请帮我安装 boss-cli Skill。下载 ${skillUrl} 并将原文保存到你的技能目录下的 boss-cli/SKILL.md。`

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
  description: '复制 boss-cli Skill 安装指令，查看招聘和求职示例，让 AI 助手在当前标签页比较职位、整理会话或起草回复。',
  alternates: { canonical: SITE_URL + '/skill' },
  openGraph: { title: '浏览器 Skill | boss-cli', url: SITE_URL + '/skill' },
}

export default async function SkillPage() {
  const skill = await readSkill()
  return <div className="landing">
    <Navbar />
    <main>
      <section>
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
        <SkillActions instruction={installPrompt} />
        <div className="relative mt-10 border-t border-slate-800 pt-5 text-sm sm:text-base">
          <details>
            <summary className="w-fit cursor-pointer text-slate-400 hover:text-teal-400">查看 Skill 原文</summary>
            <pre className="mt-4 whitespace-pre-wrap break-words text-sm">{skill}</pre>
          </details>
          <a className="absolute right-0 top-5 hover:underline" href={skillUrl} download="SKILL.md">下载 SKILL.md</a>
        </div>
      </section>
      <Demo />
    </main>
    <Footer />
  </div>
}
