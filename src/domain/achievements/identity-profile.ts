import type { EarnedAchievementRecord } from './development.ts';

/**
 * Where the identity data lives (concept §10):
 *  - the PC chronicle file keeps what is permanent: awards, purchases, counters
 *    "for all rounds" and round results;
 *  - the campaign save keeps what is equipped in this round (titles, crest,
 *    portrait, profile back/frame, showcase, commander and flagship looks) and
 *    what this round earned but the chronicle has not received yet
 *    (`roundAchievements`, `achievementCounters`). The server writes only these
 *    two; the game carries them into the chronicle on load.
 * Every field is optional: no field means the default.
 * Nothing here assumes the owner is the player: an NPC profile can carry the same
 * look fields, and the chronicle's `npcCarry` holds bot achievements between rounds.
 */
export type PersonalCrestChoice = Readonly<{ frame: string; mark: string; color: string }>;

export type IdentityProfileFields = Readonly<{
  /** Equipped looks by kind (for example `planet`), value is a look id. */
  equippedLooks?: Readonly<Record<string, string>>;
  /** Achievement id shown as the player's title. */
  title?: string;
  personalCrest?: PersonalCrestChoice;
  portrait?: string;
  profileBack?: string;
  profileFrame?: string;
  /** Achievement ids pinned to the profile, in display order. */
  showcase?: readonly string[];
  /** Commander id to look id. */
  commanderLooks?: Readonly<Record<string, string>>;
  /** Flagship ship id to look id. */
  flagshipLooks?: Readonly<Record<string, string>>;
  /** This round's counters, not yet carried into the chronicle (merged by max). */
  achievementCounters?: Readonly<Record<string, number>>;
  /** This round's awards, not yet carried into the chronicle. */
  roundAchievements?: readonly EarnedAchievementRecord[];
}>;

export const IDENTITY_PROFILE_KEYS = [
  'equippedLooks', 'title', 'personalCrest', 'portrait', 'profileBack', 'profileFrame',
  'showcase', 'commanderLooks', 'flagshipLooks', 'achievementCounters', 'roundAchievements',
] as const satisfies readonly (keyof IdentityProfileFields)[];

export const SHOWCASE_LIMIT = 6;

function record(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value) ? value as Record<string, unknown> : null;
}

function text(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= 120 ? value : undefined;
}

function textMap(value: unknown): Record<string, string> | undefined {
  const source = record(value);
  if (!source) return undefined;
  const result: Record<string, string> = {};
  for (const [key, entry] of Object.entries(source)) {
    const look = text(entry);
    if (look && key.length > 0 && key.length <= 120) result[key] = look;
  }
  return Object.keys(result).length > 0 ? result : undefined;
}

/** Reads the optional identity fields from any stored save; anything invalid falls back to "no field". */
export function migrateIdentityProfile(source: unknown): IdentityProfileFields {
  const save = record(source);
  if (!save) return {};
  const result: { -readonly [K in keyof IdentityProfileFields]: IdentityProfileFields[K] } = {};
  const equippedLooks = textMap(save.equippedLooks);
  if (equippedLooks) result.equippedLooks = equippedLooks;
  const title = text(save.title);
  if (title) result.title = title;
  const crest = record(save.personalCrest);
  const frame = text(crest?.frame);
  const mark = text(crest?.mark);
  const color = text(crest?.color);
  if (frame && mark && color) result.personalCrest = { frame, mark, color };
  const portrait = text(save.portrait);
  if (portrait) result.portrait = portrait;
  const profileBack = text(save.profileBack);
  if (profileBack) result.profileBack = profileBack;
  const profileFrame = text(save.profileFrame);
  if (profileFrame) result.profileFrame = profileFrame;
  if (Array.isArray(save.showcase)) {
    const ids = [...new Set(save.showcase.map(text).filter((id): id is string => Boolean(id)))].slice(0, SHOWCASE_LIMIT);
    if (ids.length > 0) result.showcase = ids;
  }
  const commanderLooks = textMap(save.commanderLooks);
  if (commanderLooks) result.commanderLooks = commanderLooks;
  const flagshipLooks = textMap(save.flagshipLooks);
  if (flagshipLooks) result.flagshipLooks = flagshipLooks;
  const counters = record(save.achievementCounters);
  if (counters) {
    const clean: Record<string, number> = {};
    for (const [key, count] of Object.entries(counters)) {
      if (Number.isSafeInteger(count) && Number(count) >= 0) clean[key] = Number(count);
    }
    if (Object.keys(clean).length > 0) result.achievementCounters = clean;
  }
  if (Array.isArray(save.roundAchievements)) {
    const byId = new Map<string, EarnedAchievementRecord>();
    for (const entry of save.roundAchievements) {
      const row = record(entry);
      const id = text(row?.id);
      if (!row || !id || !Number.isFinite(row.at) || byId.has(id)) continue;
      byId.set(id, {
        id,
        at: Number(row.at),
        ...(typeof row.campaignId === 'string' ? { campaignId: row.campaignId } : {}),
        ...(typeof row.roundId === 'string' ? { roundId: row.roundId } : {}),
      });
    }
    if (byId.size > 0) result.roundAchievements = [...byId.values()];
  }
  return result;
}
