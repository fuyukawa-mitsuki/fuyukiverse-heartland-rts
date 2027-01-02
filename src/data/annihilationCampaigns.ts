import { FactionId } from './factions';
import { BilingualText } from './i18n';
import { BiomeType } from './worldMap';
import type {
  AnnihilationCampaignId,
  BuildingKind,
  CampaignMissionConsequenceMods,
  TacticalMapSize,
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
  naval?: number;
}

export interface CampaignDecisionEffects {
  reqBonus?: number;
  munitionsBonus?: number;
  fuelBonus?: number;
  extraInfantry?: number;
  extraArmor?: number;
  extraNaval?: number;
  extraAir?: number;
  enemyFortDelta?: number;
  bridgePreDamaged?: boolean;
}

export interface CampaignDecisionOption {
  id: string;
  code: string;
  title: BilingualText;
  summary: BilingualText;
  consequenceTag: BilingualText;
  honorDelta: number; // +1 = Honorable/Coalition, -1 = Iron-Fist/Ruthless
  effects: CampaignDecisionEffects;
}

export type CampaignEndingTier = 'heroic' | 'pragmatic' | 'iron_fist';

export interface CampaignEndingDef {
  tier: CampaignEndingTier;
  code: string;
  title: BilingualText;
  epilogue: BilingualText;
  accentColor: string;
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
  mapSize?: TacticalMapSize;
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
  consequenceChoices: [CampaignDecisionOption, CampaignDecisionOption];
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

export const ALL_CAMPAIGN_UNITS: UnitKind[] = [
  'infantry',
  'anti_tank',
  'mechanized',
  'medium_tank',
  'artillery',
  'air_recon',
  'gunboat',
  'monitor',
  'fighter',
  'dive_bomber',
];

export const CAMPAIGN_ENDINGS: Record<
  AnnihilationCampaignId,
  Record<CampaignEndingTier, CampaignEndingDef>
> = {
  imperial: {
    heroic: {
      tier: 'heroic',
      code: 'ENDING A // CHARTER OF LONDON',
      title: { en: 'The Atlantic Charter Accord', th: 'สนธิสัญญาชาร์เตอร์แห่งแอตแลนติก' },
      epilogue: {
        en: 'By sparing key crossings and rallying allied civilians, the Imperial Federation secures a lasting peace across Europe. Dr. Fermi’s Prometheus Institute opens under international oversight, and Paulus retires with the Victoria Cross.',
        th: 'ด้วยการรักษาสะพานยุทธศาสตร์และปกป้องพลเรือนพันธมิตร สหพันธ์จักรวรรดิสถาปนาสันติภาพที่ยั่งยืนทั่วยุโรป สถาบันโพรมีธีอุสของ ดร.แฟร์มี เปิดกว้างภายใต้การกำกับนานาชาติ และเพาลุสได้รับเหรียญกล้าหาญวิกตอเรียครอส',
      },
      accentColor: '#1B3B6F',
    },
    pragmatic: {
      tier: 'pragmatic',
      code: 'ENDING B // BALANCE OF STEEL',
      title: { en: 'Armed Peace of the Heartland', th: 'สันติภาพติดอาวุธแห่งฮาร์ทแลนด์' },
      epilogue: {
        en: 'Through calculated concessions and fortified bridgeheads, London maintains a tense equilibrium with Eurasia and East Asia. River monitors patrol the Scheldt and Petrograd approaches for decades.',
        th: 'ด้วยยุทธศาสตร์ที่สมดุลและการตรึงหัวหาดสำคัญ ลอนดอนรักษาดุลอำนาจอันตึงเครียดกับยูเรเซียและเอเชียตะวันออก กองเรือปืนแม่น้ำลาดตระเวนแนวเชลดต์และเปโตรกราดต่อไปอีกหลายทศวรรษ',
      },
      accentColor: '#B45309',
    },
    iron_fist: {
      tier: 'iron_fist',
      code: 'ENDING C // IMPERIAL HEGEMONY',
      title: { en: 'Dominion of Ash & Crown', th: 'จักรวรรดิเหนือเถ้าถ่านและมงกุฎ' },
      epilogue: {
        en: 'Every rival rail viaduct and depot lies shattered beneath Imperial ordnance. London dictates the postwar map unchallenged, yet partisan embers glow across every occupied frontier.',
        th: 'สะพานรถไฟและคลังแสงศัตรูทุกแห่งพังทลายใต้ระดมยิงของจักรวรรดิ ลอนดอนกำหนดแผนที่โลกใหม่เพียงผู้เดียว ท่ามกลางไฟต่อต้านที่ยังคุกรุ่นตามพรมแดน',
      },
      accentColor: '#D92B2B',
    },
  },
  eurasian: {
    heroic: {
      tier: 'heroic',
      code: 'ENDING A // EURASIAN COMMONWEALTH',
      title: { en: 'The Continental Brotherhood', th: 'ภราดรภาพแห่งทวีปยูเรเซีย' },
      epilogue: {
        en: 'Zhukov’s disciplined deep operations and reconstruction corridors transform the Heartland into an interconnected commonwealth from the Vistula to the Pacific steppe.',
        th: 'ยุทธการรุกลึกอันมีวินัยของซูคอฟและแผนฟื้นฟูเส้นทางคมนาคม เปลี่ยนดินแดนฮาร์ทแลนด์ให้เป็นเครือจักรภพที่เชื่อมโยงตั้งแต่แม่น้ำวิสตูล่าถึงทุ่งหญ้าแปซิฟิก',
      },
      accentColor: '#2E7D52',
    },
    pragmatic: {
      tier: 'pragmatic',
      code: 'ENDING B // IRON HEARTLAND',
      title: { en: 'Fortress of the Steppe', th: 'ป้อมปราการแห่งทุ่งสเตปป์' },
      epilogue: {
        en: 'Eurasia locks down its rail corridors and armored reserves. Neither ATO nor AUF dares cross the Elbe or Manchurian border without facing Orlova’s mechanized divisions.',
        th: 'ยูเรเซียปิดผนึกเส้นทางรถไฟและกองหนุนยานเกราะแน่นหนา ทั้ง ATO และ AUF ต่างไม่กล้าล้ำเส้นเอลเบอหรือแมนจูเรียเมื่อเผชิญหน้ากับกองพลยานยนต์ของออร์โลวา',
      },
      accentColor: '#B45309',
    },
    iron_fist: {
      tier: 'iron_fist',
      code: 'ENDING C // RED WINTER SUPREMACY',
      title: { en: 'Total Subjugation of the Rimland', th: 'การสยบขอบทวีปอย่างเบ็ดเสร็จ' },
      epilogue: {
        en: 'Scorched bridges, shattered foundries, and relentless bombardment leave Eurasia supreme over a scarred continent. Victory is absolute, purchased in iron and winter smoke.',
        th: 'สะพานที่ถูกเผา โรงหล่อที่พังพินาศ และการระดมยิงไร้ปรานีทำให้ยูเรเซียครองความเป็นใหญ่เหนือทวีปที่บอบช้ำ ชัยชนะเด็ดขาดนี้แลกมาด้วยเหล็กและควันไฟแห่งฤดูหนาว',
      },
      accentColor: '#D92B2B',
    },
  },
  japanese: {
    heroic: {
      tier: 'heroic',
      code: 'ENDING A // SHINSEKAI CONCORD',
      title: { en: 'Dawn of the Pacific Union', th: 'รุ่งอรุณแห่งสหภาพแปซิฟิก' },
      epilogue: {
        en: 'Yamamoto and Rommel’s joint coalition honors local autonomy across Manchuria, China, and the Pacific straits, forging a prosperous Asian United Front built on naval trade.',
        th: 'พันธมิตรร่วมของยามาโมโตะและรอมเมลให้เกียรติการปกครองตนเองทั่วแมนจูเรีย จีน และช่องแคบแปซิฟิก ก่อกำเนิดแนวร่วมเอเชียที่มั่งคั่งด้วยการค้าทางทะเล',
      },
      accentColor: '#1B3B6F',
    },
    pragmatic: {
      tier: 'pragmatic',
      code: 'ENDING B // CARRIER RING',
      title: { en: 'The Island Perimeter', th: 'วงแหวนปราการหมู่เกาะ' },
      epilogue: {
        en: 'From Sakhalin to Manila, naval airfields and armored causeways lock down the Western Pacific. Tokyo stands as the undisputed maritime arbiter of the East.',
        th: 'ตั้งแต่ซาฮาลินถึงมะนิลา สนามบินทหารเรือและทางเชื่อมหมู่เกาะตรึงแปซิฟิกตะวันตกไว้มั่นคง โตเกียวก้าวขึ้นเป็นมหาอำนาจทางทะเลอันดับหนึ่งแห่งบูรพา',
      },
      accentColor: '#B45309',
    },
    iron_fist: {
      tier: 'iron_fist',
      code: 'ENDING C // EMPIRE OF THE SETTING SUN',
      title: { en: 'Absolute Steel Dominion', th: 'อำนาจเหล็กกล้าเบ็ดเสร็จ' },
      epilogue: {
        en: 'Every strait causeway and continental garrison falls to ruthless air-naval bombardment. The Shinsekai order rules without dissent, held together by dive bombers and monitor guns.',
        th: 'ทุกทางเชื่อมช่องแคบและป้อมปราการภาคพื้นทวีปพินาศใต้การทิ้งระเบิดร่วมเรือ-อากาศ ระเบียบชินเซไคปกครองอย่างเด็ดขาดด้วยเครื่องบินทิ้งระเบิดและเรือปืนใหญ่',
      },
      accentColor: '#D92B2B',
    },
  },
};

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
      en: 'Command British Imperial & ATO task forces from the Scheldt viaduct crossings and Levant arsenals to the winter battlements of Petrograd.',
      th: 'บัญชาการกองกำลังจักรวรรดิอังกฤษและพันธมิตร ATO ตั้งแต่สมรภูมิสะพานเชลดต์และคลังอาวุธเลแวนต์ จนถึงป้อมปราการฤดูหนาวเปโตรกราด',
    },
    missions: [
      {
        id: 'imp_01',
        code: 'I-01',
        campaignId: 'imperial',
        order: 1,
        title: { en: 'Channel Shield', th: 'โล่แห่งช่องแคบ' },
        theater: { en: 'Antwerp Viaduct, Low Countries', th: 'สะพานข้ามแม่น้ำแอนต์เวิร์ป กลุ่มประเทศแผ่นดินต่ำ' },
        briefing: {
          en: 'German Reichswehr spearheads have seized the eastern Scheldt viaduct during an unannounced border exercise. Deploy the Imperial Expeditionary Vanguard—backed by Royal River Flotilla monitors—to secure the three 1935 Victory Towers across the river bottleneck.',
          th: 'หัวหอกไรชส์แวร์เยอรมันเข้ายึดสะพานฝั่งตะวันออกของแม่น้ำเชลดต์ นำกองหน้าจักรวรรดิพร้อมเรือปืนแม่น้ำเข้ายึดหอคอยชัยชนะทั้ง 3 แห่งข้ามคอขวดสะพานก่อนที่เบอร์ลินจะปิดปากแม่น้ำ',
        },
        objectiveSummary: {
          en: 'Capture & hold the 3 Scheldt Victory Towers across the viaduct bottleneck (drain enemy VP 1,000 → 0).',
          th: 'ยึดครองหอคอยชัยชนะทั้ง 3 แห่งข้ามคอขวดสะพานเชลดต์เพื่อลดคะแนนศัตรูจาก 1,000 เหลือ 0',
        },
        enemyCommander: { en: 'Gen. Walther von Reichenau (DEU)', th: 'พล.อ. วัลเทอร์ ฟอน ไรเชอเนา (DEU)' },
        playerFaction: 'GBR',
        enemyFaction: 'DEU',
        biome: 'plains',
        mapPreset: 'bridge_viaduct',
        mapSize: 128,
        victoryMode: 'victory_tower',
        recommendedDifficulty: 'recruit',
        seed: 193501,
        fortLevel: 1,
        startingReqBonus: 140,
        startingTickets: 1000,
        playerStartingForce: { infantry: 5, armor: 2, artillery: 1, airSupport: 1, naval: 2 },
        enemyStartingForce: { infantry: 4, armor: 1, artillery: 1, airSupport: 1, naval: 1 },
        consequenceChoices: [
          {
            id: 'imp_01_preserve_viaduct',
            code: 'SPARE VIADUCT',
            title: { en: 'Preserve Antwerp Rail Viaduct', th: 'รักษาสะพานรถไฟแอนต์เวิร์ป' },
            summary: {
              en: 'Keep the rail line intact for Benelux supply convoys heading to the Mediterranean.',
              th: 'รักษาทางรถไฟไว้เพื่อส่งขบวนเสบียงและเชื้อเพลิงสู่แนวรบเมดิเตอร์เรเนียน',
            },
            consequenceTag: { en: '+60 MP · +25 FUEL next missions', th: '+60 กำลังพล · +25 เชื้อเพลิง' },
            honorDelta: 1,
            effects: { reqBonus: 60, fuelBonus: 25 },
          },
          {
            id: 'imp_01_blow_approaches',
            code: 'SCORCH APPROACH',
            title: { en: 'Demolish Eastern Approaches', th: 'ระเบิดแนวสะพานฝั่งตะวันออก' },
            summary: {
              en: 'Blow the Reichswehr depots and strip munitions stocks for immediate offensive punch.',
              th: 'ระเบิดคลังข้าศึกและยึดกระสุนมาเสริมอำนาจการยิงทันที แม้ทำลายโครงสร้างพื้นฐานพลเรือน',
            },
            consequenceTag: { en: '+50 AMMO · Enemy Fort -1', th: '+50 กระสุน · ป้อมข้าศึก -1' },
            honorDelta: -1,
            effects: { munitionsBonus: 50, enemyFortDelta: -1 },
          },
        ],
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
        consequenceChoices: [
          {
            id: 'imp_02_protect_pipeline',
            code: 'SECURE SUEZ OIL',
            title: { en: 'Protect Suez Pipeline & Garrison', th: 'คุ้มครองท่อน้ำมันสุเอซ' },
            summary: {
              en: 'Guarantee civilian water and oil quotas, winning Commonwealth armored reinforcements.',
              th: 'รับรองโควตาน้ำมันและน้ำดื่มพลเรือน แลกกับกำลังรถถังหนุนจากเครือจักรภพ',
            },
            consequenceTag: { en: '+1 ARMOR · +30 FUEL', th: '+1 รถถัง · +30 เชื้อเพลิง' },
            honorDelta: 1,
            effects: { extraArmor: 1, fuelBonus: 30 },
          },
          {
            id: 'imp_02_requisition_all',
            code: 'TOTAL REQUISITION',
            title: { en: 'Seize All Hejaz Ordnance Caches', th: 'ยึดคลังกระสุนฮิญาซทั้งหมด' },
            summary: {
              en: 'Strip the desert railways bare to fund a massive dive-bomber and munitions stockpile.',
              th: 'ยึดยุทโธปกรณ์ทั้งหมดเพื่อเสริมฝูงบินทิ้งระเบิดและคลังกระสุนมหาศาล',
            },
            consequenceTag: { en: '+1 AIR WING · +60 AMMO', th: '+1 ฝูงบิน · +60 กระสุน' },
            honorDelta: -1,
            effects: { extraAir: 1, munitionsBonus: 60 },
          },
        ],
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
        consequenceChoices: [
          {
            id: 'imp_03_harbor_amnesty',
            code: 'HARBOR AMNESTY',
            title: { en: 'Open Tripoli Port to Royal Monitors', th: 'เปิดท่าเรือตริโปลีรับกองเรือ' },
            summary: {
              en: 'Preserve the drydocks and recruit local naval pilots to escort Flanders convoys.',
              th: 'รักษาอู่ต่อเรือเพื่อส่งเรือปืนใหญ่และกำลังทหารราบเสริมในภารกิจถัดไป',
            },
            consequenceTag: { en: '+1 NAVAL · +1 INFANTRY', th: '+1 เรือรบ · +1 ทหารราบ' },
            honorDelta: 1,
            effects: { extraNaval: 1, extraInfantry: 1 },
          },
          {
            id: 'imp_03_raze_docks',
            code: 'SHELL CITADEL',
            title: { en: 'Level Harbor Fortifications', th: 'ทำลายป้อมท่าเรือทั้งหมด' },
            summary: {
              en: 'Send a ruthless warning across the Mediterranean, weakening enemy frontier morale.',
              th: 'ส่งคำเตือนเด็ดขาดทั่วเมดิเตอร์เรเนียน บั่นทอนป้อมปราการข้าศึกในแนวรบถัดไป',
            },
            consequenceTag: { en: 'Enemy Fort -1 · +45 AMMO', th: 'ป้อมข้าศึก -1 · +45 กระสุน' },
            honorDelta: -1,
            effects: { enemyFortDelta: -1, munitionsBonus: 45 },
          },
        ],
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
        consequenceChoices: [
          {
            id: 'imp_04_parley_paris',
            code: 'PARLEY TRUCE',
            title: { en: 'Offer Honorable Armistice to Paris', th: 'เสนอสงบศึกอย่างมีเกียรติแก่ปารีส' },
            summary: {
              en: 'French volunteers and armor brigades join the decisive march toward Petrograd.',
              th: 'กองพลรถถังอาสาฝรั่งเศสเข้าร่วมสมทบทัพในศึกตัดสินที่เปโตรกราด',
            },
            consequenceTag: { en: '+1 ARMOR · +80 MP', th: '+1 รถถัง · +80 กำลังพล' },
            honorDelta: 1,
            effects: { extraArmor: 1, reqBonus: 80 },
          },
          {
            id: 'imp_04_sabotage_bridges',
            code: 'PRE-MINE BRIDGES',
            title: { en: 'Deploy Fermi Saboteurs Ahead', th: 'ส่งหน่วยวินาศกรรมล่วงหน้า' },
            summary: {
              en: 'Pre-damage key enemy river crossings and strip Petrograd perimeter defenses.',
              th: 'วางระเบิดทำลายสะพานหลักล่วงหน้าและลดแนวป้อมเปโตรกราดก่อนเปิดฉาก',
            },
            consequenceTag: { en: 'Bridge Pre-Damaged · +40 FUEL', th: 'สะพานเสียหายล่วงหน้า · +40 เชื้อเพลิง' },
            honorDelta: -1,
            effects: { bridgePreDamaged: true, fuelBonus: 40 },
          },
        ],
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
        consequenceChoices: [
          {
            id: 'imp_05_charter_peace',
            code: 'CHARTER PEACE',
            title: { en: 'Sign the Heartland Reconstruction Charter', th: 'ลงนามกฎบัตรฟื้นฟูฮาร์ทแลนด์' },
            summary: {
              en: 'Place Project Prometheus under joint civilian oversight and rebuild Petrograd.',
              th: 'เปิดโครงการโพรมีธีอุสเพื่อสันติภาพและฟื้นฟูเปโตรกราดร่วมกับนานาชาติ',
            },
            consequenceTag: { en: 'Shifts Ending → HONORABLE', th: 'กำหนดฉากจบ → สันติภาพมีเกียรติ' },
            honorDelta: 2,
            effects: { reqBonus: 100 },
          },
          {
            id: 'imp_05_crown_monopoly',
            code: 'CROWN MONOPOLY',
            title: { en: 'Enforce Imperial Atomic Monopoly', th: 'ผูกขาดอำนาจปรมาณูจักรวรรดิ' },
            summary: {
              en: 'Lock down Eurasia under direct Imperial military administration.',
              th: 'สถาปนาระบอบทหารจักรวรรดิปกครองยูเรเซียโดยตรงอย่างเด็ดขาด',
            },
            consequenceTag: { en: 'Shifts Ending → IRON FIST', th: 'กำหนดฉากจบ → กำปั้นเหล็ก' },
            honorDelta: -2,
            effects: { munitionsBonus: 100 },
          },
        ],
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
      en: 'Lead Eurasian Union armies from the 60-kilometer Mongolian border stand-off through the Twin-Span Vistula crossings and Anatolian passes to the Elbe.',
      th: 'นำทัพสหภาพยูเรเซียตั้งแต่แนวพรมแดนมองโกเลีย 60 กิโลเมตร ผ่านสะพานคู่วิสตูล่าและช่องเขาอานาโตเลีย จนถึงศึกตัดสินริมแม่น้ำเอลเบอ',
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
        consequenceChoices: [
          {
            id: 'eur_01_steppe_federation',
            code: 'INTEGRATE STEPPE',
            title: { en: 'Integrate Mongolian Steppe Scouts', th: 'รวมหน่วยลาดตระเวนมองโกเลีย' },
            summary: {
              en: 'Grant autonomous rail status to Ulaanbaatar, gaining veteran infantry and fuel reserves.',
              th: 'มอบสิทธิปกครองตนเองและเส้นทางรถไฟแก่อูลานบาตอร์ รับทหารราบและเชื้อเพลิงเพิ่ม',
            },
            consequenceTag: { en: '+1 INFANTRY · +25 FUEL', th: '+1 ทหารราบ · +25 เชื้อเพลิง' },
            honorDelta: 1,
            effects: { extraInfantry: 1, fuelBonus: 25 },
          },
          {
            id: 'eur_01_martial_border',
            code: 'IRON BORDER',
            title: { en: 'Enforce Martial Rail Conscription', th: 'บังคับเกณฑ์เสบียงแนวรถไฟ' },
            summary: {
              en: 'Convert all border towns into munitions depots to prepare for the Vistula storm.',
              th: 'เปลี่ยนเมืองชายแดนเป็นคลังกระสุนและกำลังพลสำหรับสมรภูมิวิสตูล่า',
            },
            consequenceTag: { en: '+55 AMMO · +60 MP', th: '+55 กระสุน · +60 กำลังพล' },
            honorDelta: -1,
            effects: { munitionsBonus: 55, reqBonus: 60 },
          },
        ],
      },
      {
        id: 'eur_02',
        code: 'E-02',
        campaignId: 'eurasian',
        order: 2,
        title: { en: 'Vistula Iron Corridor', th: 'ฉนวนเหล็กแห่งวิสตูล่า' },
        theater: { en: 'Warsaw Twin-Span Crossing, Eastern Europe', th: 'สะพานคู่วอร์ซอ ยุโรปตะวันออก' },
        briefing: {
          en: 'German Panzer divisions have launched a lightning drive across the twin Vistula bridges. Blow a span to funnel Guderian’s tanks into a single killzone, support the river with Kuznetsov’s Monitors, and keep the Eurasian Command HQ standing for 180 seconds.',
          th: 'กองพลแพนเซอร์เยอรมันเปิดฉากสายฟ้าแลบข้ามสะพานคู่วิสตูล่า ระเบิดสะพานหนึ่งฝั่งเพื่อบีบรถถังกูเดเรียนเข้าสู่เขตสังหาร พร้อมเรือปืนแม่น้ำคุ้มกัน และรักษาศูนย์บัญชาการให้ครบ 180 วินาที',
        },
        objectiveSummary: {
          en: 'Defend the Twin-Span Vistula HQ for 180 seconds—blow or hold the bridges against the Reichswehr blitz.',
          th: 'รักษาศูนย์บัญชาการสะพานคู่วิสตูล่าให้ครบ 180 วินาที ระเบิดหรือตรึงสะพานต้านการบุกของไรชส์แวร์',
        },
        enemyCommander: { en: 'Gen. Heinz Guderian (DEU)', th: 'พล.อ. ไฮนซ์ กูเดเรียน (DEU)' },
        playerFaction: 'RUS',
        enemyFaction: 'DEU',
        biome: 'plains',
        mapPreset: 'bridge_twin_spans',
        mapSize: 128,
        victoryMode: 'hold_the_line',
        recommendedDifficulty: 'commander',
        seed: 193512,
        fortLevel: 2,
        startingReqBonus: 200,
        surviveDurationSec: 180,
        playerStartingForce: { infantry: 5, armor: 3, artillery: 2, airSupport: 1, naval: 2 },
        enemyStartingForce: { infantry: 5, armor: 4, artillery: 2, airSupport: 1, naval: 1 },
        consequenceChoices: [
          {
            id: 'eur_02_rebuild_warsaw',
            code: 'REBUILD SPANS',
            title: { en: 'Restore Warsaw Bridges & Relief', th: 'บูรณะสะพานวอร์ซอและแนวหลัง' },
            summary: {
              en: 'Polish engineers join Colonel Orlova’s armored column for the southern push.',
              th: 'วิศวกรโปแลนด์ร่วมทัพยานเกราะของ พ.อ.ออร์โลวา ส่งรถถังหนุนสู่แนวรบใต้',
            },
            consequenceTag: { en: '+1 ARMOR · +30 FUEL', th: '+1 รถถัง · +30 เชื้อเพลิง' },
            honorDelta: 1,
            effects: { extraArmor: 1, fuelBonus: 30 },
          },
          {
            id: 'eur_02_scorched_vistula',
            code: 'SCORCHED RIVER',
            title: { en: 'Mine the Entire Vistula Bank', th: 'วางทุ่นระเบิดตลอดฝั่งวิสตูล่า' },
            summary: {
              en: 'Deny Germany any future crossing and redirect heavy river guns south.',
              th: 'ปิดตายการข้ามแม่น้ำและย้ายเรือปืนใหญ่และกระสุนไปถล่มแนวรบอานาโตเลีย',
            },
            consequenceTag: { en: '+1 NAVAL · Enemy Fort -1', th: '+1 เรือรบ · ป้อมข้าศึก -1' },
            honorDelta: -1,
            effects: { extraNaval: 1, enemyFortDelta: -1 },
          },
        ],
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
        consequenceChoices: [
          {
            id: 'eur_03_capture_tooling',
            code: 'CAPTURE TOOLING',
            title: { en: 'Evacuate Foundry Engineers Intact', th: 'อพยพช่างและเครื่องจักรสมบูรณ์' },
            summary: {
              en: 'Relocate precision lathes to Ural factories to accelerate Eurasian tank output.',
              th: 'ย้ายเครื่องจักรกลสู่โรงงานอูราล เพิ่มกำลังพลและรถถังในภารกิจถัดไป',
            },
            consequenceTag: { en: '+1 ARMOR · +60 MP', th: '+1 รถถัง · +60 กำลังพล' },
            honorDelta: 1,
            effects: { extraArmor: 1, reqBonus: 60 },
          },
          {
            id: 'eur_03_incinerate_pass',
            code: 'TORCH FOUNDRIES',
            title: { en: 'Detonate Fuel Reservoirs', th: 'ระเบิดคลังเชื้อเพลิงทิ้งทั้งหมด' },
            summary: {
              en: 'Turn the mountain railway into a cratered wall and launch air wings eastward.',
              th: 'ระเบิดทางรถไฟทิ้งทั้งหมดและโอนฝูงบินโจมตีไปยังแนวรบแมนจูเรีย',
            },
            consequenceTag: { en: '+1 AIR WING · +50 AMMO', th: '+1 ฝูงบิน · +50 กระสุน' },
            honorDelta: -1,
            effects: { extraAir: 1, munitionsBonus: 50 },
          },
        ],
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
        consequenceChoices: [
          {
            id: 'eur_04_honor_rommel',
            code: 'HONORABLE TRUCE',
            title: { en: 'Sign Non-Aggression Protocol with CHI', th: 'ลงนามข้อตกลงไม่รุกรานแนวตะวันออก' },
            summary: {
              en: 'Free two Siberian mechanized divisions and air squadrons for the Elbe finale.',
              th: 'ถอนกำลังหนุนจากไซบีเรียและกองบินมาทุ่มให้ศึกตัดสินริมแม่น้ำเอลเบอ',
            },
            consequenceTag: { en: '+1 ARMOR · +1 AIR WING', th: '+1 รถถัง · +1 ฝูงบิน' },
            honorDelta: 1,
            effects: { extraArmor: 1, extraAir: 1 },
          },
          {
            id: 'eur_04_pursue_columns',
            code: 'RELENTLESS PURSUIT',
            title: { en: 'Seize Captured Fuel & Munitions Trains', th: 'ยึดขบวนรถไฟน้ำมันและกระสุน' },
            summary: {
              en: 'Strip the Manchurian railhead bare to overwhelm British fortresses on the Elbe.',
              th: 'ยึดเชื้อเพลิงและกระสุนทั้งหมดเพื่อบุกถล่มป้อมอังกฤษริมแม่น้ำเอลเบอ',
            },
            consequenceTag: { en: '+60 FUEL · Enemy Fort -1', th: '+60 เชื้อเพลิง · ป้อมข้าศึก -1' },
            honorDelta: -1,
            effects: { fuelBonus: 60, enemyFortDelta: -1 },
          },
        ],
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
        consequenceChoices: [
          {
            id: 'eur_05_commonwealth',
            code: 'COMMONWEALTH',
            title: { en: 'Proclaim the Eurasian Continental Commonwealth', th: 'สถาปนาเครือจักรภพทวีปยูเรเซีย' },
            summary: {
              en: 'Rebuild Europe’s rail network in partnership with local republics.',
              th: 'ฟื้นฟูเครือข่ายคมนาคมทั่วยุโรปร่วมกับสาธารณรัฐท้องถิ่นอย่างสันติ',
            },
            consequenceTag: { en: 'Shifts Ending → HONORABLE', th: 'กำหนดฉากจบ → สหภาพภราดรภาพ' },
            honorDelta: 2,
            effects: { reqBonus: 100 },
          },
          {
            id: 'eur_05_red_winter',
            code: 'IRON SUPREMACY',
            title: { en: 'Establish Direct Military Directorate', th: 'สถาปนาคณะบริหารทหารเบ็ดเสร็จ' },
            summary: {
              en: 'Rule the Rimland by armored garrison and unquestioned steel authority.',
              th: 'ปกครองดินแดนขอบทวีปด้วยกองกำลังยานเกราะและอำนาจทหารเบ็ดเสร็จ',
            },
            consequenceTag: { en: 'Shifts Ending → IRON FIST', th: 'กำหนดฉากจบ → กำปั้นเหล็ก' },
            honorDelta: -2,
            effects: { munitionsBonus: 100 },
          },
        ],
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
      en: 'Spearhead Imperial Japanese Army and Combined Fleet operations from Mukden and Manila across the Strait Causeway of Nanjing to the Pacific finale.',
      th: 'บัญชาการกองทัพบกและกองเรือผสมจักรวรรดิญี่ปุ่น ตั้งแต่มุกเดนและมะนิลา ข้ามทางเชื่อมช่องแคบหนานจิง สู่ศึกตัดสินแห่งมหาสมุทรแปซิฟิก',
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
        consequenceChoices: [
          {
            id: 'jpn_01_coalition_rail',
            code: 'AUF RAIL PACT',
            title: { en: 'Partner with Local Manchurian Crews', th: 'ร่วมมือเครือข่ายรถไฟท้องถิ่น' },
            summary: {
              en: 'Maintain civil commerce along the Mukden line, fueling carrier-trained squadrons.',
              th: 'รักษาการค้าและเส้นทางรถไฟสายมุกเดน เพิ่มเชื้อเพลิงและกำลังพลในภารกิจถัดไป',
            },
            consequenceTag: { en: '+60 MP · +25 FUEL', th: '+60 กำลังพล · +25 เชื้อเพลิง' },
            honorDelta: 1,
            effects: { reqBonus: 60, fuelBonus: 25 },
          },
          {
            id: 'jpn_01_seize_arsenal',
            code: 'SEIZE DEPOTS',
            title: { en: 'Confiscate Mukden Heavy Shells', th: 'ยึดคลังกระสุนหนักมุกเดน' },
            summary: {
              en: 'Appropriate all railway munitions for immediate Dive Bomber strikes on Manila.',
              th: 'ยึดกระสุนทั้งหมดเพื่อเสริมฝูงบินทิ้งระเบิดดิ่งพสุธาสำหรับโจมตีมะนิลา',
            },
            consequenceTag: { en: '+1 AIR WING · +45 AMMO', th: '+1 ฝูงบิน · +45 กระสุน' },
            honorDelta: -1,
            effects: { extraAir: 1, munitionsBonus: 45 },
          },
        ],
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
        consequenceChoices: [
          {
            id: 'jpn_02_spare_port',
            code: 'SPARE HARBOR',
            title: { en: 'Preserve Manila Shipyards for AUF Fleet', th: 'รักษาอู่เรือมะนิลาให้กองเรือ' },
            summary: {
              en: 'Dock Yamamoto’s river monitors and air wings to support the Strait Causeway assault.',
              th: 'ส่งเรือปืนใหญ่และกองบินจากอู่มะนิลามาสนับสนุนการข้ามช่องแคบในภารกิจถัดไป',
            },
            consequenceTag: { en: '+1 NAVAL · +1 AIR WING', th: '+1 เรือรบ · +1 ฝูงบิน' },
            honorDelta: 1,
            effects: { extraNaval: 1, extraAir: 1 },
          },
          {
            id: 'jpn_02_burn_warehouses',
            code: 'TORCH ARSENAL',
            title: { en: 'Firebomb Every Military Pier', th: 'ทิ้งระเบิดเพลิงทำลายท่าเรือ' },
            summary: {
              en: 'Shock the theater with total air dominance, shattering enemy bunker readiness.',
              th: 'สร้างแรงสั่นสะเทือนทั้งสมรภูมิ ลดแนวป้อมข้าศึกและยึดคลังเชื้อเพลิง',
            },
            consequenceTag: { en: 'Enemy Fort -1 · +40 FUEL', th: 'ป้อมข้าศึก -1 · +40 เชื้อเพลิง' },
            honorDelta: -1,
            effects: { enemyFortDelta: -1, fuelBonus: 40 },
          },
        ],
      },
      {
        id: 'jpn_03',
        code: 'J-03',
        campaignId: 'japanese',
        order: 3,
        title: { en: 'Tiangong Causeway', th: 'ทางเชื่อมช่องแคบเทียนกง' },
        theater: { en: 'Yangtze Island Causeway, East Asia', th: 'ทางเชื่อมเกาะแยงซี เอเชียตะวันออก' },
        briefing: {
          en: 'The Chinese Empire’s elite Tiangong guard holds the fortified island citadel across the Yangtze strait causeway. Coordinate Combined Fleet Monitors and Dive Bombers to smash the bottleneck defenses—or blow enemy reinforcement spans—and destroy the Enemy Command HQ.',
          th: 'หน่วยองครักษ์เทียนกงแห่งจักรวรรดิจีนตั้งมั่นบนป้อมเกาะข้ามทางเชื่อมช่องแคบแยงซี ประสานเรือปืนใหญ่และเครื่องบินทิ้งระเบิดดิ่งพสุธาเพื่อฝ่าคอขวดและทำลายศูนย์บัญชาการใหญ่ของข้าศึก',
        },
        objectiveSummary: {
          en: 'Combined-Arms Strait Assault: fight across the island causeway and destroy the Enemy Command HQ.',
          th: 'ยุทธการร่วมข้ามช่องแคบ: บุกฝ่าทางเชื่อมเกาะและทำลายศูนย์บัญชาการใหญ่ข้าศึก',
        },
        enemyCommander: { en: 'Gen. Bai Chongxi (CHI)', th: 'พล.อ. ไป๋ ฉงซี (CHI)' },
        playerFaction: 'JPN',
        enemyFaction: 'CHI',
        biome: 'urban',
        mapPreset: 'strait_causeway',
        mapSize: 128,
        victoryMode: 'destroy_hq',
        recommendedDifficulty: 'commander',
        seed: 193523,
        fortLevel: 2,
        startingReqBonus: 200,
        playerStartingForce: { infantry: 5, armor: 3, artillery: 2, airSupport: 2, naval: 2 },
        enemyStartingForce: { infantry: 6, armor: 3, artillery: 2, airSupport: 1, naval: 1 },
        consequenceChoices: [
          {
            id: 'jpn_03_open_city',
            code: 'OPEN CITY',
            title: { en: 'Guarantee Tiangong Civilian Safe Passage', th: 'เปิดเส้นทางปลอดภัยแก่พลเรือน' },
            summary: {
              en: 'Rommel’s AUF liaison brokers local cooperation, supplying armored units for Sakhalin.',
              th: 'รอมเมลประสานความร่วมมือท้องถิ่น ส่งรถถังและกำลังพลเสริมสู่แนวรบซาฮาลิน',
            },
            consequenceTag: { en: '+1 ARMOR · +70 MP', th: '+1 รถถัง · +70 กำลังพล' },
            honorDelta: 1,
            effects: { extraArmor: 1, reqBonus: 70 },
          },
          {
            id: 'jpn_03_shatter_causeway',
            code: 'SHATTER SPAN',
            title: { en: 'Demolish Yangtze Rail Bridges Behind You', th: 'ระเบิดสะพานแยงซีตัดหลัง' },
            summary: {
              en: 'Prevent any counter-offensive and stockpile heavy shells for the northern winter.',
              th: 'ตัดขาดการตีโต้ทั้งหมดและสะสมกระสุนหนักมหาศาลสำหรับฤดูหนาวตอนเหนือ',
            },
            consequenceTag: { en: '+70 AMMO · Bridge Pre-Damaged', th: '+70 กระสุน · สะพานเสียหายล่วงหน้า' },
            honorDelta: -1,
            effects: { munitionsBonus: 70, bridgePreDamaged: true },
          },
        ],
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
        consequenceChoices: [
          {
            id: 'jpn_04_northern_fuel',
            code: 'TAP OILFIELDS',
            title: { en: 'Secure Sakhalin Oilfields Peacefully', th: 'เปิดบ่อน้ำมันซาฮาลินร่วมกัน' },
            summary: {
              en: 'Fuel Yamamoto’s full carrier air group and armored corps for the Pacific finale.',
              th: 'ส่งเชื้อเพลิงและฝูงบินเต็มอัตราศึกให้กองเรือผสมในสมรภูมิสุดท้าย',
            },
            consequenceTag: { en: '+50 FUEL · +1 AIR WING', th: '+50 เชื้อเพลิง · +1 ฝูงบิน' },
            honorDelta: 1,
            effects: { fuelBonus: 50, extraAir: 1 },
          },
          {
            id: 'jpn_04_fleet_barrage',
            code: 'FLEET BARRAGE',
            title: { en: 'Order Relentless Coastal Bombardment', th: 'ระดมยิงปืนใหญ่เรือไม่หยุดยั้ง' },
            summary: {
              en: 'Crush the northern port facilities and redeploy heavy Monitors to the final river.',
              th: 'ทำลายป้อมชายฝั่งตอนเหนือและส่งเรือปืนใหญ่พร้อมกระสุนลงใต้สู่ศึกตัดสิน',
            },
            consequenceTag: { en: '+1 NAVAL · Enemy Fort -1', th: '+1 เรือรบ · ป้อมข้าศึก -1' },
            honorDelta: -1,
            effects: { extraNaval: 1, enemyFortDelta: -1 },
          },
        ],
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
        consequenceChoices: [
          {
            id: 'jpn_05_pacific_concord',
            code: 'PACIFIC CONCORD',
            title: { en: 'Ratify the Shinsekai Pacific Concord', th: 'รับรองสนธิสัญญาแปซิฟิกชินเซไค' },
            summary: {
              en: 'Found a cooperative Asian United Front guaranteeing open sea lanes.',
              th: 'สถาปนาแนวร่วมเอเชียแห่งความร่วมมือและเปิดเสรีเส้นทางเดินเรือแปซิฟิก',
            },
            consequenceTag: { en: 'Shifts Ending → HONORABLE', th: 'กำหนดฉากจบ → สหภาพแปซิฟิก' },
            honorDelta: 2,
            effects: { reqBonus: 100 },
          },
          {
            id: 'jpn_05_steel_dominion',
            code: 'STEEL DOMINION',
            title: { en: 'Proclaim Absolute Imperial Maritime Rule', th: 'ประกาศอำนาจทางทะเลจักรวรรดิเบ็ดเสร็จ' },
            summary: {
              en: 'Fortify every Pacific strait under permanent carrier and monitor blockade.',
              th: 'ปิดล้อมและเสริมป้อมทุกช่องแคบแปซิฟิกภายใต้กองเรือบรรทุกเครื่องบินอย่างถาวร',
            },
            consequenceTag: { en: 'Shifts Ending → IRON FIST', th: 'กำหนดฉากจบ → อำนาจเหล็กกล้า' },
            honorDelta: -2,
            effects: { munitionsBonus: 100 },
          },
        ],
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
  difficultyOverride?: AiDifficulty,
  consequenceMods?: CampaignMissionConsequenceMods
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
    mapSize: mission.mapSize ?? 40,
    unlockedUnits: [...ALL_CAMPAIGN_UNITS],
    startingReqBonus: mission.startingReqBonus,
    startingTickets: mission.startingTickets,
    consequenceMods,
  };
}
