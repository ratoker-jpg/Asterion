//! napi-rs binding of the flights + history probe store (see store.rs). PROBE ONLY: not wired into the game.
mod store;

use napi::{Error, Result, Status};
use napi_derive::napi;
use std::time::Instant;
use store::{Delta, Store};

#[napi]
pub struct Probe {
    inner: Store,
    apply_ns: f64,
    prune_ns: f64,
    due_ns: f64,
}

fn err<E: std::fmt::Display>(e: E) -> Error {
    Error::new(Status::GenericFailure, e.to_string())
}

#[napi]
impl Probe {
    /// `naive` = scan everything on every call (the TS algorithm in Rust); otherwise indexed + incremental.
    #[napi(constructor)]
    pub fn new(player_id: String, threads: u32, naive: bool) -> Self {
        Probe { inner: Store::new(player_id, threads as usize, naive), apply_ns: 0.0, prune_ns: 0.0, due_ns: 0.0 }
    }

    /// Applies one projection delta (JSON text). Parsing is part of the boundary cost on purpose.
    #[napi]
    pub fn apply(&mut self, delta_json: String) -> Result<()> {
        let t = Instant::now();
        let d: Delta = serde_json::from_str(&delta_json).map_err(err)?;
        self.inner.apply(d);
        self.apply_ns += t.elapsed().as_nanos() as f64;
        Ok(())
    }

    #[napi]
    pub fn prune(&mut self, at: f64) {
        let t = Instant::now();
        self.inner.prune(at);
        self.prune_ns += t.elapsed().as_nanos() as f64;
    }

    /// Ids of the flights whose next event is due at `now`, in event order (count only: no data crosses back).
    #[napi]
    pub fn due_count(&mut self, now: f64) -> u32 {
        let t = Instant::now();
        let n = self.inner.due_ids(now).len() as u32;
        self.due_ns += t.elapsed().as_nanos() as f64;
        n
    }

    /// Same, but the id list crosses to JS (what the TS caller would really need).
    #[napi]
    pub fn due_list(&mut self, now: f64) -> Vec<String> {
        self.inner.due_ids(now)
    }

    #[napi]
    pub fn lookup_many(&self, ids: Vec<String>) -> u32 {
        self.inner.lookup_many(&ids)
    }

    #[napi]
    pub fn digests(&mut self, now: f64) -> String {
        self.inner.digests(now)
    }

    #[napi]
    pub fn dump(&mut self, name: String, now: f64) -> Vec<String> {
        self.inner.dump(&name, now)
    }

    #[napi]
    pub fn counts(&self) -> String {
        self.inner.counts()
    }

    /// [apply ns (parse + store), prune ns, due ns] since the last call; resets the counters.
    #[napi]
    pub fn take_timing(&mut self) -> Vec<f64> {
        let out = vec![self.apply_ns, self.prune_ns, self.due_ns];
        self.apply_ns = 0.0;
        self.prune_ns = 0.0;
        self.due_ns = 0.0;
        out
    }
}

/// Boundary micro-benchmarks: parse JSON of a given size / return a number, nothing else.
#[napi]
pub fn noop() -> u32 {
    1
}

#[napi]
pub fn echo_len(json: String) -> u32 {
    json.len() as u32
}

#[napi]
pub fn parse_len(json: String) -> Result<u32> {
    let v: serde_json::Value = serde_json::from_str(&json).map_err(err)?;
    Ok(v.as_array().map_or(0, |a| a.len() as u32))
}
