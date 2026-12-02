// Measurement-only module loader for tools/bots-speed-bench.mjs. The shipped sources stay untouched; this
// loader rewrites two modules in memory while they are loaded by the bench process:
//   1. domain/runtime/mode.ts   - the «Супербыстрая» scale 5 becomes ASTERION_BENCH_SPEED (default 10),
//                                  so every rule that reads CAMPAIGN_SPEED_SCALE sees x10.
//   2. domain/npc/calendar.ts   - with globalThis.__ASTERION_BENCH_ALWAYS_ONLINE every NPC owner is online
//                                  24/7: back-to-back 179-minute sessions with a one-minute gap (the replay
//                                  needs a session to end before the next begins), phase-shifted per owner.
// Wrapped in the same asset loader the other lab tools use.
import { load as assetLoad } from '../src/domain/combat/test-asset-loader.mjs';

const ALWAYS_ONLINE = `
export function getNpcSessionEvents(profile, fromAt, toAt, activity) {
  if (!globalThis.__ASTERION_BENCH_ALWAYS_ONLINE) return __benchOriginalGetNpcSessionEvents(profile, fromAt, toAt, activity ?? profile.activity);
  if (!(toAt > fromAt)) return [];
  const length = 179 * 60000;
  const period = 180 * 60000;
  let hash = 7;
  for (const ch of String(profile.ownerId)) hash = (hash * 31 + ch.charCodeAt(0)) % 1000003;
  const phase = (hash * 7919) % period;
  const events = [];
  for (let k = Math.floor((fromAt - phase - length) / period) - 1; k * period + phase <= toAt; k += 1) {
    const startAt = k * period + phase;
    const endAt = startAt + length;
    const sessionId = 'npc-session:v1:' + JSON.stringify([profile.privateSeed, profile.ownerId, k, 0]);
    const eid = (boundary) => 'npc-session-event:v1:' + JSON.stringify([profile.privateSeed, profile.ownerId, k, 0, boundary]);
    if (startAt >= fromAt && startAt < toAt) events.push(Object.freeze({ at: startAt, priority: 'npc-session-boundary', eventId: eid('start'), ownerId: profile.ownerId, sessionId, boundary: 'session-start' }));
    if (endAt >= fromAt && endAt < toAt) events.push(Object.freeze({ at: endAt, priority: 'npc-session-boundary', eventId: eid('end'), ownerId: profile.ownerId, sessionId, boundary: 'session-end' }));
  }
  return events.sort((a, b) => a.at - b.at || (a.eventId < b.eventId ? -1 : a.eventId > b.eventId ? 1 : 0));
}
`;

export async function load(url, context, nextLoad) {
  const path = new URL(url).pathname;
  if (path.endsWith('/src/domain/runtime/mode.ts') || path.endsWith('/src/domain/npc/calendar.ts')) {
    const result = await nextLoad(url, context);
    let source = String(result.source);
    if (path.endsWith('/mode.ts')) {
      if (!source.includes('superfast: 5,')) throw new Error('bench loader: superfast scale not found');
      source = source.replace('superfast: 5,', `superfast: ${Number(process.env.ASTERION_BENCH_SPEED ?? 10)},`);
    } else {
      const marker = 'export function getNpcSessionEvents(';
      if (source.split(marker).length !== 2) throw new Error('bench loader: getNpcSessionEvents not found exactly once');
      source = source.replace(marker, 'function __benchOriginalGetNpcSessionEvents(') + ALWAYS_ONLINE;
    }
    return { ...result, source, shortCircuit: true };
  }
  return assetLoad(url, context, nextLoad);
}
