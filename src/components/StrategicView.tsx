import React, { useEffect, useRef, useState } from 'react';
import {
  Pause,
  Play,
  FastForward,
  Factory,
  Users,
  Fuel,
  Crown,
  FlaskConical,
  Handshake,
  Save,
  Home,
  Languages,
  Volume2,
  VolumeX,
  Shield,
  Plane,
  Swords,
  Download,
} from 'lucide-react';
import { BLOCS, FACTIONS, FactionId, PLAYABLE_FACTIONS } from '../data/factions';
import { SPECIAL_CHARACTERS } from '../data/characters';
import { TECH_TREE, TechBranch } from '../data/techTree';
import { WORLD_PROVINCES } from '../data/worldMap';
import { UI_STRINGS, tText } from '../data/i18n';
import { useGameStore } from '../store/gameStore';
import { formatCampaignDate } from '../engine/strategic/types';
import {
  applyBattleOutcomeToStrategic,
  buildInProvince,
  getFactionDailyIncome,
  getRelation,
  orderArmyMove,
  performDiplomacyAction,
  recruitDivision,
  resolveEventChoice,
  startResearch,
  tickStrategic,
} from '../engine/strategic/strategicEngine';
import { runStrategicAI } from '../engine/strategic/strategicAI';
import { calculateAutoResolve } from '../engine/strategic/autoResolve';
import { StrategicMapMode, StrategicMapRenderer } from '../renderers/StrategicMapRenderer';
import { audioService } from '../services/audioService';
import { saveCampaignToSlot, serializeCampaignJson } from '../services/saveService';
import { EventModal } from './EventModal';
import { BattlePromptModal } from './BattlePromptModal';

type LeftPanel = null | 'tech' | 'diplomacy' | 'characters' | 'save';

export const StrategicView: React.FC = () => {
  const {
    strategic,
    lang,
    toggleLang,
    muted,
    setMuted,
    selectedProvinceId,
    selectedArmyId,
    mapMode,
    rev,
    setSelectedProvince,
    setSelectedArmy,
    setMapMode,
    bumpRev,
    enterPendingIsometricBattle,
    goToScreen,
  } = useGameStore();

  const mountRef = useRef<HTMLDivElement | null>(null);
  const rendererRef = useRef<StrategicMapRenderer | null>(null);
  const [leftPanel, setLeftPanel] = useState<LeftPanel>(null);
  const [saveName, setSaveName] = useState('');
  const [saveNotice, setSaveNotice] = useState<string | null>(null);

  // Initialize PixiJS Strategic Map Renderer
  useEffect(() => {
    const el = mountRef.current;
    if (!el || !strategic) return;

    const renderer = new StrategicMapRenderer({
      onSelectProvince: (pid) => {
        audioService.playClick();
        useGameStore.getState().setSelectedProvince(pid);
      },
      onSelectArmy: (aid) => {
        audioService.playClick();
        useGameStore.getState().setSelectedArmy(aid);
      },
      onOrderArmyMove: (aid, targetPid) => {
        const st = useGameStore.getState().strategic;
        if (!st) return;
        const ok = orderArmyMove(st, aid, targetPid);
        if (ok) {
          audioService.playOrder();
          useGameStore.getState().setSelectedArmy(null);
          useGameStore.getState().bumpRev();
        }
      },
    });
    rendererRef.current = renderer;

    renderer.init(el).then(() => {
      const store = useGameStore.getState();
      if (store.strategic) {
        renderer.syncState(
          store.strategic,
          store.selectedProvinceId,
          store.selectedArmyId,
          store.mapMode,
          store.lang
        );
      }
    });

    return () => {
      renderer.destroy();
      rendererRef.current = null;
    };
  }, []);

  // Sync renderer whenever state/selection/mapMode/lang updates
  useEffect(() => {
    if (rendererRef.current && strategic) {
      rendererRef.current.syncState(strategic, selectedProvinceId, selectedArmyId, mapMode, lang);
    }
  }, [strategic, selectedProvinceId, selectedArmyId, mapMode, lang, rev]);

  // Real-time strategic simulation loop
  useEffect(() => {
    let rafId = 0;
    let lastTime = performance.now();
    let aiAccum = 0;
    let hudAccum = 0;

    const frame = (now: number) => {
      const dt = Math.min(0.1, (now - lastTime) / 1000);
      lastTime = now;

      const store = useGameStore.getState();
      const st = store.strategic;
      if (st && st.speed > 0 && !st.activeEvent && !st.pendingBattle) {
        const hadEvent = Boolean(st.activeEvent);
        const hadBattle = Boolean(st.pendingBattle);
        // 1x = ~1.2 game days/sec, 2x = 2.4, 4x = 4.8
        const dtDays = dt * st.speed * 1.2;
        tickStrategic(st, dtDays);

        aiAccum += dtDays;
        if (aiAccum >= 3) {
          aiAccum = 0;
          runStrategicAI(st);
        }

        if ((!hadEvent && st.activeEvent) || (!hadBattle && st.pendingBattle)) {
          audioService.playAlert();
          store.bumpRev();
        }

        hudAccum += dt;
        if (hudAccum >= 0.15) {
          hudAccum = 0;
          store.bumpRev();
        }
      }

      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(rafId);
  }, []);

  if (!strategic) return null;

  const playerFac = strategic.factions[strategic.playerFaction];
  const playerDef = FACTIONS[strategic.playerFaction];
  const income = getFactionDailyIncome(strategic, strategic.playerFaction);
  const selectedProv = selectedProvinceId ? strategic.provinces[selectedProvinceId] : null;
  const selectedProvTpl = selectedProvinceId
    ? WORLD_PROVINCES.find((p) => p.id === selectedProvinceId) ?? null
    : null;
  const provArmies = selectedProvinceId
    ? strategic.armies.filter((a) => a.provinceId === selectedProvinceId)
    : [];

  const setSpeed = (sp: 0 | 1 | 2 | 4) => {
    audioService.playClick();
    strategic.speed = sp;
    bumpRev();
  };

  const handleAutoResolve = () => {
    const pb = strategic.pendingBattle;
    if (!pb) return;
    const atk = strategic.armies.find((a) => a.id === pb.attackerArmyId);
    const def = (pb.defenderArmyId ? strategic.armies.find((a) => a.id === pb.defenderArmyId) : null) ?? null;
    if (!atk) return;
    const res = calculateAutoResolve(
      strategic,
      atk,
      def,
      pb.defenderFaction,
      pb.biome,
      pb.fortLevel,
      Math.random()
    );
    applyBattleOutcomeToStrategic(
      strategic,
      pb.provinceId,
      pb.attackerArmyId,
      pb.defenderArmyId,
      res.winner,
      res.attackerRemaining,
      res.defenderRemaining
    );
    audioService.playExplosion();
    bumpRev();
  };

  const handleExportJson = () => {
    const json = serializeCampaignJson(strategic);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `fuyukiverse_${strategic.playerFaction}_day${Math.floor(strategic.day)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#0b1626] select-none">
      {/* PixiJS World Map Canvas */}
      <div ref={mountRef} className="absolute inset-0" />

      {/* TOP WAR-ROOM BAR */}
      <div className="absolute top-0 left-0 right-0 z-20 h-14 px-4 bg-[#0c121e]/92 backdrop-blur-md border-b border-amber-500/30 flex items-center justify-between gap-4">
        {/* Nation Badge */}
        <div className="flex items-center gap-3">
          <span className="text-2xl">{playerDef.flagEmoji}</span>
          <div>
            <div className="text-xs font-bold text-amber-200 leading-tight">
              {tText(playerDef.shortName, lang)}
            </div>
            <div className="text-[10px] text-slate-400">
              {tText(BLOCS[playerFac.blocId].name, lang).split('(')[0]}
            </div>
          </div>
        </div>

        {/* 4 Resources */}
        <div className="flex items-center gap-4 text-xs font-mono-num">
          <div className="flex items-center gap-1.5" title={tText(UI_STRINGS.resources.industry, lang)}>
            <Factory className="w-4 h-4 text-amber-400" />
            <span className="font-bold text-amber-100">{Math.floor(playerFac.resources.industry)}</span>
            <span className="text-[10px] text-emerald-400">+{income.industry}/d</span>
          </div>
          <div className="flex items-center gap-1.5" title={tText(UI_STRINGS.resources.manpower, lang)}>
            <Users className="w-4 h-4 text-emerald-400" />
            <span className="font-bold text-emerald-100">{Math.floor(playerFac.resources.manpower)}</span>
            <span className="text-[10px] text-emerald-400">+{income.manpower}/d</span>
          </div>
          <div className="flex items-center gap-1.5" title={tText(UI_STRINGS.resources.oil, lang)}>
            <Fuel className="w-4 h-4 text-sky-400" />
            <span className="font-bold text-sky-100">{Math.floor(playerFac.resources.oil)}</span>
            <span className="text-[10px] text-emerald-400">+{income.oil}/d</span>
          </div>
          <div className="flex items-center gap-1.5" title={tText(UI_STRINGS.resources.politicalPower, lang)}>
            <Crown className="w-4 h-4 text-purple-400" />
            <span className="font-bold text-purple-100">{Math.floor(playerFac.resources.politicalPower)}</span>
            <span className="text-[10px] text-emerald-400">+{income.politicalPower}/d</span>
          </div>
        </div>

        {/* Date & Speed Controls */}
        <div className="flex items-center gap-2">
          <div className="px-3 py-1 rounded bg-slate-900 border border-slate-700 font-mono-num text-xs font-bold text-amber-200 min-w-[118px] text-center">
            {formatCampaignDate(strategic.day, lang)}
          </div>
          <div className="flex items-center rounded bg-slate-900 border border-slate-700 overflow-hidden">
            <button
              onClick={() => setSpeed(0)}
              className={`px-2 py-1.5 cursor-pointer ${strategic.speed === 0 ? 'bg-amber-600 text-slate-950' : 'text-slate-300 hover:bg-slate-800'}`}
              title="Pause"
            >
              <Pause className="w-3.5 h-3.5" />
            </button>
            {([1, 2, 4] as const).map((sp) => (
              <button
                key={sp}
                onClick={() => setSpeed(sp)}
                className={`px-2 py-1 text-[11px] font-bold font-mono-num cursor-pointer ${
                  strategic.speed === sp ? 'bg-amber-600 text-slate-950' : 'text-slate-300 hover:bg-slate-800'
                }`}
              >
                {sp === 4 ? <FastForward className="w-3.5 h-3.5 inline" /> : `${sp}x`}
              </button>
            ))}
          </div>

          <button
            onClick={() => {
              audioService.playClick();
              toggleLang();
            }}
            className="p-1.5 rounded bg-slate-900 border border-slate-700 text-amber-200 hover:bg-slate-800 cursor-pointer"
            title="Switch EN / TH"
          >
            <Languages className="w-4 h-4" />
          </button>
          <button
            onClick={() => setMuted(audioService.toggleMute())}
            className="p-1.5 rounded bg-slate-900 border border-slate-700 text-slate-300 hover:bg-slate-800 cursor-pointer"
          >
            {muted ? <VolumeX className="w-4 h-4 text-rose-400" /> : <Volume2 className="w-4 h-4 text-emerald-400" />}
          </button>
          <button
            onClick={() => goToScreen('title')}
            className="p-1.5 rounded bg-slate-900 border border-slate-700 text-slate-300 hover:bg-slate-800 cursor-pointer"
            title="Title Menu"
          >
            <Home className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* LEFT SIDEBAR NAVIGATION */}
      <div className="absolute top-18 left-3 z-20 flex flex-col gap-2">
        {(
          [
            { id: 'tech', icon: FlaskConical, label: UI_STRINGS.panels.technology },
            { id: 'diplomacy', icon: Handshake, label: UI_STRINGS.panels.diplomacy },
            { id: 'characters', icon: Users, label: UI_STRINGS.panels.characters },
            { id: 'save', icon: Save, label: UI_STRINGS.panels.saveLoad },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = leftPanel === item.id;
          return (
            <button
              key={item.id}
              onClick={() => {
                audioService.playClick();
                setLeftPanel(active ? null : item.id);
              }}
              className={`flex items-center gap-2 px-3 py-2.5 rounded-lg border text-xs font-semibold transition cursor-pointer ${
                active
                  ? 'border-amber-400 bg-amber-950/85 text-amber-100'
                  : 'border-slate-700/80 bg-[#0d1422]/90 text-slate-200 hover:border-slate-500'
              }`}
            >
              <Icon className="w-4 h-4 text-amber-400" />
              <span>{tText(item.label, lang)}</span>
            </button>
          );
        })}
      </div>

      {/* LEFT DRAWER CONTENT */}
      {leftPanel && (
        <div className="absolute top-18 left-44 z-20 w-96 max-h-[calc(100vh-110px)] overflow-y-auto rounded-xl border border-amber-500/35 bg-[#0d1422]/95 backdrop-blur-md p-4 shadow-2xl">
          {leftPanel === 'tech' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                <h3 className="font-display text-sm font-bold text-amber-200">
                  {tText(UI_STRINGS.panels.technology, lang)}
                </h3>
                {playerFac.activeResearch && (
                  <span className="text-[11px] font-mono-num text-sky-300">
                    {Math.round(
                      (playerFac.activeResearch.progressDays / playerFac.activeResearch.totalDays) * 100
                    )}
                    %
                  </span>
                )}
              </div>

              {(['land', 'air_naval', 'hard_tech', 'soft_tech'] as TechBranch[]).map((branch) => (
                <div key={branch} className="space-y-1.5">
                  <div className="text-[11px] uppercase font-bold text-slate-400 tracking-wider">
                    {branch.replace('_', ' ')}
                  </div>
                  {TECH_TREE.filter((t) => t.branch === branch).map((tech) => {
                    const unlocked = playerFac.unlockedTechs.includes(tech.id);
                    const researching = playerFac.activeResearch?.techId === tech.id;
                    const prereqOk = !tech.prereq || playerFac.unlockedTechs.includes(tech.prereq);
                    return (
                      <div
                        key={tech.id}
                        className={`p-2.5 rounded-lg border text-xs ${
                          unlocked
                            ? 'border-emerald-600/60 bg-emerald-950/30'
                            : researching
                              ? 'border-sky-400 bg-sky-950/40'
                              : 'border-slate-800 bg-slate-900/80'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-amber-100">{tText(tech.name, lang)}</span>
                          {unlocked ? (
                            <span className="text-[10px] text-emerald-400 font-bold">✓</span>
                          ) : researching ? (
                            <span className="text-[10px] text-sky-300 font-mono-num">
                              {Math.ceil(playerFac.activeResearch!.totalDays - playerFac.activeResearch!.progressDays)}d
                            </span>
                          ) : (
                            <button
                              disabled={!prereqOk || Boolean(playerFac.activeResearch)}
                              onClick={() => {
                                if (startResearch(strategic, strategic.playerFaction, tech.id)) {
                                  audioService.playOrder();
                                  bumpRev();
                                }
                              }}
                              className="px-2 py-0.5 rounded bg-amber-600 hover:bg-amber-500 disabled:opacity-35 text-slate-950 font-bold text-[10px] cursor-pointer"
                            >
                              {tech.costIC} IC / {tech.costPP} PP
                            </button>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-400 mt-1">{tText(tech.description, lang)}</p>
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          )}

          {leftPanel === 'diplomacy' && (
            <div className="space-y-2.5">
              <h3 className="font-display text-sm font-bold text-amber-200 border-b border-slate-800 pb-2">
                {tText(UI_STRINGS.panels.diplomacy, lang)}
              </h3>
              {(Object.keys(FACTIONS) as FactionId[])
                .filter((fid) => fid !== strategic.playerFaction)
                .map((fid) => {
                  const f = FACTIONS[fid];
                  const rel = getRelation(strategic, strategic.playerFaction, fid);
                  return (
                    <div
                      key={fid}
                      className="p-2.5 rounded-lg border border-slate-800 bg-slate-900/85 space-y-2"
                    >
                      <div className="flex items-center justify-between">
                        <div className="text-xs font-bold text-slate-100">
                          {f.flagEmoji} {tText(f.shortName, lang)}
                          <span className="ml-1.5 text-[10px] text-slate-400">
                            ({strategic.factions[fid].blocId.replace('_', ' ')})
                          </span>
                        </div>
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                            rel === 'war'
                              ? 'bg-rose-950 text-rose-300 border border-rose-700'
                              : rel === 'ally'
                                ? 'bg-emerald-950 text-emerald-300 border border-emerald-700'
                                : 'bg-slate-800 text-slate-300'
                          }`}
                        >
                          {rel === 'war'
                            ? tText(UI_STRINGS.diplomacy.atWar, lang)
                            : rel === 'ally'
                              ? tText(UI_STRINGS.diplomacy.allied, lang)
                              : tText(UI_STRINGS.diplomacy.neutral, lang)}
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {rel !== 'war' && (
                          <button
                            onClick={() => {
                              if (performDiplomacyAction(strategic, strategic.playerFaction, fid, 'declare_war')) {
                                audioService.playAlert();
                                bumpRev();
                              }
                            }}
                            className="px-2 py-1 rounded bg-rose-700/80 hover:bg-rose-600 text-[10px] font-bold text-white cursor-pointer"
                          >
                            {tText(UI_STRINGS.diplomacy.declareWar, lang)} (25 PP)
                          </button>
                        )}
                        {rel === 'war' && (
                          <button
                            onClick={() => {
                              if (performDiplomacyAction(strategic, strategic.playerFaction, fid, 'offer_peace')) {
                                audioService.playOrder();
                                bumpRev();
                              }
                            }}
                            className="px-2 py-1 rounded bg-sky-700/80 hover:bg-sky-600 text-[10px] font-bold text-white cursor-pointer"
                          >
                            {tText(UI_STRINGS.diplomacy.offerPeace, lang)} (40 PP)
                          </button>
                        )}
                        {rel === 'neutral' && (
                          <button
                            onClick={() => {
                              if (performDiplomacyAction(strategic, strategic.playerFaction, fid, 'invite_bloc')) {
                                audioService.playOrder();
                                bumpRev();
                              }
                            }}
                            className="px-2 py-1 rounded bg-emerald-700/80 hover:bg-emerald-600 text-[10px] font-bold text-white cursor-pointer"
                          >
                            {tText(UI_STRINGS.diplomacy.inviteBloc, lang)} (60 PP)
                          </button>
                        )}
                        {rel !== 'war' && (
                          <button
                            onClick={() => {
                              if (performDiplomacyAction(strategic, strategic.playerFaction, fid, 'lend_lease')) {
                                audioService.playClick();
                                bumpRev();
                              }
                            }}
                            className="px-2 py-1 rounded bg-slate-700 hover:bg-slate-600 text-[10px] font-semibold text-slate-100 cursor-pointer"
                          >
                            {tText(UI_STRINGS.diplomacy.lendLease, lang)} (80 IC)
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
            </div>
          )}

          {leftPanel === 'characters' && (
            <div className="space-y-4">
              <h3 className="font-display text-sm font-bold text-amber-200 border-b border-slate-800 pb-2">
                {tText(UI_STRINGS.panels.characters, lang)}
              </h3>
              <div className="space-y-2">
                {playerDef.ideas.map((idea) => (
                  <div key={idea.id} className="p-2.5 rounded-lg bg-amber-950/25 border border-amber-500/30">
                    <div className="text-xs font-bold text-amber-200">{tText(idea.name, lang)}</div>
                    <div className="text-[11px] text-slate-300 mt-0.5">{tText(idea.description, lang)}</div>
                  </div>
                ))}
              </div>
              <div className="space-y-2">
                {SPECIAL_CHARACTERS.filter((c) => c.factionId === strategic.playerFaction).map((ch) => (
                  <div key={ch.id} className="p-2.5 rounded-lg bg-slate-900/90 border border-slate-700">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-white">{tText(ch.name, lang)}</span>
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-sky-950 text-sky-300">{ch.tag}</span>
                    </div>
                    <div className="text-[11px] text-emerald-300 mt-0.5">{tText(ch.bonusSummary, lang)}</div>
                    <div className="text-[11px] text-slate-400 mt-1">{tText(ch.bio, lang)}</div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {leftPanel === 'save' && (
            <div className="space-y-3">
              <h3 className="font-display text-sm font-bold text-amber-200 border-b border-slate-800 pb-2">
                {tText(UI_STRINGS.panels.saveLoad, lang)}
              </h3>
              <input
                type="text"
                value={saveName}
                onChange={(e) => setSaveName(e.target.value)}
                placeholder={`${playerDef.shortName.en} — ${formatCampaignDate(strategic.day, lang)}`}
                className="w-full px-3 py-2 rounded bg-slate-900 border border-slate-700 text-xs text-white"
              />
              <button
                onClick={() => {
                  saveCampaignToSlot(saveName, strategic);
                  audioService.playOrder();
                  setSaveNotice(lang === 'th' ? 'บันทึกแคมเปญเรียบร้อย!' : 'Campaign saved to LocalStorage!');
                  setTimeout(() => setSaveNotice(null), 2500);
                }}
                className="w-full py-2 rounded bg-amber-600 hover:bg-amber-500 text-slate-950 font-bold text-xs cursor-pointer"
              >
                {lang === 'th' ? 'บันทึกแคมเปญ' : 'Save to Browser Slot'}
              </button>
              <button
                onClick={handleExportJson}
                className="flex items-center justify-center gap-2 w-full py-2 rounded bg-slate-800 hover:bg-slate-700 text-sky-300 font-semibold text-xs cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{lang === 'th' ? 'ส่งออกไฟล์ JSON' : 'Export Campaign JSON'}</span>
              </button>
              {saveNotice && <div className="text-xs text-emerald-400 text-center">{saveNotice}</div>}
            </div>
          )}
        </div>
      )}

      {/* RIGHT PROVINCE & ARMY INSPECTOR */}
      {selectedProv && selectedProvTpl && (
        <div className="absolute top-18 right-3 z-20 w-80 rounded-xl border border-amber-500/35 bg-[#0d1422]/94 backdrop-blur-md p-4 shadow-2xl space-y-3">
          <div className="flex items-start justify-between border-b border-slate-800 pb-2.5">
            <div>
              <h3 className="font-display text-sm font-bold text-amber-100">
                {selectedProvTpl.isCapital ? '★ ' : ''}
                {tText(selectedProvTpl.name, lang)}
              </h3>
              <div className="text-xs text-slate-400 mt-0.5">
                {FACTIONS[selectedProv.owner].flagEmoji} {tText(FACTIONS[selectedProv.owner].shortName, lang)} •{' '}
                {tText(UI_STRINGS.biomes[selectedProv.biome], lang)}
              </div>
            </div>
            <span className="px-2 py-0.5 rounded bg-amber-950/60 border border-amber-600/40 text-amber-300 font-mono-num text-xs font-bold">
              {selectedProv.vp} VP
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2 text-center text-[11px] font-mono-num">
            <div className="p-1.5 rounded bg-slate-900 border border-slate-800">
              <div className="text-slate-400">{tText(UI_STRINGS.province.factories, lang)}</div>
              <div className="font-bold text-amber-300">{selectedProv.factories}</div>
            </div>
            <div className="p-1.5 rounded bg-slate-900 border border-slate-800">
              <div className="text-slate-400">{tText(UI_STRINGS.province.forts, lang)}</div>
              <div className="font-bold text-sky-300">Lv.{selectedProv.forts}</div>
            </div>
            <div className="p-1.5 rounded bg-slate-900 border border-slate-800">
              <div className="text-slate-400">{tText(UI_STRINGS.province.airbase, lang)}</div>
              <div className="font-bold text-emerald-300">{selectedProv.hasAirbase ? '✓' : '—'}</div>
            </div>
          </div>

          {/* Own Province Construction & Recruitment */}
          {selectedProv.owner === strategic.playerFaction && (
            <div className="space-y-2 border-t border-slate-800 pt-2.5">
              <div className="grid grid-cols-3 gap-1.5">
                <button
                  onClick={() => {
                    if (buildInProvince(strategic, strategic.playerFaction, selectedProv.id, 'factory')) {
                      audioService.playOrder();
                      bumpRev();
                    }
                  }}
                  className="p-1.5 rounded bg-slate-800 hover:bg-slate-700 text-[10px] font-semibold text-amber-200 cursor-pointer"
                >
                  <Factory className="w-3 h-3 mx-auto mb-0.5" />
                  120 IC
                </button>
                <button
                  onClick={() => {
                    if (buildInProvince(strategic, strategic.playerFaction, selectedProv.id, 'fort')) {
                      audioService.playOrder();
                      bumpRev();
                    }
                  }}
                  className="p-1.5 rounded bg-slate-800 hover:bg-slate-700 text-[10px] font-semibold text-sky-200 cursor-pointer"
                >
                  <Shield className="w-3 h-3 mx-auto mb-0.5" />
                  90 IC
                </button>
                <button
                  disabled={selectedProv.hasAirbase}
                  onClick={() => {
                    if (buildInProvince(strategic, strategic.playerFaction, selectedProv.id, 'airbase')) {
                      audioService.playOrder();
                      bumpRev();
                    }
                  }}
                  className="p-1.5 rounded bg-slate-800 hover:bg-slate-700 disabled:opacity-35 text-[10px] font-semibold text-emerald-200 cursor-pointer"
                >
                  <Plane className="w-3 h-3 mx-auto mb-0.5" />
                  140 IC
                </button>
              </div>

              <div className="grid grid-cols-3 gap-1.5">
                <button
                  onClick={() => {
                    if (recruitDivision(strategic, strategic.playerFaction, selectedProv.id, 'infantry')) {
                      audioService.playOrder();
                      bumpRev();
                    }
                  }}
                  className="py-1.5 rounded bg-amber-700/80 hover:bg-amber-600 text-[10px] font-bold text-white cursor-pointer"
                >
                  +INF (70 IC)
                </button>
                <button
                  onClick={() => {
                    if (recruitDivision(strategic, strategic.playerFaction, selectedProv.id, 'armor')) {
                      audioService.playOrder();
                      bumpRev();
                    }
                  }}
                  className="py-1.5 rounded bg-amber-700/80 hover:bg-amber-600 text-[10px] font-bold text-white cursor-pointer"
                >
                  +ARM (140 IC)
                </button>
                <button
                  onClick={() => {
                    if (recruitDivision(strategic, strategic.playerFaction, selectedProv.id, 'artillery')) {
                      audioService.playOrder();
                      bumpRev();
                    }
                  }}
                  className="py-1.5 rounded bg-amber-700/80 hover:bg-amber-600 text-[10px] font-bold text-white cursor-pointer"
                >
                  +ART (110 IC)
                </button>
              </div>
            </div>
          )}

          {/* Stationed Armies */}
          <div className="border-t border-slate-800 pt-2.5 space-y-1.5">
            <div className="text-[11px] font-bold uppercase text-slate-400">
              {tText(UI_STRINGS.province.garrison, lang)} ({provArmies.length})
            </div>
            {provArmies.length === 0 ? (
              <div className="text-xs text-slate-500">—</div>
            ) : (
              provArmies.map((a) => {
                const mine = a.factionId === strategic.playerFaction;
                const active = selectedArmyId === a.id;
                return (
                  <button
                    key={a.id}
                    onClick={() => {
                      if (mine) {
                        audioService.playClick();
                        setSelectedArmy(active ? null : a.id);
                      }
                    }}
                    className={`w-full text-left p-2 rounded-lg border text-xs transition ${
                      active
                        ? 'border-amber-400 bg-amber-950/50'
                        : 'border-slate-800 bg-slate-900/80 hover:border-slate-600'
                    } ${mine ? 'cursor-pointer' : 'cursor-default'}`}
                  >
                    <div className="flex items-center justify-between font-bold text-amber-100">
                      <span>
                        {FACTIONS[a.factionId].flagEmoji} {a.name}
                      </span>
                      {mine && <Swords className="w-3.5 h-3.5 text-amber-400" />}
                    </div>
                    <div className="text-[11px] font-mono-num text-slate-300 mt-1">
                      INF:{a.infantry} ARM:{a.armor} ART:{a.artillery} AIR:{a.airSupport}
                    </div>
                  </button>
                );
              })
            )}
            <p className="text-[10px] text-slate-400 pt-1">{tText(UI_STRINGS.province.moveHint, lang)}</p>
          </div>
        </div>
      )}

      {/* BOTTOM-LEFT MAP MODES */}
      <div className="absolute bottom-4 left-4 z-20 flex items-center gap-1.5 p-1 rounded-lg bg-[#0d1422]/90 border border-slate-700/80">
        {(['political', 'bloc', 'resource'] as StrategicMapMode[]).map((m) => (
          <button
            key={m}
            onClick={() => {
              audioService.playClick();
              setMapMode(m);
            }}
            className={`px-3 py-1.5 rounded text-xs font-semibold cursor-pointer ${
              mapMode === m ? 'bg-amber-600 text-slate-950' : 'text-slate-300 hover:bg-slate-800'
            }`}
          >
            {tText(UI_STRINGS.mapModes[m], lang)}
          </button>
        ))}
      </div>

      {/* BOTTOM-RIGHT NEWS TICKER */}
      <div className="absolute bottom-4 right-4 z-20 w-96 max-h-36 overflow-y-auto rounded-xl border border-slate-700/80 bg-[#0d1422]/90 backdrop-blur-md p-3 space-y-1.5">
        {strategic.newsLog.slice(0, 6).map((n) => (
          <div key={n.id} className="text-[11px] leading-snug text-slate-300 border-b border-slate-800/70 pb-1 last:border-none">
            <span className="font-mono-num text-amber-400 mr-1.5">[{formatCampaignDate(n.day, lang)}]</span>
            <span>{lang === 'th' ? n.textTh : n.textEn}</span>
          </div>
        ))}
      </div>

      {/* SCRIPTED 1935 CRISIS EVENT MODAL */}
      {strategic.activeEvent && (
        <EventModal
          event={strategic.activeEvent}
          lang={lang}
          onChoose={(choice) => {
            audioService.playOrder();
            resolveEventChoice(strategic, choice);
            bumpRev();
          }}
        />
      )}

      {/* BATTLE ENGAGEMENT MODAL */}
      {strategic.pendingBattle && (
        <BattlePromptModal
          state={strategic}
          lang={lang}
          onEnterIsometric={() => {
            audioService.playOrder();
            enterPendingIsometricBattle();
          }}
          onAutoResolve={handleAutoResolve}
        />
      )}
    </div>
  );
};
