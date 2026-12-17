# Boss CLI 内置扩展

由项目根目录的 `pnpm run build:client` 打包。新标签页跳转到 https://boss-cli.com/skill 提供「复制 Skill」，内容来自 skills/boss-cli/SKILL.md。业务页面的守卫由 background.js、request-rules.js 和 page-guard.js 自动运行，工具栏弹窗显示当前标签页状态。守卫在顶层导航开始时连接调试器，拦截 Boss/Geek 安全脚本及上报端点，并覆盖 about:blank、srcdoc、blob 等同源帧。登录与验证页允许正常导航。
