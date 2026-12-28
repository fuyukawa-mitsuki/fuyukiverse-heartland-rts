import type { Language } from './i18n';

/**
 * Modular Strategic-layer localization dictionary (merged into i18n.ts in M5,
 * used directly by M3 Strategic components).
 */
export const STRATEGIC_I18N: {
  en: Record<string, string>;
  th: Record<string, string>;
} = {
  en: {
    mapModeSupply: 'Supply',
    supplied: 'SUPPLIED',
    unsupplied: 'UNSUPPLIED (-35%)',
    encircledWarning: 'ENCIRCLED — CUT OFF FROM SUPPLY HUB (-35% COMBAT)',
    splitArmy: 'Split',
    mergeArmies: 'Merge',
    reinforceArmy: 'Reinforce',
    cancelMarch: 'Halt',
    multiHopHint: 'Select your army, then click any reachable province to queue a multi-hop march or attack.',
    marchBanner: 'MARCH ORDER: {army} — TAP ANY REACHABLE PROVINCE',
    routeQueued: '{hops} HOP(S) QUEUED',
    morale: 'MORALE',
    veterancy: 'VET',
    searchNations: 'Search nation, capital, ISO...',
    allBlocs: 'ALL',
    atWarFilter: 'AT WAR',
    cooldownDays: 'CD {days}D',
    battleOdds: 'ESTIMATED COMBAT ODDS',
    terrainModifier: 'TERRAIN MODIFIER',
    fortBonus: 'FORTIFICATION',
    supplyPenalty: 'SUPPLY PENALTY',
    techReadiness: 'DOCTRINE & TECH',
    atomicReady: 'ATOMIC STRIKE READY',
    visionBonus: '+{n} VISION',
    chronicleVictory: 'HEARTLAND VICTORY',
    chronicleDefeat: 'CAMPAIGN DEFEAT',
    chronicleSubtitle: '1935–1936 GRAND CAMPAIGN ARCHIVE',
    reasonWorldControl: 'Your bloc achieved decisive hegemony over 55%+ of global provinces.',
    reasonRivalBlocs: 'All rival Great Powers have been neutralized across the globe.',
    reasonNoProvinces: 'Your last province has fallen to enemy forces.',
    statDaysElapsed: 'DAYS ELAPSED',
    statProvincesHeld: 'PROVINCES HELD',
    statBlocControl: 'BLOC CONTROL',
    statBattlesRecord: 'BATTLES (W / L)',
    statTechsUnlocked: 'TECHS UNLOCKED',
    continueCampaign: 'Continue Campaign',
    newCampaign: 'New Campaign',
    returnToTitle: 'Return to Title',
    alliedGarrison: '+{n} ALLIED CORPS',
    localGarrison: 'LOCAL GARRISON',
  },
  th: {
    mapModeSupply: 'ส่งกำลัง',
    supplied: 'มีสายส่งกำลัง',
    unsupplied: 'ขาดสายส่งกำลัง (-35%)',
    encircledWarning: 'ถูกโอบล้อม — ขาดการเชื่อมต่อฐานส่งกำลัง (-35% พลังรบ)',
    splitArmy: 'แยกทัพ',
    mergeArmies: 'รวมทัพ',
    reinforceArmy: 'เสริมกำลัง',
    cancelMarch: 'หยุดทัพ',
    multiHopHint: 'เลือกกองทัพของคุณ แล้วคลิกจังหวัดที่เข้าถึงได้เพื่อวางเส้นทางเคลื่อนทัพหลายช่วงหรือโจมตี',
    marchBanner: 'สั่งเคลื่อนทัพ: {army} — แตะจังหวัดเป้าหมาย',
    routeQueued: 'รอเดินทัพ {hops} ช่วง',
    morale: 'ขวัญกำลังใจ',
    veterancy: 'ความชำนาญ',
    searchNations: 'ค้นหาชื่อประเทศ เมืองหลวง หรือ ISO...',
    allBlocs: 'ทั้งหมด',
    atWarFilter: 'ทำสงคราม',
    cooldownDays: 'รอ {days} วัน',
    battleOdds: 'ประเมินโอกาสชนะการรบ',
    terrainModifier: 'ตัวคูณภูมิประเทศ',
    fortBonus: 'ป้อมปราการ',
    supplyPenalty: 'โทษขาดส่งกำลัง',
    techReadiness: 'เทคโนโลยีและหลักนิยม',
    atomicReady: 'พร้อมโจมตีด้วยปรมาณู',
    visionBonus: '+{n} ระยะมองเห็น',
    chronicleVictory: 'ชัยชนะแห่งฮาร์ทแลนด์',
    chronicleDefeat: 'ความพ่ายแพ้ในแคมเปญ',
    chronicleSubtitle: 'บันทึกประวัติศาสตร์แคมเปญใหญ่ 1935–1936',
    reasonWorldControl: 'กลุ่มอำนาจของคุณยึดครองจังหวัดทั่วโลกเกิน 55% อย่างเด็ดขาด',
    reasonRivalBlocs: 'มหาอำนาจคู่แข่งทั้งหมดถูกพิชิตลงอย่างสมบูรณ์',
    reasonNoProvinces: 'จังหวัดสุดท้ายของคุณตกอยู่ในมือข้าศึกแล้ว',
    statDaysElapsed: 'จำนวนวัน',
    statProvincesHeld: 'จังหวัดที่ครอบครอง',
    statBlocControl: 'สัดส่วนกลุ่มอำนาจ',
    statBattlesRecord: 'สถิติการรบ (ชนะ / แพ้)',
    statTechsUnlocked: 'เทคโนโลยีที่วิจัย',
    continueCampaign: 'เล่นแคมเปญต่อ',
    newCampaign: 'เริ่มแคมเปญใหม่',
    returnToTitle: 'กลับหน้าหลัก',
    alliedGarrison: '+{n} กองทัพพันธมิตร',
    localGarrison: 'กองกำลังท้องถิ่น',
  },
};

export function sText(key: string, lang: Language, vars?: Record<string, string | number>): string {
  let out = STRATEGIC_I18N[lang][key] ?? STRATEGIC_I18N.en[key] ?? key;
  if (vars) {
    for (const [k, v] of Object.entries(vars)) {
      out = out.replace(`{${k}}`, String(v));
    }
  }
  return out;
}
