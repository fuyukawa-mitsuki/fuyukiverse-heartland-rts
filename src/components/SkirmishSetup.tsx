import React, { useMemo, useState } from 'react';
import { ArrowLeft, ArrowUpRight, Search } from 'lucide-react';
import { FACTIONS, FactionId, PLAYABLE_FACTIONS } from '../data/factions';
import { BiomeType } from '../data/worldMap';
import { UI_STRINGS, tText } from '../data/i18n';
import { TACTICAL_I18N } from '../data/tacticalI18n';
import { AiDifficulty, TacticalMapPreset, useGameStore } from '../store/gameStore';
import { audioService } from '../services/audioService';

const BIOMES: BiomeType[] = ['plains', 'urban', 'steppe', 'desert', 'mountain', 'jungle', 'snow'];
const DIFFICULTIES: AiDifficulty[] = ['recruit', 'commander', 'marshal'];
const MAP_PRESETS: TacticalMapPreset[] = [
  'standard',
  'river_crossing',
  'urban_fortress',
  'open_steppe',
  'mountain_pass',
];

export const SkirmishSetup: React.FC = () => {
  const { lang, aiDifficulty: storeDiff, setAiDifficulty, goToScreen, startSkirmishBattle } = useGameStore();
  const [playerFac, setPlayerFac] = useState<FactionId>('CHI');
  const [enemyFac, setEnemyFac] = useState<FactionId>('JPN');
  const [biome, setBiome] = useState<BiomeType>('steppe');
  const [difficulty, setDifficulty] = useState<AiDifficulty>(storeDiff);
  const [mapPreset, setMapPreset] = useState<TacticalMapPreset>('standard');
  const [searchQuery, setSearchQuery] = useState('');

  const tTac = (key: string) => TACTICAL_I18N[lang][key] ?? TACTICAL_I18N.en[key] ?? key;

  const filteredFactions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return PLAYABLE_FACTIONS;
    return PLAYABLE_FACTIONS.filter((fid) => {
      const f = FACTIONS[fid];
      return (
        fid.toLowerCase().includes(q) ||
        f.shortName.en.toLowerCase().includes(q) ||
        f.shortName.th.toLowerCase().includes(q) ||
        f.name.en.toLowerCase().includes(q)
      );
    });
  }, [searchQuery]);

  return (
    <div className="h-[100dvh] w-full bg-[#F4F2EC] text-[#111111] flex flex-col overflow-hidden">
      <header className="h-12 shrink-0 border-b-2 border-[#111111] flex items-stretch justify-between bg-[#FAFAF7]">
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

      <main className="flex-1 flex items-start justify-center p-3 md:p-6 overflow-y-auto safe-pb">
        <div className="w-full max-w-4xl border-2 border-[#111111] bg-[#FAFAF7]">
          {/* Nation Search Bar */}
          <div className="px-4 py-2.5 border-b-2 border-[#111111] bg-[#F4F2EC] flex items-center gap-2">
            <Search className="w-4 h-4 text-[#525252] shrink-0" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={tTac('tactical.skirmish.searchNations')}
              aria-label="Search nations"
              className="w-full bg-transparent text-xs font-mono-num focus:outline-none placeholder:text-[#525252]"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="font-mono-num text-[10px] font-bold uppercase text-[#D92B2B] cursor-pointer"
              >
                CLEAR
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x-2 divide-[#111111]">
            <div className="p-4">
              <div className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#1B3B6F] mb-2">
                01 // {lang === 'th' ? 'ฝ่ายของคุณ' : 'PLAYER FORCE'} ({filteredFactions.length})
              </div>
              <div className="divide-y divide-[#111111] border border-[#111111] max-h-56 overflow-y-auto">
                {filteredFactions.map((fid) => (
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
              <div className="divide-y divide-[#111111] border border-[#111111] max-h-56 overflow-y-auto">
                {filteredFactions.map((fid) => (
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

          {/* 03 Biome */}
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

          {/* 04 Map Preset & 05 AI Difficulty */}
          <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x-2 divide-[#111111] border-t-2 border-[#111111] bg-[#FAFAF7]">
            <div className="p-4">
              <div className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#525252] mb-2">
                04 // {tTac('tactical.mapPreset.label')}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {MAP_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    onClick={() => {
                      audioService.playClick();
                      setMapPreset(preset);
                    }}
                    className={`px-2.5 py-1.5 border border-[#111111] font-mono-num text-[11px] font-bold uppercase cursor-pointer transition-colors ${
                      mapPreset === preset ? 'bg-[#1B3B6F] text-[#FAFAF7]' : 'bg-[#F4F2EC] hover:bg-[#E8E4DA]'
                    }`}
                  >
                    {tTac(`tactical.mapPreset.${preset}`)}
                  </button>
                ))}
              </div>
            </div>

            <div className="p-4">
              <div className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#525252] mb-2">
                05 // {tTac('tactical.difficulty.label')}
              </div>
              <div className="grid grid-cols-3 border border-[#111111] divide-x divide-[#111111]">
                {DIFFICULTIES.map((diff) => (
                  <button
                    key={diff}
                    onClick={() => {
                      audioService.playClick();
                      setDifficulty(diff);
                      setAiDifficulty(diff);
                    }}
                    className={`py-2 font-mono-num text-[11px] font-black uppercase cursor-pointer transition-colors ${
                      difficulty === diff ? 'bg-[#D92B2B] text-[#FAFAF7]' : 'bg-[#F4F2EC] hover:bg-[#E8E4DA]'
                    }`}
                  >
                    {tTac(`tactical.difficulty.${diff}`)}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <button
            onClick={() => {
              audioService.playOrder();
              startSkirmishBattle(playerFac, enemyFac, biome, {
                aiDifficulty: difficulty,
                mapPreset,
              });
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
