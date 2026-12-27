import React from 'react';
import { Swords, Zap, Shield } from 'lucide-react';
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
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-lg rounded-xl border-2 border-rose-500/50 bg-[#111622] shadow-2xl overflow-hidden">
        <div className="px-6 py-4 bg-gradient-to-r from-rose-950/90 via-slate-900 to-rose-950/90 border-b border-rose-500/30 flex items-center gap-2.5">
          <Swords className="w-5 h-5 text-rose-400" />
          <span className="font-display text-base font-bold text-rose-200 tracking-wider">
            {tText(UI_STRINGS.battle.clashDetected, lang)}
          </span>
        </div>

        <div className="p-6">
          <div className="text-center mb-5">
            <div className="text-lg font-bold text-amber-100">
              {prov ? tText(prov.name, lang) : pb.provinceId}
            </div>
            <div className="text-xs text-slate-400 mt-0.5">
              {tText(UI_STRINGS.biomes[pb.biome], lang)} • {tText(UI_STRINGS.province.forts, lang)}: Lv.{pb.fortLevel}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4 mb-6">
            <div className="p-3.5 rounded-lg bg-slate-900/90 border border-amber-500/30">
              <div className="text-[10px] uppercase font-bold text-amber-400 mb-1">
                {tText(UI_STRINGS.battle.attacker, lang)}
              </div>
              <div className="font-bold text-sm text-white">
                {atkFac.flagEmoji} {tText(atkFac.shortName, lang)}
              </div>
              {atkArmy && (
                <div className="mt-2 text-xs text-slate-300 space-y-0.5 font-mono-num">
                  <div>INF: {atkArmy.infantry} • ARM: {atkArmy.armor}</div>
                  <div>ART: {atkArmy.artillery} • AIR: {atkArmy.airSupport}</div>
                </div>
              )}
            </div>

            <div className="p-3.5 rounded-lg bg-slate-900/90 border border-sky-500/30">
              <div className="text-[10px] uppercase font-bold text-sky-400 mb-1 flex items-center gap-1">
                <Shield className="w-3 h-3" /> {tText(UI_STRINGS.battle.defender, lang)}
              </div>
              <div className="font-bold text-sm text-white">
                {defFac.flagEmoji} {tText(defFac.shortName, lang)}
              </div>
              <div className="mt-2 text-xs text-slate-300 space-y-0.5 font-mono-num">
                {defArmy ? (
                  <>
                    <div>INF: {defArmy.infantry} • ARM: {defArmy.armor}</div>
                    <div>ART: {defArmy.artillery} • AIR: {defArmy.airSupport}</div>
                  </>
                ) : (
                  <div>{lang === 'th' ? 'กองกำลังป้องกันท้องถิ่น' : 'Local Garrison Militia'}</div>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-2.5">
            <button
              onClick={onEnterIsometric}
              className="flex items-center justify-center gap-2 w-full py-3.5 rounded-lg bg-gradient-to-r from-amber-600 to-amber-500 hover:from-amber-500 hover:to-amber-400 text-slate-950 font-bold text-sm cursor-pointer"
            >
              <Swords className="w-4 h-4" />
              <span>{tText(UI_STRINGS.battle.enterIsometric, lang)}</span>
            </button>
            <button
              onClick={onAutoResolve}
              className="flex items-center justify-center gap-2 w-full py-2.5 rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold text-xs cursor-pointer"
            >
              <Zap className="w-4 h-4 text-amber-400" />
              <span>{tText(UI_STRINGS.battle.autoResolve, lang)}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
