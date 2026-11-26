import levels from '../data/levels.json' with { type: 'json' };
import legacyLevel from '../data/legacyLevel.json' with { type: 'json' };
import heroes from '../data/combatHeroes.json' with { type: 'json' };
import config from '../data/campaign.json' with { type: 'json' };
import type { Upgrade } from '../game/combat.ts';
import type { StoragePort } from './progress.ts';

export const CAMPAIGN_KEY = 'sanguo-yitianxia-campaign-v1';
export const DEFAULT_TEAM: [string, string, string] = ['guan-yu', 'zhou-yu', 'lv-bu'];
const heroIds = new Set(heroes.map((hero) => hero.id));
const levelIds = new Set([...levels.map((level) => level.id), legacyLevel.id]);
const factionIds = ['wei', 'shu', 'wu', 'qun'];
export type Level = (typeof levels)[number] | typeof legacyLevel;
export type RecordEntry = { stars: number; bestScore: number };
export type CampaignProgress = {
  version: number;
  unlockedFactions: string[]; records: Record<string, RecordEntry>; silver: number; material: number;
  shards: Record<string, number>; team: [string, string, string]; upgrades: Record<string, Upgrade>;
  counters: { battles: number; clears: number; chains: number; threeStars: number; heroes: number; starUps: number; chapters: number };
  achievements: string[]; claimed: string[];
};
const integer = (value: unknown, fallback = 0) => typeof value === 'number' && Number.isFinite(value) ? Math.min(1_000_000_000, Math.max(0, Math.floor(value))) : fallback;
export const firstLevel = (faction: string) => levels.find((level) => level.faction === faction) ?? levels[0];
export const levelById = (id: string): Level | undefined => id === legacyLevel.id ? legacyLevel : levels.find((level) => level.id === id);
export const levelsFor = (faction: string) => levels.filter((level) => level.faction === faction);
export const isUnlocked = (progress: CampaignProgress, id: string) => {
  const level = levelById(id);
  if (id === legacyLevel.id) return true;
  if (!level || !progress.unlockedFactions.includes(level.faction)) return false;
  const route = levelsFor(level.faction), index = route.findIndex((entry) => entry.id === id);
  return index === 0 || (progress.records[route[index - 1].id]?.stars ?? 0) > 0;
};
export const starCost = (stars: number) => config.starCosts.find((cost) => cost.to === stars + 1);
export const achievementConfigs = config.achievements;
const fresh = (): CampaignProgress => ({
  version: 2,
  unlockedFactions: factionIds.slice(), records: {}, silver: 0, material: 0, shards: {},
  team: [...DEFAULT_TEAM], upgrades: {}, counters: { battles: 0, clears: 0, chains: 0, threeStars: 0, heroes: 12, starUps: 0, chapters: 0 },
  achievements: ['collect-12'], claimed: []
});
const validTeam = (value: unknown): value is [string, string, string] => Array.isArray(value) && value.length === 3 && new Set(value).size === 3 && value.every((id) => heroIds.has(id));
const metric = (progress: CampaignProgress, name: string) => progress.counters[name as keyof CampaignProgress['counters']] ?? 0;
function refreshAchievements(progress: CampaignProgress) {
  for (const entry of config.achievements) {
    if (metric(progress, entry.metric) >= entry.target && !progress.achievements.includes(entry.id)) progress.achievements.push(entry.id);
  }
}
export function createCampaignStore(storage: StoragePort) {
  function load(): CampaignProgress {
    const raw = storage.getItem(CAMPAIGN_KEY);
    if (!raw) return fresh();
    try {
      const value = JSON.parse(raw) as Partial<CampaignProgress>;
      const base = fresh();
      if (!value || typeof value !== 'object') return base;
      base.unlockedFactions = Array.isArray(value.unlockedFactions) ? factionIds.filter((id) => value.unlockedFactions!.includes(id)) : factionIds.slice();
      base.silver = integer(value.silver); base.material = integer(value.material);
      if (validTeam(value.team)) base.team = [...value.team];
      if (value.records && typeof value.records === 'object') for (const [id, record] of Object.entries(value.records)) {
        if (levelIds.has(id) && record && typeof record === 'object') base.records[id] = { stars: Math.min(3, integer(record.stars)), bestScore: integer(record.bestScore) };
      }
      if (value.shards && typeof value.shards === 'object') for (const [id, count] of Object.entries(value.shards)) if (heroIds.has(id)) base.shards[id] = integer(count);
      if (value.upgrades && typeof value.upgrades === 'object') for (const [id, upgrade] of Object.entries(value.upgrades)) {
        if (heroIds.has(id) && upgrade && typeof upgrade === 'object') base.upgrades[id] = { level: Math.min(5, Math.max(1, integer(upgrade.level, 1))), stars: Math.min(6, Math.max(1, integer(upgrade.stars, 1))) };
      }
      if (value.counters && typeof value.counters === 'object') for (const key of Object.keys(base.counters) as (keyof CampaignProgress['counters'])[]) base.counters[key] = key === 'heroes' ? 12 : integer(value.counters[key]);
      base.achievements = Array.isArray(value.achievements) ? config.achievements.map((entry) => entry.id).filter((id) => value.achievements!.includes(id)) : ['collect-12'];
      base.claimed = Array.isArray(value.claimed) ? base.achievements.filter((id) => value.claimed!.includes(id)) : [];
      refreshAchievements(base);
      return base;
    } catch { return fresh(); }
  }
  const save = (progress: CampaignProgress) => storage.setItem(CAMPAIGN_KEY, JSON.stringify(progress));
  return {
    load,
    reset: () => storage.removeItem(CAMPAIGN_KEY),
    migrateLegacy(team: [string, string, string], upgrades: Record<string, Upgrade>): void {
      if (storage.getItem(CAMPAIGN_KEY)) return;
      const progress = fresh();
      if (validTeam(team)) progress.team = [...team];
      for (const [id, upgrade] of Object.entries(upgrades)) if (heroIds.has(id)) progress.upgrades[id] = { level: Math.min(5, Math.max(1, integer(upgrade.level, 1))), stars: Math.min(6, Math.max(1, integer(upgrade.stars, 1))) };
      save(progress);
    },
    setTeam(team: [string, string, string]): void {
      if (!validTeam(team)) throw new Error('Invalid team');
      const progress = load(); progress.team = [...team]; save(progress);
    },
    setUpgrade(id: string, upgrade: Upgrade): void {
      if (!heroIds.has(id)) throw new Error('Unknown hero');
      const progress = load(); progress.upgrades[id] = { ...upgrade }; save(progress);
    },
    recordTurn(clearCount: number, chainCount: number): void {
      const progress = load(); progress.counters.battles = Math.max(1, progress.counters.battles);
      progress.counters.clears += integer(clearCount); progress.counters.chains += Math.max(0, integer(chainCount) - 1);
      refreshAchievements(progress); save(progress);
    },
    completeLevel(id: string, score: number, remainingMoves: number): { stars: number; first: boolean; reward: Level['firstRewards'] } {
      const level = levelById(id);
      const progress = load();
      if (!level || !isUnlocked(progress, id)) throw new Error('Locked or unknown level');
      const stars = remainingMoves >= level.stars.threeMoves && score >= level.stars.threeScore ? 3 : remainingMoves >= level.stars.twoMoves ? 2 : 1;
      const first = !progress.records[id];
      const reward = first ? level.firstRewards : level.repeatRewards;
      const previous = progress.records[id] ?? { stars: 0, bestScore: 0 };
      progress.records[id] = { stars: Math.max(previous.stars, stars), bestScore: Math.max(previous.bestScore, score) };
      progress.silver += reward.silver; progress.material += reward.material;
      for (const [heroId, count] of Object.entries(reward.shards)) progress.shards[heroId] = (progress.shards[heroId] ?? 0) + count;
      if (stars === 3 && previous.stars < 3) progress.counters.threeStars++;
      progress.counters.chapters = factionIds.filter((faction) => levelsFor(faction).every((entry) => (progress.records[entry.id]?.stars ?? 0) > 0)).length;
      refreshAchievements(progress); save(progress);
      return { stars, first, reward };
    },
    upgradeStar(id: string): boolean {
      if (!heroIds.has(id)) return false;
      const progress = load(), current = progress.upgrades[id]?.stars ?? 1, cost = starCost(current);
      if (!cost || (progress.shards[id] ?? 0) < cost.shards || progress.material < cost.material || progress.silver < cost.silver) return false;
      progress.shards[id] -= cost.shards; progress.material -= cost.material; progress.silver -= cost.silver;
      progress.upgrades[id] = { level: progress.upgrades[id]?.level ?? 1, stars: current + 1 };
      progress.counters.starUps++; refreshAchievements(progress); save(progress); return true;
    },
    claimAchievement(id: string): boolean {
      const progress = load(), entry = config.achievements.find((item) => item.id === id);
      if (!entry || !progress.achievements.includes(id) || progress.claimed.includes(id)) return false;
      progress.claimed.push(id); progress.silver += entry.reward.silver; progress.material += entry.reward.material;
      save(progress); return true;
    }
  };
}
