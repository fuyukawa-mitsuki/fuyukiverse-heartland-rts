import React from 'react';
import { ArrowUpRight } from 'lucide-react';
import { FACTIONS } from '../data/factions';
import { WORLD_PROVINCES } from '../data/worldMap';
import { Language, UI_STRINGS, tText } from '../data/i18n';
import { StrategicState } from '../engine/strategic/types';

interface BattlePromptModalProps {
  state: StrategicState;
  lang: Language;
  onEnterIsometric: () => void;
  onAutoResolve: () => void;
}

export const BattlePromptModal: React.FC<BattlePromptModalProps> = ({
  state,
  lang,
  onEnterIsometric,
  onAutoResolve,
}) => {
  const pb = state.pendingBattle;
  if (!pb) return null;

  const prov = WORLD_PROVINCES.find((p) => p.id === pb.provinceId);
  const atkFac = FACTIONS[pb.attackerFaction];
  const defFac = FACTIONS[pb.defenderFaction];
  const atkArmy = state.armies.find((a) => a.id === pb.attackerArmyId);
  const defArmy = pb.defenderArmyId ? state.armies.find((a) => a.id === pb.defenderArmyId) : null;

  return (
    <div className="fixed inset-0 z-50 bg-[#111111]/75 flex items-center justify-center p-4">
      <div className="w-full max-w-lg border-2 border-[#111111] bg-[#FAFAF7] text-[#111111]">
        <div className="px-6 py-3 bg-[#D92B2B] text-[#FAFAF7] border-b-2 border-[#111111] flex items-center justify-between">
          <span className="font-mono-num text-xs font-bold uppercase tracking-[0.16em]">
            {tText(UI_STRINGS.battle.clashDetected, lang)}
          </span>
          <span className="font-mono-num text-[11px] font-bold">
            FORT LV.{pb.fortLevel}
          </span>
        </div>

        <div className="p-6">
          <div className="border-b-2 border-[#111111] pb-3 mb-5">
            <div className="font-display text-2xl font-black uppercase tracking-tight">
              {prov ? tText(prov.name, lang) : pb.provinceId}
            </div>
            <div className="font-mono-num text-[11px] uppercase text-[#525252] mt-0.5">
              {tText(UI_STRINGS.biomes[pb.biome], lang)}
            </div>
          </div>

          <div className="grid grid-cols-2 border-2 border-[#111111] divide-x-2 divide-[#111111] mb-6 bg-[#F4F2EC]">
            <div className="p-4">
              <div className="font-mono-num text-[10px] font-bold uppercase tracking-widest text-[#D92B2B] mb-1">
                {tText(UI_STRINGS.battle.attacker, lang)}
              </div>
              <div className="font-bold text-sm uppercase flex items-center gap-2">
                <span className="w-3 h-3 border border-[#111111]" style={{ backgroundColor: atkFac.color }} />
                <span>{tText(atkFac.shortName, lang)}</span>
              </div>
              {atkArmy && (
                <div className="mt-3 text-xs font-mono-num space-y-0.5 text-[#333333]">
                  <div>INF: {atkArmy.infantry} • ARM: {atkArmy.armor}</div>
                  <div>ART: {atkArmy.artillery} • AIR: {atkArmy.airSupport}</div>
                </div>
              )}
            </div>

            <div className="p-4">
              <div className="font-mono-num text-[10px] font-bold uppercase tracking-widest text-[#1B3B6F] mb-1">
                {tText(UI_STRINGS.battle.defender, lang)}
              </div>
              <div className="font-bold text-sm uppercase flex items-center gap-2">
                <span className="w-3 h-3 border border-[#111111]" style={{ backgroundColor: defFac.color }} />
                <span>{tText(defFac.shortName, lang)}</span>
              </div>
              <div className="mt-3 text-xs font-mono-num space-y-0.5 text-[#333333]">
                {defArmy ? (
                  <>
                    <div>INF: {defArmy.infantry} • ARM: {defArmy.armor}</div>
                    <div>ART: {defArmy.artillery} • AIR: {defArmy.airSupport}</div>
                  </>
                ) : (
                  <div>{lang === 'th' ? 'กองกำลังท้องถิ่น' : 'LOCAL GARRISON'}</div>
                )}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2">
            <button
              onClick={onEnterIsometric}
              className="w-full py-3.5 px-4 bg-[#D92B2B] hover:bg-[#111111] text-[#FAFAF7] font-display text-xs font-black uppercase tracking-[0.12em] flex items-center justify-center gap-2 cursor-pointer transition-colors"
            >
              <span>{tText(UI_STRINGS.battle.enterIsometric, lang)}</span>
              <ArrowUpRight className="w-4 h-4" />
            </button>
            <button
              onClick={onAutoResolve}
              className="w-full py-3 px-4 border-2 border-[#111111] bg-[#F4F2EC] hover:bg-[#111111] hover:text-[#FAFAF7] font-mono-num text-xs font-bold uppercase tracking-[0.12em] cursor-pointer transition-colors"
            >
              {tText(UI_STRINGS.battle.autoResolve, lang)}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
