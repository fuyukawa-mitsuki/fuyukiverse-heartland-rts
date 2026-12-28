import React, { useEffect, useRef, useState } from 'react';
import {
  Pause,
  FastForward,
  Volume2,
  VolumeX,
  Home,
  Download,
  X,
  Plus,
  Minus,
  Maximize2,
  Menu,
  Settings,
} from 'lucide-react';
import { FACTIONS, FactionId } from '../data/factions';
import { SPECIAL_CHARACTERS } from '../data/characters';
import { TECH_TREE, TechBranch } from '../data/techTree';
import { PROVINCE_BY_ID, WORLD_PROVINCES } from '../data/worldMap';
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
    setSettingsOpen,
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
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [saveName, setSaveName] = useState('');
  const [saveNotice, setSaveNotice] = useState<string | null>(null);
  const [hoverTip, setHoverTip] = useState<{ pid: string; x: number; y: number } | null>(null);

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
      onHoverProvince: (pid, x, y) => {
        setHoverTip(pid ? { pid, x, y } : null);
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

  useEffect(() => {
    if (rendererRef.current && strategic) {
      rendererRef.current.syncState(strategic, selectedProvinceId, selectedArmyId, mapMode, lang);
    }
  }, [strategic, selectedProvinceId, selectedArmyId, mapMode, lang, rev]);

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
  const activeSelectedArmy = selectedArmyId
    ? strategic.armies.find((a) => a.id === selectedArmyId) ?? null
    : null;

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
    <div className="relative h-[100dvh] w-full overflow-hidden bg-[#DCE3EB] text-[#111111] select-none">
      {/* PixiJS High-Definition Natural Earth 50m World Map */}
      <div ref={mountRef} className="absolute inset-0 touch-none" />

      {/* TOP SWISS ARCHITECTURAL DATA BAR (Responsive Desktop + Mobile) */}
      <header className="absolute top-0 left-0 right-0 z-20 bg-[#FAFAF7] border-b-2 border-[#111111]">
        <div className="h-12 flex items-stretch justify-between">
          {/* Left: Mobile Menu Toggle + Nation Identity */}
          <div className="flex items-stretch">
            <button
              onClick={() => {
                audioService.playClick();
                setMobileMenuOpen((v) => !v);
              }}
              className="lg:hidden px-3 border-r-2 border-[#111111] bg-[#FAFAF7] active:bg-[#111111] active:text-white flex items-center justify-center cursor-pointer"
              aria-label="Open Command Menu"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="flex items-center gap-2.5 px-3 md:px-4 border-r-2 border-[#111111] bg-[#111111] text-[#FAFAF7]">
              <span className="w-3 h-3 border border-[#FAFAF7] shrink-0" style={{ backgroundColor: playerDef.color }} />
              <div>
                <div className="font-display text-xs font-black uppercase tracking-wider leading-none">
                  {playerDef.id} <span className="hidden sm:inline">// {tText(playerDef.shortName, lang)}</span>
                </div>
                <div className="hidden sm:block font-mono-num text-[9px] uppercase tracking-widest text-[#CCCCCC] mt-0.5">
                  {playerFac.blocId.replace('_', ' ')}
                </div>
              </div>
            </div>
          </div>

          {/* Desktop 4-Resource Tabular Strip */}
          <div className="hidden lg:flex items-stretch divide-x divide-[#111111] font-mono-num text-xs">
            {[
              { code: 'IC', val: Math.floor(playerFac.resources.industry), inc: income.industry },
              { code: 'MP', val: Math.floor(playerFac.resources.manpower), inc: income.manpower },
              { code: 'OIL', val: Math.floor(playerFac.resources.oil), inc: income.oil },
              { code: 'PP', val: Math.floor(playerFac.resources.politicalPower), inc: income.politicalPower },
            ].map((r) => (
              <div key={r.code} className="px-3.5 flex items-center gap-2">
                <span className="text-[10px] font-bold text-[#525252]">{r.code}</span>
                <span className="font-black text-[#111111]">{r.val}</span>
                <span className="text-[10px] font-bold text-[#1B3B6F]">+{r.inc}</span>
              </div>
            ))}
          </div>

          {/* Date, Speed & System Controls */}
          <div className="flex items-stretch border-l-2 border-[#111111]">
            <div className="px-1.5 md:px-4 flex items-center font-mono-num text-[10px] md:text-xs font-black uppercase tracking-tight md:tracking-wider bg-[#F4F2EC] border-r border-[#111111] min-w-[74px] md:min-w-[126px] justify-center">
              {formatCampaignDate(strategic.day, lang)}
            </div>
            <div className="flex items-stretch divide-x divide-[#111111] border-r border-[#111111]">
              <button
                onClick={() => setSpeed(0)}
                className={`px-1.5 md:px-2.5 cursor-pointer ${strategic.speed === 0 ? 'bg-[#D92B2B] text-white' : 'bg-[#FAFAF7] hover:bg-[#E8E4DA]'}`}
                title="Pause"
              >
                <Pause className="w-3.5 h-3.5" />
              </button>
              {([1, 2, 4] as const).map((sp) => (
                <button
                  key={sp}
                  onClick={() => setSpeed(sp)}
                  className={`px-1.5 md:px-2.5 font-mono-num text-[10px] md:text-[11px] font-bold cursor-pointer ${
                    strategic.speed === sp ? 'bg-[#111111] text-[#FAFAF7]' : 'bg-[#FAFAF7] hover:bg-[#E8E4DA]'
                  }`}
                >
                  {sp === 4 ? <FastForward className="w-3.5 h-3.5 inline" /> : `${sp}X`}
                </button>
              ))}
            </div>
            <button
              onClick={() => {
                audioService.playClick();
                toggleLang();
              }}
              className="px-2 md:px-3 border-r border-[#111111] text-[10px] font-bold uppercase hover:bg-[#111111] hover:text-[#FAFAF7] cursor-pointer"
            >
              {lang === 'en' ? 'TH' : 'EN'}
            </button>
            <button
              onClick={() => {
                audioService.playClick();
                setSettingsOpen(true);
              }}
              className="px-2 md:px-2.5 border-r border-[#111111] hover:bg-[#111111] hover:text-[#FAFAF7] cursor-pointer flex items-center"
              title="Settings"
              aria-label="Open Settings"
            >
              <Settings className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => setMuted(audioService.toggleMute())}
              className="hidden sm:flex items-center px-3 border-r border-[#111111] hover:bg-[#111111] hover:text-[#FAFAF7] cursor-pointer"
            >
              {muted ? <VolumeX className="w-3.5 h-3.5 text-[#D92B2B]" /> : <Volume2 className="w-3.5 h-3.5" />}
            </button>
            <button
              onClick={() => goToScreen('title')}
              className="px-2 md:px-3 hover:bg-[#D92B2B] hover:text-white cursor-pointer"
              title="Title Menu"
            >
              <Home className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Mobile Compact Resource Strip (< lg) */}
        <div className="lg:hidden grid grid-cols-4 border-t border-[#111111] divide-x divide-[#111111] bg-[#F4F2EC] font-mono-num text-[11px]">
          {[
            { code: 'IC', val: Math.floor(playerFac.resources.industry) },
            { code: 'MP', val: Math.floor(playerFac.resources.manpower) },
            { code: 'OIL', val: Math.floor(playerFac.resources.oil) },
            { code: 'PP', val: Math.floor(playerFac.resources.politicalPower) },
          ].map((r) => (
            <div key={r.code} className="py-1 px-2 flex items-center justify-between">
              <span className="text-[9px] font-bold text-[#525252]">{r.code}</span>
              <span className="font-black">{r.val}</span>
            </div>
          ))}
        </div>
      </header>

      {/* ACTIVE MARCH ORDER BANNER (Touch-Friendly Feedback) */}
      {activeSelectedArmy && (
        <div className="absolute top-22 lg:top-16 left-1/2 -translate-x-1/2 z-30 border-2 border-[#111111] bg-[#D92B2B] text-[#FAFAF7] px-3.5 py-2 flex items-center gap-3">
          <span className="font-mono-num text-[11px] font-bold uppercase tracking-wider">
            {lang === 'th'
              ? `เคลื่อนทัพ: ${activeSelectedArmy.name} — แตะจังหวัดข้างเคียง`
              : `MARCH: ${activeSelectedArmy.name} — TAP ADJACENT PROVINCE`}
          </span>
          <button
            onClick={() => setSelectedArmy(null)}
            className="px-2 py-0.5 bg-[#111111] text-white font-mono-num text-[10px] font-bold uppercase cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      {/* LEFT SWISS INDEX TABS (Desktop always visible; Mobile via Menu toggle) */}
      <nav
        className={`${
          mobileMenuOpen ? 'flex' : 'hidden lg:flex'
        } absolute top-22 lg:top-16 left-3 md:left-4 z-30 flex-col border-2 border-[#111111] divide-y divide-[#111111] bg-[#FAFAF7]`}
      >
        {(
          [
            { id: 'tech', num: '01', label: UI_STRINGS.panels.technology },
            { id: 'diplomacy', num: '02', label: UI_STRINGS.panels.diplomacy },
            { id: 'characters', num: '03', label: UI_STRINGS.panels.characters },
            { id: 'save', num: '04', label: UI_STRINGS.panels.saveLoad },
          ] as const
        ).map((item) => {
          const active = leftPanel === item.id;
          return (
            <button
              key={item.id}
              onClick={() => {
                audioService.playClick();
                setLeftPanel(active ? null : item.id);
                setMobileMenuOpen(false);
              }}
              className={`px-4 py-3 lg:py-2.5 text-left text-[11px] font-bold uppercase tracking-wider flex items-center gap-2.5 cursor-pointer transition-colors ${
                active ? 'bg-[#D92B2B] text-[#FAFAF7]' : 'hover:bg-[#111111] hover:text-[#FAFAF7]'
              }`}
            >
              <span className="font-mono-num text-[10px] opacity-70">{item.num}</span>
              <span>{tText(item.label, lang)}</span>
            </button>
          );
        })}
      </nav>

      {/* LEFT DRAWER DOSSIER (Full-width responsive sheet on mobile) */}
      {leftPanel && (
        <aside className="absolute top-22 lg:top-16 left-3 right-3 sm:right-auto lg:left-52 z-30 sm:w-96 max-h-[calc(100vh-140px)] overflow-y-auto border-2 border-[#111111] bg-[#FAFAF7]">
          <div className="sticky top-0 z-10 px-4 py-2.5 bg-[#111111] text-[#FAFAF7] flex items-center justify-between">
            <span className="font-mono-num text-[11px] font-bold uppercase tracking-[0.14em]">
              {leftPanel.toUpperCase()}
            </span>
            <button onClick={() => setLeftPanel(null)} className="p-1 cursor-pointer hover:text-[#D92B2B]">
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-4">
            {leftPanel === 'tech' && (
              <div className="space-y-4">
                {(['land', 'air_naval', 'hard_tech', 'soft_tech'] as TechBranch[]).map((branch) => (
                  <div key={branch} className="space-y-1.5">
                    <div className="font-mono-num text-[10px] font-bold uppercase tracking-[0.14em] text-[#525252] border-b border-[#111111] pb-1">
                      {branch.replace('_', ' ')}
                    </div>
                    {TECH_TREE.filter((t) => t.branch === branch).map((tech) => {
                      const unlocked = playerFac.unlockedTechs.includes(tech.id);
                      const researching = playerFac.activeResearch?.techId === tech.id;
                      const prereqOk = !tech.prereq || playerFac.unlockedTechs.includes(tech.prereq);
                      return (
                        <div
                          key={tech.id}
                          className={`p-2.5 border border-[#111111] text-xs ${
                            unlocked
                              ? 'bg-[#E8E4DA]'
                              : researching
                                ? 'bg-[#1B3B6F] text-[#FAFAF7]'
                                : 'bg-[#FAFAF7]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold uppercase text-[11px]">{tText(tech.name, lang)}</span>
                            {unlocked ? (
                              <span className="font-mono-num text-[10px] font-black">DONE</span>
                            ) : researching ? (
                              <span className="font-mono-num text-[10px] font-bold">
                                {Math.ceil(playerFac.activeResearch!.totalDays - playerFac.activeResearch!.progressDays)}D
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
                                className="px-2.5 py-1 bg-[#111111] hover:bg-[#D92B2B] disabled:opacity-30 text-[#FAFAF7] font-mono-num font-bold text-[10px] cursor-pointer"
                              >
                                {tech.costIC} IC / {tech.costPP} PP
                              </button>
                            )}
                          </div>
                          <p className={`text-[11px] mt-1 ${researching ? 'opacity-85' : 'text-[#525252]'}`}>
                            {tText(tech.description, lang)}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                ))}
              </div>
            )}

            {leftPanel === 'diplomacy' && (
              <div className="divide-y divide-[#111111] border border-[#111111]">
                {(Object.keys(FACTIONS) as FactionId[])
                  .filter((fid) => fid !== strategic.playerFaction)
                  .map((fid) => {
                    const f = FACTIONS[fid];
                    const rel = getRelation(strategic, strategic.playerFaction, fid);
                    return (
                      <div key={fid} className="p-3 bg-[#F4F2EC] space-y-2">
                        <div className="flex items-center justify-between">
                          <div className="text-xs font-bold uppercase flex items-center gap-2">
                            <span className="w-2.5 h-2.5 border border-[#111111]" style={{ backgroundColor: f.color }} />
                            <span>{tText(f.shortName, lang)}</span>
                          </div>
                          <span
                            className={`font-mono-num text-[9px] font-bold px-1.5 py-0.5 uppercase ${
                              rel === 'war'
                                ? 'bg-[#D92B2B] text-white'
                                : rel === 'ally'
                                  ? 'bg-[#1B3B6F] text-white'
                                  : 'border border-[#111111] text-[#111111]'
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
                              className="px-2.5 py-1.5 bg-[#D92B2B] hover:bg-[#111111] text-white font-mono-num text-[10px] font-bold uppercase cursor-pointer"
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
                              className="px-2.5 py-1.5 bg-[#1B3B6F] hover:bg-[#111111] text-white font-mono-num text-[10px] font-bold uppercase cursor-pointer"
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
                              className="px-2.5 py-1.5 border border-[#111111] bg-[#FAFAF7] hover:bg-[#111111] hover:text-white font-mono-num text-[10px] font-bold uppercase cursor-pointer"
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
                              className="px-2.5 py-1.5 border border-[#111111] bg-[#FAFAF7] hover:bg-[#111111] hover:text-white font-mono-num text-[10px] font-bold uppercase cursor-pointer"
                            >
                              LEND-LEASE (80 IC)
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
                <div className="space-y-2">
                  <div className="font-mono-num text-[10px] font-bold uppercase tracking-widest text-[#525252]">
                    NATIONAL IDEAS
                  </div>
                  {playerDef.ideas.map((idea) => (
                    <div key={idea.id} className="p-3 border border-[#111111] bg-[#F4F2EC]">
                      <div className="text-xs font-black uppercase">{tText(idea.name, lang)}</div>
                      <div className="text-[11px] text-[#444444] mt-1">{tText(idea.description, lang)}</div>
                    </div>
                  ))}
                </div>
                <div className="space-y-2">
                  <div className="font-mono-num text-[10px] font-bold uppercase tracking-widest text-[#525252]">
                    SPECIAL CHARACTERS (1935)
                  </div>
                  {SPECIAL_CHARACTERS.filter((c) => c.factionId === strategic.playerFaction).map((ch) => (
                    <div key={ch.id} className="p-3 border border-[#111111] bg-[#FAFAF7]">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-black uppercase">{tText(ch.name, lang)}</span>
                        <span className="font-mono-num text-[9px] font-bold px-1.5 py-0.5 bg-[#111111] text-white">
                          {ch.tag}
                        </span>
                      </div>
                      <div className="text-[11px] font-bold text-[#1B3B6F] mt-1">{tText(ch.bonusSummary, lang)}</div>
                      <div className="text-[11px] text-[#525252] mt-1">{tText(ch.bio, lang)}</div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {leftPanel === 'save' && (
              <div className="space-y-3">
                <input
                  type="text"
                  value={saveName}
                  onChange={(e) => setSaveName(e.target.value)}
                  placeholder={`${playerDef.id} — ${formatCampaignDate(strategic.day, lang)}`}
                  className="w-full px-3 py-2 border-2 border-[#111111] bg-[#F4F2EC] text-xs font-mono-num text-[#111111]"
                />
                <button
                  onClick={() => {
                    saveCampaignToSlot(saveName, strategic);
                    audioService.playOrder();
                    setSaveNotice(lang === 'th' ? 'บันทึกเรียบร้อย' : 'SAVED TO ARCHIVE');
                    setTimeout(() => setSaveNotice(null), 2500);
                  }}
                  className="w-full py-3 bg-[#111111] hover:bg-[#D92B2B] text-[#FAFAF7] font-mono-num text-xs font-bold uppercase cursor-pointer"
                >
                  {lang === 'th' ? 'บันทึกแคมเปญ' : 'SAVE CAMPAIGN'}
                </button>
                <button
                  onClick={handleExportJson}
                  className="flex items-center justify-center gap-2 w-full py-3 border-2 border-[#111111] bg-[#F4F2EC] hover:bg-[#111111] hover:text-[#FAFAF7] font-mono-num text-xs font-bold uppercase cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{lang === 'th' ? 'ส่งออก JSON' : 'EXPORT JSON'}</span>
                </button>
                {saveNotice && (
                  <div className="font-mono-num text-xs font-bold text-[#1B3B6F] text-center">{saveNotice}</div>
                )}
              </div>
            )}
          </div>
        </aside>
      )}

      {/* RIGHT PROVINCE & ARMY DOSSIER (Bottom sheet on mobile, right inspector on desktop) */}
      {selectedProv && selectedProvTpl && (
        <aside className="absolute bottom-16 lg:bottom-auto lg:top-16 left-3 right-3 sm:left-auto sm:right-4 z-20 sm:w-80 max-h-[52vh] lg:max-h-[calc(100vh-190px)] overflow-y-auto border-2 border-[#111111] bg-[#FAFAF7]">
          <div className="px-4 py-2.5 bg-[#111111] text-[#FAFAF7] flex items-start justify-between gap-2">
            <div>
              <div className="font-display text-sm font-black uppercase tracking-tight leading-tight">
                {tText(selectedProvTpl.name, lang)}
              </div>
              <div className="font-mono-num text-[10px] text-[#CCCCCC] mt-0.5">
                {selectedProvTpl.lat.toFixed(1)}°N, {selectedProvTpl.lon.toFixed(1)}°E • {selectedProv.owner}
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <span className="font-mono-num text-xs font-black px-2 py-0.5 bg-[#D92B2B] text-white">
                {selectedProv.vp} VP
              </span>
              <button
                onClick={() => setSelectedProvince(null)}
                className="p-1 hover:text-[#D92B2B] cursor-pointer"
                aria-label="Close province sheet"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="p-3.5 space-y-3">
            <div className="grid grid-cols-3 border border-[#111111] divide-x divide-[#111111] text-center font-mono-num bg-[#F4F2EC]">
              <div className="p-2">
                <div className="text-[9px] font-bold text-[#525252] uppercase">FACTORIES</div>
                <div className="text-sm font-black">{selectedProv.factories}</div>
              </div>
              <div className="p-2">
                <div className="text-[9px] font-bold text-[#525252] uppercase">FORTS</div>
                <div className="text-sm font-black">LV.{selectedProv.forts}</div>
              </div>
              <div className="p-2">
                <div className="text-[9px] font-bold text-[#525252] uppercase">AIRBASE</div>
                <div className="text-sm font-black">{selectedProv.hasAirbase ? 'YES' : 'NO'}</div>
              </div>
            </div>

            {selectedProv.owner === strategic.playerFaction && (
              <div className="space-y-1.5">
                <div className="grid grid-cols-3 gap-1">
                  <button
                    onClick={() => {
                      if (buildInProvince(strategic, strategic.playerFaction, selectedProv.id, 'factory')) {
                        audioService.playOrder();
                        bumpRev();
                      }
                    }}
                    className="py-2 border border-[#111111] bg-[#F4F2EC] hover:bg-[#111111] hover:text-white font-mono-num text-[10px] font-bold cursor-pointer"
                  >
                    +FAC 120
                  </button>
                  <button
                    onClick={() => {
                      if (buildInProvince(strategic, strategic.playerFaction, selectedProv.id, 'fort')) {
                        audioService.playOrder();
                        bumpRev();
                      }
                    }}
                    className="py-2 border border-[#111111] bg-[#F4F2EC] hover:bg-[#111111] hover:text-white font-mono-num text-[10px] font-bold cursor-pointer"
                  >
                    +FRT 90
                  </button>
                  <button
                    disabled={selectedProv.hasAirbase}
                    onClick={() => {
                      if (buildInProvince(strategic, strategic.playerFaction, selectedProv.id, 'airbase')) {
                        audioService.playOrder();
                        bumpRev();
                      }
                    }}
                    className="py-2 border border-[#111111] bg-[#F4F2EC] hover:bg-[#111111] hover:text-white disabled:opacity-30 font-mono-num text-[10px] font-bold cursor-pointer"
                  >
                    +AIR 140
                  </button>
                </div>

                <div className="grid grid-cols-3 gap-1">
                  <button
                    onClick={() => {
                      if (recruitDivision(strategic, strategic.playerFaction, selectedProv.id, 'infantry')) {
                        audioService.playOrder();
                        bumpRev();
                      }
                    }}
                    className="py-2 bg-[#111111] hover:bg-[#D92B2B] text-[#FAFAF7] font-mono-num text-[10px] font-bold cursor-pointer"
                  >
                    +INF 70
                  </button>
                  <button
                    onClick={() => {
                      if (recruitDivision(strategic, strategic.playerFaction, selectedProv.id, 'armor')) {
                        audioService.playOrder();
                        bumpRev();
                      }
                    }}
                    className="py-2 bg-[#111111] hover:bg-[#D92B2B] text-[#FAFAF7] font-mono-num text-[10px] font-bold cursor-pointer"
                  >
                    +ARM 140
                  </button>
                  <button
                    onClick={() => {
                      if (recruitDivision(strategic, strategic.playerFaction, selectedProv.id, 'artillery')) {
                        audioService.playOrder();
                        bumpRev();
                      }
                    }}
                    className="py-2 bg-[#111111] hover:bg-[#D92B2B] text-[#FAFAF7] font-mono-num text-[10px] font-bold cursor-pointer"
                  >
                    +ART 110
                  </button>
                </div>
              </div>
            )}

            <div className="border-t border-[#111111] pt-2.5 space-y-1.5">
              <div className="font-mono-num text-[10px] font-bold uppercase tracking-wider text-[#525252]">
                {tText(UI_STRINGS.province.garrison, lang)} ({provArmies.length})
              </div>
              {provArmies.length === 0 ? (
                <div className="font-mono-num text-xs text-[#777777]">NONE</div>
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
                      className={`w-full text-left p-2.5 border border-[#111111] text-xs transition-colors ${
                        active ? 'bg-[#D92B2B] text-white' : 'bg-[#F4F2EC] hover:bg-[#E8E4DA]'
                      } ${mine ? 'cursor-pointer' : 'cursor-default'}`}
                    >
                      <div className="font-bold uppercase flex items-center gap-2">
                        <span
                          className="w-2.5 h-2.5 border border-current"
                          style={{ backgroundColor: FACTIONS[a.factionId].color }}
                        />
                        <span className="truncate">{a.name}</span>
                      </div>
                      <div className="font-mono-num text-[10px] mt-1 opacity-85">
                        INF:{a.infantry} ARM:{a.armor} ART:{a.artillery} AIR:{a.airSupport}
                      </div>
                    </button>
                  );
                })
              )}
              <p className="text-[10px] text-[#525252] leading-snug">{tText(UI_STRINGS.province.moveHint, lang)}</p>
            </div>
          </div>
        </aside>
      )}

      {/* BOTTOM-LEFT TOUCH ZOOM + MAP MODE SWITCHER */}
      <div
        className={`${
          selectedProv ? 'hidden lg:flex' : 'flex'
        } absolute bottom-3 left-3 md:left-4 z-20 flex-col gap-2`}
      >
        <div className="flex border-2 border-[#111111] divide-x divide-[#111111] bg-[#FAFAF7] w-fit">
          <button
            onClick={() => rendererRef.current?.zoomBy(1.25)}
            className="w-10 h-10 flex items-center justify-center hover:bg-[#111111] hover:text-white cursor-pointer"
            aria-label="Zoom In"
          >
            <Plus className="w-4 h-4" />
          </button>
          <button
            onClick={() => rendererRef.current?.zoomBy(0.8)}
            className="w-10 h-10 flex items-center justify-center hover:bg-[#111111] hover:text-white cursor-pointer"
            aria-label="Zoom Out"
          >
            <Minus className="w-4 h-4" />
          </button>
          <button
            onClick={() => rendererRef.current?.resetView()}
            className="w-10 h-10 flex items-center justify-center hover:bg-[#111111] hover:text-white cursor-pointer"
            aria-label="Fit World Map"
          >
            <Maximize2 className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="flex border-2 border-[#111111] divide-x divide-[#111111] bg-[#FAFAF7]">
          {(['political', 'bloc', 'resource'] as StrategicMapMode[]).map((m) => (
            <button
              key={m}
              onClick={() => {
                audioService.playClick();
                setMapMode(m);
              }}
              className={`px-3 py-2 font-mono-num text-[10px] md:text-[11px] font-bold uppercase tracking-wider cursor-pointer transition-colors ${
                mapMode === m ? 'bg-[#111111] text-[#FAFAF7]' : 'hover:bg-[#E8E4DA]'
              }`}
            >
              {tText(UI_STRINGS.mapModes[m], lang)}
            </button>
          ))}
        </div>
      </div>

      {/* BOTTOM-RIGHT SWISS WIRE TICKER (Hidden on very small screens to keep map unobstructed) */}
      <div className="hidden lg:block absolute bottom-4 right-4 z-20 w-96 max-h-36 overflow-y-auto border-2 border-[#111111] bg-[#FAFAF7] p-3 space-y-1.5">
        {strategic.newsLog.slice(0, 6).map((n) => (
          <div key={n.id} className="text-[11px] leading-snug border-b border-[#111111]/20 pb-1 last:border-none">
            <span className="font-mono-num font-bold text-[#D92B2B] mr-1.5">
              [{formatCampaignDate(n.day, lang)}]
            </span>
            <span>{lang === 'th' ? n.textTh : n.textEn}</span>
          </div>
        ))}
      </div>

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

      {/* SWISS CARTOGRAPHIC HOVER PROVINCE TOOLTIP (Desktop) */}
      {hoverTip && (() => {
        const hp = strategic.provinces[hoverTip.pid];
        const hTpl = PROVINCE_BY_ID.get(hoverTip.pid);
        if (!hp || !hTpl) return null;
        const ownerDef = FACTIONS[hp.owner];
        const blocId = strategic.factions[hp.owner]?.blocId ?? 'NON_ALIGNED';
        return (
          <div
            className="hidden md:block fixed z-30 pointer-events-none border-2 border-[#111111] bg-[#FAFAF7] px-2.5 py-2 text-[#111111] max-w-[240px]"
            style={{
              left: Math.min(window.innerWidth - 255, hoverTip.x + 16),
              top: Math.min(window.innerHeight - 110, hoverTip.y + 16),
            }}
          >
            <div className="flex items-center justify-between gap-2 border-b border-[#111111]/20 pb-1">
              <div className="flex items-center gap-1.5 min-w-0">
                <span
                  className="w-2.5 h-2.5 border border-[#111111] shrink-0"
                  style={{ backgroundColor: ownerDef?.color ?? '#94A3B8' }}
                />
                <span className="font-display text-[11px] font-black uppercase truncate">
                  {tText(hTpl.name, lang)}
                </span>
              </div>
              <span className="font-mono-num text-[9px] font-black bg-[#111111] text-[#FAFAF7] px-1">
                {hp.vp} VP
              </span>
            </div>
            <div className="font-mono-num text-[9px] text-[#525252] mt-1 flex items-center justify-between gap-2">
              <span className="truncate">
                {hp.owner} • {blocId.replace('_', ' ')}
              </span>
              <span className="uppercase font-bold">{hp.biome}</span>
            </div>
            <div className="font-mono-num text-[9px] font-bold mt-0.5 text-[#1B3B6F]">
              FAC:{hp.factories} • FRT:{hp.forts} • IC:{hp.baseIndustry}
            </div>
          </div>
        );
      })()}
    </div>
  );
};
