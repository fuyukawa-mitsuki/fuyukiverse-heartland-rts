import React, { useState } from 'react';
import { ArrowLeft, ArrowUpRight } from 'lucide-react';
import { FACTIONS, FactionId, PLAYABLE_FACTIONS } from '../data/factions';
import { BiomeType } from '../data/worldMap';
import { UI_STRINGS, tText } from '../data/i18n';
import { useGameStore } from '../store/gameStore';
import { audioService } from '../services/audioService';

const BIOMES: BiomeType[] = ['plains', 'urban', 'steppe', 'desert', 'mountain', 'jungle', 'snow'];

export const SkirmishSetup: React.FC = () => {
  const { lang, goToScreen, startSkirmishBattle } = useGameStore();
  const [playerFac, setPlayerFac] = useState<FactionId>('CHI');
  const [enemyFac, setEnemyFac] = useState<FactionId>('JPN');
  const [biome, setBiome] = useState<BiomeType>('steppe');

  return (
    <div className="h-[100dvh] w-full bg-[#F4F2EC] text-[#111111] flex flex-col overflow-hidden">
      <header className="h-12 border-b-2 border-[#111111] flex items-stretch justify-between bg-[#FAFAF7]">
        <div className="flex items-stretch">
          <button
            onClick={() => {
              audioService.playClick();
              goToScreen('title');
            }}
            className="px-4 border-r border-[#111111] hover:bg-[#111111] hover:text-[#FAFAF7] flex items-center gap-2 text-xs font-bold uppercase tracking-wider cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            {tText(UI_STRINGS.back, lang)}
          </button>
          <div className="px-5 flex items-center gap-3">
            <span className="font-mono-num text-xs font-bold px-1.5 py-0.5 bg-[#111111] text-[#FAFAF7]">
              ALL 54 NATIONS
            </span>
            <h1 className="font-display text-sm font-black uppercase tracking-[0.08em]">
              {tText(UI_STRINGS.skirmishBattle, lang)}
            </h1>
          </div>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center p-4 md:p-6 overflow-y-auto">
        <div className="w-full max-w-3xl border-2 border-[#111111] bg-[#FAFAF7]">
          <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x-2 divide-[#111111]">
            <div className="p-4">
              <div className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#1B3B6F] mb-2">
                01 // {lang === 'th' ? 'ฝ่ายของคุณ' : 'PLAYER FORCE'} ({PLAYABLE_FACTIONS.length})
              </div>
              <div className="divide-y divide-[#111111] border border-[#111111] max-h-64 overflow-y-auto">
                {PLAYABLE_FACTIONS.map((fid) => (
                  <button
                    key={fid}
                    onClick={() => {
                      audioService.playClick();
                      setPlayerFac(fid);
                      if (fid === enemyFac) {
                        setEnemyFac(PLAYABLE_FACTIONS.find((x) => x !== fid) ?? 'RUS');
                      }
                    }}
                    className={`w-full text-left px-3 py-2 text-xs font-bold uppercase flex items-center gap-2.5 cursor-pointer transition-colors ${
                      playerFac === fid
                        ? 'bg-[#111111] text-[#FAFAF7]'
                        : 'bg-[#F4F2EC] hover:bg-[#E8E4DA]'
                    }`}
                  >
                    <span
                      className="w-3 h-3 border border-current shrink-0"
                      style={{ backgroundColor: FACTIONS[fid].color }}
                    />
                    <span className="font-mono-num opacity-65">{fid}</span>
                    <span className="truncate">{tText(FACTIONS[fid].shortName, lang)}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="p-4">
              <div className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#D92B2B] mb-2">
                02 // {lang === 'th' ? 'ฝ่ายศัตรู (AI)' : 'HOSTILE FORCE (AI)'}
              </div>
              <div className="divide-y divide-[#111111] border border-[#111111] max-h-64 overflow-y-auto">
                {PLAYABLE_FACTIONS.map((fid) => (
                  <button
                    key={fid}
                    disabled={fid === playerFac}
                    onClick={() => {
                      audioService.playClick();
                      setEnemyFac(fid);
                    }}
                    className={`w-full text-left px-3 py-2 text-xs font-bold uppercase flex items-center gap-2.5 cursor-pointer disabled:opacity-25 transition-colors ${
                      enemyFac === fid
                        ? 'bg-[#D92B2B] text-[#FAFAF7]'
                        : 'bg-[#F4F2EC] hover:bg-[#E8E4DA]'
                    }`}
                  >
                    <span
                      className="w-3 h-3 border border-current shrink-0"
                      style={{ backgroundColor: FACTIONS[fid].color }}
                    />
                    <span className="font-mono-num opacity-65">{fid}</span>
                    <span className="truncate">{tText(FACTIONS[fid].shortName, lang)}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="p-4 border-t-2 border-[#111111] bg-[#F4F2EC]">
            <div className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#525252] mb-2">
              03 // {tText(UI_STRINGS.province.biome, lang)}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {BIOMES.map((b) => (
                <button
                  key={b}
                  onClick={() => {
                    audioService.playClick();
                    setBiome(b);
                  }}
                  className={`px-3 py-1.5 border border-[#111111] text-xs font-bold uppercase cursor-pointer transition-colors ${
                    biome === b ? 'bg-[#111111] text-[#FAFAF7]' : 'bg-[#FAFAF7] hover:bg-[#E8E4DA]'
                  }`}
                >
                  {tText(UI_STRINGS.biomes[b], lang)}
                </button>
              ))}
            </div>
          </div>

          <button
            onClick={() => {
              audioService.playOrder();
              startSkirmishBattle(playerFac, enemyFac, biome);
            }}
            className="w-full py-4 border-t-2 border-[#111111] bg-[#D92B2B] hover:bg-[#111111] text-[#FAFAF7] font-display text-sm font-black uppercase tracking-[0.12em] flex items-center justify-center gap-2 cursor-pointer transition-colors"
          >
            <span>{tText(UI_STRINGS.battle.enterIsometric, lang)}</span>
            <ArrowUpRight className="w-4 h-4" />
          </button>
        </div>
      </main>
    </div>
  );
};
