import test from 'node:test';
import assert from 'node:assert/strict';
import { assetUrl } from '../src/game/assetUrl.ts';

test('configured public assets stay under the active deployment base', () => {
  assert.equal(assetUrl('/art/portraits/liu-bei.jpg', './'), './art/portraits/liu-bei.jpg');
  assert.equal(assetUrl('/audio/swap.wav', '/sanguo-yitianxia/'), '/sanguo-yitianxia/audio/swap.wav');
  assert.equal(assetUrl('/landscape.svg', '/sanguo-yitianxia/'), '/sanguo-yitianxia/landscape.svg');
});

test('the root deployment keeps public assets at the site root', () => {
  assert.equal(assetUrl('/art/enemies/boss.jpg', '/'), '/art/enemies/boss.jpg');
});
