import React, { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Play,
  Smartphone,
  Volume2,
  VolumeX,
  Settings,
  Globe2,
  Crosshair,
  Shield,
  BookOpen,
  RotateCcw,
  Keyboard,
  Zap,
} from 'lucide-react';
import { BLOCS, BlocId, FACTIONS } from '../data/factions';
import {
  FACTION_ART_METADATA,
  MAJOR_ART_FACTIONS,
  MajorArtFactionId,
  getBuildingSpriteUrl,
  getUnitSpriteUrl,
} from '../data/factionSprites';
import { PROVINCE_COUNT, TOTAL_NATIONS } from '../data/worldStats';
import { UI_STRINGS, tText, tr } from '../data/i18n';
import { QuickFlashpointPreset, useGameStore } from '../store/gameStore';
import { audioService } from '../services/audioService';
import { listSaveSlots } from '../services/saveService';
import { listTacticalSaves, loadTacticalBattle } from '../services/tacticalSaveService';
import { getAppVersion, isNativeAndroid } from '../services/platformService';
import { VersionBadgeButton } from './ChangelogModal';
import { LATEST_APK_DOWNLOAD_URL } from '../services/updateService';

const FLASHPOINTS: Array<
  QuickFlashpointPreset & {
    code: string;
    subtitleEn: string;
    subtitleTh: string;
    badgeEn: string;
    badgeTh: string;
  }
> = [
  {
    id: 'warsaw_vistula',
    code: 'FP-01',
    titleEn: 'Vistula River Crossing',
    titleTh: 'ศึกข้ามแม่น้ำวิสตูลา',
    subtitleEn: 'German Reichswehr armored spearhead vs. Polish & IFN river fortifications.',
    subtitleTh: 'หัวหอกรถถังเยอรมันบุกข้ามสะพานปะทะแนวรับโปแลนด์และกลุ่ม IFN',
    badgeEn: 'RIVER CROSSING • PLAINS',
    badgeTh: 'ข้ามแม่น้ำ • ที่ราบ',
    playerFaction: 'DEU',
    enemyFaction: 'POL',
    biome: 'plains',
    mapPreset: 'river_crossing',
    aiDifficulty: 'commander',
    playerStartingForce: { infantry: 4, armor: 2, artillery: 1, airSupport: 1 },
    enemyStartingForce: { infantry: 4, armor: 1, artillery: 1, airSupport: 0 },
  },
  {
    id: 'kiev_urban',
    code: 'FP-02',
    titleEn: 'Heartland Urban Fortress',
    titleTh: 'ป้อมเมืองฮาร์ทแลนด์',
    subtitleEn: 'Tri-Directorate Russian armor clashes with Eurasian Union street barricades.',
    subtitleTh: 'ศึกชิงเขตเมืองหลวงอันดุเดือดท่ามกลางซากตึกและแนวกระสอบทราย',
    badgeEn: 'URBAN FORTRESS • METROPOLIS',
    badgeTh: 'ป้อมเขตเมือง • มหานคร',
    playerFaction: 'RUS',
    enemyFaction: 'HUN',
    biome: 'urban',
    mapPreset: 'urban_fortress',
    aiDifficulty: 'commander',
    playerStartingForce: { infantry: 5, armor: 2, artillery: 1, airSupport: 0 },
    enemyStartingForce: { infantry: 5, armor: 2, artillery: 1, airSupport: 0 },
  },
  {
    id: 'manchuria_steppe',
    code: 'FP-03',
    titleEn: 'Manchurian Steppe Clash',
    titleTh: 'สมรภูมิทุ่งหญ้าแมนจูเรีย',
    subtitleEn: 'High-speed mechanized flanking across the open East Asian frontier.',
    subtitleTh: 'สงครามยานเกราะความเร็วสูงและการตีขนาบข้างบนทุ่งหญ้าสเตปป์',
    badgeEn: 'OPEN STEPPE • FLANKING',
    badgeTh: 'ทุ่งหญ้าเปิด • ตีขนาบข้าง',
    playerFaction: 'JPN',
    enemyFaction: 'CHI',
    biome: 'steppe',
    mapPreset: 'open_steppe',
    aiDifficulty: 'commander',
    playerStartingForce: { infantry: 3, armor: 3, artillery: 1, airSupport: 1 },
    enemyStartingForce: { infantry: 5, armor: 1, artillery: 1, airSupport: 0 },
  },
  {
    id: 'alpine_pass',
    code: 'FP-04',
    titleEn: 'Alpine Chokepoint',
    titleTh: 'ช่องเขาแอลป์',
    subtitleEn: 'Treaty of Rome Italian assault against entrenched ATO mountain guns.',
    subtitleTh: 'กองทัพสนธิสัญญาโรมเข้าตีแนวปืนใหญ่ต่อต้านรถถังในเทือกเขาสูง',
    badgeEn: 'MOUNTAIN PASS • SNOW',
    badgeTh: 'ช่องเขาสูง • หิมะ',
    playerFaction: 'ITA',
    enemyFaction: 'FRA',
    biome: 'mountain',
    mapPreset: 'mountain_pass',
    aiDifficulty: 'commander',
    playerStartingForce: { infantry: 4, armor: 2, artillery: 1, airSupport: 0 },
    enemyStartingForce: { infantry: 4, armor: 1, artillery: 2, airSupport: 0 },
  },
];

const LORE_TIMELINE = [
  {
    year: '1919',
    titleEn: "Conrad's Peace & The Fractured Order",
    titleTh: 'สันติภาพแห่งคอนราดและระเบียบโลกที่แตกสลาย',
    bodyEn:
      'The Great War ends without a decisive Versailles settlement, leaving empires half-reformed and continental borders boiling with unresolved grievances.',
    bodyTh:
      'มหาสงครามยุติลงโดยปราศจากข้อตกลงที่เด็ดขาด ทิ้งจักรวรรดิและพรมแดนยุโรปให้เดือดพล่านไปด้วยความขัดแย้ง',
  },
  {
    year: '1929',
    titleEn: 'Rise of Five Ideological Blocs',
    titleTh: 'การถือกำเนิดของห้ากลุ่มมหาอำนาจ',
    bodyEn:
      'ATO, the International Federation of Nations (IFN), the Eurasian Union, the Treaty of Rome, and the Asian United Front lock the globe in a five-way cold war.',
    bodyTh:
      'กลุ่ม ATO, IFN, สหภาพยูเรเซีย, สนธิสัญญาโรม และแนวร่วมเอเชีย แบ่งแยกโลกออกเป็นห้าขั้วอำนาจที่พร้อมปะทุ',
  },
  {
    year: '1933',
    titleEn: 'Catholic Schism & Tri-Directorate Russia',
    titleTh: 'การแตกแยกคาทอลิกและคณะไตรผู้นำรัสเซีย',
    bodyEn:
      'Religious upheaval splits Central Europe while Moscow consolidates under a fragile Tri-Directorate military junta eyeing the western steppe.',
    bodyTh:
      'วิกฤตการณ์ศาสนจักรสั่นคลอนยุโรปกลาง ขณะที่มอสโกผนึกกำลังภายใต้คณะไตรผู้นำและจับจ้องทุ่งหญ้าตะวันตก',
  },
  {
    year: '1935',
    titleEn: 'Codename RRR: The Promise of Heartland',
    titleTh: 'รหัสปฏิบัติการ RRR: คำสัญญาแห่งฮาร์ทแลนด์',
    bodyEn:
      'Mobilization orders flash from Berlin to Tokyo. Whoever commands the Eurasian Heartland commands the World-Island—and every nation must choose its destiny.',
    bodyTh:
      'คำสั่งระดมพลดังขึ้นตั้งแต่เบอร์ลินจรดโตเกียว ผู้ใดครอบครองยูเรเซียฮาร์ทแลนด์ ผู้นั้นคือผู้ครองโลก',
  },
];

export const HomePage: React.FC = () => {
  const {
    lang,
    toggleLang,
    muted,
    setMuted,
    setSettingsOpen,
    setFieldManualOpen,
    setAnnihilationHubTab,
    goToScreen,
    loadCampaignState,
    resumeSavedTacticalBattle,
    startQuickFlashpoint,
  } = useGameStore();

  const [showcaseFaction, setShowcaseFaction] = useState<MajorArtFactionId>('DEU');
  const isTh = lang === 'th';
  const nativeAndroid = isNativeAndroid();
  const appVersion = getAppVersion();
  const latestSave = useMemo(() => {
    const slots = listSaveSlots();
    return slots.length > 0 ? slots[0] : null;
  }, []);
  const latestTacticalSave = useMemo(() => {
    const slots = listTacticalSaves();
    return slots.length > 0 ? slots[0] : null;
  }, []);

  const blocList: BlocId[] = ['ATO', 'IFN', 'EURASIAN_UNION', 'TREATY_OF_ROME', 'AUF'];

  const handleMute = () => {
    const next = audioService.toggleMute();
    setMuted(next);
  };

  return (
    <div className="min-h-[100dvh] w-full bg-[#F4F2EC] text-[#111111] flex flex-col">
      {/* Sticky Swiss Editorial Masthead */}
      <header className="sticky top-0 z-40 bg-[#FAFAF7] border-b-2 border-[#111111] safe-pt">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 h-14 flex items-center justify-between gap-2">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src="./brand/fv-symbol.svg"
              alt="FuyukiVerse Eagle"
              className="w-8 h-8 object-contain shrink-0 border border-[#111111] bg-[#F4F2EC] p-0.5"
            />
            <img
              src="./brand/fv-logo.svg"
              alt="FuyukiVerse"
              className="h-6 sm:h-7 object-contain hidden sm:block shrink-0"
            />
            <VersionBadgeButton prefix="1935" variant="dark" showDate />
          </div>

          <nav className="hidden lg:flex items-center gap-5 text-[11px] font-bold uppercase tracking-[0.14em] text-[#333333]">
            <a href="#features" className="hover:text-[#D92B2B] transition-colors">
              {isTh ? 'ระบบเกม' : 'SYSTEMS'}
            </a>
            <a href="#blocs" className="hover:text-[#D92B2B] transition-colors">
              {isTh ? 'กลุ่มอำนาจ' : 'BLOCS'}
            </a>
            <a href="#flashpoints" className="hover:text-[#D92B2B] transition-colors">
              {isTh ? 'สมรภูมิด่วน' : 'FLASHPOINTS'}
            </a>
            <a href="#lore" className="hover:text-[#D92B2B] transition-colors">
              {isTh ? 'เนื้อเรื่อง' : 'LORE'}
            </a>
            <a href="#controls" className="hover:text-[#D92B2B] transition-colors">
              {isTh ? 'การควบคุม' : 'CONTROLS'}
            </a>
          </nav>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              onClick={() => {
                audioService.playClick();
                toggleLang();
              }}
              className="px-2.5 py-1.5 border border-[#111111] bg-[#F4F2EC] hover:bg-[#111111] hover:text-[#FAFAF7] text-[11px] font-bold uppercase cursor-pointer transition-colors"
            >
              {lang === 'en' ? 'EN / ไทย' : 'ไทย / EN'}
            </button>
            <button
              onClick={() => {
                audioService.playClick();
                setSettingsOpen(true);
              }}
              className="p-1.5 border border-[#111111] bg-[#F4F2EC] hover:bg-[#111111] hover:text-[#FAFAF7] cursor-pointer transition-colors"
              aria-label="Open Settings"
              title="Settings"
            >
              <Settings className="w-4 h-4" />
            </button>
            <button
              onClick={handleMute}
              className="p-1.5 border border-[#111111] bg-[#F4F2EC] hover:bg-[#111111] hover:text-[#FAFAF7] cursor-pointer transition-colors"
              aria-label="Toggle Audio"
              title="Audio"
            >
              {muted ? <VolumeX className="w-4 h-4 text-[#D92B2B]" /> : <Volume2 className="w-4 h-4" />}
            </button>
            <button
              onClick={() => {
                audioService.playOrder();
                goToScreen('title');
              }}
              className="px-3 sm:px-4 py-1.5 border-2 border-[#111111] bg-[#D92B2B] hover:bg-[#111111] text-[#FAFAF7] text-[11px] font-black uppercase tracking-[0.12em] flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>{isTh ? 'เข้าเล่น' : 'PLAY'}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Scrollable Editorial Body */}
      <main className="flex-1">
        {/* HERO SECTION */}
        <section className="border-b-2 border-[#111111] bg-[#FAFAF7]">
          <div className="max-w-7xl mx-auto grid grid-cols-12">
            {/* Left 7 Cols: Monumental Swiss Poster Headline & Primary CTAs */}
            <div className="col-span-12 lg:col-span-7 p-6 sm:p-10 lg:p-14 border-b-2 lg:border-b-0 lg:border-r-2 border-[#111111] flex flex-col justify-between">
              <div>
                <div className="inline-flex items-center gap-2 border border-[#111111] bg-[#F4F2EC] px-3 py-1 mb-5">
                  <span className="w-2.5 h-2.5 bg-[#D92B2B]" />
                  <span className="font-mono-num text-[10px] sm:text-[11px] font-bold uppercase tracking-[0.16em]">
                    {tr('home.heroKicker', lang)}
                  </span>
                </div>

                <div className="font-mono-num text-[64px] sm:text-[92px] lg:text-[112px] font-black leading-[0.82] tracking-[-0.05em] text-[#D92B2B] mb-3">
                  1935
                </div>

                <h1 className="font-display text-3xl sm:text-5xl lg:text-6xl font-black uppercase leading-[0.94] tracking-[-0.035em] text-[#111111]">
                  {tText(UI_STRINGS.gameTitle, lang)}
                </h1>

                <p className="mt-5 text-sm sm:text-base text-[#333333] max-w-2xl leading-relaxed border-l-4 border-[#111111] pl-4">
                  {tr('home.heroDesc', lang)}
                </p>
              </div>

              {/* Primary Action Matrix */}
              <div className="mt-8 space-y-3">
                <div className="flex flex-wrap gap-3">
                  <button
                    onClick={() => {
                      audioService.playOrder();
                      goToScreen('title');
                    }}
                    className="flex-1 min-w-[200px] px-6 py-4 border-2 border-[#111111] bg-[#D92B2B] hover:bg-[#111111] text-[#FAFAF7] font-display text-base sm:text-lg font-black uppercase tracking-tight flex items-center justify-between cursor-pointer transition-colors"
                  >
                    <span className="flex items-center gap-2.5">
                      <Play className="w-5 h-5 fill-current" />
                      {tr('home.playNow', lang)}
                    </span>
                    <ArrowUpRight className="w-5 h-5" />
                  </button>

                  {latestSave && (
                    <button
                      onClick={() => {
                        audioService.playOrder();
                        loadCampaignState(latestSave.state);
                      }}
                      className="px-5 py-4 border-2 border-[#111111] bg-[#FAFAF7] hover:bg-[#111111] hover:text-[#FAFAF7] font-display text-sm sm:text-base font-black uppercase tracking-tight flex items-center gap-2 cursor-pointer transition-colors"
                    >
                      <RotateCcw className="w-4 h-4" />
                      <span>
                        {tr('home.continueCampaign', lang)} ({latestSave.playerFaction})
                      </span>
                    </button>
                  )}

                  {latestTacticalSave && (
                    <button
                      type="button"
                      data-testid="home-resume-tactical-btn"
                      onClick={() => {
                        const loaded = loadTacticalBattle(latestTacticalSave.id);
                        if (loaded) {
                          audioService.playOrder();
                          resumeSavedTacticalBattle(loaded.state);
                        }
                      }}
                      className="px-5 py-4 border-2 border-[#111111] bg-[#F4F2EC] hover:bg-[#111111] hover:text-[#FAFAF7] font-display text-sm sm:text-base font-black uppercase tracking-tight flex items-center gap-2 cursor-pointer transition-colors"
                    >
                      <Crosshair className="w-4 h-4 text-[#D92B2B]" />
                      <span>
                        {isTh ? 'เล่นการรบต่อ' : 'RESUME BATTLE'} ({latestTacticalSave.playerFaction} VS{' '}
                        {latestTacticalSave.enemyFaction})
                      </span>
                    </button>
                  )}

                  {!nativeAndroid && (
                    <a
                      href={LATEST_APK_DOWNLOAD_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => audioService.playClick()}
                      className="px-5 py-4 border-2 border-[#111111] bg-[#1B3B6F] hover:bg-[#111111] text-[#FAFAF7] font-display text-sm sm:text-base font-black uppercase tracking-tight flex items-center gap-2 cursor-pointer transition-colors"
                    >
                      <Smartphone className="w-4 h-4" />
                      <span>{tr('home.downloadApk', lang)}</span>
                      <ArrowUpRight className="w-4 h-4" />
                    </a>
                  )}
                </div>

                {/* Key Numbers Strip */}
                <div className="grid grid-cols-4 border-2 border-[#111111] divide-x-2 divide-[#111111] bg-[#F4F2EC]">
                  {[
                    [PROVINCE_COUNT.toLocaleString(), isTh ? 'จังหวัด SVG' : 'SVG PROVINCES'],
                    [String(TOTAL_NATIONS), isTh ? 'ชาติที่เล่นได้' : 'PLAYABLE NATIONS'],
                    ['40×40', isTh ? 'สมรภูมิ CoH' : 'COH BATTLEFIELD'],
                    ['100%', isTh ? 'ฟรีและออฟไลน์' : 'FREE & OFFLINE'],
                  ].map(([val, lbl]) => (
                    <div key={lbl} className="p-2.5 sm:p-3">
                      <div className="font-mono-num text-base sm:text-xl font-black text-[#111111] leading-none">
                        {val}
                      </div>
                      <div className="font-mono-num text-[9px] sm:text-[10px] font-bold uppercase text-[#525252] mt-1 truncate">
                        {lbl}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Right 5 Cols: Lightweight Live Vector + Unit Sprite Showcase Vignette */}
            <div className="col-span-12 lg:col-span-5 bg-[#111111] text-[#FAFAF7] p-6 sm:p-8 flex flex-col justify-between relative overflow-hidden">
              <div className="flex items-center justify-between border-b border-[#FAFAF7]/25 pb-3">
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 bg-[#D92B2B] animate-pulse" />
                  <span className="font-mono-num text-[10px] font-bold uppercase tracking-[0.18em]">
                    {isTh ? 'ศูนย์ปฏิบัติการยุทธวิธี 1935' : 'THEATER DISPATCH // HEARTLAND'}
                  </span>
                </div>
                <img
                  src="./brand/fv-symbol.svg"
                  alt="FuyukiVerse Emblem"
                  className="w-6 h-6 object-contain invert opacity-85"
                />
              </div>

              {/* Lightweight Geometric Heartland Radar SVG + Canonical 1935 Unit Sprites */}
              <div className="my-6 border border-[#FAFAF7]/25 bg-[#181B20] p-4 relative">
                <svg
                  viewBox="0 0 420 210"
                  className="w-full h-44 sm:h-52"
                  role="img"
                  aria-label="FuyukiVerse 1935 Heartland Strategic Radar"
                >
                  <defs>
                    <pattern id="swissGrid" width="28" height="28" patternUnits="userSpaceOnUse">
                      <path
                        d="M 28 0 L 0 0 0 28"
                        fill="none"
                        stroke="#FAFAF7"
                        strokeOpacity="0.08"
                        strokeWidth="1"
                      />
                    </pattern>
                  </defs>
                  <rect width="420" height="210" fill="url(#swissGrid)" />
                  {/* Stylized Eurasian Heartland Frontline Vectors */}
                  <polygon
                    points="34,155 85,78 158,64 210,108 166,162 84,174"
                    fill="#1B3B6F"
                    fillOpacity="0.48"
                    stroke="#FAFAF7"
                    strokeWidth="1.5"
                  />
                  <polygon
                    points="158,64 256,42 358,72 384,142 288,166 210,108"
                    fill="#D92B2B"
                    fillOpacity="0.45"
                    stroke="#FAFAF7"
                    strokeWidth="1.5"
                  />
                  <polygon
                    points="166,162 210,108 288,166 232,194"
                    fill="#B8860B"
                    fillOpacity="0.42"
                    stroke="#FAFAF7"
                    strokeWidth="1.2"
                  />
                  {/* Pulsing Active War Frontline */}
                  <polyline
                    points="158,64 210,108 166,162"
                    fill="none"
                    stroke="#D92B2B"
                    strokeWidth="3.5"
                    strokeDasharray="6 4"
                  />
                  {/* Dashed Multi-Hop Attack Arrow */}
                  <path
                    d="M 112 118 Q 168 88 238 96"
                    fill="none"
                    stroke="#FAFAF7"
                    strokeWidth="2"
                    strokeDasharray="4 4"
                  />
                  <circle cx="112" cy="118" r="5" fill="#FAFAF7" />
                  <circle cx="238" cy="96" r="6" fill="#D92B2B" stroke="#FAFAF7" strokeWidth="2" />
                  <text x="64" y="106" fill="#FAFAF7" fontSize="9" fontFamily="monospace" fontWeight="bold">
                    BERLIN • ATO
                  </text>
                  <text x="252" y="88" fill="#FAFAF7" fontSize="9" fontFamily="monospace" fontWeight="bold">
                    HEARTLAND FRONT
                  </text>
                  <text x="195" y="182" fill="#E8E4DA" fontSize="8" fontFamily="monospace">
                    TREATY OF ROME
                  </text>
                </svg>

                {/* Interactive 8 Great Powers 1935 Arsenal Showcase (local ./sprites/ assets) */}
                <div className="mt-3 pt-3 border-t border-[#FAFAF7]/20">
                  <div className="flex flex-wrap items-center justify-between gap-1.5 mb-2">
                    <span className="font-mono-num text-[9px] font-bold uppercase tracking-[0.14em] text-[#FAFAF7]/80">
                      {isTh ? 'ชุดยุทโธปกรณ์ 8 มหาอำนาจ 1935' : '8 GREAT POWERS ARSENAL'} // {tText(FACTION_ART_METADATA[showcaseFaction].kitBadge, lang)}
                    </span>
                    <div className="flex flex-wrap gap-1">
                      {MAJOR_ART_FACTIONS.map((fid) => {
                        const active = showcaseFaction === fid;
                        return (
                          <button
                            key={fid}
                            type="button"
                            onClick={() => {
                              audioService.playClick();
                              setShowcaseFaction(fid);
                            }}
                            className={`px-1.5 py-0.5 font-mono-num text-[9px] font-black uppercase border transition-colors cursor-pointer ${
                              active
                                ? 'bg-[#D92B2B] text-[#FAFAF7] border-[#FAFAF7]'
                                : 'bg-[#111111]/60 text-[#FAFAF7]/80 border-[#FAFAF7]/35 hover:bg-[#FAFAF7] hover:text-[#111111]'
                            }`}
                          >
                            {fid}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  <div className="grid grid-cols-4 gap-2">
                    {[
                      [
                        getUnitSpriteUrl(showcaseFaction, 'infantry'),
                        tText(FACTION_ART_METADATA[showcaseFaction].unitLabels.infantry, lang),
                      ],
                      [
                        getUnitSpriteUrl(showcaseFaction, 'medium_tank'),
                        tText(FACTION_ART_METADATA[showcaseFaction].unitLabels.medium_tank, lang),
                      ],
                      [
                        getUnitSpriteUrl(showcaseFaction, 'artillery'),
                        tText(FACTION_ART_METADATA[showcaseFaction].unitLabels.artillery, lang),
                      ],
                      [
                        getBuildingSpriteUrl(showcaseFaction, 'hq'),
                        tText(FACTION_ART_METADATA[showcaseFaction].buildingLabels.hq, lang),
                      ],
                    ].map(([src, label]) => (
                      <div
                        key={`${showcaseFaction}-${label}`}
                        className="bg-[#F4F2EC] text-[#111111] border border-[#111111] p-1.5 flex flex-col items-center"
                        title={label}
                      >
                        <img src={src} alt={label} className="w-11 h-11 object-contain" loading="lazy" />
                        <span className="font-mono-num text-[8px] font-bold uppercase mt-1 truncate max-w-full">
                          {label}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[#FAFAF7]/25">
                <button
                  onClick={() => {
                    audioService.playClick();
                    setFieldManualOpen(true);
                  }}
                  className="px-3 py-2 border border-[#FAFAF7]/50 hover:bg-[#FAFAF7] hover:text-[#111111] text-[11px] font-mono-num font-bold uppercase flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  <span>{tr('home.fieldManual', lang)}</span>
                </button>
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => {
                      audioService.playOrder();
                      setAnnihilationHubTab('campaign');
                      goToScreen('skirmish_setup');
                    }}
                    className="px-3 py-2 bg-[#D92B2B] text-[#FAFAF7] hover:bg-[#FAFAF7] hover:text-[#111111] text-[11px] font-mono-num font-black uppercase flex items-center gap-1 cursor-pointer transition-colors"
                  >
                    <span>{isTh ? 'โหมดทำลายล้าง' : 'ANNIHILATION'}</span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => {
                      audioService.playOrder();
                      goToScreen('nation_select');
                    }}
                    className="px-3 py-2 bg-[#FAFAF7] text-[#111111] hover:bg-[#D92B2B] hover:text-[#FAFAF7] text-[11px] font-mono-num font-black uppercase flex items-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <span>{isTh ? 'เลือก 54 ชาติทันที' : '54 NATIONS'}</span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 01: DUAL-LAYER WARFARE */}
        <section id="features" className="border-b-2 border-[#111111] py-12 sm:py-16 px-4 sm:px-6">
          <div className="max-w-7xl mx-auto">
            <div className="font-mono-num text-xs font-bold uppercase tracking-[0.18em] text-[#D92B2B] mb-2">
              {tr('home.secFeatures', lang)}
            </div>
            <h2 className="font-display text-2xl sm:text-4xl font-black uppercase tracking-tight mb-8">
              {isTh
                ? 'แผนที่ยุทธศาสตร์ระดับโลก ผสานสมรภูมิเรียลไทม์สไตล์ Company of Heroes'
                : 'GLOBAL GRAND STRATEGY MEETS COMPANY OF HEROES TACTICAL RTS'}
            </h2>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {[
                {
                  icon: <Globe2 className="w-5 h-5 text-[#1B3B6F]" />,
                  code: 'LAYER 01',
                  titleEn: `${PROVINCE_COUNT.toLocaleString()} Organic Voronoi Provinces`,
                  titleTh: `แผนที่เวกเตอร์ SVG ${PROVINCE_COUNT.toLocaleString()} จังหวัด`,
                  descEn:
                    'Zero modern borders, dense European Heartland theaters, sea-lane bridges connecting every island, multi-hop BFS marches, Supply Lines & Encirclement (-35% penalty), and pulsing war frontlines.',
                  descTh:
                    'ไร้เส้นแบ่งเขตแดนยุคใหม่ จังหวัดหนาแน่นในยุโรปและเอเชีย เชื่อมทุกเกาะด้วยเส้นทางเดินเรือ ระบบเส้นทางส่งกำลังบำรุงและการปิดล้อม (-35%) พร้อมแนวรบสีแดงกะพริบสด',
                },
                {
                  icon: <Crosshair className="w-5 h-5 text-[#D92B2B]" />,
                  code: 'LAYER 02 // ANNIHILATION',
                  titleEn: '3 Story Campaigns & Dual Skirmish RTS',
                  titleTh: 'โหมดทำลายล้าง: 3 แคมเปญ (15 ภารกิจ) + Skirmish',
                  descEn:
                    'Play 15 handcrafted missions across the Imperial, Eurasian, and Japanese campaigns, or launch 54-nation Skirmish in Capture Victory Tower (3 isometric towers, 1,000 VP) or Strict Fog-of-War Total Annihilation.',
                  descTh:
                    'เล่นแคมเปญ 15 ภารกิจ (จักรวรรดิ · ยูเรเซีย · ญี่ปุ่น) หรือ Skirmish ครบ 54 ชาติ เลือกกติกายึดหอคอยชัยชนะ 3 แห่ง (1,000 VP) หรือทำลายล้างทั้งหมด 100%',
                },
                {
                  icon: <Zap className="w-5 h-5 text-[#111111]" />,
                  code: 'DUAL-PLATFORM',
                  titleEn: '60 FPS Web & Offline Android APK',
                  titleTh: 'ลื่นไหล 60 FPS ทั้งบนเว็บและ APK ออฟไลน์',
                  descEn:
                    'Pooled zero-leak PixiJS v8 engine, soft Fog-of-War, procedural 1935 Web Audio soundtrack, instant browser play (<300 KB initial load), and a signed offline Android APK that updates automatically.',
                  descTh:
                    'เอนจิน PixiJS v8 แบบ Pooled ไร้ Memory Leak หมอกสงครามนุ่มนวล เพลงประกอบ 1935 สังเคราะห์สด เล่นบนเว็บได้ทันทีและมีไฟล์ Android APK เล่นออฟไลน์ได้ 100%',
                },
              ].map((card) => (
                <article
                  key={card.code}
                  className="border-2 border-[#111111] bg-[#FAFAF7] p-6 flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center justify-between border-b border-[#111111]/20 pb-3 mb-4">
                      <span className="font-mono-num text-[10px] font-bold uppercase tracking-[0.16em] text-[#525252]">
                        {card.code}
                      </span>
                      {card.icon}
                    </div>
                    <h3 className="font-display text-lg sm:text-xl font-black uppercase leading-snug mb-2">
                      {isTh ? card.titleTh : card.titleEn}
                    </h3>
                    <p className="text-xs sm:text-sm text-[#333333] leading-relaxed">
                      {isTh ? card.descTh : card.descEn}
                    </p>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* SECTION 02: FIVE IDEOLOGICAL BLOCS OF 1935 */}
        <section id="blocs" className="border-b-2 border-[#111111] bg-[#FAFAF7] py-12 sm:py-16 px-4 sm:px-6">
          <div className="max-w-7xl mx-auto">
            <div className="flex flex-wrap items-end justify-between gap-4 mb-8">
              <div>
                <div className="font-mono-num text-xs font-bold uppercase tracking-[0.18em] text-[#D92B2B] mb-2">
                  {tr('home.secBlocs', lang)}
                </div>
                <h2 className="font-display text-2xl sm:text-4xl font-black uppercase tracking-tight">
                  {isTh ? 'เลือกบัญชาการชาติใดก็ได้จากทั้ง 54 ประเทศ' : 'COMMAND ANY OF ALL 54 CANONICAL NATIONS'}
                </h2>
              </div>
              <button
                onClick={() => {
                  audioService.playOrder();
                  goToScreen('nation_select');
                }}
                className="px-4 py-2 border-2 border-[#111111] bg-[#F4F2EC] hover:bg-[#111111] hover:text-[#FAFAF7] font-mono-num text-xs font-bold uppercase flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <span>{isTh ? 'ดูรายชื่อทั้ง 54 ชาติ' : 'BROWSE ALL 54 NATIONS'}</span>
                <ArrowUpRight className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
              {blocList.map((bid) => {
                const bloc = BLOCS[bid];
                const members = Object.values(FACTIONS).filter((f) => f.blocId === bid);
                const leaders = [...members]
                  .sort((a, b) => a.pwrIndx - b.pwrIndx)
                  .slice(0, 3);
                return (
                  <div key={bid} className="border-2 border-[#111111] bg-[#F4F2EC] flex flex-col">
                    <div className="h-2.5 w-full border-b border-[#111111]" style={{ backgroundColor: bloc.color }} />
                    <div className="p-4 flex-1 flex flex-col justify-between">
                      <div>
                        <div className="font-mono-num text-[10px] font-bold uppercase text-[#525252]">
                          {members.length} {isTh ? 'ประเทศ' : 'NATIONS'}
                        </div>
                        <h3 className="font-display text-base font-black uppercase mt-1 leading-tight">
                          {tText(bloc.name, lang)}
                        </h3>
                        <p className="text-[11px] text-[#444444] mt-2 leading-relaxed">
                          {tText(bloc.motto, lang)}
                        </p>
                      </div>
                      <div className="mt-4 pt-3 border-t border-[#111111]/25 flex flex-wrap gap-1">
                        {leaders.map((m) => (
                          <span
                            key={m.id}
                            className="font-mono-num text-[10px] font-bold px-1.5 py-0.5 bg-[#FAFAF7] border border-[#111111]"
                          >
                            {m.id}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* SECTION 03: 1-CLICK FLASHPOINT SKIRMISHES */}
        <section id="flashpoints" className="border-b-2 border-[#111111] py-12 sm:py-16 px-4 sm:px-6">
          <div className="max-w-7xl mx-auto">
            <div className="font-mono-num text-xs font-bold uppercase tracking-[0.18em] text-[#D92B2B] mb-2">
              {tr('home.secFlashpoints', lang)}
            </div>
            <h2 className="font-display text-2xl sm:text-4xl font-black uppercase tracking-tight mb-8">
              {isTh ? 'เข้าสู่สมรภูมิไอโซเมตริกได้ในคลิกเดียว' : 'DROP INTO ACTION WITH ONE CLICK'}
            </h2>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              {FLASHPOINTS.map((fp) => (
                <div
                  key={fp.id}
                  className="border-2 border-[#111111] bg-[#FAFAF7] flex flex-col justify-between"
                >
                  <div className="p-4">
                    <div className="flex items-center justify-between font-mono-num text-[10px] font-bold uppercase text-[#525252] mb-2">
                      <span className="text-[#D92B2B]">{fp.code}</span>
                      <span>
                        {fp.playerFaction} VS {fp.enemyFaction}
                      </span>
                    </div>
                    <h3 className="font-display text-lg font-black uppercase leading-tight">
                      {isTh ? fp.titleTh : fp.titleEn}
                    </h3>
                    <div className="font-mono-num text-[10px] font-bold uppercase text-[#1B3B6F] mt-1">
                      {isTh ? fp.badgeTh : fp.badgeEn}
                    </div>
                    <p className="text-xs text-[#333333] mt-2 leading-relaxed">
                      {isTh ? fp.subtitleTh : fp.subtitleEn}
                    </p>
                  </div>
                  <button
                    onClick={() => {
                      audioService.playOrder();
                      startQuickFlashpoint(fp);
                    }}
                    className="w-full px-4 py-3 border-t-2 border-[#111111] bg-[#111111] hover:bg-[#D92B2B] text-[#FAFAF7] font-mono-num text-xs font-bold uppercase tracking-wider flex items-center justify-between cursor-pointer transition-colors"
                  >
                    <span>{tr('home.deployFlashpoint', lang)}</span>
                    <ArrowUpRight className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* SECTION 04: 1935 LORE TIMELINE */}
        <section id="lore" className="border-b-2 border-[#111111] bg-[#FAFAF7] py-12 sm:py-16 px-4 sm:px-6">
          <div className="max-w-7xl mx-auto">
            <div className="font-mono-num text-xs font-bold uppercase tracking-[0.18em] text-[#D92B2B] mb-2">
              {tr('home.secLore', lang)}
            </div>
            <h2 className="font-display text-2xl sm:text-4xl font-black uppercase tracking-tight mb-8">
              {isTh ? 'เส้นเวลาประวัติศาสตร์สู่ปี 1935' : 'CHRONOLOGY OF THE ALTERNATE 1935 CRISIS'}
            </h2>

            <div className="grid grid-cols-1 md:grid-cols-4 border-2 border-[#111111] divide-y-2 md:divide-y-0 md:divide-x-2 divide-[#111111] bg-[#F4F2EC]">
              {LORE_TIMELINE.map((item) => (
                <div key={item.year} className="p-5">
                  <div className="font-mono-num text-3xl font-black text-[#D92B2B] leading-none mb-2">
                    {item.year}
                  </div>
                  <h3 className="font-display text-sm sm:text-base font-black uppercase leading-snug mb-2">
                    {isTh ? item.titleTh : item.titleEn}
                  </h3>
                  <p className="text-xs text-[#333333] leading-relaxed">
                    {isTh ? item.bodyTh : item.bodyEn}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* SECTION 05: CONTROLS QUICK-START */}
        <section id="controls" className="border-b-2 border-[#111111] py-12 sm:py-16 px-4 sm:px-6">
          <div className="max-w-7xl mx-auto">
            <div className="font-mono-num text-xs font-bold uppercase tracking-[0.18em] text-[#D92B2B] mb-2">
              {tr('home.secControls', lang)}
            </div>
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-5">
                <h2 className="font-display text-2xl sm:text-3xl font-black uppercase tracking-tight mb-3">
                  {isTh ? 'ควบคุมแม่นยำทั้งพีซีและมือถือ' : 'MODERN RTS HYBRID & TOUCH CONTROLS'}
                </h2>
                <p className="text-xs sm:text-sm text-[#333333] leading-relaxed mb-4">
                  {isTh
                    ? 'ออกแบบใหม่หมดเพื่อขจัดปุ่มชนกัน: ใช้ WASD เลื่อนกล้องอย่างอิสระ พร้อมปุ่ม Q บุกโจมตี, X หยุด, R ถอนกำลังกลับ HQ, G ตรึงแนว และรองรับมัลติทัชเต็มรูปแบบบนแอนดรอยด์และแท็บเล็ต'
                    : 'Conflict-free Modern RTS Hybrid controls: pan freely with WASD/Arrows, command Attack-Move (Q), Stop (X), Retreat to HQ (R), and Hold Position (G), or play effortlessly with touch-friendly mobile docks.'}
                </p>
                <div className="inline-flex items-center gap-2 font-mono-num text-xs font-bold text-[#1B3B6F]">
                  <Keyboard className="w-4 h-4" />
                  <span>{isTh ? 'รองรับ Ctrl+1..9 กลุ่มควบคุม ขบวนรบ และ F5/F9 บันทึกด่วน' : 'FULL CTRL+1..9 GROUPS, FORMATIONS & F5/F9 QUICK-SAVE'}</span>
                </div>
              </div>

              <div className="lg:col-span-7 grid grid-cols-2 sm:grid-cols-3 gap-2.5 font-mono-num text-xs">
                {[
                  ['WASD / ARROWS', isTh ? 'เลื่อนกล้อง' : 'Pan Camera'],
                  ['LMB / RMB', isTh ? 'เลือก / สั่งการ' : 'Select / Command'],
                  ['Q / P / F', isTh ? 'บุก / ลาดตระเวน / คุ้มกัน' : 'Attack / Patrol / Guard'],
                  ['V / G / R / X', isTh ? 'ขบวน / ตรึง / ถอย / หยุด' : 'Formation / Hold / Ret / Stop'],
                  ['CTRL+1..9', isTh ? 'กลุ่มควบคุม 1–9' : 'Control Groups 1–9'],
                  ['- / + / SPACE', isTh ? 'ความเร็ว 0.5×–2× / หยุด' : 'Speed 0.5×–2× / Pause'],
                  ['F5 / F9', isTh ? 'บันทึกด่วน / โหลดด่วน' : 'Quick-Save / Load'],
                  ['ESC / H', isTh ? 'เมนูหยุด / กล้อง HQ' : 'Pause Menu / Focus HQ'],
                  ['TOUCH / PINCH', isTh ? 'แตะสั่งการ / ซูม' : 'Tap / Pinch Zoom'],
                ].map(([key, label]) => (
                  <div key={key} className="border-2 border-[#111111] bg-[#FAFAF7] p-3">
                    <div className="font-black text-[#D92B2B] text-[11px]">{key}</div>
                    <div className="text-[#222222] text-[11px] mt-0.5">{label}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* FuyukiVerse Network Footer */}
      <footer className="bg-[#111111] text-[#FAFAF7] py-8 px-4 sm:px-6 safe-pb">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
          <div className="flex items-center gap-4">
            <img
              src="./brand/fv-symbol.svg"
              alt="FuyukiVerse Eagle"
              className="w-10 h-10 object-contain bg-[#F4F2EC] p-1 border border-[#FAFAF7]"
            />
            <div>
              <div className="font-display text-sm font-black uppercase tracking-tight">
                {tText(UI_STRINGS.gameTitle, lang)}
              </div>
              <div className="flex flex-wrap items-center gap-2 font-mono-num text-[10px] text-[#AAAAAA] uppercase mt-0.5">
                <span>FUYUKIVERSE A003 SEASON 6 • CODENAME RRR</span>
                <VersionBadgeButton variant="inline" showDate className="text-[#FAFAF7]" />
              </div>
            </div>
          </div>

          <div className="flex items-center gap-4">
            <div className="bg-[#FAFAF7] px-3 py-1.5 border border-[#FAFAF7]">
              <img
                src="./brand/fv-network-compact.svg"
                alt="FuyukiVerse Network Member"
                className="h-6 object-contain"
              />
            </div>
            <div className="flex items-center gap-1.5 font-mono-num text-[10px] uppercase text-[#CCCCCC]">
              <Shield className="w-3.5 h-3.5 text-[#D92B2B]" />
              <span>WEB + ANDROID APK</span>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
};
