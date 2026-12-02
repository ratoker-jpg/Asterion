//! Flights + campaign-history subsystem of the Asterion world, as a standalone Rust store.
//!
//! PROBE ONLY. It reproduces, rule for rule, what `src/application/history-retention.ts`
//! (`pruneCampaignHistory`) and the time-only part of `reconcileFlights` decide, on a projection of
//! the game state (see tools/rust-probe/projection.mjs). Two algorithms live side by side:
//!  * naive: scans everything on every call, exactly like the TS code (to isolate the language / core effect);
//!  * incremental (default): indexes by id, by time (BTreeSet queues), per galaxy shards, so a call
//!    touches only what changed or expired.
use rayon::prelude::*;
use rayon::ThreadPool;
use serde::Deserialize;
use std::collections::{BTreeSet, HashMap, HashSet};
use std::sync::Arc;

const HOUR_MS: f64 = 3_600_000.0;
const REPORT_RETENTION_MS: f64 = 24.0 * HOUR_MS;
const NPC_FLIGHT_ARCHIVE_MARGIN_MS: f64 = 60.0 * 60_000.0;
const PIRATE_ROLL_LEDGER_MARGIN_MS: f64 = (75.0 + 15.0) * 60_000.0;
const FOREIGN_PIRATE_LIMIT: usize = 200;
const FOREIGN_NPC_LIMIT: usize = 60;
const LIVE_REPORT_PREFIXES: [&str; 3] = ["battle-pirate-raid-", "battle-pirate-", "battle-attack-"];
const SHARDS: usize = 16;

// ---------------------------------------------------------------- wire format (projection deltas)

#[derive(Deserialize)]
pub struct FlightJ {
    pub id: String,
    pub rq: String,
    pub os: Option<String>,
    pub oid: Option<String>,
    pub m: String,
    pub ph: String,
    pub arr: f64,
    pub ret: Option<f64>,
    pub cmp: Option<f64>,
    pub tk: Option<String>,
    pub doid: Option<String>,
    pub cs: Option<String>,
    pub g: i32,
    pub rr: Option<String>,
}
#[derive(Deserialize)]
pub struct MissionJ {
    pub f: String,
    pub st: String,
    pub op: bool,
}
#[derive(Deserialize)]
pub struct SpyJ {
    pub id: String,
    /// 0 = no owner, 1 = the player, 2 = another owner
    pub o: u8,
    pub ow: Option<String>,
    pub t: String,
    pub c: f64,
}
#[derive(Deserialize)]
pub struct BattleJ {
    pub id: String,
    /// game time in ms, null = unparsable (-inf)
    pub t: Option<f64>,
    pub mt: String,
    pub apir: bool,
    pub ap: bool,
    pub dp: bool,
    pub r: bool,
}
#[derive(Deserialize)]
pub struct RollJ {
    pub k: String,
    pub c: f64,
    pub f: Option<String>,
}
#[derive(Deserialize)]
pub struct Keyed<T> {
    #[serde(default = "Vec::new")]
    pub up: Vec<T>,
    #[serde(default = "Vec::new")]
    pub rm: Vec<String>,
}
#[derive(Deserialize, Default)]
pub struct Delta {
    pub f: Option<Keyed<FlightJ>>,
    pub m: Option<Keyed<MissionJ>>,
    pub s: Option<Keyed<SpyJ>>,
    pub b: Option<Keyed<BattleJ>>,
    pub sv: Option<Vec<String>>,
    pub op: Option<Vec<String>>,
    pub n: Option<Vec<Vec<f64>>>,
    pub r: Option<Keyed<RollJ>>,
    pub rc: Option<f64>,
    #[serde(default)]
    pub reset: bool,
}

// ---------------------------------------------------------------- stored records

struct Flight {
    seq: u64,
    id: String,
    g: usize,
    live: bool,
    pf: bool,
    cand: Option<i64>,
    due: Option<(i64, u8)>,
    rr: Option<String>,
}
struct Mission {
    ended_npc: bool,
    owner_player: bool,
    live: bool,
    seq: u64,
}
struct Spy {
    seq: u64,
    c: i64,
    key: Option<String>,
}
struct Battle {
    seq: u64,
    t: i64,
    kind: u8, // 0 none, 1 foreign pirate raid, 2 foreign npc battle
    r: bool,
}
struct Roll {
    c: i64,
    f: Option<String>,
}

fn ts(v: f64) -> i64 {
    if v == f64::INFINITY {
        i64::MAX
    } else if v == f64::NEG_INFINITY {
        i64::MIN
    } else {
        v as i64
    }
}

pub struct Store {
    pub player: String,
    pub naive: bool,
    pool: Arc<ThreadPool>,
    seq: u64,
    shards: Vec<HashMap<String, Flight>>,
    shard_of: HashMap<String, u8>,
    live_ids: HashSet<String>,
    resolutions: HashMap<String, u32>,
    // incremental indexes (kept only when !naive)
    cand: BTreeSet<(i64, String)>,
    pf: HashSet<String>,
    due: BTreeSet<(i64, u8, String)>,
    live_missions: HashSet<String>,
    pending_missions: HashSet<String>,
    spy_time: BTreeSet<(i64, String)>,
    spy_by_key: HashMap<String, HashSet<String>>,
    spy_dirty: HashSet<String>,
    comb_time: BTreeSet<(i64, String)>,
    foreign: [BTreeSet<(u64, String)>; 2],
    rolls_by_c: BTreeSet<(i64, String)>,
    // primary collections
    missions: HashMap<String, Mission>,
    spy: HashMap<String, Spy>,
    battles: HashMap<String, Battle>,
    saved: HashSet<String>,
    ops: HashSet<String>,
    notes: Vec<Vec<f64>>,
    rolls: HashMap<String, Roll>,
    roll_seq: HashMap<String, u64>,
    raid_cursor: Option<f64>,
}

pub fn make_pool(threads: usize) -> Arc<ThreadPool> {
    Arc::new(rayon::ThreadPoolBuilder::new().num_threads(threads.max(1)).build().expect("thread pool"))
}

impl Store {
    pub fn new(player: String, threads: usize, naive: bool) -> Store {
        Store {
            player,
            naive,
            pool: make_pool(threads),
            seq: 0,
            shards: (0..SHARDS).map(|_| HashMap::new()).collect(),
            shard_of: HashMap::new(),
            live_ids: HashSet::new(),
            resolutions: HashMap::new(),
            cand: BTreeSet::new(),
            pf: HashSet::new(),
            due: BTreeSet::new(),
            live_missions: HashSet::new(),
            pending_missions: HashSet::new(),
            spy_time: BTreeSet::new(),
            spy_by_key: HashMap::new(),
            spy_dirty: HashSet::new(),
            comb_time: BTreeSet::new(),
            foreign: [BTreeSet::new(), BTreeSet::new()],
            rolls_by_c: BTreeSet::new(),
            missions: HashMap::new(),
            spy: HashMap::new(),
            battles: HashMap::new(),
            saved: HashSet::new(),
            ops: HashSet::new(),
            notes: vec![Vec::new(); 6],
            rolls: HashMap::new(),
            roll_seq: HashMap::new(),
            raid_cursor: None,
        }
    }

    fn next_seq(&mut self) -> u64 {
        self.seq += 1;
        self.seq
    }

    pub fn reset(&mut self) {
        let fresh = Store::new(self.player.clone(), 1, self.naive);
        let pool = self.pool.clone();
        *self = fresh;
        self.pool = pool;
    }

    pub fn counts(&self) -> String {
        format!(
            "{{\"flights\":{},\"missions\":{},\"spyReports\":{},\"battles\":{},\"rolls\":{},\"dueQueue\":{},\"candidates\":{}}}",
            self.shard_of.len(), self.missions.len(), self.spy.len(), self.battles.len(), self.rolls.len(), self.due.len(), self.cand.len()
        )
    }

    // ------------------------------------------------------------ applying a delta

    pub fn apply(&mut self, d: Delta) {
        if d.reset {
            self.reset();
        }
        if let Some(k) = d.f {
            for id in &k.rm {
                self.remove_flight(id);
            }
            for f in k.up {
                self.upsert_flight(f);
            }
        }
        if let Some(k) = d.m {
            for id in &k.rm {
                self.missions.remove(id);
                if !self.naive {
                    self.live_missions.remove(id);
                    self.pending_missions.remove(id);
                }
            }
            for m in k.up {
                self.upsert_mission(m);
            }
        }
        if let Some(k) = d.s {
            for id in &k.rm {
                self.remove_spy(id);
            }
            for s in k.up {
                self.upsert_spy(s);
            }
        }
        if let Some(k) = d.b {
            for id in &k.rm {
                self.remove_battle(id);
            }
            for b in k.up {
                self.upsert_battle(b);
            }
        }
        if let Some(v) = d.sv {
            self.saved = v.into_iter().collect();
        }
        if let Some(v) = d.op {
            self.ops = v.into_iter().collect();
        }
        if let Some(n) = d.n {
            for (i, list) in n.into_iter().enumerate().take(6) {
                self.notes[i] = list;
            }
        }
        if let Some(k) = d.r {
            for key in &k.rm {
                self.remove_roll(key);
            }
            for r in k.up {
                self.upsert_roll(r);
            }
        }
        self.raid_cursor = d.rc;
    }

    // ---- flights

    fn derive(&mut self, j: &FlightJ, seq: u64) -> Flight {
        let active = matches!(j.ph.as_str(), "outbound" | "arrived" | "returning");
        let live = !matches!(j.ph.as_str(), "completed" | "failed");
        let os = j.os.as_deref();
        let pf = os == Some("pirate")
            && j.m == "pirate-raid"
            && j.ph == "completed"
            && j.tk.as_deref() == Some("npc")
            && j.doid.as_deref().map_or(false, |d| d != self.player);
        let cand = if os == Some("npc")
            && j.oid.is_some()
            && j.rq.starts_with("npc-autonomy:")
            && j.ph == "completed"
            && j.cmp.is_some()
            && j.cs.as_deref() != Some("loaded")
        {
            j.cmp.map(ts)
        } else {
            None
        };
        let reconcilable = active && j.m != "sun-attack" && j.m != "sun-support";
        let due = if reconcilable {
            let at = if j.ph == "returning" { j.ret.map_or(i64::MAX, ts) } else { ts(j.arr) };
            let incoming = os == Some("bot01") && j.m == "attack" && (j.ph == "outbound" || j.ph == "arrived");
            Some((at, if incoming { 0 } else { 1 }))
        } else {
            None
        };
        Flight { seq, id: j.id.clone(), g: (j.g.rem_euclid(SHARDS as i32)) as usize, live, pf, cand, due, rr: j.rr.clone() }
    }

    fn index_add(&mut self, f: &Flight) {
        if f.live {
            self.live_ids.insert(f.id.clone());
            if let Some(r) = &f.rr {
                *self.resolutions.entry(r.clone()).or_insert(0) += 1;
            }
        }
        if self.naive {
            return;
        }
        if f.pf {
            self.pf.insert(f.id.clone());
        }
        if let Some(c) = f.cand {
            self.cand.insert((c, f.id.clone()));
        }
        if let Some((at, prio)) = f.due {
            self.due.insert((at, prio, f.id.clone()));
        }
    }

    fn index_remove(&mut self, f: &Flight) {
        if f.live {
            self.live_ids.remove(&f.id);
            if let Some(r) = &f.rr {
                if let Some(n) = self.resolutions.get_mut(r) {
                    *n -= 1;
                    if *n == 0 {
                        self.resolutions.remove(r);
                    }
                }
            }
        }
        if self.naive {
            return;
        }
        if f.pf {
            self.pf.remove(&f.id);
        }
        if let Some(c) = f.cand {
            self.cand.remove(&(c, f.id.clone()));
        }
        if let Some((at, prio)) = f.due {
            self.due.remove(&(at, prio, f.id.clone()));
        }
    }

    fn upsert_flight(&mut self, j: FlightJ) {
        let (seq, old) = match self.shard_of.get(&j.id) {
            Some(&s) => {
                let old = self.shards[s as usize].remove(&j.id);
                let seq = old.as_ref().map_or(0, |f| f.seq);
                (seq, old)
            }
            None => (0, None),
        };
        if let Some(o) = &old {
            self.index_remove(o);
        }
        let seq = if seq == 0 { self.next_seq() } else { seq };
        let f = self.derive(&j, seq);
        self.index_add(&f);
        self.shard_of.insert(f.id.clone(), f.g as u8);
        self.shards[f.g].insert(f.id.clone(), f);
    }

    fn remove_flight(&mut self, id: &str) {
        if let Some(s) = self.shard_of.remove(id) {
            if let Some(f) = self.shards[s as usize].remove(id) {
                self.index_remove(&f);
            }
            if !self.naive {
                if let Some(m) = self.missions.get(id) {
                    if m.ended_npc {
                        self.pending_missions.insert(id.to_string());
                    }
                }
            }
        }
    }

    // ---- missions

    fn upsert_mission(&mut self, j: MissionJ) {
        let live = matches!(j.st.as_str(), "transit" | "orbiting" | "returning");
        let kept_anyway = j.op || live;
        let seq = match self.missions.get(&j.f) {
            Some(m) => m.seq,
            None => self.next_seq(),
        };
        if !self.naive {
            if live {
                self.live_missions.insert(j.f.clone());
            } else {
                self.live_missions.remove(&j.f);
            }
            if !kept_anyway {
                self.pending_missions.insert(j.f.clone());
            } else {
                self.pending_missions.remove(&j.f);
            }
        }
        self.missions.insert(j.f, Mission { ended_npc: !kept_anyway, owner_player: j.op, live, seq });
    }

    // ---- spy reports

    fn upsert_spy(&mut self, j: SpyJ) {
        if self.spy.contains_key(&j.id) {
            self.remove_spy(&j.id);
        }
        let seq = self.next_seq();
        let key = if j.o == 2 { Some(format!("{}\u{0}{}", j.ow.as_deref().unwrap_or(""), j.t)) } else { None };
        let c = ts(j.c);
        if !self.naive {
            self.spy_time.insert((c, j.id.clone()));
            if let Some(k) = &key {
                self.spy_by_key.entry(k.clone()).or_default().insert(j.id.clone());
                self.spy_dirty.insert(k.clone());
            }
        }
        self.spy.insert(j.id, Spy { seq, c, key });
    }

    fn remove_spy(&mut self, id: &str) {
        if let Some(s) = self.spy.remove(id) {
            if !self.naive {
                self.spy_time.remove(&(s.c, id.to_string()));
                if let Some(k) = &s.key {
                    if let Some(set) = self.spy_by_key.get_mut(k) {
                        set.remove(id);
                        if set.is_empty() {
                            self.spy_by_key.remove(k);
                        }
                    }
                }
            }
        }
    }

    // ---- battle reports

    fn upsert_battle(&mut self, j: BattleJ) {
        let seq = match self.battles.get(&j.id) {
            Some(b) => b.seq,
            None => self.next_seq(),
        };
        if self.battles.contains_key(&j.id) {
            self.remove_battle_indexes(&j.id);
        }
        let kind = if j.mt == "pirate-raid" && j.apir && !j.dp {
            1
        } else if (j.mt == "attack" || j.mt == "pirate-elimination") && !j.ap && !j.dp {
            2
        } else {
            0
        };
        let t = j.t.map_or(i64::MIN, ts);
        if !self.naive {
            self.comb_time.insert((t, j.id.clone()));
            if kind > 0 {
                self.foreign[kind as usize - 1].insert((seq, j.id.clone()));
            }
        }
        self.battles.insert(j.id, Battle { seq, t, kind, r: j.r });
    }

    fn remove_battle_indexes(&mut self, id: &str) {
        if self.naive {
            return;
        }
        if let Some(b) = self.battles.get(id) {
            self.comb_time.remove(&(b.t, id.to_string()));
            if b.kind > 0 {
                self.foreign[b.kind as usize - 1].remove(&(b.seq, id.to_string()));
            }
        }
    }

    fn remove_battle(&mut self, id: &str) {
        self.remove_battle_indexes(id);
        self.battles.remove(id);
    }

    // ---- pirate roll ledger

    fn upsert_roll(&mut self, j: RollJ) {
        if self.rolls.contains_key(&j.k) {
            self.remove_roll(&j.k);
        }
        let c = ts(j.c);
        if !self.naive {
            self.rolls_by_c.insert((c, j.k.clone()));
        }
        let seq = self.next_seq();
        self.roll_seq.insert(j.k.clone(), seq);
        self.rolls.insert(j.k, Roll { c, f: j.f });
    }

    fn remove_roll(&mut self, k: &str) {
        if let Some(r) = self.rolls.remove(k) {
            if !self.naive {
                self.rolls_by_c.remove(&(r.c, k.to_string()));
            }
            self.roll_seq.remove(k);
        }
    }

    // ------------------------------------------------------------ protected battle reports

    fn protected(&self, id: &str) -> bool {
        self.saved.contains(id)
            || self.ops.contains(id)
            || self.resolutions.contains_key(id)
            || LIVE_REPORT_PREFIXES.iter().any(|p| id.strip_prefix(p).map_or(false, |rest| self.live_ids.contains(rest)))
    }

    // ------------------------------------------------------------ pruneCampaignHistory

    pub fn prune(&mut self, at: f64) {
        let pool = self.pool.clone();
        pool.install(|| self.prune_inner(at));
    }

    fn prune_inner(&mut self, at: f64) {
        let cutoff = ((at - REPORT_RETENTION_MS) / HOUR_MS).ceil() * HOUR_MS;
        self.prune_flights(at - NPC_FLIGHT_ARCHIVE_MARGIN_MS);
        self.prune_missions();
        self.prune_spy(cutoff);
        // other report archives: records older than the window leave
        for list in self.notes.iter_mut() {
            list.retain(|t| *t >= cutoff);
        }
        self.prune_battles(cutoff);
        self.prune_rolls();
    }

    fn prune_flights(&mut self, before: f64) {
        let victims: Vec<String> = if self.naive {
            let live_m: HashSet<&str> = self.missions.iter().filter(|(_, m)| m.live).map(|(k, _)| k.as_str()).collect();
            self.shards
                .par_iter()
                .flat_map_iter(|sh| {
                    sh.values()
                        .filter(|f| f.pf || (f.cand.map_or(false, |c| (c as f64) < before) && !live_m.contains(f.id.as_str())))
                        .map(|f| f.id.clone())
                        .collect::<Vec<_>>()
                })
                .collect()
        } else {
            let mut v: Vec<String> = self.pf.iter().cloned().collect();
            for (c, id) in self.cand.iter() {
                if (*c as f64) >= before {
                    break;
                }
                if !self.live_missions.contains(id) {
                    v.push(id.clone());
                }
            }
            v
        };
        for id in victims {
            self.remove_flight(&id);
        }
    }

    fn prune_missions(&mut self) {
        let doomed: Vec<String> = if self.naive {
            self.missions
                .iter()
                .filter(|(k, m)| !(m.owner_player || m.live) && !self.shard_of.contains_key(k.as_str()))
                .map(|(k, _)| k.clone())
                .collect()
        } else {
            let pending: Vec<String> = self.pending_missions.drain().collect();
            pending
                .into_iter()
                .filter(|k| self.missions.get(k).map_or(false, |m| m.ended_npc) && !self.shard_of.contains_key(k.as_str()))
                .collect()
        };
        for k in doomed {
            self.missions.remove(&k);
            self.live_missions.remove(&k);
        }
    }

    fn prune_spy(&mut self, cutoff: f64) {
        let doomed: Vec<String> = if self.naive {
            // newest report per (owner, target) among other owners' reports; ties go to the later one
            let mut newest: HashMap<&str, (i64, u64)> = HashMap::new();
            for s in self.spy.values() {
                if let Some(k) = &s.key {
                    let e = newest.entry(k.as_str()).or_insert((s.c, s.seq));
                    if (s.c, s.seq) >= *e {
                        *e = (s.c, s.seq);
                    }
                }
            }
            self.spy
                .iter()
                .filter(|(_, s)| (s.c as f64) < cutoff || s.key.as_deref().map_or(false, |k| newest[k] != (s.c, s.seq)))
                .map(|(id, _)| id.clone())
                .collect()
        } else {
            let mut v = Vec::new();
            let dirty: Vec<String> = self.spy_dirty.drain().collect();
            for k in dirty {
                if let Some(ids) = self.spy_by_key.get(&k) {
                    let best = ids.iter().filter_map(|i| self.spy.get(i).map(|s| ((s.c, s.seq), i))).max_by_key(|(key, _)| *key);
                    if let Some((_, best_id)) = best {
                        v.extend(ids.iter().filter(|i| *i != best_id).cloned());
                    }
                }
            }
            for (c, id) in self.spy_time.iter() {
                if (*c as f64) >= cutoff {
                    break;
                }
                v.push(id.clone());
            }
            v
        };
        for id in doomed {
            self.remove_spy(&id);
        }
    }

    fn prune_battles(&mut self, cutoff: f64) {
        let expired: Vec<String> = if self.naive {
            self.battles.iter().filter(|(id, b)| (b.t as f64) < cutoff && !self.protected(id)).map(|(id, _)| id.clone()).collect()
        } else {
            let mut v = Vec::new();
            for (t, id) in self.comb_time.iter() {
                if (*t as f64) >= cutoff {
                    break;
                }
                if !self.protected(id) {
                    v.push(id.clone());
                }
            }
            v
        };
        for id in expired {
            self.remove_battle(&id);
        }
        for (kind, limit) in [(1u8, FOREIGN_PIRATE_LIMIT), (2u8, FOREIGN_NPC_LIMIT)] {
            let ids: Vec<(u64, String)> = if self.naive {
                let mut v: Vec<(u64, String)> = self.battles.iter().filter(|(_, b)| b.kind == kind).map(|(id, b)| (b.seq, id.clone())).collect();
                v.sort_unstable();
                v
            } else {
                self.foreign[kind as usize - 1].iter().cloned().collect()
            };
            if ids.len() <= limit {
                continue;
            }
            let prunable: Vec<&String> = ids.iter().map(|(_, id)| id).filter(|id| !self.protected(id)).collect();
            if prunable.len() <= limit {
                continue;
            }
            let excess = prunable.len() - limit;
            let doomed: Vec<String> = prunable.into_iter().take(excess).cloned().collect();
            for id in doomed {
                self.remove_battle(&id);
            }
        }
    }

    fn prune_rolls(&mut self) {
        let Some(cursor) = self.raid_cursor else { return };
        let prune_before = cursor - PIRATE_ROLL_LEDGER_MARGIN_MS;
        let doomed: Vec<String> = if self.naive {
            let first = self.rolls.values().map(|r| r.c).min().map_or(f64::INFINITY, |c| c as f64);
            if !(prune_before > first) {
                return;
            }
            self.rolls
                .iter()
                .filter(|(_, r)| (r.c as f64) < prune_before && !r.f.as_deref().map_or(false, |f| self.live_ids.contains(f)))
                .map(|(k, _)| k.clone())
                .collect()
        } else {
            let mut v = Vec::new();
            for (c, k) in self.rolls_by_c.iter() {
                if (*c as f64) >= prune_before {
                    break;
                }
                let live = self.rolls.get(k).and_then(|r| r.f.as_deref()).map_or(false, |f| self.live_ids.contains(f));
                if !live {
                    v.push(k.clone());
                }
            }
            v
        };
        for k in doomed {
            self.remove_roll(&k);
        }
    }

    // ------------------------------------------------------------ due flights (time-only part of reconcileFlights)

    pub fn due_ids(&self, now: f64) -> Vec<String> {
        if self.naive {
            let pool = self.pool.clone();
            let shards = &self.shards;
            let mut v: Vec<(i64, u8, String)> = pool.install(|| {
                shards
                    .par_iter()
                    .flat_map_iter(|sh| {
                        sh.values()
                            .filter_map(|f| f.due.filter(|(at, _)| (*at as f64) <= now).map(|(at, p)| (at, p, f.id.clone())))
                            .collect::<Vec<_>>()
                    })
                    .collect()
            });
            v.sort_unstable();
            v.into_iter().map(|(_, _, id)| id).collect()
        } else {
            self.due.iter().take_while(|(at, _, _)| (*at as f64) <= now).map(|(_, _, id)| id.clone()).collect()
        }
    }

    pub fn lookup_many(&self, ids: &[String]) -> u32 {
        ids.iter().filter(|i| self.shard_of.contains_key(i.as_str())).count() as u32
    }

    // ------------------------------------------------------------ digests (for the differential test)

    pub fn digests(&mut self, now: f64) -> String {
        let due = self.due_ids(now);
        let mut missions: Vec<(&u64, &String)> = self.missions.iter().map(|(k, m)| (&m.seq, k)).collect();
        missions.sort_unstable();
        let mut spy: Vec<(&u64, &String)> = self.spy.iter().map(|(k, s)| (&s.seq, k)).collect();
        spy.sort_unstable();
        let mut battles: Vec<(u64, String)> = self.battles.iter().map(|(k, b)| {
            let foreign = b.kind > 0;
            (b.seq, format!("{}{}", k, if b.r && !foreign { "" } else { "#c" }))
        }).collect();
        battles.sort_unstable();
        let mut parts = vec![
            dig_set("flights", self.shard_of.keys()),
            dig("missions", missions.iter().map(|(_, k)| k.to_string())),
            dig("spy", spy.iter().map(|(_, k)| k.to_string())),
            dig("battles", battles.into_iter().map(|(_, k)| k)),
            dig_set("rolls", self.rolls.keys()),
            dig("due", due.into_iter()),
        ];
        for (i, list) in self.notes.iter().enumerate() {
            parts.push(dig(&format!("n{i}"), list.iter().map(|t| format!("{}", *t as i64))));
        }
        format!("{{{}}}", parts.join(","))
    }

    /// The kept keys of one collection, in the same order the digests use (for a mismatch report).
    pub fn dump(&mut self, name: &str, now: f64) -> Vec<String> {
        match name {
            "flights" => {
                let mut v: Vec<String> = self.shard_of.keys().cloned().collect();
                v.sort_unstable();
                v
            }
            "missions" => {
                let mut v: Vec<(u64, String)> = self.missions.iter().map(|(k, m)| (m.seq, k.clone())).collect();
                v.sort_unstable();
                v.into_iter().map(|x| x.1).collect()
            }
            "spy" => {
                let mut v: Vec<(u64, String)> = self.spy.iter().map(|(k, s)| (s.seq, k.clone())).collect();
                v.sort_unstable();
                v.into_iter().map(|x| x.1).collect()
            }
            "battles" => {
                let mut v: Vec<(u64, String)> = self.battles.iter().map(|(k, b)| (b.seq, format!("{}{}", k, if b.r && b.kind == 0 { "" } else { "#c" }))).collect();
                v.sort_unstable();
                v.into_iter().map(|x| x.1).collect()
            }
            "rolls" => {
                let mut v: Vec<String> = self.rolls.keys().cloned().collect();
                v.sort_unstable();
                v
            }
            "due" => self.due_ids(now),
            n if n.starts_with('n') => n[1..].parse::<usize>().ok().and_then(|i| self.notes.get(i)).map_or(vec![], |l| l.iter().map(|t| format!("{}", *t as i64)).collect()),
            _ => vec![],
        }
    }
}

fn dig(name: &str, keys: impl Iterator<Item = String>) -> String {
    let (mut h1, mut h2, mut n) = (2166136261u32, 0x9747b28cu32, 0u32);
    for k in keys {
        for u in k.encode_utf16() {
            h1 = (h1 ^ u as u32).wrapping_mul(16777619);
            h2 = (h2 ^ u as u32).wrapping_mul(16777619);
        }
        h1 = (h1 ^ 10).wrapping_mul(16777619);
        h2 = (h2 ^ 10).wrapping_mul(16777619);
        n += 1;
    }
    format!("\"{name}\":[{n},{h1},{h2}]")
}

/// Order-independent digest: count, then the wrapping sums of two per-key hashes.
fn dig_set<'a>(name: &str, keys: impl Iterator<Item = &'a String>) -> String {
    let (mut s1, mut s2, mut n) = (0u32, 0u32, 0u32);
    for k in keys {
        let (mut h1, mut h2) = (2166136261u32, 0x9747b28cu32);
        for u in k.encode_utf16() {
            h1 = (h1 ^ u as u32).wrapping_mul(16777619);
            h2 = (h2 ^ u as u32).wrapping_mul(16777619);
        }
        h1 = (h1 ^ 10).wrapping_mul(16777619);
        h2 = (h2 ^ 10).wrapping_mul(16777619);
        s1 = s1.wrapping_add(h1);
        s2 = s2.wrapping_add(h2);
        n += 1;
    }
    format!("\"{name}\":[{n},{s1},{s2}]")
}
