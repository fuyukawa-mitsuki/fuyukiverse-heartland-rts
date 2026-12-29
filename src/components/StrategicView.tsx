import React, { useEffect, useMemo, useRef, useState } from 'react';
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
  Search,
  AlertTriangle,
  Scissors,
  Combine,
  HeartPulse,
  Ban,
} from 'lucide-react';
import { BLOCS, BlocId, FACTIONS, FactionId } from '../data/factions';
import { SPECIAL_CHARACTERS } from '../data/characters';
import { TECH_TREE, TechBranch } from '../data/techTree';
import { PROVINCE_BY_ID } from '../data/worldMap';
import { UI_STRINGS, tText } from '../data/i18n';
import { sText } from '../data/strategicI18n';
import { useGameStore } from '../store/gameStore';
import { formatCampaignDate } from '../engine/strategic/types';
import {
  BUILD_COSTS,
  RECRUIT_COSTS,
  REINFORCE_COST,
  applyBattleOutcomeToStrategic,
  buildInProvince,
  cancelArmyMove,
  dismissCampaignOutcome,
  getArmyDivisionCount,
  getFactionDailyIncome,
  getLendLeaseCooldownRemaining,
  getRelation,
  mergeArmies,
  orderArmyMove,
  performDiplomacyAction,
  recruitDivision,
  reinforceArmy,
  resolveEventChoice,
  splitArmy,
  startResearch,
  tickStrategic,
} from '../engine/strategic/strategicEngine';
import { runStrategicAI } from '../engine/strategic/strategicAI';
import { UNSUPPLIED_COMBAT_MULT, calculateAutoResolve } from '../engine/strategic/autoResolve';
import { StrategicMapMode, StrategicMapRenderer } from '../renderers/StrategicMapRenderer';
import { audioService } from '../services/audioService';
import { exportCampaignJsonFile, saveCampaignToSlot } from '../services/saveService';
import { EventModal } from './EventModal';
import { BattlePromptModal } from './BattlePromptModal';
import { CampaignChronicleModal } from './CampaignChronicleModal';

type LeftPanel = null | 'tech' | 'diplomacy' | 'characters' | 'save';
type DipFilter = 'all' | 'war' | BlocId;

const DIP_FILTER_CHIPS: { id: DipFilter; label: string }[] = [
  { id: 'all', label: 'ALL' },
  { id: 'war', label: 'WAR' },
  { id: 'ATO', label: 'ATO' },
  { id: 'IFN', label: 'IFN' },
  { id: 'EURASIAN_UNION', label: 'EU' },
  { id: 'TREATY_OF_ROME', label: 'ROME' },
  { id: 'AUF', label: 'AUF' },
  { id: 'NON_ALIGNED', label: 'IND' },
];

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
  const [dipQuery, setDipQuery] = useState('');
  const [dipFilter, setDipFilter] = useState<DipFilter>('all');

  useEffect(() => {
    audioService.setMusicMode('strategic');
    audioService.setBiomeAmbience(null);
  }, []);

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
      const outcomeBlocking = Boolean(st?.campaignOutcome && !st.campaignOutcome.dismissed);
      if (st && st.speed > 0 && !st.activeEvent && !st.pendingBattle && !outcomeBlocking) {
        const hadEvent = Boolean(st.activeEvent);
        const hadBattle = Boolean(st.pendingBattle);
        const dtDays = dt * st.speed * 1.2;
        tickStrategic(st, dtDays);

        aiAccum += dtDays;
        if (aiAccum >= 3) {
          aiAccum = 0;
          runStrategicAI(st, store.aiDifficulty);
        }

        if ((!hadEvent && st.activeEvent) || (!hadBattle && st.pendingBattle)) {
          audioService.playAlert();
          store.bumpRev();
        }

        hudAccum += dt;
        if (hudAccum >= 0.45) {
          hudAccum = 0;
          store.bumpRev();
        }
      }

      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const filteredDiplomacyIds = useMemo(() => {
    if (!strategic || leftPanel !== 'diplomacy') return [] as FactionId[];
    const q = dipQuery.trim().toLowerCase();
    return (Object.keys(FACTIONS) as FactionId[]).filter((fid) => {
      if (fid === strategic.playerFaction) return false;
      const f = FACTIONS[fid];
      const rel = getRelation(strategic, strategic.playerFaction, fid);
      const liveBloc = strategic.factions[fid]?.blocId ?? f.blocId;
      if (dipFilter === 'war' && rel !== 'war') return false;
      if (dipFilter !== 'all' && dipFilter !== 'war' && liveBloc !== dipFilter) return false;
      if (!q) return true;
      return (
        fid.toLowerCase().includes(q) ||
        f.name.en.toLowerCase().includes(q) ||
        f.name.th.toLowerCase().includes(q) ||
        f.shortName.en.toLowerCase().includes(q) ||
        f.shortName.th.toLowerCase().includes(q) ||
        f.capitalName.en.toLowerCase().includes(q) ||
        f.capitalName.th.toLowerCase().includes(q)
      );
    });
  }, [strategic, leftPanel, dipQuery, dipFilter, rev]);

  const income = useMemo(
    () => (strategic ? getFactionDailyIncome(strategic, strategic.playerFaction) : { industry: 0, manpower: 0, oil: 0, politicalPower: 0, researchSpeed: 1 }),
    [strategic, rev]
  );

  if (!strategic) return null;

  const playerFac = strategic.factions[strategic.playerFaction];
  const playerDef = FACTIONS[strategic.playerFaction];
  const selectedProv = selectedProvinceId ? strategic.provinces[selectedProvinceId] : null;
  const selectedProvTpl = selectedProvinceId ? PROVINCE_BY_ID.get(selectedProvinceId) ?? null : null;
  const provArmies = selectedProvinceId
    ? strategic.armies.filter((a) => a.provinceId === selectedProvinceId)
    : [];
  const playerArmiesInProv = provArmies.filter((a) => a.factionId === strategic.playerFaction);
  const activeSelectedArmy = selectedArmyId
    ? strategic.armies.find((a) => a.id === selectedArmyId) ?? null
    : null;

  const setSpeed = (sp: 0 | 1 | 2 | 4) => {
    audioService.playClick();
    strategic.speed = sp;
    bumpRev();
  };

  const handleEnterIsometric = () => {
    const pb = strategic.pendingBattle;
    audioService.playOrder();
    enterPendingIsometricBattle();
    // Carry -35% encirclement supply penalty into TacticalBattleConfig
    if (pb && (pb.attackerUnsupplied || pb.defenderUnsupplied)) {
      const cfg = useGameStore.getState().activeTacticalConfig;
      if (cfg) {
        const playerUnsupplied = cfg.playerIsAttacker ? pb.attackerUnsupplied : pb.defenderUnsupplied;
        const enemyUnsupplied = cfg.playerIsAttacker ? pb.defenderUnsupplied : pb.attackerUnsupplied;
        useGameStore.setState({
          activeTacticalConfig: {
            ...cfg,
            playerAttackMult: playerUnsupplied
              ? cfg.playerAttackMult * UNSUPPLIED_COMBAT_MULT
              : cfg.playerAttackMult,
            playerDefenseMult: playerUnsupplied
              ? cfg.playerDefenseMult * UNSUPPLIED_COMBAT_MULT
              : cfg.playerDefenseMult,
            enemyAttackMult: enemyUnsupplied
              ? cfg.enemyAttackMult * UNSUPPLIED_COMBAT_MULT
              : cfg.enemyAttackMult,
            enemyDefenseMult: enemyUnsupplied
              ? cfg.enemyDefenseMult * UNSUPPLIED_COMBAT_MULT
              : cfg.enemyDefenseMult,
          },
        });
      }
    }
  };

  const handleAutoResolve = () => {
    const pb = strategic.pendingBattle;
    if (!pb) return;
    const atk = strategic.armies.find((a) => a.id === pb.attackerArmyId);
    const def = (pb.defenderArmyId ? strategic.armies.find((a) => a.id === pb.defenderArmyId) : null) ?? null;
    if (!atk) return;
    const extraDefenders = (pb.defenderArmyIds ?? [])
      .filter((id) => id !== pb.defenderArmyId)
      .map((id) => strategic.armies.find((a) => a.id === id))
      .filter((a): a is NonNullable<typeof a> => Boolean(a));

    const res = calculateAutoResolve(
      strategic,
      atk,
      def,
      pb.defenderFaction,
      pb.biome,
      pb.fortLevel,
      Math.random(),
      extraDefenders,
      pb.provinceId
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

  const handleExportJson = async () => {
    const res = await exportCampaignJsonFile(strategic);
    if (res.ok) {
      setSaveNotice(
        res.method === 'clipboard'
          ? lang === 'th'
            ? 'คัดลอก JSON ลงคลิปบอร์ดแล้ว'
            : 'COPIED JSON TO CLIPBOARD'
          : lang === 'th'
            ? 'ส่งออกไฟล์ JSON เรียบร้อย'
            : 'EXPORTED CAMPAIGN JSON'
      );
      setTimeout(() => setSaveNotice(null), 2500);
    }
  };

  const canBuildFactory =
    Boolean(selectedProv) &&
    playerFac.resources.industry >= BUILD_COSTS.factory.ic &&
    (selectedProv?.factories ?? 0) < BUILD_COSTS.factory.max;
  const canBuildFort =
    Boolean(selectedProv) &&
    playerFac.resources.industry >= BUILD_COSTS.fort.ic &&
    (selectedProv?.forts ?? 0) < BUILD_COSTS.fort.max;
  const canBuildAirbase =
    Boolean(selectedProv) &&
    playerFac.resources.industry >= BUILD_COSTS.airbase.ic &&
    !selectedProv?.hasAirbase;

  const canRecruitInf =
    playerFac.resources.industry >= RECRUIT_COSTS.infantry.ic &&
    playerFac.resources.manpower >= RECRUIT_COSTS.infantry.mp &&
    playerFac.resources.oil >= RECRUIT_COSTS.infantry.oil;
  const canRecruitArm =
    playerFac.resources.industry >= RECRUIT_COSTS.armor.ic &&
    playerFac.resources.manpower >= RECRUIT_COSTS.armor.mp &&
    playerFac.resources.oil >= RECRUIT_COSTS.armor.oil;
  const canRecruitArt =
    playerFac.resources.industry >= RECRUIT_COSTS.artillery.ic &&
    playerFac.resources.manpower >= RECRUIT_COSTS.artillery.mp &&
    playerFac.resources.oil >= RECRUIT_COSTS.artillery.oil;

  const mapModeButtons: { id: StrategicMapMode; label: string }[] = [
    { id: 'political', label: tText(UI_STRINGS.mapModes.political, lang) },
    { id: 'bloc', label: tText(UI_STRINGS.mapModes.bloc, lang) },
    { id: 'resource', label: tText(UI_STRINGS.mapModes.resource, lang) },
    { id: 'supply', label: sText('mapModeSupply', lang) },
  ];

  const playerArmies = strategic.armies.filter((a) => a.factionId === strategic.playerFaction);
  const playerTotalDivs = playerArmies.reduce((sum, a) => sum + a.infantry, 0);

  return (
    <div className="relative h-[100dvh] w-full overflow-hidden bg-[#DCE3EB] text-[#111111] select-none">
      {/* High-Definition Natural Earth 50m Vector SVG World Map */}
      <div ref={mountRef} className="absolute inset-0 touch-none" />

      {/* TOP SWISS ARCHITECTURAL DATA BAR */}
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
                  #{playerDef.military.rank} • {playerArmies.length} CORPS • {playerTotalDivs} DIV
                </div>
              </div>
            </div>
          </div>

          {/* Desktop 4-Resource + Order of Battle Tabular Strip */}
          <div className="hidden lg:flex items-stretch divide-x divide-[#111111] font-mono-num text-xs">
            {[
              { code: 'IC', val: Math.floor(playerFac.resources.industry), inc: income.industry },
              { code: 'MP', val: Math.floor(playerFac.resources.manpower), inc: income.manpower },
              { code: 'OIL', val: Math.floor(playerFac.resources.oil), inc: income.oil },
              { code: 'PP', val: Math.floor(playerFac.resources.politicalPower), inc: income.politicalPower },
            ].map((r) => (
              <div key={r.code} className="px-3 flex items-center gap-1.5">
                <span className="text-[10px] font-bold text-[#525252]">{r.code}</span>
                <span className="font-black text-[#111111]">{r.val}</span>
                <span className="text-[10px] font-bold text-[#1B3B6F]">+{r.inc}</span>
              </div>
            ))}
            <div
              className="hidden xl:flex px-3 items-center gap-2 bg-[#F4F2EC] text-[10px]"
              title="Motorized Supply & Navy Fleet"
            >
              <span className="font-bold text-[#525252]">MOT</span>
              <span className="font-black">{Math.round(playerDef.military.motorizedSupply * 100)}%</span>
              <span className="font-bold text-[#0369A1]">NAVY {playerDef.military.navyVessels}</span>
            </div>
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

      {/* ACTIVE MARCH ORDER BANNER */}
      {activeSelectedArmy && (
        <div className="absolute top-22 lg:top-16 left-1/2 -translate-x-1/2 z-30 border-2 border-[#111111] bg-[#D92B2B] text-[#FAFAF7] px-3.5 py-2 flex items-center gap-3 max-w-[92vw]">
          <span className="font-mono-num text-[11px] font-bold uppercase tracking-wider truncate">
            {sText('marchBanner', lang, { army: activeSelectedArmy.name })}
          </span>
          <button
            onClick={() => setSelectedArmy(null)}
            className="px-2 py-0.5 bg-[#111111] text-white font-mono-num text-[10px] font-bold uppercase cursor-pointer shrink-0"
          >
            ✕
          </button>
        </div>
      )}

      {/* LEFT SWISS INDEX TABS */}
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

      {/* LEFT DRAWER DOSSIER */}
      {leftPanel && (
        <aside className="absolute top-22 lg:top-16 left-3 right-3 sm:right-auto lg:left-52 z-30 sm:w-96 max-h-[calc(100dvh-140px)] overflow-y-auto border-2 border-[#111111] bg-[#FAFAF7]">
          <div className="sticky top-0 z-10 px-4 py-2.5 bg-[#111111] text-[#FAFAF7] flex items-center justify-between">
            <span className="font-mono-num text-[11px] font-bold uppercase tracking-[0.14em]">
              {leftPanel.toUpperCase()}
              {leftPanel === 'tech' && ` • ${Math.round(income.researchSpeed * 100)}% SPD`}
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
                      {branch.replace(/_/g, ' ')}
                    </div>
                    {TECH_TREE.filter((t) => t.branch === branch).map((tech) => {
                      const unlocked = playerFac.unlockedTechs.includes(tech.id);
                      const researching = playerFac.activeResearch?.techId === tech.id;
                      const prereqOk = !tech.prereq || playerFac.unlockedTechs.includes(tech.prereq);
                      const canAfford =
                        playerFac.resources.industry >= tech.costIC &&
                        playerFac.resources.politicalPower >= tech.costPP;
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
                                {Math.ceil(
                                  (playerFac.activeResearch!.totalDays - playerFac.activeResearch!.progressDays) /
                                    Math.max(0.1, income.researchSpeed)
                                )}
                                D
                              </span>
                            ) : (
                              <button
                                disabled={!prereqOk || !canAfford || Boolean(playerFac.activeResearch)}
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
              <div className="space-y-2.5">
                {/* Search + Bloc Filter Chips */}
                <div className="relative">
                  <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-[#525252]" />
                  <input
                    type="text"
                    value={dipQuery}
                    onChange={(e) => setDipQuery(e.target.value)}
                    placeholder={sText('searchNations', lang)}
                    className="w-full pl-8 pr-3 py-1.5 border border-[#111111] bg-[#F4F2EC] font-mono-num text-xs text-[#111111] focus:outline-none"
                  />
                </div>
                <div className="flex flex-wrap gap-1">
                  {DIP_FILTER_CHIPS.map((chip) => {
                    const active = dipFilter === chip.id;
                    const dotColor =
                      chip.id !== 'all' && chip.id !== 'war' ? BLOCS[chip.id].color : chip.id === 'war' ? '#D92B2B' : null;
                    return (
                      <button
                        key={chip.id}
                        onClick={() => setDipFilter(chip.id)}
                        className={`px-2 py-1 border border-[#111111] font-mono-num text-[9px] font-bold uppercase flex items-center gap-1 cursor-pointer ${
                          active ? 'bg-[#111111] text-[#FAFAF7]' : 'bg-[#F4F2EC] hover:bg-[#E8E4DA]'
                        }`}
                      >
                        {dotColor && (
                          <span className="w-2 h-2 border border-current shrink-0" style={{ backgroundColor: dotColor }} />
                        )}
                        <span>{chip.label}</span>
                      </button>
                    );
                  })}
                </div>

                <div className="divide-y divide-[#111111] border border-[#111111]">
                  {filteredDiplomacyIds.map((fid) => {
                    const f = FACTIONS[fid];
                    const rel = getRelation(strategic, strategic.playerFaction, fid);
                    const liveBloc = strategic.factions[fid]?.blocId ?? f.blocId;
                    const llCooldown = getLendLeaseCooldownRemaining(strategic, strategic.playerFaction, fid);
                    const canLendLease =
                      rel !== 'war' &&
                      llCooldown === 0 &&
                      playerFac.resources.industry >= 80 &&
                      playerFac.resources.oil >= 30;
                    return (
                      <div key={fid} className="p-3 bg-[#F4F2EC] space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <div className="text-xs font-bold uppercase flex items-center gap-2 min-w-0">
                            <span
                              className="w-2.5 h-2.5 border border-[#111111] shrink-0"
                              style={{ backgroundColor: f.color }}
                            />
                            <span className="truncate">{tText(f.shortName, lang)}</span>
                            <span className="font-mono-num text-[9px] text-[#525252] shrink-0">
                              {liveBloc === 'NON_ALIGNED' ? 'IND' : liveBloc.replace(/_/g, ' ')}
                            </span>
                          </div>
                          <span
                            className={`font-mono-num text-[9px] font-bold px-1.5 py-0.5 uppercase shrink-0 ${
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
                              disabled={playerFac.resources.politicalPower < 25}
                              onClick={() => {
                                if (performDiplomacyAction(strategic, strategic.playerFaction, fid, 'declare_war')) {
                                  audioService.playWarHorn();
                                  bumpRev();
                                }
                              }}
                              className="px-2.5 py-1.5 bg-[#D92B2B] hover:bg-[#111111] disabled:opacity-35 text-white font-mono-num text-[10px] font-bold uppercase cursor-pointer"
                            >
                              {tText(UI_STRINGS.diplomacy.declareWar, lang)} (25 PP)
                            </button>
                          )}
                          {rel === 'war' && (
                            <button
                              disabled={playerFac.resources.politicalPower < 40}
                              onClick={() => {
                                if (performDiplomacyAction(strategic, strategic.playerFaction, fid, 'offer_peace')) {
                                  audioService.playOrder();
                                  bumpRev();
                                }
                              }}
                              className="px-2.5 py-1.5 bg-[#1B3B6F] hover:bg-[#111111] disabled:opacity-35 text-white font-mono-num text-[10px] font-bold uppercase cursor-pointer"
                            >
                              {tText(UI_STRINGS.diplomacy.offerPeace, lang)} (40 PP)
                            </button>
                          )}
                          {rel === 'neutral' && (
                            <button
                              disabled={playerFac.resources.politicalPower < 60}
                              onClick={() => {
                                if (performDiplomacyAction(strategic, strategic.playerFaction, fid, 'invite_bloc')) {
                                  audioService.playOrder();
                                  bumpRev();
                                }
                              }}
                              className="px-2.5 py-1.5 border border-[#111111] bg-[#FAFAF7] hover:bg-[#111111] hover:text-white disabled:opacity-35 font-mono-num text-[10px] font-bold uppercase cursor-pointer"
                            >
                              {tText(UI_STRINGS.diplomacy.inviteBloc, lang)} (60 PP)
                            </button>
                          )}
                          {rel !== 'war' && (
                            <button
                              disabled={!canLendLease}
                              onClick={() => {
                                if (performDiplomacyAction(strategic, strategic.playerFaction, fid, 'lend_lease')) {
                                  audioService.playClick();
                                  bumpRev();
                                }
                              }}
                              className="px-2.5 py-1.5 border border-[#111111] bg-[#FAFAF7] hover:bg-[#111111] hover:text-white disabled:opacity-35 font-mono-num text-[10px] font-bold uppercase cursor-pointer"
                            >
                              {llCooldown > 0
                                ? `LEND-LEASE (${sText('cooldownDays', lang, { days: llCooldown })})`
                                : 'LEND-LEASE (80 IC / 30 OIL)'}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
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

      {/* RIGHT PROVINCE & ARMY DOSSIER */}
      {selectedProv && selectedProvTpl && (
        <aside className="absolute bottom-16 lg:bottom-auto lg:top-16 left-3 right-3 sm:left-auto sm:right-4 z-20 sm:w-84 max-h-[54dvh] lg:max-h-[calc(100dvh-190px)] overflow-y-auto border-2 border-[#111111] bg-[#FAFAF7]">
          <div className="px-4 py-2.5 bg-[#111111] text-[#FAFAF7] flex items-start justify-between gap-2">
            <div>
              <div className="font-display text-sm font-black uppercase tracking-tight leading-tight">
                {tText(selectedProvTpl.name, lang)}
              </div>
              <div className="font-mono-num text-[10px] text-[#CCCCCC] mt-0.5">
                {selectedProvTpl.lat.toFixed(1)}°N, {selectedProvTpl.lon.toFixed(1)}°E •{' '}
                {FACTIONS[selectedProv.owner] ? tText(FACTIONS[selectedProv.owner].shortName, lang) : selectedProv.owner}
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
                <div className="text-sm font-black">{selectedProv.factories}/{BUILD_COSTS.factory.max}</div>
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
                    disabled={!canBuildFactory}
                    onClick={() => {
                      if (buildInProvince(strategic, strategic.playerFaction, selectedProv.id, 'factory')) {
                        audioService.playOrder();
                        bumpRev();
                      }
                    }}
                    className="py-2 border border-[#111111] bg-[#F4F2EC] hover:bg-[#111111] hover:text-white disabled:opacity-30 font-mono-num text-[10px] font-bold cursor-pointer"
                  >
                    +FAC {BUILD_COSTS.factory.ic}
                  </button>
                  <button
                    disabled={!canBuildFort}
                    onClick={() => {
                      if (buildInProvince(strategic, strategic.playerFaction, selectedProv.id, 'fort')) {
                        audioService.playOrder();
                        bumpRev();
                      }
                    }}
                    className="py-2 border border-[#111111] bg-[#F4F2EC] hover:bg-[#111111] hover:text-white disabled:opacity-30 font-mono-num text-[10px] font-bold cursor-pointer"
                  >
                    +FRT {BUILD_COSTS.fort.ic}
                  </button>
                  <button
                    disabled={!canBuildAirbase}
                    onClick={() => {
                      if (buildInProvince(strategic, strategic.playerFaction, selectedProv.id, 'airbase')) {
                        audioService.playOrder();
                        bumpRev();
                      }
                    }}
                    className="py-2 border border-[#111111] bg-[#F4F2EC] hover:bg-[#111111] hover:text-white disabled:opacity-30 font-mono-num text-[10px] font-bold cursor-pointer"
                  >
                    +AIR {BUILD_COSTS.airbase.ic}
                  </button>
                </div>

                <div className="grid grid-cols-3 gap-1">
                  <button
                    disabled={!canRecruitInf}
                    title={`IC:${RECRUIT_COSTS.infantry.ic} MP:${RECRUIT_COSTS.infantry.mp} OIL:${RECRUIT_COSTS.infantry.oil}`}
                    onClick={() => {
                      if (recruitDivision(strategic, strategic.playerFaction, selectedProv.id, 'infantry')) {
                        audioService.playOrder();
                        bumpRev();
                      }
                    }}
                    className="py-2 bg-[#111111] hover:bg-[#D92B2B] disabled:opacity-30 text-[#FAFAF7] font-mono-num text-[10px] font-bold cursor-pointer"
                  >
                    +INF {RECRUIT_COSTS.infantry.ic}
                  </button>
                  <button
                    disabled={!canRecruitArm}
                    title={`IC:${RECRUIT_COSTS.armor.ic} MP:${RECRUIT_COSTS.armor.mp} OIL:${RECRUIT_COSTS.armor.oil}`}
                    onClick={() => {
                      if (recruitDivision(strategic, strategic.playerFaction, selectedProv.id, 'armor')) {
                        audioService.playOrder();
                        bumpRev();
                      }
                    }}
                    className="py-2 bg-[#111111] hover:bg-[#D92B2B] disabled:opacity-30 text-[#FAFAF7] font-mono-num text-[10px] font-bold cursor-pointer"
                  >
                    +ARM {RECRUIT_COSTS.armor.ic}
                  </button>
                  <button
                    disabled={!canRecruitArt}
                    title={`IC:${RECRUIT_COSTS.artillery.ic} MP:${RECRUIT_COSTS.artillery.mp} OIL:${RECRUIT_COSTS.artillery.oil}`}
                    onClick={() => {
                      if (recruitDivision(strategic, strategic.playerFaction, selectedProv.id, 'artillery')) {
                        audioService.playOrder();
                        bumpRev();
                      }
                    }}
                    className="py-2 bg-[#111111] hover:bg-[#D92B2B] disabled:opacity-30 text-[#FAFAF7] font-mono-num text-[10px] font-bold cursor-pointer"
                  >
                    +ART {RECRUIT_COSTS.artillery.ic}
                  </button>
                </div>
              </div>
            )}

            <div className="border-t border-[#111111] pt-2.5 space-y-2">
              <div className="font-mono-num text-[10px] font-bold uppercase tracking-wider text-[#525252]">
                {tText(UI_STRINGS.province.garrison, lang)} ({provArmies.length})
              </div>
              {provArmies.length === 0 ? (
                <div className="font-mono-num text-xs text-[#777777]">NONE</div>
              ) : (
                provArmies.map((a) => {
                  const mine = a.factionId === strategic.playerFaction;
                  const active = selectedArmyId === a.id;
                  const divCount = getArmyDivisionCount(a);
                  const queuedHops = (a.targetProvinceId ? 1 : 0) + (a.path?.length ?? 0);
                  const canReinforce =
                    mine &&
                    !a.unsupplied &&
                    playerFac.resources.industry >= REINFORCE_COST.ic &&
                    playerFac.resources.manpower >= REINFORCE_COST.mp &&
                    playerFac.resources.oil >= REINFORCE_COST.oil;

                  return (
                    <div
                      key={a.id}
                      className={`border border-[#111111] transition-colors ${
                        active ? 'bg-[#D92B2B] text-white' : 'bg-[#F4F2EC]'
                      }`}
                    >
                      <button
                        onClick={() => {
                          if (mine) {
                            audioService.playClick();
                            setSelectedArmy(active ? null : a.id);
                          }
                        }}
                        className={`w-full text-left p-2.5 text-xs ${mine ? 'cursor-pointer' : 'cursor-default'}`}
                      >
                        <div className="font-bold uppercase flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className="w-2.5 h-2.5 border border-current shrink-0"
                              style={{ backgroundColor: FACTIONS[a.factionId]?.color ?? '#111111' }}
                            />
                            <span className="truncate">{a.name}</span>
                          </div>
                          {a.unsupplied ? (
                            <span className="font-mono-num text-[9px] font-black px-1 py-0.5 bg-[#111111] text-[#FAFAF7] flex items-center gap-0.5 shrink-0">
                              <AlertTriangle className="w-2.5 h-2.5 text-[#D92B2B]" />
                              -35%
                            </span>
                          ) : (
                            <span className="font-mono-num text-[9px] font-bold opacity-80 shrink-0">
                              {Math.round(a.morale)}%
                            </span>
                          )}
                        </div>
                        <div className="font-mono-num text-[10px] mt-1 opacity-90 flex items-center justify-between gap-2">
                          <span>
                            INF:{a.infantry} ARM:{a.armor} ART:{a.artillery} AIR:{a.airSupport}
                          </span>
                          {(a.veterancy ?? 0) > 0 && <span>★{a.veterancy}</span>}
                        </div>
                        {queuedHops > 0 && (
                          <div className="font-mono-num text-[9px] font-bold mt-1 uppercase opacity-85">
                            → {sText('routeQueued', lang, { hops: queuedHops })}
                          </div>
                        )}
                      </button>

                      {/* Player Army Operational Controls: Split, Merge, Reinforce, Halt */}
                      {mine && (
                        <div className="grid grid-cols-4 border-t border-[#111111] divide-x divide-[#111111] bg-[#FAFAF7] text-[#111111] font-mono-num text-[9px] font-bold uppercase">
                          <button
                            disabled={divCount < 2}
                            onClick={() => {
                              if (splitArmy(strategic, a.id)) {
                                audioService.playClick();
                                bumpRev();
                              }
                            }}
                            className="py-1.5 flex items-center justify-center gap-1 hover:bg-[#111111] hover:text-white disabled:opacity-30 cursor-pointer"
                            title={sText('splitArmy', lang)}
                          >
                            <Scissors className="w-3 h-3" />
                            <span>{sText('splitArmy', lang)}</span>
                          </button>
                          <button
                            disabled={playerArmiesInProv.length < 2}
                            onClick={() => {
                              if (mergeArmies(strategic, a.id)) {
                                audioService.playOrder();
                                bumpRev();
                              }
                            }}
                            className="py-1.5 flex items-center justify-center gap-1 hover:bg-[#111111] hover:text-white disabled:opacity-30 cursor-pointer"
                            title={sText('mergeArmies', lang)}
                          >
                            <Combine className="w-3 h-3" />
                            <span>{sText('mergeArmies', lang)}</span>
                          </button>
                          <button
                            disabled={!canReinforce}
                            onClick={() => {
                              if (reinforceArmy(strategic, a.id)) {
                                audioService.playOrder();
                                bumpRev();
                              }
                            }}
                            className="py-1.5 flex items-center justify-center gap-1 hover:bg-[#1B3B6F] hover:text-white disabled:opacity-30 cursor-pointer"
                            title={`${REINFORCE_COST.ic} IC / ${REINFORCE_COST.mp} MP / ${REINFORCE_COST.oil} OIL`}
                          >
                            <HeartPulse className="w-3 h-3" />
                            <span>+1</span>
                          </button>
                          <button
                            disabled={!a.targetProvinceId}
                            onClick={() => {
                              if (cancelArmyMove(strategic, a.id)) {
                                audioService.playClick();
                                bumpRev();
                              }
                            }}
                            className="py-1.5 flex items-center justify-center gap-1 hover:bg-[#D92B2B] hover:text-white disabled:opacity-30 cursor-pointer"
                            title={sText('cancelMarch', lang)}
                          >
                            <Ban className="w-3 h-3" />
                            <span>{sText('cancelMarch', lang)}</span>
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
              <p className="text-[10px] text-[#525252] leading-snug">{sText('multiHopHint', lang)}</p>
            </div>
          </div>
        </aside>
      )}

      {/* BOTTOM-LEFT TOUCH ZOOM + 4-MODE MAP SWITCHER */}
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
          {mapModeButtons.map((m) => (
            <button
              key={m.id}
              onClick={() => {
                audioService.playClick();
                setMapMode(m.id);
              }}
              className={`px-2.5 sm:px-3 py-2 font-mono-num text-[10px] md:text-[11px] font-bold uppercase tracking-wider cursor-pointer transition-colors ${
                mapMode === m.id ? 'bg-[#111111] text-[#FAFAF7]' : 'hover:bg-[#E8E4DA]'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>
      </div>

      {/* BOTTOM-RIGHT SWISS WIRE TICKER */}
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
          onEnterIsometric={handleEnterIsometric}
          onAutoResolve={handleAutoResolve}
        />
      )}

      {strategic.campaignOutcome && !strategic.campaignOutcome.dismissed && (
        <CampaignChronicleModal
          state={strategic}
          outcome={strategic.campaignOutcome}
          lang={lang}
          onContinue={() => {
            audioService.playClick();
            dismissCampaignOutcome(strategic);
            bumpRev();
          }}
          onNewCampaign={() => {
            audioService.playOrder();
            goToScreen('nation_select');
          }}
          onReturnTitle={() => {
            audioService.playClick();
            goToScreen('title');
          }}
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
                {ownerDef ? tText(ownerDef.shortName, lang) : hp.owner} • {blocId.replace(/_/g, ' ')}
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
