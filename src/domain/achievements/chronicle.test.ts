import assert from 'node:assert/strict';
import test from 'node:test';
import {
  achievementBalance,
  achievementSpent,
  canAffordAchievementPurchase,
  createAchievementChronicle,
  exportAchievementChronicle,
  importAchievementChronicle,
  mergeAchievementChronicles,
  parseAchievementChronicle,
  purchaseAchievementLook,
  type AchievementChronicle,
} from './chronicle.ts';
import { IDENTITY_PROFILE_KEYS, migrateIdentityProfile } from './identity-profile.ts';
import { createInitialSaveState, loadSavedState } from '../../application/persistence.ts';

const NOW = Date.UTC(2026, 0, 1);
const KEY = 'asterion.test.save';

function loadFrom(value: unknown) {
  const store = new Map<string, string>([[KEY, JSON.stringify(value)]]);
  const storage = {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, text: string) => { store.set(key, text); },
    removeItem: (key: string) => { store.delete(key); },
  };
  return loadSavedState({ mode: 'production', storage, saveKey: KEY, now: () => NOW }).state as Record<string, unknown>;
}

function chronicle(patch: Partial<AchievementChronicle>): AchievementChronicle {
  return { ...createAchievementChronicle(), ...patch };
}

test('merge keeps awards, purchases, counters and rounds from both windows', () => {
  const a = chronicle({
    earned: [{ id: 'builder', at: 1 }],
    purchases: [{ id: 'p1', lookId: 'planet-a', price: 10, at: 5 }],
    counters: { wins: 3, spy: 9 },
    rounds: [{ campaignId: 'c1', roundId: 'r1', at: 1, rank: 4 }],
  });
  const b = chronicle({
    earned: [{ id: 'builder', at: 99 }, { id: 'scholar', at: 2 }],
    purchases: [{ id: 'p1', lookId: 'planet-a', price: 10, at: 5 }, { id: 'p2', lookId: 'planet-b', price: 20, at: 6 }],
    counters: { wins: 7, aid: 1 },
    rounds: [{ campaignId: 'c1', roundId: 'r1', at: 2, rank: 1 }, { campaignId: 'c1', roundId: 'r2', at: 3 }],
  });
  const merged = mergeAchievementChronicles(a, b);
  assert.deepEqual(merged.earned.map((row) => [row.id, row.at]), [['builder', 1], ['scholar', 2]]);
  assert.deepEqual(merged.purchases.map((row) => row.id), ['p1', 'p2']);
  assert.deepEqual(merged.counters, { wins: 7, spy: 9, aid: 1 });
  assert.deepEqual(merged.rounds.map((row) => [row.roundId, row.rank]), [['r1', 4], ['r2', undefined]]);
  // Merging again in either order never loses a record.
  const reverse = mergeAchievementChronicles(b, a);
  assert.equal(reverse.purchases.length, 2);
  assert.equal(reverse.counters.wins, 7);
  assert.equal(reverse.earned.length, 2);
});

test('rounds are keyed by campaign and round together', () => {
  const merged = mergeAchievementChronicles(
    chronicle({ rounds: [{ campaignId: 'c1', roundId: 'r1', at: 1 }] }),
    chronicle({ rounds: [{ campaignId: 'c2', roundId: 'r1', at: 2 }] }),
  );
  assert.equal(merged.rounds.length, 2);
});

test('earned total never decreases through merges', () => {
  const big = chronicle({ earned: [{ id: 'a', at: 1 }, { id: 'b', at: 2 }, { id: 'c', at: 3 }] });
  const small = chronicle({ earned: [{ id: 'a', at: 1 }] });
  assert.equal(mergeAchievementChronicles(big, small).earned.length, 3);
  assert.equal(mergeAchievementChronicles(small, big).earned.length, 3);
});

test('balance is earned minus spent and affordability follows it', () => {
  const c = chronicle({ purchases: [{ id: 'p1', lookId: 'x', price: 30, at: 1 }, { id: 'p2', lookId: 'y', price: 15, at: 2 }] });
  assert.equal(achievementSpent(c), 45);
  assert.equal(achievementBalance(c, 100), 55);
  assert.equal(canAffordAchievementPurchase(c, 100, 55), true);
  assert.equal(canAffordAchievementPurchase(c, 100, 56), false);
  assert.equal(canAffordAchievementPurchase(c, 100, -1), false);
});

test('purchase checks balance, ownership and repeats of the same id', () => {
  const start = createAchievementChronicle();
  const bought = purchaseAchievementLook(start, 50, { id: 'p1', lookId: 'planet-a', price: 40, at: 1 });
  assert.ok(bought.ok);
  if (!bought.ok) return;
  assert.equal(achievementBalance(bought.chronicle, 50), 10);
  // The earned total is untouched by spending.
  assert.deepEqual(purchaseAchievementLook(bought.chronicle, 50, { id: 'p2', lookId: 'planet-b', price: 11, at: 2 }), { ok: false, reason: 'insufficient' });
  assert.deepEqual(purchaseAchievementLook(bought.chronicle, 500, { id: 'p3', lookId: 'planet-a', price: 1, at: 2 }), { ok: false, reason: 'owned' });
  const again = purchaseAchievementLook(bought.chronicle, 50, { id: 'p1', lookId: 'planet-a', price: 40, at: 1 });
  assert.ok(again.ok && again.chronicle.purchases.length === 1);
  assert.deepEqual(purchaseAchievementLook(start, 50, { id: '', lookId: 'q', price: 1, at: 1 }), { ok: false, reason: 'invalid' });
  assert.deepEqual(purchaseAchievementLook(start, 50, { id: 'p', lookId: 'q', price: Number.NaN, at: 1 }), { ok: false, reason: 'invalid' });
});

test('an old file without purchase ids or round data still loads', () => {
  const parsed = parseAchievementChronicle(JSON.stringify({
    version: 1, earned: [], purchases: [{ lookId: 'old', price: 5, at: 9 }], counters: {}, rounds: [],
  }));
  assert.ok(parsed.ok);
  if (parsed.ok) assert.equal(parsed.chronicle.purchases[0]!.id, 'old@9');
  assert.deepEqual(parseAchievementChronicle(JSON.stringify({ version: 1, earned: [], purchases: [], counters: {}, rounds: [{ x: 1 }] })), { ok: false, reason: 'invalid' });
  assert.deepEqual(parseAchievementChronicle(JSON.stringify({ version: 2 })), { ok: false, reason: 'newer' });
});

test('export then import restores everything and merges into an existing chronicle', () => {
  const source = chronicle({
    earned: [{ id: 'builder', at: 1, campaignId: 'c1' }],
    purchases: [{ id: 'p1', lookId: 'planet-a', price: 10, at: 5 }],
    counters: { wins: 4 },
    rounds: [{ campaignId: 'c1', roundId: 'r1', at: 1, won: true, rank: 1, planets: 7, factionId: 'helion' }],
  });
  const text = exportAchievementChronicle(source);
  const empty = importAchievementChronicle(text, createAchievementChronicle());
  assert.ok(empty.ok);
  if (empty.ok) assert.deepEqual(empty.chronicle, source);
  const existing = chronicle({ earned: [{ id: 'scholar', at: 3 }], counters: { wins: 9 } });
  const merged = importAchievementChronicle(text, existing);
  assert.ok(merged.ok);
  if (merged.ok) {
    assert.equal(merged.chronicle.earned.length, 2);
    assert.equal(merged.chronicle.counters.wins, 9);
    assert.equal(merged.chronicle.purchases.length, 1);
    assert.equal('kind' in merged.chronicle, false);
  }
  assert.deepEqual(importAchievementChronicle('not json', existing), { ok: false, reason: 'invalid' });
  assert.deepEqual(importAchievementChronicle('{"version":3}', existing), { ok: false, reason: 'newer' });
});

test('a save without identity fields loads with defaults and keeps no stray fields', () => {
  const initial = createInitialSaveState('production', NOW);
  for (const key of IDENTITY_PROFILE_KEYS) assert.equal(key in initial, false, key);
  const loaded = loadFrom(initial);
  for (const key of IDENTITY_PROFILE_KEYS) assert.equal(key in loaded, false, key);
});

test('identity fields survive a save round trip and bad values fall back to defaults', () => {
  const fields = {
    equippedLooks: { planet: 'p1' }, title: 'builder', personalCrest: { frame: 'f', mark: 'm', color: 'c' },
    portrait: 'por', profileBack: 'bk', profileFrame: 'fr', showcase: ['a', 'b'],
    commanderLooks: { drake: 'k1' }, flagshipLooks: { titan: 't1' },
    achievementCounters: { wins: 2 }, roundAchievements: [{ id: 'builder', at: 5, campaignId: 'c1' }],
  };
  const loaded = loadFrom({ ...createInitialSaveState('production', NOW), ...fields });
  for (const key of IDENTITY_PROFILE_KEYS) assert.deepEqual(loaded[key], (fields as Record<string, unknown>)[key], key);
  assert.deepEqual(migrateIdentityProfile({
    title: 5, personalCrest: { frame: 'f' }, showcase: 'x', achievementCounters: { a: -1, b: 1.5 },
    roundAchievements: [{ id: 'x' }, { id: 'ok', at: 1 }, { id: 'ok', at: 2 }], equippedLooks: [],
  }), { roundAchievements: [{ id: 'ok', at: 1 }] });
  assert.deepEqual(migrateIdentityProfile(null), {});
  assert.equal(migrateIdentityProfile({ showcase: ['1', '2', '3', '4', '5', '6', '7', '2'] }).showcase!.length, 6);
});

test('bot carry-over merges per owner as a union and rejects malformed data', () => {
  const a = chronicle({ npcCarry: { bot1: ['builder'], bot2: ['scholar'] } });
  const b = chronicle({ npcCarry: { bot1: ['builder', 'bridge'] } });
  const merged = mergeAchievementChronicles(a, b);
  assert.deepEqual(merged.npcCarry, { bot1: ['builder', 'bridge'], bot2: ['scholar'] });
  assert.equal('npcCarry' in mergeAchievementChronicles(chronicle({}), chronicle({})), false);
  assert.deepEqual(parseAchievementChronicle(JSON.stringify({ ...chronicle({}), npcCarry: { bot1: [1] } })), { ok: false, reason: 'invalid' });
});
