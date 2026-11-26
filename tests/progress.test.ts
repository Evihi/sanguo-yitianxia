import test from 'node:test';
import assert from 'node:assert/strict';
import { createProgressStore } from '../src/state/progress.ts';

function memoryStorage() {
  const values = new Map<string, string>();
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, value); },
    removeItem: (key: string) => { values.delete(key); }
  };
}

test('choosing a valid faction saves it and unlocks the first achievement', () => {
  const storage = memoryStorage();
  const store = createProgressStore(storage);
  store.chooseFaction('shu');
  const restored = createProgressStore(storage).load();
  assert.equal(restored.factionId, 'shu');
  assert.deepEqual(restored.achievements, ['first-allegiance']);
});

test('invalid faction is rejected without changing progress', () => {
  const store = createProgressStore(memoryStorage());
  assert.throws(() => store.chooseFaction('unknown'));
  assert.equal(store.load().factionId, null);
});

test('corrupt saved data falls back to a fresh safe state', () => {
  const storage = memoryStorage();
  storage.setItem('sanguo-yitianxia-save-v1', '{bad json');
  assert.deepEqual(createProgressStore(storage).load(), {
    version: 2,
    factionId: null, achievements: [], soundEnabled: true, musicEnabled: false, tutorialSeen: false
  });
});

test('music is off by default; audio and tutorial preferences survive reload and old saves', () => {
  const storage = memoryStorage(), store = createProgressStore(storage);
  assert.equal(store.load().musicEnabled, false);
  store.setMusicEnabled(true);
  store.completeTutorial();
  assert.equal(createProgressStore(storage).load().musicEnabled, true);
  assert.equal(createProgressStore(storage).load().tutorialSeen, true);
  store.replayTutorial();
  assert.equal(createProgressStore(storage).load().tutorialSeen, false);
  storage.setItem('sanguo-yitianxia-save-v1', JSON.stringify({ factionId: 'shu', achievements: [], soundEnabled: false }));
  const old = store.load();
  assert.equal(old.soundEnabled, false);
  assert.equal(old.musicEnabled, false);
  assert.equal(old.tutorialSeen, false);
});

test('settings persist and reset clears all game progress', () => {
  const storage = memoryStorage();
  const store = createProgressStore(storage);
  store.chooseFaction('wei');
  store.setSoundEnabled(false);
  assert.equal(createProgressStore(storage).load().soundEnabled, false);
  store.reset();
  assert.equal(createProgressStore(storage).load().factionId, null);
  assert.equal(createProgressStore(storage).load().soundEnabled, true);
});
