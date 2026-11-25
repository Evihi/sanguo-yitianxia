import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import art from '../src/data/art.json' with { type: 'json' };
import audio from '../src/data/audio.json' with { type: 'json' };
import heroes from '../src/data/combatHeroes.json' with { type: 'json' };

const publicFile = (path: string) => fileURLToPath(new URL(`../public${path}`, import.meta.url));
test('all twelve heroes have independent nonempty portrait files and scenes have backgrounds', () => {
  const paths = heroes.map((hero) => art.portraits[hero.id as keyof typeof art.portraits]);
  assert.equal(paths.length, 12);
  assert.equal(new Set(paths).size, 12);
  for (const path of [...paths, ...Object.values(art.enemies), ...Object.values(art.backgrounds)]) {
    assert.ok(path && existsSync(publicFile(path)), path);
    assert.ok(statSync(publicFile(path)).size > (path.endsWith('.svg') ? 1000 : 10000), path);
  }
});

test('music and each sound effect exist as standalone WAV files', () => {
  for (const path of new Set([audio.music, ...Object.values(audio.effects)])) {
    const file = publicFile(path);
    assert.ok(existsSync(file), path);
    assert.equal(readFileSync(file).toString('ascii', 0, 4), 'RIFF');
  }
});
