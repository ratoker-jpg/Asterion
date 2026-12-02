// How fast does the world run with N always-online bots at game speed x10, as it ages? MEASUREMENT ONLY.
//
//   node --max-old-space-size=12288 --expose-gc --experimental-strip-types \
//     --experimental-loader ./tools/bots-speed-bench-loader.mjs tools/bots-speed-bench.mjs \
//     --npc=100 [--days=0.5,1,2,3,5,10,20,30] [--max-minutes=270] [--out=result.json] [--profile=SEGMENT_END_DAY]
//
// What it does (nothing here is a game rule):
//  * builds a fresh 10-galaxy world with N NPC owners at max activity (the loader makes every bot online 24/7
//    and the «Супербыстрая» scale x10 - see bots-speed-bench-loader.mjs);
//  * advances it with reconcileRuntime, the function the game's worker calls every second, in big steps (the
//    catch-up path, like the server and the app after an absence) up to each game-day milestone;
//  * at each milestone it also runs LIVE ticks: 1 real second of the world per call, exactly as the worker tick.
// Game day D (speed x10) = D*24 h of game time = D*2.4 h of real play. Timestamps are real ms; the scale lives
// inside the rules. Rate is reported as game seconds per wall second ("x") and as real-play seconds per wall second.
import fs from 'node:fs';
import os from 'node:os';
import inspector from 'node:inspector';
import { createInitialSaveState } from '../src/application/persistence.ts';
import { reconcileRuntime } from '../src/application/reconcile.ts';
import { getNpcOwnerIds } from '../src/application/npc-foundation.ts';
import { freezeNpcCatchupTarget, isNpcCatchupPending } from '../src/application/npc-catchup.ts';
import { applyCampaignRuntimeForCatchup } from '../src/application/npc-catchup-runner.ts';
import { createNpcState } from '../src/domain/npc/state.ts';
import { createDefaultNewGameConfig } from '../src/domain/world/config.ts';
import { CAMPAIGN_SPEED_SCALE } from '../src/domain/runtime/mode.ts';

globalThis.__ASTERION_BENCH_ALWAYS_ONLINE = true;
const option = (name, fallback) => process.argv.find((arg) => arg.startsWith(`--${name}=`))?.slice(name.length + 3) ?? fallback;
const DAY_MS = 86_400_000;
const START_AT = Date.UTC(2026, 0, 1);
const SPEED = CAMPAIGN_SPEED_SCALE.superfast;
if (SPEED !== Number(process.env.ASTERION_BENCH_SPEED ?? 10)) throw new Error(`bench loader did not apply: superfast = ${SPEED}`);

const npcCount = Number(option('npc', '100'));
const gameDays = option('days', '0.5,1,2,3,5,10,20,30').split(',').map(Number);
const maxMinutes = Number(option('max-minutes', '270'));
const out = option('out', `bots-speed-${npcCount}.json`);
const profileDay = option('profile') ? Number(option('profile')) : null;
const liveTicks = Number(option('live-ticks', '30'));
const deadline = Date.now() + maxMinutes * 60_000;
const log = (...parts) => process.stderr.write(`[N=${npcCount}] ${parts.join(' ')}\n`);

// --- world ---------------------------------------------------------------------------------------------------
const genStart = performance.now();
const config = createDefaultNewGameConfig({ seed: 'NPCREPLAYQA2026', campaignName: `Bots speed bench ${npcCount}` });
config.world = { ...config.world, galaxyCount: 10, npcCount, randomPlayerStart: false, npcActivity: 'max', campaignSpeed: 'superfast' };
const base = createInitialSaveState('production', START_AT, config);
const ownerIds = getNpcOwnerIds(base.espionage?.targets, base.profile.playerId);
if (ownerIds.length !== npcCount) throw new Error(`Expected ${npcCount} NPC owners, got ${ownerIds.length}`);
let world = { ...base, npc: createNpcState(ownerIds, 'npc-replay-benchmark-persona-salt-v1', START_AT, 'max') };
applyCampaignRuntimeForCatchup(world, START_AT);
const genSeconds = (performance.now() - genStart) / 1000;
log(`world generated in ${genSeconds.toFixed(1)} s, ${ownerIds.length} owners, speed x${SPEED}`);

// --- helpers -------------------------------------------------------------------------------------------------
let clock = START_AT; // real ms the world has been advanced to
const mb = (bytes) => Math.round(bytes / 1048576);
const pick = (values, p) => { const s = [...values].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };

/** Catch-up to `targetAt` like App/server: frozen target, reconcileRuntime chunks until the replay is done. Returns false when the deadline hit. */
function advanceTo(targetAt) {
  let lastLog = Date.now();
  // The cursor (npcReplay.processedThroughAt) is the truth about how far the world has really been simulated.
  while (world.npcReplay.processedThroughAt < targetAt) {
    world = freezeNpcCatchupTarget(world, targetAt);
    while (isNpcCatchupPending(world)) {
      if (Date.now() > deadline) { clock = world.npcReplay.processedThroughAt; return false; }
      const before = world.npcReplay.processedThroughAt;
      world = reconcileRuntime(world, { planetId: world.currentPlanetId, now: targetAt, mode: 'production', testTimeScale: 1, replayMaxGroups: 1024 }).state;
      if (isNpcCatchupPending(world) && world.npcReplay.processedThroughAt <= before) throw new Error(`No replay progress at ${before}`);
      if (Date.now() - lastLog > 60_000) { lastLog = Date.now(); log(`at real +${((world.npcReplay.processedThroughAt - START_AT) / 3_600_000).toFixed(2)} h`); }
    }
  }
  clock = world.npcReplay.processedThroughAt;
  return true;
}

function startProfile() {
  const session = new inspector.Session();
  session.connect();
  session.post('Profiler.enable');
  session.post('Profiler.setSamplingInterval', { interval: 1000 });
  session.post('Profiler.start');
  return session;
}
function stopProfile(session) {
  let profile;
  session.post('Profiler.stop', (error, result) => { if (!error) profile = result.profile; });
  session.disconnect();
  if (!profile) return null;
  const byId = new Map(profile.nodes.map((node) => [node.id, node]));
  const self = new Map();
  const deltas = profile.timeDeltas;
  profile.samples.forEach((id, index) => self.set(id, (self.get(id) ?? 0) + (deltas[index] ?? 0)));
  const fn = new Map(); const file = new Map(); let total = 0;
  for (const [id, micros] of self) {
    const { callFrame } = byId.get(id);
    total += micros;
    const url = callFrame.url.replace(/^.*\/(src|tools)\//, '$1/') || '(native)';
    const key = `${callFrame.functionName || '(anonymous)'} ${url}:${callFrame.lineNumber + 1}`;
    fn.set(key, (fn.get(key) ?? 0) + micros);
    file.set(url, (file.get(url) ?? 0) + micros);
  }
  const top = (map, n) => [...map].sort((a, b) => b[1] - a[1]).slice(0, n).map(([name, micros]) => ({ name, percent: +(100 * micros / total).toFixed(1) }));
  return { totalMs: Math.round(total / 1000), functions: top(fn, 25), files: top(file, 15) };
}

// --- run -----------------------------------------------------------------------------------------------------
const result = {
  benchmark: 'bots-speed', npc: npcCount, speed: SPEED, activity: 'max (loader: online 24/7)', galaxies: 10,
  system: { platform: os.platform(), node: process.version, cpuModel: os.cpus()[0]?.model, logicalCpuCount: os.cpus().length, totalMemGb: +(os.totalmem() / 2 ** 30).toFixed(1) },
  genSeconds: +genSeconds.toFixed(1), milestones: [], stopped: null,
};
const save = () => fs.writeFileSync(out, JSON.stringify(result, null, 2));
let prevDay = 0;
for (const day of gameDays) {
  const realMs = day * DAY_MS / SPEED; // real play time that equals `day` game days
  const targetAt = START_AT + Math.round(realMs);
  const segmentStart = world.npcReplay.processedThroughAt;
  const profiling = profileDay === day ? startProfile() : null;
  const t0 = performance.now();
  const finished = advanceTo(targetAt);
  const wallMs = performance.now() - t0;
  const profile = profiling ? stopProfile(profiling) : null;
  const doneRealMs = clock - segmentStart;
  const rateReal = doneRealMs / wallMs; // real-play seconds per wall second
  const row = { gameDay: day, realPlayHours: +(realMs / 3_600_000).toFixed(2), finished, segmentGameDays: +(day - prevDay).toFixed(2),
    segmentWallSeconds: +(wallMs / 1000).toFixed(1), segmentRealPlayMinutes: +(doneRealMs / 60_000).toFixed(1),
    rateGameX: +(rateReal * SPEED).toFixed(1), rateRealX: +rateReal.toFixed(2), profiled: Boolean(profiling) };
  if (finished) {
    // live ticks: one real second of world per reconcileRuntime call, like the worker. They run on a CLONE so the
    // main run's replay cursor is never disturbed (a tick leaves a pending catch-up target behind).
    const ticks = [];
    let probe = structuredClone(world);
    let probeClock = clock;
    for (let i = 0; i < liveTicks; i += 1) {
      const a = performance.now();
      probe = reconcileRuntime(probe, { planetId: probe.currentPlanetId, now: probeClock + 1000, mode: 'production', testTimeScale: 1 }).state;
      ticks.push(performance.now() - a);
      probeClock += 1000;
    }
    probe = null;
    Object.assign(row, { liveTickMsMedian: +pick(ticks, 0.5).toFixed(1), liveTickMsP95: +pick(ticks, 0.95).toFixed(1), liveTickMsMax: +Math.max(...ticks).toFixed(1) });
    globalThis.gc?.();
    const mem = process.memoryUsage();
    const s0 = performance.now();
    let saveMb = null;
    try { saveMb = +(JSON.stringify(world).length / 1048576).toFixed(1); } catch (error) { row.saveError = String(error.message ?? error); }
    Object.assign(row, { heapMb: mb(mem.heapUsed), rssMb: mb(mem.rss), saveMb, saveStringifySeconds: +((performance.now() - s0) / 1000).toFixed(2) });
    row.flights = world.flights?.records?.length; row.combatReports = world.combat?.reports?.length;
    row.cumulativeWallMinutes = +((performance.now() - genStart) / 60000).toFixed(1);
  }
  if (profile) row.profile = profile;
  result.milestones.push(row);
  save();
  log(`day ${day}: ${JSON.stringify({ ...row, profile: undefined })}`);
  prevDay = day;
  if (!finished) { result.stopped = `time cap ${maxMinutes} min reached inside game day ${day}`; break; }
  if (row.rateGameX < SPEED) { result.stopped = `slower than x${SPEED} in the segment ending at game day ${day}`; if (day >= 1) break; }
}
save();
log('done', result.stopped ?? 'all milestones');
