import { BilingualText } from './i18n';

export type TechBranch = 'land' | 'air_naval' | 'hard_tech' | 'soft_tech';

export interface TechNode {
  id: string;
  branch: TechBranch;
  tier: 1 | 2 | 3 | 4;
  name: BilingualText;
  description: BilingualText;
  costIC: number;
  costPP: number;
  researchDays: number;
  prereq?: string;
  effects: {
    attackBonus?: number;
    defenseBonus?: number;
    industryBonus?: number;
    oilBonus?: number;
    visionBonus?: number;
    unlockUnit?: 'medium_tank' | 'artillery' | 'air_recon';
    unlockAtomicStrike?: boolean;
  };
}

export const TECH_TREE: TechNode[] = [
  // Land Doctrine
  {
    id: 'land_1',
    branch: 'land',
    tier: 1,
    name: { en: 'Combined Arms Infantry', th: 'ทหารราบผสมเหล่า' },
    description: { en: 'Modern squad tactics increasing infantry firepower and resilience.', th: 'ยุทธวิธีหมู่รบสมัยใหม่ เพิ่มอำนาจยิงและความทนทานของทหารราบ' },
    costIC: 120,
    costPP: 25,
    researchDays: 30,
    effects: { attackBonus: 0.08, defenseBonus: 0.08 },
  },
  {
    id: 'land_2',
    branch: 'land',
    tier: 2,
    name: { en: 'Steel Cavalry Mechanization', th: 'ยานเกราะทหารม้าเหล็ก' },
    description: { en: 'High-mobility armored spearheads inspired by 1935 maneuver warfare.', th: 'หัวหอกยานเกราะเคลื่อนที่เร็วตามหลักนิยมสงครามสมัยใหม่ 1935' },
    costIC: 200,
    costPP: 40,
    researchDays: 45,
    prereq: 'land_1',
    effects: { attackBonus: 0.14, unlockUnit: 'medium_tank' },
  },
  {
    id: 'land_3',
    branch: 'land',
    tier: 3,
    name: { en: 'Heavy Siege Artillery', th: 'ปืนใหญ่หนักทำลายป้อม' },
    description: { en: 'Long-range indirect fire shattering fortified bunkers and urban lines.', th: 'ปืนใหญ่พิสัยไกลทำลายบังเกอร์และแนวรับในเมือง' },
    costIC: 280,
    costPP: 55,
    researchDays: 60,
    prereq: 'land_2',
    effects: { attackBonus: 0.15, unlockUnit: 'artillery' },
  },
  {
    id: 'land_4',
    branch: 'land',
    tier: 4,
    name: { en: 'Heartland Deep Battle', th: 'ยุทธการเจาะลึกฮาร์ทแลนด์' },
    description: { en: 'Grand operational encirclement doctrine dominating continental fronts.', th: 'หลักนิยมโอบล้อมระดับยุทธศาสตร์ครอบครองแนวรบทวีป' },
    costIC: 400,
    costPP: 80,
    researchDays: 75,
    prereq: 'land_3',
    effects: { attackBonus: 0.2, defenseBonus: 0.15 },
  },

  // Air & Naval
  {
    id: 'air_1',
    branch: 'air_naval',
    tier: 1,
    name: { en: 'Tactical Air Reconnaissance', th: 'การลาดตระเวนทางอากาศ' },
    description: { en: 'Expanded battlefield vision and aerial spotting for artillery.', th: 'ขยายระยะมองเห็นในสนามรบและชี้เป้าให้ปืนใหญ่' },
    costIC: 130,
    costPP: 25,
    researchDays: 30,
    effects: { visionBonus: 2, unlockUnit: 'air_recon' },
  },
  {
    id: 'air_2',
    branch: 'air_naval',
    tier: 2,
    name: { en: 'Carrier & Submarine Warfare', th: 'สงครามเรือบรรทุกเครื่องบินและเรือดำน้ำ' },
    description: { en: 'Dönitz & IJN doctrines securing sea lanes and amphibious assaults.', th: 'หลักนิยมเดอนิทซ์และราชนาวีญี่ปุ่น ครองเส้นทางเดินเรือและการยกพลขึ้นบก' },
    costIC: 220,
    costPP: 45,
    researchDays: 45,
    prereq: 'air_1',
    effects: { attackBonus: 0.1, oilBonus: 0.12 },
  },
  {
    id: 'air_3',
    branch: 'air_naval',
    tier: 3,
    name: { en: 'Strategic Bomber Wings', th: 'กองบินทิ้งระเบิดยุทธศาสตร์' },
    description: { en: 'Long-range air strikes degrading enemy fortifications and morale.', th: 'ฝูงบินทิ้งระเบิดพิสัยไกลทำลายป้อมและขวัญกำลังใจข้าศึก' },
    costIC: 310,
    costPP: 60,
    researchDays: 60,
    prereq: 'air_2',
    effects: { attackBonus: 0.18 },
  },
  {
    id: 'air_4',
    branch: 'air_naval',
    tier: 4,
    name: { en: 'Per Ardua Air Supremacy', th: 'ครองอากาศสมบูรณ์แบบ' },
    description: { en: 'Total aerial dominance across every theater.', th: 'ครองน่านฟ้าอย่างเด็ดขาดในทุกสมรภูมิ' },
    costIC: 420,
    costPP: 85,
    researchDays: 75,
    prereq: 'air_3',
    effects: { attackBonus: 0.22, visionBonus: 3 },
  },

  // Hard Tech / Atomic & Megastructures
  {
    id: 'hard_1',
    branch: 'hard_tech',
    tier: 1,
    name: { en: 'Synthetic Oil & Heavy Metallurgy', th: 'น้ำมันสังเคราะห์และโลหะวิทยาหนัก' },
    description: { en: 'Industrial chemistry reducing dependence on imported petroleum.', th: 'เคมีอุตสาหกรรมลดการพึ่งพาน้ำมันนำเข้า' },
    costIC: 150,
    costPP: 30,
    researchDays: 35,
    effects: { industryBonus: 0.12, oilBonus: 0.15 },
  },
  {
    id: 'hard_2',
    branch: 'hard_tech',
    tier: 2,
    name: { en: 'Experimental Fission Physics', th: 'ฟิสิกส์นิวเคลียร์ฟิชชันทดลอง' },
    description: { en: 'Breakthroughs pursued by Fermi, Heisenberg, Oppenheimer, and Monde Blanc.', th: 'การวิจัยฟิสิกส์นิวเคลียร์โดยแฟร์มี ไฮเซินแบร์ค ออปเพนไฮเมอร์ และ Monde Blanc' },
    costIC: 260,
    costPP: 50,
    researchDays: 55,
    prereq: 'hard_1',
    effects: { industryBonus: 0.15 },
  },
  {
    id: 'hard_3',
    branch: 'hard_tech',
    tier: 3,
    name: { en: 'Megastructure Engineering (Atlantropa / Prometheus)', th: 'มหาวิศวกรรม (แอตแลนโทรปา / โพรมีทีอุส)' },
    description: { en: 'Continental-scale hydroelectric and industrial mega-projects.', th: 'เมกะโปรเจกต์พลังงานและอุตสาหกรรมระดับทวีป' },
    costIC: 380,
    costPP: 70,
    researchDays: 70,
    prereq: 'hard_2',
    effects: { industryBonus: 0.28, oilBonus: 0.2 },
  },
  {
    id: 'hard_4',
    branch: 'hard_tech',
    tier: 4,
    name: { en: 'Atomic Ordinance Project', th: 'โครงการอาวุธปรมาณู' },
    description: { en: 'Unlocks devastating atomic strike capability on tactical battlefields.', th: 'ปลดล็อกอานุภาพอาวุธปรมาณูในสนามรบยุทธวิธี' },
    costIC: 550,
    costPP: 110,
    researchDays: 90,
    prereq: 'hard_3',
    effects: { attackBonus: 0.25, unlockAtomicStrike: true },
  },

  // Soft Tech / Cipher & Statecraft
  {
    id: 'soft_1',
    branch: 'soft_tech',
    tier: 1,
    name: { en: 'Radio Direction & Radar Grid', th: 'เครือข่ายวิทยุและเรดาร์' },
    description: { en: 'Early-warning detection improving defense and tactical visibility.', th: 'ระบบเตือนภัยล่วงหน้าเพิ่มพลังป้องกันและระยะตรวจจับ' },
    costIC: 120,
    costPP: 25,
    researchDays: 30,
    effects: { defenseBonus: 0.1, visionBonus: 2 },
  },
  {
    id: 'soft_2',
    branch: 'soft_tech',
    tier: 2,
    name: { en: 'Turing Cryptanalysis Machines', th: 'เครื่องถอดรหัสทัวริง' },
    description: { en: 'Automated cipher breaking exposing enemy strategic intentions.', th: 'เครื่องจักรคำนวณถอดรหัสลับเปิดโปงแผนการข้าศึก' },
    costIC: 210,
    costPP: 45,
    researchDays: 45,
    prereq: 'soft_1',
    effects: { attackBonus: 0.1, defenseBonus: 0.1, visionBonus: 2 },
  },
  {
    id: 'soft_3',
    branch: 'soft_tech',
    tier: 3,
    name: { en: 'Total War Mobilization', th: 'ระดมสรรพกำลังสงครามเบ็ดเสร็จ' },
    description: { en: 'Streamlined wartime bureaucracy maximizing factories and manpower.', th: 'ระบบบริหารยามสงครามเพิ่มกำลังผลิตและกำลังพลสูงสุด' },
    costIC: 300,
    costPP: 65,
    researchDays: 60,
    prereq: 'soft_2',
    effects: { industryBonus: 0.2 },
  },
  {
    id: 'soft_4',
    branch: 'soft_tech',
    tier: 4,
    name: { en: 'Global Hegemony Doctrine', th: 'หลักนิยมมหาอำนาจโลก' },
    description: { en: 'Unifies diplomatic, economic, and military command across all continents.', th: 'บูรณาการอำนาจการทูต เศรษฐกิจ และการทหารทั่วทุกทวีป' },
    costIC: 420,
    costPP: 90,
    researchDays: 75,
    prereq: 'soft_3',
    effects: { attackBonus: 0.15, defenseBonus: 0.15, industryBonus: 0.15 },
  },
];
