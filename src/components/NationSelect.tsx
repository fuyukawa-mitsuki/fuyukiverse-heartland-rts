import React, { useMemo, useState } from 'react';
import { ArrowLeft, ArrowUpRight, Search } from 'lucide-react';
import { BLOCS, BlocId, FACTIONS, FactionId, FactionTier, PLAYABLE_FACTIONS } from '../data/factions';
import {
  getBuildingSpriteUrl,
  getFactionArtMeta,
  getFactionBuildingLabel,
  getFactionUnitLabel,
  getUnitSpriteUrl,
  isMajorArtFaction,
  resolveFactionArtSet,
} from '../data/factionSprites';
import { SPECIAL_CHARACTERS } from '../data/characters';
import { FACTION_PROVINCE_COUNTS } from '../data/worldStats';
import { UI_STRINGS, tText } from '../data/i18n';
import { sText } from '../data/strategicI18n';
import { useGameStore } from '../store/gameStore';
import { audioService } from '../services/audioService';

type TierFilter = 'all' | FactionTier;
type BlocFilter = 'all' | BlocId;

const BLOC_CHIPS: { id: BlocFilter; label: string }[] = [
  { id: 'all', label: 'ALL' },
  { id: 'ATO', label: 'ATO' },
  { id: 'IFN', label: 'IFN' },
  { id: 'EURASIAN_UNION', label: 'EU' },
  { id: 'TREATY_OF_ROME', label: 'ROME' },
  { id: 'AUF', label: 'AUF' },
  { id: 'NON_ALIGNED', label: 'IND' },
];

export const NationSelect: React.FC = () => {
  const { lang, toggleLang, goToScreen, startGrandCampaign } = useGameStore();
  const [selected, setSelected] = useState<FactionId>('GBR');
  const [tierFilter, setTierFilter] = useState<TierFilter>('all');
  const [blocFilter, setBlocFilter] = useState<BlocFilter>('all');
  const [query, setQuery] = useState('');

  const filteredFactions = useMemo(() => {
    const q = query.trim().toLowerCase();
    return PLAYABLE_FACTIONS.filter((fid) => {
      const f = FACTIONS[fid];
      if (tierFilter !== 'all' && f.tier !== tierFilter) return false;
      if (blocFilter !== 'all' && f.blocId !== blocFilter) return false;
      if (!q) return true;
      return (
        f.id.toLowerCase().includes(q) ||
        f.name.en.toLowerCase().includes(q) ||
        f.name.th.toLowerCase().includes(q) ||
        f.shortName.en.toLowerCase().includes(q) ||
        f.shortName.th.toLowerCase().includes(q) ||
        f.capitalName.en.toLowerCase().includes(q) ||
        f.capitalName.th.toLowerCase().includes(q) ||
        f.regime.toLowerCase().includes(q)
      );
    });
  }, [tierFilter, blocFilter, query]);

  const fac = FACTIONS[selected] ?? FACTIONS.GBR;
  const bloc = BLOCS[fac.blocId];
  const chars = SPECIAL_CHARACTERS.filter((c) => c.factionId === selected);
  const ownedProvinceCount = FACTION_PROVINCE_COUNTS[selected] ?? 0;

  return (
    <div className="h-[100dvh] w-full bg-[#F4F2EC] text-[#111111] flex flex-col overflow-hidden">
      {/* Swiss Header Bar */}
      <header className="h-12 shrink-0 border-b-2 border-[#111111] flex items-stretch justify-between bg-[#FAFAF7]">
        <div className="flex items-stretch min-w-0">
          <button
            onClick={() => {
              audioService.playClick();
              goToScreen('title');
            }}
            className="px-3 sm:px-4 border-r border-[#111111] hover:bg-[#111111] hover:text-[#FAFAF7] flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider cursor-pointer transition-colors shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
            <span className="hidden sm:inline">{tText(UI_STRINGS.back, lang)}</span>
          </button>
          <div className="px-3 sm:px-4 flex items-center gap-2.5 min-w-0">
            <span className="font-mono-num text-[10px] sm:text-xs font-bold px-1.5 py-0.5 bg-[#D92B2B] text-white shrink-0">
              {PLAYABLE_FACTIONS.length} NATIONS
            </span>
            <h1 className="font-display text-xs sm:text-sm font-black uppercase tracking-[0.06em] truncate">
              {lang === 'th' ? 'เลือกประเทศใดก็ได้ (1935)' : 'SELECT ANY NATION (1935)'}
            </h1>
          </div>
        </div>
        <button
          onClick={toggleLang}
          className="px-3 sm:px-4 border-l border-[#111111] hover:bg-[#111111] hover:text-[#FAFAF7] text-xs font-bold uppercase tracking-wider cursor-pointer transition-colors shrink-0"
        >
          {lang === 'en' ? 'EN / ไทย' : 'ไทย / EN'}
        </button>
      </header>

      {/* Main Split: Stacked cleanly on mobile, 12-column split on desktop */}
      <div className="flex-1 flex flex-col lg:grid lg:grid-cols-12 overflow-hidden">
        {/* Left 5 Columns: Search + Tier Filter + Bloc Filter + All 54 Playable Nations */}
        <div className="h-[40dvh] lg:h-auto lg:col-span-5 border-b-2 lg:border-b-0 lg:border-r-2 border-[#111111] flex flex-col overflow-hidden bg-[#F4F2EC]">
          <div className="p-2.5 sm:p-3 border-b-2 border-[#111111] bg-[#FAFAF7] space-y-2 shrink-0">
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[#525252]" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={sText('searchNations', lang)}
                className="w-full pl-8 pr-3 py-1.5 border border-[#111111] bg-[#F4F2EC] font-mono-num text-xs text-[#111111] focus:outline-none"
              />
            </div>

            {/* Tier Tabs */}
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

            {/* Bloc Filter Chips */}
            <div className="flex flex-wrap gap-1">
              {BLOC_CHIPS.map((chip) => {
                const active = blocFilter === chip.id;
                const dotColor = chip.id !== 'all' ? BLOCS[chip.id].color : null;
                return (
                  <button
                    key={chip.id}
                    onClick={() => setBlocFilter(chip.id)}
                    className={`px-2 py-1 border border-[#111111] font-mono-num text-[9px] font-bold uppercase flex items-center gap-1 cursor-pointer transition-colors ${
                      active ? 'bg-[#1B3B6F] text-[#FAFAF7]' : 'bg-[#F4F2EC] hover:bg-[#E8E4DA]'
                    }`}
                  >
                    {dotColor && (
                      <span
                        className="w-2 h-2 border border-current shrink-0"
                        style={{ backgroundColor: dotColor }}
                      />
                    )}
                    <span>{chip.label}</span>
                  </button>
                );
              })}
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
                  className={`w-full text-left px-3.5 py-2.5 sm:py-3 flex items-center justify-between transition-colors cursor-pointer ${
                    active ? 'bg-[#111111] text-[#FAFAF7]' : 'hover:bg-[#E8E4DA] text-[#111111]'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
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
                      <div className={`text-[10px] font-mono-num mt-0.5 truncate ${active ? 'text-[#CCCCCC]' : 'text-[#525252]'}`}>
                        #{f.military.rank} {fid} • {f.military.totalInfantryDivs} DIV • {f.military.tanks.toLocaleString()} TNK • {f.military.aircraft.toLocaleString()} AIR
                      </div>
                    </div>
                  </div>
                  <span
                    className={`font-mono-num text-[9px] font-bold px-1.5 py-0.5 border shrink-0 ml-2 ${
                      active ? 'border-[#FAFAF7] text-[#FAFAF7]' : 'border-[#111111] text-[#111111]'
                    }`}
                  >
                    {f.blocId.replace(/_/g, ' ')}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right 7 Columns: Swiss Editorial Dossier + Sticky Launch Bar */}
        <div className="flex-1 lg:col-span-7 flex flex-col justify-between overflow-hidden bg-[#FAFAF7]">
          <div className="flex-1 overflow-y-auto p-4 sm:p-6 md:p-8 space-y-5">
            <div className="border-b-2 border-[#111111] pb-4">
              <div className="flex flex-wrap items-center gap-2.5 mb-2">
                <span className="w-4 h-4 sm:w-5 sm:h-5 border-2 border-[#111111]" style={{ backgroundColor: fac.color }} />
                <span className="font-mono-num text-[10px] sm:text-xs font-bold uppercase tracking-[0.12em] text-[#525252]">
                  RANK #{fac.military.rank} // {fac.id} // {fac.tier.replace(/_/g, ' ').toUpperCase()} // {tText(bloc.name, lang)}
                </span>
              </div>
              <h2 className="font-display text-xl sm:text-2xl md:text-4xl font-black uppercase tracking-tight leading-none">
                {tText(fac.name, lang)}
              </h2>
              <div className="font-mono-num text-[11px] sm:text-xs font-bold uppercase tracking-wider text-[#D92B2B] mt-2">
                CAPITAL: {tText(fac.capitalName, lang)} • REGIME: {fac.regime} • {ownedProvinceCount} PROVINCES
              </div>
              <p className="text-xs sm:text-sm text-[#333333] mt-2.5 leading-relaxed max-w-2xl">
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
                <div key={i} className="p-2.5 sm:p-3">
                  <div className="text-[9px] font-bold uppercase tracking-[0.12em] text-[#525252]">
                    {tText(r.label, lang)}
                  </div>
                  <div className="font-mono-num text-base sm:text-xl font-black mt-0.5">{r.val}</div>
                </div>
              ))}
            </div>

            {/* 1935 Canonical Military Order of Battle (Military Equipment Sheet) */}
            <div className="border-2 border-[#111111] bg-[#FAFAF7]" data-testid="nation-oob-panel">
              <div className="px-3 py-1.5 bg-[#111111] text-[#FAFAF7] flex items-center justify-between font-mono-num text-[10px] font-bold uppercase tracking-[0.14em]">
                <span>{lang === 'th' ? 'กำลังรบประจำการปี 1935 (ตามตารางยุทโธปกรณ์)' : '1935 ORDER OF BATTLE // CANONICAL FORCES'}</span>
                <span className="text-[#F59E0B]">
                  {fac.military.corpsCount} {lang === 'th' ? 'กองทัพหน้า' : 'FRONTIER CORPS'}
                </span>
              </div>
              <div className="grid grid-cols-3 sm:grid-cols-6 divide-x divide-y sm:divide-y-0 divide-[#111111] bg-[#F4F2EC] font-mono-num">
                {[
                  {
                    lbl: lang === 'th' ? 'กองพล' : 'DIVISIONS',
                    val: `${fac.military.totalInfantryDivs}`,
                    sub: `${fac.military.armyDivisions} REG`,
                  },
                  {
                    lbl: lang === 'th' ? 'รถถัง' : 'TANKS',
                    val: fac.military.tanks.toLocaleString(),
                    sub: `${fac.military.totalArmorBattalions} ARM BN`,
                  },
                  {
                    lbl: lang === 'th' ? 'เครื่องบิน' : 'AIRCRAFT',
                    val: fac.military.aircraft.toLocaleString(),
                    sub: `${fac.military.totalAirWings} WINGS`,
                  },
                  {
                    lbl: lang === 'th' ? 'เรือรบ' : 'NAVY',
                    val: String(fac.military.navyVessels),
                    sub: lang === 'th' ? 'ลำ' : 'VESSELS',
                  },
                  {
                    lbl: lang === 'th' ? 'ยานยนต์' : 'MOTORIZED',
                    val: `${Math.round(fac.military.motorizedSupply * 100)}%`,
                    sub: lang === 'th' ? 'ส่งกำลัง' : 'SUPPLY',
                  },
                  {
                    lbl: lang === 'th' ? 'กำลังสำรอง' : 'RESERVES',
                    val:
                      fac.military.maxReserves >= 1_000_000
                        ? `${(fac.military.maxReserves / 1_000_000).toFixed(1)}M`
                        : `${Math.round(fac.military.maxReserves / 1_000)}K`,
                    sub: lang === 'th' ? 'สูงสุด' : 'MAX POOL',
                  },
                ].map((cell) => (
                  <div key={cell.lbl} className="p-2">
                    <div className="text-[8px] font-bold uppercase tracking-wider text-[#525252]">
                      {cell.lbl}
                    </div>
                    <div className="text-sm font-black text-[#111111] leading-tight mt-0.5">
                      {cell.val}
                    </div>
                    <div className="text-[8px] font-bold text-[#1B3B6F]">{cell.sub}</div>
                  </div>
                ))}
              </div>
            </div>

            {/* 1935 Faction Arsenal & Architecture Preview Strip */}
            {(() => {
              const artSet = resolveFactionArtSet(selected);
              const artMeta = getFactionArtMeta(selected);
              const isUnique = isMajorArtFaction(selected);
              const previewItems: Array<{ key: string; src: string; label: string; category: string }> = [
                {
                  key: 'hq',
                  src: getBuildingSpriteUrl(selected, 'hq'),
                  label: tText(getFactionBuildingLabel(selected, 'hq') ?? { en: 'Base HQ', th: 'ฐานบัญชาการ' }, lang),
                  category: 'HQ',
                },
                {
                  key: 'barracks',
                  src: getBuildingSpriteUrl(selected, 'barracks'),
                  label: tText(getFactionBuildingLabel(selected, 'barracks') ?? { en: 'Barracks', th: 'ค่ายทหาร' }, lang),
                  category: 'BLD',
                },
                {
                  key: 'foundry',
                  src: getBuildingSpriteUrl(selected, 'armor_foundry'),
                  label: tText(getFactionBuildingLabel(selected, 'armor_foundry') ?? { en: 'Armor Foundry', th: 'โรงหล่อเกราะ' }, lang),
                  category: 'BLD',
                },
                {
                  key: 'infantry',
                  src: getUnitSpriteUrl(selected, 'infantry'),
                  label: tText(getFactionUnitLabel(selected, 'infantry') ?? { en: 'Rifle Squad', th: 'ทหารราบ' }, lang),
                  category: 'INF',
                },
                {
                  key: 'tank',
                  src: getUnitSpriteUrl(selected, 'medium_tank'),
                  label: tText(getFactionUnitLabel(selected, 'medium_tank') ?? { en: 'Medium Tank', th: 'รถถังกลาง' }, lang),
                  category: 'ARM',
                },
                {
                  key: 'artillery',
                  src: getUnitSpriteUrl(selected, 'artillery'),
                  label: tText(getFactionUnitLabel(selected, 'artillery') ?? { en: 'Field Howitzer', th: 'ปืนใหญ่สนาม' }, lang),
                  category: 'ART',
                },
              ];
              return (
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                    <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#525252]">
                      {lang === 'th' ? 'คลังยุทโธปกรณ์และสถาปัตยกรรม 1935' : '1935 ARSENAL & ARCHITECTURE'}
                    </span>
                    <span className="font-mono-num text-[9px] font-bold uppercase px-1.5 py-0.5 border border-[#111111] bg-[#F4F2EC]">
                      {isUnique
                        ? (artMeta ? tText(artMeta.kitBadge, lang) : `${artSet} UNIQUE KIT`)
                        : `${artSet} DOCTRINE KIT`}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                    {previewItems.map((item) => (
                      <div
                        key={item.key}
                        className="border border-[#111111] bg-[#F4F2EC] p-1.5 flex flex-col items-center text-center"
                        title={item.label}
                      >
                        <div className="w-full flex items-center justify-between text-[8px] font-mono-num font-bold text-[#525252] mb-0.5">
                          <span>{item.category}</span>
                          <span>{artSet}</span>
                        </div>
                        <img
                          src={item.src}
                          alt={item.label}
                          className="w-12 h-12 object-contain"
                          loading="lazy"
                        />
                        <div className="font-mono-num text-[8px] font-bold uppercase leading-tight mt-1 line-clamp-2">
                          {item.label}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })()}

            {/* National Ideas */}
            <div>
              <div className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#525252] mb-2">
                NATIONAL IDEAS
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {fac.ideas.map((idea) => (
                  <div key={idea.id} className="p-3 border border-[#111111] bg-[#F4F2EC]">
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
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {chars.map((ch) => (
                    <div key={ch.id} className="p-3 border border-[#111111] bg-[#FAFAF7]">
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

          {/* Sticky Launch Bar */}
          <div className="shrink-0 border-t-2 border-[#111111] flex items-stretch justify-between bg-[#F4F2EC]">
            <div className="px-3 sm:px-5 py-3 flex items-center text-[11px] sm:text-xs min-w-0">
              <span className="font-bold uppercase tracking-wider text-[#525252] mr-2 hidden sm:inline">
                ABILITY:
              </span>
              <span className="font-bold truncate">{tText(fac.specialAbility.name, lang)}</span>
            </div>
            <button
              onClick={() => {
                audioService.playOrder();
                startGrandCampaign(selected);
              }}
              className="px-5 sm:px-8 py-3.5 bg-[#D92B2B] hover:bg-[#111111] text-[#FAFAF7] font-display text-xs sm:text-sm font-black uppercase tracking-[0.1em] flex items-center gap-2 transition-colors cursor-pointer shrink-0"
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
