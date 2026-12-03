// Projection of the game state onto what the Rust probe stores, and the expected digests computed from the real TS result.
// Everything here runs only in the recorder; nothing of it is part of the game.
import { isAsterionLocalPlayerId } from '../../src/domain/combat/report.ts';

const ACTIVE = new Set(['outbound', 'returning', 'arrived']);

export function projectFlight(f) {
  return {
    id: f.id, rq: f.requestId, os: f.ownerSide, oid: typeof f.ownerId === 'string' ? f.ownerId : undefined,
    m: f.missionId, ph: f.phase, arr: f.arrivalAt, ret: f.returnAt,
    cmp: typeof f.completedAt === 'number' ? f.completedAt : undefined,
    tk: f.targetKind, doid: f.destinationOwnerId, cs: f.cargoState, g: f.originCoordinate?.galaxy ?? 0,
    rr: f.attackResolution?.reportId || undefined,
  };
}
export const projectMission = (playerId) => (m) => ({ f: m.flightId, st: m.status, op: m.ownerId === playerId });
export const projectSpy = (playerId) => (r) => ({
  id: r.id, o: typeof r.ownerId !== 'string' || !r.ownerId ? 0 : r.ownerId === playerId ? 1 : 2,
  ow: typeof r.ownerId === 'string' ? r.ownerId : undefined, t: r.targetPlanetId, c: r.createdAt,
});
const playerSide = (side, playerId) => (isAsterionLocalPlayerId(playerId) ? isAsterionLocalPlayerId(side) : side === playerId);
export const projectBattle = (playerId) => (r) => {
  const t = Date.parse(r.timestamp);
  return {
    id: r.id, t: Number.isFinite(t) ? t : null, mt: r.missionType, apir: r.attacker.playerId === 'pirates',
    ap: playerSide(r.attacker.playerId, playerId), dp: playerSide(r.defender.playerId, playerId), r: r.rounds.length > 0,
  };
};

/** Diff of one keyed array against the last one seen (identity based, with an append fast path). */
export class KeyedTrack {
  constructor(keyOf, project) { this.keyOf = keyOf; this.project = project; this.prevArr = []; this.prevMap = new Map(); this.dups = 0; }
  diff(arr) {
    if (arr === this.prevArr) return null;
    const prev = this.prevArr;
    const up = []; const rm = [];
    let i = 0;
    const limit = Math.min(prev.length, arr.length);
    while (i < limit && prev[i] === arr[i]) i += 1;
    if (i === prev.length) { // pure append
      for (let j = i; j < arr.length; j += 1) {
        const k = this.keyOf(arr[j]);
        if (this.prevMap.has(k)) this.dups += 1;
        this.prevMap.set(k, arr[j]);
        up.push(this.project(arr[j]));
      }
    } else {
      const next = new Map();
      for (const item of arr) { const k = this.keyOf(item); if (next.has(k)) this.dups += 1; next.set(k, item); }
      for (const k of this.prevMap.keys()) if (!next.has(k)) rm.push(k);
      for (const [k, item] of next) if (this.prevMap.get(k) !== item) up.push(this.project(item));
      this.prevMap = next;
    }
    this.prevArr = arr;
    return up.length || rm.length ? { up, rm } : null;
  }
}

class ListTrack {
  constructor() { this.prev = []; }
  changed(arr) { if (arr === this.prev) return false; this.prev = arr; return true; }
}

function notesOf(state) {
  return [
    { arr: state.espionage?.hunterNotices ?? [], time: (x) => x.createdAt },
    { arr: state.reports.overpopulationReports ?? [], time: (x) => x.episodeEndedAt },
    { arr: state.reports.recyclerArrivalReports ?? [], time: (x) => x.arrivedAtMs },
    { arr: state.reports.gasExtractionArrivalReports ?? [], time: (x) => x.arrivalAt },
    { arr: state.pirate?.reconReports ?? [], time: (x) => x.arrivedAt },
    { arr: state.exploration?.reconReports ?? [], time: (x) => x.resolvedAt },
  ];
}

export class Tracker {
  constructor(playerId) {
    this.playerId = playerId;
    this.flights = new KeyedTrack((f) => f.id, projectFlight);
    this.missions = new KeyedTrack((m) => m.flightId, projectMission(playerId));
    this.spy = new KeyedTrack((r) => r.id, projectSpy(playerId));
    this.battles = new KeyedTrack((r) => r.id, projectBattle(playerId));
    this.notes = [0, 1, 2, 3, 4, 5].map(() => new ListTrack());
    this.savedPrev = null; this.opsPrev = null; this.rollsPrev = null; this.rollMap = new Map();
  }
  get duplicateKeys() { return this.flights.dups + this.missions.dups + this.spy.dups + this.battles.dups; }
  delta(state) {
    const d = {};
    const f = this.flights.diff(state.flights.records); if (f) d.f = f;
    const m = this.missions.diff(state.espionage?.missions ?? []); if (m) d.m = m;
    const s = this.spy.diff(state.espionage?.reports ?? []); if (s) d.s = s;
    const b = this.battles.diff(state.combat.reports); if (b) d.b = b;
    if (state.combat.savedReportIds !== this.savedPrev) { this.savedPrev = state.combat.savedReportIds; d.sv = [...state.combat.savedReportIds]; }
    if (state.operations.items !== this.opsPrev) { this.opsPrev = state.operations.items; d.op = state.operations.items.filter((o) => o.battleReportId).map((o) => o.battleReportId); }
    const lists = notesOf(state);
    let notesChanged = false;
    lists.forEach((l, i) => { if (this.notes[i].changed(l.arr)) notesChanged = true; });
    if (notesChanged) d.n = lists.map((l) => l.arr.map(l.time));
    const rolls = state.pirate?.raidRolls;
    // pirate-raids.ts appends to the ledger object in place (write scope), so the identity alone is not enough
    if (rolls !== this.rollsPrev || (rolls && Object.keys(rolls).length !== this.rollMap.size)) {
      this.rollsPrev = rolls;
      const up = []; const rm = []; const next = new Map();
      for (const [k, v] of Object.entries(rolls ?? {})) { next.set(k, v); if (this.rollMap.get(k) !== v) up.push({ k, c: v.checkAt, f: v.flightId }); }
      for (const k of this.rollMap.keys()) if (!next.has(k)) rm.push(k);
      this.rollMap = next;
      if (up.length || rm.length) d.r = { up, rm };
    }
    const cursor = state.pirate?.raidProcessedAt;
    if (state.pirate?.raidRolls && typeof cursor === 'number') d.rc = cursor;
    return d;
  }
}

// ---- digests (the same FNV-1a over UTF-16 code units as the Rust side)
const SEEDS = [2166136261, 0x9747b28c];
function fnv(key, seed) {
  let h = seed >>> 0;
  for (let i = 0; i < key.length; i += 1) h = Math.imul(h ^ key.charCodeAt(i), 16777619) >>> 0;
  return Math.imul(h ^ 10, 16777619) >>> 0;
}
function seqDigest(keys) {
  const hs = [SEEDS[0], SEEDS[1]];
  let n = 0;
  for (const key of keys) {
    for (let s = 0; s < 2; s += 1) hs[s] = fnv(key, hs[s]);
    n += 1;
  }
  return [n, hs[0], hs[1]];
}
function setDigest(keys) {
  let a = 0; let b = 0; let n = 0;
  for (const key of keys) { a = (a + fnv(key, SEEDS[0])) >>> 0; b = (b + fnv(key, SEEDS[1])) >>> 0; n += 1; }
  return [n, a, b];
}

/** Expected result lists, read off the real TS output `out`; `now` = the call's game time. */
export function expectedLists(out, now) {
  const due = [];
  for (const f of out.flights.records) {
    if (!ACTIVE.has(f.phase) || f.missionId === 'sun-attack' || f.missionId === 'sun-support') continue;
    const at = f.phase === 'returning' ? (f.returnAt ?? Infinity) : f.arrivalAt;
    if (at > now) continue;
    const incoming = f.ownerSide === 'bot01' && f.missionId === 'attack' && (f.phase === 'outbound' || f.phase === 'arrived');
    due.push([at, incoming ? 0 : 1, f.id]);
  }
  due.sort((x, y) => x[0] - y[0] || x[1] - y[1] || (x[2] < y[2] ? -1 : x[2] > y[2] ? 1 : 0));
  const lists = {
    flights: out.flights.records.map((f) => f.id),
    missions: (out.espionage?.missions ?? []).map((m) => m.flightId),
    spy: (out.espionage?.reports ?? []).map((r) => r.id),
    battles: out.combat.reports.map((r) => r.id + (r.rounds.length > 0 ? '' : '#c')),
    rolls: Object.keys(out.pirate?.raidRolls ?? {}),
    due: due.map((x) => x[2]),
  };
  notesOf(out).forEach((l, i) => { lists[`n${i}`] = l.arr.map((x) => String(Math.trunc(l.time(x)))); });
  return lists;
}
export function digestsOf(lists) {
  const e = {};
  for (const [name, keys] of Object.entries(lists)) e[name] = name === 'flights' || name === 'rolls' ? setDigest(keys) : seqDigest(keys);
  return e;
}
