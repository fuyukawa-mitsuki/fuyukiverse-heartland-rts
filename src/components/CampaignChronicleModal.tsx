import React from 'react';
import { Award, RotateCcw, ArrowRight, Home } from 'lucide-react';
import { FACTIONS } from '../data/factions';
import { Language, tText } from '../data/i18n';
import { sText } from '../data/strategicI18n';
import { CampaignOutcome, StrategicState, formatCampaignDate } from '../engine/strategic/types';

interface CampaignChronicleModalProps {
  state: StrategicState;
  outcome: CampaignOutcome;
  lang: Language;
  onContinue: () => void;
  onNewCampaign: () => void;
  onReturnTitle: () => void;
}

export const CampaignChronicleModal: React.FC<CampaignChronicleModalProps> = ({
  state,
  outcome,
  lang,
  onContinue,
  onNewCampaign,
  onReturnTitle,
}) => {
  const fac = FACTIONS[state.playerFaction];
  const runtime = state.factions[state.playerFaction];
  const isVictory = outcome.status === 'victory';
  const blocPct = Math.round(
    (outcome.blocProvincesControlled / Math.max(1, outcome.totalProvinces)) * 100
  );

  const reasonKey =
    outcome.reason === 'world_control'
      ? 'reasonWorldControl'
      : outcome.reason === 'rival_blocs_defeated'
        ? 'reasonRivalBlocs'
        : 'reasonNoProvinces';

  return (
    <div className="fixed inset-0 z-50 bg-[#111111]/80 flex items-center justify-center p-4">
      <div className="w-full max-w-xl border-2 border-[#111111] bg-[#FAFAF7] text-[#111111] max-h-[92dvh] overflow-y-auto">
        {/* Swiss Archival Header */}
        <div
          className={`px-6 py-3.5 border-b-2 border-[#111111] flex items-center justify-between text-[#FAFAF7] ${
            isVictory ? 'bg-[#1B3B6F]' : 'bg-[#D92B2B]'
          }`}
        >
          <div className="flex items-center gap-2">
            <Award className="w-4 h-4" />
            <span className="font-mono-num text-[11px] font-bold uppercase tracking-[0.18em]">
              {sText('chronicleSubtitle', lang)}
            </span>
          </div>
          <span className="font-mono-num text-xs font-bold">
            {formatCampaignDate(outcome.day, lang)}
          </span>
        </div>

        <div className="p-6 space-y-5">
          <div className="border-b-2 border-[#111111] pb-4">
            <div className="flex items-center gap-2.5 mb-2">
              <span
                className="w-4 h-4 border-2 border-[#111111]"
                style={{ backgroundColor: fac?.color ?? '#111111' }}
              />
              <span className="font-mono-num text-xs font-bold uppercase tracking-widest text-[#525252]">
                {state.playerFaction} // {fac ? tText(fac.name, lang) : state.playerFaction}
              </span>
            </div>
            <h2 className="font-display text-3xl font-black uppercase tracking-tight leading-none">
              {sText(isVictory ? 'chronicleVictory' : 'chronicleDefeat', lang)}
            </h2>
            <p className="text-sm text-[#333333] mt-2.5 leading-relaxed border-l-4 border-[#111111] pl-3">
              {sText(reasonKey, lang)}
            </p>
          </div>

          {/* 4-Cell Swiss Campaign Statistics Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 border-2 border-[#111111] divide-x divide-y sm:divide-y-0 sm:divide-x-2 divide-[#111111] bg-[#F4F2EC]">
            <div className="p-3">
              <div className="font-mono-num text-[9px] font-bold uppercase text-[#525252]">
                {sText('statDaysElapsed', lang)}
              </div>
              <div className="font-mono-num text-xl font-black mt-1">{outcome.day}</div>
            </div>
            <div className="p-3">
              <div className="font-mono-num text-[9px] font-bold uppercase text-[#525252]">
                {sText('statProvincesHeld', lang)}
              </div>
              <div className="font-mono-num text-xl font-black mt-1">
                {outcome.provincesControlled}
              </div>
            </div>
            <div className="p-3">
              <div className="font-mono-num text-[9px] font-bold uppercase text-[#525252]">
                {sText('statBlocControl', lang)}
              </div>
              <div className="font-mono-num text-xl font-black mt-1 text-[#1B3B6F]">
                {blocPct}%
              </div>
            </div>
            <div className="p-3">
              <div className="font-mono-num text-[9px] font-bold uppercase text-[#525252]">
                {sText('statBattlesRecord', lang)}
              </div>
              <div className="font-mono-num text-xl font-black mt-1">
                {outcome.battlesWon} / {outcome.battlesLost}
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between px-3.5 py-2.5 border border-[#111111] bg-[#F4F2EC] font-mono-num text-xs">
            <span className="font-bold uppercase text-[#525252]">
              {sText('statTechsUnlocked', lang)}
            </span>
            <span className="font-black">
              {runtime?.unlockedTechs.length ?? 0} / 16
            </span>
          </div>

          {/* Action Buttons */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
            {isVictory && (
              <button
                onClick={onContinue}
                className="py-3 px-4 bg-[#1B3B6F] hover:bg-[#111111] text-[#FAFAF7] font-mono-num text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
              >
                <span>{sText('continueCampaign', lang)}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              onClick={onNewCampaign}
              className={`py-3 px-4 bg-[#D92B2B] hover:bg-[#111111] text-[#FAFAF7] font-mono-num text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                isVictory ? '' : 'sm:col-span-2'
              }`}
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{sText('newCampaign', lang)}</span>
            </button>
            <button
              onClick={onReturnTitle}
              className="py-3 px-4 border-2 border-[#111111] bg-[#F4F2EC] hover:bg-[#111111] hover:text-[#FAFAF7] font-mono-num text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
            >
              <Home className="w-3.5 h-3.5" />
              <span>{sText('returnToTitle', lang)}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
