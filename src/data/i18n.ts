export type Language = 'en' | 'th';

export interface BilingualText {
  en: string;
  th: string;
}

export function tText(text: BilingualText, lang: Language): string {
  return lang === 'th' ? text.th : text.en;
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
      en: 'Select your army, then click an adjacent province to march or attack.',
      th: 'เลือกกองทัพของคุณ แล้วคลิกจังหวัดข้างเคียงเพื่อเคลื่อนทัพหรือโจมตี',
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
      en: 'LMB/Drag: Select • RMB: Move/Attack • WASD/Arrows: Pan • Scroll: Zoom',
      th: 'คลิกซ้าย/ลาก: เลือก • คลิกขวา: เคลื่อนที่/โจมตี • WASD: เลื่อนกล้อง • สกรอลล์: ซูม',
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
