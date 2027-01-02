import type { FactionId } from './factions';
import type { BilingualText } from './i18n';
import type { AnnihilationCampaignId } from '../engine/tactical/tacticalTypes';

export type BattleCommTrigger =
  | 'start'
  | 'bridge_destroyed'
  | 'bridge_rebuilt'
  | 'halfway'
  | 'victory_near';

export interface CampaignCharacter {
  id: string;
  campaignId: AnnihilationCampaignId;
  factionId: FactionId;
  name: BilingualText;
  rank: BilingualText;
  role: BilingualText;
  accentColor: string;
  insignia: 'crown' | 'atom' | 'anchor' | 'star' | 'gear' | 'waves' | 'sun' | 'cross' | 'wings';
  signatureQuote: BilingualText;
  battleComms: Record<BattleCommTrigger, BilingualText>;
}

export const CAMPAIGN_CHARACTERS: CampaignCharacter[] = [
  // ================= IMPERIAL CAMPAIGN (GBR / IFN) =================
  {
    id: 'imp_paulus',
    campaignId: 'imperial',
    factionId: 'GBR',
    name: { en: 'Gen. Friedrich Paulus', th: 'พล.อ. ฟรีดริช เพาลุส' },
    rank: { en: 'Chief of Imperial Tactics', th: 'เสนาธิการยุทธวิธีจักรวรรดิ' },
    role: { en: 'Combined-Arms Strategist', th: 'นักวางแผนรบร่วมเหล่าทัพ' },
    accentColor: '#C94A4A',
    insignia: 'crown',
    signatureQuote: {
      en: 'Control the crossings and the enemy army starves before a single barrage falls.',
      th: 'คุมจุดข้ามแม่น้ำได้ กองทัพศัตรูก็จะหมดเสบียงก่อนกระสุนปืนใหญ่ลูกแรกจะตกเสียอีก',
    },
    battleComms: {
      start: {
        en: 'Paulus on net: Establish sector supply lines first, then lock the river approaches.',
        th: 'เพาลุสสั่งการ: ยึดจุดทรัพยากรเปิดเส้นส่งกำลังก่อน จากนั้นตรึงแนวแม่น้ำไว้ให้มั่น',
      },
      bridge_destroyed: {
        en: 'Span down! Enemy armor is severed—bring Royal Monitors up the channel to rake the far bank.',
        th: 'สะพานขาดแล้ว! ยานเกราะศัตรูถูกตัดขาด ส่งเรือปืนใหญ่ขึ้นมาคุมลำน้ำและยิงกดฝั่งตรงข้ามทันที',
      },
      bridge_rebuilt: {
        en: 'Sappers have restored the crossing! Push medium tanks across in wedge formation.',
        th: 'ทหารช่างซ่อมสะพานเสร็จแล้ว! ส่งรถถังกลางบุกข้ามแนวในรูปขบวนลิ่มทันที',
      },
      halfway: {
        en: 'Mid-battle report: Enemy reserves are committing—keep anti-tank crews behind cover.',
        th: 'รายงานกลางสมรภูมิ: กองหนุนศัตรูกำลังเข้าตี รักษาปืนต่อต้านรถถังให้อยู่ในที่กำบัง',
      },
      victory_near: {
        en: 'Their command grid is fracturing. Press the final advance and finish the sector!',
        th: 'แนวบัญชาการข้าศึกกำลังพังทลาย บุกปิดฉากสมรภูมินี้ได้เลย!',
      },
    },
  },
  {
    id: 'imp_fermi',
    campaignId: 'imperial',
    factionId: 'GBR',
    name: { en: 'Dr. Enrico Fermi', th: 'ดร. เอนริโก แฟร์มี' },
    rank: { en: 'Director, Project Prometheus', th: 'ผู้อำนวยการโครงการโพรมีธีอุส' },
    role: { en: 'Strategic Physics & Ordnance', th: 'ฟิสิกส์ยุทธศาสตร์และอาวุธพิเศษ' },
    accentColor: '#1B3B6F',
    insignia: 'atom',
    signatureQuote: {
      en: 'Every bridge spared or shattered rewrites the energy equation of the entire theater.',
      th: 'สะพานทุกแห่งที่ถูกทำลายหรือรักษาไว้ ย่อมเปลี่ยนสมการพลังงานของสมรภูมิทั้งแนว',
    },
    battleComms: {
      start: {
        en: 'Fermi from Cambridge Relay: Telemetry synced. Field upgrades will multiply your firepower.',
        th: 'แฟร์มีจากศูนย์เคมบริดจ์: เชื่อมต่อสัญญาณแล้ว การอัปเกรดภาคสนามจะเพิ่มอำนาจการยิงหลายเท่า',
      },
      bridge_destroyed: {
        en: 'Structural resonance confirmed—zero steel integrity remaining on that viaduct.',
        th: 'ยืนยันการพังทลายของโครงสร้าง สะพานดังกล่าวไม่สามารถรับน้ำหนักยานเกราะได้อีก',
      },
      bridge_rebuilt: {
        en: 'Load-bearing timbers verified. Armored transit may resume immediately.',
        th: 'ตรวจสอบโครงสร้างซ่อมแซมแล้ว สามารถเคลื่อนย้ายรถถังข้ามได้ทันที',
      },
      halfway: {
        en: 'Our ordnance telemetry shows high fuel burn—secure a second Fuel Sector now.',
        th: 'ข้อมูลระบุอัตราใช้น้ำมันสูง รีบเข้ายึดจุดทรัพยากรเชื้อเพลิงเพิ่มเติมโดยด่วน',
      },
      victory_near: {
        en: 'Theoretical victory probability now exceeds ninety-four percent. Conclude cleanly.',
        th: 'ความน่าจะเป็นแห่งชัยชนะเกิน 94% แล้ว ปิดปฏิบัติการได้อย่างสมบูรณ์',
      },
    },
  },
  {
    id: 'imp_ashworth',
    campaignId: 'imperial',
    factionId: 'GBR',
    name: { en: 'Brig. Beatrice Ashworth', th: 'พล.จ. เบียทริซ แอชเวิร์ธ' },
    rank: { en: 'Royal Engineers & River Flotilla', th: 'ผู้บังคับหน่วยช่างและกองเรือแม่น้ำ' },
    role: { en: 'Bridge & Coastal Specialist', th: 'ผู้เชี่ยวชาญสะพานและน่านน้ำ' },
    accentColor: '#0F766E',
    insignia: 'anchor',
    signatureQuote: {
      en: 'Give my sappers twelve seconds and thirty-five munitions, and we will bridge hell itself.',
      th: 'ขอเวลาทหารช่างแค่ 12 วินาทีกับกระสุน 35 หน่วย เราจะต่อสะพานข้ามแม้แต่ขุมนรก',
    },
    battleComms: {
      start: {
        en: 'Ashworth standing by: Naval Piers can launch Gunboats right into the river flank.',
        th: 'แอชเวิร์ธพร้อมปฏิบัติการ: สร้างท่าเรือรบเพื่อปล่อยเรือปืนขนาบข้างแนวแม่น้ำได้ทันที',
      },
      bridge_destroyed: {
        en: 'Demolition charges detonated clean! Infantry squads can rebuild from either bank when ready.',
        th: 'ระเบิดทำลายสะพานสำเร็จ! ทหารราบสามารถซ่อมสะพานใหม่จากฝั่งใดก็ได้เมื่อพร้อม',
      },
      bridge_rebuilt: {
        en: 'Pontoons locked and bolted! Crossings are open for full armored columns.',
        th: 'ยึดสะพานทุ่นเรียบร้อย! เส้นทางเปิดให้ขบวนรถถังข้ามได้แล้ว',
      },
      halfway: {
        en: 'Watch the river bend—enemy patrols are probing our flank crossings.',
        th: 'ระวังโค้งแม่น้ำ กองลาดตระเวนศัตรูกำลังหยั่งเชิงแนวปีกของเรา',
      },
      victory_near: {
        en: 'Flotilla guns have cleared the shore. The bridgehead belongs to the Crown!',
        th: 'ปืนเรือเคลียร์ชายฝั่งหมดแล้ว หัวหาดนี้เป็นของจักรวรรดิ!',
      },
    },
  },

  // ================= EURASIAN CAMPAIGN (RUS / EURASIAN UNION) =================
  {
    id: 'eur_zhukov',
    campaignId: 'eurasian',
    factionId: 'RUS',
    name: { en: 'Marshal Georgy Zhukov', th: 'จอมพล เกออร์กี ซูคอฟ' },
    rank: { en: 'Supreme Heartland Commander', th: 'ผู้บัญชาการสูงสุดแนวรบฮาร์ทแลนด์' },
    role: { en: 'Deep Operations Doctrine', th: 'หลักนิยมรุกลึกแบบยูเรเชีย' },
    accentColor: '#2E6B47',
    insignia: 'star',
    signatureQuote: {
      en: 'An army without iron discipline melts in the steppe; steel breaks only when you hesitate.',
      th: 'กองทัพไร้ระเบียบย่อมละลายกลางทุ่งสเตปป์ เหล็กกล้าจะแตกก็ต่อเมื่อเจ้าลังเลเท่านั้น',
    },
    battleComms: {
      start: {
        en: 'Zhukov here: Mass artillery and medium armor behind the ridge. Strike like a hammer.',
        th: 'ซูคอฟสั่งการ: รวมกำลังปืนใหญ่และรถถังกลางหลังสันเขา แล้วทุบลงไปราวค้อนเหล็ก',
      },
      bridge_destroyed: {
        en: 'The crossing is blown! Use the river as a shield while our batteries pound their assembly area.',
        th: 'สะพานพังแล้ว! ใช้แม่น้ำเป็นเกราะกำบังขณะที่ปืนใหญ่เราระดมยิงพื้นที่รวมพลของมัน',
      },
      bridge_rebuilt: {
        en: 'Engineers have bridged the Volga channel! Forward—do not give them a breath!',
        th: 'ทหารช่างต่อสะพานเสร็จแล้ว! บุกไปข้างหน้า อย่าให้ศัตรูได้ตั้งตัว!',
      },
      halfway: {
        en: 'Hold the center sectors! Eurasian munitions must never run dry.',
        th: 'ตรึงจุดทรัพยากรกลางไว้ให้แน่น กระสุนของกองทัพยูเรเชียต้องไม่ขาดมือ',
      },
      victory_near: {
        en: 'They are routed across the steppe. Advance and seal the Heartland!',
        th: 'ข้าศึกแตกพ่ายทั่วทุ่งสเตปป์ รุกคืบปิดผนึกดินแดนฮาร์ทแลนด์!',
      },
    },
  },
  {
    id: 'eur_orlova',
    campaignId: 'eurasian',
    factionId: 'RUS',
    name: { en: 'Col. Elena Orlova', th: 'พ.อ.หญิง เอเลนา ออร์โลวา' },
    rank: { en: 'Eurasian Armored & Rail Corps', th: 'ผู้บังคับการกองพลยานเกราะและรถไฟ' },
    role: { en: 'Mechanized Breakthrough', th: 'หัวหอกยานเกราะทะลวงแนว' },
    accentColor: '#B45309',
    insignia: 'gear',
    signatureQuote: {
      en: 'Keep the fuel depots fortified and our tanks will cross Europe on a single tank of oil.',
      th: 'รักษาคลังเชื้อเพลิงให้มั่น แล้วรถถังของเราจะบุกทะลุยุโรปได้โดยไม่สะดุด',
    },
    battleComms: {
      start: {
        en: 'Orlova reporting: Armor Foundry is prioritized—capture Fuel Sectors immediately.',
        th: 'ออร์โลวารายงาน: เน้นโรงงานรถถังเป็นหลัก รีบยึดจุดเชื้อเพลิงให้เร็วที่สุด',
      },
      bridge_destroyed: {
        en: 'Bridge span collapsed—rerouting heavy armor to the flanking crossing!',
        th: 'สะพานถล่มแล้ว กำลังเปลี่ยนเส้นทางรถถังหนักไปยังสะพานปีกข้าง!',
      },
      bridge_rebuilt: {
        en: 'Steel decking holds! Mechanized spearhead rolling across now.',
        th: 'พื้นสะพานรับน้ำหนักได้! หัวหอกยานยนต์กำลังเคลื่อนพลข้ามเดี๋ยวนี้',
      },
      halfway: {
        en: 'Airfield ready for dive bombers—call strikes on their fortified bunkers.',
        th: 'สนามบินพร้อมส่งเครื่องบินทิ้งระเบิดดิ่งพสุธา สั่งถล่มบังเกอร์ศัตรูได้เลย',
      },
      victory_near: {
        en: 'Enemy armor parks are burning. Victory for the Eurasian Union!',
        th: 'ลานรถถังศัตรูมอดไหม้หมดแล้ว ชัยชนะเป็นของสหภาพยูเรเชีย!',
      },
    },
  },
  {
    id: 'eur_kuznetsov',
    campaignId: 'eurasian',
    factionId: 'RUS',
    name: { en: 'Adm. Nikolai Kuznetsov', th: 'พล.ร.อ. นิโคไล คุซเนตซอฟ' },
    rank: { en: 'Baltic & River Flotilla Chief', th: 'ผู้บัญชาการกองเรือบอลติกและแม่น้ำ' },
    role: { en: 'Naval Fire Support', th: 'การยิงสนับสนุนจากกองเรือ' },
    accentColor: '#0E7490',
    insignia: 'waves',
    signatureQuote: {
      en: 'A single river Monitor anchored at the bend is worth three batteries of field guns.',
      th: 'เรือปืนแม่น้ำเพียงลำเดียวที่จอดคุมโค้งน้ำ มีค่าเทียบเท่ากองพันปืนใหญ่ถึงสามกองร้อย',
    },
    battleComms: {
      start: {
        en: 'Kuznetsov on naval band: River flotilla engines warm and ready for shore bombardment.',
        th: 'คุซเนตซอฟคลื่นวิทยุเรือรบ: เครื่องยนต์กองเรือแม่น้ำพร้อมยิงสนับสนุนชายฝั่งแล้ว',
      },
      bridge_destroyed: {
        en: 'Debris cleared—our gunboats still own the deep channel beneath the ruined span.',
        th: 'เศษซากจมหมดแล้ว เรือปืนของเรายังคงครองร่องน้ำลึกใต้ซากสะพานไว้ได้',
      },
      bridge_rebuilt: {
        en: 'Flotilla covering the engineers as infantry cross the restored span.',
        th: 'กองเรือกำลังยิงคุ้มกันทหารช่างและทหารราบที่ข้ามสะพานใหม่',
      },
      halfway: {
        en: 'Watch the skies—deploy Fighters from our Forward Airfield to shield our vessels.',
        th: 'ระวังน่านฟ้า ส่งเครื่องบินขับไล่จากสนามบินหน้าขึ้นคุ้มกันกองเรือด้วย',
      },
      victory_near: {
        en: 'Waterways secured from bank to bank. Well fought, Comrade Commander!',
        th: 'น่านน้ำปลอดภัยตลอดสองฝั่งแล้ว ทำได้ยอดเยี่ยมมาก สหายผู้บัญชาการ!',
      },
    },
  },

  // ================= JAPANESE CAMPAIGN (JPN / AUF) =================
  {
    id: 'jpn_yamamoto',
    campaignId: 'japanese',
    factionId: 'JPN',
    name: { en: 'Adm. Isoroku Yamamoto', th: 'พล.ร.อ. อิโซโรคุ ยามาโมโตะ' },
    rank: { en: 'Combined Fleet & Air Marshal', th: 'จอมพลเรือและกองบินผสม' },
    role: { en: 'Naval-Air Strike Doctrine', th: 'หลักนิยมโจมตีร่วมเรือ-อากาศ' },
    accentColor: '#D92B2B',
    insignia: 'sun',
    signatureQuote: {
      en: 'Dominate the sky above the strait and every fortress below becomes a motionless target.',
      th: 'ครองน่านฟ้าเหนือช่องแคบให้ได้ แล้วป้อมปราการทุกแห่งเบื้องล่างก็เป็นเพียงเป้านิ่ง',
    },
    battleComms: {
      start: {
        en: 'Yamamoto transmitting: Launch Fighters for air superiority, then strike the causeway with Dive Bombers.',
        th: 'ยามาโมโตะส่งสัญญาณ: ส่งเครื่องบินขับไล่ครองน่านฟ้า แล้วส่งเครื่องบินทิ้งระเบิดดิ่งพสุธาถล่มคอสะพาน',
      },
      bridge_destroyed: {
        en: 'Causeway severed! The enemy garrison is isolated—sink any crossing attempts with our Monitors.',
        th: 'ทางเชื่อมช่องแคบขาดแล้ว! ทหารศัตรูถูกตัดขาด ใช้เรือปืนใหญ่กวาดล้างให้สิ้นซาก',
      },
      bridge_rebuilt: {
        en: 'Causeway deck restored! Sweep the island fortress before their reinforcements regroup.',
        th: 'ซ่อมทางเชื่อมเสร็จแล้ว! บุกกวาดล้างป้อมเกาะก่อนที่กองหนุนข้าศึกจะรวมพลใหม่',
      },
      halfway: {
        en: 'Maintain tempo—pair carrier-trained dive bombers with mechanized spearheads.',
        th: 'รักษาจังหวะรุกไว้ ประสานเครื่องบินทิ้งระเบิดดิ่งพสุธากับหน่วยยานยนต์',
      },
      victory_near: {
        en: 'The Pacific skies are ours. Bring the Shinsekai campaign to a decisive close!',
        th: 'น่านฟ้าแปซิฟิกเป็นของเราแล้ว ปิดฉากแคมเปญชินเซไคอย่างเด็ดขาด!',
      },
    },
  },
  {
    id: 'jpn_rommel',
    campaignId: 'japanese',
    factionId: 'CHI',
    name: { en: 'Gen. Erwin Rommel', th: 'พล.อ. แอร์วิน รอมเมิล' },
    rank: { en: 'AUF Armored Liaison (CHI)', th: 'ที่ปรึกษายานเกราะพันธมิตร AUF (CHI)' },
    role: { en: 'Mobile Maneuver Specialist', th: 'ผู้เชี่ยวชาญสงครามเคลื่อนที่เร็ว' },
    accentColor: '#CA8A04',
    insignia: 'cross',
    signatureQuote: {
      en: 'Speed through a narrow bottleneck wins campaigns—never let the opponent dictate the bridge.',
      th: 'ความเร็วในการทะลวงคอขวดคือผู้ตัดสินสงคราม อย่าปล่อยให้ศัตรูเป็นผู้กำหนดจังหวะที่สะพาน',
    },
    battleComms: {
      start: {
        en: 'Rommel on coalition channel: Feint at the main road, then flank hard with armor.',
        th: 'รอมเมิลช่องพันธมิตร: ลวงที่ถนนสายหลัก แล้วตีโอบปีกอย่างรวดเร็วด้วยยานเกราะ',
      },
      bridge_destroyed: {
        en: 'Bold demolition! Now redeploy our mobile columns while they scramble for engineers.',
        th: 'การระเบิดสะพานที่เด็ดขาด! เคลื่อนย้ายกำลังโอบตีระหว่างที่ศัตรูกำลังวุ่นวาย',
      },
      bridge_rebuilt: {
        en: 'Crossing open! Drive straight into their artillery park before they can limber up.',
        th: 'ทางข้ามเปิดแล้ว! พุ่งตรงเข้าถล่มฐานปืนใหญ่ข้าศึกก่อนมันจะถอนกำลังได้ทัน',
      },
      halfway: {
        en: 'Keep moving—static tanks are easy prey for artillery and dive bombers.',
        th: 'เคลื่อนที่ตลอดเวลา รถถังที่จอดนิ่งคือเหยื่ออันโอชะของปืนใหญ่และเครื่องบินทิ้งระเบิด',
      },
      victory_near: {
        en: 'Textbook encirclement! Their remaining forces have nowhere left to retreat.',
        th: 'การโอบล้อมที่สมบูรณ์แบบ! กองกำลังที่เหลือของข้าศึกไม่มีทางถอยอีกแล้ว',
      },
    },
  },
  {
    id: 'jpn_takahashi',
    campaignId: 'japanese',
    factionId: 'JPN',
    name: { en: 'Capt. Kenji Takahashi', th: 'ร.อ. เคนจิ ทาคาฮาชิ' },
    rank: { en: '1st Air-Naval Engineering Wing', th: 'ผู้บังคับกองบินและช่างสนามที่ 1' },
    role: { en: 'Strait Logistics & Recon', th: 'ส่งกำลังบำรุงช่องแคบและลาดตระเวน' },
    accentColor: '#1B3B6F',
    insignia: 'wings',
    signatureQuote: {
      en: 'A single recon sweep over the fog reveals where the enemy hides its fuel and courage.',
      th: 'การบินลาดตระเวนผ่านหมอกสงครามเพียงครั้งเดียว ก็เผยให้เห็นทั้งคลังน้ำมันและจุดอ่อนของข้าศึก',
    },
    battleComms: {
      start: {
        en: 'Takahashi airborne: Marking fuel caches and coastal approaches on your tactical chart.',
        th: 'ทาคาฮาชิขึ้นบินแล้ว: กำลังระบุตำแหน่งคลังเชื้อเพลิงและแนวชายฝั่งบนแผนที่ยุทธวิธี',
      },
      bridge_destroyed: {
        en: 'Bridge span down—air wings remain unaffected and can continue striking across the water.',
        th: 'สะพานขาดแล้ว แต่กองบินของเรายังข้ามน้ำไปโจมตีเป้าหมายฝั่งตรงข้ามได้ต่อเนื่อง',
      },
      bridge_rebuilt: {
        en: 'Supply convoys are crossing the rebuilt causeway. Munitions flow restored!',
        th: 'ขบวนเสบียงกำลังข้ามทางเชื่อมที่ซ่อมเสร็จแล้ว กระสุนไหลเวียนกลับมาเต็มพิกัด!',
      },
      halfway: {
        en: 'Enemy anti-tank positions spotted near the towers—soften them with artillery first.',
        th: 'พบแนวปืนต่อต้านรถถังศัตรูใกล้หอคอย ใช้ปืนใหญ่ยิงทำลายก่อนส่งรถถังเข้ายึด',
      },
      victory_near: {
        en: 'All clear over the strait! Returning to carrier deck on your signal.',
        th: 'น่านฟ้าเหนือช่องแคบปลอดภัยทั้งหมด! พร้อมนำเครื่องลงจอดเมื่อท่านสั่งการ',
      },
    },
  },
];

export function getCharactersForCampaign(campaignId: AnnihilationCampaignId): CampaignCharacter[] {
  return CAMPAIGN_CHARACTERS.filter((c) => c.campaignId === campaignId);
}

export function getCampaignPrimaryCharacter(campaignId: AnnihilationCampaignId): CampaignCharacter {
  return getCharactersForCampaign(campaignId)[0] ?? CAMPAIGN_CHARACTERS[0];
}
