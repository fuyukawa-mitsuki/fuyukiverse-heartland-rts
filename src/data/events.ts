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

export interface EventWorldEffects {
  tensionDelta?: number;
  /** AI-vs-AI wars triggered globally if both nations still hold territory & aren't allies */
  globalWarPairs?: Array<[FactionId, FactionId]>;
  /** Automatic bloc join agreements fired globally if target is NON_ALIGNED */
  blocJoins?: Array<{ leader: FactionId; target: FactionId }>;
  /** Highlights as a major global crisis in the World News Feed */
  majorGlobalCrisis?: boolean;
}

export interface LoreEvent {
  id: string;
  triggerDay: number; // Days since Jan 1, 1935
  targetFactions?: FactionId[]; // Empty/undefined = all playable factions see it
  dateLabel: BilingualText;
  title: BilingualText;
  description: BilingualText;
  choices: EventChoice[];
  worldEffects?: EventWorldEffects;
}

export const LORE_EVENTS: LoreEvent[] = [
  {
    id: 'ian_emergency_1935',
    triggerDay: 16, // Jan 17, 1935
    dateLabel: { en: '17 January 1935', th: '17 มกราคม 1935' },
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
    triggerDay: 24, // Jan 25, 1935
    dateLabel: { en: '25 January 1935', th: '25 มกราคม 1935' },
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
  {
    id: 'catholic_schism_1935',
    triggerDay: 125, // May 6, 1935
    dateLabel: { en: '6 May 1935', th: '6 พฤษภาคม 1935' },
    title: {
      en: 'The Catholic Schism & Vatican Crisis',
      th: 'วิกฤตสังฆเภทคาทอลิกและนครวาติกัน',
    },
    description: {
      en: 'As Mussolini’s Imperium Secundum tightens political control over Rome and the Mediterranean, a bitter rift erupts between pro-Rome clergy and Atlanticist bishops across France, Poland, and Latin America, shaking diplomatic alignments.',
      th: 'เมื่อจักรวรรดิโรมันที่สองของมุสโสลินีกระชับอำนาจเหนือโรมและเมดิเตอร์เรเนียน เกิดความแตกแยกรุนแรงระหว่างฝ่ายหนุนโรมกับฝ่ายแอตแลนติกในฝรั่งเศส โปแลนด์ และละตินอเมริกา สั่นคลอนดุลการทูตโลก',
    },
    choices: [
      {
        id: 'schism_mediate',
        label: { en: 'Issue Concordat Guarantee & Stabilize Home Front', th: 'ออกคำรับรองสันติภาพทางศาสนาและรักษาเสถียรภาพภายใน' },
        effectText: { en: '+50 Political Power, +70 Industry', th: '+50 อำนาจการเมือง, +70 อุตสาหกรรม' },
        effects: { ppDelta: 50, industryDelta: 70 },
      },
      {
        id: 'schism_secular_drive',
        label: { en: 'Seize Wartime Emergency Powers & Mobilize Youth', th: 'ใช้อำนาจฉุกเฉินยามสงครามและระดมกำลังพลเยาวชน' },
        effectText: { en: '+130 Manpower, +40 Oil, -20 PP', th: '+130 กำลังพล, +40 น้ำมัน, -20 PP' },
        effects: { manpowerDelta: 130, oilDelta: 40, ppDelta: -20 },
      },
    ],
  },
  {
    id: 'manstein_hungary_1935',
    triggerDay: 160, // June 10, 1935
    dateLabel: { en: '10 June 1935', th: '10 มิถุนายน 1935' },
    title: {
      en: 'Manstein’s Armored Doctrine in Budapest',
      th: 'หลักนิยมยานเกราะของมันชไตน์ ณ บูดาเปสต์',
    },
    description: {
      en: 'In the Danube basin, Erich von Manstein oversees sweeping operational exercises with Hungary’s mobile brigades—demonstrating deep sickle-cut encirclements capable of severing entire enemy supply lines overnight.',
      th: 'ในลุ่มแม่น้ำดานูบ เอริช ฟอน มันชไตน์ บัญชาการซ้อมรบกองพลเคลื่อนที่เร็วฮังการี สาธิตยุทธวิธีเจาะโอบล้อมตัดสายส่งกำลังข้าศึกอย่างเฉียบขาด',
    },
    choices: [
      {
        id: 'manstein_raise_corps',
        label: { en: 'Commission an Elite Mobile Shock Corps at Our Capital', th: 'จัดตั้งกองพลจู่โจมเคลื่อนที่เร็วชั้นยอด ณ เมืองหลวง' },
        effectText: { en: 'Spawn Mobile Corps (4 Divs) at Capital, -60 IC, -30 Oil', th: 'จัดตั้งกองทัพเคลื่อนที่เร็ว (4 กองพล) ที่เมืองหลวง, -60 IC, -30 น้ำมัน' },
        effects: { spawnArmyProvinceId: 'CAPITAL', spawnArmyStrength: 4, industryDelta: -60, oilDelta: -30 },
      },
      {
        id: 'manstein_study_staff',
        label: { en: 'Adopt Operational Encirclement Manuals Across High Command', th: 'นำตำรายุทธวิธีโอบล้อมเข้าสู่กองบัญชาการใหญ่' },
        effectText: { en: '+40 PP, +90 Industry, +60 Oil', th: '+40 PP, +90 อุตสาหกรรม, +60 น้ำมัน' },
        effects: { ppDelta: 40, industryDelta: 90, oilDelta: 60 },
      },
    ],
  },
  {
    id: 'tri_directorate_russia_1935',
    triggerDay: 210, // July 30, 1935
    dateLabel: { en: '30 July 1935', th: '30 กรกฎาคม 1935' },
    title: {
      en: 'The Tri-Directorate of Petrograd',
      th: 'คณะสามผู้สำเร็จราชการแห่งเปโตรกราด',
    },
    description: {
      en: 'Petrograd’s Tri-Directorate announces the Second Eurasian Five-Year Railway & Fuel Decree, linking Ural foundries to the Mongolian steppe and Anatolian railheads. Intelligence services warn the Heartland is gearing up for continental war.',
      th: 'คณะสามผู้สำเร็จราชการแห่งเปโตรกราดประกาศกฤษฎีกาทางรถไฟและเชื้อเพลิงยูเรเซีย เชื่อมโรงถลุงอูราลสู่ทุ่งหญ้ามองโกเลียและอานาโตเลีย ข่าวกรองเตือนว่าฮาร์ทแลนด์กำลังเตรียมพร้อมสู่สงครามระดับทวีป',
    },
    choices: [
      {
        id: 'tri_dir_industry',
        label: { en: 'Counter with Heavy Industrial & Fuel Expansion', th: 'ตอบโต้ด้วยการขยายอุตสาหกรรมหนักและคลังเชื้อเพลิง' },
        effectText: { en: '+160 Industry, +110 Oil', th: '+160 อุตสาหกรรม, +110 น้ำมัน' },
        effects: { industryDelta: 160, oilDelta: 110 },
      },
      {
        id: 'tri_dir_conscript',
        label: { en: 'Enact National Defense Conscription Act', th: 'ประกาศใช้พระราชบัญญัติเกณฑ์ทหารป้องกันชาติ' },
        effectText: { en: '+180 Manpower, +25 PP', th: '+180 กำลังพล, +25 PP' },
        effects: { manpowerDelta: 180, ppDelta: 25 },
      },
    ],
  },
  {
    id: 'heartland_arms_race_1936',
    triggerDay: 365, // Jan 1, 1936
    dateLabel: { en: '1 January 1936', th: '1 มกราคม 1936' },
    title: {
      en: '1936: The Heartland Arms Race',
      th: 'ปี 1936: การแข่งขันสะสมอาวุธแห่งฮาร์ทแลนด์',
    },
    description: {
      en: 'As the new year dawns on 1936, Mackinder’s Heartland prophecy echoes through every general staff. Five global blocs stand armed to the teeth from the English Channel to the Sea of Japan—and the decisive struggle for world hegemony begins.',
      th: 'เมื่อศักราชใหม่ปี 1936 มาถึง คำทำนายฮาร์ทแลนด์ของแม็คคินเดอร์ก้องกังวานในทุกกองบัญชาการ ทั้งห้ากลุ่มอำนาจต่างติดอาวุธเต็มพิกัดตั้งแต่ช่องแคบอังกฤษจรดทะเลญี่ปุ่น มหาสงครามชี้ชะตาโลกกำลังอุบัติขึ้น',
    },
    choices: [
      {
        id: 'arms_race_mechanize',
        label: { en: 'Deploy 1936 Strategic Reserve Army at Capital', th: 'ส่งกองทัพสำรองยุทธศาสตร์ 1936 ประจำการที่เมืองหลวง' },
        effectText: { en: 'Spawn Reserve Army (5 Divs) + 80 Oil', th: 'จัดตั้งกองทัพสำรอง (5 กองพล) + 80 น้ำมัน' },
        effects: { spawnArmyProvinceId: 'CAPITAL', spawnArmyStrength: 5, oilDelta: 80 },
      },
      {
        id: 'arms_race_research',
        label: { en: 'Channel National Treasury into Air-Recon & Combined Doctrine', th: 'ทุ่มงบประมาณแผ่นดินสู่การลาดตระเวนทางอากาศและหลักนิยมรบ' },
        effectText: { en: 'Unlock Tactical Air Recon + 140 IC + 40 PP', th: 'ปลดล็อกการลาดตระเวนทางอากาศ + 140 IC + 40 PP' },
        effects: { grantTechId: 'air_1', industryDelta: 140, ppDelta: 40 },
      },
    ],
    worldEffects: {
      tensionDelta: 8,
      majorGlobalCrisis: true,
    },
  },
  {
    id: 'mediterranean_standoff_1936',
    triggerDay: 420, // Feb 25, 1936
    dateLabel: { en: '25 February 1936', th: '25 กุมภาพันธ์ 1936' },
    title: {
      en: 'Mediterranean Naval Standoff — Mare Nostrum Crisis',
      th: 'วิกฤตเผชิญหน้าทางเรือในเมดิเตอร์เรเนียน — Mare Nostrum',
    },
    description: {
      en: 'Italian battleship squadrons blockade French convoys between Marseille and Algiers while Imperium Secundum bombers buzz Gibraltar. Mediterranean sea lanes ignite as Rome tests the resolve of the Atlantic and Imperial fleets.',
      th: 'กองเรือประจัญบานอิตาลีปิดล้อมขบวนเรือลำเลียงฝรั่งเศสระหว่างมาร์เซย์และแอลเจียร์ ขณะที่เครื่องบินทิ้งระเบิดจักรวรรดิโรมันที่สองบินเฉียดยิบรอลตาร์ เส้นทางเดินเรือเมดิเตอร์เรเนียนลุกเป็นไฟ',
    },
    choices: [
      {
        id: 'med_convoy_escorts',
        label: { en: 'Escort Merchant Lanes & Stockpile Fuel Reserves', th: 'คุ้มกันขบวนเรือสินค้าและสำรองคลังเชื้อเพลิง' },
        effectText: { en: '+90 Oil, +30 PP', th: '+90 น้ำมัน, +30 PP' },
        effects: { oilDelta: 90, ppDelta: 30 },
      },
      {
        id: 'med_war_bonds',
        label: { en: 'Issue Maritime Defense War Bonds', th: 'ออกพันธบัตรป้องกันน่านน้ำยามสงคราม' },
        effectText: { en: '+120 Industry, +20 PP', th: '+120 อุตสาหกรรม, +20 PP' },
        effects: { industryDelta: 120, ppDelta: 20 },
      },
    ],
    worldEffects: {
      tensionDelta: 12,
      globalWarPairs: [['ITA', 'FRA']],
      majorGlobalCrisis: true,
    },
  },
  {
    id: 'amur_manchurian_flareup_1936',
    triggerDay: 510, // May 25, 1936
    dateLabel: { en: '25 May 1936', th: '25 พฤษภาคม 1936' },
    title: {
      en: 'Manchurian & Amur River Border Flare-Up',
      th: 'ไฟสงครามพรมแดนแมนจูเรียและแม่น้ำอามูร์',
    },
    description: {
      en: 'Imperial Japanese Kwantung detachments clash with Chinese Nationalist garrisons along the northern rail corridor while Russian Cossack divisions mass along the Amur. East Asia spirals toward open continental war.',
      th: 'กองทัพคันโตของจักรวรรดิญี่ปุ่นปะทะเดือดกับกองกำลังจีนคณะชาติตามแนวรถไฟภาคเหนือ ขณะที่กองพลคอสแซครัสเซียตรึงกำลังประชิดแม่น้ำอามูร์ เอเชียตะวันออกเข้าใกล้สงครามเต็มรูปแบบ',
    },
    choices: [
      {
        id: 'amur_rearm',
        label: { en: 'Expand Heavy Artillery & Rail Logistics', th: 'ขยายหน่วยปืนใหญ่หนักและระบบขนส่งราง' },
        effectText: { en: '+110 Industry, +70 Manpower', th: '+110 อุตสาหกรรม, +70 กำลังพล' },
        effects: { industryDelta: 110, manpowerDelta: 70 },
      },
      {
        id: 'amur_diplomatic_corps',
        label: { en: 'Dispatch Neutrality Observers & Secure Trade', th: 'ส่งผู้สังเกตการณ์ความเป็นกลางและรักษาการค้า' },
        effectText: { en: '+45 PP, +70 Oil', th: '+45 PP, +70 น้ำมัน' },
        effects: { ppDelta: 45, oilDelta: 70 },
      },
    ],
    worldEffects: {
      tensionDelta: 10,
      globalWarPairs: [['JPN', 'CHI']],
      majorGlobalCrisis: true,
    },
  },
  {
    id: 'danube_balkan_powderkeg_1936',
    triggerDay: 620, // Sep 12, 1936
    dateLabel: { en: '12 September 1936', th: '12 กันยายน 1936' },
    title: {
      en: 'Danube & Balkan Powder Keg Ignites',
      th: 'ถังดินปืนแห่งลุ่มแม่น้ำดานูบและบอลข่านปะทุ',
    },
    description: {
      en: 'Emboldened by Budapest’s mechanized exercises and Roman backing, revisionist armies press territorial ultimatums across the Balkans. Serbia, Romania, and Greece scramble to defend the Danube crossings.',
      th: 'ด้วยแรงหนุนจากโรมและกองพลยานเกราะบูดาเปสต์ กองทัพฝ่ายเรียกร้องดินแดนยื่นคำขาดทั่วคาบสมุทรบอลข่าน เซอร์เบีย โรมาเนีย และกรีซเร่งระดมพลป้องกันข้ามฟากดานูบ',
    },
    choices: [
      {
        id: 'balkan_fortify',
        label: { en: 'Reinforce Border Bastions & Civil Defense', th: 'เสริมป้อมแนวพรมแดนและการป้องกันพลเรือน' },
        effectText: { en: '+100 Industry, +30 PP', th: '+100 อุตสาหกรรม, +30 PP' },
        effects: { industryDelta: 100, ppDelta: 30 },
      },
      {
        id: 'balkan_volunteers',
        label: { en: 'Recruit Frontier Reserve Brigades', th: 'ระดมกองพลน้อยสำรองชายแดน' },
        effectText: { en: '+110 Manpower, +40 Oil', th: '+110 กำลังพล, +40 น้ำมัน' },
        effects: { manpowerDelta: 110, oilDelta: 40 },
      },
    ],
    worldEffects: {
      tensionDelta: 12,
      globalWarPairs: [['HUN', 'SRB'], ['HUN', 'ROU']],
      blocJoins: [{ leader: 'ITA', target: 'HUN' }],
      majorGlobalCrisis: true,
    },
  },
  {
    id: 'eurasian_heartland_ultimatum_1937',
    triggerDay: 730, // Jan 1, 1937
    dateLabel: { en: '1 January 1937', th: '1 มกราคม 1937' },
    title: {
      en: '1937: The Eurasian Heartland Ultimatum',
      th: 'ปี 1937: คำขาดแห่งฮาร์ทแลนด์ยูเรเซีย',
    },
    description: {
      en: 'Petrograd’s Tri-Directorate issues a sweeping New Year ultimatum demanding transit rights across the Polish plains and the Turkish Straits. Europe and the Near East brace for an avalanche of Eurasian armor.',
      th: 'คณะสามผู้สำเร็จราชการแห่งเปโตรกราดยื่นคำขาดรับปีใหม่ เรียกร้องสิทธิ์ผ่านแดนทั่วที่ราบโปแลนด์และช่องแคบตุรกี ยุโรปและตะวันออกใกล้เตรียมรับแรงกระแทกจากกองทัพยูเรเซีย',
    },
    choices: [
      {
        id: 'ultimatum_war_economy',
        label: { en: 'Transition Civil Foundries to Defense Production', th: 'แปรรูปโรงงานพลเรือนสู่การผลิตยุทโธปกรณ์' },
        effectText: { en: '+150 Industry, +60 Oil', th: '+150 อุตสาหกรรม, +60 น้ำมัน' },
        effects: { industryDelta: 150, oilDelta: 60 },
      },
      {
        id: 'ultimatum_coalition',
        label: { en: 'Rally Diplomatic Coalitions & Reserve Officers', th: 'ระดมพันธมิตรทางการทูตและนายทหารกองหนุน' },
        effectText: { en: '+50 PP, +120 Manpower', th: '+50 PP, +120 กำลังพล' },
        effects: { ppDelta: 50, manpowerDelta: 120 },
      },
    ],
    worldEffects: {
      tensionDelta: 15,
      globalWarPairs: [['RUS', 'POL']],
      blocJoins: [{ leader: 'DEU', target: 'POL' }],
      majorGlobalCrisis: true,
    },
  },
  {
    id: 'levant_persian_oil_crisis_1937',
    triggerDay: 850, // May 1, 1937
    dateLabel: { en: '1 May 1937', th: '1 พฤษภาคม 1937' },
    title: {
      en: 'Levant & Persian Gulf Oil Shock',
      th: 'วิกฤตการณ์น้ำมันเลแวนต์และอ่าวเปอร์เซีย',
    },
    description: {
      en: 'Sabotage along the Kirkuk–Haifa pipeline and armored border raids between Mesopotamia and Persia threaten the fuel lifelines of mechanized armies worldwide.',
      th: 'การก่อวินาศกรรมท่อส่งน้ำมันคีร์คุก-ไฮฟา และการรุกข้ามแดนระหว่างเมโสโปเตเมียกับเปอร์เซียคุกคามเส้นเลือดใหญ่เชื้อเพลิงของกองทัพยานเกราะทั่วโลก',
    },
    choices: [
      {
        id: 'oil_shock_synthetic',
        label: { en: 'Subsidize Emergency Fuel & Synthetic Refineries', th: 'อุดหนุนเชื้อเพลิงฉุกเฉินและโรงกลั่นสังเคราะห์' },
        effectText: { en: '+150 Oil, -50 Industry', th: '+150 น้ำมัน, -50 อุตสาหกรรม' },
        effects: { oilDelta: 150, industryDelta: -50 },
      },
      {
        id: 'oil_shock_ration',
        label: { en: 'Enforce Strict Rationing & Stabilize Treasury', th: 'บังคับใช้มาตรการปันส่วนและรักษาวินัยการคลัง' },
        effectText: { en: '+90 Industry, +35 PP', th: '+90 อุตสาหกรรม, +35 PP' },
        effects: { industryDelta: 90, ppDelta: 35 },
      },
    ],
    worldEffects: {
      tensionDelta: 10,
      globalWarPairs: [['TUR', 'IRQ'], ['IRN', 'IRQ']],
      majorGlobalCrisis: true,
    },
  },
  {
    id: 'americas_sea_lanes_1937',
    triggerDay: 960, // Aug 19, 1937
    dateLabel: { en: '19 August 1937', th: '19 สิงหาคม 1937' },
    title: {
      en: 'Andean & Caribbean Sea-Lane Realignments',
      th: 'การปรับขั้วอำนาจเส้นทางเดินเรือแคริบเบียนและแอนดีส',
    },
    description: {
      en: 'With European empires locked in rearmament, rival republics across Latin America dispute Panama Canal transit fees and Patagonia shipping lanes, pulling Washington, Mexico City, and Buenos Aires into strategic confrontation.',
      th: 'ขณะที่มหาอำนาจยุโรปเร่งสะสมอาวุธ สาธารณรัฐในละตินอเมริกาขัดแย้งรุนแรงเรื่องคลองปานามาและน่านน้ำปาตาโกเนีย ดึงวอชิงตัน เม็กซิโกซิตี และบัวโนสไอเรสเข้าสู่การเผชิญหน้า',
    },
    choices: [
      {
        id: 'americas_trade_pact',
        label: { en: 'Sign Trans-Oceanic Industrial Exchange Pact', th: 'ลงนามข้อตกลงแลกเปลี่ยนอุตสาหกรรมข้ามมหาสมุทร' },
        effectText: { en: '+130 Industry, +60 Oil', th: '+130 อุตสาหกรรม, +60 น้ำมัน' },
        effects: { industryDelta: 130, oilDelta: 60 },
      },
      {
        id: 'americas_fleet_readiness',
        label: { en: 'Place Coastal Garrisons on High Alert', th: 'ยกระดับการเตรียมพร้อมกองกำลังชายฝั่งขั้นสูงสุด' },
        effectText: { en: '+100 Manpower, +30 PP', th: '+100 กำลังพล, +30 PP' },
        effects: { manpowerDelta: 100, ppDelta: 30 },
      },
    ],
    worldEffects: {
      tensionDelta: 8,
      globalWarPairs: [['BRZ', 'ARG']],
      blocJoins: [{ leader: 'USA', target: 'MEX' }],
      majorGlobalCrisis: true,
    },
  },
  {
    id: 'promise_of_heartland_1938',
    triggerDay: 1095, // Jan 1, 1938
    dateLabel: { en: '1 January 1938', th: '1 มกราคม 1938' },
    title: {
      en: '1938: The Promise of Heartland Mobilization',
      th: 'ปี 1938: คำมั่นแห่งฮาร์ทแลนด์ — การระดมพลโลก',
    },
    description: {
      en: 'Diplomatic treaties shatter across three continents. General staffs activate war mobilization plans as great coalitions lock into rival ideological blocs for supremacy over the World-Island.',
      th: 'สนธิสัญญาทางการทูตพังทลายทั่วสามทวีป กองบัญชาการใหญ่เปิดแผนระดมพลสงครามเต็มรูปแบบ ขณะที่มหาพันธมิตรจับขั้วเผชิญหน้าเพื่อครองความเป็นใหญ่เหนือเกาะโลก',
    },
    choices: [
      {
        id: 'heartland_total_mob',
        label: { en: 'Activate Strategic Reserve Mobilization', th: 'เปิดแผนระดมพลกองหนุนยุทธศาสตร์' },
        effectText: { en: '+180 Manpower, +120 Industry, +80 Oil', th: '+180 กำลังพล, +120 อุตสาหกรรม, +80 น้ำมัน' },
        effects: { manpowerDelta: 180, industryDelta: 120, oilDelta: 80 },
      },
      {
        id: 'heartland_tech_surge',
        label: { en: 'Authorize Wartime Science & Command Surge', th: 'อนุมัติงบเร่งด่วนด้านวิทยาศาสตร์และการบังคับบัญชา' },
        effectText: { en: '+60 PP, +160 Industry', th: '+60 PP, +160 อุตสาหกรรม' },
        effects: { ppDelta: 60, industryDelta: 160 },
      },
    ],
    worldEffects: {
      tensionDelta: 15,
      globalWarPairs: [['GBR', 'ITA']],
      blocJoins: [{ leader: 'GBR', target: 'ESP' }],
      majorGlobalCrisis: true,
    },
  },
  {
    id: 'pacific_fleet_confrontation_1938',
    triggerDay: 1220, // May 6, 1938
    dateLabel: { en: '6 May 1938', th: '6 พฤษภาคม 1938' },
    title: {
      en: 'Pacific Fleet Confrontation — South Seas Flashpoint',
      th: 'การเผชิญหน้ากองเรือแปซิฟิก — จุดเดือดทะเลใต้',
    },
    description: {
      en: 'Japanese carrier strike groups steam south of Formosa toward Luzon and the Malacca approaches, triggering emergency fleet sorties from Washington, Canberra, and Wellington.',
      th: 'กองเรือบรรทุกเครื่องบินญี่ปุ่นมุ่งลงใต้จากฟอร์โมซาสู่เกาะลูซอนและช่องแคบมะละกา กดดันให้วอชิงตัน แคนเบอร์รา และเวลลิงตันสั่งเตรียมรบฉุกเฉินทั่วแปซิฟิก',
    },
    choices: [
      {
        id: 'pacific_fuel_air',
        label: { en: 'Fuel Naval Aviation & Coastal Defenses', th: 'เติมเชื้อเพลิงอากาศนาวีและแนวป้องกันชายฝั่ง' },
        effectText: { en: '+130 Oil, +80 Industry', th: '+130 น้ำมัน, +80 อุตสาหกรรม' },
        effects: { oilDelta: 130, industryDelta: 80 },
      },
      {
        id: 'pacific_conscripts',
        label: { en: 'Call Up Island Defense Reserves', th: 'เรียกระดมกองหนุนป้องกันหมู่เกาะ' },
        effectText: { en: '+140 Manpower, +35 PP', th: '+140 กำลังพล, +35 PP' },
        effects: { manpowerDelta: 140, ppDelta: 35 },
      },
    ],
    worldEffects: {
      tensionDelta: 12,
      globalWarPairs: [['JPN', 'USA']],
      majorGlobalCrisis: true,
    },
  },
  {
    id: 'continental_total_war_1938',
    triggerDay: 1370, // Oct 3, 1938
    dateLabel: { en: '3 October 1938', th: '3 ตุลาคม 1938' },
    title: {
      en: 'Continental Total War — Clash of the Titans',
      th: 'มหาสงครามภาคพื้นทวีป — ศึกชี้ชะตามหาอำนาจ',
    },
    description: {
      en: 'Armored spearheads of the Atlantic Treaty Organization and the Eurasian Union collide along a thousand-kilometer front from the Baltic to the Black Sea. The Great Heartland War has begun in earnest.',
      th: 'หัวหอกยานเกราะขององค์การสนธิสัญญาแอตแลนติกและสหภาพยูเรเซียปะทะเดือดตลอดแนวรบยาวพันกิโลเมตรตั้งแต่ทะเลบอลติกจรดทะเลดำ มหาสงครามฮาร์ทแลนด์อุบัติขึ้นอย่างเต็มรูปแบบ',
    },
    choices: [
      {
        id: 'total_war_industry',
        label: { en: 'Declare Total Industrial Mobilization', th: 'ประกาศระดมกำลังอุตสาหกรรมเต็มพิกัด' },
        effectText: { en: '+220 Industry, +100 Oil', th: '+220 อุตสาหกรรม, +100 น้ำมัน' },
        effects: { industryDelta: 220, oilDelta: 100 },
      },
      {
        id: 'total_war_army',
        label: { en: 'Draft Emergency National Army Reserve', th: 'เกณฑ์กองทัพสำรองฉุกเฉินแห่งชาติ' },
        effectText: { en: '+220 Manpower, +45 PP', th: '+220 กำลังพล, +45 PP' },
        effects: { manpowerDelta: 220, ppDelta: 45 },
      },
    ],
    worldEffects: {
      tensionDelta: 20,
      globalWarPairs: [['DEU', 'RUS']],
      majorGlobalCrisis: true,
    },
  },
  {
    id: 'world_island_climax_1939',
    triggerDay: 1550, // Apr 1, 1939
    dateLabel: { en: '1 April 1939', th: '1 เมษายน 1939' },
    title: {
      en: '1939: Climax of the World-Island',
      th: 'ปี 1939: จุดแตกหักแห่งเกาะโลก',
    },
    description: {
      en: 'Four years after the Brussels Assembly, the old 1935 order has burned away. Every surviving capital mobilizes its final economic and doctrinal reserves to forge the New World Order.',
      th: 'สี่ปีหลังสมัชชาบรัสเซลส์ ระเบียบโลกปี 1935 มอดไหม้ลงอย่างสิ้นเชิง ทุกเมืองหลวงที่เหลืออยู่ระดมทรัพยากรและหลักนิยมขั้นสูงสุดเพื่อสถาปนาระเบียบโลกใหม่',
    },
    choices: [
      {
        id: 'climax_arsenal',
        label: { en: 'Forge the Arsenal of Victory', th: 'หลอมคลังแสงแห่งชัยชนะ' },
        effectText: { en: '+240 Industry, +140 Oil, +40 PP', th: '+240 อุตสาหกรรม, +140 น้ำมัน, +40 PP' },
        effects: { industryDelta: 240, oilDelta: 140, ppDelta: 40 },
      },
      {
        id: 'climax_manpower',
        label: { en: 'Summon Full Citizen-Soldier Mobilization', th: 'เรียกระดมพลทหาร-พลเรือนทั้งแผ่นดิน' },
        effectText: { en: '+260 Manpower, +100 Industry', th: '+260 กำลังพล, +100 อุตสาหกรรม' },
        effects: { manpowerDelta: 260, industryDelta: 100 },
      },
    ],
    worldEffects: {
      tensionDelta: 15,
      globalWarPairs: [['RUS', 'JPN']],
      majorGlobalCrisis: true,
    },
  },
];

/**
 * Generates a recurring dynamic flashpoint event for post-1939 (day >= 1650) campaigns
 * so long-running sandbox/observe playthroughs remain geopolitically alive.
 */
export function generateDynamicWorldEvent(
  day: number,
  actorId: FactionId,
  actorNameEn: string,
  actorNameTh: string,
  targetId: FactionId,
  targetNameEn: string,
  targetNameTh: string,
  dateEn: string,
  dateTh: string,
): LoreEvent {
  const year = 1935 + Math.floor(day / 365);
  return {
    id: `dynamic_crisis_${Math.floor(day)}_${actorId}_${targetId}`,
    triggerDay: Math.floor(day),
    dateLabel: { en: dateEn, th: dateTh },
    title: {
      en: `${year} Frontier Crisis: ${actorNameEn} Challenges ${targetNameEn}`,
      th: `วิกฤตพรมแดน ${year}: ${actorNameTh} เผชิญหน้า ${targetNameTh}`,
    },
    description: {
      en: `Intelligence cables confirm ${actorNameEn} has mobilized armored spearheads against ${targetNameEn} over contested strategic corridors, sending shockwaves across world markets and defense ministries.`,
      th: `โทรเลขข่าวกรองยืนยันว่า ${actorNameTh} ระดมกองกำลังยานเกราะประชิด ${targetNameTh} เหนือเส้นทางยุทธศาสตร์พิพาท สร้างแรงสั่นสะเทือนต่อตลาดโลกและกระทรวงกลาโหมทุกประเทศ`,
    },
    choices: [
      {
        id: 'dyn_defense_budget',
        label: { en: 'Stabilize Wartime Treasury & Fuel Stockpiles', th: 'รักษาเสถียรภาพการคลังและสำรองน้ำมัน' },
        effectText: { en: '+90 Industry, +60 Oil, +20 PP', th: '+90 อุตสาหกรรม, +60 น้ำมัน, +20 PP' },
        effects: { industryDelta: 90, oilDelta: 60, ppDelta: 20 },
      },
      {
        id: 'dyn_call_reserves',
        label: { en: 'Place National Reserves on Standby', th: 'เตรียมพร้อมกำลังพลสำรองแห่งชาติ' },
        effectText: { en: '+110 Manpower, +25 PP', th: '+110 กำลังพล, +25 PP' },
        effects: { manpowerDelta: 110, ppDelta: 25 },
      },
    ],
    worldEffects: {
      tensionDelta: 8,
      globalWarPairs: [[actorId, targetId]],
      majorGlobalCrisis: true,
    },
  };
}


