# 页面与通用命令

Boss CLI 在普通浏览器窗口打开 https://boss-cli.com/skill ，新标签页通过扩展的 `extension/newtab.html` 跳转到同一地址，保留原生标签栏和地址栏。CLI 复用当前标签页，不创建、关闭或切换标签。多个标签时要求只有一个页面可见。

Windows 安装后、macOS 首次启动并授权安装命令后，重新打开终端执行 `boss help`。两个平台均使用原生 boss 程序，无需 Node.js，详见[会话设计](client-session.md)。

官网 Skill 始终按完整路径调用命令。Windows PowerShell 使用 `& "$env:LOCALAPPDATA\Programs\BossCLI\bin\boss.exe" help`，macOS 使用 `/usr/local/bin/boss help`。助手无需重启以刷新 PATH。

| 命令 | 前提与结果 |
| --- | --- |
| `boss snapshot` | 在当前位置读取 URL 和可访问性树。 |
| `boss open <url>` | 仅接受 HTTP(S)，直接在当前标签页导航，等待 DOMContentLoaded。 |
| `boss click <ref>` | 点击当前操作树中的节点。 |
| `boss drag <from> <to>` | 用同一棵树的两个引用，从源节点可见区域中心按住左键，拖到目标可见区域中心释放。两者必须同时可见且中心无遮挡。也可显式传两个视口 CSS 像素坐标，如 drag "[100,80]" "[300,80]"。沿直线移动 8 步，不混用引用和坐标。 |
| `boss fill <ref> <text>` | 替换可编辑节点的内容，空字符串清空。 |
| `boss press <key>` | 向当前焦点发送按键。 |
| `boss scroll <pixels>` | 在窗口中心垂直滚动，负数向上。 |

客户端 0.8.3 和扩展 2.0.3 配合在普通 HTTP/HTTPS 页面显示操作指针。点击、拖拽和滚动等待指针到达，点击或拖拽目标发生变化时停止。手动鼠标不触发动效。

引用取自操作树中的方括号。文档或节点发生变化后重新读取树。操作不会隐式跳转至业务页。动态加载完成后可再次执行 `snapshot`。

## 官网导航

首页、Skill 页和博客页的页脚提供「另见 xhs-cli」链接，在当前标签页打开 https://xhs-cli.com/?ref=boss-cli 。

招聘与求职用法示例位于 [Skill 页的原文区域下方](https://boss-cli.com/skill#examples)，首页使用指南链接到该区域。

在 https://boss-cli.com/skill 点击「复制安装指令」，将包含 [SKILL.md 原文地址](https://boss-cli.com/skills/boss-cli/SKILL.md) 的短指令交给 AI 助手。页面也可查看和下载原文。扩展 2.0.3 起仅在 https://boss-cli.com 的顶层文档设置布尔标识 `window.__BOSS_CLI__`。客户端内的「打开 BOSS 直聘」在当前标签页前往 https://www.zhipin.com/ 。

页眉提供首页、Skill、博客、反馈和 GitHub 入口。「反馈」菜单可在当前标签页打开 [GitHub 新建 Issue 页面](https://github.com/joohw/boss-cli/issues/new)，或向 [sungizhow@gmail.com](mailto:sungizhow@gmail.com) 发送邮件。首页使用指南位于 `/#start`，常见问题位于 `/#faq`。博客的旧版提示链接到 `/#start`。

## 常用网址

| 网址 | 用途 |
| --- | --- |
| https://www.zhipin.com/web/user/?ka=header-login | 人工登录，打开后交还给用户 |
| https://www.zhipin.com/web/chat/index | 沟通列表和会话 |
| https://www.zhipin.com/web/chat/recommend | 推荐候选人 |
| https://www.zhipin.com/web/chat/search | 常规搜索 |
| https://www.zhipin.com/web/chat/aiform | 深度搜索 |
| https://www.zhipin.com/web/chat/job/list | 职位管理 |

内置守卫在 BOSS 业务页面启用，登录和安全验证页面允许正常导航。
