# Boss CLI

> **本项目仅供学习交流。**

适用于 Windows x64 和 macOS（Apple 芯片及 Intel）的独立客户端，内置 Chrome for Testing、页面守卫和供 Codex 调用的操作树工具。只通过本机 CDP 控制已启动的客户端。启动页和新标签页均打开 [Skill 页面](https://boss-cli.com/skill)，提供「复制安装指令」，操作和登录都在当前标签页进行。

## 使用

Boss CLI 已停止通过 npm 分发，请使用官网提供的安装包。

从[官网](https://boss-cli.com/#download)下载对应安装包，启动客户端后点击「复制安装指令」并发给能执行本机命令的 AI 助手。

- Windows x64 运行 EXE 即可安装客户端和 `boss` 命令，无需另装 Node.js 或 npm。安装后重新打开终端或 AI 助手。若曾安装旧版全局命令，用 `Get-Command boss -All` 检查首项是否为安装目录下的 `bin\boss.exe`。
- macOS 打开 DMG，将 Boss CLI 拖至「应用程序」，从那里启动并授权安装 `boss` 命令。无需另装 Node.js 或 npm。重新打开终端或 AI 助手，用 `command -v boss` 确认入口为 `/usr/local/bin/boss`。

```powershell
boss snapshot
boss open "https://www.zhipin.com/web/user/?ka=header-login"
```

扫码或验证由用户完成。操作树显示 URL、角色、名称、状态及节点引用。用实际引用替换下表中的 ref，省略方括号。

客户端 0.8.3 内置扩展 2.0.3。普通 HTTP/HTTPS 网页上，CLI 点击、拖拽和滚动前会先将操作指针移动到目标。手动鼠标不触发动效。扩展在本机保留最后的视口坐标。旧客户端需更新安装包才能使用动效。

| 参数 | 操作 |
| --- | --- |
| snapshot | 读取主文档操作树 |
| open URL | 在原窗口导航到 HTTP(S) 网址 |
| click ref | 点击当前可见节点 |
| drag from to | 按住源节点拖到目标节点后释放，可用两个可见节点引用或两个视口坐标，如 drag "[100,80]" "[300,80]" |
| fill ref text | 替换普通文本框内容 |
| press Enter | 向焦点发送按键 |
| scroll 600 | 在窗口中心向下滚动 600 像素，负数向上 |

命令完成后输出当前操作树。异步页面可再次读取。引用过期或目标标签页不明确时停止，禁止自动重放有副作用的操作。旧版招聘业务子命令已移除。

## 从源码构建

CLI 和扩展更新器由 Go 1.25+ 编译为单个原生程序，客户端无需 Node.js。开发环境使用 Go、Node.js 22.15+ 和 pnpm 11.25.0，Node.js 用于测试、扩展签名与构建工具。Windows x64 还需 PowerShell 7、.NET Framework 4.x、curl.exe、tar.exe 和可从 PATH 调用的 NSIS 3（makensis.exe）。

```powershell
pnpm install --frozen-lockfile
pnpm run build:client
pnpm run test:client
pnpm run test:extension
```

输出为 `.client-build/BossCLI-win-x64.exe`。`test:extension` 验证扩展的安全资产拦截、提前连接调试器和隐藏帧覆盖，需先完成 `build:client`。开发时运行 `pnpm run dev snapshot`。本地 CDP 默认仅监听 127.0.0.1:53470，未启用身份验证，不要转发端口。客户端隐藏扩展调试横幅，守卫仍会运行。

macOS 在安装 Xcode 命令行工具后执行 `pnpm install --frozen-lockfile` 和 `pnpm run build:mac`，生成与本机架构匹配的 DMG。

## GitHub Actions

在 Actions 的 **Build installers** 中选分支手动运行，可下载三个构建产物。推送新的 `v*` 标签时，三个构建全部成功后才创建 GitHub Release 并附加 SHA256SUMS。安装包同步分发到 Cloudflare R2，官网使用 downloads.boss-cli.com。首次发布前，请检查三个安装包和平台签名。Windows 未做发行商签名。macOS 标签发布要求 Developer ID 签名和 Apple 公证。

页面守卫由独立的 `extension-vX.Y.Z` 标签发布。客户端启动后自动检查，验签通过的更新在下次启动时加载。详见 [发布与诊断](docs/releases.md)。

详见 [客户端说明](client/README.md)、[会话设计](docs/client-session.md)、[页面与命令](docs/boss-url-map.md) 和 [Skill](skills/boss-cli/SKILL.md)。
