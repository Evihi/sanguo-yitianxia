# 三国·弈天下

基于 Phaser 3、TypeScript 与 Vite 的三国题材网页手游。选择魏、蜀、吴或群雄路线，按年代挑战各三关；可自由编成一名主将和两名副将，进入 7×7 三消战场。旧版「虎牢关前」保留为独立试炼。

## 启动

建议使用 Node.js 20.19+ 或 22.12+，并安装 pnpm。

Windows 用户安装依赖后，每次游玩都可以双击项目根目录的 `启动游戏.cmd`。保持弹出的终端窗口打开；关闭窗口后本地网址会停止服务。启动脚本优先使用 `http://127.0.0.1:5173/`；若端口已被占用，Vite 会自动选择下一个空闲端口，并在终端的 `Local:` 行显示实际网址。若浏览器没有自动打开，请复制该行的网址。**不要直接双击 `index.html` 或 `dist/index.html`**；它们需要通过本地服务器访问。之前会话中的临时端口不会在下次启动后继续可用。

```sh
pnpm install
pnpm dev
```

打开终端 `Local:` 行显示的本地网址，默认是 `http://127.0.0.1:5173/`。

### 在手机上试玩（同一 Wi-Fi）

让手机和电脑连接同一 Wi-Fi，在电脑项目目录运行 `pnpm dev:lan`。查看终端的 `Network` 地址，使用手机浏览器打开该地址。电脑需要保持开机，开发服务器窗口需要保持运行；如 Windows 防火墙询问，请仅允许专用网络访问。手机和电脑各自保存本地进度，存档不会自动同步。

手机若无法访问，请确认不是访客网络或启用了设备隔离；需要在不同网络下访问时，应将 `dist/` 部署到公网静态托管平台。

在本项目使用的受限 Windows 环境中，`pnpm` 的全局存储目录可能无法创建链接。可改用 `pnpm install --store-dir .pnpm-store` 安装，之后直接运行 `node_modules/.bin/vite`；Windows PowerShell 可运行 `.\node_modules\.bin\vite.CMD`。

## 检查

```sh
pnpm test
pnpm typecheck
pnpm build
```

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

势力设置、当前战斗和长期养成分别使用三个 LocalStorage 存档键：`sanguo-yitianxia-save-v1`、`sanguo-yitianxia-battle-v1`、`sanguo-yitianxia-campaign-v1`。老战斗存档会以「虎牢关前」旧版试炼继续；已有编队和武将升级会迁移到长期存档。

关卡胜利后获得银两、通用培养材料和指定武将碎片；首次与重复通关奖励不同。武将升星需同时消耗三种资源，最高六星；技能升级继续使用战功。成就奖励需在成就页手动领取。设置中的「重置存档」有两次确认，会清除所有本机进度。

**武将培养入口：**选择势力后，进入「武将图鉴」，点击顶部「前往武将培养」或任一武将卡的「培养」按钮；也可以从顶部「编队培养」进入。技能升级消耗战功，升星消耗该武将碎片、培养材料和银两。资源不足时按钮不可点击，卡片会列出还缺的资源。

四条路线的 12 关是首批测试内容，故事尚未推进到三分归晋。跨时代自由编队属于玩法，不表示这些武将史实上参加了所选关卡。

第五阶段已加入 12 名武将的独立人物画、三类敌军画、两张战场背景、墨色战斗动画、轻量背景音乐和六类战斗音效。音乐默认关闭；音效及音乐可在设置页分别开关。首次进入战斗显示三步教学，战斗中可暂停，设置页可重看教学。图片加载失败时自动显示姓名首字，场景背景保留原有 SVG 作为回退。资源来源和生成提示词见 [ASSET_PROVENANCE.md](ASSET_PROVENANCE.md)。
