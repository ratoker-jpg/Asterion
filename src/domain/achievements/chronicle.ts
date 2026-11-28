import type { EarnedAchievementRecord } from './development.ts';

/**
 * One purchase. `id` is the merge key between two game windows; files written
 * before it existed get a stable id from `lookId` + `at` while parsing.
 */
export type AchievementPurchaseRecord = Readonly<{
  id: string;
  lookId: string;
  price: number;
  at: number;
}>;

/** The player's result of one finished round, keyed by campaign + round. */
export type AchievementRoundRecord = Readonly<{
  campaignId: string;
  roundId: string;
  at: number;
  factionId?: string;
  rank?: number;
  planets?: number;
  won?: boolean;
}>;

/** The local chronicle shape approved by the achievement concept, version 1. */
export type AchievementChronicle = Readonly<{
  version: 1;
  earned: readonly EarnedAchievementRecord[];
  purchases: readonly AchievementPurchaseRecord[];
  counters: Readonly<Record<string, number>>;
  rounds: readonly AchievementRoundRecord[];
  /** Bot owner id to achievement ids carried between campaigns of a series (optional; logic comes later). */
  npcCarry?: Readonly<Record<string, readonly string[]>>;
  [key: string]: unknown;
}>;

export type AchievementChronicleParse =
  | Readonly<{ ok: true; chronicle: AchievementChronicle }>
  | Readonly<{ ok: false; reason: 'invalid' | 'newer' }>;

export function createAchievementChronicle(): AchievementChronicle {
  return { version: 1, earned: [], purchases: [], counters: {}, rounds: [] };
}

function isObjectRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isEarnedRecord(value: unknown): value is EarnedAchievementRecord {
  if (!isObjectRecord(value) || typeof value.id !== 'string' || value.id.length === 0 || !Number.isFinite(value.at)) return false;
  return (value.campaignId === undefined || typeof value.campaignId === 'string')
    && (value.roundId === undefined || typeof value.roundId === 'string');
}

export function legacyPurchaseId(lookId: string, at: number): string {
  return `${lookId}@${at}`;
}

function isPurchaseShape(value: unknown): value is Record<string, unknown> & Pick<AchievementPurchaseRecord, 'lookId' | 'price' | 'at'> {
  return isObjectRecord(value)
    && (value.id === undefined || (typeof value.id === 'string' && value.id.length > 0))
    && typeof value.lookId === 'string'
    && value.lookId.length > 0
    && typeof value.price === 'number'
    && Number.isFinite(value.price)
    && value.price >= 0
    && typeof value.at === 'number'
    && Number.isFinite(value.at);
}

function isRoundRecord(value: unknown): value is AchievementRoundRecord {
  return isObjectRecord(value)
    && typeof value.campaignId === 'string' && value.campaignId.length > 0
    && typeof value.roundId === 'string' && value.roundId.length > 0
    && typeof value.at === 'number' && Number.isFinite(value.at)
    && (value.factionId === undefined || typeof value.factionId === 'string')
    && (value.rank === undefined || Number.isSafeInteger(value.rank))
    && (value.planets === undefined || Number.isSafeInteger(value.planets))
    && (value.won === undefined || typeof value.won === 'boolean');
}

function isCarryRecord(value: unknown): boolean {
  return value === undefined || (isObjectRecord(value)
    && Object.values(value).every((ids) => Array.isArray(ids) && ids.every((id) => typeof id === 'string' && id.length > 0)));
}

function isCounterRecord(value: unknown): value is Record<string, number> {
  return isObjectRecord(value)
    && Object.values(value).every((count) => Number.isSafeInteger(count) && Number(count) >= 0);
}

export function parseAchievementChronicle(text: string): AchievementChronicleParse {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { ok: false, reason: 'invalid' };
  }
  if (!isObjectRecord(parsed) || typeof parsed.version !== 'number') return { ok: false, reason: 'invalid' };
  if (parsed.version > 1) return { ok: false, reason: 'newer' };
  if (parsed.version !== 1
    || !Array.isArray(parsed.earned)
    || !parsed.earned.every(isEarnedRecord)
    || !Array.isArray(parsed.purchases)
    || !parsed.purchases.every(isPurchaseShape)
    || !isCounterRecord(parsed.counters)
    || !Array.isArray(parsed.rounds)
    || !parsed.rounds.every(isRoundRecord)
    || !isCarryRecord(parsed.npcCarry)) return { ok: false, reason: 'invalid' };
  const purchases = (parsed.purchases as Array<Record<string, unknown> & Pick<AchievementPurchaseRecord, 'lookId' | 'at'>>)
    .map((entry): AchievementPurchaseRecord => ({
      ...entry,
      id: typeof entry.id === 'string' ? entry.id : legacyPurchaseId(entry.lookId, entry.at),
    } as AchievementPurchaseRecord));
  return { ok: true, chronicle: { ...parsed, purchases } as unknown as AchievementChronicle };
}

export function roundKey(round: Pick<AchievementRoundRecord, 'campaignId' | 'roundId'>): string {
  return `${round.campaignId}|${round.roundId}`;
}

/**
 * Merges two views of the permanent chronicle without losing anything either
 * side knows: awards by achievement id, purchases by purchase id, counters by
 * maximum, rounds by campaign + round. The first side wins a key clash, so the
 * result never depends on write order for what was already recorded.
 */
export function mergeAchievementChronicles(
  current: AchievementChronicle,
  incoming: AchievementChronicle,
): AchievementChronicle {
  const earned = new Map(current.earned.map((record) => [record.id, record]));
  for (const record of incoming.earned) if (!earned.has(record.id)) earned.set(record.id, record);
  const purchases = new Map(current.purchases.map((record) => [record.id, record]));
  for (const record of incoming.purchases) if (!purchases.has(record.id)) purchases.set(record.id, record);
  const counters: Record<string, number> = { ...current.counters };
  for (const [key, count] of Object.entries(incoming.counters)) counters[key] = Math.max(counters[key] ?? 0, count);
  const rounds = new Map(current.rounds.map((record) => [roundKey(record), record]));
  for (const record of incoming.rounds) if (!rounds.has(roundKey(record))) rounds.set(roundKey(record), record);
  const carry: Record<string, string[]> = {};
  for (const side of [current.npcCarry, incoming.npcCarry]) {
    for (const [owner, ids] of Object.entries(side ?? {})) carry[owner] = [...new Set([...(carry[owner] ?? []), ...ids])];
  }
  return {
    ...incoming,
    ...current,
    ...(Object.keys(carry).length > 0 ? { npcCarry: carry } : {}),
    version: 1,
    earned: [...earned.values()],
    purchases: [...purchases.values()],
    counters,
    rounds: [...rounds.values()],
  };
}

/** Points ever spent; a purchase is recorded at its price of the moment. */
export function achievementSpent(chronicle: Pick<AchievementChronicle, 'purchases'>): number {
  return chronicle.purchases.reduce((sum, purchase) => sum + purchase.price, 0);
}

/**
 * Points available to spend. `earnedTotal` comes from the achievement catalogue
 * (`earnedDevelopmentAchievementPoints`); awards are never removed, so it only grows.
 */
export function achievementBalance(chronicle: Pick<AchievementChronicle, 'purchases'>, earnedTotal: number): number {
  return earnedTotal - achievementSpent(chronicle);
}

export function canAffordAchievementPurchase(
  chronicle: Pick<AchievementChronicle, 'purchases'>,
  earnedTotal: number,
  price: number,
): boolean {
  return Number.isFinite(price) && price >= 0 && achievementBalance(chronicle, earnedTotal) >= price;
}

export type AchievementPurchaseRequest = Readonly<{ id: string; lookId: string; price: number; at: number }>;

export type AchievementPurchaseResult =
  | Readonly<{ ok: true; chronicle: AchievementChronicle }>
  | Readonly<{ ok: false; reason: 'insufficient' | 'owned' | 'invalid' }>;

/**
 * The single way to buy: one pure step that checks the balance and appends the
 * purchase. The desktop file runs the same step inside its write lock.
 * A look can be bought once; repeating the same purchase id is a no-op success.
 */
export function purchaseAchievementLook(
  chronicle: AchievementChronicle,
  earnedTotal: number,
  request: AchievementPurchaseRequest,
): AchievementPurchaseResult {
  if (!request.id || !request.lookId || !Number.isFinite(request.price) || request.price < 0 || !Number.isFinite(request.at)) {
    return { ok: false, reason: 'invalid' };
  }
  if (chronicle.purchases.some((purchase) => purchase.id === request.id)) return { ok: true, chronicle };
  if (chronicle.purchases.some((purchase) => purchase.lookId === request.lookId)) return { ok: false, reason: 'owned' };
  if (!canAffordAchievementPurchase(chronicle, earnedTotal, request.price)) return { ok: false, reason: 'insufficient' };
  return {
    ok: true,
    chronicle: { ...chronicle, purchases: [...chronicle.purchases, { ...request }] },
  };
}

/** Marker so an imported file is recognised as a chronicle export. */
export const ACHIEVEMENT_EXPORT_KIND = 'asterion-achievement-chronicle';

export function exportAchievementChronicle(chronicle: AchievementChronicle): string {
  return JSON.stringify({ kind: ACHIEVEMENT_EXPORT_KIND, ...chronicle }, null, 2);
}

export type AchievementChronicleImport =
  | Readonly<{ ok: true; chronicle: AchievementChronicle }>
  | Readonly<{ ok: false; reason: 'invalid' | 'newer' }>;

/** Reads an exported file and folds it into the current chronicle; nothing is ever lost. */
export function importAchievementChronicle(text: string, current: AchievementChronicle): AchievementChronicleImport {
  const parsed = parseAchievementChronicle(text);
  if (!parsed.ok) return parsed;
  const { kind: _kind, ...chronicle } = parsed.chronicle;
  return { ok: true, chronicle: mergeAchievementChronicles(current, chronicle as AchievementChronicle) };
}
