import { BilingualText } from './i18n';

export type FactionId =
  | 'GBR'
  | 'GER'
  | 'FRA'
  | 'RUS'
  | 'ITA'
  | 'JPN'
  | 'CHI'
  | 'USA'
  | 'SPA_NAT'
  | 'SPA_SOC'
  | 'MON_PRO_RUS'
  | 'MON_PRO_JPN'
  | 'PAL'
  | 'HEJ'
  | 'POL'
  | 'TUR'
  | 'BENELUX'
  | 'BRA'
  | 'ETH'
  | 'SIA';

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

export interface FactionDefinition {
  id: FactionId;
  playable: boolean;
  name: BilingualText;
  shortName: BilingualText;
  capitalId: string;
  capitalName: BilingualText;
  blocId: BlocId;
  secondaryBlocId?: BlocId;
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
    hq: { en: 'London / Brussels', th: 'ลอนดอน / บรัสเซลส์' },
    color: '#3b82f6',
    hexColor: 0x3b82f6,
  },
  IFN: {
    id: 'IFN',
    name: { en: 'Imperial Federation of Nations (IFN)', th: 'สหพันธ์ประชาชาติจักรวรรดิ (IFN)' },
    motto: { en: 'Nemo me Impune Lacessit', th: 'ผู้ใดหาญกล้าท้าทาย ย่อมมิอาจรอดพ้นทัณฑ์' },
    hq: { en: 'London', th: 'ลอนดอน' },
    color: '#ef4444',
    hexColor: 0xef4444,
  },
  EURASIAN_UNION: {
    id: 'EURASIAN_UNION',
    name: { en: 'Eurasian Union (EU)', th: 'สหภาพยูเรเซีย (Евразийский союз)' },
    motto: { en: 'Eurasian Unite!', th: 'ยูเรเซียจงเป็นหนึ่งเดียว!' },
    hq: { en: 'Petrograd', th: 'เปโตรกราด' },
    color: '#16a34a',
    hexColor: 0x16a34a,
  },
  TREATY_OF_ROME: {
    id: 'TREATY_OF_ROME',
    name: { en: 'Treaty of Rome (TR)', th: 'สนธิสัญญาแห่งโรม (Imperium Secundum)' },
    motto: { en: 'Roma nostra est, Imperium Secundum est', th: 'โรมเป็นของเรา จักรวรรดิที่สองบังเกิดแล้ว' },
    hq: { en: 'Rome', th: 'โรม' },
    color: '#84cc16',
    hexColor: 0x84cc16,
  },
  AUF: {
    id: 'AUF',
    name: { en: 'Asian United Front (AUF)', th: 'แนวร่วมเอเชีย (大東亜共栄圏)' },
    motto: { en: 'Asia for the Asiatics!', th: 'เอเชียเพื่อชาวเอเชีย!' },
    hq: { en: 'Hiroshima', th: 'ฮิโรชิมะ' },
    color: '#f97316',
    hexColor: 0xf97316,
  },
  NON_ALIGNED: {
    id: 'NON_ALIGNED',
    name: { en: 'Non-Aligned / Independent', th: 'ไม่ฝักใฝ่ฝ่ายใด / เอกราช' },
    motto: { en: 'Sovereignty & Self-Determination', th: 'อธิปไตยและสิทธิในการกำหนดตนเอง' },
    hq: { en: 'Independent', th: 'อิสระ' },
    color: '#94a3b8',
    hexColor: 0x94a3b8,
  },
};

export const FACTIONS: Record<FactionId, FactionDefinition> = {
  GBR: {
    id: 'GBR',
    playable: true,
    name: { en: 'United Kingdom & IFN', th: 'สหราชอาณาจักรและสหพันธ์จักรวรรดิ' },
    shortName: { en: 'Britain', th: 'อังกฤษ' },
    capitalId: 'london',
    capitalName: { en: 'London', th: 'ลอนดอน' },
    blocId: 'ATO',
    secondaryBlocId: 'IFN',
    color: '#c94a4a',
    hexColor: 0xc94a4a,
    accentColor: '#f59e0b',
    flagEmoji: '🇬🇧',
    leader: { en: 'Winston Churchill / Westminster', th: 'วินสตัน เชอร์ชิล / รัฐสภาเวสต์มินสเตอร์' },
    summary: {
      en: 'Anchor of both ATO and the Imperial Federation of Nations. Harbors Enrico Fermi and Alan Turing, while deploying the 1st Specialised Battalion to Tel Aviv.',
      th: 'แกนหลักของทั้ง ATO และสหพันธ์จักรวรรดิ มีอัจฉริยะอย่างเอนริโก แฟร์มี และอลัน ทัวริง พร้อมส่งกองพันพิเศษที่ 1 ประจำการที่เทลอาวีฟ',
    },
    startingResources: { industry: 480, manpower: 360, oil: 320, politicalPower: 140 },
    ideas: [
      {
        id: 'gbr_prometheus',
        name: { en: 'Project: Prometheus', th: 'โครงการโพรมีทีอุส' },
        description: {
          en: 'State-backed scientific revolution accelerating Hard & Soft Technology breakthroughs.',
          th: 'โครงการปฏิวัติวิทยาศาสตร์แห่งสหราชอาณาจักร เร่งความเร็วการวิจัยเทคโนโลยีขั้นสูง',
        },
        modifiers: { researchSpeedBonus: 0.25, industryBonus: 0.1 },
      },
      {
        id: 'gbr_per_ardua',
        name: { en: 'Per Ardua ad Astra', th: 'ก้าวข้ามอุปสรรคสู่ดวงดาว' },
        description: {
          en: 'Imperial Federation Air Force doctrine granting superior tactical air & recon support.',
          th: 'หลักนิยมกองทัพอากาศแห่งสหพันธ์จักรวรรดิ เสริมพลังโจมตีทางอากาศและการลาดตระเวน',
        },
        modifiers: { combatAttackBonus: 0.1, ppGainBonus: 0.1 },
      },
    ],
    specialAbility: {
      id: 'raf_barrage',
      name: { en: 'RAF Prometheus Strike', th: 'ปฏิบัติการโจมตีทางอากาศ RAF' },
      description: {
        en: 'Calls a devastating precision bombing run over the target area.',
        th: 'เรียกฝูงบินทิ้งระเบิดแม่นยำถล่มพื้นที่เป้าหมาย',
      },
      cooldownSec: 40,
      type: 'air_strike',
    },
  },
  GER: {
    id: 'GER',
    playable: true,
    name: { en: 'German Reich (ATO)', th: 'จักรวรรดิเยอรมนี (ATO)' },
    shortName: { en: 'Germany', th: 'เยอรมนี' },
    capitalId: 'berlin',
    capitalName: { en: 'Berlin', th: 'เบอร์ลิน' },
    blocId: 'ATO',
    color: '#64748b',
    hexColor: 0x64748b,
    accentColor: '#e2e8f0',
    flagEmoji: '🇩🇪',
    leader: { en: 'German Coalition / ATO Directorate', th: 'รัฐบาลเยอรมนี / คณะมนตรี ATO' },
    summary: {
      en: 'Founding pillar of ATO guarding Western Europe against the Eurasian Union. Home to Werner Heisenberg, Eva Braun, and Hermann Sörgel’s Atlantropa megaproject.',
      th: 'เสาหลักผู้ก่อตั้ง ATO ป้องกันยุโรปตะวันตกจากสหภาพยูเรเซีย ศูนย์รวมอัจฉริยะ ไฮเซินแบร์ค อีวา บราวน์ และแผนเมกะโปรเจกต์แอตแลนโทรปา',
    },
    startingResources: { industry: 520, manpower: 340, oil: 200, politicalPower: 130 },
    ideas: [
      {
        id: 'ger_industrial_heart',
        name: { en: 'Ruhr Heavy Industry', th: 'อุตสาหกรรมหนักแห่งลุ่มน้ำรูห์ร' },
        description: {
          en: 'Unmatched precision engineering boosting factory output and armored combat strength.',
          th: 'วิศวกรรมเครื่องจักรกลระดับสูงสุด เพิ่มผลผลิตอุตสาหกรรมและพลังรบยานเกราะ',
        },
        modifiers: { industryBonus: 0.2, combatAttackBonus: 0.12 },
      },
      {
        id: 'ger_atlantropa',
        name: { en: 'Visions of Atlantropa', th: 'วิสัยทัศน์แห่งแอตแลนโทรปา' },
        description: {
          en: 'Megastructure ambition spearheaded by Hermann Sörgel.',
          th: 'โครงการมหาวิศวกรรมแอตแลนโทรปาโดยเฮอร์มานน์ โซเกิล',
        },
        modifiers: { researchSpeedBonus: 0.15, ppGainBonus: 0.1 },
      },
    ],
    specialAbility: {
      id: 'krupp_barrage',
      name: { en: 'Krupp Heavy Barrage', th: 'ระดมยิงปืนใหญ่หนักครุปป์' },
      description: {
        en: 'Saturates the target sector with heavy Krupp artillery shells.',
        th: 'ระดมยิงปืนใหญ่หนักครุปป์ถล่มพื้นที่เป้าหมายอย่างต่อเนื่อง',
      },
      cooldownSec: 38,
      type: 'artillery_barrage',
    },
  },
  FRA: {
    id: 'FRA',
    playable: true,
    name: { en: 'French Republic (ATO)', th: 'สาธารณรัฐฝรั่งเศส (ATO)' },
    shortName: { en: 'France', th: 'ฝรั่งเศส' },
    capitalId: 'paris',
    capitalName: { en: 'Paris', th: 'ปารีส' },
    blocId: 'ATO',
    color: '#3b6fd4',
    hexColor: 0x3b6fd4,
    accentColor: '#93c5fd',
    flagEmoji: '🇫🇷',
    leader: { en: 'Marshal Philippe Pétain', th: 'จอมพล ฟิลิป เปแต็ง' },
    summary: {
      en: 'Backed by Marshal Pétain, France seized Spanish Morocco and Equatorial Guinea to counter Mussolini, while funding the 500-million-franc Monde Blanc atomic project.',
      th: 'ภายใต้บารมีจอมพลเปแต็ง ฝรั่งเศสเข้ายึดโมร็อกโกและอาณานิคมสเปนเพื่อคานอำนาจอิตาลี พร้อมทุ่มงบ 500 ล้านฟรังก์ในโครงการปรมาณู Monde Blanc',
    },
    startingResources: { industry: 410, manpower: 310, oil: 240, politicalPower: 125 },
    ideas: [
      {
        id: 'fra_monde_blanc',
        name: { en: 'Monde Blanc (White World)', th: 'โครงการโลกสีขาว (Monde Blanc)' },
        description: {
          en: '500M-franc French atomic research initiative.',
          th: 'โครงการวิจัยระเบิดปรมาณูของฝรั่งเศสมูลค่า 500 ล้านฟรังก์',
        },
        modifiers: { researchSpeedBonus: 0.2 },
      },
      {
        id: 'fra_petain_shield',
        name: { en: 'Bastion of Verdun', th: 'ปราการแห่งแวร์เดิง' },
        description: {
          en: 'Defensive mastery and colonial garrisons across North Africa.',
          th: 'ยุทธศาสตร์ตั้งรับอันแข็งแกร่งและกองกำลังในแอฟริกาเหนือ',
        },
        modifiers: { combatDefenseBonus: 0.18 },
      },
    ],
    specialAbility: {
      id: 'fortify_verdun',
      name: { en: 'Marshal’s Bastion', th: 'ปราการแห่งจอมพล' },
      description: {
        en: 'Temporarily heals and fortifies all friendly units on the battlefield.',
        th: 'ฟื้นฟูและเสริมเกราะให้กำลังพลฝ่ายเราทั้งหมดในสนามรบชั่วคราว',
      },
      cooldownSec: 42,
      type: 'fortify_line',
    },
  },
  RUS: {
    id: 'RUS',
    playable: true,
    name: { en: 'Russian Federation & Eurasian Union', th: 'สหพันธ์สาธารณรัฐรัสเซียและสหภาพยูเรเซีย' },
    shortName: { en: 'Russia', th: 'รัสเซีย' },
    capitalId: 'petrograd',
    capitalName: { en: 'Petrograd', th: 'เปโตรกราด' },
    blocId: 'EURASIAN_UNION',
    color: '#2e8b57',
    hexColor: 0x2e8b57,
    accentColor: '#fbbf24',
    flagEmoji: '🇷🇺',
    leader: { en: 'Petrograd Eurasian Directorate', th: 'คณะกรรมการสหภาพยูเรเซีย เปโตรกราด' },
    summary: {
      en: 'Heartland colossus leading the Eurasian Union from Finland and Poland to Turkey and Mesopotamia. Pro-Russian armies stand less than 60km from Ulaanbaatar.',
      th: 'มหาอำนาจแห่งฮาร์ทแลนด์ ผู้นำสหภาพยูเรเซียจากฟินแลนด์ โปแลนด์ ถึงตุรกีและเมโสโปเตเมีย กองทัพฝ่ายฝักใฝ่รัสเซียจ่อประชิดอูลานบาตอร์ไม่ถึง 60 กม.',
    },
    startingResources: { industry: 460, manpower: 580, oil: 440, politicalPower: 135 },
    ideas: [
      {
        id: 'rus_new_ages',
        name: { en: 'Russian New Ages', th: 'ยุคสมัยใหม่แห่งรัสเซีย' },
        description: {
          en: 'Post-1921 Eurasian integration unlocking vast manpower and steppe oil reserves.',
          th: 'การหลอมรวมยูเรเซียหลังปี 1921 ปลดล็อกกำลังพลมหาศาลและบ่อน้ำมัน',
        },
        modifiers: { manpowerBonus: 0.25, oilBonus: 0.2 },
      },
      {
        id: 'rus_submarines',
        name: { en: 'Rise of the Submarines', th: 'การผงาดของกองเรือดำน้ำ' },
        description: {
          en: 'Asymmetric naval doctrine contesting Baltic, Black Sea, and Pacific lanes.',
          th: 'หลักนิยมเรือดำน้ำควบคุมเส้นทางเดินเรือบอลติก ทะเลดำ และแปซิฟิก',
        },
        modifiers: { combatAttackBonus: 0.08 },
      },
    ],
    specialAbility: {
      id: 'heartland_salvo',
      name: { en: 'Eurasian Katyusha Salvo', th: 'ห่าจรวดปืนใหญ่ยูเรเซีย' },
      description: {
        en: 'Blankets enemy positions in a wide-area heavy rocket & artillery strike.',
        th: 'ระดมยิงปืนใหญ่และจรวดครอบคลุมพื้นที่ศัตรูเป็นวงกว้าง',
      },
      cooldownSec: 36,
      type: 'artillery_barrage',
    },
  },
  ITA: {
    id: 'ITA',
    playable: true,
    name: { en: 'Kingdom of Italy (Treaty of Rome)', th: 'ราชอาณาจักรอิตาลี (สนธิสัญญาแห่งโรม)' },
    shortName: { en: 'Italy', th: 'อิตาลี' },
    capitalId: 'rome',
    capitalName: { en: 'Rome', th: 'โรม' },
    blocId: 'TREATY_OF_ROME',
    color: '#65a30d',
    hexColor: 0x65a30d,
    accentColor: '#fde047',
    flagEmoji: '🇮🇹',
    leader: { en: 'Duce Benito Mussolini', th: 'ดูเช เบนิโต มุสโสลินี' },
    summary: {
      en: 'Expelled from the IAN after invading Yugoslavia and Ethiopia, Mussolini proclaimed Imperium Secundum, annexed the Vatican, and backs Franco in the Spanish Civil War.',
      th: 'หลังถูกขับจากสมาคมประชาชาติสากลจากศึกยูโกสลาเวียและเอธิโอเปีย มุสโสลินีประกาศจักรวรรดิโรมันที่สอง ผนวกวาติกัน และหนุนฟรังโกในสเปน',
    },
    startingResources: { industry: 350, manpower: 330, oil: 190, politicalPower: 150 },
    ideas: [
      {
        id: 'ita_roma_invicta',
        name: { en: 'Roma Invicta', th: 'โรมันไร้พ่าย (Roma Invicta)' },
        description: {
          en: 'Relentless Mediterranean expansionism driving high offensive morale.',
          th: 'อุดมการณ์ฟื้นฟูจักรวรรดิโรมัน เสริมขวัญกำลังใจและพลังบุกในเมดิเตอร์เรเนียน',
        },
        modifiers: { combatAttackBonus: 0.15, ppGainBonus: 0.15 },
      },
      {
        id: 'ita_east_africa',
        name: { en: 'Dream of Italian East Africa', th: 'ความฝันแห่งแอฟริกาตะวันออกของอิตาลี' },
        description: {
          en: 'Colonial mobilization from the Red Sea to the Horn of Africa.',
          th: 'การระดมทรัพยากรและกำลังพลอาณานิคมรอบทะเลแดงและจะงอยแอฟริกา',
        },
        modifiers: { manpowerBonus: 0.15 },
      },
    ],
    specialAbility: {
      id: 'legion_blitz',
      name: { en: 'Imperium Shock Advance', th: 'กองพลจู่โจมจักรวรรดิโรมัน' },
      description: {
        en: 'Boosts movement speed and firepower of all friendly units for 12 seconds.',
        th: 'เพิ่มความเร็วเคลื่อนที่และอำนาจการยิงของทุกหน่วยฝ่ายเราเป็นเวลา 12 วินาที',
      },
      cooldownSec: 35,
      type: 'blitz_charge',
    },
  },
  JPN: {
    id: 'JPN',
    playable: true,
    name: { en: 'Empire of Japan (Asian United Front)', th: 'จักรวรรดิญี่ปุ่น (แนวร่วมเอเชีย)' },
    shortName: { en: 'Japan', th: 'ญี่ปุ่น' },
    capitalId: 'hiroshima',
    capitalName: { en: 'Hiroshima / Tokyo', th: 'ฮิโรชิมะ / โตเกียว' },
    blocId: 'AUF',
    color: '#ea580c',
    hexColor: 0xea580c,
    accentColor: '#fef08a',
    flagEmoji: '🇯🇵',
    leader: { en: 'Imperial Japanese Navy Cabinet', th: 'คณะรัฐบาลราชนาวีญี่ปุ่น' },
    summary: {
      en: 'Navy-led Empire commanding Manchuria, Korea, and Formosa under the Shinsekai (New World) vision. Faces an urgent crisis in Mongolia while eyeing the Pacific.',
      th: 'จักรวรรดิที่นำโดยกองทัพเรือ ครอบครองแมนจูเรีย เกาหลี และฟอร์โมซา ภายใต้แนวคิด “โลกใหม่ (新世界)” ขณะรับมือวิกฤตมองโกเลียและเตรียมศึกแปซิฟิก',
    },
    startingResources: { industry: 430, manpower: 390, oil: 220, politicalPower: 145 },
    ideas: [
      {
        id: 'jpn_shinsekai',
        name: { en: 'New World (新世界)', th: 'โลกใหม่ (新世界)' },
        description: {
          en: 'Shūmei Ōkawa’s grand Asian manifesto & Legacy of the Sun.',
          th: 'อุดมการณ์สร้างโลกใหม่แห่งเอเชียและมรดกแห่งสุริยะ (Legacy of the Sun)',
        },
        modifiers: { ppGainBonus: 0.3, combatAttackBonus: 0.1 },
      },
      {
        id: 'jpn_ijn_reign',
        name: { en: 'Reign of the Imperial Navy', th: 'ยุคเรืองอำนาจแห่งราชนาวีญี่ปุ่น' },
        description: {
          en: '60% defense budget devoted to carrier air wings and amphibious projection.',
          th: 'งบกลาโหมร้อยละ 60 ทุ่มเทให้กองเรือบรรทุกเครื่องบินและปฏิบัติการสะเทินน้ำสะเทินบก',
        },
        modifiers: { combatAttackBonus: 0.12, industryBonus: 0.08 },
      },
    ],
    specialAbility: {
      id: 'ijn_carrier_strike',
      name: { en: 'IJN Carrier Wing Strike', th: 'ฝูงบินเรือบรรทุกเครื่องบินราชนาวี' },
      description: {
        en: 'Unleashes a devastating naval bomber strike on enemy armor and fortifications.',
        th: 'ส่งฝูงบินทิ้งระเบิดราชนาวีเข้าถล่มยานเกราะและป้อมปราการข้าศึก',
      },
      cooldownSec: 38,
      type: 'air_strike',
    },
  },
  CHI: {
    id: 'CHI',
    playable: true,
    name: { en: 'Republic of China (Nanjing)', th: 'สาธารณรัฐจีน (หนานจิง)' },
    shortName: { en: 'China', th: 'จีน' },
    capitalId: 'nanjing',
    capitalName: { en: 'Nanjing (Tiangong Palace)', th: 'หนานจิง (พระราชวังเทียนกง)' },
    blocId: 'NON_ALIGNED',
    color: '#eab308',
    hexColor: 0xeab308,
    accentColor: '#fef9c3',
    flagEmoji: '🇨🇳',
    leader: { en: 'Nanjing Directorate & Gen. Erwin Rommel', th: 'รัฐบาลหนานจิง และ พล.อ. แอร์วีน รอมเมล' },
    summary: {
      en: 'After the 1920 Treaty of Takayama, China relocated its capital to Tiangong Palace in Nanjing and recruited Erwin Rommel to forge the legendary Steel Cavalry.',
      th: 'หลังสนธิสัญญาทาคายามะปี 1920 จีนย้ายศูนย์กลางสู่พระราชวังเทียนกงที่หนานจิง และได้นายพลแอร์วีน รอมเมล มาสร้างกองพล “Steel Cavalry”',
    },
    startingResources: { industry: 340, manpower: 650, oil: 160, politicalPower: 115 },
    ideas: [
      {
        id: 'chi_steel_cavalry',
        name: { en: 'Steel Cavalry (Rommel Doctrine)', th: 'ทหารม้าเหล็ก (Steel Cavalry)' },
        description: {
          en: 'Mobile mechanized warfare perfected by General Erwin Rommel in China.',
          th: 'หลักนิยมยานเกราะเคลื่อนที่เร็วที่พัฒนาโดยนายพลแอร์วีน รอมเมล ในจีน',
        },
        modifiers: { combatAttackBonus: 0.16, manpowerBonus: 0.2 },
      },
      {
        id: 'chi_tiangong',
        name: { en: 'Tiangong Palace Resilience', th: 'ปราการพระราชวังเทียนกง' },
        description: {
          en: 'Deep interior administration resilient against coastal invasions.',
          th: 'ศูนย์กลางบริหารตอนในแผ่นดินที่แข็งแกร่งต่อการยกพลขึ้นบก',
        },
        modifiers: { combatDefenseBonus: 0.15 },
      },
    ],
    specialAbility: {
      id: 'steel_cavalry_blitz',
      name: { en: 'Rommel’s Steel Cavalry Blitz', th: 'จู่โจมสายฟ้าแลบทหารม้าเหล็ก' },
      description: {
        en: 'Supercharges friendly mechanized & armor speed and damage for 12s.',
        th: 'เร่งความเร็วและพลังโจมตีของหน่วยยานเกราะและทหารม้าเหล็กเป็นเวลา 12 วินาที',
      },
      cooldownSec: 34,
      type: 'blitz_charge',
    },
  },
  USA: {
    id: 'USA',
    playable: true,
    name: { en: 'United States of America', th: 'สหรัฐอเมริกา' },
    shortName: { en: 'USA', th: 'สหรัฐฯ' },
    capitalId: 'washington',
    capitalName: { en: 'Washington D.C.', th: 'วอชิงตัน ดี.ซี.' },
    blocId: 'NON_ALIGNED',
    color: '#0284c7',
    hexColor: 0x0284c7,
    accentColor: '#f8fafc',
    flagEmoji: '🇺🇸',
    leader: { en: 'Washington Federal Administration', th: 'รัฐบาลกลางวอชิงตัน' },
    summary: {
      en: 'Industrial titan trading across both oceans under Pax Americana. Guided by Karl Dönitz on carrier-submarine warfare and J. Robert Oppenheimer in Hard Technology.',
      th: 'ยักษ์ใหญ่อุตสาหกรรมภายใต้แนวคิด Pax Americana มีคาร์ล เดอนิทซ์ วางยุทธศาสตร์เรือบรรทุกเครื่องบิน-เรือดำน้ำ และออปเพนไฮเมอร์นำวิจัยอาวุธปรมาณู',
    },
    startingResources: { industry: 620, manpower: 420, oil: 540, politicalPower: 130 },
    ideas: [
      {
        id: 'usa_pax_americana',
        name: { en: 'Pax Americana & March of the Eagle', th: 'Pax Americana และการกรีฑาทัพแห่งอินทรี' },
        description: {
          en: 'Unrivaled industrial base and oil reserves powering trans-oceanic warfare.',
          th: 'ฐานอุตสาหกรรมและน้ำมันอันดับหนึ่งของโลกพร้อมฉายอำนาจข้ามมหาสมุทร',
        },
        modifiers: { industryBonus: 0.25, oilBonus: 0.25 },
      },
      {
        id: 'usa_donitz_fleet',
        name: { en: 'Dönitz Carrier & U-Boat Doctrine', th: 'หลักนิยมกองเรือบรรทุกเครื่องบินเดอนิทซ์' },
        description: {
          en: 'Honorary advisor Karl Dönitz’s blueprint for Pacific naval dominance.',
          th: 'แผนยุทธศาสตร์กองเรือบรรทุกเครื่องบินและเรือดำน้ำโดยที่ปรึกษา คาร์ล เดอนิทซ์',
        },
        modifiers: { combatAttackBonus: 0.1, researchSpeedBonus: 0.15 },
      },
    ],
    specialAbility: {
      id: 'eagle_air_armada',
      name: { en: 'March of the Eagle Air Raid', th: 'ฝูงบินถล่มกรีฑาทัพอินทรี' },
      description: {
        en: 'Massive heavy bomber strike inflicting high area damage.',
        th: 'ฝูงบินทิ้งระเบิดหนักถล่มพื้นที่เป้าหมายด้วยอำนาจทำลายล้างสูง',
      },
      cooldownSec: 40,
      type: 'air_strike',
    },
  },
  // Minor & Flashpoint AI States
  SPA_NAT: {
    id: 'SPA_NAT',
    playable: false,
    name: { en: 'Nationalist Spain (Franco)', th: 'สเปนฝ่ายขวาจัด (ฟรังโก)' },
    shortName: { en: 'Nat. Spain', th: 'สเปน (ฟรังโก)' },
    capitalId: 'madrid',
    capitalName: { en: 'Madrid', th: 'มาดริด' },
    blocId: 'TREATY_OF_ROME',
    color: '#a16207',
    hexColor: 0xa16207,
    accentColor: '#fde047',
    flagEmoji: '🇪🇸',
    leader: { en: 'Francisco Franco', th: 'ฟรานซิสโก ฟรังโก' },
    summary: { en: 'Right-wing faction backed by Mussolini in the Spanish Civil War.', th: 'ฝ่ายขวาจัดที่มุสโสลินีให้การสนับสนุนเต็มกำลัง' },
    startingResources: { industry: 140, manpower: 160, oil: 70, politicalPower: 60 },
    ideas: [],
    specialAbility: { id: 'spa_barrage', name: { en: 'Artillery Support', th: 'ยิงสนับสนุนปืนใหญ่' }, description: { en: 'Artillery barrage', th: 'ระดมยิงปืนใหญ่' }, cooldownSec: 45, type: 'artillery_barrage' },
  },
  SPA_SOC: {
    id: 'SPA_SOC',
    playable: false,
    name: { en: 'Socialist Spain', th: 'สเปนฝ่ายสังคมนิยม' },
    shortName: { en: 'Soc. Spain', th: 'สเปน (สังคมนิยม)' },
    capitalId: 'barcelona',
    capitalName: { en: 'Barcelona', th: 'บาร์เซโลนา' },
    blocId: 'NON_ALIGNED',
    color: '#b91c1c',
    hexColor: 0xb91c1c,
    accentColor: '#fca5a5',
    flagEmoji: '🚩',
    leader: { en: 'Popular Front Council', th: 'สภาแนวร่วมประชาชน' },
    summary: { en: 'Anti-Italian socialist front tacitly supported by France.', th: 'แนวร่วมสังคมนิยมที่ฝรั่งเศสสนับสนุนเพื่อต้านอิตาลี' },
    startingResources: { industry: 130, manpower: 150, oil: 60, politicalPower: 60 },
    ideas: [],
    specialAbility: { id: 'soc_fortify', name: { en: 'No Pasarán', th: 'ไม่ถอยแม้ก้าวเดียว' }, description: { en: 'Fortify defenders', th: 'เสริมแนวตั้งรับ' }, cooldownSec: 45, type: 'fortify_line' },
  },
  MON_PRO_RUS: {
    id: 'MON_PRO_RUS',
    playable: false,
    name: { en: 'Pro-Russian Mongolian Front', th: 'มองโกเลียฝ่ายฝักใฝ่รัสเซีย' },
    shortName: { en: 'N. Mongolia', th: 'มองโกเลียเหนือ' },
    capitalId: 'north_mongolia',
    capitalName: { en: 'Darkhan Front', th: 'แนวรบดาร์คัน' },
    blocId: 'EURASIAN_UNION',
    color: '#15803d',
    hexColor: 0x15803d,
    accentColor: '#86efac',
    flagEmoji: '🇲🇳',
    leader: { en: 'Eurasian Steppe Command', th: 'กองบัญชาการสเตปป์ยูเรเซีย' },
    summary: { en: 'Encircling Ulaanbaatar within 60km as of December 1934.', th: 'กำลังโอบล้อมอูลานบาตอร์ในระยะไม่ถึง 60 กม.' },
    startingResources: { industry: 90, manpower: 130, oil: 80, politicalPower: 50 },
    ideas: [],
    specialAbility: { id: 'mon_r_blitz', name: { en: 'Steppe Raid', th: 'จู่โจมทุ่งหญ้า' }, description: { en: 'Speed boost', th: 'เร่งความเร็วบุก' }, cooldownSec: 45, type: 'blitz_charge' },
  },
  MON_PRO_JPN: {
    id: 'MON_PRO_JPN',
    playable: false,
    name: { en: 'State of Mongolia (Ulaanbaatar)', th: 'รัฐมองโกเลีย (อูลานบาตอร์)' },
    shortName: { en: 'Mongolia', th: 'มองโกเลีย' },
    capitalId: 'ulaanbaatar',
    capitalName: { en: 'Ulaanbaatar', th: 'อูลานบาตอร์' },
    blocId: 'AUF',
    color: '#d97706',
    hexColor: 0xd97706,
    accentColor: '#fde68a',
    flagEmoji: '🇲🇳',
    leader: { en: 'Council of Khans', th: 'สภาข่านแห่งมองโกเลีย' },
    summary: { en: 'Besieged capital pleading for Japanese Imperial Army intervention.', th: 'เมืองหลวงที่ถูกปิดล้อมและรอการช่วยเหลือจากญี่ปุ่น' },
    startingResources: { industry: 85, manpower: 110, oil: 60, politicalPower: 50 },
    ideas: [],
    specialAbility: { id: 'mon_j_fort', name: { en: 'Khan’s Stand', th: 'แนวต้านสภาข่าน' }, description: { en: 'Fortify defenders', th: 'เสริมแนวต้าน' }, cooldownSec: 45, type: 'fortify_line' },
  },
  PAL: {
    id: 'PAL',
    playable: false,
    name: { en: 'Federal Republic of Palestine', th: 'สหพันธ์สาธารณรัฐปาเลสไตน์' },
    shortName: { en: 'Palestine', th: 'ปาเลสไตน์' },
    capitalId: 'palestine',
    capitalName: { en: 'Tel Aviv / Jerusalem', th: 'เทลอาวีฟ / เยรูซาเลม' },
    blocId: 'IFN',
    color: '#0d9488',
    hexColor: 0x0d9488,
    accentColor: '#99f6e4',
    flagEmoji: '🕊️',
    leader: { en: 'Federal Council & UK 1st Specialised Bn', th: 'รัฐบาลสหพันธ์ฯ และกองพันพิเศษที่ 1 อังกฤษ' },
    summary: { en: 'Flashpoint of the 1934–1935 Palestinian Civil War.', th: 'จุดปะทุสงครามกลางเมืองปาเลสไตน์ 1934–1935' },
    startingResources: { industry: 100, manpower: 110, oil: 90, politicalPower: 60 },
    ideas: [],
    specialAbility: { id: 'pal_fort', name: { en: 'Garrison Defense', th: 'ป้องกันที่มั่น' }, description: { en: 'Fortify', th: 'เสริมป้อม' }, cooldownSec: 45, type: 'fortify_line' },
  },
  HEJ: {
    id: 'HEJ',
    playable: false,
    name: { en: 'United Kingdom of Hejaz & Nejd', th: 'สหราชอาณาจักรฮิญาซและนัจญด์' },
    shortName: { en: 'Hejaz-Nejd', th: 'ฮิญาซ-นัจญด์' },
    capitalId: 'arabia',
    capitalName: { en: 'Mecca / Riyadh', th: 'เมกกะ / ริยาด' },
    blocId: 'NON_ALIGNED',
    color: '#047857',
    hexColor: 0x047857,
    accentColor: '#a7f3d0',
    flagEmoji: '🇸🇦',
    leader: { en: 'Kings Abdullah & Abdulaziz (Advisor T.E. Lawrence)', th: 'กษัตริย์อับดุลเลาะห์และอับดุลอะซีซ (ที่ปรึกษา ลอว์เรนซ์)' },
    summary: { en: 'Dual monarchy torn between Arab intervention and Anglo-Dutch oil concessions.', th: 'ราชอาณาจักรคู่ที่ตึงเครียดระหว่างศึกปาเลสไตน์และสัมปทานน้ำมัน' },
    startingResources: { industry: 110, manpower: 140, oil: 320, politicalPower: 75 },
    ideas: [],
    specialAbility: { id: 'hej_blitz', name: { en: 'Desert Column', th: 'กองโจรทะเลทราย' }, description: { en: 'Speed boost', th: 'เร่งความเร็ว' }, cooldownSec: 45, type: 'blitz_charge' },
  },
  POL: {
    id: 'POL',
    playable: false,
    name: { en: 'Republic of Poland (EU)', th: 'สาธารณรัฐโปแลนด์ (สหภาพยูเรเซีย)' },
    shortName: { en: 'Poland', th: 'โปแลนด์' },
    capitalId: 'warsaw',
    capitalName: { en: 'Warsaw', th: 'วอร์ซอ' },
    blocId: 'EURASIAN_UNION',
    color: '#10b981',
    hexColor: 0x10b981,
    accentColor: '#ffffff',
    flagEmoji: '🇵🇱',
    leader: { en: 'Warsaw Eurasian Assembly', th: 'สภาวอร์ซอ' },
    summary: { en: 'Founding 1924 member of the Eurasian Union bordering Germany.', th: 'สมาชิกก่อตั้งสหภาพยูเรเซียปี 1924 ติดพรมแดนเยอรมนี' },
    startingResources: { industry: 190, manpower: 210, oil: 90, politicalPower: 70 },
    ideas: [],
    specialAbility: { id: 'pol_fort', name: { en: 'Vistula Defense', th: 'แนวรับวิสตูลา' }, description: { en: 'Fortify', th: 'เสริมแนวรับ' }, cooldownSec: 45, type: 'fortify_line' },
  },
  TUR: {
    id: 'TUR',
    playable: false,
    name: { en: 'Republic of Turkey (EU)', th: 'สาธารณรัฐตุรกี (สหภาพยูเรเซีย)' },
    shortName: { en: 'Turkey', th: 'ตุรกี' },
    capitalId: 'anatolia',
    capitalName: { en: 'Ankara / Istanbul', th: 'อังการา / อิสตันบูล' },
    blocId: 'EURASIAN_UNION',
    color: '#059669',
    hexColor: 0x059669,
    accentColor: '#fecaca',
    flagEmoji: '🇹🇷',
    leader: { en: 'Ankara Directorate', th: 'รัฐบาลอังการา' },
    summary: { en: 'Key Eurasian Union bastion guarding the Turkish Straits.', th: 'ปราการหลักของสหภาพยูเรเซียผู้คุมช่องแคบตุรกี' },
    startingResources: { industry: 180, manpower: 200, oil: 130, politicalPower: 75 },
    ideas: [],
    specialAbility: { id: 'tur_barrage', name: { en: 'Straits Artillery', th: 'ปืนใหญ่ช่องแคบ' }, description: { en: 'Artillery barrage', th: 'ระดมยิงปืนใหญ่' }, cooldownSec: 45, type: 'artillery_barrage' },
  },
  BENELUX: {
    id: 'BENELUX',
    playable: false,
    name: { en: 'Belgium-Netherlands (IAN HQ)', th: 'เบลเยียม-เนเธอร์แลนด์ (สำนักงานใหญ่ IAN)' },
    shortName: { en: 'Benelux', th: 'เบเนลักซ์' },
    capitalId: 'benelux',
    capitalName: { en: 'Brussels / The Hague', th: 'บรัสเซลส์ / กรุงเฮก' },
    blocId: 'NON_ALIGNED',
    color: '#8b5cf6',
    hexColor: 0x8b5cf6,
    accentColor: '#ddd6fe',
    flagEmoji: '🇧🇪',
    leader: { en: 'IAN Secretariat', th: 'สำนักเลขาธิการสมาคมประชาชาติสากล' },
    summary: { en: 'Neutral host of the International Association of Nations (IAN).', th: 'รัฐเป็นกลางและที่ตั้งสำนักงานใหญ่สมาคมประชาชาติสากล' },
    startingResources: { industry: 220, manpower: 130, oil: 120, politicalPower: 110 },
    ideas: [],
    specialAbility: { id: 'ben_fort', name: { en: 'Floodplain Defense', th: 'แนวรับที่ราบลุ่ม' }, description: { en: 'Fortify', th: 'เสริมแนวรับ' }, cooldownSec: 45, type: 'fortify_line' },
  },
  BRA: {
    id: 'BRA',
    playable: false,
    name: { en: 'Federative Republic of Brazil', th: 'สหพันธ์สาธารณรัฐบราซิล' },
    shortName: { en: 'Brazil', th: 'บราซิล' },
    capitalId: 'brazil',
    capitalName: { en: 'Rio de Janeiro', th: 'รีโอเดจาเนโร' },
    blocId: 'NON_ALIGNED',
    color: '#22c55e',
    hexColor: 0x22c55e,
    accentColor: '#fef08a',
    flagEmoji: '🇧🇷',
    leader: { en: 'Rio Federal Senate', th: 'วุฒิสภาบราซิล' },
    summary: { en: 'Leading South American IAN member state.', th: 'มหาอำนาจอเมริกาใต้และสมาชิกสมาคมประชาชาติสากล' },
    startingResources: { industry: 180, manpower: 220, oil: 150, politicalPower: 80 },
    ideas: [],
    specialAbility: { id: 'bra_fort', name: { en: 'Jungle Garrison', th: 'กองกำลังป่าดิบ' }, description: { en: 'Fortify', th: 'เสริมแนวรับ' }, cooldownSec: 45, type: 'fortify_line' },
  },
  ETH: {
    id: 'ETH',
    playable: false,
    name: { en: 'Ethiopian Resistance', th: 'กองกำลังต่อต้านเอธิโอเปีย' },
    shortName: { en: 'Ethiopia', th: 'เอธิโอเปีย' },
    capitalId: 'ethiopia',
    capitalName: { en: 'Addis Ababa', th: 'แอดดิสอาบาบา' },
    blocId: 'NON_ALIGNED',
    color: '#14b8a6',
    hexColor: 0x14b8a6,
    accentColor: '#fde047',
    flagEmoji: '🇪🇹',
    leader: { en: 'Highland Resistance', th: 'แนวร่วมที่ราบสูง' },
    summary: { en: 'Contested Horn of Africa front under pressure from Italian East Africa.', th: 'แนวรบจะงอยแอฟริกาที่ต่อต้านการขยายอำนาจของอิตาลี' },
    startingResources: { industry: 70, manpower: 150, oil: 40, politicalPower: 50 },
    ideas: [],
    specialAbility: { id: 'eth_fort', name: { en: 'Highland Ambush', th: 'ซุ่มโจมตีที่ราบสูง' }, description: { en: 'Fortify', th: 'เสริมแนวรับ' }, cooldownSec: 45, type: 'fortify_line' },
  },
  SIA: {
    id: 'SIA',
    playable: false,
    name: { en: 'Kingdom of Siam / Thailand', th: 'ราชอาณาจักรสยาม / ไทย' },
    shortName: { en: 'Siam', th: 'สยาม' },
    capitalId: 'siam',
    capitalName: { en: 'Bangkok', th: 'พระนคร' },
    blocId: 'NON_ALIGNED',
    color: '#6366f1',
    hexColor: 0x6366f1,
    accentColor: '#f8fafc',
    flagEmoji: '🇹🇭',
    leader: { en: 'Constitutional Cabinet (Bangkok)', th: 'คณะรัฐมนตรีในระบอบรัฐธรรมนูญ (พระนคร)' },
    summary: { en: 'IAN member state positioned strategically between British Burma/Malaya and the Asian United Front.', th: 'สมาชิกสมาคมประชาชาติสากล ณ จุดยุทธศาสตร์ระหว่างพม่า-มาลายาของอังกฤษกับแนวร่วมเอเชีย' },
    startingResources: { industry: 140, manpower: 160, oil: 80, politicalPower: 85 },
    ideas: [],
    specialAbility: { id: 'sia_fort', name: { en: 'Chao Phraya Guard', th: 'กองกำลังพิทักษ์เจ้าพระยา' }, description: { en: 'Fortify', th: 'เสริมแนวรับ' }, cooldownSec: 45, type: 'fortify_line' },
  },
};

export const PLAYABLE_FACTIONS: FactionId[] = ['GBR', 'GER', 'FRA', 'RUS', 'ITA', 'JPN', 'CHI', 'USA'];
