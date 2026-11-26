# 《三国·弈天下》Vercel 发布指引

项目已有 Git 历史、`vercel.json` 和首次 Vercel 生产部署。公开游戏网址为 [https://sanguo-yitianxia.vercel.app/](https://sanguo-yitianxia.vercel.app/)；以下步骤保留供后续重新部署参考。

1. 按 [GitHub 官方指引](https://docs.github.com/en/account-and-profile/how-tos/account-management/creating-an-account-on-github)注册个人账号、验证邮箱并完成账号安全设置。
2. 在 GitHub 新建名为 `sanguo-yitianxia` 的空仓库。可先设为 Private；**不要勾选**初始化 README、`.gitignore` 或 License，因为本地项目已经有 Git 历史。仓库应建在个人账号下。复制新仓库页面提供的 HTTPS 地址。
3. 在项目根目录 `E:\三国弈天下` 运行下面两条命令，把地址换成自己的仓库地址。首次推送可能弹出浏览器让你登录 GitHub：

   ```powershell
   git remote add origin https://github.com/你的用户名/sanguo-yitianxia.git
   git push -u origin main
   ```

   如果已存在 `origin`，先检查 `git remote -v`，不要盲目覆盖。不要把密码、访问令牌或存档 JSON 发给他人。GitHub 的[现有本地仓库推送指引](https://docs.github.com/en/migrations/importing-source-code/using-the-command-line-to-import-source-code/adding-locally-hosted-code-to-github?platform=windows)也说明了这一步。
4. 按 [Vercel 官方入门指引](https://vercel.com/docs/getting-started-with-vercel)注册账号，建议选择 GitHub 登录并授权访问刚创建的仓库。
5. 在 Vercel 控制台选择 **Add New → Project**，导入 `sanguo-yitianxia`。项目根目录选择仓库根目录；框架选 Vite；构建命令 `npm run build`；输出目录 `dist`。这些值也写在项目根目录的 `vercel.json` 中。然后点击 Deploy。
6. 部署状态显示 Ready 后，复制 Vercel 提供的 `https://...vercel.app` 地址。用未登录 Vercel 的浏览器或手机移动网络打开，确认首页、关卡、战斗和资源均可访问；若被部署保护拦截，检查 Vercel 项目的访问设置。

### 存档迁移

LocalStorage 按网址和浏览器分开保存。本地 `127.0.0.1` 的进度不会自动出现在公开网址。先在本地游戏的「设置 → 存档备份与找回」导出 JSON，再在公开网址导入，确认覆盖前可先导出公开网址上的现有进度。

### 目前状态

GitHub 仓库 [Evihi/sanguo-yitianxia](https://github.com/Evihi/sanguo-yitianxia) 已发布。Vercel 显示生产部署完成，公网首页、JS、CSS 返回 HTTP 200；独立 Chrome 实际渲染出游戏标题和开始按钮。Android、iPhone Safari 与公网整局战斗仍待验证。

### 手机网络无法打开 Vercel 时

2026-11-26，用户报告手机流量和 Wi-Fi 均无法打开默认 `vercel.app` 域名。本机普通 DNS 返回与加密 DNS 不一致的地址，属于网络可达性线索，不能用重新构建游戏来修复。电脑截图中网址被输入了 Google 搜索框，应使用浏览器最上方地址栏或直接点击链接；这与手机直接点击失败是两件事。

项目已经准备免费的 GitHub Pages 备用发布流程，不会替换 Vercel：

1. 将本地新提交推送到现有 GitHub 仓库的 `main`。GitHub Desktop 顶部可点击 **Push origin**。
2. 仓库所有者打开 [仓库 Pages 设置](https://github.com/Evihi/sanguo-yitianxia/settings/pages)，在 **Build and deployment → Source** 选择 **GitHub Actions**。不要新建模板工作流；仓库已经有 `.github/workflows/deploy-pages.yml`。
3. 在仓库 **Actions** 页面查看 **Deploy game to GitHub Pages**。如设置 Pages 时提交已经推送，可手动运行该工作流。只有显示成功后，才打开预计地址 `https://evihi.github.io/sanguo-yitianxia/` 检查；最终地址以 GitHub Pages 设置页显示为准。
4. 再用手机流量与 Wi-Fi 分别打开并完成一局。GitHub Pages 域名在本机普通 DNS 和加密 DNS 的结果一致，且可直连返回 GitHub 的页面；这不保证每个手机网络都能访问。

Vercel 与 GitHub Pages 属于不同网址，LocalStorage 进度不会自动共享。换地址前在旧网址导出存档 JSON，在新网址导入。
