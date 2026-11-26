import heroes from '../data/combatHeroes.json' with { type: 'json' };
import enemies from '../data/enemies.json' with { type: 'json' };
import config from '../data/combat.json' with { type: 'json' };
import { createCombat, type BattleObjective, type CombatState, type Upgrade } from '../game/combat.ts';
import { KINDS, type Board, type Special } from '../game/match3.ts';
import type { Level } from './campaign.ts';

export const BATTLE_SAVE_VERSION = 2;
export type BattleSave = { version: number; levelId: string; board: Board; moves: number; score: number; ended: boolean; rewarded: boolean; combat: CombatState };
const ids = new Set(heroes.map((hero) => hero.id));
const specials = new Set<Special>(['line-row', 'line-col', 'command', 'burst']);
const object = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);
const bounded = (value: unknown, fallback: number, max: number) => typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= max ? value : fallback;
const whole = (value: unknown, fallback: number, max: number) => Math.floor(bounded(value, fallback, max));
const teamOk = (value: unknown): value is [string, string, string] => Array.isArray(value) && value.length === 3 && new Set(value).size === 3 && value.every((id) => ids.has(id));

export function normalizeBattleSave(value: unknown, level: Level, defaultTeam: [string, string, string], defaultUpgrades: Record<string, Upgrade>, alreadyRewarded: boolean): BattleSave | null {
  if (!object(value) || (value.version !== undefined && value.version !== BATTLE_SAVE_VERSION) || !Array.isArray(value.board) || value.board.length !== 7) return null;
  const board: Board = [];
  for (const row of value.board) {
    if (!Array.isArray(row) || row.length !== 7) return null;
    const next = [] as Board[number];
    for (const tile of row) {
      if (!object(tile) || typeof tile.kind !== 'string' || !KINDS.includes(tile.kind as Board[number][number]['kind'])) return null;
      const special = typeof tile.special === 'string' && specials.has(tile.special as Special) ? tile.special as Special : undefined;
      next.push({ kind: tile.kind as Board[number][number]['kind'], ...(special ? { special } : {}) });
    }
    board.push(next);
  }
  const stored = object(value.combat) ? value.combat : {};
  const team = teamOk(stored.team) ? stored.team : defaultTeam;
  const upgrades: Record<string, Upgrade> = { ...defaultUpgrades };
  if (value.levelId === undefined && object(stored.upgrades)) for (const [id, upgrade] of Object.entries(stored.upgrades)) {
    if (ids.has(id) && object(upgrade)) upgrades[id] = { level: Math.max(1, whole(upgrade.level, upgrades[id]?.level ?? 1, 5)), stars: Math.max(1, whole(upgrade.stars, upgrades[id]?.stars ?? 1, 6)) };
  }
  const base = createCombat(team, upgrades, whole(stored.renown, 0, 1_000_000_000), { enemyIds: level.enemies, objective: level.objective as BattleObjective, mechanic: 'mechanic' in level ? level.mechanic as { type: 'supply'; required: number; bonus: number } : undefined });
  const index = whole(stored.enemyIndex, 0, level.enemies.length - 1);
  const enemy = level.enemies[index];
  const enemyMax = enemies.find((entry) => entry.id === enemy)?.hp ?? 1;
  const hp = whole(stored.hp, base.maxHp, base.maxHp);
  const outcome = stored.outcome === 'victory' || stored.outcome === 'defeat' ? stored.outcome : hp === 0 ? 'defeat' : 'ongoing';
  const combat: CombatState = { ...base, enemyIndex: index, enemyHp: Math.max(1, whole(stored.enemyHp, enemyMax, enemyMax)), hp,
    shield: whole(stored.shield, base.shield, 1_000_000), energy: whole(stored.energy, 0, config.maxEnergy),
    enemyAttackDown: bounded(stored.enemyAttackDown, 0, .8), enemyStun: whole(stored.enemyStun, 0, 10),
    burnPower: whole(stored.burnPower, 0, 1_000_000), burnTurns: whole(stored.burnTurns, 0, 10),
    damageBuff: bounded(stored.damageBuff, 0, 10), counterReady: whole(stored.counterReady, 0, 1_000_000),
    turns: whole(stored.turns, 0, level.moves), outcome, mechanicProgress: base.mechanic ? whole(stored.mechanicProgress, 0, base.mechanic.required) : 0 };
  return { version: BATTLE_SAVE_VERSION, levelId: level.id, board, moves: whole(value.moves, level.moves, level.moves), score: whole(value.score, 0, 1_000_000_000), ended: outcome !== 'ongoing', rewarded: value.rewarded === true || (alreadyRewarded && outcome === 'victory'), combat };
}
