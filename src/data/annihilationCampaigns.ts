import { FactionId } from './factions';
import { BilingualText } from './i18n';
import { BiomeType } from './worldMap';
import type {
  AnnihilationCampaignId,
  BuildingKind,
  TacticalVictoryMode,
  UnitKind,
} from '../engine/tactical/tacticalTypes';
import type {
  AiDifficulty,
  TacticalBattleConfig,
  TacticalMapPreset,
} from '../store/gameStore';

export interface ForceComposition {
  infantry: number;
  armor: number;
  artillery: number;
  airSupport: number;
}

export interface AnnihilationMissionDef {
  id: string;
  code: string;
  campaignId: AnnihilationCampaignId;
  order: number; // 1..5
  title: BilingualText;
  theater: BilingualText;
  briefing: BilingualText;
  objectiveSummary: BilingualText;
  enemyCommander: BilingualText;
  playerFaction: FactionId;
  enemyFaction: FactionId;
  biome: BiomeType;
  mapPreset: TacticalMapPreset;
  victoryMode: Exclude<TacticalVictoryMode, 'legacy_hybrid'>;
  recommendedDifficulty: AiDifficulty;
  seed: number;
  fortLevel: number;
  startingReqBonus: number;
  startingTickets?: number;
  surviveDurationSec?: number;
  targetBuildingKinds?: BuildingKind[];
  enemyBonusBuildings?: Array<{ kind: BuildingKind; gx: number; gy: number }>;
  playerStartingForce: ForceComposition;
  enemyStartingForce: ForceComposition;
}

export interface AnnihilationCampaignDef {
  id: AnnihilationCampaignId;
  order: number;
  factionId: FactionId;
  accentColor: string;
  title: BilingualText;
  subtitle: BilingualText;
  motto: BilingualText;
  overview: BilingualText;
  missions: AnnihilationMissionDef[];
}

const ALL_CAMPAIGN_UNITS: UnitKind[] = [
  'infantry',
  'anti_tank',
  'mechanized',
  'medium_tank',
  'artillery',
  'air_recon',
];

export const ANNIHILATION_CAMPAIGNS: AnnihilationCampaignDef[] = [
  {
    id: 'imperial',
    order: 1,
    factionId: 'GBR',
    accentColor: '#C94A4A',
    title: {
      en: 'IMPERIAL CAMPAIGN',
      th: 'แคมเปญจักรวรรดิอังกฤษ (IMPERIAL)',
    },
    subtitle: {
      en: 'Imperial Federation of Nations & ATO Coalition',
      th: 'สหพันธ์ประชาชาติจักรวรรดิ และพันธมิตร ATO',
    },
    motto: {
      en: 'Nemo me Impune Lacessit — Hold the Heartland Line',
      th: 'ผู้ใดหาญกล้าท้าทาย ย่อมมิอาจรอดพ้นทัณฑ์',
    },
    overview: {
      en: 'Command British Imperial & ATO task forces from the Scheldt river crossings and Levant arsenals to the winter battlements of Petrograd.',
      th: 'บัญชาการกองกำลังจักรวรรดิอังกฤษและพันธมิตร ATO ตั้งแต่สมรภูมิข้ามแม่น้ำเชลดต์และคลังอาวุธเลแวนต์ จนถึงป้อมปราการฤดูหนาวเปโตรกราด',
    },
    missions: [
      {
        id: 'imp_01',
        code: 'I-01',
        campaignId: 'imperial',
        order: 1,
        title: { en: 'Channel Shield', th: 'โล่แห่งช่องแคบ' },
        theater: { en: 'Antwerp Bridgehead, Low Countries', th: 'หัวหาดแอนต์เวิร์ป กลุ่มประเทศแผ่นดินต่ำ' },
        briefing: {
          en: 'German Reichswehr spearheads have seized the eastern Scheldt ferries during an unannounced border exercise. Deploy the Imperial Expeditionary Vanguard and secure the three 1935 observation relay towers before Berlin locks the estuary.',
          th: 'หัวหอกไรชส์แวร์เยอรมันเข้ายึดท่าเรือข้ามฟากฝั่งตะวันออกของแม่น้ำเชลดต์ นำกองหน้าจักรวรรดิเข้ายึดหอคอยชัยชนะทั้ง 3 แห่งเพื่อคุมปากแม่น้ำก่อนที่เบอร์ลินจะปิดล้อมเส้นทางเสบียง',
        },
        objectiveSummary: {
          en: 'Capture & hold a majority of the 3 Scheldt Victory Towers to drain enemy VP from 1,000 to 0.',
          th: 'ยึดครองหอคอยชัยชนะทั้ง 3 แห่งในแนวรบเชลดต์เพื่อลดคะแนนชัยชนะของศัตรูจาก 1,000 ให้เหลือ 0',
        },
        enemyCommander: { en: 'Gen. Walther von Reichenau (DEU)', th: 'พล.อ. วัลเทอร์ ฟอน ไรเชอเนา (DEU)' },
        playerFaction: 'GBR',
        enemyFaction: 'DEU',
        biome: 'plains',
        mapPreset: 'river_crossing',
        victoryMode: 'victory_tower',
        recommendedDifficulty: 'recruit',
        seed: 193501,
        fortLevel: 1,
        startingReqBonus: 140,
        startingTickets: 1000,
        playerStartingForce: { infantry: 5, armor: 2, artillery: 1, airSupport: 1 },
        enemyStartingForce: { infantry: 4, armor: 1, artillery: 1, airSupport: 0 },
      },
      {
        id: 'imp_02',
        code: 'I-02',
        campaignId: 'imperial',
        order: 2,
        title: { en: 'Levant Arsenal', th: 'คลังแสงแห่งเลแวนต์' },
        theater: { en: 'Jerusalem–Hejaz Desert Corridor', th: 'แนวทะเลทรายเยรูซาเล็ม–ฮิญาซ' },
        briefing: {
          en: 'Hejaz-Nejd desert batteries have fortified the railway approaches toward the Suez pipeline. Imperial desert columns must infiltrate the dunes and demolish every hostile Artillery Battery and Supply Depot.',
          th: 'กองปืนใหญ่ทะเลทรายฮิญาซ-เนจด์ตั้งแนวป้อมปราการขวางเส้นทางรถไฟสู่คลองสุเอซ นำขบวนยานเกราะจักรวรรดิเข้าบุกทำลายฐานปืนใหญ่และคลังเสบียงของข้าศึกทั้งหมด',
        },
        objectiveSummary: {
          en: 'Sabotage all designated Hejaz Artillery Batteries & Supply Depots while keeping Imperial HQ intact.',
          th: 'ทำลายฐานปืนใหญ่และคลังเสบียงของฮิญาซทั้งหมด พร้อมรักษาศูนย์บัญชาการหลักของคุณไว้',
        },
        enemyCommander: { en: 'Emir Faisal al-Saud (HEJ)', th: 'เจ้าชายไฟซาล อัล-ซะอูด (HEJ)' },
        playerFaction: 'GBR',
        enemyFaction: 'HEJ',
        biome: 'desert',
        mapPreset: 'open_steppe',
        victoryMode: 'destroy_structures',
        recommendedDifficulty: 'commander',
        seed: 193502,
        fortLevel: 1,
        startingReqBonus: 160,
        targetBuildingKinds: ['artillery_battery', 'supply_depot'],
        enemyBonusBuildings: [
          { kind: 'artillery_battery', gx: 40, gy: 14 },
          { kind: 'artillery_battery', gx: 44, gy: 24 },
          { kind: 'supply_depot', gx: 36, gy: 18 },
        ],
        playerStartingForce: { infantry: 4, armor: 3, artillery: 1, airSupport: 1 },
        enemyStartingForce: { infantry: 4, armor: 2, artillery: 2, airSupport: 0 },
      },
      {
        id: 'imp_03',
        code: 'I-03',
        campaignId: 'imperial',
        order: 3,
        title: { en: 'Mediterranean Crucible', th: 'เบ้าหลอมเมดิเตอร์เรเนียน' },
        theater: { en: 'Tripoli Coastal Fortress, Libya', th: 'ป้อมชายฝั่งตริโปลี ลิเบีย' },
        briefing: {
          en: 'Treaty of Rome legions have fortified the harbor districts of Tripoli with interlocking bunkers and mobile tankettes. Leave no stronghold standing: sweep the fog of war and eliminate every single Roman structure and unit.',
          th: 'กองทัพสนธิสัญญาแห่งโรมเสริมแนวบังเกอร์และรถถังเบาครอบคลุมท่าเรือตริโปลี ลาดตระเวนผ่านหมอกสงครามและกวาดล้างฐานทัพพร้อมกำลังพลโรมันให้สิ้นซาก 100%',
        },
        objectiveSummary: {
          en: 'Strict Fog-of-War Total Annihilation: destroy 100% of Italian buildings and 100% of enemy units.',
          th: 'ทำลายล้างสมบูรณ์แบบ (หมอกสงครามเข้มงวด): ทำลายสิ่งปลูกสร้างและยูนิตอิตาลีทั้งหมด 100%',
        },
        enemyCommander: { en: 'Marshal Rodolfo Graziani (ITA)', th: 'จอมพล โรดอลโฟ กราซีอานี (ITA)' },
        playerFaction: 'GBR',
        enemyFaction: 'ITA',
        biome: 'desert',
        mapPreset: 'urban_fortress',
        victoryMode: 'annihilation',
        recommendedDifficulty: 'commander',
        seed: 193503,
        fortLevel: 2,
        startingReqBonus: 180,
        playerStartingForce: { infantry: 5, armor: 3, artillery: 2, airSupport: 1 },
        enemyStartingForce: { infantry: 5, armor: 2, artillery: 2, airSupport: 1 },
      },
      {
        id: 'imp_04',
        code: 'I-04',
        campaignId: 'imperial',
        order: 4,
        title: { en: 'Bastion of Flanders', th: 'ป้อมปราการฟลานเดอร์ส' },
        theater: { en: 'Verdun–Lille Frontier, Western Europe', th: 'แนวพรมแดนแวร์เดิง–ลีลล์ ยุโรปตะวันตก' },
        briefing: {
          en: 'Following a diplomatic rupture in Paris, French heavy armor is pushing across the river bridges toward our forward command. Construct defensive bunkers, anchor anti-tank guns, and hold the Imperial HQ for 180 seconds until Channel reinforcements arrive.',
          th: 'หลังวิกฤตการทูตที่ปารีส กองพันรถถังหนักฝรั่งเศสกำลังรุกข้ามสะพานมุ่งหน้าสู่ฐานบัญชาการ สร้างบังเกอร์และปืนต่อต้านรถถังเพื่อตรึงแนวรับให้ครบ 180 วินาทีจนกว่ากำลังหนุนจะมาถึง',
        },
        objectiveSummary: {
          en: 'Hold the Imperial Command HQ intact for 180 seconds against relentless French armored waves.',
          th: 'รักษาศูนย์บัญชาการจักรวรรดิให้ปลอดภัยเป็นเวลา 180 วินาที ท่ามกลางคลื่นรถถังฝรั่งเศส',
        },
        enemyCommander: { en: 'Gen. Maurice Gamelin (FRA)', th: 'พล.อ. มอริส กาเมอแลง (FRA)' },
        playerFaction: 'GBR',
        enemyFaction: 'FRA',
        biome: 'urban',
        mapPreset: 'river_crossing',
        victoryMode: 'hold_the_line',
        recommendedDifficulty: 'commander',
        seed: 193504,
        fortLevel: 2,
        startingReqBonus: 220,
        surviveDurationSec: 180,
        playerStartingForce: { infantry: 5, armor: 2, artillery: 2, airSupport: 1 },
        enemyStartingForce: { infantry: 6, armor: 3, artillery: 2, airSupport: 1 },
      },
      {
        id: 'imp_05',
        code: 'I-05',
        campaignId: 'imperial',
        order: 5,
        title: { en: 'Project Prometheus', th: 'ปฏิบัติการโพรมีธีอุส' },
        theater: { en: 'Petrograd Forward Citadel, Heartland', th: 'ป้อมปราการหน้าเปโตรกราด ดินแดนฮาร์ทแลนด์' },
        briefing: {
          en: 'The decisive clash for the Heartland. Eurasian Union armored corps guard the frozen citadel outside Petrograd. Break their layered defenses with combined arms and obliterate the Eurasian Command HQ.',
          th: 'ศึกตัดสินแห่งฮาร์ทแลนด์ กองทัพยานเกราะสหภาพยูเรเซียคุ้มกันป้อมน้ำแข็งหน้าเปโตรกราด บุกทะลวงแนวป้องกันด้วยกำลังรบผสมและทำลายศูนย์บัญชาการใหญ่ของยูเรเซียให้ราบคาบ',
        },
        objectiveSummary: {
          en: 'Decapitation Strike: breach the winter citadel and destroy the Eurasian Command HQ.',
          th: 'โจมตีตัดหัวบัญชาการ: บุกทะลวงป้อมฤดูหนาวและทำลายศูนย์บัญชาการใหญ่สหภาพยูเรเซีย',
        },
        enemyCommander: { en: 'Marshal Mikhail Tukhachevsky (RUS)', th: 'จอมพล มิคาอิล ตูคาเชฟสกี (RUS)' },
        playerFaction: 'GBR',
        enemyFaction: 'RUS',
        biome: 'snow',
        mapPreset: 'urban_fortress',
        victoryMode: 'destroy_hq',
        recommendedDifficulty: 'marshal',
        seed: 193505,
        fortLevel: 3,
        startingReqBonus: 240,
        playerStartingForce: { infantry: 5, armor: 4, artillery: 2, airSupport: 2 },
        enemyStartingForce: { infantry: 6, armor: 4, artillery: 2, airSupport: 1 },
      },
    ],
  },
  {
    id: 'eurasian',
    order: 2,
    factionId: 'RUS',
    accentColor: '#2E7D52',
    title: {
      en: 'EURASIAN CAMPAIGN',
      th: 'แคมเปญยูเรเซีย (EURASIAN)',
    },
    subtitle: {
      en: 'Russian Federation & Eurasian Union',
      th: 'สหพันธรัฐรัสเซีย และสหภาพยูเรเซีย',
    },
    motto: {
      en: 'Eurasian Unite! — Steel Across the Heartland',
      th: 'ยูเรเซียจงเป็นหนึ่งเดียว! — เหล็กกล้าข้ามแดนฮาร์ทแลนด์',
    },
    overview: {
      en: 'Lead Eurasian Union armies from the 60-kilometer Mongolian border stand-off through the Vistula corridor and Anatolian passes to the Elbe.',
      th: 'นำทัพสหภาพยูเรเซียตั้งแต่แนวพรมแดนมองโกเลีย 60 กิโลเมตร ผ่านแนวแม่น้ำวิสตูล่าและช่องเขาอานาโตเลีย จนถึงศึกตัดสินริมแม่น้ำเอลเบอ',
    },
    missions: [
      {
        id: 'eur_01',
        code: 'E-01',
        campaignId: 'eurasian',
        order: 1,
        title: { en: 'The 60-Kilometer Frontier', th: 'แนวพรมแดน 60 กิโลเมตร' },
        theater: { en: 'Ulaanbaatar Steppe Border', th: 'ทุ่งหญ้าสเตปป์พรมแดนอูลานบาตอร์' },
        briefing: {
          en: 'Sixty kilometers from the Eurasian railhead, AUF-aligned Mongolian cavalry-mechanized detachments have contested the steppe signal towers. Seize the three Victory Towers and assert Eurasian control over the frontier.',
          th: 'ห่างจากสถานีรถไฟยูเรเซียเพียง 60 กิโลเมตร กองกำลังยานยนต์มองโกเลียในสังกัด AUF เข้าชิงหอคอยสัญญาณกลางทุ่งหญ้า ยึดหอคอยชัยชนะทั้ง 3 แห่งเพื่อสถาปนาอำนาจเหนือแนวชายแดน',
        },
        objectiveSummary: {
          en: 'Capture & hold the 3 Steppe Victory Towers to drain hostile VP from 1,000 to 0.',
          th: 'ยึดครองหอคอยชัยชนะกลางทุ่งหญ้าทั้ง 3 แห่งเพื่อลดคะแนนศัตรูจาก 1,000 ให้เหลือ 0',
        },
        enemyCommander: { en: 'Gen. Khorloogiin Choibalsan (MNG)', th: 'พล.อ. คอร์โลกีน ชอยบาลซาน (MNG)' },
        playerFaction: 'RUS',
        enemyFaction: 'MNG',
        biome: 'steppe',
        mapPreset: 'open_steppe',
        victoryMode: 'victory_tower',
        recommendedDifficulty: 'recruit',
        seed: 193511,
        fortLevel: 1,
        startingReqBonus: 140,
        startingTickets: 1000,
        playerStartingForce: { infantry: 5, armor: 2, artillery: 1, airSupport: 1 },
        enemyStartingForce: { infantry: 4, armor: 1, artillery: 1, airSupport: 0 },
      },
      {
        id: 'eur_02',
        code: 'E-02',
        campaignId: 'eurasian',
        order: 2,
        title: { en: 'Vistula Iron Corridor', th: 'ฉนวนเหล็กแห่งวิสตูล่า' },
        theater: { en: 'Warsaw River Crossing, Eastern Europe', th: 'จุดข้ามแม่น้ำวอร์ซอ ยุโรปตะวันออก' },
        briefing: {
          en: 'German Panzer divisions have launched a lightning drive across the Vistula bridges. Dig in along the riverbanks, deploy AT guns and field artillery, and keep the Eurasian Command HQ standing for 180 seconds.',
          th: 'กองพลแพนเซอร์เยอรมันเปิดฉากสายฟ้าแลบข้ามสะพานวิสตูล่า ขุดสนามเพลาะตั้งแนวปืนต่อต้านรถถังและปืนใหญ่สนามเพื่อต้านทัพและรักษาศูนย์บัญชาการให้ครบ 180 วินาที',
        },
        objectiveSummary: {
          en: 'Survive and hold the Vistula Command HQ for 180 seconds against the Reichswehr blitz.',
          th: 'ตรึงแนวรับและรักษาศูนย์บัญชาการวิสตูล่าให้ครบ 180 วินาที ต้านทานการบุกของไรชส์แวร์',
        },
        enemyCommander: { en: 'Gen. Heinz Guderian (DEU)', th: 'พล.อ. ไฮนซ์ กูเดเรียน (DEU)' },
        playerFaction: 'RUS',
        enemyFaction: 'DEU',
        biome: 'plains',
        mapPreset: 'river_crossing',
        victoryMode: 'hold_the_line',
        recommendedDifficulty: 'commander',
        seed: 193512,
        fortLevel: 2,
        startingReqBonus: 200,
        surviveDurationSec: 180,
        playerStartingForce: { infantry: 5, armor: 3, artillery: 2, airSupport: 1 },
        enemyStartingForce: { infantry: 5, armor: 4, artillery: 2, airSupport: 1 },
      },
      {
        id: 'eur_03',
        code: 'E-03',
        campaignId: 'eurasian',
        order: 3,
        title: { en: 'Bosphorus Foundry Raid', th: 'จู่โจมโรงหล่อบอสฟอรัส' },
        theater: { en: 'Anatolian Mountain Pass', th: 'ช่องเขาสูงอานาโตเลีย' },
        briefing: {
          en: 'Treaty of Rome engineers have erected fortified Armor Foundries and Siege Batteries overlooking the Anatolian railway. Strike through the mountain defile and destroy every Roman foundry and artillery battery.',
          th: 'หน่วยช่างสนธิสัญญาแห่งโรมสร้างโรงหล่อยานเกราะและฐานปืนใหญ่ปิดกั้นเส้นทางรถไฟอานาโตเลีย บุกฝ่าช่องเขาและทำลายโรงหล่อยานเกราะและฐานปืนใหญ่ทั้งหมดของศัตรู',
        },
        objectiveSummary: {
          en: 'Sabotage all Roman Armor Foundries and Artillery Batteries in the mountain sector.',
          th: 'ทำลายโรงหล่อยานเกราะและฐานปืนใหญ่ของอิตาลีทั้งหมดในเขตช่องเขา',
        },
        enemyCommander: { en: 'Gen. Giovanni Messe (ITA)', th: 'พล.อ. จิโอวานนี เมสเซ (ITA)' },
        playerFaction: 'RUS',
        enemyFaction: 'ITA',
        biome: 'mountain',
        mapPreset: 'mountain_pass',
        victoryMode: 'destroy_structures',
        recommendedDifficulty: 'commander',
        seed: 193513,
        fortLevel: 2,
        startingReqBonus: 180,
        targetBuildingKinds: ['armor_foundry', 'artillery_battery'],
        enemyBonusBuildings: [
          { kind: 'armor_foundry', gx: 42, gy: 12 },
          { kind: 'artillery_battery', gx: 39, gy: 24 },
          { kind: 'armor_foundry', gx: 46, gy: 20 },
        ],
        playerStartingForce: { infantry: 5, armor: 3, artillery: 2, airSupport: 1 },
        enemyStartingForce: { infantry: 4, armor: 3, artillery: 2, airSupport: 0 },
      },
      {
        id: 'eur_04',
        code: 'E-04',
        campaignId: 'eurasian',
        order: 4,
        title: { en: 'Steel Cavalry Clash', th: 'ปะทะกองพลม้าเหล็ก' },
        theater: { en: 'Manchurian Steppe Frontier', th: 'พรมแดนทุ่งหญ้าแมนจูเรีย' },
        briefing: {
          en: 'Erwin Rommel’s modernized Chinese Steel Cavalry is racing across the northern plains to lock down the strategic relay line. Outmaneuver their fast columns and hold the three Victory Towers.',
          th: 'กองพลม้าเหล็กแห่งจักรวรรดิจีนภายใต้การวางแผนของรอมเมลกำลังรุกคืบข้ามทุ่งหญ้าตอนเหนือ ชิงความได้เปรียบด้านความเร็วและยึดครองหอคอยชัยชนะทั้ง 3 แห่ง',
        },
        objectiveSummary: {
          en: 'Outmaneuver Chinese Steel Cavalry and hold the 3 Victory Towers to bleed enemy VP from 1,000 to 0.',
          th: 'เอาชนะกองพลม้าเหล็กจีนและยึดครองหอคอยชัยชนะทั้ง 3 แห่งเพื่อลดคะแนนศัตรูจาก 1,000 เหลือ 0',
        },
        enemyCommander: { en: 'Field Marshal Erwin Rommel (CHI)', th: 'จอมพล แอร์วิน รอมเมล (CHI)' },
        playerFaction: 'RUS',
        enemyFaction: 'CHI',
        biome: 'steppe',
        mapPreset: 'open_steppe',
        victoryMode: 'victory_tower',
        recommendedDifficulty: 'commander',
        seed: 193514,
        fortLevel: 1,
        startingReqBonus: 180,
        startingTickets: 1000,
        playerStartingForce: { infantry: 5, armor: 4, artillery: 1, airSupport: 1 },
        enemyStartingForce: { infantry: 5, armor: 4, artillery: 1, airSupport: 1 },
      },
      {
        id: 'eur_05',
        code: 'E-05',
        campaignId: 'eurasian',
        order: 5,
        title: { en: 'Heartland Triumphant', th: 'ชัยชนะแห่งฮาร์ทแลนด์' },
        theater: { en: 'Elbe Winter Front, Central Europe', th: 'แนวรบฤดูหนาวแม่น้ำเอลเบอ ยุโรปกลาง' },
        briefing: {
          en: 'The Imperial Federation has entrenched its final continental expeditionary army along the frozen Elbe. Under strict fog of war, hunt down and annihilate every single British base and combat unit.',
          th: 'สหพันธ์จักรวรรดิตั้งมั่นกองทัพสุดท้ายบนภาคพื้นทวีปริมแม่น้ำเอลเบออันหนาวเหน็บ ภายใต้หมอกสงครามเข้มงวด กวาดล้างฐานทัพและยูนิตอังกฤษทุกหน่วยให้หมดสิ้น 100%',
        },
        objectiveSummary: {
          en: 'Strict Fog-of-War Total Annihilation: destroy 100% of British bases and 100% of enemy squads.',
          th: 'ทำลายล้างสมบูรณ์แบบ (หมอกสงครามเข้มงวด): ทำลายฐานทัพและกองกำลังอังกฤษทั้งหมด 100%',
        },
        enemyCommander: { en: 'Field Marshal Bernard Montgomery (GBR)', th: 'จอมพล เบอร์นาร์ด มอนต์โกเมอรี (GBR)' },
        playerFaction: 'RUS',
        enemyFaction: 'GBR',
        biome: 'snow',
        mapPreset: 'urban_fortress',
        victoryMode: 'annihilation',
        recommendedDifficulty: 'marshal',
        seed: 193515,
        fortLevel: 3,
        startingReqBonus: 240,
        playerStartingForce: { infantry: 6, armor: 4, artillery: 2, airSupport: 2 },
        enemyStartingForce: { infantry: 6, armor: 4, artillery: 2, airSupport: 1 },
      },
    ],
  },
  {
    id: 'japanese',
    order: 3,
    factionId: 'JPN',
    accentColor: '#E05A2B',
    title: {
      en: 'JAPANESE CAMPAIGN',
      th: 'แคมเปญจักรวรรดิญี่ปุ่น (JAPANESE)',
    },
    subtitle: {
      en: 'Empire of Japan & Asian United Front (AUF)',
      th: 'จักรวรรดิญี่ปุ่น และแนวร่วมเอเชีย (AUF)',
    },
    motto: {
      en: 'Shinsekai — Dawn of the Asian United Front',
      th: 'ชินเซไค — รุ่งอรุณแห่งแนวร่วมเอเชีย',
    },
    overview: {
      en: 'Spearhead Imperial Japanese Army operations from the Mukden railhead and Manila depots through Nanjing and Sakhalin to the Pacific finale.',
      th: 'บัญชาการกองทัพจักรวรรดิญี่ปุ่นตั้งแต่ทางรถไฟมุกเดนและคลังแสงมะนิลา ผ่านหนานจิงและซาฮาลิน สู่ศึกตัดสินแห่งมหาสมุทรแปซิฟิก',
    },
    missions: [
      {
        id: 'jpn_01',
        code: 'J-01',
        campaignId: 'japanese',
        order: 1,
        title: { en: 'Liaodong Bridgehead', th: 'หัวหาดเหลียวตง' },
        theater: { en: 'Mukden Railway Crossing, Manchuria', th: 'จุดตัดทางรถไฟมุกเดน แมนจูเรีย' },
        briefing: {
          en: 'Imperial Kwantung forces are securing the river approaches into southern Manchuria. Cross the bridges swiftly and capture the three railway Victory Towers to sever Nanjing’s northern supply line.',
          th: 'กองทัพคันโตกำลังเข้าคุมเส้นทางข้ามแม่น้ำสู่แมนจูเรียตอนใต้ ข้ามสะพานอย่างรวดเร็วและยึดครองหอคอยชัยชนะทั้ง 3 แห่งเพื่อตัดเส้นทางส่งกำลังของหนานจิง',
        },
        objectiveSummary: {
          en: 'Capture & hold the 3 Manchurian Rail Victory Towers to bleed enemy VP from 1,000 to 0.',
          th: 'ยึดครองหอคอยชัยชนะแนวรถไฟแมนจูเรียทั้ง 3 แห่งเพื่อลดคะแนนศัตรูจาก 1,000 เหลือ 0',
        },
        enemyCommander: { en: 'Gen. Sun Li-jen (CHI)', th: 'พล.อ. ซุน ลี่เหริน (CHI)' },
        playerFaction: 'JPN',
        enemyFaction: 'CHI',
        biome: 'plains',
        mapPreset: 'river_crossing',
        victoryMode: 'victory_tower',
        recommendedDifficulty: 'recruit',
        seed: 193521,
        fortLevel: 1,
        startingReqBonus: 140,
        startingTickets: 1000,
        playerStartingForce: { infantry: 5, armor: 2, artillery: 1, airSupport: 1 },
        enemyStartingForce: { infantry: 4, armor: 1, artillery: 1, airSupport: 0 },
      },
      {
        id: 'jpn_02',
        code: 'J-02',
        campaignId: 'japanese',
        order: 2,
        title: { en: 'Manila Arsenal Strike', th: 'จู่โจมคลังแสงมะนิลา' },
        theater: { en: 'Luzon Fortified Depot, Philippines', th: 'คลังป้อมปราการลูซอน ฟิลิปปินส์' },
        briefing: {
          en: 'American Pacific garrisons have concentrated heavy Armor Foundries and Supply Depots inside the fortified jungle suburbs of Luzon. Strike decisively and demolish every designated industrial facility.',
          th: 'กองกำลังอเมริกันประจำแปซิฟิกตั้งโรงหล่อยานเกราะและคลังเสบียงขนาดใหญ่กลางเขตป่าชานเมืองลูซอน เปิดฉากจู่โจมและทำลายโรงงานอุตสาหกรรมเป้าหมายทุกแห่ง',
        },
        objectiveSummary: {
          en: 'Sabotage all American Armor Foundries and Supply Depots in the Luzon sector.',
          th: 'ทำลายโรงหล่อยานเกราะและคลังเสบียงของสหรัฐฯ ทั้งหมดในสมรภูมิลูซอน',
        },
        enemyCommander: { en: 'Gen. Douglas MacArthur (USA)', th: 'พล.อ. ดักลาส แมกอาร์เธอร์ (USA)' },
        playerFaction: 'JPN',
        enemyFaction: 'USA',
        biome: 'jungle',
        mapPreset: 'urban_fortress',
        victoryMode: 'destroy_structures',
        recommendedDifficulty: 'commander',
        seed: 193522,
        fortLevel: 2,
        startingReqBonus: 180,
        targetBuildingKinds: ['armor_foundry', 'supply_depot'],
        enemyBonusBuildings: [
          { kind: 'armor_foundry', gx: 42, gy: 14 },
          { kind: 'supply_depot', gx: 38, gy: 24 },
          { kind: 'supply_depot', gx: 46, gy: 22 },
        ],
        playerStartingForce: { infantry: 5, armor: 3, artillery: 1, airSupport: 2 },
        enemyStartingForce: { infantry: 5, armor: 2, artillery: 2, airSupport: 1 },
      },
      {
        id: 'jpn_03',
        code: 'J-03',
        campaignId: 'japanese',
        order: 3,
        title: { en: 'Tiangong Perimeter', th: 'แนวป้องกันเทียนกง' },
        theater: { en: 'Nanjing Outer Citadel, East Asia', th: 'ป้อมชั้นนอกหนานจิง เอเชียตะวันออก' },
        briefing: {
          en: 'The Chinese Empire’s elite Tiangong guard holds the fortified urban core of Nanjing. Coordinate artillery barrages with armored breakthroughs and destroy the Enemy Command HQ.',
          th: 'หน่วยองครักษ์เทียนกงแห่งจักรวรรดิจีนตั้งมั่นในเขตเมืองป้อมปราการหนานจิง ประสานการระดมยิงปืนใหญ่กับรถถังเจาะแนวและทำลายศูนย์บัญชาการใหญ่ของข้าศึก',
        },
        objectiveSummary: {
          en: 'Decapitation Strike: break through the urban citadel and destroy the Chinese Command HQ.',
          th: 'โจมตีตัดหัวบัญชาการ: บุกทะลวงแนวเมืองป้อมปราการและทำลายศูนย์บัญชาการใหญ่จีน',
        },
        enemyCommander: { en: 'Gen. Bai Chongxi (CHI)', th: 'พล.อ. ไป๋ ฉงซี (CHI)' },
        playerFaction: 'JPN',
        enemyFaction: 'CHI',
        biome: 'urban',
        mapPreset: 'urban_fortress',
        victoryMode: 'destroy_hq',
        recommendedDifficulty: 'commander',
        seed: 193523,
        fortLevel: 2,
        startingReqBonus: 200,
        playerStartingForce: { infantry: 5, armor: 3, artillery: 2, airSupport: 1 },
        enemyStartingForce: { infantry: 6, armor: 3, artillery: 2, airSupport: 1 },
      },
      {
        id: 'jpn_04',
        code: 'J-04',
        campaignId: 'japanese',
        order: 4,
        title: { en: 'Sakhalin Winter Stand', th: 'ศึกต้านหนาวซาฮาลิน' },
        theater: { en: 'Northern Straits Mountain Pass', th: 'ช่องเขาช่องแคบตอนเหนือ ซาฮาลิน' },
        briefing: {
          en: 'Eurasian Union winter divisions are storming down the frozen mountain pass of Sakhalin. Fortify the chokepoints and defend the Imperial Command HQ for 200 seconds until fleet gunfire breaks the assault.',
          th: 'กองพลฤดูหนาวสหภาพยูเรเซียกรีธาทัพลงมาจากช่องเขาน้ำแข็งซาฮาลิน เสริมแนวป้อมปราการและปกป้องศูนย์บัญชาการจักรวรรดิให้ครบ 200 วินาทีจนกว่ากองเรือจะเข้าสนับสนุน',
        },
        objectiveSummary: {
          en: 'Hold the Sakhalin Command HQ intact for 200 seconds against Eurasian winter waves.',
          th: 'รักษาศูนย์บัญชาการซาฮาลินให้ปลอดภัยครบ 200 วินาที ท่ามกลางคลื่นบุกฤดูหนาวของยูเรเซีย',
        },
        enemyCommander: { en: 'Gen. Vasily Blyukher (RUS)', th: 'พล.อ. วาซิลี บลูเคอร์ (RUS)' },
        playerFaction: 'JPN',
        enemyFaction: 'RUS',
        biome: 'snow',
        mapPreset: 'mountain_pass',
        victoryMode: 'hold_the_line',
        recommendedDifficulty: 'commander',
        seed: 193524,
        fortLevel: 2,
        startingReqBonus: 220,
        surviveDurationSec: 200,
        playerStartingForce: { infantry: 5, armor: 3, artillery: 2, airSupport: 1 },
        enemyStartingForce: { infantry: 6, armor: 3, artillery: 2, airSupport: 1 },
      },
      {
        id: 'jpn_05',
        code: 'J-05',
        campaignId: 'japanese',
        order: 5,
        title: { en: 'Shinsekai: New World Dawn', th: 'ชินเซไค: รุ่งอรุณโลกใหม่' },
        theater: { en: 'Pacific Federal Crossing, Final Front', th: 'แนวข้ามแม่น้ำแปซิฟิก สมรภูมิสุดท้าย' },
        briefing: {
          en: 'The Pacific Federal Task Force has established a massive fortified beachhead across the river crossings. Under strict fog of war, sweep the entire theater and annihilate 100% of enemy bases and combat formations.',
          th: 'กองกำลังเฉพาะกิจแปซิฟิกของสหรัฐฯ ตั้งฐานหัวหาดขนาดใหญ่ข้ามแนวแม่น้ำ ภายใต้หมอกสงครามเข้มงวด กวาดล้างสมรภูมิและทำลายฐานทัพพร้อมกำลังรบทั้งหมด 100%',
        },
        objectiveSummary: {
          en: 'Strict Fog-of-War Total Annihilation: destroy 100% of American bases and 100% of enemy units.',
          th: 'ทำลายล้างสมบูรณ์แบบ (หมอกสงครามเข้มงวด): ทำลายฐานทัพและยูนิตสหรัฐฯ ทั้งหมด 100%',
        },
        enemyCommander: { en: 'Gen. George C. Marshall (USA)', th: 'พล.อ. จอร์จ ซี. มาร์แชลล์ (USA)' },
        playerFaction: 'JPN',
        enemyFaction: 'USA',
        biome: 'jungle',
        mapPreset: 'river_crossing',
        victoryMode: 'annihilation',
        recommendedDifficulty: 'marshal',
        seed: 193525,
        fortLevel: 3,
        startingReqBonus: 240,
        playerStartingForce: { infantry: 6, armor: 4, artillery: 2, airSupport: 2 },
        enemyStartingForce: { infantry: 6, armor: 4, artillery: 2, airSupport: 2 },
      },
    ],
  },
];

export const ALL_ANNIHILATION_MISSIONS: AnnihilationMissionDef[] = ANNIHILATION_CAMPAIGNS.flatMap(
  (c) => c.missions
);

export function getCampaignById(id: AnnihilationCampaignId): AnnihilationCampaignDef | undefined {
  return ANNIHILATION_CAMPAIGNS.find((c) => c.id === id);
}

export function getMissionById(missionId: string): AnnihilationMissionDef | undefined {
  return ALL_ANNIHILATION_MISSIONS.find((m) => m.id === missionId);
}

export function getNextMissionInCampaign(missionId: string): AnnihilationMissionDef | null {
  const mission = getMissionById(missionId);
  if (!mission) return null;
  const campaign = getCampaignById(mission.campaignId);
  if (!campaign) return null;
  return campaign.missions.find((m) => m.order === mission.order + 1) ?? null;
}

export function buildMissionBattleConfig(
  mission: AnnihilationMissionDef,
  difficultyOverride?: AiDifficulty
): TacticalBattleConfig {
  const aiDifficulty = difficultyOverride ?? mission.recommendedDifficulty;
  return {
    mode: 'skirmish',
    victoryMode: mission.victoryMode,
    campaignId: mission.campaignId,
    missionId: mission.id,
    missionTitle: mission.title,
    objectiveSummary: mission.objectiveSummary,
    surviveDurationSec: mission.surviveDurationSec,
    targetBuildingKinds: mission.targetBuildingKinds,
    enemyBonusBuildings: mission.enemyBonusBuildings,
    provinceId: `annihilation_${mission.id}`,
    provinceNameEn: `${mission.code} — ${mission.title.en}`,
    provinceNameTh: `${mission.code} — ${mission.title.th}`,
    biome: mission.biome,
    playerFaction: mission.playerFaction,
    enemyFaction: mission.enemyFaction,
    playerIsAttacker: mission.victoryMode !== 'hold_the_line',
    playerStartingForce: { ...mission.playerStartingForce },
    enemyStartingForce: { ...mission.enemyStartingForce },
    fortLevel: mission.fortLevel,
    playerAttackMult: 1.0,
    playerDefenseMult: 1.0,
    enemyAttackMult: 1.0,
    enemyDefenseMult: 1.0,
    seed: mission.seed,
    mapSeed: mission.seed,
    aiDifficulty,
    mapPreset: mission.mapPreset,
    unlockedUnits: [...ALL_CAMPAIGN_UNITS],
    startingReqBonus: mission.startingReqBonus,
    startingTickets: mission.startingTickets,
  };
}
