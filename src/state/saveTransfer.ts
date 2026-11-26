import factions from '../data/factions.json' with { type: 'json' };
import heroes from '../data/combatHeroes.json' with { type: 'json' };
import levels from '../data/levels.json' with { type: 'json' };
import legacy from '../data/legacyLevel.json' with { type: 'json' };
import enemies from '../data/enemies.json' with { type: 'json' };
import units from '../data/units.json' with { type: 'json' };
import campaignConfig from '../data/campaign.json' with { type: 'json' };

export const GAME_SAVE_KEYS = [
  'sanguo-yitianxia-save-v1',
  'sanguo-yitianxia-battle-v1',
  'sanguo-yitianxia-campaign-v1'
] as const;
export const BACKUP_KEY = 'sanguo-yitianxia-import-backup-v1';
export const SAVE_FORMAT_VERSION = 2;

type SaveKey = (typeof GAME_SAVE_KEYS)[number];
export type SaveSnapshot = Record<SaveKey, string | null>;
type SaveStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
const object = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);
const bounded = (value: unknown, min = 0, max = 1_000_000_000) => typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max;
const whole = (value: unknown, min = 0, max = 1_000_000_000) => bounded(value, min, max) && Number.isInteger(value);
const versionOk = (value: unknown) => value === undefined || value === 1 || value === 2;
const heroIds = new Set(heroes.map((hero) => hero.id));
const levelIds = new Set([...levels.map((level) => level.id), legacy.id]);
const enemyIds = new Set(enemies.map((enemy) => enemy.id));
const kinds = new Set(units.map((unit) => unit.id));
const specials = new Set(['line-row', 'line-col', 'command', 'burst']);
const achievementIds = new Set(campaignConfig.achievements.map((entry) => entry.id));
const known = (values: Set<string>, value: unknown) => typeof value === 'string' && values.has(value);
const validTeam = (value: unknown) => Array.isArray(value) && value.length === 3 && new Set(value).size === 3 && value.every((id) => heroIds.has(id));

export function readSnapshot(storage: SaveStorage): SaveSnapshot {
  return Object.fromEntries(GAME_SAVE_KEYS.map((key) => [key, storage.getItem(key)])) as SaveSnapshot;
}

export function parseIncomingSnapshot(value: unknown, allowEmpty = false): SaveSnapshot | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const source = value as Record<string, unknown>;
  const snapshot = {} as SaveSnapshot;
  for (const key of GAME_SAVE_KEYS) {
    const raw = source[key];
    if (raw !== null && (typeof raw !== 'string' || raw.length > 2_000_000)) return null;
    if (typeof raw === 'string') {
      try {
        const parsed: unknown = JSON.parse(raw);
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
      } catch { return null; }
    }
    snapshot[key] = raw;
  }
  return allowEmpty || GAME_SAVE_KEYS.some((key) => snapshot[key] !== null) ? snapshot : null;
}

export function describeSnapshot(snapshot: SaveSnapshot): { factionId: string | null; completedLevels: number; hasBattle: boolean } {
  const settingsRaw = snapshot[GAME_SAVE_KEYS[0]];
  const campaignRaw = snapshot[GAME_SAVE_KEYS[2]];
  const settings = settingsRaw ? JSON.parse(settingsRaw) as { factionId?: unknown } : {};
  const campaign = campaignRaw ? JSON.parse(campaignRaw) as { records?: unknown } : {};
  const records = campaign.records && typeof campaign.records === 'object' && !Array.isArray(campaign.records) ? campaign.records : {};
  return {
    factionId: typeof settings.factionId === 'string' ? settings.factionId : null,
    completedLevels: Object.keys(records).length,
    hasBattle: snapshot[GAME_SAVE_KEYS[1]] !== null
  };
}

function applySnapshot(storage: SaveStorage, snapshot: SaveSnapshot): void {
  for (const key of GAME_SAVE_KEYS) {
    if (snapshot[key] === null) storage.removeItem(key);
    else storage.setItem(key, snapshot[key]);
  }
}

export function restoreSnapshot(storage: SaveStorage, snapshot: SaveSnapshot): void {
  const current = readSnapshot(storage);
  storage.setItem(BACKUP_KEY, JSON.stringify(current));
  try { applySnapshot(storage, snapshot); }
  catch (error) {
    applySnapshot(storage, current);
    throw error;
  }
}

export function restoreBackup(storage: SaveStorage): boolean {
  const raw = storage.getItem(BACKUP_KEY);
  if (!raw) return false;
  let snapshot: SaveSnapshot | null;
  try { snapshot = parseIncomingSnapshot(JSON.parse(raw), true); }
  catch { return false; }
  if (!snapshot) return false;
  applySnapshot(storage, snapshot);
  storage.removeItem(BACKUP_KEY);
  return true;
}


export function exportSaveFile(storage: SaveStorage): string {
  return JSON.stringify({ format: 'sanguo-yitianxia-save', version: SAVE_FORMAT_VERSION, exportedAt: new Date().toISOString(), saves: readSnapshot(storage) }, null, 2);
}

export function parseSaveFile(raw: string): SaveSnapshot | null {
  if (raw.length > 6_000_000) return null;
  try {
    const file: unknown = JSON.parse(raw);
    if (!object(file) || file.format !== 'sanguo-yitianxia-save' || file.version !== SAVE_FORMAT_VERSION) return null;
    const snapshot = parseIncomingSnapshot(file.saves, true);
    if (!snapshot) return null;
    const [progressRaw, battleRaw, campaignRaw] = GAME_SAVE_KEYS.map((key) => snapshot[key]);
    if (progressRaw) {
      const progress: unknown = JSON.parse(progressRaw);
      if (!object(progress) || !versionOk(progress.version) || (progress.factionId !== null && progress.factionId !== undefined && !factions.some((f) => f.id === progress.factionId))) return null;
      if (progress.achievements !== undefined && (!Array.isArray(progress.achievements) || progress.achievements.some((id) => id !== 'first-allegiance'))) return null;
      for (const name of ['soundEnabled', 'musicEnabled', 'tutorialSeen']) if (progress[name] !== undefined && typeof progress[name] !== 'boolean') return null;
    }
    if (campaignRaw) {
      const campaign: unknown = JSON.parse(campaignRaw);
      if (!object(campaign) || !versionOk(campaign.version) || (campaign.team !== undefined && !validTeam(campaign.team))) return null;
      for (const [field, ids] of [['records', levelIds], ['shards', heroIds], ['upgrades', heroIds]] as const) {
        const values = campaign[field];
        if (values !== undefined && (!object(values) || Object.keys(values).some((id) => !ids.has(id)))) return null;
      }
      if (campaign.silver !== undefined && !whole(campaign.silver)) return null;
      if (campaign.material !== undefined && !whole(campaign.material)) return null;
      if (object(campaign.shards) && Object.values(campaign.shards).some((value) => !whole(value))) return null;
      if (object(campaign.records) && Object.values(campaign.records).some((value) => !object(value) || !whole(value.stars, 0, 3) || (value.bestScore !== undefined && !whole(value.bestScore)))) return null;
      if (object(campaign.upgrades) && Object.values(campaign.upgrades).some((value) => !object(value) || !whole(value.level, 1, 5) || !whole(value.stars, 1, 6))) return null;
      if (campaign.counters !== undefined && (!object(campaign.counters) || Object.values(campaign.counters).some((value) => !whole(value)))) return null;
      for (const name of ['achievements', 'claimed']) if (campaign[name] !== undefined && (!Array.isArray(campaign[name]) || campaign[name].some((id: unknown) => !known(achievementIds, id)))) return null;
      if (campaign.unlockedFactions !== undefined && (!Array.isArray(campaign.unlockedFactions) || campaign.unlockedFactions.some((id: unknown) => !factions.some((f) => f.id === id)))) return null;
    }
    if (battleRaw) {
      const battle: unknown = JSON.parse(battleRaw);
      if (!object(battle) || !versionOk(battle.version) || (battle.levelId !== undefined && !known(levelIds, battle.levelId)) || !whole(battle.moves, 0, 100) || !whole(battle.score) || !Array.isArray(battle.board) || battle.board.length !== 7 || battle.board.some((row) => !Array.isArray(row) || row.length !== 7 || row.some((tile) => !object(tile) || !known(kinds, tile.kind) || (tile.special !== undefined && !known(specials, tile.special))))) return null;
      const combat = battle.combat;
      if (!object(combat) || !validTeam(combat.team) || !whole(combat.hp) || !whole(combat.enemyHp) || !whole(combat.energy) || !whole(combat.enemyIndex, 0, 100)) return null;
      if (combat.enemyIds !== undefined && (!Array.isArray(combat.enemyIds) || combat.enemyIds.some((id) => !known(enemyIds, id)))) return null;
      for (const name of ['shield', 'renown', 'burnPower', 'burnTurns', 'counterReady', 'turns', 'mechanicProgress']) if (combat[name] !== undefined && !whole(combat[name])) return null;
      for (const name of ['enemyAttackDown', 'damageBuff']) if (combat[name] !== undefined && !bounded(combat[name], 0, 10)) return null;
    }
    return snapshot;
  } catch { return null; }
}
