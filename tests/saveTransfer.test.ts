import test from 'node:test';
import assert from 'node:assert/strict';
import { BACKUP_KEY, GAME_SAVE_KEYS, describeSnapshot, parseIncomingSnapshot, readSnapshot, restoreBackup, restoreSnapshot, exportSaveFile, parseSaveFile } from '../src/state/saveTransfer.ts';

class MemoryStorage {
  private values = new Map<string, string>();
  getItem(key: string) { return this.values.get(key) ?? null; }
  setItem(key: string, value: string) { this.values.set(key, value); }
  removeItem(key: string) { this.values.delete(key); }
}

test('accepts only valid game save snapshots and describes their progress', () => {
  const raw = {
    [GAME_SAVE_KEYS[0]]: JSON.stringify({ factionId: 'shu' }),
    [GAME_SAVE_KEYS[1]]: JSON.stringify({ moves: 12 }),
    [GAME_SAVE_KEYS[2]]: JSON.stringify({ records: { 'shu-yellow': { stars: 3 } }, upgrades: { 'liu-bei': { stars: 2 } } })
  };
  const snapshot = parseIncomingSnapshot(raw);
  assert.ok(snapshot);
  assert.deepEqual(describeSnapshot(snapshot), { factionId: 'shu', completedLevels: 1, hasBattle: true });
  assert.equal(parseIncomingSnapshot({ ...raw, [GAME_SAVE_KEYS[0]]: '{invalid' }), null);
  assert.equal(parseIncomingSnapshot({ ...raw, [GAME_SAVE_KEYS[0]]: 'x'.repeat(2_000_001) }), null);
  assert.equal(parseIncomingSnapshot({ [GAME_SAVE_KEYS[0]]: null, [GAME_SAVE_KEYS[1]]: null, [GAME_SAVE_KEYS[2]]: null }), null);
});

test('restoring an old snapshot backs up current progress and can be undone', () => {
  const storage = new MemoryStorage();
  storage.setItem(GAME_SAVE_KEYS[0], JSON.stringify({ factionId: 'wei' }));
  storage.setItem(GAME_SAVE_KEYS[1], JSON.stringify({ moves: 7 }));
  const incoming = parseIncomingSnapshot({
    [GAME_SAVE_KEYS[0]]: JSON.stringify({ factionId: 'shu' }),
    [GAME_SAVE_KEYS[1]]: null,
    [GAME_SAVE_KEYS[2]]: JSON.stringify({ records: { 'shu-yellow': { stars: 2 } } })
  });
  assert.ok(incoming);
  restoreSnapshot(storage, incoming);
  assert.equal(JSON.parse(storage.getItem(GAME_SAVE_KEYS[0])!).factionId, 'shu');
  assert.equal(storage.getItem(GAME_SAVE_KEYS[1]), null);
  assert.ok(storage.getItem(BACKUP_KEY));
  assert.equal(restoreBackup(storage), true);
  assert.equal(JSON.parse(storage.getItem(GAME_SAVE_KEYS[0])!).factionId, 'wei');
  assert.equal(JSON.parse(storage.getItem(GAME_SAVE_KEYS[1])!).moves, 7);
  assert.equal(storage.getItem(BACKUP_KEY), null);
  assert.deepEqual(readSnapshot(storage)[GAME_SAVE_KEYS[2]], null);
});

test('import into a fresh browser can be undone back to an empty save', () => {
  const storage = new MemoryStorage();
  const incoming = parseIncomingSnapshot({
    [GAME_SAVE_KEYS[0]]: JSON.stringify({ factionId: 'wei' }),
    [GAME_SAVE_KEYS[1]]: null,
    [GAME_SAVE_KEYS[2]]: null
  });
  assert.ok(incoming);
  restoreSnapshot(storage, incoming);
  assert.equal(restoreBackup(storage), true);
  assert.equal(storage.getItem(GAME_SAVE_KEYS[0]), null);
});

test('versioned JSON backup round trips and rejects unknown versions or invalid identifiers', () => {
  const storage = new MemoryStorage();
  storage.setItem(GAME_SAVE_KEYS[0], JSON.stringify({ factionId: 'shu' }));
  const file = exportSaveFile(storage);
  assert.equal(parseSaveFile(file)?.[GAME_SAVE_KEYS[0]], storage.getItem(GAME_SAVE_KEYS[0]));
  assert.equal(parseSaveFile(file.replace('"version": 2', '"version": 999')), null);
  const tampered = JSON.parse(file);
  tampered.saves[GAME_SAVE_KEYS[0]] = JSON.stringify({ factionId: 'invalid-faction' });
  assert.equal(parseSaveFile(JSON.stringify(tampered)), null);
  const future = JSON.parse(file);
  future.saves[GAME_SAVE_KEYS[0]] = JSON.stringify({ version: 99, factionId: 'shu' });
  assert.equal(parseSaveFile(JSON.stringify(future)), null);
  const damaged = JSON.parse(file);
  damaged.saves[GAME_SAVE_KEYS[2]] = JSON.stringify({ version: 2, counters: { battles: -1 } });
  assert.equal(parseSaveFile(JSON.stringify(damaged)), null);
});

test('empty first-run backup is a valid importable snapshot', () => {
  const empty = new MemoryStorage();
  const snapshot = parseSaveFile(exportSaveFile(empty));
  assert.ok(snapshot);
  assert.deepEqual(snapshot, readSnapshot(empty));
});
