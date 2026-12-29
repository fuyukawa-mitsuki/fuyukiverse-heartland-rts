import { BilingualText } from './i18n';
import { PowerTier, SHEET_NATIONS, SheetNationSeed } from './sheetNations';
import { THAI_NATION_NAMES } from './thaiNationNames';

export type FactionId = string;
export type FactionTier = PowerTier;
export type BlocId = 'ATO' | 'IFN' | 'EURASIAN_UNION' | 'TREATY_OF_ROME' | 'AUF' | 'NON_ALIGNED';

export interface BlocDefinition {
  id: BlocId;
  name: BilingualText;
  motto: BilingualText;
  hq: BilingualText;
  color: string;
  hexColor: number;
}

export interface NationalIdea {
  id: string;
  name: BilingualText;
  description: BilingualText;
  modifiers: {
    industryBonus?: number;
    manpowerBonus?: number;
    oilBonus?: number;
    ppGainBonus?: number;
    combatAttackBonus?: number;
    combatDefenseBonus?: number;
    researchSpeedBonus?: number;
  };
}

export interface FactionMilitaryProfile {
  /** Global 1935 military rank (#1..#54) from Military Equipment sheet */
  rank: number;
  armyPersonnel: number;
  /** Regular active divisions (12,000 troops/div) */
  armyDivisions: number;
  /** Army specialized force personnel (e.g. Gurkhas, Marines, Airborne) */
  specializedForce: number;
  /** Maximum recruitable reserve manpower */
  maxReserves: number;
  /** Supply-line motorization ratio (0.0..0.9) */
  motorizedSupply: number;
  /** Exact tanks in service (0..2,080) */
  tanks: number;
  /** Exact naval vessels in service (0..198) */
  navyVessels: number;
  /** Exact aircraft in service (0..1,920) */
  aircraft: number;
  armyPwr: number;
  navyPwr: number;
  airPwr: number;
  /** Canonical Day-1 Grand Strategy total units (1935 Battalion/Wing scale with 1-militia floor) */
  totalInfantryDivs: number;
  totalArmorBattalions: number;
  totalArtilleryRegiments: number;
  totalAirWings: number;
  /** Target Day-1 frontier corps count (1..12) */
  corpsCount: number;
}

export interface FactionDefinition {
  id: FactionId;
  playable: boolean;
  tier: FactionTier;
  regime: string;
  personnel: number;
  pwrIndx: number;
  military: FactionMilitaryProfile;
  name: BilingualText;
  shortName: BilingualText;
  capitalId: string;
  capitalName: BilingualText;
  blocId: BlocId;
  color: string;
  hexColor: number;
  accentColor: string;
  flagEmoji: string;
  leader: BilingualText;
  summary: BilingualText;
  startingResources: {
    industry: number;
    manpower: number;
    oil: number;
    politicalPower: number;
  };
  ideas: NationalIdea[];
  specialAbility: {
    id: string;
    name: BilingualText;
    description: BilingualText;
    cooldownSec: number;
    type: 'artillery_barrage' | 'blitz_charge' | 'air_strike' | 'fortify_line' | 'cipher_reveal';
  };
}

export const BLOCS: Record<BlocId, BlocDefinition> = {
  ATO: {
    id: 'ATO',
    name: { en: 'Atlantic Treaty Organization (ATO)', th: 'องค์การสนธิสัญญาการป้องกันแห่งแอตแลนติก (ATO)' },
    motto: { en: 'United Across the Atlantic Against Eastern Hegemony', th: 'มิตรไมตรีข้ามมหาสมุทรต้านภัยคุกคามบูรพา' },
    hq: { en: 'London / Antwerp', th: 'ลอนดอน / แอนต์เวิร์ป' },
    color: '#2563EB',
    hexColor: 0x2563eb,
  },
  IFN: {
    id: 'IFN',
    name: { en: 'Imperial Federation of Nations (IFN)', th: 'สหพันธ์ประชาชาติจักรวรรดิ (IFN)' },
    motto: { en: 'Nemo me Impune Lacessit', th: 'ผู้ใดหาญกล้าท้าทาย ย่อมมิอาจรอดพ้นทัณฑ์' },
    hq: { en: 'London', th: 'ลอนดอน' },
    color: '#DC2626',
    hexColor: 0xdc2626,
  },
  EURASIAN_UNION: {
    id: 'EURASIAN_UNION',
    name: { en: 'Eurasian Union (EU)', th: 'สหภาพยูเรเซีย (Евразийский союз)' },
    motto: { en: 'Eurasian Unite!', th: 'ยูเรเซียจงเป็นหนึ่งเดียว!' },
    hq: { en: 'Petrograd', th: 'เปโตรกราด' },
    color: '#15803D',
    hexColor: 0x15803d,
  },
  TREATY_OF_ROME: {
    id: 'TREATY_OF_ROME',
    name: { en: 'Treaty of Rome (TR)', th: 'สนธิสัญญาแห่งโรม (Imperium Secundum)' },
    motto: { en: 'Roma nostra est, Imperium Secundum est', th: 'โรมเป็นของเรา จักรวรรดิที่สองบังเกิดแล้ว' },
    hq: { en: 'Rome', th: 'โรม' },
    color: '#65A30D',
    hexColor: 0x65a30d,
  },
  AUF: {
    id: 'AUF',
    name: { en: 'Asian United Front (AUF)', th: 'แนวร่วมเอเชีย (大東亜共栄圏)' },
    motto: { en: 'Asia for the Asiatics!', th: 'เอเชียเพื่อชาวเอเชีย!' },
    hq: { en: 'Tokyo / Hiroshima', th: 'โตเกียว / ฮิโรชิมะ' },
    color: '#EA580C',
    hexColor: 0xea580c,
  },
  NON_ALIGNED: {
    id: 'NON_ALIGNED',
    name: { en: 'Non-Aligned / Independent', th: 'ไม่ฝักใฝ่ฝ่ายใด / เอกราช' },
    motto: { en: 'Sovereignty & Self-Determination', th: 'อธิปไตยและสิทธิในการกำหนดตนเอง' },
    hq: { en: 'Independent', th: 'อิสระ' },
    color: '#64748B',
    hexColor: 0x64748b,
  },
};

const CUSTOM_GREAT_POWER_IDEAS: Record<string, NationalIdea[]> = {
  GBR: [
    {
      id: 'gbr_prometheus',
      name: { en: 'Project: Prometheus', th: 'โครงการโพรมีทีอุส' },
      description: { en: 'State-backed scientific revolution accelerating Hard & Soft Tech.', th: 'โครงการปฏิวัติวิทยาศาสตร์ เร่งความเร็วการวิจัยเทคโนโลยีขั้นสูง' },
      modifiers: { researchSpeedBonus: 0.25, industryBonus: 0.1 },
    },
    {
      id: 'gbr_per_ardua',
      name: { en: 'Per Ardua ad Astra', th: 'ก้าวข้ามอุปสรรคสู่ดวงดาว' },
      description: { en: 'Imperial Federation Air Force doctrine.', th: 'หลักนิยมกองทัพอากาศแห่งสหพันธ์จักรวรรดิ' },
      modifiers: { combatAttackBonus: 0.1, ppGainBonus: 0.1 },
    },
  ],
  DEU: [
    {
      id: 'deu_ruhr',
      name: { en: 'Ruhr Heavy Industry & Atlantropa', th: 'อุตสาหกรรมรูห์รและแอตแลนโทรปา' },
      description: { en: 'Precision engineering and Hermann Sörgel’s megastructure vision.', th: 'วิศวกรรมเยอรมันและวิสัยทัศน์แอตแลนโทรปา' },
      modifiers: { industryBonus: 0.2, researchSpeedBonus: 0.15, combatAttackBonus: 0.12 },
    },
  ],
  FRA: [
    {
      id: 'fra_monde_blanc',
      name: { en: 'Monde Blanc & Bastion of Verdun', th: 'โครงการโลกสีขาวและปราการแวร์เดิง' },
      description: { en: '500M-franc atomic project and Marshal Pétain’s defensive mastery.', th: 'โครงการปรมาณู 500 ล้านฟรังก์และยุทธศาสตร์ตั้งรับของจอมพลเปแต็ง' },
      modifiers: { researchSpeedBonus: 0.2, combatDefenseBonus: 0.18 },
    },
  ],
  RUS: [
    {
      id: 'rus_new_ages',
      name: { en: 'Russian New Ages & Rise of Submarines', th: 'ยุคสมัยใหม่แห่งรัสเซียและกองเรือดำน้ำ' },
      description: { en: 'Eurasian Heartland mobilization (1.84M active personnel).', th: 'กำลังพลมหาศาล 1.84 ล้านนายและทรัพยากรยูเรเซีย' },
      modifiers: { manpowerBonus: 0.25, oilBonus: 0.2, combatAttackBonus: 0.08 },
    },
  ],
  ITA: [
    {
      id: 'ita_roma',
      name: { en: 'Roma Invicta (Imperium Secundum)', th: 'โรมันไร้พ่าย (จักรวรรดิโรมันที่สอง)' },
      description: { en: 'Relentless Mediterranean & East African expansionism.', th: 'การขยายอำนาจในเมดิเตอร์เรเนียนและแอฟริกาตะวันออก' },
      modifiers: { combatAttackBonus: 0.15, ppGainBonus: 0.15, manpowerBonus: 0.12 },
    },
  ],
  JPN: [
    {
      id: 'jpn_shinsekai',
      name: { en: 'New World (新世界) & Reign of the IJN', th: 'โลกใหม่ (新世界) และยุคเรืองอำนาจราชนาวี' },
      description: { en: 'Shūmei Ōkawa’s manifesto & 60% naval defense budget.', th: 'อุดมการณ์สร้างโลกใหม่แห่งเอเชียและงบกลาโหมราชนาวีร้อยละ 60' },
      modifiers: { ppGainBonus: 0.3, combatAttackBonus: 0.14 },
    },
  ],
  CHI: [
    {
      id: 'chi_steel_cavalry',
      name: { en: 'Steel Cavalry & Tiangong Palace', th: 'ทหารม้าเหล็กและพระราชวังเทียนกง' },
      description: { en: 'General Erwin Rommel’s mechanized doctrine in the Chinese Empire.', th: 'หลักนิยมยานเกราะของนายพลแอร์วีน รอมเมลในจักรวรรดิจีน' },
      modifiers: { combatAttackBonus: 0.16, combatDefenseBonus: 0.15, manpowerBonus: 0.2 },
    },
  ],
  USA: [
    {
      id: 'usa_pax',
      name: { en: 'Pax Americana & Dönitz Carrier Fleet', th: 'Pax Americana และกองเรือบรรทุกเครื่องบินเดอนิทซ์' },
      description: { en: 'Unrivaled industrial power guided by Karl Dönitz & Oppenheimer.', th: 'อุตสาหกรรมอันดับหนึ่งของโลกพร้อมเดอนิทซ์และออปเพนไฮเมอร์' },
      modifiers: { industryBonus: 0.25, oilBonus: 0.25, researchSpeedBonus: 0.15 },
    },
  ],
};

function computeTargetCorpsCount(totalInfantryDivs: number): number {
  if (totalInfantryDivs <= 4) return 1;
  if (totalInfantryDivs <= 10) return 2;
  if (totalInfantryDivs <= 14) return 3;
  if (totalInfantryDivs <= 18) return 4;
  if (totalInfantryDivs <= 26) return 5;
  if (totalInfantryDivs <= 34) return 6;
  if (totalInfantryDivs <= 42) return 7;
  if (totalInfantryDivs <= 50) return 8;
  if (totalInfantryDivs <= 58) return 9;
  if (totalInfantryDivs <= 72) return 10;
  if (totalInfantryDivs <= 95) return 11;
  return 12;
}

function buildFaction(seed: SheetNationSeed): FactionDefinition {
  const hexColor = parseInt(seed.color.replace('#', ''), 16);
  const scale = Math.max(0.25, Math.min(2.2, seed.pwrIndx / 1000000));
  const thEntry = THAI_NATION_NAMES[seed.id];
  const nameTh = thEntry?.name ?? seed.nameEn;
  const shortTh = thEntry?.shortName ?? seed.shortEn;
  const capitalTh = thEntry?.capital ?? seed.capitalName;

  // Canonical 1935 Battalion/Wing scale with 1-militia minimum floor for 0-army nations (PRY, ECU)
  const rawTotalDivs = seed.armyDivisions + seed.specializedForce / 12000;
  const totalInfantryDivs = Math.max(1, Math.round(rawTotalDivs));
  const totalArmorBattalions = seed.tanks > 0 ? Math.max(1, Math.round(seed.tanks / 40)) : 0;
  const totalArtilleryRegiments =
    rawTotalDivs >= 1
      ? Math.max(1, Math.round(rawTotalDivs * (0.22 + seed.motorizedSupply * 0.14)))
      : 0;
  const totalAirWings = seed.aircraft > 0 ? Math.max(1, Math.round(seed.aircraft / 50)) : 0;
  const corpsCount = computeTargetCorpsCount(totalInfantryDivs);

  const military: FactionMilitaryProfile = {
    rank: seed.militaryRank,
    armyPersonnel: seed.armyPersonnel,
    armyDivisions: seed.armyDivisions,
    specializedForce: seed.specializedForce,
    maxReserves: seed.maxReserves,
    motorizedSupply: seed.motorizedSupply,
    tanks: seed.tanks,
    navyVessels: seed.navyVessels,
    aircraft: seed.aircraft,
    armyPwr: seed.armyPwr,
    navyPwr: seed.navyPwr,
    airPwr: seed.airPwr,
    totalInfantryDivs,
    totalArmorBattalions,
    totalArtilleryRegiments,
    totalAirWings,
    corpsCount,
  };

  // Reserve-scaled starting manpower (CHI 67.9M, IND 55.7M, RUS 20.5M >> BTN 20k, PRY 150k)
  const reserveFactor = seed.maxReserves > 0 ? Math.log10(seed.maxReserves / 20000 + 1) : 0;
  const startingManpower = Math.max(90, Math.round(95 + reserveFactor * 165 + (seed.personnel / 1800000) * 280));

  const abilityType =
    seed.navyPwr > seed.armyPwr * 0.75
      ? 'air_strike'
      : seed.regime.includes('Dictatorship') || seed.id === 'CHI'
        ? 'blitz_charge'
        : seed.tier === 'minor_power'
          ? 'fortify_line'
          : 'artillery_barrage';

  const ideas: NationalIdea[] = CUSTOM_GREAT_POWER_IDEAS[seed.id] ?? [
    {
      id: `${seed.id.toLowerCase()}_regime`,
      name: { en: `${seed.regime} Doctrine`, th: `หลักนิยม ${seed.regime}` },
      description: {
        en: `1935 canonical statecraft of ${seed.nameEn} (Active Personnel: ${seed.personnel.toLocaleString()}).`,
        th: `โครงสร้างรัฐปี 1935 ของ${nameTh} (กำลังพลประจำการ ${seed.personnel.toLocaleString()} นาย)`,
      },
      modifiers: {
        industryBonus: seed.tier === 'secondary_power' ? 0.12 : 0.08,
        combatDefenseBonus: 0.1,
        ppGainBonus: 0.1,
      },
    },
  ];

  return {
    id: seed.id,
    playable: true,
    tier: seed.tier,
    regime: seed.regime,
    personnel: seed.personnel,
    pwrIndx: seed.pwrIndx,
    military,
    name: { en: seed.nameEn, th: nameTh },
    shortName: { en: seed.shortEn, th: shortTh },
    capitalId: seed.capitalId,
    capitalName: { en: seed.capitalName, th: capitalTh },
    blocId: seed.blocId,
    color: seed.color,
    hexColor,
    accentColor: '#111111',
    flagEmoji: seed.id,
    leader: { en: `${seed.capitalName} • ${seed.regime}`, th: `${capitalTh} • ${seed.regime}` },
    summary: {
      en: `${seed.regime} headquartered in ${seed.capitalName}. Rank #${seed.militaryRank} Military: ${seed.armyDivisions} divs · ${seed.tanks.toLocaleString()} tanks · ${seed.aircraft.toLocaleString()} aircraft · ${seed.navyVessels} ships.`,
      th: `ระบอบ ${seed.regime} เมืองหลวง${capitalTh} • อันดับกำลังรบ #${seed.militaryRank}: ${seed.armyDivisions} กองพล · รถถัง ${seed.tanks.toLocaleString()} · เครื่องบิน ${seed.aircraft.toLocaleString()} · เรือรบ ${seed.navyVessels} ลำ`,
    },
    startingResources: {
      industry: Math.round(240 + scale * 220),
      manpower: startingManpower,
      oil: Math.round(120 + scale * 180),
      politicalPower: seed.tier === 'great_power' ? 135 : seed.tier === 'secondary_power' ? 105 : 85,
    },
    ideas,
    specialAbility: {
      id: `${seed.id.toLowerCase()}_ability`,
      name: {
        en:
          abilityType === 'air_strike'
            ? `${seed.shortEn} Naval-Air Strike`
            : abilityType === 'blitz_charge'
              ? `${seed.shortEn} Shock Blitz`
              : abilityType === 'fortify_line'
                ? `${seed.shortEn} National Bastion`
                : `${seed.shortEn} Heavy Barrage`,
        th:
          abilityType === 'air_strike'
            ? `ฝูงบินโจมตี${shortTh}`
            : abilityType === 'blitz_charge'
              ? `จู่โจมสายฟ้าแลบ${shortTh}`
              : abilityType === 'fortify_line'
                ? `ปราการป้องกัน${shortTh}`
                : `ระดมยิงปืนใหญ่${shortTh}`,
      },
      description: {
        en: 'Tactical command ability on the 2D isometric battlefield.',
        th: 'ความสามารถสั่งการพิเศษในสนามรบไอโซเมตริก',
      },
      cooldownSec: 38,
      type: abilityType,
    },
  };
}

export const FACTIONS: Record<string, FactionDefinition> = Object.fromEntries(
  SHEET_NATIONS.map((seed) => [seed.id, buildFaction(seed)])
);

export const ALL_FACTION_IDS: FactionId[] = SHEET_NATIONS.map((s) => s.id);
export const PLAYABLE_FACTIONS: FactionId[] = ALL_FACTION_IDS;
