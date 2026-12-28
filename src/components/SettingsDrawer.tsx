import React from 'react';
import { Volume2, VolumeX, X, Sliders, Keyboard, Monitor, Swords } from 'lucide-react';
import { AiDifficulty, GraphicsQuality, useGameStore } from '../store/gameStore';
import { audioService } from '../services/audioService';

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
    descEn: 'Relaxed pacing: smaller enemy garrisons, direct frontal pushes',
    descTh: 'จังหวะผ่อนคลาย: กองกำลังศัตรูขนาดเล็ก โจมตีแนวตรง',
  },
  {
    id: 'commander',
    en: 'COMMANDER',
    th: 'ผู้บัญชาการ',
    descEn: 'Standard 1935 doctrine: combined-arms counters & flanking armor',
    descTh: 'หลักนิยมมาตรฐาน 1935: ผสมเหล่าทัพและตีโอบปีกด้วยยานเกราะ',
  },
  {
    id: 'marshal',
    en: 'MARSHAL',
    th: 'จอมพล',
    descEn: 'Relentless AI: full artillery/air support, flanking & tactical retreats',
    descTh: 'AI เข้มข้น: ปืนใหญ่และกองบินเต็มรูปแบบ ตีโอบและถอนกำลังซ่อมบำรุง',
  },
];

const HOTKEYS: { key: string; en: string; th: string }[] = [
  { key: 'WASD / ARROWS', en: 'Pan Tactical Camera (+ Middle-Drag)', th: 'เลื่อนกล้องในสนามรบ (+ ลากปุ่มกลาง)' },
  { key: 'SCROLL / PINCH', en: 'Zoom Map / Battlefield', th: 'ซูมเข้า-ออก' },
  { key: 'RMB', en: 'Move / Disengage (or Attack Enemy)', th: 'เคลื่อนที่/ถอนตัว (หรือโจมตีเมื่อคลิกศัตรู)' },
  { key: 'Q / SHIFT+RMB', en: 'Attack-Move Formation', th: 'เคลื่อนที่พร้อมโจมตี (Attack-Move)' },
  { key: 'X', en: 'Stop Selected Units', th: 'สั่งหยุดหน่วยที่เลือก' },
  { key: 'R', en: 'Retreat to HQ (+Speed, Auto-Heal)', th: 'ถอยกลับฐาน HQ (+ความเร็ว, ฟื้นฟูพลัง)' },
  { key: 'G', en: 'Hold Position (Fire Without Chasing)', th: 'ตรึงตำแหน่ง (ยิงในระยะโดยไม่ไล่ตาม)' },
  { key: 'H', en: 'Focus Field Command HQ', th: 'กลับไปที่กองบัญชาการ HQ' },
  { key: 'CTRL + 1..4', en: 'Assign Control Group', th: 'บันทึกกลุ่มควบคุมที่ 1–4' },
  { key: '1..4 (2x)', en: 'Select Group (Double-Tap Focus)', th: 'เลือกกลุ่ม (กดซ้ำเพื่อเลื่อนกล้อง)' },
  { key: 'SPACE / ESC', en: 'Pause / Cancel or Deselect', th: 'หยุดชั่วคราว / ยกเลิกคำสั่ง' },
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
              <span>{lang === 'th' ? '02 // ระดับความยาก AI' : '02 // AI DIFFICULTY'}</span>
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

          {/* 4. Modern RTS Hybrid Hotkeys */}
          <section className="border-t border-[#111111]/20 pt-5">
            <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.14em] text-[#525252] mb-2.5">
              <Keyboard className="w-3.5 h-3.5 text-[#111111]" />
              <span>{lang === 'th' ? '04 // คีย์ลัดการบัญชาการ (Modern RTS Hybrid)' : '04 // COMMAND HOTKEY REFERENCE (MODERN RTS HYBRID)'}</span>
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
        </div>
      </div>
    </div>
  );
};
