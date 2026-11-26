import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeBattleSave } from '../src/state/battleSave.ts';
import { createBoard } from '../src/game/match3.ts';
import { createCombat, type BattleObjective } from '../src/game/combat.ts';
import { firstLevel, DEFAULT_TEAM } from '../src/state/campaign.ts';

const level = firstLevel('wei');
const valid = () => ({ board: createBoard(), moves: 9, score: 100, combat: createCombat(DEFAULT_TEAM, {}, 0, { enemyIds: level.enemies, objective: level.objective as BattleObjective }), levelId: level.id });

test('battle save keeps legal progress but clamps invalid combat numbers and drops invalid specials', () => {
  const raw = valid();
  raw.combat.energy = Number.POSITIVE_INFINITY;
  raw.combat.enemyIndex = 999;
  raw.combat.enemyHp = -20;
  (raw.board[0][0] as { special?: string }).special = 'not-a-special';
  const result = normalizeBattleSave(raw, level, DEFAULT_TEAM, {}, false);
  assert.ok(result);
  assert.equal(result.moves, 9);
  assert.equal(result.board[0][0].special, undefined);
  assert.equal(result.combat.energy, 0);
  assert.equal(result.combat.enemyIndex, 0);
  assert.ok(result.combat.enemyHp > 0);
});

test('battle save rejects a broken board and prevents claiming a completed level twice', () => {
  const raw = valid();
  assert.equal(normalizeBattleSave({ ...raw, board: [[{ kind: 'invalid' }]] }, level, DEFAULT_TEAM, {}, false), null);
  const victory = { ...raw, rewarded: false, combat: { ...raw.combat, outcome: 'victory' } };
  assert.equal(normalizeBattleSave(victory, level, DEFAULT_TEAM, {}, true)?.rewarded, true);
  assert.equal(normalizeBattleSave({ ...raw, rewarded: false }, level, DEFAULT_TEAM, {}, true)?.rewarded, false, 'an unfinished replay must still earn its repeat reward');
});

test('current campaign upgrades remain authoritative when battle snapshot is stale or altered', () => {
  const raw = valid();
  raw.combat.upgrades = { 'guan-yu': { level: 5, stars: 6 } };
  const restored = normalizeBattleSave(raw, level, DEFAULT_TEAM, { 'guan-yu': { level: 2, stars: 2 } }, false);
  assert.deepEqual(restored?.combat.upgrades['guan-yu'], { level: 2, stars: 2 });
});
