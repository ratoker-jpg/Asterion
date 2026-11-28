import {
  createAchievementChronicle,
  exportAchievementChronicle,
  importAchievementChronicle,
  mergeAchievementChronicles,
  parseAchievementChronicle,
  purchaseAchievementLook,
  type AchievementChronicle,
  type AchievementPurchaseRequest,
} from '../domain/achievements/chronicle.ts';

/** Electron stores this profile-global chronicle beside the persona registry. */
export type AchievementChronicleBridge = {
  read: () => { text: string | null; backup: string | null };
  write: (text: string) => void;
  /** Buys inside the file's write lock; returns the merged chronicle text or the refusal. */
  purchase?: (request: AchievementPurchaseRequest, earnedTotal: number) => PurchaseBridgeResult;
  /** Native "save as" dialog; the main process exports the file it holds. */
  exportFile?: () => { ok: boolean; cancelled?: boolean; error?: string };
  /** Native "open" dialog; returns the picked file's text. */
  importFile?: () => { ok: boolean; cancelled?: boolean; text?: string; error?: string };
};

type PurchaseBridgeResult =
  | { ok: true; text: string }
  | { ok: false; reason: 'insufficient' | 'owned' | 'invalid' | 'error'; error?: string };

export type AchievementChronicleRead =
  | { status: 'ok'; chronicle: AchievementChronicle; recovered: boolean }
  | { status: 'unavailable' }
  | { status: 'unreadable'; message: string };

export type AchievementChronicleWrite = { ok: true } | { ok: false; error: string };

type LocalStorageLike = Pick<Storage, 'getItem' | 'setItem'>;

const LOCAL_KEY = 'asterion.achievement-chronicle.v1';
const LOCAL_BACKUP_KEY = 'asterion.achievement-chronicle.v1.backup';

function desktopBridge(): AchievementChronicleBridge | null {
  return (globalThis as { asterionDesktop?: { achievements?: AchievementChronicleBridge } }).asterionDesktop?.achievements ?? null;
}

function localStorageForWindow(): LocalStorageLike | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null;
  }
}

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function parseFiles(text: string | null, backup: string | null): AchievementChronicleRead {
  if (text === null && backup === null) return { status: 'ok', chronicle: createAchievementChronicle(), recovered: false };
  const primary = text === null ? null : parseAchievementChronicle(text);
  if (primary?.ok) return { status: 'ok', chronicle: primary.chronicle, recovered: false };
  if (primary && !primary.ok && primary.reason === 'newer') {
    return { status: 'unreadable', message: 'Летопись достижений записана более новой версией игры.' };
  }
  const previous = backup === null ? null : parseAchievementChronicle(backup);
  if (previous?.ok) return { status: 'ok', chronicle: previous.chronicle, recovered: true };
  return { status: 'unreadable', message: 'Файл летописи достижений повреждён.' };
}

/** Reads the desktop file or, for browser development, the browser profile storage. */
export function readAchievementChronicle(
  bridge: AchievementChronicleBridge | null = desktopBridge(),
  storage: LocalStorageLike | null = localStorageForWindow(),
): AchievementChronicleRead {
  if (bridge) {
    try {
      const files = bridge.read();
      return parseFiles(files.text, files.backup);
    } catch (error) {
      return { status: 'unreadable', message: errorText(error) };
    }
  }
  if (!storage) return { status: 'unavailable' };
  try {
    return parseFiles(storage.getItem(LOCAL_KEY), storage.getItem(LOCAL_BACKUP_KEY));
  } catch (error) {
    return { status: 'unreadable', message: errorText(error) };
  }
}

function mergeWithStored(
  currentText: string | null,
  incoming: AchievementChronicle,
): AchievementChronicle {
  if (currentText === null) return incoming;
  const current = parseAchievementChronicle(currentText);
  if (!current.ok) return incoming;
  return mergeAchievementChronicles(current.chronicle, incoming);
}

export { mergeAchievementChronicles };

/** Writes only a previously reconciled chronicle; callers decide when an award merits a write. */
export function writeAchievementChronicle(
  chronicle: AchievementChronicle,
  bridge: AchievementChronicleBridge | null = desktopBridge(),
  storage: LocalStorageLike | null = localStorageForWindow(),
): AchievementChronicleWrite {
  const text = JSON.stringify(chronicle);
  if (bridge) {
    try {
      bridge.write(text);
      return { ok: true };
    } catch (error) {
      return { ok: false, error: errorText(error) };
    }
  }
  if (!storage) return { ok: false, error: 'Хранилище летописи достижений недоступно.' };
  try {
    const previous = storage.getItem(LOCAL_KEY);
    const merged = JSON.stringify(mergeWithStored(previous, chronicle));
    if (previous !== null && parseAchievementChronicle(previous).ok) storage.setItem(LOCAL_BACKUP_KEY, previous);
    storage.setItem(LOCAL_KEY, merged);
    return { ok: true };
  } catch (error) {
    return { ok: false, error: errorText(error) };
  }
}

export type AchievementPurchaseOutcome =
  | { ok: true; chronicle: AchievementChronicle }
  | { ok: false; reason: 'insufficient' | 'owned' | 'invalid' | 'error' | 'isolated'; error?: string };

/**
 * The one purchase path. On desktop the check and the write happen inside one
 * locked file write, so two game windows cannot spend the same points twice.
 * In test mode nothing is written: the purchase is computed in memory only.
 */
export function purchaseAchievementLookStored(
  current: AchievementChronicle,
  earnedTotal: number,
  request: AchievementPurchaseRequest,
  options: { mode?: 'production' | 'test'; bridge?: AchievementChronicleBridge | null; storage?: LocalStorageLike | null } = {},
): AchievementPurchaseOutcome {
  if (options.mode === 'test') {
    return purchaseAchievementLook(current, earnedTotal, request);
  }
  const bridge = options.bridge === undefined ? desktopBridge() : options.bridge;
  if (bridge?.purchase) {
    try {
      const result = bridge.purchase(request, earnedTotal);
      if (!result.ok) return result;
      const parsed = parseAchievementChronicle(result.text);
      return parsed.ok ? { ok: true, chronicle: parsed.chronicle } : { ok: false, reason: 'error', error: 'invalid' };
    } catch (error) {
      return { ok: false, reason: 'error', error: errorText(error) };
    }
  }
  const storage = options.storage === undefined ? localStorageForWindow() : options.storage;
  const latest = storage ? readAchievementChronicle(bridge, storage) : null;
  const base = latest?.status === 'ok' ? mergeAchievementChronicles(latest.chronicle, current) : current;
  const result = purchaseAchievementLook(base, earnedTotal, request);
  if (!result.ok) return result;
  const written = writeAchievementChronicle(result.chronicle, bridge, storage);
  return written.ok ? { ok: true, chronicle: result.chronicle } : { ok: false, reason: 'error', error: written.error };
}

/** Text of the file to hand to the player; the desktop dialog path is `bridge.exportFile`. */
export function exportAchievementChronicleText(chronicle: AchievementChronicle): string {
  return exportAchievementChronicle(chronicle);
}

/** Folds a picked export file into the chronicle and writes the result. */
export function importAchievementChronicleText(
  text: string,
  current: AchievementChronicle,
  bridge: AchievementChronicleBridge | null = desktopBridge(),
  storage: LocalStorageLike | null = localStorageForWindow(),
): { ok: true; chronicle: AchievementChronicle } | { ok: false; error: string } {
  const merged = importAchievementChronicle(text, current);
  if (!merged.ok) return { ok: false, error: merged.reason };
  const written = writeAchievementChronicle(merged.chronicle, bridge, storage);
  return written.ok ? { ok: true, chronicle: merged.chronicle } : { ok: false, error: written.error };
}
