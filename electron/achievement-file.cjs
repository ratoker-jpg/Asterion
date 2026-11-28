// Profile-global achievement chronicle: a small versioned JSON file outside
// campaign saves, with one recoverable backup beside it.
const fs = require('fs');
const path = require('path');

const FILE = 'achievements.v1.json';
const BACKUP = 'achievements.v1.backup.json';

function readText(file) {
  try {
    return fs.readFileSync(file, 'utf8');
  } catch (error) {
    if (error && error.code === 'ENOENT') return null;
    throw error;
  }
}

function isRecord(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function isRound(entry) {
  return isRecord(entry)
    && typeof entry.campaignId === 'string' && entry.campaignId.length > 0
    && typeof entry.roundId === 'string' && entry.roundId.length > 0
    && typeof entry.at === 'number' && Number.isFinite(entry.at)
    && (entry.factionId === undefined || typeof entry.factionId === 'string')
    && (entry.rank === undefined || Number.isSafeInteger(entry.rank))
    && (entry.planets === undefined || Number.isSafeInteger(entry.planets))
    && (entry.won === undefined || typeof entry.won === 'boolean');
}

// Keep the Electron boundary aligned with parseAchievementChronicle() so a
// syntactically valid but malformed v1 file never replaces a good backup.
function parseChronicle(text) {
  let value;
  try { value = JSON.parse(text); } catch { return { ok: false, reason: 'invalid' }; }
  if (!isRecord(value) || typeof value.version !== 'number') return { ok: false, reason: 'invalid' };
  if (value.version > 1) return { ok: false, reason: 'newer' };
  const earned = Array.isArray(value.earned) && value.earned.every((entry) => isRecord(entry)
    && typeof entry.id === 'string' && entry.id.length > 0 && Number.isFinite(entry.at)
    && (entry.campaignId === undefined || typeof entry.campaignId === 'string')
    && (entry.roundId === undefined || typeof entry.roundId === 'string'));
  const purchases = Array.isArray(value.purchases) && value.purchases.every((entry) => isRecord(entry)
    && (entry.id === undefined || (typeof entry.id === 'string' && entry.id.length > 0))
    && typeof entry.lookId === 'string' && entry.lookId.length > 0
    && typeof entry.price === 'number' && Number.isFinite(entry.price) && entry.price >= 0
    && typeof entry.at === 'number' && Number.isFinite(entry.at));
  const counters = isRecord(value.counters)
    && Object.values(value.counters).every((count) => Number.isSafeInteger(count) && count >= 0);
  if (value.version !== 1 || !earned || !purchases || !counters
    || !Array.isArray(value.rounds) || !value.rounds.every(isRound) || !isCarry(value.npcCarry)) {
    return { ok: false, reason: 'invalid' };
  }
  // Files written before purchase ids existed get a stable id (same rule as the renderer).
  value.purchases = value.purchases.map((entry) => ({
    ...entry,
    id: typeof entry.id === 'string' ? entry.id : `${entry.lookId}@${entry.at}`,
  }));
  return { ok: true, chronicle: value };
}

// Same rules as mergeAchievementChronicles() in the renderer: awards by id,
// purchases by purchase id, counters by maximum, rounds by campaign + round.
// `base` wins a key clash.
function mergeChronicles(base, other) {
  const earned = new Map(base.earned.map((record) => [record.id, record]));
  for (const record of other.earned) if (!earned.has(record.id)) earned.set(record.id, record);
  const purchases = new Map(base.purchases.map((record) => [record.id, record]));
  for (const record of other.purchases) if (!purchases.has(record.id)) purchases.set(record.id, record);
  const counters = { ...base.counters };
  for (const [key, count] of Object.entries(other.counters)) counters[key] = Math.max(counters[key] || 0, count);
  const roundKey = (round) => `${round.campaignId}|${round.roundId}`;
  const rounds = new Map(base.rounds.map((record) => [roundKey(record), record]));
  for (const record of other.rounds) if (!rounds.has(roundKey(record))) rounds.set(roundKey(record), record);
  const carry = {};
  for (const side of [base.npcCarry, other.npcCarry]) {
    for (const [owner, ids] of Object.entries(side || {})) carry[owner] = [...new Set([...(carry[owner] || []), ...ids])];
  }
  return {
    ...other,
    ...base,
    ...(Object.keys(carry).length > 0 ? { npcCarry: carry } : {}),
    version: 1,
    earned: [...earned.values()],
    purchases: [...purchases.values()],
    counters,
    rounds: [...rounds.values()],
  };
}

function isCarry(value) {
  return value === undefined || (isRecord(value)
    && Object.values(value).every((ids) => Array.isArray(ids) && ids.every((id) => typeof id === 'string' && id.length > 0)));
}

function writeAtomic(file, text) {
  const temporary = `${file}.tmp`;
  const handle = fs.openSync(temporary, 'w');
  try {
    fs.writeFileSync(handle, text, 'utf8');
    fs.fsyncSync(handle);
  } finally {
    fs.closeSync(handle);
  }
  fs.renameSync(temporary, file);
}

function readAchievementFile(dir) {
  return { text: readText(path.join(dir, FILE)), backup: readText(path.join(dir, BACKUP)) };
}

const BUSY = 'Achievement chronicle is being updated by another game instance.';

function acquireLock(dir) {
  const lock = path.join(dir, 'achievements.v1.lock');
  let lockHandle;
  try {
    lockHandle = fs.openSync(lock, 'wx');
  } catch (error) {
    if (!error || error.code !== 'EEXIST') throw error;
    let stale = false;
    try { stale = Date.now() - fs.statSync(lock).mtimeMs > 30_000; } catch { stale = true; }
    if (!stale) throw new Error(BUSY);
    try { fs.rmSync(lock, { force: true }); } catch { throw new Error(BUSY); }
    try { lockHandle = fs.openSync(lock, 'wx'); } catch { throw new Error(BUSY); }
  }
  try { fs.writeFileSync(lockHandle, `${process.pid}\n${Date.now()}\n`, 'utf8'); } catch (error) {
    try { fs.closeSync(lockHandle); } catch { /* no open handle remains */ }
    try { fs.rmSync(lock, { force: true }); } catch { /* release best effort */ }
    throw error;
  }
  return () => {
    try { fs.closeSync(lockHandle); } catch { /* already closed */ }
    try { fs.rmSync(lock, { force: true }); } catch { /* next write recovers a stale lock */ }
  };
}

/**
 * Locked read-merge-write. `decide(merged)` returns the chronicle to store, or
 * `{ refuse }` to leave the file untouched. A valid current file becomes the
 * backup; a corrupt one is kept aside; a newer one is never replaced.
 */
function updateChronicle(dir, incoming, decide) {
  fs.mkdirSync(dir, { recursive: true });
  const target = path.join(dir, FILE);
  const release = acquireLock(dir);
  try {
    const current = readText(target);
    const parsedCurrent = current === null ? null : parseChronicle(current);
    if (parsedCurrent && parsedCurrent.reason === 'newer') throw new Error('The achievement chronicle belongs to a newer game version.');
    let merged = incoming;
    if (parsedCurrent && parsedCurrent.ok) {
      // Everything permanent is merged at the file boundary so a stale second
      // renderer cannot erase another window's award, purchase, counter or round.
      merged = mergeChronicles(parsedCurrent.chronicle, incoming);
    }
    const decision = decide ? decide(merged) : merged;
    if (decision.refuse) return { refused: decision.refuse, chronicle: merged };
    if (parsedCurrent && parsedCurrent.ok) {
      writeAtomic(path.join(dir, BACKUP), current);
    } else if (current !== null) {
      const damaged = path.join(dir, `achievements.v1.damaged-${Date.now()}.json`);
      fs.renameSync(target, damaged);
    }
    writeAtomic(target, JSON.stringify(decision));
    return { chronicle: decision };
  } finally {
    release();
  }
}

function writeAchievementFile(dir, text) {
  const parsedIncoming = parseChronicle(text);
  if (!parsedIncoming.ok) throw new Error('Invalid achievement chronicle.');
  updateChronicle(dir, parsedIncoming.chronicle, null);
}

/**
 * One purchase inside one locked write: spent points are recomputed from the
 * file itself, so a second window cannot spend the same points again.
 * `earnedTotal` is the catalogue value known to the renderer.
 */
function purchaseInAchievementFile(dir, request, earnedTotal) {
  if (!isRecord(request) || typeof request.id !== 'string' || !request.id
    || typeof request.lookId !== 'string' || !request.lookId
    || typeof request.price !== 'number' || !Number.isFinite(request.price) || request.price < 0
    || typeof request.at !== 'number' || !Number.isFinite(request.at)
    || typeof earnedTotal !== 'number' || !Number.isFinite(earnedTotal)) {
    return { ok: false, reason: 'invalid' };
  }
  const entry = { id: request.id, lookId: request.lookId, price: request.price, at: request.at };
  const empty = { version: 1, earned: [], purchases: [], counters: {}, rounds: [] };
  const result = updateChronicle(dir, empty, (merged) => {
    if (merged.purchases.some((purchase) => purchase.id === entry.id)) return merged;
    if (merged.purchases.some((purchase) => purchase.lookId === entry.lookId)) return { refuse: 'owned' };
    const spent = merged.purchases.reduce((sum, purchase) => sum + purchase.price, 0);
    if (earnedTotal - spent < entry.price) return { refuse: 'insufficient' };
    return { ...merged, purchases: [...merged.purchases, entry] };
  });
  if (result.refused) return { ok: false, reason: result.refused };
  return { ok: true, text: JSON.stringify(result.chronicle) };
}

module.exports = {
  readAchievementFile,
  writeAchievementFile,
  purchaseInAchievementFile,
  mergeChronicles,
  parseChronicle,
};
