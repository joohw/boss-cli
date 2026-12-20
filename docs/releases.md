# 客户端与扩展发布

发布桶为 `boss-cli-releases`，自定义域名为 `https://downloads.boss-cli.com`。官网、客户端、插件使用同一个下载域名。不要在 Cloudflare 上给 latest 路径设置强制缓存规则。

## 首次发布顺序

1. 在 GitHub Actions 配置 `CLOUDFLARE_ACCOUNT_ID`、`CLOUDFLARE_API_TOKEN`（该账户的 R2 对象读写权限）和 `EXTENSION_SIGNING_KEY`（RSA PKCS#8 DER 的 Base64）。签名公钥是 `extension/manifest.json` 中的 `key`（SPKI DER 的 Base64）。保护发布标签和工作流写权限。
2. 先运行 Build installers 的分支手动构建，检查三个平台产物。手动构建分支不发布。macOS 分支构建使用临时签名，标签发布必须通过下方的 Developer ID 签名和公证。Windows 未做发行商签名。
3. 首先发布当前内置扩展的版本，确认 `/extension/v1/latest.txt` 返回版本号。再发布客户端，确认 `/desktop/latest.txt` 以及三个下载地址，最后部署官网。已有用户须手动安装一次带更新器的客户端。

## 发布页面守卫

只修改扩展时，递增 `extension/manifest.json` 的三段数字版本，提交后推送与版本一致的标签。例如版本 0.2.1 对应以下命令。

```sh
git tag extension-v0.2.1
git push origin extension-v0.2.1
```

`Publish extension` 用 Node 运行隔离测试，签名并校验完整的扩展文件集，上传 `extension/v1/0.2.1.json`，成功后写入 `extension/v1/latest.txt`。v1 支持扩展根目录的小写 js、css、html、json 文件，总包上限 2 MiB。保持现有入口文件名。若必须提高浏览器最低版本、修改更新协议或轮换公钥，先发新版客户端并使用新的更新通道。不要覆盖或复用已发布的版本号。修复旧版本时用更高版本重新发布。

## 发布安装包

更新根目录 package.json 版本，提交后推送对应的 `vX.Y.Z` 标签。Windows x64、macOS arm64 和 macOS x64 分别构建。三个任务全部成功后生成 SHA256SUMS，依次写入 `desktop/vX.Y.Z/`、`desktop/latest/` 和 `desktop/latest.txt`，随后创建 GitHub Release。版本路径缓存一年，latest 路径要求重新验证。三个 latest 文件逐个上传，若中途失败需重跑同一发布任务，检查 SHA256SUMS 和版本标记。

## 运行与诊断

启动器调用包内原生 boss 程序 在本地选择内置版本与已下载版本中较高的版本。下载版本在每次启动前重新验签，失败直接报告并停止。Chrome 启动后独立进程检查版本，验签后在同一文件系统内将暂存目录重命名为版本目录。当前窗口继续使用原目录。关闭客户端再打开，新目录才生效。不会改动浏览器配置或登录数据。

- Windows 更新目录为 `%LOCALAPPDATA%\BossCLI\extensions\v1`。
- macOS 更新目录为 `~/Library/Application Support/BossCLI/extensions/v1`。
- 下载或验签失败查看更新目录中的 `update.log`。首次迁移到固定公钥时扩展 ID 可能改变，后续版本共用 ID。
- 本地执行 `go test ./cmd/boss` 和 `node --test client/update.test.mjs`。Windows 先运行 `pnpm run build:client`，再运行 `pnpm run test:client`。macOS 使用 `pnpm run build:mac` 验证应用签名、更新器和 DMG。

## macOS 正式签名

在装好 Xcode 的 Mac 上使用 `pnpm run build:mac --release`。标签工作流使用同一入口。复用 ClovAPI 的凭据格式，需在 Boss CLI 仓库单独配置以下 Actions Secrets，或在本机通过安全的凭据管理工具注入同名环境变量。

- `CSC_LINK` 为含有私钥的 Developer ID Application 证书 .p12 文件的 Base64，`CSC_KEY_PASSWORD` 为导出密码。
- `APPLE_TEAM_ID` 为证书所属开发团队 ID。
- `APPLE_API_KEY_CONTENT` 为 App Store Connect 团队 API 密钥 .p8 的原始多行 PEM 文本，`APPLE_API_KEY_ID` 和 `APPLE_API_ISSUER` 分别为 Key ID 和 Issuer ID。

构建过程使用临时钥匙串，验证内置浏览器签名，为原生 boss 程序和启动器启用 Hardened Runtime，对 DMG 签名并提交 Apple 公证。只有公证通过、票据装订和验证成功才输出正式 DMG。请勿将证书、密码或私钥提交到仓库。
