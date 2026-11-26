import heroesData from '../data/combatHeroes.json' with { type: 'json' };
import enemies from '../data/enemies.json' with { type: 'json' };
import config from '../data/combat.json' with { type: 'json' };
import type { Kind } from './match3.ts';

export type Outcome = 'ongoing' | 'victory' | 'defeat';
export type Upgrade = { level: number; stars: number };
export type BattleObjective = { type: 'defeatAll' | 'defeatBoss' | 'gate' | 'protect'; turns?: number; minHp?: number };
export type CombatEvent = { type: 'damage' | 'critical' | 'shield' | 'heal' | 'counterattack' | 'skill' | 'enemyDefeated' | 'victory' | 'defeat' | 'status'; amount: number; text: string };
export interface CombatState {
  team: [string, string, string]; hp: number; maxHp: number; shield: number; energy: number;
  enemyIndex: number; enemyHp: number; enemyAttackDown: number; enemyStun: number;
  burnPower: number; burnTurns: number; damageBuff: number; counterReady: number;
  outcome: Outcome; upgrades: Record<string, Upgrade>; renown: number;
  enemyIds?: string[]; objective?: BattleObjective; turns?: number;
  mechanic?: BattleMechanic; mechanicProgress?: number;
}
export type ClearBatch = { kind: Kind; count: number; chain: number };
export type BattleMechanic = { type: 'supply'; required: number; bonus: number };
export type CombatResult = { state: CombatState; events: CombatEvent[]; used?: boolean };
type Hero = (typeof heroesData)[number];
type Effect = Hero['active']['effects'][number] | Hero['passive']['effects'][number];
const heroes = new Map<string, Hero>(heroesData.map((hero) => [hero.id, hero]));
const enemyMap = new Map(enemies.map((enemy) => [enemy.id, enemy]));
const defaultEnemyIds = enemies.slice(0, 3).map((enemy) => enemy.id);
export function getEnemy(state: CombatState) { return enemyMap.get((state.enemyIds ?? defaultEnemyIds)[Math.min(state.enemyIndex, (state.enemyIds ?? defaultEnemyIds).length - 1)]) ?? enemies[0]; }
const copy = (state: CombatState): CombatState => ({ ...state, team: [...state.team] as CombatState['team'], enemyIds: state.enemyIds?.slice(), objective: state.objective ? { ...state.objective } : undefined, mechanic: state.mechanic ? { ...state.mechanic } : undefined, upgrades: Object.fromEntries(Object.entries(state.upgrades).map(([id, value]) => [id, { ...value }])) });
const hero = (id: string): Hero => { const value = heroes.get(id); if (!value) throw new Error(`Unknown hero: ${id}`); return value; };
const upgradeOf = (state: CombatState, id: string): Upgrade => state.upgrades[id] ?? { level: hero(id).active.level, stars: hero(id).stars };
const scaled = (state: CombatState, id: string, value: number) => value * (1 + (upgradeOf(state, id).stars - 1) * hero(id).growth.powerPerStar);
const passiveEffects = (state: CombatState) => state.team.slice(1).flatMap((id) => hero(id).passive.effects.map((effect) => ({ id, effect })));
const sumPassive = (state: CombatState, type: string, kind?: Kind) => passiveEffects(state).filter(({ effect }) => effect.type === type && (!kind || !('kind' in effect) || effect.kind === kind)).reduce((sum, { id, effect }) => sum + scaled(state, id, 'value' in effect ? effect.value : 0), 0);
const event = (events: CombatEvent[], type: CombatEvent['type'], amount: number, text: string) => { events.push({ type, amount, text }); };

export function createCombat(team: [string, string, string], upgrades: Record<string, Upgrade> = {}, renown = 0, scenario?: { enemyIds: string[]; objective: BattleObjective; mechanic?: BattleMechanic }): CombatState {
  if (team.length !== 3 || new Set(team).size !== 3) throw new Error('Team needs one main and two different deputies');
  team.forEach(hero);
  if (scenario && (!scenario.enemyIds.length || scenario.enemyIds.some((id) => !enemyMap.has(id)))) throw new Error('Unknown or empty enemy lineup');
  if (scenario?.objective.type === 'protect' && (!scenario.objective.turns || scenario.objective.turns < 1)) throw new Error('Protect objective requires turns');
  const firstEnemy = enemyMap.get(scenario?.enemyIds[0] ?? defaultEnemyIds[0])!;
  const state: CombatState = { team: [...team], hp: config.playerBaseHp, maxHp: config.playerBaseHp, shield: 0, energy: 0,
    enemyIndex: 0, enemyHp: firstEnemy.hp, enemyAttackDown: 0, enemyStun: 0, burnPower: 0, burnTurns: 0,
    damageBuff: 0, counterReady: 0, outcome: 'ongoing', upgrades: structuredClone(upgrades), renown,
    enemyIds: scenario?.enemyIds.slice(), objective: scenario?.objective ? { ...scenario.objective } : undefined, turns: 0,
    mechanic: scenario?.mechanic ? { ...scenario.mechanic } : undefined, mechanicProgress: 0 };
  state.maxHp += Math.round(sumPassive(state, 'maxHp'));
  state.maxHp += team.reduce((total, id) => total + (upgradeOf(state, id).stars - 1) * hero(id).growth.hpPerStar, 0);
  state.hp = state.maxHp;
  state.shield = Math.round(sumPassive(state, 'startingShield'));
  return state;
}

function dealDamage(state: CombatState, raw: number, events: CombatEvent[], pierce = 0): void {
  if (state.outcome !== 'ongoing' || raw <= 0) return;
  let remaining = Math.round(raw);
  const enemyIds = state.enemyIds ?? defaultEnemyIds;
  while (remaining > 0 && state.enemyIndex < enemyIds.length) {
    const enemy = getEnemy(state);
    const amount = Math.max(1, Math.round(remaining - enemy.defense * (1 - pierce)));
    const dealt = Math.min(amount, state.enemyHp);
    state.enemyHp -= dealt;
    event(events, 'damage', dealt, `${enemy.name}受到 ${dealt} 伤害`);
    if (state.enemyHp > 0) break;
    event(events, 'enemyDefeated', 0, `${enemy.name}被击败`);
    state.renown += 80;
    remaining = Math.max(0, amount - dealt);
    state.enemyIndex++;
    state.burnPower = 0; state.burnTurns = 0; state.enemyAttackDown = 0; state.enemyStun = 0;
    if (state.enemyIndex === enemyIds.length) {
      if (state.objective?.type === 'protect') state.enemyIndex = 0;
      else { state.outcome = 'victory'; event(events, 'victory', 0, '战斗目标已完成！'); break; }
    }
    state.enemyHp = getEnemy(state).hp;
    if (!remaining) break;
  }
}

function counterattack(state: CombatState, events: CombatEvent[]): void {
  if (state.outcome !== 'ongoing') return;
  if (state.enemyStun > 0) { state.enemyStun--; event(events, 'status', 0, '敌人被震慑，无法反击'); return; }
  const enemy = getEnemy(state);
  let raw = enemy.attack;
  if (enemy.skill.type === 'strike') raw += enemy.skill.power;
  if (enemy.skill.type === 'drain') raw += enemy.skill.power;
  raw = Math.max(1, Math.round(raw * (1 - state.enemyAttackDown) * (1 - sumPassive(state, 'damageReduction'))));
  state.enemyAttackDown = 0;
  const shieldBlocked = enemy.skill.type === 'pierce' ? Math.round(raw * (1 - enemy.skill.power)) : raw;
  const absorbed = Math.min(state.shield, shieldBlocked);
  state.shield -= absorbed;
  const lost = Math.max(0, raw - absorbed);
  state.hp = Math.max(0, state.hp - lost);
  event(events, 'counterattack', lost, `${enemy.name}施展${enemy.skill.name}，造成 ${lost} 伤害（护盾抵挡 ${absorbed}）`);
  if (enemy.skill.type === 'drain') state.enemyHp = Math.min(enemy.hp, state.enemyHp + Math.round(enemy.skill.power / 2));
  const counter = Math.round(state.counterReady + sumPassive(state, 'counterOnHit'));
  state.counterReady = 0;
  if (counter > 0 && state.hp > 0) dealDamage(state, counter, events);
  if (state.hp <= 0) { state.outcome = 'defeat'; event(events, 'defeat', 0, '我方全军溃败'); }
}

export function resolveTurn(input: CombatState, clears: ClearBatch[], remainingMoves: number): CombatResult {
  const state = copy(input), events: CombatEvent[] = [];
  if (state.outcome !== 'ongoing' || clears.length === 0) return { state, events };
  for (const clear of clears) {
    if (clear.count <= 0) continue;
    if (state.mechanic?.type === 'supply' && (clear.kind === 'infantry' || clear.kind === 'archer') && (state.mechanicProgress ?? 0) < state.mechanic.required) {
      state.mechanicProgress = Math.min(state.mechanic.required, (state.mechanicProgress ?? 0) + clear.count);
      if (state.mechanicProgress === state.mechanic.required) event(events, 'status', 0, '乌巢粮道已夺取，后续兵种伤害提升');
    }
    const unit = config.units[clear.kind];
    const chain = 1 + Math.max(0, clear.chain - 1) * config.chainBonusPerLevel;
    const boost = 1 + sumPassive(state, 'allBoost') + sumPassive(state, 'unitBoost', clear.kind) + state.damageBuff + (state.mechanic?.type === 'supply' && (state.mechanicProgress ?? 0) >= state.mechanic.required ? state.mechanic.bonus : 0);
    const critical = clear.count >= config.criticalCount && unit.damage > 0;
    if (critical) event(events, 'critical', config.criticalMultiplier, '五连暴击！');
    for (let i = 0; i < clear.count && state.outcome === 'ongoing'; i++) {
      if (unit.damage) {
        let damage = unit.damage * chain * boost * (critical ? config.criticalMultiplier : 1);
        if (clear.kind === 'spear') {
          const tags = getEnemy(state).tags;
          if (tags.includes('cavalry')) damage *= config.units.spear.versusCavalry;
          if (tags.includes('heavyArmor')) damage *= config.units.spear.versusHeavyArmor;
        }
        dealDamage(state, damage, events, clear.kind === 'archer' ? config.units.archer.armorPierce : 0);
      }
      if (unit.shield) { const gained = Math.round(unit.shield * chain); state.shield += gained; event(events, 'shield', gained, `获得 ${gained} 护盾`); }
    }
    const gained = Math.round(clear.count * config.energyPerTile * (1 + sumPassive(state, 'energyGain')));
    state.energy = Math.min(config.maxEnergy, state.energy + gained);
    state.renown += clear.count * 10;
  }
  state.damageBuff = 0;
  if (state.outcome === 'ongoing' && state.burnTurns > 0) {
    const burnDamage = state.burnPower;
    state.burnTurns--;
    dealDamage(state, burnDamage, events);
  }
  if (state.outcome === 'ongoing') {
    const recovery = Math.round(sumPassive(state, 'healOnTurn'));
    if (recovery) { state.hp = Math.min(state.maxHp, state.hp + recovery); event(events, 'heal', recovery, `副将回复 ${recovery} 生命`); }
    counterattack(state, events);
  }
  if (state.outcome === 'ongoing') {
    state.turns = (state.turns ?? 0) + 1;
    if (state.objective?.type === 'protect' && state.turns >= (state.objective.turns ?? Infinity) && state.hp >= (state.objective.minHp ?? 1)) {
      state.outcome = 'victory'; event(events, 'victory', 0, '主将坚守成功！');
    }
  }
  if (state.outcome === 'ongoing' && remainingMoves <= 0) { state.outcome = 'defeat'; event(events, 'defeat', 0, '行动次数用尽'); }
  return { state, events };
}

export function castSkill(input: CombatState): CombatResult {
  const state = copy(input), events: CombatEvent[] = [];
  const main = hero(state.team[0]);
  if (state.outcome !== 'ongoing' || state.energy < main.active.cost) return { state, events, used: false };
  state.energy -= main.active.cost;
  const upgrade = upgradeOf(state, main.id);
  const factor = 1 + (upgrade.level - 1) * config.skillLevelBonus + (upgrade.stars - 1) * config.starPowerBonus;
  event(events, 'skill', 0, `${main.name}释放「${main.active.name}」`);
  for (const effect of main.active.effects) {
    const amount = Math.round(effect.power * factor);
    switch (effect.type) {
      case 'damage': dealDamage(state, amount * (1 + sumPassive(state, 'allBoost')), events, 'pierce' in effect ? effect.pierce : 0); break;
      case 'multi': for (let i = 0; i < ('hits' in effect ? effect.hits : 1); i++) dealDamage(state, amount, events); break;
      case 'shield': state.shield += amount; event(events, 'shield', amount, `获得 ${amount} 护盾`); break;
      case 'heal': { const healed = Math.min(amount, state.maxHp - state.hp); state.hp += healed; event(events, 'heal', healed, `恢复 ${healed} 生命`); break; }
      case 'weaken': state.enemyAttackDown = Math.min(0.8, effect.power * factor); event(events, 'status', 0, '敌人攻势减弱'); break;
      case 'buff': state.damageBuff += effect.power * factor; event(events, 'status', 0, '下一次消除伤害提升'); break;
      case 'energy': state.energy = Math.min(config.maxEnergy, state.energy + amount); event(events, 'status', amount, `返还 ${amount} 能量`); break;
      case 'counter': state.counterReady += amount; event(events, 'status', amount, '已准备刚烈反击'); break;
      case 'burn': state.burnPower = amount; state.burnTurns = 2; event(events, 'status', amount, '敌人陷入灼烧'); break;
      case 'recoil': state.hp = Math.max(1, state.hp - amount); event(events, 'status', amount, `承受 ${amount} 反噬`); break;
      case 'stun': state.enemyStun = Math.max(state.enemyStun, amount); event(events, 'status', 0, '敌人下一次无法反击'); break;
    }
  }
  return { state, events, used: true };
}

export function upgradeHero(input: CombatState, id: string, type: 'level' | 'stars'): CombatResult {
  hero(id);
  const state = copy(input), events: CombatEvent[] = [];
  if (type === 'stars') return { state, events, used: false };
  const cost = config.upgradeSkillCost;
  const current = upgradeOf(state, id);
  if (state.renown < cost || current.level >= 5) return { state, events, used: false };
  state.renown -= cost;
  state.upgrades[id] = { ...current, level: current.level + 1 };
  event(events, 'status', 0, `${hero(id).name}技能升级成功`);
  return { state, events, used: true };
}

export function applyEarnedStar(input: CombatState, id: string): CombatResult {
  hero(id);
  const state = copy(input), events: CombatEvent[] = [];
  const current = upgradeOf(state, id);
  if (current.stars >= 6) return { state, events, used: false };
  state.upgrades[id] = { ...current, stars: current.stars + 1 };
  if (state.team.includes(id)) {
    const nextMaxHp = config.playerBaseHp + Math.round(sumPassive(state, 'maxHp'))
      + state.team.reduce((total, member) => total + (upgradeOf(state, member).stars - 1) * hero(member).growth.hpPerStar, 0);
    state.hp += nextMaxHp - state.maxHp;
    state.maxHp = nextMaxHp;
  }
  event(events, 'status', 0, `${hero(id).name}升至 ${current.stars + 1} 星`);
  return { state, events, used: true };
}
