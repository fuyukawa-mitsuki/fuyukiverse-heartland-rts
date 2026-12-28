import React, { useState } from 'react';
import { ArrowLeft, ArrowUpRight } from 'lucide-react';
import { BLOCS, FACTIONS, FactionId, PLAYABLE_FACTIONS } from '../data/factions';
import { SPECIAL_CHARACTERS } from '../data/characters';
import { UI_STRINGS, tText } from '../data/i18n';
import { useGameStore } from '../store/gameStore';
import { audioService } from '../services/audioService';

export const NationSelect: React.FC = () => {
  const { lang, toggleLang, goToScreen, startGrandCampaign } = useGameStore();
  const [selected, setSelected] = useState<FactionId>('GBR');

  const fac = FACTIONS[selected];
  const bloc = BLOCS[fac.blocId];
  const chars = SPECIAL_CHARACTERS.filter((c) => c.factionId === selected);

  return (
    <div className="h-screen w-screen bg-[#F4F2EC] text-[#111111] flex flex-col overflow-hidden">
      {/* Swiss Header Bar */}
      <header className="h-12 border-b-2 border-[#111111] flex items-stretch justify-between bg-[#FAFAF7]">
        <div className="flex items-stretch">
          <button
            onClick={() => {
              audioService.playClick();
              goToScreen('title');
            }}
            className="px-4 border-r border-[#111111] hover:bg-[#111111] hover:text-[#FAFAF7] flex items-center gap-2 text-xs font-bold uppercase tracking-wider cursor-pointer transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            {tText(UI_STRINGS.back, lang)}
          </button>
          <div className="px-5 flex items-center gap-3">
            <span className="font-mono-num text-xs font-bold px-1.5 py-0.5 bg-[#D92B2B] text-white">
              1935
            </span>
            <h1 className="font-display text-sm font-black uppercase tracking-[0.06em]">
              {tText(UI_STRINGS.selectNation, lang)}
            </h1>
          </div>
        </div>
        <button
          onClick={toggleLang}
          className="px-5 border-l border-[#111111] hover:bg-[#111111] hover:text-[#FAFAF7] text-xs font-bold uppercase tracking-wider cursor-pointer transition-colors"
        >
          {lang === 'en' ? 'EN / ไทย' : 'ไทย / EN'}
        </button>
      </header>

      {/* Main 12-Column Split */}
      <div className="flex-1 grid grid-cols-12 overflow-hidden">
        {/* Left 5 Columns: 8 Great Powers Table */}
        <div className="col-span-12 lg:col-span-5 border-r-2 border-[#111111] overflow-y-auto divide-y divide-[#111111] bg-[#F4F2EC]">
          {PLAYABLE_FACTIONS.map((fid, idx) => {
            const f = FACTIONS[fid];
            const active = fid === selected;
            return (
              <button
                key={fid}
                onClick={() => {
                  audioService.playClick();
                  setSelected(fid);
                }}
                className={`w-full text-left px-5 py-4 flex items-center justify-between transition-colors cursor-pointer ${
                  active ? 'bg-[#111111] text-[#FAFAF7]' : 'hover:bg-[#E8E4DA] text-[#111111]'
                }`}
              >
                <div className="flex items-center gap-4">
                  <span className="font-mono-num text-xs font-bold opacity-60">
                    0{idx + 1}
                  </span>
                  <span
                    className="w-3.5 h-3.5 border border-current shrink-0"
                    style={{ backgroundColor: f.color }}
                  />
                  <div>
                    <div className="font-display text-sm font-black uppercase tracking-tight">
                      {tText(f.name, lang)}
                    </div>
                    <div className={`text-[11px] font-mono-num mt-0.5 ${active ? 'text-[#CCCCCC]' : 'text-[#525252]'}`}>
                      {fid} // {tText(f.capitalName, lang)}
                    </div>
                  </div>
                </div>
                <span
                  className={`font-mono-num text-[10px] font-bold px-2 py-0.5 border ${
                    active ? 'border-[#FAFAF7] text-[#FAFAF7]' : 'border-[#111111] text-[#111111]'
                  }`}
                >
                  {f.blocId.replace('_', ' ')}
                </span>
              </button>
            );
          })}
        </div>

        {/* Right 7 Columns: Swiss Editorial Dossier */}
        <div className="col-span-12 lg:col-span-7 flex flex-col justify-between overflow-y-auto bg-[#FAFAF7]">
          <div className="p-8 space-y-6">
            {/* Nation Masthead */}
            <div className="border-b-2 border-[#111111] pb-5">
              <div className="flex items-center gap-3 mb-2">
                <span
                  className="w-5 h-5 border-2 border-[#111111]"
                  style={{ backgroundColor: fac.color }}
                />
                <span className="font-mono-num text-xs font-bold uppercase tracking-[0.14em] text-[#525252]">
                  {fac.id} // {tText(bloc.name, lang)}
                </span>
              </div>
              <h2 className="font-display text-3xl md:text-4xl font-black uppercase tracking-tight leading-none">
                {tText(fac.name, lang)}
              </h2>
              <div className="text-xs font-bold uppercase tracking-wider text-[#D92B2B] mt-2">
                {tText(fac.leader, lang)}
              </div>
              <p className="text-sm text-[#333333] mt-3 leading-relaxed max-w-2xl">
                {tText(fac.summary, lang)}
              </p>
            </div>

            {/* 4-Column Resource Data Grid */}
            <div className="grid grid-cols-4 border-2 border-[#111111] divide-x-2 divide-[#111111] bg-[#F4F2EC]">
              {[
                { label: UI_STRINGS.resources.industry, val: fac.startingResources.industry },
                { label: UI_STRINGS.resources.manpower, val: fac.startingResources.manpower },
                { label: UI_STRINGS.resources.oil, val: fac.startingResources.oil },
                { label: UI_STRINGS.resources.politicalPower, val: fac.startingResources.politicalPower },
              ].map((r, i) => (
                <div key={i} className="p-3">
                  <div className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#525252]">
                    {tText(r.label, lang)}
                  </div>
                  <div className="font-mono-num text-2xl font-black mt-1">{r.val}</div>
                </div>
              ))}
            </div>

            {/* National Ideas */}
            <div>
              <div className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#525252] mb-2">
                {lang === 'th' ? 'แนวคิดประจำชาติ (NATIONAL IDEAS)' : 'NATIONAL IDEAS'}
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {fac.ideas.map((idea) => (
                  <div key={idea.id} className="p-3.5 border border-[#111111] bg-[#F4F2EC]">
                    <div className="font-bold text-xs uppercase tracking-wide">{tText(idea.name, lang)}</div>
                    <p className="text-xs text-[#444444] mt-1 leading-snug">{tText(idea.description, lang)}</p>
                  </div>
                ))}
              </div>
            </div>

            {/* Special Characters */}
            <div>
              <div className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#525252] mb-2">
                {lang === 'th' ? 'บุคคลสำคัญปี 1935' : 'CANONICAL 1935 SPECIAL CHARACTERS'}
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {chars.map((ch) => (
                  <div key={ch.id} className="p-3.5 border border-[#111111] bg-[#FAFAF7]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-xs uppercase">{tText(ch.name, lang)}</span>
                      <span className="font-mono-num text-[9px] font-bold uppercase px-1.5 py-0.5 bg-[#111111] text-[#FAFAF7]">
                        {ch.tag}
                      </span>
                    </div>
                    <div className="text-[11px] font-bold text-[#1B3B6F] mt-1">
                      {tText(ch.bonusSummary, lang)}
                    </div>
                    <p className="text-[11px] text-[#525252] mt-1 leading-snug">{tText(ch.bio, lang)}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Launch Bar */}
          <div className="border-t-2 border-[#111111] flex items-stretch justify-between bg-[#F4F2EC]">
            <div className="px-6 py-4 flex items-center text-xs">
              <span className="font-bold uppercase tracking-wider text-[#525252] mr-2">
                {lang === 'th' ? 'ความสามารถยุทธวิธี:' : 'TACTICAL ABILITY:'}
              </span>
              <span className="font-bold">{tText(fac.specialAbility.name, lang)}</span>
            </div>
            <button
              onClick={() => {
                audioService.playOrder();
                startGrandCampaign(selected);
              }}
              className="px-8 py-4 bg-[#D92B2B] hover:bg-[#111111] text-[#FAFAF7] font-display text-sm font-black uppercase tracking-[0.1em] flex items-center gap-2 transition-colors cursor-pointer"
            >
              <span>{tText(UI_STRINGS.startCampaign, lang)}</span>
              <ArrowUpRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
