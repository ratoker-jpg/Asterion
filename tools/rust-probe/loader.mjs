// Measurement-only module loader for the Rust probe. On top of tools/bots-speed-bench-loader.mjs (x10 speed,
// bots online 24/7) it wraps, in memory, the flight + history functions the probe replaces:
//   history-retention.ts  pruneCampaignHistory      -> timed, and handed (state, at, result) to globalThis.__PROBE
//   application/flights.ts flightById, spyMissionForFlight, liveReconcilableFlights, reconcileFlights -> timed
//   domain/flights/runtime.ts dispatchFlight        -> timed
// The shipped sources stay untouched. Timers accumulate in globalThis.__PROBE_T.
import { load as benchLoad } from '../bots-speed-bench-loader.mjs';

function wrap(source, signature, name, timerKey, { hook = false } = {}) {
  const exported = signature.startsWith('export ');
  const parts = signature.replace(/^export /, '');
  if (source.split(signature).length !== 2) throw new Error(`rust-probe loader: ${name} signature not found exactly once`);
  const renamed = source.replace(signature, `${exported ? '' : ''}${parts.replace(`function ${name}`, `function __probeOrig_${name}`)}`);
  const body = hook
    ? `
${exported ? 'export ' : ''}function ${name}(...args: any[]): any {
  const T = (globalThis as any).__PROBE_T;
  if (!T) return (__probeOrig_${name} as any)(...args);
  const t0 = performance.now();
  const out = (__probeOrig_${name} as any)(...args);
  const dt = performance.now() - t0;
  T.${timerKey} += dt; T.${timerKey}N += 1;
  (globalThis as any).__PROBE?.on_${name}?.(args, out, dt);
  return out;
}
`
    : `
${exported ? 'export ' : ''}function ${name}(...args: any[]): any {
  const T = (globalThis as any).__PROBE_T;
  if (!T) return (__probeOrig_${name} as any)(...args);
  const t0 = performance.now();
  const out = (__probeOrig_${name} as any)(...args);
  T.${timerKey} += performance.now() - t0; T.${timerKey}N += 1;
  return out;
}
`;
  return renamed + body;
}

export async function load(url, context, nextLoad) {
  const path = new URL(url).pathname;
  const hit = ['/src/application/history-retention.ts', '/src/application/flights.ts', '/src/domain/flights/runtime.ts'].find((p) => path.endsWith(p));
  if (!hit) return benchLoad(url, context, nextLoad);
  const result = await nextLoad(url, context);
  let source = String(result.source);
  if (hit.endsWith('history-retention.ts')) {
    source = wrap(source, 'export function pruneCampaignHistory(', 'pruneCampaignHistory', 'prune', { hook: true });
  } else if (hit.endsWith('/application/flights.ts')) {
    source = wrap(source, 'function flightById(', 'flightById', 'flightById');
    source = wrap(source, 'function spyMissionForFlight(', 'spyMissionForFlight', 'spyMission');
    source = wrap(source, 'function liveReconcilableFlights(', 'liveReconcilableFlights', 'liveReconcilable');
    source = wrap(source, 'export function reconcileFlights(', 'reconcileFlights', 'reconcileFlights');
  } else {
    source = wrap(source, 'export function dispatchFlight(', 'dispatchFlight', 'dispatch');
  }
  return { ...result, source, shortCircuit: true };
}
