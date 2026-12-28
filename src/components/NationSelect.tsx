import React, { useMemo, useState } from 'react';
import { ArrowLeft, ArrowUpRight, Search } from 'lucide-react';
import { BLOCS, FACTIONS, FactionId, FactionTier, PLAYABLE_FACTIONS } from '../data/factions';
import { SPECIAL_CHARACTERS } from '../data/characters';
import { WORLD_PROVINCES } from '../data/worldMap';
import { UI_STRINGS, tText } from '../data/i18n';
import { useGameStore } from '../store/gameStore';
import { audioService } from '../services/audioService';

type TierFilter = 'all' | FactionTier;

export const NationSelect: React.FC = () => {
  const { lang, toggleLang, goToScreen, startGrandCampaign } = useGameStore();
  const [selected, setSelected] = useState<FactionId>('GBR');
  const [tierFilter, setTierFilter] = useState<TierFilter>('all');
  const [query, setQuery] = useState('');

  const filteredFactions = useMemo(() => {
    const q = query.trim().toLowerCase();
    return PLAYABLE_FACTIONS.filter((fid) => {
      const f = FACTIONS[fid];
      if (tierFilter !== 'all' && f.tier !== tierFilter) return false;
      if (!q) return true;
      return (
        f.id.toLowerCase().includes(q) ||
        f.name.en.toLowerCase().includes(q) ||
        f.capitalName.en.toLowerCase().includes(q) ||
        f.regime.toLowerCase().includes(q)
      );
    });
  }, [tierFilter, query]);

  const fac = FACTIONS[selected] ?? FACTIONS.GBR;
  const bloc = BLOCS[fac.blocId];
  const chars = SPECIAL_CHARACTERS.filter((c) => c.factionId === selected);
  const ownedProvinceCount = useMemo(
    () => WORLD_PROVINCES.filter((p) => p.owner === selected).length,
    [selected]
  );

  return (
    <div className="h-[100dvh] w-full bg-[#F4F2EC] text-[#111111] flex flex-col overflow-hidden">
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
          <div className="px-4 flex items-center gap-3">
            <span className="font-mono-num text-xs font-bold px-1.5 py-0.5 bg-[#D92B2B] text-white">
              {PLAYABLE_FACTIONS.length} NATIONS
            </span>
            <h1 className="font-display text-xs sm:text-sm font-black uppercase tracking-[0.06em]">
              {lang === 'th' ? 'เลือกประเทศใดก็ได้ (1935)' : 'SELECT ANY NATION (1935)'}
            </h1>
          </div>
        </div>
        <button
          onClick={toggleLang}
          className="px-4 border-l border-[#111111] hover:bg-[#111111] hover:text-[#FAFAF7] text-xs font-bold uppercase tracking-wider cursor-pointer transition-colors"
        >
          {lang === 'en' ? 'EN / ไทย' : 'ไทย / EN'}
        </button>
      </header>

      {/* Main 12-Column Split */}
      <div className="flex-1 grid grid-cols-12 overflow-hidden">
        {/* Left 5 Columns: Search + Tier Filter + All 54 Playable Nations */}
        <div className="col-span-12 lg:col-span-5 border-r-2 border-[#111111] flex flex-col overflow-hidden bg-[#F4F2EC]">
          <div className="p-3 border-b-2 border-[#111111] bg-[#FAFAF7] space-y-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[#525252]" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={lang === 'th' ? 'ค้นหาชื่อประเทศ เมืองหลวง หรือ ISO...' : 'Search nation, capital, ISO...'}
                className="w-full pl-8 pr-3 py-1.5 border border-[#111111] bg-[#F4F2EC] font-mono-num text-xs text-[#111111] focus:outline-none"
              />
            </div>
            <div className="grid grid-cols-5 border border-[#111111] divide-x divide-[#111111] font-mono-num text-[9px] font-bold uppercase">
              {(
                [
                  { id: 'all', label: 'ALL (54)' },
                  { id: 'great_power', label: 'GREAT' },
                  { id: 'secondary_power', label: 'SECOND' },
                  { id: 'major_power', label: 'MAJOR' },
                  { id: 'minor_power', label: 'MINOR' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setTierFilter(tab.id)}
                  className={`py-1.5 cursor-pointer ${
                    tierFilter === tab.id ? 'bg-[#111111] text-[#FAFAF7]' : 'bg-[#F4F2EC] hover:bg-[#E8E4DA]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-[#111111]">
            {filteredFactions.map((fid, idx) => {
              const f = FACTIONS[fid];
              const active = fid === selected;
              return (
                <button
                  key={fid}
                  onClick={() => {
                    audioService.playClick();
                    setSelected(fid);
                  }}
                  className={`w-full text-left px-4 py-3 flex items-center justify-between transition-colors cursor-pointer ${
                    active ? 'bg-[#111111] text-[#FAFAF7]' : 'hover:bg-[#E8E4DA] text-[#111111]'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="font-mono-num text-[10px] font-bold opacity-55 w-5 shrink-0">
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                    <span
                      className="w-3 h-3 border border-current shrink-0"
                      style={{ backgroundColor: f.color }}
                    />
                    <div className="min-w-0">
                      <div className="font-display text-xs font-black uppercase tracking-tight truncate">
                        {tText(f.name, lang)}
                      </div>
                      <div className={`text-[10px] font-mono-num mt-0.5 ${active ? 'text-[#CCCCCC]' : 'text-[#525252]'}`}>
                        {fid} // {tText(f.capitalName, lang)} • {f.personnel.toLocaleString()} PERS
                      </div>
                    </div>
                  </div>
                  <span
                    className={`font-mono-num text-[9px] font-bold px-1.5 py-0.5 border shrink-0 ml-2 ${
                      active ? 'border-[#FAFAF7] text-[#FAFAF7]' : 'border-[#111111] text-[#111111]'
                    }`}
                  >
                    {f.blocId.replace('_', ' ')}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right 7 Columns: Swiss Editorial Dossier */}
        <div className="col-span-12 lg:col-span-7 flex flex-col justify-between overflow-y-auto bg-[#FAFAF7]">
          <div className="p-6 md:p-8 space-y-5">
            <div className="border-b-2 border-[#111111] pb-5">
              <div className="flex flex-wrap items-center gap-3 mb-2">
                <span className="w-5 h-5 border-2 border-[#111111]" style={{ backgroundColor: fac.color }} />
                <span className="font-mono-num text-xs font-bold uppercase tracking-[0.12em] text-[#525252]">
                  {fac.id} // {fac.tier.replace('_', ' ').toUpperCase()} // {tText(bloc.name, lang)}
                </span>
              </div>
              <h2 className="font-display text-2xl md:text-4xl font-black uppercase tracking-tight leading-none">
                {tText(fac.name, lang)}
              </h2>
              <div className="font-mono-num text-xs font-bold uppercase tracking-wider text-[#D92B2B] mt-2">
                CAPITAL: {tText(fac.capitalName, lang)} • REGIME: {fac.regime} • {ownedProvinceCount} PROVINCES
              </div>
              <p className="text-sm text-[#333333] mt-3 leading-relaxed max-w-2xl">
                {tText(fac.summary, lang)}
              </p>
            </div>

            {/* 4-Column Resource + Military Index Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-4 border-2 border-[#111111] divide-x divide-y sm:divide-y-0 sm:divide-x-2 divide-[#111111] bg-[#F4F2EC]">
              {[
                { label: UI_STRINGS.resources.industry, val: fac.startingResources.industry },
                { label: UI_STRINGS.resources.manpower, val: fac.startingResources.manpower },
                { label: UI_STRINGS.resources.oil, val: fac.startingResources.oil },
                { label: { en: '1935 Power Index', th: 'ดัชนีแสนยานุภาพ' }, val: fac.pwrIndx.toLocaleString() },
              ].map((r, i) => (
                <div key={i} className="p-3">
                  <div className="text-[9px] font-bold uppercase tracking-[0.12em] text-[#525252]">
                    {tText(r.label, lang)}
                  </div>
                  <div className="font-mono-num text-lg md:text-xl font-black mt-1">{r.val}</div>
                </div>
              ))}
            </div>

            {/* National Ideas */}
            <div>
              <div className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#525252] mb-2">
                NATIONAL IDEAS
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

            {chars.length > 0 && (
              <div>
                <div className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#525252] mb-2">
                  CANONICAL 1935 SPECIAL CHARACTERS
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
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Launch Bar */}
          <div className="border-t-2 border-[#111111] flex items-stretch justify-between bg-[#F4F2EC]">
            <div className="px-5 py-4 flex items-center text-xs">
              <span className="font-bold uppercase tracking-wider text-[#525252] mr-2">
                ABILITY:
              </span>
              <span className="font-bold">{tText(fac.specialAbility.name, lang)}</span>
            </div>
            <button
              onClick={() => {
                audioService.playOrder();
                startGrandCampaign(selected);
              }}
              className="px-6 md:px-8 py-4 bg-[#D92B2B] hover:bg-[#111111] text-[#FAFAF7] font-display text-xs md:text-sm font-black uppercase tracking-[0.1em] flex items-center gap-2 transition-colors cursor-pointer"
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
