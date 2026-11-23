# 第四阶段实施计划

1. 将四条路线、十二关、敌方阵容、目标和奖励写入 JSON。关卡按各路线年代排序；讨董、黄巾等关采用历史视角，不宣称所有可编武将当时在场。
2. 在现有战斗引擎中接入关卡阵容和目标，保留默认三阵战斗用于旧存档与现有测试；验证击败、攻门、坚守及反击。
3. 增加独立的长期养成存档，记录通关星数、资源、武将碎片、编队与成就。战斗结算发放首次与重复奖励，六星升星消耗三种资源，技能等级沿用战功升级。
4. 新增路线关卡、图鉴详情、成就奖励和双重确认重置界面，保持移动端与桌面端可用。
5. 分模块运行自动测试，最终运行类型检查、构建与浏览器流程测试，更新 `PROJECT_STATUS.md` 并提交 Git。

历史取材参考：[Yellow Turban Rebellion](https://www.britannica.com/event/Yellow-Turban-Rebellion)、[Battle of Red Cliffs](https://www.britannica.com/event/Battle-of-Red-Cliffs)、[三国战役年代概览](https://swordandstate.com/en/history/)。关卡中的队伍编成属于游戏机制，不代表该武将曾参加对应史实战役。
