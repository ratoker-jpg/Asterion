// Records the real input/output stream of the flights + history subsystem from a TS bench world. MEASUREMENT ONLY.
//
//   node --max-old-space-size=12288 --expose-gc --experimental-strip-types \
//     --experimental-loader ./tools/rust-probe/loader.mjs tools/rust-probe/record.mjs \
//     --npc=100 --day=2 --hours=6 --out=out [--full-lists]
//
// The world is advanced exactly as in tools/bots-speed-bench.mjs. Inside the window [day - hours/2, day + hours/2]
// (game time) every call of pruneCampaignHistory is logged as one frame: its game time, the projection delta
// that brings the Rust store from the previous call's state to this call's input, and digests of the real TS
// result (flights, missions, spy reports, battle reports, report notes, roll ledger, due flights).
// The TS time of the subsystem inside the window is accumulated by the loader's timers.
import fs from 'node:fs';
import os from 'node:os';
import { createInitialSaveState } from '../../src/application/persistence.ts';
import { reconcileRuntime } from '../../src/application/reconcile.ts';
import { getNpcOwnerIds } from '../../src/application/npc-foundation.ts';
import { freezeNpcCatchupTarget, isNpcCatchupPending } from '../../src/application/npc-catchup.ts';
import { applyCampaignRuntimeForCatchup } from '../../src/application/npc-catchup-runner.ts';
import { createNpcState } from '../../src/domain/npc/state.ts';
import { createDefaultNewGameConfig } from '../../src/domain/world/config.ts';
import { CAMPAIGN_SPEED_SCALE } from '../../src/domain/runtime/mode.ts';
import { Tracker, expectedLists, digestsOf } from './projection.mjs';

globalThis.__ASTERION_BENCH_ALWAYS_ONLINE = true;
const option = (name, fallback) => process.argv.find((arg) => arg.startsWith(`--${name}=`))?.slice(name.length + 3) ?? fallback;
const DAY_MS = 86_400_000;
const START_AT = Date.UTC(2026, 0, 1);
const SPEED = CAMPAIGN_SPEED_SCALE.superfast;
if (SPEED !== Number(process.env.ASTERION_BENCH_SPEED ?? 10)) throw new Error(`bench loader did not apply: superfast = ${SPEED}`);

const npcCount = Number(option('npc', '100'));
const centerDay = Number(option('day', '2'));
const hours = Number(option('hours', '6'));
const outDir = option('out', 'out');
const fullLists = process.argv.includes('--full-lists');
const maxMinutes = Number(option('max-minutes', '320'));
const deadline = Date.now() + maxMinutes * 60_000;
const log = (...parts) => process.stderr.write(`[rec N=${npcCount}] ${parts.join(' ')}\n`);
fs.mkdirSync(outDir, { recursive: true });

// --- world (same as the bench) -------------------------------------------------------------------------------
const genStart = performance.now();
const config = createDefaultNewGameConfig({ seed: 'NPCREPLAYQA2026', campaignName: `Rust probe ${npcCount}` });
config.world = { ...config.world, galaxyCount: 10, npcCount, randomPlayerStart: false, npcActivity: 'max', campaignSpeed: 'superfast' };
const base = createInitialSaveState('production', START_AT, config);
const ownerIds = getNpcOwnerIds(base.espionage?.targets, base.profile.playerId);
if (ownerIds.length !== npcCount) throw new Error(`Expected ${npcCount} NPC owners, got ${ownerIds.length}`);
let world = { ...base, npc: createNpcState(ownerIds, 'npc-replay-benchmark-persona-salt-v1', START_AT, 'max') };
applyCampaignRuntimeForCatchup(world, START_AT);
const playerId = world.profile.playerId;
log(`world generated in ${((performance.now() - genStart) / 1000).toFixed(1)} s, player ${playerId}`);

function advanceTo(targetAt) {
  let lastLog = Date.now();
  while (world.npcReplay.processedThroughAt < targetAt) {
    world = freezeNpcCatchupTarget(world, targetAt);
    while (isNpcCatchupPending(world)) {
      if (Date.now() > deadline) return false;
      const before = world.npcReplay.processedThroughAt;
      world = reconcileRuntime(world, { planetId: world.currentPlanetId, now: targetAt, mode: 'production', testTimeScale: 1, replayMaxGroups: 1024 }).state;
      if (isNpcCatchupPending(world) && world.npcReplay.processedThroughAt <= before) throw new Error(`No replay progress at ${before}`);
      if (Date.now() - lastLog > 120_000) { lastLog = Date.now(); log(`at game day ${((world.npcReplay.processedThroughAt - START_AT) * SPEED / DAY_MS).toFixed(2)}`); }
    }
  }
  return true;
}

// --- recording -----------------------------------------------------------------------------------------------
const T = { prune: 0, pruneN: 0, flightById: 0, flightByIdN: 0, spyMission: 0, spyMissionN: 0, liveReconcilable: 0, liveReconcilableN: 0,
  reconcileFlights: 0, reconcileFlightsN: 0, dispatch: 0, dispatchN: 0 };
globalThis.__PROBE_T = T;
const tracker = new Tracker(playerId);
const framesPath = `${outDir}/frames-${npcCount}.jsonl`;
const fd = fs.openSync(framesPath, 'w');
fs.writeSync(fd, `${JSON.stringify({ header: { player: playerId, npc: npcCount, speed: SPEED, centerDay, hours } })}\n`);
let recording = false;
let frames = 0;
let overheadMs = 0;
let firstAt = null;
let lastAt = null;
let tsPruneInWindowMs = 0;
let deltaBuildMs = 0;
let deltaBytes = 0;
let maxFlights = 0;
globalThis.__PROBE = {
  on_pruneCampaignHistory(args, out, dt) {
    if (!recording) return;
    const t0 = performance.now();
    const state = args[0];
    const at = args[1] ?? state.npcReplay?.processedThroughAt;
    const b0 = performance.now();
    const d = tracker.delta(state);
    const dStr = JSON.stringify(d);
    deltaBuildMs += performance.now() - b0;
    deltaBytes += dStr.length;
    const lists = expectedLists(out, at);
    const e = digestsOf(lists);
    const keepLists = fullLists || frames === 0;
    fs.writeSync(fd, `{"at":${at},"ts":${dt},"d":${dStr},"e":${JSON.stringify(e)}${keepLists ? `,"l":${JSON.stringify(lists)}` : ''}}\n`);
    frames += 1;
    firstAt ??= at;
    lastAt = at;
    maxFlights = Math.max(maxFlights, state.flights.records.length);
    tsPruneInWindowMs += dt;
    overheadMs += performance.now() - t0;
  },
};

const realOf = (day) => START_AT + Math.round(day * DAY_MS / SPEED);
const windowStart = START_AT + Math.round(centerDay * DAY_MS / SPEED - (hours / 2) * 3_600_000 / SPEED);
const windowEnd = START_AT + Math.round(centerDay * DAY_MS / SPEED + (hours / 2) * 3_600_000 / SPEED);
void realOf;
const warmStart = performance.now();
let ok = advanceTo(windowStart);
const warmSeconds = (performance.now() - warmStart) / 1000;
log(`reached window start after ${(warmSeconds / 60).toFixed(1)} min wall, ${world.flights.records.length} flights`);
let summary = { npc: npcCount, centerDay, hours, finishedWarmup: ok };
if (ok) {
  const t0 = { ...T };
  const wall0 = performance.now();
  recording = true;
  const startCounts = { flights: world.flights.records.length, combatReports: world.combat.reports.length, spyReports: world.espionage?.reports?.length ?? 0 };
  ok = advanceTo(windowEnd);
  recording = false;
  const wallMs = performance.now() - wall0;
  const d = Object.fromEntries(Object.keys(T).map((k) => [k, +(T[k] - t0[k]).toFixed(2)]));
  summary = {
    ...summary, finishedWindow: ok, frames, firstAt, lastAt,
    windowGameHours: lastAt === null ? 0 : +(((lastAt - firstAt) * SPEED) / 3_600_000).toFixed(3),
    windowWallMs: +wallMs.toFixed(0), recorderOverheadMs: +overheadMs.toFixed(0), worldWallMsWithoutRecorder: +(wallMs - overheadMs).toFixed(0),
    tsTimersMs: d, deltaBuildMs: +deltaBuildMs.toFixed(0), deltaBytes, maxFlights, startCounts,
    endCounts: { flights: world.flights.records.length, combatReports: world.combat.reports.length, spyReports: world.espionage?.reports?.length ?? 0 },
    duplicateKeys: tracker.duplicateKeys, warmupSeconds: +warmSeconds.toFixed(0),
    system: { platform: os.platform(), node: process.version, cpuModel: os.cpus()[0]?.model, logicalCpuCount: os.cpus().length },
  };
}
// cost of one timer pair (performance.now twice + two additions), to subtract from the wrapped functions' totals
{ let acc = 0; const c0 = performance.now(); for (let i = 0; i < 2_000_000; i += 1) { const a = performance.now(); acc += performance.now() - a; } summary.timerPairNs = +(((performance.now() - c0) * 1e6) / 2_000_000).toFixed(0); void acc; }
fs.closeSync(fd);
fs.writeFileSync(`${outDir}/record-${npcCount}.json`, JSON.stringify(summary, null, 2));
log('done', JSON.stringify(summary));
