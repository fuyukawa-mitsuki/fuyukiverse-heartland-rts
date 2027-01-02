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
  Eye,
  Shield,
} from 'lucide-react';
import { BLOCS, BlocId, FACTIONS, FactionId } from '../data/factions';
import { SPECIAL_CHARACTERS } from '../data/characters';
import { TECH_TREE, TechBranch } from '../data/techTree';
import { PROVINCE_BY_ID, STATE_BY_ID } from '../data/worldMap';
import { UI_STRINGS, tText } from '../data/i18n';
import { sText } from '../data/strategicI18n';
import { useGameStore } from '../store/gameStore';
import { AirMissionKind, FleetMissionKind, StateBuildingKind, TheaterStance, formatCampaignDate } from '../engine/strategic/types';
import {
  AIR_WING_BUILD_COST,
  BRIGADES_PER_DIVISION,
  BRIGADE_RECRUIT_COSTS,
  FLEET_BUILD_COST,
  MAX_ARMIES_PER_GROUP,
  MAX_DIVISIONS_PER_ARMY,
  PROVINCE_BUILD_COSTS,
  RECRUIT_COSTS,
  REINFORCE_COST,
  STATE_BUILD_COSTS,
  applyBattleOutcomeToStrategic,
  assignArmyToGroup,
  assignGroupToTheater,
  buildInProvince,
  buildInState,
  buildStrategicAirWing,
  buildStrategicFleet,
  cancelArmyMove,
  createCommandArmyGroup,
  createOrUpdateTheater,
  demobilizeSurplusBrigades,
  dismissCampaignOutcome,
  ensureStatesInitialized,
  getArmyDivisionCount,
  getArmyTotalBrigades,
  getFactionDailyIncome,
  getLendLeaseCooldownRemaining,
  getProvinceCoreOwner,
  getProvinceExtractionRates,
  getRelation,
  getStateBuildingSlotInfo,
  getTruceRemainingDays,
  isProvinceCore,
  isStateDemilitarized,
  mergeArmies,
  orderArmyMove,
  orderFleetMove,
  pacifyProvince,
  performDiplomacyAction,
  rebaseAirWing,
  recruitBrigade,
  recruitDivision,
  reinforceArmy,
  resolveEventChoice,
  returnCoreProvince,
  sanitizeAndMigrateStrategicState,
  setAirWingMission,
  setFleetMission,
  splitArmy,
  startResearch,
  tickStrategic,
} from '../engine/strategic/strategicEngine';
import { runStrategicAI } from '../engine/strategic/strategicAI';
import { UNSUPPLIED_COMBAT_MULT, calculateAutoResolve, isCoastalProvince } from '../engine/strategic/autoResolve';
import { StrategicMapMode, StrategicMapRenderer } from '../renderers/StrategicMapRenderer';
import { audioService } from '../services/audioService';
import { exportCampaignJsonFile, saveCampaignToSlot } from '../services/saveService';
import { EventModal } from './EventModal';
import { BattlePromptModal } from './BattlePromptModal';
import { CampaignChronicleModal } from './CampaignChronicleModal';
import { PeaceConferenceModal } from './PeaceConferenceModal';

type LeftPanel = null | 'tech' | 'diplomacy' | 'characters' | 'save' | 'oob' | 'air_naval';
type DipFilter = 'all' | 'war' | BlocId;
type NewsFilter = 'all' | 'mine';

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
    selectedAirWingId,
    mapMode,
    rev,
    setSelectedProvince,
    setSelectedArmy,
    setSelectedAirWing,
    setMapMode,
    bumpRev,
    openBilateralPeace,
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
  const [newsFilter, setNewsFilter] = useState<NewsFilter>('all');
  const [recruitScale, setRecruitScale] = useState<'brigade' | 'division'>('brigade');

  useEffect(() => {
    audioService.setMusicMode('strategic');
    audioService.setBiomeAmbience(null);
  }, []);

  useEffect(() => {
    if (strategic && (strategic.needsOobMigration || !strategic.commandGroups?.length)) {
      sanitizeAndMigrateStrategicState(strategic);
      bumpRev();
    }
  }, [strategic]);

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
          store.lang,
          store.selectedAirWingId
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
      rendererRef.current.syncState(
        strategic,
        selectedProvinceId,
        selectedArmyId,
        mapMode,
        lang,
        selectedAirWingId
      );
    }
  }, [strategic, selectedProvinceId, selectedArmyId, selectedAirWingId, mapMode, lang, rev]);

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
      if (st && st.speed > 0 && !st.activeEvent && !st.pendingBattle && !st.activePeaceConference && !outcomeBlocking) {
        const hadEvent = Boolean(st.activeEvent);
        const hadBattle = Boolean(st.pendingBattle);
        const hadPeace = Boolean(st.activePeaceConference);
        const dtDays = dt * st.speed * 1.2;
        tickStrategic(st, dtDays);

        aiAccum += dtDays;
        if (aiAccum >= 3 && !st.activePeaceConference) {
          aiAccum = 0;
          runStrategicAI(st, store.aiDifficulty);
        }

        if ((!hadEvent && st.activeEvent) || (!hadBattle && st.pendingBattle) || (!hadPeace && st.activePeaceConference)) {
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
    () =>
      strategic
        ? getFactionDailyIncome(strategic, strategic.playerFaction)
        : {
            industry: 0,
            manpower: 0,
            oil: 0,
            politicalPower: 0,
            researchSpeed: 1,
            grossIndustry: 0,
            grossManpower: 0,
            grossOil: 0,
            netIndustry: 0,
            netManpower: 0,
            netOil: 0,
            netPoliticalPower: 0,
            upkeep: {
              ic: 0,
              mp: 0,
              oil: 0,
              totalDivisions: 0,
              totalBrigades: 0,
              forceLimit: 6,
              overCapRatio: 0,
              inDeficit: false,
              oilDeficit: false,
            },
            stability: 82,
          },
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

  const toggleObserveMode = () => {
    audioService.playClick();
    strategic.observeMode = !strategic.observeMode;
    if (strategic.observeMode && strategic.activeEvent) {
      const firstChoice = strategic.activeEvent.choices[0];
      if (firstChoice) resolveEventChoice(strategic, firstChoice);
    }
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

  const statesMap = ensureStatesInitialized(strategic);
  const selectedStateId = selectedProvTpl?.stateId ?? selectedProv?.stateId ?? null;
  const selectedStateTpl = selectedStateId ? (STATE_BY_ID.get(selectedStateId) ?? null) : null;
  const selectedStateRt = selectedStateId ? (statesMap[selectedStateId] ?? null) : null;
  const selectedStateSlots = selectedStateId
    ? getStateBuildingSlotInfo(strategic, selectedStateId)
    : { used: 0, max: 0, free: 0 };

  const selectedProvCoastal = Boolean(selectedProv && isCoastalProvince(selectedProv.id));
  const canBuildFort =
    Boolean(selectedProv) &&
    playerFac.resources.industry >= PROVINCE_BUILD_COSTS.fort.ic &&
    (selectedProv?.forts ?? 0) < PROVINCE_BUILD_COSTS.fort.max;
  const canBuildNavalPort =
    selectedProvCoastal &&
    playerFac.resources.industry >= PROVINCE_BUILD_COSTS.naval_port.ic &&
    (selectedProv?.navalPort ?? 0) < PROVINCE_BUILD_COSTS.naval_port.max;
  const canBuildSupplyDepot =
    Boolean(selectedProv) &&
    playerFac.resources.industry >= PROVINCE_BUILD_COSTS.supply_depot.ic &&
    !selectedProv?.supplyDepot;

  const isBankruptFreeze = (playerFac.deficitDays ?? 0) >= 5;
  const activeRecruitCosts = recruitScale === 'brigade' ? BRIGADE_RECRUIT_COSTS : RECRUIT_COSTS;

  const canRecruitInf =
    !isBankruptFreeze &&
    playerFac.resources.industry >= activeRecruitCosts.infantry.ic &&
    playerFac.resources.manpower >= activeRecruitCosts.infantry.mp &&
    playerFac.resources.oil >= activeRecruitCosts.infantry.oil;
  const canRecruitArm =
    !isBankruptFreeze &&
    playerFac.resources.industry >= activeRecruitCosts.armor.ic &&
    playerFac.resources.manpower >= activeRecruitCosts.armor.mp &&
    playerFac.resources.oil >= activeRecruitCosts.armor.oil;
  const canRecruitArt =
    !isBankruptFreeze &&
    playerFac.resources.industry >= activeRecruitCosts.artillery.ic &&
    playerFac.resources.manpower >= activeRecruitCosts.artillery.mp &&
    playerFac.resources.oil >= activeRecruitCosts.artillery.oil;

  const mapModeButtons: { id: StrategicMapMode; label: string }[] = [
    { id: 'political', label: tText(UI_STRINGS.mapModes.political, lang) },
    { id: 'bloc', label: tText(UI_STRINGS.mapModes.bloc, lang) },
    { id: 'state', label: lang === 'th' ? 'รัฐ' : 'STATES' },
    { id: 'resource', label: tText(UI_STRINGS.mapModes.resource, lang) },
    { id: 'supply', label: sText('mapModeSupply', lang) },
    { id: 'resistance', label: lang === 'th' ? 'การต่อต้าน' : 'RESIST' },
  ];

  const playerArmies = strategic.armies.filter((a) => a.factionId === strategic.playerFaction);
  const playerGroups = (strategic.commandGroups ?? []).filter((g) => g.factionId === strategic.playerFaction);
  const playerTheaters = (strategic.theaters ?? []).filter((t) => t.factionId === strategic.playerFaction);
  const worldTension = Math.round(strategic.worldTension ?? 18);
  const playerStability = Math.round(playerFac.stability ?? income.stability ?? 82);
  const upkeepInfo = income.upkeep;
  const overForceCap = upkeepInfo.totalDivisions > upkeepInfo.forceLimit;
  const fmtSigned = (n: number) => `${n >= 0 ? '+' : ''}${n.toFixed(1)}`;

  return (
    <div className="relative h-[100dvh] w-full overflow-hidden bg-[#DCE3EB] text-[#111111] select-none">
      {/* High-Definition Natural Earth 50m Vector SVG World Map */}
      <div ref={mountRef} className="absolute inset-0 touch-none" />

      {/* TOP SWISS ARCHITECTURAL DATA BAR */}
      <header className="absolute top-0 left-0 right-0 z-20 bg-[#FAFAF7] border-b-2 border-[#111111]">
        <div className="h-12 flex items-stretch justify-between">
          {/* Left: Mobile Menu Toggle + Nation Identity */}
          <div className="flex items-stretch shrink-0">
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
            <div className="flex items-center gap-2 px-2.5 xl:px-3.5 border-r-2 border-[#111111] bg-[#111111] text-[#FAFAF7]">
              <span className="w-2.5 h-2.5 border border-[#FAFAF7] shrink-0" style={{ backgroundColor: playerDef.color }} />
              <div>
                <div className="font-display text-xs font-black uppercase tracking-wider leading-none">
                  {playerDef.id} <span className="hidden xl:inline">// {tText(playerDef.shortName, lang)}</span>
                </div>
                <div className="hidden sm:block font-mono-num text-[9px] uppercase tracking-wider text-[#CCCCCC] mt-0.5">
                  #{playerDef.military.rank} • {playerArmies.length} ARMY
                </div>
              </div>
            </div>
          </div>

          {/* Desktop 4-Resource Net Upkeep + Force Limit / Stability / World Tension Strip */}
          <div className="hidden lg:flex items-stretch divide-x divide-[#111111] font-mono-num text-[11px] min-w-0">
            {[
              {
                code: 'IC',
                val: Math.floor(playerFac.resources.industry),
                net: income.netIndustry,
                gross: income.grossIndustry,
                upkeep: upkeepInfo.ic,
              },
              {
                code: 'MP',
                val: Math.floor(playerFac.resources.manpower),
                net: income.netManpower,
                gross: income.grossManpower,
                upkeep: upkeepInfo.mp,
              },
              {
                code: 'OIL',
                val: Math.floor(playerFac.resources.oil),
                net: income.netOil,
                gross: income.grossOil,
                upkeep: upkeepInfo.oil,
              },
              {
                code: 'PP',
                val: Math.floor(playerFac.resources.politicalPower),
                net: income.netPoliticalPower,
                gross: income.politicalPower,
                upkeep: 0,
              },
            ].map((r) => {
              const neg = r.net < 0;
              return (
                <div
                  key={r.code}
                  className={`px-2 xl:px-2.5 flex items-center gap-1 ${neg ? 'bg-[#FEE2E2]' : ''}`}
                  title={`${r.code} — Gross +${r.gross.toFixed(1)} / Upkeep -${r.upkeep.toFixed(1)} = Net ${fmtSigned(r.net)}/day`}
                >
                  <span className="text-[9px] font-bold text-[#525252]">{r.code}</span>
                  <span className="font-black text-[#111111]">{r.val}</span>
                  <span className={`text-[9px] font-bold ${neg ? 'text-[#D92B2B]' : 'text-[#1B3B6F]'}`}>
                    {fmtSigned(r.net)}
                  </span>
                </div>
              );
            })}
            <button
              onClick={() => {
                audioService.playClick();
                setLeftPanel(leftPanel === 'oob' ? null : 'oob');
              }}
              className={`px-2 xl:px-2.5 flex items-center gap-1.5 cursor-pointer hover:bg-[#E8E4DA] ${
                overForceCap || upkeepInfo.inDeficit ? 'bg-[#FEE2E2] text-[#D92B2B]' : 'bg-[#F4F2EC]'
              }`}
              title={`Force Limit: ${upkeepInfo.totalDivisions}/${upkeepInfo.forceLimit} Divs (${upkeepInfo.totalBrigades} Brigades). Exceeding cap doubles upkeep!`}
            >
              <span className="text-[9px] font-bold opacity-75">DIV</span>
              <span className="font-black">
                {Math.round(upkeepInfo.totalDivisions)}/{upkeepInfo.forceLimit}
              </span>
            </button>
            <div
              className={`px-2 xl:px-2.5 flex items-center gap-1 ${
                playerStability < 45 ? 'bg-[#FEE2E2] text-[#D92B2B]' : 'bg-[#F4F2EC]'
              }`}
              title={`National Stability: ${playerStability}% (Below 70% reduces civilian IC output; below 30% stalls tech labs)`}
            >
              <span className="text-[9px] font-bold opacity-75">STAB</span>
              <span className="font-black">{playerStability}%</span>
            </div>
            <div
              className={`px-2 xl:px-2.5 flex items-center gap-1 ${
                worldTension >= 50 ? 'bg-[#111111] text-[#FAFAF7]' : 'bg-[#F4F2EC]'
              }`}
              title={`World Tension: ${worldTension}% — Drives global crises & Great Power wars`}
            >
              <span className={`text-[9px] font-bold ${worldTension >= 50 ? 'text-[#D92B2B]' : 'text-[#525252]'}`}>
                WT
              </span>
              <span className="font-black">{worldTension}%</span>
            </div>
          </div>

          {/* Date, Observe, Speed & System Controls */}
          <div className="flex items-stretch border-l-2 border-[#111111] shrink-0">
            <div className="px-1.5 xl:px-3 flex items-center font-mono-num text-[10px] xl:text-xs font-black uppercase tracking-tight bg-[#F4F2EC] border-r border-[#111111] min-w-[76px] xl:min-w-[112px] justify-center">
              {formatCampaignDate(strategic.day, lang)}
            </div>
            <button
              onClick={toggleObserveMode}
              className={`px-2 border-r border-[#111111] font-mono-num text-[9px] font-black uppercase flex items-center gap-1 cursor-pointer transition-colors ${
                strategic.observeMode
                  ? 'bg-[#1B3B6F] text-[#FAFAF7]'
                  : 'bg-[#FAFAF7] text-[#111111] hover:bg-[#E8E4DA]'
              }`}
              title={
                lang === 'th'
                  ? 'โหมดสังเกตการณ์: ข้ามหน้าต่างเหตุการณ์อัตโนมัติเพื่อให้โลกดำเนินไปโดยไม่หยุดชะงัก'
                  : 'Observe Mode: Auto-resolve crisis popups silently into World News without pausing'
              }
              aria-label="Toggle Observe Mode"
            >
              <Eye className="w-3 h-3" />
              <span className="hidden xl:inline">{strategic.observeMode ? 'OBS ON' : 'OBS'}</span>
            </button>
            <div className="flex items-stretch divide-x divide-[#111111] border-r border-[#111111]">
              <button
                onClick={() => setSpeed(0)}
                className={`px-1.5 xl:px-2 cursor-pointer ${strategic.speed === 0 ? 'bg-[#D92B2B] text-white' : 'bg-[#FAFAF7] hover:bg-[#E8E4DA]'}`}
                title="Pause"
              >
                <Pause className="w-3.5 h-3.5" />
              </button>
              {([1, 2, 4] as const).map((sp) => (
                <button
                  key={sp}
                  onClick={() => setSpeed(sp)}
                  className={`px-1.5 xl:px-2 font-mono-num text-[10px] font-bold cursor-pointer ${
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
              className="px-2 border-r border-[#111111] text-[10px] font-bold uppercase hover:bg-[#111111] hover:text-[#FAFAF7] cursor-pointer"
            >
              {lang === 'en' ? 'TH' : 'EN'}
            </button>
            <button
              onClick={() => {
                audioService.playClick();
                setSettingsOpen(true);
              }}
              className="px-2 border-r border-[#111111] hover:bg-[#111111] hover:text-[#FAFAF7] cursor-pointer flex items-center"
              title="Settings"
              aria-label="Open Settings"
            >
              <Settings className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => setMuted(audioService.toggleMute())}
              className="hidden sm:flex items-center px-2 border-r border-[#111111] hover:bg-[#111111] hover:text-[#FAFAF7] cursor-pointer"
            >
              {muted ? <VolumeX className="w-3.5 h-3.5 text-[#D92B2B]" /> : <Volume2 className="w-3.5 h-3.5" />}
            </button>
            <button
              onClick={() => goToScreen('title')}
              className="px-2 hover:bg-[#D92B2B] hover:text-white cursor-pointer"
              title="Title Menu"
            >
              <Home className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Mobile Compact Resource + Upkeep Strip (< lg) */}
        <div className="lg:hidden grid grid-cols-6 border-t border-[#111111] divide-x divide-[#111111] bg-[#F4F2EC] font-mono-num text-[10px]">
          {[
            { code: 'IC', val: Math.floor(playerFac.resources.industry), neg: income.netIndustry < 0 },
            { code: 'MP', val: Math.floor(playerFac.resources.manpower), neg: income.netManpower < 0 },
            { code: 'OIL', val: Math.floor(playerFac.resources.oil), neg: income.netOil < 0 },
            { code: 'DIV', val: `${Math.round(upkeepInfo.totalDivisions)}/${upkeepInfo.forceLimit}`, neg: overForceCap },
            { code: 'STB', val: `${playerStability}%`, neg: playerStability < 45 },
            { code: 'WT', val: `${worldTension}%`, neg: worldTension >= 60 },
          ].map((r) => (
            <div
              key={r.code}
              className={`py-1 px-1.5 flex items-center justify-between ${r.neg ? 'bg-[#FEE2E2] text-[#D92B2B]' : ''}`}
            >
              <span className="text-[8px] font-bold opacity-70">{r.code}</span>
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
            { id: 'oob', num: '05', label: { en: 'OOB & Theaters', th: 'จัดทัพและแนวรบ' } },
            { id: 'air_naval', num: '06', label: { en: 'Air & Naval', th: 'ทัพเรือและอากาศ' } },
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
              {leftPanel === 'air_naval'
                ? lang === 'th'
                  ? '06 // ทัพเรือและอากาศ'
                  : '06 // AIR & NAVAL'
                : leftPanel.toUpperCase()}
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
                    const puppetOf = strategic.factions[fid]?.puppetOf ?? strategic.puppets?.[fid] ?? null;
                    const truceDays = getTruceRemainingDays(strategic, strategic.playerFaction, fid);
                    const llCooldown = getLendLeaseCooldownRemaining(strategic, strategic.playerFaction, fid);
                    const canLendLease =
                      rel !== 'war' &&
                      llCooldown === 0 &&
                      playerFac.resources.industry >= 80 &&
                      playerFac.resources.oil >= 30;
                    return (
                      <div key={fid} className="p-3 bg-[#F4F2EC] space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <div className="text-xs font-bold uppercase flex items-center gap-1.5 min-w-0">
                            <span
                              className="w-2.5 h-2.5 border border-[#111111] shrink-0"
                              style={{ backgroundColor: f.color }}
                            />
                            <span className="truncate">{tText(f.shortName, lang)}</span>
                            <span className="font-mono-num text-[9px] text-[#525252] shrink-0">
                              {liveBloc === 'NON_ALIGNED' ? 'IND' : liveBloc.replace(/_/g, ' ')}
                            </span>
                            {puppetOf && (
                              <span className="font-mono-num text-[8px] font-extrabold px-1 bg-[#1B3B6F] text-white shrink-0">
                                {lang === 'th' ? `หุ่นเชิด ${puppetOf}` : `PUPPET:${puppetOf}`}
                              </span>
                            )}
                            {truceDays > 0 && (
                              <span className="font-mono-num text-[8px] font-extrabold px-1 border border-[#111111] bg-[#FAFAF7] text-[#111111] shrink-0">
                                {lang === 'th' ? `สงบศึก ${truceDays}ว.` : `TRUCE ${truceDays}D`}
                              </span>
                            )}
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
                              disabled={playerFac.resources.politicalPower < 25 || truceDays > 0}
                              onClick={() => {
                                if (performDiplomacyAction(strategic, strategic.playerFaction, fid, 'declare_war')) {
                                  audioService.playWarHorn();
                                  bumpRev();
                                }
                              }}
                              className="px-2.5 py-1.5 bg-[#D92B2B] hover:bg-[#111111] disabled:opacity-35 text-white font-mono-num text-[10px] font-bold uppercase cursor-pointer"
                            >
                              {truceDays > 0
                                ? `${lang === 'th' ? 'ติดสนธิสัญญาสงบศึก' : 'TRUCE ACTIVE'} (${truceDays}D)`
                                : `${tText(UI_STRINGS.diplomacy.declareWar, lang)} (25 PP)`}
                            </button>
                          )}
                          {rel === 'war' && (
                            <button
                              onClick={() => {
                                if (openBilateralPeace(fid)) {
                                  audioService.playOrder();
                                }
                              }}
                              className="px-2.5 py-1.5 bg-[#1B3B6F] hover:bg-[#111111] text-white font-mono-num text-[10px] font-bold uppercase cursor-pointer"
                            >
                              {lang === 'th' ? 'เจรจาสนธิสัญญาสันติภาพ' : 'NEGOTIATE PEACE'}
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

            {leftPanel === 'oob' && (
              <div className="space-y-4">
                {/* Fiscal Upkeep & Force Limit Dossier */}
                <div className={`p-3 border border-[#111111] space-y-1.5 ${upkeepInfo.inDeficit || overForceCap ? 'bg-[#FEE2E2]' : 'bg-[#F4F2EC]'}`}>
                  <div className="flex items-center justify-between font-mono-num text-[10px] font-black uppercase">
                    <span className="flex items-center gap-1">
                      <Shield className="w-3 h-3" />
                      {lang === 'th' ? 'งบบำรุงรักษากองทัพ / วัน' : 'DAILY MILITARY UPKEEP'}
                    </span>
                    <span className={overForceCap ? 'text-[#D92B2B]' : 'text-[#1B3B6F]'}>
                      {Math.round(upkeepInfo.totalDivisions)}/{upkeepInfo.forceLimit} DIV ({upkeepInfo.totalBrigades}B)
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-1 font-mono-num text-[10px] text-center">
                    <div className="border border-[#111111] bg-[#FAFAF7] py-1">
                      <div className="text-[8px] text-[#525252]">IC</div>
                      <div className="font-black text-[#D92B2B]">-{upkeepInfo.ic.toFixed(1)}</div>
                    </div>
                    <div className="border border-[#111111] bg-[#FAFAF7] py-1">
                      <div className="text-[8px] text-[#525252]">OIL</div>
                      <div className="font-black text-[#D92B2B]">-{upkeepInfo.oil.toFixed(1)}</div>
                    </div>
                    <div className="border border-[#111111] bg-[#FAFAF7] py-1">
                      <div className="text-[8px] text-[#525252]">MP</div>
                      <div className="font-black text-[#D92B2B]">-{upkeepInfo.mp.toFixed(1)}</div>
                    </div>
                  </div>
                  <div className="flex items-center justify-between font-mono-num text-[9px] text-[#444444]">
                    <span>
                      {lang === 'th' ? 'เสถียรภาพ' : 'STABILITY'}: <b>{playerStability}%</b>
                      {overForceCap && ` • ${upkeepInfo.overCapRatio > 1.5 ? '3X' : '2X'} OVER-CAP`}
                    </span>
                    <button
                      onClick={() => {
                        if (demobilizeSurplusBrigades(strategic, strategic.playerFaction, 3)) {
                          audioService.playClick();
                          bumpRev();
                        }
                      }}
                      className="px-2 py-0.5 border border-[#111111] bg-[#FAFAF7] hover:bg-[#111111] hover:text-white font-bold uppercase cursor-pointer"
                    >
                      {lang === 'th' ? 'ปลด 1 กองพล' : 'DEMOB -1 DIV'}
                    </button>
                  </div>
                </div>

                {/* Strategic Theaters */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between border-b border-[#111111] pb-1">
                    <span className="font-mono-num text-[10px] font-bold uppercase tracking-widest text-[#525252]">
                      {lang === 'th' ? 'แนวรบยุทธศาสตร์' : 'STRATEGIC THEATERS'} ({playerTheaters.length})
                    </span>
                    <button
                      onClick={() => {
                        createOrUpdateTheater(strategic, strategic.playerFaction, {
                          stance: 'defend',
                          autoAssign: false,
                        });
                        audioService.playClick();
                        bumpRev();
                      }}
                      className="px-2 py-0.5 bg-[#111111] hover:bg-[#D92B2B] text-white font-mono-num text-[9px] font-bold uppercase cursor-pointer"
                    >
                      + {lang === 'th' ? 'แนวรบใหม่' : 'THEATER'}
                    </button>
                  </div>

                  {playerTheaters.map((th) => (
                    <div key={th.id} className="p-2.5 border border-[#111111] bg-[#F4F2EC] space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-black uppercase truncate">{tText(th.name, lang)}</span>
                        <button
                          onClick={() => {
                            th.autoAssign = !th.autoAssign;
                            audioService.playClick();
                            bumpRev();
                          }}
                          className={`px-2 py-0.5 font-mono-num text-[9px] font-black uppercase border border-[#111111] cursor-pointer ${
                            th.autoAssign ? 'bg-[#1B3B6F] text-white' : 'bg-[#FAFAF7] text-[#111111]'
                          }`}
                        >
                          {th.autoAssign ? 'AUTO ON' : 'MANUAL'}
                        </button>
                      </div>
                      <div className="grid grid-cols-3 border border-[#111111] divide-x divide-[#111111] font-mono-num text-[9px] font-bold uppercase">
                        {(['garrison', 'defend', 'advance'] as TheaterStance[]).map((st) => (
                          <button
                            key={st}
                            onClick={() => {
                              th.stance = st;
                              audioService.playClick();
                              bumpRev();
                            }}
                            className={`py-1 cursor-pointer ${
                              th.stance === st ? 'bg-[#111111] text-[#FAFAF7]' : 'bg-[#FAFAF7] hover:bg-[#E8E4DA]'
                            }`}
                          >
                            {st}
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>

                {/* Command Army Groups (Max 5 Armies each, <=24 Divs/Army) */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between border-b border-[#111111] pb-1">
                    <span className="font-mono-num text-[10px] font-bold uppercase tracking-widest text-[#525252]">
                      {lang === 'th' ? 'หมู่กองทัพ (สูงสุด 5 กองทัพ)' : `ARMY GROUPS (MAX ${MAX_ARMIES_PER_GROUP})`}
                    </span>
                    <button
                      onClick={() => {
                        createCommandArmyGroup(strategic, strategic.playerFaction, undefined, playerTheaters[0]?.id ?? null);
                        audioService.playClick();
                        bumpRev();
                      }}
                      className="px-2 py-0.5 bg-[#111111] hover:bg-[#D92B2B] text-white font-mono-num text-[9px] font-bold uppercase cursor-pointer"
                    >
                      + {lang === 'th' ? 'หมู่กองทัพ' : 'GROUP'}
                    </button>
                  </div>

                  {playerGroups.map((grp) => {
                    const grpArmies = grp.armyIds
                      .map((id) => playerArmies.find((a) => a.id === id))
                      .filter((a): a is NonNullable<typeof a> => Boolean(a));
                    return (
                      <div key={grp.id} className="border border-[#111111] bg-[#FAFAF7]">
                        <div className="px-2.5 py-1.5 bg-[#111111] text-[#FAFAF7] flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="w-2.5 h-2.5 border border-white shrink-0" style={{ backgroundColor: grp.color }} />
                            <span className="font-mono-num text-[10px] font-black uppercase truncate">{grp.name}</span>
                          </div>
                          <span className="font-mono-num text-[9px] text-[#CCCCCC] shrink-0">
                            {grpArmies.length}/{MAX_ARMIES_PER_GROUP}
                          </span>
                        </div>
                        <div className="p-2 space-y-1.5">
                          <div className="flex items-center justify-between gap-2 font-mono-num text-[9px]">
                            <span className="text-[#525252] uppercase font-bold">
                              {lang === 'th' ? 'แนวรบ:' : 'THEATER:'}
                            </span>
                            <select
                              value={grp.theaterId ?? ''}
                              onChange={(e) => {
                                assignGroupToTheater(strategic, grp.id, e.target.value || null);
                                audioService.playClick();
                                bumpRev();
                              }}
                              className="border border-[#111111] bg-[#F4F2EC] px-1.5 py-0.5 text-[9px] font-bold"
                            >
                              {playerTheaters.map((th) => (
                                <option key={th.id} value={th.id}>
                                  {tText(th.name, lang)}
                                </option>
                              ))}
                            </select>
                          </div>

                          {grpArmies.length === 0 ? (
                            <div className="font-mono-num text-[10px] text-[#777777] py-1">
                              {lang === 'th' ? 'ไม่มีกองทัพในหมู่นี้' : 'NO ARMIES ASSIGNED'}
                            </div>
                          ) : (
                            grpArmies.map((army) => {
                              const divs = getArmyDivisionCount(army);
                              const brigs = getArmyTotalBrigades(army);
                              const remBrigs = brigs % BRIGADES_PER_DIVISION;
                              return (
                                <div
                                  key={army.id}
                                  className="p-1.5 border border-[#111111]/40 bg-[#F4F2EC] flex items-center justify-between gap-1.5"
                                >
                                  <button
                                    onClick={() => {
                                      audioService.playClick();
                                      setSelectedProvince(army.provinceId);
                                      setSelectedArmy(army.id);
                                    }}
                                    className="text-left min-w-0 flex-1 cursor-pointer hover:text-[#D92B2B]"
                                  >
                                    <div className="font-bold text-[10px] uppercase truncate">{army.name}</div>
                                    <div className="font-mono-num text-[9px] text-[#525252]">
                                      {divs}/{MAX_DIVISIONS_PER_ARMY} DIV
                                      {remBrigs > 0 ? ` +${remBrigs}B` : ''} • {Math.round(army.morale)}%
                                    </div>
                                  </button>
                                  {playerGroups.length > 1 && (
                                    <select
                                      value={grp.id}
                                      onChange={(e) => {
                                        if (assignArmyToGroup(strategic, army.id, e.target.value)) {
                                          audioService.playClick();
                                          bumpRev();
                                        }
                                      }}
                                      aria-label={`Reassign ${army.name}`}
                                      className="border border-[#111111] bg-[#FAFAF7] px-1 py-0.5 font-mono-num text-[8px] font-bold"
                                    >
                                      {playerGroups.map((gOpt) => (
                                        <option
                                          key={gOpt.id}
                                          value={gOpt.id}
                                          disabled={gOpt.id !== grp.id && gOpt.armyIds.length >= MAX_ARMIES_PER_GROUP}
                                        >
                                          {gOpt.name.slice(-7)} ({gOpt.armyIds.length}/{MAX_ARMIES_PER_GROUP})
                                        </option>
                                      ))}
                                    </select>
                                  )}
                                </div>
                              );
                            })
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {leftPanel === 'air_naval' && (() => {
              const myFleets = (strategic.fleets ?? []).filter((f) => f.factionId === strategic.playerFaction);
              const myWings = (strategic.airWings ?? []).filter((w) => w.factionId === strategic.playerFaction);
              const myCoastalProvs = Object.values(strategic.provinces)
                .filter((p) => p.owner === strategic.playerFaction && isCoastalProvince(p.id))
                .slice(0, 18);
              const myAirbases = Object.values(strategic.provinces)
                .filter(
                  (p) =>
                    p.owner === strategic.playerFaction &&
                    (p.hasAirbase || p.id === FACTIONS[strategic.playerFaction]?.capitalId)
                )
                .slice(0, 18);
              const canBuildFleet =
                myCoastalProvs.length > 0 &&
                playerFac.resources.industry >= FLEET_BUILD_COST.ic &&
                playerFac.resources.manpower >= FLEET_BUILD_COST.mp &&
                playerFac.resources.oil >= FLEET_BUILD_COST.oil;
              const canBuildWing =
                myAirbases.length > 0 &&
                playerFac.resources.industry >= AIR_WING_BUILD_COST.ic &&
                playerFac.resources.manpower >= AIR_WING_BUILD_COST.mp &&
                playerFac.resources.oil >= AIR_WING_BUILD_COST.oil;

              const defaultPortId =
                selectedProvinceId &&
                strategic.provinces[selectedProvinceId]?.owner === strategic.playerFaction &&
                isCoastalProvince(selectedProvinceId)
                  ? selectedProvinceId
                  : myCoastalProvs[0]?.id;
              const defaultAirbaseId =
                selectedProvinceId &&
                strategic.provinces[selectedProvinceId]?.owner === strategic.playerFaction &&
                (strategic.provinces[selectedProvinceId].hasAirbase ||
                  selectedProvinceId === FACTIONS[strategic.playerFaction]?.capitalId)
                  ? selectedProvinceId
                  : myAirbases[0]?.id;

              return (
                <div className="space-y-4">
                  {/* NAVAL FLEETS COMMAND */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between border-b border-[#111111] pb-1">
                      <span className="font-mono-num text-[10px] font-bold uppercase tracking-[0.12em]">
                        {lang === 'th' ? `กองเรือรบ (${myFleets.length})` : `NAVAL FLEETS (${myFleets.length})`}
                      </span>
                      <button
                        disabled={!canBuildFleet || !defaultPortId}
                        onClick={() => {
                          if (defaultPortId && buildStrategicFleet(strategic, strategic.playerFaction, defaultPortId)) {
                            audioService.playClick();
                            bumpRev();
                          }
                        }}
                        className={`px-2 py-0.5 border border-[#111111] font-mono-num text-[9px] font-bold uppercase ${
                          canBuildFleet
                            ? 'bg-[#0F766E] text-[#FAFAF7] cursor-pointer hover:bg-[#111111]'
                            : 'bg-[#E6E2D8] text-[#777777] cursor-not-allowed'
                        }`}
                      >
                        +{FLEET_BUILD_COST.vessels} SHIPS ({FLEET_BUILD_COST.ic} IC / {FLEET_BUILD_COST.oil} OIL)
                      </button>
                    </div>
                    {myFleets.length === 0 ? (
                      <div className="font-mono-num text-[10px] text-[#525252] p-2 border border-[#111111]/40 bg-[#F4F2EC]">
                        {lang === 'th'
                          ? 'ยังไม่มีกองเรือประจำการ (ต้องมีจังหวัดชายฝั่ง)'
                          : 'No active fleets. Control a coastal province to commission warships.'}
                      </div>
                    ) : (
                      myFleets.map((fl) => {
                        const provTpl = PROVINCE_BY_ID.get(fl.provinceId);
                        const reachablePorts = Array.from(
                          new Set([
                            ...(provTpl?.seaLinks ?? []),
                            ...(provTpl?.neighbors.filter((n) => isCoastalProvince(n)) ?? []),
                          ])
                        ).filter((pid) => {
                          const p = strategic.provinces[pid];
                          return p && (p.owner === strategic.playerFaction || getRelation(strategic, strategic.playerFaction, p.owner) !== 'neutral');
                        });

                        return (
                          <div key={fl.id} className="p-2 border border-[#111111] bg-[#F4F2EC] space-y-1.5">
                            <div className="flex items-center justify-between gap-2">
                              <button
                                onClick={() => {
                                  audioService.playClick();
                                  setSelectedProvince(fl.provinceId);
                                }}
                                className="text-left cursor-pointer hover:text-[#D92B2B]"
                              >
                                <div className="font-bold text-[11px] uppercase">⚓ {fl.name}</div>
                                <div className="font-mono-num text-[9px] text-[#525252]">
                                  {provTpl ? tText(provTpl.name, lang) : fl.provinceId}
                                  {fl.targetProvinceId ? ` → ${PROVINCE_BY_ID.get(fl.targetProvinceId)?.name.en ?? fl.targetProvinceId}` : ''}
                                </div>
                              </button>
                              <div className="text-right font-mono-num text-[10px] font-bold">
                                <div className="text-[#0F766E]">{fl.vessels} SHIPS</div>
                                <div className="text-[9px] text-[#525252]">HP {Math.round(fl.hp)}%</div>
                              </div>
                            </div>

                            <div className="flex flex-wrap gap-1">
                              {(['patrol', 'blockade', 'shore_bombardment'] as FleetMissionKind[]).map((m) => (
                                <button
                                  key={m}
                                  onClick={() => {
                                    setFleetMission(strategic, fl.id, m);
                                    audioService.playClick();
                                    bumpRev();
                                  }}
                                  className={`px-1.5 py-0.5 border border-[#111111] font-mono-num text-[8px] font-bold uppercase cursor-pointer ${
                                    fl.mission === m
                                      ? m === 'blockade'
                                        ? 'bg-[#D92B2B] text-[#FAFAF7]'
                                        : 'bg-[#111111] text-[#FAFAF7]'
                                      : 'bg-[#FAFAF7] hover:bg-[#E6E2D8]'
                                  }`}
                                >
                                  {m === 'shore_bombardment' ? 'BOMBARD +20%' : m.toUpperCase()}
                                </button>
                              ))}
                            </div>

                            {reachablePorts.length > 0 && (
                              <select
                                value=""
                                onChange={(e) => {
                                  if (e.target.value && orderFleetMove(strategic, fl.id, e.target.value)) {
                                    audioService.playClick();
                                    bumpRev();
                                  }
                                }}
                                aria-label={`Sail ${fl.name}`}
                                className="w-full border border-[#111111] bg-[#FAFAF7] px-1.5 py-1 font-mono-num text-[9px] font-bold"
                              >
                                <option value="">
                                  {lang === 'th' ? 'สั่งเดินเรือไปยังน่านน้ำ...' : 'SAIL TO COASTAL ZONE...'}
                                </option>
                                {reachablePorts.map((pid) => {
                                  const pt = PROVINCE_BY_ID.get(pid);
                                  const owner = strategic.provinces[pid]?.owner ?? '';
                                  return (
                                    <option key={pid} value={pid}>
                                      {pt ? tText(pt.name, lang) : pid} ({owner})
                                    </option>
                                  );
                                })}
                              </select>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>

                  {/* STRATEGIC AIR WINGS COMMAND */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between border-b border-[#111111] pb-1">
                      <span className="font-mono-num text-[10px] font-bold uppercase tracking-[0.12em]">
                        {lang === 'th' ? `กองบินยุทธศาสตร์ (${myWings.length})` : `AIR WINGS (${myWings.length})`}
                      </span>
                      <button
                        disabled={!canBuildWing || !defaultAirbaseId}
                        onClick={() => {
                          if (defaultAirbaseId && buildStrategicAirWing(strategic, strategic.playerFaction, defaultAirbaseId, 'mixed')) {
                            audioService.playClick();
                            bumpRev();
                          }
                        }}
                        className={`px-2 py-0.5 border border-[#111111] font-mono-num text-[9px] font-bold uppercase ${
                          canBuildWing
                            ? 'bg-[#1B3B6F] text-[#FAFAF7] cursor-pointer hover:bg-[#111111]'
                            : 'bg-[#E6E2D8] text-[#777777] cursor-not-allowed'
                        }`}
                      >
                        +AIR WING ({AIR_WING_BUILD_COST.ic} IC / {AIR_WING_BUILD_COST.oil} OIL)
                      </button>
                    </div>
                    {myWings.length === 0 ? (
                      <div className="font-mono-num text-[10px] text-[#525252] p-2 border border-[#111111]/40 bg-[#F4F2EC]">
                        {lang === 'th'
                          ? 'ยังไม่มีกองบินยุทธศาสตร์ สร้างฐานทัพอากาศเพื่อประจำการ'
                          : 'No active Air Wings. Commission one at your capital or any Airbase.'}
                      </div>
                    ) : (
                      myWings.map((w) => {
                        const baseTpl = PROVINCE_BY_ID.get(w.baseProvinceId);
                        const isSel = selectedAirWingId === w.id;
                        return (
                          <div
                            key={w.id}
                            className={`p-2 border space-y-1.5 ${
                              isSel ? 'border-2 border-[#D92B2B] bg-[#FAFAF7]' : 'border-[#111111] bg-[#F4F2EC]'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <button
                                onClick={() => {
                                  audioService.playClick();
                                  setSelectedAirWing(isSel ? null : w.id);
                                  setSelectedProvince(w.baseProvinceId);
                                }}
                                className="text-left cursor-pointer hover:text-[#D92B2B]"
                              >
                                <div className="font-bold text-[11px] uppercase">✈ {w.name}</div>
                                <div className="font-mono-num text-[9px] text-[#525252]">
                                  {baseTpl ? tText(baseTpl.name, lang) : w.baseProvinceId} • {w.rangeHops}-HOP RANGE
                                </div>
                              </button>
                              <div className="text-right font-mono-num text-[10px] font-bold">
                                <div className="text-[#1B3B6F]">
                                  {w.fighters}F / {w.bombers}B
                                </div>
                                <div className="text-[9px] text-[#525252]">STR {Math.round(w.strength)}%</div>
                              </div>
                            </div>

                            <div className="flex flex-wrap gap-1">
                              {(['air_superiority', 'cas', 'strategic_bombing', 'standby'] as AirMissionKind[]).map((m) => (
                                <button
                                  key={m}
                                  onClick={() => {
                                    setAirWingMission(strategic, w.id, m);
                                    audioService.playClick();
                                    bumpRev();
                                  }}
                                  className={`px-1.5 py-0.5 border border-[#111111] font-mono-num text-[8px] font-bold uppercase cursor-pointer ${
                                    w.mission === m
                                      ? 'bg-[#1B3B6F] text-[#FAFAF7]'
                                      : 'bg-[#FAFAF7] hover:bg-[#E6E2D8]'
                                  }`}
                                >
                                  {m === 'air_superiority'
                                    ? 'AIR SUP +12%'
                                    : m === 'cas'
                                      ? 'CAS +18%'
                                      : m === 'strategic_bombing'
                                        ? 'STRAT BOMB'
                                        : 'STANDBY'}
                                </button>
                              ))}
                            </div>

                            {myAirbases.length > 1 && (
                              <select
                                value={w.baseProvinceId}
                                onChange={(e) => {
                                  if (rebaseAirWing(strategic, w.id, e.target.value)) {
                                    audioService.playClick();
                                    bumpRev();
                                  }
                                }}
                                aria-label={`Rebase ${w.name}`}
                                className="w-full border border-[#111111] bg-[#FAFAF7] px-1.5 py-1 font-mono-num text-[9px] font-bold"
                              >
                                {myAirbases.map((ab) => {
                                  const at = PROVINCE_BY_ID.get(ab.id);
                                  return (
                                    <option key={ab.id} value={ab.id}>
                                      REBASE: {at ? tText(at.name, lang) : ab.id}
                                    </option>
                                  );
                                })}
                              </select>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              );
            })()}
          </div>
        </aside>
      )}

      {/* RIGHT UNIFIED SPLIT STATE + PROVINCE DOSSIER */}
      {selectedProv && selectedProvTpl && (
        <aside className="absolute bottom-16 lg:bottom-auto lg:top-16 left-3 right-3 sm:left-auto sm:right-4 z-20 sm:w-88 max-h-[56dvh] lg:max-h-[calc(100dvh-250px)] overflow-y-auto border-2 border-[#111111] bg-[#FAFAF7]">
          {/* TOP HEADER: STATE + PROVINCE IDENTITY */}
          <div className="px-3.5 py-2 bg-[#111111] text-[#FAFAF7] flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="font-display text-sm font-black uppercase tracking-tight leading-tight truncate">
                  {tText(selectedProvTpl.name, lang)}
                </span>
                {selectedProvTpl.isTreatyPort && (
                  <span className="font-mono-num text-[8px] font-black px-1 py-0.5 bg-[#1B3B6F] text-white uppercase shrink-0">
                    PORT
                  </span>
                )}
              </div>
              <div className="font-mono-num text-[9.5px] text-[#CCCCCC] mt-0.5 truncate">
                {selectedStateTpl ? `${tText(selectedStateTpl.name, lang)} • ` : ''}
                {FACTIONS[selectedProv.owner] ? tText(FACTIONS[selectedProv.owner].shortName, lang) : selectedProv.owner}
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <span className="font-mono-num text-[11px] font-black px-1.5 py-0.5 bg-[#D92B2B] text-white">
                {selectedProv.vp} VP
              </span>
              <button
                onClick={() => setSelectedProvince(null)}
                className="p-0.5 hover:text-[#D92B2B] cursor-pointer"
                aria-label="Close province sheet"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="p-3 space-y-2.5">
            {/* TOP CARD: ADMINISTRATIVE STATE (HOI4 STATE-LEVEL BUILDINGS) */}
            {selectedStateTpl && selectedStateRt && (
              <div className="border border-[#1B3B6F] bg-[#F4F2EC]">
                <div className="px-2.5 py-1 bg-[#1B3B6F] text-[#FAFAF7] flex items-center justify-between gap-1.5 font-mono-num text-[9px] font-extrabold uppercase">
                  <span className="truncate">
                    {lang === 'th' ? 'รัฐ:' : 'STATE:'} {tText(selectedStateTpl.name, lang)} ({selectedStateTpl.provinceIds.length}P)
                  </span>
                  <span className="shrink-0">
                    {lang === 'th' ? 'ช่องสร้าง' : 'SLOTS'} {selectedStateSlots.used}/{selectedStateSlots.max}
                  </span>
                </div>

                {/* Treaty Status Badges (DMZ / War Reparations) */}
                {(isStateDemilitarized(strategic, selectedStateRt.id) ||
                  (selectedStateRt.reparationsTo &&
                    selectedStateRt.reparationsUntilDay &&
                    strategic.day < selectedStateRt.reparationsUntilDay)) && (
                  <div className="px-2 py-1 border-b border-[#111111]/20 bg-[#FFF5F5] flex flex-wrap gap-1 font-mono-num text-[8.5px] font-extrabold uppercase text-[#D92B2B]">
                    {isStateDemilitarized(strategic, selectedStateRt.id) && (
                      <span>
                        DMZ ({Math.ceil((selectedStateRt.dmzUntilDay ?? 0) - strategic.day)}D)
                      </span>
                    )}
                    {selectedStateRt.reparationsTo &&
                      selectedStateRt.reparationsUntilDay &&
                      strategic.day < selectedStateRt.reparationsUntilDay && (
                        <span>
                          REP 20% → {selectedStateRt.reparationsTo} ({Math.ceil(selectedStateRt.reparationsUntilDay - strategic.day)}D)
                        </span>
                      )}
                  </div>
                )}

                <div className="grid grid-cols-6 divide-x divide-[#111111]/25 border-b border-[#111111]/25 text-center font-mono-num bg-[#FAFAF7]">
                  <div className="py-1">
                    <div className="text-[7.5px] font-bold text-[#525252]">CIV</div>
                    <div className="text-[11px] font-black">{selectedStateRt.civFactories}</div>
                  </div>
                  <div className="py-1">
                    <div className="text-[7.5px] font-bold text-[#525252]">MIL</div>
                    <div className="text-[11px] font-black">{selectedStateRt.milFactories}</div>
                  </div>
                  <div className="py-1">
                    <div className="text-[7.5px] font-bold text-[#525252]">INF</div>
                    <div className="text-[11px] font-black">{selectedStateRt.infrastructure}/5</div>
                  </div>
                  <div className="py-1">
                    <div className="text-[7.5px] font-bold text-[#525252]">AIR</div>
                    <div className="text-[11px] font-black">{selectedStateRt.airbaseLevel}/5</div>
                  </div>
                  <div className="py-1">
                    <div className="text-[7.5px] font-bold text-[#525252]">AA</div>
                    <div className="text-[11px] font-black">{selectedStateRt.antiAir}/5</div>
                  </div>
                  <div className="py-1">
                    <div className="text-[7.5px] font-bold text-[#525252]">REF</div>
                    <div className="text-[11px] font-black">{selectedStateRt.fuelRefinery}/3</div>
                  </div>
                </div>

                {selectedStateRt.controller === strategic.playerFaction && (
                  <div className="p-1.5 grid grid-cols-3 gap-1">
                    {(
                      [
                        { kind: 'civ_factory' as StateBuildingKind, label: '+CIV', cur: selectedStateRt.civFactories },
                        { kind: 'mil_factory' as StateBuildingKind, label: '+MIL', cur: selectedStateRt.milFactories },
                        { kind: 'infrastructure' as StateBuildingKind, label: '+INF', cur: selectedStateRt.infrastructure },
                        { kind: 'airbase' as StateBuildingKind, label: '+AIR', cur: selectedStateRt.airbaseLevel },
                        { kind: 'anti_air' as StateBuildingKind, label: '+AA', cur: selectedStateRt.antiAir },
                        { kind: 'fuel_refinery' as StateBuildingKind, label: '+REF', cur: selectedStateRt.fuelRefinery },
                      ] as const
                    ).map((item) => {
                      const spec = STATE_BUILD_COSTS[item.kind];
                      const needsSlot = spec.usesSlot && selectedStateSlots.free <= 0;
                      const disabled =
                        playerFac.resources.industry < spec.ic ||
                        item.cur >= spec.max ||
                        needsSlot;
                      return (
                        <button
                          key={item.kind}
                          disabled={disabled}
                          onClick={() => {
                            if (buildInState(strategic, strategic.playerFaction, selectedStateRt.id, item.kind)) {
                              audioService.playOrder();
                              bumpRev();
                            }
                          }}
                          title={`${item.kind.replace(/_/g, ' ')} (${spec.ic} IC${spec.usesSlot ? ', uses 1 State Slot' : ''})`}
                          className="py-1 border border-[#111111] bg-[#FAFAF7] hover:bg-[#1B3B6F] hover:text-white disabled:opacity-30 font-mono-num text-[9.5px] font-bold cursor-pointer"
                        >
                          {item.label} {spec.ic}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* BOTTOM CARD: PROVINCE TACTICAL STRUCTURES */}
            <div className="grid grid-cols-3 border border-[#111111] divide-x divide-[#111111] text-center font-mono-num bg-[#F4F2EC]">
              <div className="p-1.5">
                <div className="text-[8.5px] font-bold text-[#525252] uppercase">FORTS</div>
                <div className="text-xs font-black">LV.{selectedProv.forts}/5</div>
              </div>
              <div className="p-1.5">
                <div className="text-[8.5px] font-bold text-[#525252] uppercase">PORT</div>
                <div className="text-xs font-black">
                  {selectedProvCoastal ? `LV.${selectedProv.navalPort ?? 0}/5` : 'INLAND'}
                </div>
              </div>
              <div className="p-1.5">
                <div className="text-[8.5px] font-bold text-[#525252] uppercase">DEPOT</div>
                <div className="text-xs font-black">{selectedProv.supplyDepot ? 'ACTIVE' : 'NO'}</div>
              </div>
            </div>

            {/* Core Territory vs Foreign Occupation Resistance & Compliance Dossier */}
            {(() => {
              const coreId = getProvinceCoreOwner(selectedProv.id);
              const core = isProvinceCore(selectedProv);
              const ext = getProvinceExtractionRates(selectedProv);
              const resVal = Math.round(selectedProv.resistance ?? 0);
              const cmpVal = Math.round(selectedProv.compliance ?? 0);
              if (core) {
                return (
                  <div className="px-2.5 py-1.5 border border-[#111111]/30 bg-[#F4F2EC] flex items-center justify-between font-mono-num text-[9px] font-bold uppercase">
                    <span className="text-[#1B3B6F]">
                      {lang === 'th' ? 'ดินแดนหลัก (CORE)' : 'CORE TERRITORY'}
                    </span>
                    <span className="text-[#525252]">100% IC / MP</span>
                  </div>
                );
              }
              const coreName = coreId && FACTIONS[coreId] ? tText(FACTIONS[coreId].shortName, lang) : coreId ?? '?';
              const isMine = selectedProv.owner === strategic.playerFaction;
              const canPacify =
                isMine &&
                playerFac.resources.politicalPower >= 15 &&
                playerFac.resources.manpower >= 20 &&
                (resVal > 5 || cmpVal < 95);
              return (
                <div className="border-2 border-[#D92B2B] bg-[#FFF5F5] p-2.5 space-y-2 font-mono-num">
                  <div className="flex items-center justify-between gap-2 text-[9px] font-black uppercase">
                    <span className="text-[#D92B2B] truncate">
                      {lang === 'th' ? `ยึดครอง (แกนหลัก: ${coreName})` : `OCCUPIED • CORE: ${coreName}`}
                    </span>
                    <span className="text-[#111111] shrink-0">
                      IC {Math.round(ext.icMult * 100)}% • MP {Math.round(ext.mpMult * 100)}%
                    </span>
                  </div>
                  <div className="space-y-1 text-[9px]">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-[#D92B2B] uppercase">
                        {lang === 'th' ? 'การต่อต้าน' : 'RESISTANCE'}
                      </span>
                      <span className="font-black text-[#D92B2B]">{resVal}%</span>
                    </div>
                    <div className="h-1.5 w-full bg-[#111111]/15">
                      <div className="h-full bg-[#D92B2B]" style={{ width: `${Math.min(100, resVal)}%` }} />
                    </div>
                    <div className="flex items-center justify-between pt-0.5">
                      <span className="font-bold text-[#1B3B6F] uppercase">
                        {lang === 'th' ? 'ความร่วมมือ' : 'COMPLIANCE'}
                      </span>
                      <span className="font-black text-[#1B3B6F]">{cmpVal}%</span>
                    </div>
                    <div className="h-1.5 w-full bg-[#111111]/15">
                      <div className="h-full bg-[#1B3B6F]" style={{ width: `${Math.min(100, cmpVal)}%` }} />
                    </div>
                  </div>
                  {isMine && (
                    <div className="grid grid-cols-2 gap-1 pt-0.5">
                      <button
                        disabled={!canPacify}
                        onClick={() => {
                          if (pacifyProvince(strategic, strategic.playerFaction, selectedProv.id)) {
                            audioService.playOrder();
                            bumpRev();
                          }
                        }}
                        title="15 PP + 20 MP: -25% Resistance, +10% Compliance"
                        className="py-1.5 border border-[#111111] bg-[#111111] hover:bg-[#1B3B6F] disabled:opacity-30 text-white text-[9px] font-bold uppercase cursor-pointer"
                      >
                        {lang === 'th' ? 'ปราบกบฏ (15PP)' : 'PACIFY (15PP)'}
                      </button>
                      <button
                        onClick={() => {
                          if (returnCoreProvince(strategic, strategic.playerFaction, selectedProv.id)) {
                            audioService.playClick();
                            bumpRev();
                          }
                        }}
                        title="Return occupied province to its canonical 1935 core nation (+10 PP)"
                        className="py-1.5 border border-[#111111] bg-[#FAFAF7] hover:bg-[#D92B2B] hover:text-white text-[#111111] text-[9px] font-bold uppercase cursor-pointer"
                      >
                        {lang === 'th' ? 'คืนดินแดน (+10PP)' : 'RETURN CORE'}
                      </button>
                    </div>
                  )}
                </div>
              );
            })()}

            {selectedProv.owner === strategic.playerFaction && (
              <div className="space-y-1.5">
                <div className="grid grid-cols-3 gap-1">
                  <button
                    disabled={!canBuildFort}
                    onClick={() => {
                      if (buildInProvince(strategic, strategic.playerFaction, selectedProv.id, 'fort')) {
                        audioService.playOrder();
                        bumpRev();
                      }
                    }}
                    className="py-1.5 border border-[#111111] bg-[#F4F2EC] hover:bg-[#111111] hover:text-white disabled:opacity-30 font-mono-num text-[9.5px] font-bold cursor-pointer"
                  >
                    +FRT {PROVINCE_BUILD_COSTS.fort.ic}
                  </button>
                  <button
                    disabled={!canBuildNavalPort}
                    onClick={() => {
                      if (buildInProvince(strategic, strategic.playerFaction, selectedProv.id, 'naval_port')) {
                        audioService.playOrder();
                        bumpRev();
                      }
                    }}
                    title={selectedProvCoastal ? 'Expand Coastal Naval Port (Lv.3+ acts as Supply Hub)' : 'Coastal provinces only'}
                    className="py-1.5 border border-[#111111] bg-[#F4F2EC] hover:bg-[#111111] hover:text-white disabled:opacity-30 font-mono-num text-[9.5px] font-bold cursor-pointer"
                  >
                    +PORT {PROVINCE_BUILD_COSTS.naval_port.ic}
                  </button>
                  <button
                    disabled={!canBuildSupplyDepot}
                    onClick={() => {
                      if (buildInProvince(strategic, strategic.playerFaction, selectedProv.id, 'supply_depot')) {
                        audioService.playOrder();
                        bumpRev();
                      }
                    }}
                    title="Construct Province Supply Depot Hub"
                    className="py-1.5 border border-[#111111] bg-[#F4F2EC] hover:bg-[#111111] hover:text-white disabled:opacity-30 font-mono-num text-[9.5px] font-bold cursor-pointer"
                  >
                    +DEPOT {PROVINCE_BUILD_COSTS.supply_depot.ic}
                  </button>
                </div>

                {/* Brigade (1/3 Div) vs Full Division Recruitment Toggle */}
                <div className="flex items-center justify-between font-mono-num text-[9px] pt-1">
                  <span className="font-bold uppercase text-[#525252]">
                    {lang === 'th' ? 'หน่วยฝึก:' : 'RECRUIT:'} 3 BRIG = 1 DIV
                  </span>
                  <div className="flex border border-[#111111] divide-x divide-[#111111]">
                    <button
                      onClick={() => setRecruitScale('brigade')}
                      className={`px-1.5 py-0.5 font-bold uppercase cursor-pointer ${
                        recruitScale === 'brigade' ? 'bg-[#111111] text-white' : 'bg-[#F4F2EC]'
                      }`}
                    >
                      BRIG
                    </button>
                    <button
                      onClick={() => setRecruitScale('division')}
                      className={`px-1.5 py-0.5 font-bold uppercase cursor-pointer ${
                        recruitScale === 'division' ? 'bg-[#111111] text-white' : 'bg-[#F4F2EC]'
                      }`}
                    >
                      DIV
                    </button>
                  </div>
                </div>

                {isBankruptFreeze && (
                  <div className="px-2 py-1 border border-[#D92B2B] bg-[#FEE2E2] font-mono-num text-[9px] font-bold text-[#D92B2B]">
                    {lang === 'th'
                      ? 'งบขาดดุล! ระงับการเกณฑ์ทหารชั่วคราว'
                      : 'UPKEEP DEFICIT! RECRUITMENT FROZEN'}
                  </div>
                )}

                <div className="grid grid-cols-3 gap-1">
                  <button
                    disabled={!canRecruitInf}
                    title={`IC:${activeRecruitCosts.infantry.ic} MP:${activeRecruitCosts.infantry.mp} OIL:${activeRecruitCosts.infantry.oil}`}
                    onClick={() => {
                      const ok =
                        recruitScale === 'brigade'
                          ? recruitBrigade(strategic, strategic.playerFaction, selectedProv.id, 'infantry')
                          : recruitDivision(strategic, strategic.playerFaction, selectedProv.id, 'infantry');
                      if (ok) {
                        audioService.playOrder();
                        bumpRev();
                      }
                    }}
                    className="py-2 bg-[#111111] hover:bg-[#D92B2B] disabled:opacity-30 text-[#FAFAF7] font-mono-num text-[10px] font-bold cursor-pointer"
                  >
                    +INF {activeRecruitCosts.infantry.ic}
                  </button>
                  <button
                    disabled={!canRecruitArm}
                    title={`IC:${activeRecruitCosts.armor.ic} MP:${activeRecruitCosts.armor.mp} OIL:${activeRecruitCosts.armor.oil}`}
                    onClick={() => {
                      const ok =
                        recruitScale === 'brigade'
                          ? recruitBrigade(strategic, strategic.playerFaction, selectedProv.id, 'armor')
                          : recruitDivision(strategic, strategic.playerFaction, selectedProv.id, 'armor');
                      if (ok) {
                        audioService.playOrder();
                        bumpRev();
                      }
                    }}
                    className="py-2 bg-[#111111] hover:bg-[#D92B2B] disabled:opacity-30 text-[#FAFAF7] font-mono-num text-[10px] font-bold cursor-pointer"
                  >
                    +ARM {activeRecruitCosts.armor.ic}
                  </button>
                  <button
                    disabled={!canRecruitArt}
                    title={`IC:${activeRecruitCosts.artillery.ic} MP:${activeRecruitCosts.artillery.mp} OIL:${activeRecruitCosts.artillery.oil}`}
                    onClick={() => {
                      const ok =
                        recruitScale === 'brigade'
                          ? recruitBrigade(strategic, strategic.playerFaction, selectedProv.id, 'artillery')
                          : recruitDivision(strategic, strategic.playerFaction, selectedProv.id, 'artillery');
                      if (ok) {
                        audioService.playOrder();
                        bumpRev();
                      }
                    }}
                    className="py-2 bg-[#111111] hover:bg-[#D92B2B] disabled:opacity-30 text-[#FAFAF7] font-mono-num text-[10px] font-bold cursor-pointer"
                  >
                    +ART {activeRecruitCosts.artillery.ic}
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
                  const totalBrigs = getArmyTotalBrigades(a);
                  const remBrigs = totalBrigs % BRIGADES_PER_DIVISION;
                  const queuedHops = (a.targetProvinceId ? 1 : 0) + (a.path?.length ?? 0);
                  const canReinforce =
                    mine &&
                    !isBankruptFreeze &&
                    !a.unsupplied &&
                    divCount < MAX_DIVISIONS_PER_ARMY &&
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
                              {divCount}/{MAX_DIVISIONS_PER_ARMY}D{remBrigs > 0 ? `+${remBrigs}B` : ''} • {Math.round(a.morale)}%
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

      {/* BOTTOM-RIGHT SWISS WORLD WIRE TICKER */}
      <div className="hidden lg:flex flex-col absolute bottom-3 right-4 z-20 w-[410px] max-h-44 border-2 border-[#111111] bg-[#FAFAF7]">
        <div className="px-2.5 py-1 bg-[#111111] text-[#FAFAF7] flex items-center justify-between font-mono-num text-[9px] font-bold uppercase tracking-wider">
          <span>{lang === 'th' ? 'โทรเลขข่าวโลก 1935+' : 'WORLD WIRE DISPATCH'}</span>
          <div className="flex items-center gap-1">
            <button
              onClick={() => setNewsFilter('all')}
              className={`px-1.5 py-0.5 cursor-pointer ${
                newsFilter === 'all' ? 'bg-[#D92B2B] text-white' : 'text-[#CCCCCC] hover:text-white'
              }`}
            >
              ALL
            </button>
            <button
              onClick={() => setNewsFilter('mine')}
              className={`px-1.5 py-0.5 cursor-pointer ${
                newsFilter === 'mine' ? 'bg-[#1B3B6F] text-white' : 'text-[#CCCCCC] hover:text-white'
              }`}
            >
              {playerDef.id}
            </button>
          </div>
        </div>
        <div className="overflow-y-auto p-2.5 space-y-1.5">
          {strategic.newsLog
            .filter((n) => {
              if (newsFilter === 'all') return true;
              const needleEn = playerDef.shortName.en.toLowerCase();
              const needleTh = playerDef.shortName.th.toLowerCase();
              return (
                n.type === 'crisis' ||
                n.type === 'tech' ||
                n.textEn.toLowerCase().includes(needleEn) ||
                n.textTh.toLowerCase().includes(needleTh)
              );
            })
            .slice(0, 8)
            .map((n) => {
              const badgeStyle =
                n.type === 'war'
                  ? 'bg-[#D92B2B] text-white'
                  : n.type === 'partisan'
                    ? 'bg-[#991B1B] text-white'
                    : n.type === 'crisis'
                      ? 'bg-[#B86B00] text-white'
                      : n.type === 'diplomacy'
                        ? 'bg-[#1B3B6F] text-white'
                        : n.type === 'economy'
                          ? 'bg-[#475569] text-white'
                          : 'bg-[#111111] text-[#FAFAF7]';
              const badgeLabel =
                n.type === 'diplomacy'
                  ? 'DIPLO'
                  : n.type === 'economy'
                    ? 'ECON'
                    : n.type === 'partisan'
                      ? 'REVOLT'
                      : n.type.toUpperCase();
              return (
                <div key={n.id} className="text-[11px] leading-snug border-b border-[#111111]/15 pb-1 last:border-none">
                  <span className={`font-mono-num text-[8px] font-black px-1 py-0.5 mr-1 uppercase ${badgeStyle}`}>
                    {badgeLabel}
                  </span>
                  <span className="font-mono-num text-[10px] font-bold text-[#525252] mr-1">
                    [{formatCampaignDate(n.day, lang)}]
                  </span>
                  <span>{lang === 'th' ? n.textTh : n.textEn}</span>
                </div>
              );
            })}
        </div>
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

      {strategic.activePeaceConference && (
        <PeaceConferenceModal strategic={strategic} />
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

      {/* SWISS CARTOGRAPHIC HOVER PROVINCE + STATE TOOLTIP (Desktop) */}
      {hoverTip && (() => {
        const hp = strategic.provinces[hoverTip.pid];
        const hTpl = PROVINCE_BY_ID.get(hoverTip.pid);
        if (!hp || !hTpl) return null;
        const hStateTpl = STATE_BY_ID.get(hTpl.stateId);
        const hStateRt = strategic.states?.[hTpl.stateId];
        const ownerDef = FACTIONS[hp.owner];
        const blocId = strategic.factions[hp.owner]?.blocId ?? 'NON_ALIGNED';
        const coreId = getProvinceCoreOwner(hp.id);
        const isNonCore = Boolean(coreId && hp.owner !== coreId);
        return (
          <div
            className="hidden md:block fixed z-30 pointer-events-none border-2 border-[#111111] bg-[#FAFAF7] px-2.5 py-2 text-[#111111] max-w-[260px]"
            style={{
              left: Math.min(window.innerWidth - 275, hoverTip.x + 16),
              top: Math.min(window.innerHeight - 140, hoverTip.y + 16),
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
              <span className="font-mono-num text-[9px] font-black bg-[#111111] text-[#FAFAF7] px-1 shrink-0">
                {hp.vp} VP
              </span>
            </div>
            {hStateTpl && (
              <div className="font-mono-num text-[9px] font-bold text-[#1B3B6F] mt-0.5 truncate uppercase">
                {lang === 'th' ? 'รัฐ' : 'STATE'}: {tText(hStateTpl.name, lang)}
                {hTpl.isTreatyPort ? ' • TREATY PORT' : ''}
              </div>
            )}
            <div className="font-mono-num text-[9px] text-[#525252] mt-0.5 flex items-center justify-between gap-2">
              <span className="truncate">
                {ownerDef ? tText(ownerDef.shortName, lang) : hp.owner} • {blocId.replace(/_/g, ' ')}
              </span>
              <span className="uppercase font-bold">{hp.biome}</span>
            </div>
            <div className="font-mono-num text-[9px] font-bold mt-0.5 text-[#111111]">
              {hStateRt
                ? `CIV:${hStateRt.civFactories} MIL:${hStateRt.milFactories} INF:${hStateRt.infrastructure} • FRT:${hp.forts}`
                : `FAC:${hp.factories} • FRT:${hp.forts} • IC:${hp.baseIndustry}`}
            </div>
            {isNonCore && (
              <div className="font-mono-num text-[9px] font-black mt-0.5 text-[#D92B2B] uppercase">
                OCCUPIED • CORE:{coreId} • RES:{Math.round(hp.resistance ?? 0)}%
              </div>
            )}
          </div>
        );
      })()}
    </div>
  );
};
