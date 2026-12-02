// Merges out/record-N.json and out/replay-N.json into the tables of the report (markdown on stdout).
//   node tools/rust-probe/table.mjs out 100 500
import fs from 'node:fs';

const dir = process.argv[2] ?? 'out';
const sizes = process.argv.slice(3);
const read = (name) => { try { return JSON.parse(fs.readFileSync(`${dir}/${name}`, 'utf8')); } catch { return null; } };
const f1 = (x) => (Number.isFinite(x) ? x.toFixed(1) : '-');
const lines = [];
for (const n of sizes) {
  const rec = read(`record-${n}.json`); const rep = read(`replay-${n}.json`);
  if (!rec || !rep) { lines.push(`### N=${n}: no data`); continue; }
  const T = rec.tsTimersMs; const hours = rec.windowGameHours;
  const pairNs = rec.timerPairNs ?? 0;
  const corr = (ms, count) => Math.max(0, ms - (count * pairNs) / 1e6); // subtract the timers' own cost
  const ts = {
    prune: corr(T.prune, T.pruneN), flightById: corr(T.flightById, T.flightByIdN), spyMission: corr(T.spyMission, T.spyMissionN),
    liveReconcilable: corr(T.liveReconcilable, T.liveReconcilableN), dispatch: corr(T.dispatch, T.dispatchN),
  };
  const tsSub = Object.values(ts).reduce((a, b) => a + b, 0);
  const world = rec.worldWallMsWithoutRecorder;
  lines.push(`### ${n} ботов, день ${rec.centerDay}, окно ${hours} игровых часов, ${rec.frames} вызовов чистки, до ${rec.maxFlights} полётов`);
  lines.push('');
  lines.push('| | мс за окно | мс на игровой час |');
  lines.push('|---|---|---|');
  lines.push(`| TS: чистка истории (pruneCampaignHistory) | ${f1(ts.prune)} | ${f1(ts.prune / hours)} |`);
  lines.push(`| TS: поиск полёта по id (flightById, ${T.flightByIdN} вызовов) | ${f1(ts.flightById)} | ${f1(ts.flightById / hours)} |`);
  lines.push(`| TS: шпионская миссия по полёту (${T.spyMissionN} вызовов) | ${f1(ts.spyMission)} | ${f1(ts.spyMission / hours)} |`);
  lines.push(`| TS: список живых полётов | ${f1(ts.liveReconcilable)} | ${f1(ts.liveReconcilable / hours)} |`);
  lines.push(`| TS: отправка полёта (dispatchFlight, ${T.dispatchN} вызовов) | ${f1(ts.dispatch)} | ${f1(ts.dispatch / hours)} |`);
  lines.push(`| **TS: итого подсистема** | **${f1(tsSub)}** | **${f1(tsSub / hours)}** |`);
  for (const b of rep.bench) {
    lines.push(`| Rust ${b.mode === 'naive' ? 'в лоб (как TS)' : 'с индексами'}, ${b.threads} ${b.threads === 1 ? 'поток' : 'потока(ов)'}: всё вместе | ${f1(b.totalMs + b.lookupMs)} | ${f1(b.msPerGameHour)} |`);
  }
  lines.push('');
  lines.push('Из них у Rust: граница JS↔Rust (разбор дельты, вызовы) и работа внутри:');
  lines.push('');
  lines.push('| конфигурация | всего мс | внутри Rust мс | граница мс | 1-id поиски мс |');
  lines.push('|---|---|---|---|---|');
  for (const b of rep.bench) {
    const inner = b.rustInnerMs.apply + b.rustInnerMs.prune + b.rustInnerMs.due;
    lines.push(`| ${b.mode} x${b.threads} | ${f1(b.totalMs)} | ${f1(inner)} (разбор+применение ${f1(b.rustInnerMs.apply)}, чистка ${f1(b.rustInnerMs.prune)}, due ${f1(b.rustInnerMs.due)}) | ${f1(b.boundaryMs)} | ${f1(b.lookupMs)} |`);
  }
  lines.push('');
  lines.push(`Сборка дельт на стороне TS (проекция + JSON.stringify), верхняя оценка: ${rec.deltaBuildMs} мс; байт дельт: ${rec.deltaBytes}.`);
  lines.push('');
  const best = rep.bench.filter((b) => b.mode === 'incremental').sort((a, b) => a.totalMs - b.totalMs)[0];
  if (best && world) {
    const rustCost = best.totalMs + best.lookupMs + rec.deltaBuildMs; // boundary on the TS side included
    const hoursWall = world / 3_600_000 * 1000; // placeholder removed below
    void hoursWall;
    const xNow = (hours * 3600) / (world / 1000);
    const xNew = (hours * 3600) / ((world - tsSub + rustCost) / 1000);
    lines.push(`Весь мир за окно: ${f1(world / 1000)} с (без записи), доля подсистемы ${f1((100 * tsSub) / world)} %. Скорость мира сейчас ×${f1(xNow)}, если подсистема стоит как Rust (с индексами, ${best.threads} потоков, с границей и сборкой дельт): ×${f1(xNew)}.`);
    lines.push('');
  }
  lines.push(`Тест на совпадение: ${rep.checks.map((c) => `${c.mode}: ${c.mismatchFrames === 0 ? `✅ ${c.frames} вызовов совпали` : `❌ расхождений ${c.mismatchFrames}`}`).join('; ')}`);
  lines.push('');
}
console.log(lines.join('\n'));
