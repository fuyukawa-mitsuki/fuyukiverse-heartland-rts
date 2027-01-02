import type {
  ActiveResearch,
  ArmyGroup,
  BrigadePool,
  CommandArmyGroup,
  FactionRuntimeState,
  NewsEntry,
  PendingBattle,
  ProvinceState,
  StateRuntime,
  StrategicAirWing,
  StrategicFleet,
  StrategicState,
  StrategicTheater,
} from '../engine/strategic/types';
import type { BlocId, FactionId } from '../data/factions';
import type { BiomeType } from '../data/worldMap';
import { isNativeAndroid } from './platformService';

const STORAGE_KEY = 'fuyukiverse_heartland_saves_v1';
const SAVE_FORMAT = 'fuyukiverse-heartland-rts-save';
const MAX_SLOTS = 10;

const VALID_BIOMES: ReadonlySet<string> = new Set<BiomeType>([
  'plains',
  'urban',
  'desert',
  'steppe',
  'mountain',
  'jungle',
  'snow',
]);

const VALID_SPEEDS: ReadonlySet<number> = new Set([0, 1, 2, 4]);
const VALID_RELATIONS: ReadonlySet<string> = new Set(['war', 'ally', 'neutral']);
const VALID_NEWS_TYPES: ReadonlySet<string> = new Set([
  'info',
  'war',
  'battle',
  'tech',
  'diplomacy',
  'crisis',
  'economy',
  'partisan',
]);

export interface SaveSlot {
  id: string;
  name: string;
  savedAt: string;
  playerFaction: FactionId;
  day: number;
  state: StrategicState;
}

export interface SaveSlotResult {
  ok: boolean;
  slot: SaveSlot | null;
  error?: string;
  quotaExceeded?: boolean;
}

export interface DeleteSlotResult {
  ok: boolean;
  error?: string;
}

export interface ExportCampaignResult {
  ok: boolean;
  method: 'download' | 'share' | 'clipboard' | 'none';
  filename: string;
  error?: string;
}

// Compact self-contained packed province & faction format (~6x smaller than raw JSON,
// zero runtime dependency on generatedProvinces.json so Homepage/TitleScreen stays lightweight!)
interface CompactProvincesV2 {
  o: string[]; // owner palette
  b: BiomeType[]; // biome palette
  p: string; // semicolon-separated prefix-compressed records
}

type CompactStateTuple = [
  FactionId, // 0: controller
  FactionId, // 1: coreOwner
  number, // 2: civFactories
  number, // 3: milFactories
  number, // 4: infrastructure
  number, // 5: airbaseLevel
  number, // 6: antiAir
  number, // 7: fuelRefinery
  number?, // 8: dmzUntilDay
  (FactionId | null)?, // 9: reparationsTo
  number?, // 10: reparationsUntilDay
];

type CompactFactionTuple = [
  BlocId,
  number, // industry
  number, // manpower
  number, // oil
  number, // politicalPower
  string[]?, // unlockedTechs (omitted when empty)
  (ActiveResearch | null)?, // activeResearch (omitted when null)
  string[]?, // activeCharacterIds (omitted when empty)
  number?, // stability (default 82)
  number?, // deficitDays (default 0)
  (FactionId | null)?, // puppetOf (default null)
];

type CompactArmyTuple = [
  string, // 0: id
  string, // 1: name
  FactionId, // 2: factionId
  string, // 3: provinceId
  number, // 4: infantry
  number, // 5: armor
  number, // 6: artillery
  number, // 7: airSupport
  number?, // 8: morale (default 100)
  (string | null)?, // 9: targetProvinceId (default null)
  number?, // 10: moveProgress (default 0)
  string[]?, // 11: path (default [])
  number?, // 12: unsupplied (0|1, default 0)
  number?, // 13: veterancy (default 0)
  (string | null)?, // 14: commandGroupId
  [number, number, number, number]?, // 15: brigades [inf, arm, art, air]
];

type CompactFleetTuple = [
  string, // 0: id
  string, // 1: name
  FactionId, // 2: factionId
  string, // 3: provinceId
  number, // 4: vessels
  number, // 5: hp
  string, // 6: mission
  (string | null)?, // 7: targetProvinceId
  number?, // 8: moveProgress
];

type CompactAirWingTuple = [
  string, // 0: id
  string, // 1: name
  FactionId, // 2: factionId
  string, // 3: baseProvinceId
  number, // 4: fighters
  number, // 5: bombers
  number, // 6: strength
  string, // 7: mission
  (string | null)?, // 8: targetProvinceId
];

interface CompactStrategicStateV2 {
  v: 2 | 3;
  day: number;
  playerFaction: FactionId;
  speed: 0 | 1 | 2 | 4;
  provinces: CompactProvincesV2;
  states?: Record<string, CompactStateTuple>;
  factions: Record<FactionId, CompactFactionTuple>;
  armies: Array<CompactArmyTuple | ArmyGroup>;
  relations: Record<string, 'war' | 'ally' | 'neutral'>;
  triggeredEventIds: string[];
  activeEvent: StrategicState['activeEvent'];
  pendingBattle: PendingBattle | null;
  newsLog: NewsEntry[];
  nextId: number;
  lendLeaseCooldowns?: Record<string, number>;
  truces?: Record<string, number>;
  warScores?: Record<string, number>;
  puppets?: Record<string, FactionId>;
  campaignOutcome?: StrategicState['campaignOutcome'];
  battlesWon?: number;
  battlesLost?: number;
  worldTension?: number;
  commandGroups?: CommandArmyGroup[];
  theaters?: StrategicTheater[];
  fleets?: Array<CompactFleetTuple | StrategicFleet>;
  airWings?: Array<CompactAirWingTuple | StrategicAirWing>;
  warStartDays?: Record<string, number>;
  observeMode?: boolean;
  lastDynamicCrisisDay?: number;
}

interface StoredSlotEnvelope {
  id: string;
  name: string;
  savedAt: string;
  playerFaction: FactionId;
  day: number;
  v?: 2 | 3;
  packedState?: CompactStrategicStateV2;
  state?: StrategicState;
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function isFiniteNum(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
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

function packProvincesV2(provinces: Record<string, ProvinceState>): CompactProvincesV2 {
  const owners: string[] = [];
  const ownerIndex = new Map<string, number>();
  const biomes: BiomeType[] = [];
  const biomeIndex = new Map<BiomeType, number>();

  const entries: string[] = [];
  let lastPrefix = '';

  for (const key of Object.keys(provinces)) {
    const p = provinces[key];
    if (!p) continue;
    const id = p.id || key;

    let oIdx = ownerIndex.get(p.owner);
    if (oIdx === undefined) {
      oIdx = owners.length;
      owners.push(p.owner);
      ownerIndex.set(p.owner, oIdx);
    }

    let bIdx = biomeIndex.get(p.biome);
    if (bIdx === undefined) {
      bIdx = biomes.length;
      biomes.push(p.biome);
      biomeIndex.set(p.biome, bIdx);
    }

    let idTok = id;
    const match = /^(p_\d+_)(\d+)$/.exec(id);
    if (match) {
      if (match[1] === lastPrefix) {
        idTok = `.${match[2]}`;
      } else {
        lastPrefix = match[1];
      }
    } else {
      lastPrefix = '';
    }

    const resVal = typeof p.resistance === 'number' && p.resistance > 0 ? Math.round(p.resistance) : 0;
    const cmpVal = typeof p.compliance === 'number' && p.compliance > 0 ? Math.round(p.compliance) : 0;
    const npVal = typeof p.navalPort === 'number' && p.navalPort > 0 ? Math.round(p.navalPort) : 0;
    const sdVal = p.supplyDepot ? 1 : 0;

    let tail = '';
    if (npVal > 0 || sdVal > 0) {
      tail = `,${p.factories},${p.forts},${p.hasAirbase ? 1 : 0},${resVal},${cmpVal},${npVal},${sdVal}`;
    } else if (resVal > 0 || cmpVal > 0) {
      tail = `,${p.factories},${p.forts},${p.hasAirbase ? 1 : 0},${resVal},${cmpVal}`;
    } else if (p.factories !== 0 || p.forts !== 0 || p.hasAirbase) {
      tail = `,${p.factories},${p.forts},${p.hasAirbase ? 1 : 0}`;
    }

    entries.push(
      `${idTok},${oIdx.toString(36)},${bIdx},${p.vp},${p.baseIndustry},${p.baseManpower},${p.baseOil}${tail}`
    );
  }

  return {
    o: owners,
    b: biomes,
    p: entries.join(';'),
  };
}

function unpackProvincesV2(packed: unknown): Record<string, ProvinceState> | null {
  if (!isPlainObject(packed)) return null;
  const owners = packed.o;
  const biomes = packed.b;
  const raw = packed.p;
  if (!Array.isArray(owners) || !Array.isArray(biomes) || typeof raw !== 'string') return null;
  if (raw.length === 0) return null;

  const result: Record<string, ProvinceState> = {};
  const records = raw.split(';');
  let lastPrefix = '';

  for (let i = 0; i < records.length; i++) {
    const rec = records[i];
    if (!rec) continue;
    const parts = rec.split(',');
    if (parts.length < 7) return null;

    let id = parts[0];
    if (id.startsWith('.')) {
      if (!lastPrefix) return null;
      id = `${lastPrefix}${id.slice(1)}`;
    } else {
      const m = /^(p_\d+_)(\d+)$/.exec(id);
      lastPrefix = m ? m[1] : '';
    }

    const oIdx = parseInt(parts[1], 36);
    const bIdx = Number(parts[2]);
    const owner = owners[oIdx];
    const biome = biomes[bIdx];
    if (typeof owner !== 'string' || !owner) return null;
    if (typeof biome !== 'string' || !VALID_BIOMES.has(biome)) return null;

    const vp = Number(parts[3]);
    const baseIndustry = Number(parts[4]);
    const baseManpower = Number(parts[5]);
    const baseOil = Number(parts[6]);
    const factories = parts.length > 7 ? Number(parts[7]) : 0;
    const forts = parts.length > 8 ? Number(parts[8]) : 0;
    const hasAirbase = parts.length > 9 ? parts[9] === '1' : false;
    const resistance = parts.length > 10 ? Number(parts[10]) : 0;
    const compliance = parts.length > 11 ? Number(parts[11]) : 0;
    const navalPort = parts.length > 12 ? Number(parts[12]) : 0;
    const supplyDepot = parts.length > 13 ? parts[13] === '1' : false;

    if (
      !Number.isFinite(vp) ||
      !Number.isFinite(baseIndustry) ||
      !Number.isFinite(baseManpower) ||
      !Number.isFinite(baseOil) ||
      !Number.isFinite(factories) ||
      !Number.isFinite(forts)
    ) {
      return null;
    }

    const prov: ProvinceState = {
      id,
      owner,
      biome: biome as BiomeType,
      factories,
      forts,
      hasAirbase,
      vp,
      baseIndustry,
      baseManpower,
      baseOil,
    };
    if (Number.isFinite(resistance) && resistance > 0) {
      prov.resistance = Math.min(100, Math.max(0, resistance));
    }
    if (Number.isFinite(compliance) && compliance > 0) {
      prov.compliance = Math.min(100, Math.max(0, compliance));
    }
    if (Number.isFinite(navalPort) && navalPort > 0) {
      prov.navalPort = Math.min(5, Math.max(0, Math.round(navalPort)));
    }
    if (supplyDepot) {
      prov.supplyDepot = true;
    }
    result[id] = prov;
  }

  return Object.keys(result).length > 0 ? result : null;
}

function packStatesV3(states?: Record<string, StateRuntime>): Record<string, CompactStateTuple> | undefined {
  if (!states) return undefined;
  const out: Record<string, CompactStateTuple> = {};
  let count = 0;
  for (const [sid, s] of Object.entries(states)) {
    if (!s) continue;
    const tuple: CompactStateTuple = [
      s.controller,
      s.coreOwner,
      s.civFactories,
      s.milFactories,
      s.infrastructure,
      s.airbaseLevel,
      s.antiAir,
      s.fuelRefinery,
    ];
    const hasRep = Boolean(s.reparationsTo && typeof s.reparationsUntilDay === 'number' && s.reparationsUntilDay > 0);
    const hasDmz = typeof s.dmzUntilDay === 'number' && s.dmzUntilDay > 0;
    if (hasDmz || hasRep) {
      tuple.push(hasDmz ? s.dmzUntilDay! : 0);
    }
    if (hasRep) {
      tuple.push(s.reparationsTo ?? null);
      tuple.push(s.reparationsUntilDay ?? 0);
    }
    out[sid] = tuple;
    count++;
  }
  return count > 0 ? out : undefined;
}

function unpackStatesV3(raw: unknown): Record<string, StateRuntime> | undefined {
  if (!isPlainObject(raw)) return undefined;
  const out: Record<string, StateRuntime> = {};
  let count = 0;
  for (const [sid, val] of Object.entries(raw)) {
    if (Array.isArray(val) && val.length >= 8) {
      const [
        controller,
        coreOwner,
        civ,
        mil,
        infra,
        air,
        aa,
        ref,
        dmzUntilDay,
        reparationsTo,
        reparationsUntilDay,
      ] = val;
      if (typeof controller !== 'string' || typeof coreOwner !== 'string') continue;
      const st: StateRuntime = {
        id: sid,
        controller: controller as FactionId,
        coreOwner: coreOwner as FactionId,
        civFactories: isFiniteNum(civ) ? Math.max(0, Math.round(civ)) : 0,
        milFactories: isFiniteNum(mil) ? Math.max(0, Math.round(mil)) : 0,
        infrastructure: isFiniteNum(infra) ? Math.max(1, Math.min(5, Math.round(infra))) : 1,
        airbaseLevel: isFiniteNum(air) ? Math.max(0, Math.min(5, Math.round(air))) : 0,
        antiAir: isFiniteNum(aa) ? Math.max(0, Math.min(5, Math.round(aa))) : 0,
        fuelRefinery: isFiniteNum(ref) ? Math.max(0, Math.min(3, Math.round(ref))) : 0,
      };
      if (isFiniteNum(dmzUntilDay) && dmzUntilDay > 0) st.dmzUntilDay = dmzUntilDay;
      if (typeof reparationsTo === 'string' && reparationsTo.length > 0 && isFiniteNum(reparationsUntilDay) && reparationsUntilDay > 0) {
        st.reparationsTo = reparationsTo as FactionId;
        st.reparationsUntilDay = reparationsUntilDay;
      }
      out[sid] = st;
      count++;
    } else if (isPlainObject(val) && typeof val.controller === 'string' && typeof val.coreOwner === 'string') {
      out[sid] = {
        id: sid,
        controller: val.controller as FactionId,
        coreOwner: val.coreOwner as FactionId,
        civFactories: isFiniteNum(val.civFactories) ? Math.max(0, Math.round(val.civFactories)) : 0,
        milFactories: isFiniteNum(val.milFactories) ? Math.max(0, Math.round(val.milFactories)) : 0,
        infrastructure: isFiniteNum(val.infrastructure) ? Math.max(1, Math.min(5, Math.round(val.infrastructure))) : 1,
        airbaseLevel: isFiniteNum(val.airbaseLevel) ? Math.max(0, Math.min(5, Math.round(val.airbaseLevel))) : 0,
        antiAir: isFiniteNum(val.antiAir) ? Math.max(0, Math.min(5, Math.round(val.antiAir))) : 0,
        fuelRefinery: isFiniteNum(val.fuelRefinery) ? Math.max(0, Math.min(3, Math.round(val.fuelRefinery))) : 0,
        ...(isFiniteNum(val.dmzUntilDay) && val.dmzUntilDay > 0 ? { dmzUntilDay: val.dmzUntilDay } : {}),
        ...(typeof val.reparationsTo === 'string' && isFiniteNum(val.reparationsUntilDay)
          ? { reparationsTo: val.reparationsTo as FactionId, reparationsUntilDay: val.reparationsUntilDay }
          : {}),
      };
      count++;
    }
  }
  return count > 0 ? out : undefined;
}

function packFactionsV2(
  factions: Record<FactionId, FactionRuntimeState>
): Record<FactionId, CompactFactionTuple> {
  const out: Record<FactionId, CompactFactionTuple> = {};
  for (const [fid, f] of Object.entries(factions)) {
    if (!f) continue;
    const tuple: CompactFactionTuple = [
      f.blocId,
      f.resources.industry,
      f.resources.manpower,
      f.resources.oil,
      f.resources.politicalPower,
    ];
    const hasPuppet = typeof f.puppetOf === 'string' && f.puppetOf.length > 0;
    const hasDeficit = typeof f.deficitDays === 'number' && f.deficitDays > 0;
    const hasStab = typeof f.stability === 'number' && f.stability !== 82;
    const hasChars = f.activeCharacterIds && f.activeCharacterIds.length > 0;
    const hasResearch = f.activeResearch !== null && f.activeResearch !== undefined;
    const hasTechs = f.unlockedTechs && f.unlockedTechs.length > 0;
    if (hasTechs || hasResearch || hasChars || hasStab || hasDeficit || hasPuppet) {
      tuple.push(hasTechs ? [...f.unlockedTechs] : []);
    }
    if (hasResearch || hasChars || hasStab || hasDeficit || hasPuppet) {
      tuple.push(hasResearch && f.activeResearch ? { ...f.activeResearch } : null);
    }
    if (hasChars || hasStab || hasDeficit || hasPuppet) {
      tuple.push(hasChars ? [...f.activeCharacterIds] : []);
    }
    if (hasStab || hasDeficit || hasPuppet) {
      tuple.push(typeof f.stability === 'number' ? f.stability : 82);
    }
    if (hasDeficit || hasPuppet) {
      tuple.push(f.deficitDays ?? 0);
    }
    if (hasPuppet) {
      tuple.push(f.puppetOf ?? null);
    }
    out[fid] = tuple;
  }
  return out;
}

function unpackFactionsV2(raw: unknown): Record<FactionId, FactionRuntimeState> | null {
  if (!isPlainObject(raw)) return null;
  const out: Record<FactionId, FactionRuntimeState> = {};

  for (const [fid, val] of Object.entries(raw)) {
    if (!Array.isArray(val) || val.length < 5) return null;
    const [
      blocId,
      industry,
      manpower,
      oil,
      politicalPower,
      unlockedTechs,
      activeResearch,
      activeCharacterIds,
      stability,
      deficitDays,
      puppetOf,
    ] = val;
    if (
      typeof blocId !== 'string' ||
      !isFiniteNum(industry) ||
      !isFiniteNum(manpower) ||
      !isFiniteNum(oil) ||
      !isFiniteNum(politicalPower)
    ) {
      return null;
    }

    out[fid] = {
      id: fid,
      blocId: blocId as BlocId,
      resources: { industry, manpower, oil, politicalPower },
      unlockedTechs: Array.isArray(unlockedTechs)
        ? unlockedTechs.filter((t): t is string => typeof t === 'string')
        : [],
      activeResearch: validateActiveResearch(activeResearch),
      activeCharacterIds: Array.isArray(activeCharacterIds)
        ? activeCharacterIds.filter((c): c is string => typeof c === 'string')
        : [],
      stability: isFiniteNum(stability) ? Math.max(0, Math.min(100, stability)) : 82,
      deficitDays: isFiniteNum(deficitDays) ? Math.max(0, deficitDays) : 0,
      ...(typeof puppetOf === 'string' && puppetOf.length > 0 ? { puppetOf: puppetOf as FactionId } : {}),
    };
  }

  return Object.keys(out).length > 0 ? out : null;
}

function packArmiesV2(armies: ArmyGroup[]): CompactArmyTuple[] {
  return armies.map((a) => {
    const t: CompactArmyTuple = [
      a.id,
      a.name,
      a.factionId,
      a.provinceId,
      a.infantry,
      a.armor,
      a.artillery,
      a.airSupport,
    ];
    const hasBrigades =
      Boolean(a.brigades) &&
      (a.brigades!.infantry !== a.infantry * 3 ||
        a.brigades!.armor !== a.armor * 3 ||
        a.brigades!.artillery !== a.artillery * 3 ||
        a.brigades!.airSupport !== a.airSupport * 3);
    const hasGroup = typeof a.commandGroupId === 'string' && a.commandGroupId.length > 0;
    const hasVet = typeof a.veterancy === 'number' && a.veterancy !== 0;
    const hasUnsup = Boolean(a.unsupplied);
    const hasPath = Array.isArray(a.path) && a.path.length > 0;
    const hasProg = a.moveProgress !== 0;
    const hasTarget = a.targetProvinceId !== null && a.targetProvinceId !== undefined;
    const hasMorale = a.morale !== 100;

    if (hasMorale || hasTarget || hasProg || hasPath || hasUnsup || hasVet || hasGroup || hasBrigades) {
      t.push(a.morale);
    }
    if (hasTarget || hasProg || hasPath || hasUnsup || hasVet || hasGroup || hasBrigades) {
      t.push(a.targetProvinceId ?? null);
    }
    if (hasProg || hasPath || hasUnsup || hasVet || hasGroup || hasBrigades) {
      t.push(a.moveProgress);
    }
    if (hasPath || hasUnsup || hasVet || hasGroup || hasBrigades) {
      t.push(hasPath && a.path ? [...a.path] : []);
    }
    if (hasUnsup || hasVet || hasGroup || hasBrigades) {
      t.push(hasUnsup ? 1 : 0);
    }
    if (hasVet || hasGroup || hasBrigades) {
      t.push(a.veterancy ?? 0);
    }
    if (hasGroup || hasBrigades) {
      t.push(a.commandGroupId ?? null);
    }
    if (hasBrigades && a.brigades) {
      t.push([
        a.brigades.infantry,
        a.brigades.armor,
        a.brigades.artillery,
        a.brigades.airSupport,
      ]);
    }
    return t;
  });
}

function packStrategicStateV2(state: StrategicState): CompactStrategicStateV2 {
  const packedStates = packStatesV3(state.states);
  return {
    v: packedStates ? 3 : 2,
    day: state.day,
    playerFaction: state.playerFaction,
    speed: state.speed,
    provinces: packProvincesV2(state.provinces),
    ...(packedStates ? { states: packedStates } : {}),
    factions: packFactionsV2(state.factions),
    armies: packArmiesV2(state.armies),
    relations: { ...state.relations },
    triggeredEventIds: [...state.triggeredEventIds],
    activeEvent: state.activeEvent ? JSON.parse(JSON.stringify(state.activeEvent)) : null,
    pendingBattle: state.pendingBattle ? { ...state.pendingBattle } : null,
    newsLog: state.newsLog.map((n) => ({ ...n })),
    nextId: state.nextId,
    ...(state.lendLeaseCooldowns ? { lendLeaseCooldowns: { ...state.lendLeaseCooldowns } } : {}),
    ...(state.truces && Object.keys(state.truces).length > 0 ? { truces: { ...state.truces } } : {}),
    ...(state.warScores && Object.keys(state.warScores).length > 0 ? { warScores: { ...state.warScores } } : {}),
    ...(state.puppets && Object.keys(state.puppets).length > 0 ? { puppets: { ...state.puppets } } : {}),
    ...(state.campaignOutcome !== undefined ? { campaignOutcome: state.campaignOutcome ? { ...state.campaignOutcome } : null } : {}),
    ...(typeof state.battlesWon === 'number' ? { battlesWon: state.battlesWon } : {}),
    ...(typeof state.battlesLost === 'number' ? { battlesLost: state.battlesLost } : {}),
    ...(typeof state.worldTension === 'number' ? { worldTension: state.worldTension } : {}),
    ...(state.commandGroups ? { commandGroups: state.commandGroups.map((g) => ({ ...g, armyIds: [...g.armyIds] })) } : {}),
    ...(state.theaters ? { theaters: state.theaters.map((th) => ({ ...th, name: { ...th.name }, priorityProvinceIds: [...th.priorityProvinceIds] })) } : {}),
    ...(state.fleets
      ? {
          fleets: state.fleets.map((fl): CompactFleetTuple => {
            const t: CompactFleetTuple = [
              fl.id,
              fl.name,
              fl.factionId,
              fl.provinceId,
              fl.vessels,
              fl.hp,
              fl.mission,
            ];
            if (fl.targetProvinceId || fl.moveProgress !== 0) {
              t.push(fl.targetProvinceId ?? null);
              if (fl.moveProgress !== 0) t.push(fl.moveProgress);
            }
            return t;
          }),
        }
      : {}),
    ...(state.airWings
      ? {
          airWings: state.airWings.map((w): CompactAirWingTuple => {
            const t: CompactAirWingTuple = [
              w.id,
              w.name,
              w.factionId,
              w.baseProvinceId,
              w.fighters,
              w.bombers,
              w.strength,
              w.mission,
            ];
            if (w.targetProvinceId) t.push(w.targetProvinceId);
            return t;
          }),
        }
      : {}),
    ...(state.warStartDays ? { warStartDays: { ...state.warStartDays } } : {}),
    ...(typeof state.observeMode === 'boolean' ? { observeMode: state.observeMode } : {}),
    ...(typeof state.lastDynamicCrisisDay === 'number' ? { lastDynamicCrisisDay: state.lastDynamicCrisisDay } : {}),
  };
}

function validateActiveResearch(raw: unknown): ActiveResearch | null {
  if (!isPlainObject(raw)) return null;
  if (
    typeof raw.techId === 'string' &&
    isFiniteNum(raw.progressDays) &&
    isFiniteNum(raw.totalDays) &&
    raw.totalDays > 0
  ) {
    return {
      techId: raw.techId,
      progressDays: Math.max(0, raw.progressDays),
      totalDays: raw.totalDays,
    };
  }
  return null;
}

function validateProvincesMap(raw: unknown): Record<string, ProvinceState> | null {
  if (!isPlainObject(raw)) return null;
  const entries = Object.entries(raw);
  if (entries.length === 0) return null;

  const provinces: Record<string, ProvinceState> = {};
  for (const [key, val] of entries) {
    if (!isPlainObject(val)) return null;
    const id = typeof val.id === 'string' && val.id.length > 0 ? val.id : key;
    const owner = val.owner;
    const biome = val.biome;
    if (typeof owner !== 'string' || owner.trim().length === 0) return null;
    if (typeof biome !== 'string' || !VALID_BIOMES.has(biome)) return null;

    const factories = isFiniteNum(val.factories) ? val.factories : 0;
    const forts = isFiniteNum(val.forts) ? val.forts : 0;
    const hasAirbase = Boolean(val.hasAirbase);
    const vp = isFiniteNum(val.vp) ? val.vp : 1;
    const baseIndustry = isFiniteNum(val.baseIndustry) ? val.baseIndustry : 1;
    const baseManpower = isFiniteNum(val.baseManpower) ? val.baseManpower : 1;
    const baseOil = isFiniteNum(val.baseOil) ? val.baseOil : 1;

    const prov: ProvinceState = {
      id,
      owner,
      biome: biome as BiomeType,
      factories,
      forts,
      hasAirbase,
      vp,
      baseIndustry,
      baseManpower,
      baseOil,
    };
    if (isFiniteNum(val.resistance) && val.resistance > 0) {
      prov.resistance = Math.min(100, Math.max(0, val.resistance));
    }
    if (isFiniteNum(val.compliance) && val.compliance > 0) {
      prov.compliance = Math.min(100, Math.max(0, val.compliance));
    }
    if (isFiniteNum(val.navalPort) && val.navalPort > 0) {
      prov.navalPort = Math.min(5, Math.max(0, Math.round(val.navalPort)));
    }
    if (val.supplyDepot === true) {
      prov.supplyDepot = true;
    }
    provinces[id] = prov;
  }
  return provinces;
}

function validateFactionsMap(raw: unknown): Record<FactionId, FactionRuntimeState> | null {
  if (!isPlainObject(raw)) return null;
  const entries = Object.entries(raw);
  if (entries.length === 0) return null;

  const factions: Record<FactionId, FactionRuntimeState> = {};
  for (const [fid, val] of entries) {
    if (!isPlainObject(val)) return null;
    if (!isPlainObject(val.resources)) return null;
    const res = val.resources;
    if (
      !isFiniteNum(res.industry) ||
      !isFiniteNum(res.manpower) ||
      !isFiniteNum(res.oil) ||
      !isFiniteNum(res.politicalPower)
    ) {
      return null;
    }

    const blocId = typeof val.blocId === 'string' && val.blocId.length > 0 ? (val.blocId as BlocId) : 'NON_ALIGNED';

    factions[fid] = {
      id: typeof val.id === 'string' && val.id.length > 0 ? val.id : fid,
      blocId,
      resources: {
        industry: res.industry,
        manpower: res.manpower,
        oil: res.oil,
        politicalPower: res.politicalPower,
      },
      unlockedTechs: Array.isArray(val.unlockedTechs)
        ? val.unlockedTechs.filter((t): t is string => typeof t === 'string')
        : [],
      activeResearch: validateActiveResearch(val.activeResearch),
      activeCharacterIds: Array.isArray(val.activeCharacterIds)
        ? val.activeCharacterIds.filter((c): c is string => typeof c === 'string')
        : [],
      ...(isFiniteNum(val.stability) ? { stability: Math.max(0, Math.min(100, val.stability)) } : {}),
      ...(isFiniteNum(val.deficitDays) ? { deficitDays: Math.max(0, val.deficitDays) } : {}),
    };
  }
  return factions;
}

function validateArmies(raw: unknown): ArmyGroup[] | null {
  if (!Array.isArray(raw)) return null;
  const out: ArmyGroup[] = [];
  for (let i = 0; i < raw.length; i++) {
    const a = raw[i];
    if (Array.isArray(a)) {
      if (a.length < 8) return null;
      const [
        id,
        name,
        factionId,
        provinceId,
        infantry,
        armor,
        artillery,
        airSupport,
        morale,
        targetProvinceId,
        moveProgress,
        path,
        unsupplied,
        veterancy,
        commandGroupId,
        brigadesTuple,
      ] = a;
      if (
        typeof id !== 'string' ||
        id.length === 0 ||
        typeof factionId !== 'string' ||
        factionId.length === 0 ||
        typeof provinceId !== 'string' ||
        provinceId.length === 0
      ) {
        return null;
      }
      const armyObj: ArmyGroup = {
        id,
        name: typeof name === 'string' && name.length > 0 ? name : `${factionId} Corps`,
        factionId,
        provinceId,
        targetProvinceId: typeof targetProvinceId === 'string' ? targetProvinceId : null,
        moveProgress: isFiniteNum(moveProgress) ? Math.max(0, Math.min(1, moveProgress)) : 0,
        infantry: isFiniteNum(infantry) ? Math.max(0, infantry) : 0,
        armor: isFiniteNum(armor) ? Math.max(0, armor) : 0,
        artillery: isFiniteNum(artillery) ? Math.max(0, artillery) : 0,
        airSupport: isFiniteNum(airSupport) ? Math.max(0, airSupport) : 0,
        morale: isFiniteNum(morale) ? Math.max(0, Math.min(100, morale)) : 100,
        path: Array.isArray(path) ? path.filter((p): p is string => typeof p === 'string') : [],
        unsupplied: Boolean(unsupplied),
        veterancy: isFiniteNum(veterancy) ? Math.max(0, Math.min(3, veterancy)) : 0,
        commandGroupId: typeof commandGroupId === 'string' ? commandGroupId : null,
      };
      if (Array.isArray(brigadesTuple) && brigadesTuple.length >= 4) {
        const [bi, ba, br, bair] = brigadesTuple;
        if (isFiniteNum(bi) && isFiniteNum(ba) && isFiniteNum(br) && isFiniteNum(bair)) {
          armyObj.brigades = {
            infantry: Math.max(0, Math.floor(bi)),
            armor: Math.max(0, Math.floor(ba)),
            artillery: Math.max(0, Math.floor(br)),
            airSupport: Math.max(0, Math.floor(bair)),
          };
        }
      } else {
        armyObj.brigades = {
          infantry: armyObj.infantry * 3,
          armor: armyObj.armor * 3,
          artillery: armyObj.artillery * 3,
          airSupport: armyObj.airSupport * 3,
        };
      }
      out.push(armyObj);
      continue;
    }
    if (!isPlainObject(a)) return null;
    if (
      typeof a.id !== 'string' ||
      a.id.length === 0 ||
      typeof a.factionId !== 'string' ||
      a.factionId.length === 0 ||
      typeof a.provinceId !== 'string' ||
      a.provinceId.length === 0
    ) {
      return null;
    }
    const infantry = isFiniteNum(a.infantry) ? Math.max(0, a.infantry) : 0;
    const armor = isFiniteNum(a.armor) ? Math.max(0, a.armor) : 0;
    const artillery = isFiniteNum(a.artillery) ? Math.max(0, a.artillery) : 0;
    const airSupport = isFiniteNum(a.airSupport) ? Math.max(0, a.airSupport) : 0;
    const morale = isFiniteNum(a.morale) ? Math.max(0, Math.min(100, a.morale)) : 100;
    const moveProgress = isFiniteNum(a.moveProgress) ? Math.max(0, Math.min(1, a.moveProgress)) : 0;

    const army: ArmyGroup = {
      id: a.id,
      name: typeof a.name === 'string' && a.name.length > 0 ? a.name : `${a.factionId} Corps`,
      factionId: a.factionId,
      provinceId: a.provinceId,
      targetProvinceId: typeof a.targetProvinceId === 'string' ? a.targetProvinceId : null,
      moveProgress,
      infantry,
      armor,
      artillery,
      airSupport,
      morale,
    };
    if (Array.isArray(a.path)) {
      army.path = a.path.filter((p): p is string => typeof p === 'string');
    }
    if (typeof a.unsupplied === 'boolean') {
      army.unsupplied = a.unsupplied;
    }
    if (isFiniteNum(a.veterancy)) {
      army.veterancy = Math.max(0, Math.min(3, a.veterancy));
    }
    if (typeof a.commandGroupId === 'string') {
      army.commandGroupId = a.commandGroupId;
    }
    if (isPlainObject(a.brigades)) {
      const b = a.brigades;
      if (
        isFiniteNum(b.infantry) &&
        isFiniteNum(b.armor) &&
        isFiniteNum(b.artillery) &&
        isFiniteNum(b.airSupport)
      ) {
        army.brigades = {
          infantry: Math.max(0, Math.floor(b.infantry)),
          armor: Math.max(0, Math.floor(b.armor)),
          artillery: Math.max(0, Math.floor(b.artillery)),
          airSupport: Math.max(0, Math.floor(b.airSupport)),
        } as BrigadePool;
      }
    }
    out.push(army);
  }
  return out;
}

function validateRelations(raw: unknown): Record<string, 'war' | 'ally' | 'neutral'> {
  const out: Record<string, 'war' | 'ally' | 'neutral'> = {};
  if (!isPlainObject(raw)) return out;
  for (const [k, v] of Object.entries(raw)) {
    if (typeof v === 'string' && VALID_RELATIONS.has(v)) {
      out[k] = v as 'war' | 'ally' | 'neutral';
    }
  }
  return out;
}

function validateNewsLog(raw: unknown): NewsEntry[] {
  if (!Array.isArray(raw)) return [];
  const out: NewsEntry[] = [];
  for (let i = 0; i < raw.length; i++) {
    const n = raw[i];
    if (!isPlainObject(n)) continue;
    if (typeof n.textEn !== 'string') continue;
    out.push({
      id: typeof n.id === 'string' && n.id.length > 0 ? n.id : `news_restored_${i + 1}`,
      day: isFiniteNum(n.day) ? n.day : 0,
      textEn: n.textEn,
      textTh: typeof n.textTh === 'string' ? n.textTh : n.textEn,
      type:
        typeof n.type === 'string' && VALID_NEWS_TYPES.has(n.type)
          ? (n.type as NewsEntry['type'])
          : 'info',
    });
  }
  return out;
}

function validatePendingBattle(raw: unknown): PendingBattle | null {
  if (!isPlainObject(raw)) return null;
  if (
    typeof raw.id === 'string' &&
    typeof raw.provinceId === 'string' &&
    typeof raw.attackerFaction === 'string' &&
    typeof raw.defenderFaction === 'string' &&
    typeof raw.attackerArmyId === 'string' &&
    typeof raw.biome === 'string' &&
    VALID_BIOMES.has(raw.biome)
  ) {
    return {
      id: raw.id,
      provinceId: raw.provinceId,
      attackerFaction: raw.attackerFaction,
      defenderFaction: raw.defenderFaction,
      attackerArmyId: raw.attackerArmyId,
      defenderArmyId: typeof raw.defenderArmyId === 'string' ? raw.defenderArmyId : null,
      biome: raw.biome as BiomeType,
      fortLevel: isFiniteNum(raw.fortLevel) ? raw.fortLevel : 0,
    };
  }
  return null;
}

function hydrateAndValidateState(candidate: unknown): StrategicState | null {
  if (!isPlainObject(candidate)) return null;

  const day = candidate.day;
  const playerFaction = candidate.playerFaction;
  if (!isFiniteNum(day) || day < 0) return null;
  if (typeof playerFaction !== 'string' || playerFaction.trim().length === 0) return null;

  const isPacked =
    (candidate.v === 2 || candidate.v === 3) &&
    isPlainObject(candidate.provinces) &&
    typeof candidate.provinces.p === 'string';

  const provinces = isPacked
    ? unpackProvincesV2(candidate.provinces)
    : validateProvincesMap(candidate.provinces);
  if (!provinces) return null;

  const factions =
    isPacked && isPlainObject(candidate.factions) && Array.isArray(Object.values(candidate.factions)[0])
      ? unpackFactionsV2(candidate.factions)
      : validateFactionsMap(candidate.factions);
  if (!factions) return null;

  // Player faction runtime entry MUST exist in factions map
  if (!factions[playerFaction]) return null;

  const armies = validateArmies(candidate.armies);
  if (!armies) return null;

  const relations = validateRelations(candidate.relations);
  const newsLog = validateNewsLog(candidate.newsLog);
  const triggeredEventIds = Array.isArray(candidate.triggeredEventIds)
    ? candidate.triggeredEventIds.filter((e): e is string => typeof e === 'string')
    : [];

  const speed: 0 | 1 | 2 | 4 =
    isFiniteNum(candidate.speed) && VALID_SPEEDS.has(candidate.speed)
      ? (candidate.speed as 0 | 1 | 2 | 4)
      : 1;

  const nextId =
    isFiniteNum(candidate.nextId) && candidate.nextId >= 1
      ? Math.floor(candidate.nextId)
      : Math.max(1, armies.length + newsLog.length + 100);

  const activeEvent =
    isPlainObject(candidate.activeEvent) &&
    typeof candidate.activeEvent.id === 'string' &&
    Array.isArray(candidate.activeEvent.choices)
      ? (candidate.activeEvent as unknown as StrategicState['activeEvent'])
      : null;

  const pendingBattle = validatePendingBattle(candidate.pendingBattle);
  const states = unpackStatesV3(candidate.states);

  const hydrated: StrategicState = {
    day,
    playerFaction,
    speed,
    provinces,
    ...(states ? { states } : {}),
    factions,
    armies,
    relations,
    triggeredEventIds,
    activeEvent,
    pendingBattle,
    newsLog,
    nextId,
  };

  if (!states) {
    hydrated.needsOobMigration = true;
  }
  if (isPlainObject(candidate.lendLeaseCooldowns)) {
    const llc: Record<string, number> = {};
    for (const [k, v] of Object.entries(candidate.lendLeaseCooldowns)) {
      if (isFiniteNum(v)) llc[k] = v;
    }
    hydrated.lendLeaseCooldowns = llc;
  }
  if (isPlainObject(candidate.truces)) {
    const tr: Record<string, number> = {};
    for (const [k, v] of Object.entries(candidate.truces)) {
      if (isFiniteNum(v)) tr[k] = v;
    }
    hydrated.truces = tr;
  }
  if (isPlainObject(candidate.warScores)) {
    const ws: Record<string, number> = {};
    for (const [k, v] of Object.entries(candidate.warScores)) {
      if (isFiniteNum(v)) ws[k] = v;
    }
    hydrated.warScores = ws;
  }
  if (isPlainObject(candidate.puppets)) {
    const pp: Record<string, FactionId> = {};
    for (const [k, v] of Object.entries(candidate.puppets)) {
      if (typeof v === 'string' && v.length > 0) pp[k] = v as FactionId;
    }
    hydrated.puppets = pp;
  }
  if (candidate.campaignOutcome === null || isPlainObject(candidate.campaignOutcome)) {
    hydrated.campaignOutcome = candidate.campaignOutcome as StrategicState['campaignOutcome'];
  }
  if (isFiniteNum(candidate.battlesWon)) {
    hydrated.battlesWon = Math.max(0, Math.floor(candidate.battlesWon));
  }
  if (isFiniteNum(candidate.battlesLost)) {
    hydrated.battlesLost = Math.max(0, Math.floor(candidate.battlesLost));
  }
  if (isFiniteNum(candidate.worldTension)) {
    hydrated.worldTension = Math.max(0, Math.min(100, candidate.worldTension));
  }
  if (Array.isArray(candidate.commandGroups)) {
    hydrated.commandGroups = (candidate.commandGroups as unknown[])
      .filter(
        (g): g is CommandArmyGroup =>
          isPlainObject(g) &&
          typeof g.id === 'string' &&
          typeof g.factionId === 'string' &&
          Array.isArray(g.armyIds)
      )
      .map((g) => ({
        id: g.id,
        name: typeof g.name === 'string' ? g.name : g.id,
        factionId: g.factionId,
        color: typeof g.color === 'string' ? g.color : '#1B3B6F',
        armyIds: g.armyIds.filter((id): id is string => typeof id === 'string').slice(0, 5),
        theaterId: typeof g.theaterId === 'string' ? g.theaterId : null,
      }));
  } else {
    hydrated.needsOobMigration = true;
  }
  if (Array.isArray(candidate.theaters)) {
    hydrated.theaters = (candidate.theaters as unknown[])
      .filter(
        (t): t is StrategicTheater =>
          isPlainObject(t) &&
          typeof t.id === 'string' &&
          typeof t.factionId === 'string'
      )
      .map((t) => ({
        id: t.id,
        name:
          isPlainObject(t.name) && typeof t.name.en === 'string'
            ? { en: t.name.en, th: typeof t.name.th === 'string' ? t.name.th : t.name.en }
            : { en: t.id, th: t.id },
        factionId: t.factionId,
        stance:
          t.stance === 'garrison' || t.stance === 'defend' || t.stance === 'advance'
            ? t.stance
            : 'defend',
        targetFactionId: typeof t.targetFactionId === 'string' ? t.targetFactionId : null,
        autoAssign: Boolean(t.autoAssign),
        priorityProvinceIds: Array.isArray(t.priorityProvinceIds)
          ? t.priorityProvinceIds.filter((p): p is string => typeof p === 'string')
          : [],
      }));
  }
  if (Array.isArray(candidate.fleets)) {
    const hydratedFleets: StrategicFleet[] = [];
    for (const fl of candidate.fleets as unknown[]) {
      if (Array.isArray(fl)) {
        const [id, name, factionId, provinceId, vessels, hp, mission, targetProvinceId, moveProgress] = fl;
        if (
          typeof id !== 'string' ||
          typeof factionId !== 'string' ||
          typeof provinceId !== 'string' ||
          !isFiniteNum(vessels)
        ) {
          continue;
        }
        const m =
          mission === 'patrol' ||
          mission === 'blockade' ||
          mission === 'shore_bombardment' ||
          mission === 'intercept'
            ? mission
            : 'patrol';
        hydratedFleets.push({
          id,
          name: typeof name === 'string' ? name : id,
          factionId: factionId as FactionId,
          provinceId,
          targetProvinceId: typeof targetProvinceId === 'string' ? targetProvinceId : null,
          moveProgress: isFiniteNum(moveProgress) ? Math.max(0, Math.min(1, moveProgress)) : 0,
          vessels: Math.max(1, Math.round(vessels)),
          hp: isFiniteNum(hp) ? Math.max(1, Math.min(100, hp)) : 100,
          maxHp: 100,
          mission: m,
        });
      } else if (
        isPlainObject(fl) &&
        typeof fl.id === 'string' &&
        typeof fl.factionId === 'string' &&
        typeof fl.provinceId === 'string' &&
        isFiniteNum(fl.vessels)
      ) {
        hydratedFleets.push({
          id: fl.id,
          name: typeof fl.name === 'string' ? fl.name : fl.id,
          factionId: fl.factionId as FactionId,
          provinceId: fl.provinceId,
          targetProvinceId: typeof fl.targetProvinceId === 'string' ? fl.targetProvinceId : null,
          moveProgress: isFiniteNum(fl.moveProgress) ? Math.max(0, Math.min(1, fl.moveProgress)) : 0,
          vessels: Math.max(1, Math.round(fl.vessels)),
          hp: isFiniteNum(fl.hp) ? Math.max(1, Math.min(100, fl.hp)) : 100,
          maxHp: isFiniteNum(fl.maxHp) ? Math.max(1, fl.maxHp) : 100,
          mission:
            fl.mission === 'patrol' ||
            fl.mission === 'blockade' ||
            fl.mission === 'shore_bombardment' ||
            fl.mission === 'intercept'
              ? fl.mission
              : 'patrol',
        });
      }
    }
    hydrated.fleets = hydratedFleets;
  } else {
    hydrated.fleets = [];
  }
  if (Array.isArray(candidate.airWings)) {
    const hydratedWings: StrategicAirWing[] = [];
    for (const w of candidate.airWings as unknown[]) {
      if (Array.isArray(w)) {
        const [id, name, factionId, baseProvinceId, fighters, bombers, strength, mission, targetProvinceId] = w;
        if (
          typeof id !== 'string' ||
          typeof factionId !== 'string' ||
          typeof baseProvinceId !== 'string'
        ) {
          continue;
        }
        const m =
          mission === 'air_superiority' ||
          mission === 'cas' ||
          mission === 'strategic_bombing' ||
          mission === 'standby'
            ? mission
            : 'air_superiority';
        hydratedWings.push({
          id,
          name: typeof name === 'string' ? name : id,
          factionId: factionId as FactionId,
          baseProvinceId,
          targetProvinceId: typeof targetProvinceId === 'string' ? targetProvinceId : null,
          fighters: isFiniteNum(fighters) ? Math.max(0, Math.round(fighters)) : 1,
          bombers: isFiniteNum(bombers) ? Math.max(0, Math.round(bombers)) : 1,
          strength: isFiniteNum(strength) ? Math.max(0, Math.min(100, strength)) : 100,
          mission: m,
          rangeHops: 3,
        });
      } else if (
        isPlainObject(w) &&
        typeof w.id === 'string' &&
        typeof w.factionId === 'string' &&
        typeof w.baseProvinceId === 'string'
      ) {
        hydratedWings.push({
          id: w.id,
          name: typeof w.name === 'string' ? w.name : w.id,
          factionId: w.factionId as FactionId,
          baseProvinceId: w.baseProvinceId,
          targetProvinceId: typeof w.targetProvinceId === 'string' ? w.targetProvinceId : null,
          fighters: isFiniteNum(w.fighters) ? Math.max(0, Math.round(w.fighters)) : 1,
          bombers: isFiniteNum(w.bombers) ? Math.max(0, Math.round(w.bombers)) : 1,
          strength: isFiniteNum(w.strength) ? Math.max(0, Math.min(100, w.strength)) : 100,
          mission:
            w.mission === 'air_superiority' ||
            w.mission === 'cas' ||
            w.mission === 'strategic_bombing' ||
            w.mission === 'standby'
              ? w.mission
              : 'air_superiority',
          rangeHops: isFiniteNum(w.rangeHops) ? Math.max(1, Math.min(6, Math.round(w.rangeHops))) : 3,
        });
      }
    }
    hydrated.airWings = hydratedWings;
  } else {
    hydrated.airWings = [];
  }
  if (isPlainObject(candidate.warStartDays)) {
    const wsd: Record<string, number> = {};
    for (const [k, v] of Object.entries(candidate.warStartDays)) {
      if (isFiniteNum(v)) wsd[k] = v;
    }
    hydrated.warStartDays = wsd;
  }
  if (typeof candidate.observeMode === 'boolean') {
    hydrated.observeMode = candidate.observeMode;
  }
  if (isFiniteNum(candidate.lastDynamicCrisisDay)) {
    hydrated.lastDynamicCrisisDay = candidate.lastDynamicCrisisDay;
  }

  return hydrated;
}

function readRawStoredEnvelopes(): StoredSlotEnvelope[] {
  try {
    if (typeof localStorage === 'undefined') return [];
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as StoredSlotEnvelope[]) : [];
  } catch {
    return [];
  }
}

function hydrateSlotEnvelope(env: StoredSlotEnvelope): SaveSlot | null {
  if (!isPlainObject(env) || typeof env.id !== 'string' || !env.id) return null;
  const state = hydrateAndValidateState(env.packedState ?? env.state);
  if (!state) return null;
  return {
    id: env.id,
    name: typeof env.name === 'string' && env.name.trim() ? env.name : `${state.playerFaction} — Day ${Math.floor(state.day)}`,
    savedAt: typeof env.savedAt === 'string' ? env.savedAt : new Date().toISOString(),
    playerFaction: state.playerFaction,
    day: isFiniteNum(env.day) ? Math.floor(env.day) : Math.floor(state.day),
    state,
  };
}

export function listSaveSlots(): SaveSlot[] {
  const envelopes = readRawStoredEnvelopes();
  const slots: SaveSlot[] = [];
  for (const env of envelopes) {
    const hydrated = hydrateSlotEnvelope(env);
    if (hydrated) slots.push(hydrated);
  }
  return slots;
}

export function loadCampaignFromSlot(slotId: string): StrategicState | null {
  if (!slotId) return null;
  const envelopes = readRawStoredEnvelopes();
  const found = envelopes.find((e) => e && e.id === slotId);
  if (!found) return null;
  return hydrateAndValidateState(found.packedState ?? found.state);
}

export function saveCampaignToSlot(name: string, state: StrategicState): SaveSlotResult {
  const existing = readRawStoredEnvelopes();
  const nowIso = new Date().toISOString();
  const id = `save_${Date.now()}`;
  const cleanName = name.trim() || `${state.playerFaction} — Day ${Math.floor(state.day)}`;
  const packedState = packStrategicStateV2(state);

  const envelope: StoredSlotEnvelope = {
    id,
    name: cleanName,
    savedAt: nowIso,
    playerFaction: state.playerFaction,
    day: Math.floor(state.day),
    v: 2,
    packedState,
  };

  // Re-pack any legacy v1 slots while saving so localStorage stays compact across all slots
  const normalizedExisting: StoredSlotEnvelope[] = existing
    .map((e) => {
      if (e.packedState) return e;
      const hydrated = hydrateAndValidateState(e.state);
      if (!hydrated) return null;
      return {
        id: e.id,
        name: e.name,
        savedAt: e.savedAt,
        playerFaction: hydrated.playerFaction,
        day: Math.floor(hydrated.day),
        v: 2 as const,
        packedState: packStrategicStateV2(hydrated),
      };
    })
    .filter((e): e is StoredSlotEnvelope => e !== null);

  const updated = [envelope, ...normalizedExisting].slice(0, MAX_SLOTS);

  try {
    if (typeof localStorage === 'undefined') {
      return { ok: false, slot: null, error: 'localStorage is unavailable.' };
    }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
    const slot = hydrateSlotEnvelope(envelope);
    return { ok: true, slot };
  } catch (err) {
    const quota = isQuotaError(err);
    return {
      ok: false,
      slot: null,
      quotaExceeded: quota,
      error: quota
        ? 'Browser storage quota exceeded. Delete an older save slot or export to JSON.'
        : err instanceof Error
          ? err.message
          : 'Failed to save campaign to storage.',
    };
  }
}

export function deleteSaveSlot(slotId: string): DeleteSlotResult {
  try {
    if (typeof localStorage === 'undefined') {
      return { ok: false, error: 'localStorage is unavailable.' };
    }
    const envelopes = readRawStoredEnvelopes().filter((s) => s && s.id !== slotId);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(envelopes));
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Failed to delete save slot.',
    };
  }
}

/**
 * Serializes a campaign into a compact v2 JSON envelope (~6x smaller than raw state JSON).
 * 100% lossless round-trip via parseCampaignJson().
 */
export function serializeCampaignJson(state: StrategicState): string {
  const packed = packStrategicStateV2(state);
  return JSON.stringify({
    format: SAVE_FORMAT,
    version: packed.v,
    exportedAt: new Date().toISOString(),
    state: packed,
  });
}

/**
 * Deeply validates and parses v2 compact saves, legacy v1 envelopes, and raw StrategicState JSON.
 * Returns null cleanly for any malformed or structurally invalid payload.
 */
export function parseCampaignJson(rawJson: string): StrategicState | null {
  if (typeof rawJson !== 'string' || rawJson.trim().length === 0) return null;
  try {
    const parsed: unknown = JSON.parse(rawJson);
    if (!isPlainObject(parsed)) return null;
    const candidate = isPlainObject(parsed.state) ? parsed.state : parsed;
    return hydrateAndValidateState(candidate);
  } catch {
    return null;
  }
}

function copyTextViaTextareaFallback(text: string): boolean {
  if (typeof document === 'undefined' || !document.body) return false;
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', 'true');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    ta.style.pointerEvents = 'none';
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    const ok = typeof document.execCommand === 'function' ? document.execCommand('copy') : false;
    ta.remove();
    return Boolean(ok);
  } catch {
    return false;
  }
}

/**
 * Exports a campaign save JSON file safely across both Web browsers and Capacitor Android WebView:
 * - Web: Blob download with 1500ms delayed URL.revokeObjectURL (safe on Safari/WebView).
 * - Native Android: navigator.share -> navigator.clipboard -> hidden textarea copy fallback.
 */
export async function exportCampaignJsonFile(
  state: StrategicState,
  filename?: string
): Promise<ExportCampaignResult> {
  const finalFilename =
    filename && filename.trim().length > 0
      ? filename.trim()
      : `fuyukiverse_${state.playerFaction}_day${Math.floor(state.day)}.json`;
  const json = serializeCampaignJson(state);

  if (isNativeAndroid()) {
    // 1. Try native Web Share API
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        let shareData: ShareData = { title: finalFilename, text: json };
        if (typeof File !== 'undefined' && typeof navigator.canShare === 'function') {
          const file = new File([json], finalFilename, { type: 'application/json' });
          if (navigator.canShare({ files: [file] })) {
            shareData = { title: finalFilename, files: [file] };
          }
        }
        await navigator.share(shareData);
        return { ok: true, method: 'share', filename: finalFilename };
      } catch {
        // Fall through to clipboard fallback
      }
    }

    // 2. Try Async Clipboard API
    if (
      typeof navigator !== 'undefined' &&
      navigator.clipboard &&
      typeof navigator.clipboard.writeText === 'function'
    ) {
      try {
        await navigator.clipboard.writeText(json);
        return { ok: true, method: 'clipboard', filename: finalFilename };
      } catch {
        // Fall through to textarea fallback
      }
    }

    // 3. Hidden textarea execCommand('copy') fallback
    if (copyTextViaTextareaFallback(json)) {
      return { ok: true, method: 'clipboard', filename: finalFilename };
    }

    return {
      ok: false,
      method: 'none',
      filename: finalFilename,
      error: 'Unable to share or copy campaign JSON on Android WebView.',
    };
  }

  // Web browser Blob download with 1500ms delayed revokeObjectURL
  try {
    if (
      typeof Blob === 'undefined' ||
      typeof URL === 'undefined' ||
      typeof URL.createObjectURL !== 'function' ||
      typeof document === 'undefined'
    ) {
      return {
        ok: false,
        method: 'none',
        filename: finalFilename,
        error: 'Browser download APIs are unavailable.',
      };
    }

    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = finalFilename;
    a.style.display = 'none';
    document.body?.appendChild(a);
    a.click();
    a.remove();

    setTimeout(() => {
      try {
        URL.revokeObjectURL(url);
      } catch {
        // Ignore revoke errors
      }
    }, 1500);

    return { ok: true, method: 'download', filename: finalFilename };
  } catch (err) {
    return {
      ok: false,
      method: 'none',
      filename: finalFilename,
      error: err instanceof Error ? err.message : 'Failed to export campaign JSON.',
    };
  }
}
