import React, { useState } from 'react';
import { Award, ShieldAlert, CheckCircle2, RotateCcw, ArrowRight, Flag, Scale } from 'lucide-react';
import { FACTIONS } from '../data/factions';
import { BilingualText, Language, tText } from '../data/i18n';
import { getMissionById } from '../data/annihilationCampaigns';
import { TacticalState, UNIT_BLUEPRINTS } from '../engine/tactical/tacticalTypes';
import { computeAverageVeterancy, summarizeSurvivingForce } from '../engine/tactical/tacticalEngine';
import {
  getCampaignEnding,
  loadCampaignProgress,
  recordMissionDecision,
} from '../services/campaignProgressService';
import { audioService } from '../services/audioService';
import { TACTICAL_I18N } from '../data/tacticalI18n';

export interface NextMissionPreview {
  id: string;
  code: string;
  title: BilingualText;
}

interface Props {
  state: TacticalState;
  lang: Language;
  forcedRetreat?: boolean;
  nextMission?: NextMissionPreview | null;
  onContinue: () => void;
  onRematch?: () => void;
  onNextMission?: () => void;
  onReturnHub?: () => void;
}

export const AfterActionModal: React.FC<Props> = ({
  state,
  lang,
  forcedRetreat = false,
  nextMission = null,
  onContinue,
  onRematch,
  onNextMission,
  onReturnHub,
}) => {
  const playerWon = !forcedRetreat && state.winner === 'player';
  const playerDef = FACTIONS[state.config.playerFaction];
  const enemyDef = FACTIONS[state.config.enemyFaction];
  const surviving = summarizeSurvivingForce(state, 'player');
  const playerVetAvg = computeAverageVeterancy(state, 'player');
  const m = state.metrics;
  const isMission = Boolean(state.config.missionId);
  const missionDef = state.config.missionId ? getMissionById(state.config.missionId) : undefined;
  const [selectedChoiceId, setSelectedChoiceId] = useState<string | null>(() => {
    if (!missionDef) return null;
    const prog = loadCampaignProgress();
    return prog.decisions?.[missionDef.id]?.choiceId ?? null;
  });
  const tTac = (key: string) => TACTICAL_I18N[lang][key] ?? TACTICAL_I18N.en[key] ?? key;

  const mins = Math.floor(state.elapsedSec / 60);
  const secs = Math.floor(state.elapsedSec % 60);
  const durationStr = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;

  const enemyBuildingsLeft = state.buildings.filter((b) => b.team === 'enemy' && b.hp > 0).length;
  const enemyUnitsLeft = state.units.filter((u) => u.team === 'enemy' && u.hp > 0 && !u.dead).length;
  const endingPreview =
    playerWon && missionDef ? getCampaignEnding(missionDef.campaignId) : null;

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
              {isMission
                ? `${(state.config.campaignId ?? 'CAMPAIGN').toUpperCase()} CAMPAIGN // AFTER-ACTION REPORT`
                : lang === 'th'
                  ? 'รายงานสรุปหลังการรบ // 1935'
                  : 'AFTER-ACTION REPORT // 1935'}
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
          {/* Newly Unlocked Next Mission Callout */}
          {playerWon && isMission && nextMission && (
            <div className="border-2 border-[#111111] bg-[#1B3B6F]/10 px-4 py-2.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <Flag className="w-4 h-4 text-[#1B3B6F] shrink-0" />
                <div className="min-w-0">
                  <div className="font-mono-num text-[10px] font-black uppercase tracking-wider text-[#1B3B6F]">
                    {tTac('annihilation.campaign.unlockedNext')}
                  </div>
                  <div className="font-display text-sm font-black uppercase truncate">
                    {nextMission.code} — {tText(nextMission.title, lang)}
                  </div>
                </div>
              </div>
              <span className="font-mono-num text-[10px] font-black px-2 py-0.5 bg-[#1B3B6F] text-[#FAFAF7] shrink-0">
                {tTac('annihilation.campaign.cleared')}
              </span>
            </div>
          )}

          {/* Sector & Objective Score Row */}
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
                {state.victoryMode === 'annihilation'
                  ? tTac('annihilation.victoryMode.annihilation')
                  : state.victoryMode === 'hold_the_line'
                    ? tTac('annihilation.victoryMode.hold_the_line')
                    : lang === 'th'
                      ? 'คะแนนชัยชนะ (VP)'
                      : 'VP TICKETS'}
              </div>
              {state.victoryMode === 'annihilation' ? (
                <div className="font-mono-num text-xs font-black mt-0.5 text-[#D92B2B]">
                  {enemyBuildingsLeft}B / {enemyUnitsLeft}U LEFT
                </div>
              ) : (
                <div className="font-mono-num text-sm font-black mt-0.5">
                  <span className="text-[#1B3B6F]">{Math.ceil(state.playerTickets)}</span>
                  <span className="mx-1.5 text-[#525252]">/</span>
                  <span className="text-[#D92B2B]">{Math.ceil(state.enemyTickets)}</span>
                </div>
              )}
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

          {/* 2-Choice Post-Mission Strategic Decision (Persisted into Campaign Consequences & Ending) */}
          {playerWon && missionDef && (
            <div
              data-testid="post-mission-consequence-choices"
              className="border-2 border-[#111111] bg-[#F4F2EC] p-3.5 space-y-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="font-mono-num text-[10px] font-black uppercase tracking-[0.14em] text-[#D92B2B] flex items-center gap-1.5">
                  <Scale className="w-3.5 h-3.5" />
                  <span>
                    {lang === 'th'
                      ? 'การตัดสินใจยุทธศาสตร์หลังชัยชนะ (ส่งผลต่อภารกิจถัดไปและฉากจบ)'
                      : 'POST-MISSION STRATEGIC CONSEQUENCE (AFFECTS FUTURE MISSIONS & ENDING)'}
                  </span>
                </div>
                {selectedChoiceId && (
                  <span className="font-mono-num text-[9px] font-black px-1.5 py-0.5 bg-[#15803D] text-[#FAFAF7]">
                    {lang === 'th' ? 'บันทึกแล้ว' : 'RECORDED'}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {missionDef.consequenceChoices.map((opt) => {
                  const active = selectedChoiceId === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      data-testid={`decision-choice-${opt.id}`}
                      onClick={() => {
                        recordMissionDecision(missionDef.id, opt.id);
                        setSelectedChoiceId(opt.id);
                        audioService.playRadioChirp();
                      }}
                      className={`p-3 border-2 border-[#111111] text-left cursor-pointer transition-colors flex flex-col justify-between gap-1.5 ${
                        active
                          ? opt.honorDelta >= 0
                            ? 'bg-[#1B3B6F] text-[#FAFAF7]'
                            : 'bg-[#D92B2B] text-[#FAFAF7]'
                          : 'bg-[#FAFAF7] text-[#111111] hover:bg-[#E8E4DA]'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-1.5 mb-1">
                          <span className="font-mono-num text-[9px] font-black uppercase px-1.5 py-0.5 border border-current">
                            {opt.code}
                          </span>
                          <span className="font-mono-num text-[9px] font-black opacity-85">
                            {opt.honorDelta > 0
                              ? lang === 'th'
                                ? 'เกียรติยศ +' + opt.honorDelta
                                : `HONOR +${opt.honorDelta}`
                              : lang === 'th'
                                ? 'กำปั้นเหล็ก ' + opt.honorDelta
                                : `IRON FIST ${opt.honorDelta}`}
                          </span>
                        </div>
                        <div className="font-display text-xs font-black uppercase leading-tight">
                          {tText(opt.title, lang)}
                        </div>
                        <p className="text-[11px] opacity-85 leading-snug mt-1">
                          {tText(opt.summary, lang)}
                        </p>
                      </div>
                      <div className="font-mono-num text-[10px] font-black uppercase border-t border-current/25 pt-1">
                        {tText(opt.consequenceTag, lang)}
                      </div>
                    </button>
                  );
                })}
              </div>

              {endingPreview && (
                <div className="border-l-4 border-[#111111] bg-[#FAFAF7] px-3 py-1.5 text-[11px]">
                  <span className="font-mono-num text-[9px] font-black uppercase text-[#525252] mr-2">
                    {endingPreview.isFinalized ? endingPreview.ending.code : `TRAJECTORY · ${endingPreview.ending.code}`}
                  </span>
                  <span className="font-display font-black uppercase">
                    {tText(endingPreview.ending.title, lang)}
                  </span>
                </div>
              )}
            </div>
          )}

          {/* Actions */}
          <div className="flex flex-wrap gap-2 pt-1">
            {playerWon && nextMission && onNextMission && (
              <button
                onClick={onNextMission}
                className="flex-1 min-w-[180px] py-3 px-5 bg-[#D92B2B] hover:bg-[#111111] text-[#FAFAF7] font-display text-xs font-black uppercase tracking-widest flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
              >
                <span>
                  {tTac('annihilation.campaign.nextMission')}: {nextMission.code}
                </span>
                <ArrowRight className="w-4 h-4" />
              </button>
            )}
            <button
              onClick={state.config.mode === 'skirmish' && onReturnHub ? onReturnHub : onContinue}
              className="flex-1 min-w-[180px] py-3 px-5 bg-[#111111] hover:bg-[#1B3B6F] text-[#FAFAF7] font-display text-xs font-black uppercase tracking-widest cursor-pointer transition-colors"
            >
              {state.config.mode === 'campaign'
                ? lang === 'th'
                  ? 'กลับสู่แผนที่ยุทธศาสตร์โลก'
                  : 'RETURN TO STRATEGIC THEATER'
                : tTac('annihilation.campaign.returnHub')}
            </button>
            {state.config.mode === 'skirmish' && onRematch && (
              <button
                onClick={onRematch}
                className="py-3 px-4 border-2 border-[#111111] bg-[#FAFAF7] hover:bg-[#E8E4DA] font-mono-num text-xs font-black uppercase flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>
                  {isMission ? tTac('annihilation.campaign.replayMission') : lang === 'th' ? 'สู้ใหม่' : 'REMATCH'}
                </span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
