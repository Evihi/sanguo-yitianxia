# 三国·弈天下

基于 Phaser 3、TypeScript 与 Vite 的三国题材网页手游。第二阶段现已加入可玩的 7×7 三消首关：从首页选择势力，确认后点击「进入战场」。武将技能效果将在后续阶段开发。

## 启动

建议使用 Node.js 20.19+ 或 22.12+，并安装 pnpm。

Windows 用户安装依赖后，可以直接双击项目根目录的 `启动游戏.cmd`。保持弹出的终端窗口打开。**不要直接双击 `index.html` 或 `dist/index.html`**；它们需要通过本地服务器访问。

```sh
pnpm install
pnpm dev
```

打开终端显示的本地网址，默认是 `http://127.0.0.1:5173/`。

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
- `src/state/progress.ts`：LocalStorage 存档、成就和设置。
- `src/data/`：势力、武将与关卡 JSON 配置。
- `src/style.css`、`public/landscape.svg`：响应式样式与水墨山河背景。
- `tests/`：存档逻辑测试及本地 Chrome 浏览器冒烟测试。
- `PROJECT_STATUS.md`：开发进度与下一阶段任务。

势力存档键为 `sanguo-yitianxia-save-v1`，战斗存档键为 `sanguo-yitianxia-battle-v1`。首关「虎牢关前」的 20 步和 1200 分目标在 `src/data/levels.json` 中配置。
