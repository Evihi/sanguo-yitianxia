export const GAME_SAVE_KEYS = [
  'sanguo-yitianxia-save-v1',
  'sanguo-yitianxia-battle-v1',
  'sanguo-yitianxia-campaign-v1'
] as const;
export const BACKUP_KEY = 'sanguo-yitianxia-import-backup-v1';

type SaveKey = (typeof GAME_SAVE_KEYS)[number];
export type SaveSnapshot = Record<SaveKey, string | null>;
type SaveStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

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
