# Boss CLI · Windows 与 macOS

Windows 和两种 Mac 安装包均只内置简体中文浏览器界面语言包。网页内容和输入法不受此限制。

Windows x64 运行 EXE 安装。macOS 按芯片类型下载 DMG，将 Boss CLI 拖至「应用程序」，从那里启动并授权安装 `/usr/local/bin/boss`。两端均使用原生 boss 程序，无需 Node.js 或 npm。重新打开终端或 AI 助手，执行 `boss help` 检查安装。启动客户端后打开 https://boss-cli.com/skill ，点击「复制安装指令」并粘贴给 AI 助手。

使用 `boss snapshot` 查看当前页面，使用 `boss open "https://www.zhipin.com/web/user/?ka=header-login"` 在同一窗口打开登录页，由用户扫码或验证。详见 `boss help`。

客户端使用原生标签栏和地址栏。登录状态保存在独立的本机配置目录中。关闭窗口后再整包升级。内置 Chrome for Testing 需随客户端更新。客户端隐藏测试信息栏和扩展调试提示，内置扩展仍会在 BOSS 业务页面连接调试器。请勿安装其他扩展。

本机 CDP 地址默认为 http://127.0.0.1:53470，客户端和命令行可通过相同的 BOSS_CLI_REMOTE_DEBUGGING_PORT 指定端口。CDP 没有身份验证，本机程序可读取登录数据并操作页面。仅在可信电脑上使用，不要转发端口。

页面守卫在启动后自动检查更新，下次启动时加载已验签的新版本。浏览器内核、启动器和 CLI 仍随安装包升级。
