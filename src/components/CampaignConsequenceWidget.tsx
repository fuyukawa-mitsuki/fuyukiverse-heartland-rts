import React, { useState } from 'react';
import { ChevronDown, ChevronUp, Radio, Scale, ShieldCheck, Volume2 } from 'lucide-react';
import type { Language } from '../data/i18n';
import { tText } from '../data/i18n';
import type { AnnihilationCampaignId } from '../engine/tactical/tacticalTypes';
import {
  BattleCommTrigger,
  CampaignCharacter,
  getCharactersForCampaign,
} from '../data/campaignCharacters';
import {
  CampaignProgressState,
  computeCampaignConsequenceMods,
  getCampaignDecisions,
  getCampaignEnding,
  loadCampaignProgress,
} from '../services/campaignProgressService';
import { audioService } from '../services/audioService';

export const CharacterInsigniaSvg: React.FC<{
  insignia: CampaignCharacter['insignia'];
  accentColor: string;
  size?: number;
}> = ({ insignia, accentColor, size = 28 }) => {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      className="shrink-0 border border-[#111111] bg-[#111111]"
      aria-hidden="true"
    >
      <rect x="0" y="0" width="32" height="32" fill="#111111" />
      <rect x="2" y="2" width="28" height="28" fill="none" stroke={accentColor} strokeWidth="1.5" />
      {insignia === 'crown' && (
        <path d="M6 22L8 11L13 16L16 9L19 16L24 11L26 22H6Z" fill={accentColor} />
      )}
      {insignia === 'atom' && (
        <g stroke={accentColor} strokeWidth="1.6" fill="none">
          <ellipse cx="16" cy="16" rx="10" ry="4.5" transform="rotate(35 16 16)" />
          <ellipse cx="16" cy="16" rx="10" ry="4.5" transform="rotate(-35 16 16)" />
          <circle cx="16" cy="16" r="2.6" fill="#FAFAF7" stroke="none" />
        </g>
      )}
      {insignia === 'anchor' && (
        <g stroke={accentColor} strokeWidth="2" fill="none" strokeLinecap="square">
          <circle cx="16" cy="9" r="2.5" />
          <line x1="16" y1="11.5" x2="16" y2="23" />
          <line x1="11" y1="15" x2="21" y2="15" />
          <path d="M9 19C10 23 13 24.5 16 24.5C19 24.5 22 23 23 19" />
        </g>
      )}
      {insignia === 'star' && (
        <polygon
          points="16,6 18.8,12.6 26,13.2 20.5,17.8 22.2,24.8 16,21 9.8,24.8 11.5,17.8 6,13.2 13.2,12.6"
          fill={accentColor}
        />
      )}
      {insignia === 'gear' && (
        <g fill={accentColor}>
          <circle cx="16" cy="16" r="6.5" />
          <rect x="14.2" y="6" width="3.6" height="20" />
          <rect x="6" y="14.2" width="20" height="3.6" />
          <circle cx="16" cy="16" r="3" fill="#111111" />
        </g>
      )}
      {insignia === 'waves' && (
        <g stroke={accentColor} strokeWidth="2" fill="none">
          <path d="M6 12C9 9.5 13 9.5 16 12C19 14.5 23 14.5 26 12" />
          <path d="M6 17C9 14.5 13 14.5 16 17C19 19.5 23 19.5 26 17" />
          <path d="M6 22C9 19.5 13 19.5 16 22C19 24.5 23 24.5 26 22" />
        </g>
      )}
      {insignia === 'sun' && (
        <g>
          <circle cx="16" cy="16" r="5.5" fill={accentColor} />
          <g stroke="#FAFAF7" strokeWidth="1.5">
            <line x1="16" y1="5" x2="16" y2="8.5" />
            <line x1="16" y1="23.5" x2="16" y2="27" />
            <line x1="5" y1="16" x2="8.5" y2="16" />
            <line x1="23.5" y1="16" x2="27" y2="16" />
          </g>
        </g>
      )}
      {insignia === 'cross' && (
        <path d="M13 6H19V13H26V19H19V26H13V19H6V13H13V6Z" fill={accentColor} />
      )}
      {insignia === 'wings' && (
        <g fill={accentColor}>
          <polygon points="5,13 15,15 15,19 8,18" />
          <polygon points="27,13 17,15 17,19 24,18" />
          <rect x="14.5" y="9" width="3" height="14" fill="#FAFAF7" />
        </g>
      )}
    </svg>
  );
};

interface Props {
  campaignId: AnnihilationCampaignId;
  lang: Language;
  /** Current mission order (1..5) so cumulative consequences apply up to this mission */
  missionOrder?: number;
  progress?: CampaignProgressState;
  /** Live radio transmission inside tactical battle */
  liveComm?: { character: CampaignCharacter; trigger: BattleCommTrigger; timestamp: number } | null;
  /** Optional briefing soundtrack replay button */
  onReplayBriefingAudio?: () => void;
  variant?: 'hub' | 'battle';
}

export const CampaignConsequenceWidget: React.FC<Props> = ({
  campaignId,
  lang,
  missionOrder = 6,
  progress,
  liveComm = null,
  onReplayBriefingAudio,
  variant = 'hub',
}) => {
  const [expanded, setExpanded] = useState(false);
  const [activeTab, setActiveTab] = useState<'consequences' | 'characters'>('consequences');

  const resolvedProgress = progress ?? loadCampaignProgress();
  const characters = getCharactersForCampaign(campaignId);
  const decisions = getCampaignDecisions(campaignId, resolvedProgress);
  const mods = computeCampaignConsequenceMods(campaignId, missionOrder, resolvedProgress);
  const endingInfo = getCampaignEnding(campaignId, resolvedProgress);

  const leadChar = liveComm?.character ?? characters[0];
  const latestRadioText = liveComm
    ? tText(liveComm.character.battleComms[liveComm.trigger], lang)
    : tText(leadChar.signatureQuote, lang);

  const bonusChips: string[] = [];
  if ((mods.reqBonus ?? 0) > 0) bonusChips.push(`+${mods.reqBonus} MP`);
  if ((mods.munitionsBonus ?? 0) > 0) bonusChips.push(`+${mods.munitionsBonus} AMMO`);
  if ((mods.fuelBonus ?? 0) > 0) bonusChips.push(`+${mods.fuelBonus} FUEL`);
  if ((mods.extraInfantry ?? 0) > 0) bonusChips.push(`+${mods.extraInfantry} INF`);
  if ((mods.extraArmor ?? 0) > 0) bonusChips.push(`+${mods.extraArmor} ARM`);
  if ((mods.extraNaval ?? 0) > 0) bonusChips.push(`+${mods.extraNaval} NAV`);
  if ((mods.extraAir ?? 0) > 0) bonusChips.push(`+${mods.extraAir} AIR`);
  if ((mods.enemyFortDelta ?? 0) < 0) bonusChips.push(`FORT ${mods.enemyFortDelta}`);
  if (mods.bridgePreDamaged) bonusChips.push(lang === 'th' ? 'สะพานร้าว' : 'BRIDGE PRE-MINED');

  const endingLabel =
    endingInfo.tier === 'heroic'
      ? lang === 'th'
        ? 'เส้นทางสันติภาพมีเกียรติ'
        : 'HONORABLE PATH'
      : endingInfo.tier === 'iron_fist'
        ? lang === 'th'
          ? 'เส้นทางกำปั้นเหล็ก'
          : 'IRON FIST PATH'
        : lang === 'th'
          ? 'เส้นทางยุทธศาสตร์สมดุล'
          : 'PRAGMATIC PATH';

  return (
    <div
      data-testid="campaign-consequence-widget"
      className={
        variant === 'battle'
          ? 'pointer-events-auto absolute bottom-12 left-2 right-2 md:left-auto md:right-2 md:w-[460px] z-25 bg-[#FAFAF7] border-2 border-[#111111] text-[#111111]'
          : 'shrink-0 w-full bg-[#FAFAF7] border-t-2 border-[#111111] text-[#111111] z-20'
      }
    >
      {/* Expanded Slide-Up Panel (opens ABOVE the bottom bar, bounded to <= 235px for 1024x600 safety) */}
      {expanded && (
        <div
          data-testid="consequence-widget-panel"
          className="border-b-2 border-[#111111] bg-[#F4F2EC] max-h-[228px] overflow-y-auto"
        >
          {/* Sub-Header Switcher */}
          <div className="sticky top-0 z-10 flex items-center justify-between border-b border-[#111111] bg-[#111111] text-[#FAFAF7] px-3 py-1.5">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                data-testid="consequence-tab-decisions"
                onClick={() => {
                  audioService.playClick();
                  setActiveTab('consequences');
                }}
                className={`px-2 py-0.5 font-mono-num text-[10px] font-black uppercase cursor-pointer ${
                  activeTab === 'consequences'
                    ? 'bg-[#D92B2B] text-[#FAFAF7]'
                    : 'bg-[#262626] text-[#CCCCCC] hover:text-white'
                }`}
              >
                01 // {lang === 'th' ? 'ผลกระทบสงคราม' : 'WAR CONSEQUENCES'} ({decisions.length}/5)
              </button>
              <button
                type="button"
                data-testid="consequence-tab-characters"
                onClick={() => {
                  audioService.playClick();
                  setActiveTab('characters');
                }}
                className={`px-2 py-0.5 font-mono-num text-[10px] font-black uppercase cursor-pointer ${
                  activeTab === 'characters'
                    ? 'bg-[#1B3B6F] text-[#FAFAF7]'
                    : 'bg-[#262626] text-[#CCCCCC] hover:text-white'
                }`}
              >
                02 // {lang === 'th' ? 'คณะนายพล' : 'COMMAND STAFF'} ({characters.length})
              </button>
            </div>
            <div className="flex items-center gap-2 font-mono-num text-[10px]">
              <span
                className="px-1.5 py-0.5 font-black uppercase"
                style={{ backgroundColor: endingInfo.ending.accentColor, color: '#FAFAF7' }}
              >
                {endingLabel}
              </span>
              {onReplayBriefingAudio && (
                <button
                  type="button"
                  onClick={() => {
                    onReplayBriefingAudio();
                  }}
                  title={lang === 'th' ? 'เล่นดนตรีบรีฟฟิง' : 'Play Briefing Theme'}
                  className="px-1.5 py-0.5 border border-[#FAFAF7]/50 hover:bg-[#FAFAF7] hover:text-[#111111] flex items-center gap-1 cursor-pointer"
                >
                  <Volume2 className="w-3 h-3" />
                  <span className="hidden sm:inline">OST</span>
                </button>
              )}
            </div>
          </div>

          {activeTab === 'consequences' ? (
            <div className="p-3 space-y-2.5">
              {/* Active Cumulative Modifiers Bar */}
              <div className="border border-[#111111] bg-[#FAFAF7] p-2 flex flex-wrap items-center justify-between gap-2">
                <div className="font-mono-num text-[10px] font-black uppercase text-[#1B3B6F] flex items-center gap-1.5">
                  <Scale className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {lang === 'th'
                      ? 'โบนัสต่อเนื่องสู่ภารกิจถัดไป'
                      : 'ACTIVE CARRYOVER MODIFIERS'}
                  </span>
                </div>
                <div className="flex flex-wrap gap-1">
                  {bonusChips.length > 0 ? (
                    bonusChips.map((chip) => (
                      <span
                        key={chip}
                        className="px-1.5 py-0.5 border border-[#111111] bg-[#111111] text-[#FAFAF7] font-mono-num text-[9px] font-black"
                      >
                        {chip}
                      </span>
                    ))
                  ) : (
                    <span className="font-mono-num text-[10px] text-[#525252]">
                      {lang === 'th'
                        ? 'ผ่านภารกิจเพื่อเลือกการตัดสินใจยุทธศาสตร์'
                        : 'COMPLETE MISSIONS TO RECORD STRATEGIC DECISIONS'}
                    </span>
                  )}
                </div>
              </div>

              {/* Recorded Decision Timeline */}
              {decisions.length > 0 && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-1.5">
                  {decisions.map((dec) => (
                    <div
                      key={dec.missionId}
                      className="border border-[#111111] bg-[#FAFAF7] px-2.5 py-1.5 flex items-start justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="font-mono-num text-[9px] font-black uppercase text-[#D92B2B]">
                          {dec.missionCode} // {dec.code}
                        </div>
                        <div className="text-[11px] font-bold leading-tight truncate">
                          {tText(dec.title, lang)}
                        </div>
                        <div className="font-mono-num text-[9px] text-[#525252] mt-0.5">
                          {tText(dec.consequenceTag, lang)}
                        </div>
                      </div>
                      <span
                        className={`font-mono-num text-[9px] font-black px-1.5 py-0.5 shrink-0 ${
                          dec.honorDelta > 0
                            ? 'bg-[#1B3B6F] text-[#FAFAF7]'
                            : 'bg-[#D92B2B] text-[#FAFAF7]'
                        }`}
                      >
                        {dec.honorDelta > 0 ? `+${dec.honorDelta}` : dec.honorDelta}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              {/* Ending Trajectory Box */}
              <div className="border-l-4 border-[#111111] bg-[#FAFAF7] px-2.5 py-1.5">
                <div className="font-mono-num text-[9px] font-black uppercase tracking-wider text-[#525252] flex items-center gap-1.5">
                  <ShieldCheck className="w-3 h-3 text-[#111111]" />
                  <span>
                    {endingInfo.isFinalized
                      ? endingInfo.ending.code
                      : `${lang === 'th' ? 'แนวโน้มฉากจบ' : 'PROJECTED ENDING'} · ${endingInfo.ending.code}`}
                  </span>
                </div>
                <div className="font-display text-xs font-black uppercase mt-0.5">
                  {tText(endingInfo.ending.title, lang)}
                </div>
                <p className="text-[10px] text-[#333333] leading-snug mt-0.5">
                  {tText(endingInfo.ending.epilogue, lang)}
                </p>
              </div>
            </div>
          ) : (
            /* 3 Memorable Character Dossiers */
            <div className="p-3 grid grid-cols-1 md:grid-cols-3 gap-2">
              {characters.map((char) => (
                <div
                  key={char.id}
                  className="border border-[#111111] bg-[#FAFAF7] p-2 flex flex-col justify-between gap-1.5"
                >
                  <div className="flex items-start gap-2">
                    <CharacterInsigniaSvg
                      insignia={char.insignia}
                      accentColor={char.accentColor}
                      size={30}
                    />
                    <div className="min-w-0">
                      <div className="font-display text-xs font-black uppercase leading-tight truncate">
                        {tText(char.name, lang)}
                      </div>
                      <div className="font-mono-num text-[9px] font-bold text-[#525252] truncate">
                        {tText(char.rank, lang)}
                      </div>
                      <div
                        className="font-mono-num text-[9px] font-black uppercase truncate"
                        style={{ color: char.accentColor }}
                      >
                        {char.factionId} · {tText(char.role, lang)}
                      </div>
                    </div>
                  </div>
                  <p className="text-[10px] text-[#222222] italic leading-snug border-t border-[#111111]/15 pt-1">
                    “{tText(char.signatureQuote, lang)}”
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Always-Visible Compact 40px Bottom-Up Toggle Bar */}
      <button
        type="button"
        data-testid="consequence-widget-toggle"
        onClick={() => {
          audioService.playClick();
          setExpanded((prev) => !prev);
        }}
        className="w-full h-10 px-3 bg-[#FAFAF7] hover:bg-[#F4F2EC] flex items-center justify-between gap-2.5 cursor-pointer transition-colors"
      >
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <CharacterInsigniaSvg
            insignia={leadChar.insignia}
            accentColor={leadChar.accentColor}
            size={24}
          />
          <span className="font-mono-num text-[9px] font-black uppercase px-1.5 py-0.5 bg-[#D92B2B] text-[#FAFAF7] shrink-0 flex items-center gap-1">
            <Radio className="w-2.5 h-2.5" />
            <span>{tText(leadChar.name, lang).split(' ').slice(-1)[0]}</span>
          </span>
          <span className="text-[11px] font-medium text-[#111111] truncate text-left">
            {latestRadioText}
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0 font-mono-num text-[10px] font-black uppercase">
          <span className="hidden sm:inline-block px-1.5 py-0.5 border border-[#111111] bg-[#111111] text-[#FAFAF7]">
            {decisions.length}/5 {lang === 'th' ? 'ผลกระทบ' : 'DECISIONS'}
          </span>
          <span className="flex items-center gap-1 text-[#1B3B6F]">
            <span>{lang === 'th' ? 'ผลสงคราม' : 'CONSEQUENCES'}</span>
            {expanded ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
          </span>
        </div>
      </button>
    </div>
  );
};
