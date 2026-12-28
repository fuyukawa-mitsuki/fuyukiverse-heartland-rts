import { FactionId, BlocId } from '../../data/factions';
import { BiomeType } from '../../data/worldMap';
import { LoreEvent } from '../../data/events';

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
}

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
  type: 'info' | 'war' | 'battle' | 'tech' | 'diplomacy';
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
