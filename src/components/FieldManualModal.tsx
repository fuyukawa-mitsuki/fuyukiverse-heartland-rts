import React from 'react';
import { X, Shield, Crosshair, Globe2, BookOpen, Keyboard } from 'lucide-react';
import { useGameStore } from '../store/gameStore';
import { PROVINCE_COUNT, TOTAL_NATIONS } from '../data/worldStats';
import { VersionBadgeButton } from './ChangelogModal';

/**
 * Offline-safe Swiss Editorial Field Manual & Lore Briefing modal.
 * Accessible from the Android APK Command Hub and Web screens without any external network calls.
 */
export const FieldManualModal: React.FC = () => {
  const { fieldManualOpen, setFieldManualOpen, lang } = useGameStore();
  if (!fieldManualOpen) return null;

  const isTh = lang === 'th';

  return (
    <div
      className="fixed inset-0 z-50 bg-[#111111]/75 flex items-center justify-center p-3 sm:p-6 safe-pad"
      role="dialog"
      aria-modal="true"
      aria-label={isTh ? 'คู่มือสนามรบฟุยุกิเวิร์ส 1935' : 'FuyukiVerse 1935 Field Manual'}
    >
      <div className="w-full max-w-3xl max-h-[90dvh] border-2 border-[#111111] bg-[#FAFAF7] text-[#111111] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="shrink-0 px-4 sm:px-6 py-3 bg-[#111111] text-[#FAFAF7] border-b-2 border-[#111111] flex items-center justify-between">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src="./brand/fv-symbol.svg"
              alt="FuyukiVerse"
              className="w-6 h-6 object-contain invert shrink-0"
            />
            <div className="min-w-0">
              <div className="flex items-center gap-2 font-mono-num text-[10px] tracking-[0.18em] text-[#D92B2B] font-bold uppercase">
                <span>FUYUKIVERSE // FIELD MANUAL</span>
                <VersionBadgeButton variant="inline" showDate className="text-[#FAFAF7]" />
              </div>
              <h2 className="font-display text-base sm:text-lg font-black uppercase truncate">
                {isTh ? 'คู่มือยุทธศาสตร์และประวัติศาสตร์ปี 1935' : '1935 FIELD MANUAL & LORE DOSSIER'}
              </h2>
            </div>
          </div>
          <button
            onClick={() => setFieldManualOpen(false)}
            className="p-1.5 border border-[#FAFAF7]/30 hover:bg-[#D92B2B] hover:border-[#D92B2B] cursor-pointer"
            aria-label="Close Field Manual"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6 text-xs sm:text-sm leading-relaxed">
          {/* Overview */}
          <section className="border-l-4 border-[#D92B2B] pl-4 bg-[#F4F2EC] p-3">
            <div className="flex items-center gap-2 font-mono-num text-[11px] font-bold uppercase tracking-wider text-[#D92B2B] mb-1">
              <BookOpen className="w-3.5 h-3.5" />
              <span>{isTh ? 'จักรวาล A003 ซีซัน 6 — รหัส RRR' : 'A003 SEASON 6 — CODENAME RRR'}</span>
            </div>
            <p className="text-[#222222]">
              {isTh
                ? `หลัง "สันติภาพแห่งคอนราด" ปี 1919 โลกแตกออกเป็น 5 กลุ่มมหาอำนาจและ ${TOTAL_NATIONS} ชาติบนแผนที่ ${PROVINCE_COUNT.toLocaleString()} จังหวัด ใครก็ตามที่ครอบครองยูเรเซียฮาร์ทแลนด์จะเป็นผู้กำหนดชะตากรรมของโลกในศตวรรษที่ 20`
                : `Following Conrad's Peace of 1919, the world fractured into 5 rival ideological blocs and ${TOTAL_NATIONS} playable nations across ${PROVINCE_COUNT.toLocaleString()} organic SVG provinces. Whoever commands the Eurasian Heartland commands the world.`}
            </p>
          </section>

          {/* Dual-Layer Rules */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="border-2 border-[#111111] bg-[#F4F2EC] p-4">
              <div className="flex items-center gap-2 font-display font-black uppercase text-sm mb-2">
                <Globe2 className="w-4 h-4 text-[#1B3B6F]" />
                <span>{isTh ? 'ชั้นที่ 1: แผนที่ยุทธศาสตร์โลก' : 'LAYER 1: GRAND STRATEGY'}</span>
              </div>
              <ul className="space-y-1.5 text-xs text-[#333333] list-disc pl-4">
                <li>
                  {isTh
                    ? 'เคลื่อนทัพหลายจังหวัดอัตโนมัติ (BFS) พร้อมเส้นทางลูกศรประและเชื่อมเกาะทุกแห่งด้วยเส้นทางเดินเรือ'
                    : 'Multi-hop BFS army marches with dashed route arrows and sea-lane island bridges.'}
                </li>
                <li>
                  {isTh
                    ? 'เส้นทางส่งกำลังบำรุงและการปิดล้อม: กองทัพที่ถูกตัดขาดจากเมืองหลวง/ศูนย์ส่งกำลังจะถูกลดพลังรบ -35%'
                    : 'Supply & Encirclement: armies cut off from capitals or supply hubs suffer -35% combat penalty.'}
                </li>
                <li>
                  {isTh
                    ? 'แยก/รวมกองทัพ เสริมกำลังกลางสนาม และวิจัยเทคโนโลยีเพื่อปลดล็อกรถถังกลาง ปืนใหญ่ เครื่องบิน และอาวุธปรมาณู'
                    : 'Split, merge, and reinforce armies; research Land/Air/Hard techs to unlock Medium Tanks, Artillery, Air, and Atomic Strike.'}
                </li>
              </ul>
            </div>

            <div className="border-2 border-[#111111] bg-[#F4F2EC] p-4">
              <div className="flex items-center gap-2 font-display font-black uppercase text-sm mb-2">
                <Crosshair className="w-4 h-4 text-[#D92B2B]" />
                <span>{isTh ? 'ชั้นที่ 2: สมรภูมิไอโซเมตริก' : 'LAYER 2: TACTICAL RTS'}</span>
              </div>
              <ul className="space-y-1.5 text-xs text-[#333333] list-disc pl-4">
                <li>
                  {isTh
                    ? 'ที่กำบัง (+30% ป้องกัน), การกดดัน (Suppression ชะลอ -45%), และการยิงขนาบข้างรถถัง (+40% FLANK!)'
                    : 'Cover (+30% mitigation), Suppression (-45% speed), and Tank Directional Flank Armor (+40% FLANK!).'}
                </li>
                <li>
                  {isTh
                    ? 'ยศทหารผ่านศึก 3 ระดับ (★–★★★) ที่ส่งต่อจากแคมเปญ และระบบถอนกำลัง (R) กลับไปฟื้นฟูที่ HQ'
                    : '3-Rank Veterancy (★–★★★) carried over between battles, plus Retreat to HQ (R) for rapid field healing.'}
                </li>
                <li>
                  {isTh
                    ? 'ข้ามแม่น้ำและสะพาน ควบคุมจุดชัยชนะ (VP) เพื่อลดตั๋วศัตรู หรือใช้หน่วยถอดรหัสและอาวุธปรมาณู'
                    : 'Cross fordable rivers & bridges, hold Victory Points to bleed enemy tickets, and deploy Cipher Recon or Atomic Strike.'}
                </li>
              </ul>
            </div>
          </div>

          {/* Controls Grid */}
          <section className="border-2 border-[#111111] bg-[#FAFAF7] p-4">
            <div className="flex items-center gap-2 font-display font-black uppercase text-sm mb-3">
              <Keyboard className="w-4 h-4 text-[#111111]" />
              <span>{isTh ? 'ปุ่มลัดและระบบสัมผัส (Modern RTS Hybrid)' : 'CONTROLS (MODERN RTS HYBRID & TOUCH)'}</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 font-mono-num text-[11px]">
              {[
                ['WASD / Arrows', isTh ? 'เลื่อนกล้อง' : 'Pan Camera'],
                ['LMB / Drag', isTh ? 'เลือก / ลากกรอบ' : 'Select / Box Select'],
                ['RMB', isTh ? 'เคลื่อนที่ / โจมตี' : 'Move / Attack'],
                ['Q / Shift+RMB', isTh ? 'บุกโจมตี (Attack-Move)' : 'Attack-Move'],
                ['X', isTh ? 'หยุด (Stop)' : 'Stop Units'],
                ['R', isTh ? 'ถอนกำลังกลับ HQ' : 'Retreat to HQ'],
                ['G', isTh ? 'ตรึงแนว (Hold)' : 'Hold Position'],
                ['Ctrl+1..4 / 1..4', isTh ? 'กลุ่มควบคุม' : 'Control Groups'],
                ['H / Space / Esc', isTh ? 'HQ / หยุดเวลา / ยกเลิก' : 'HQ / Pause / Cancel'],
              ].map(([k, v]) => (
                <div key={k} className="border border-[#111111] bg-[#F4F2EC] px-2.5 py-1.5 flex flex-col">
                  <span className="font-bold text-[#D92B2B]">{k}</span>
                  <span className="text-[#333333]">{v}</span>
                </div>
              ))}
            </div>
          </section>

          {/* Footer seal */}
          <div className="flex items-center justify-between pt-2 border-t border-[#111111]/30">
            <img
              src="./brand/fv-network-compact.svg"
              alt="FuyukiVerse Network"
              className="h-7 object-contain"
            />
            <div className="flex items-center gap-1.5 font-mono-num text-[10px] uppercase text-[#525252]">
              <Shield className="w-3.5 h-3.5" />
              <span>{isTh ? 'เล่นออฟไลน์ได้ 100%' : '100% OFFLINE READY'}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
