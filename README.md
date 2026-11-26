# 三国·弈天下

基于 Phaser 3、TypeScript 与 Vite 的三国题材网页手游。选择魏、蜀、吴或群雄路线，按年代挑战各三关；可自由编成一名主将和两名副将，进入 7×7 三消战场。旧版「虎牢关前」保留为独立试炼。

## 启动

建议使用 Node.js 20.19+ 或 22.12+，并安装 pnpm。

Windows 用户安装依赖后，每次游玩都可以双击项目根目录的 `启动游戏.cmd`。脚本固定打开 `http://127.0.0.1:5173/`，已运行的同项目服务会直接复用；若 5173 被其他程序占用，脚本会明确报错，不会改用新端口导致存档分散。首次启动时，脚本会从系统 PATH 或已安装的 Codex 运行时查找 Node。新开服务时需保持弹出的终端窗口打开；若浏览器没有自动打开，请复制窗口中的 `Game URL`。**不要直接双击 `index.html` 或 `dist/index.html`**；它们需要通过本地服务器访问。

```sh
pnpm install
pnpm dev
```

打开固定的本地网址 `http://127.0.0.1:5173/`。手动运行 `pnpm dev` 时也应使用这个网址；若 5173 被占用，请先检查占用者，不要继续使用 Vite 自动选择的 5174 等端口。

### 在手机上试玩（同一 Wi-Fi）

让手机和电脑连接同一 Wi-Fi，在电脑项目目录运行 `pnpm dev:lan`。查看终端的 `Network` 地址，使用手机浏览器打开该地址。电脑需要保持开机，开发服务器窗口需要保持运行；如 Windows 防火墙询问，请仅允许专用网络访问。手机和电脑各自保存本地进度，存档不会自动同步。

手机若无法访问，请确认不是访客网络或启用了设备隔离；需要在不同网络下访问时，应将 `dist/` 部署到公网静态托管平台。

在本项目使用的受限 Windows 环境中，`pnpm` 的全局存储目录可能无法创建链接。可改用 `pnpm install --store-dir .pnpm-store` 安装，之后直接运行 `node_modules/.bin/vite`；Windows PowerShell 可运行 `.\node_modules\.bin\vite.CMD`。

## 检查

```sh
pnpm test
pnpm typecheck
pnpm build
pnpm preview
```

生产预览地址为 `http://127.0.0.1:4173/`，需先完成构建。本机 Codex 运行环境没有全局 `npm` 命令，所以使用 `pnpm run build`、`pnpm run preview` 执行相同脚本；Vercel 发布配置的构建命令为 `npm run build`，输出目录为 `dist`。

## 项目结构

- `src/main.ts`：界面、导航和按钮交互。
- `src/game/`：Phaser 游戏入口与环境场景。
- `src/game/match3.ts`：独立三消规则，包括匹配、特殊棋子、连锁、下落与重排。
- `src/game/BattleView.ts`：战斗棋盘、触摸和鼠标交互、动画与本地战斗存档。
- `src/game/combat.ts`：独立战斗结算，处理兵种伤害、护盾、技能、敌人反击与胜负。
- `src/game/TeamView.ts`：跨势力编队、技能升级与升星。
- `src/game/art.ts`、`src/data/art.json`、`public/art/`：独立的人物、敌军和场景美术配置与缺图回退。
- `src/game/audio.ts`、`src/data/audio.json`、`public/audio/`：原创背景音乐和战斗音效，可分别开关。
- `src/game/phase5.css`：第五阶段统一宣纸、水墨和势力主题样式。
- `src/state/progress.ts`：LocalStorage 存档、成就和设置。
- `src/state/campaign.ts`：关卡解锁、星级、奖励、碎片、养成和成就存档。
- `src/data/`：势力、武将、十二关、敌军、奖励与养成费用 JSON 配置。
- `src/style.css`、`public/landscape.svg`：响应式样式与水墨山河背景。
- `tests/`：存档逻辑测试及本地 Chrome 浏览器冒烟测试。
- `PROJECT_STATUS.md`：开发进度与下一阶段任务。
- `vercel.json`：Vite 生产部署配置；`docs/phase6-test-report.md` 与 `docs/deployment-guide.md`：本机验收和账号注册、GitHub/Vercel 发布步骤。

势力设置、当前战斗和长期养成分别使用三个 LocalStorage 存档键：`sanguo-yitianxia-save-v1`、`sanguo-yitianxia-battle-v1`、`sanguo-yitianxia-campaign-v1`。老战斗存档会以「虎牢关前」旧版试炼继续；已有编队和武将升级会迁移到长期存档。

### 找回此前的本地存档

浏览器按完整网址保存 LocalStorage；`127.0.0.1:5173` 与 `127.0.0.1:5176` 的存档相互独立。旧进度通常仍留在原端口，并没有被更新删除。请使用**当时游玩的同一个浏览器**打开固定网址，进入「设置 → 找回旧存档 → 查找旧端口存档」。界面列出可读取的 5174、5175、5176 旧存档及关卡数，选择一个恢复。恢复前会备份当前 5173 存档，可在设置中撤销一次；重置存档会同时清除这份备份。

旧端口必须仍在运行，才能通过浏览器读取它的 LocalStorage。如果列表为空，可在另一个终端中运行 `powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\start-game.ps1 -Port 5176 -NoBrowser` 临时开启对应旧端口，再从固定网址重试。把 `5176` 换成实际旧端口。不同浏览器或不同浏览器用户资料之间的存档无法通过旧端口自动读取。

**备份存档：**打开「设置 → 存档备份与找回」，点击「导出存档 JSON」下载备份。换设备或换浏览器时使用「导入存档 JSON」；导入前会检查文件格式、版本、武将与关卡 ID、棋盘和数值，确认覆盖后先保存当前进度，随后可在同一页面撤销一次。不要将备份文件公开给他人。

关卡胜利后获得银两、通用培养材料和指定武将碎片；首次与重复通关奖励不同。武将升星需同时消耗三种资源，最高六星；技能升级继续使用战功。成就奖励需在成就页手动领取。设置中的「重置存档」有两次确认，会清除所有本机进度。

**武将培养入口：**选择势力后，进入「武将图鉴」，点击顶部「前往武将培养」或任一武将卡的「培养」按钮；也可以从顶部「编队培养」进入。技能升级消耗战功，升星消耗该武将碎片、培养材料和银两。资源不足时按钮不可点击，卡片会列出还缺的资源。

四条路线的 12 关是首批测试内容，故事尚未推进到三分归晋。跨时代自由编队属于玩法，不表示这些武将史实上参加了所选关卡。

官渡之战现有乌巢粮道特色机制：累计消除 6 枚步兵或弓兵后，后续兵种伤害提高 25%。关卡界面会显示当前粮道进度。第五阶段综合修复记录见 [综合修复报告](docs/phase5-v1-repair-report.md)。

### 安全打包与平衡模拟

`.browser-*` 浏览器测试资料目录和 `release/` 被 Git 忽略，不应上传或公开。提交所有要发布的源码后，在干净工作区运行 `powershell -File .\scripts\package-source.ps1`，生成 `release/sanguo-yitianxia-source.zip`；脚本只打包 Git 已提交文件，检测到被跟踪的浏览器资料或常见凭证文件名会拒绝打包。打包不会部署网站。

固定种子平衡模拟可运行 `node --experimental-strip-types scripts/balance-sim.mjs 8`。它用 4 种队伍遍历 12 关，每组 8 个固定随机种子，输出胜率、平均剩余步数和三星次数。结果只用于定位明显数值问题，不代表真实玩家胜率。

第五阶段已加入 12 名武将的独立人物画、三类敌军画、两张战场背景、墨色战斗动画、轻量背景音乐和六类战斗音效。音乐默认关闭；音效及音乐可在设置页分别开关。首次进入战斗显示三步教学，战斗中可暂停，设置页可重看教学。图片加载失败时自动显示姓名首字，场景背景保留原有 SVG 作为回退。资源来源和生成提示词见 [ASSET_PROVENANCE.md](ASSET_PROVENANCE.md)。

第六阶段已在 Windows Chrome 和 Edge 的隔离资料中测试生产预览。公开游戏网址为 [https://sanguo-yitianxia.vercel.app/](https://sanguo-yitianxia.vercel.app/)；公网首页与 JS/CSS 已验证 HTTP 200，独立 Chrome 已渲染出标题和开始按钮。Android、iPhone Safari、移动网络与公网整局战斗仍待验证。公开版不会显示仅供本地旧端口找回使用的扫描按钮，存档 JSON 导入导出继续可用。本地与公开网址的存档互不自动同步，请先导出 JSON 再导入。详见 [部署指引](docs/deployment-guide.md)。

用户反馈部分手机网络无法打开 Vercel 默认域名。本机 DNS 对该域名的解析与加密 DNS 不一致；游戏服务本身仍可访问。项目已准备 GitHub Pages 的免费备用构建，命令为 `pnpm run build:pages`，目标路径为 `/sanguo-yitianxia/`。备用地址只有在工作流成功、真实网址和手机均验证后才会作为可用试玩链接发布；操作见 [部署指引](docs/deployment-guide.md)。
