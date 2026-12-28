import React from 'react';
import { Award, ShieldAlert, CheckCircle2, RotateCcw } from 'lucide-react';
import { FACTIONS } from '../data/factions';
import { Language, tText } from '../data/i18n';
import { TacticalState, UNIT_BLUEPRINTS } from '../engine/tactical/tacticalTypes';
import { computeAverageVeterancy, summarizeSurvivingForce } from '../engine/tactical/tacticalEngine';
import { TACTICAL_I18N } from '../data/tacticalI18n';

interface Props {
  state: TacticalState;
  lang: Language;
  forcedRetreat?: boolean;
  onContinue: () => void;
  onRematch?: () => void;
}

export const AfterActionModal: React.FC<Props> = ({
  state,
  lang,
  forcedRetreat = false,
  onContinue,
  onRematch,
}) => {
  const playerWon = !forcedRetreat && state.winner === 'player';
  const playerDef = FACTIONS[state.config.playerFaction];
  const enemyDef = FACTIONS[state.config.enemyFaction];
  const surviving = summarizeSurvivingForce(state, 'player');
  const playerVetAvg = computeAverageVeterancy(state, 'player');
  const m = state.metrics;

  const mins = Math.floor(state.elapsedSec / 60);
  const secs = Math.floor(state.elapsedSec % 60);
  const durationStr = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;

  return (
    <div className="fixed inset-0 z-40 bg-[#111111]/75 flex items-center justify-center p-3 md:p-6">
      <div className="w-full max-w-2xl max-h-[90dvh] overflow-y-auto bg-[#FAFAF7] border-2 border-[#111111] text-[#111111]">
        {/* Banner Header */}
        <div
          className={`px-6 py-4 border-b-2 border-[#111111] flex items-center justify-between ${
            playerWon ? 'bg-[#1B3B6F] text-[#FAFAF7]' : 'bg-[#D92B2B] text-[#FAFAF7]'
          }`}
        >
          <div>
            <div className="font-mono-num text-[10px] font-bold tracking-[0.2em] opacity-90">
              {lang === 'th' ? 'รายงานสรุปหลังการรบ // 1935' : 'AFTER-ACTION REPORT // 1935'}
            </div>
            <h2 className="font-display text-2xl md:text-3xl font-black uppercase tracking-tight mt-0.5 flex items-center gap-2">
              {playerWon ? <CheckCircle2 className="w-6 h-6" /> : <ShieldAlert className="w-6 h-6" />}
              <span>
                {forcedRetreat
                  ? lang === 'th'
                    ? 'ถอนกำลังจากสมรภูมิ'
                    : 'TACTICAL RETREAT'
                  : playerWon
                    ? lang === 'th'
                      ? 'ชัยชนะเด็ดขาด'
                      : 'DECISIVE VICTORY'
                    : lang === 'th'
                      ? 'พ่ายแพ้ในสมรภูมิ'
                      : 'SECTOR DEFEAT'}
              </span>
            </h2>
          </div>
          <div className="text-right font-mono-num">
            <div className="text-xs font-black">
              {playerDef.id} VS {enemyDef.id}
            </div>
            <div className="text-[11px] opacity-90">TIME {durationStr}</div>
          </div>
        </div>

        <div className="p-5 space-y-4">
          {/* Sector & VP Score Row */}
          <div className="grid grid-cols-3 border-2 border-[#111111] divide-x-2 divide-[#111111] bg-[#F4F2EC]">
            <div className="p-3">
              <div className="text-[10px] font-bold uppercase tracking-wider text-[#525252]">
                {lang === 'th' ? 'สมรภูมิ' : 'SECTOR'}
              </div>
              <div className="font-display text-sm font-black uppercase truncate mt-0.5">
                {lang === 'th' ? state.config.provinceNameTh : state.config.provinceNameEn}
              </div>
            </div>
            <div className="p-3">
              <div className="text-[10px] font-bold uppercase tracking-wider text-[#525252]">
                {lang === 'th' ? 'คะแนนชัยชนะ (VP)' : 'VP TICKETS'}
              </div>
              <div className="font-mono-num text-sm font-black mt-0.5">
                <span className="text-[#1B3B6F]">{Math.ceil(state.playerTickets)}</span>
                <span className="mx-1.5 text-[#525252]">/</span>
                <span className="text-[#D92B2B]">{Math.ceil(state.enemyTickets)}</span>
              </div>
            </div>
            <div className="p-3">
              <div className="text-[10px] font-bold uppercase tracking-wider text-[#525252]">
                {lang === 'th' ? 'ความเสียหายรวม' : 'DAMAGE DEALT'}
              </div>
              <div className="font-mono-num text-sm font-black mt-0.5">
                {Math.round(m.damageDealt).toLocaleString()}
              </div>
            </div>
          </div>

          {/* Casualties & Buildings Razed */}
          <div className="grid grid-cols-2 gap-3">
            <div className="border border-[#111111] p-3 bg-[#FAFAF7]">
              <div className="font-mono-num text-[10px] font-black uppercase tracking-wider text-[#1B3B6F] mb-2">
                {tText(playerDef.shortName, lang)} ({playerDef.id})
              </div>
              <div className="space-y-1 text-xs font-mono-num">
                <div className="flex justify-between">
                  <span className="text-[#525252]">{lang === 'th' ? 'หน่วยที่สูญเสีย' : 'Units Lost'}</span>
                  <span className="font-bold">{m.playerUnitsLost}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#525252]">{lang === 'th' ? 'สิ่งปลูกสร้างที่เสีย' : 'Structures Lost'}</span>
                  <span className="font-bold">{m.playerBuildingsLost}</span>
                </div>
                <div className="flex justify-between border-t border-[#111111]/15 pt-1 mt-1">
                  <span className="text-[#525252]">{lang === 'th' ? 'กำลังที่รอด' : 'Surviving'}</span>
                  <span className="font-bold">
                    INF:{surviving.infantry} ARM:{surviving.armor} ART:{surviving.artillery} AIR:{surviving.airSupport}
                  </span>
                </div>
                {playerVetAvg > 0 && (
                  <div className="flex justify-between text-[#B45309]">
                    <span>{TACTICAL_I18N[lang]['tactical.vetCarryover']}</span>
                    <span className="font-black">★ {playerVetAvg.toFixed(1)}</span>
                  </div>
                )}
              </div>
            </div>

            <div className="border border-[#111111] p-3 bg-[#FAFAF7]">
              <div className="font-mono-num text-[10px] font-black uppercase tracking-wider text-[#D92B2B] mb-2">
                {tText(enemyDef.shortName, lang)} ({enemyDef.id})
              </div>
              <div className="space-y-1 text-xs font-mono-num">
                <div className="flex justify-between">
                  <span className="text-[#525252]">{lang === 'th' ? 'หน่วยข้าศึกถูกทำลาย' : 'Enemy Units Destroyed'}</span>
                  <span className="font-bold text-[#1B3B6F]">{m.enemyUnitsLost}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#525252]">{lang === 'th' ? 'ฐานข้าศึกถูกทำลาย' : 'Enemy Buildings Razed'}</span>
                  <span className="font-bold text-[#1B3B6F]">{m.enemyBuildingsLost}</span>
                </div>
              </div>
            </div>
          </div>

          {/* MVP Veteran Unit */}
          <div className="border-2 border-[#111111] bg-[#F4F2EC] p-3.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-[#111111] text-[#F59E0B] flex items-center justify-center shrink-0">
                <Award className="w-5 h-5" />
              </div>
              <div>
                <div className="font-mono-num text-[10px] font-bold uppercase tracking-wider text-[#525252]">
                  {lang === 'th' ? 'หน่วยรบดีเด่นประจำสมรภูมิ (MVP)' : 'BATTLEFIELD MVP VETERAN'}
                </div>
                {m.mvpUnit ? (
                  <div className="font-display text-sm font-black uppercase">
                    {tText(UNIT_BLUEPRINTS[m.mvpUnit.kind].name, lang)}{' '}
                    {m.mvpUnit.vetRank > 0 ? `// ${'★'.repeat(m.mvpUnit.vetRank)}` : ''}
                  </div>
                ) : (
                  <div className="font-mono-num text-xs text-[#525252]">
                    {lang === 'th' ? 'ไม่มีการบันทึกการสังหารในศึกนี้' : 'No confirmed kills recorded'}
                  </div>
                )}
              </div>
            </div>
            {m.mvpUnit && (
              <div className="font-mono-num text-right shrink-0">
                <div className="text-lg font-black leading-none text-[#D92B2B]">{m.mvpUnit.kills}</div>
                <div className="text-[9px] font-bold uppercase text-[#525252]">
                  {lang === 'th' ? 'สังหาร' : 'KILLS'}
                </div>
              </div>
            )}
          </div>

          {/* Actions */}
          <div className="flex flex-wrap gap-2 pt-1">
            <button
              onClick={onContinue}
              className="flex-1 py-3 px-5 bg-[#111111] hover:bg-[#D92B2B] text-[#FAFAF7] font-display text-xs font-black uppercase tracking-widest cursor-pointer transition-colors"
            >
              {state.config.mode === 'campaign'
                ? lang === 'th'
                  ? 'กลับสู่แผนที่ยุทธศาสตร์โลก'
                  : 'RETURN TO STRATEGIC THEATER'
                : lang === 'th'
                  ? 'กลับสู่หน้าหลัก'
                  : 'RETURN TO COMMAND MENU'}
            </button>
            {state.config.mode === 'skirmish' && onRematch && (
              <button
                onClick={onRematch}
                className="py-3 px-4 border-2 border-[#111111] bg-[#FAFAF7] hover:bg-[#E8E4DA] font-mono-num text-xs font-black uppercase flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{lang === 'th' ? 'สู้ใหม่' : 'REMATCH'}</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
