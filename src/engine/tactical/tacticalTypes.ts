import { BilingualText } from '../../data/i18n';
import { FactionId } from '../../data/factions';
import { BiomeType } from '../../data/worldMap';
import { Point2D } from './isoMath';

export type TacticalTeam = 'player' | 'enemy';

export type CoreUnitKind =
  | 'infantry'
  | 'mechanized'
  | 'medium_tank'
  | 'artillery'
  | 'anti_tank'
  | 'air_recon';

export type UnitKind =
  | CoreUnitKind
  | 'gunboat'
  | 'monitor'
  | 'fighter'
  | 'dive_bomber';

export type CoreBuildingKind =
  | 'hq'
  | 'supply_depot'
  | 'barracks'
  | 'armor_foundry'
  | 'artillery_battery'
  | 'bunker';

export type BuildingKind =
  | CoreBuildingKind
  | 'naval_pier'
  | 'airfield';

export type UnitDomain = 'land' | 'naval' | 'air';

export type TileKind =
  | 'ground'
  | 'road'
  | 'water'
  | 'river_ford'
  | 'bridge'
  | 'rock'
  | 'forest'
  | 'ruins'
  | 'sandbags'
  | 'trench'
  | 'resource_node';

export type TacticalStance = 'normal' | 'hold' | 'retreat' | 'patrol' | 'guard';
export type FormationKind = 'line' | 'wedge' | 'column' | 'box';
export type ControlGroupNumber = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;
export type TacticalSpeed = 0.5 | 1 | 1.5 | 2;
export type TacticalAiDifficulty = 'recruit' | 'commander' | 'marshal';
export type TacticalMapSize = 40 | 128 | 256 | 384 | 512;
export type TacticalMapPresetKind =
  | 'standard'
  | 'river_crossing'
  | 'urban_fortress'
  | 'open_steppe'
  | 'mountain_pass'
  | 'bridge_viaduct'
  | 'bridge_twin_spans'
  | 'strait_causeway';

export type ResourceSectorKind = 'manpower' | 'munitions' | 'fuel';

export interface TacticalSlotConfig {
  slotId: number; // 0..7 (slot 0 is human player)
  factionId: FactionId;
  allianceTeam: number; // 1..8 (shared allianceTeam = allies; distinct = enemies/FFA)
  isHuman: boolean;
  aiDifficulty: TacticalAiDifficulty;
  color: string;
  startingForce?: {
    infantry: number;
    armor: number;
    artillery: number;
    airSupport: number;
    naval?: number;
  };
}

export interface TacticalSlotRuntime {
  slotId: number;
  factionId: FactionId;
  allianceTeam: number;
  isHuman: boolean;
  aiDifficulty: TacticalAiDifficulty;
  color: string;
  eliminated: boolean;
  resources: ResourceLedger;
  income: ResourceLedger;
  upgrades: FieldUpgradeId[];
  activeUpgrade: ActiveFieldUpgrade | null;
  abilityCooldown: number;
  blitzTimer: number;
  aiMemory: EnemyAiMemory;
  popCap: number;
  tickets: number;
  maxTickets: number;
}

export interface TacticalBridge {
  id: string;
  name: BilingualText;
  tiles: Point2D[]; // span tiles over water
  bankTiles: Point2D[]; // riverbank repair positions on both sides
  hp: number; // 600 max
  maxHp: number;
  state: 'intact' | 'damaged' | 'destroyed' | 'repairing';
  repairProgress: number; // 0..1 (12s rebuild)
  repairingSlotId: number | null;
  orientation: 'horizontal' | 'vertical';
}

export type FieldUpgradeId =
  | 'infantry_weapons'
  | 'composite_armor'
  | 'field_logistics'
  | 'forward_optics'
  | 'fire_control'
  | 'field_fortifications';

export interface FieldUpgradeBlueprint {
  id: FieldUpgradeId;
  name: BilingualText;
  summary: BilingualText;
  munitionsCost: number;
  fuelCost: number;
  researchTimeSec: number;
}

export interface ActiveFieldUpgrade {
  upgradeId: FieldUpgradeId;
  remainingSec: number;
  totalSec: number;
}

export const FIELD_UPGRADE_BLUEPRINTS: Record<FieldUpgradeId, FieldUpgradeBlueprint> = {
  infantry_weapons: {
    id: 'infantry_weapons',
    name: { en: 'Small Arms Doctrine', th: 'หลักนิยมอาวุธทหารราบ' },
    summary: { en: '+20% Infantry/AT fire rate & +25% suppression', th: 'ทหารราบ/ต่อสู้รถถังยิงเร็วขึ้น +20% และกดดัน +25%' },
    munitionsCost: 40,
    fuelCost: 0,
    researchTimeSec: 10,
  },
  composite_armor: {
    id: 'composite_armor',
    name: { en: 'Sloped Armor Plates', th: 'แผ่นเกราะลาดเอียงเสริมแรง' },
    summary: { en: '+22% Mechanized & Tank max HP (heals active armor)', th: 'ยานเกราะและรถถัง HP สูงสุด +22% (ซ่อมทันที)' },
    munitionsCost: 0,
    fuelCost: 45,
    researchTimeSec: 12,
  },
  field_logistics: {
    id: 'field_logistics',
    name: { en: 'Motorized Supply Convoys', th: 'ขบวนส่งกำลังบำรุงยานยนต์' },
    summary: { en: '+18% Manpower, Munitions & Fuel from all Territory Sectors', th: 'เพิ่มรายได้กำลังพล กระสุน และเชื้อเพลิงจากเขตดินแดน +18%' },
    munitionsCost: 30,
    fuelCost: 20,
    researchTimeSec: 10,
  },
  forward_optics: {
    id: 'forward_optics',
    name: { en: 'Signal & Rangefinder Optics', th: 'กล้องเล็งระยะไกลและสัญญาณ' },
    summary: { en: '+2 tile vision on all units & +15% AT/Artillery range', th: 'ระยะมองเห็นทุกหน่วย +2 ช่อง และระยะยิงปืนใหญ่/AT +15%' },
    munitionsCost: 35,
    fuelCost: 0,
    researchTimeSec: 9,
  },
  fire_control: {
    id: 'fire_control',
    name: { en: 'Ordnance Fire Control', th: 'ระบบควบคุมการยิงปืนใหญ่' },
    summary: { en: '+22% Artillery/Air damage & -15% General Ability cooldown', th: 'ปืนใหญ่/กองบินแรงขึ้น +22% และลดคูลดาวน์สกิลแม่ทัพ -15%' },
    munitionsCost: 55,
    fuelCost: 25,
    researchTimeSec: 13,
  },
  field_fortifications: {
    id: 'field_fortifications',
    name: { en: 'Reinforced Field Engineering', th: 'วิศวกรรมป้อมปราการสนาม' },
    summary: { en: '+35% building HP, +30% faster build speed & +25% bunker DPS', th: 'HP อาคาร +35% สร้างเร็วขึ้น +30% และบังเกอร์ยิงแรงขึ้น +25%' },
    munitionsCost: 45,
    fuelCost: 0,
    researchTimeSec: 11,
  },
};

export interface EnemyAiMemory {
  lastSeenPlayerPos: Point2D | null;
  observedPlayerKinds: Record<UnitKind, number>;
  underAttackPos: Point2D | null;
  underAttackTimer: number;
  scoutCursor: number;
  nextThinkSec: number;
}

export interface ResourceLedger {
  manpower: number;
  munitions: number;
  fuel: number;
}

export interface TerritorySector {
  id: string;
  name: BilingualText;
  kind: ResourceSectorKind;
  tier: 'standard' | 'high';
  gx: number;
  gy: number;
  owner: TacticalTeam | null;
  captureProgress: number; // -100 (enemy) .. +100 (player)
  manpowerPerSec: number;
  munitionsPerSec: number;
  fuelPerSec: number;
  /** Team whose completed Supply Depot currently fortifies this sector (+65% yield) */
  cachedByTeam: TacticalTeam | null;
}

export interface UnitBlueprint {
  kind: UnitKind;
  name: BilingualText;
  /** Manpower cost (also aliased as requisition for backward compatibility) */
  cost: number;
  /** Munitions (ammo/ordnance) cost */
  munitionsCost: number;
  /** Fuel (petrol/mechanized) cost */
  fuelCost: number;
  buildTime: number; // seconds
  maxHp: number;
  speed: number; // tiles per second
  damage: number;
  range: number; // tiles
  fireCooldown: number; // seconds
  vision: number; // tiles
  splashRadius?: number;
  armorClass: 'light' | 'heavy' | 'air';
  domain: UnitDomain;
  bonusVs?: 'light' | 'heavy' | 'building' | 'air' | 'bridge';
  trainedAt: BuildingKind;
}

export interface BuildingBlueprint {
  kind: BuildingKind;
  name: BilingualText;
  /** Manpower cost */
  cost: number;
  /** Munitions cost */
  munitionsCost: number;
  /** Fuel cost */
  fuelCost: number;
  maxHp: number;
  footprint: 1 | 2; // tiles (1x1 or 2x2)
  vision: number;
  coastalOnly?: boolean;
  requisitionPerSec?: number;
  munitionsPerSec?: number;
  fuelPerSec?: number;
  attackDamage?: number;
  attackRange?: number;
  attackCooldown?: number;
  trainableUnits: UnitKind[];
}

export const UNIT_BLUEPRINTS: Record<UnitKind, UnitBlueprint> = {
  infantry: {
    kind: 'infantry',
    name: { en: 'Rifle Squad', th: 'หมู่ทหารราบ' },
    cost: 60,
    munitionsCost: 0,
    fuelCost: 0,
    buildTime: 4,
    maxHp: 145,
    speed: 1.5,
    damage: 12,
    range: 4.2,
    fireCooldown: 0.95,
    vision: 6,
    armorClass: 'light',
    domain: 'land',
    trainedAt: 'barracks',
  },
  anti_tank: {
    kind: 'anti_tank',
    name: { en: 'Anti-Tank Gun', th: 'หน่วยปืนต่อสู้รถถัง' },
    cost: 90,
    munitionsCost: 25,
    fuelCost: 0,
    buildTime: 5.5,
    maxHp: 130,
    speed: 1.25,
    damage: 28,
    range: 5.5,
    fireCooldown: 1.55,
    vision: 6,
    armorClass: 'light',
    domain: 'land',
    bonusVs: 'heavy',
    trainedAt: 'barracks',
  },
  mechanized: {
    kind: 'mechanized',
    name: { en: 'Steel Cavalry Halftrack', th: 'ยานเกราะทหารม้าเหล็ก' },
    cost: 110,
    munitionsCost: 10,
    fuelCost: 25,
    buildTime: 6,
    maxHp: 245,
    speed: 2.2,
    damage: 18,
    range: 4.8,
    fireCooldown: 0.9,
    vision: 7,
    armorClass: 'light',
    domain: 'land',
    bonusVs: 'light',
    trainedAt: 'armor_foundry',
  },
  medium_tank: {
    kind: 'medium_tank',
    name: { en: 'Medium Battle Tank', th: 'รถถังประจัญบานกลาง' },
    cost: 170,
    munitionsCost: 15,
    fuelCost: 55,
    buildTime: 8,
    maxHp: 450,
    speed: 1.6,
    damage: 36,
    range: 5.6,
    fireCooldown: 1.75,
    vision: 7,
    armorClass: 'heavy',
    domain: 'land',
    bonusVs: 'building',
    trainedAt: 'armor_foundry',
  },
  artillery: {
    kind: 'artillery',
    name: { en: 'Field Howitzer', th: 'ปืนใหญ่สนาม' },
    cost: 185,
    munitionsCost: 55,
    fuelCost: 30,
    buildTime: 9,
    maxHp: 205,
    speed: 1.0,
    damage: 54,
    range: 9.5,
    fireCooldown: 3.1,
    vision: 6,
    splashRadius: 2.0,
    armorClass: 'light',
    domain: 'land',
    bonusVs: 'building',
    trainedAt: 'artillery_battery',
  },
  air_recon: {
    kind: 'air_recon',
    name: { en: 'Tactical Fighter-Bomber', th: 'เครื่องบินขับไล่ทิ้งระเบิด' },
    cost: 190,
    munitionsCost: 45,
    fuelCost: 45,
    buildTime: 8,
    maxHp: 260,
    speed: 3.1,
    damage: 32,
    range: 5.2,
    fireCooldown: 1.25,
    vision: 10,
    splashRadius: 1.2,
    armorClass: 'air',
    domain: 'air',
    trainedAt: 'hq',
  },
  gunboat: {
    kind: 'gunboat',
    name: { en: 'River Patrol Gunboat', th: 'เรือปืนลาดตระเวนลำน้ำ' },
    cost: 120,
    munitionsCost: 15,
    fuelCost: 25,
    buildTime: 6,
    maxHp: 240,
    speed: 2.4,
    damage: 24,
    range: 6.0,
    fireCooldown: 0.95,
    vision: 8,
    armorClass: 'light',
    domain: 'naval',
    bonusVs: 'light',
    trainedAt: 'naval_pier',
  },
  monitor: {
    kind: 'monitor',
    name: { en: 'Armored Naval Monitor', th: 'เรือปืนใหญ่หุ้มเกราะ (มอนิเตอร์)' },
    cost: 210,
    munitionsCost: 45,
    fuelCost: 60,
    buildTime: 9.5,
    maxHp: 560,
    speed: 1.65,
    damage: 64,
    range: 10.2,
    fireCooldown: 2.6,
    vision: 9,
    splashRadius: 1.8,
    armorClass: 'heavy',
    domain: 'naval',
    bonusVs: 'bridge',
    trainedAt: 'naval_pier',
  },
  fighter: {
    kind: 'fighter',
    name: { en: 'Fighter Interceptor', th: 'เครื่องบินขับไล่สกัดกั้น' },
    cost: 165,
    munitionsCost: 30,
    fuelCost: 40,
    buildTime: 7,
    maxHp: 220,
    speed: 3.8,
    damage: 28,
    range: 5.5,
    fireCooldown: 0.75,
    vision: 12,
    armorClass: 'air',
    domain: 'air',
    bonusVs: 'air',
    trainedAt: 'airfield',
  },
  dive_bomber: {
    kind: 'dive_bomber',
    name: { en: 'Tactical Dive Bomber', th: 'เครื่องบินทิ้งระเบิดดิ่งพสุธา' },
    cost: 215,
    munitionsCost: 55,
    fuelCost: 55,
    buildTime: 8.5,
    maxHp: 280,
    speed: 3.0,
    damage: 68,
    range: 5.2,
    fireCooldown: 2.2,
    vision: 10,
    splashRadius: 1.6,
    armorClass: 'air',
    domain: 'air',
    bonusVs: 'bridge',
    trainedAt: 'airfield',
  },
};

export function getUnitDomain(kind: UnitKind): UnitDomain {
  return UNIT_BLUEPRINTS[kind].domain;
}

export const BUILDING_BLUEPRINTS: Record<BuildingKind, BuildingBlueprint> = {
  hq: {
    kind: 'hq',
    name: { en: 'Field Command HQ', th: 'กองบัญชาการสนาม (HQ)' },
    cost: 400,
    munitionsCost: 0,
    fuelCost: 0,
    maxHp: 1200,
    footprint: 2,
    vision: 9,
    requisitionPerSec: 3.0,
    munitionsPerSec: 0.35,
    fuelPerSec: 0.2,
    attackDamage: 18,
    attackRange: 6,
    attackCooldown: 1.2,
    trainableUnits: ['infantry', 'air_recon'],
  },
  supply_depot: {
    kind: 'supply_depot',
    name: { en: 'Supply Outpost / Cache', th: 'คลังเสบียงและจุดสกัดทรัพยากร' },
    cost: 120,
    munitionsCost: 0,
    fuelCost: 0,
    maxHp: 440,
    footprint: 1,
    vision: 6,
    requisitionPerSec: 1.0,
    trainableUnits: [],
  },
  barracks: {
    kind: 'barracks',
    name: { en: 'Field Barracks', th: 'ค่ายฝึกทหารราบ' },
    cost: 150,
    munitionsCost: 0,
    fuelCost: 0,
    maxHp: 520,
    footprint: 2,
    vision: 6,
    trainableUnits: ['infantry', 'anti_tank'],
  },
  armor_foundry: {
    kind: 'armor_foundry',
    name: { en: 'Armor Motor Pool', th: 'โรงงานยานเกราะสนาม' },
    cost: 210,
    munitionsCost: 0,
    fuelCost: 35,
    maxHp: 680,
    footprint: 2,
    vision: 6,
    trainableUnits: ['mechanized', 'medium_tank'],
  },
  artillery_battery: {
    kind: 'artillery_battery',
    name: { en: 'Artillery Park', th: 'ฐานปืนใหญ่สนาม' },
    cost: 220,
    munitionsCost: 35,
    fuelCost: 25,
    maxHp: 560,
    footprint: 2,
    vision: 6,
    trainableUnits: ['artillery'],
  },
  bunker: {
    kind: 'bunker',
    name: { en: 'Concrete Pillbox Bunker', th: 'บังเกอร์คอนกรีตปืนกล' },
    cost: 125,
    munitionsCost: 25,
    fuelCost: 0,
    maxHp: 600,
    footprint: 1,
    vision: 7,
    attackDamage: 24,
    attackRange: 6.5,
    attackCooldown: 0.9,
    trainableUnits: [],
  },
  naval_pier: {
    kind: 'naval_pier',
    name: { en: 'Naval Pier & Slipway', th: 'ท่าเรือรบและอู่ปล่อยเรือ' },
    cost: 160,
    munitionsCost: 10,
    fuelCost: 15,
    maxHp: 580,
    footprint: 2,
    vision: 7,
    coastalOnly: true,
    trainableUnits: ['gunboat', 'monitor'],
  },
  airfield: {
    kind: 'airfield',
    name: { en: 'Forward Airfield', th: 'สนามบินยุทธวิธีแนวหน้า' },
    cost: 220,
    munitionsCost: 20,
    fuelCost: 40,
    maxHp: 640,
    footprint: 2,
    vision: 9,
    trainableUnits: ['fighter', 'dive_bomber'],
  },
};

export interface TacticalUnit {
  id: string;
  team: TacticalTeam;
  ownerSlotId?: number;
  allianceTeam?: number;
  factionId: FactionId;
  kind: UnitKind;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  cooldown: number;
  path: Point2D[];
  targetEntityId: string | null;
  targetBridgeId?: string | null;
  repairBridgeId?: string | null;
  attackMoveTarget: Point2D | null;
  selected: boolean;
  facing: number; // radians
  smoothHeading?: number; // damped visual heading (radians)
  vx?: number;
  vy?: number;
  // AAA Tactical Depth fields
  stance: TacticalStance;
  dead?: boolean;
  repathCooldown?: number;
  suppression: number; // 0..100 (>=50 slows move 45% & fire rate 30%)
  xp: number;
  vetRank: 0 | 1 | 2 | 3; // +10% HP & DMG per rank
  inCover: boolean; // +30% damage reduction on forest / ruins / sandbags / trench tiles
  kills: number;
  controlGroup: ControlGroupNumber | null;
  recoilTimer: number;
  moveBobPhase: number;
  patrolOrigin?: Point2D | null;
  patrolTarget?: Point2D | null;
  patrolLeg?: 'to_target' | 'to_origin';
  guardEntityId?: string | null;
  guardAnchor?: Point2D | null;
}

export interface ProductionItem {
  unitKind: UnitKind;
  remainingSec: number;
  totalSec: number;
}

export interface TacticalBuilding {
  id: string;
  team: TacticalTeam;
  ownerSlotId?: number;
  allianceTeam?: number;
  factionId: FactionId;
  kind: BuildingKind;
  gx: number;
  gy: number;
  hp: number;
  maxHp: number;
  cooldown: number;
  queue: ProductionItem[];
  rallyPoint: Point2D;
  selected: boolean;
  /** 0..1 — starting structures begin at 1, newly constructed field buildings build over ~5s */
  buildProgress: number;
}

export interface VictoryPoint {
  id: string;
  gx: number;
  gy: number;
  owner: TacticalTeam | null;
  ownerAllianceTeam?: number | null;
  captureProgress: number; // -100 (enemy) .. +100 (player)
}

export interface Projectile {
  id: string;
  team: TacticalTeam;
  ownerSlotId?: number;
  allianceTeam?: number;
  sourceUnitId?: string;
  targetEntityId?: string;
  targetBridgeId?: string | null;
  weaponKind: UnitKind | 'bunker';
  fromX: number;
  fromY: number;
  x: number;
  y: number;
  targetX: number;
  targetY: number;
  speed: number;
  damage: number;
  splashRadius: number;
  suppressionAmount: number;
  bonusVs?: 'light' | 'heavy' | 'building' | 'air' | 'bridge';
  color: number;
  isArcing?: boolean;
}

export interface ParticleEffect {
  id: string;
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  life: number;
  maxLife: number;
  color: number;
  isShockwave?: boolean;
}

export interface MuzzleFlash {
  id: string;
  x: number;
  y: number;
  angle: number;
  life: number;
  maxLife: number;
  size: number;
}

export interface ScorchDecal {
  id: string;
  x: number;
  y: number;
  radius: number;
  alpha: number;
}

export interface TreadTrack {
  id: string;
  x: number;
  y: number;
  angle: number;
  alpha: number;
}

export interface FloatingCallout {
  id: string;
  x: number;
  y: number;
  text: string;
  color: number;
  life: number;
  maxLife: number;
}

export interface PendingAtomicStrike {
  x: number;
  y: number;
  countdown: number;
  maxCountdown: number;
  team: TacticalTeam;
  ownerSlotId?: number;
}

export interface BattleMetrics {
  playerUnitsLost: number;
  enemyUnitsLost: number;
  playerBuildingsLost: number;
  enemyBuildingsLost: number;
  damageDealt: number;
  mvpUnitId: string | null;
  mvpUnit: { kind: UnitKind; kills: number; vetRank: number } | null;
}

export interface TacticalTickEvents {
  firedSfx: boolean;
  explosionSfx: boolean;
  firedKinds: (UnitKind | 'bunker')[];
  lightExplosions: number;
  heavyExplosions: number;
  unitReady: boolean;
  buildComplete: boolean;
  vetUp: boolean;
  upgradeComplete: boolean;
  enemyAbilityTriggered: boolean;
  flankHit: boolean;
  vpCaptured: TacticalTeam[];
  sectorCaptured: Array<{ team: TacticalTeam; kind: ResourceSectorKind }>;
  atomicDetonated: boolean;
  bridgeCollapsed?: number;
  bridgeRepaired?: number;
  combatIntensity: number;
}

export type TacticalVictoryMode =
  | 'legacy_hybrid'
  | 'victory_tower'
  | 'annihilation'
  | 'destroy_hq'
  | 'hold_the_line'
  | 'destroy_structures';

export type AnnihilationCampaignId = 'imperial' | 'eurasian' | 'japanese';

export interface CampaignMissionConsequenceMods {
  reqBonus?: number;
  munitionsBonus?: number;
  fuelBonus?: number;
  extraInfantry?: number;
  extraArmor?: number;
  extraNaval?: number;
  extraAir?: number;
  enemyFortDelta?: number;
  bridgePreDamaged?: boolean;
  activeSummary?: BilingualText[];
}

export interface TacticalBattleConfig {
  mode: 'campaign' | 'skirmish';
  victoryMode?: TacticalVictoryMode;
  campaignId?: AnnihilationCampaignId;
  missionId?: string;
  missionTitle?: BilingualText;
  objectiveSummary?: BilingualText;
  surviveDurationSec?: number;
  targetBuildingKinds?: BuildingKind[];
  enemyBonusBuildings?: Array<{ kind: BuildingKind; gx: number; gy: number }>;
  provinceId: string;
  provinceNameEn: string;
  provinceNameTh: string;
  biome: BiomeType;
  playerFaction: FactionId;
  enemyFaction: FactionId;
  playerIsAttacker: boolean;
  playerStartingForce: { infantry: number; armor: number; artillery: number; airSupport: number; naval?: number };
  enemyStartingForce: { infantry: number; armor: number; artillery: number; airSupport: number; naval?: number };
  fortLevel: number;
  playerAttackMult: number;
  playerDefenseMult: number;
  enemyAttackMult: number;
  enemyDefenseMult: number;
  seed: number;
  aiDifficulty?: TacticalAiDifficulty;
  mapPreset?: TacticalMapPresetKind;
  mapSize?: TacticalMapSize;
  /** Multi-faction 2..8 player slot configs (slot 0 = human, supports Team & FFA) */
  slots?: TacticalSlotConfig[];
  unlockedUnits?: (UnitKind | 'at_gun' | 'light_tank')[];
  playerVisionBonus?: number;
  enemyVisionBonus?: number;
  playerAtomicUnlocked?: boolean;
  enemyAtomicUnlocked?: boolean;
  playerStartVetBonus?: number;
  enemyStartVetBonus?: number;
  startingReqBonus?: number;
  startingTickets?: number;
  mapSeed?: number;
  /** Mode 01 asymmetric tactical starting Requisition/Manpower per side */
  playerStartingReq?: number;
  enemyStartingReq?: number;
  /** Mode 01 Motorized Supply resource income multiplier (0.80..1.25) */
  playerReqIncomeMult?: number;
  enemyReqIncomeMult?: number;
  /** Parent Strategic Corps initial counts for proportional survival carryback */
  strategicInitialPlayerForce?: { infantry: number; armor: number; artillery: number; airSupport: number };
  strategicInitialEnemyForce?: { infantry: number; armor: number; artillery: number; airSupport: number };
  /** Persistent Campaign consequence modifiers applied to this mission */
  consequenceMods?: CampaignMissionConsequenceMods;
}

export interface TacticalState {
  config: TacticalBattleConfig;
  victoryMode: TacticalVictoryMode;
  vpBleedRatePlayer: number;
  vpBleedRateEnemy: number;
  initialTargetStructures: number;
  width: number;
  height: number;
  tiles: TileKind[]; // width * height
  /** Compact 1-byte/tile enum codes synchronized with tiles[] for fast large-map lookups */
  tileCodes?: Uint8Array;
  /** 0 = unexplored, 1 = explored shroud, 2 = visible */
  fog: Uint8Array;
  fogUpdateAccum: number;
  fogVersion: number;
  /** Incremental dirty-list of currently visible tile indices (avoids O(W*H) fog clear on 512x512) */
  visibleTileIndices?: Int32Array;
  visibleTileCount?: number;
  elapsedSec: number;
  paused: boolean;
  /** Tactical simulation speed multiplier (0.5x .. 2x) */
  gameSpeed: TacticalSpeed;
  /** Active player squad formation ('line' | 'wedge' | 'column' | 'box') */
  formation: FormationKind;
  /** Multi-faction 2..8 runtime slots (slot 0 mirrors player*, hostile primary mirrors enemy*) */
  slots?: TacticalSlotRuntime[];
  /** Staggered AI round-robin cursor across active AI slots */
  aiSlotCursor?: number;
  /** Destructible & repairable bridge spans */
  bridges?: TacticalBridge[];
  selectedBridgeId?: string | null;
  /** Player Manpower (MP) — kept under playerRequisition for backward compatibility */
  playerRequisition: number;
  /** Enemy Manpower (MP) */
  enemyRequisition: number;
  /** Player Munitions (AMMO) — gathered from Munitions territory sectors */
  playerMunitions: number;
  /** Enemy Munitions (AMMO) */
  enemyMunitions: number;
  /** Player Fuel (FUEL) — gathered from Fuel territory sectors */
  playerFuel: number;
  /** Enemy Fuel (FUEL) */
  enemyFuel: number;
  /** Live per-second income telemetry for Swiss-Editorial HUD */
  playerIncome: ResourceLedger;
  enemyIncome: ResourceLedger;
  /** Researched Field Doctrine Upgrades per side */
  playerUpgrades: FieldUpgradeId[];
  enemyUpgrades: FieldUpgradeId[];
  playerActiveUpgrade: ActiveFieldUpgrade | null;
  enemyActiveUpgrade: ActiveFieldUpgrade | null;
  playerTickets: number;
  enemyTickets: number;
  maxPlayerTickets: number;
  maxEnemyTickets: number;
  playerAbilityCooldown: number;
  playerBlitzTimer: number;
  enemyAbilityCooldown: number;
  enemyBlitzTimer: number;
  cipherRevealTimer: number;
  playerAtomicUsed: boolean;
  atomicTargeting: boolean;
  pendingAtomicStrike: PendingAtomicStrike | null;
  enemyMemory: EnemyAiMemory;
  units: TacticalUnit[];
  buildings: TacticalBuilding[];
  victoryPoints: VictoryPoint[];
  /** Capturable Company-of-Heroes-style Manpower / Munitions / Fuel Territory Sectors */
  resourceSectors: TerritorySector[];
  projectiles: Projectile[];
  particles: ParticleEffect[];
  muzzleFlashes: MuzzleFlash[];
  scorchDecals: ScorchDecal[];
  treadTracks: TreadTrack[];
  floatingCallouts: FloatingCallout[];
  cameraShake: number;
  metrics: BattleMetrics;
  buildPlacementKind: BuildingKind | null;
  abilityTargeting: boolean;
  winner: TacticalTeam | null;
  winnerSlotId?: number | null;
  winnerAllianceTeam?: number | null;
  nextId: number;
  /** Runtime cached walkability bitmask (1 = walkable, 0 = blocked), rebuilt on building/bridge changes */
  walkabilityCache?: Uint8Array;
  /** Runtime cached naval water walkability bitmask (1 = navigable water, 0 = land/rock) */
  navalWalkabilityCache?: Uint8Array;
  /** Coarse 16x16 macro walkability grid for 2-level Hierarchical A* */
  macroWalkability?: Uint8Array;
  macroNavalWalkability?: Uint8Array;
  macroWidth?: number;
  macroHeight?: number;
  walkabilityDirty?: boolean;
  /** Bumped whenever a bridge collapses or is repaired so chunked renderer rebakes affected chunks */
  terrainVersion?: number;
}
