import { STRATEGIC_I18N } from './strategicI18n';
import { TACTICAL_I18N } from './tacticalI18n';

export type Language = 'en' | 'th';

export interface BilingualText {
  en: string;
  th: string;
}

export function tText(text: BilingualText, lang: Language): string {
  return lang === 'th' ? text.th : text.en;
}

export const HOMEPAGE_I18N: { en: Record<string, string>; th: Record<string, string> } = {
  en: {
    'home.badge': 'FUYUKIVERSE // A003 SEASON 6 • CODENAME RRR',
    'home.playNow': 'PLAY NOW IN BROWSER',
    'home.continueCampaign': 'CONTINUE CAMPAIGN',
    'home.downloadApk': 'DOWNLOAD ANDROID APK',
    'home.commandHub': 'COMMAND HUB',
    'home.fieldManual': 'FIELD MANUAL',
    'home.heroKicker': 'DUAL-LAYER 1935 GRAND RTS • WEB & OFFLINE ANDROID',
    'home.heroDesc':
      'Command any of 54 canonical 1935 nations across 10,986 high-density provinces grouped into 842 administrative States, draft HOI4-style peace treaties, manage supply lines and global diplomacy, then drop straight into Company of Heroes–inspired 2D isometric tactical battles.',
    'home.secFeatures': '01 // DUAL-LAYER WARFARE',
    'home.secBlocs': '02 // FIVE IDEOLOGICAL BLOCS OF 1935',
    'home.secFlashpoints': '03 // INSTANT FLASHPOINT SKIRMISHES',
    'home.secLore': '04 // THE PROMISE OF HEARTLAND (1919–1935)',
    'home.secControls': '05 // COMMAND CONTROLS (DESKTOP & TOUCH)',
    'home.deployFlashpoint': 'DEPLOY TO SECTOR',
    'home.backHome': 'HOME',
  },
  th: {
    'home.badge': 'ฟุยุกิเวิร์ส // A003 ซีซัน 6 • รหัส RRR',
    'home.playNow': 'เล่นทันทีบนเว็บ',
    'home.continueCampaign': 'เล่นแคมเปญต่อ',
    'home.downloadApk': 'ดาวน์โหลด APK แอนดรอยด์',
    'home.commandHub': 'ศูนย์บัญชาการ',
    'home.fieldManual': 'คู่มือสนามรบ',
    'home.heroKicker': 'มหาสงครามยุทธศาสตร์สองชั้น 1935 • เว็บและแอนดรอยด์ออฟไลน์',
    'home.heroDesc':
      'บัญชาการชาติใดก็ได้จากทั้งหมด 54 ชาติในจักรวาลปี 1935 บนแผนที่ 10,986 จังหวัดใน 842 รัฐ พร้อมระบบประชุมสนธิสัญญาสันติภาพสไตล์ HOI4 การส่งกำลังบำรุงและการทูตโลก แล้วซูมเข้าสู่สมรภูมิไอโซเมตริกสไตล์ Company of Heroes แบบเรียลไทม์',
    'home.secFeatures': '01 // สงครามสองระดับ (ยุทธศาสตร์ + ยุทธวิธี)',
    'home.secBlocs': '02 // ห้ากลุ่มมหาอำนาจแห่งปี 1935',
    'home.secFlashpoints': '03 // สมรภูมิจุดปะทะด่วน (คลิกเดียวลุยทันที)',
    'home.secLore': '04 // คำสัญญาแห่งฮาร์ทแลนด์ (1919–1935)',
    'home.secControls': '05 // การควบคุมบัญชาการ (พีซีและหน้าจอสัมผัส)',
    'home.deployFlashpoint': 'ส่งกำลังเข้าสมรภูมิ',
    'home.backHome': 'หน้าแรก',
  },
};

export const UNIFIED_I18N: { en: Record<string, string>; th: Record<string, string> } = {
  en: {
    ...HOMEPAGE_I18N.en,
    ...STRATEGIC_I18N.en,
    ...TACTICAL_I18N.en,
  },
  th: {
    ...HOMEPAGE_I18N.th,
    ...STRATEGIC_I18N.th,
    ...TACTICAL_I18N.th,
  },
};

export function tr(key: string, lang: Language, fallback?: string): string {
  return UNIFIED_I18N[lang][key] ?? UNIFIED_I18N.en[key] ?? fallback ?? key;
}

export const UI_STRINGS = {
  gameTitle: {
    en: 'FUYUKIVERSE: THE PROMISE OF HEARTLAND',
    th: 'ฟุยุกิเวิร์ส: คำสัญญาแห่งฮาร์ทแลนด์',
  },
  subtitle: {
    en: '1935 • CODENAME RRR — DUAL-LAYER GRAND RTS',
    th: '1935 • รหัสปฏิบัติการ RRR — มหาสงครามยุทธศาสตร์สองชั้น',
  },
  grandCampaign: {
    en: '1935 Grand Campaign',
    th: 'แคมเปญใหญ่ 1935',
  },
  skirmishBattle: {
    en: 'Skirmish Quick-Battle',
    th: 'ศึกยุทธวิธีด่วน (Skirmish)',
  },
  loadCampaign: {
    en: 'Load Saved Campaign',
    th: 'โหลดแคมเปญที่บันทึกไว้',
  },
  selectNation: {
    en: 'Select Great Power (1935)',
    th: 'เลือกมหาอำนาจ (1935)',
  },
  startCampaign: {
    en: 'Launch 1935 Campaign',
    th: 'เริ่มแคมเปญ 1935',
  },
  back: {
    en: 'Back',
    th: 'กลับ',
  },
  resources: {
    industry: { en: 'Industry (IC)', th: 'อุตสาหกรรม (IC)' },
    manpower: { en: 'Manpower', th: 'กำลังพล' },
    oil: { en: 'Oil & Fuel', th: 'น้ำมันเชื้อเพลิง' },
    politicalPower: { en: 'Political Power', th: 'อำนาจการเมือง (PP)' },
    requisition: { en: 'Requisition', th: 'เสบียงยุทธวิธี' },
  },
  panels: {
    production: { en: 'Production', th: 'การผลิต' },
    technology: { en: 'Tech & Projects', th: 'เทคโนโลยีและโครงการ' },
    diplomacy: { en: 'Diplomacy & Blocs', th: 'การทูตและกลุ่มอำนาจ' },
    characters: { en: 'Characters & Ideas', th: 'บุคคลสำคัญและแนวคิดชาติ' },
    saveLoad: { en: 'Save / Load', th: 'บันทึก / โหลด' },
  },
  mapModes: {
    political: { en: 'Political', th: 'การเมือง' },
    bloc: { en: 'Blocs', th: 'กลุ่มอำนาจ' },
    resource: { en: 'Resources', th: 'ทรัพยากร' },
    supply: { en: 'Supply & Fronts', th: 'ส่งกำลัง/แนวรบ' },
  },
  speed: {
    paused: { en: 'PAUSED', th: 'หยุดชั่วคราว' },
  },
  province: {
    owner: { en: 'Controlled by', th: 'ควบคุมโดย' },
    biome: { en: 'Terrain', th: 'ภูมิประเทศ' },
    vp: { en: 'Victory Points', th: 'คะแนนชัยชนะ' },
    factories: { en: 'Factories', th: 'โรงงาน' },
    forts: { en: 'Fortifications', th: 'ป้อมปราการ' },
    airbase: { en: 'Airbase', th: 'ฐานทัพอากาศ' },
    buildFactory: { en: 'Build Factory', th: 'สร้างโรงงาน' },
    buildFort: { en: 'Build Fort', th: 'สร้างป้อม' },
    buildAirbase: { en: 'Build Airbase', th: 'สร้างฐานทัพอากาศ' },
    recruitDivision: { en: 'Raise Division', th: 'เกณฑ์กองพล' },
    garrison: { en: 'Stationed Armies', th: 'กองทัพที่ประจำการ' },
    moveHint: {
      en: 'Select your army, then click any reachable province to plot a multi-hop march or attack.',
      th: 'เลือกกองทัพของคุณ แล้วคลิกจังหวัดเป้าหมายเพื่อวางเส้นทางเคลื่อนทัพหรือเข้าตี',
    },
  },
  diplomacy: {
    atWar: { en: 'AT WAR', th: 'กำลังทำสงคราม' },
    allied: { en: 'ALLIED', th: 'พันธมิตร' },
    neutral: { en: 'NEUTRAL', th: 'เป็นกลาง' },
    declareWar: { en: 'Declare War', th: 'ประกาศสงคราม' },
    offerPeace: { en: 'Offer Peace', th: 'เสนอสันติภาพ' },
    lendLease: { en: 'Send Lend-Lease', th: 'ส่งความช่วยเหลือ' },
    inviteBloc: { en: 'Invite to Bloc', th: 'เชิญเข้ากลุ่มอำนาจ' },
  },
  battle: {
    clashDetected: { en: 'BATTLE ENGAGEMENT', th: 'การปะทะทางทหาร' },
    enterIsometric: { en: 'Command Isometric Battle', th: 'บัญชาการศึกไอโซเมตริก' },
    autoResolve: { en: 'Auto-Resolve', th: 'คำนวณผลอัตโนมัติ' },
    attacker: { en: 'Attacker', th: 'ฝ่ายบุก' },
    defender: { en: 'Defender', th: 'ฝ่ายตั้งรับ' },
    victory: { en: 'VICTORY', th: 'ชัยชนะ' },
    defeat: { en: 'DEFEAT', th: 'ความพ่ายแพ้' },
    returnToMap: { en: 'Return to Strategic Map', th: 'กลับสู่แผนที่ยุทธศาสตร์' },
    returnToTitle: { en: 'Return to Title', th: 'กลับหน้าหลัก' },
    buildMenu: { en: 'Construct', th: 'ก่อสร้าง' },
    trainMenu: { en: 'Train Units', th: 'ฝึกกำลังพล' },
    specialAbility: { en: 'General Ability', th: 'ความสามารถแม่ทัพ' },
    retreat: { en: 'Retreat', th: 'ถอนทัพ' },
    controlsHint: {
      en: 'WASD/Arrows: Pan • Q: Attack-Move • X: Stop • R: Retreat • G: Hold • RMB: Move/Attack',
      th: 'WASD/ลูกศร: เลื่อนกล้อง • Q: บุกโจมตี • X: หยุด • R: ถอนกำลัง • G: ตรึงแนว • คลิกขวา: เคลื่อนที่/ตี',
    },
  },
  biomes: {
    plains: { en: 'Plains', th: 'ที่ราบ' },
    urban: { en: 'Urban / Metropolis', th: 'เมืองหลวง / เขตเมือง' },
    desert: { en: 'Desert', th: 'ทะเลทราย' },
    steppe: { en: 'Steppe', th: 'ทุ่งหญ้าสเตปป์' },
    mountain: { en: 'Mountain', th: 'เทือกเขา' },
    jungle: { en: 'Jungle', th: 'ป่าดงดิบ' },
    snow: { en: 'Tundra / Snow', th: 'ทุนดรา / หิมะ' },
  },
} as const;
