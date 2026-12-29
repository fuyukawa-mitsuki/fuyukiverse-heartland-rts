import React from 'react';
import { ArrowUpRight, AlertTriangle } from 'lucide-react';
import { FACTIONS } from '../data/factions';
import { TECH_TREE } from '../data/techTree';
import { SPECIAL_CHARACTERS } from '../data/characters';
import { PROVINCE_BY_ID } from '../data/worldMap';
import { Language, UI_STRINGS, tText } from '../data/i18n';
import { sText } from '../data/strategicI18n';
import { StrategicState } from '../engine/strategic/types';
import { estimateBattleOdds } from '../engine/strategic/autoResolve';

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

  const prov = PROVINCE_BY_ID.get(pb.provinceId);
  const atkFac = FACTIONS[pb.attackerFaction];
  const defFac = FACTIONS[pb.defenderFaction];
  const atkArmy = state.armies.find((a) => a.id === pb.attackerArmyId);
  const defArmy = pb.defenderArmyId ? state.armies.find((a) => a.id === pb.defenderArmyId) ?? null : null;
  const extraDefenders = (pb.defenderArmyIds ?? [])
    .filter((id) => id !== pb.defenderArmyId)
    .map((id) => state.armies.find((a) => a.id === id))
    .filter((a): a is NonNullable<typeof a> => Boolean(a));

  const odds = atkArmy
    ? estimateBattleOdds(
        state,
        atkArmy,
        defArmy,
        pb.defenderFaction,
        pb.biome,
        pb.fortLevel,
        extraDefenders,
        pb.provinceId
      )
    : null;

  // Player tech & doctrine readiness preview for Tactical RTS handoff
  const playerRuntime = state.factions[state.playerFaction];
  const unlockedTechs = playerRuntime?.unlockedTechs ?? [];
  const hasMedTank = unlockedTechs.includes('land_2');
  const hasArtillery = unlockedTechs.includes('land_3');
  const hasAirRecon = unlockedTechs.includes('air_1');
  const hasAtomic = unlockedTechs.includes('hard_4');
  let visionBonus = 0;
  for (const tid of unlockedTechs) {
    const t = TECH_TREE.find((node) => node.id === tid);
    if (t?.effects.visionBonus) visionBonus += t.effects.visionBonus;
  }
  for (const cid of playerRuntime?.activeCharacterIds ?? []) {
    const ch = SPECIAL_CHARACTERS.find((c) => c.id === cid);
    if (ch?.modifiers.visionBonus) visionBonus += ch.modifiers.visionBonus;
  }

  const terrainPct = odds ? Math.round((odds.biomeMult - 1) * 100) : 0;
  const fortPct = odds ? Math.round((odds.fortMult - 1) * 100) : 0;
  const atkNavalPct = odds ? Math.round(odds.attackerNavalBonus * 100) : 0;
  const defNavalPct = odds ? Math.round(odds.defenderNavalBonus * 100) : 0;

  return (
    <div className="fixed inset-0 z-50 bg-[#111111]/75 flex items-center justify-center p-4">
      <div className="w-full max-w-lg border-2 border-[#111111] bg-[#FAFAF7] text-[#111111] max-h-[92dvh] overflow-y-auto">
        <div className="px-5 py-3 bg-[#D92B2B] text-[#FAFAF7] border-b-2 border-[#111111] flex items-center justify-between">
          <span className="font-mono-num text-xs font-bold uppercase tracking-[0.16em]">
            {tText(UI_STRINGS.battle.clashDetected, lang)}
          </span>
          <span className="font-mono-num text-[11px] font-bold">
            FORT LV.{pb.fortLevel}
          </span>
        </div>

        <div className="p-5 space-y-4">
          <div className="border-b-2 border-[#111111] pb-3 flex items-end justify-between gap-2">
            <div>
              <div className="font-display text-2xl font-black uppercase tracking-tight leading-none">
                {prov ? tText(prov.name, lang) : pb.provinceId}
              </div>
              <div className="font-mono-num text-[11px] uppercase text-[#525252] mt-1">
                {tText(UI_STRINGS.biomes[pb.biome], lang)}
                {terrainPct !== 0 && (
                  <span className="ml-2 font-bold text-[#1B3B6F]">
                    ({terrainPct > 0 ? `+${terrainPct}%` : `${terrainPct}%`} DEF)
                  </span>
                )}
                {fortPct > 0 && (
                  <span className="ml-2 font-bold text-[#111111]">
                    (+{fortPct}% FORT)
                  </span>
                )}
                {odds?.isCoastal && (
                  <span className="ml-2 font-bold text-[#0369A1]">
                    (COASTAL SECTOR)
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Attacker vs Defender Breakdown */}
          <div className="grid grid-cols-2 border-2 border-[#111111] divide-x-2 divide-[#111111] bg-[#F4F2EC]">
            <div className="p-3.5">
              <div className="flex items-center justify-between gap-1 mb-1">
                <span className="font-mono-num text-[10px] font-bold uppercase tracking-widest text-[#D92B2B]">
                  {tText(UI_STRINGS.battle.attacker, lang)}
                </span>
                {odds && (
                  <span className="font-mono-num text-xs font-black text-[#111111]">
                    {odds.attackerPower}
                  </span>
                )}
              </div>
              <div className="font-bold text-sm uppercase flex items-center gap-2">
                <span className="w-3 h-3 border border-[#111111] shrink-0" style={{ backgroundColor: atkFac.color }} />
                <span className="truncate">{tText(atkFac.shortName, lang)}</span>
              </div>
              {atkArmy && (
                <div className="mt-2.5 text-[11px] font-mono-num space-y-0.5 text-[#333333]">
                  <div>INF:{atkArmy.infantry} • ARM:{atkArmy.armor}</div>
                  <div>ART:{atkArmy.artillery} • AIR:{atkArmy.airSupport}</div>
                  <div className="text-[10px] text-[#525252]">
                    {sText('morale', lang)}: {Math.round(atkArmy.morale)}%
                    {(atkArmy.veterancy ?? 0) > 0 && ` • ★${atkArmy.veterancy}`}
                  </div>
                </div>
              )}
              {atkNavalPct > 0 && (
                <div className="mt-1.5 px-1.5 py-0.5 bg-[#0369A1] text-[#FAFAF7] font-mono-num text-[9px] font-bold uppercase">
                  NAVAL GUNFIRE +{atkNavalPct}% ({atkFac.military.navyVessels} SHIPS)
                </div>
              )}
              {odds?.attackerUnsupplied && (
                <div className="mt-2 px-1.5 py-1 bg-[#D92B2B] text-[#FAFAF7] font-mono-num text-[9px] font-bold uppercase flex items-center gap-1">
                  <AlertTriangle className="w-3 h-3 shrink-0" />
                  <span>{sText('unsupplied', lang)}</span>
                </div>
              )}
            </div>

            <div className="p-3.5">
              <div className="flex items-center justify-between gap-1 mb-1">
                <span className="font-mono-num text-[10px] font-bold uppercase tracking-widest text-[#1B3B6F]">
                  {tText(UI_STRINGS.battle.defender, lang)}
                </span>
                {odds && (
                  <span className="font-mono-num text-xs font-black text-[#111111]">
                    {odds.defenderPower}
                  </span>
                )}
              </div>
              <div className="font-bold text-sm uppercase flex items-center gap-2">
                <span className="w-3 h-3 border border-[#111111] shrink-0" style={{ backgroundColor: defFac.color }} />
                <span className="truncate">{tText(defFac.shortName, lang)}</span>
              </div>
              <div className="mt-2.5 text-[11px] font-mono-num space-y-0.5 text-[#333333]">
                {defArmy ? (
                  <>
                    <div>INF:{defArmy.infantry} • ARM:{defArmy.armor}</div>
                    <div>ART:{defArmy.artillery} • AIR:{defArmy.airSupport}</div>
                    <div className="text-[10px] text-[#525252]">
                      {sText('morale', lang)}: {Math.round(defArmy.morale)}%
                      {(defArmy.veterancy ?? 0) > 0 && ` • ★${defArmy.veterancy}`}
                    </div>
                  </>
                ) : (
                  <div className="font-bold text-[#525252]">{sText('localGarrison', lang)}</div>
                )}
                {extraDefenders.length > 0 && (
                  <div className="text-[10px] font-bold text-[#1B3B6F]">
                    {sText('alliedGarrison', lang, { n: extraDefenders.length })}
                  </div>
                )}
              </div>
              {defNavalPct > 0 && (
                <div className="mt-1.5 px-1.5 py-0.5 bg-[#0369A1] text-[#FAFAF7] font-mono-num text-[9px] font-bold uppercase">
                  NAVAL GUNFIRE +{defNavalPct}% ({defFac.military.navyVessels} SHIPS)
                </div>
              )}
              {odds?.defenderUnsupplied && (
                <div className="mt-2 px-1.5 py-1 bg-[#D92B2B] text-[#FAFAF7] font-mono-num text-[9px] font-bold uppercase flex items-center gap-1">
                  <AlertTriangle className="w-3 h-3 shrink-0" />
                  <span>{sText('unsupplied', lang)}</span>
                </div>
              )}
            </div>
          </div>

          {/* Estimated Win Odds Bar */}
          {odds && (
            <div className="border border-[#111111] bg-[#F4F2EC] p-3 space-y-1.5">
              <div className="flex items-center justify-between font-mono-num text-[10px] font-bold uppercase">
                <span className="text-[#D92B2B]">
                  {tText(atkFac.shortName, lang)} {odds.attackerWinChance}%
                </span>
                <span className="text-[#525252]">{sText('battleOdds', lang)}</span>
                <span className="text-[#1B3B6F]">
                  {100 - odds.attackerWinChance}% {tText(defFac.shortName, lang)}
                </span>
              </div>
              <div className="h-2.5 w-full border border-[#111111] bg-[#1B3B6F] flex overflow-hidden">
                <div
                  className="h-full bg-[#D92B2B] transition-all"
                  style={{ width: `${odds.attackerWinChance}%` }}
                />
              </div>
            </div>
          )}

          {/* Tactical Tech & Doctrine Readiness Strip */}
          <div className="flex flex-wrap items-center gap-1.5 font-mono-num text-[9px] font-bold uppercase">
            <span className="px-1.5 py-0.5 bg-[#111111] text-[#FAFAF7]">
              {sText('techReadiness', lang)}
            </span>
            {hasMedTank && <span className="px-1.5 py-0.5 border border-[#111111] bg-[#E8E4DA]">MED TANK</span>}
            {hasArtillery && <span className="px-1.5 py-0.5 border border-[#111111] bg-[#E8E4DA]">ARTILLERY</span>}
            {hasAirRecon && <span className="px-1.5 py-0.5 border border-[#111111] bg-[#E8E4DA]">AIR RECON</span>}
            {visionBonus > 0 && (
              <span className="px-1.5 py-0.5 border border-[#1B3B6F] text-[#1B3B6F] bg-[#FAFAF7]">
                {sText('visionBonus', lang, { n: visionBonus })}
              </span>
            )}
            {hasAtomic && (
              <span className="px-1.5 py-0.5 bg-[#D92B2B] text-[#FAFAF7]">
                {sText('atomicReady', lang)}
              </span>
            )}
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
