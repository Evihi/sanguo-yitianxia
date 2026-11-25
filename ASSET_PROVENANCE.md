# 第五阶段资源来源

本阶段新增的 12 张武将画、3 张敌军画、2 张场景画由内置图像生成工具按项目专用提示词生成，是独立原创资源；未复制其他商业游戏素材。项目内图片为压缩后的独立 JPEG 文件，原始生成文件保留于本机 Codex 生成目录。具体提示词和角色区分见 [docs/phase5-asset-prompts.md](docs/phase5-asset-prompts.md)。

- 武将画：`public/art/portraits/<武将 ID>.jpg`，共 12 张。
- 敌军画：`public/art/enemies/normal.jpg`、`elite.jpg`、`boss.jpg`。
- 场景画：`public/art/backgrounds/battlefield.jpg`、`river.jpg`。
- 原有首页山水：`public/landscape.svg`，项目内原创矢量图。
- 音乐与音效：`public/audio/*.wav`，由项目内 `scripts/generate-audio.mjs` 原创合成，无外部音频采样；背景音乐默认关闭，音量设为 0.085，音效音量为 0.13–0.17。

以上图片和音频仅用于本项目。后续替换或新增资源时，应继续记录来源、授权范围和对应配置位置，并在手机与电脑上检查加载及回退显示。
