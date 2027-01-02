import { FactionId, BlocId } from '../../data/factions';
import { BiomeType } from '../../data/worldMap';
import { LoreEvent } from '../../data/events';
import { BilingualText } from '../../data/i18n';

export interface Resources {
  industry: number;
  manpower: number;
  oil: number;
  politicalPower: number;
}

export interface ProvinceState {
  id: string;
  owner: FactionId;
  biome: BiomeType;
  factories: number;
  forts: number;
  hasAirbase: boolean;
  vp: number;
  baseIndustry: number;
  baseManpower: number;
  baseOil: number;
  /** Non-core occupation resistance (0..100; 0/omitted on core territory) */
  resistance?: number;
  /** Non-core occupation compliance (0..100; raises non-core yield and lowers resistance target) */
  compliance?: number;
}

export type TheaterStance = 'garrison' | 'defend' | 'advance';

/** Brigade-level composition (3 Brigades = 1 full Division; independent brigades allowed when < 3) */
export interface BrigadePool {
  infantry: number;
  armor: number;
  artillery: number;
  airSupport: number;
}

/** On-map tactical Army (strictly capped at 24 Divisions / 72 Brigades) */
export interface ArmyGroup {
  id: string;
  name: string;
  factionId: FactionId;
  provinceId: string;
  targetProvinceId: string | null;
  /** Remaining multi-hop BFS provinces queued after targetProvinceId */
  path?: string[];
  moveProgress: number; // 0..1
  infantry: number;
  armor: number;
  artillery: number;
  airSupport: number;
  morale: number; // 0..100
  /** True when cut off from friendly capital / supply hubs (-35% combat penalty) */
  unsupplied?: boolean;
  /** Carryover veterancy tier (0..3) from tactical battles */
  veterancy?: number;
  /** Granular brigade totals (3 brigades = 1 division); synchronized with division fields */
  brigades?: BrigadePool;
  /** Parent Command Army Group ID (max 5 Armies per Command Army Group) */
  commandGroupId?: string | null;
}

/** Strategic Army Group command container (holds at most 5 Armies = 120 Divisions) */
export interface CommandArmyGroup {
  id: string;
  name: string;
  factionId: FactionId;
  color: string;
  armyIds: string[];
  theaterId: string | null;
}

/** Named operational theater with automated staff movement & defense */
export interface StrategicTheater {
  id: string;
  name: BilingualText;
  factionId: FactionId;
  stance: TheaterStance;
  targetFactionId?: FactionId | null;
  autoAssign: boolean;
  priorityProvinceIds: string[];
}

export type FleetMissionKind = 'patrol' | 'blockade' | 'shore_bombardment' | 'intercept';
export type AirMissionKind = 'air_superiority' | 'cas' | 'strategic_bombing' | 'standby';

export interface StrategicFleet {
  id: string;
  name: string;
  factionId: FactionId;
  provinceId: string;
  targetProvinceId: string | null;
  moveProgress: number; // 0..1
  vessels: number; // warships in fleet
  hp: number; // 0..100 readiness/hull integrity
  maxHp: number;
  mission: FleetMissionKind;
}

export interface StrategicAirWing {
  id: string;
  name: string;
  factionId: FactionId;
  baseProvinceId: string;
  targetProvinceId: string | null;
  fighters: number; // fighter squadrons (1 = ~25 aircraft)
  bombers: number; // bomber squadrons (1 = ~25 aircraft)
  strength: number; // 0..100 readiness
  mission: AirMissionKind;
  rangeHops: number; // default 3
}

export interface FactionUpkeepReport {
  ic: number;
  mp: number;
  oil: number;
  totalDivisions: number;
  totalBrigades: number;
  forceLimit: number;
  overCapRatio: number;
  inDeficit: boolean;
  oilDeficit: boolean;
  /** Daily IC/MP overhead spent policing occupied non-core provinces */
  garrisonIc?: number;
  garrisonMp?: number;
  occupiedNonCoreCount?: number;
  avgResistance?: number;
  /** Daily IC/Oil spent maintaining strategic Naval Fleets & Air Wings */
  navalAirIc?: number;
  navalAirOil?: number;
}

export interface FactionNetIncome {
  ic: number;
  mp: number;
  oil: number;
  pp: number;
  grossIc: number;
  grossMp: number;
  grossOil: number;
  grossPp: number;
}

export interface ActiveResearch {
  techId: string;
  progressDays: number;
  totalDays: number;
}

export interface FactionRuntimeState {
  id: FactionId;
  blocId: BlocId;
  resources: Resources;
  unlockedTechs: string[];
  activeResearch: ActiveResearch | null;
  activeCharacterIds: string[];
  /** National civilian & political stability (0..100, default 82) */
  stability?: number;
  /** Consecutive days in military upkeep deficit (triggers auto-demobilization at 15) */
  deficitDays?: number;
  /** Latest daily upkeep snapshot computed by tickStrategic() */
  lastUpkeep?: FactionUpkeepReport;
  /** Latest daily gross/net income snapshot computed by tickStrategic() */
  lastNetIncome?: FactionNetIncome;
}

export interface PendingBattle {
  id: string;
  provinceId: string;
  attackerFaction: FactionId;
  defenderFaction: FactionId;
  attackerArmyId: string;
  defenderArmyId: string | null;
  /** All defending friendly/allied armies stationed in provinceId */
  defenderArmyIds?: string[];
  biome: BiomeType;
  fortLevel: number;
  attackerUnsupplied?: boolean;
  defenderUnsupplied?: boolean;
}

export interface NewsEntry {
  id: string;
  day: number;
  textEn: string;
  textTh: string;
  type: 'info' | 'war' | 'battle' | 'tech' | 'diplomacy' | 'crisis' | 'economy' | 'partisan';
}

export interface CampaignOutcome {
  status: 'victory' | 'defeat';
  reason: 'world_control' | 'rival_blocs_defeated' | 'no_provinces';
  day: number;
  provincesControlled: number;
  totalProvinces: number;
  blocProvincesControlled: number;
  battlesWon: number;
  battlesLost: number;
  dismissed?: boolean;
}

export interface StrategicState {
  day: number; // Days elapsed since Jan 1, 1935
  playerFaction: FactionId;
  speed: 0 | 1 | 2 | 4;
  provinces: Record<string, ProvinceState>;
  factions: Record<FactionId, FactionRuntimeState>;
  armies: ArmyGroup[];
  /** Independent Grand Strategy Naval Fleets operating on coastal ports & sea-lanes */
  fleets?: StrategicFleet[];
  /** Independent Grand Strategy Air Wings projecting Air Superiority, CAS & Strategic Bombing (3-hop range) */
  airWings?: StrategicAirWing[];
  /** Sorted key `${a}|${b}` -> 'war' | 'ally' | 'neutral' */
  relations: Record<string, 'war' | 'ally' | 'neutral'>;
  triggeredEventIds: string[];
  activeEvent: LoreEvent | null;
  pendingBattle: PendingBattle | null;
  newsLog: NewsEntry[];
  nextId: number;
  /** `${actor}|${target}` -> day when lend-lease becomes available again */
  lendLeaseCooldowns?: Record<string, number>;
  battlesWon?: number;
  battlesLost?: number;
  campaignOutcome?: CampaignOutcome | null;
  /** Global geopolitical tension (0..100, starts at 18 in Jan 1935) */
  worldTension?: number;
  /** 4-tier OOB Command Army Groups (max 5 armies each) */
  commandGroups?: CommandArmyGroup[];
  /** Operational Strategic Theaters with optional auto-assignment */
  theaters?: StrategicTheater[];
  /** Sorted relationKey -> campaign day war began (for exhaustion ceasefires) */
  warStartDays?: Record<string, number>;
  /** When true, Global Crisis modals auto-resolve silently into World News without pausing */
  observeMode?: boolean;
  /** Last day a recurring post-1939 dynamic crisis fired */
  lastDynamicCrisisDay?: number;
  /** Flag set on legacy v2 save import so StrategicView/loader triggers OOB compaction */
  needsOobMigration?: boolean;
}

export function relationKey(a: FactionId, b: FactionId): string {
  return a < b ? `${a}|${b}` : `${b}|${a}`;
}

export function formatCampaignDate(day: number, lang: 'en' | 'th'): string {
  const base = new Date(Date.UTC(1935, 0, 1));
  base.setUTCDate(base.getUTCDate() + Math.floor(day));
  const y = base.getUTCFullYear();
  const m = base.getUTCMonth();
  const d = base.getUTCDate();
  const enMonths = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const thMonths = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
  return lang === 'th' ? `${d} ${thMonths[m]} ${y}` : `${d} ${enMonths[m]} ${y}`;
}
