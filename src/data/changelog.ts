import { BilingualText } from './i18n';

export type ChangelogCategory = 'major' | 'feature' | 'art' | 'fix';

export interface ChangelogEntry {
  version: string;
  date: string; // ISO YYYY-MM-DD
  category: ChangelogCategory;
  codename: BilingualText;
  highlights: {
    en: string[];
    th: string[];
  };
}

/**
 * Canonical release history for FuyukiVerse 1935: The Promise of Heartland
 * covering every published Web + signed Android APK milestone from v1.0.0 onward.
 */
export const CHANGELOG_ENTRIES: ChangelogEntry[] = [
  {
    version: '1.2.17',
    date: '2027-01-02',
    category: 'major',
    codename: {
      en: 'States & 10,000+ Provinces, HOI4 Peace Conferences, Changelog & AUF Alignment',
      th: 'แผนที่ 10,000+ จังหวัดและรัฐ, สนธิสัญญาสันติภาพ HOI4, บันทึกเวอร์ชัน และพันธมิตร AUF',
    },
    highlights: {
      en: [
        '10,000+ variable-density Provinces grouped into ~800+ administrative States with bolder State borders vs zoom-revealed Province hairlines and 60 FPS Hybrid Canvas + Vector SVG rendering.',
        'HOI4-exact State vs Province building split: Civilian/Military Factories, Infrastructure, Airbases, Anti-Air & Fuel Refineries at State level; Land Forts, Naval Ports & Supply Depots at Province level.',
        'HOI4-style Peace Conferences (multi-round capitulation score bidding) & Mid-War Bilateral Negotiated Treaties with State transfers, Treaty-Port single-province claims (Hong Kong, Gibraltar, Singapore), Puppets, Liberation, Reparations, DMZ & 365-day Truces.',
        'Clickable Version Badges with release dates & searchable Changelog Archive across Homepage, TitleScreen, Settings & Field Manual.',
        'Canonical Asian United Front (AUF) alignment: Thailand (THA), Indochina (INC), and Iran (IRN) now start in AUF alongside Japan (JPN) and Mongolia (MNG).',
        'Automatic v2 -> v3 geographic save migration so existing 1,787-province saves upgrade seamlessly onto the 10,000+ State map.',
      ],
      th: [
        'อัปเกรดแผนที่โลกเป็น 10,000+ จังหวัดแบ่งตามความหนาแน่นและจัดกลุ่มเป็นรัฐบริหาร (~800+ รัฐ) พร้อมเส้นขอบรัฐที่หนาชัดเจนและเรนเดอร์ไฮบริด Canvas + SVG ลื่น 60 FPS',
        'แยกสิ่งก่อสร้างระดับรัฐ (โรงงานพลเรือน/ทหาร, โครงสร้างพื้นฐาน, ฐานทัพอากาศ, ปตอ., โรงกลั่นน้ำมัน) และระดับจังหวัด (ป้อมบก, ท่าเรือรบ, คลังเสบียง) แบบ HOI4',
        'เพิ่มระบบการประชุมสันติภาพแบบ HOI4 ทั้งแบบยอมจำนนหลายรอบและเจรจาสันติภาพสองฝ่าย รองรับการโอนรัฐ, อ้างสิทธิ์เมืองท่า (ฮ่องกง/ยิบรอลตาร์/สิงคโปร์), รัฐหุ่นเชิด, ปลดปล่อยประเทศ, ค่าปฏิกรรม, เขตปลอดทหาร (DMZ) และสนธิสัญญาสงบศึก 365 วัน',
        'ปุ่มแสดงเวอร์ชันและวันที่ปล่อยอัปเดตแบบคลิกได้ทุกหน้าจอ พร้อมหน้าต่างบันทึกการเปลี่ยนแปลงครบทุกเวอร์ชัน',
        'ปรับแนวร่วมเอเชีย (AUF) ให้ถูกต้องตามเนื้อเรื่อง: ไทย (THA), อินโดจีน (INC) และอิหร่าน (IRN) อยู่ใน AUF ร่วมกับญี่ปุ่น (JPN) และมองโกเลีย (MNG)',
        'รองรับการย้ายเซฟเก่า v2 (1,787 จังหวัด) เป็น v3 (10,000+ จังหวัดและรัฐ) อัตโนมัติตามพิกัดภูมิศาสตร์',
      ],
    },
  },
  {
    version: '1.2.16',
    date: '2027-01-02',
    category: 'major',
    codename: {
      en: 'v3.0 Mega Overhaul — 512×512 8P RTS, Destructible Bridges, Naval/Air & Campaign OST',
      th: 'อัปเกรดใหญ่ v3.0 — สนามรบ 512×512 สูงสุด 8 ฝ่าย, สะพานทำลายได้, ทัพเรือ/อากาศ และดนตรีแคมเปญ',
    },
    highlights: {
      en: [
        'CoH deliberate RTS pacing (-35% move speed, +45% HP, slower VP bleed, 25s early AI buildup) + 128/256/384/512 maps & 2–8 player Team/FFA skirmishes.',
        'Destructible & repairable bridges (Demolition Charge [D], artillery bombardment, 12s Infantry rebuild) across 3 dedicated bridge maps & Campaigns I-01, E-02, J-03.',
        'Dual-layer Naval & Air warfare: Tactical Naval Pier & Airfield (Gunboat, Monitor, Fighter, Dive Bomber) + Grand Strategy Fleets, Sea-Lane Blockades, +20% Shore Bombardment & 3-hop Air Wings.',
        '3 procedural 1935 Campaign briefing OSTs, 9 canonical characters with live radio comms, 15×2 branching consequences, 3 endings per campaign & collapsible bottom-up Consequence Widget.',
      ],
      th: [
        'ปรับจังหวะการรบ RTS ให้สมจริงแบบ Company of Heroes พร้อมแผนที่ขนาด 128–512 และโหมด Skirmish 2–8 ฝ่าย (ทีมและ FFA)',
        'เพิ่มสะพานที่ทำลายและซ่อมแซมได้ (ระเบิดทำลาย [D], ปืนใหญ่ยิงถล่ม, ทหารราบซ่อมใน 12 วินาที) พร้อมแผนที่สะพาน 3 แบบและภารกิจ I-01, E-02, J-03',
        'เพิ่มสงครามทางเรือและทางอากาศครบทั้งโหมด RTS (ท่าเรือรบ/สนามบิน) และโหมด Grand Strategy (กองเรือปิดล้อมน่านน้ำ, ยิงสนับสนุนชายฝั่ง +20%, ฝูงบินรัศมี 3 ฮอป)',
        'เพิ่มเพลงบรรยายภารกิจ 3 แคมเปญ, ตัวละครหลัก 9 คนพร้อมวิทยุสนามรบ, ตัวเลือกผลลัพธ์ 15 ภารกิจ และวิดเจ็ตติดตามผลลัพธ์ด้านล่าง',
      ],
    },
  },
  {
    version: '1.2.15',
    date: '2026-12-30',
    category: 'feature',
    codename: {
      en: 'Non-Core Resistance, Partisan Uprisings & Anti-Bordergore Cohesion',
      th: 'ระบบแรงต่อต้านดินแดนยึดครอง, พลพรรคลุกฮือ และการจัดระเบียบพรมแดน',
    },
    highlights: {
      en: [
        'Non-core occupied provinces suffer reduced IC/MP extraction, garrison upkeep, resistance growth, and contiguous Partisan Uprisings.',
        'Added PACIFY and RETURN CORE actions, RESIST map mode, allied core liberation attribution, and clean ceasefire exclave cleanup.',
      ],
      th: [
        'จังหวัดที่มิใช่ดินแดนหลักจะมีผลผลิตลดลง มีค่าบำรุงกองกำลังรักษาการณ์ และเกิดการลุกฮือของพลพรรคเมื่อแรงต่อต้านสูง',
        'เพิ่มคำสั่งปราบปราม (PACIFY), คืนดินแดนหลัก (RETURN CORE), โหมดแผนที่แรงต่อต้าน และระบบป้องกันพรมแดนกระจัดกระจาย',
      ],
    },
  },
  {
    version: '1.2.14',
    date: '2026-12-30',
    category: 'major',
    codename: {
      en: '4-Tier OOB Hierarchy, Military Upkeep Cascade & Autonomous 1935–1940+ World Engine',
      th: 'โครงสร้างกองทัพ 4 ระดับ, ค่าบำรุงรักษากองทัพ และระบบโลกอัตโนมัติ 1935–1940+',
    },
    highlights: {
      en: [
        'Introduced Brigade -> Division (3 Brigades) -> Army (<=24 Divs) -> Army Group (<=5 Armies) -> Strategic Theater hierarchy with 05 // OOB & THEATERS drawer.',
        'Daily IC/Oil/MP upkeep with Force Limit penalties, deficit cascade, 20 canonical 1935–1940 world events, autonomous bot diplomacy, and non-blocking OBSERVE mode.',
        'Single combined Swiss NATO province-faction SVG map badges eliminating diagonal army stack cascades.',
      ],
      th: [
        'เพิ่มสายบังคับบัญชา 4 ระดับ (กองพลน้อย -> กองพล -> กองทัพ -> กลุ่มกองทัพ -> เขตยุทธการ) พร้อมหน้าต่าง 05 // OOB & THEATERS',
        'ระบบค่าบำรุงรักษากองทัพรายวันและภาวะขาดดุล, เหตุการณ์โลก 1935–1940 จำนวน 20 เหตุการณ์, การทูตบอทอัตโนมัติ และโหมดสังเกตการณ์ (OBSERVE)',
        'รวมตรากองทัพบนแผนที่ SVG เป็นป้าย NATO เดี่ยวต่อจังหวัด ลดการซ้อนทับ',
      ],
    },
  },
  {
    version: '1.2.13',
    date: '2026-12-30',
    category: 'major',
    codename: {
      en: 'AAA Tactical RTS Completion — Patrol, Guard, Formations, Field Upgrades & Zero-Cheat AI',
      th: 'อัปเกรด RTS ระดับ AAA — ลาดตระเวน, คุ้มกัน, รูปขบวน, หลักนิยม และ AI ไม่โกง',
    },
    highlights: {
      en: [
        'Added Patrol [P], Guard [F], 4 heading-aligned Formations [V], Control Groups 1–9, Tactical Speed (0.5x–2x), and Pause Menu with Restart.',
        'Added 6 in-match Field Doctrine Upgrades, 5-slot mid-battle Tactical Saves + F5/F9 Quick-Save, Colorblind Palette & Zero-Cheat 6-module AI.',
        'Zero-allocation binary-heap A* and spatial hash grid achieving p95 < 6ms at 120 active units.',
      ],
      th: [
        'เพิ่มคำสั่งลาดตระเวน [P], คุ้มกัน [F], รูปขบวน 4 แบบ [V], กลุ่มควบคุม 1–9, ปรับความเร็ว 0.5x–2x และเมนูหยุดเกม',
        'เพิ่มอัปเกรดหลักนิยมสนามรบ 6 รายการ, เซฟกลางสมรภูมิ 5 ช่อง + F5/F9, โหมดตาบอดสี และ AI 6 โมดูลที่ไม่โกงทรัพยากร',
        'ปรับแต่ง A* และ Spatial Hash Grid ให้ประมวลผล 120 ยูนิตได้ลื่นไหลระดับ 60 FPS',
      ],
    },
  },
  {
    version: '1.2.12',
    date: '2026-12-29',
    category: 'art',
    codename: {
      en: 'Stage 2 Bespoke 2K Faction Sprites — Wave 2 (GBR Britain)',
      th: 'สไปรต์ความละเอียด 2K เฉพาะฝ่าย — ชุดที่ 2 (จักรวรรดิอังกฤษ GBR)',
    },
    highlights: {
      en: [
        'Deployed 12 bespoke 2K isometric unit & building sprites for Great Britain (GBR) and archived 2048×2048 transparent masters.',
      ],
      th: [
        'อัปเดตสไปรต์ยูนิตและสิ่งก่อสร้าง 2K เฉพาะฝ่ายจำนวน 12 แบบสำหรับจักรวรรดิอังกฤษ (GBR)',
      ],
    },
  },
  {
    version: '1.2.11',
    date: '2026-12-29',
    category: 'feature',
    codename: {
      en: 'Company of Heroes Territory Economy (Manpower, Munitions & Fuel)',
      th: 'ระบบเศรษฐกิจยึดครองพื้นที่แบบ Company of Heroes (กำลังพล กระสุน เชื้อเพลิง)',
    },
    highlights: {
      en: [
        'Replaced passive waiting with 8 capturable Territory Resource Sectors feeding Manpower, Munitions, and Fuel into unit production and abilities.',
      ],
      th: [
        'เปลี่ยนระบบทรัพยากรเป็นการยึดครองพื้นที่ 8 จุดบนสนามรบเพื่อเก็บเกี่ยวดำลังพล กระสุน และเชื้อเพลิง',
      ],
    },
  },
  {
    version: '1.2.10',
    date: '2026-12-29',
    category: 'art',
    codename: {
      en: 'Stage 2 Bespoke 2K Faction Sprites — Wave 1 (DEU Germany)',
      th: 'สไปรต์ความละเอียด 2K เฉพาะฝ่าย — ชุดที่ 1 (เยอรมนี DEU)',
    },
    highlights: {
      en: [
        'Deployed 12 bespoke 2K isometric unit & building sprites for Germany (DEU) and bundled the RRR-RTS skill suite.',
      ],
      th: [
        'อัปเดตสไปรต์ยูนิตและสิ่งก่อสร้าง 2K เฉพาะฝ่ายจำนวน 12 แบบสำหรับเยอรมนี (DEU)',
      ],
    },
  },
  {
    version: '1.2.9',
    date: '2026-12-29',
    category: 'feature',
    codename: {
      en: 'Canonical 54-Nation Asymmetric 1935 Militaries',
      th: 'กองทัพ 54 ประเทศปี 1935 ตามขนาดจริงจากตารางข้อมูลหลัก',
    },
    highlights: {
      en: [
        'Synced all 54 nations from the canonical Entity Stats Military sheet (1–12 frontier corps, reserves, motorization, coastal naval support & Mode 01 carry-in).',
      ],
      th: [
        'ปรับขนาดกองทัพทั้ง 54 ประเทศให้ตรงตามสถิติจริงปี 1935 พร้อมกองหนุน ระบบยานยนต์ และกำลังสนับสนุนทางทะเล',
      ],
    },
  },
  {
    version: '1.2.8',
    date: '2026-12-29',
    category: 'major',
    codename: {
      en: 'Annihilation Mode — 3 Story Campaigns (15 Missions) & Dual Skirmish Victory',
      th: 'โหมดทำลายล้าง — 3 แคมเปญเนื้อเรื่อง (15 ภารกิจ) และ 2 กติกาชัยชนะ Skirmish',
    },
    highlights: {
      en: [
        'Added Imperial (GBR), Eurasian (RUS), and Japanese (JPN) 5-mission story campaigns with unlock persistence.',
        'Added Capture Victory Tower (3 towers) and Strict Fog-of-War Annihilation skirmish victory modes.',
      ],
      th: [
        'เพิ่มแคมเปญเนื้อเรื่อง 3 สาย (จักรวรรดิ, ยูเรเชีย, ญี่ปุ่น) รวม 15 ภารกิจพร้อมระบบบันทึกความก้าวหน้า',
        'เพิ่มกติกา Skirmish แบบยึดหอคอยชัยชนะ 3 จุด และแบบทำลายล้างหมอกสงครามเข้มงวด',
      ],
    },
  },
  {
    version: '1.2.7',
    date: '2026-12-29',
    category: 'fix',
    codename: {
      en: 'Tablet & Android WebView Zero-Freeze Vector Map Optimization',
      th: 'แก้ปัญหาหน้าจอค้างบนแท็บเล็ตและ Android WebView ด้วยแผนที่เวกเตอร์แบบแบตช์',
    },
    highlights: {
      en: [
        'Eliminated Android tablet freeze on country selection via RDP-simplified coastlines, even-odd inverse ocean mask, and batched color SVG paths.',
      ],
      th: [
        'แก้ปัญหาหน้าจอค้างหลังเลือกประเทศบนแท็บเล็ตด้วยการลดความซับซ้อนแนวชายฝั่งและรวมพาธ SVG',
      ],
    },
  },
  {
    version: '1.2.6',
    date: '2026-12-28',
    category: 'art',
    codename: {
      en: '8 Great Power Faction Sprites & 54-Nation Visual Inheritance',
      th: 'สไปรต์เฉพาะ 8 มหาอำนาจและระบบสืบทอดภาพสำหรับ 54 ประเทศ',
    },
    highlights: {
      en: [
        'Shipped unique unit and building artwork for all 8 Great Powers (96 WebP assets) with deterministic visual inheritance for all 54 playable nations.',
      ],
      th: [
        'เพิ่มภาพยูนิตและสิ่งก่อสร้างเฉพาะสำหรับ 8 มหาอำนาจ (96 ชิ้น) และสืบทอดภาพให้ครบทั้ง 54 ประเทศ',
      ],
    },
  },
  {
    version: '1.2.4',
    date: '2026-12-28',
    category: 'major',
    codename: {
      en: 'v2.1 Swiss Editorial Homepage, FuyukiVerse Brand Identity & Gameplay 2.0',
      th: 'หน้าแรกสไตล์สวิส v2.1, อัตลักษณ์ FuyukiVerse และอัปเกรดเกมเพลย์ 2.0',
    },
    highlights: {
      en: [
        'Launched Swiss Editorial Homepage with 1-click Flashpoint Skirmishes, FuyukiVerse Black Eagle icons/splash, Modern RTS controls, and full EN/TH localization.',
      ],
      th: [
        'เปิดตัวหน้าแรกสไตล์สวิสพร้อมสมรภูมิด่วนคลิกเดียว ไอคอนนกอินทรีสองหัว FuyukiVerse และภาษาไทย-อังกฤษครบสมบูรณ์',
      ],
    },
  },
  {
    version: '1.2.1',
    date: '2026-12-28',
    category: 'major',
    codename: {
      en: 'Dual-Platform Offline Signed Android APK & Automated CI/CD',
      th: 'เวอร์ชัน Android APK ออฟไลน์เซ็นรับรอง และระบบอัปเดตอัตโนมัติสองแพลตฟอร์ม',
    },
    highlights: {
      en: [
        'Packaged offline Capacitor 9 Android APK (com.fuyukiverse.heartland1935) with persistent keystore signing, immersive full-screen shell, and GitHub Actions dual-platform releases.',
      ],
      th: [
        'รองรับการติดตั้ง Android APK แบบออฟไลน์สมบูรณ์พร้อมระบบอัปเดตอัตโนมัติคู่กับเวอร์ชันเว็บผ่าน GitHub Actions',
      ],
    },
  },
  {
    version: '1.1.0',
    date: '2026-12-28',
    category: 'major',
    codename: {
      en: 'AAA Polish — 1,787 Variable-Density Voronoi Map, CoH Terrain & Procedural Audio',
      th: 'อัปเกรด AAA — แผนที่ Voronoi 1,787 จังหวัด, ภูมิประเทศแบบ CoH และระบบเสียงสังเคราะห์',
    },
    highlights: {
      en: [
        'Built 1,787 variable-density Voronoi vector provinces with zero modern borders, seamless painterly CoH terrain, cover/suppression/veterancy, and procedural 1935 Web Audio.',
      ],
      th: [
        'สร้างแผนที่เวกเตอร์ 1,787 จังหวัดไร้เส้นพรมแดนยุคใหม่ ภูมิประเทศแบบ CoH ระบบกำบัง/กดดัน/ประสบการณ์ และระบบเสียง 1935',
      ],
    },
  },
  {
    version: '1.0.0',
    date: '2026-12-28',
    category: 'major',
    codename: {
      en: 'Initial Foundation — FuyukiVerse 1935 Dual-Layer Grand RTS',
      th: 'เวอร์ชันปฐมฤกษ์ — เกมวางแผน 2 ชั้น FuyukiVerse 1935',
    },
    highlights: {
      en: [
        'Initial release featuring Swiss International Style UI, Natural Earth 50m world map, all 54 playable nations, isometric PixiJS 8 tactical combat, and mobile touch controls.',
      ],
      th: [
        'เปิดตัวเกมวางแผนการรบ 2 ชั้นสไตล์สวิส 54 ประเทศที่เล่นได้ สนามรบไอโซเมตริก PixiJS 8 และโหมดสัมผัสสำหรับมือถือ',
      ],
    },
  },
];

/**
 * Returns the complete changelog list synchronized with the currently running CI build.
 * If the running build version (e.g. v1.2.18) is newer than the top hardcoded entry,
 * prepends a live build entry stamped with __APP_BUILD_DATE__ so the current version is always present.
 */
export function getResolvedChangelog(currentVersion: string, currentBuildDate: string): ChangelogEntry[] {
  const cleanVer = currentVersion.replace(/^v/i, '').trim();
  const existingIdx = CHANGELOG_ENTRIES.findIndex((e) => e.version === cleanVer);
  if (existingIdx !== -1) {
    return CHANGELOG_ENTRIES.map((e, i) =>
      i === existingIdx ? { ...e, date: currentBuildDate || e.date } : e
    );
  }
  const latest = CHANGELOG_ENTRIES[0];
  // If running in local dev default '1.2.1' / '1.2.0', don't prepend a duplicate older stub—keep latest first.
  const parseParts = (v: string) => v.split('.').map((n) => Number(n) || 0);
  const [cMaj, cMin, cPat] = parseParts(cleanVer);
  const [lMaj, lMin, lPat] = parseParts(latest.version);
  const isNewer =
    cMaj > lMaj || (cMaj === lMaj && cMin > lMin) || (cMaj === lMaj && cMin === lMin && cPat > lPat);

  if (!isNewer) {
    return CHANGELOG_ENTRIES;
  }

  return [
    {
      version: cleanVer,
      date: currentBuildDate,
      category: 'feature',
      codename: {
        en: `Continuous Release Build v${cleanVer}`,
        th: `อัปเดตต่อเนื่องเวอร์ชัน v${cleanVer}`,
      },
      highlights: {
        en: [
          `Automated dual-platform Web + signed Android APK release published on ${currentBuildDate}.`,
          ...latest.highlights.en.slice(0, 2),
        ],
        th: [
          `บิลด์เผยแพร่อัตโนมัติทั้งเว็บและ Android APK เมื่อวันที่ ${currentBuildDate}`,
          ...latest.highlights.th.slice(0, 2),
        ],
      },
    },
    ...CHANGELOG_ENTRIES,
  ];
}
