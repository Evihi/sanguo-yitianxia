# 三国·弈天下

基于 Phaser 3、TypeScript 与 Vite 的三国题材网页手游。第三阶段已加入三国战斗与武将系统：从首页选择势力，确认后点击「排兵布阵」，编成一名主将和两名副将，再进入 7×7 三消战场。

## 启动

建议使用 Node.js 20.19+ 或 22.12+，并安装 pnpm。

Windows 用户安装依赖后，可以直接双击项目根目录的 `启动游戏.cmd`。保持弹出的终端窗口打开。**不要直接双击 `index.html` 或 `dist/index.html`**；它们需要通过本地服务器访问。

```sh
pnpm install
pnpm dev
```

打开终端显示的本地网址，默认是 `http://127.0.0.1:5173/`。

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
- `src/state/progress.ts`：LocalStorage 存档、成就和设置。
- `src/data/`：势力、武将与关卡 JSON 配置。
- `src/style.css`、`public/landscape.svg`：响应式样式与水墨山河背景。
- `tests/`：存档逻辑测试及本地 Chrome 浏览器冒烟测试。
- `PROJECT_STATUS.md`：开发进度与下一阶段任务。

势力存档键为 `sanguo-yitianxia-save-v1`，战斗存档键为 `sanguo-yitianxia-battle-v1`。首关「虎牢关前」需在 20 步内击败普通敌兵、精英敌将和 Boss；1200 战功为高评价目标。武将、敌人、兵种伤害与升级消耗在 `src/data/` 的 JSON 文件中配置。
