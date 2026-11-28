import { backupBeforeMigration } from './save-backup.ts';
import { stringifyCompactSave, stringifyCompactSaveInSlices, stringifySave, stringifySaveInSlices } from './save-json.ts';
import { migrateShieldRecord, type ShieldRecord } from '../domain/shield/shield.ts';
import { getBrowserSaveStorage } from './save-storage.ts';
import {
  createDefaultBattleHistory,
  migrateBattleHistory,
} from '../domain/combat/battle-repository.ts';
import {
  COMBAT_SAVE_SCHEMA_VERSION,
  createDefaultCombatPriority,
  migrateCombatPriority,
} from '../domain/combat/priority.ts';
import {
  createDefaultSimulatorState,
  migrateSimulatorState,
} from '../domain/combat/simulator-repository.ts';
import {
  createDefaultCommandState,
  migrateCommandState,
} from '../domain/command/repository.ts';
import {
  createDefaultOperationsState,
  migrateOperationsState,
} from '../domain/operations/repository.ts';
import {
  createDefaultRatingPrototypeState,
  migrateRatingPrototypeState,
} from '../domain/rating/fixtures.ts';
import {
  buildReportsFeed,
  createGasExtractionArrivalReportId,
  createOverpopulationEpisodeReportId,
} from '../domain/reports/adapters.ts';
import { personalLetterItems } from '../domain/reports/letters.ts';
import type { GasExtractionArrivalReport, OverpopulationEpisodeReport, RecyclerArrivalReport } from '../domain/reports/types.ts';
import { normalizeCombatFactionId } from '../domain/combat/factions.ts';
import { SHIP_IDS, type ShipId } from '../domain/combat/ids.ts';
import {
  createDefaultReportsState,
  migrateReportsState,
} from '../domain/reports/repository.ts';
import {
  createDefaultPlayerProfileState,
  CURRENT_PLAYER_FACTION_ID,
  migratePlayerProfileState,
  syncPlayerProfileWithCommand,
} from '../domain/profile/repository.ts';
import {
  createDefaultScienceState,
  migrateScienceState,
  SCIENCE_SAVE_SCHEMA_VERSION,
} from '../domain/science/runtime.ts';
import {
  ACTIVE_RUNTIME_MODE,
  ASTEROID_GAS_RATE_MIGRATION_SCHEMA_VERSION,
  getRuntimeSaveKey,
  resolveTestTimeScale,
  RUNTIME_SAVE_SCHEMA_VERSION,
  TEST_TIME_SCALE_OPTIONS,
  TEST_TIME_SCALE_STORAGE_KEY,
  type RuntimeMode,
  type TestTimeScale,
} from '../domain/runtime/mode.ts';
import {
  createCanonicalStartingFleet,
  createEmptyFleetState,
  migrateFleetState,
  normalizeFleetStateForCapacity,
  removeSolarSatellitesFromFleet,
  resolveSavedFleetState,
} from '../domain/fleet/runtime.ts';
import {
  createDefaultFleetProductionState,
  createEmptyDefenseState,
  migrateDefenseState,
  migrateFleetProductionState,
  reconcileFleetProductionState,
} from '../domain/fleet/production.ts';
import type { OverpopulationState } from '../domain/fleet/overpopulation.ts';
import {
  createCanonicalStartingBuildingLevels,
  createDefaultBuildingLevels,
  getStorageCapacities,
  migrateBuildingLevels,
  migrateBuildingQueue,
  type BuildingQueueItem,
} from '../domain/buildings/resource-zone.ts';
import {
  createEmptyBotAssignment,
  migrateProductionBotAssignment,
} from '../domain/buildings/production-bots.ts';
import {
  createDefaultRecyclingState,
  migrateRecyclingState,
  resolveRecyclingFixture,
} from '../domain/buildings/recycling.ts';
import {
  createDefaultSpaceportUpgradeState,
  migrateSpaceportUpgradeState,
  reconcileSpaceportUpgradeState,
} from '../domain/buildings/spaceport-upgrades.ts';
import {
  createDefaultTradeState,
  getTradeRefillIntervalMsForCampaignSpeed,
  migrateTradeState,
} from '../domain/buildings/trade.ts';
import {
  createDefaultRepairWorkshopState,
  createTestRepairWorkshopState,
  migrateRepairWorkshopState,
} from '../domain/repair/workshop.ts';
import { initializePlanetEnergy, syncPlanetEnergySources } from './energy.ts';
import type { EnergyLedger } from '../domain/energy/runtime.ts';
import type { PlanetQueueRecord, PlanetResources, PlanetStateRecord, ResourceClock, ResourceClockEntry, SaveState, PlanetRuntime } from './contracts.ts';
import type { AlliedPlanetState } from './contracts.ts';
import { COMMANDER_IDS } from '../domain/combat/commanders.ts';
import { TEST_ALLY_OWNER_ID } from '../domain/command/catalog.ts';
import { isFlightCoordinate } from '../domain/flights/distance.ts';
import type {
  FlightCompletionReason,
  FlightDestination,
  FlightPhase,
  FlightRecord,
  FlightState,
  MissionId,
  TargetRelation,
  TransportCargoState,
} from '../domain/flights/types.ts';
import { normalizePersistedCargoSettlement, normalizePersistedTransportCargo } from '../domain/flights/cargo.ts';
import type { UniverseObjectKind } from '../domain/universe/types.ts';
import type { UniverseAsteroidSimulationState, UniverseAsteroidRuntimeState, UniverseCoordinate } from '../domain/universe/types.ts';
import { createUniverseAsteroidSimulationState } from '../domain/universe/asteroid-simulation.ts';
import { initializeAsteroidGasState } from '../domain/universe/asteroid-gas.ts';
import { advanceUniverseAsteroidCoordinate, POSITION_COUNT, SYSTEM_COUNT, TEST_MODE_ALLY_PLANET_FIXTURE, UNIVERSE_NPC_OWNER_ID } from '../domain/universe/runtime.ts';
import { migrateEspionageState } from '../domain/espionage/repository.ts';
import { createDefaultEspionageState } from '../domain/espionage/runtime.ts';
import { createDefaultTestEspionageState } from '../domain/espionage/fixtures.ts';
import { createDefaultPirateState, normalizePirateState, isPirateMissionSnapshot, normalizePirateRaidSnapshot } from '../domain/pirates/mission.ts';
import { createExplorationState, migrateExplorationState } from '../domain/exploration/ledger.ts';
import { COMBAT_TECHNOLOGIES } from '../domain/combat/technologies.ts';
import { getSpaceportUpgradeMaxLevel } from '../domain/buildings/spaceport-upgrades.ts';
import { createLegacyWorldConfig, normalizeNewGameConfig, npcActivityOf, type NewGameConfig } from '../domain/world/config.ts';
import { generateWorld } from '../domain/world/generator.ts';
import { createDefaultSunRaidState } from '../domain/sun-raid/rules.ts';
import { migrateSunRaidState } from '../domain/sun-raid/repository.ts';
import { isCombatFactionId } from '../domain/combat/factions.ts';
import { inspectParsedSave, inspectSavePayload, isSaveProblem, type SaveProblem } from '../domain/session/save-health.ts';
import { decodeCompactSave } from '../domain/session/save-codec.ts';
import { createNpcState, migrateNpcState } from '../domain/npc/state.ts';
import { migrateNpcStrategyState } from '../domain/npc/strategy.ts';
import { PLANET_SKIN_IDS } from '../domain/universe/planet-skins.ts';
import { migrateNpcScienceState } from '../domain/npc/science-state.ts';
import { projectNpcScienceLedger } from './npc-science.ts';
import { seedNpcGrudgesFromReports } from './npc-grudges.ts';
import { pruneCampaignHistory } from './history-retention.ts';
import { migrateNpcSelfChosenIdentity } from './npc-identity.ts';
import { assignNpcDisplayNames, createNpcPersonaSalt, deriveLegacyNpcSalt, getNpcOwnerIds } from './npc-foundation.ts';
import { isNpcReplayMetadata } from './npc-catchup.ts';
import type { NpcReplayState } from '../domain/npc/replay-state.ts';
import { IDENTITY_PROFILE_KEYS, migrateIdentityProfile } from '../domain/achievements/identity-profile.ts';
import { PLAYER_EVENT_ACHIEVEMENT_IDS, type PlayerAchievementProofs, type PlayerEventAchievementId } from '../domain/achievements/catalog.ts';
import { normalizeWorldCatchupSummary } from '../domain/npc/world-catchup-summary.ts';
import { CANONICAL_STARTING_WALLET } from '../domain/world/start.ts';
import { migrateFleetUiState } from '../domain/flights/fleet-ui.ts';

/** Schema 24: save slots, `worldConfig`, the saved race is authoritative, Sun raid state. */
export const WORLD_CONFIG_SCHEMA_VERSION = 24;
/** Schema 25: private versioned NPC profiles and campaign persona salt. */
export const NPC_FOUNDATION_SCHEMA_VERSION = 25;
export const NPC_ECONOMY_SCHEMA_VERSION = 26;
export const NPC_SCIENCE_SCHEMA_VERSION = 27;
export const NPC_AUTONOMY_SCHEMA_VERSION = 28;
/**
 * Schema 29: reports live at most 24 game hours (older saves shed them at
 * load) and production saves store their big sections compactly
 * (domain/session/save-codec.ts). Builds before it refuse these saves as
 * "newer" instead of misreading them; this build reads both forms.
 */
export const COMPACT_ARCHIVES_SCHEMA_VERSION = 29;
/** Schema 30: trade refill queues carry their universe-speed interval and migrated deadlines. */
export const TRADE_SPEED_SCHEMA_VERSION = 30;

export const SAVE_SCHEMA_VERSION = Math.max(
  NPC_FOUNDATION_SCHEMA_VERSION,
  NPC_ECONOMY_SCHEMA_VERSION,
  NPC_SCIENCE_SCHEMA_VERSION,
  NPC_AUTONOMY_SCHEMA_VERSION,
  COMPACT_ARCHIVES_SCHEMA_VERSION,
  TRADE_SPEED_SCHEMA_VERSION,
  WORLD_CONFIG_SCHEMA_VERSION,
  COMBAT_SAVE_SCHEMA_VERSION,
  SCIENCE_SAVE_SCHEMA_VERSION,
  RUNTIME_SAVE_SCHEMA_VERSION,
);

/** Schema 21 made the root wallet an alias for the currently selected planet. */
const CURRENT_PLANET_ROOT_WALLET_SCHEMA_VERSION = 21;

export const DEFAULT_PLANET_NAME = 'Helion 01';
export const TEST_MODE_RESOURCE_AMOUNT = 999_999_999;

const KNOWN_PLANET_SKINS: ReadonlySet<string> = new Set(PLANET_SKIN_IDS);

export type StorageLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> & {
  /** See SaveStorage.token (the desktop store's pointer text). */
  token?(key: string): string | null;
  adoptExternalWrite?(key: string, writeId: string, chars: number): boolean;
};

type StoredPlanetRuntime = {
  name?: unknown;
  skin?: unknown;
  population?: unknown;
  populationMax?: unknown;
  fleet?: unknown;
  defense?: unknown;
  fleetProduction?: unknown;
  repair?: unknown;
  energy?: unknown;
  energyLedger?: unknown;
  producedEnergy?: unknown;
  consumedEnergy?: unknown;
  availableEnergy?: unknown;
  energySources?: unknown;
  energyExpenseAttribution?: unknown;
  solarSatellites?: unknown;
  overpopulation?: unknown;
  universeSystem?: unknown;
  universeGalaxy?: unknown;
  universePosition?: unknown;
  buildings?: unknown;
  productionBots?: unknown;
  recycling?: unknown;
  trade?: unknown;
  spaceportUpgrades?: unknown;
  solarStations?: unknown;
  stability?: unknown;
  resources?: unknown;
};

type StoredSave = {
  [K in typeof IDENTITY_PROFILE_KEYS[number]]?: unknown;
} & {
  playerAchievementProofs?: unknown;
  npcReplay?: unknown;
  npc?: unknown;
  npcScience?: unknown;
  npcStrategy?: unknown;
  exploration?: unknown;
  pirate?: unknown;
  schemaVersion?: unknown;
  metal?: unknown;
  minerals?: unknown;
  gas?: unknown;
  planetSkin?: unknown;
  population?: unknown;
  energy?: unknown;
  solarStations?: unknown;
  planets?: Record<string, StoredPlanetRuntime>;
  queues?: Record<string, unknown>;
  queue?: unknown;
  rating?: unknown;
  profile?: unknown;
  combatPriority?: unknown;
  combat?: unknown;
  combatSimulator?: unknown;
  operations?: unknown;
  command?: unknown;
  reports?: unknown;
  asteroidSimulation?: unknown;
  asteroidDebrisBySpawnIndex?: unknown;
  science?: unknown;
  resourceClock?: unknown;
  currentPlanetId?: unknown;
  shipUpgradeLevels?: unknown;
  flights?: unknown;
  espionage?: unknown;
  alliedPlanets?: Record<string, unknown>;
  worldConfig?: unknown;
  sunRaid?: unknown;
  playTimeMs?: unknown;
  fleetUi?: unknown;
  shields?: unknown;
};

/** Old saves have no shields: nothing active, no cooldown. */
function migrateShields(value: unknown): Record<string, ShieldRecord> | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined;
  const out: Record<string, ShieldRecord> = {};
  for (const [ownerId, raw] of Object.entries(value as Record<string, unknown>)) {
    const record = migrateShieldRecord(raw);
    if (record) out[ownerId] = record;
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

export type PersistenceWriteResult =
  | { ok: true }
  | { ok: false; error: string; unreadableSave?: SaveProblem };

export type PersistenceOptions = {
  mode?: RuntimeMode;
  storage?: StorageLike | null;
  now?: () => number;
  testTimeScale?: TestTimeScale;
  /** Reads another key than the active runtime save (a slot checked from the menu). */
  saveKey?: string;
};

/**
 * Outcome of reading a save. A problem save never turns into a fresh campaign
 * silently: the caller gets the problem and the initial state only as a
 * placeholder it must not write back.
 */
export type SaveLoadResult =
  | { status: 'loaded' | 'missing'; state: SaveState }
  | { status: SaveProblem['status']; problem: SaveProblem; state: SaveState };

function resolveStorage(storage?: StorageLike | null): StorageLike | null {
  if (storage !== undefined) return storage;
  return getBrowserSaveStorage();
}

function numberOr(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function optionalNumber(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

function objectRecord(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown>
    : undefined;
}

function migratePlayerAchievementProofs(value: unknown): PlayerAchievementProofs | undefined {
  const source = objectRecord(value);
  if (!source) return undefined;
  const proofs: Partial<Record<PlayerEventAchievementId, number>> = {};
  for (const id of PLAYER_EVENT_ACHIEVEMENT_IDS) {
    const at = source[id];
    if (typeof at === 'number' && Number.isSafeInteger(at) && at >= 0) proofs[id] = at;
  }
  return Object.keys(proofs).length > 0 ? proofs : undefined;
}

function migrateOverpopulationEpisodeReports(value: unknown): OverpopulationEpisodeReport[] {
  if (!Array.isArray(value)) return [];
  const ordinaryShipIds = new Set<string>(SHIP_IDS); // includes satellites burned by overpopulation
  const reports: OverpopulationEpisodeReport[] = [];
  for (const candidate of value) {
    const source = objectRecord(candidate);
    if (!source || typeof source.planetId !== 'string' || !source.planetId.trim()
      || typeof source.planetName !== 'string' || !source.planetName.trim()) continue;
    const numbers = [source.populationBefore, source.populationAfter, source.capacity, source.episodeStartedAt, source.episodeEndedAt];
    if (!numbers.every((number) => typeof number === 'number' && Number.isFinite(number) && number >= 0)) continue;
    if ((source.episodeEndedAt as number) < (source.episodeStartedAt as number)) continue;
    const planetId = source.planetId.trim().slice(0, 160);
    const episodeStartedAt = Math.floor(source.episodeStartedAt as number);
    const removedShips = Array.isArray(source.removedShips)
      ? source.removedShips.flatMap((loss) => {
        const record = objectRecord(loss);
        if (!record || typeof record.shipId !== 'string' || !ordinaryShipIds.has(record.shipId)
          || typeof record.count !== 'number' || !Number.isFinite(record.count) || record.count <= 0) return [];
        return [{ shipId: record.shipId as ShipId, count: Math.floor(record.count) }].filter((item) => item.count > 0);
      })
      : [];
    reports.push({
      id: createOverpopulationEpisodeReportId(planetId, episodeStartedAt),
      planetId,
      planetName: source.planetName.trim().slice(0, 160),
      factionId: normalizeCombatFactionId(source.factionId),
      populationBefore: Math.floor(source.populationBefore as number),
      populationAfter: Math.floor(source.populationAfter as number),
      capacity: Math.floor(source.capacity as number),
      episodeStartedAt,
      episodeEndedAt: Math.floor(source.episodeEndedAt as number),
      removedShips,
    });
  }
  const byId = new Map(reports.map((report) => [report.id, report]));
  return [...byId.values()].slice(-500);
}

function migrateGasExtractionArrivalReports(value: unknown): GasExtractionArrivalReport[] {
  if (!Array.isArray(value)) return [];
  const byFlightId = new Map<string, GasExtractionArrivalReport>();
  for (const candidate of value) {
    const source = objectRecord(candidate);
    const coordinate = persistedCoordinate(source?.coordinate);
    const flightId = typeof source?.flightId === 'string' ? source.flightId.trim() : '';
    if (!source || !flightId || flightId.length > 160 || !coordinate
      || typeof source.arrivalAt !== 'number' || !Number.isSafeInteger(source.arrivalAt) || source.arrivalAt < 0
      || (source.outcome !== 'found' && source.outcome !== 'missed')
      || typeof source.gasCollected !== 'number' || !Number.isSafeInteger(source.gasCollected) || source.gasCollected < 0
      || typeof source.scrapCollected !== 'number' || !Number.isSafeInteger(source.scrapCollected) || source.scrapCollected < 0
      || (source.outcome === 'missed' && (source.gasCollected !== 0 || source.scrapCollected !== 0))) continue;
    byFlightId.set(flightId, {
      id: createGasExtractionArrivalReportId(flightId),
      flightId,
      coordinate,
      arrivalAt: source.arrivalAt,
      outcome: source.outcome,
      gasCollected: source.gasCollected,
      scrapCollected: source.scrapCollected,
    });
  }
  return [...byFlightId.values()].slice(-500);
}

function persistedCoordinate(value: unknown, minPosition = 1): UniverseCoordinate | undefined {
  const source = objectRecord(value);
  if (!source) return undefined;
  const { galaxy, system, position } = source;
  if (![galaxy, system].every((item) => typeof item === 'number' && Number.isSafeInteger(item) && item >= 1)
    || typeof position !== 'number' || !Number.isSafeInteger(position) || position < minPosition
    || (system as number) > SYSTEM_COUNT || (position as number) > POSITION_COUNT) return undefined;
  return { galaxy: galaxy as number, system: system as number, position: position as number };
}

function createAsteroidSimulationMigrationBaseline(now: number, galaxyCount: number): UniverseAsteroidSimulationState {
  const timestamp = Number.isSafeInteger(now) && now >= 0 ? now : Date.now();
  const baseline = createUniverseAsteroidSimulationState(timestamp, galaxyCount);
  return {
    ...baseline,
    asteroids: baseline.asteroids.map((asteroid) => initializeAsteroidGasState({
      ...asteroid,
      // Projected legacy asteroids have no pre-feature gas history. Start the
      // new accrual clock at migration time rather than at their spawn time.
      gasUpdatedAt: timestamp,
      gasRemainder: 0,
    }, timestamp)),
  };
}

const LEGACY_ASTEROID_GAS_RATE_MIGRATIONS: Readonly<Record<number, number>> = {
  2_500: 25_000,
  10_000: 100_000,
  25_000: 250_000,
};

function migrateAsteroidSimulation(
  value: unknown,
  now: number,
  migrateLegacyGasRates: boolean,
  galaxyCount: number,
): UniverseAsteroidSimulationState {
  const source = objectRecord(value);
  if (!source || source.version !== 1
    || typeof source.processedThroughAt !== 'number' || !Number.isSafeInteger(source.processedThroughAt) || source.processedThroughAt < 0
    || typeof source.nextSpawnIndex !== 'number' || !Number.isSafeInteger(source.nextSpawnIndex) || source.nextSpawnIndex < 0
    || !Array.isArray(source.asteroids)) {
    return createAsteroidSimulationMigrationBaseline(now, galaxyCount);
  }
  const seenSpawnIndices = new Set<number>();
  const asteroids: UniverseAsteroidRuntimeState[] = source.asteroids.flatMap((candidate) => {
    const asteroid = objectRecord(candidate);
    if (!asteroid || typeof asteroid.spawnIndex !== 'number' || !Number.isSafeInteger(asteroid.spawnIndex) || asteroid.spawnIndex < 0
      || asteroid.spawnIndex >= (source.nextSpawnIndex as number)
      || seenSpawnIndices.has(asteroid.spawnIndex)) return [];
    const coordinate = persistedCoordinate(asteroid.coordinate);
    const counters = [asteroid.spawnedAt, asteroid.movementIndex, asteroid.previousMoveAt, asteroid.nextMoveAt, asteroid.gasYield];
    if (!coordinate || !counters.every((item) => typeof item === 'number' && Number.isSafeInteger(item) && item >= 0)
      || (asteroid.movementIndex as number) < 0
      || (asteroid.nextMoveAt as number) < (asteroid.previousMoveAt as number)) return [];
    const savedNextCoordinate = asteroid.nextCoordinate === undefined ? undefined : persistedCoordinate(asteroid.nextCoordinate);
    if (asteroid.nextCoordinate !== undefined && !savedNextCoordinate) return [];
    const nextCoordinate = advanceUniverseAsteroidCoordinate(coordinate, 1, galaxyCount) ?? undefined;
    seenSpawnIndices.add(asteroid.spawnIndex);
    return [initializeAsteroidGasState({
      spawnIndex: asteroid.spawnIndex,
      spawnedAt: asteroid.spawnedAt as number,
      movementIndex: asteroid.movementIndex as number,
      previousMoveAt: asteroid.previousMoveAt as number,
      nextMoveAt: asteroid.nextMoveAt as number,
      ...(nextCoordinate ? { nextCoordinate } : {}),
      gasYield: asteroid.gasYield as number,
      coordinate,
      ...(typeof asteroid.gasRatePerHour === 'number'
        ? {
          gasRatePerHour: migrateLegacyGasRates
            ? LEGACY_ASTEROID_GAS_RATE_MIGRATIONS[asteroid.gasRatePerHour] ?? asteroid.gasRatePerHour
            : asteroid.gasRatePerHour,
        }
        : {}),
      ...(typeof asteroid.gasUpdatedAt === 'number' ? { gasUpdatedAt: asteroid.gasUpdatedAt } : {}),
      ...(typeof asteroid.gasRemainder === 'number' ? { gasRemainder: asteroid.gasRemainder } : {}),
    }, now)];
  });
  return {
    version: 1,
    processedThroughAt: source.processedThroughAt,
    nextSpawnIndex: source.nextSpawnIndex,
    asteroids,
  };
}

function migrateAsteroidDebris(value: unknown, activeSpawnIndices: ReadonlySet<number>): Record<string, number> {
  const source = objectRecord(value);
  if (!source) return {};
  return Object.fromEntries(Object.entries(source).flatMap(([spawnIndex, amount]) => {
    if (!/^\d+$/.test(spawnIndex) || !Number.isSafeInteger(Number(spawnIndex))
      || typeof amount !== 'number' || !Number.isSafeInteger(amount) || amount < 0
      || !activeSpawnIndices.has(Number(spawnIndex))) return [];
    return [[String(Number(spawnIndex)), amount]];
  }));
}

function migrateRecyclerArrivalReports(value: unknown): RecyclerArrivalReport[] {
  if (!Array.isArray(value)) return [];
  const byFlightId = new Map<string, RecyclerArrivalReport>();
  for (const candidate of value) {
    const source = objectRecord(candidate);
    // Position 0 is the Sun (recyclers sent to Sun debris).
    const coordinate = persistedCoordinate(source?.coordinate, 0);
    if (!source || typeof source.flightId !== 'string' || !source.flightId.trim()
      || source.flightId.length > 160 || !coordinate
      || typeof source.arrivedAtMs !== 'number' || !Number.isSafeInteger(source.arrivedAtMs) || source.arrivedAtMs < 0
      || typeof source.collectedDebris !== 'number' || !Number.isSafeInteger(source.collectedDebris) || source.collectedDebris < 0
      || typeof source.remainingOrbitalDebris !== 'number' || !Number.isSafeInteger(source.remainingOrbitalDebris) || source.remainingOrbitalDebris < 0) continue;
    const flightId = source.flightId.trim();
    byFlightId.set(flightId, {
      id: `recycler-arrival:${flightId}`,
      flightId,
      coordinate,
      arrivedAtMs: source.arrivedAtMs,
      collectedDebris: source.collectedDebris,
      remainingOrbitalDebris: source.remainingOrbitalDebris,
    });
  }
  return [...byFlightId.values()];
}

function nonNegativeNumberOr(value: unknown, fallback: number): number {
  const resolved = numberOr(value, fallback);
  return Math.max(0, resolved);
}

function createResourceClockEntry(now: number): ResourceClockEntry {
  const safeNow = nonNegativeNumberOr(now, Date.now());
  return {
    lastReconciledAt: safeNow,
    remainder: { metal: 0, minerals: 0, gas: 0, energy: 0 },
  };
}

function createResourceClock(now: number, planetIds: readonly string[] = ['helion-01']): ResourceClock {
  const entry = createResourceClockEntry(now);
  return {
    ...entry,
    byPlanet: Object.fromEntries(planetIds.map((planetId) => [planetId, { ...entry, remainder: { ...entry.remainder } }])) as Record<string, ResourceClockEntry>,
  };
}

function migrateResourceClockEntry(value: unknown, now: number, fallback?: ResourceClockEntry): ResourceClockEntry {
  const source = value && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown>
    : {};
  const safeNow = nonNegativeNumberOr(now, Date.now());
  const rawLast = numberOr(source.lastReconciledAt, fallback?.lastReconciledAt ?? safeNow);
  const lastReconciledAt = Math.min(safeNow, Math.max(0, rawLast));
  const rawRemainder = source.remainder && typeof source.remainder === 'object' && !Array.isArray(source.remainder)
    ? source.remainder as Record<string, unknown>
    : {};
  const remainder = (key: keyof ResourceClock['remainder']) => {
    const resolved = numberOr(rawRemainder[key], fallback?.remainder[key] ?? 0);
    return Math.min(0.999_999_999, Math.max(0, resolved));
  };
  return {
    lastReconciledAt,
    remainder: {
      metal: remainder('metal'),
      minerals: remainder('minerals'),
      gas: remainder('gas'),
      // Legacy clock field retained for save compatibility; energy has no
      // passive runtime income yet.
      energy: 0,
    },
  };
}

function migrateResourceClock(value: unknown, now: number, planetIds: readonly string[], aliasPlanetId = 'helion-01'): ResourceClock {
  const source = value && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown>
    : {};
  const legacy = migrateResourceClockEntry(source, now);
  const rawByPlanet = source.byPlanet && typeof source.byPlanet === 'object' && !Array.isArray(source.byPlanet)
    ? source.byPlanet as Record<string, unknown>
    : source.planets && typeof source.planets === 'object' && !Array.isArray(source.planets)
      ? source.planets as Record<string, unknown>
      : {};
  const byPlanet = Object.fromEntries(planetIds.map((planetId) => [
    planetId,
    migrateResourceClockEntry(rawByPlanet[planetId], now, legacy),
  ])) as Record<string, ResourceClockEntry>;
  const alias = byPlanet[aliasPlanetId] ?? legacy;
  return { ...alias, byPlanet };
}

function normalizeStoredResource(value: unknown, fallback: number, capacity: number): number {
  const candidate = value === undefined ? fallback : nonNegativeNumberOr(value, 0);
  return Math.min(Math.max(0, capacity), candidate);
}

function normalizePlanetResources(
  value: unknown,
  fallback: PlanetResources,
  capacities?: ReturnType<typeof getStorageCapacities>,
): PlanetResources {
  const source = value && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown>
    : {};
  return {
    metal: Math.min(capacities?.metal ?? Number.POSITIVE_INFINITY, nonNegativeNumberOr(source.metal, fallback.metal)),
    minerals: Math.min(capacities?.minerals ?? Number.POSITIVE_INFINITY, nonNegativeNumberOr(source.minerals, fallback.minerals)),
    gas: Math.min(capacities?.gas ?? Number.POSITIVE_INFINITY, nonNegativeNumberOr(source.gas, fallback.gas)),
  };
}

function createDefaultFlightState(): FlightState {
  return { records: [], requestIndex: {} };
}

const PERSISTED_FLIGHT_MISSIONS = new Set<MissionId>([
  'pirate-recon',
  'pirate-elimination',
  'pirate-raid',
  'expedition',
  'exploration-recon',
  'transport',
  'aid',
  'espionage',
  'attack',
  'deployment',
  'colonize',
  'recycle',
  'gas',
  'sun-support',
  'sun-attack',
  'space-flight',
]);
const PERSISTED_FLIGHT_PHASES = new Set<FlightPhase>([
  'outbound',
  'returning',
  'arrived',
  'completed',
  'failed',
]);
const PERSISTED_FLIGHT_COMPLETION_REASONS = new Set<FlightCompletionReason>([
  'normal',
  'normal-return',
  'recalled',
  'colonized',
  'target-occupied',
  'target-unavailable',
  'arrived',
  'deployed',
  'spy-destroyed',
  'origin-destroyed',
  'mission-failed',
]);
const PERSISTED_FLIGHT_DESTINATION_KINDS = new Set<FlightDestination['kind']>([
  'coordinate',
  'planet',
  'operation',
  'space',
]);
const PERSISTED_UNIVERSE_OBJECT_KINDS = new Set<UniverseObjectKind>([
  'empty',
  'player',
  'npc',
  'uninhabited',
  'unique',
  'pirate',
  'anomaly',
  'asteroid',
]);
const PERSISTED_TARGET_RELATIONS = new Set<TargetRelation>(['self', 'ally', 'enemy', 'neutral']);
const PERSISTED_CARGO_STATES = new Set<TransportCargoState>(['loaded', 'delivered', 'voided', 'returned']);

function isFinitePersistedNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function isNonNegativeInteger(value: unknown): value is number {
  return isFinitePersistedNumber(value) && Number.isInteger(value) && value >= 0;
}

function isNonEmptyPersistedString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

type PersistedOverpopulationState = OverpopulationState & {
  initialPopulation?: number;
  initialCapacity?: number;
  removedShips?: Array<{ shipId: ShipId; count: number }>;
};

function migrateOverpopulationState(value: unknown, now: number): PersistedOverpopulationState | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined;
  const source = value as Record<string, unknown>;
  if (source.blocked !== true) return undefined;
  const numberField = (key: string, fallback = 0) => {
    const candidate = source[key];
    return isFinitePersistedNumber(candidate) ? Math.max(0, Math.floor(candidate)) : fallback;
  };
  const episodeStartedAt = numberField('episodeStartedAt', Math.max(0, Math.floor(now)));
  const initialPopulation = isFinitePersistedNumber(source.initialPopulation)
    ? Math.max(0, Math.floor(source.initialPopulation))
    : undefined;
  const initialCapacity = isFinitePersistedNumber(source.initialCapacity)
    ? Math.max(0, Math.floor(source.initialCapacity))
    : undefined;
  const ordinaryShipIds = new Set<string>(SHIP_IDS); // includes satellites burned by overpopulation
  const removedShipCounts = new Map<ShipId, number>();
  if (Array.isArray(source.removedShips)) {
    source.removedShips.forEach((candidate) => {
      const loss = objectRecord(candidate);
      if (!loss || typeof loss.shipId !== 'string' || !ordinaryShipIds.has(loss.shipId)
        || !isFinitePersistedNumber(loss.count) || loss.count <= 0) return;
      const count = Math.floor(loss.count);
      if (count > 0) {
        const shipId = loss.shipId as ShipId;
        removedShipCounts.set(shipId, (removedShipCounts.get(shipId) ?? 0) + count);
      }
    });
  }
  const removedShips = removedShipCounts.size > 0
    ? [...removedShipCounts].map(([shipId, count]) => ({ shipId, count }))
    : undefined;
  const reason = source.lastResolutionReason === 'resolved' || source.lastResolutionReason === 'no-eligible-units'
    ? source.lastResolutionReason
    : undefined;
  return {
    episodeStartedAt,
    initialExcess: numberField('initialExcess'),
    scheduledBurnPool: numberField('scheduledBurnPool'),
    burnedPopulation: numberField('burnedPopulation'),
    lastReconciledAt: numberField('lastReconciledAt', episodeStartedAt),
    blocked: true,
    ...(initialPopulation !== undefined ? { initialPopulation } : {}),
    ...(initialCapacity !== undefined ? { initialCapacity } : {}),
    ...(removedShips ? { removedShips } : {}),
    ...(reason ? { lastResolutionReason: reason } : {}),
  };
}

function coordinatesMatch(left: unknown, right: unknown): boolean {
  if (!isFlightCoordinate(left) || !isFlightCoordinate(right)) return false;
  return left.galaxy === right.galaxy
    && left.system === right.system
    && left.position === right.position;
}

function isValidPersistedSpaceFlightDuration(durationMs: number, mode: RuntimeMode): boolean {
  const minimumMs = 5 * 60_000;
  const maximumMs = (11 * 60 + 59) * 60_000;
  if (mode === 'production') {
    return durationMs >= minimumMs
      && durationMs <= maximumMs
      && durationMs % 60_000 === 0;
  }

  return TEST_TIME_SCALE_OPTIONS.some((scale) => {
    const requestedMinutes = Math.round(durationMs * scale / 60_000);
    return requestedMinutes >= 5
      && requestedMinutes <= 11 * 60 + 59
      && Math.round(requestedMinutes * 60_000 / scale) === durationMs;
  });
}

const PERSISTED_AID_RESOURCES = new Set(['metal', 'minerals', 'gas', 'debris']);
const PERSISTED_AID_SHIPS = new Set(['transporter', 'mega-transporter']);

/** Alliance aid flights: bound to a request, one resource, cargo ships only; NPC senders exist in Test Mode only. */
function isPersistedAidFlight(
  item: Record<string, unknown>,
  mode: RuntimeMode,
  shipEntries: Array<[string, unknown]>,
): boolean {
  const aid = item.aid;
  if (!aid || typeof aid !== 'object' || Array.isArray(aid)) return false;
  const snapshot = aid as Record<string, unknown>;
  if (!isNonEmptyPersistedString(snapshot.requestId)
    || !isNonEmptyPersistedString(snapshot.allianceId)
    || !isNonEmptyPersistedString(snapshot.senderOwnerId)
    || !isNonEmptyPersistedString(snapshot.recipientOwnerId)
    || snapshot.senderOwnerId === snapshot.recipientOwnerId
    || !PERSISTED_AID_RESOURCES.has(String(snapshot.resource))) return false;
  const cargo = normalizePersistedTransportCargo(item.cargo);
  if (!cargo || item.cargoState === undefined) return false;
  const resource = snapshot.resource as keyof typeof cargo;
  if ((Object.keys(cargo) as Array<keyof typeof cargo>).some((key) => key !== resource && cargo[key] > 0)) return false;
  if (snapshot.creditedUnits !== undefined
    && (!isNonNegativeInteger(snapshot.creditedUnits) || snapshot.creditedUnits > cargo[resource])) return false;
  if (shipEntries.length === 0 || shipEntries.some(([shipId]) => !PERSISTED_AID_SHIPS.has(shipId))) return false;
  if (Object.keys((item.selectedCommanders ?? {}) as Record<string, unknown>).length > 0) return false;
  const destination = item.destination as Record<string, unknown> | undefined;
  if (!destination || destination.kind !== 'planet'
    || !isNonEmptyPersistedString(item.destinationPlanetId)
    || (item.targetRelation !== 'ally' && item.targetRelation !== 'self')) return false;
  if (item.ownerSide === 'npc') {
    if (isNonEmptyPersistedString(item.ownerId)) return mode === 'production'
      && snapshot.senderOwnerId === item.ownerId && String(item.requestId).startsWith('npc-autonomy:')
      && (item.targetRelation === 'ally' || item.targetRelation === 'self');
    return mode === 'test'
      && snapshot.senderOwnerId === TEST_ALLY_OWNER_ID
      && String(item.requestId).startsWith('aid-npc:')
      && item.targetRelation === 'self';
  }
  return item.ownerSide === undefined || item.ownerSide === 'player';
}

/**
 * Flight records are consumed by reconciliation as executable state, not as
 * optional UI history. Reject incomplete nested records at the persistence
 * boundary so a damaged save cannot reserve ships forever or strand an
 * outbound flight whose timers/coordinates are missing.
 */
function isPersistedFlightRecord(value: unknown, mode: RuntimeMode): value is FlightRecord {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const item = value as Record<string, unknown>;
  const isSpaceFlight = item.missionId === 'space-flight';
  const autonomousNpc = item.ownerSide === 'npc' && isNonEmptyPersistedString(item.ownerId);
  if (item.ownerId !== undefined && !isNonEmptyPersistedString(item.ownerId)) return false;
  if (item.npcReturnCreditedAt !== undefined && (item.ownerSide !== 'npc' || !isFinitePersistedNumber(item.npcReturnCreditedAt))) return false;
  if (!isNonEmptyPersistedString(item.id)
    || !isNonEmptyPersistedString(item.requestId)
    || !isNonEmptyPersistedString(item.originPlanetId)
    || !PERSISTED_FLIGHT_MISSIONS.has(item.missionId as MissionId)
    || !PERSISTED_FLIGHT_PHASES.has(item.phase as FlightPhase)
    || !isFlightCoordinate(item.originCoordinate)
    || !isFlightCoordinate(item.destinationCoordinate)
    || !isNonNegativeInteger(item.populationReserved)
    || !isFinitePersistedNumber(item.routeDistance)
    || (isSpaceFlight ? item.routeDistance !== 0 : item.routeDistance <= 0)
    || !isFinitePersistedNumber(item.effectiveSpeed)
    || (isSpaceFlight ? item.effectiveSpeed !== 0 : item.effectiveSpeed <= 0)
    || !isFinitePersistedNumber(item.oneWayDurationMs)
    || item.oneWayDurationMs <= 0
    || !isFinitePersistedNumber(item.departedAt)
    || !isFinitePersistedNumber(item.arrivalAt)
    || item.arrivalAt <= item.departedAt
    || !isFinitePersistedNumber(item.gasCost)
    || item.gasCost < 0
    || (isSpaceFlight && item.gasCost !== 100)) return false;

  if (item.missionId === 'sun-attack' || item.missionId === 'sun-support') return isPersistedSunFlight(item, mode);

  if ((item.ownerSide !== undefined && item.ownerSide !== 'player' && item.ownerSide !== 'bot01' && item.ownerSide !== 'npc' && item.ownerSide !== 'pirate')
    || (item.ownerSide === 'bot01' && item.missionId !== 'attack' && !(mode === 'test' && item.missionId === 'expedition'))
    || (item.ownerSide === 'npc' && !autonomousNpc && item.missionId !== 'expedition' && item.missionId !== 'aid' && !(item.missionId === 'attack' && item.explorationAttack === true))
    || (item.ownerSide === 'pirate' && item.missionId !== 'pirate-raid')
    || (item.missionId === 'pirate-raid' && item.ownerSide !== 'pirate')) return false;

  if (item.operationId !== undefined && !isNonEmptyPersistedString(item.operationId)) return false;
  if (item.ownerSide === 'bot01' && item.missionId === 'expedition' && (
      mode !== 'test' || !String(item.requestId).startsWith('bot01-exploration:')
      || !['aegis','synod','veyra'].includes(String(item.explorationFactionId)) || item.targetRelation !== 'neutral'
      || item.gasCost !== 0)) return false;
  if (autonomousNpc && (mode !== 'production' || !String(item.requestId).startsWith('npc-autonomy:'))) return false;
  if (item.ownerSide === 'npc' && !autonomousNpc && item.missionId !== 'aid' && (mode !== 'production' || !String(item.requestId).startsWith('npc-exploration:')
    || !['aegis','synod','veyra'].includes(String(item.explorationFactionId))
    || item.targetRelation !== 'neutral' || item.gasCost !== 0)) return false;
  if ((item.missionId === 'expedition' || item.missionId === 'exploration-recon')
    && (!isNonEmptyPersistedString(item.operationId) || !/^(unique|anomaly):\d+:/.test(item.operationId)
      || (item.missionId === 'expedition' && !isNonNegativeInteger(item.explorationLaunchResourcePoints)))) return false;
  if (item.spyMissionId !== undefined && !isNonEmptyPersistedString(item.spyMissionId)) return false;
  if (item.destinationPlanetId !== undefined && !isNonEmptyPersistedString(item.destinationPlanetId)) return false;
  if (item.destinationOwnerId !== undefined && !isNonEmptyPersistedString(item.destinationOwnerId)) return false;
  if (item.targetRelation !== undefined && !PERSISTED_TARGET_RELATIONS.has(item.targetRelation as TargetRelation)) return false;
  if (item.cargoState !== undefined && !PERSISTED_CARGO_STATES.has(item.cargoState as TransportCargoState)) return false;
  if (item.cargoResolvedAt !== undefined && !isFinitePersistedNumber(item.cargoResolvedAt)) return false;
  if (item.bot01ReturnCreditedAt !== undefined
    && (!isFinitePersistedNumber(item.bot01ReturnCreditedAt) || item.ownerSide !== 'bot01')) return false;
  const selectedShips = item.selectedShips;
  if (!selectedShips || typeof selectedShips !== 'object' || Array.isArray(selectedShips)) return false;
  const shipEntries = Object.entries(selectedShips);
  if (item.missionId === 'transport') {
    const cargo = normalizePersistedTransportCargo(item.cargo);
    if (!cargo) return false;
    if (item.targetRelation === undefined || item.destinationPlanetId === undefined) return false;
    if (item.cargoState === undefined) return false;
  }
  if (item.missionId === 'aid' && !isPersistedAidFlight(item, mode, shipEntries)) return false;
  if (item.aid !== undefined && item.missionId !== 'aid') return false;
  if (item.missionId === 'recycle') {
    const cargo = normalizePersistedTransportCargo(item.cargo);
    if (!cargo
      || !isNonNegativeInteger(item.recycleCapacity)
      || item.recycleCapacity <= 0
      || item.cargoState === undefined
      || item.targetKind === undefined
      || !['player', 'npc', 'uninhabited', 'unique', 'pirate', 'anomaly', 'empty'].includes(String(item.targetKind))
      || shipEntries.length === 0
      || shipEntries.some(([shipId]) => shipId !== 'recycler')
      || Object.values((item.selectedCommanders ?? {}) as Record<string, unknown>).some((quantity) => Number(quantity) > 0)) return false;
  }
  if (item.missionId === 'gas') {
    const cargo = normalizePersistedTransportCargo(item.cargo);
    if (!cargo
      || !isNonNegativeInteger(item.gasCapacity)
      || item.gasCapacity <= 0
      || item.cargoState === undefined
      || item.targetKind !== 'asteroid'
      || shipEntries.length === 0
      || shipEntries.some(([shipId]) => shipId !== 'recycler')
      || Object.keys((item.selectedCommanders ?? {}) as Record<string, unknown>).length > 0) return false;
  }
  if (isSpaceFlight) {
    const cargo = normalizePersistedTransportCargo(item.cargo);
    const selectedCommanders = item.selectedCommanders as Record<string, unknown> | undefined;
    const hasCommanders = Object.values(selectedCommanders ?? {}).some((quantity) => isNonNegativeInteger(quantity) && quantity > 0);
    const hasShips = shipEntries.some(([, quantity]) => isNonNegativeInteger(quantity) && quantity > 0);
    if (!cargo
      || item.ownerSide === 'bot01'
      || !isValidPersistedSpaceFlightDuration(item.oneWayDurationMs, mode)
      || !coordinatesMatch(item.originCoordinate, item.destinationCoordinate)
      || item.destinationPlanetId !== undefined
      || item.targetRelation !== undefined
      || item.cargoState === undefined
      || !['loaded', 'returned', 'voided'].includes(String(item.cargoState))
      || ((item.cargoState === 'returned' || item.cargoState === 'voided') && item.cargoResolvedAt === undefined)
      || (item.cargoState === 'loaded' && item.cargoResolvedAt !== undefined)
      || shipEntries.some(([shipId]) => shipId === 'solar-satellite')
      || (!hasShips && !hasCommanders)) return false;
  }
  if (item.targetKind !== undefined && !PERSISTED_UNIVERSE_OBJECT_KINDS.has(item.targetKind as UniverseObjectKind)) return false;
  if (item.completionReason !== undefined
    && !PERSISTED_FLIGHT_COMPLETION_REASONS.has(item.completionReason as FlightCompletionReason)) return false;
  for (const timestamp of ['returnAt', 'recalledAt', 'arrivedAt', 'completedAt'] as const) {
    if (item[timestamp] !== undefined && !isFinitePersistedNumber(item[timestamp])) return false;
  }

  const destination = item.destination;
  if (!destination || typeof destination !== 'object' || Array.isArray(destination)) return false;
  const destinationRecord = destination as Record<string, unknown>;
  if (item.explorationAttack !== undefined && item.explorationAttack !== true) return false;
  if (item.explorationAttack === true
    && (item.missionId !== 'attack' || item.ownerSide === 'bot01'
      || destinationRecord.kind !== 'coordinate'
      || !isNonEmptyPersistedString(item.operationId)
      || !/^(unique|anomaly):\d+:/.test(item.operationId)
      || !isNonNegativeInteger(item.explorationLaunchResourcePoints)
      || (item.targetKind !== 'unique' && item.targetKind !== 'anomaly'))) return false;

  if (!PERSISTED_FLIGHT_DESTINATION_KINDS.has(destinationRecord.kind as FlightDestination['kind'])
    || !coordinatesMatch(destinationRecord.coordinate, item.destinationCoordinate)) return false;
  if (item.missionId === 'exploration-recon') {
    if (destinationRecord.kind !== 'coordinate'
      || (item.targetKind !== 'unique' && item.targetKind !== 'anomaly')
      || shipEntries.length !== 1 || shipEntries[0][0] !== 'spy-probe' || shipEntries[0][1] !== 1
      || Object.values(item.selectedCommanders ?? {}).some(value => Number(value) > 0)) return false;
  }
  if (isSpaceFlight && destinationRecord.kind !== 'space') return false;
  if (item.missionId === 'gas' && destinationRecord.kind !== 'coordinate') return false;
  if (destinationRecord.kind === 'planet') {
    if (!isNonEmptyPersistedString(destinationRecord.planetId)
      || item.destinationPlanetId !== destinationRecord.planetId) return false;
  } else if (item.destinationPlanetId !== undefined && item.missionId !== 'transport') {
    return false;
  }
  if (destinationRecord.kind === 'space' && !isSpaceFlight) return false;
  if (destinationRecord.kind === 'operation') {
    if (!isNonEmptyPersistedString(destinationRecord.operationId)
      || item.operationId !== destinationRecord.operationId) return false;
  }

  // A hull type wiped out in battle may remain in the survivor manifest as
  // zero; that is a legitimate record, never a reason to drop the fleet.
  for (const [shipId, quantity] of shipEntries) {
    if (!SHIP_IDS.includes(shipId as (typeof SHIP_IDS)[number])
      || !isNonNegativeInteger(quantity)) return false;
  }
  if (item.phase === 'outbound' && shipEntries.length > 0 && !shipEntries.some(([, quantity]) => Number(quantity) > 0)
    && !Object.values((item.selectedCommanders ?? {}) as Record<string, unknown>).some((quantity) => Number(quantity) > 0)) return false;
  if (item.selectedCommanders !== undefined) {
    if (!item.selectedCommanders || typeof item.selectedCommanders !== 'object' || Array.isArray(item.selectedCommanders)) return false;
    for (const [commanderId, quantity] of Object.entries(item.selectedCommanders)) {
      if (!COMMANDER_IDS.includes(commanderId as (typeof COMMANDER_IDS)[number])
        || !isNonNegativeInteger(quantity)
        || quantity <= 0) return false;
    }
  }
  if (shipEntries.length === 0) {
    const selectedCommanders = item.selectedCommanders as Record<string, unknown> | undefined;
    const hasSelectedCommander = Object.values(selectedCommanders ?? {})
      .some((quantity) => isNonNegativeInteger(quantity) && quantity > 0);
    const hasValidCommanderOnlyDeployment = item.missionId === 'deployment'
      && hasSelectedCommander;
    const hasValidCommanderOnlySpaceFlight = isSpaceFlight
      && hasSelectedCommander;
    const hasValidCommanderOnlyExpedition = item.missionId === 'expedition'
      && hasSelectedCommander;
    const hasValidCommanderOnlyExplorationAttack = item.missionId === 'attack'
      && item.explorationAttack === true
      && hasSelectedCommander;
    // A resolved battle can destroy every ship in a flight. Keep that terminal
    // record for replay/history; it no longer reserves or returns any units.
    const terminalWreck = (item.phase === 'completed' || item.phase === 'failed')
      && item.completionReason === 'mission-failed'
      && (item.explorationAttack === true || item.missionId === 'expedition' && item.attackSnapshot !== undefined);
    // An autonomous NPC pirate hunt carries its survivors in the flight; when
    // the pirates destroy them all, the resolved flight still flies home empty
    // and completes. Dropping it on load made a reloaded catch-up diverge.
    const wreckedNpcPirateHunt = autonomousNpc && item.missionId === 'pirate-elimination'
      && item.attackResolution !== undefined
      && (item.phase === 'returning' || item.phase === 'completed' || item.phase === 'failed');
    if (!hasValidCommanderOnlyDeployment && !hasValidCommanderOnlySpaceFlight
      && !hasValidCommanderOnlyExpedition && !hasValidCommanderOnlyExplorationAttack
      && item.missionId !== 'pirate-raid' && !terminalWreck && !wreckedNpcPirateHunt) return false;
  }
  if (item.selectedCommanderLevels !== undefined) {
    if (!item.selectedCommanderLevels || typeof item.selectedCommanderLevels !== 'object' || Array.isArray(item.selectedCommanderLevels)) return false;
    for (const [commanderId, level] of Object.entries(item.selectedCommanderLevels)) {
      if (!COMMANDER_IDS.includes(commanderId as (typeof COMMANDER_IDS)[number])
        || !isNonNegativeInteger(level)) return false;
    }
  }
  if (item.missionId === 'deployment') {
    if (destinationRecord.kind !== 'planet'
      || !isNonEmptyPersistedString(item.destinationPlanetId)
      || item.destinationPlanetId !== destinationRecord.planetId
      || item.targetRelation !== 'self'
      || shipEntries.some(([shipId]) => shipId === 'solar-satellite')) return false;
    const selectedCommanders = item.selectedCommanders as Record<string, unknown> | undefined;
    const commanderLevels = item.selectedCommanderLevels as Record<string, unknown> | undefined;
    if (Object.entries(selectedCommanders ?? {}).some(([commanderId, quantity]) =>
      Number(quantity) > 0 && !isNonNegativeInteger(commanderLevels?.[commanderId]))) return false;
  }
  if (item.missionId === 'espionage') {
    if (!isNonEmptyPersistedString(item.spyMissionId)
      || destinationRecord.kind !== 'planet'
      || item.destinationPlanetId !== destinationRecord.planetId
      || (item.targetRelation !== 'enemy' && item.targetRelation !== 'neutral')
      || shipEntries.length !== 1
      || shipEntries[0][0] !== 'spy-probe'
      || shipEntries[0][1] !== 1) return false;
  }
  if (item.missionId === 'pirate-raid') {
    const raid = normalizePirateRaidSnapshot(item.pirateRaidSnapshot);
    if (!raid || item.pirateSnapshot !== undefined
      || destinationRecord.kind !== 'planet' || item.targetRelation !== 'enemy'
      || !isNonEmptyPersistedString(item.destinationPlanetId)
      || item.destinationPlanetId !== destinationRecord.planetId
      || item.destinationPlanetId !== raid.targetPlanetId
      || Object.keys(item.selectedShips as Record<string,unknown>).length !== 0
      || Object.keys(item.selectedCommanders ?? {}).length !== 0
      || item.gasCost !== 0
      || item.requestId !== `pirate-raid:${raid.ownerId}:${raid.contactCycleKey}`
      || item.id !== `flight-${item.requestId}`
      || item.departedAt !== raid.checkAt
      || item.destinationOwnerId !== raid.ownerId
    ) return false;
  }
  if (item.missionId === 'pirate-recon' || item.missionId === 'pirate-elimination') {
    if (item.ownerSide === 'bot01' || destinationRecord.kind !== 'coordinate'
      || item.targetKind !== 'pirate' || item.targetRelation !== 'neutral'
      || !isPirateMissionSnapshot(item.pirateSnapshot, item.missionId)) return false;
    const pirate = item.pirateSnapshot;
    if (!coordinatesMatch(pirate.coordinate, destinationRecord.coordinate)) return false;
    if (item.departedAt < pirate.startAt || item.departedAt >= pirate.expiresAt) return false;
    if (item.missionId === 'pirate-recon' && (pirate.reconMission?.missionId !== item.id
      || pirate.reconMission.dispatchedAt !== item.departedAt)) return false;
    if (item.missionId === 'pirate-recon' && (shipEntries.length !== 1
      || shipEntries[0][0] !== 'spy-probe' || shipEntries[0][1] !== 1
      || Object.values((item.selectedCommanders ?? {}) as Record<string, number>).some((count) => count > 0))) return false;
  }
  if (item.missionId === 'pirate-raid' && item.attackResolution !== undefined) {
    const resolved = item.attackResolution as Record<string,unknown> | null;
    if (!resolved || typeof resolved !== 'object'
      || !isNonEmptyPersistedString(resolved.reportId)
      || resolved.reportId !== `battle-pirate-raid-${item.id}`
      || !isFinitePersistedNumber(resolved.resolvedAt)
      || !isNonNegativeInteger(resolved.debris)
      || resolved.planetDestroyed === true
      || !resolved.loot || typeof resolved.loot !== 'object'
      || ['metal','minerals','gas','debris'].some((key) =>
        !isNonNegativeInteger((resolved.loot as Record<string, unknown>)[key])))
      return false;
  }
  if (item.missionId === 'attack' || item.missionId === 'pirate-elimination'
    || item.missionId === 'expedition' && item.attackSnapshot !== undefined) {
    const bot01Incoming = item.ownerSide === 'bot01';
    if (item.missionId === 'attack' && item.explorationAttack !== true && (destinationRecord.kind !== 'planet'
      || !isNonEmptyPersistedString(item.destinationPlanetId)
      || item.destinationPlanetId !== destinationRecord.planetId
      || (item.targetRelation !== 'enemy' && item.targetRelation !== 'neutral'
        && !(bot01Incoming && item.targetRelation === 'self'))
      || (bot01Incoming && (item.targetKind !== 'player'
        || item.targetRelation !== 'self'
        || !isNonEmptyPersistedString(item.destinationOwnerId)
        || !isNonNegativeInteger((selectedShips as Record<string, unknown>)['death-star'])
        || Number((selectedShips as Record<string, unknown>)['death-star']) <= 0
        || Object.hasOwn(selectedShips, 'solar-satellite'))))) return false;
    const snapshot = item.attackSnapshot;
    if (!snapshot || typeof snapshot !== 'object' || Array.isArray(snapshot)) return false;
    const attackSnapshot = snapshot as Record<string, unknown>;
    if (attackSnapshot.version !== 1
      || ![5, 8, 12].includes(attackSnapshot.maxRounds as number)
      || !['aegis', 'synod', 'veyra'].includes(String(attackSnapshot.attackerFactionId))
      || !Array.isArray(attackSnapshot.attackerPriority)
      || attackSnapshot.defenderPriority !== undefined && (!Array.isArray(attackSnapshot.defenderPriority)
        || attackSnapshot.defenderPriority.some((id) => !COMMANDER_IDS.includes(id as typeof COMMANDER_IDS[number]))
        || new Set(attackSnapshot.defenderPriority).size !== attackSnapshot.defenderPriority.length)) return false;
    if (item.missionId === 'pirate-elimination') {
      const technologies = objectRecord(attackSnapshot.attackerTechnologies);
      const shipLevels = objectRecord(attackSnapshot.attackerShipLevels);
      const commanderLevels = objectRecord(attackSnapshot.attackerCommanderLevels);
      if (!technologies || !shipLevels || !commanderLevels
        || Object.keys(technologies).some((id) => !COMBAT_TECHNOLOGIES.some((tech) => tech.id === id))
        || COMBAT_TECHNOLOGIES.some((tech) => !isNonNegativeInteger(technologies[tech.id]) || Number(technologies[tech.id]) > tech.maxLevel)
        || Object.entries(shipLevels).some(([id, level]) => ![...SHIP_IDS, ...COMMANDER_IDS].includes(id as typeof SHIP_IDS[number])
          || !isNonNegativeInteger(level) || Number(level) > getSpaceportUpgradeMaxLevel('ships'))
        || Object.entries(commanderLevels).some(([id, level]) => !COMMANDER_IDS.includes(id as typeof COMMANDER_IDS[number])
          || !isNonNegativeInteger(level) || Number(level) > getSpaceportUpgradeMaxLevel('commanders'))
        || attackSnapshot.attackerPriority.some((id) => !COMMANDER_IDS.includes(id as typeof COMMANDER_IDS[number]))
        || new Set(attackSnapshot.attackerPriority).size !== attackSnapshot.attackerPriority.length) return false;
    }
    if (item.attackResolution !== undefined) {
      const resolution = item.attackResolution;
      if (!resolution || typeof resolution !== 'object' || Array.isArray(resolution)) return false;
      const attackResolution = resolution as Record<string, unknown>;
      const loot = attackResolution.loot;
      if (!isNonEmptyPersistedString(attackResolution.reportId)
        || !isFinitePersistedNumber(attackResolution.resolvedAt)
        || !isNonNegativeInteger(attackResolution.debris)
        || !loot || typeof loot !== 'object' || Array.isArray(loot)) return false;
      const lootRecord = loot as Record<string, unknown>;
      if (!['metal', 'minerals', 'gas', 'debris'].every((key) => isNonNegativeInteger(lootRecord[key]))) return false;
      if (item.missionId === 'pirate-elimination' && (attackResolution.reportId !== `battle-pirate-${item.id}`
        || ['metal', 'minerals', 'gas', 'debris'].some((key) => lootRecord[key] !== 0))) return false;
      if (attackResolution.lootCreditedAt !== undefined && !isFinitePersistedNumber(attackResolution.lootCreditedAt)) return false;
    }
  }

  const phase = item.phase as FlightPhase;
  if (phase === 'returning' && (!isFinitePersistedNumber(item.returnAt) || item.returnAt < item.departedAt)) return false;
  if (phase === 'arrived' && !isFinitePersistedNumber(item.arrivedAt)) return false;
  if ((phase === 'completed' || phase === 'failed') && !isFinitePersistedNumber(item.completedAt)) return false;
  return true;
}

/**
 * Sun raid flights: a fixed-duration trip to a Sun (`operation` destination
 * `sun:G:S`) with a frozen side snapshot. NPC participants exist in Test Mode only.
 */
function isPersistedSunFlight(item: Record<string, unknown>, mode: RuntimeMode): boolean {
  // Autonomous NPC owners raid and defend Suns by the player's rules (production replay).
  const autonomousNpc = item.ownerSide === 'npc' && isNonEmptyPersistedString(item.ownerId)
    && mode === 'production' && String(item.requestId).startsWith('npc-autonomy:');
  if (item.ownerSide !== undefined && item.ownerSide !== 'player' && !autonomousNpc
    && !(mode === 'test' && (item.ownerSide === 'bot01' || item.ownerSide === 'npc'))) return false;
  const destination = objectRecord(item.destination);
  if (!destination || destination.kind !== 'operation' || typeof destination.operationId !== 'string'
    || !/^sun:\d+:\d+$/.test(destination.operationId) || item.operationId !== destination.operationId
    || !coordinatesMatch(destination.coordinate, item.destinationCoordinate)) return false;
  const snapshot = objectRecord(item.sunRaid);
  if (!snapshot || snapshot.version !== 1 || !isNonEmptyPersistedString(snapshot.raidId)
    || !isNonEmptyPersistedString(snapshot.ownerId) || !isCombatFactionId(snapshot.factionId)
    || snapshot.side !== (item.missionId === 'sun-attack' ? 'attacker' : 'defender')
    || !isNonNegativeInteger(snapshot.population)
    || !objectRecord(snapshot.technologies) || !objectRecord(snapshot.shipLevels)) return false;
  const ships = objectRecord(item.selectedShips);
  if (!ships) return false;
  for (const [shipId, quantity] of Object.entries(ships)) {
    if (!SHIP_IDS.includes(shipId as (typeof SHIP_IDS)[number]) || shipId === 'solar-satellite'
      || !isNonNegativeInteger(quantity)) return false;
  }
  for (const [commanderId, quantity] of Object.entries(objectRecord(item.selectedCommanders) ?? {})) {
    if (!COMMANDER_IDS.includes(commanderId as (typeof COMMANDER_IDS)[number]) || quantity !== 1) return false;
  }
  if (snapshot.commanderLevels !== undefined && !objectRecord(snapshot.commanderLevels)) return false;
  for (const shipId of Object.keys(ships)) if (['spy-probe', 'colonizer', 'recycler', 'transporter', 'mega-transporter'].includes(shipId) && ships[shipId]) return false;
  const phase = item.phase as FlightPhase;
  if (phase === 'returning' && (!isFinitePersistedNumber(item.returnAt) || item.returnAt < (item.departedAt as number))) return false;
  if (phase === 'arrived' && !isFinitePersistedNumber(item.arrivedAt)) return false;
  if ((phase === 'completed' || phase === 'failed') && !isFinitePersistedNumber(item.completedAt)) return false;
  return true;
}

function normalizePersistedFlightRecord(value: unknown): unknown {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return value;
  let source = value as Record<string, unknown>;
  // Report-only history: a damaged settlement is dropped, the flight stays.
  if (source.cargoSettlement !== undefined) {
    const { cargoSettlement: rawSettlement, ...rest } = source;
    const cargoSettlement = normalizePersistedCargoSettlement(rawSettlement);
    source = cargoSettlement ? { ...rest, cargoSettlement } : rest;
    value = source;
  }
  if (source.missionId !== 'transport' && source.missionId !== 'recycle' && source.missionId !== 'gas' && source.missionId !== 'space-flight') return value;
  const cargo = normalizePersistedTransportCargo(source.cargo);
  if (!cargo) return value;
  return { ...source, cargo };
}

/** Replay cursor as saved; a damaged world summary is dropped, the cursor stays. */
function migrateNpcReplayState(replay: NpcReplayState): NpcReplayState {
  const { summary: rawSummary, ...cursor } = replay;
  const summary = normalizeWorldCatchupSummary(rawSummary);
  return { version: 1, processedThroughAt: cursor.processedThroughAt, targetAt: cursor.targetAt, ...(summary ? { summary } : {}) };
}

function migrateFlightState(value: unknown, mode: RuntimeMode = 'test'): FlightState {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return createDefaultFlightState();
  const source = value as Record<string, unknown>;
  const records: FlightRecord[] = [];
  const seenIds = new Set<string>();
  const seenRequestIds = new Set<string>();
  if (Array.isArray(source.records)) {
    for (const rawCandidate of source.records) {
      const candidate = normalizePersistedFlightRecord(rawCandidate);
      if (!isPersistedFlightRecord(candidate, mode)) continue;
      if (mode === 'production' && candidate.ownerSide === 'bot01') continue;
      if (seenIds.has(candidate.id) || seenRequestIds.has(candidate.requestId)) continue;
      seenIds.add(candidate.id);
      seenRequestIds.add(candidate.requestId);
      records.push(candidate);
    }
  }
  // The index is derived from validated records. A stale or forged index must
  // never resurrect a dropped flight or point a request at another flight.
  const requestIndex = Object.fromEntries(records.map((record) => [record.requestId, record.id]));
  return { records, requestIndex };
}

function createDefaultAlliedPlanetState(
  mode: RuntimeMode,
  now: number,
  scienceLevels: ReturnType<typeof createDefaultScienceState>['levels'],
): AlliedPlanetState {
  const fixture = TEST_MODE_ALLY_PLANET_FIXTURE;
  const buildings = createCanonicalStartingBuildingLevels();
  if (mode === 'test') {
    buildings['metal-storage'] = 20;
    buildings['mineral-storage'] = 20;
    buildings['gas-storage'] = 20;
  }
  const planet: PlanetRuntime = {
    name: fixture.planet.name,
    skin: 'colonized',
    fleet: createEmptyFleetState(),
    defense: createEmptyDefenseState(),
    fleetProduction: createDefaultFleetProductionState(),
    repair: createDefaultRepairWorkshopState(),
    energy: 0,
    universeGalaxy: fixture.coordinate.galaxy,
    universeSystem: fixture.coordinate.system,
    universePosition: fixture.coordinate.position,
    buildings,
    productionBots: createEmptyBotAssignment(),
    recycling: createDefaultRecyclingState({ mode, fixture: resolveRecyclingFixture(mode) }),
    trade: createDefaultTradeState(),
    spaceportUpgrades: createDefaultSpaceportUpgradeState(),
    stability: 100,
    resources: { metal: 500, minerals: 500, gas: 500 },
  };
  const energized = initializePlanetEnergy(planet, scienceLevels);
  return {
    ...energized,
    id: fixture.planet.id,
    ownerId: fixture.owner.id,
    displayName: fixture.owner.displayName,
    raceId: fixture.owner.raceId ?? CURRENT_PLAYER_FACTION_ID,
    // Legacy field kept for save compatibility; membership is resolved live.
    alliance: null,
    fixtureId: fixture.marker.id,
  };
}

function migrateAlliedPlanets(
  value: Record<string, unknown> | undefined,
  mode: RuntimeMode,
  now: number,
  scienceLevels: ReturnType<typeof createDefaultScienceState>['levels'],
): Record<string, AlliedPlanetState> {
  if (mode !== 'test') return {};
  const fixture = TEST_MODE_ALLY_PLANET_FIXTURE;
  const fallback = createDefaultAlliedPlanetState(mode, now, scienceLevels);
  const raw = value?.[fixture.planet.id];
  const source = raw && typeof raw === 'object' && !Array.isArray(raw)
    ? raw as StoredPlanetRuntime
    : undefined;
  const buildings = migrateBuildingLevels(source?.buildings);
  const resources = normalizePlanetResources(
    source?.resources,
    fallback.resources ?? { metal: 500, minerals: 500, gas: 500 },
    getStorageCapacities(buildings),
  );
  const recycling = migrateRecyclingState(
    source?.recycling,
    buildings.recycling,
    now,
    { mode, fixture: resolveRecyclingFixture(mode) },
  );
  return {
    [fixture.planet.id]: {
      ...fallback,
      buildings,
      resources,
      recycling,
      // The aid QA scenario puts real transporters on this planet; they must survive a reload.
      fleet: source?.fleet !== undefined ? migrateFleetState(source.fleet) : fallback.fleet,
      ...(isNonNegativeInteger((raw as { aidQaFixtureAt?: unknown } | undefined)?.aidQaFixtureAt)
        ? { aidQaFixtureAt: (raw as { aidQaFixtureAt: number }).aidQaFixtureAt }
        : {}),
      energy: numberOr(source?.energy, fallback.energy),
      stability: numberOr(source?.stability, fallback.stability),
    },
  };
}

function createInitialState(mode: RuntimeMode = ACTIVE_RUNTIME_MODE, now = Date.now(), setup?: NewGameConfig, salt = createNpcPersonaSalt()): SaveState {
  const baseProfile = createDefaultPlayerProfileState();
  // Test Mode keeps its fixed fixtures world; the wizard config applies to production campaigns.
  const worldConfig = setup && mode === 'production'
    ? setup
    : createLegacyWorldConfig(setup?.factionId ?? baseProfile.factionId, setup?.playerName ?? baseProfile.displayName);
  const tradeRefillIntervalMs = getTradeRefillIntervalMsForCampaignSpeed(worldConfig.world.campaignSpeed);
  const defaultProfile = {
    ...baseProfile,
    factionId: worldConfig.factionId,
    displayName: worldConfig.playerName.trim() || baseProfile.displayName,
  };
  const generatedWorld = setup && mode === 'production' ? generateWorld(worldConfig, now) : null;
  const espionage = mode === 'test'
    ? createDefaultTestEspionageState(now)
    : {
      ...createDefaultEspionageState(),
      targets: Object.fromEntries(assignNpcDisplayNames(generatedWorld?.npcPlanets ?? [], salt).map((planet) => [planet.id, planet])),
    };
  const home = generatedWorld?.playerStart ?? { galaxy: 1, system: 1, position: 1 };
  const command = createDefaultCommandState(mode, {
    playerId: defaultProfile.playerId,
    playerDisplayName: defaultProfile.displayName,
    now,
  });
  const science = createDefaultScienceState();
  const buildings = createCanonicalStartingBuildingLevels();
  if (mode === 'test') {
    buildings['metal-storage'] = 20;
    buildings['mineral-storage'] = 20;
    buildings['gas-storage'] = 20;
    // Test Mode only: start with the Hall so the Command screen is reachable.
    // Production starts at 0, and nothing re-grants it after destruction or load.
    buildings['planetary-government'] = 1;
  }
  const storageCapacities = getStorageCapacities(buildings);
  const initialResources: PlanetResources = {
    metal: mode === 'test' ? storageCapacities.metal : CANONICAL_STARTING_WALLET.metal,
    minerals: mode === 'test' ? storageCapacities.minerals : CANONICAL_STARTING_WALLET.minerals,
    gas: mode === 'test' ? storageCapacities.gas : CANONICAL_STARTING_WALLET.gas,
  };
  const initialSpaceportUpgrades = createDefaultSpaceportUpgradeState();
  const initialPlanet: PlanetRuntime = {
    name: DEFAULT_PLANET_NAME,
    skin: 'colonized',
    fleet: createCanonicalStartingFleet(defaultProfile.factionId),
    defense: createEmptyDefenseState(),
    fleetProduction: createDefaultFleetProductionState(),
    energy: mode === 'test' ? TEST_MODE_RESOURCE_AMOUNT : CANONICAL_STARTING_WALLET.energy,
    solarSatellites: 0,
    universeSystem: home.system,
    universeGalaxy: home.galaxy,
    universePosition: home.position,
    buildings,
    productionBots: createEmptyBotAssignment(),
    recycling: createDefaultRecyclingState({ mode, fixture: resolveRecyclingFixture(mode) }),
    trade: createDefaultTradeState(tradeRefillIntervalMs),
    spaceportUpgrades: { ...initialSpaceportUpgrades, shipLevels: {} },
    repair: mode === 'test' ? createTestRepairWorkshopState() : createDefaultRepairWorkshopState(),
    stability: 100,
    resources: initialResources,
  };
  return {
    schemaVersion: SAVE_SCHEMA_VERSION,
    npc: createNpcState(getNpcOwnerIds(espionage.targets, defaultProfile.playerId), salt, now, npcActivityOf(worldConfig)),
    npcScience: migrateNpcScienceState(undefined, espionage.targets, now),
    ...(mode === 'production' ? { npcReplay: { version: 1 as const, processedThroughAt: now, targetAt: now } } : {}),
    metal: initialResources.metal,
    minerals: initialResources.minerals,
    gas: initialResources.gas,
    currentPlanetId: 'helion-01',
    planets: { 'helion-01': initializePlanetEnergy(initialPlanet, science.levels) },
    queues: { 'helion-01': [] },
    shipUpgradeLevels: { ...initialSpaceportUpgrades.shipLevels },
    rating: createDefaultRatingPrototypeState(),
    profile: syncPlayerProfileWithCommand(defaultProfile, command),
    combatPriority: createDefaultCombatPriority(),
    combat: createDefaultBattleHistory(mode),
    combatSimulator: createDefaultSimulatorState(),
    operations: createDefaultOperationsState(mode),
    command,
    reports: createDefaultReportsState(),
    science,
    resourceClock: createResourceClock(now, ['helion-01']),
    flights: createDefaultFlightState(),
    exploration: createExplorationState(),
    pirate: {
      ...createDefaultPirateState(),raidProcessedAt:now,
      ownerThreats:{[defaultProfile.playerId]:
        {version:1,ageHours:0,integratedAt:now}},
      ownerMaxHangarLevel:{
        [defaultProfile.playerId]:
          buildings.hangar,
      },
    },
    asteroidSimulation: createUniverseAsteroidSimulationState(now, worldConfig.world.galaxyCount),
    asteroidDebrisBySpawnIndex: {},
    espionage,
    alliedPlanets: mode === 'test'
      ? { [TEST_MODE_ALLY_PLANET_FIXTURE.planet.id]: createDefaultAlliedPlanetState(mode, now, science.levels) }
      : {},
    worldConfig,
    sunRaid: createDefaultSunRaidState(),
    playTimeMs: 0,
  };
}

/**
 * The single faction-aware entry for a fresh campaign. `setup` comes from the
 * «Новая игра» wizard; without it the legacy world (Астеры, [1:1:1]) is created.
 * Starting resources, buildings and fleet sizes are unchanged by design.
 */
export function createInitialSaveState(mode: RuntimeMode = ACTIVE_RUNTIME_MODE, now = Date.now(), setup?: NewGameConfig): SaveState {
  return createInitialState(mode, now, setup);
}

function readSavedState(options: PersistenceOptions = {}): SaveState {
  return loadSavedState(options).state;
}

export function loadSavedState(options: PersistenceOptions = {}): SaveLoadResult {
  const mode = options.mode ?? ACTIVE_RUNTIME_MODE;
  const now = options.now ?? Date.now;
  const timestamp = now();
  // Loading an existing save must never mint new persona entropy. This empty
  // fallback cannot become an active campaign when health checks refuse entry.
  const initialState = createInitialState(mode, timestamp, undefined, 'pending-load');
  const storage = resolveStorage(options.storage);
  if (!storage) return { status: 'missing', state: createInitialState(mode, timestamp) };
  let raw: string | null;
  try {
    raw = storage.getItem(options.saveKey ?? getRuntimeSaveKey(mode));
  } catch {
    // Storage that cannot be read is not an empty campaign either.
    const problem: SaveProblem = { status: 'corrupt', reason: 'Хранилище недоступно для чтения.' };
    return { status: problem.status, problem, state: initialState };
  }
  if (raw === null || raw === '') return { status: 'missing', state: createInitialState(mode, timestamp) };
  // One parse: the health check and the migration read the same decoded object.
  let parsed: unknown;
  try {
    parsed = decodeCompactSave(JSON.parse(raw));
  } catch {
    const problem: SaveProblem = { status: 'corrupt', reason: 'Повреждённый JSON.' };
    return { status: problem.status, problem, state: initialState };
  }
  const health = inspectParsedSave(parsed, SAVE_SCHEMA_VERSION);
  if (isSaveProblem(health)) return { status: health.status, problem: health, state: initialState };
  // An older format is migrated in memory and the next autosave overwrites the file: keep the original first.
  const fromSchema = numberOr((parsed as StoredSave).schemaVersion, 0);
  if (fromSchema < SAVE_SCHEMA_VERSION && mode === 'production') {
    backupBeforeMigration(storage, options.saveKey ?? getRuntimeSaveKey(mode), raw, fromSchema, timestamp);
  }
  try {
    return { status: 'loaded', state: migrateParsedSave(parsed as StoredSave, mode, timestamp, initialState, options) };
  } catch (error) {
    const problem: SaveProblem = {
      status: 'corrupt',
      reason: `Не удалось прочитать данные (${(error instanceof Error ? error.message : String(error)).slice(0, 120)}).`,
    };
    return { status: problem.status, problem, state: initialState };
  }
}

function migrateParsedSave(
  parsed: StoredSave,
  mode: RuntimeMode,
  timestamp: number,
  initialState: SaveState,
  options: PersistenceOptions,
): SaveState {
  const testTimeScale = options.testTimeScale ?? resolveTestTimeScale();
  const persistedPlanetEntries = Object.entries(parsed.planets ?? {}).filter(([, candidate]) => (
    Boolean(candidate) && typeof candidate === 'object' && !Array.isArray(candidate)
  ));
  const savedCurrentPlanetId = typeof parsed.currentPlanetId === 'string' ? parsed.currentPlanetId.trim() : '';
  const primaryPlanetId = parsed.planets?.['helion-01']
    ? 'helion-01'
    : persistedPlanetEntries.some(([id]) => id === savedCurrentPlanetId)
      ? savedCurrentPlanetId
      : persistedPlanetEntries.map(([id]) => id).sort()[0] ?? 'helion-01';
  const savedHomeworld = parsed.planets?.[primaryPlanetId];
  const savedHomeworldOverpopulation = migrateOverpopulationState(savedHomeworld?.overpopulation, timestamp);
  const legacySolarStations = numberOr(savedHomeworld?.solarStations, numberOr(parsed.solarStations, 0));
  const buildings = migrateBuildingLevels(savedHomeworld?.buildings, legacySolarStations);
  const migratedSpaceportUpgrades = migrateSpaceportUpgradeState(savedHomeworld?.spaceportUpgrades);
  const spaceportUpgrades = savedHomeworldOverpopulation
    ? migratedSpaceportUpgrades
    : reconcileSpaceportUpgradeState(migratedSpaceportUpgrades, timestamp).state;
  const science = migrateScienceState(parsed.science, {
    laboratoryLevel: buildings.research,
    legacyPlanetId: savedCurrentPlanetId && parsed.planets?.[savedCurrentPlanetId]
      ? savedCurrentPlanetId
      : primaryPlanetId,
    mode,
    testTimeScale,
    schemaVersion: numberOr(parsed.schemaVersion, 0),
  });
  const combat = migrateBattleHistory(parsed.combat, mode);
  const operations = migrateOperationsState(parsed.operations, mode);
  // The saved race is the source of truth (it used to be forced back to Астеры on every load).
  const storedProfile = migratePlayerProfileState(parsed.profile);
  const command = migrateCommandState(parsed.command, mode, {
    playerId: storedProfile.playerId,
    playerDisplayName: storedProfile.displayName,
    now: timestamp,
  });
  const profile = syncPlayerProfileWithCommand(storedProfile, command);
  // Resolve the saved universe speed before normalizing any player's trade queue.
  const worldConfig = normalizeNewGameConfig(parsed.worldConfig, createLegacyWorldConfig(profile.factionId, profile.displayName));
  const tradeRefillIntervalMs = getTradeRefillIntervalMsForCampaignSpeed(worldConfig.world.campaignSpeed);
  const overpopulationReports = migrateOverpopulationEpisodeReports(
    objectRecord(parsed.reports)?.overpopulationReports,
  );
  const recyclerArrivalReports = migrateRecyclerArrivalReports(
    objectRecord(parsed.reports)?.recyclerArrivalReports,
  );
  const gasExtractionArrivalReports = migrateGasExtractionArrivalReports(
    objectRecord(parsed.reports)?.gasExtractionArrivalReports,
  );
  const pirate = normalizePirateState(parsed.pirate);
  const playerAchievementProofs = migratePlayerAchievementProofs(parsed.playerAchievementProofs);
  const identityProfile = migrateIdentityProfile(parsed);
  const migratedFlights = migrateFlightState(parsed.flights, mode);
  const reportIds = buildReportsFeed(
    combat.reports,
    operations,
    command,
    undefined,
    overpopulationReports,
    recyclerArrivalReports,
    gasExtractionArrivalReports,
    pirate.reconReports,
    migratedFlights.records,
  ).map((item) => item.id).concat(
    // «Личные» letters need the player's id; their read marks must survive a reload too.
    // The bots' letters live in the NPC strategy section; their ids do not depend on time.
    personalLetterItems(command, profile.playerId, { strategy: migrateNpcStrategyState(parsed.npcStrategy), now: 0 }).map((item) => item.id),
  );
  const migratedSavedFleet = removeSolarSatellitesFromFleet(
    resolveSavedFleetState(savedHomeworld?.fleet, profile.factionId),
  );
  const persistedSatelliteCount = Math.max(
    0,
    Math.floor(numberOr(savedHomeworld?.solarSatellites, migratedSavedFleet.count)),
  );
  const savedFleet = savedHomeworldOverpopulation
    ? migratedSavedFleet.fleet
    : normalizeFleetStateForCapacity(
      migratedSavedFleet.fleet,
      buildings.hangar,
      profile.factionId,
    );
  const savedDefense = migrateDefenseState(savedHomeworld?.defense);
  const migratedFleetProduction = migrateFleetProductionState(savedHomeworld?.fleetProduction, {
    factionId: profile.factionId,
    fleet: savedFleet,
    defense: savedDefense,
    hangarLevel: buildings.hangar,
    solarSatellites: persistedSatelliteCount,
    enforceCapacity: !savedHomeworldOverpopulation,
  });
  const reconciledFleetProduction = savedHomeworldOverpopulation
    ? { changed: false, state: migratedFleetProduction, fleet: savedFleet, defense: savedDefense, completed: [] }
    : reconcileFleetProductionState(
      migratedFleetProduction,
      savedFleet,
      savedDefense,
      profile.factionId,
      timestamp,
    );
  const completedSatellites = reconciledFleetProduction.completed
    .filter((item) => item.itemId === 'solar-satellite')
    .reduce((total, item) => total + Math.max(0, Math.floor(item.quantity)), 0);
  const savedSatelliteCount = Math.max(
    0,
    Math.floor(persistedSatelliteCount + completedSatellites),
  );
  const homeworldStorageCapacities = getStorageCapacities(buildings);
  const legacyHomeworldResources: PlanetResources = primaryPlanetId === 'helion-01' ? {
    metal: normalizeStoredResource(parsed.metal, initialState.metal, homeworldStorageCapacities.metal),
    minerals: normalizeStoredResource(parsed.minerals, initialState.minerals, homeworldStorageCapacities.minerals),
    gas: normalizeStoredResource(parsed.gas, initialState.gas, homeworldStorageCapacities.gas),
  } : { metal: 500, minerals: 500, gas: 500 };
  const hasRootHomeworldWallet = parsed.metal !== undefined || parsed.minerals !== undefined || parsed.gas !== undefined;
  const hasPersistedPlanetWallet = persistedPlanetEntries.some(([, candidate]) => {
    const resources = (candidate as StoredPlanetRuntime).resources;
    return Boolean(resources && typeof resources === 'object' && !Array.isArray(resources));
  });
  const legacyWalletCanSeedHomeworld = primaryPlanetId === 'helion-01'
    && numberOr(parsed.schemaVersion, 0) < CURRENT_PLANET_ROOT_WALLET_SCHEMA_VERSION
    && !hasPersistedPlanetWallet
    && savedHomeworld?.resources === undefined
    && hasRootHomeworldWallet;
  const initialHomeworldResources = initialState.planets['helion-01'].resources ?? {
    metal: initialState.metal,
    minerals: initialState.minerals,
    gas: initialState.gas,
  };
  const homeworldResources = normalizePlanetResources(
    legacyWalletCanSeedHomeworld ? legacyHomeworldResources : savedHomeworld?.resources,
    legacyWalletCanSeedHomeworld ? legacyHomeworldResources : initialHomeworldResources,
    homeworldStorageCapacities,
  );
  const homeworldBase: PlanetRuntime = {
    name: typeof savedHomeworld?.name === 'string' && savedHomeworld.name.trim()
      ? savedHomeworld.name.trim().slice(0, 28)
      : primaryPlanetId === 'helion-01' ? DEFAULT_PLANET_NAME : `Колония ${primaryPlanetId}`,
    skin: typeof savedHomeworld?.skin === 'string' && KNOWN_PLANET_SKINS.has(savedHomeworld.skin)
      ? savedHomeworld.skin
      : typeof parsed.planetSkin === 'string' && KNOWN_PLANET_SKINS.has(parsed.planetSkin)
        ? parsed.planetSkin
        : initialState.planets['helion-01'].skin,
    fleet: savedHomeworldOverpopulation
      ? reconciledFleetProduction.fleet
      : normalizeFleetStateForCapacity(reconciledFleetProduction.fleet, buildings.hangar, profile.factionId),
    defense: reconciledFleetProduction.defense,
    fleetProduction: reconciledFleetProduction.state,
    repair: mode === 'test' && savedHomeworld?.repair === undefined
      ? createTestRepairWorkshopState()
      : migrateRepairWorkshopState(savedHomeworld?.repair),
    energy: numberOr(savedHomeworld?.energy, numberOr(parsed.energy, initialState.planets['helion-01'].energy)),
    energyLedger: savedHomeworld?.energyLedger && typeof savedHomeworld.energyLedger === 'object'
      ? savedHomeworld.energyLedger as EnergyLedger
      : undefined,
    producedEnergy: optionalNumber(savedHomeworld?.producedEnergy),
    consumedEnergy: optionalNumber(savedHomeworld?.consumedEnergy),
    availableEnergy: optionalNumber(savedHomeworld?.availableEnergy),
    energySources: Array.isArray(savedHomeworld?.energySources)
      ? savedHomeworld.energySources as EnergyLedger['sources']
      : undefined,
    energyExpenseAttribution: savedHomeworld?.energyExpenseAttribution && typeof savedHomeworld.energyExpenseAttribution === 'object'
      ? savedHomeworld.energyExpenseAttribution as Partial<Record<string, number>>
      : undefined,
    solarSatellites: savedSatelliteCount,
    ...(savedHomeworldOverpopulation ? { overpopulation: savedHomeworldOverpopulation } : {}),
    universeGalaxy: numberOr(savedHomeworld?.universeGalaxy, 1),
    universeSystem: numberOr(savedHomeworld?.universeSystem, 1),
    universePosition: numberOr(savedHomeworld?.universePosition, 1),
    buildings,
    productionBots: migrateProductionBotAssignment(savedHomeworld?.productionBots, buildings),
    recycling: migrateRecyclingState(
      savedHomeworld?.recycling,
      buildings.recycling,
      timestamp,
      { mode, fixture: resolveRecyclingFixture(mode) },
    ),
    trade: migrateTradeState(savedHomeworld?.trade, buildings['trade-center'], timestamp, tradeRefillIntervalMs),
    spaceportUpgrades,
    stability: numberOr(savedHomeworld?.stability, initialState.planets['helion-01'].stability),
    resources: homeworldResources,
  };
  const homeworld = syncPlanetEnergySources(homeworldBase, science.levels);
  const savedQueue = parsed.queues?.[primaryPlanetId] ?? (primaryPlanetId === 'helion-01' ? parsed.queue : null) ?? null;
  const queue = migrateBuildingQueue(savedQueue, primaryPlanetId, homeworld.buildings, science.levels);
  const storageCapacities = getStorageCapacities(homeworld.buildings);

  const planets: PlanetStateRecord = { [primaryPlanetId]: homeworld };
  for (const [planetId, rawValue] of Object.entries(parsed.planets ?? {})) {
    if (planetId === primaryPlanetId || !rawValue || typeof rawValue !== 'object') continue;
    const raw = rawValue as StoredPlanetRuntime;
    const planetBuildings = migrateBuildingLevels(raw.buildings);
    const migratedPlanetFleet = removeSolarSatellitesFromFleet(
      resolveSavedFleetState(raw.fleet, profile.factionId),
    );
    const planetOverpopulation = migrateOverpopulationState(raw.overpopulation, timestamp);
    const planetSatelliteCount = Math.max(
      0,
      Math.floor(numberOr(raw.solarSatellites, migratedPlanetFleet.count)),
    );
    const planetFleet = planetOverpopulation
      ? migratedPlanetFleet.fleet
      : normalizeFleetStateForCapacity(
        migratedPlanetFleet.fleet,
        planetBuildings.hangar,
        profile.factionId,
      );
    const planetDefense = migrateDefenseState(raw.defense);
    const migratedPlanetProduction = migrateFleetProductionState(raw.fleetProduction, {
      factionId: profile.factionId,
      fleet: planetFleet,
      defense: planetDefense,
      hangarLevel: planetBuildings.hangar,
      solarSatellites: planetSatelliteCount,
      enforceCapacity: !planetOverpopulation,
    });
    const planetProduction = planetOverpopulation
      ? migratedPlanetProduction
      : reconcileFleetProductionState(
        migratedPlanetProduction,
        planetFleet,
        planetDefense,
        profile.factionId,
        timestamp,
      ).state;
    const planetBase: PlanetRuntime = {
      name: typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim().slice(0, 28) : `Колония ${planetId}`,
      skin: typeof raw.skin === 'string' && KNOWN_PLANET_SKINS.has(raw.skin) ? raw.skin : 'colonized',
      fleet: planetFleet,
      defense: planetDefense,
      fleetProduction: planetProduction,
      repair: mode === 'test' && raw.repair === undefined ? createTestRepairWorkshopState() : migrateRepairWorkshopState(raw.repair),
      energy: numberOr(raw.energy, 0),
      energyLedger: raw.energyLedger && typeof raw.energyLedger === 'object' ? raw.energyLedger as EnergyLedger : undefined,
      producedEnergy: optionalNumber(raw.producedEnergy),
      consumedEnergy: optionalNumber(raw.consumedEnergy),
      availableEnergy: optionalNumber(raw.availableEnergy),
      energySources: Array.isArray(raw.energySources) ? raw.energySources as EnergyLedger['sources'] : undefined,
      energyExpenseAttribution: raw.energyExpenseAttribution && typeof raw.energyExpenseAttribution === 'object'
        ? raw.energyExpenseAttribution as Partial<Record<string, number>>
        : undefined,
      solarSatellites: planetSatelliteCount,
      ...(planetOverpopulation ? { overpopulation: planetOverpopulation } : {}),
      universeGalaxy: numberOr(raw.universeGalaxy, 1),
      universeSystem: numberOr(raw.universeSystem, 1),
      universePosition: numberOr(raw.universePosition, 1),
      buildings: planetBuildings,
      productionBots: migrateProductionBotAssignment(raw.productionBots, planetBuildings),
      recycling: migrateRecyclingState(
        raw.recycling,
        planetBuildings.recycling,
        timestamp,
        { mode, fixture: resolveRecyclingFixture(mode) },
      ),
      trade: migrateTradeState(raw.trade, planetBuildings['trade-center'], timestamp, tradeRefillIntervalMs),
      spaceportUpgrades: planetOverpopulation
        ? migrateSpaceportUpgradeState(raw.spaceportUpgrades)
        : reconcileSpaceportUpgradeState(migrateSpaceportUpgradeState(raw.spaceportUpgrades), timestamp).state,
      stability: numberOr(raw.stability, 100),
      resources: normalizePlanetResources(raw.resources, { metal: 500, minerals: 500, gas: 500 }, getStorageCapacities(planetBuildings)),
    };
    planets[planetId] = syncPlanetEnergySources(planetBase, science.levels);
  }

  const queues: PlanetQueueRecord = { [primaryPlanetId]: queue };
  for (const planetId of Object.keys(planets)) {
    if (planetId === primaryPlanetId) continue;
    const planet = planets[planetId];
    queues[planetId] = migrateBuildingQueue(parsed.queues?.[planetId], planetId, planet.buildings, science.levels);
  }

  const currentPlanetId = savedCurrentPlanetId && planets[savedCurrentPlanetId]
    ? savedCurrentPlanetId
    : primaryPlanetId;
  const alliedPlanets = migrateAlliedPlanets(parsed.alliedPlanets, mode, timestamp, science.levels);
  const rawEspionage = objectRecord(parsed.espionage);
  // A canonical `targets` object is authoritative even when it is empty.
  // Inspect the persisted envelope before migration because migration also
  // exposes legacy `bot01Planets` through the canonical `targets` field.
  const hasCanonicalTargetRegistry = Boolean(objectRecord(rawEspionage?.targets));
  const hasLegacyBotRegistry = Boolean(objectRecord(rawEspionage?.bot01Planets));
  const migratedEspionage = migrateEspionageState(parsed.espionage, timestamp);
  const defaultTestEspionage = createDefaultTestEspionageState(timestamp, { botFleet: 'seeded' });
  const savedTargets = Object.values(migratedEspionage.targets ?? {});
  const savedBotPlanets = savedTargets.filter((planet) => planet.ownerId === UNIVERSE_NPC_OWNER_ID);
  const legacyBotFixtures = savedBotPlanets.some((planet) => {
    const population = planet.population as unknown as Record<string, unknown> | undefined;
    return !population || population.total === undefined || population.civilian !== undefined;
  });
  const hasCurrentBotProfile = Boolean(migratedEspionage.bot01Profile)
    && !legacyBotFixtures;
  const testTargets = defaultTestEspionage.targets ?? defaultTestEspionage.bot01Planets ?? {};
  const espionage = mode === 'test'
    ? (hasCanonicalTargetRegistry
      ? {
        ...migratedEspionage,
        targets: migratedEspionage.targets ?? {},
        // Keep the old alias synchronized without allowing it to resurrect
        // targets that were removed from the canonical registry.
        bot01Planets: (migratedEspionage.targets ?? {}) as NonNullable<typeof migratedEspionage.bot01Planets>,
      }
      : (hasCurrentBotProfile && hasLegacyBotRegistry)
      ? migratedEspionage
      : {
        ...migratedEspionage,
        bot01Profile: defaultTestEspionage.bot01Profile,
        targets: { ...(migratedEspionage.targets ?? {}), ...testTargets },
        bot01Planets: testTargets,
      })
    : {
      ...migratedEspionage,
      targets: Object.fromEntries(Object.entries(migratedEspionage.targets ?? {}).filter(([, target]) => target.ownerId !== UNIVERSE_NPC_OWNER_ID)),
      bot01Planets: undefined,
      bot01Profile: undefined,
      bot01IncomingScenario: undefined,
    };

  const asteroidSimulation = migrateAsteroidSimulation(
    parsed.asteroidSimulation,
    timestamp,
    numberOr(parsed.schemaVersion, 0) < ASTEROID_GAS_RATE_MIGRATION_SCHEMA_VERSION,
    worldConfig.world.galaxyCount,
  );
  const activeAsteroidSpawnIndices = new Set(asteroidSimulation.asteroids.map((asteroid) => asteroid.spawnIndex));
  const ownerUpgradeLevels = migrateSpaceportUpgradeState({ shipLevels: parsed.shipUpgradeLevels }).shipLevels;
  for (const planet of Object.values(planets)) {
    for (const [id, level] of Object.entries(planet.spaceportUpgrades.shipLevels)) {
      ownerUpgradeLevels[id] = Math.max(ownerUpgradeLevels[id] ?? 0, Math.max(0, Math.floor(level)));
    }
  }
  for (const [planetId, planet] of Object.entries(planets)) {
    planets[planetId] = {
      ...planet,
      spaceportUpgrades: { ...planet.spaceportUpgrades, shipLevels: {} },
    };
  }
  const currentWallet = planets[currentPlanetId]?.resources ?? homeworldResources;
  // Legacy migrations cannot reconstruct destroyed hangars. Seed the owner
  // ledger from every *currently accessible* completed hangar level only.
  const historicHangar = Math.max(
    pirate.ownerMaxHangarLevel?.[profile.playerId] ?? 0,
    ...Object.values(planets).map((planet) =>
      Number.isSafeInteger(planet.buildings.hangar) ? planet.buildings.hangar : 0),
  );
  const migratedPirate = {
    ...pirate,
    raidProcessedAt: pirate.raidProcessedAt ?? timestamp,
    ownerMaxHangarLevel: {
      ...pirate.ownerMaxHangarLevel,
      [profile.playerId]: historicHangar,
    },
    ownerThreats: {
      ...pirate.ownerThreats,
      [profile.playerId]: pirate.ownerThreats?.[profile.playerId] ?? {
        version: 1 as const, ageHours: 0, integratedAt: timestamp,
      },
    },
  };

  const savedReplayTarget = isNpcReplayMetadata(parsed.npcReplay) ? parsed.npcReplay.targetAt : 0;
  const resourceClockBaseline = objectRecord(parsed.resourceClock)?.lastReconciledAt;
  // A missing or broken clock must never start a catch-up "from 1970": it falls back to now (audit 13.11, 2.6).
  const resourceClockStart = Number.isSafeInteger(resourceClockBaseline) && Number(resourceClockBaseline) > 0
    ? Number(resourceClockBaseline) : Math.max(0, Math.floor(timestamp));
  const activationBaseline = Math.max(
    Number.isSafeInteger(resourceClockBaseline) && Number(resourceClockBaseline) >= 0 ? Number(resourceClockBaseline) : 0,
    savedReplayTarget,
  );

  const migratedState: SaveState = {
    schemaVersion: SAVE_SCHEMA_VERSION,
    ...(playerAchievementProofs ? { playerAchievementProofs } : {}),
    ...identityProfile,
    npc: migrateNpcState(parsed.npc, getNpcOwnerIds(espionage.targets, profile.playerId),
      parsed.npc === undefined ? deriveLegacyNpcSalt(parsed) : '',
      resourceClockStart),
    npcScience: migrateNpcScienceState(parsed.npcScience, espionage.targets, activationBaseline),
    ...(migrateNpcStrategyState(parsed.npcStrategy) ? { npcStrategy: migrateNpcStrategyState(parsed.npcStrategy) } : {}),
    ...(mode === 'production' ? { npcReplay: isNpcReplayMetadata(parsed.npcReplay)
      ? migrateNpcReplayState(parsed.npcReplay)
      : { version: 1 as const,
        processedThroughAt: resourceClockStart,
        targetAt: resourceClockStart } } : {}),
    metal: currentWallet.metal,
    minerals: currentWallet.minerals,
    gas: currentWallet.gas,
    currentPlanetId,
    planets,
    queues,
    shipUpgradeLevels: ownerUpgradeLevels,
    rating: migrateRatingPrototypeState(parsed.rating),
    combatPriority: migrateCombatPriority(parsed.combatPriority),
    combat,
    combatSimulator: migrateSimulatorState(parsed.combatSimulator),
    operations,
    command,
    profile,
    reports: {
      ...migrateReportsState(parsed.reports, reportIds),
      ...(overpopulationReports.length > 0 ? { overpopulationReports } : {}),
      ...(recyclerArrivalReports.length > 0 ? { recyclerArrivalReports } : {}),
      ...(gasExtractionArrivalReports.length > 0 ? { gasExtractionArrivalReports } : {}),
    },
    science,
    resourceClock: migrateResourceClock(parsed.resourceClock, timestamp, Object.keys(planets), currentPlanetId),
    flights: migratedFlights,
    exploration: migrateExplorationState(parsed.exploration),
    pirate: migratedPirate,
    asteroidSimulation,
    asteroidDebrisBySpawnIndex: migrateAsteroidDebris(parsed.asteroidDebrisBySpawnIndex, activeAsteroidSpawnIndices),
    espionage,
    alliedPlanets,
    worldConfig,
    sunRaid: migrateSunRaidState(parsed.sunRaid),
    playTimeMs: Math.max(0, numberOr(parsed.playTimeMs, 0)),
    ...(migrateFleetUiState(parsed.fleetUi) ? { fleetUi: migrateFleetUiState(parsed.fleetUi) } : {}),
    ...(migrateShields(parsed.shields) ? { shields: migrateShields(parsed.shields) } : {}),
  };
  // Memory of offenders, colony names/looks and alliance crests that older saves lack.
  const identified = migrateNpcSelfChosenIdentity(seedNpcGrudgesFromReports(projectNpcScienceLedger(migratedState)));
  // Saves from before the 24-hour report rule shed their old reports at load
  // (at the world's own time, the replay cursor); the player's saved battles stay.
  return identified.npcReplay ? pruneCampaignHistory(identified) : identified;
}

/**
 * Marker written into every full save by this build. Partial repository writes spread the
 * existing envelope, so they keep it; older builds replace the whole save without it. Another
 * window can therefore tell a save of a current build from one written by an older build still
 * open on the same origin (e.g. another GitHub Pages preview).
 */
export const SAVE_WRITER_FIELD = 'saveWriter';
export const SAVE_WRITER_VERSION = 1;

/** True when a raw save string was written by a build that knows the writer marker. */
export function isCurrentBuildSave(raw: string | null): boolean {
  return typeof raw === 'string' && raw.includes(`"${SAVE_WRITER_FIELD}":`);
}

export type PersistenceWriteOptions = {
  /** The player explicitly chose to replace an unreadable save (Test Mode reset). */
  replaceUnreadable?: boolean;
};

/**
 * The exact bytes `write` stores for a state. Pure, so a catch-up worker can
 * serialize its progress off the UI thread and hand over only the text.
 */
export function serializeSaveForStorage(state: SaveState, mode: RuntimeMode): string {
  // Test Mode keeps plain JSON: its QA reads and edits saves by hand.
  return mode === 'production' ? stringifyCompactSave(persistedPayload(state, mode)) : stringifySave(persistedPayload(state, mode));
}

/** serializeSaveForStorage in steps of ~`budgetMs` (see stringifySaveInSlices). */
export function serializeSaveForStorageInSlices(state: SaveState, mode: RuntimeMode, budgetMs: number, pause: () => Promise<void>) {
  return mode === 'production'
    ? stringifyCompactSaveInSlices(persistedPayload(state, mode), budgetMs, pause)
    : stringifySaveInSlices(persistedPayload(state, mode), budgetMs, pause);
}

function persistedPayload(state: SaveState, mode: RuntimeMode): object {
  const persistedState = mode === 'test' || !state.espionage
    ? state
    : {
      ...state,
      espionage: {
        ...state.espionage,
        targets: Object.fromEntries(Object.entries(state.espionage.targets ?? {}).filter(([, target]) => target.ownerId !== UNIVERSE_NPC_OWNER_ID)),
        bot01Planets: undefined,
        bot01Profile: undefined,
        bot01IncomingScenario: undefined,
      },
    };
  return { ...persistedState, [SAVE_WRITER_FIELD]: SAVE_WRITER_VERSION };
}

export function createPersistenceFacade(options: PersistenceOptions = {}) {
  const mode = options.mode ?? ACTIVE_RUNTIME_MODE;
  const storage = resolveStorage(options.storage);
  const saveKey = options.saveKey ?? getRuntimeSaveKey(mode);
  // The last bytes this facade wrote: an unchanged key needs no re-check, so
  // the per-tick autosave parses the stored save only after a foreign write.
  let lastWritten: string | null = null;
  // The pointer of the last save kept in a file: the window need not hold 50 MB of text to recognise it.
  let lastToken: string | null = null;
  /** Never overwrite a corrupt, malformed or newer-schema save: its bytes are the player's only copy until they export or delete it. */
  const unreadableExisting = (): PersistenceWriteResult | null => {
    const token = storage!.token?.(saveKey) ?? null;
    if (token !== null && token === lastToken) return null;
    const existing = storage!.getItem(saveKey);
    if (existing !== null && existing !== lastWritten) {
      const health = inspectSavePayload(existing, SAVE_SCHEMA_VERSION);
      if (isSaveProblem(health)) {
        return { ok: false, error: 'Сохранение не читается этой версией игры и не перезаписано.', unreadableSave: health };
      }
    }
    return null;
  };
  const rememberWritten = (text: string | null) => {
    lastToken = storage!.token?.(saveKey) ?? null;
    lastWritten = lastToken === null ? text : null;
  };
  const writeText = (serialize: () => string, writeOptions: PersistenceWriteOptions): PersistenceWriteResult => {
    if (!storage) return { ok: false, error: 'Storage is unavailable.' };
    try {
      if (!writeOptions.replaceUnreadable) {
        const refused = unreadableExisting();
        if (refused) return refused;
      }
      const text = serialize();
      storage.setItem(saveKey, text);
      rememberWritten(text);
      return { ok: true };
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : String(error) };
    }
  };
  return {
    mode,
    saveKey,
    read: () => readSavedState(options),
    load: () => loadSavedState(options),
    write: (state: SaveState, writeOptions: PersistenceWriteOptions = {}): PersistenceWriteResult =>
      writeText(() => serializeSaveForStorage(state, mode), writeOptions),
    /** Stores text made by serializeSaveForStorage (a catch-up worker's progress). */
    writeSerialized: (text: string): PersistenceWriteResult => writeText(() => text, {}),
    /**
     * A save file the main process wrote for this key (the live world worker's
     * port) becomes the save, with the same guard as a write. No text passes here.
     */
    adoptSavedFile: (writeId: string, chars: number): PersistenceWriteResult => {
      const adopt = storage?.adoptExternalWrite;
      if (!storage || !adopt) return { ok: false, error: 'Storage cannot adopt a save file.' };
      try {
        const refused = unreadableExisting();
        if (refused) return refused;
        if (adopt.call(storage, saveKey, writeId, chars)) rememberWritten(null);
        return { ok: true };
      } catch (error) {
        return { ok: false, error: error instanceof Error ? error.message : String(error) };
      }
    },
    clear: (): PersistenceWriteResult => {
      if (!storage) return { ok: false, error: 'Storage is unavailable.' };
      try {
        storage.removeItem(saveKey);
        lastWritten = null;
        lastToken = null;
        return { ok: true };
      } catch (error) {
        return { ok: false, error: error instanceof Error ? error.message : String(error) };
      }
    },
    writeTestTimeScale: (value: TestTimeScale): PersistenceWriteResult => {
      if (mode !== 'test' || !storage) return { ok: true };
      try {
        storage.setItem(TEST_TIME_SCALE_STORAGE_KEY, String(value));
        return { ok: true };
      } catch (error) {
        return { ok: false, error: error instanceof Error ? error.message : String(error) };
      }
    },
  };
}

export type PersistenceFacade = ReturnType<typeof createPersistenceFacade>;

export const createDefaultSaveState = createInitialSaveState;
