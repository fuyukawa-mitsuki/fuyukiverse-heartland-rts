import React from 'react';
import { Volume2, VolumeX, X, Sliders, Keyboard, Monitor, Swords, Eye } from 'lucide-react';
import { AiDifficulty, GraphicsQuality, HealthBarMode, useGameStore } from '../store/gameStore';
import { audioService } from '../services/audioService';
import { VersionBadgeButton } from './ChangelogModal';

const QUALITY_OPTIONS: { id: GraphicsQuality; en: string; th: string; descEn: string; descTh: string }[] = [
  {
    id: 'low',
    en: 'LOW',
    th: 'ต่ำ',
    descEn: 'Battery & max FPS: disables weather, craters, tracks & shake',
    descTh: 'ประหยัดพลังงานและเฟรมเรตสูงสุด: ปิดสภาพอากาศและหลุมระเบิด',
  },
  {
    id: 'medium',
    en: 'MEDIUM',
    th: 'กลาง',
    descEn: 'Balanced tablet mode: tracers, tread tracks, subtle shake, 24 craters',
    descTh: 'สมดุลสำหรับแท็บเล็ต: กระสุนส่องวิถี รอยตีนตะขาบ แรงสั่นเบา หลุมระเบิด 24 จุด',
  },
  {
    id: 'high',
    en: 'HIGH',
    th: 'สูง',
    descEn: 'Full AAA FX: 64 craters, weather, shockwaves, damaged smoke, full shake',
    descTh: 'เอฟเฟกต์เต็มรูปแบบ: หลุมระเบิด 64 จุด สภาพอากาศ คลื่นกระแทก ควันไฟเต็มที่',
  },
];

const DIFFICULTY_OPTIONS: { id: AiDifficulty; en: string; th: string; descEn: string; descTh: string }[] = [
  {
    id: 'recruit',
    en: 'RECRUIT',
    th: 'ทหารใหม่',
    descEn: 'Relaxed pacing (zero cheats): 3.0s AI cadence, direct frontal pushes',
    descTh: 'จังหวะผ่อนคลาย (ไม่โกงทรัพยากร): รอบคิด 3.0 วินาที โจมตีแนวตรง',
  },
  {
    id: 'commander',
    en: 'COMMANDER',
    th: 'ผู้บัญชาการ',
    descEn: 'Standard 1935 doctrine (zero cheats): scouting, base defense, counters & 3 upgrades',
    descTh: 'หลักนิยมมาตรฐาน 1935 (ไม่โกง): ลาดตระเวน ป้องกันฐาน โต้กลับ และวิจัย 3 ขั้น',
  },
  {
    id: 'marshal',
    en: 'MARSHAL',
    th: 'จอมพล',
    descEn: 'Relentless zero-cheat AI: 0.9s cadence, focus-fire, flanking, retreats, full upgrades & abilities',
    descTh: 'AI ระดับจอมพล (ไม่โกง): รอบคิด 0.9 วินาที โฟกัสเป้า ตีโอบ ถอยซ่อม วิจัยครบ และใช้สกิล',
  },
];

const HEALTH_BAR_OPTIONS: { id: HealthBarMode; en: string; th: string }[] = [
  { id: 'always', en: 'ALWAYS', th: 'แสดงตลอด' },
  { id: 'damaged', en: 'DAMAGED', th: 'เฉพาะบาดเจ็บ' },
  { id: 'selected', en: 'SELECTED', th: 'เฉพาะที่เลือก' },
];

const HOTKEYS: { key: string; en: string; th: string }[] = [
  { key: 'WASD / ARROWS', en: 'Pan Tactical Camera (+ Middle-Drag)', th: 'เลื่อนกล้องในสนามรบ (+ ลากปุ่มกลาง)' },
  { key: 'SCROLL / PINCH', en: 'Zoom Map / Battlefield', th: 'ซูมเข้า-ออก' },
  { key: 'RMB', en: 'Move in Formation (or Attack Enemy)', th: 'เคลื่อนที่ตามขบวน (หรือโจมตีศัตรู)' },
  { key: 'Q / SHIFT+RMB', en: 'Attack-Move Formation', th: 'เคลื่อนที่พร้อมโจมตี (Attack-Move)' },
  { key: 'P / F', en: 'Patrol Route / Guard Ally or Zone', th: 'ลาดตระเวน (P) / คุ้มกันหน่วยหรือพื้นที่ (F)' },
  { key: 'V', en: 'Cycle Formation (Line / Wedge / Col / Box)', th: 'เปลี่ยนรูปขบวน (แนว / ลิ่ม / แถวตอน / สี่เหลี่ยม)' },
  { key: 'G / R / X', en: 'Hold Position / Retreat to HQ / Stop', th: 'ตรึงตำแหน่ง (G) / ถอยฐาน (R) / หยุด (X)' },
  { key: 'H', en: 'Focus Field Command HQ', th: 'กลับไปที่กองบัญชาการ HQ' },
  { key: 'CTRL + 1..9', en: 'Assign Control Groups 1–9', th: 'บันทึกกลุ่มควบคุมที่ 1–9' },
  { key: '1..9 (2x)', en: 'Select Group (Double-Tap Focus)', th: 'เลือกกลุ่ม (กดซ้ำเพื่อเลื่อนกล้อง)' },
  { key: '- / +', en: 'Tactical Speed (0.5x / 1x / 1.5x / 2x)', th: 'ปรับความเร็วการรบ (0.5x–2x)' },
  { key: 'F5 / F9', en: 'Quick-Save / Quick-Load Tactical Battle', th: 'บันทึกด่วน (F5) / โหลดด่วน (F9)' },
  { key: 'SPACE / ESC', en: 'Pause Toggle / Cancel or Pause Menu', th: 'หยุดชั่วคราว / ยกเลิกหรือเปิดเมนูหยุดเกม' },
];

export const SettingsDrawer: React.FC = () => {
  const {
    settingsOpen,
    setSettingsOpen,
    lang,
    quality,
    setQuality,
    aiDifficulty,
    setAiDifficulty,
    volumes,
    setAudioVolumes,
    muted,
    setMuted,
    panSpeed,
    setPanSpeed,
    healthBarMode,
    setHealthBarMode,
    colorblindPalette,
    setColorblindPalette,
  } = useGameStore();

  if (!settingsOpen) return null;

  const activeQualityMeta = QUALITY_OPTIONS.find((q) => q.id === quality) ?? QUALITY_OPTIONS[1];
  const activeDiffMeta = DIFFICULTY_OPTIONS.find((d) => d.id === aiDifficulty) ?? DIFFICULTY_OPTIONS[1];

  return (
    <div
      className="fixed inset-0 z-50 bg-[#111111]/60 flex items-center justify-center p-3 md:p-6"
      onClick={() => setSettingsOpen(false)}
    >
      <div
        className="w-full max-w-2xl max-h-[90dvh] overflow-y-auto bg-[#FAFAF7] border-2 border-[#111111] text-[#111111]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="bg-[#111111] text-[#FAFAF7] px-5 py-3 flex items-center justify-between border-b-2 border-[#111111]">
          <div className="flex items-center gap-2.5">
            <Sliders className="w-4 h-4 text-[#D92B2B]" />
            <span className="font-display text-sm font-black uppercase tracking-[0.14em]">
              {lang === 'th' ? 'ตั้งค่าระบบและคีย์ลัด // 1935' : 'SYSTEM SETTINGS & CONTROLS // 1935'}
            </span>
          </div>
          <button
            onClick={() => {
              audioService.playClick();
              setSettingsOpen(false);
            }}
            className="p-1 hover:bg-[#D92B2B] transition-colors cursor-pointer"
            aria-label="Close Settings"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-6">
          {/* 1. Adaptive Graphics Quality */}
          <section>
            <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.14em] text-[#525252] mb-2">
              <Monitor className="w-3.5 h-3.5 text-[#111111]" />
              <span>{lang === 'th' ? '01 // คุณภาพกราฟิกและเอฟเฟกต์' : '01 // ADAPTIVE GRAPHICS QUALITY'}</span>
            </div>
            <div className="grid grid-cols-3 border-2 border-[#111111] divide-x-2 divide-[#111111]">
              {QUALITY_OPTIONS.map((opt) => {
                const active = quality === opt.id;
                return (
                  <button
                    key={opt.id}
                    onClick={() => {
                      audioService.playClick();
                      setQuality(opt.id);
                    }}
                    className={`py-2.5 font-mono-num text-xs font-black uppercase tracking-wider cursor-pointer transition-colors ${
                      active ? 'bg-[#D92B2B] text-[#FAFAF7]' : 'bg-[#F4F2EC] hover:bg-[#E8E4DA]'
                    }`}
                  >
                    {lang === 'th' ? opt.th : opt.en}
                  </button>
                );
              })}
            </div>
            <p className="mt-2 text-xs text-[#525252] border-l-2 border-[#111111] pl-2.5">
              {lang === 'th' ? activeQualityMeta.descTh : activeQualityMeta.descEn}
            </p>
          </section>

          {/* 2. AI Difficulty */}
          <section className="border-t border-[#111111]/20 pt-5">
            <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.14em] text-[#525252] mb-2">
              <Swords className="w-3.5 h-3.5 text-[#111111]" />
              <span>{lang === 'th' ? '02 // ระดับความยาก AI (ไม่โกงทรัพยากร)' : '02 // AI DIFFICULTY (ZERO-CHEAT)'}</span>
            </div>
            <div className="grid grid-cols-3 border-2 border-[#111111] divide-x-2 divide-[#111111]">
              {DIFFICULTY_OPTIONS.map((opt) => {
                const active = aiDifficulty === opt.id;
                return (
                  <button
                    key={opt.id}
                    onClick={() => {
                      audioService.playClick();
                      setAiDifficulty(opt.id);
                    }}
                    className={`py-2.5 font-mono-num text-xs font-black uppercase tracking-wider cursor-pointer transition-colors ${
                      active ? 'bg-[#1B3B6F] text-[#FAFAF7]' : 'bg-[#F4F2EC] hover:bg-[#E8E4DA]'
                    }`}
                  >
                    {lang === 'th' ? opt.th : opt.en}
                  </button>
                );
              })}
            </div>
            <p className="mt-2 text-xs text-[#525252] border-l-2 border-[#111111] pl-2.5">
              {lang === 'th' ? activeDiffMeta.descTh : activeDiffMeta.descEn}
            </p>
          </section>

          {/* 3. Audio Mixer */}
          <section className="border-t border-[#111111]/20 pt-5">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.14em] text-[#525252]">
                {muted ? <VolumeX className="w-3.5 h-3.5 text-[#D92B2B]" /> : <Volume2 className="w-3.5 h-3.5 text-[#111111]" />}
                <span>{lang === 'th' ? '03 // ระบบเสียงและดนตรีประกอบ' : '03 // AUDIO MIXER (1935 SOUNDSCAPE)'}</span>
              </div>
              <button
                onClick={() => setMuted(!muted)}
                className={`px-3 py-1 border border-[#111111] font-mono-num text-[10px] font-bold uppercase cursor-pointer ${
                  muted ? 'bg-[#D92B2B] text-[#FAFAF7]' : 'bg-[#F4F2EC] hover:bg-[#111111] hover:text-[#FAFAF7]'
                }`}
              >
                {muted ? (lang === 'th' ? 'ปิดเสียงอยู่' : 'MUTED') : (lang === 'th' ? 'เปิดเสียง' : 'AUDIO ON')}
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {(
                [
                  { key: 'master', en: 'MASTER', th: 'ระดับเสียงรวม' },
                  { key: 'music', en: 'MUSIC', th: 'ดนตรีประกอบ' },
                  { key: 'sfx', en: 'WEAPON SFX', th: 'เสียงเอฟเฟกต์' },
                ] as const
              ).map((ch) => {
                const pct = Math.round(volumes[ch.key] * 100);
                return (
                  <div key={ch.key} className="border border-[#111111] bg-[#F4F2EC] p-3">
                    <div className="flex justify-between items-center mb-1.5 font-mono-num text-[11px] font-bold">
                      <span>{lang === 'th' ? ch.th : ch.en}</span>
                      <span className="text-[#1B3B6F]">{pct}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={pct}
                      onChange={(e) => {
                        const val = Number(e.target.value) / 100;
                        setAudioVolumes({ [ch.key]: val });
                      }}
                      className="w-full accent-[#111111] cursor-pointer"
                      aria-label={ch.en}
                    />
                  </div>
                );
              })}
            </div>
          </section>

          {/* 4. Accessibility & Tactical Display */}
          <section className="border-t border-[#111111]/20 pt-5 space-y-3">
            <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.14em] text-[#525252]">
              <Eye className="w-3.5 h-3.5 text-[#111111]" />
              <span>{lang === 'th' ? '04 // การเข้าถึงและการแสดงผลสนามรบ' : '04 // ACCESSIBILITY & TACTICAL DISPLAY'}</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {/* Camera Pan Speed */}
              <div className="border border-[#111111] bg-[#F4F2EC] p-3">
                <div className="flex justify-between items-center mb-1.5 font-mono-num text-[11px] font-bold">
                  <span>{lang === 'th' ? 'ความเร็วเลื่อนกล้อง' : 'CAMERA PAN SPEED'}</span>
                  <span className="text-[#1B3B6F]">{panSpeed.toFixed(1)}×</span>
                </div>
                <input
                  type="range"
                  min={5}
                  max={20}
                  value={Math.round(panSpeed * 10)}
                  onChange={(e) => setPanSpeed(Number(e.target.value) / 10)}
                  className="w-full accent-[#111111] cursor-pointer"
                  aria-label="Camera Pan Speed"
                />
              </div>

              {/* Colorblind High-Contrast Team Palette */}
              <div className="border border-[#111111] bg-[#F4F2EC] p-3 flex items-center justify-between gap-2">
                <div>
                  <div className="font-mono-num text-[11px] font-bold uppercase">
                    {lang === 'th' ? 'โหมดตาบอดสี (คอนทราสต์สูง)' : 'COLORBLIND PALETTE'}
                  </div>
                  <div className="text-[10px] text-[#525252]">
                    {lang === 'th' ? 'ฟ้าเทอร์ควอยซ์ vs ส้มสว่าง' : 'Teal Blue (#0EA5E9) vs Orange (#F97316)'}
                  </div>
                </div>
                <button
                  onClick={() => {
                    audioService.playClick();
                    setColorblindPalette(!colorblindPalette);
                  }}
                  aria-pressed={colorblindPalette}
                  className={`px-3 py-1.5 border-2 border-[#111111] font-mono-num text-[10px] font-black uppercase cursor-pointer shrink-0 ${
                    colorblindPalette ? 'bg-[#0EA5E9] text-[#FAFAF7]' : 'bg-[#FAFAF7] hover:bg-[#111111] hover:text-white'
                  }`}
                >
                  {colorblindPalette ? (lang === 'th' ? 'เปิด' : 'ON') : (lang === 'th' ? 'ปิด' : 'OFF')}
                </button>
              </div>
            </div>

            {/* Health Bar Visibility */}
            <div>
              <div className="font-mono-num text-[10px] font-bold uppercase text-[#525252] mb-1.5">
                {lang === 'th' ? 'การแสดงแถบพลังชีวิต (HP BARS)' : 'UNIT & BUILDING HEALTH BARS'}
              </div>
              <div className="grid grid-cols-3 border-2 border-[#111111] divide-x-2 divide-[#111111]">
                {HEALTH_BAR_OPTIONS.map((opt) => {
                  const active = healthBarMode === opt.id;
                  return (
                    <button
                      key={opt.id}
                      onClick={() => {
                        audioService.playClick();
                        setHealthBarMode(opt.id);
                      }}
                      className={`py-2 font-mono-num text-[11px] font-black uppercase cursor-pointer transition-colors ${
                        active ? 'bg-[#111111] text-[#FAFAF7]' : 'bg-[#F4F2EC] hover:bg-[#E8E4DA]'
                      }`}
                    >
                      {lang === 'th' ? opt.th : opt.en}
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          {/* 5. Modern RTS Hybrid Hotkeys */}
          <section className="border-t border-[#111111]/20 pt-5">
            <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.14em] text-[#525252] mb-2.5">
              <Keyboard className="w-3.5 h-3.5 text-[#111111]" />
              <span>{lang === 'th' ? '05 // คีย์ลัดการบัญชาการ (Modern RTS Hybrid)' : '05 // COMMAND HOTKEY REFERENCE (MODERN RTS HYBRID)'}</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 border border-[#111111] divide-y sm:divide-y-0 bg-[#F4F2EC]">
              {HOTKEYS.map((hk) => (
                <div
                  key={hk.key}
                  className="flex items-center justify-between gap-2 px-3 py-2 border-b border-r border-[#111111]/20 text-[11px]"
                >
                  <span className="font-mono-num font-black bg-[#111111] text-[#FAFAF7] px-1.5 py-0.5 text-[10px] shrink-0">
                    {hk.key}
                  </span>
                  <span className="text-right text-[#333333] font-medium">{lang === 'th' ? hk.th : hk.en}</span>
                </div>
              ))}
            </div>
          </section>

          {/* 6. Version & Release Changelog */}
          <section className="border-t border-[#111111]/20 pt-4 flex items-center justify-between gap-2">
            <span className="font-mono-num text-[10px] font-bold uppercase text-[#525252]">
              {lang === 'th' ? '06 // เวอร์ชันและบันทึกการเปลี่ยนแปลง' : '06 // RELEASE BUILD & CHANGELOG'}
            </span>
            <VersionBadgeButton variant="dark" showDate />
          </section>
        </div>
      </div>
    </div>
  );
};
