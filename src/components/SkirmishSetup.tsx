import React, { useState } from 'react';
import { ArrowLeft, Swords } from 'lucide-react';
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
    <div className="h-screen w-screen bg-[#080d17] text-slate-100 flex flex-col items-center justify-center p-6">
      <div className="w-full max-w-2xl rounded-2xl border border-amber-500/30 bg-[#0e1524] p-6 shadow-2xl">
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-3">
            <Swords className="w-6 h-6 text-amber-400" />
            <div>
              <h1 className="font-display text-xl font-bold text-amber-200">
                {tText(UI_STRINGS.skirmishBattle, lang)}
              </h1>
              <p className="text-xs text-slate-400">
                {lang === 'th'
                  ? 'เข้าสู่สมรภูมิไอโซเมตริกสร้างฐาน 40×40 ทันที'
                  : 'Jump directly into a 40×40 2D Isometric Base-Building RTS battle'}
              </p>
            </div>
          </div>
          <button
            onClick={() => {
              audioService.playClick();
              goToScreen('title');
            }}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-xs font-semibold cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            {tText(UI_STRINGS.back, lang)}
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-5">
          <div>
            <label className="block text-xs font-bold uppercase text-sky-300 mb-2">
              {lang === 'th' ? 'ฝ่ายของคุณ' : 'Your Great Power'}
            </label>
            <div className="space-y-1.5">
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
                  className={`w-full text-left px-3 py-2 rounded-lg border text-xs font-semibold flex items-center gap-2 cursor-pointer ${
                    playerFac === fid
                      ? 'border-sky-400 bg-sky-950/50 text-sky-100'
                      : 'border-slate-800 bg-slate-900/70 text-slate-300 hover:border-slate-600'
                  }`}
                >
                  <span>{FACTIONS[fid].flagEmoji}</span>
                  <span>{tText(FACTIONS[fid].name, lang)}</span>
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold uppercase text-rose-300 mb-2">
              {lang === 'th' ? 'ฝ่ายศัตรู (AI)' : 'Enemy Great Power (AI)'}
            </label>
            <div className="space-y-1.5">
              {PLAYABLE_FACTIONS.map((fid) => (
                <button
                  key={fid}
                  disabled={fid === playerFac}
                  onClick={() => {
                    audioService.playClick();
                    setEnemyFac(fid);
                  }}
                  className={`w-full text-left px-3 py-2 rounded-lg border text-xs font-semibold flex items-center gap-2 cursor-pointer disabled:opacity-30 ${
                    enemyFac === fid
                      ? 'border-rose-400 bg-rose-950/50 text-rose-100'
                      : 'border-slate-800 bg-slate-900/70 text-slate-300 hover:border-slate-600'
                  }`}
                >
                  <span>{FACTIONS[fid].flagEmoji}</span>
                  <span>{tText(FACTIONS[fid].name, lang)}</span>
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="mb-6">
          <label className="block text-xs font-bold uppercase text-amber-300 mb-2">
            {tText(UI_STRINGS.province.biome, lang)}
          </label>
          <div className="flex flex-wrap gap-2">
            {BIOMES.map((b) => (
              <button
                key={b}
                onClick={() => {
                  audioService.playClick();
                  setBiome(b);
                }}
                className={`px-3 py-1.5 rounded-lg border text-xs font-medium cursor-pointer ${
                  biome === b
                    ? 'border-amber-400 bg-amber-950/50 text-amber-200'
                    : 'border-slate-700 bg-slate-900 text-slate-300'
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
          className="w-full py-3.5 rounded-xl bg-gradient-to-r from-amber-600 to-amber-500 hover:from-amber-500 hover:to-amber-400 text-slate-950 font-bold text-sm tracking-wide cursor-pointer"
        >
          {tText(UI_STRINGS.battle.enterIsometric, lang)}
        </button>
      </div>
    </div>
  );
};
