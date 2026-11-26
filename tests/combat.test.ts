import test from 'node:test';
import assert from 'node:assert/strict';
import heroes from '../src/data/combatHeroes.json' with { type: 'json' };
import enemies from '../src/data/enemies.json' with { type: 'json' };
import { createCombat, resolveTurn, castSkill, upgradeHero, applyEarnedStar, type CombatState } from '../src/game/combat.ts';
import { createBoard } from '../src/game/match3.ts';

const team = ['guan-yu', 'zhou-yu', 'lv-bu'] as [string, string, string];
const ready = (id: string): CombatState => ({ ...createCombat([id, ...['cao-cao', 'sun-quan', 'liu-bei'].filter((candidate) => candidate !== id).slice(0, 2)] as [string, string, string]), energy: 100 });

test('Guandu supply objective activates a persistent damage bonus after six infantry or archer clears', () => {
  const scenario = { enemyIds: ['wuchao-gate'], objective: { type: 'gate' as const }, mechanic: { type: 'supply' as const, required: 6, bonus: .25 } };
  const initial = createCombat(team, {}, 0, scenario);
  const first = resolveTurn(initial, [{ kind: 'infantry', count: 3, chain: 1 }], 10).state;
  assert.equal(first.mechanicProgress, 3);
  const second = resolveTurn(first, [{ kind: 'archer', count: 3, chain: 1 }], 9).state;
  assert.equal(second.mechanicProgress, 6);
  const baseline = createCombat(team, {}, 0, { enemyIds: ['wuchao-gate'], objective: { type: 'gate' } });
  const plain = resolveTurn({ ...baseline, enemyHp: second.enemyHp }, [{ kind: 'infantry', count: 3, chain: 1 }], 8).state;
  const boosted = resolveTurn(second, [{ kind: 'infantry', count: 3, chain: 1 }], 8).state;
  assert.ok(boosted.enemyHp < plain.enemyHp);
});

test('twelve unlocked heroes have unique active skills, passives and growth configuration', () => {
  assert.equal(heroes.length, 12);
  assert.equal(new Set(heroes.map((hero) => hero.id)).size, 12);
  assert.equal(new Set(heroes.map((hero) => hero.active.name)).size, 12);
  for (const hero of heroes) {
    assert.ok(hero.active.effects.length > 0 && hero.passive.effects.length > 0);
    assert.ok(hero.active.description && hero.passive.description && hero.growth.focus);
    assert.ok(hero.active.level >= 1 && hero.stars >= 1);
  }
  assert.deepEqual(enemies.slice(0, 3).map((enemy) => enemy.type), ['normal', 'elite', 'boss']);
  assert.ok(enemies.every((enemy) => enemy.hp > 0 && enemy.attack > 0 && enemy.defense >= 0 && enemy.skill.name));
});

test('configured battle lineups and protect goal settle independently of default battle', () => {
  const scenario = { enemyIds: ['yellow-scout', 'yellow-guard'], objective: { type: 'defeatAll' as const } };
  const battle = createCombat(team, {}, 0, scenario);
  assert.equal(battle.enemyHp, 230);
  assert.equal(castSkill({ ...battle, enemyIndex: 1, enemyHp: 1, energy: 100 }).state.outcome, 'victory');
  const protect = createCombat(team, {}, 0, { enemyIds: ['wu-raider'], objective: { type: 'protect', turns: 2, minHp: 1 } });
  const first = resolveTurn(protect, [{ kind: 'shield', count: 3, chain: 1 }], 2).state;
  assert.equal(first.outcome, 'ongoing');
  const second = resolveTurn(first, [{ kind: 'shield', count: 3, chain: 1 }], 1).state;
  assert.equal(second.outcome, 'victory');
  assert.equal(second.turns, 2);
  assert.equal(createCombat(team).enemyHp, enemies[0].hp);
});

test('team accepts cross-faction main and two deputies but rejects duplicates', () => {
  const state = createCombat(team);
  assert.deepEqual(state.team, team);
  assert.throws(() => createCombat(['guan-yu', 'guan-yu', 'lv-bu']));
});

test('infantry damages enemy, shield unit absorbs retaliation, and energy accumulates', () => {
  const initial = createCombat(team);
  const strike = resolveTurn(initial, [{ kind: 'infantry', count: 3, chain: 1 }], 19);
  assert.ok(strike.state.enemyHp < initial.enemyHp);
  assert.ok(strike.state.hp < initial.hp);
  assert.ok(strike.state.energy > 0);
  const guarded = resolveTurn(initial, [{ kind: 'shield', count: 3, chain: 1 }], 19);
  assert.equal(guarded.state.hp, initial.hp);
  assert.ok(guarded.events.some((event) => event.type === 'shield'));
});

test('cavalry deals more base damage and spear gains bonus against armored cavalry', () => {
  const initial = createCombat(team);
  const infantry = resolveTurn(initial, [{ kind: 'infantry', count: 3, chain: 1 }], 19);
  const cavalry = resolveTurn(initial, [{ kind: 'cavalry', count: 3, chain: 1 }], 19);
  assert.ok(cavalry.state.enemyHp < infantry.state.enemyHp);
  const armored = { ...initial, enemyIndex: 2, enemyHp: enemies[2].hp };
  const spear = resolveTurn(armored, [{ kind: 'spear', count: 3, chain: 1 }], 19);
  const archer = resolveTurn(armored, [{ kind: 'archer', count: 3, chain: 1 }], 19);
  assert.ok(spear.state.enemyHp < archer.state.enemyHp);
});

test('archer ranged attacks retain damage through part of enemy armor', () => {
  const initial = createCombat(['guan-yu', 'liu-bei', 'sun-quan']);
  const result = resolveTurn(initial, [{ kind: 'archer', count: 3, chain: 1 }], 19);
  assert.equal(initial.enemyHp - result.state.enemyHp, 90);
});

test('clearing five of one attack unit triggers a real critical damage bonus', () => {
  const initial = createCombat(team);
  const four = resolveTurn(initial, [{ kind: 'infantry', count: 4, chain: 1 }], 19);
  const five = resolveTurn(initial, [{ kind: 'infantry', count: 5, chain: 1 }], 19);
  const fourDamage = four.events.filter((entry) => entry.type === 'damage').reduce((sum, entry) => sum + entry.amount, 0);
  const fiveDamage = five.events.filter((entry) => entry.type === 'damage').reduce((sum, entry) => sum + entry.amount, 0);
  assert.ok(fiveDamage / 5 > fourDamage / 4);
  assert.ok(five.events.some((entry) => entry.type === 'critical'));
});

test('each of the twelve active skills has a real combat effect and consumes energy', () => {
  for (const hero of heroes) {
    const before = ready(hero.id);
    const result = castSkill(before);
    assert.equal(result.used, true, hero.name);
    assert.notDeepEqual(result.state, before, hero.name);
    assert.ok(result.events.length > 0, hero.name);
    assert.ok(result.state.energy < 100, hero.name);
  }
});

test('skill level and star level strengthen effects', () => {
  const basic = ready('guan-yu');
  const enhanced = { ...basic, upgrades: { ...basic.upgrades, 'guan-yu': { level: 3, stars: 3 } } };
  const dealt = (state: CombatState) => castSkill(state).events.filter((event) => event.type === 'damage').reduce((sum, event) => sum + event.amount, 0);
  assert.ok(dealt(enhanced) > dealt(basic));
});

test('skill training uses renown while earned stars increase actual battle attributes', () => {
  const initial = { ...createCombat(team), renown: 300 };
  const leveled = upgradeHero(initial, 'guan-yu', 'level');
  assert.equal(leveled.used, true);
  assert.equal(leveled.state.upgrades['guan-yu'].level, 2);
  assert.equal(upgradeHero(leveled.state, 'guan-yu', 'stars').used, false);
  const starred = applyEarnedStar(leveled.state, 'guan-yu');
  assert.equal(starred.used, true);
  assert.equal(starred.state.upgrades['guan-yu'].stars, 2);
  assert.ok(starred.state.maxHp > initial.maxHp);
  assert.equal(createCombat(team, starred.state.upgrades).maxHp, starred.state.maxHp);
  assert.equal(starred.state.renown, 200);
  assert.equal(initial.renown, 300);
});

test('elite pierces part of shield and boss drain restores its own hp', () => {
  const base = createCombat(team);
  const elite = resolveTurn({ ...base, enemyIndex: 1, enemyHp: enemies[1].hp, shield: 120 }, [{ kind: 'shield', count: 1, chain: 1 }], 19);
  assert.ok(elite.state.hp < base.hp);
  const boss = resolveTurn({ ...base, enemyIndex: 2, enemyHp: 500, shield: 200 }, [{ kind: 'shield', count: 1, chain: 1 }], 19);
  assert.ok(boss.state.enemyHp > 500);
  assert.ok(boss.events.some((entry) => entry.type === 'counterattack'));
});

test('burn does not carry a negative duration into the next enemy', () => {
  const initial = { ...createCombat(team), enemyHp: 1, burnPower: 80, burnTurns: 2 };
  const result = resolveTurn(initial, [{ kind: 'shield', count: 1, chain: 1 }], 19);
  assert.equal(result.state.enemyIndex, 1);
  assert.equal(result.state.burnTurns, 0);
});

test('two deputies provide actual team bonuses', () => {
  const withBuff = createCombat(['guan-yu', 'cao-cao', 'lv-bu']);
  const withoutBuff = createCombat(['guan-yu', 'sun-quan', 'liu-bei']);
  const a = resolveTurn(withBuff, [{ kind: 'infantry', count: 3, chain: 1 }], 19);
  const b = resolveTurn(withoutBuff, [{ kind: 'infantry', count: 3, chain: 1 }], 19);
  assert.ok(a.state.enemyHp < b.state.enemyHp);
  assert.ok(createCombat(['guan-yu', 'sun-quan', 'liu-bei']).shield > 0);
});

test('enemy counters once after all chain clears, and defeat occurs when hp reaches zero', () => {
  const initial = { ...createCombat(team), hp: 1 };
  const result = resolveTurn(initial, [{ kind: 'archer', count: 3, chain: 1 }, { kind: 'infantry', count: 3, chain: 2 }], 19);
  assert.equal(result.events.filter((event) => event.type === 'counterattack').length, 1);
  assert.equal(result.state.outcome, 'defeat');
});

test('defeating boss wins and running out of moves loses', () => {
  const boss = { ...createCombat(team), enemyIndex: 2, enemyHp: 1, energy: 100 };
  assert.equal(castSkill(boss).state.outcome, 'victory');
  const exhausted = resolveTurn(createCombat(team), [{ kind: 'shield', count: 3, chain: 1 }], 0);
  assert.equal(exhausted.state.outcome, 'defeat');
});

test('combat settlement does not mutate match-three board data', () => {
  const board = createBoard();
  const before = JSON.stringify(board);
  resolveTurn(createCombat(team), [{ kind: 'cavalry', count: 4, chain: 1 }], 19);
  assert.equal(JSON.stringify(board), before);
});
