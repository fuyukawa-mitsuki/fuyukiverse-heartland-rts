import { BilingualText } from './i18n';
import { FactionId } from './factions';

export interface EventChoice {
  id: string;
  label: BilingualText;
  effectText: BilingualText;
  effects: {
    industryDelta?: number;
    manpowerDelta?: number;
    oilDelta?: number;
    ppDelta?: number;
    declareWarWith?: FactionId;
    spawnArmyProvinceId?: string;
    spawnArmyStrength?: number;
    grantTechId?: string;
  };
}

export interface LoreEvent {
  id: string;
  triggerDay: number; // Days since Jan 1, 1935
  targetFactions?: FactionId[]; // Empty/undefined = all playable factions see it
  dateLabel: BilingualText;
  title: BilingualText;
  description: BilingualText;
  choices: EventChoice[];
}

export const LORE_EVENTS: LoreEvent[] = [
  {
    id: 'ian_emergency_1935',
    triggerDay: 4, // Jan 5, 1935
    dateLabel: { en: '5 January 1935', th: '5 มกราคม 1935' },
    title: {
      en: 'IAN Emergency Assembly in Brussels',
      th: 'การประชุมสมัชชาใหญ่ฉุกเฉินสมาคมประชาชาติสากล (IAN)',
    },
    description: {
      en: 'Belgium-Netherlands convenes an emergency session of the International Association of Nations over the Palestinian Civil War. Japan demands the Mongolian Civil War be added to the agenda—and presses its claim for a Fourth Seat on the Guardian Council.',
      th: 'ผู้แทนเบลเยียม-เนเธอร์แลนด์เรียกประชุมฉุกเฉินสมาคมประชาชาติสากลเพื่อยุติสงครามกลางเมืองปาเลสไตน์ ขณะที่ผู้แทนญี่ปุ่นเสนอให้นำวิกฤตมองโกเลียเข้าวาระ และทวงสิทธิ์เก้าอี้ที่ 4 แห่งคณะมนตรีผู้อภิบาล',
    },
    choices: [
      {
        id: 'ian_support_peace',
        label: { en: 'Back Diplomatic Resolution & Collective Security', th: 'สนับสนุนมติทางการทูตและความมั่นคงร่วม' },
        effectText: { en: '+40 Political Power, +60 Industry', th: '+40 อำนาจการเมือง, +60 อุตสาหกรรม' },
        effects: { ppDelta: 40, industryDelta: 60 },
      },
      {
        id: 'ian_mobilize',
        label: { en: 'Treat the Assembly as Toothless — Mobilize Reserves', th: 'มองว่าสมาคมไร้เขี้ยวเล็บ — ระดมกำลังสำรองทันที' },
        effectText: { en: '+90 Manpower, +50 Oil, -15 PP', th: '+90 กำลังพล, +50 น้ำมัน, -15 PP' },
        effects: { manpowerDelta: 90, oilDelta: 50, ppDelta: -15 },
      },
    ],
  },
  {
    id: 'mongolia_60km_crisis',
    triggerDay: 14, // Jan 15, 1935
    dateLabel: { en: '15 January 1935', th: '15 มกราคม 1935' },
    title: {
      en: '60 Kilometers from Ulaanbaatar!',
      th: 'วิกฤตมองโกเลีย: 60 กิโลเมตรถึงอูลานบาตอร์!',
    },
    description: {
      en: 'Pro-Russian steppe divisions have encircled Ulaanbaatar within 60 kilometers. The Imperial Japanese Army warns the Navy-led cabinet that if Mongolia falls, a chain reaction will destabilize Manchuria and all of East Asia.',
      th: 'กองทัพฝ่ายฝักใฝ่รัสเซียโอบล้อมเมืองหลวงอูลานบาตอร์ในระยะไม่ถึง 60 กม. กองทัพบกญี่ปุ่นเตือนรัฐบาลกองทัพเรือว่าหากมองโกเลียแตก จะเกิดปฏิกิริยาลูกโซ่สั่นคลอนทั่วเอเชียตะวันออก',
    },
    choices: [
      {
        id: 'mongolia_intervene',
        label: { en: 'Dispatch Expeditionary Supplies & Volunteers', th: 'ส่งกองกำลังอาสาและยุทธปัจจัยแทรกแซง' },
        effectText: { en: '+35 PP, +120 Manpower, -60 Industry', th: '+35 PP, +120 กำลังพล, -60 อุตสาหกรรม' },
        effects: { ppDelta: 35, manpowerDelta: 120, industryDelta: -60 },
      },
      {
        id: 'mongolia_observe',
        label: { en: 'Observe Closely & Fortify Home Frontiers', th: 'เฝ้าดูสถานการณ์และเสริมแนวป้องกันประเทศ' },
        effectText: { en: '+90 Industry, +40 Oil', th: '+90 อุตสาหกรรม, +40 น้ำมัน' },
        effects: { industryDelta: 90, oilDelta: 40 },
      },
    ],
  },
  {
    id: 'palestine_hejaz_crisis',
    triggerDay: 28, // Jan 29, 1935
    dateLabel: { en: '29 January 1935', th: '29 มกราคม 1935' },
    title: {
      en: 'Hejaz & Nejd Royal Council — Lawrence’s Mediation',
      th: 'วิกฤตสองราชสำนักฮิญาซ-นัจญด์ และการไกล่เกลี่ยของลอว์เรนซ์',
    },
    description: {
      en: 'Following the Acre incident and Britain’s 1st Specialised Battalion landing at Tel Aviv, King Abdullah of Hejaz clashes with King Abdulaziz of Nejd over Anglo-Dutch oil concessions. State Advisor T.E. Lawrence urges restraint as the Middle East teeters on general war.',
      th: 'หลังเหตุการณ์เมืองเอเคอร์และการส่งกองพันพิเศษที่ 1 ของอังกฤษเข้าเทลอาวีฟ กษัตริย์อับดุลเลาะห์แห่งฮิญาซขัดแย้งกับกษัตริย์อับดุลอะซีซแห่งนัจญด์เรื่องสัมปทานน้ำมัน โดยมีโทมัส เอ็ดเวิร์ด ลอว์เรนซ์ พยายามไกล่เกลี่ย',
    },
    choices: [
      {
        id: 'mideast_oil_deal',
        label: { en: 'Secure Emergency Oil Concessions', th: 'เจรจาสัมปทานน้ำมันฉุกเฉิน' },
        effectText: { en: '+140 Oil, +20 PP', th: '+140 น้ำมัน, +20 PP' },
        effects: { oilDelta: 140, ppDelta: 20 },
      },
      {
        id: 'mideast_arms_shipment',
        label: { en: 'Fund Strategic Levant Garrisons', th: 'สนับสนุนกำลังพลและอาวุธในแนวรบเลแวนต์' },
        effectText: { en: '+80 Manpower, +70 Industry', th: '+80 กำลังพล, +70 อุตสาหกรรม' },
        effects: { manpowerDelta: 80, industryDelta: 70 },
      },
    ],
  },
  {
    id: 'spanish_civil_war_escalation',
    triggerDay: 45, // Feb 15, 1935
    dateLabel: { en: '15 February 1935', th: '15 กุมภาพันธ์ 1935' },
    title: {
      en: 'No Step Back: Iberian Escalation',
      th: 'No Step Back: ไฟสงครามกลางเมืองสเปนปะทุหนัก',
    },
    description: {
      en: 'Mussolini’s legions pour artillery into Nationalist Spain while Marshal Pétain’s French garrisons tighten their grip on Spanish Morocco. Both sides test new armored and aerial doctrines on Iberian soil.',
      th: 'กองกำลังสนับสนุนของมุสโสลินีส่งอาวุธหนักให้ฝ่ายฟรังโก ขณะที่จอมพลเปแต็งตรึงกำลังในโมร็อกโก สนามรบไอบีเรียกลายเป็นลานทดสอบยานเกราะและเครื่องบินรุ่นใหม่',
    },
    choices: [
      {
        id: 'spain_study_tactics',
        label: { en: 'Send Military Attachés to Study Combined Arms', th: 'ส่งทูตทหารศึกษาหลักนิยมรบสมัยใหม่' },
        effectText: { en: 'Unlock Combined Arms Infantry + 30 PP', th: 'ปลดล็อกเทคโนโลยีทหารราบผสมเหล่า + 30 PP' },
        effects: { grantTechId: 'land_1', ppDelta: 30 },
      },
      {
        id: 'spain_war_profiteer',
        label: { en: 'Export Munitions & Expand Domestic Factories', th: 'ส่งออกยุทธภัณฑ์และขยายโรงงานอุตสาหกรรม' },
        effectText: { en: '+130 Industry, +40 Oil', th: '+130 อุตสาหกรรม, +40 น้ำมัน' },
        effects: { industryDelta: 130, oilDelta: 40 },
      },
    ],
  },
  {
    id: 'atomic_race_1935',
    triggerDay: 70, // Mar 12, 1935
    dateLabel: { en: '12 March 1935', th: '12 มีนาคม 1935' },
    title: {
      en: 'The Shadow of Atomic Fire',
      th: 'เงาแห่งเพลิงปรมาณู: การแข่งขันของเหล่าอัจฉริยะ',
    },
    description: {
      en: 'Enrico Fermi’s defection to Britain exposed Italy’s nuclear blueprints, sparking an underground race between Heisenberg in Munich, Oppenheimer in America, and France’s 500-million-franc Monde Blanc program.',
      th: 'การลี้ภัยของเอนริโก แฟร์มีเปิดโปงพิมพ์เขียวปรมาณูของอิตาลี จุดชนวนการแข่งขันลับระหว่างไฮเซินแบร์คในมิวนิก ออปเพนไฮเมอร์ในอเมริกา และโครงการ Monde Blanc ของฝรั่งเศส',
    },
    choices: [
      {
        id: 'atomic_fund',
        label: { en: 'Authorize Secret Fission & Synthetic Lab Funding', th: 'อนุมัติงบลับวิจัยนิวเคลียร์และเคมีอุตสาหกรรม' },
        effectText: { en: 'Unlock Synthetic Oil & Heavy Metallurgy, -80 IC', th: 'ปลดล็อกน้ำมันสังเคราะห์และโลหะวิทยาหนัก, -80 IC' },
        effects: { grantTechId: 'hard_1', industryDelta: -80, ppDelta: 25 },
      },
      {
        id: 'atomic_conventional',
        label: { en: 'Prioritize Conventional Divisions & Fuel Stockpiles', th: 'ทุ่มงบให้กองพลปกติและคลังน้ำมันสำรอง' },
        effectText: { en: '+140 Manpower, +120 Oil', th: '+140 กำลังพล, +120 น้ำมัน' },
        effects: { manpowerDelta: 140, oilDelta: 120 },
      },
    ],
  },
  {
    id: 'rommel_steel_cavalry',
    triggerDay: 95, // Apr 6, 1935
    dateLabel: { en: '6 April 1935', th: '6 เมษายน 1935' },
    title: {
      en: 'Rommel’s Steel Cavalry Maneuvers in Nanjing',
      th: 'การซ้อมรบ “ทหารม้าเหล็ก” ของนายพลรอมเมล ณ หนานจิง',
    },
    description: {
      en: 'Outside Tiangong Palace, General Erwin Rommel demonstrates high-speed armored thrusts that stun military observers from Tokyo, Petrograd, and London alike.',
      th: 'นอกพระราชวังเทียนกง นายพลแอร์วีน รอมเมล สาธิตยุทธวิธีเจาะทะลวงยานเกราะความเร็วสูง สร้างความตื่นตะลึงแก่ผู้สังเกตการณ์จากโตเกียว เปโตรกราด และลอนดอน',
    },
    choices: [
      {
        id: 'rommel_adapt',
        label: { en: 'Reform Armored Corps Doctrine', th: 'ปฏิรูปหลักนิยมหน่วยยานเกราะ' },
        effectText: { en: '+100 Industry, +80 Manpower, +25 PP', th: '+100 อุตสาหกรรม, +80 กำลังพล, +25 PP' },
        effects: { industryDelta: 100, manpowerDelta: 80, ppDelta: 25 },
      },
      {
        id: 'rommel_counter',
        label: { en: 'Invest in Anti-Tank & Radar Defenses', th: 'ลงทุนด้านระบบเรดาร์และแนวต้านรถถัง' },
        effectText: { en: 'Unlock Radio Direction & Radar Grid', th: 'ปลดล็อกเครือข่ายวิทยุและเรดาร์' },
        effects: { grantTechId: 'soft_1', ppDelta: 20 },
      },
    ],
  },
];
