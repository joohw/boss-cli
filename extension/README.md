# Boss CLI 内置扩展

2.0.2 在普通 HTTP/HTTPS 页面的顶层隔离环境中加载 `pointer.js`。配套 CLI 在点击、拖拽和滚动前等待指针到位。自由移动采用随距离调整时长的曲线，按住拖拽时跟随实际的 8 段直线路径。手动鼠标操作不触发动效。扩展仅在本机保存最后的视口坐标，供切换页面和重新启动后恢复。旧版 CLI 不会发出指针指令。

由项目根目录的 `pnpm run build:client` 打包。新标签页跳转到 https://boss-cli.com/skill 提供「复制安装指令」，指令包含 https://boss-cli.com/skills/boss-cli/SKILL.md 原文地址。业务页面的守卫由 background.js、request-rules.js 和 page-guard.js 自动运行，工具栏弹窗显示当前标签页状态。守卫在顶层导航开始时连接调试器，拦截 Boss/Geek 安全脚本及上报端点，并覆盖 about:blank、srcdoc、blob 等同源帧。登录与验证页允许正常导航。
