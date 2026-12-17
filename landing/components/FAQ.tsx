import Link from 'next/link'

const questions = [
  ['需要自己敲命令吗？', <>不用。启动 Boss CLI，将 <Link href="/skill">Skill</Link> 粘贴到能执行本机命令的 AI 助手对话中，直接说出你想做的事。</>],
  ['可以直接用平时的浏览器吗？', 'boss-cli 只连接已启动的 Boss CLI。请在这个客户端里打开 BOSS 直聘，并自行完成登录、扫码和安全验证。'],
  ['打开多个标签页时，怎么指定操作对象？', '切换到想操作的标签页，再让助手读取页面。如果多个窗口同时显示页面，请先最小化其他 Boss CLI 窗口。'],
  ['可以只起草回复，不发送吗？', '可以。直接说「先给我看草稿，不要发送」。按照 Skill 的要求，助手在发送消息、修改数据或消耗配额前需要获得你的授权。'],
  ['连接不上 Boss CLI 怎么办？', '确认客户端正在运行，重新打开 AI 助手并执行 boss help。Mac 用户请确认已授权安装命令，并在终端执行 command -v boss，检查结果是否为 /usr/local/bin/boss。'],
] as const

export default function FAQ() {
  return <section id="faq">
    <h2 className="mb-8">常见问题</h2>
    {questions.map(([question, answer]) => (
      <details key={question} className="group border-t border-slate-800">
        <summary className="flex cursor-pointer items-center justify-between gap-4 py-6 text-lg font-semibold hover:text-teal-300 sm:text-xl">
          {question}
          <span aria-hidden="true" className="text-2xl font-normal text-teal-400 group-open:rotate-45">+</span>
        </summary>
        <p className="max-w-3xl pb-6">{answer}</p>
      </details>
    ))}
  </section>
}
