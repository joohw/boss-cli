'use client'

import { useState } from 'react'

const hiringExamples = {
  对比候选人: [
    '把当前页候选人的项目经验、技术栈和求职意向整理成表格，简历没写的地方标注“待确认”。',
    '对照我提供的职位描述，摘出这份简历里能体现岗位要求的经历，并注明原文出处。',
    '找出当前几份简历中都提到的技术，分别列出每个人实际用它解决过什么问题。',
  ],
  改职位描述: [
    '帮我改写当前职位描述，按工作内容、必备条件和加分项分段。保留原有薪资和地点，先给我看草稿。',
    '把“抗压能力强”“有主人翁意识”这类模糊要求换成具体工作场景。缺少背景的地方先问我。',
    '把这份职位描述精简到 200 字，开头说清楚新人入职后要解决的第一个问题。不要直接发布。',
  ],
  主动沟通: [
    '根据候选人最近的项目和岗位职责，写一条 80 字以内的开场白，提到一个具体的共同点。',
    '帮我起草一条消息，简要介绍团队正在做的项目，再问对方是否愿意了解这个岗位。',
    '对方问能否远程办公。请从职位描述里找依据，起草回复，未写明的政策不要承诺。',
  ],
  整理会话: [
    '整理当前页的未读会话，按候选人列出问题、可面试时间和待跟进事项。',
    '帮我回顾这段会话，把双方已确认的安排和还没确定的事项分开列出。',
    '汇总当前会话里候选人最关心的三个问题，看看哪些信息可以补充到职位描述中。',
  ],
  邀请面试: [
    '根据当前会话起草面试邀请，询问对方本周方便的两个时间段，先给我看，不要发送。',
    '根据双方确认的时间和方式，写一条面试提醒。缺少会议链接或地址时提醒我补充。',
    '帮我起草一条面试改期消息，简短致歉，并询问对方明天上午或后天下午是否方便。',
  ],
  准备面试: [
    '根据这份简历里最近的项目，准备三个追问，分别了解个人贡献、关键决策和结果验证。',
    '把岗位的核心职责转成五个情境面试题，每题附一个可以继续追问的细节。',
    '帮我安排一场 30 分钟的技术面试，按时间分配项目交流、现场讨论和候选人提问。',
  ],
}

const jobExamples = {
  找职位: [
    '帮我比较当前页的前 5 个前端岗位，按薪资、地点和经验要求列成表格。',
    '找出当前列表里明确支持远程办公的岗位，附上职位描述中的原句，别把弹性打卡算作远程。',
    '整理当前页面接受应届生的职位，把专业要求、实习要求和工作地点放在一起。',
  ],
  改简历: [
    '对照当前职位描述和我提供的简历，重写个人优势，突出最相关的两段经历，不添加未经证实的技能。',
    '把我的项目经历改成“问题、行动、结果”的写法，需要数据支撑的地方标出来，别编造数字。',
    '帮我把简历压缩到一页，列出建议删减的内容和理由。先给我修改稿，不要保存到平台。',
  ],
  分析岗位: [
    '拆解这份职位描述，把硬性要求、加分项和日常工作分开，列出三个需要向招聘方确认的问题。',
    '对照这两个岗位的职责，判断哪个更偏技术研发、哪个更偏项目协调，并引用具体描述。',
    '找出职位里关于试用期、薪资结构和工作时间的说明，没写清楚的地方列成提问清单。',
  ],
  整理会话: [
    '整理当前页的未读会话，按公司和职位列出对方的问题和需要我跟进的事项。',
    '把最近收到的面试安排按时间排序，标出时间冲突以及还缺少地址或会议链接的场次。',
    '回顾这段会话，列出我答应补充的材料和约定的提交时间。',
  ],
  起草回复: [
    '根据当前会话，帮我起草一条确认面试时间的回复，先给我看，不要发送。',
    '根据岗位要求和我的简历写一段 80 字以内的自我介绍，重点讲一个相关项目。',
    '帮我礼貌婉拒这次邀约，感谢对方的时间，并表达今后有合适机会时愿意保持联系。',
  ],
  准备面试: [
    '围绕当前岗位模拟一轮面试。每次只问一个问题，等我回答后给出反馈再继续。',
    '根据职位描述和我的项目经历，准备一段一分钟的面试自我介绍，保留具体事例。',
    '帮我准备三个反问面试官的问题，分别了解团队分工、入职目标和绩效评估方式。',
  ],
}

const roles = ['我要招聘', '我要找工作'] as const

export default function Demo() {
  const [role, setRole] = useState<typeof roles[number]>('我要招聘')
  return <section id="examples" className="examples" aria-label="用法示例">
    <div className="role-switch" role="group" aria-label="选择使用场景">
      {roles.map(label => <button key={label} type="button" aria-pressed={role === label}
        onClick={() => setRole(label)}>{label}</button>)}
    </div>
    <Prompts key={role} examples={role === '我要招聘' ? hiringExamples : jobExamples} />
  </section>
}

function Prompts({ examples }: { examples: Record<string, string[]> }) {
  const labels = Object.keys(examples)
  const [active, setActive] = useState(labels[0])
  return <div className="prompts">
    <div className="choices" role="group" aria-label="选择示例类别">
      {labels.map(label => <button key={label} aria-pressed={active === label}
        onClick={() => setActive(label)}>{label}</button>)}
    </div>
    <PromptList key={active} prompts={examples[active]} />
  </div>
}

function PromptList({ prompts }: { prompts: string[] }) {
  const [status, setStatus] = useState({ index: -1, text: '' })
  async function copy(index: number) {
    try {
      await navigator.clipboard.writeText(prompts[index])
      setStatus({ index, text: '已复制' })
    } catch {
      setStatus({ index, text: '复制失败' })
    }
  }
  return <ol>
    {prompts.map((prompt, index) => <li key={prompt} className="prompt-line">
      <span aria-hidden="true">›</span><p>{prompt}</p>
      <button onClick={() => copy(index)} aria-live="polite">
        {status.index === index ? status.text : '复制指令'}
      </button>
    </li>)}
  </ol>
}
