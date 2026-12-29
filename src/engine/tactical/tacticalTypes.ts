import { BilingualText } from '../../data/i18n';
import { FactionId } from '../../data/factions';
import { BiomeType } from '../../data/worldMap';
import { Point2D } from './isoMath';

export type TacticalTeam = 'player' | 'enemy';

export type UnitKind =
  | 'infantry'
  | 'mechanized'
  | 'medium_tank'
  | 'artillery'
  | 'anti_tank'
  | 'air_recon';

export type BuildingKind =
  | 'hq'
  | 'supply_depot'
  | 'barracks'
  | 'armor_foundry'
  | 'artillery_battery'
  | 'bunker';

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

export type TacticalStance = 'normal' | 'hold' | 'retreat';
export type TacticalAiDifficulty = 'recruit' | 'commander' | 'marshal';
export type TacticalMapPresetKind =
  | 'standard'
  | 'river_crossing'
  | 'urban_fortress'
  | 'open_steppe'
  | 'mountain_pass';

export interface UnitBlueprint {
  kind: UnitKind;
  name: BilingualText;
  cost: number;
  buildTime: number; // seconds
  maxHp: number;
  speed: number; // tiles per second
  damage: number;
  range: number; // tiles
  fireCooldown: number; // seconds
  vision: number; // tiles
  splashRadius?: number;
  armorClass: 'light' | 'heavy' | 'air';
  bonusVs?: 'light' | 'heavy' | 'building';
  trainedAt: BuildingKind;
}

export interface BuildingBlueprint {
  kind: BuildingKind;
  name: BilingualText;
  cost: number;
  maxHp: number;
  footprint: 1 | 2; // tiles (1x1 or 2x2)
  vision: number;
  requisitionPerSec?: number;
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
    buildTime: 4,
    maxHp: 100,
    speed: 2.3,
    damage: 12,
    range: 4.2,
    fireCooldown: 0.9,
    vision: 6,
    armorClass: 'light',
    trainedAt: 'barracks',
  },
  anti_tank: {
    kind: 'anti_tank',
    name: { en: 'Anti-Tank Gun', th: 'หน่วยปืนต่อสู้รถถัง' },
    cost: 95,
    buildTime: 5.5,
    maxHp: 90,
    speed: 1.9,
    damage: 28,
    range: 5.5,
    fireCooldown: 1.5,
    vision: 6,
    armorClass: 'light',
    bonusVs: 'heavy',
    trainedAt: 'barracks',
  },
  mechanized: {
    kind: 'mechanized',
    name: { en: 'Steel Cavalry Halftrack', th: 'ยานเกราะทหารม้าเหล็ก' },
    cost: 120,
    buildTime: 6,
    maxHp: 170,
    speed: 3.4,
    damage: 18,
    range: 4.8,
    fireCooldown: 0.85,
    vision: 7,
    armorClass: 'light',
    bonusVs: 'light',
    trainedAt: 'armor_foundry',
  },
  medium_tank: {
    kind: 'medium_tank',
    name: { en: 'Medium Battle Tank', th: 'รถถังประจัญบานกลาง' },
    cost: 185,
    buildTime: 8,
    maxHp: 310,
    speed: 2.4,
    damage: 36,
    range: 5.6,
    fireCooldown: 1.7,
    vision: 7,
    armorClass: 'heavy',
    bonusVs: 'building',
    trainedAt: 'armor_foundry',
  },
  artillery: {
    kind: 'artillery',
    name: { en: 'Field Howitzer', th: 'ปืนใหญ่สนาม' },
    cost: 210,
    buildTime: 9,
    maxHp: 140,
    speed: 1.5,
    damage: 54,
    range: 9.5,
    fireCooldown: 3.0,
    vision: 6,
    splashRadius: 2.0,
    armorClass: 'light',
    bonusVs: 'building',
    trainedAt: 'artillery_battery',
  },
  air_recon: {
    kind: 'air_recon',
    name: { en: 'Tactical Fighter-Bomber', th: 'เครื่องบินขับไล่ทิ้งระเบิด' },
    cost: 230,
    buildTime: 8,
    maxHp: 190,
    speed: 4.5,
    damage: 32,
    range: 5.2,
    fireCooldown: 1.2,
    vision: 10,
    splashRadius: 1.2,
    armorClass: 'air',
    trainedAt: 'hq',
  },
};

export const BUILDING_BLUEPRINTS: Record<BuildingKind, BuildingBlueprint> = {
  hq: {
    kind: 'hq',
    name: { en: 'Field Command HQ', th: 'กองบัญชาการสนาม (HQ)' },
    cost: 400,
    maxHp: 1200,
    footprint: 2,
    vision: 9,
    requisitionPerSec: 8,
    attackDamage: 18,
    attackRange: 6,
    attackCooldown: 1.2,
    trainableUnits: ['infantry', 'air_recon'],
  },
  supply_depot: {
    kind: 'supply_depot',
    name: { en: 'Supply & Requisition Depot', th: 'คลังเสบียงยุทธวิธี' },
    cost: 130,
    maxHp: 420,
    footprint: 1,
    vision: 5,
    requisitionPerSec: 12,
    trainableUnits: [],
  },
  barracks: {
    kind: 'barracks',
    name: { en: 'Field Barracks', th: 'ค่ายฝึกทหารราบ' },
    cost: 160,
    maxHp: 520,
    footprint: 2,
    vision: 6,
    trainableUnits: ['infantry', 'anti_tank'],
  },
  armor_foundry: {
    kind: 'armor_foundry',
    name: { en: 'Armor Motor Pool', th: 'โรงงานยานเกราะสนาม' },
    cost: 240,
    maxHp: 680,
    footprint: 2,
    vision: 6,
    trainableUnits: ['mechanized', 'medium_tank'],
  },
  artillery_battery: {
    kind: 'artillery_battery',
    name: { en: 'Artillery Park', th: 'ฐานปืนใหญ่สนาม' },
    cost: 260,
    maxHp: 560,
    footprint: 2,
    vision: 6,
    trainableUnits: ['artillery'],
  },
  bunker: {
    kind: 'bunker',
    name: { en: 'Concrete Pillbox Bunker', th: 'บังเกอร์คอนกรีตปืนกล' },
    cost: 140,
    maxHp: 600,
    footprint: 1,
    vision: 7,
    attackDamage: 24,
    attackRange: 6.5,
    attackCooldown: 0.9,
    trainableUnits: [],
  },
};

export interface TacticalUnit {
  id: string;
  team: TacticalTeam;
  factionId: FactionId;
  kind: UnitKind;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  cooldown: number;
  path: Point2D[];
  targetEntityId: string | null;
  attackMoveTarget: Point2D | null;
  selected: boolean;
  facing: number; // radians
  // AAA Tactical Depth fields
  stance: TacticalStance;
  dead?: boolean;
  repathCooldown?: number;
  suppression: number; // 0..100 (>=50 slows move 45% & fire rate 30%)
  xp: number;
  vetRank: 0 | 1 | 2 | 3; // +10% HP & DMG per rank
  inCover: boolean; // +30% damage reduction on forest / ruins / sandbags / trench tiles
  kills: number;
  controlGroup: 1 | 2 | 3 | 4 | null;
  recoilTimer: number;
  moveBobPhase: number;
}

export interface ProductionItem {
  unitKind: UnitKind;
  remainingSec: number;
  totalSec: number;
}

export interface TacticalBuilding {
  id: string;
  team: TacticalTeam;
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
  captureProgress: number; // -100 (enemy) .. +100 (player)
}

export interface Projectile {
  id: string;
  team: TacticalTeam;
  sourceUnitId?: string;
  targetEntityId?: string;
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
  bonusVs?: 'light' | 'heavy' | 'building';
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
  flankHit: boolean;
  vpCaptured: TacticalTeam[];
  atomicDetonated: boolean;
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
  playerStartingForce: { infantry: number; armor: number; artillery: number; airSupport: number };
  enemyStartingForce: { infantry: number; armor: number; artillery: number; airSupport: number };
  fortLevel: number;
  playerAttackMult: number;
  playerDefenseMult: number;
  enemyAttackMult: number;
  enemyDefenseMult: number;
  seed: number;
  aiDifficulty?: TacticalAiDifficulty;
  mapPreset?: TacticalMapPresetKind;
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
  /** Mode 01 asymmetric tactical starting Requisition per side */
  playerStartingReq?: number;
  enemyStartingReq?: number;
  /** Mode 01 Motorized Supply Requisition income multiplier (0.80..1.25) */
  playerReqIncomeMult?: number;
  enemyReqIncomeMult?: number;
  /** Parent Strategic Corps initial counts for proportional survival carryback */
  strategicInitialPlayerForce?: { infantry: number; armor: number; artillery: number; airSupport: number };
  strategicInitialEnemyForce?: { infantry: number; armor: number; artillery: number; airSupport: number };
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
  /** 0 = unexplored, 1 = explored shroud, 2 = visible */
  fog: Uint8Array;
  fogUpdateAccum: number;
  fogVersion: number;
  elapsedSec: number;
  paused: boolean;
  playerRequisition: number;
  enemyRequisition: number;
  playerTickets: number;
  enemyTickets: number;
  maxPlayerTickets: number;
  maxEnemyTickets: number;
  playerAbilityCooldown: number;
  playerBlitzTimer: number;
  cipherRevealTimer: number;
  playerAtomicUsed: boolean;
  atomicTargeting: boolean;
  pendingAtomicStrike: PendingAtomicStrike | null;
  units: TacticalUnit[];
  buildings: TacticalBuilding[];
  victoryPoints: VictoryPoint[];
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
  nextId: number;
}
