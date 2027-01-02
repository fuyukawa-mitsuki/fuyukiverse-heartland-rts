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

export type StateBuildingKind =
  | 'civ_factory'
  | 'mil_factory'
  | 'infrastructure'
  | 'airbase'
  | 'anti_air'
  | 'fuel_refinery';

export type ProvinceBuildingKind = 'fort' | 'naval_port' | 'supply_depot';

export interface StateRuntime {
  id: string;
  controller: FactionId;
  coreOwner: FactionId;
  /** Civilian Factories (0..10): drives IC output & construction speed */
  civFactories: number;
  /** Military Factories (0..10): drives Force Limit & upkeep efficiency */
  milFactories: number;
  /** State Infrastructure (1..5): +15%/lvl extraction, +10%/lvl march speed & supply */
  infrastructure: number;
  /** State Airbase Level (0..5): hosts air wings & repair speed */
  airbaseLevel: number;
  /** State Anti-Air Batteries (0..5): -12%/lvl enemy strategic bombing & CAS damage */
  antiAir: number;
  /** Synthetic Fuel Refineries (0..3): +4 Oil/day per level */
  fuelRefinery: number;
  /** Campaign day until which this state is a Demilitarized Zone (DMZ) */
  dmzUntilDay?: number;
  /** Faction receiving War Reparations (20% IC/Oil) from this state */
  reparationsTo?: FactionId | null;
  /** Campaign day until which War Reparations apply */
  reparationsUntilDay?: number;
}

export interface ProvinceState {
  id: string;
  stateId?: string;
  owner: FactionId;
  biome: BiomeType;
  factories: number;
  forts: number;
  hasAirbase: boolean;
  /** Coastal Naval Port & Coastal Fortifications (0..5, province-level) */
  navalPort?: number;
  /** Constructed Province Supply Depot hub (province-level) */
  supplyDepot?: boolean;
  vp: number;
  baseIndustry: number;
  baseManpower: number;
  baseOil: number;
  /** Non-core occupation resistance (0..100; 0/omitted on core territory) */
  resistance?: number;
  /** Non-core occupation compliance (0..100; raises non-core yield and lowers resistance target) */
  compliance?: number;
}

export type PeaceConferenceMode = 'capitulation' | 'bilateral';

export type PeaceDemandKind =
  | 'take_state'
  | 'take_province'
  | 'puppet'
  | 'liberate'
  | 'return_core'
  | 'war_reparations'
  | 'demilitarize'
  | 'force_bloc';

export interface PeaceDemand {
  id: string;
  kind: PeaceDemandKind;
  /** Faction making the demand / receiving the benefit */
  claimant: FactionId;
  /** Target defeated/opposing faction yielding the concession */
  targetFaction: FactionId;
  /** State ID for take_state / war_reparations / demilitarize / return_core */
  stateId?: string;
  /** Single Province ID for legal Treaty Port or contiguous border claims */
  provinceId?: string;
  /** Liberated or core-recipient faction ID for liberate / return_core */
  beneficiaryFaction?: FactionId;
  /** Peace Point cost of this clause */
  cost: number;
  /** Side in bilateral negotiations ('A' = initiator/player side, 'B' = opposing side) */
  side: 'A' | 'B';
}

export interface PeaceRoundLogEntry {
  round: number;
  textEn: string;
  textTh: string;
}

export interface PeaceConferenceState {
  id: string;
  mode: PeaceConferenceMode;
  titleEn: string;
  titleTh: string;
  round: number;
  /** Side A (Winning coalition or bilateral initiator side) */
  sideA: FactionId[];
  /** Side B (Capitulated/losing coalition or bilateral opposing side) */
  sideB: FactionId[];
  /** War participation share (0..100%) per faction */
  participation: Record<string, number>;
  /** Remaining Peace Points budget per faction */
  scoreBudget: Record<string, number>;
  /** Initial Peace Points budget per faction */
  initialBudget: Record<string, number>;
  /** Active draft demands & concessions */
  demands: PeaceDemand[];
  /** Factions that have passed in the current conference */
  passedFactions: FactionId[];
  /** Round-by-round chronicle log */
  log: PeaceRoundLogEntry[];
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
  /** Overlord faction ID if this nation is a Peace-Treaty Puppet / Satellite */
  puppetOf?: FactionId | null;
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
  /** Administrative States (~842 states grouping 10,986 provinces) holding State-level buildings & treaties */
  states?: Record<string, StateRuntime>;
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
  /** Active HOI4-style Peace Conference or Bilateral Negotiated Treaty modal state */
  activePeaceConference?: PeaceConferenceState | null;
  newsLog: NewsEntry[];
  nextId: number;
  /** `${actor}|${target}` -> day when lend-lease becomes available again */
  lendLeaseCooldowns?: Record<string, number>;
  /** Sorted relationKey -> campaign day until which a signed Peace Treaty Truce blocks war */
  truces?: Record<string, number>;
  /** Cumulative War Participation Score per faction (battles, captures, VPs) */
  warScores?: Record<string, number>;
  /** Satellite/Puppet map: subjectFactionId -> overlordFactionId */
  puppets?: Record<string, FactionId>;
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
  /** Flag set on legacy v2 save import so StrategicView/loader triggers OOB & 10k map migration */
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
