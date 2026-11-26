# GitHub Pages 备用试玩地址设计

## 背景与目标

2026-11-26，本机普通 DNS 将 `sanguo-yitianxia.vercel.app` 解析到与 Google DNS-over-HTTPS 不同的地址，用户反馈手机流量与 Wi-Fi 均无法打开 Vercel 默认域名。Vercel 站点本身返回 HTTP 200，游戏首页可渲染。用户选择免费的 GitHub Pages 备用地址。目标是在保留 Vercel 站点和全部游戏玩法、存档结构的同时，提供 `https://evihi.github.io/sanguo-yitianxia/` 作为另一个待验证的访问入口。

## 实现

通过 GitHub Actions 从现有 `main` 构建并发布 `dist/`。Pages 构建使用 `/sanguo-yitianxia/` 作为 Vite base；现有 Vercel 构建仍使用 `./`。图片、音效和背景资源从 JSON 配置继续读取，只在生成资源 URL 时加上构建 base。宣纸背景的 CSS URL 同样使用构建 base。两个网址各自保留独立的 LocalStorage；玩家可通过现有 JSON 导出、导入迁移进度。

## 验收边界

本地验证资源路径、全部自动测试、两种生产构建，以及 Pages 路径下的页面和资源。GitHub Pages 必须由仓库所有者在 Settings → Pages 选择 GitHub Actions，并在提交推送后等待工作流成功。只有真实 GitHub Pages 网址返回游戏页面且手机实测成功，才能宣称备用地址可供手机试玩；域名解析一致本身不等于手机一定可用。
