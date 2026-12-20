const steps = [
  ['安装客户端', 'Windows 用户运行安装程序并启动 Boss CLI。Mac 用户打开 DMG，将 Boss CLI 拖到「应用程序」，从那里启动并授权安装 boss 命令。'],
  ['复制安装指令', <>在 <a href="/skill">Skill 页面</a>点击「复制安装指令」，粘贴到 AI 助手的对话中。需要登录时，请在客户端自行扫码或完成验证。</>],
  ['描述你要做的事', <>打开职位列表或会话，直接描述任务，或复制 <a href="/skill#examples">Skill 页的用法示例</a>。助手会读取当前标签页，在操作后重新检查页面。发送消息、修改数据或消耗配额前，Skill 要求先征得你的授权。</>],
] as const

export default function Features() {
  return <section id="start">
    <h2>第一次使用 boss-cli</h2>
    <p>准备好能执行本机命令的 AI 助手。Windows 和 Mac 均已内置运行环境。<a href="#download">选择系统并下载 ↑</a></p>
    {steps.map(([title, body], i) => <article key={title}>
      <span>0{i+1}</span><h3>{title}</h3><p>{body}</p>
    </article>)}
  </section>
}
