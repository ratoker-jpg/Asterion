import { LiveWorldSupervisor, guardWorkerStep } from './application/live-world-supervisor.ts';
import { plural } from './domain/plural.ts';
import { anchorWorldClockToState, worldClockOffsetMs, worldNow } from './application/world-clock.ts';
import { getFactionShipCatalog } from './domain/combat/faction-catalog.ts';
import { isCombatFactionId } from './domain/combat/factions.ts';
import { isFlightEventForPlayer, isHostileFlightIncomingToPlayer } from './application/flight-visibility.ts';
import { getClockNow, publishClock } from './application/shared-clock';
import { SAVE_FLUSH_EVENT } from './application/save-storage.ts';
import { answerNpcLetter } from './application/npc-letters.ts';
import type { LetterRef } from './domain/reports/types.ts';
import { diffPlayerActions, PLAYER_JOURNAL_SNAPSHOT_INTERVAL_MS, snapshotPlayer } from './application/player-journal.ts';
import { appendJournalEntries, clearJournal, setActiveJournalCampaign } from './ui/player-journal-store.ts';
import { appendBotJournal } from './ui/bot-journal-store.ts';
import { selectOwnerPresence } from './application/owner-presence.ts';
import { dispatchBot01Exploration } from './application/exploration-bot01.ts';
import { startTransition, useCallback, useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { flushSync, createPortal } from 'react-dom';
import './universe.css';
import { UniverseView } from './UniverseView';
import { memoScreen } from './ui/memo-screen.tsx';
import { applyFleetUiUpdate, FLEET_UI_UPDATE_EVENT, type FleetUiUpdate } from './domain/flights/fleet-ui.ts';
import type { FleetPlan } from './domain/fleet/fleet-plan.ts';
import type { ShipId } from './domain/combat/ids.ts';
import { startFleetPlanLines, type FleetPlanStartResult } from './application/fleet-plan.ts';
import { runBuildPlans } from './application/build-plan.ts';
import { addBuildCompletion, buildNoticeDueAt, buildNoticeText, type BuildNoticeBatch } from './application/build-notices.ts';
import type { BuildPlan } from './domain/buildings/build-plan.ts';
import { fleetPlanReport } from './ui/fleet-plan/fleet-plan-text.ts';
import { FleetPlannerDialog } from './ui/fleet-plan/FleetPlannerDialog.tsx';
import { OperationsView } from './OperationsView';
import type { createOperationsVariantAQaFixture as CreateOperationsVariantAQaFixture } from './operations-variant-a-qa-fixture.ts';
import { createUniverseNpcOwnerProfile, formatUniverseCoordinate, rerollTestUniverseLayout, SYSTEM_COUNT, TEST_MODE_ALLY_PLANET_FIXTURE, UNIVERSE_NPC_OWNER_ID } from './domain/universe/runtime.ts';
import { CommandView, type CommandActionResult, type CommandActions, type FoundingContext } from './CommandView';
import { ReportsView } from './ReportsView';
import { buildReportsFeed, dropExpiredReportItems, getReportUnreadCounts } from './domain/reports/adapters.ts';
import { reportRetentionCutoff } from './application/history-retention.ts';
import { ZONE_VIEW_META, ZoneView } from './ZoneView';
import { toAccusative } from './domain/buildings/declension.ts';
import { PlanetOrbitView } from './ui/planet/PlanetOrbitView';
import { EmpireView, PlanetSections } from './ui/empire/EmpireView';
import { pickToastSpot, type ToastSpot } from './ui/toast-placement.ts';
import { BuildingInteriorHost } from './BuildingInteriorHost';
import { FLEET_ROOT_REQUEST_EVENT } from './FleetRootNavigationController';
import { useSoundOnIncrease } from './audio/hooks.ts';
import {
  APP_ROUTE_LABELS,
  useNavigation,
  type AppRoute,
} from './ui/navigation.tsx';
import { AsterionHeader } from './ui/header/AsterionHeader';
import { LiveShieldControl } from './ui/shield/ShieldControl';
import { activateShield } from './application/shield.ts';
import { selectHeaderAlerts, type HeaderAlert } from './ui/header/header-alerts.ts';
import { ApprovedZoneIcon } from './ui/header/HeaderAssetIcons';
import { GameIcon } from './ui/header/HeaderIcons';
import {
  FLEET_CONSTRUCTION_REQUEST_EVENT,
  FLEET_PLANNER_OPEN_EVENT,
  canEnterBuildingInterior,
  createBuildingInteriorContext,
  getBuildingInteriorTarget,
  type BuildingInteriorContext as BuildingInteriorNavigationContext,
} from './building-interior-navigation.ts';
import {
  BATTLE_HISTORY_CHANGED_EVENT,
  migrateBattleHistory,
  setBattleReportSaved,
  type BattleHistoryState,
} from './domain/combat/battle-repository.ts';
import {
  COMBAT_PRIORITY_CHANGED_EVENT,
  migrateCombatPriority,
  type CombatPriorityState,
} from './domain/combat/priority.ts';
import {
  SIMULATOR_STATE_CHANGED_EVENT,
  migrateSimulatorState,
  type SimulatorState,
} from './domain/combat/simulator-repository.ts';
import {
  acceptOperation,
  cancelOperation,
} from './domain/operations/repository.ts';
import type { OperationId } from './domain/operations/types.ts';
import {
  acceptApplication,
  applyToAlliance,
  createAlliance,
  kickMember,
  leaveAlliance,
  rejectApplication,
  refreshPresence,
  setDeputy,
  transferLeadership,
  updateAllianceSettings,
  withdrawApplication,
} from './domain/command/membership.ts';
import { selectCommandHallLevel, selectOwnerMembership } from './domain/command/selectors.ts';
import { declareWar, proposeTruce, respondTruce } from './domain/command/diplomacy.ts';
import { releaseTestBotFromOwnAlliance } from './domain/command/repository.ts';
import type { AllianceSettingsInput, CommandResult, CommandState } from './domain/command/types.ts';
import { syncPlayerProfileWithCommand } from './domain/profile/repository.ts';
import { createOwnerRatingEntries, createPlayerRatingEntries, withTestOwnerScoreFixtures } from './domain/rating/fixtures.ts';
import { SCIENCE_CATALOG } from './domain/science/catalog.ts';
import {
  ACTIVE_RUNTIME_MODE,
  scaleRuntimeDuration,
  dispatchRuntimeReset,
  getRuntimeElapsedScale,
  resolveTestTimeScale,
  TEST_TIME_SCALE_OPTIONS,
  type TestTimeScale,
  type RuntimeMode,
} from './domain/runtime/mode.ts';
import {
  BUILDING_QUEUE_CAPACITY,
  BUILDING_CANCEL_REFUND_PERCENT,
  RESOURCE_BUILDING_ROLES,
  getBuildingDefinition,
  getBuildingsForZone,
  getBuildingResourceIncomePerHour,
  getStorageCapacities,
  type BuildingRole,
  type BuildingZone,
  type ResourceWallet,
} from './domain/buildings/resource-zone.ts';
import { getProductionBotIncomePerHour, type BotAssignment } from './domain/buildings/production-bots.ts';
import type { ResourceAllocationPercent } from './domain/buildings/recycling.ts';
import {
  getSpaceportUpgradeEntity,
  type SpaceportUpgradeTrack,
  type SpaceportUpgradeWallet,
} from './domain/buildings/spaceport-upgrades.ts';
import {
  TRADE_REFILL_INTERVAL_MS,
  type TradeExecution,
  type TradeRequest,
  type TradeWallet,
} from './domain/buildings/trade.ts';
import {
  PLAYER_FACTION_LABELS,
} from './domain/profile/repository.ts';
import type { PlayerFactionId } from './domain/profile/types.ts';
import { selectOwnerScoresCached } from './domain/rating/scoring.ts';
import {defaultPirateOwnerAdaptation} from './domain/pirates/adaptive.ts';
import { buildPirateBattleAnalysisExport } from './application/pirate-battle-export.ts';
import {
  createInitialSaveState,
  createPersistenceFacade,
  DEFAULT_PLANET_NAME,
  SAVE_SCHEMA_VERSION,
  isCurrentBuildSave,
  serializeSaveForStorageInSlices,
} from './application/persistence.ts';
import {
  mergeAchievementChronicles,
  readAchievementChronicle,
  writeAchievementChronicle,
} from './application/achievement-chronicle-store.ts';
import type { AchievementChronicle } from './domain/achievements/chronicle.ts';
import { achievementBalance, createAchievementChronicle } from './domain/achievements/chronicle.ts';
import {
  DEVELOPMENT_ACHIEVEMENTS,
  type DevelopmentAchievementId,
} from './domain/achievements/catalog.ts';
import {
  reconcileDevelopmentAchievementChronicle,
  recordPlayerAchievementProof,
  earnedDevelopmentAchievementPoints,
  selectAchievementScreenData,
  type AchievementProgressSource,
  type EarnedAchievementRecord,
} from './domain/achievements/development.ts';
import { COMMANDER_IDS, type CommanderId } from './domain/combat/commanders.ts';
import {
  applyProductionBots as applyProductionBotsAction,
  cancelBuilding as cancelBuildingAction,
  collectRecycling as collectRecyclingAction,
  cancelSpaceportUpgrade as cancelSpaceportUpgradeAction,
  destroyBuilding as destroyBuildingAction,
  describeBuildingRefund,
  executeTradeAction,
  previewBuilding,
  startBuilding as startBuildingAction,
  collectAllRecycling as collectAllRecyclingAction,
  startRecyclingBatch as startRecyclingBatchAction,
  startSpaceportUpgrade as startSpaceportUpgradeAction,
} from './application/buildings.ts';
import {
  bindScienceEventBridge,
} from './application/science.ts';
import {
  bindFleetProductionEventBridge,
  cancelFleetProduction,
  startFleetProduction,
} from './application/fleet-production.ts';
import type { FleetProductionCancellationTransition } from './domain/fleet/production.ts';
import {
  bindCombatResultEventBridge,
  bindRepairEventBridge,
} from './application/repair.ts';
import { bindCombatResolutionEventBridge } from './application/combat.ts';
import { getFleetProductionEntity } from './domain/fleet/production.ts';
import { getFleetBuildBudget, getFleetSummaryForState, getOutgoingFleetSummaryForState, getPlanetPopulationForState } from './application/fleet.ts';
import { getPendingInboundPopulation } from './application/flights.ts';
import { buildFlightRepeatPlan, canRepeatFlight, FLIGHT_REPEAT_PLAN_EVENT, type FlightRepeatPlan } from './application/flight-repeat.ts';
import {
  cancelAidRequest,
  createAidRequest,
  createIraAidRequest,
  prepareIraAidFixture,
  previewRequestOverflow,
  reconcileAidMembership,
  selectAidOverview,
  selectRequestProgress,
  syncAidState,
  type AidActionResult,
} from './application/alliance-aid.ts';
import { TEST_ALLY_OWNER_ID, TEST_BOT_ALLIANCE_ID } from './domain/command/catalog.ts';
import type { AidResource } from './domain/command/types.ts';
import { getPlanetOverpopulationSummary } from './application/overpopulation.ts';
import { energySummaryForPlanet, getPlanetEnergyCoordinates } from './application/energy.ts';
import { getEffectiveResourceIncomePerHour } from './application/resource-clock.ts';
import { publishApplicationRuntimeSnapshot, selectRatedAlliances, selectRatedOwners, setLiveSaveState } from './application/runtime.ts';
import { selectNpcAchievementPointsByOwner } from './application/npc-achievements.ts';
import { reconcileRuntime, type RuntimeReconcileEvent } from './application/reconcile.ts';
import { freezeNpcCatchupTarget, isNpcCatchupPending, needsNpcCatchupBefore } from './application/npc-catchup.ts';
import { NpcCatchupBanner } from './NpcCatchupBanner.tsx';
import LiveWorldWorker from './live-world.worker.ts?worker';
import type { LiveWorldRequest, LiveWorldResponse, LiveWorldVersion } from './application/live-world-protocol.ts';
import { requestSavePort } from './application/save-port.ts';
import { applyWorldPatch, diffWorld } from './application/world-diff.ts';
import { QuietInbox } from './application/quiet-fields.ts';
import { setNpcCatchupProgress } from './ui/npc-catchup-progress-store.ts';
import {
  FLIGHT_COMMAND_RESULT_EVENT,
  FLIGHT_DISPATCH_REQUEST_EVENT,
  FLIGHT_EDIT_TARGET_REQUEST_EVENT,
  FLIGHT_LAUNCH_CONTEXT_EVENT,
  FLIGHT_RECALL_REQUEST_EVENT,
  BOT01_INCOMING_SCENARIO_REQUEST_EVENT,
  BOT01_EXPLORATION_SCENARIO_REQUEST_EVENT,
  SPY_REPORT_ALL_REQUEST_EVENT,
  SPY_REPORT_REQUEST_EVENT,
  UNIVERSE_COORDINATE_OPEN_EVENT,
  SPY_REPORT_RESULT_EVENT,
  dispatchFlight,
  dispatchNpcAidFlight,
  startBot01IncomingScenario,
  requestAllSpyReports,
  requestSpyReport,
  recallFlight,
  estimateFlightRoute,
  type DispatchFlightCommand,
  type FlightLaunchContext,
} from './application/flights.ts';
import { createSimulatorScenarioFromSpyReport, requestSimulatorHandoff } from './application/simulator-handoff.ts';
import type { SpyReportSnapshot, SpyTargetState } from './domain/espionage/types.ts';
import { getEspionageTargets, getEspionageState } from './domain/espionage/runtime.ts';
import { getOrbitalDebrisByCoordinate } from './domain/espionage/orbital-debris.ts';
import type { UniverseCoordinate, UniverseObjectKind, UniverseOwnerProfile } from './domain/universe/types.ts';
import {
  APPLICATION_COMMAND_REQUEST_EVENTS,
  enqueueApplicationStateUpdate,
  runOutsideApplicationCommand,
  isApplicationCommandBlocked,
  isGameplayCommandRequestEvent,
  NPC_CATCHUP_COMMAND_BLOCKED_MESSAGE,
} from './application/state.ts';
import { getOwnerShipUpgradeLevel, getOwnerShipUpgradeLevels, getPlanetResources, type PlanetId, type SaveState } from './application/contracts.ts';
import { selectOwnedPlanet } from './application/owned-planets.ts';
import { sendQuickLegs, type QuickLegOutcome } from './application/quick-actions.ts';
import { AidQuickSend } from './ui/command/AidQuickSend.tsx';
import {
  DEFAULT_ASTEROID_GAS_BATCH_RECYCLERS,
  planAsteroidGasBatch,
  type AsteroidGasBatchOptions,
  type AsteroidGasBatchPlan,
  type AsteroidGasBatchRuntime,
  type AsteroidGasBatchScan,
} from './application/asteroid-gas-batch.ts';
import {
  AsteroidBatchDialog,
  type AsteroidBatchScanState,
  type AsteroidBatchSource,
  type AsteroidBatchTarget,
} from './ui/universe/AsteroidBatchDialog.tsx';
import type { TargetRelation } from './domain/flights/types.ts';
import { materializePirateProfiles, pirateContactOperation, pirateOperationId, selectOwnedPiratePresentations, selectOwnedPirateTargets, selectPirateContacts } from './application/pirate-presentation.ts';
import type { ExplorationIntel } from './ui/universe/object-card-model.ts';
import { selectExplorationTargets, getExplorationTarget, explorationTargetStatus, selectExplorationOperations, planExplorationAttackLaunch } from './application/exploration.ts';
import { acceptLiveExploration, cancelLiveExploration } from './application/exploration-operations.ts';
import type { PirateContactPresentation, PirateSystemSelection } from './pirate-ui.ts';
import { startBot01GateAssault } from './application/flights.ts';
import {
  currentSunRaidState,
  formatSun,
  OPEN_SUN_OPERATIONS_EVENT,
  publishSunBrightness,
  selectGateContext,
  selectIncomingSunAlerts,
  startGateConstruction,
  type SunActionResult,
  type SunRaidNotice,
} from './application/sun-raid.ts';
import { refreshSlotMeta } from './application/slots.ts';
import { slotStorageKey } from './domain/session/slots.ts';
import { gateProgressPercent, getHolderCrystals } from './domain/sun-raid/rules.ts';
import { getCampaignTimeScale, setCampaignTimeScale, CAMPAIGN_SPEED_SCALE, RUNTIME_RESET_EVENT } from './domain/runtime/mode.ts';
import { setActiveGalaxyCount, warmUniverseTimedSchedules } from './domain/universe/runtime.ts';
import { SunRaidPanel, type SunSelection } from './ui/sun-raid/SunRaidPanel.tsx';
import { GateDialog } from './ui/sun-raid/GateDialog.tsx';
import { SunDefenceDialog } from './ui/sun-raid/SunDefenceDialog.tsx';
import { selectGateBeacons } from './application/sun-gate-watch.ts';
import './ui/universe/gate-beacon.css';
import { CampaignResultOverlay, PauseMenu } from './ui/menu/InGameOverlays.tsx';
import { campaignIdOf, isSeriesCampaign, settleCampaign } from './application/npc-series.ts';
import { createDefaultNewGameConfig } from './domain/world/config.ts';
import { readPersonaRegistry, writePersonaRegistry } from './application/persona-store.ts';
import { reloadToMenu, requestSeriesRound, type ActiveSession } from './ui/menu/session.ts';
import { useCampaignCloudUploads } from './ui/menu/cloud.ts';

import systemBackground from './assets/art/starter/backgrounds/system_background.webp';
import { planetSkinFor, type PlanetSkinArt } from './planet-skin-art.ts';
import { canPickPlanetSkin, isAlliancePlanetSkin, planetSkinMeta } from './domain/universe/planet-skins.ts';
import { inviteAllianceProspect, selectAllianceProspects } from './application/alliance-prospects.ts';
import { PlanetEditorDialog } from './ui/planet/PlanetEditorDialog.tsx';

type Zone = BuildingZone;
type PlanetViewMode = 'overview' | Zone;
type BuildingInteriorContext = BuildingInteriorNavigationContext<PlanetId>;
type UniverseFocusTarget = {
  coordinate: UniverseCoordinate;
  planetId?: string;
  ownerId?: string;
  /** 'inspect' opens the owner inspector; 'highlight' only pulses the planet; 'quick' its quick actions; 'sun' the Sun's. */
  mode?: 'inspect' | 'highlight' | 'quick' | 'sun';
};

type AsteroidGasBatchDialogSession = {
  scan: AsteroidGasBatchScan;
  options: AsteroidGasBatchOptions;
  plan: AsteroidGasBatchPlan | null;
  equalQuantity: number;
  scanState: AsteroidBatchScanState;
  validationMessage?: string;
  statusMessage?: string;
};

/** Runtime toasts replace the legacy single status strip. */
type RuntimeToast = {
  id: number;
  text: string;
  tone: 'info' | 'success' | 'error';
  /** Toasts of one group (e.g. builds finished on a planet) merge into one card. */
  group?: string;
  items?: readonly string[];
  /** One click from the notice to where it happened (a Sun, a Gate). */
  action?: ToastAction;
};

type ToastAction = { label: string; run: () => void };

/** Notices of one kind that arrive together and read better as one summary. */
type ToastGroup = {
  key: string;
  item: string;
  summarize: (items: readonly string[]) => string;
};

const TOAST_AUTO_CLOSE_MS = 3_000;
const SAVE_FAILURE_NOTICE_INTERVAL_MS = 10 * 60_000;
/** Two cards fit the control-free band under the header (see src/ui/runtime-toasts.css). */
const TOAST_STACK_LIMIT = 2;
/** Replay compute per catch-up task before React gets the frame back. */
const NPC_CATCHUP_TASK_BUDGET_MS = 40;
/**
 * While a catch-up is pending only replay progress changes the save, and a
 * lost prefix is replayed identically, so the full save is written at most
 * this often; completion is written at once.
 */
const NPC_CATCHUP_PERSIST_INTERVAL_MS = 2_000;
/**
 * States that only a clock tick changed are written at most once per this
 * many times the last write's cost (about 2% of the UI thread), and at least
 * every LIVE_TICK_PERSIST_MAX_INTERVAL_MS: a small save is still written
 * every tick, a 40 MB late-game world (a half-second write) about every
 * 20 s. Time a tick advanced is replayed identically on load, so nothing is
 * lost in between; commands are written at once.
 */
/** Per message type, how long the UI thread spent in the worker's answers (read by the perf trace: window.__liveWorldMsgStats). */
function noteLiveWorldMessage(type: string, handle: () => void): void {
  const startedAt = performance.now();
  handle();
  const took = performance.now() - startedAt;
  const stats = ((window as unknown as { __liveWorldMsgStats?: Record<string, { count: number; totalMs: number; maxMs: number }> }).__liveWorldMsgStats ??= {});
  const entry = (stats[type] ??= { count: 0, totalMs: 0, maxMs: 0 });
  entry.count += 1;
  entry.totalMs += took;
  if (took > entry.maxMs) entry.maxMs = took;
}
/** One more timed piece of work for the same stats (the quiet batch written at idle). */
function noteLiveWorldDuration(type: string, took: number): void {
  const stats = ((window as unknown as { __liveWorldMsgStats?: Record<string, { count: number; totalMs: number; maxMs: number }> }).__liveWorldMsgStats ??= {});
  const entry = (stats[type] ??= { count: 0, totalMs: 0, maxMs: 0 });
  entry.count += 1;
  entry.totalMs += took;
  if (took > entry.maxMs) entry.maxMs = took;
}
const LIVE_TICK_PERSIST_COST_FACTOR = 50;
const LIVE_TICK_PERSIST_MAX_INTERVAL_MS = 60_000;
/** A deferred clock-tick write is serialized in steps this long, so a late-game save does not freeze a frame. */
const LIVE_TICK_PERSIST_SLICE_MS = 8;
/** A catch-up in the live world worker hands the save its consistent prefix this often. */
const NPC_CATCHUP_WORKER_PERSIST_INTERVAL_MS = 15_000;

/**
 * App's side of the live world worker (live-world-protocol.ts): the world the
 * worker knows App has (`synced`, at an even or worker-made odd version), the
 * next version App gives its own changes, and whether a tick is on its way.
 */
type LiveWorldLink = {
  worker: Worker;
  synced: { version: LiveWorldVersion; state: SaveState };
  nextVersion: LiveWorldVersion;
  tickInFlight: boolean;
  /** performance.now() of the last tick sent and of the last message heard (the watchdog, see live-world-supervisor.ts). */
  tickSentAt: number;
  lastHeardAt: number;
  /** Quiet fields (bot planets' economies, asteroid gas) the worker sent, waiting to be written into the world at idle. */
  quiet: QuietInbox;
  /**
   * Order of the worlds App had (version -> step), App's last commit's step
   * and the step the worker last saved: a close writes at once only when a
   * change of App's is not saved yet (clock ticks replay on load anyway).
   */
  steps: Map<LiveWorldVersion, number>;
  step: number;
  committedStep: number;
  savedStep: number;
};

/** A command result that React had not rendered was applied again (enqueueApplicationStateUpdate): counted for QA, logged each time. */
function noteStateHeal(): void {
  const counter = window as unknown as { __asterionStateHeals?: number };
  counter.__asterionStateHeals = (counter.__asterionStateHeals ?? 0) + 1;
  console.warn('Asterion: a command result was not rendered by React and was applied again.');
}

/** Versions remembered for matching the worker's saves to App's worlds. */
const LIVE_WORLD_STEP_MEMORY = 256;

function enterLiveWorldStep(link: LiveWorldLink, version: LiveWorldVersion): number {
  link.step += 1;
  link.steps.set(version, link.step);
  if (link.steps.size > LIVE_WORLD_STEP_MEMORY) link.steps.delete(link.steps.keys().next().value!);
  return link.step;
}

/**
 * Navigation noise the plan explicitly silences: section/route openings, zone
 * scenes, planet selection and placeholder screens never become toasts.
 * Everything else (completions, spy reports, action errors) stays visible.
 */
const SILENT_NOTICE_PATTERNS: readonly RegExp[] = [
  /^Система готова/,
  /внутренний модуль открыт\.$/,
  /^Галактика \d+ загружена/,
  /^Операции: доступные PvE-сценарии загружены/,
  /^Командование: союзный контур загружен/,
  /^Отчёты: центр сообщений/,
  /пока в разработке\.$/,
  /^Вселенная: открыта координата/,
  /^Галактика \d+ · Солнечная система \d+/,
  /выбрана как текущая планета\.$/,
  /^Цель колонизации выбрана/,
  /: открыт существующий раздел «/,
  /: сцена открыта для /,
  /^Флоты: подготовьте состав/,
  /^(?:Своя|Союзная) цель выбрана/,
  /: обзор планеты\.$/,
];

type PlanetDefinition = {
  id: PlanetId;
  coords: string;
  status: string;
  factionId: PlayerFactionId;
};

const RUNTIME_MODE: RuntimeMode = ACTIVE_RUNTIME_MODE;

// Screens that draw nothing from the clock (or read it themselves) render again only when their data changed.
const UniverseScreen = memoScreen(UniverseView, 'UniverseView');
const ReportsScreen = memoScreen(ReportsView, 'ReportsView');
const PlanetOrbitScreen = memoScreen(PlanetOrbitView, 'PlanetOrbitView');
const OperationsScreen = memoScreen(OperationsView, 'OperationsView');
const CommandScreen = memoScreen(CommandView, 'CommandView');
const ZoneScreen = memoScreen(ZoneView, 'ZoneView');
const EmpireScreen = memoScreen(EmpireView, 'EmpireView');

/**
 * Test Mode only: `?faction=synod|veyra` (or the older `?headerFaction=`) previews
 * another race's interface theme. Presentation only, never saved.
 */
const HEADER_FACTION_PREVIEW = (() => {
  if (RUNTIME_MODE !== 'test' || typeof window === 'undefined') return null;
  const params = new URLSearchParams(window.location.search);
  const value = params.get('faction') ?? params.get('headerFaction');
  return value === 'aegis' || value === 'synod' || value === 'veyra' ? value : null;
})();

const zoneMeta: Record<Zone, { title: string; subtitle: string; accent: string }> = {
  resource: { title: 'РЕСУРСНАЯ ЗОНА', subtitle: 'Добыча и энергия', accent: '#38c8ff' },
  industry: { title: 'ПРОМЫШЛЕННАЯ ЗОНА', subtitle: 'Производство', accent: '#f0ad38' },
  military: { title: 'ВОЕННАЯ ЗОНА', subtitle: 'Оборона и флот', accent: '#ee665d' },
};

/** Building that represents each zone on the planet overview hotspots. */
const PLANET_ZONE_EMBLEM_ROLE = { resource: 'metal-production-1', industry: 'construction', military: 'shipyard' } as const;

function formatCountdown(ms: number) {
  const total = Math.max(0, Math.ceil(ms / 1000));
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

function planAsteroidGasBatchForDialog(
  state: SaveState,
  scan: AsteroidGasBatchScan,
  selectedQuantities: Readonly<Record<string, number>>,
  runtime: AsteroidGasBatchRuntime,
): { plan: AsteroidGasBatchPlan; quantities: Readonly<Record<string, number>> } {
  const quantities = { ...selectedQuantities };
  return { plan: planAsteroidGasBatch(state, scan, { quantitiesById: quantities }, runtime), quantities };
}

function asteroidGasBatchView(plan: AsteroidGasBatchPlan, now: number): {
  availableTotal: number;
  equalQuantityMax: number;
  sources: AsteroidBatchSource[];
  targets: AsteroidBatchTarget[];
} {
  const sourceById = new Map(plan.sources.map((source) => [source.planetId, source]));
  const remaining = new Map(plan.sources.map((source) => [source.planetId, source.availableRecyclers]));
  const sources = plan.sources.map((source) => ({
    id: source.planetId,
    name: source.name,
    coordinate: formatUniverseCoordinate(source.coordinate),
    availableCount: source.availableRecyclers,
  }));
  const targets = plan.targets.map((target): AsteroidBatchTarget => {
    const maxQuantity = Math.max(0, ...remaining.values());
    const source = target.originPlanetId ? sourceById.get(target.originPlanetId) : undefined;
    const status = target.status;
    const flightState: AsteroidBatchTarget['flightState'] = status === 'active'
      ? 'active'
      : status === 'ready' || status === 'unselected'
        ? 'ready'
        : status === 'blocked' && (target.blockReason === 'flight-refused' || (target.blockReason === 'no-source' && maxQuantity > 0))
          ? 'ready'
          : 'blocked';
    const flightReason = target.error?.message
      ?? (target.blockReason === 'no-source' ? 'Нет доступного источника для выбранного количества.'
        : target.blockReason === 'request-already-used' ? 'Запрос рейса уже использован. Повторно просканируйте диапазон.'
          : target.blockReason === 'invalid-quantity' ? 'Укажите допустимое количество переработчиков.'
            : target.blockReason === 'conflicting-quantity-options' ? 'Пересоберите распределение рейсов.'
              : undefined);
    if (status === 'ready' && target.originPlanetId) {
      remaining.set(target.originPlanetId, Math.max(0,
        (remaining.get(target.originPlanetId) ?? 0) - (target.acceptedQuantity ?? 0)));
    }
    return {
      id: target.targetId,
      name: target.name,
      coordinate: formatUniverseCoordinate(target.coordinate),
      debrisAvailable: target.hasDebris,
      quantity: Math.max(0, target.requestedQuantity ?? 0),
      maxQuantity,
      etaLabel: target.preview?.ok ? formatCountdown(target.preview.flight.arrivalAt - now) : null,
      flightState,
      ...(flightReason ? { flightReason } : {}),
      ...(source ? { assignedSourceName: source.name } : {}),
    };
  });
  return {
    availableTotal: plan.sources.reduce((total, source) => total + source.availableRecyclers, 0),
    equalQuantityMax: Math.max(0, ...plan.sources.map((source) => source.availableRecyclers)),
    sources,
    targets,
  };
}

function asteroidGasBatchStatus(plan: AsteroidGasBatchPlan, sendMessage?: string): { scanState: AsteroidBatchScanState; statusMessage?: string; validationMessage?: string } {
  if (plan.scanError) {
    const validationMessage = plan.scanError === 'invalid-galaxy' ? 'Выберите галактику из текущей кампании.'
      : plan.scanError === 'invalid-system-range' ? 'Укажите корректный включительный диапазон систем.'
        : plan.scanError === 'simulation-ahead-of-runtime' ? 'Состояние астероидов ещё обновляется. Просканируйте диапазон ещё раз.'
          : 'Не удалось определить время сканирования. Повторите попытку.';
    return { scanState: 'empty', validationMessage };
  }
  if (sendMessage) return { scanState: 'partial', statusMessage: sendMessage };
  if (!plan.targets.length) return { scanState: 'empty' };
  const blocked = plan.targets.filter((target) => target.status === 'blocked');
  const active = plan.targets.filter((target) => target.status === 'active');
  if (blocked.length) {
    const firstReason = blocked.find((target) => target.error)?.error?.message;
    return {
      scanState: 'partial',
      statusMessage: `${blocked.length} из ${plan.targets.length} астероидов пока недоступны.${firstReason ? ` ${firstReason}` : ''}`,
    };
  }
  if (active.length === plan.targets.length) {
    return { scanState: 'ready' };
  }
  return { scanState: 'ready' };
}

function useStageScale() {
  const calc = () => Math.min(window.innerWidth / 1920, window.innerHeight / 1080);
  const [scale, setScale] = useState(calc);
  useEffect(() => {
    // The long-page stage sits at the same letterbox offset as the centred fixed stage.
    document.documentElement.style.setProperty('--asterion-stage-top', `${Math.max(0, Math.round((window.innerHeight - 1080 * scale) / 2))}px`);
    // Screen pixels per design pixel: the planet plates' 16 px gap is kept on screen (planet-screens.css).
    document.documentElement.style.setProperty('--asterion-stage-zoom', String(scale));
  }, [scale]);
  useEffect(() => {
    const onResize = () => setScale(calc());
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);
  return scale;
}

function AegisButton({ children, onClick, disabled = false }: { children: ReactNode; onClick: () => void; disabled?: boolean }) {
  return <button className="aegis-button" disabled={disabled} onClick={onClick}><span>{children}</span></button>;
}

/** Applies the loaded campaign's fixed parameters (speed, galaxies, dimmed Suns) to the runtime. */
function applyCampaignRuntime(state: SaveState, mode: RuntimeMode) {
  if (mode === 'production') setCampaignTimeScale(CAMPAIGN_SPEED_SCALE[state.worldConfig?.world.campaignSpeed ?? 'standard'] ?? 1);
  setActiveGalaxyCount(state.worldConfig?.world.galaxyCount ?? 1);
  publishSunBrightness(state, worldNow());
}

type AchievementObservedPlanet = NonNullable<AchievementProgressSource['planets'][string]>;

type AchievementProgressObserver = {
  planets: Map<string, {
    buildings: AchievementObservedPlanet['buildings'];
    highestBuildingLevel: number;
    totalBuildingLevels: number;
    energy: number;
  }>;
  scienceLevels: AchievementProgressSource['scienceLevels'] | null;
  hasScienceLevels: boolean;
  scienceKey: string;
  commanderUpgradeLevels: AchievementProgressSource['commanderUpgradeLevels'] | null;
  hasCommanderUpgradeLevels: boolean;
  commanderUpgradeKey: string;
};

function developmentAchievementProgressKey(
  source: AchievementProgressSource,
  observed: AchievementProgressObserver,
): string {
  const parts: string[] = [];
  for (const [planetId, planet] of Object.entries(source.planets)) {
    if (!planet) continue;
    const energy = Math.max(0, Math.floor(planet.availableEnergy ?? planet.energy ?? 0));
    let previous = observed.planets.get(planetId);
    if (!previous || previous.buildings !== planet.buildings) {
      let highestBuildingLevel = 0;
      let totalBuildingLevels = 0;
      for (const level of Object.values(planet.buildings)) {
        const normalized = Number.isFinite(level) ? Math.max(0, Math.floor(level)) : 0;
        highestBuildingLevel = Math.max(highestBuildingLevel, normalized);
        totalBuildingLevels += normalized;
      }
      previous = { buildings: planet.buildings, highestBuildingLevel, totalBuildingLevels, energy };
      observed.planets.set(planetId, previous);
    } else if (previous.energy !== energy) {
      previous = { ...previous, energy };
      observed.planets.set(planetId, previous);
    }
    parts.push(`${planetId}:h${previous.highestBuildingLevel}:t${previous.totalBuildingLevels}:e${energy}`);
  }
  parts.push(`player-proofs:${Object.entries(source.playerAchievementProofs ?? {})
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([id, at]) => `${id}:${Number.isSafeInteger(at) ? Math.max(0, Math.floor(at)) : 0}`)
    .join(',')}`);
  if (!observed.hasScienceLevels || observed.scienceLevels !== source.scienceLevels) {
    observed.hasScienceLevels = true;
    observed.scienceLevels = source.scienceLevels ?? null;
    observed.scienceKey = Object.entries(source.scienceLevels ?? {})
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([id, level]) => `${id}:${Number.isFinite(level) ? Math.max(0, Math.floor(level)) : 0}`)
      .join(',');
  }
  if (!observed.hasCommanderUpgradeLevels || observed.commanderUpgradeLevels !== source.commanderUpgradeLevels) {
    observed.hasCommanderUpgradeLevels = true;
    observed.commanderUpgradeLevels = source.commanderUpgradeLevels ?? null;
    observed.commanderUpgradeKey = Object.entries(source.commanderUpgradeLevels ?? {})
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([id, level]) => `${id}:${Number.isFinite(level) ? Math.max(0, Math.floor(level)) : 0}`)
      .join(',');
  }
  parts.push(`science:${observed.scienceKey}`, `commanders:${observed.commanderUpgradeKey}`);
  return parts.join('|');
}

function achievementNotice(records: readonly EarnedAchievementRecord[]): string {
  const names = new Map<DevelopmentAchievementId, string>(DEVELOPMENT_ACHIEVEMENTS.map(({ id, name }) => [id, name]));
  const labels = records.map(({ id }) => names.get(id as DevelopmentAchievementId)).filter((name): name is string => Boolean(name));
  return labels.length === 1
    ? `Получено достижение «${labels[0]}». Очки добавлены в летопись.`
    : `Получено достижений: ${labels.length}. Очки добавлены в летопись.`;
}

type PendingAchievementChronicleWrite = Readonly<{
  chronicle: AchievementChronicle;
  newlyEarned: readonly EarnedAchievementRecord[];
}>;

const SPEED_SUFFIX: Record<string, string> = { slow: ' ×0.5', standard: '', fast: ' ×2' };

export function App({ session = null }: { session?: ActiveSession | null } = {}) {
  const scale = useStageScale();
  const { route: activeRoute, fleetSection: activeFleetSection, navigate } = useNavigation();
  const activeTab = APP_ROUTE_LABELS[activeRoute];
  const [planetViewMode, setPlanetViewMode] = useState<PlanetViewMode>('overview');
  // «Планета» has two parts: the selected planet and «Империя» (all planets).
  const [planetSection, setPlanetSection] = useState<'current' | 'empire'>('current');
  const persistence = useMemo(() => createPersistenceFacade({ mode: RUNTIME_MODE }), []);
  const [state, setState] = useState<SaveState>(() => {
    const loaded = persistence.read();
    applyCampaignRuntime(loaded, RUNTIME_MODE);
    return loaded;
  });
  const [achievementChronicle, setAchievementChronicle] = useState<AchievementChronicle | null>(
    () => RUNTIME_MODE === 'test' ? createAchievementChronicle() : null,
  );
  const [achievementChronicleReady, setAchievementChronicleReady] = useState(RUNTIME_MODE === 'test');
  const [achievementChronicleError, setAchievementChronicleError] = useState<string | null>(null);
  const [achievementStoreRetry, setAchievementStoreRetry] = useState(0);
  const pendingAchievementChronicle = useRef<PendingAchievementChronicleWrite | null>(null);
  const lastAchievementWriteRetry = useRef(0);
  const stateRef = useRef(state);
  stateRef.current = state;
  const achievementCommanderUpgradeLevels = useMemo(
    () => Object.fromEntries(COMMANDER_IDS.map((commanderId) => [commanderId, getOwnerShipUpgradeLevel(state, commanderId)])) as Partial<Record<CommanderId, number>>,
    [state.planets, state.shipUpgradeLevels],
  );
  const achievementSource = {
    planets: state.planets,
    scienceLevels: state.science.levels,
    commanderUpgradeLevels: achievementCommanderUpgradeLevels,
    playerAchievementProofs: state.playerAchievementProofs,
  } satisfies AchievementProgressSource;
  const achievementProgressObserver = useRef<AchievementProgressObserver>({
    planets: new Map(), scienceLevels: null, hasScienceLevels: false, scienceKey: '',
    commanderUpgradeLevels: null, hasCommanderUpgradeLevels: false, commanderUpgradeKey: '',
  });
  const achievementProgressKey = developmentAchievementProgressKey(achievementSource, achievementProgressObserver.current);
  const achievementSourceCache = useRef<{ key: string; source: AchievementProgressSource } | null>(null);
  if (!achievementSourceCache.current || achievementSourceCache.current.key !== achievementProgressKey) {
    achievementSourceCache.current = { key: achievementProgressKey, source: achievementSource };
  }
  const observedAchievementSource = achievementSourceCache.current.source;
  const achievementCampaignId = campaignIdOf(state);
  const achievementScreenData = useMemo(() => achievementChronicle
    ? selectAchievementScreenData(observedAchievementSource, achievementChronicle)
    : null, [achievementChronicle, observedAchievementSource]);
  const currentPlayerAchievementPoints = useMemo(
    () => earnedDevelopmentAchievementPoints(achievementChronicle?.earned ?? []),
    [achievementChronicle],
  );
  const achievementPointsByOwner = useMemo(
    () => selectNpcAchievementPointsByOwner(state),
    [state.espionage?.targets, state.npc, state.profile.playerId],
  );
  // What React rendered (stateRef is also assigned by commands): lets a command notice that its result never reached React.
  const renderedStateRef = useRef(state);
  renderedStateRef.current = state;
  setLiveSaveState(state);
  useEffect(() => () => setLiveSaveState(null), []);
  // The second is not state: the clock is published in the same batch as the world tick's reply (one commit),
  // and only countdown components subscribe to it (shared-clock.ts).
  const [, bumpClock] = useReducer((count: number) => count + 1, 0);
  const now = getClockNow();
  const commitClock = useCallback(() => { publishClock(worldNow()); bumpClock(); }, []);
  // The tick reaches React as a transition (stateRef already holds its world). A player command must not be
  // computed on the older world React still renders, so it first renders that world urgently, then runs.
  const flushCommandSync = useCallback((work: () => void) => {
    if (renderedStateRef.current !== stateRef.current) flushSync(() => setState(stateRef.current));
    flushSync(work);
  }, []);
  const [testTimeScale, setTestTimeScale] = useState<TestTimeScale>(() => resolveTestTimeScale());
  const [asteroidGasBatchDialog, setAsteroidGasBatchDialog] = useState<AsteroidGasBatchDialogSession | null>(null);
  const [toasts, setToasts] = useState<RuntimeToast[]>([]);
  // Toasts take the first spot that covers no control or screen title (toast-placement.ts).
  const toastStackRef = useRef<HTMLDivElement>(null);
  const [toastSpot, setToastSpot] = useState<ToastSpot | null>(null);
  // No free spot for the whole stack: show only the newest toast, in the spot that fits it.
  const [toastCompact, setToastCompact] = useState(false);
  const [lastNotice, setLastNotice] = useState('Система готова. Локальное сохранение активно.');
  const noticeSeq = useRef(0);
  // When a save failure was last shown (null: never in this window).
  const persistenceFailureNotified = useRef<number | null>(null);
  const npcReplayContinuation = useRef<number | null>(null);
  // The game's world lives in a Web Worker (ticks, NPC decisions, catch-ups,
  // save text); App renders a mirror and computes commands on it. Without a
  // worker (tests, or after it fails) App runs the world on this thread as before.
  const liveWorld = useRef<LiveWorldLink | null>(null);
  const liveWorldUnavailable = useRef(RUNTIME_MODE !== 'production' || typeof Worker === 'undefined');
  // Restarts the worker after a failure; gives it up for a cool-down when it keeps failing (live-world-supervisor.ts).
  const liveWorldSupervisor = useRef(new LiveWorldSupervisor());
  const liveWorldCooldownUntil = useRef(0);
  /** Sends what App changed since the world the worker knows it has (commands, selections, settings). */
  const commitToLiveWorld = useCallback(() => {
    const link = liveWorld.current;
    const current = stateRef.current;
    if (!link || current === link.synced.state) return;
    const to = link.nextVersion;
    link.nextVersion += 2;
    const request: LiveWorldRequest = { type: 'commit', from: link.synced.version, to, patch: diffWorld(link.synced.state, current), at: worldNow() };
    link.worker.postMessage(request);
    link.synced = { version: to, state: current };
    link.committedStep = enterLiveWorldStep(link, to);
  }, []);

  /**
   * Keeps the QA notice layer in sync and emits a bottom-left toast. Silent
   * navigation noise still lands in the QA layer but never renders a toast.
   */
  const setNotice = useCallback((text: string, tone: RuntimeToast['tone'] = 'info', group?: ToastGroup, action?: ToastAction) => {
    setLastNotice(text);
    if (SILENT_NOTICE_PATTERNS.some((pattern) => pattern.test(text))) return;
    noticeSeq.current += 1;
    const id = noticeSeq.current;
    setToasts((current) => {
      const grouped = group ? current.find((toast) => toast.group === group.key) : undefined;
      if (group && grouped) {
        // The merged card takes the newest id, so it stays for a full timeout after the last event.
        const items = [...(grouped.items ?? []), group.item];
        return [...current.filter((toast) => toast !== grouped), { id, text: group.summarize(items), tone, group: group.key, items }];
      }
      if (current.some((toast) => toast.text === text)) return current;
      return [...current, { id, text, tone, group: group?.key, items: group ? [group.item] : undefined, ...(action ? { action } : {}) }].slice(-TOAST_STACK_LIMIT);
    });
    window.setTimeout(() => {
      setToasts((current) => current.filter((toast) => toast.id !== id));
    }, TOAST_AUTO_CLOSE_MS);
  }, []);
  useEffect(() => {
    if (RUNTIME_MODE === 'test' || achievementChronicleReady) return;
    const loaded = readAchievementChronicle();
    if (loaded.status === 'ok') {
      setAchievementChronicle(loaded.chronicle);
      setAchievementChronicleReady(true);
      setAchievementChronicleError(null);
      if (loaded.recovered) setNotice('Летопись достижений восстановлена из резервной копии.', 'info');
      return;
    }
    setAchievementChronicle(null);
    setAchievementChronicleReady(false);
    setAchievementChronicleError(loaded.status === 'unavailable'
      ? 'Хранилище летописи достижений недоступно.'
      : loaded.message);
  }, [achievementChronicleReady, achievementStoreRetry, setNotice]);
  useEffect(() => {
    if (RUNTIME_MODE === 'test' || !achievementChronicleReady || achievementStoreRetry === 0) return;
    const latest = readAchievementChronicle();
    if (latest.status === 'ok') {
      const pending = pendingAchievementChronicle.current;
      if (pending) {
        pendingAchievementChronicle.current = {
          ...pending,
          chronicle: mergeAchievementChronicles(pending.chronicle, latest.chronicle),
        };
      }
      setAchievementChronicle((current) => current
        ? mergeAchievementChronicles(current, latest.chronicle)
        : latest.chronicle);
      setAchievementChronicleError(null);
      if (latest.recovered) setNotice('Летопись достижений восстановлена из резервной копии.', 'info');
      return;
    }
    if (latest.status === 'unreadable') setAchievementChronicleError(latest.message);
  }, [achievementChronicleReady, achievementStoreRetry, setNotice]);
  useEffect(() => {
    const retryOnFocus = () => setAchievementStoreRetry((retry) => retry + 1);
    window.addEventListener('focus', retryOnFocus);
    return () => window.removeEventListener('focus', retryOnFocus);
  }, []);
  useEffect(() => {
    const resetTestChronicle = () => {
      if (RUNTIME_MODE !== 'test') return;
      pendingAchievementChronicle.current = null;
      setAchievementChronicle(createAchievementChronicle());
      setAchievementChronicleReady(true);
      setAchievementChronicleError(null);
    };
    window.addEventListener(RUNTIME_RESET_EVENT, resetTestChronicle);
    return () => window.removeEventListener(RUNTIME_RESET_EVENT, resetTestChronicle);
  }, []);
  useEffect(() => {
    if (!achievementChronicleReady || !achievementChronicle) return;
    const pending = pendingAchievementChronicle.current;
    const baseChronicle = pending?.chronicle ?? achievementChronicle;
    const reconciled = reconcileDevelopmentAchievementChronicle(observedAchievementSource, baseChronicle, {
      at: worldNow(),
      ...(achievementCampaignId ? { campaignId: achievementCampaignId } : {}),
    });
    if (RUNTIME_MODE === 'test') {
      if (reconciled.newlyEarned.length) setAchievementChronicle(reconciled.chronicle);
      return;
    }

    let writeCandidate: PendingAchievementChronicleWrite | null = pending;
    if (reconciled.newlyEarned.length) {
      const previousAwards = pending?.newlyEarned ?? [];
      const awardsById = new Map(previousAwards.map((record) => [record.id, record]));
      for (const record of reconciled.newlyEarned) if (!awardsById.has(record.id)) awardsById.set(record.id, record);
      writeCandidate = { chronicle: reconciled.chronicle, newlyEarned: [...awardsById.values()] };
      pendingAchievementChronicle.current = writeCandidate;
    }
    const retryRequested = lastAchievementWriteRetry.current !== achievementStoreRetry;
    if (!writeCandidate || (!reconciled.newlyEarned.length && !retryRequested)) return;
    lastAchievementWriteRetry.current = achievementStoreRetry;

    const written = writeAchievementChronicle(writeCandidate.chronicle);
    if (!written.ok) {
      pendingAchievementChronicle.current = writeCandidate;
      const message = `Не удалось сохранить летопись достижений. ${written.error}`;
      console.error('Asterion: achievement chronicle write failed.', written.error);
      setAchievementChronicleError(message);
      setNotice('Не удалось сохранить летопись достижений. Новые награды пока не засчитаны.', 'error');
      return;
    }

    pendingAchievementChronicle.current = null;
    setAchievementChronicle(writeCandidate.chronicle);
    setAchievementChronicleError(null);
    setNotice(achievementNotice(writeCandidate.newlyEarned), 'success');
  }, [achievementCampaignId, achievementChronicle, achievementChronicleReady, achievementProgressKey, achievementStoreRetry, observedAchievementSource, setNotice]);
  // A command never runs the replay itself: it reads replay metadata only. An
  // unreconciled gap (a save just loaded, or a long background throttle) is
  // frozen as the catch-up target right here, so the refusal holds from this
  // click on, and the bounded catch-up continues in its own tasks.
  const rejectNpcCatchupCommand = useCallback(() => {
    const current = stateRef.current;
    const at = worldNow();
    if (!needsNpcCatchupBefore(current, at)) return false;
    const frozen = freezeNpcCatchupTarget(current, at);
    if (frozen !== current) {
      stateRef.current = frozen;
      setState(frozen);
    }
    setNotice(NPC_CATCHUP_COMMAND_BLOCKED_MESSAGE, 'error');
    return true;
  }, [setNotice]);
  useEffect(() => {
    const handledByApp = new Set<string>([
      FLIGHT_DISPATCH_REQUEST_EVENT,
      FLIGHT_RECALL_REQUEST_EVENT,
      BOT01_INCOMING_SCENARIO_REQUEST_EVENT,
      BOT01_EXPLORATION_SCENARIO_REQUEST_EVENT,
      SPY_REPORT_REQUEST_EVENT,
      SPY_REPORT_ALL_REQUEST_EVENT,
    ]);
    const onCommandRequest = (event: Event) => {
      if (!isGameplayCommandRequestEvent(event.type) || handledByApp.has(event.type)
        || !rejectNpcCatchupCommand()) return;
      event.preventDefault();
      event.stopImmediatePropagation();
    };
    for (const type of APPLICATION_COMMAND_REQUEST_EVENTS) window.addEventListener(type, onCommandRequest, true);
    return () => APPLICATION_COMMAND_REQUEST_EVENTS.forEach((type) => window.removeEventListener(type, onCommandRequest, true));
  }, [rejectNpcCatchupCommand]);
  const dismissToast = useCallback((id: number) => {
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);
  const [planetMenuOpen, setPlanetMenuOpen] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(true);
  const [editingPlanetId, setEditingPlanetId] = useState<PlanetId | null>(null);
  const [editingName, setEditingName] = useState(DEFAULT_PLANET_NAME);
  const [selectedBuildingRole, setSelectedBuildingRole] = useState<BuildingRole | null>(null);
  const [buildingInterior, setBuildingInterior] = useState<BuildingInteriorContext | null>(null);
  const [universeFocusTarget, setUniverseFocusTarget] = useState<UniverseFocusTarget | null>(null);
  const [pirateSystem, setPirateSystem] = useState<PirateSystemSelection>(() => ({ galaxy: state.planets[state.currentPlanetId]?.universeGalaxy ?? 1, system: state.planets[state.currentPlanetId]?.universeSystem ?? 1 }));
  const [pirateFocusTarget, setPirateFocusTarget] = useState<Pick<PirateContactPresentation, 'coordinate' | 'contactCycleKey'> | null>(null);
  const [pirateReportId, setPirateReportId] = useState<string | undefined>();
  const exportPirateBattleAnalysis = useCallback(() => {
    if (RUNTIME_MODE !== 'test') return;
    try {
      const payload = buildPirateBattleAnalysisExport(stateRef.current);
      const json = JSON.stringify(payload, null, 2);
      const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `asterion-pirate-battles-${payload.currentState.exportedBattleCount}-${new Date().toISOString().replace(/[:.]/g, '-')}.json`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
      setNotice(`Пиратские бои: выгружено ${payload.currentState.exportedBattleCount} ${plural(payload.currentState.exportedBattleCount, 'отчёт', 'отчёта', 'отчётов')} в JSON.`, 'success');
    } catch {
      setNotice('Не удалось подготовить выгрузку пиратских боёв.', 'error');
    }
  }, [setNotice]);

  const pirateContacts = useMemo(() => {
    if (activeRoute !== 'operations' && activeRoute !== 'universe') return [];
    return activeRoute === 'operations'
      ? selectOwnedPiratePresentations(state, now)
      : selectPirateContacts(state, now, pirateSystem);
  }, [activeRoute, state, now, pirateSystem]);
  // Test Mode screenshot route only (`#operations-variant-a-<status>`): the QA data is loaded on demand,
  // the shipped game never carries it (audit 13.11, 3.6). Without a live base the fixture brings its own stand-in.
  const operationsVariantAFixtureRequested = RUNTIME_MODE === 'test' && typeof window !== 'undefined' && window.location.hash.startsWith('#operations-variant-a-') ? window.location.hash : '';
  const fixturePirateContact = pirateContacts[0];
  const [operationsVariantAFixture, setOperationsVariantAFixture] = useState<ReturnType<typeof CreateOperationsVariantAQaFixture> | null>(null);
  useEffect(() => {
    if (!operationsVariantAFixtureRequested) { setOperationsVariantAFixture(null); return; }
    let live = true;
    void import('./operations-variant-a-qa-fixture.ts').then((module) => {
      const status = module.getOperationsVariantAQaStatus(RUNTIME_MODE);
      if (live && status) setOperationsVariantAFixture(module.createOperationsVariantAQaFixture(fixturePirateContact, state.profile.playerId, status));
    });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [operationsVariantAFixtureRequested, fixturePirateContact?.contactCycleKey, state.profile.playerId]);
  const completedPirateOperations = useMemo(() => {
    if (activeRoute !== 'operations') return [];
    const reports = new Map(state.combat.reports.map((report) => [report.id, report]));
    const successfulFlights = new Map(state.flights.records
      .filter((flight) => flight.missionId === 'pirate-elimination'
        && flight.pirateSnapshot && flight.attackResolution?.reportId
        && reports.has(flight.attackResolution.reportId))
      .map((flight) => [`${flight.pirateSnapshot!.contactCycleKey}:${flight.attackResolution!.resolvedAt}`, flight.attackResolution!.reportId]));
    return Object.values(state.pirate?.contact.defeatedCycles ?? {})
      .sort((left, right) => right.defeatedAt - left.defeatedAt)
      .flatMap((defeat) => {
        const reportId = successfulFlights.get(`${defeat.contactCycleKey}:${defeat.defeatedAt}`);
        const report = reportId ? reports.get(reportId) : undefined;
        return reportId && report ? [{
          cycleKey: defeat.contactCycleKey, coordinate: defeat.coordinate, reportId, defeatedAt: defeat.defeatedAt,
          rounds: report.roundCount, debris: report.debris ?? 0,
          ...(report.pirateReward ? {reward:report.pirateReward}:{}),
        }] : [];
      })
      .slice(0, 50);
  }, [activeRoute, state.pirate?.contact.defeatedCycles, state.flights.records, state.combat.reports]);

  // Expired accepted targets are no longer actionable. Drop their saved UI
  // selections instead of accumulating one entry for every abandoned cycle.
  useEffect(() => {
    if (activeRoute !== 'operations') return;
    const liveIds = new Set(pirateContacts.map((contact) => pirateOperationId(contact.contactCycleKey)));
    runOutsideApplicationCommand(() => {
      const current = stateRef.current;
      const nextItems = current.operations.items.filter((item) => !item.id.startsWith('pirate:pirate-cycle-v1:') || liveIds.has(item.id));
      if (nextItems.length !== current.operations.items.length) {
        const next = { ...current, operations: { items: nextItems } };
        stateRef.current = next;
        setState(next);
      }
    });
  }, [activeRoute, pirateContacts, now]);

  const onPirateSystemChange = useCallback((selection: PirateSystemSelection) => {
    setPirateSystem((current) => current.galaxy === selection.galaxy && current.system === selection.system ? current : selection);
  }, []);
  const pirateProfileCycleSignature = pirateContacts.map((contact) => contact.contactCycleKey).join('|');
  useEffect(() => {
    const visible = activeRoute === 'operations' || activeRoute === 'universe' ? pirateContacts : [];
    runOutsideApplicationCommand(() => {
      const next = materializePirateProfiles(stateRef.current, visible);
      if (next !== stateRef.current) {
        stateRef.current = next;
        setState(next);
      }
    });
    // Profile snapshots are frozen on observing a new cycle, not on countdown ticks.
  }, [activeRoute, pirateProfileCycleSignature]);

  const activeRouteRef = useRef(activeRoute);
  const navigateTo = (nextRoute: AppRoute) => {
    // A screen switch closes the active toasts: stale cross-screen notices
    // must not linger over the newly opened section.
    if (activeRouteRef.current !== nextRoute) {
      activeRouteRef.current = nextRoute;
      setToasts([]);
    }
    navigate(nextRoute);
    if (nextRoute === 'fleets') {
      window.setTimeout(() => window.dispatchEvent(new Event(FLEET_ROOT_REQUEST_EVENT)), 0);
    }
  };

  const openColonizationLaunch = (coordinate: { galaxy: number; system: number; position: number }) => {
    clearBuildingInterior();
    navigateTo('fleets');
    setPlanetViewMode('overview');
    setPlanetMenuOpen(false);
    setNotice(`Цель колонизации выбрана: [${coordinate.galaxy}:${coordinate.system}:${coordinate.position}].`);
    window.setTimeout(() => {
      window.dispatchEvent(new CustomEvent<FlightLaunchContext>(FLIGHT_LAUNCH_CONTEXT_EVENT, {
        detail: {
          missionId: 'colonize',
          targetKind: 'empty',
          destination: { kind: 'coordinate', coordinate },
        },
      }));
    }, 40);
  };

  const openAsteroidRecyclerLaunch = (target: { spawnIndex: number; coordinate: UniverseCoordinate }) => {
    clearBuildingInterior();
    navigateTo('fleets');
    setPlanetViewMode('overview');
    setPlanetMenuOpen(false);
    setNotice(`Астероид выбран для переработки: сначала сбор газа, затем обломков — [${target.coordinate.galaxy}:${target.coordinate.system}:${target.coordinate.position}].`);
    window.setTimeout(() => {
      window.dispatchEvent(new CustomEvent<FlightLaunchContext>(FLIGHT_LAUNCH_CONTEXT_EVENT, {
        detail: {
          missionId: 'gas',
          targetKind: 'asteroid',
          destination: { kind: 'coordinate', coordinate: target.coordinate },
        },
      }));
    }, 40);
  };

  const openPirateAttack = (contact: PirateContactPresentation) => {
    const eligible = selectOwnedPirateTargets(stateRef.current, worldNow()).some((target) =>
      target.contactCycleKey === contact.contactCycleKey
      && target.coordinate.galaxy === contact.coordinate.galaxy
      && target.coordinate.system === contact.coordinate.system
      && target.coordinate.position === contact.coordinate.position);
    if (!eligible) {
      setNotice('Пиратский рейд доступен только в системах, где есть ваша колония и действующий контакт.', 'error');
      return;
    }
    clearBuildingInterior();
    navigateTo('fleets');
    setPlanetViewMode('overview');
    setPlanetMenuOpen(false);
    window.setTimeout(() => window.dispatchEvent(new CustomEvent<FlightLaunchContext>(FLIGHT_LAUNCH_CONTEXT_EVENT, {
      detail: { missionId: 'pirate-elimination', contactCycleKey: contact.contactCycleKey,
        destination: { kind: 'coordinate', coordinate: { ...contact.coordinate } },
        targetKind: 'pirate', targetRelation: 'neutral', targetPlanetName: 'Пираты' },
    })), 40);
  };
  const launchPirateRecon = (contact: PirateContactPresentation) => {
    if (rejectNpcCatchupCommand()) return;
    const result = dispatchFlight(stateRef.current, { requestId: `pirate-recon-${crypto.randomUUID()}`,
      missionId: 'pirate-recon', contactCycleKey: contact.contactCycleKey,
      originPlanetId: stateRef.current.currentPlanetId,
      destination: { kind: 'coordinate', coordinate: { ...contact.coordinate } },
      selectedShips: { 'spy-probe': 1 }, targetKind: 'pirate', targetRelation: 'neutral',
    }, { now: worldNow(), mode: RUNTIME_MODE, testTimeScale });
    if (result.ok) { stateRef.current = result.state; setState(result.state); setNotice(result.notice); }
    else setNotice(result.error.message, 'error');
  };
  const openPirateReport = (reportId: string) => { setPirateReportId(reportId); navigateTo('reports'); };
  const focusPirateUniverse = (contact: PirateContactPresentation) => { setPirateFocusTarget(contact); navigateTo('universe'); };
  const openPirateReconCoordinate = (coordinate: UniverseCoordinate, contactCycleKey: string) => {
    setUniverseFocusTarget(null);
    setPirateFocusTarget({ coordinate, contactCycleKey });
    navigateTo('universe');
    setNotice(`Вселенная: открыта система ${coordinate.system} по архивной разведке.`);
  };

  useEffect(() => {
    if (RUNTIME_MODE !== 'test') return;
    persistence.writeTestTimeScale(testTimeScale);
  }, [persistence, testTimeScale]);

  useEffect(() => {
    const onFleetUiUpdate = (event: Event) => {
      const update = (event as CustomEvent<FleetUiUpdate>).detail;
      const next = { ...stateRef.current, fleetUi: applyFleetUiUpdate(stateRef.current.fleetUi, update) };
      stateRef.current = next;
      setState(next);
    };
    window.addEventListener(FLEET_UI_UPDATE_EVENT, onFleetUiUpdate);
    return () => window.removeEventListener(FLEET_UI_UPDATE_EVENT, onFleetUiUpdate);
  }, []);

  useEffect(() => {
    const onDispatchRequest = (event: Event) => {
      const detail = (event as CustomEvent<DispatchFlightCommand & { now?: number }>).detail;
      if (rejectNpcCatchupCommand()) {
        const result = { ok: false as const, state: stateRef.current,
          error: { code: 'invalid-command' as const, message: NPC_CATCHUP_COMMAND_BLOCKED_MESSAGE } };
        window.dispatchEvent(new CustomEvent(FLIGHT_COMMAND_RESULT_EVENT, { detail: result }));
        return;
      }
      const result = dispatchFlight(stateRef.current, detail, {
        now: detail.now ?? worldNow(),
        mode: RUNTIME_MODE,
        testTimeScale,
      });
      if (result.ok) {
        stateRef.current = result.state;
        setState(result.state);
        setNotice(result.notice);
      } else {
        setNotice(result.error.message, 'error');
      }
      window.dispatchEvent(new CustomEvent(FLIGHT_COMMAND_RESULT_EVENT, { detail: result }));
    };
    const onRecallRequest = (event: Event) => {
      const detail = (event as CustomEvent<{ flightId: string; now?: number }>).detail;
      if (rejectNpcCatchupCommand()) {
        const result = { ok: false as const, state: stateRef.current,
          error: { code: 'invalid-command' as const, message: NPC_CATCHUP_COMMAND_BLOCKED_MESSAGE } };
        window.dispatchEvent(new CustomEvent(FLIGHT_COMMAND_RESULT_EVENT, { detail: result }));
        return;
      }
      const result = recallFlight(stateRef.current, detail.flightId, {
        now: detail.now ?? worldNow(),
        mode: RUNTIME_MODE,
        testTimeScale,
      });
      if (result.ok) {
        stateRef.current = result.state;
        setState(result.state);
        setNotice(result.notice);
      } else {
        setNotice(result.error.message, 'error');
      }
      window.dispatchEvent(new CustomEvent(FLIGHT_COMMAND_RESULT_EVENT, { detail: result }));
    };
    const onBot01ScenarioRequest = (event: Event) => {
      if (rejectNpcCatchupCommand()) return;
      const detail = (event as CustomEvent<{ now?: number }>).detail;
      const result = startBot01IncomingScenario(stateRef.current, {
        now: detail.now ?? worldNow(),
        mode: RUNTIME_MODE,
        testTimeScale,
      });
      if (result.ok) {
        stateRef.current = result.state;
        setState(result.state);
        setNotice(result.notice);
      } else {
        setNotice(result.error.message, 'error');
      }
      window.dispatchEvent(new CustomEvent(FLIGHT_COMMAND_RESULT_EVENT, { detail: result }));
    };
    const onBot01ExplorationScenarioRequest = (event: Event) => {
      if (rejectNpcCatchupCommand()) return;
      if(RUNTIME_MODE !== 'test') return;
      const detail=(event as CustomEvent<{now?:number}>).detail;
      const now=detail?.now ?? worldNow();
      const candidates=selectExplorationTargets(stateRef.current,now,'test',25);
      const node=candidates.find(item=>explorationTargetStatus(stateRef.current,item)==='free'
        && (item.special?.expiresAt ?? 0)-now>180_000);
      if(!node){
        setNotice('Нет свободного исследовательского объекта с достаточным временем для перелёта Bot 01.','error');
        return;
      }
      const result=dispatchBot01Exploration(stateRef.current,node,now,testTimeScale);
      if(!result.ok){setNotice(result.notice,'error');return;}
      stateRef.current=result.state;
      setState(result.state);
      setNotice('Bot 01 вылетел к '+node.name+'. После прибытия открой «Операции», прими объект и нажми «Атаковать».');
      navigateTo('operations');
    };
        const onEditTargetRequest = () => {
      clearBuildingInterior();
      navigateTo('universe');
      setNotice('Выберите новую свободную координату для колонизации.');
    };
    const onSpyReportRequest = (event: Event) => {
      const detail = (event as CustomEvent<{ missionId: string; now?: number }>).detail;
      if (rejectNpcCatchupCommand()) {
        const result = { ok: false as const, state: stateRef.current,
          error: { code: 'invalid-command' as const, message: NPC_CATCHUP_COMMAND_BLOCKED_MESSAGE } };
        window.dispatchEvent(new CustomEvent(SPY_REPORT_RESULT_EVENT, { detail: result }));
        return;
      }
      const result = requestSpyReport(stateRef.current, detail.missionId, { now: detail.now ?? worldNow() });
      if (result.ok) {
        stateRef.current = result.state;
        setState(result.state);
        setNotice(result.notice);
      } else {
        if (result.state !== stateRef.current) {
          stateRef.current = result.state;
          setState(result.state);
        }
        setNotice(result.error.message, 'error');
      }
      window.dispatchEvent(new CustomEvent(SPY_REPORT_RESULT_EVENT, { detail: result }));
    };
    const onSpyReportAllRequest = (event: Event) => {
      const detail = (event as CustomEvent<{ missionIds?: string[]; now?: number }>).detail;
      if (rejectNpcCatchupCommand()) {
        const result = { ok: false as const, state: stateRef.current,
          error: { code: 'invalid-command' as const, message: NPC_CATCHUP_COMMAND_BLOCKED_MESSAGE } };
        window.dispatchEvent(new CustomEvent(SPY_REPORT_RESULT_EVENT, { detail: result }));
        return;
      }
      const result = requestAllSpyReports(stateRef.current, detail.missionIds ?? [], { now: detail.now ?? worldNow() });
      if (result.ok) {
        stateRef.current = result.state;
        setState(result.state);
        setNotice(result.notice);
      } else {
        if (result.state !== stateRef.current) {
          stateRef.current = result.state;
          setState(result.state);
        }
        setNotice(result.error.message, 'error');
      }
      window.dispatchEvent(new CustomEvent(SPY_REPORT_RESULT_EVENT, { detail: result }));
    };
    window.addEventListener(FLIGHT_DISPATCH_REQUEST_EVENT, onDispatchRequest);
    window.addEventListener(FLIGHT_RECALL_REQUEST_EVENT, onRecallRequest);
    window.addEventListener(BOT01_INCOMING_SCENARIO_REQUEST_EVENT, onBot01ScenarioRequest);
    window.addEventListener(BOT01_EXPLORATION_SCENARIO_REQUEST_EVENT,onBot01ExplorationScenarioRequest);
    window.addEventListener(FLIGHT_EDIT_TARGET_REQUEST_EVENT, onEditTargetRequest);
    window.addEventListener(SPY_REPORT_REQUEST_EVENT, onSpyReportRequest);
    window.addEventListener(SPY_REPORT_ALL_REQUEST_EVENT, onSpyReportAllRequest);
    return () => {
      window.removeEventListener(FLIGHT_DISPATCH_REQUEST_EVENT, onDispatchRequest);
      window.removeEventListener(FLIGHT_RECALL_REQUEST_EVENT, onRecallRequest);
      window.removeEventListener(BOT01_INCOMING_SCENARIO_REQUEST_EVENT, onBot01ScenarioRequest);
      window.removeEventListener(BOT01_EXPLORATION_SCENARIO_REQUEST_EVENT,onBot01ExplorationScenarioRequest);
      window.removeEventListener(FLIGHT_EDIT_TARGET_REQUEST_EVENT, onEditTargetRequest);
      window.removeEventListener(SPY_REPORT_REQUEST_EVENT, onSpyReportRequest);
      window.removeEventListener(SPY_REPORT_ALL_REQUEST_EVENT, onSpyReportAllRequest);
    };
  }, [rejectNpcCatchupCommand, testTimeScale]);

  useEffect(() => {
    const onCombatPriorityChanged = (event: Event) => {
      const priority = (event as CustomEvent<CombatPriorityState>).detail;
      setState((current) => ({
        ...current,
        schemaVersion: SAVE_SCHEMA_VERSION,
        combatPriority: migrateCombatPriority(priority),
      }));
    };

    window.addEventListener(COMBAT_PRIORITY_CHANGED_EVENT, onCombatPriorityChanged);
    return () => window.removeEventListener(COMBAT_PRIORITY_CHANGED_EVENT, onCombatPriorityChanged);
  }, []);
  useEffect(() => {
    const onBattleHistoryChanged = (event: Event) => {
      const history = (event as CustomEvent<BattleHistoryState>).detail;
      setState((current) => ({
        ...current,
        schemaVersion: SAVE_SCHEMA_VERSION,
        combat: migrateBattleHistory(history, RUNTIME_MODE),
      }));
    };

    window.addEventListener(BATTLE_HISTORY_CHANGED_EVENT, onBattleHistoryChanged);
    return () => window.removeEventListener(BATTLE_HISTORY_CHANGED_EVENT, onBattleHistoryChanged);
  }, []);
  useEffect(() => {
    const onSimulatorStateChanged = (event: Event) => {
      const simulator = (event as CustomEvent<SimulatorState>).detail;
      setState((current) => ({
        ...current,
        schemaVersion: SAVE_SCHEMA_VERSION,
        combatSimulator: migrateSimulatorState(simulator),
      }));
    };

    window.addEventListener(SIMULATOR_STATE_CHANGED_EVENT, onSimulatorStateChanged);
    return () => window.removeEventListener(SIMULATOR_STATE_CHANGED_EVENT, onSimulatorStateChanged);
  }, []);
  // Build planner: starts the next planned upgrade, but only while the player is in the game
  // (window visible and focused, no catch-up running). Never from a background, offline or server tick.
  const hasBuildPlans = Boolean(state.fleetUi?.buildPlans);
  useEffect(() => {
    if (!hasBuildPlans) return;
    if (document.visibilityState !== 'visible' || !document.hasFocus()) return;
    // flushSync may not run inside an effect, so the command goes in its own task, like a click would.
    const timer = window.setTimeout(() => {
      if (document.visibilityState !== 'visible' || !document.hasFocus()) return;
      const at = worldNow();
      const current = stateRef.current;
      if (isApplicationCommandBlocked(current) || needsNpcCatchupBefore(current, at)) return;
      // Auto-starts are ordinary build orders and say nothing: the queue and the planner show them.
      enqueueApplicationStateUpdate(stateRef, setState, (latest) => {
        const result = runBuildPlans(latest, { now: at, mode: RUNTIME_MODE, testTimeScale });
        return { state: result.state, result };
      }, flushCommandSync, renderedStateRef, noteStateHeal);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [now, hasBuildPlans, testTimeScale]);
  // The map's timed-object schedules (pirates, unique worlds, anomalies) run
  // from the 2026-01-01 epoch; build them in idle time instead of inside the
  // frame of the first NPC decision or system view that needs them.
  const galaxyCount = state.worldConfig?.world.galaxyCount ?? 1;
  useEffect(() => {
    if (typeof window.requestIdleCallback !== 'function') return;
    let handle = 0;
    const step = (deadline: IdleDeadline) => {
      if (!warmUniverseTimedSchedules(galaxyCount, worldNow() + 3_600_000, () => deadline.timeRemaining() > 2)) {
        handle = window.requestIdleCallback(step);
      }
    };
    handle = window.requestIdleCallback(step);
    return () => window.cancelIdleCallback(handle);
  }, [galaxyCount]);
  useEffect(() => bindScienceEventBridge({
    target: window,
    getState: () => stateRef.current,
    getContext: (eventNow) => ({
      planetId: stateRef.current.currentPlanetId,
      mode: RUNTIME_MODE,
      testTimeScale,
      now: eventNow,
      rng: Math.random,
    }),
    commit: (nextState) => {
      if (rejectNpcCatchupCommand()) return;
      stateRef.current = nextState;
      setState(nextState);
    },
    onNotice: setNotice,
  }), [rejectNpcCatchupCommand, testTimeScale]);
  useEffect(() => bindFleetProductionEventBridge({
    target: window,
    getState: () => stateRef.current,
    getContext: (eventNow) => ({
      planetId: stateRef.current.currentPlanetId,
      mode: RUNTIME_MODE,
      testTimeScale,
      now: eventNow,
      rng: Math.random,
    }),
    commit: (nextState) => {
      if (rejectNpcCatchupCommand()) return;
      stateRef.current = nextState;
      setState(nextState);
    },
    onNotice: setNotice,
  }), [rejectNpcCatchupCommand, testTimeScale]);
  useEffect(() => bindRepairEventBridge({
    target: window,
    getState: () => stateRef.current,
    commit: (nextState) => {
      if (rejectNpcCatchupCommand()) return;
      stateRef.current = nextState;
      setState(nextState);
    },
    onNotice: setNotice,
  }), [rejectNpcCatchupCommand]);
  useEffect(() => bindCombatResultEventBridge({
    target: window,
    getState: () => stateRef.current,
    commit: (nextState) => {
      if (rejectNpcCatchupCommand()) return;
      stateRef.current = nextState;
      setState(nextState);
    },
    onNotice: setNotice,
  }), [rejectNpcCatchupCommand]);
  useEffect(() => bindCombatResolutionEventBridge({
    target: window,
    getState: () => stateRef.current,
    commit: (nextState) => {
      if (rejectNpcCatchupCommand()) return;
      stateRef.current = nextState;
      setState(nextState);
    },
    onNotice: setNotice,
  }), [rejectNpcCatchupCommand]);
  const presenceMinute = Math.floor(now / 60_000);
  // Another window of the game writes the same save on every tick. A save written by this build
  // carries a writer marker (see `isCurrentBuildSave`): such a write is adopted and not written
  // back. A write without it comes from an older build still open on the same origin (e.g. another
  // GitHub Pages preview); it never stops overwriting the save every second (a just-built «Палата
  // управления» kept reverting to 0), so this window restores its own state and asks the player to
  // close the other window.
  const adoptedFromOtherWindow = useRef<SaveState | null>(null);
  const [foreignWriterAt, setForeignWriterAt] = useState<number | null>(null);
  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.storageArea !== window.localStorage || event.key !== persistence.saveKey) return;
      if (event.newValue !== null && !isCurrentBuildSave(event.newValue)) {
        setForeignWriterAt(worldNow());
        persistence.write(stateRef.current);
        return;
      }
      const loaded = persistence.load();
      // An unreadable or newer-schema write is never adopted as a fresh campaign;
      // the write guard keeps it intact and this window stops overwriting it.
      if (loaded.status !== 'loaded') {
        setForeignWriterAt(worldNow());
        return;
      }
      adoptedFromOtherWindow.current = loaded.state;
      setState(loaded.state);
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [persistence]);
  // How long the last full save write took on this thread (serialize + store).
  const lastWriteCostMs = useRef(0);
  // Every write takes a number; a sliced write is stored only if no write came after it started.
  const writeSequence = useRef(0);
  const slicedWriteRunning = useRef(false);
  const reportWriteResult = useCallback((result: ReturnType<typeof persistence.write>) => {
    if (!result.ok) {
      // A save near the storage limit can alternate between failing and
      // succeeding; tell the player once in a while, not on every write.
      const now = worldNow();
      if (persistenceFailureNotified.current === null || now - persistenceFailureNotified.current >= SAVE_FAILURE_NOTICE_INTERVAL_MS) {
        persistenceFailureNotified.current = now;
        const reason = result.error.trim().slice(0, 160);
        setNotice(reason ? `Не удалось сохранить игру: ${reason}` : 'Не удалось сохранить игру в браузере.', 'error');
      }
    }
  }, [setNotice]);
  const writeSave = useCallback((value: SaveState) => {
    writeSequence.current += 1;
    const startedAt = performance.now();
    const result = persistence.write(value);
    lastWriteCostMs.current = performance.now() - startedAt;
    reportWriteResult(result);
  }, [persistence, reportWriteResult]);
  /** The same write with the text made in short steps between frames. */
  const writeSaveInSlices = useCallback((value: SaveState) => {
    const sequence = ++writeSequence.current;
    slicedWriteRunning.current = true;
    const pause = () => new Promise<void>((resolve) => { window.setTimeout(resolve, 0); });
    void serializeSaveForStorageInSlices(value, persistence.mode, LIVE_TICK_PERSIST_SLICE_MS, pause).then(({ text, computeMs }) => {
      if (writeSequence.current !== sequence) return;
      slicedWriteRunning.current = false;
      const startedAt = performance.now();
      const result = persistence.writeSerialized(text);
      lastWriteCostMs.current = computeMs + performance.now() - startedAt;
      reportWriteResult(result);
    }, (error: unknown) => {
      if (writeSequence.current !== sequence) return;
      slicedWriteRunning.current = false;
      writeSave(value);
      console.error('Sliced save serialization failed; saved at once.', error);
    });
  }, [persistence, reportWriteResult, writeSave]);
  const lastThrottledWriteAt = useRef(0);
  // The last state a clock tick produced (see the autosave below).
  const clockTickState = useRef<SaveState | null>(null);
  // Restarts the live world worker on another world (set below, used by the autosave effect).
  const restartLiveWorld = useRef<(state: SaveState) => void>(() => undefined);
  // A deferred tick write must not be lost when the window closes.
  useEffect(() => {
    const flush = () => {
      const link = liveWorld.current;
      if (link) {
        // The window's copy is saved below: first the quiet fields the worker already sent.
        link.quiet.flush();
        // The worker saves its catch-up progress itself; App's copy is the frozen start.
        if (isNpcCatchupPending(link.synced.state)) return;
        // As before the worker: only a change already made and not yet saved (the play time is folded in on unload).
        if (link.committedStep > link.savedStep) writeSave(stateRef.current);
        return;
      }
      if (deferredThrottledWrite.current === null && !slicedWriteRunning.current) return;
      if (deferredThrottledWrite.current !== null) window.clearTimeout(deferredThrottledWrite.current);
      deferredThrottledWrite.current = null;
      slicedWriteRunning.current = false;
      writeSave(stateRef.current);
    };
    // A page on its way out takes no more save text from the worker: a write
    // queued behind the unload would land over whatever the save is by then.
    const leave = () => {
      flush();
      liveWorld.current?.worker.terminate();
      liveWorld.current = null;
    };
    window.addEventListener('pagehide', leave);
    window.addEventListener('beforeunload', leave);
    window.addEventListener(SAVE_FLUSH_EVENT, flush);
    return () => {
      window.removeEventListener('pagehide', leave);
      window.removeEventListener('beforeunload', leave);
      window.removeEventListener(SAVE_FLUSH_EVENT, flush);
    };
  }, [writeSave]);
  const deferredThrottledWrite = useRef<number | null>(null);
  useEffect(() => () => {
    if (deferredThrottledWrite.current !== null) window.clearTimeout(deferredThrottledWrite.current);
  }, []);
  useEffect(() => {
    if (adoptedFromOtherWindow.current === state) {
      adoptedFromOtherWindow.current = null;
      // Another window's world: the worker starts over from it.
      if (liveWorld.current) restartLiveWorld.current(state);
      return;
    }
    // The live world worker writes the save; App sends it what changed.
    if (liveWorld.current) {
      commitToLiveWorld();
      return;
    }
    if (deferredThrottledWrite.current !== null) {
      window.clearTimeout(deferredThrottledWrite.current);
      deferredThrottledWrite.current = null;
    }
    // Clock ticks only advance time, which a reload replays identically, so a
    // late-game world (tens of MB of JSON) is not re-serialized every second.
    // Player commands and everything else are written at once.
    const interval = isNpcCatchupPending(state) ? NPC_CATCHUP_PERSIST_INTERVAL_MS
      : state === clockTickState.current ? Math.min(LIVE_TICK_PERSIST_MAX_INTERVAL_MS, lastWriteCostMs.current * LIVE_TICK_PERSIST_COST_FACTOR) : 0;
    if (interval > 0) {
      const wait = lastThrottledWriteAt.current + interval - worldNow();
      if (wait > 0) {
        // Trailing write of this prefix unless a newer state replaces it first.
        deferredThrottledWrite.current = window.setTimeout(() => {
          deferredThrottledWrite.current = null;
          lastThrottledWriteAt.current = worldNow();
          writeSaveInSlices(state);
        }, wait);
        return;
      }
      lastThrottledWriteAt.current = worldNow();
      if (state === clockTickState.current) {
        writeSaveInSlices(state);
        return;
      }
    }
    writeSave(state);
  }, [commitToLiveWorld, persistence, state, writeSave, writeSaveInSlices]);
  useEffect(() => {
    publishApplicationRuntimeSnapshot(
      state,
      { planetId: state.currentPlanetId, now, mode: RUNTIME_MODE, testTimeScale },
      window,
      currentPlayerAchievementPoints,
      achievementPointsByOwner,
    );
  }, [achievementPointsByOwner, currentPlayerAchievementPoints, now, state, testTimeScale]);
  /**
   * Reconciles to `at`. A pending NPC catch-up keeps taking bounded replay
   * chunks inside one task until `budgetMs` of compute is spent, then
   * publishes only the last consistent prefix: React and autosave see one
   * state per task instead of one per 64-event chunk.
   */
  const buildNoticeBatch = useRef<BuildNoticeBatch | null>(null);
  const buildNoticeTimer = useRef<number | null>(null);
  useEffect(() => () => { if (buildNoticeTimer.current != null) window.clearTimeout(buildNoticeTimer.current); }, []);
  /** Turns the player's runtime events (completions, arrivals, Sun raids) into notices. */
  const announceRuntimeEvents = useCallback((events: readonly RuntimeReconcileEvent[], resultState: SaveState) => {
    const result = { state: resultState };
    events.forEach((event) => {
      if (event.kind === 'science') {
        const names = event.scienceIds
          .map((scienceId) => SCIENCE_CATALOG.find((science) => science.id === scienceId)?.name ?? `Наука ${scienceId}`)
          .join(', ');
        setNotice(`Наука: исследование завершено — ${names}.`, 'success');
      } else if (event.kind === 'building') {
        const planet = result.state.planets[event.planetId] ?? result.state.planets[result.state.currentPlanetId];
        const name = getBuildingDefinition(event.assetRole, result.state.profile.factionId).name;
        // Short builds finish quietly; the rest wait a moment and come out as one notice with one sound.
        const at = worldNow();
        buildNoticeBatch.current = addBuildCompletion(buildNoticeBatch.current, { planetId: event.planetId, planetName: planet.name, name, durationMs: event.durationMs, at });
        if (buildNoticeBatch.current) {
          if (buildNoticeTimer.current != null) window.clearTimeout(buildNoticeTimer.current);
          buildNoticeTimer.current = window.setTimeout(() => {
            buildNoticeTimer.current = null;
            const text = buildNoticeText(buildNoticeBatch.current);
            buildNoticeBatch.current = null;
            if (text) setNotice(text, 'success');
          }, Math.max(0, buildNoticeDueAt(buildNoticeBatch.current) - at));
        }
      } else if (event.kind === 'recycling') {
        const planet = result.state.planets[event.planetId] ?? result.state.planets[result.state.currentPlanetId];
        setNotice(`${planet.name}: результат переработки автоматически зачислен`, 'success');
      } else if (event.kind === 'spaceport') {
        const names = event.tasks
          .map((task) => getSpaceportUpgradeEntity(task.track, task.shipId, result.state.profile.factionId)?.name ?? task.shipId)
          .join(', ');
        const planet = result.state.planets[event.planetId] ?? result.state.planets[result.state.currentPlanetId];
        setNotice(`${planet.name}: космодром — улучшение завершено — ${names}.`, 'success');
      } else if (event.kind === 'fleet-production') {
        const names = event.completed
          .map((item) => getFleetProductionEntity(item.queueKind, item.itemId, result.state.profile.factionId)?.name ?? item.itemId)
          .join(', ');
        const planet = result.state.planets[event.planetId] ?? result.state.planets[result.state.currentPlanetId];
        setNotice(`${planet.name}: верфь — производство завершено — ${names}.`, 'success');
      } else if (event.kind === 'sun-raid') {
        event.notices.forEach((notice) => {
          const toast = sunNoticeToastRef.current(notice);
          setNotice(toast.text, notice.tone, undefined, toast.action);
        });
      } else if (event.kind === 'flight') {
        event.events.filter((flightEvent) => isFlightEventForPlayer(flightEvent, result.state.profile.playerId)).forEach((flightEvent) => setNotice(
          flightEvent.status === 'spy-report' || flightEvent.status === 'spy-detected'
            ? `Проверьте системные сообщения. ${flightEvent.notice}`
            : flightEvent.notice,
        ));
      }
    });
  }, [setNotice]);
  /**
   * The worker cannot go on (an error, a patch that does not apply, a hang): it is started again from the world
   * this window has (the last good one). A worker that keeps failing is left alone for a few minutes and the
   * window runs the world meanwhile; then it is tried again.
   */
  const stopLiveWorld = useCallback((reason: string) => {
    const link = liveWorld.current;
    if (!link) return;
    link.worker.terminate();
    liveWorld.current = null;
    setNpcCatchupProgress(null);
    const decision = liveWorldSupervisor.current.onFailure(performance.now());
    if (decision.action === 'restart') {
      console.error(`Live world worker failed; restarting it from the window's world (${decision.restartsInWindow}). ${reason}`);
      // The window's world (not the worker's, which may be broken) is the last good state.
      if (!isNpcCatchupPending(stateRef.current)) writeSave(stateRef.current);
    } else {
      console.error(`Live world worker keeps failing; the world runs in the window until the next try. ${reason}`);
      liveWorldUnavailable.current = true;
      liveWorldCooldownUntil.current = decision.retryAt;
      if (!isNpcCatchupPending(stateRef.current)) writeSave(stateRef.current);
    }
    commitClock();
  }, [commitClock, writeSave]);
  /** Starts the live world worker on `initial` (a load, another window's world). */
  const startLiveWorld = useCallback((initial: SaveState): boolean => {
    liveWorld.current?.worker.terminate();
    liveWorld.current = null;
    let worker: Worker;
    try {
      worker = new LiveWorldWorker();
    } catch (error) {
      console.error('Live world worker unavailable; the world runs on the UI thread.', error);
      liveWorldUnavailable.current = true;
      return false;
    }
    const link: LiveWorldLink = {
      worker, synced: { version: 0, state: initial }, nextVersion: 2, tickInFlight: false,
      // A batch waiting when this link ends is written nowhere (stateRef may already hold another world).
      quiet: new QuietInbox(() => (liveWorld.current === link ? [link.synced.state, stateRef.current] : []), undefined, undefined, (ms) => noteLiveWorldDuration('quiet-apply', ms)),
      steps: new Map([[0, 0]]), step: 0, committedStep: 0, savedStep: 0, tickSentAt: performance.now(), lastHeardAt: performance.now(),
    };
    liveWorld.current = link;
    worker.onmessage = (event: MessageEvent<LiveWorldResponse>) => {
      if (liveWorld.current !== link) return;
      const message = event.data;
      link.lastHeardAt = performance.now();
      // A message that cannot be applied (a patch for a record the window lacks) must not leave the two worlds apart.
      guardWorkerStep(() => noteLiveWorldMessage(message.type, () => handleLiveWorldMessage(message)), stopLiveWorld);
    };
    const handleLiveWorldMessage = (message: LiveWorldResponse) => {
      if (message.type === 'ticked') {
        link.tickInFlight = false;
        // Made on a world App has left (a command meanwhile): the worker drops it too.
        if (message.from !== link.synced.version || stateRef.current !== link.synced.state) { startTransition(commitClock); return; }
        const base = link.synced.state;
        const next = message.to === message.from ? base : applyWorldPatch(base, message.patch);
        if (next !== base) {
          link.synced = { version: message.to, state: next };
          enterLiveWorldStep(link, message.to);
          stateRef.current = next;
          clockTickState.current = next;
        }
        const replay = next.npcReplay;
        setNpcCatchupProgress(replay && isNpcCatchupPending(next) ? { processedThroughAt: replay.processedThroughAt, targetAt: replay.targetAt } : null);
        announceRuntimeEvents(message.events, next);
        // One non-urgent transition for the second: the world, the clock and its subscribers render together
        // (React slices the work between frames). A functional update still queued wins; the autosave effect
        // sends it on top of this world. A command meanwhile renders this world first (flushCommandSync).
        startTransition(() => {
          if (next !== base) setState((previous) => (previous === base ? next : previous));
          commitClock();
        });
      } else if (message.type === 'quiet') {
        link.quiet.push(message.batch);
      } else if (message.type === 'progress') {
        setNpcCatchupProgress({ processedThroughAt: message.processedThroughAt, targetAt: message.targetAt });
      } else if (message.type === 'save') {
        // The step counts as saved only once its write succeeded: a failed one is written again when the window closes.
        const result = persistence.writeSerialized(message.text);
        const step = link.steps.get(message.version);
        if (result.ok && step !== undefined) link.savedStep = Math.max(link.savedStep, step);
        reportWriteResult(result);
      } else if (message.type === 'saved') {
        // The main process wrote the file; the window only moves the pointer.
        const result = persistence.adoptSavedFile(message.writeId, message.chars);
        const step = link.steps.get(message.version);
        if (result.ok && step !== undefined) link.savedStep = Math.max(link.savedStep, step);
        lastWriteCostMs.current = message.computeMs;
        reportWriteResult(result);
      } else if (message.type === 'save-port-failed') {
        console.error('Live world save port failed; the worker sends save text.', message.error);
      } else if (message.type === 'bot-journal') {
        appendBotJournal(persistence.saveKey, message.lines);
      } else {
        stopLiveWorld(message.message);
      }
    };
    worker.onerror = (event) => stopLiveWorld(event.message);
    worker.onmessageerror = () => stopLiveWorld('The worker sent a message that could not be read.');
    // The worker's clock is wall time; the page's may differ by a whole (rounded) offset only under QA.
    const clockOffsetMs = Math.round((Date.now() - (performance.timeOrigin + performance.now())) / 60_000) * 60_000 + worldClockOffsetMs();
    const request: LiveWorldRequest = { type: 'init', version: 0, state: initial, clockOffsetMs, persist: {
      tickMaxIntervalMs: LIVE_TICK_PERSIST_MAX_INTERVAL_MS, tickCostFactor: LIVE_TICK_PERSIST_COST_FACTOR,
      catchupIntervalMs: NPC_CATCHUP_WORKER_PERSIST_INTERVAL_MS,
    } };
    worker.postMessage(request);
    // Desktop: large saves skip this thread (src/application/save-port.ts).
    void requestSavePort().then((port) => {
      if (!port) return;
      if (liveWorld.current !== link) { port.close(); return; }
      const portRequest: LiveWorldRequest = { type: 'save-port', saveKey: persistence.saveKey, port };
      worker.postMessage(portRequest, [port]);
    });
    return true;
  }, [announceRuntimeEvents, commitClock, persistence, reportWriteResult, stopLiveWorld]);
  restartLiveWorld.current = (next) => { startLiveWorld(next); };
  // The Universe lists every bot planet and asteroid: the worker sends the quiet fields it holds back as the screen opens.
  useEffect(() => {
    if (activeRoute !== 'universe') return;
    const link = liveWorld.current;
    if (link) link.worker.postMessage({ type: 'quiet-now' } satisfies LiveWorldRequest);
  }, [activeRoute]);
  useEffect(() => () => {
    liveWorld.current?.worker.terminate();
    liveWorld.current = null;
    setNpcCatchupProgress(null);
  }, []);
  const runRuntimeReconcile = useCallback((at: number, budgetMs = 0) => {
    // A worker given up after repeated failures is tried again once its cool-down is over.
    if (liveWorldUnavailable.current && liveWorldCooldownUntil.current > 0 && !liveWorldSupervisor.current.inCooldown(performance.now())) {
      liveWorldUnavailable.current = false;
      liveWorldCooldownUntil.current = 0;
    }
    if (!liveWorld.current && !liveWorldUnavailable.current) startLiveWorld(stateRef.current);
    const link = liveWorld.current;
    if (link) {
      // The worker ticks the world App has; one tick at a time (a late world's tick may outlast a second).
      commitToLiveWorld();
      if (link.tickInFlight) { commitClock(); return; }
      link.tickInFlight = true;
      link.tickSentAt = performance.now();
      const request: LiveWorldRequest = { type: 'tick', from: link.synced.version, now: at, testTimeScale };
      link.worker.postMessage(request);
      return;
    }
    const startedAt = performance.now();
    const initial = stateRef.current;
    let current = initial;
    const events: RuntimeReconcileEvent[] = [];
    do {
      const result = reconcileRuntime(current, {
        planetId: current.currentPlanetId,
        now: at,
        mode: RUNTIME_MODE,
        testTimeScale,
      });
      if (!result.changed) break;
      current = result.state;
      for (const event of result.events) events.push(event);
    } while (isNpcCatchupPending(current) && performance.now() - startedAt < budgetMs);
    if (current === initial) { commitClock(); return; }
    const result = { state: current };
    stateRef.current = result.state;
    clockTickState.current = result.state;
    setState(result.state);
    announceRuntimeEvents(events, result.state);
    commitClock();
  }, [announceRuntimeEvents, commitClock, commitToLiveWorld, startLiveWorld, testTimeScale]);

  // The once-a-second tick asks the worker for the world; its reply (not this timer) makes the commit.
  const reconcileTickRef = useRef<() => void>(() => undefined);
  reconcileTickRef.current = () => runOutsideApplicationCommand(() => { anchorWorldClockToState(stateRef.current); runRuntimeReconcile(worldNow()); });
  useEffect(() => {
    reconcileTickRef.current();
  }, [runRuntimeReconcile]);
  useEffect(() => {
    const timer = window.setInterval(() => reconcileTickRef.current(), 1000);
    return () => window.clearInterval(timer);
  }, []);
  // Watchdog: a worker that does not answer a tick (and sends no progress) for 30 s hangs; it is restarted.
  useEffect(() => {
    const timer = window.setInterval(() => {
      const link = liveWorld.current;
      if (link && LiveWorldSupervisor.isHung(performance.now(), link.tickInFlight, link.tickSentAt, link.lastHeardAt)) {
        stopLiveWorld('The worker did not answer for 30 seconds.');
      }
    }, 5000);
    return () => window.clearInterval(timer);
  }, [stopLiveWorld]);

  // Long offline gaps are reconciled in bounded groups. Continue each persisted
  // prefix in its own task so catch-up does not wait for the next clock tick or
  // depend on render frames. The replay target remains frozen by reconcileRuntime.
  useEffect(() => {
    const replay = state.npcReplay;
    if (!isApplicationCommandBlocked(state) || !replay || liveWorld.current) return;

    const continuationTarget = replay.targetAt;
    npcReplayContinuation.current = window.setTimeout(() => {
      npcReplayContinuation.current = null;
      const current = stateRef.current;
      if (!isApplicationCommandBlocked(current) || current.npcReplay?.targetAt !== continuationTarget) return;
      anchorWorldClockToState(stateRef.current);
      runRuntimeReconcile(worldNow(), NPC_CATCHUP_TASK_BUDGET_MS);
    }, 0);

    return () => {
      if (npcReplayContinuation.current !== null) {
        window.clearTimeout(npcReplayContinuation.current);
        npcReplayContinuation.current = null;
      }
    };
  }, [runRuntimeReconcile, state]);

  const ownedPlanets = useMemo<PlanetDefinition[]>(() => Object.entries(state.planets).map(([id, planet]) => ({
    id,
    coords: `[${planet.universeGalaxy ?? 1}:${planet.universeSystem ?? 1}:${planet.universePosition ?? 1}]`,
    status: id === 'helion-01' ? 'Основная планета' : 'Колония',
    factionId: state.profile.factionId,
  })), [state.planets, state.profile.factionId]);
  const currentPlanet = ownedPlanets.find((planet) => planet.id === state.currentPlanetId) ?? ownedPlanets[0];
  const currentPlanetState = state.planets[currentPlanet.id];
  const currentPlanetName = currentPlanetState.name;
  const currentEnergyLedger = useMemo(
    () => energySummaryForPlanet(currentPlanetState, state.science.levels),
    [currentPlanetState, state.science.levels],
  );
  const currentEnergyCoordinates = useMemo(
    () => getPlanetEnergyCoordinates(currentPlanetState),
    [currentPlanetState.universeGalaxy, currentPlanetState.universePosition, currentPlanetState.universeSystem, state.sunRaid],
  );
  // The fleet readouts read only these sections; the bot economies that change
  // every second are not among them.
  const fleetSummary = useMemo(
    () => getFleetSummaryForState(state),
    [state.currentPlanetId, state.planets, state.profile, state.flights, state.shipUpgradeLevels],
  );
  const outgoingFleetSummary = useMemo(
    () => getOutgoingFleetSummaryForState(state),
    [state.currentPlanetId, state.planets, state.profile, state.flights, state.shipUpgradeLevels],
  );
  const defenseSummary = useMemo(
    () => getFleetBuildBudget(state).defenseSummary,
    [state.currentPlanetId, state.planets, state.profile, state.flights, state.shipUpgradeLevels, state.science],
  );
  const isDefenseFleetView = activeRoute === 'fleets' && activeFleetSection === 'defense';
  const planetPopulation = useMemo(
    () => getPlanetPopulationForState(state),
    [state.currentPlanetId, state.planets, state.profile, state.flights, state.shipUpgradeLevels],
  );
  const headerPopulationSummary = isDefenseFleetView ? defenseSummary : fleetSummary;
  const pendingInboundPopulation = useMemo(
    () => (isDefenseFleetView ? 0 : getPendingInboundPopulation(state, currentPlanet.id)),
    [isDefenseFleetView, state.flights, currentPlanet.id],
  );
  const currentOverpopulation = useMemo(
    () => getPlanetOverpopulationSummary(state, currentPlanet.id),
    [state.planets, state.profile, currentPlanet.id],
  );
  // Alliance looks show only while the player leads an alliance.
  const playerAllianceRole = useMemo(
    () => selectOwnerMembership(state.command, state.profile.playerId)?.role ?? null,
    [state.command, state.profile.playerId],
  );
  const currentSkin = useMemo(
    () => planetSkinFor(currentPlanetState.skin, playerAllianceRole),
    [currentPlanetState.skin, playerAllianceRole],
  );
  // Exploration contacts rebuild up to 11 systems; on a 1 s clock that stalled
  // the universe map. Status changes are coarse, a 5 s bucket is enough.
  const explorationClock = Math.floor(now / 5_000) * 5_000;
  const universeExplorationEligibility = useMemo(() => (activeRoute === 'universe'
    ? Object.fromEntries(selectExplorationTargets(state, explorationClock, RUNTIME_MODE).map(node => [node.id, explorationTargetStatus(state, node)]))
    : {}), [activeRoute, explorationClock, state]);
  // The player's own probe reports on unique objects and anomalies: the latest per object, for the Universe card.
  const universeExplorationIntel = useMemo(() => {
    const intel: Record<string, ExplorationIntel> = {};
    if (activeRoute !== 'universe') return intel;
    for (const record of state.exploration?.reconReports ?? []) {
      if (record.ownerId !== state.profile.playerId || (intel[record.contactId]?.at ?? -Infinity) > record.resolvedAt) continue;
      intel[record.contactId] = {
        at: record.resolvedAt, success: record.success, fleetKnown: record.occupant?.quality === 'full',
        ...(record.occupant ? { occupantName: record.occupant.ownerName, ...(record.occupant.alliance ? { allianceTag: record.occupant.alliance.tag } : {}) } : {}),
      };
    }
    return intel;
  }, [activeRoute, state.exploration?.reconReports, state.profile.playerId]);
  // One array per espionage section, not one per render: the map compares it by reference first.
  const universeSpyTargets = useMemo(() => Object.values(getEspionageTargets(state.espionage)), [state.espionage]);
  const universePlayerPlanets = useMemo(() => ownedPlanets.map((planet) => {
    const runtimePlanet = state.planets[planet.id];
    const art = planetSkinFor(runtimePlanet.skin, playerAllianceRole).mapArt;
    return {
      id: planet.id,
      coordinate: {
        galaxy: runtimePlanet.universeGalaxy ?? 1,
        system: runtimePlanet.universeSystem ?? 1,
        position: runtimePlanet.universePosition ?? 1,
      },
      name: runtimePlanet.name,
      art,
      isHomeworld: planet.id === 'helion-01',
      ownerId: state.profile.playerId,
    };
  }), [ownedPlanets, state.planets, state.profile.playerId, playerAllianceRole]);
  const currentQueue = state.queues[currentPlanet.id] ?? [];
  const currentActiveQueueItem = currentQueue[0] ?? null;
  const currentQueueDefinition = currentActiveQueueItem
    ? getBuildingDefinition(currentActiveQueueItem.assetRole, state.profile.factionId)
    : null;
  const resourceWallet: ResourceWallet = {
    ...getPlanetResources(state, currentPlanet.id),
    energy: currentEnergyLedger.availableEnergy,
  };
  const tradeWallet: TradeWallet = {
    ...getPlanetResources(state, currentPlanet.id),
    debris: currentPlanetState.recycling.availableDebris,
  };
  const spaceportWallet: SpaceportUpgradeWallet = {
    ...getPlanetResources(state, currentPlanet.id),
  };
  const resourceIncomePerHour = useMemo(
    () => getProductionBotIncomePerHour(
      getBuildingResourceIncomePerHour(currentPlanetState.buildings, state.science.levels),
      currentPlanetState.productionBots,
    ),
    [currentPlanetState.buildings, currentPlanetState.productionBots, state.science.levels],
  );
  const effectiveResourceIncomePerHour = useMemo(
    () => getEffectiveResourceIncomePerHour(resourceIncomePerHour, RUNTIME_MODE, testTimeScale),
    [resourceIncomePerHour, testTimeScale],
  );
  const storageCapacities = useMemo(
    () => getStorageCapacities(currentPlanetState.buildings),
    [currentPlanetState.buildings],
  );
  // Owner request: a journal of the player's own actions, exported from Settings.
  const journalPrevious = useRef<SaveState | null>(null);
  const journalSnapshotAt = useRef(0);
  useEffect(() => {
    setActiveJournalCampaign(persistence.saveKey);
    const previous = journalPrevious.current;
    journalPrevious.current = state;
    if (RUNTIME_MODE !== 'production' || !previous || previous === state) return;
    // A different campaign is a fresh start, not a burst of actions.
    if (previous.profile.playerId !== state.profile.playerId || previous.worldConfig?.seed !== state.worldConfig?.seed) return;
    const at = worldNow();
    const entries = diffPlayerActions(previous, state, at);
    if (at - journalSnapshotAt.current >= PLAYER_JOURNAL_SNAPSHOT_INTERVAL_MS) {
      journalSnapshotAt.current = at;
      entries.push(snapshotPlayer(state, at));
    }
    void appendJournalEntries(persistence.saveKey, entries);
  }, [state, persistence]);
  // NPC sessions advance only with replay, so this follows state.npc.
  const ownerPresence = useMemo(() => selectOwnerPresence(state), [state.npc, state.profile.playerId]);
  const reportPlanetNames = useMemo(() => Object.fromEntries(Object.entries(state.planets).map(([id, planet]) => [id, planet.name])), [state.planets]);
  // The mailbox follows the world's clock (the replay cursor); Test Mode keeps its fixtures.
  const reportRetentionAt = state.npcReplay ? reportRetentionCutoff(state.npcReplay.processedThroughAt) : undefined;
  // Bot letters expire by the minute, not by the second.
  const letterClock = Math.floor(now / 60_000) * 60_000;
  // The header badge needs the unread count on every screen, but the feed is rebuilt from the volatile parts of
  // the world (every bot flight, every probe target) only while «Сообщения» is open; elsewhere it is refreshed
  // when the player's own letters change and at most every 10 s for the rest.
  const reportsOpen = activeRoute === 'reports';
  const feedBucket = Math.floor(now / 10_000);
  const reportsUnreadCount = useMemo(() => {
    const items = dropExpiredReportItems(buildReportsFeed(state.combat.reports, state.operations, state.command, state.espionage, state.reports.overpopulationReports, state.reports.recyclerArrivalReports, state.reports.gasExtractionArrivalReports, state.pirate?.reconReports, state.flights.records, state.exploration, state.profile.playerId, undefined, { strategy: state.npcStrategy, now: letterClock, targets: state.espionage?.targets }),
      reportRetentionAt, state.combat.savedReportIds);
    return Object.values(getReportUnreadCounts(items, state.reports)).reduce((total, count) => total + count, 0);
  }, [state.combat.reports, state.operations, state.command, state.espionage?.reports, state.espionage?.hunterNotices, state.espionage?.missions, state.reports.overpopulationReports, state.reports.recyclerArrivalReports, state.reports.gasExtractionArrivalReports, state.reports, state.pirate?.reconReports, reportsOpen ? state.flights.records : feedBucket, reportsOpen ? state.exploration : feedBucket, reportsOpen ? state.espionage?.targets : feedBucket, reportRetentionAt, state.npcStrategy, reportsOpen ? letterClock : feedBucket]);
  // «Профиль игрока» in «Сообщения»: the same standings as «Рейтинг», planets and crystals; nothing invented.
  // «их флот сильнее в N раз» on a spy report: attack of every ship the player owns, only while «Сообщения» is open.
  const reportOwnFleetAttack = useMemo(() => {
    if (activeRoute !== 'reports') return undefined;
    const factionId = state.profile.factionId;
    if (!isCombatFactionId(factionId)) return undefined;
    return getFactionShipCatalog(factionId).reduce((total, ship) => {
      if (ship.id === 'spy-probe') return total;
      const count = Object.values(state.planets).reduce((sum, planet) => sum + Math.max(0, Number(planet.fleet.ships[ship.id as keyof typeof planet.fleet.ships] ?? 0)), 0);
      return total + count * (ship.combat?.attack ?? 0);
    }, 0);
  }, [activeRoute, state.planets, state.profile.factionId]);
  // «Ваш ближайший флот успеет» under a help request: the fastest of the player's planets with combat
  // ships, timed by the same route estimate as the Fleets screen (world speed and floors included).
  const reportNearestFleet = useCallback((coordinate: UniverseCoordinate) => {
    const current = stateRef.current;
    const factionId = current.profile.factionId;
    if (!isCombatFactionId(factionId)) return null;
    const combatIds = new Set<string>(getFactionShipCatalog(factionId)
      .filter((ship) => ship.id !== 'spy-probe' && ship.id !== 'solar-satellite' && (ship.combat?.attack ?? 0) > 0)
      .map((ship) => ship.id));
    let best: { planetName: string; durationMs: number } | null = null;
    for (const [planetId, planet] of Object.entries(current.planets)) {
      const ships = Object.fromEntries(Object.entries(planet.fleet.ships).filter(([id, count]) => combatIds.has(id) && Number(count) > 0)) as Parameters<typeof estimateFlightRoute>[2];
      if (!Object.keys(ships).length) continue;
      const route = estimateFlightRoute(current, planetId, ships, {}, coordinate, { mode: RUNTIME_MODE, testTimeScale });
      if (route && (!best || route.oneWayDurationMs < best.durationMs)) best = { planetName: planet.name, durationMs: route.oneWayDurationMs };
    }
    return best;
  }, [testTimeScale]);
  const reportProfileFacts = useMemo(() => {
    // Only while «Сообщения» is open: the rest of the game does not pay for it each tick.
    if (activeRoute !== 'reports') return {};
    const playerId = state.profile.playerId;
    const scores = selectOwnerScoresCached(state);
    const standings = RUNTIME_MODE === 'production'
      ? createOwnerRatingEntries(scores, selectRatedOwners(state), playerId)
      : createPlayerRatingEntries(scores[playerId], RUNTIME_MODE, playerId);
    const sun = currentSunRaidState(state);
    const allianceId = selectOwnerMembership(state.command, playerId)?.alliance.id;
    return {
      ratingPlace: standings.find((entry) => entry.isCurrentPlayer || entry.id === playerId)?.rank,
      ratedPlayers: standings.length,
      planets: Object.keys(state.planets).length,
      crystals: getHolderCrystals(sun, { kind: 'owner', id: playerId }).length,
      allianceCrystals: allianceId ? getHolderCrystals(sun, { kind: 'alliance', id: allianceId }).length : 0,
    };
  }, [state, activeRoute]);
  const commandHallLevel = useMemo(() => selectCommandHallLevel(state.planets), [state.planets]);
  const commandHallDefinition = getBuildingDefinition('planetary-government', state.profile.factionId);
  // The race theme lives on <html> so portals and dialogs outside the stage get it too.
  // Same rule as the Fleet screen alert: hostile fleets still on their way in.
  const incomingAttackCount = useMemo(
    () => state.flights.records.filter((flight) => isHostileFlightIncomingToPlayer(flight, state.profile.playerId)).length,
    [state.flights.records, state.profile.playerId],
  );
  const sunAlerts = useMemo(() => selectIncomingSunAlerts(state, now), [state, now]);
  const headerAlerts = useMemo(() => selectHeaderAlerts(state, sunAlerts, now), [state, sunAlerts, now]);
  // Audible cues for news that may arrive on any screen: a new hostile fleet, a new report.
  useSoundOnIncrease(incomingAttackCount + sunAlerts.length, 'alarm');
  useSoundOnIncrease(reportsUnreadCount, 'notify');
  const uiFactionId = HEADER_FACTION_PREVIEW ?? state.profile.factionId;
  useEffect(() => {
    document.documentElement.dataset.faction = uiFactionId;
  }, [uiFactionId]);
  // Races of the owners the Command screen can show: the player, Bot 01 (universe NPC) and,
  // in Test Mode, Ira Vel — taken from the same owner profiles the Universe uses.
  const commandOwnerFactions = useMemo<Record<string, string | undefined>>(() => ({
    [UNIVERSE_NPC_OWNER_ID]: createUniverseNpcOwnerProfile().raceId,
    ...(RUNTIME_MODE === 'test' ? { [TEST_MODE_ALLY_PLANET_FIXTURE.owner.id]: TEST_MODE_ALLY_PLANET_FIXTURE.owner.raceId } : {}),
    [state.profile.playerId]: state.profile.factionId,
  }), [state.profile.playerId, state.profile.factionId]);
  const commandAllianceDetails = useMemo(() => selectRatedAlliances(state), [state.command, state.sunRaid]); // eslint-disable-line react-hooks/exhaustive-deps
  // Founding wizard and the first screen of a new alliance. Bots are asked only while the player
  // leads an alliance of one (the only time the first screen shows them).
  const foundingCapitalId = state.planets['helion-01'] ? 'helion-01' : state.currentPlanetId;
  const foundingContext = useMemo<FoundingContext>(() => {
    const capitalState = state.planets[foundingCapitalId];
    const membership = selectOwnerMembership(state.command, state.profile.playerId);
    const alone = membership?.role === 'leader' && membership.alliance.members.length === 1;
    const leaderLookId = 'ally-banner';
    return {
      leaderName: state.profile.displayName,
      ...(capitalState ? { capital: { planetName: capitalState.name, ownerName: state.profile.displayName, art: planetSkinFor(capitalState.skin, playerAllianceRole).thumb } } : {}),
      leaderLookSet: isAlliancePlanetSkin(capitalState?.skin),
      leaderLook: { name: planetSkinMeta(leaderLookId)?.label ?? 'Знамя', art: planetSkinFor(leaderLookId, 'leader').thumb },
      prospects: alone && membership ? selectAllianceProspects(state, membership.alliance.id, worldNow()) : [],
    };
  }, [state.command, state.npc, state.espionage, state.planets, state.profile, foundingCapitalId, playerAllianceRole]); // eslint-disable-line react-hooks/exhaustive-deps
  const buildingInteriorTarget = buildingInterior
    ? getBuildingInteriorTarget(buildingInterior.buildingRole)
    : null;
  const buildingInteriorDefinition = buildingInterior
    ? getBuildingDefinition(buildingInterior.buildingRole, state.profile.factionId)
    : null;

  const editingPlanet = editingPlanetId ? ownedPlanets.find((planet) => planet.id === editingPlanetId) ?? null : null;
  const editingPlanetState = editingPlanet ? state.planets[editingPlanet.id] : null;

  const progress = useMemo(() => {
    if (!currentActiveQueueItem) return 0;
    return Math.min(100, Math.max(0, ((now - currentActiveQueueItem.startedAt) / Math.max(1, currentActiveQueueItem.finishAt - currentActiveQueueItem.startedAt)) * 100));
  }, [now, currentActiveQueueItem]);

  const resourceBuildingCount = useMemo(
    () => RESOURCE_BUILDING_ROLES.filter((role) => currentPlanetState.buildings[role] > 0).length,
    [currentPlanetState.buildings],
  );

  const clearBuildingInterior = () => {
    setBuildingInterior(null);
    setSelectedBuildingRole(null);
  };

  const selectPlanet = (planetId: PlanetId) => {
    const nextPlanet = state.planets[planetId];
    if (!nextPlanet) return;
    clearBuildingInterior();
    setState((current) => selectOwnedPlanet(current, planetId));
    setPlanetMenuOpen(false);
    setPlanetViewMode('overview');
    setNotice(`${nextPlanet.name} ${ownedPlanets.find((planet) => planet.id === planetId)?.coords ?? currentPlanet.coords} выбрана как текущая планета.`);
  };

  const openPlanetEditor = (planetId: PlanetId) => {
    if (!state.planets[planetId]) return;
    clearBuildingInterior();
    setState((current) => selectOwnedPlanet(current, planetId));
    navigateTo('planet');
    setPlanetViewMode('overview');
    setPlanetMenuOpen(false);
    setEditingName(state.planets[planetId].name);
    setEditingPlanetId(planetId);
  };

  const savePlanetName = () => {
    if (!editingPlanetId) return;
    const trimmed = editingName.trim().replace(/\s+/g, ' ');
    if (trimmed.length < 2) {
      setNotice('Название планеты должно содержать минимум 2 символа.');
      return;
    }
    const safeName = trimmed.slice(0, 28);
    setState((current) => ({
      ...current,
      planets: {
        ...current.planets,
        [editingPlanetId]: { ...current.planets[editingPlanetId], name: safeName },
      },
    }));
    setEditingName(safeName);
    setNotice(`Планета переименована: ${safeName}.`);
  };

  const chooseSkin = (skin: PlanetSkinArt) => {
    if (!editingPlanetId) return;
    if (!canPickPlanetSkin(skin.id, playerAllianceRole)) {
      setNotice('Облик союза может выбрать только глава союза.');
      return;
    }
    setState((current) => ({
      ...current,
      planets: {
        ...current.planets,
        [editingPlanetId]: { ...current.planets[editingPlanetId], skin: skin.id },
      },
    }));
    setNotice(`Облик ${state.planets[editingPlanetId].name} изменён: ${skin.label}.`);
  };

  const applyProductionBots = (assignment: BotAssignment) => {
    if (rejectNpcCatchupCommand()) return;
    enqueueApplicationStateUpdate(stateRef, setState, (current) => ({
      state: applyProductionBotsAction(current, {
        planetId: state.currentPlanetId,
        now,
        mode: RUNTIME_MODE,
        testTimeScale,
      }, assignment),
      result: undefined,
    }), flushCommandSync, renderedStateRef, noteStateHeal);
    setNotice('Роботы перераспределены');
  };

  const startRecycling = (totalDebris: number, processCount: number, allocation: ResourceAllocationPercent) => {
    if (rejectNpcCatchupCommand()) return false;
    const startedAt = worldNow();
    const jobIds = Array.from({ length: Math.max(0, Math.floor(processCount)) }, () => (
      globalThis.crypto?.randomUUID?.() ?? `recycling-${startedAt}-${Math.random().toString(36).slice(2, 11)}`
    ));
    const result = enqueueApplicationStateUpdate(stateRef, setState, (current) => {
      const transition = startRecyclingBatchAction(current, {
        planetId: state.currentPlanetId,
        now: startedAt,
        mode: RUNTIME_MODE,
        testTimeScale,
      }, totalDebris, processCount, allocation, jobIds);
      return {
        state: transition.ok ? transition.state : current,
        result: transition,
      };
    }, flushCommandSync, renderedStateRef, noteStateHeal);
    if (!result.ok) {
      setNotice(result.reason ?? 'Переработка сейчас недоступна');
      return false;
    }
    setNotice('Переработка запущена');
    return true;
  };

  const collectAllRecycling = () => {
    if (rejectNpcCatchupCommand()) return false;
    const collectedAt = worldNow();
    const result = enqueueApplicationStateUpdate(stateRef, setState, (current) => {
      const transition = collectAllRecyclingAction(current, {
        planetId: state.currentPlanetId,
        now: collectedAt,
        mode: RUNTIME_MODE,
        testTimeScale,
      });
      return { state: transition.state, result: transition };
    }, flushCommandSync, renderedStateRef, noteStateHeal);
    if (!result.ok) {
      setNotice(result.reason ?? 'Ресурс пока недоступен');
      return false;
    }
    setNotice('Ресурсы получены');
    return true;
  };

  const collectRecycling = (jobId: string) => {
    if (rejectNpcCatchupCommand()) return false;
    const collectedAt = worldNow();
    const result = enqueueApplicationStateUpdate(stateRef, setState, (current) => {
      const transition = collectRecyclingAction(current, {
        planetId: state.currentPlanetId,
        now: collectedAt,
        mode: RUNTIME_MODE,
        testTimeScale,
      }, jobId);
      return { state: transition.state, result: transition };
    }, flushCommandSync, renderedStateRef, noteStateHeal);
    if (!result.ok || !result.output) {
      setNotice(result.reason ?? 'Ресурс пока недоступен');
      return false;
    }
    setNotice('Ресурсы получены');
    return true;
  };

  const tradeResources = (request: TradeRequest): TradeExecution => {
    if (rejectNpcCatchupCommand()) return {
      ok: false,
      canTrade: false,
      reason: NPC_CATCHUP_COMMAND_BLOCKED_MESSAGE,
      amountLimit: 0,
      received: 0,
      refill: { maxSlots: 0, availableSlots: 0, missingSlots: 0, refillAtQueue: [], nextRefillAt: null,
        fullRefillAt: null, nextRefillMs: 0, fullRefillMs: 0, refillIntervalMs: TRADE_REFILL_INTERVAL_MS },
      state: { wallet: { metal: 0, minerals: 0, gas: 0, debris: 0 }, trade: { refillAtQueue: [], refillIntervalMs: TRADE_REFILL_INTERVAL_MS } },
      refillAt: null,
    };
    const tradedAt = worldNow();
    const result = enqueueApplicationStateUpdate(stateRef, setState, (current) => {
      const transition = executeTradeAction(current, {
        planetId: state.currentPlanetId,
        now: tradedAt,
        mode: RUNTIME_MODE,
        testTimeScale,
      }, selectOwnerScoresCached(current)[current.profile.playerId]?.resourcePoints ?? 0, request);
      return { state: transition.state, result: transition.execution };
    }, flushCommandSync, renderedStateRef, noteStateHeal);
    if (!result.ok) {
      setNotice(result.reason ?? 'Обмен сейчас недоступен');
      return result;
    }
    // The screen shows the result itself; a second notice would cover the amount dock.
    return result;
  };

  const startSpaceportUpgrade = (track: SpaceportUpgradeTrack, shipId: string) => {
    if (rejectNpcCatchupCommand()) return false;
    const enqueuedAt = worldNow();
    const taskId = globalThis.crypto?.randomUUID?.() ?? `spaceport-${track}-${shipId}-${enqueuedAt}-${Math.random().toString(36).slice(2, 9)}`;
    const result = startSpaceportUpgradeAction(stateRef.current, {
      planetId: state.currentPlanetId,
      now: enqueuedAt,
      mode: RUNTIME_MODE,
      testTimeScale,
    }, track, shipId, taskId);
    if (!result.ok) {
      setNotice(result.reason ?? 'Улучшение сейчас недоступно.');
      return false;
    }
    stateRef.current = result.state;
    setState(result.state);
    setNotice(`${getBuildingDefinition('spaceport', state.profile.factionId).name}: ${result.entityName} добавлен в очередь улучшений.`);
    return true;
  };

  const cancelSpaceportUpgrade = (taskId: string) => {
    if (rejectNpcCatchupCommand()) return false;
    const canceledAt = worldNow();
    const result = cancelSpaceportUpgradeAction(stateRef.current, {
      planetId: state.currentPlanetId,
      now: canceledAt,
      mode: RUNTIME_MODE,
      testTimeScale,
      rng: Math.random,
    }, taskId);
    stateRef.current = result.state;
    setState(result.state);
    if (!result.ok) {
      setNotice(result.reason ?? 'Улучшение недоступно для отмены.');
      return false;
    }
    const cascadedCount = Math.max(0, result.transition.canceledTasks.length - 1);
    const refundLabel = result.transition.refundPercents.length > 1
      ? `Возврат рассчитан отдельно для ${result.transition.refundPercents.length} заданий в диапазоне 60–80%.`
      : `Возвращено ${result.transition.refundPercent}% сохранённой стоимости.`;
    setNotice(`${getBuildingDefinition('spaceport', state.profile.factionId).name}: улучшение отменено. ${refundLabel}${cascadedCount > 0 ? ` Каскадно отменено ещё ${cascadedCount} зависимых заданий.` : ''}`);
    return true;
  };

  const buildBuilding = (assetRole: BuildingRole, planetId: PlanetId = state.currentPlanetId) => {
    if (rejectNpcCatchupCommand()) return false;
    const enqueuedAt = worldNow();
    const context = { planetId, now: enqueuedAt, mode: RUNTIME_MODE, testTimeScale };
    const result = enqueueApplicationStateUpdate(stateRef, setState, (current) => {
      const availability = previewBuilding(current, context, assetRole).availability;
      if (!availability.canBuild) {
        return {
          state: current,
          result: { ok: false, state: current, reason: availability.reason },
        };
      }
      const transition = startBuildingAction(current, context, assetRole);
      return {
        state: transition.ok ? transition.state : current,
        result: transition,
      };
    }, flushCommandSync, renderedStateRef, noteStateHeal);
    if (!result.ok) {
      setNotice(result.reason ?? 'Строительство сейчас недоступно.');
      return false;
    }
    setNotice(`${state.planets[planetId]?.name ?? currentPlanetName}: ${getBuildingDefinition(assetRole, state.profile.factionId).name} добавлено в общую очередь.`);
    return true;
  };

  /** Planner: a plan edit, as a command, so a clock tick cannot write over it. */
  /** Planet shield: one button for all planets; the rule lives in application/shield.ts. */
  const raiseShield = () => {
    if (rejectNpcCatchupCommand()) return;
    const at = worldNow();
    const outcome = enqueueApplicationStateUpdate(stateRef, setState, (current) => {
      const result = activateShield(current, current.profile.playerId, at);
      return result.ok ? { state: result.state, result: null as string | null } : { state: current, result: result.message };
    }, flushCommandSync, renderedStateRef, noteStateHeal);
    const message = outcome;
    if (message) setNotice(message, 'error');
    else setNotice('Щит включён: все ваши планеты закрыты от нападений.', 'success');
  };

  const saveFleetPlan = (planetId: string, plan: FleetPlan) => {
    if (rejectNpcCatchupCommand()) return false;
    enqueueApplicationStateUpdate(stateRef, setState, (current) => ({
      state: { ...current, fleetUi: applyFleetUiUpdate(current.fleetUi, { kind: 'set-fleet-plan', planetId, plan }) },
      result: true,
    }), flushCommandSync, renderedStateRef, noteStateHeal);
    return true;
  };

  /** Build planner: a plan edit, as a command, so a clock tick cannot write over it. */
  const saveBuildPlan = (planetId: string, plan: BuildPlan) => {
    if (rejectNpcCatchupCommand()) return false;
    enqueueApplicationStateUpdate(stateRef, setState, (current) => ({
      state: { ...current, fleetUi: applyFleetUiUpdate(current.fleetUi, { kind: 'set-build-plan', planetId, plan }) },
      result: true,
    }), flushCommandSync, renderedStateRef, noteStateHeal);
    return true;
  };

  /** Build planner: «Запустить сейчас», one click on a button; works even with the auto-start off. */
  const runBuildPlanNow = (planetId: string) => {
    if (rejectNpcCatchupCommand()) return 0;
    const at = worldNow();
    const run = enqueueApplicationStateUpdate(stateRef, setState, (latest) => {
      const result = runBuildPlans(latest, { now: at, mode: RUNTIME_MODE, testTimeScale }, planetId);
      return { state: result.state, result };
    }, flushCommandSync, renderedStateRef, noteStateHeal);
    setNotice(run.started.length
      ? `${state.planets[planetId]?.name ?? ''}: ${run.started.map((item) => `${item.name} до ур. ${item.level}`).join(', ')} добавлено в очередь.`
      : 'Сейчас ничего не запустить: проверьте, чего не хватает у строк.');
    return run.started.length;
  };

  /** Planner: starts the missing ships of some lines (or all) in one update, through the ordinary shipyard command. */
  const startFleetPlan = (planetId: string, shipIds?: readonly ShipId[], announce = false): FleetPlanStartResult | null => {
    if (rejectNpcCatchupCommand()) return null;
    const orderedAt = worldNow();
    const runtime = { now: orderedAt, mode: RUNTIME_MODE, testTimeScale };
    const started = enqueueApplicationStateUpdate(stateRef, setState, (current) => {
      const action = startFleetPlanLines(current, { planetId: planetId as PlanetId, ...runtime }, runtime, shipIds);
      return { state: action.state, result: action };
    }, flushCommandSync, renderedStateRef, noteStateHeal);
    if (announce) {
      const report = fleetPlanReport(started);
      setNotice(`${state.planets[planetId]?.name ?? currentPlanetName}: ${report.text}${report.warn ? ` ${report.warn}` : ''}`);
    }
    return started;
  };

  /** «Империя»: an order on any own planet's shipyard, through the same command as the shipyard screen. */
  const orderProduction = (planetId: PlanetId, queueKind: 'ships' | 'defense', itemId: string, quantity: number) => {
    if (rejectNpcCatchupCommand()) return false;
    const orderedAt = worldNow();
    const result = enqueueApplicationStateUpdate(stateRef, setState, (current) => {
      const action = startFleetProduction(current, { planetId, now: orderedAt, mode: RUNTIME_MODE, testTimeScale }, queueKind, itemId, quantity);
      return { state: action.state, result: action.transition };
    }, flushCommandSync, renderedStateRef, noteStateHeal);
    if (!result.ok) {
      setNotice(result.reason ?? 'Производство сейчас недоступно.');
      return false;
    }
    setNotice(`${state.planets[planetId]?.name ?? currentPlanetName}: заказ добавлен в очередь производства.`);
    return true;
  };

  const cancelProduction = (planetId: PlanetId, orderId: string) => {
    if (rejectNpcCatchupCommand()) return;
    const canceledAt = worldNow();
    const result = enqueueApplicationStateUpdate(stateRef, setState, (current) => {
      const action = cancelFleetProduction(current, { planetId, now: canceledAt, mode: RUNTIME_MODE, testTimeScale }, orderId);
      return { state: action.state, result: action.transition as FleetProductionCancellationTransition };
    }, flushCommandSync, renderedStateRef, noteStateHeal);
    setNotice(result.ok
      ? result.refundPercent == null
        ? 'Заказ отменён. Сохранённая стоимость отсутствует, возврат не начислен.'
        : `Заказ отменён. Возвращено ${result.refundPercent}% стоимости незавершённых единиц.`
      : result.reason ?? 'Заказ недоступен для отмены.');
  };

  const cancelBuilding = (queueId: string, planetId: PlanetId = state.currentPlanetId) => {
    if (rejectNpcCatchupCommand()) return false;
    const canceledAt = worldNow();
    const current = stateRef.current;
    const result = cancelBuildingAction(current, {
      planetId,
      now: canceledAt,
      mode: RUNTIME_MODE,
      testTimeScale,
    }, queueId);
    if (!result.ok) {
      setNotice(result.reason ?? 'Отмена строительства сейчас недоступна.');
      return false;
    }
    stateRef.current = result.state;
    setState(result.state);
    const canceledDefinition = result.canceledRole
      ? getBuildingDefinition(result.canceledRole, state.profile.factionId)
      : null;
    const cascadedCount = result.cascadedCount;
    setNotice(`${canceledDefinition?.name ?? 'Проект'} отменён.${cascadedCount > 0 ? ` Каскадно отменено ещё ${cascadedCount} зависимых проектов.` : ''} ${describeBuildingRefund(BUILDING_CANCEL_REFUND_PERCENT, result.credit)}`);
    return true;
  };

  const destroyBuilding = (assetRole: BuildingRole) => {
    if (rejectNpcCatchupCommand()) return false;
    const current = stateRef.current;
    const result = destroyBuildingAction(current, {
      planetId: state.currentPlanetId,
      now,
      mode: RUNTIME_MODE,
      testTimeScale,
    }, assetRole);
    if (!result.ok) {
      setNotice(result.reason ?? 'Разрушение уровня сейчас недоступно.');
      return false;
    }
    stateRef.current = result.state;
    setState(result.state);
    setNotice(`${getBuildingDefinition(assetRole, state.profile.factionId).name}: уровень разрушен. ${describeBuildingRefund(result.refundPercent ?? 0, result.credit)}`);
    return true;
  };

  const closePlanetEditor = () => {
    setEditingPlanetId(null);
    setEditingName(currentPlanetState.name);
  };

  const reset = () => {
    dispatchRuntimeReset(RUNTIME_MODE, window);
    // The old campaign's action journal must not carry into the new one.
    void clearJournal(persistence.saveKey).catch(() => undefined);
    persistence.clear();
    // Reroll generated free planets, pirates, anomalies and unique objects.
    // Production world layouts are never randomized by the reset control.
    if (RUNTIME_MODE === 'test') rerollTestUniverseLayout();
    const nextState = createInitialSaveState(RUNTIME_MODE);
    // Publish the canonical replacement synchronously. React's effect will
    // persist it again, but a reload between the click and that effect must
    // never observe the old payload or an empty key.
    persistence.write(nextState);
    stateRef.current = nextState;
    setState(nextState);
    setPlanetMenuOpen(false);
    setEditingPlanetId(null);
    setEditingName(DEFAULT_PLANET_NAME);
    setDetailsOpen(true);
    setPlanetViewMode('overview');
    setSelectedBuildingRole(null);
    setBuildingInterior(null);
    setPirateSystem({ galaxy: 1, system: 1 });
    setPirateFocusTarget(null);
    setPirateReportId(undefined);
    setToasts([]);
    setNotice(RUNTIME_MODE === 'test' ? 'Тестовое сохранение сброшено.' : 'Сохранение прототипа сброшено.');
  };

  const acceptOperationsOperation = (operationId: OperationId) => {
    if (rejectNpcCatchupCommand()) return;
    setState((current) => ({ ...current, operations: acceptOperation(current.operations, operationId, RUNTIME_MODE) }));
    setNotice('Операция принята. Подготовьте флот для выполнения.');
  };

  const acceptPirateOperation = (contact: PirateContactPresentation) => {
    if (rejectNpcCatchupCommand()) return;
    const current = stateRef.current;
    const live = selectOwnedPiratePresentations(current, worldNow()).find((item) => item.contactCycleKey === contact.contactCycleKey);
    if (!live) {
      setNotice('Пиратский контакт больше не доступен в системах ваших колоний.', 'error');
      return;
    }
    const id = pirateOperationId(live.contactCycleKey);
    if (current.operations.items.some((item) => item.id === id && item.state === 'active')) return;
    const next = {
      ...current,
      operations: { items: [...current.operations.items.filter((item) => item.id !== id), pirateContactOperation(live, 'active')] },
    };
    stateRef.current = next;
    setState(next);
    setNotice('Пиратская база добавлена в активные операции.');
  };

  const cancelPirateOperation = (contact: PirateContactPresentation) => {
    if (rejectNpcCatchupCommand()) return;
    const current = stateRef.current;
    const id = pirateOperationId(contact.contactCycleKey);
    const next = { ...current, operations: { items: current.operations.items.filter((item) => item.id !== id) } };
    stateRef.current = next;
    setState(next);
    setNotice('Пиратская операция возвращена в доступные.');
  };

  const cancelOperationsOperation = (operationId: OperationId) => {
    if (rejectNpcCatchupCommand()) return;
    setState((current) => ({ ...current, operations: cancelOperation(current.operations, operationId, RUNTIME_MODE) }));
    setNotice('Операция отменена и возвращена в доступные без штрафа.');
  };

  const acceptExplorationContact = (node: import('./domain/universe/types.ts').UniversePlanetNode) => {
    if (rejectNpcCatchupCommand()) return;
    const current = stateRef.current;
    const next = acceptLiveExploration(current, node.id, worldNow(), RUNTIME_MODE);
    if (!next) { setNotice('Контакт уже исчез. Принять операцию нельзя.', 'error'); return; }
    stateRef.current = next;
    setState(next);
    setNotice('Операция принята. Можно отправить разведзонд или экспедицию.');
  };

  const cancelExplorationContact = (id: string) => {
    if (rejectNpcCatchupCommand()) return;
    const next = cancelLiveExploration(stateRef.current, id);
    stateRef.current = next;
    setState(next);
    setNotice('Исследовательская операция отменена.');
  };

  const launchExplorationRecon = (node: import('./domain/universe/types.ts').UniversePlanetNode) => {
    if (rejectNpcCatchupCommand()) return;
    const current = stateRef.current;
    const nowMs = worldNow();
    const live = getExplorationTarget(current, node.id, nowMs, RUNTIME_MODE);
    if (!live) { setNotice('Объект исчез. Исследование невозможно.', 'error'); return; }
    // From the Universe inspector, accepting the contact and launching the probe is one operation.
    const acceptedState = current.exploration?.acceptedContactIds?.includes(node.id)
      ? current
      : acceptLiveExploration(current, node.id, nowMs, RUNTIME_MODE);
    if (!acceptedState) { setNotice('Контакт исчез до исследования.', 'error'); return; }
    const result = dispatchFlight(acceptedState, {
      requestId: 'exploration-recon:' + node.id + ':' + nowMs,
      missionId: 'exploration-recon',
      contactCycleKey: node.id,
      operationId: node.id,
      originPlanetId: current.currentPlanetId,
      destination: { kind: 'coordinate', coordinate: live.coordinate },
      targetKind: live.kind,
      selectedShips: { 'spy-probe': 1 },
      departedAt: nowMs,
    }, { now: nowMs, mode: RUNTIME_MODE, testTimeScale });
    if (!result.ok) {
      if (acceptedState !== current) { stateRef.current = acceptedState; setState(acceptedState); }
      setNotice((acceptedState !== current ? 'Операция принята, но зонд не отправлен: ' : '') + result.error.message, 'error');
      return;
    }
    stateRef.current = result.state;
    setState(result.state);
    setNotice('Зонд отправлен. Отчёт о результатах исследования появится после прибытия.');
    window.dispatchEvent(new CustomEvent(FLIGHT_COMMAND_RESULT_EVENT, { detail: result }));
  };

  const openExpeditionLaunch = (node: import('./domain/universe/types.ts').UniversePlanetNode) => {
    const live = getExplorationTarget(stateRef.current, node.id, worldNow(), RUNTIME_MODE);
    if (!live || explorationTargetStatus(stateRef.current, live) !== 'free') {
      setNotice('Экспедиция недоступна: объект исчез или занят. Проверь актуальные контакты.', 'error');
      return;
    }
    clearBuildingInterior();
    navigateTo('fleets');
    setPlanetViewMode('overview');
    setPlanetMenuOpen(false);
    setNotice('Экспедиция: выбери состав кораблей и подтверди перелёт.');
    window.setTimeout(() => {
      window.dispatchEvent(new CustomEvent<FlightLaunchContext>(FLIGHT_LAUNCH_CONTEXT_EVENT, {
        detail: {
          missionId: 'expedition', contactCycleKey: live.id,
          targetKind: live.kind,
          targetPlanetName: live.name,
          targetRelation: 'neutral',
          destination: { kind: 'coordinate', coordinate: live.coordinate },
        },
      }));
    }, 40);
  };

  const launchBot01Exploration = (node: import('./domain/universe/types.ts').UniversePlanetNode) => {
    if (rejectNpcCatchupCommand()) return;
    if (RUNTIME_MODE !== 'test')return;
    const at=worldNow();
    const result=dispatchBot01Exploration(stateRef.current,node,at,testTimeScale);
    if(!result.ok){setNotice(result.notice,'error');return;}
    stateRef.current=result.state;
    setState(result.state);
    setNotice(result.notice);
  };

  const openExplorationAttackLaunch = (node: import('./domain/universe/types.ts').UniversePlanetNode) => {
    const plan = planExplorationAttackLaunch(stateRef.current, node.id, worldNow(), RUNTIME_MODE);
    if (!plan.ok) {
      setNotice(plan.notice, 'error');
      return;
    }
    clearBuildingInterior();
    navigateTo('fleets');
    setPlanetViewMode('overview');
    setPlanetMenuOpen(false);
    setNotice('Боевой захват объекта: выберите флот, проверьте маршрут и подтвердите атаку.');
    window.setTimeout(() => window.dispatchEvent(new CustomEvent<FlightLaunchContext>(FLIGHT_LAUNCH_CONTEXT_EVENT, { detail: plan.context })), 40);
  };

  const openFleetRootFromOperations = () => {
    clearBuildingInterior();
    navigateTo('fleets');
    setPlanetViewMode('overview');
    setPlanetMenuOpen(false);
    closePlanetEditor();
    setNotice('Флоты: подготовьте состав для принятой операции.');
  };

  /**
   * Applies one Command-domain action to the authoritative state. The Hall is
   * rechecked here (not only in the locked UI) so a stale screen cannot act.
   */
  const runCommandAction = (
    action: (command: CommandState, at: number, ownerId: string, ownerName: string) => CommandResult<object>,
    success?: string,
    onSuccessfulState?: (state: SaveState, at: number) => SaveState,
  ): CommandActionResult => {
    if (rejectNpcCatchupCommand()) return { ok: false, message: NPC_CATCHUP_COMMAND_BLOCKED_MESSAGE };
    const current = stateRef.current;
    if (selectCommandHallLevel(current.planets) <= 0) {
      return { ok: false, message: `Командование недоступно: на планетах нет здания «${getBuildingDefinition('planetary-government', current.profile.factionId).name}».` };
    }
    const at = worldNow();
    const result = action(current.command, at, current.profile.playerId, current.profile.displayName);
    if (result.state !== current.command) {
      let applied: SaveState = {
        ...current,
        command: result.state,
        profile: syncPlayerProfileWithCommand(current.profile, result.state),
      };
      if (result.ok && onSuccessfulState) applied = onSuccessfulState(applied, at);
      // A membership change turns back any aid fleet that lost its sender, recipient or request at once,
      // and a new member's charge clock is pointed at the current Hall right away.
      const nextState = syncAidState(reconcileAidMembership(applied, at), { now: at, mode: RUNTIME_MODE, testTimeScale });
      stateRef.current = nextState;
      setState(nextState);
    }
    if (!result.ok) return { ok: false, message: result.message };
    if (success) setNotice(success);
    return success ? { ok: true, message: success } : { ok: true };
  };

  /** Applies one resource-request action to the whole save (planets, scores and flights are involved). */
  const runAidAction = (action: (current: SaveState, at: number) => AidActionResult): CommandActionResult => {
    if (rejectNpcCatchupCommand()) return { ok: false, message: NPC_CATCHUP_COMMAND_BLOCKED_MESSAGE };
    const current = stateRef.current;
    if (selectCommandHallLevel(current.planets) <= 0) {
      return { ok: false, message: `Командование недоступно: на планетах нет здания «${getBuildingDefinition('planetary-government', current.profile.factionId).name}».` };
    }
    const result = action(current, worldNow());
    if (result.state !== current) {
      stateRef.current = result.state;
      setState(result.state);
    }
    if (!result.ok) return { ok: false, message: result.message };
    setNotice(result.message);
    return { ok: true, message: result.message };
  };
  const aidContext = (at: number) => ({ now: at, mode: RUNTIME_MODE, testTimeScale });

  const openAidLaunch = (requestId: string): CommandActionResult => {
    const current = stateRef.current;
    const request = current.command.requests.find((item) => item.id === requestId);
    if (!request || request.status !== 'open') return { ok: false, message: 'Запрос закрыт или не найден.' };
    if (selectRequestProgress(current, request).remainder <= 0) {
      return { ok: false, message: 'Весь остаток запроса уже в пути или доставлен.' };
    }
    clearBuildingInterior();
    navigateTo('fleets');
    setPlanetViewMode('overview');
    setPlanetMenuOpen(false);
    setNotice(`Помощь союзу: ${request.planetName} [${request.coordinate.galaxy}:${request.coordinate.system}:${request.coordinate.position}] — подготовьте транспортёры.`);
    window.setTimeout(() => {
      window.dispatchEvent(new CustomEvent<FlightLaunchContext>(FLIGHT_LAUNCH_CONTEXT_EVENT, {
        detail: {
          missionId: 'aid',
          aidRequestId: request.id,
          targetRelation: 'ally',
          targetPlanetName: request.planetName,
          targetOwnerName: request.authorName,
          destination: { kind: 'planet', planetId: request.planetId, coordinate: { ...request.coordinate } },
        },
      }));
    }, 40);
    return { ok: true };
  };

  // Test Mode runs the 3-hour truce timers on the same accelerated clock as the aid charges.
  const diplomacyOptions = (at: number) => ({ now: at, elapsedScale: getRuntimeElapsedScale(RUNTIME_MODE, testTimeScale) });

  /** Allied planets of a member known to this save (Test Mode ally planets today). Never shown on the Command screen. */
  const memberPlanetsOf = (current: SaveState, ownerId: string) => Object.values(current.alliedPlanets ?? {})
    .filter((planet) => planet.ownerId === ownerId)
    .map((planet) => ({
      planetId: planet.id,
      coordinate: { galaxy: planet.universeGalaxy ?? 1, system: planet.universeSystem ?? 1, position: planet.universePosition ?? 1 },
    }));

  const sendFleetToMember = (ownerId: string): CommandActionResult => {
    if (rejectNpcCatchupCommand()) return { ok: false, message: NPC_CATCHUP_COMMAND_BLOCKED_MESSAGE };
    const current = stateRef.current;
    const target = memberPlanetsOf(current, ownerId)[0];
    if (!target) return { ok: false, message: 'Планета участника неизвестна: найдите её во «Вселенной».' };
    openTransportLaunch({ planetId: target.planetId, coordinate: target.coordinate, relation: 'ally' });
    return { ok: true };
  };

  const commandActions: CommandActions = {
    declareWar: (targetAllianceId: string) => runCommandAction(
      (command, at, ownerId) => declareWar(command, ownerId, targetAllianceId, diplomacyOptions(at)),
      'Война объявлена.',
    ),
    proposeTruce: (targetAllianceId: string) => runCommandAction(
      (command, at, ownerId) => proposeTruce(command, ownerId, targetAllianceId, diplomacyOptions(at)),
      'Предложение перемирия отправлено.',
    ),
    respondTruce: (fromAllianceId: string, accept: boolean) => runCommandAction(
      (command, at, ownerId) => respondTruce(command, ownerId, fromAllianceId, accept, diplomacyOptions(at)),
      accept ? 'Перемирие заключено. Война окончена.' : 'Предложение перемирия отклонено.',
    ),
    sendFleetToMember,
    canSendFleetToMember: (ownerId: string) => memberPlanetsOf(stateRef.current, ownerId).length > 0,
    createRequest: (planetId: string, resource: AidResource, amount: number) => runAidAction(
      (current, at) => createAidRequest(current, { planetId, resource, amount }, aidContext(at)),
    ),
    cancelRequest: (requestId: string) => runAidAction(
      (current, at) => cancelAidRequest(current, requestId, aidContext(at)),
    ),
    startHelp: openAidLaunch,
    previewOverflow: (planetId: string, resource: AidResource, amount: number) =>
      previewRequestOverflow(stateRef.current, planetId, resource, amount),
    createAlliance: (settings: AllianceSettingsInput) => runCommandAction(
      // No toast: the first screen of the alliance opens at once and says it was founded.
      (command, at, ownerId, ownerName) => createAlliance(command, { ownerId, displayName: ownerName, settings }, { now: at }),
      undefined,
      (state, at) => {
        const playerAchievementProofs = recordPlayerAchievementProof(state.playerAchievementProofs, 'founder', at);
        return playerAchievementProofs === state.playerAchievementProofs
          ? state
          : { ...state, playerAchievementProofs };
      },
    ),
    inviteProspect: (npcOwnerId: string): CommandActionResult => {
      if (rejectNpcCatchupCommand()) return { ok: false, message: NPC_CATCHUP_COMMAND_BLOCKED_MESSAGE };
      const current = stateRef.current;
      const own = selectOwnerMembership(current.command, current.profile.playerId);
      if (!own) return { ok: false, message: 'Сначала основайте союз.' };
      const invited = inviteAllianceProspect(current, own.alliance.id, npcOwnerId, worldNow());
      if (!invited.ok) return { ok: false, message: invited.message };
      stateRef.current = invited.state;
      setState(invited.state);
      const message = `«${invited.name}» подаёт заявку в ваш союз. Ответьте во вкладке «Заявки».`;
      setNotice(message);
      return { ok: true, message };
    },
    openLeaderLook: () => openPlanetEditor(foundingCapitalId),
    updateSettings: (settings: AllianceSettingsInput) => runCommandAction(
      (command, _at, ownerId) => updateAllianceSettings(command, ownerId, settings),
      'Настройки союза сохранены.',
    ),
    apply: (allianceId: string) => runCommandAction(
      (command, at, ownerId, ownerName) => applyToAlliance(command, { ownerId, displayName: ownerName, allianceId }, { now: at }),
      'Заявка отправлена. Дождитесь решения руководства союза.',
    ),
    withdraw: () => runCommandAction((command, at, ownerId) => withdrawApplication(command, ownerId, at), 'Заявка отозвана.'),
    accept: (applicationId: string) => runCommandAction(
      (command, at, ownerId) => acceptApplication(command, ownerId, applicationId, { now: at }),
      'Заявка принята.',
    ),
    reject: (applicationId: string) => runCommandAction(
      (command, at, ownerId) => rejectApplication(command, ownerId, applicationId, at),
      'Заявка отклонена.',
    ),
    leave: (successorOwnerId?: string) => runCommandAction(
      (command, at, ownerId) => leaveAlliance(command, ownerId, at, { successorOwnerId }),
      'Вы покинули союз.',
    ),
    kick: (targetOwnerId: string) => runCommandAction(
      (command, at, ownerId) => kickMember(command, ownerId, targetOwnerId, at),
      'Участник исключён.',
    ),
    setDeputy: (targetOwnerId: string | null) => runCommandAction(
      (command, at, ownerId) => setDeputy(command, ownerId, targetOwnerId, at),
      targetOwnerId ? 'Заместитель назначен.' : 'Заместитель снят.',
    ),
    transferLeadership: (targetOwnerId: string) => runCommandAction(
      (command, at, ownerId) => transferLeadership(command, ownerId, targetOwnerId, at),
      'Лидерство передано.',
    ),
    openHallConstruction: () => {
      clearBuildingInterior();
      navigateTo('planet');
      setPlanetViewMode('military');
      setSelectedBuildingRole('planetary-government');
      setPlanetMenuOpen(false);
      closePlanetEditor();
      setNotice('Постройте «Палату управления», чтобы открыть Командование.');
    },
    ...(RUNTIME_MODE === 'test' ? {
      testIraPrepare: () => runAidAction((current, at) => {
        const prepared = prepareIraAidFixture(current, aidContext(at));
        return prepared.ok
          ? { ok: true, state: prepared.state, message: prepared.message }
          : { ok: false, state: current, code: 'not_allowed', message: prepared.message };
      }),
      testIraRequest: (resource: AidResource, amount: number) => runAidAction(
        (current, at) => createIraAidRequest(current, { resource, amount }, aidContext(at)),
      ),
      testIraHelp: () => runAidAction((current, at) => {
        const request = current.command.requests.find((item) => item.status === 'open'
          && item.authorOwnerId === current.profile.playerId
          && selectRequestProgress(current, item).remainder > 0);
        if (!request) {
          return { ok: false, state: current, code: 'request_not_found', message: 'Нет вашего открытого запроса с непокрытым остатком.' };
        }
        const sequence = current.flights.records.filter((flight) => flight.requestId.startsWith(`aid-npc:${request.id}:`)).length + 1;
        const sent = dispatchNpcAidFlight(current, {
          requestId: `aid-npc:${request.id}:${sequence}`,
          aidRequestId: request.id,
          senderOwnerId: TEST_ALLY_OWNER_ID,
          departedAt: at,
        }, { now: at, mode: RUNTIME_MODE, testTimeScale });
        return sent.ok
          ? { ok: true, state: sent.state, message: 'Тест: Ира Вель отправила помощь реальным флотом. Следите за ним в «Флотах».' }
          : { ok: false, state: current, code: 'request_not_open', message: sent.error.message };
      }),
      testBotApply: () => runCommandAction(
        (command, at, ownerId) => {
          const own = command.alliances.find((alliance) => alliance.members.some((member) => member.ownerId === ownerId));
          if (!own) return { ok: false, state: command, code: 'not_member', message: 'Сначала вступите в союз или создайте его.' };
          // The managed bot leaves its own fixture alliance first (it comes back once the bot is free again).
          return applyToAlliance(releaseTestBotFromOwnAlliance(command), { ownerId: UNIVERSE_NPC_OWNER_ID, displayName: 'Бот 01', allianceId: own.id }, { now: at });
        },
        'Тест: Бот 01 подал заявку в ваш союз.',
      ),
      testBotRespondTruce: (accept: boolean) => runCommandAction(
        (command, at, ownerId) => {
          const own = command.alliances.find((alliance) => alliance.members.some((member) => member.ownerId === ownerId));
          if (!own) return { ok: false, state: command, code: 'not_member', message: 'Сначала вступите в союз.' };
          return respondTruce(command, UNIVERSE_NPC_OWNER_ID, own.id, accept, diplomacyOptions(at));
        },
        accept ? 'Тест: Бот 01 принял перемирие.' : 'Тест: Бот 01 отклонил перемирие.',
      ),
      testBotProposeTruce: () => runCommandAction(
        (command, at, ownerId) => {
          const own = command.alliances.find((alliance) => alliance.members.some((member) => member.ownerId === ownerId));
          if (!own) return { ok: false, state: command, code: 'not_member', message: 'Сначала вступите в союз.' };
          return proposeTruce(command, UNIVERSE_NPC_OWNER_ID, own.id, diplomacyOptions(at));
        },
        'Тест: Бот 01 предложил перемирие.',
      ),
      testBotDeclareWar: () => runCommandAction(
        (command, at, ownerId) => {
          const own = command.alliances.find((alliance) => alliance.members.some((member) => member.ownerId === ownerId));
          if (!own) return { ok: false, state: command, code: 'not_member', message: 'Сначала вступите в союз.' };
          if (!command.alliances.some((alliance) => alliance.id === TEST_BOT_ALLIANCE_ID)) return { ok: false, state: command, code: 'alliance_not_found', message: 'Союза Бота 01 сейчас нет.' };
          return declareWar(command, UNIVERSE_NPC_OWNER_ID, own.id, diplomacyOptions(at));
        },
        'Тест: Бот 01 объявил вам войну.',
      ),
    } : {}),
  };

  const openTransportLaunch = (target: { planetId: string; coordinate: { galaxy: number; system: number; position: number }; relation: TargetRelation }) => {
    clearBuildingInterior();
    navigateTo('fleets');
    setPlanetViewMode('overview');
    setPlanetMenuOpen(false);
    const relationLabel = target.relation === 'self' ? 'Своя' : target.relation === 'ally' ? 'Союзная' : target.relation === 'enemy' ? 'Вражеская' : 'Нейтральная';
    setNotice(`${relationLabel} цель выбрана: [${target.coordinate.galaxy}:${target.coordinate.system}:${target.coordinate.position}].`);
    window.setTimeout(() => {
      window.dispatchEvent(new CustomEvent<FlightLaunchContext>(FLIGHT_LAUNCH_CONTEXT_EVENT, {
        detail: {
          missionId: 'transport',
          targetRelation: target.relation,
          destination: { kind: 'planet', planetId: target.planetId, coordinate: target.coordinate },
        },
      }));
    }, 40);
  };

  const openSpyLaunch = (target: { planetId: string; planetName: string; coordinate: UniverseCoordinate; relation: Extract<TargetRelation, 'enemy' | 'neutral'>; owner: UniverseOwnerProfile; targetKind: 'player' | 'npc' }) => {
    if (rejectNpcCatchupCommand()) return;
    const targetRaceId = target.owner.raceId === 'synod' || target.owner.raceId === 'veyra' ? target.owner.raceId : 'aegis';
    const result = dispatchFlight(stateRef.current, {
      requestId: `spy-universe-${target.planetId}-${worldNow()}`,
      missionId: 'espionage',
      originPlanetId: stateRef.current.currentPlanetId,
      targetKind: target.targetKind,
      targetRelation: target.relation,
      targetPlanetName: target.planetName,
      targetOwnerId: target.owner.id,
      targetOwnerName: target.owner.displayName,
      targetRaceId,
      targetAlliance: target.owner.alliance ?? null,
      selectedShips: { 'spy-probe': 1 },
      destination: { kind: 'planet', planetId: target.planetId, coordinate: target.coordinate },
      departedAt: worldNow(),
    }, { now: worldNow(), mode: RUNTIME_MODE, testTimeScale });
    if (result.ok) {
      stateRef.current = result.state;
      setState(result.state);
      setNotice('Шпионский зонд успешно отправлен.');
    } else if (result.error.message.startsWith('Зонд уже выполняет')) {
      setNotice('На этой планете уже есть шпионский зонд. Откройте раздел «Шпионские зонды».');
    } else {
      setNotice(result.error.message, 'error');
    }
    window.dispatchEvent(new CustomEvent(FLIGHT_COMMAND_RESULT_EVENT, { detail: result }));
  };

  const openAttackLaunch = (target: { planetId: string; planetName: string; coordinate: UniverseCoordinate; relation: Extract<TargetRelation, 'enemy' | 'neutral'>; owner: UniverseOwnerProfile; targetKind: 'player' | 'npc' }) => {
    clearBuildingInterior();
    navigateTo('fleets');
    setPlanetViewMode('overview');
    setPlanetMenuOpen(false);
    setNotice(`Атакующая цель выбрана: ${target.planetName} [${target.coordinate.galaxy}:${target.coordinate.system}:${target.coordinate.position}].`);
    window.setTimeout(() => {
      window.dispatchEvent(new CustomEvent<FlightLaunchContext>(FLIGHT_LAUNCH_CONTEXT_EVENT, {
        detail: {
          missionId: 'attack',
          targetRelation: target.relation,
          targetKind: target.targetKind as UniverseObjectKind,
          targetPlanetName: target.planetName,
          targetOwnerId: target.owner.id,
          targetOwnerName: target.owner.displayName,
          targetRaceId: target.owner.raceId === 'synod' || target.owner.raceId === 'veyra' ? target.owner.raceId : 'aegis',
          targetAlliance: target.owner.alliance ?? null,
          destination: { kind: 'planet', planetId: target.planetId, coordinate: target.coordinate },
        },
      }));
    }, 40);
  };

  const openAsteroidGasBatch = (selection: { galaxy: number; system: number }) => {
    setAsteroidGasBatchDialog({
      scan: { galaxy: selection.galaxy, fromSystem: selection.system, toSystem: selection.system },
      options: {},
      plan: null,
      equalQuantity: DEFAULT_ASTEROID_GAS_BATCH_RECYCLERS,
      scanState: 'idle',
    });
  };

  const updateAsteroidGasBatchPlan = (
    session: AsteroidGasBatchDialogSession,
    selectedQuantities: Readonly<Record<string, number>>,
    statusMessage?: string,
    runtime: AsteroidGasBatchRuntime = { now: worldNow(), mode: RUNTIME_MODE, testTimeScale },
  ) => {
    const planned = planAsteroidGasBatchForDialog(stateRef.current, session.scan, selectedQuantities, runtime);
    const status = asteroidGasBatchStatus(planned.plan, statusMessage);
    setAsteroidGasBatchDialog({
      ...session,
      options: { quantitiesById: planned.quantities },
      plan: planned.plan,
      ...status,
    });
    return planned;
  };

  const scanAsteroidGasBatch = () => {
    const session = asteroidGasBatchDialog;
    if (!session) return;
    const runtime: AsteroidGasBatchRuntime = { now: worldNow(), mode: RUNTIME_MODE, testTimeScale };
    const allocation = planAsteroidGasBatch(stateRef.current, session.scan, {
      quantityPerTarget: session.equalQuantity,
    }, runtime);
    const selectedQuantities = Object.fromEntries(
      allocation.targets
        .filter((target) => target.status === 'ready')
        .map((target) => [target.targetId, session.equalQuantity]),
    );
    const movingTargets = allocation.targets.filter((target) => target.blockReason === 'target-moves-before-arrival').length;
    const statusMessage = movingTargets > 0
      ? `Не включено целей: ${movingTargets}. Эти астероиды покинут позицию до прибытия флота.`
      : undefined;
    updateAsteroidGasBatchPlan(session, selectedQuantities, statusMessage, runtime);
  };

  const changeAsteroidGasBatchSelection = (selection: Partial<AsteroidGasBatchScan>) => {
    setAsteroidGasBatchDialog((current) => current ? {
      ...current,
      scan: { ...current.scan, ...selection },
      options: {},
      plan: null,
      scanState: 'idle',
      validationMessage: undefined,
      statusMessage: undefined,
    } : current);
  };

  const changeAsteroidGasBatchQuantity = (targetId: string, quantity: number) => {
    const session = asteroidGasBatchDialog;
    if (!session?.plan) return;
    const selectedQuantities = Object.fromEntries(session.plan.targets.map((target) => [
      target.targetId,
      session.options.quantitiesById?.[target.targetId] ?? target.requestedQuantity ?? 0,
    ]));
    selectedQuantities[targetId] = quantity;
    updateAsteroidGasBatchPlan(session, selectedQuantities);
  };

  const sendAsteroidGasBatch = () => {
    const session = asteroidGasBatchDialog;
    if (!session?.plan) return;
    const liveState = stateRef.current;
    const runtime: AsteroidGasBatchRuntime = { now: worldNow(), mode: RUNTIME_MODE, testTimeScale };
    const selectedQuantities = session.options.quantitiesById ?? Object.fromEntries(session.plan.targets
      .filter((target) => target.requestedQuantity !== null)
      .map((target) => [target.targetId, target.requestedQuantity ?? 0]));
    const fresh = planAsteroidGasBatchForDialog(liveState, session.scan, selectedQuantities, runtime);
    const freshPlan = fresh.plan;
    const selectedTargetIds = new Set(Object.entries(fresh.quantities).filter(([, quantity]) => quantity > 0).map(([id]) => id));
    const activeTargetIds = new Set(freshPlan.targets.filter((target) => target.status === 'active').map((target) => target.targetId));
    const selectedPendingCount = [...selectedTargetIds].filter((id) => !activeTargetIds.has(id)).length;
    if (freshPlan.commands.length === 0) {
      const status = asteroidGasBatchStatus(freshPlan);
      setAsteroidGasBatchDialog({
        ...session,
        options: { quantitiesById: fresh.quantities },
        plan: freshPlan,
        scanState: status.scanState,
        validationMessage: status.validationMessage,
        statusMessage: status.statusMessage ?? (selectedPendingCount > 0 ? 'Пока нет рейсов, которые можно отправить. Измените количество или просканируйте диапазон ещё раз.' : undefined),
      });
      return;
    }

    const outcomes = sendQuickFlights(freshPlan.commands);
    const sentCount = outcomes.filter((outcome) => outcome.result.ok).length;
    const failedCount = Math.max(0, selectedPendingCount - sentCount);
    const firstDispatchFailure = outcomes.find((outcome) => !outcome.result.ok);
    const dispatchFailureMessage = firstDispatchFailure && !firstDispatchFailure.result.ok
      ? firstDispatchFailure.result.error.message
      : freshPlan.targets.find((target) => target.status === 'blocked' && target.error)?.error?.message;
    const sendMessage = failedCount > 0
      ? `Отправлено ${sentCount} из ${selectedPendingCount} выбранных рейсов. Не отправлено: ${failedCount}.${dispatchFailureMessage ? ` ${dispatchFailureMessage}` : ''}${freshPlan.missingTargetIds.length ? ` ${freshPlan.missingTargetIds.length} астероидов вышли за выбранный диапазон и пропущены.` : ''}`
      : undefined;
    const refreshedRuntime: AsteroidGasBatchRuntime = { ...runtime, now: worldNow() };
    const refreshed = planAsteroidGasBatchForDialog(stateRef.current, session.scan, fresh.quantities, refreshedRuntime);
    const status = asteroidGasBatchStatus(refreshed.plan, sendMessage);
    setAsteroidGasBatchDialog({
      ...session,
      options: { quantitiesById: refreshed.quantities },
      plan: refreshed.plan,
      ...status,
    });
  };

  /** Map quick panel: every leg goes through dispatchFlight, as from the fleet screen. */
  const sendQuickFlights = (commands: DispatchFlightCommand[]): QuickLegOutcome[] => {
    if (rejectNpcCatchupCommand()) {
      return commands.map((command) => ({ originPlanetId: command.originPlanetId ?? stateRef.current.currentPlanetId,
        result: { ok: false as const, state: stateRef.current, error: { code: 'invalid-command' as const, message: NPC_CATCHUP_COMMAND_BLOCKED_MESSAGE } } }));
    }
    const { state: next, outcomes } = sendQuickLegs(stateRef.current, commands, { now: worldNow(), mode: RUNTIME_MODE, testTimeScale }, dispatchFlight);
    const sent = outcomes.filter((outcome) => outcome.result.ok);
    const refused = outcomes.find((outcome) => !outcome.result.ok);
    if (sent.length) {
      stateRef.current = next;
      setState(next);
      for (const outcome of sent) window.dispatchEvent(new CustomEvent(FLIGHT_COMMAND_RESULT_EVENT, { detail: { ...outcome.result, state: next } }));
    }
    if (refused && !refused.result.ok) setNotice(sent.length ? `Отправлено флотов: ${sent.length} из ${outcomes.length}. ${refused.result.error.message}` : refused.result.error.message, 'error');
    else if (sent.length === 1 && sent[0]!.result.ok) setNotice(sent[0]!.result.notice);
    else setNotice(`Отправлено флотов: ${sent.length}.`);
    return outcomes;
  };
  /** Quick «Помочь» → «Полный план»: the fleet window for this request, from the planet chosen in the quick window. */
  const openAidDetails = (requestId: string, originPlanetId: string | null) => {
    if (originPlanetId && originPlanetId !== stateRef.current.currentPlanetId && stateRef.current.planets[originPlanetId]) {
      const next = selectOwnedPlanet(stateRef.current, originPlanetId);
      stateRef.current = next;
      setState(next);
    }
    const result = openAidLaunch(requestId);
    if (!result.ok) setNotice(result.message, 'error');
  };
  /** Quick panel «Подробно»: select the source planet, then open the fleet screen prefilled. */
  const openQuickDetails = (context: FlightLaunchContext, originPlanetId: string | null) => {
    if (originPlanetId && originPlanetId !== stateRef.current.currentPlanetId && stateRef.current.planets[originPlanetId]) {
      const next = selectOwnedPlanet(stateRef.current, originPlanetId);
      stateRef.current = next;
      setState(next);
    }
    openSunFleetLaunch(context);
  };

  const openUniverseTarget = (target: UniverseFocusTarget) => {
    clearBuildingInterior();
    closePlanetEditor();
    // Coordinate links pinpoint the planet with a pulse; the owner name keeps
    // opening the profile inspector.
    setUniverseFocusTarget({ ...target, mode: target.ownerId ? 'inspect' : 'highlight' });
    navigateTo('universe');
    setPlanetViewMode('overview');
    setPlanetMenuOpen(false);
    setNotice(`Вселенная: открыта координата [${target.coordinate.galaxy}:${target.coordinate.system}:${target.coordinate.position}].`);
  };
  /** Raid notices: the map centred on that Sun with its quick actions open. */
  const openSunOnMap = (galaxy: number, system: number) => {
    clearBuildingInterior();
    closePlanetEditor();
    setUniverseFocusTarget({ coordinate: { galaxy, system, position: 1 }, mode: 'sun' });
    navigateTo('universe');
    setPlanetViewMode('overview');
    setPlanetMenuOpen(false);
  };
  /** Gate notices: the host planet with spy / attack ready. */
  const openGateOnMap = (planetId: string, coordinate: UniverseCoordinate) => {
    clearBuildingInterior();
    closePlanetEditor();
    setUniverseFocusTarget({ coordinate, planetId, mode: 'quick' });
    navigateTo('universe');
    setPlanetViewMode('overview');
    setPlanetMenuOpen(false);
  };
  const openSunOnMapRef = useRef(openSunOnMap);
  openSunOnMapRef.current = openSunOnMap;
  const openGateOnMapRef = useRef(openGateOnMap);
  openGateOnMapRef.current = openGateOnMap;
  /** Sun and Gate notices name the place and jump there in one click. */
  const sunNoticeToast = (notice: SunRaidNotice): { text: string; action?: ToastAction } => {
    if (notice.gateId) {
      const beacon = selectGateBeacons(stateRef.current, worldNow()).find((item) => item.gateId === notice.gateId);
      if (!beacon?.coordinate) return { text: notice.text };
      const coordinate = beacon.coordinate;
      const left = Math.max(1, Math.ceil((beacon.completesAt - worldNow()) / 60_000));
      const span = left >= 60 ? `${Math.floor(left / 60)} ч ${left % 60} мин` : `${left} мин`;
      return {
        text: `${notice.text.replace(/\.$/, '')} · [${coordinate.galaxy}:${coordinate.system}:${coordinate.position}] · готовы через ${span}.`,
        action: { label: beacon.side === 'rival' ? 'К цели' : 'На карте', run: () => openGateOnMapRef.current(beacon.hostPlanetId, coordinate) },
      };
    }
    if (notice.galaxy !== undefined && notice.system !== undefined) {
      const { galaxy, system } = notice;
      return { text: notice.text, action: { label: 'К Солнцу', run: () => openSunOnMapRef.current(galaxy, system) } };
    }
    return { text: notice.text };
  };
  const sunNoticeToastRef = useRef(sunNoticeToast);
  sunNoticeToastRef.current = sunNoticeToast;
  const openUniverseTargetRef = useRef(openUniverseTarget);
  openUniverseTargetRef.current = openUniverseTarget;
  useEffect(() => {
    const onOpenCoordinate = (event: Event) => {
      // An owner id opens that owner's card (the rating's «Профиль»); a bare coordinate pulses it.
      const detail = (event as CustomEvent<{ coordinate?: UniverseCoordinate; ownerId?: string; planetId?: string }>).detail;
      if (detail?.coordinate) openUniverseTargetRef.current({ coordinate: detail.coordinate,
        ...(detail.ownerId ? { ownerId: detail.ownerId } : {}), ...(detail.planetId ? { planetId: detail.planetId } : {}) });
    };
    window.addEventListener(UNIVERSE_COORDINATE_OPEN_EVENT, onOpenCoordinate);
    return () => window.removeEventListener(UNIVERSE_COORDINATE_OPEN_EVENT, onOpenCoordinate);
  }, []);


  const openSpySimulator = (report: SpyReportSnapshot) => {
    clearBuildingInterior();
    navigateTo('fleets');
    setPlanetViewMode('overview');
    setPlanetMenuOpen(false);
    closePlanetEditor();
    const scenario = createSimulatorScenarioFromSpyReport(stateRef.current, report);
    window.setTimeout(() => requestSimulatorHandoff(scenario), 50);
    setNotice(`Симулятор подготовлен по полному отчёту: ${report.targetPlanetName}.`);
  };

  const recallSpyFromReport = (missionId: string) => {
    if (rejectNpcCatchupCommand()) return;
    const mission = stateRef.current.espionage?.missions.find((candidate) => candidate.id === missionId);
    const flight = mission ? stateRef.current.flights.records.find((candidate) => candidate.id === mission.flightId) : undefined;
    if (!mission || !flight || mission.status !== 'orbiting') {
      setNotice('Связанный шпионский зонд уже не находится на орбите.');
      return;
    }
    window.dispatchEvent(new CustomEvent(FLIGHT_RECALL_REQUEST_EVENT, { detail: { flightId: flight.id, now: worldNow() } }));
  };

  const openFleetRootFromReports = () => {
    clearBuildingInterior();
    navigateTo('fleets');
    setPlanetViewMode('overview');
    setPlanetMenuOpen(false);
    closePlanetEditor();
    setNotice('Флоты: выберите состав для союзной операции из отчётов.');
  };

  const openCommandFromReports = () => {
    clearBuildingInterior();
    navigateTo('command');
    setPlanetViewMode('overview');
    setPlanetMenuOpen(false);
    closePlanetEditor();
    setNotice('Командование: профиль союза открыт из центра сообщений.');
  };

  /** «Принять» / «Отказаться» on a bot's letter: acts on the save at once, tells why when it cannot. */
  const answerLetterFromReports = (ref: LetterRef, answer: 'accept' | 'decline'): string | null => {
    const current = stateRef.current;
    const outcome = answerNpcLetter(current, ref, answer, worldNow());
    if (!outcome.ok) return outcome.reason;
    const nextState: SaveState = { ...outcome.state, schemaVersion: SAVE_SCHEMA_VERSION };
    stateRef.current = nextState;
    setState(nextState);
    setNotice(answer === 'accept' ? 'Вы приняли письмо.' : 'Вы отказались.');
    return null;
  };

  const toggleBattleSavedFromReports = (reportId: string, saved: boolean) => {
    const current = stateRef.current;
    const nextState: SaveState = {
      ...current,
      schemaVersion: SAVE_SCHEMA_VERSION,
      combat: migrateBattleHistory(setBattleReportSaved(current.combat, reportId, saved, RUNTIME_MODE), RUNTIME_MODE),
    };
    stateRef.current = nextState;
    setState(nextState);
    setNotice(saved ? 'Боевой доклад сохранён.' : 'Боевой доклад удалён из сохранённых.');
  };

  const returnToBuilding = () => {
    if (!buildingInterior) return;
    const context = buildingInterior;
    const definition = getBuildingDefinition(context.buildingRole, state.profile.factionId);
    setBuildingInterior(null);
    setState((current) => current.currentPlanetId === context.planetId
      ? current
      : selectOwnedPlanet(current, context.planetId));
    navigateTo('planet');
    setPlanetViewMode(context.zone);
    setSelectedBuildingRole(context.buildingRole);
    setPlanetMenuOpen(false);
    closePlanetEditor();
    setNotice(`${definition.name}: возвращение в ${toAccusative(zoneMeta[context.zone].title.toLowerCase())}.`);
  };

  const enterBuilding = (assetRole: BuildingRole) => {
    if (!canEnterBuildingInterior(assetRole, currentPlanetState.buildings[assetRole])) return;
    const context = createBuildingInteriorContext(state.currentPlanetId, assetRole);
    const target = getBuildingInteriorTarget(assetRole);
    if (!context || !target) return;

    setBuildingInterior(context);
    setSelectedBuildingRole(assetRole);
    setPlanetMenuOpen(false);
    closePlanetEditor();

    if (target.kind === 'host') {
      navigateTo('planet');
      setPlanetViewMode(context.zone);
      setNotice(`${getBuildingDefinition(assetRole, state.profile.factionId).name}: внутренний модуль открыт.`);
      return;
    }
    if (target.kind === 'fleet-construction') {
      navigateTo('fleets');
      setNotice(`${getBuildingDefinition('shipyard', state.profile.factionId).name}: открыт существующий раздел строительства флота.`);
      window.setTimeout(() => window.dispatchEvent(new Event(FLEET_CONSTRUCTION_REQUEST_EVENT)), 0);
      return;
    }
    if (target.kind === 'science') {
      navigateTo('science');
      setNotice(`${getBuildingDefinition('research', state.profile.factionId).name}: открыт существующий раздел «Наука».`);
      return;
    }

    navigateTo('command');
    setNotice(`${getBuildingDefinition('planetary-government', state.profile.factionId).name}: открыт существующий раздел «Командование».`);
  };

  const chooseRoute = (nextRoute: AppRoute) => {
    clearBuildingInterior();
    navigateTo(nextRoute);
    setPlanetViewMode('overview');
    setPlanetMenuOpen(false);
    closePlanetEditor();
    if (nextRoute === 'universe') setNotice(`Галактика ${homePlanet?.universeGalaxy ?? 1} загружена. Доступно 40 солнечных систем.`);
    else if (nextRoute === 'operations') setNotice('Операции: доступные PvE-сценарии загружены.');
    else if (nextRoute === 'command') setNotice('Командование: союзный контур загружен.');
    else if (nextRoute === 'reports') setNotice('Отчёты: центр сообщений и боевых журналов загружен.');
    else if (nextRoute === 'planet') setNotice(`${currentPlanetName}: обзор планеты.`);
    // Fleets: the notice would only cover the summary bar and says nothing the tabs do not.
    else if (nextRoute !== 'fleets') setNotice(`Экран «${APP_ROUTE_LABELS[nextRoute]}» открыт.`);
  };

  const openSettingsFromPause = () => {
    setPauseOpen(false);
    chooseRoute('settings');
  };

  const openHeaderAlert = (alert: HeaderAlert) => {
    if (alert.target.kind === 'sun') {
      openSunOnMap(alert.target.galaxy, alert.target.system);
      return;
    }
    if (alert.target.kind === 'gate') {
      openGateOnMap(alert.target.planetId, alert.target.coordinate);
      return;
    }
    if (alert.target.kind === 'fleets') {
      chooseRoute('fleets');
      return;
    }
    if (alert.target.planetId !== currentPlanet.id) selectPlanet(alert.target.planetId);
    chooseRoute('planet');
  };

  const chooseZone = (nextZone: Zone) => {
    clearBuildingInterior();
    navigateTo('planet');
    setPlanetViewMode(nextZone);
    setPlanetMenuOpen(false);
    closePlanetEditor();
    setNotice(`${zoneMeta[nextZone].title}: сцена открыта для ${currentPlanetName}.`);
  };

  useEffect(() => {
    if (!buildingInterior) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      returnToBuilding();
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [buildingInterior]);

  /* ---------------------------------------------- Sun raids, Gates, session */
  const homePlanet = state.planets['helion-01'] ?? state.planets[state.currentPlanetId];
  const [commandFocus, setCommandFocus] = useState<{ tab: 'operations' | 'overview'; nonce: number } | null>(null);
  const [selectedSun, setSelectedSun] = useState<SunSelection>(() => ({ galaxy: homePlanet?.universeGalaxy ?? 1, system: homePlanet?.universeSystem ?? 1 }));
  const [gateDialogPlanetId, setGateDialogPlanetId] = useState<string | null>(null);
  const [fleetPlannerPlanetId, setFleetPlannerPlanetId] = useState<string | null>(null);
  useEffect(() => {
    const onOpenPlanner = (event: Event) => {
      const planetId = (event as CustomEvent<{ planetId?: string }>).detail?.planetId;
      if (planetId) setFleetPlannerPlanetId(planetId);
    };
    window.addEventListener(FLEET_PLANNER_OPEN_EVENT, onOpenPlanner);
    return () => window.removeEventListener(FLEET_PLANNER_OPEN_EVENT, onOpenPlanner);
  }, []);
  const [pauseOpen, setPauseOpen] = useState(false);
  const openPauseMenu = useCallback(() => setPauseOpen(true), []);
  // The world summary stays in the save until the player closes it.
  const catchupSlot = useMemo(() => (session ? { id: session.slotId, storageKey: slotStorageKey(session.slotId) } : null), [session]);
  const dismissWorldSummary = useCallback(() => {
    const current = stateRef.current;
    if (!current.npcReplay?.summary) return;
    const { summary: _summary, ...replay } = current.npcReplay;
    const next = { ...current, npcReplay: replay };
    stateRef.current = next;
    setState(next);
  }, []);
  const [resultDismissed, setResultDismissed] = useState(false);
  const sunRaidState = currentSunRaidState(state);
  const gateContext = useMemo(() => selectGateContext(state, now), [state, now]);
  const gateBeacons = useMemo(() => selectGateBeacons(state, now), [state, now]);
  /** «Защита Солнца» for every planet at once (Sun quick menu, Sun card). */
  const [sunDefence, setSunDefence] = useState<{ galaxy: number; system: number } | null>(null);
  const sunRaidAccess = selectOwnerMembership(state.command, state.profile.playerId) && selectCommandHallLevel(state.planets) > 0
    ? { enabled: true }
    : { enabled: false, reason: selectOwnerMembership(state.command, state.profile.playerId) ? 'Нужен Командный центр.' : 'Рейд объявляет союз: вступите в союз.' };
  /** The defence window's «Полный план»: «Флоты → Поддержка солнца» from the first chosen planet. */
  const openSunDefenceDetails = (galaxy: number, system: number, originPlanetId: string | null) => {
    if (originPlanetId && originPlanetId !== stateRef.current.currentPlanetId && stateRef.current.planets[originPlanetId]) {
      const next = selectOwnedPlanet(stateRef.current, originPlanetId);
      stateRef.current = next;
      setState(next);
    }
    openSunSupportInFleets({ galaxy, system });
  };

  const commitSunAction = (result: SunActionResult) => {
    if (rejectNpcCatchupCommand()) return;
    if (result.ok) {
      stateRef.current = result.state;
      setState(result.state);
      setNotice(result.notice, 'success');
    } else {
      setNotice(result.error, 'error');
    }
  };
  const openSunsPanel = (sun?: SunSelection) => {
    // Without an alliance there are no Sun operations: a Sun under attack opens «Поддержка солнца» in «Флоты».
    if (!selectOwnerMembership(stateRef.current.command, stateRef.current.profile.playerId) || selectCommandHallLevel(stateRef.current.planets) <= 0) {
      const target = sun ?? selectedSun;
      const raid = selectIncomingSunAlerts(stateRef.current, worldNow()).find((alert) => alert.raid.galaxy === target.galaxy && alert.raid.system === target.system);
      if (raid) openSunSupportInFleets(raid.raid);
      else setNotice(`Солнце ${target.galaxy}:${target.system}. Рейды на Солнца — операция союза («Командование → Операции»).`);
      return;
    }
    clearBuildingInterior();
    if (sun) setSelectedSun(sun);
    setCommandFocus({ tab: 'operations', nonce: worldNow() });
    navigateTo('command');
    setPlanetViewMode('overview');
    setPlanetMenuOpen(false);
  };
  const openSunFleetLaunch = (detail: FlightLaunchContext) => {
    clearBuildingInterior();
    navigateTo('fleets');
    setPlanetViewMode('overview');
    setPlanetMenuOpen(false);
    window.setTimeout(() => window.dispatchEvent(new CustomEvent<FlightLaunchContext>(FLIGHT_LAUNCH_CONTEXT_EVENT, { detail })), 40);
  };
  const sunLaunchDestination = (galaxy: number, system: number) => ({
    kind: 'operation' as const, operationId: `sun:${galaxy}:${system}`, coordinate: { galaxy, system, position: 1 },
  });
  // Reports → the Fleets screen prefilled through the existing launch and repeat flows (no new game rule).
  const canRepeatReportFlight = (flightId: string) => {
    const flight = stateRef.current.flights.records.find((record) => record.id === flightId);
    return Boolean(flight && canRepeatFlight(stateRef.current, flight));
  };
  const repeatFlightFromReport = (flightId: string) => {
    const flight = stateRef.current.flights.records.find((record) => record.id === flightId);
    const plan = flight ? buildFlightRepeatPlan(stateRef.current, flight) : null;
    if (!plan) {
      setNotice('Этот рейс нельзя повторить.', 'error');
      return;
    }
    if (plan.originPlanetId !== stateRef.current.currentPlanetId && stateRef.current.planets[plan.originPlanetId]) {
      const next = selectOwnedPlanet(stateRef.current, plan.originPlanetId);
      stateRef.current = next;
      setState(next);
    }
    clearBuildingInterior();
    navigateTo('fleets');
    setPlanetViewMode('overview');
    setPlanetMenuOpen(false);
    window.setTimeout(() => window.dispatchEvent(new CustomEvent<FlightRepeatPlan>(FLIGHT_REPEAT_PLAN_EVENT, { detail: plan })), 40);
  };
  const collectDebrisFromReport = (coordinate: UniverseCoordinate) => openSunFleetLaunch({
    missionId: 'recycle', destination: { kind: 'coordinate', coordinate: { ...coordinate } },
  });
  // «Напасть снова» from a battle report: the same prefilled attack as «Атаковать» from a spy report.
  const attackPlanetFromReport = (target: SpyTargetState) => openSunFleetLaunch({
    missionId: 'attack',
    targetRelation: 'neutral',
    targetKind: 'npc',
    targetPlanetName: target.name,
    targetOwnerId: target.ownerId,
    targetOwnerName: target.ownerName,
    targetRaceId: target.raceId,
    destination: { kind: 'planet', planetId: target.id, coordinate: { ...target.coordinate } },
  });
  const attackFromSpyReport = (report: SpyReportSnapshot) => openSunFleetLaunch({
    missionId: 'attack',
    targetRelation: report.targetRelation === 'enemy' ? 'enemy' : 'neutral',
    targetKind: 'npc',
    targetPlanetName: report.targetPlanetName,
    targetOwnerId: report.targetOwnerId,
    targetOwnerName: report.targetOwnerName,
    targetRaceId: report.targetRaceId === 'synod' || report.targetRaceId === 'veyra' ? report.targetRaceId : 'aegis',
    destination: { kind: 'planet', planetId: report.targetPlanetId, coordinate: { ...report.targetCoordinate } },
  });
  const openSunSupportInFleets = (raid: { galaxy: number; system: number }) => openSunFleetLaunch({
    missionId: 'sun-support', operationId: `sun:${raid.galaxy}:${raid.system}`,
    destination: sunLaunchDestination(raid.galaxy, raid.system), targetRelation: 'neutral', targetPlanetName: `Солнце ${raid.galaxy}:${raid.system}`,
  });
  const openSunRecycleInFleets = (sun: SunSelection) => openSunFleetLaunch({
    missionId: 'recycle', operationId: `sun:${sun.galaxy}:${sun.system}`, targetKind: 'empty',
    destination: sunLaunchDestination(sun.galaxy, sun.system), targetPlanetName: `Обломки Солнца ${sun.galaxy}:${sun.system}`,
  });
  const startGate = () => {
    if (rejectNpcCatchupCommand()) return;
    if (!gateDialogPlanetId) return;
    commitSunAction(startGateConstruction(stateRef.current, gateDialogPlanetId, { now: worldNow(), mode: RUNTIME_MODE, testTimeScale }));
  };
  const testGateAssault = RUNTIME_MODE === 'test' ? () => {
    if (rejectNpcCatchupCommand()) return;
    const gate = currentSunRaidState(stateRef.current).gates.find((item) => item.status === 'building');
    if (!gate || !stateRef.current.planets[gate.hostPlanetId]) { setNotice('Нет строящихся Врат на вашей планете.', 'error'); return; }
    const result = startBot01GateAssault(stateRef.current, gate.hostPlanetId, { now: worldNow(), mode: RUNTIME_MODE, testTimeScale });
    if (result.ok) { stateRef.current = result.state; setState(result.state); setNotice(result.notice); }
    else setNotice(result.error.message, 'error');
  } : undefined;

  const openSunsPanelRef = useRef(openSunsPanel);
  openSunsPanelRef.current = openSunsPanel;
  useEffect(() => {
    const onOpen = () => openSunsPanelRef.current();
    window.addEventListener(OPEN_SUN_OPERATIONS_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_SUN_OPERATIONS_EVENT, onOpen);
  }, []);

  // Galaxy-wide warning: every new incoming raid on a Sun of the player's galaxies raises a toast once.
  const announcedSunAlerts = useRef<Set<string> | null>(null);
  useEffect(() => {
    const ids = sunAlerts.map((alert) => alert.raid.id);
    if (announcedSunAlerts.current === null) { announcedSunAlerts.current = new Set(ids); return; }
    for (const alert of sunAlerts) {
      if (announcedSunAlerts.current.has(alert.raid.id)) continue;
      announcedSunAlerts.current.add(alert.raid.id);
      const { galaxy, system } = alert.raid;
      setNotice(`Рейд на Солнце ${formatSun(galaxy, system)}: [${alert.raid.allianceTag}] ${alert.raid.allianceName}, удар в ${new Date(alert.raid.arrivesAt).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })} (через ${Math.ceil(alert.arrivesInMs / 60_000)} мин).`, 'error', undefined,
        { label: 'К Солнцу', run: () => openSunOnMapRef.current(galaxy, system) });
    }
  }, [sunAlerts, setNotice]);

  // Play time of the campaign and the slot card (production slots only).
  const lastPlayTickRef = useRef(worldNow());
  /** Adds the time since the last tick (at most 2 min: a sleeping laptop is not play time). */
  const takePlayTimeElapsed = useCallback((at: number) => {
    if (RUNTIME_MODE !== 'production') return 0;
    const elapsed = Math.min(120_000, Math.max(0, at - lastPlayTickRef.current));
    lastPlayTickRef.current = at;
    return elapsed;
  }, []);
  const foldPlayTime = useCallback((commit: boolean) => {
    const elapsed = takePlayTimeElapsed(worldNow());
    if (elapsed <= 0) return stateRef.current;
    const next = { ...stateRef.current, playTimeMs: (stateRef.current.playTimeMs ?? 0) + elapsed };
    stateRef.current = next;
    if (commit) setState(next);
    return next;
  }, [takePlayTimeElapsed]);
  useEffect(() => {
    const at = worldNow();
    const elapsed = takePlayTimeElapsed(at);
    setState((current) => {
      const withPlayTime = elapsed > 0 ? { ...current, playTimeMs: (current.playTimeMs ?? 0) + elapsed } : current;
      if (needsNpcCatchupBefore(current, at)) return withPlayTime;
      const { playerId, displayName } = current.profile;
      const command = refreshPresence(current.command, playerId, at, displayName);
      if (command === current.command) return withPlayTime;
      return { ...withPlayTime, command, profile: syncPlayerProfileWithCommand(current.profile, command) };
    });
  }, [presenceMinute, session, takePlayTimeElapsed]);
  useEffect(() => {
    if (session) refreshSlotMeta(session.slotId, stateRef.current);
  }, [session, state.playTimeMs]);
  useEffect(() => {
    if (!session) return;
    // Only the play time is added on exit, onto the save as stored: the game state is
    // already persisted by every action, and a full write here would overwrite a
    // newer save (another window, an import, a QA patch).
    const onUnload = () => {
      const latest = foldPlayTime(false);
      const loaded = persistence.load();
      if (loaded.status !== 'loaded') return;
      const stored = loaded.state;
      const next = { ...stored, playTimeMs: Math.max(stored.playTimeMs ?? 0, latest.playTimeMs ?? 0) };
      persistence.write(next);
      refreshSlotMeta(session.slotId, next);
    };
    window.addEventListener('beforeunload', onUnload);
    window.addEventListener(SAVE_FLUSH_EVENT, onUnload);
    return () => {
      window.removeEventListener('beforeunload', onUnload);
      window.removeEventListener(SAVE_FLUSH_EVENT, onUnload);
    };
  }, [foldPlayTime, persistence, session]);

  // Cloud relay (src/ui/menu/cloud.ts): a copy every few minutes, and the
  // hand-over on pagehide, registered after the writes above so it sends the final text.
  useCampaignCloudUploads(RUNTIME_MODE === 'production' ? session : null, persistence.saveKey);
  // What the cloud relay did on entry.
  useEffect(() => {
    if (session?.entryNotice) setNotice(session.entryNotice.text, session.entryNotice.tone);
  }, [session, setNotice]);

  const exportCurrentSave = () => {
    const latest = foldPlayTime(true);
    persistence.write(latest);
    const blob = new Blob([JSON.stringify(latest, null, 2)], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `asterion-${RUNTIME_MODE === 'test' ? 'test' : (session?.slotName ?? 'campaign').replace(/[^\p{L}\p{N}_-]+/gu, '-')}-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
    setNotice('Сохранение выгружено в файл.', 'success');
  };

  // Esc opens the pause menu when nothing else is open.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented || pauseOpen || buildingInterior) return;
      if (document.querySelector('[aria-modal="true"], .resource-building-dialog-backdrop, .universe-modal-backdrop, .skin-picker-backdrop')) return;
      setPauseOpen(true);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [pauseOpen, buildingInterior]);

  const saveNow = () => {
    foldPlayTime(true);
    const result = persistence.write(stateRef.current);
    if (session) refreshSlotMeta(session.slotId, stateRef.current);
    setNotice(result.ok ? 'Игра сохранена.' : `Не удалось сохранить: ${result.error}`, result.ok ? 'success' : 'error');
  };
  /**
   * The boundary of a campaign: once its result is safely in the save, it is
   * folded into the series on this computer. A repeat (reload, cloud return,
   * the player pressing on) changes nothing. The running world never reads this.
   */
  const settleIntoSeries = (kind: 'gate' | 'left'): string | null => {
    if (!session) return null;
    const read = readPersonaRegistry();
    if (read.status !== 'ok') return null;
    const saved = persistence.write(stateRef.current);
    if (!saved.ok) return null;
    const fold = settleCampaign(read.registry, stateRef.current, kind, worldNow());
    if (!fold) return null;
    if (fold.changed && !writePersonaRegistry(fold.registry).ok) return null;
    return fold.seriesId;
  };
  const campaignFinished = Boolean(sunRaidState.campaignResult);
  useEffect(() => {
    if (campaignFinished) settleIntoSeries('gate');
    // Once a campaign has its result; the fold itself is idempotent.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [campaignFinished]);
  const startNextRound = (kind: 'gate' | 'left') => {
    const config = stateRef.current.worldConfig;
    const seriesId = settleIntoSeries(kind);
    requestSeriesRound({ seriesId, fromSlotId: session?.slotId ?? null, config: config && !config.legacy ? config : createDefaultNewGameConfig({ factionId: stateRef.current.profile.factionId, playerName: stateRef.current.profile.displayName }) });
    leaveTo('new');
  };
  const leaveTo = (screen: 'main' | 'load' | 'new') => {
    foldPlayTime(false);
    persistence.write(stateRef.current);
    if (session) refreshSlotMeta(session.slotId, stateRef.current);
    reloadToMenu(screen);
  };
  const restartCampaign = () => {
    const config = stateRef.current.worldConfig;
    const nextState = createInitialSaveState(RUNTIME_MODE, worldNow(), config && !config.legacy ? config : undefined);
    dispatchRuntimeReset(RUNTIME_MODE, window);
    void clearJournal(persistence.saveKey).catch(() => undefined);
    // Restarting is the player's explicit decision to replace this campaign.
    persistence.write(nextState, { replaceUnreadable: true });
    applyCampaignRuntime(nextState, RUNTIME_MODE);
    stateRef.current = nextState;
    setState(nextState);
    if (session) refreshSlotMeta(session.slotId, nextState);
    window.setTimeout(() => window.dispatchEvent(new Event(FLEET_ROOT_REQUEST_EVENT)), 0);
    setPauseOpen(false);
    setResultDismissed(false);
    setPlanetViewMode('overview');
    navigateTo('planet');
    setNotice('Кампания начата заново по тем же настройкам мира.', 'success');
  };

  // Re-picked when a toast appears or the screen changes, after the new screen has painted.
  // While toasts are visible the spot is re-checked on size and DOM changes, so a panel
  // or dialog opening under a toast moves it (a clear spot is kept).
  const toastCount = toasts.length;
  const toastSpotRef = useRef<ToastSpot | null>(null);
  useLayoutEffect(() => {
    if (toastCount === 0) return;
    const place = () => {
      const stack = toastStackRef.current;
      if (!stack) return;
      const header = document.querySelector('.asterion-header')?.getBoundingClientRect().bottom ?? 0;
      const width = stack.offsetWidth || Math.min(380, window.innerWidth - 48);
      const single = Math.max(52, stack.lastElementChild instanceof HTMLElement ? stack.lastElementChild.offsetHeight : 52);
      const full = pickToastSpot(width, Math.max(single * toastCount + 6 * (toastCount - 1), toastCount * 52), header, stack, toastSpotRef.current);
      const pick = full.clear || toastCount === 1 ? full : pickToastSpot(width, single, header, stack, toastSpotRef.current);
      setToastCompact(!full.clear && toastCount > 1);
      if (JSON.stringify(toastSpotRef.current) !== JSON.stringify(pick.spot)) {
        toastSpotRef.current = pick.spot;
        setToastSpot(pick.spot);
      }
    };
    place();
    // No polling: re-check when the toast, the page or the window changes size, when a panel or dialog
    // is added or removed, or when the stack moves. Bursts collapse into one check per frame.
    let frame = 0;
    const schedule = () => {
      if (frame) return;
      frame = window.requestAnimationFrame(() => { frame = 0; place(); });
    };
    const resizes = typeof ResizeObserver === 'function' ? new ResizeObserver(schedule) : null;
    const stack = toastStackRef.current;
    if (stack) resizes?.observe(stack);
    resizes?.observe(document.body);
    const mutations = typeof MutationObserver === 'function' ? new MutationObserver(schedule) : null;
    mutations?.observe(document.body, { childList: true, subtree: true });
    window.addEventListener('resize', schedule);
    return () => {
      resizes?.disconnect();
      mutations?.disconnect();
      window.removeEventListener('resize', schedule);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, [toastCount, activeRoute, planetSection, planetViewMode, buildingInterior]);

  const remaining = currentActiveQueueItem ? currentActiveQueueItem.finishAt - now : 0;
  const workspaceKind = buildingInteriorTarget?.kind === 'host'
    ? 'building-interior'
    : activeRoute === 'universe'
      ? 'universe'
      : activeRoute === 'planet' && planetViewMode !== 'overview'
        ? 'resource-zone'
        : activeRoute === 'planet'
          ? 'planet'
          : activeRoute === 'operations'
            ? 'operations'
            : activeRoute === 'command'
              ? 'command'
              : activeRoute === 'reports'
                ? 'reports'
                : 'module';

  return (
    <div className="viewport">
      <div className="stage stage-shell-v3 stage-shell-v4" data-faction={uiFactionId} style={{ transform: `scale(${scale})`, '--space-bg': `url(${systemBackground})` } as CSSProperties}>
        <div className="stage-ambient" aria-hidden="true"><i /><i /></div>
        <AsterionHeader
          incomingAttackCount={incomingAttackCount + sunAlerts.length}
          factionId={uiFactionId}
          currentPlanet={{
            id: currentPlanet.id,
            name: currentPlanetName,
            coords: currentPlanet.coords,
            status: currentPlanet.status,
            art: currentSkin.art,
          }}
          planets={ownedPlanets.map((planet) => ({
            id: planet.id,
            name: state.planets[planet.id].name,
            coords: planet.coords,
            status: planet.status,
            art: planetSkinFor(state.planets[planet.id].skin, playerAllianceRole).art,
          }))}
          resources={[
             { kind: 'metal', label: 'МЕТАЛЛ', value: resourceWallet.metal, capacity: storageCapacities.metal, hourlyGain: effectiveResourceIncomePerHour.metal },
             { kind: 'mineral', label: 'МИНЕРАЛЫ', value: resourceWallet.minerals, capacity: storageCapacities.minerals, hourlyGain: effectiveResourceIncomePerHour.minerals },
             { kind: 'gas', label: 'ГАЗ', value: resourceWallet.gas, capacity: storageCapacities.gas, hourlyGain: effectiveResourceIncomePerHour.gas },
             { kind: 'energy', label: 'ЭНЕРГИЯ', value: currentEnergyLedger.availableEnergy, debris: currentPlanetState.recycling.availableDebris, description: `Источники: ${currentEnergyLedger.producedEnergy} · Потрачено: ${currentEnergyLedger.consumedEnergy}` },
            {
              kind: 'population',
              label: isDefenseFleetView ? 'НАСЕЛЕНИЕ ОБОРОНЫ' : 'НАСЕЛЕНИЕ',
              value: headerPopulationSummary.population,
              capacity: headerPopulationSummary.capacity,
              showCapacity: isDefenseFleetView,
              populationBreakdown: {
                fleet: {
                  value: outgoingFleetSummary.population,
                  capacity: outgoingFleetSummary.capacity,
                },
                defense: {
                  value: defenseSummary.population,
                  capacity: defenseSummary.capacity,
                },
                satellites: isDefenseFleetView ? undefined : Math.max(0, Math.floor(currentPlanetState.solarSatellites ?? 0)),
                pendingInbound: pendingInboundPopulation,
              },
            },
          ]}
          zoneMeta={zoneMeta}
          activeRoute={activeRoute}
          activeZone={activeRoute === 'planet' && planetViewMode !== 'overview' ? planetViewMode : null}
          reportsUnreadCount={reportsUnreadCount}
          planetMenuOpen={planetMenuOpen}
          alerts={headerAlerts}
          onAlertOpen={openHeaderAlert}
            campaign={{ mode: RUNTIME_MODE, timeScale: testTimeScale, saveKey: persistence.saveKey, timeScaleOptions: TEST_TIME_SCALE_OPTIONS, onTimeScaleChange: setTestTimeScale, label: `Кампания${SPEED_SUFFIX[state.worldConfig?.world.campaignSpeed ?? 'standard'] ?? ''}` }}
          onRouteChange={chooseRoute}
          onZoneChange={chooseZone}
          onPlanetChange={(planetId) => selectPlanet(planetId)}
          onPlanetMenuToggle={() => setPlanetMenuOpen((open) => !open)}
          shield={<LiveShieldControl shields={state.shields} variant="compact" onActivate={raiseShield} />}
         />
        <NpcCatchupBanner replay={state.npcReplay} state={state} slot={catchupSlot} onDismissSummary={dismissWorldSummary} onOpenMenu={openPauseMenu} />

        <button
          className="shell-reset-control shell-pause-control"
          type="button"
          data-qa-pause-open
          onClick={() => setPauseOpen(true)}
          aria-label="Меню игры"
        >
          <span aria-hidden="true">≡</span>
          <span className="hdr-tip" aria-hidden="true">Меню игры · Esc</span>
        </button>

        <section className={`workspace workspace-v4 workspace--${workspaceKind}`}>
          {/* A new key per screen replays the holographic scan over it (motion.css §2, sound «screen»). */}
          <i
            key={`${workspaceKind}:${activeRoute}:${planetViewMode}:${planetSection}:${buildingInterior?.buildingRole ?? ''}:${buildingInteriorTarget?.kind ?? ''}`}
            className="route-sweep"
            aria-hidden="true"
          />
          {/* Command shows its own «Назад» inside its top bar instead of this overlay (it would cover the tabs). */}
          {buildingInterior && buildingInteriorTarget && buildingInteriorTarget.kind !== 'host' && buildingInteriorTarget.kind !== 'fleet-construction' && buildingInteriorTarget.kind !== 'command' && buildingInteriorDefinition ? (
            <button
              className="building-interior-return-overlay"
              type="button"
              data-qa-building-interior-back
              onClick={returnToBuilding}
            >
              <span aria-hidden="true">←</span>
              Назад: {buildingInteriorDefinition.name}
            </button>
          ) : null}

          {buildingInterior && buildingInteriorTarget?.kind === 'host' ? (
            <BuildingInteriorHost
              context={buildingInterior}
              planetName={currentPlanetName}
              moduleTitle={buildingInteriorTarget.moduleTitle}
              factionId={state.profile.factionId}
              buildings={currentPlanetState.buildings}
              scienceLevels={state.science.levels}
              productionBots={currentPlanetState.productionBots}
              recycling={currentPlanetState.recycling}
              trade={currentPlanetState.trade}
              tradeWallet={tradeWallet}
              spaceportUpgrades={{ ...currentPlanetState.spaceportUpgrades, shipLevels: getOwnerShipUpgradeLevels(state) }}
              spaceportWallet={spaceportWallet}
              spaceportFleetShips={currentPlanetState.fleet.ships}
              resourceRatingPoints={selectOwnerScoresCached(state)[state.profile.playerId]?.resourcePoints ?? 0}
              now={now}
              testTimeScale={testTimeScale}
              onProductionBotsApply={applyProductionBots}
              onRecyclingStart={startRecycling}
              onRecyclingCollect={collectRecycling}
              onRecyclingCollectAll={collectAllRecycling}
              onTrade={tradeResources}
              onSpaceportUpgrade={startSpaceportUpgrade}
              onSpaceportCancel={cancelSpaceportUpgrade}
              onBack={returnToBuilding}
            />
          ) : activeRoute === 'universe' ? (
            <UniverseScreen
              shields={state.shields}
              ownerPresence={ownerPresence}
              pirateContacts={pirateContacts}
              pirateContactState={state.pirate?.contact}
              pirateFocusTarget={pirateFocusTarget}
              onPirateSystemChange={onPirateSystemChange}
              onPirateRecon={launchPirateRecon}
              onPirateAttack={openPirateAttack}
              onPirateReport={openPirateReport}
              onNotice={setNotice}
              ownedPlanetArt={currentSkin.mapArt}
              ownedPlanetName={currentPlanetName}
              profile={state.profile}
              ownerScores={selectOwnerScoresCached(state)}
              currentPlayerAchievementPoints={currentPlayerAchievementPoints}
              achievementPointsByOwner={achievementPointsByOwner}
              command={state.command}
              playerPlanets={universePlayerPlanets}
              spyTargets={universeSpyTargets}
              orbitalDebrisByCoordinate={getOrbitalDebrisByCoordinate(getEspionageState(state))}
              asteroidDebrisPresenceBySpawnIndex={Object.fromEntries(Object.entries(state.asteroidDebrisBySpawnIndex ?? {}).map(([spawnIndex, amount]) => [spawnIndex, amount > 0]))}
              asteroidStates={state.asteroidSimulation?.asteroids}
              mode={RUNTIME_MODE}
              onColonize={openColonizationLaunch}
              onAsteroidRecycler={openAsteroidRecyclerLaunch}
              onExpedition={openExpeditionLaunch}
              onExplorationRecon={launchExplorationRecon}
              onExplorationAttack={openExplorationAttackLaunch}
              explorationEligibility={universeExplorationEligibility}
              explorationIntel={universeExplorationIntel}
              onTransport={openTransportLaunch}
              onSpy={openSpyLaunch}
              onAttack={openAttackLaunch}
              onSunSelect={(galaxy, system) => openSunsPanel({ galaxy, system })}
              sunAlerts={sunAlerts.map((alert) => ({ galaxy: alert.raid.galaxy, system: alert.raid.system, allianceTag: alert.raid.allianceTag, arrivesAt: alert.raid.arrivesAt }))}
              gateBeacons={gateBeacons}
              onSunDefend={(galaxy, system) => setSunDefence({ galaxy, system })}
              sunRaidAccess={sunRaidAccess}
              homeCoordinate={{ galaxy: (state.planets[state.currentPlanetId] ?? homePlanet)?.universeGalaxy ?? 1, system: (state.planets[state.currentPlanetId] ?? homePlanet)?.universeSystem ?? 1 }}
              debrisOrigin={state.planets[state.currentPlanetId] ? {
                planetName: state.planets[state.currentPlanetId]!.name,
                coordinate: {
                  galaxy: state.planets[state.currentPlanetId]!.universeGalaxy ?? 1,
                  system: state.planets[state.currentPlanetId]!.universeSystem ?? 1,
                  position: state.planets[state.currentPlanetId]!.universePosition ?? 1,
                },
              } : null}
              onAsteroidGasOpen={openAsteroidGasBatch}
              onQuickSend={sendQuickFlights}
              onQuickDetails={openQuickDetails}
              focusTarget={universeFocusTarget}
              onFocusHandled={() => { setUniverseFocusTarget(null); setPirateFocusTarget(null); }}
            />
          ) : activeRoute === 'operations' ? (
            <OperationsScreen
              pirateContacts={operationsVariantAFixture?.pirateContacts ?? pirateContacts}
              explorationContacts={operationsVariantAFixture?.explorationContacts ?? selectExplorationOperations(state, now, RUNTIME_MODE)}
              onExpedition={openExpeditionLaunch}
              onExplorationAttack={openExplorationAttackLaunch}
              onBot01Occupy={RUNTIME_MODE === 'test' ? launchBot01Exploration : undefined}
              onExplorationAccept={acceptExplorationContact}
              onExplorationCancel={cancelExplorationContact}
              onExplorationRecon={launchExplorationRecon}
              onExplorationUniverse={(node) => openUniverseTarget({ coordinate: node.coordinate, planetId: node.id })}
              onExplorationReport={openPirateReport}
              pirateOwnerId={state.profile.playerId}
              pirateRaidRolls={state.pirate?.raidRolls}
              pirateAdaptiveDiagnostics={RUNTIME_MODE==='test'?(state.pirate?.ownerAdaptations?.[state.profile.playerId]??defaultPirateOwnerAdaptation()):undefined}
              onPirateBattleExport={RUNTIME_MODE==='test'?exportPirateBattleAnalysis:undefined}
              pirateCheckDelayMs={scaleRuntimeDuration(15*60_000,RUNTIME_MODE,testTimeScale)}
              pirateThreatSeed={{
                resourcePoints: selectOwnerScoresCached(state)[state.profile.playerId]?.resourcePoints ?? 0,
                battlePoints: selectOwnerScoresCached(state)[state.profile.playerId]?.battlePoints ?? 0,
                threat: state.pirate?.ownerThreats?.[state.profile.playerId] ??
                  { version: 1, ageHours: 0, integratedAt: state.pirate?.raidProcessedAt ?? now },
              }}
              completedPirateOperations={operationsVariantAFixture?.completedPirateOperations ?? completedPirateOperations}
              onPirateBattleReport={openPirateReport}
              nowMs={operationsVariantAFixture?.nowMs}
              onPirateAccept={acceptPirateOperation}
              onPirateCancel={cancelPirateOperation}
              onPirateRecon={launchPirateRecon}
              onPirateAttack={openPirateAttack}
              onPirateReport={openPirateReport}
              onPirateUniverse={focusPirateUniverse}
              state={operationsVariantAFixture?.state ?? state.operations}
              onAccept={acceptOperationsOperation}
              onCancel={cancelOperationsOperation}
              onOpenFleets={openFleetRootFromOperations}
              onPirateCollectDebris={collectDebrisFromReport}
            />
          ) : activeRoute === 'command' ? (
            <CommandScreen
              mode={RUNTIME_MODE}
              command={state.command}
              ownerId={state.profile.playerId}
              hall={{
                level: commandHallLevel,
                name: commandHallDefinition.name,
                art: commandHallDefinition.art,
              }}
              ownerScores={withTestOwnerScoreFixtures(selectOwnerScoresCached(state), RUNTIME_MODE)}
              ownerFactions={commandOwnerFactions}
              allianceDetails={commandAllianceDetails}
              playerFactionId={state.profile.factionId}
              returnToBuilding={buildingInterior && buildingInteriorTarget?.kind === 'command' && buildingInteriorDefinition
                ? { label: `Назад: ${buildingInteriorDefinition.name}`, onBack: returnToBuilding }
                : undefined}
              testTimeScale={RUNTIME_MODE === 'test' ? testTimeScale : 1}
              aid={selectAidOverview(state, { now, mode: RUNTIME_MODE, testTimeScale })}
              actions={commandActions}
              quickHelp={(requestId, anchor, onClose) => (
                <AidQuickSend state={state} requestId={requestId} anchor={anchor} onClose={onClose} onSend={sendQuickFlights}
                  onDetails={(originPlanetId) => openAidDetails(requestId, originPlanetId)} />
              )}
              operationsAlertCount={sunAlerts.length}
              focusTab={commandFocus}
              founding={foundingContext}
              operationsPanel={(
                <SunRaidPanel
                  state={state}
                  now={now}
                  mode={RUNTIME_MODE}
                  testTimeScale={testTimeScale}
                  selected={selectedSun}
                  onSelect={setSelectedSun}
                  onCommit={commitSunAction}
                  onOpenReport={openPirateReport}
                  onOpenCommand={() => setCommandFocus({ tab: 'overview', nonce: worldNow() })}
                  onOpenGate={() => { setGateDialogPlanetId(state.currentPlanetId); }}
                  onSendSupport={(raid) => setSunDefence({ galaxy: raid.galaxy, system: raid.system })}
                  onRecycleDebris={openSunRecycleInFleets}
                  onTestGateAssault={testGateAssault}
                />
              )}
            />
          ) : activeRoute === 'reports' ? (
            <ReportsScreen
              retentionCutoff={reportRetentionAt}
              pirateReconReports={state.pirate?.reconReports}
              pirateFlights={state.flights.records}
              exploration={state.exploration}
              initialSelectedReportId={pirateReportId}
              battleReports={state.combat.reports}
              planetNames={reportPlanetNames}
              savedBattleReportIds={state.combat.savedReportIds}
              operations={state.operations}
              command={state.command}
              espionage={state.espionage}
              profile={state.profile}
              score={selectOwnerScoresCached(state)[state.profile.playerId] ?? null}
              achievementPoints={currentPlayerAchievementPoints}
              achievementPointsByOwner={achievementPointsByOwner}
              rating={state.rating}
              mode={RUNTIME_MODE}
              state={state.reports}
              achievementScreenData={achievementScreenData}
              achievementEarnedRecords={achievementChronicle?.earned ?? []}
              achievementBalance={achievementChronicle ? achievementBalance(achievementChronicle, currentPlayerAchievementPoints) : 0}
              achievementError={achievementChronicleError}
              onStateChange={(reports) => {
                const nextState = { ...stateRef.current, reports };
                stateRef.current = nextState;
                setState(nextState);
              }}
              onToggleBattleSaved={toggleBattleSavedFromReports}
              onOpenFleets={openFleetRootFromReports}
              onOpenCommand={openCommandFromReports}
              onSimulateBattle={openSpySimulator}
              onRecallSpy={recallSpyFromReport}
              onOpenUniverseTarget={openUniverseTarget}
              onOpenPirateUniverse={openPirateReconCoordinate}
              canRepeatFlight={canRepeatReportFlight}
              onRepeatFlight={repeatFlightFromReport}
              onCollectDebris={collectDebrisFromReport}
              onAttackSpyTarget={attackFromSpyReport}
              profileFacts={reportProfileFacts}
              npcStrategy={state.npcStrategy}
              worldNow={letterClock}
              onAnswerLetter={answerLetterFromReports}
              ownFleetAttack={reportOwnFleetAttack}
              nearestFleet={reportNearestFleet}
              onAttackPlanet={attackPlanetFromReport}
            />
          ) : activeRoute === 'planet' && planetViewMode !== 'overview' ? (
            <ZoneScreen
              zone={planetViewMode}
              planetName={currentPlanetName}
              planetCoords={currentPlanet.coords}
              resources={resourceWallet}
              resourceIncomePerHour={effectiveResourceIncomePerHour}
              productionBotAssignment={currentPlanetState.productionBots}
              buildings={currentPlanetState.buildings}
              queue={currentQueue}
              scienceLevels={state.science.levels}
              energyLedger={currentEnergyLedger}
              energyCoordinates={currentEnergyCoordinates}
              selectedRole={selectedBuildingRole}
              onSelectedRoleChange={setSelectedBuildingRole}
              onBuild={buildBuilding}
              onCancelBuilding={cancelBuilding}
              onDestroyBuilding={destroyBuilding}
              onEnterBuilding={enterBuilding}
              factionId={state.profile.factionId}
              gate={(() => {
                const gate = gateContext.gate;
                const here = gate && gate.hostPlanetId === currentPlanet.id ? gate : null;
                const status = here && here.status !== 'cancelled' ? here.status : 'idle';
                return {
                  status,
                  progress: here ? (here.status === 'completed' ? 100 : gateProgressPercent(here, now)) : 0,
                  crystals: here ? here.crystals : gateContext.crystals,
                  caption: status === 'building' ? `Стройка ${Math.floor(gateProgressPercent(here!, now))}%` : status === 'completed' ? 'Достроены' : status === 'destroyed' ? 'Разрушены' : `Кристаллы ${gateContext.crystals.length}/4`,
                  onOpen: () => setGateDialogPlanetId(currentPlanet.id),
                };
              })()}
            />
          ) : activeRoute === 'planet' && planetSection === 'empire' ? (
            <>
              <PlanetSections section="empire" planetCount={ownedPlanets.length} idleCount={ownedPlanets.filter((planet) => (state.queues[planet.id] ?? []).length === 0).length} onChange={setPlanetSection} />
              <EmpireScreen
                state={state}
                mode={RUNTIME_MODE}
                testTimeScale={testTimeScale}
                planetArt={Object.fromEntries(ownedPlanets.map((planet) => [planet.id, planetSkinFor(state.planets[planet.id].skin, playerAllianceRole).thumb]))}
                onOpenPlanet={(id) => { if (id !== state.currentPlanetId) selectPlanet(id as PlanetId); setPlanetSection('current'); }}
                onBuild={(id, role) => buildBuilding(role, id as PlanetId)}
                onCancelBuilding={(id, queueId) => cancelBuilding(queueId, id as PlanetId)}
                onProduce={(id, kind, itemId, quantity) => orderProduction(id as PlanetId, kind, itemId, quantity)}
                onCancelProduction={(id, orderId) => cancelProduction(id as PlanetId, orderId)}
                onSend={sendQuickFlights}
                onSavePlan={saveFleetPlan}
                onStartPlan={startFleetPlan}
                onSaveBuildPlan={saveBuildPlan}
                onRunBuildPlan={runBuildPlanNow}
                onActivateShield={raiseShield}
              />
            </>
          ) : activeRoute === 'planet' ? (
            <>
            <PlanetSections section="current" planetCount={ownedPlanets.length} idleCount={ownedPlanets.filter((planet) => (state.queues[planet.id] ?? []).length === 0).length} onChange={setPlanetSection} />
            <PlanetOrbitScreen
              name={currentPlanetName}
              kicker={`Обзор планеты · ${PLAYER_FACTION_LABELS[state.profile.factionId]}`}
              subtitle={`${currentPlanet.coords} · ${currentPlanet.status}`}
              skinId={currentSkin.id}
              skinArt={currentSkin.art}
              vitals={[
                { label: 'Население', value: `${planetPopulation} / ${fleetSummary.capacity}` },
                { label: 'Энергия', value: Number(currentEnergyLedger.availableEnergy).toLocaleString('ru-RU') },
                { label: 'Ресурсные здания', value: `${resourceBuildingCount} / 10` },
                { label: 'Стабильность', value: `${currentPlanetState.stability}%`, tone: 'ok' },
              ]}
              worlds={ownedPlanets.map((planet) => {
                const planetState = state.planets[planet.id];
                return {
                  id: planet.id,
                  name: planetState.name,
                  coords: planet.coords,
                  status: planet.status,
                  art: planetSkinFor(planetState.skin, playerAllianceRole).art,
                  active: planet.id === currentPlanet.id,
                };
              })}
              zones={(['resource', 'industry', 'military'] as Zone[]).map((zone) => {
                const roles = getBuildingsForZone(zone, state.profile.factionId);
                const building = currentQueue.find((item) => getBuildingDefinition(item.assetRole, state.profile.factionId).zone === zone);
                return {
                  zone,
                  title: ZONE_VIEW_META[zone].queueLabel,
                  accent: zoneMeta[zone].accent,
                  art: getBuildingDefinition(PLANET_ZONE_EMBLEM_ROLE[zone], state.profile.factionId).art,
                  built: roles.filter((item) => (currentPlanetState.buildings[item.assetRole] ?? 0) > 0).length,
                  total: roles.length,
                  building: building ? getBuildingDefinition(building.assetRole, state.profile.factionId).name : null,
                };
              })}
              queue={currentQueue.map((item, index) => {
                const definition = getBuildingDefinition(item.assetRole, state.profile.factionId);
                return {
                  id: item.id,
                  zoneLabel: ZONE_VIEW_META[definition.zone].queueLabel,
                  name: definition.name,
                  art: definition.art,
                  fromLevel: Math.max(0, item.targetLevel - 1),
                  toLevel: item.targetLevel,
                  active: index === 0,
                  remaining: index === 0 ? formatCountdown(item.finishAt - now) : null,
                  progress: index === 0 ? progress : 0,
                };
              })}
              queueCapacity={BUILDING_QUEUE_CAPACITY}
              income={effectiveResourceIncomePerHour}
              banner={currentOverpopulation.blocked ? <section className="planet-overpopulation-banner-v3" data-qa-overpopulation-banner role="status">
                <strong>ПЛАНЕТА ПЕРЕНАСЕЛЕНА</strong>
                <span>{currentOverpopulation.actualPopulation} / {currentOverpopulation.capacity} · избыток {currentOverpopulation.excess}</span>
                <small>{currentOverpopulation.episode?.lastResolutionReason === 'no-eligible-units'
                  ? 'Нет кораблей, подходящих для сгорания; планета остаётся заблокированной.'
                  : currentOverpopulation.episode
                    ? `Линейное сжигание флота: ${Math.round(currentOverpopulation.burnProgress * 100)}% за 10 минут.`
                    : 'Запущено линейное сжигание флота на 10 минут.'}</small>
              </section> : null}
              onSelectWorld={(id) => selectPlanet(id as PlanetId)}
              onEditWorld={(id) => openPlanetEditor(id as PlanetId)}
              onChooseZone={chooseZone}
              onColonize={() => navigateTo('universe')}
            />
            </>
          ) : null}
        </section>

        {asteroidGasBatchDialog ? (() => {
          const view = asteroidGasBatchDialog.plan ? asteroidGasBatchView(asteroidGasBatchDialog.plan, worldNow()) : null;
          const sendDisabledReason = asteroidGasBatchDialog.plan && asteroidGasBatchDialog.plan.commands.length === 0
            ? 'Нет рейсов, которые можно отправить сейчас. Измените количество или повторите сканирование.'
            : undefined;
          return createPortal(
            <AsteroidBatchDialog
              galaxy={asteroidGasBatchDialog.scan.galaxy}
              galaxyCount={galaxyCount}
              range={{ from: asteroidGasBatchDialog.scan.fromSystem, to: asteroidGasBatchDialog.scan.toSystem, min: 1, max: SYSTEM_COUNT }}
              availableTotal={view?.availableTotal ?? 0}
              sources={view?.sources ?? []}
              targets={view?.targets ?? []}
              equalQuantity={asteroidGasBatchDialog.equalQuantity}
              equalQuantityMax={view?.equalQuantityMax}
              scanState={asteroidGasBatchDialog.scanState}
              validationMessage={asteroidGasBatchDialog.validationMessage}
              statusMessage={asteroidGasBatchDialog.statusMessage}
              sendDisabledReason={sendDisabledReason}
              onGalaxyChange={(galaxy) => changeAsteroidGasBatchSelection({ galaxy })}
              onRangeChange={(range) => changeAsteroidGasBatchSelection({ fromSystem: range.from, toSystem: range.to })}
              onEqualQuantityChange={(equalQuantity) => setAsteroidGasBatchDialog((current) => current ? { ...current, equalQuantity } : current)}
              onAutoDistribute={scanAsteroidGasBatch}
              onQuantityChange={changeAsteroidGasBatchQuantity}
              onScan={scanAsteroidGasBatch}
              onSend={sendAsteroidGasBatch}
              onClose={() => setAsteroidGasBatchDialog(null)}
            />,
            document.body,
          );
        })() : null}

        {foreignWriterAt ? (
          <div className="save-conflict-banner" role="alert" data-qa-save-conflict>
            <strong>Игра открыта в другой вкладке со старой версией</strong>
            <span>Она каждую секунду перезаписывает сохранение (так пропадали построенные здания). Закройте другие вкладки Asterion этого сайта — эта вкладка сохранит ваш прогресс.</span>
            <button type="button" onClick={() => { persistence.write(stateRef.current); setForeignWriterAt(null); }}>ЗАКРЫЛ — СОХРАНИТЬ ЗДЕСЬ</button>
          </div>
        ) : null}
        <div className="shell-notice shell-notice-live" data-qa-runtime-mode={RUNTIME_MODE} data-qa-runtime-notice role="status" aria-live="polite">
          <span>{lastNotice}</span>
        </div>

        {createPortal(
          <div ref={toastStackRef} className="runtime-toast-stack" data-qa-runtime-toast-stack aria-live="polite"
            style={toastSpot ? { left: toastSpot.left ?? 'auto', right: toastSpot.right ?? 'auto', top: toastSpot.top ?? 'auto', bottom: toastSpot.bottom ?? 'auto' } : undefined}>
            {(toastCompact ? toasts.slice(-1) : toasts).map((toast) => (
              <div key={toast.id} className={`runtime-toast runtime-toast--${toast.tone} ${toast.action ? 'has-action' : ''}`} data-qa-runtime-toast>
                <span>{toast.text}</span>
                {toast.action ? (
                  <button type="button" className="runtime-toast__go" data-qa-runtime-toast-action
                    onClick={() => { toast.action!.run(); dismissToast(toast.id); }}>{toast.action.label} ›</button>
                ) : null}
                <button type="button" aria-label="Закрыть уведомление" title="Закрыть" onClick={() => dismissToast(toast.id)}>×</button>
              </div>
            ))}
          </div>,
          document.body,
        )}

        {sunDefence ? (
          <SunDefenceDialog
            state={state}
            now={now}
            galaxy={sunDefence.galaxy}
            system={sunDefence.system}
            planetArt={Object.fromEntries(ownedPlanets.map((planet) => [planet.id, planetSkinFor(state.planets[planet.id]?.skin, playerAllianceRole).thumb]))}
            onClose={() => setSunDefence(null)}
            onSend={sendQuickFlights}
            onDetails={openSunDefenceDetails}
          />
        ) : null}

        {fleetPlannerPlanetId && state.planets[fleetPlannerPlanetId] ? (
          <FleetPlannerDialog
            state={state}
            now={now}
            mode={RUNTIME_MODE}
            testTimeScale={testTimeScale}
            planetId={fleetPlannerPlanetId}
            planetArt={Object.fromEntries(ownedPlanets.map((planet) => [planet.id, planetSkinFor(state.planets[planet.id].skin, playerAllianceRole).thumb]))}
            onPlanet={setFleetPlannerPlanetId}
            onClose={() => setFleetPlannerPlanetId(null)}
            onSavePlan={saveFleetPlan}
            onStart={(id, shipIds) => startFleetPlan(id, shipIds)}
          />
        ) : null}
        {gateDialogPlanetId ? (
          <GateDialog
            state={state}
            planetId={gateDialogPlanetId}
            now={now}
            mode={RUNTIME_MODE}
            testTimeScale={testTimeScale}
            onClose={() => setGateDialogPlanetId(null)}
            onStart={startGate}
            onTestAssault={testGateAssault}
            onOpenSuns={() => { setGateDialogPlanetId(null); openSunsPanel(); }}
          />
        ) : null}
        {pauseOpen ? (session ? (
          <PauseMenu
            variant="slot"
            title={session.slotName}
            factionId={state.profile.factionId}
            playTimeMs={state.playTimeMs ?? 0}
            onResume={() => setPauseOpen(false)}
            onSave={saveNow}
            onLoad={() => leaveTo('load')}
            onExport={exportCurrentSave}
            onSettings={openSettingsFromPause}
            onRestart={restartCampaign}
            onEndRound={!sunRaidState.campaignResult && isSeriesCampaign(state) ? () => startNextRound('left') : undefined}
            onMainMenu={() => leaveTo('main')}
          />
        ) : (
          <PauseMenu
            variant="test"
            title="Тестовая кампания"
            factionId={state.profile.factionId}
            playTimeMs={0}
            onResume={() => setPauseOpen(false)}
            onSave={saveNow}
            onExport={exportCurrentSave}
            onSettings={openSettingsFromPause}
            testSpeed={RUNTIME_MODE === 'test' ? { value: testTimeScale, options: TEST_TIME_SCALE_OPTIONS, onChange: (value) => setTestTimeScale(value as TestTimeScale) } : undefined}
            onRestart={() => { setPauseOpen(false); reset(); }}
            onMainMenu={() => { persistence.write(stateRef.current); window.location.href = window.location.pathname; }}
          />
        )) : null}
        {sunRaidState.campaignResult && !resultDismissed ? (
          <CampaignResultOverlay
            result={sunRaidState.campaignResult}
            factionId={state.profile.factionId}
            playTimeMs={state.playTimeMs ?? 0}
            onStay={() => setResultDismissed(true)}
            onNewGame={() => (session ? leaveTo('new') : setResultDismissed(true))}
            onNewRound={session ? () => startNextRound('gate') : undefined}
            onMainMenu={() => (session ? leaveTo('main') : setResultDismissed(true))}
          />
        ) : null}

        {editingPlanet && editingPlanetState ? (
          <div className="skin-picker-backdrop" onMouseDown={closePlanetEditor}>
            <PlanetEditorDialog
              key={editingPlanet.id}
              planetName={editingPlanetState.name}
              coords={editingPlanet.coords}
              status={editingPlanet.status}
              skinId={editingPlanetState.skin}
              allianceRole={playerAllianceRole}
              allianceName={selectOwnerMembership(state.command, state.profile.playerId)?.alliance.name}
              editingName={editingName}
              onEditingNameChange={setEditingName}
              onSaveName={savePlanetName}
              onChooseSkin={chooseSkin}
              onClose={closePlanetEditor}
            />
          </div>
        ) : null}

      </div>
    </div>
  );
}
