// Replays a recorded frame log (tools/rust-probe/record.mjs) through the Rust addon. MEASUREMENT ONLY.
//
//   node tools/rust-probe/replay.mjs --addon=native/rust-probe/asterion_probe.node --log=out/frames-100.jsonl \
//        --summary=out/record-100.json --out=out/replay-100.json [--threads=4] [--skip-bench]
//
// 1. Differential check: incremental AND naive Rust stores, every frame: apply delta, prune, compare the digests of
//    the Rust result with the digests of the real TS result. Any mismatch is reported (first ones in detail).
// 2. Benchmark: 4 configurations (naive/incremental x 1 thread/all threads) replay all frames timing apply+prune+due
//    from JS (the "outer" time, boundary included) and the Rust-internal time; plus boundary micro-benchmarks.
import fs from 'node:fs';
import os from 'node:os';
import { createRequire } from 'node:module';

const option = (name, fallback) => process.argv.find((arg) => arg.startsWith(`--${name}=`))?.slice(name.length + 3) ?? fallback;
const require = createRequire(import.meta.url);
const addon = require(require('node:path').resolve(option('addon', 'native/rust-probe/asterion_probe.node')));
const logPath = option('log');
const summary = JSON.parse(fs.readFileSync(option('summary'), 'utf8'));
const allThreads = Number(option('threads', String(os.cpus().length)));
const skipBench = process.argv.includes('--skip-bench');
const outPath = option('out', 'replay.json');
const say = (...p) => process.stderr.write(`[replay] ${p.join(' ')}\n`);

const lines = fs.readFileSync(logPath, 'utf8').split('\n').filter(Boolean);
const header = JSON.parse(lines[0]).header;
const frames = lines.slice(1).map((line) => {
  const f = JSON.parse(line);
  return { at: f.at, ts: f.ts, dStr: JSON.stringify(f.d), e: f.e, l: f.l };
});
say(`${frames.length} frames, ${(lines.reduce((a, l) => a + l.length, 0) / 1048576).toFixed(1)} MB, player ${header.player}`);

const ns = () => Number(process.hrtime.bigint());
const eq = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);

// ---------------------------------------------------------------- 1. differential check
function check(naive, threads) {
  const probe = new addon.Probe(header.player, threads, naive);
  const mismatches = [];
  let perName = {};
  frames.forEach((frame, index) => {
    probe.apply(frame.dStr);
    probe.prune(frame.at);
    const got = JSON.parse(probe.digests(frame.at));
    for (const [name, want] of Object.entries(frame.e)) {
      if (eq(want, got[name] ?? [])) continue;
      perName[name] = (perName[name] ?? 0) + 1;
      if (mismatches.length < 12) {
        const entry = { frame: index, at: frame.at, collection: name, expected: want, got: got[name] };
        if (frame.l?.[name]) {
          const mine = probe.dump(name, frame.at);
          const wantSet = new Set(frame.l[name]); const mineSet = new Set(mine);
          entry.onlyInTs = frame.l[name].filter((k) => !mineSet.has(k)).slice(0, 10);
          entry.onlyInRust = mine.filter((k) => !wantSet.has(k)).slice(0, 10);
        }
        mismatches.push(entry);
      }
    }
  });
  return { mode: naive ? 'naive' : 'incremental', threads, frames: frames.length, mismatchFrames: Object.values(perName).reduce((a, b) => a + b, 0), perCollection: perName, firstMismatches: mismatches, finalCounts: JSON.parse(probe.counts()) };
}
const checks = [check(false, 1), check(true, 1)];
for (const c of checks) say(`check ${c.mode}: ${c.mismatchFrames === 0 ? 'IDENTICAL on all frames' : `MISMATCH ${JSON.stringify(c.perCollection)}`}`);
const result = { header, recordSummary: summary, frames: frames.length, checks, bench: [], boundary: {} };
if (!skipBench) {
  // ---------------------------------------------------------------- 2. benchmark
  const gameHours = summary.windowGameHours || ((frames.at(-1).at - frames[0].at) * header.speed) / 3_600_000;
  const lookupCount = Math.min(summary.tsTimersMs?.flightByIdN ?? 0, 5_000_000);
  const ids = [];
  const run = (naive, threads) => {
    const probe = new addon.Probe(header.player, threads, naive);
    probe.takeTiming();
    let applyOuter = 0; let pruneOuter = 0; let dueOuter = 0;
    const t0 = ns();
    for (const frame of frames) {
      const a = ns(); probe.apply(frame.dStr);
      const b = ns(); probe.prune(frame.at);
      const c = ns(); probe.dueCount(frame.at);
      const d = ns();
      applyOuter += b - a; pruneOuter += c - b; dueOuter += d - c;
    }
    const total = ns() - t0;
    const [applyIn, pruneIn, dueIn] = probe.takeTiming();
    // single-id lookups, one napi call each: what replacing the TS flightById would cost
    if (ids.length === 0) for (const f of frames.slice(0, 200)) { const m = /"id":"([^"]+)"/.exec(f.dStr); if (m) ids.push(m[1]); }
    const l0 = ns(); let hit = 0;
    for (let i = 0; i < lookupCount; i += 1) hit += probe.lookupMany([ids[i % Math.max(1, ids.length)] ?? 'x']);
    const lookupMs = (ns() - l0) / 1e6;
    return {
      mode: naive ? 'naive' : 'incremental', threads,
      totalMs: +(total / 1e6).toFixed(1), applyOuterMs: +(applyOuter / 1e6).toFixed(1), pruneOuterMs: +(pruneOuter / 1e6).toFixed(1), dueOuterMs: +(dueOuter / 1e6).toFixed(1),
      rustInnerMs: { apply: +(applyIn / 1e6).toFixed(1), prune: +(pruneIn / 1e6).toFixed(1), due: +(dueIn / 1e6).toFixed(1) },
      boundaryMs: +((total - applyIn - pruneIn - dueIn) / 1e6).toFixed(1),
      lookups: lookupCount, lookupMs: +lookupMs.toFixed(1), lookupHits: hit,
      msPerGameHour: +((total / 1e6 + lookupMs) / gameHours).toFixed(2), gameHours: +gameHours.toFixed(3),
    };
  };
  const reps = Number(option('reps', '3'));
  for (const [naive, threads] of [[true, 1], [true, allThreads], [false, 1], [false, allThreads]]) {
    const runs = Array.from({ length: reps }, () => run(naive, threads));
    runs.sort((a, b) => a.totalMs - b.totalMs);
    const best = runs[Math.floor(runs.length / 2)]; // median
    best.allRunsMs = runs.map((r) => r.totalMs);
    result.bench.push(best);
    say(`bench ${best.mode} x${best.threads}: ${best.totalMs} ms (boundary ${best.boundaryMs}), runs ${best.allRunsMs.join('/')}`);
  }
  // ---------------------------------------------------------------- boundary micro-benchmarks
  const b = {};
  let t = ns(); for (let i = 0; i < 2_000_000; i += 1) addon.noop(); b.noopCallNs = +((ns() - t) / 2_000_000).toFixed(0);
  for (const size of [1_000, 100_000, 10_000_000]) {
    const str = `[${'1,'.repeat(Math.max(1, size / 2 - 1))}1]`;
    const reps2 = size >= 10_000_000 ? 20 : 200;
    t = ns(); for (let i = 0; i < reps2; i += 1) addon.echoLen(str); b[`passString${size}BytesUs`] = +((ns() - t) / reps2 / 1e3).toFixed(1);
    t = ns(); for (let i = 0; i < reps2; i += 1) addon.parseLen(str); b[`passAndParseJson${size}BytesUs`] = +((ns() - t) / reps2 / 1e3).toFixed(1);
    t = ns(); for (let i = 0; i < reps2; i += 1) JSON.parse(str); b[`jsJsonParse${size}BytesUs`] = +((ns() - t) / reps2 / 1e3).toFixed(1);
  }
  // returning an id list to JS
  const probe = new addon.Probe(header.player, 1, false);
  for (const frame of frames) probe.apply(frame.dStr);
  const at = frames.at(-1).at;
  t = ns(); let listed = 0; for (let i = 0; i < 1000; i += 1) listed += probe.dueList(at + 3_600_000).length; b.dueListUs = +((ns() - t) / 1000 / 1e3).toFixed(1); b.dueListLen = listed / 1000;
  t = ns(); for (let i = 0; i < 1000; i += 1) probe.dueCount(at + 3_600_000); b.dueCountUs = +((ns() - t) / 1000 / 1e3).toFixed(1);
  b.deltaBytesTotal = frames.reduce((a, f) => a + f.dStr.length, 0);
  b.deltaBytesPerFrame = +(b.deltaBytesTotal / frames.length).toFixed(0);
  b.deltaBuildAndStringifyMsOnTsSide = summary.deltaBuildMs;
  result.boundary = b;
  say('boundary', JSON.stringify(b));
}
result.system = { cpuModel: os.cpus()[0]?.model, logicalCpuCount: os.cpus().length, node: process.version };
fs.writeFileSync(outPath, JSON.stringify(result, null, 2));
const bad = checks.some((c) => c.mismatchFrames > 0);
say(bad ? 'DIFFERENTIAL TEST FAILED' : 'differential test passed');
process.exit(bad ? 2 : 0);
