import React, { useState } from 'react';
import { ArrowLeft, Play, Shield, Sparkles, Users } from 'lucide-react';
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
    <div className="h-screen w-screen bg-[#090e18] text-slate-100 flex flex-col overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800 bg-[#0d1422]">
        <div className="flex items-center gap-4">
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
          <div>
            <h1 className="font-display text-xl font-bold text-amber-200 tracking-wide">
              {tText(UI_STRINGS.selectNation, lang)}
            </h1>
            <p className="text-xs text-slate-400">
              {lang === 'th'
                ? '1 มกราคม 1935 — FuyukiVerse A003 Season 6 (Codename RRR)'
                : '1 January 1935 — FuyukiVerse A003 Season 6 (Codename RRR)'}
            </p>
          </div>
        </div>
        <button
          onClick={toggleLang}
          className="px-3 py-1.5 rounded border border-amber-500/40 bg-slate-900 text-amber-200 text-xs font-semibold cursor-pointer"
        >
          {lang === 'en' ? 'EN / ไทย' : 'ไทย / EN'}
        </button>
      </div>

      {/* Body */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 overflow-hidden">
        {/* Left: 8 Great Powers Grid */}
        <div className="lg:col-span-5 p-5 overflow-y-auto border-r border-slate-800/80 grid grid-cols-1 sm:grid-cols-2 gap-3 content-start">
          {PLAYABLE_FACTIONS.map((fid) => {
            const f = FACTIONS[fid];
            const b = BLOCS[f.blocId];
            const active = fid === selected;
            return (
              <button
                key={fid}
                onClick={() => {
                  audioService.playClick();
                  setSelected(fid);
                }}
                className={`text-left p-4 rounded-xl border transition cursor-pointer ${
                  active
                    ? 'border-amber-400 bg-amber-950/30 shadow-lg shadow-amber-900/20'
                    : 'border-slate-800 bg-slate-900/70 hover:border-slate-600'
                }`}
              >
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-2xl">{f.flagEmoji}</span>
                  <span
                    className="text-[10px] font-bold px-2 py-0.5 rounded-full"
                    style={{ backgroundColor: `${b.color}25`, color: b.color, border: `1px solid ${b.color}55` }}
                  >
                    {f.blocId.replace('_', ' ')}
                  </span>
                </div>
                <div className="font-bold text-sm text-amber-100 leading-snug">
                  {tText(f.name, lang)}
                </div>
                <div className="text-[11px] text-slate-400 mt-1">
                  ★ {tText(f.capitalName, lang)}
                </div>
              </button>
            );
          })}
        </div>

        {/* Right: Dossier Inspector */}
        <div className="lg:col-span-7 p-6 overflow-y-auto flex flex-col justify-between bg-[#0b111d]">
          <div className="space-y-5">
            <div className="flex items-start justify-between gap-4 border-b border-slate-800 pb-4">
              <div>
                <div className="flex items-center gap-3">
                  <span className="text-4xl">{fac.flagEmoji}</span>
                  <div>
                    <h2 className="font-display text-2xl font-bold text-amber-100">
                      {tText(fac.name, lang)}
                    </h2>
                    <div className="text-xs text-amber-400/90 font-medium mt-0.5">
                      {tText(fac.leader, lang)} • {tText(bloc.name, lang)}
                    </div>
                  </div>
                </div>
                <p className="text-sm text-slate-300 mt-3 leading-relaxed">
                  {tText(fac.summary, lang)}
                </p>
              </div>
            </div>

            {/* Starting Resources */}
            <div className="grid grid-cols-4 gap-3">
              {[
                { label: UI_STRINGS.resources.industry, val: fac.startingResources.industry, col: 'text-amber-300' },
                { label: UI_STRINGS.resources.manpower, val: fac.startingResources.manpower, col: 'text-emerald-300' },
                { label: UI_STRINGS.resources.oil, val: fac.startingResources.oil, col: 'text-sky-300' },
                { label: UI_STRINGS.resources.politicalPower, val: fac.startingResources.politicalPower, col: 'text-purple-300' },
              ].map((r, i) => (
                <div key={i} className="p-3 rounded-lg bg-slate-900/90 border border-slate-800">
                  <div className="text-[11px] text-slate-400">{tText(r.label, lang)}</div>
                  <div className={`font-mono-num text-lg font-bold mt-0.5 ${r.col}`}>{r.val}</div>
                </div>
              ))}
            </div>

            {/* National Ideas */}
            <div>
              <h3 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-300 mb-2.5">
                <Sparkles className="w-4 h-4" />
                {lang === 'th' ? 'แนวคิดประจำชาติ (National Ideas)' : 'National Ideas'}
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {fac.ideas.map((idea) => (
                  <div key={idea.id} className="p-3 rounded-lg bg-slate-900/80 border border-slate-800">
                    <div className="font-semibold text-sm text-amber-100">{tText(idea.name, lang)}</div>
                    <p className="text-xs text-slate-400 mt-1">{tText(idea.description, lang)}</p>
                  </div>
                ))}
              </div>
            </div>

            {/* Special Characters */}
            <div>
              <h3 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-sky-300 mb-2.5">
                <Users className="w-4 h-4" />
                {lang === 'th' ? 'บุคคลสำคัญเฉพาะเรื่อง (1935)' : 'Canonical 1935 Special Characters'}
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {chars.map((ch) => (
                  <div key={ch.id} className="p-3 rounded-lg bg-slate-900/80 border border-slate-800">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-sm text-white">{tText(ch.name, lang)}</span>
                      <span className="text-[10px] px-2 py-0.5 rounded bg-sky-950 text-sky-300 border border-sky-800/60">
                        {ch.tag}
                      </span>
                    </div>
                    <div className="text-[11px] text-amber-300/90 mt-0.5">{tText(ch.bonusSummary, lang)}</div>
                    <p className="text-[11px] text-slate-400 mt-1">{tText(ch.bio, lang)}</p>
                  </div>
                ))}
              </div>
            </div>

            {/* Tactical Ability */}
            <div className="p-3.5 rounded-lg bg-amber-950/20 border border-amber-500/30 flex items-center gap-3">
              <Shield className="w-5 h-5 text-amber-400 shrink-0" />
              <div>
                <div className="text-xs font-bold text-amber-200">
                  {lang === 'th' ? 'ความสามารถยุทธวิธี:' : 'Isometric Battle Ability:'}{' '}
                  {tText(fac.specialAbility.name, lang)}
                </div>
                <div className="text-xs text-slate-300">{tText(fac.specialAbility.description, lang)}</div>
              </div>
            </div>
          </div>

          <div className="pt-5 mt-5 border-t border-slate-800 flex justify-end">
            <button
              onClick={() => {
                audioService.playOrder();
                startGrandCampaign(selected);
              }}
              className="flex items-center gap-2.5 px-7 py-3.5 rounded-lg bg-gradient-to-r from-amber-600 to-amber-500 hover:from-amber-500 hover:to-amber-400 text-slate-950 font-bold text-sm tracking-wide shadow-lg cursor-pointer"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>{tText(UI_STRINGS.startCampaign, lang)}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
