import { BilingualText } from './i18n';
import { FactionId } from './factions';

export type CharacterTag = 'General' | 'Hard Technology' | 'Soft Technology' | 'Megastructure';

export interface SpecialCharacter {
  id: string;
  name: BilingualText;
  factionId: FactionId;
  tag: CharacterTag;
  title: BilingualText;
  bio: BilingualText;
  bonusSummary: BilingualText;
  modifiers: {
    combatAttack?: number;
    combatDefense?: number;
    researchSpeed?: number;
    industry?: number;
    ppGain?: number;
    visionBonus?: number;
  };
}

export const SPECIAL_CHARACTERS: SpecialCharacter[] = [
  {
    id: 'alan_turing',
    name: { en: 'Alan Turing', th: 'อลัน ทัวริง' },
    factionId: 'GBR',
    tag: 'Soft Technology',
    title: { en: 'Cambridge Cryptographer & Mathematician', th: 'นักคณิตศาสตร์และรหัสลับแห่งเคมบริดจ์' },
    bio: {
      en: 'Eton prodigy pioneering computational cryptanalysis and radar-assisted battlefield intelligence.',
      th: 'อัจฉริยะจากวิทยาลัยอีตัน ผู้บุกเบิกการถอดรหัสและการคำนวณข่าวกรองสนามรบ',
    },
    bonusSummary: { en: '+20% Research Speed, +2 Tactical Vision', th: '+20% ความเร็ววิจัย, +2 ระยะมองเห็นในสนามรบ' },
    modifiers: { researchSpeed: 0.2, visionBonus: 2 },
  },
  {
    id: 'enrico_fermi',
    name: { en: 'Enrico Fermi', th: 'เอนริโก แฟร์มี' },
    factionId: 'GBR',
    tag: 'Hard Technology',
    title: { en: 'Exiled Nuclear Physicist (RIT)', th: 'นักฟิสิกส์นิวเคลียร์ผู้ลี้ภัยจากอิตาลี' },
    bio: {
      en: 'Defected from Mussolini’s Italy in March 1934 carrying Italy’s atomic blueprints to Britain’s Royal Institute of Technology.',
      th: 'ลี้ภัยจากอิตาลีในเดือนมีนาคม 1934 พร้อมพิมพ์เขียวโครงการอาวุธปรมาณูมาอยู่กับสถาบันราชเทคโนโลยีของอังกฤษ',
    },
    bonusSummary: { en: '+25% Atomic & Hard Tech Research', th: '+25% ความเร็ววิจัยเทคโนโลยีหนักและปรมาณู' },
    modifiers: { researchSpeed: 0.25 },
  },
  {
    id: 'bernard_montgomery',
    name: { en: 'Bernard Montgomery', th: 'เบอร์นาร์ด มอนต์โกเมอรี' },
    factionId: 'GBR',
    tag: 'General',
    title: { en: 'Field Commander, Imperial Federation', th: 'แม่ทัพภาคสนามแห่งสหพันธ์จักรวรรดิ' },
    bio: {
      en: 'Methodical British strategist renowned for set-piece artillery battles and iron logistics.',
      th: 'ยอดแม่ทัพอังกฤษผู้เชี่ยวชาญการรบแบบวางแผนรัดกุมและการประสานงานปืนใหญ่',
    },
    bonusSummary: { en: '+15% Defense, +10% Attack', th: '+15% ป้องกัน, +10% โจมตี' },
    modifiers: { combatDefense: 0.15, combatAttack: 0.1 },
  },
  {
    id: 'friedrich_paulus',
    name: { en: 'Friedrich Paulus', th: 'ฟรีดริช เพาลุส' },
    factionId: 'GBR',
    tag: 'General',
    title: { en: 'Operational Staff General (UK)', th: 'นายพลเสนาธิการยุทธการ (สหราชอาณาจักร)' },
    bio: {
      en: 'Serving in the United Kingdom’s Imperial staff in the FuyukiVerse 1935 timeline.',
      th: 'นายพลเสนาธิการผู้ประจำการในกองทัพสหราชอาณาจักรในเส้นเวลาฟุยุกิเวิร์ส 1935',
    },
    bonusSummary: { en: '+12% Defense, +10% Industry Logistics', th: '+12% ป้องกัน, +10% โลจิสติกส์อุตสาหกรรม' },
    modifiers: { combatDefense: 0.12, industry: 0.1 },
  },
  {
    id: 'werner_heisenberg',
    name: { en: 'Werner Heisenberg', th: 'แวร์เนอร์ ไฮเซินแบร์ค' },
    factionId: 'GER',
    tag: 'Hard Technology',
    title: { en: 'Director of German Atomic Physics', th: 'ผู้อำนวยการโครงการฟิสิกส์ปรมาณูเยอรมนี' },
    bio: {
      en: 'Leading Germany’s secret atomic initiative since his 1925 Munich seminars.',
      th: 'นักฟิสิกส์เยอรมันผู้นำโครงการพัฒนาอาวุธปรมาณูตั้งแต่ปี 1925',
    },
    bonusSummary: { en: '+25% Hard Tech Research', th: '+25% ความเร็ววิจัยเทคโนโลยีหนัก' },
    modifiers: { researchSpeed: 0.25 },
  },
  {
    id: 'eva_braun',
    name: { en: 'Eva Braun', th: 'อีวา บราวน์' },
    factionId: 'GER',
    tag: 'Hard Technology',
    title: { en: '"The Witch from Germany"', th: '“แม่มดจากเยอรมนี”' },
    bio: {
      en: 'Dubbed "The Witch from Germany" by French AFP for her brilliant breakthroughs in experimental military hardware.',
      th: 'สำนักข่าว AFP ขนานนามว่า “แม่มดจากเยอรมนี” จากอัจฉริยภาพด้านเทคโนโลยีอาวุธขั้นสูง',
    },
    bonusSummary: { en: '+15% Research, +10% Armor Attack', th: '+15% ความเร็ววิจัย, +10% พลังโจมตียานเกราะ' },
    modifiers: { researchSpeed: 0.15, combatAttack: 0.1 },
  },
  {
    id: 'hermann_sorgel',
    name: { en: 'Hermann Sörgel', th: 'เฮอร์มานน์ โซเกิล' },
    factionId: 'GER',
    tag: 'Megastructure',
    title: { en: 'Architect of Atlantropa', th: 'สถาปนิกแห่งโครงการแอตแลนโทรปา' },
    bio: {
      en: 'Visionary engineer proposing the monumental Atlantropa hydroelectric dam across the Mediterranean.',
      th: 'วิศวกรผู้เสนอแผนโครงการเมกะสตรัคเจอร์แอตแลนโทรปาเพื่อพลิกโฉมทวีปยุโรป',
    },
    bonusSummary: { en: '+20% Industrial Output', th: '+20% กำลังผลิตอุตสาหกรรม' },
    modifiers: { industry: 0.2 },
  },
  {
    id: 'philippe_petain',
    name: { en: 'Marshal Philippe Pétain', th: 'จอมพล ฟิลิป เปแต็ง' },
    factionId: 'FRA',
    tag: 'General',
    title: { en: 'Supreme Commander of the French Republic', th: 'ผู้บัญชาการทหารสูงสุดแห่งสาธารณรัฐฝรั่งเศส' },
    bio: {
      en: 'Wields unmatched authority in Paris; seized Spanish Morocco and Equatorial Guinea to block Mussolini.',
      th: 'ผู้มีบารมีสูงสุดในกองทัพฝรั่งเศส ผู้สั่งยึดอาณานิคมสเปนในแอฟริกาเพื่อสกัดอิตาลี',
    },
    bonusSummary: { en: '+20% Defense, +15% Political Power', th: '+20% ป้องกัน, +15% อำนาจการเมือง' },
    modifiers: { combatDefense: 0.2, ppGain: 0.15 },
  },
  {
    id: 'erwin_rommel',
    name: { en: 'Erwin Rommel', th: 'แอร์วีน รอมเมล' },
    factionId: 'CHI',
    tag: 'General',
    title: { en: 'Commander of the Steel Cavalry (China)', th: 'แม่ทัพกองพลทหารม้าเหล็ก (สาธารณรัฐจีน)' },
    bio: {
      en: 'Master of maneuver warfare serving Nanjing, turning China’s mechanized corps into the feared Steel Cavalry.',
      th: 'ยอดแม่ทัพสงครามเคลื่อนที่เร็วผู้ประจำการในจีน ปั้นกองพลยานเกราะ “Steel Cavalry” อันเกรียงไกร',
    },
    bonusSummary: { en: '+22% Attack, +10% Defense', th: '+22% โจมตี, +10% ป้องกัน' },
    modifiers: { combatAttack: 0.22, combatDefense: 0.1 },
  },
  {
    id: 'j_robert_oppenheimer',
    name: { en: 'J. Robert Oppenheimer', th: 'จูเลียส โรเบิร์ต ออปเพนไฮเมอร์' },
    factionId: 'USA',
    tag: 'Hard Technology',
    title: { en: 'Lead American Theoretical Physicist', th: 'หัวหน้านักฟิสิกส์ทฤษฎีแห่งสหรัฐฯ' },
    bio: {
      en: 'Spearheading America’s cutting-edge atomic and energy weapons program.',
      th: 'ผู้นำโครงการวิจัยฟิสิกส์พลังงานสูงและอาวุธปรมาณูแห่งสหรัฐอเมริกา',
    },
    bonusSummary: { en: '+25% Research Speed', th: '+25% ความเร็ววิจัย' },
    modifiers: { researchSpeed: 0.25 },
  },
  {
    id: 'karl_donitz',
    name: { en: 'Karl Dönitz', th: 'คาร์ล เดอนิทซ์' },
    factionId: 'USA',
    tag: 'General',
    title: { en: 'Honorary Naval Advisor (US Dept. of Defense)', th: 'ที่ปรึกษากิตติมศักดิ์กระทรวงกลาโหมสหรัฐฯ' },
    bio: {
      en: 'Advising Washington to build carrier battle groups and long-range submarines for a coming Pacific showdown.',
      th: 'เสนอให้กองทัพสหรัฐฯ พัฒนาเรือบรรทุกเครื่องบินและเรือดำน้ำเพื่อรับมือศึกใหญ่ในแปซิฟิก',
    },
    bonusSummary: { en: '+15% Attack, +15% Industry', th: '+15% โจมตี, +15% อุตสาหกรรม' },
    modifiers: { combatAttack: 0.15, industry: 0.15 },
  },
  {
    id: 'shumei_okawa',
    name: { en: 'Shūmei Ōkawa', th: 'ชูเม โอกะวะ' },
    factionId: 'JPN',
    tag: 'Soft Technology',
    title: { en: 'Architect of the New World (新世界) Thesis', th: 'ผู้วางรากฐานสุญนิพนธ์ “โลกใหม่” (新世界)' },
    bio: {
      en: 'Ideological architect of the Asian United Front and Japan’s demand for the Fourth Seat of the IAN Guardian Council.',
      th: 'นักคิดผู้อยู่เบื้องหลังแนวร่วมเอเชียและข้อเรียกร้องเก้าอี้ที่ 4 ในคณะมนตรีผู้อภิบาล IAN',
    },
    bonusSummary: { en: '+25% Political Power, +10% Attack', th: '+25% อำนาจการเมือง, +10% โจมตี' },
    modifiers: { ppGain: 0.25, combatAttack: 0.1 },
  },
  {
    id: 'benito_mussolini',
    name: { en: 'Benito Mussolini', th: 'เบนิโต มุสโสลินี' },
    factionId: 'ITA',
    tag: 'General',
    title: { en: 'Duce of Imperium Secundum', th: 'ดูเชแห่งจักรวรรดิโรมันที่สอง' },
    bio: {
      en: 'Architect of the Treaty of Rome, seeking total hegemony over the Mediterranean, Red Sea, and Persian Gulf.',
      th: 'ผู้นำสูงสุดผู้สถาปนาสนธิสัญญาแห่งโรม มุ่งครอบครองเมดิเตอร์เรเนียน ทะเลแดง และอ่าวเปอร์เซีย',
    },
    bonusSummary: { en: '+18% Attack, +15% Political Power', th: '+18% โจมตี, +15% อำนาจการเมือง' },
    modifiers: { combatAttack: 0.18, ppGain: 0.15 },
  },
  {
    id: 'eurasian_high_command',
    name: { en: 'Petrograd Eurasian Stavka', th: 'กองบัญชาการใหญ่ยูเรเซีย เปโตรกราด' },
    factionId: 'RUS',
    tag: 'General',
    title: { en: 'Heartland Combined Arms Directorate', th: 'กองบัญชาการยุทธการร่วมแห่งฮาร์ทแลนด์' },
    bio: {
      en: 'Coordinates joint Eurasian Union armies across Eastern Europe, Anatolia, and the Mongolian steppe.',
      th: 'ประสานงานกองทัพสหภาพยูเรเซียตั้งแต่ยุโรปตะวันออก อานาโตเลีย ไปจนถึงทุ่งหญ้ามองโกเลีย',
    },
    bonusSummary: { en: '+15% Attack, +15% Defense', th: '+15% โจมตี, +15% ป้องกัน' },
    modifiers: { combatAttack: 0.15, combatDefense: 0.15 },
  },
];
