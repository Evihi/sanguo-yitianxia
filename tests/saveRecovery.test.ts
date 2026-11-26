import test from 'node:test';
import assert from 'node:assert/strict';
import { saveRecoveryMarkup } from '../src/game/saveRecovery.ts';

test('public host offers JSON backup without local old-port scanning', () => {
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: () => null } });
  Object.defineProperty(globalThis, 'location', { configurable: true, value: { hostname: 'example.vercel.app' } });
  const publicMarkup = saveRecoveryMarkup();
  assert.ok(publicMarkup.includes('data-save-export') && publicMarkup.includes('data-save-import'));
  assert.ok(!publicMarkup.includes('data-recovery-scan'));
  Object.defineProperty(globalThis, 'location', { configurable: true, value: { hostname: '127.0.0.1' } });
  assert.ok(saveRecoveryMarkup().includes('data-recovery-scan'));
});
