import test from 'node:test';
import assert from 'node:assert/strict';
import levels from '../src/data/levels.json' with { type: 'json' };
import enemies from '../src/data/enemies.json' with { type: 'json' };
import heroes from '../src/data/combatHeroes.json' with { type: 'json' };
import { createCampaignStore, isUnlocked, levelsFor, starCost } from '../src/state/campaign.ts';
import { createCombat, castSkill, resolveTurn, type BattleObjective } from '../src/game/combat.ts';

const memory = () => { const data = new Map<string, string>(); return { getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => { data.set(key, value); }, removeItem: (key: string) => { data.delete(key); } }; };

test('partially damaged campaign save retains valid rewards when claimed list is missing', () => {
  const storage = memory();
  storage.setItem('sanguo-yitianxia-campaign-v1', JSON.stringify({ silver: 321, records: { 'wei-yellow': { stars: 2, bestScore: 500 } }, achievements: ['first-battle'] }));
  const state = createCampaignStore(storage).load();
  assert.equal(state.silver, 321);
  assert.equal(state.records['wei-yellow'].stars, 2);
  assert.deepEqual(state.claimed, []);
});

test('four chronological routes have three playable levels, valid enemies and rewards', () => {
  assert.equal(levels.length, 12);
  for (const faction of ['wei', 'shu', 'wu', 'qun']) {
    const route = levelsFor(faction);
    assert.equal(route.length, 3);
    assert.ok(route.every((level, i) => !i || level.year > route[i - 1].year));
  }
  const enemyIds = new Set(enemies.map((enemy) => enemy.id));
  const heroIds = new Set(heroes.map((hero) => hero.id));
  for (const level of levels) {
    assert.ok(level.enemies.length > 0 && level.enemies.every((id) => enemyIds.has(id)));
    assert.ok(['defeatAll', 'defeatBoss', 'gate', 'protect'].includes(level.objective.type));
    if (level.objective.type === 'protect') assert.ok(level.stars.threeMoves <= level.moves - level.objective.turns!, `${level.id} three-star move target must be reachable`);
    assert.ok(level.background && level.perspective && level.objective.text);
    assert.ok(Object.keys(level.firstRewards.shards).every((id) => heroIds.has(id)));
  }
});

test('all twelve scenarios enter combat and each configured objective can be completed', () => {
  const team: [string, string, string] = ['guan-yu', 'zhou-yu', 'lv-bu'];
  for (const level of levels) {
    const battle = createCombat(team, {}, 0, { enemyIds: level.enemies, objective: level.objective as BattleObjective });
    assert.equal(battle.enemyHp, enemies.find((enemy) => enemy.id === level.enemies[0])!.hp, level.id);
    if (level.objective.type === 'protect') {
      let state = battle;
      for (let i = 0; i < level.objective.turns!; i++) state = resolveTurn({ ...state, shield: 5000 }, [{ kind: 'shield', count: 3, chain: 1 }], level.moves - i - 1).state;
      assert.equal(state.outcome, 'victory', level.id);
    } else {
      const last = enemies.find((enemy) => enemy.id === level.enemies.at(-1))!;
      const finale = { ...battle, enemyIndex: level.enemies.length - 1, enemyHp: 1, energy: 100 };
      assert.equal(castSkill(finale).state.outcome, 'victory', `${level.id} / ${last.name}`);
    }
  }
});

test('chapter unlocks, rewards and stars persist through a new store instance', () => {
  const storage = memory(), store = createCampaignStore(storage);
  assert.equal(isUnlocked(store.load(), 'wei-yellow'), true);
  assert.equal(isUnlocked(store.load(), 'wei-guandu'), false);
  const settled = store.completeLevel('wei-yellow', 1200, 6);
  assert.equal(settled.stars, 3);
  assert.equal(settled.first, true);
  const reloaded = createCampaignStore(storage).load();
  assert.equal(reloaded.records['wei-yellow'].stars, 3);
  assert.equal(reloaded.shards['cao-cao'], 12);
  assert.equal(isUnlocked(reloaded, 'wei-guandu'), true);
  store.completeLevel('wei-yellow', 100, 0);
  assert.equal(store.load().shards['cao-cao'], 14);
});

test('six-star cultivation requires hero shards, material and silver, then records an achievement', () => {
  const storage = memory(), store = createCampaignStore(storage);
  assert.equal(store.upgradeStar('cao-cao'), false);
  store.completeLevel('wei-yellow', 1200, 6);
  assert.equal(store.upgradeStar('cao-cao'), true);
  assert.equal(store.load().upgrades['cao-cao'].stars, 2);
  assert.equal(store.load().counters.starUps, 1);
  assert.ok(store.load().achievements.includes('star-hero'));
  assert.equal(starCost(6), undefined);
  assert.equal(store.upgradeStar('cao-cao'), false);
});

test('repeat rewards can fund all five upgrades to six stars and raise combat strength', () => {
  const store = createCampaignStore(memory());
  store.completeLevel('wei-yellow', 1000, 5);
  for (let target = 2; target <= 6; target++) {
    const cost = starCost(target - 1)!;
    while ((store.load().shards['cao-cao'] ?? 0) < cost.shards || store.load().material < cost.material || store.load().silver < cost.silver) store.completeLevel('wei-yellow', 1000, 5);
    assert.equal(store.upgradeStar('cao-cao'), true);
    assert.equal(store.load().upgrades['cao-cao'].stars, target);
  }
  const team: [string, string, string] = ['cao-cao', 'guan-yu', 'zhou-yu'];
  const base = createCombat(team, {}, 0, { enemyIds: ['hanzhong-general'], objective: { type: 'defeatBoss' } });
  const maxed = createCombat(team, store.load().upgrades, 0, { enemyIds: ['hanzhong-general'], objective: { type: 'defeatBoss' } });
  assert.ok(maxed.maxHp > base.maxHp);
  assert.ok(castSkill({ ...maxed, energy: 100 }).events.filter((event) => event.type === 'damage').reduce((sum, event) => sum + event.amount, 0) > castSkill({ ...base, energy: 100 }).events.filter((event) => event.type === 'damage').reduce((sum, event) => sum + event.amount, 0));
});

test('finishing three levels completes a chapter and preserves another route', () => {
  const store = createCampaignStore(memory());
  for (const level of levelsFor('wu')) store.completeLevel(level.id, 2000, 10);
  assert.equal(store.load().counters.chapters, 1);
  assert.ok(store.load().achievements.includes('chapter-clear'));
  assert.equal(isUnlocked(store.load(), 'shu-yellow'), true);
  assert.equal(isUnlocked(store.load(), 'shu-changban'), false);
  assert.equal(isUnlocked(store.load(), 'opening'), true);
});

test('battle counters unlock achievements; claiming reward works once and reset clears profile', () => {
  const storage = memory(), store = createCampaignStore(storage);
  store.recordTurn(102, 11);
  const before = store.load();
  assert.ok(before.achievements.includes('first-battle'));
  assert.ok(before.achievements.includes('clear-100'));
  assert.ok(before.achievements.includes('chain-10'));
  assert.equal(store.claimAchievement('clear-100'), true);
  assert.equal(store.claimAchievement('clear-100'), false);
  assert.equal(store.load().silver, before.silver + 160);
  store.reset();
  assert.equal(store.load().records['wei-yellow'], undefined);
  assert.equal(store.load().silver, 0);
});
