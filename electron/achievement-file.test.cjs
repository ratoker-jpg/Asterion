const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const {
  parseChronicle, purchaseInAchievementFile, readAchievementFile, writeAchievementFile,
} = require('./achievement-file.cjs');

function tempDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'asterion-ach-'));
}

function chronicle(patch) {
  return JSON.stringify({ version: 1, earned: [], purchases: [], counters: {}, rounds: [], ...patch });
}

function stored(dir) {
  return JSON.parse(readAchievementFile(dir).text);
}

test('the file boundary merges awards, purchases, counters and rounds from a stale window', () => {
  const dir = tempDir();
  writeAchievementFile(dir, chronicle({
    earned: [{ id: 'builder', at: 1 }],
    purchases: [{ id: 'p1', lookId: 'a', price: 10, at: 1 }],
    counters: { wins: 5 },
    rounds: [{ campaignId: 'c1', roundId: 'r1', at: 1 }],
  }));
  // A second window that never saw any of it writes its own state.
  writeAchievementFile(dir, chronicle({
    earned: [{ id: 'scholar', at: 2 }],
    purchases: [{ id: 'p2', lookId: 'b', price: 5, at: 2 }],
    counters: { wins: 2, aid: 1 },
    rounds: [{ campaignId: 'c1', roundId: 'r2', at: 2 }],
  }));
  const result = stored(dir);
  assert.deepEqual(result.earned.map((row) => row.id).sort(), ['builder', 'scholar']);
  assert.deepEqual(result.purchases.map((row) => row.id).sort(), ['p1', 'p2']);
  assert.deepEqual(result.counters, { wins: 5, aid: 1 });
  assert.deepEqual(result.rounds.map((row) => row.roundId).sort(), ['r1', 'r2']);
});

test('two windows cannot spend the same points twice', () => {
  const dir = tempDir();
  // Both windows believe they own 50 points.
  const first = purchaseInAchievementFile(dir, { id: 'w1', lookId: 'planet-a', price: 40, at: 1 }, 50);
  const second = purchaseInAchievementFile(dir, { id: 'w2', lookId: 'planet-b', price: 40, at: 2 }, 50);
  assert.equal(first.ok, true);
  assert.deepEqual(second, { ok: false, reason: 'insufficient' });
  assert.deepEqual(stored(dir).purchases.map((row) => row.id), ['w1']);
});

test('a purchase refuses a look that is already owned and repeats of the same id are harmless', () => {
  const dir = tempDir();
  assert.equal(purchaseInAchievementFile(dir, { id: 'a', lookId: 'x', price: 5, at: 1 }, 100).ok, true);
  assert.deepEqual(purchaseInAchievementFile(dir, { id: 'b', lookId: 'x', price: 5, at: 2 }, 100), { ok: false, reason: 'owned' });
  assert.equal(purchaseInAchievementFile(dir, { id: 'a', lookId: 'x', price: 5, at: 1 }, 100).ok, true);
  assert.equal(stored(dir).purchases.length, 1);
  assert.deepEqual(purchaseInAchievementFile(dir, { id: '', lookId: 'y', price: 1, at: 1 }, 100), { ok: false, reason: 'invalid' });
  assert.deepEqual(purchaseInAchievementFile(dir, { id: 'c', lookId: 'y', price: -1, at: 1 }, 100), { ok: false, reason: 'invalid' });
});

test('a purchase keeps awards and counters that the file already holds, and keeps a backup', () => {
  const dir = tempDir();
  writeAchievementFile(dir, chronicle({ earned: [{ id: 'builder', at: 1 }], counters: { wins: 3 } }));
  const result = purchaseInAchievementFile(dir, { id: 'p', lookId: 'x', price: 10, at: 2 }, 10);
  assert.equal(result.ok, true);
  const file = stored(dir);
  assert.equal(file.earned.length, 1);
  assert.equal(file.counters.wins, 3);
  assert.ok(readAchievementFile(dir).backup);
  assert.equal(fs.existsSync(path.join(dir, 'achievements.v1.lock')), false);
});

test('files written before purchase ids existed get a stable id and malformed rounds are refused', () => {
  const parsed = parseChronicle(chronicle({ purchases: [{ lookId: 'old', price: 1, at: 7 }] }));
  assert.equal(parsed.ok, true);
  assert.equal(parsed.chronicle.purchases[0].id, 'old@7');
  assert.equal(parseChronicle(chronicle({ rounds: [{ nope: 1 }] })).ok, false);
});

test('bot carry-over is merged per owner at the file boundary', () => {
  const dir = tempDir();
  writeAchievementFile(dir, chronicle({ npcCarry: { bot1: ['builder'] } }));
  writeAchievementFile(dir, chronicle({ npcCarry: { bot1: ['bridge'], bot2: ['scholar'] } }));
  assert.deepEqual(stored(dir).npcCarry, { bot1: ['builder', 'bridge'], bot2: ['scholar'] });
  assert.equal(parseChronicle(chronicle({ npcCarry: { bot1: [3] } })).ok, false);
});
