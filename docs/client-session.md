# Boss CLI 会话

Windows x64 客户端的构建命令是 `pnpm run build:client`。启动器使用随包分发的 Chrome for Testing、extension 目录和独立的用户配置目录。启动时打开 https://boss-cli.com/skill ，新标签页由 chrome_url_overrides 指向扩展中的跳转页。官网构建时读取 skills/boss-cli/SKILL.md。Windows 安装程序将独立的 bin 目录置于当前用户 PATH 首位，卸载时移除该目录。bin/boss.exe 是 Go 原生程序，直接执行 CLI 和启动器调用的扩展更新操作。安装后请重启终端或 AI 助手。

macOS 通过 `pnpm run build:mac` 打包。首次从「应用程序」启动时，系统请求管理员授权，将 `/usr/local/bin/boss` 链接到 `/Applications/Boss CLI.app/Contents/Resources/boss`。同一链接可重复使用，其他同名文件或链接会阻止安装。入口用应用内的 `Contents/MacOS/boss` 执行 CLI，保留参数、标准流和退出码。用户配置目录沿用旧版位置。卸载时先用 `readlink /usr/local/bin/boss` 核对目标，只移除指向该应用的链接。

Windows 重复启动时，启动器通过专用配置目录定位 Chromium 的单实例消息窗口，核对进程路径、`--boss-cli-client` 标记和调试端口后激活原窗口。已最小化的窗口会恢复，当前标签页保持不变。连续启动会等待首次启动显示主窗口。配置目录被其他程序占用、端口不匹配或启动端口不可用时，启动器会报错并退出。

CLI 读取 127.0.0.1 上的 /json/version，只接受同端口的本机浏览器 WebSocket。建立 CDP 会话后用 SystemInfo.getInfo 校验 --boss-cli-client，校验失败立即断开。这个标记用于防止误连，不提供身份认证。端口默认为 53470，客户端和 CLI 需使用相同的 BOSS_CLI_REMOTE_DEBUGGING_PORT。

CLI 通过 Go 的 net/http 和 gorilla/websocket 直接调用 CDP，使用 Target.attachToTarget 连接当前标签页。多个标签时通过 document.visibilityState 识别唯一可见页面，目标不明确时报错。Page.navigate 直接复用该页面。Accessibility.getFullAXTree 提供主文档的操作树，引用由文档 loaderId、DOM 节点标识、角色和名称生成，跨进程重新校验。CLI 断开时保留客户端，不保存页面内容。登录和验证由用户在客户端内完成。

## 操作树输出

CLI 省略空容器、纯装饰列表符和控件已包含的重复文本。每个列表项用短横线分组，控件名称相同也保留独立引用。普通文本可能承担点击操作，因此独立文本仍保留引用。方括号内的十进制引用按字符串传递，不能根据位置推算。切换页面或更新 CLI 后重新运行 `snapshot`。

2026-12-17 对照测试中，BOSS 职位页的薪资文本使用 kanzhun-mix 字体，U+E031 至 U+E03A 的字形依次为 0 至 9。仅在 www.zhipin.com 的薪资格式中转换显示名称，节点身份按原始名称校验。字体映射若发生变化，需重新核对字形。

两个平台的启动器均通过绝对路径调用同一个原生 boss 程序，启动前选定并验证扩展目录，浏览器启动后再检查远程版本。本次会话始终使用启动时的目录。详见 [发布与诊断](releases.md)。
