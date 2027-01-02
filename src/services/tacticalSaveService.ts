import type { FactionId } from '../data/factions';
import type { TacticalMapSize, TacticalState, TacticalVictoryMode } from '../engine/tactical/tacticalTypes';
import { generateIsometricMap, TILE_TO_CODE } from '../engine/tactical/mapGenerator';

const STORAGE_KEY = 'fv_tactical_saves_v1';
const SAVE_FORMAT = 'fuyukiverse-tactical-save-v1';
export const MAX_TACTICAL_SLOTS = 5;

export interface TacticalSaveSlotMeta {
  id: string; // 'quick' | 'slot_1' .. 'slot_5'
  name: string;
  savedAt: string;
  playerFaction: FactionId;
  enemyFaction: FactionId;
  victoryMode: TacticalVictoryMode;
  elapsedSec: number;
  provinceNameEn: string;
  provinceNameTh: string;
  isQuickSave: boolean;
}

export interface TacticalSaveSlot extends TacticalSaveSlotMeta {
  state: TacticalState;
}

export interface TacticalSaveResult {
  ok: boolean;
  meta: TacticalSaveSlotMeta | null;
  error?: string;
  quotaExceeded?: boolean;
}

type StrippedStateFields =
  | 'fog'
  | 'tileCodes'
  | 'visibleTileIndices'
  | 'visibleTileCount'
  | 'walkabilityCache'
  | 'navalWalkabilityCache'
  | 'macroWalkability'
  | 'macroNavalWalkability'
  | 'macroWidth'
  | 'macroHeight'
  | 'walkabilityDirty';

type SerializedStateBody = Omit<TacticalState, StrippedStateFields | 'tiles'> & {
  tiles?: TacticalState['tiles'];
};

interface SerializedTacticalEnvelope {
  format: string;
  id: string;
  name: string;
  savedAt: string;
  playerFaction: FactionId;
  enemyFaction: FactionId;
  victoryMode: TacticalVictoryMode;
  elapsedSec: number;
  provinceNameEn: string;
  provinceNameTh: string;
  isQuickSave: boolean;
  proceduralTerrain?: boolean;
  fogRle: string;
  stateBody: SerializedStateBody;
}

function encodeFogRle(fog: Uint8Array): string {
  if (fog.length === 0) return '';
  const parts: string[] = [];
  let cur = fog[0];
  let run = 1;
  for (let i = 1; i < fog.length; i++) {
    const v = fog[i];
    if (v === cur) {
      run++;
    } else {
      parts.push(`${cur}:${run}`);
      cur = v;
      run = 1;
    }
  }
  parts.push(`${cur}:${run}`);
  return parts.join(',');
}

function decodeFogRle(rle: unknown, expectedLength: number): Uint8Array | null {
  if (typeof rle !== 'string' || expectedLength <= 0) return null;
  const out = new Uint8Array(expectedLength);
  if (rle.length === 0) return null;
  const tokens = rle.split(',');
  let offset = 0;
  for (const tok of tokens) {
    const sep = tok.indexOf(':');
    if (sep <= 0) return null;
    const val = Number(tok.slice(0, sep));
    const count = Number(tok.slice(sep + 1));
    if (
      !Number.isInteger(val) ||
      val < 0 ||
      val > 2 ||
      !Number.isInteger(count) ||
      count <= 0 ||
      offset + count > expectedLength
    ) {
      return null;
    }
    out.fill(val, offset, offset + count);
    offset += count;
  }
  return offset === expectedLength ? out : null;
}

function isQuotaError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as { name?: string; code?: number; message?: string };
  return (
    e.name === 'QuotaExceededError' ||
    e.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
    e.code === 22 ||
    e.code === 1014 ||
    (typeof e.message === 'string' && /quota/i.test(e.message))
  );
}

function validateAndHydrateEnvelope(raw: unknown): TacticalSaveSlot | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const env = raw as Partial<SerializedTacticalEnvelope>;
  if (env.format !== SAVE_FORMAT) return null;
  if (typeof env.id !== 'string' || typeof env.name !== 'string' || typeof env.savedAt !== 'string') {
    return null;
  }
  const body = env.stateBody;
  if (!body || typeof body !== 'object' || Array.isArray(body)) return null;
  if (
    typeof body.width !== 'number' ||
    typeof body.height !== 'number' ||
    body.width <= 0 ||
    body.height <= 0
  ) {
    return null;
  }
  if (!env.proceduralTerrain && (!Array.isArray(body.tiles) || body.tiles.length !== body.width * body.height)) {
    return null;
  }
  if (!Array.isArray(body.units) || !Array.isArray(body.buildings) || !Array.isArray(body.resourceSectors)) {
    return null;
  }
  if (!body.config || typeof body.config.playerFaction !== 'string' || typeof body.config.enemyFaction !== 'string') {
    return null;
  }

  const fog = decodeFogRle(env.fogRle, body.width * body.height);
  if (!fog) return null;

  // Deep-clone body so mutations during live gameplay never corrupt cached copies
  const clonedBody = JSON.parse(JSON.stringify(body)) as SerializedStateBody;

  let tiles: TacticalState['tiles'];
  let tileCodes: Uint8Array;
  if (env.proceduralTerrain || !Array.isArray(clonedBody.tiles)) {
    const mapSize = (
      clonedBody.width === 128 ||
      clonedBody.width === 256 ||
      clonedBody.width === 384 ||
      clonedBody.width === 512
        ? clonedBody.width
        : 40
    ) as TacticalMapSize;
    const slotCount = clonedBody.slots?.length ?? clonedBody.config.slots?.length ?? 2;
    const regen = generateIsometricMap(
      clonedBody.config.biome,
      clonedBody.config.mapSeed ?? clonedBody.config.seed,
      clonedBody.config.mapPreset ?? 'standard',
      mapSize,
      slotCount
    );
    tiles = regen.tiles;
    tileCodes = regen.tileCodes;
    // Apply saved bridge destruction/intact states directly onto regenerated terrain
    // and re-attach deterministic bridge tiles/bankTiles stripped for compact storage
    if (Array.isArray(clonedBody.bridges)) {
      const regenById = new Map(regen.bridges.map((rb) => [rb.id, rb]));
      for (const br of clonedBody.bridges) {
        const ref = regenById.get(br.id);
        if (ref) {
          if (!Array.isArray(br.tiles) || br.tiles.length === 0) br.tiles = ref.tiles;
          if (!Array.isArray(br.bankTiles) || br.bankTiles.length === 0) br.bankTiles = ref.bankTiles;
        }
        const nextKind = br.state === 'destroyed' || br.state === 'repairing' ? 'water' : 'bridge';
        const code = TILE_TO_CODE[nextKind];
        for (const pt of br.tiles ?? []) {
          const idx = pt.y * clonedBody.width + pt.x;
          if (idx >= 0 && idx < tiles.length) {
            tiles[idx] = nextKind;
            tileCodes[idx] = code;
          }
        }
      }
    }
  } else {
    tiles = clonedBody.tiles;
    tileCodes = new Uint8Array(tiles.length);
    for (let i = 0; i < tiles.length; i++) {
      tileCodes[i] = TILE_TO_CODE[tiles[i]] ?? 0;
    }
  }

  const hydrated: TacticalState = {
    ...clonedBody,
    tiles,
    tileCodes,
    fog,
    gameSpeed: clonedBody.gameSpeed ?? 1,
    formation: clonedBody.formation ?? 'line',
    playerUpgrades: Array.isArray(clonedBody.playerUpgrades) ? clonedBody.playerUpgrades : [],
    enemyUpgrades: Array.isArray(clonedBody.enemyUpgrades) ? clonedBody.enemyUpgrades : [],
    playerActiveUpgrade: clonedBody.playerActiveUpgrade ?? null,
    enemyActiveUpgrade: clonedBody.enemyActiveUpgrade ?? null,
    enemyAbilityCooldown: typeof clonedBody.enemyAbilityCooldown === 'number' ? clonedBody.enemyAbilityCooldown : 15,
    enemyBlitzTimer: typeof clonedBody.enemyBlitzTimer === 'number' ? clonedBody.enemyBlitzTimer : 0,
    enemyMemory: clonedBody.enemyMemory ?? {
      lastSeenPlayerPos: null,
      observedPlayerKinds: {
        infantry: 0,
        anti_tank: 0,
        mechanized: 0,
        medium_tank: 0,
        artillery: 0,
        air_recon: 0,
        gunboat: 0,
        monitor: 0,
        fighter: 0,
        dive_bomber: 0,
      },
      underAttackPos: null,
      underAttackTimer: 0,
      scoutCursor: 0,
      nextThinkSec: clonedBody.elapsedSec + 1.5,
    },
    buildPlacementKind: null,
    abilityTargeting: false,
    atomicTargeting: false,
    walkabilityDirty: true,
    terrainVersion: (clonedBody.terrainVersion ?? 0) + 1,
  };

  return {
    id: env.id,
    name: env.name,
    savedAt: env.savedAt,
    playerFaction: env.playerFaction ?? hydrated.config.playerFaction,
    enemyFaction: env.enemyFaction ?? hydrated.config.enemyFaction,
    victoryMode: env.victoryMode ?? hydrated.victoryMode,
    elapsedSec: typeof env.elapsedSec === 'number' ? env.elapsedSec : hydrated.elapsedSec,
    provinceNameEn: env.provinceNameEn ?? hydrated.config.provinceNameEn,
    provinceNameTh: env.provinceNameTh ?? hydrated.config.provinceNameTh,
    isQuickSave: Boolean(env.isQuickSave || env.id === 'quick'),
    state: hydrated,
  };
}

function readRawEnvelopes(): SerializedTacticalEnvelope[] {
  if (typeof window === 'undefined' || !window.localStorage) return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is SerializedTacticalEnvelope =>
      Boolean(item && typeof item === 'object' && item.format === SAVE_FORMAT && typeof item.id === 'string')
    );
  } catch {
    return [];
  }
}

function writeRawEnvelopes(envelopes: SerializedTacticalEnvelope[]): { ok: boolean; quotaExceeded?: boolean; error?: string } {
  if (typeof window === 'undefined' || !window.localStorage) {
    return { ok: false, error: 'Storage unavailable' };
  }
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(envelopes));
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      quotaExceeded: isQuotaError(err),
      error: isQuotaError(err) ? 'Browser storage quota exceeded. Delete an older tactical save.' : 'Failed to write tactical save.',
    };
  }
}

export function serializeTacticalStateToEnvelope(
  state: TacticalState,
  slotId: string,
  name: string,
  isQuickSave = false
): SerializedTacticalEnvelope {
  const {
    fog,
    tileCodes: _tc,
    visibleTileIndices: _vti,
    visibleTileCount: _vtc,
    walkabilityCache: _wc,
    navalWalkabilityCache: _nwc,
    macroWalkability: _mw,
    macroNavalWalkability: _mnw,
    macroWidth: _mW,
    macroHeight: _mH,
    walkabilityDirty: _wd,
    tiles,
    ...rest
  } = state;
  const proceduralTerrain = state.width > 40 || state.height > 40;
  const bodySrc = proceduralTerrain
    ? {
        ...rest,
        bridges: rest.bridges?.map((br) => ({
          ...br,
          tiles: [],
          bankTiles: [],
        })),
      }
    : { ...rest, tiles };
  const cleanBody = JSON.parse(JSON.stringify(bodySrc)) as SerializedStateBody;
  cleanBody.buildPlacementKind = null;
  cleanBody.abilityTargeting = false;
  cleanBody.atomicTargeting = false;

  return {
    format: SAVE_FORMAT,
    id: slotId,
    name,
    savedAt: new Date().toISOString(),
    playerFaction: state.config.playerFaction,
    enemyFaction: state.config.enemyFaction,
    victoryMode: state.victoryMode,
    elapsedSec: Math.round(state.elapsedSec),
    provinceNameEn: state.config.provinceNameEn,
    provinceNameTh: state.config.provinceNameTh,
    isQuickSave,
    proceduralTerrain,
    fogRle: encodeFogRle(fog),
    stateBody: cleanBody,
  };
}

export function listTacticalSaves(): TacticalSaveSlotMeta[] {
  const raw = readRawEnvelopes();
  const metas: TacticalSaveSlotMeta[] = [];
  for (const env of raw) {
    if (!env.stateBody || typeof env.fogRle !== 'string') continue;
    metas.push({
      id: env.id,
      name: env.name,
      savedAt: env.savedAt,
      playerFaction: env.playerFaction,
      enemyFaction: env.enemyFaction,
      victoryMode: env.victoryMode,
      elapsedSec: env.elapsedSec,
      provinceNameEn: env.provinceNameEn,
      provinceNameTh: env.provinceNameTh,
      isQuickSave: Boolean(env.isQuickSave || env.id === 'quick'),
    });
  }
  return metas.sort((a, b) => {
    if (a.isQuickSave !== b.isQuickSave) return a.isQuickSave ? -1 : 1;
    return b.savedAt.localeCompare(a.savedAt);
  });
}

export function saveTacticalBattle(
  state: TacticalState,
  slotId: string,
  customName?: string
): TacticalSaveResult {
  const isQuick = slotId === 'quick';
  const mins = Math.floor(state.elapsedSec / 60);
  const secs = Math.floor(state.elapsedSec % 60)
    .toString()
    .padStart(2, '0');
  const defaultName = isQuick
    ? `QUICK SAVE · ${state.config.playerFaction} vs ${state.config.enemyFaction} (${mins}:${secs})`
    : `${state.config.playerFaction} vs ${state.config.enemyFaction} · ${mins}:${secs}`;
  const env = serializeTacticalStateToEnvelope(state, slotId, customName?.trim() || defaultName, isQuick);

  const existing = readRawEnvelopes().filter((e) => e.id !== slotId);
  const quickEnvs = existing.filter((e) => e.id === 'quick');
  const namedEnvs = existing
    .filter((e) => e.id !== 'quick')
    .sort((a, b) => b.savedAt.localeCompare(a.savedAt));

  const nextEnvelopes = isQuick
    ? [env, ...namedEnvs.slice(0, MAX_TACTICAL_SLOTS)]
    : [...quickEnvs, env, ...namedEnvs].slice(0, MAX_TACTICAL_SLOTS + quickEnvs.length);

  const res = writeRawEnvelopes(nextEnvelopes);
  if (!res.ok) {
    return { ok: false, meta: null, error: res.error, quotaExceeded: res.quotaExceeded };
  }

  return {
    ok: true,
    meta: {
      id: env.id,
      name: env.name,
      savedAt: env.savedAt,
      playerFaction: env.playerFaction,
      enemyFaction: env.enemyFaction,
      victoryMode: env.victoryMode,
      elapsedSec: env.elapsedSec,
      provinceNameEn: env.provinceNameEn,
      provinceNameTh: env.provinceNameTh,
      isQuickSave: env.isQuickSave,
    },
  };
}

export function quickSaveTacticalBattle(state: TacticalState): TacticalSaveResult {
  return saveTacticalBattle(state, 'quick');
}

export function loadTacticalBattle(slotId: string): TacticalSaveSlot | null {
  const raw = readRawEnvelopes();
  const match = raw.find((e) => e.id === slotId);
  if (!match) return null;
  return validateAndHydrateEnvelope(match);
}

export function quickLoadTacticalBattle(): TacticalSaveSlot | null {
  return loadTacticalBattle('quick');
}

export function deleteTacticalSave(slotId: string): boolean {
  const existing = readRawEnvelopes();
  const next = existing.filter((e) => e.id !== slotId);
  if (next.length === existing.length) return false;
  return writeRawEnvelopes(next).ok;
}

export function parseTacticalSaveJson(jsonText: string): TacticalSaveSlot | null {
  try {
    const parsed = JSON.parse(jsonText);
    return validateAndHydrateEnvelope(parsed);
  } catch {
    return null;
  }
}
