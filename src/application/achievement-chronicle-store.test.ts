import assert from 'node:assert/strict';
import test from 'node:test';
import { createAchievementChronicle, type AchievementChronicle } from '../domain/achievements/chronicle.ts';
import {
  importAchievementChronicleText,
  purchaseAchievementLookStored,
  readAchievementChronicle,
  writeAchievementChronicle,
  type AchievementChronicleBridge,
} from './achievement-chronicle-store.ts';

function memoryStorage() {
  const map = new Map<string, string>();
  return {
    map,
    storage: {
      getItem: (key: string) => map.get(key) ?? null,
      setItem: (key: string, value: string) => { map.set(key, value); },
    },
  };
}

const request = { id: 'p1', lookId: 'planet-a', price: 10, at: 1 };

test('test mode buys in memory and never touches the bridge or storage', () => {
  const { map, storage } = memoryStorage();
  let bridgeCalls = 0;
  const bridge: AchievementChronicleBridge = {
    read: () => { bridgeCalls += 1; return { text: null, backup: null }; },
    write: () => { bridgeCalls += 1; },
    purchase: () => { bridgeCalls += 1; return { ok: false, reason: 'error' }; },
  };
  const result = purchaseAchievementLookStored(createAchievementChronicle(), 50, request, { mode: 'test', bridge, storage });
  assert.ok(result.ok);
  assert.equal(bridgeCalls, 0);
  assert.equal(map.size, 0);
});

test('browser storage purchase writes once and a second window sees the spent points', () => {
  const { storage } = memoryStorage();
  const first = purchaseAchievementLookStored(createAchievementChronicle(), 50, request, { bridge: null, storage });
  assert.ok(first.ok);
  // A stale second window still thinks nothing was bought.
  const second = purchaseAchievementLookStored(createAchievementChronicle(), 50, { id: 'p2', lookId: 'planet-b', price: 45, at: 2 }, { bridge: null, storage });
  assert.deepEqual(second, { ok: false, reason: 'insufficient' });
  const stored = readAchievementChronicle(null, storage);
  assert.ok(stored.status === 'ok' && stored.chronicle.purchases.length === 1);
});

test('desktop purchase goes through the locked file call and returns its chronicle', () => {
  const merged: AchievementChronicle = { ...createAchievementChronicle(), purchases: [{ ...request }] };
  const bridge: AchievementChronicleBridge = {
    read: () => ({ text: null, backup: null }),
    write: () => { throw new Error('plain write must not be used'); },
    purchase: () => ({ ok: true, text: JSON.stringify(merged) }),
  };
  const result = purchaseAchievementLookStored(createAchievementChronicle(), 50, request, { bridge });
  assert.ok(result.ok && result.chronicle.purchases.length === 1);
  const refused = purchaseAchievementLookStored(createAchievementChronicle(), 50, request, {
    bridge: { ...bridge, purchase: () => ({ ok: false, reason: 'insufficient' }) },
  });
  assert.deepEqual(refused, { ok: false, reason: 'insufficient' });
});

test('import folds a file into the stored chronicle', () => {
  const { storage } = memoryStorage();
  writeAchievementChronicle({ ...createAchievementChronicle(), counters: { wins: 9 } }, null, storage);
  const text = JSON.stringify({ ...createAchievementChronicle(), earned: [{ id: 'builder', at: 1 }], counters: { wins: 2 } });
  const current = readAchievementChronicle(null, storage);
  assert.ok(current.status === 'ok');
  if (current.status !== 'ok') return;
  const imported = importAchievementChronicleText(text, current.chronicle, null, storage);
  assert.ok(imported.ok);
  const after = readAchievementChronicle(null, storage);
  assert.ok(after.status === 'ok' && after.chronicle.earned.length === 1 && after.chronicle.counters.wins === 9);
  assert.equal(importAchievementChronicleText('oops', current.chronicle, null, storage).ok, false);
});
