import { BilingualText } from './i18n';
import { BlocId, FACTIONS, FactionId } from './factions';
import {
  BuildingKind,
  CoreBuildingKind,
  CoreUnitKind,
  UnitKind,
} from '../engine/tactical/tacticalTypes';

export const MAJOR_ART_FACTIONS = [
  'DEU',
  'GBR',
  'RUS',
  'JPN',
  'USA',
  'FRA',
  'ITA',
  'CHI',
] as const;

export type MajorArtFactionId = (typeof MAJOR_ART_FACTIONS)[number];
export type FactionArtSetId = MajorArtFactionId | 'universal';
export type FactionArtStage = 'stage1_stylized' | 'stage2_bespoke_2k';

export const BUILDING_SPRITE_SLUGS: Record<CoreBuildingKind, string> = {
  hq: 'hq',
  barracks: 'barracks',
  armor_foundry: 'foundry',
  artillery_battery: 'artillery',
  bunker: 'bunker',
  supply_depot: 'depot',
};

export const UNIT_SPRITE_SLUGS: Record<CoreUnitKind, string> = {
  infantry: 'infantry',
  anti_tank: 'anti_tank',
  mechanized: 'mechanized',
  medium_tank: 'tank',
  artillery: 'artillery',
  air_recon: 'air',
};

export const NAVAL_AIR_BUILDING_SLUGS: Partial<Record<BuildingKind, string>> = {
  naval_pier: 'naval_pier',
  airfield: 'airfield',
};

export const NAVAL_AIR_UNIT_SLUGS: Partial<Record<UnitKind, string>> = {
  gunboat: 'gunboat',
  monitor: 'monitor',
  fighter: 'fighter',
  dive_bomber: 'dive_bomber',
};

export interface FactionArtMetadata {
  id: MajorArtFactionId;
  stage: FactionArtStage;
  doctrineTag: BilingualText;
  kitBadge: BilingualText;
  paletteHex: string;
  accentHex: string;
  unitLabels: Record<CoreUnitKind, BilingualText>;
  buildingLabels: Record<CoreBuildingKind, BilingualText>;
}

/**
 * Curated 1935 FuyukiVerse alternate-history art metadata for all 8 Great Powers.
 * `stage` upgrades automatically from 'stage1_stylized' -> 'stage2_bespoke_2k' as each
 * scheduled 2K AI wave lands.
 */
export const FACTION_ART_METADATA: Record<MajorArtFactionId, FactionArtMetadata> = {
  DEU: {
    id: 'DEU',
    stage: 'stage2_bespoke_2k',
    doctrineTag: { en: 'Ruhr Heavy Industry & Reichswehr', th: 'อุตสาหกรรมรูห์รและไรชส์แวร์' },
    kitBadge: { en: 'GERMAN REICH KIT', th: 'ชุดยุทโธปกรณ์เยอรมัน' },
    paletteHex: '#5B6777',
    accentHex: '#D4A017',
    unitLabels: {
      infantry: { en: 'Reichswehr Grenadiers', th: 'ทหารราบเกรนาเดียร์ไรชส์แวร์' },
      anti_tank: { en: '3.7cm PaK 36 Crew', th: 'ปืนต่อสู้รถถัง PaK 36' },
      mechanized: { en: 'Sd.Kfz. 251 Halftrack', th: 'ยานเกราะกึ่งสายพาน Sd.Kfz. 251' },
      medium_tank: { en: 'Panzer III / IV', th: 'รถถังพันเซอร์ III / IV' },
      artillery: { en: '10.5cm leFH 18', th: 'ปืนใหญ่สนาม leFH 18' },
      air_recon: { en: 'Bf 109 Jagdbomber', th: 'เครื่องบินขับไล่ Bf 109' },
    },
    buildingLabels: {
      hq: { en: 'Ruhr Concrete Citadel', th: 'กองบัญชาการป้อมรูห์ร' },
      supply_depot: { en: 'Reichsbahn Supply Hub', th: 'คลังเสบียงไรชส์บาห์น' },
      barracks: { en: 'Kaserne Garrison', th: 'ค่ายทหารคาแซร์เนอ' },
      armor_foundry: { en: 'Krupp Armor Works', th: 'โรงหล่อเกราะครุปป์' },
      artillery_battery: { en: 'Rheinmetall Battery', th: 'กองร้อยปืนใหญ่ไรน์เมทัล' },
      bunker: { en: 'Steel Pillbox Casemate', th: 'บังเกอร์เหล็กกล้า' },
    },
  },
  GBR: {
    id: 'GBR',
    stage: 'stage2_bespoke_2k',
    doctrineTag: { en: 'Imperial Federation & Project Prometheus', th: 'สหพันธ์จักรวรรดิและโพรมีทีอุส' },
    kitBadge: { en: 'COMMONWEALTH KIT', th: 'ชุดยุทโธปกรณ์จักรวรรดิบริติช' },
    paletteHex: '#8B7E52',
    accentHex: '#C94A4A',
    unitLabels: {
      infantry: { en: 'Royal Rifle Section', th: 'หมู่ทหารราบหลวงบริติช' },
      anti_tank: { en: 'QF 2-Pounder AT Gun', th: 'ปืนต่อสู้รถถัง QF 2-Pdr' },
      mechanized: { en: 'Universal Bren Carrier', th: 'ยานเกราะเบรนแคร์ริเออร์' },
      medium_tank: { en: 'Cruiser Mk I / Matilda', th: 'รถถังครูเซอร์ / มาทิลดา' },
      artillery: { en: 'QF 25-Pounder Howitzer', th: 'ปืนใหญ่ QF 25-Pdr' },
      air_recon: { en: 'RAF Hurricane-Spitfire', th: 'เครื่องบินขับไล่ RAF' },
    },
    buildingLabels: {
      hq: { en: 'Imperial Field Command', th: 'ศูนย์บัญชาการจักรวรรดิ' },
      supply_depot: { en: 'Royal Arsenal Depot', th: 'คลังแสงหลวงบริติช' },
      barracks: { en: 'Regimental Barracks', th: 'ค่ายกรมทหารหลวง' },
      armor_foundry: { en: 'Vickers Tank Works', th: 'โรงงานรถถังวิกเกอร์ส' },
      artillery_battery: { en: 'Royal Artillery Park', th: 'ฐานปืนใหญ่หลวง' },
      bunker: { en: 'Brick & Sandbag Redoubt', th: 'ป้อมปราการอิฐและกระสอบทราย' },
    },
  },
  RUS: {
    id: 'RUS',
    stage: 'stage1_stylized',
    doctrineTag: { en: 'Eurasian Heartland Mobilization', th: 'การระดมพลยูเรเซีย' },
    kitBadge: { en: 'EURASIAN UNION KIT', th: 'ชุดยุทโธปกรณ์สหภาพยูเรเซีย' },
    paletteHex: '#2E7D52',
    accentHex: '#E8E4DA',
    unitLabels: {
      infantry: { en: 'Eurasian Guard Rifles', th: 'ทหารราบพิทักษ์ยูเรเซีย' },
      anti_tank: { en: '45mm M1932 AT Crew', th: 'ปืนต่อสู้รถถัง 45 มม. M1932' },
      mechanized: { en: 'BA-10 Armored Carrier', th: 'ยานเกราะ BA-10' },
      medium_tank: { en: 'BT-7 / T-28 Medium Tank', th: 'รถถังกลาง BT-7 / T-28' },
      artillery: { en: '122mm M-30 Howitzer', th: 'ปืนใหญ่สนาม 122 มม. M-30' },
      air_recon: { en: 'I-16 / Pe-2 Strike Wing', th: 'ฝูงบินโจมตี I-16 / Pe-2' },
    },
    buildingLabels: {
      hq: { en: 'Petrograd Command Citadel', th: 'กองบัญชาการเปโตรกราด' },
      supply_depot: { en: 'Trans-Siberian Depot', th: 'คลังส่งกำลังบำรุงยูเรเซีย' },
      barracks: { en: 'Heartland Guard Hall', th: 'ค่ายทหารพิทักษ์หัวใจทวีป' },
      armor_foundry: { en: 'Ural Tractor-Tank Plant', th: 'โรงงานรถถังเทือกเขาอูราล' },
      artillery_battery: { en: 'Heavy Howitzer Redoubt', th: 'ฐานปืนใหญ่หนักยูเรเซีย' },
      bunker: { en: 'Reinforced Log & Concrete DOT', th: 'ป้อมคอนกรีตเสริมซุง DOT' },
    },
  },
  JPN: {
    id: 'JPN',
    stage: 'stage1_stylized',
    doctrineTag: { en: 'Shinsekai & Asian United Front', th: 'โลกใหม่และแนวร่วมเอเชีย' },
    kitBadge: { en: 'IMPERIAL JAPAN KIT', th: 'ชุดยุทโธปกรณ์จักรวรรดิญี่ปุ่น' },
    paletteHex: '#B88A3E',
    accentHex: '#E05A2B',
    unitLabels: {
      infantry: { en: 'Imperial Guards Squad', th: 'หมู่ทหารราบจักรวรรดิ' },
      anti_tank: { en: 'Type 94 37mm AT Gun', th: 'ปืนต่อสู้รถถัง Type 94' },
      mechanized: { en: 'Type 1 Ho-Ha Halftrack', th: 'ยานเกราะกึ่งสายพาน Ho-Ha' },
      medium_tank: { en: 'Type 97 Chi-Ha', th: 'รถถังกลาง Type 97 Chi-Ha' },
      artillery: { en: 'Type 91 105mm Howitzer', th: 'ปืนใหญ่สนาม Type 91' },
      air_recon: { en: 'IJN A6M / Ki-27 Fighter', th: 'เครื่องบินขับไล่ราชนาวี' },
    },
    buildingLabels: {
      hq: { en: 'Imperial Fortress HQ', th: 'กองบัญชาการปราการจักรวรรดิ' },
      supply_depot: { en: 'Shinsekai Supply Post', th: 'คลังเสบียงชินเซไก' },
      barracks: { en: 'Imperial Garrison Hall', th: 'ค่ายทหารจักรวรรดิ' },
      armor_foundry: { en: 'Mitsubishi Armor Arsenal', th: 'โรงหล่อเกราะมิตซูบิชิ' },
      artillery_battery: { en: 'Imperial Siege Battery', th: 'ฐานปืนใหญ่จักรวรรดิ' },
      bunker: { en: 'Camouflaged Pillbox', th: 'บังเกอร์พรางตัว' },
    },
  },
  USA: {
    id: 'USA',
    stage: 'stage1_stylized',
    doctrineTag: { en: 'Pax Americana & Industrial Arsenal', th: 'Pax Americana และคลังแสงอุตสาหกรรม' },
    kitBadge: { en: 'UNITED STATES KIT', th: 'ชุดยุทโธปกรณ์สหรัฐอเมริกา' },
    paletteHex: '#5A6B47',
    accentHex: '#1D6FA5',
    unitLabels: {
      infantry: { en: 'Federal Riflemen', th: 'ทหารราบสหพันธรัฐ' },
      anti_tank: { en: '37mm M3 AT Gun', th: 'ปืนต่อสู้รถถัง 37 มม. M3' },
      mechanized: { en: 'M2 / M3 White Halftrack', th: 'ยานเกราะกึ่งสายพาน M3' },
      medium_tank: { en: 'M2 / M3 Medium Tank', th: 'รถถังกลาง M2 / M3' },
      artillery: { en: 'M2A1 105mm Howitzer', th: 'ปืนใหญ่สนาม 105 มม. M2A1' },
      air_recon: { en: 'P-36 / P-38 Strike Wing', th: 'เครื่องบินขับไล่ P-36 / P-38' },
    },
    buildingLabels: {
      hq: { en: 'Quonset Field HQ', th: 'กองบัญชาการควอนเซต' },
      supply_depot: { en: 'Logistics Motor Depot', th: 'คลังส่งกำลังบำรุงยานยนต์' },
      barracks: { en: 'Federal Camp Barracks', th: 'ค่ายฝึกทหารสหพันธ์' },
      armor_foundry: { en: 'Detroit Tank Foundry', th: 'โรงงานรถถังดีทรอยต์' },
      artillery_battery: { en: '105mm Fire Base', th: 'ฐานยิงปืนใหญ่ 105 มม.' },
      bunker: { en: 'Reinforced MG Pillbox', th: 'ป้อมปืนกลคอนกรีต' },
    },
  },
  FRA: {
    id: 'FRA',
    stage: 'stage1_stylized',
    doctrineTag: { en: 'Bastion of Verdun & Monde Blanc', th: 'ปราการแวร์เดิงและโลกสีขาว' },
    kitBadge: { en: 'FRENCH REPUBLIC KIT', th: 'ชุดยุทโธปกรณ์สาธารณรัฐฝรั่งเศส' },
    paletteHex: '#3B6FD4',
    accentHex: '#DC2626',
    unitLabels: {
      infantry: { en: 'Poilu Infantry Squad', th: 'หมู่ทหารราบปวลูฝรั่งเศส' },
      anti_tank: { en: '25mm Hotchkiss AT Gun', th: 'ปืนต่อสู้รถถังฮอตช์คิสส์' },
      mechanized: { en: 'Citroën-Kégresse P17', th: 'ยานเกราะซีตรอง-เกเกรสส์' },
      medium_tank: { en: 'Char B1 bis Heavy-Med', th: 'รถถังชาร์ B1 bis' },
      artillery: { en: 'Canon de 75 mle 1897', th: 'ปืนใหญ่สนาม 75 มม.' },
      air_recon: { en: 'Dewoitine D.520 Wing', th: 'เครื่องบินขับไล่ D.520' },
    },
    buildingLabels: {
      hq: { en: 'Verdun Casemate HQ', th: 'กองบัญชาการปราการแวร์เดิง' },
      supply_depot: { en: 'Maginot Supply Vault', th: 'คลังเสบียงมาฌีโนต์' },
      barracks: { en: 'Caserne Garrison', th: 'ค่ายทหารกาแซร์น' },
      armor_foundry: { en: 'Renault Armor Works', th: 'โรงหล่อเกราะเรโนลต์' },
      artillery_battery: { en: 'Schneider Siege Park', th: 'ฐานปืนใหญ่ชไนเดอร์' },
      bunker: { en: 'Maginot Concrete Blockhouse', th: 'ป้อมปราการคอนกรีตมาฌีโนต์' },
    },
  },
  ITA: {
    id: 'ITA',
    stage: 'stage1_stylized',
    doctrineTag: { en: 'Imperium Secundum & Treaty of Rome', th: 'จักรวรรดิโรมันที่สองและสนธิสัญญาโรม' },
    kitBadge: { en: 'TREATY OF ROME KIT', th: 'ชุดยุทโธปกรณ์สนธิสัญญาโรม' },
    paletteHex: '#65A30D',
    accentHex: '#C29B40',
    unitLabels: {
      infantry: { en: 'Bersaglieri Rifle Squad', th: 'หมู่ทหารราบแบร์ซัลเยรี' },
      anti_tank: { en: 'Cannone da 47/32 AT', th: 'ปืนต่อสู้รถถัง 47/32' },
      mechanized: { en: 'Autoblinda AB 40', th: 'รถหุ้มเกราะเอาโตบลินดา' },
      medium_tank: { en: 'Fiat M11/39 - M13/40', th: 'รถถังกลางเฟียต M13/40' },
      artillery: { en: 'Obice da 100/17 Howitzer', th: 'ปืนใหญ่สนาม 100/17' },
      air_recon: { en: 'Macchi MC.200 Saetta', th: 'เครื่องบินขับไล่ MC.200' },
    },
    buildingLabels: {
      hq: { en: 'Imperium Travertine HQ', th: 'กองบัญชาการจักรวรรดิโรมันใหม่' },
      supply_depot: { en: 'Mediterranean Supply Yard', th: 'คลังเสบียงเมดิเตอร์เรเนียน' },
      barracks: { en: 'Legione Field Barracks', th: 'ค่ายทหารกองพลโรมัน' },
      armor_foundry: { en: 'Fiat-Ansaldo Tank Works', th: 'โรงงานรถถังเฟียต-อันซัลโด' },
      artillery_battery: { en: 'Roman Siege Battery', th: 'ฐานปืนใหญ่โรมัน' },
      bunker: { en: 'Travertine Stone Bunker', th: 'บังเกอร์หินทราเวอร์ทีน' },
    },
  },
  CHI: {
    id: 'CHI',
    stage: 'stage1_stylized',
    doctrineTag: { en: 'Steel Cavalry & Tiangong Palace', th: 'ทหารม้าเหล็กและพระราชวังเทียนกง' },
    kitBadge: { en: 'CHINESE EMPIRE KIT', th: 'ชุดยุทโธปกรณ์จักรวรรดิจีน' },
    paletteHex: '#D4A017',
    accentHex: '#1D4ED8',
    unitLabels: {
      infantry: { en: 'Imperial Guard Rifles', th: 'ทหารราบรักษาพระองค์จักรวรรดิจีน' },
      anti_tank: { en: 'Imperial 37mm Krupp AT', th: 'ปืนต่อสู้รถถังครุปป์จักรวรรดิ' },
      mechanized: { en: 'Steel Cavalry Halftrack', th: 'ยานเกราะทหารม้าเหล็ก' },
      medium_tank: { en: 'Imperial Dragon Tank', th: 'รถถังมังกรจักรวรรดิ' },
      artillery: { en: 'Nanjing 105mm Howitzer', th: 'ปืนใหญ่สนามหนานจิง 105 มม.' },
      air_recon: { en: 'Imperial Hawk III Wing', th: 'ฝูงบินฮอว์ก III จักรวรรดิ' },
    },
    buildingLabels: {
      hq: { en: 'Tiangong Pagoda-Fortress HQ', th: 'กองบัญชาการป้อมเทียนกง' },
      supply_depot: { en: 'Imperial Granary & Depot', th: 'คลังเสบียงหลวงจักรวรรดิ' },
      barracks: { en: 'Nanjing Military Academy', th: 'ค่ายทหารหนานจิง' },
      armor_foundry: { en: 'Steel Cavalry Arsenal', th: 'คลังแสงทหารม้าเหล็ก' },
      artillery_battery: { en: 'Dragon Siege Battery', th: 'กองร้อยปืนใหญ่มังกร' },
      bunker: { en: 'Imperial Bastion Bunker', th: 'ป้อมปราการจักรวรรดิ' },
    },
  },
};

/**
 * Cultural, historical, and bloc inheritance mapping for all 46 Secondary,
 * Major, and Minor playable nations in FuyukiVerse 1935.
 */
export const NATION_ART_INHERITANCE: Record<string, MajorArtFactionId> = {
  // Great Powers (self)
  DEU: 'DEU',
  GBR: 'GBR',
  RUS: 'RUS',
  JPN: 'JPN',
  USA: 'USA',
  FRA: 'FRA',
  ITA: 'ITA',
  CHI: 'CHI',

  // Commonwealth / IFN / British sphere -> GBR
  CAN: 'GBR',
  IND: 'GBR',
  AUS: 'GBR',
  ZAF: 'GBR',
  NZL: 'GBR',
  MMR: 'GBR',
  MYS: 'GBR',
  PAL: 'GBR',
  NPL: 'GBR',
  BTN: 'GBR',
  HEJ: 'GBR',

  // Eurasian Union / Eastern sphere -> RUS
  POL: 'RUS',
  TUR: 'RUS',
  BGR: 'RUS',
  ROU: 'RUS',
  FIN: 'RUS',
  IRQ: 'RUS',
  AFG: 'RUS',
  IRN: 'RUS',

  // Central & Northern Europe -> DEU
  NOR: 'DEU',
  SWE: 'DEU',
  CHE: 'DEU',
  HUN: 'DEU',

  // Western Europe & Francosphere -> FRA
  BNL: 'FRA',
  PRT: 'FRA',
  INC: 'FRA',

  // Treaty of Rome / Mediterranean / Balkans -> ITA
  ESP: 'ITA',
  BIH: 'ITA',
  SRB: 'ITA',
  GRC: 'ITA',

  // Americas -> USA
  MEX: 'USA',
  BRZ: 'USA',
  BOL: 'USA',
  UCA: 'USA',
  CAR: 'USA',
  CRI: 'USA',
  PAN: 'USA',
  COL: 'USA',
  VEN: 'USA',
  ECU: 'USA',
  CHL: 'USA',
  ARG: 'USA',
  URY: 'USA',
  PRY: 'USA',

  // East & Southeast Asia -> JPN
  MNG: 'JPN',
  THA: 'JPN',
};

const BLOC_FALLBACK_ART: Record<BlocId, FactionArtSetId> = {
  ATO: 'GBR',
  IFN: 'GBR',
  EURASIAN_UNION: 'RUS',
  TREATY_OF_ROME: 'ITA',
  AUF: 'JPN',
  NON_ALIGNED: 'universal',
};

export function isMajorArtFaction(factionId: FactionId): factionId is MajorArtFactionId {
  return (MAJOR_ART_FACTIONS as readonly string[]).includes(factionId);
}

/**
 * Resolves any of the 54 playable FuyukiVerse nations to its visual art set ID.
 * All 8 Great Powers resolve to their own unique set; secondary and minor nations
 * inherit deterministically by cultural/bloc lineage.
 */
export function resolveFactionArtSet(factionId: FactionId): FactionArtSetId {
  const mapped = NATION_ART_INHERITANCE[factionId];
  if (mapped) return mapped;
  const fac = FACTIONS[factionId];
  if (fac) return BLOC_FALLBACK_ART[fac.blocId] ?? 'universal';
  return 'universal';
}

export function getUniversalBuildingSpriteUrl(kind: BuildingKind): string {
  const navalAirSlug = NAVAL_AIR_BUILDING_SLUGS[kind];
  if (navalAirSlug) return `./sprites/bld_${navalAirSlug}.png`;
  return `./sprites/bld_${BUILDING_SPRITE_SLUGS[kind as CoreBuildingKind]}.png`;
}

export function getUniversalUnitSpriteUrl(kind: UnitKind): string {
  const navalAirSlug = NAVAL_AIR_UNIT_SLUGS[kind];
  if (navalAirSlug) return `./sprites/unit_${navalAirSlug}.png`;
  return `./sprites/unit_${UNIT_SPRITE_SLUGS[kind as CoreUnitKind]}.png`;
}

export function getBuildingSpriteUrl(factionId: FactionId, kind: BuildingKind): string {
  const navalAirSlug = NAVAL_AIR_BUILDING_SLUGS[kind];
  if (navalAirSlug) return `./sprites/bld_${navalAirSlug}.webp`;
  const artSet = resolveFactionArtSet(factionId);
  if (artSet === 'universal') return getUniversalBuildingSpriteUrl(kind);
  return `./sprites/factions/${artSet.toLowerCase()}/bld_${BUILDING_SPRITE_SLUGS[kind as CoreBuildingKind]}.webp`;
}

export function getUnitSpriteUrl(factionId: FactionId, kind: UnitKind): string {
  const navalAirSlug = NAVAL_AIR_UNIT_SLUGS[kind];
  if (navalAirSlug) return `./sprites/unit_${navalAirSlug}.webp`;
  const artSet = resolveFactionArtSet(factionId);
  if (artSet === 'universal') return getUniversalUnitSpriteUrl(kind);
  return `./sprites/factions/${artSet.toLowerCase()}/unit_${UNIT_SPRITE_SLUGS[kind as CoreUnitKind]}.webp`;
}

export function getFactionArtMeta(factionId: FactionId): FactionArtMetadata | null {
  const artSet = resolveFactionArtSet(factionId);
  if (artSet === 'universal') return null;
  return FACTION_ART_METADATA[artSet];
}

export function getFactionUnitLabel(factionId: FactionId, kind: UnitKind): BilingualText | null {
  const meta = getFactionArtMeta(factionId);
  if (!meta) return null;
  return (meta.unitLabels as Partial<Record<UnitKind, BilingualText>>)[kind] ?? null;
}

export function getFactionBuildingLabel(factionId: FactionId, kind: BuildingKind): BilingualText | null {
  const meta = getFactionArtMeta(factionId);
  if (!meta) return null;
  return (meta.buildingLabels as Partial<Record<BuildingKind, BilingualText>>)[kind] ?? null;
}

export function getAllFactionSpritePaths(): string[] {
  const paths: string[] = [];
  for (const fac of MAJOR_ART_FACTIONS) {
    const dir = fac.toLowerCase();
    for (const slug of Object.values(BUILDING_SPRITE_SLUGS)) {
      paths.push(`sprites/factions/${dir}/bld_${slug}.webp`);
    }
    for (const slug of Object.values(UNIT_SPRITE_SLUGS)) {
      paths.push(`sprites/factions/${dir}/unit_${slug}.webp`);
    }
  }
  return paths;
}
