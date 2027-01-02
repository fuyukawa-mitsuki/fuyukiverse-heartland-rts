import React, { useEffect, useRef, useState } from 'react';
import {
  Pause,
  Play,
  Volume2,
  VolumeX,
  LogOut,
  MousePointer2,
  Crosshair,
  Hand,
  Users,
  Plus,
  Minus,
  Settings,
  Square,
  Shield,
  Undo2,
  Radiation,
  Lock,
  Radio,
  Fuel,
  Flame,
  Compass,
  Eye,
  FlaskConical,
  Save,
  FolderOpen,
  RotateCcw,
  Trash2,
  X,
  CheckCircle2,
  LayoutGrid,
} from 'lucide-react';
import { FACTIONS } from '../data/factions';
import {
  getBuildingSpriteUrl,
  getFactionBuildingLabel,
  getFactionUnitLabel,
  getUnitSpriteUrl,
} from '../data/factionSprites';
import { UI_STRINGS, tText } from '../data/i18n';
import { TACTICAL_I18N } from '../data/tacticalI18n';
import { TECH_TREE } from '../data/techTree';
import { useGameStore } from '../store/gameStore';
import {
  BUILDING_BLUEPRINTS,
  BuildingKind,
  ControlGroupNumber,
  FIELD_UPGRADE_BLUEPRINTS,
  FieldUpgradeId,
  FormationKind,
  TacticalSpeed,
  TacticalState,
  UNIT_BLUEPRINTS,
  UnitKind,
} from '../engine/tactical/tacticalTypes';
import { Point2D } from '../engine/tactical/isoMath';
import {
  assignControlGroup,
  canAffordCost,
  computeAverageVeterancy,
  createInitialTacticalState,
  demolishBridgeCharge,
  getBridgeCenter,
  getGeneralAbilityMunitionsCost,
  getRequiredTechForUnit,
  issueStopOrder,
  isUnitUnlocked,
  orderUnitsAttackBridge,
  orderUnitsAttackTarget,
  orderUnitsGuard,
  orderUnitsHoldPosition,
  orderUnitsMove,
  orderUnitsPatrol,
  orderUnitsRepairBridge,
  orderUnitsRetreat,
  placeBuilding,
  queueUnitProduction,
  selectControlGroup,
  setTacticalFormation,
  setTacticalSpeed,
  startFieldUpgrade,
  summarizeSurvivingForce,
  tickTactical,
  triggerPlayerAtomicStrike,
  triggerPlayerGeneralAbility,
} from '../engine/tactical/tacticalEngine';
import { ArmedOrderMode, IsometricBattleRenderer } from '../renderers/IsometricBattleRenderer';
import { audioService } from '../services/audioService';
import { AfterActionModal } from './AfterActionModal';
import { CampaignConsequenceWidget } from './CampaignConsequenceWidget';
import {
  BattleCommTrigger,
  CampaignCharacter,
  getCharactersForCampaign,
} from '../data/campaignCharacters';
import {
  buildMissionBattleConfig,
  getMissionById,
  getNextMissionInCampaign,
} from '../data/annihilationCampaigns';
import {
  computeCampaignConsequenceMods,
  recordMissionVictory,
} from '../services/campaignProgressService';
import {
  deleteTacticalSave,
  listTacticalSaves,
  loadTacticalBattle,
  MAX_TACTICAL_SLOTS,
  quickLoadTacticalBattle,
  quickSaveTacticalBattle,
  saveTacticalBattle,
  TacticalSaveSlotMeta,
} from '../services/tacticalSaveService';

const BUILDABLE_KINDS: BuildingKind[] = [
  'supply_depot',
  'barracks',
  'armor_foundry',
  'artillery_battery',
  'naval_pier',
  'airfield',
  'bunker',
];

const FORMATION_ORDER: FormationKind[] = ['line', 'wedge', 'column', 'box'];
const SPEED_STEPS: TacticalSpeed[] = [0.5, 1, 1.5, 2];
const FIELD_UPGRADE_IDS: FieldUpgradeId[] = [
  'infantry_weapons',
  'composite_armor',
  'field_logistics',
  'forward_optics',
  'fire_control',
  'field_fortifications',
];

type TouchMode = 'select' | 'order' | 'pan';
type MobileDockTab = 'cmd' | 'build' | 'map';

export const TacticalView: React.FC = () => {
  const {
    activeTacticalConfig,
    lang,
    toggleLang,
    muted,
    setMuted,
    quality,
    panSpeed,
    healthBarMode,
    colorblindPalette,
    settingsOpen,
    setSettingsOpen,
    startSkirmishBattle,
    startAnnihilationMission,
    applyTacticalResult,
    returnToAnnihilationHub,
  } = useGameStore();

  const mountRef = useRef<HTMLDivElement | null>(null);
  const minimapRef = useRef<HTMLCanvasElement | null>(null);
  const mobileMinimapRef = useRef<HTMLCanvasElement | null>(null);
  const rendererRef = useRef<IsometricBattleRenderer | null>(null);
  const stateRef = useRef<TacticalState | null>(null);
  const lastGroupTapRef = useRef<{ group: number; at: number }>({ group: 0, at: 0 });
  const fanfarePlayedRef = useRef(false);
  const pauseBeforeModalRef = useRef<boolean | null>(null);
  const armedOrderRef = useRef<ArmedOrderMode>('none');
  const colorblindRef = useRef<boolean>(colorblindPalette);
  const toastTimerRef = useRef<number | null>(null);
  const firedCommsRef = useRef<Set<BattleCommTrigger>>(new Set());

  const [touchMode, setTouchModeState] = useState<TouchMode>('select');
  const [armedOrderMode, setArmedOrderModeState] = useState<ArmedOrderMode>('none');
  const [mobileTab, setMobileTab] = useState<MobileDockTab>('cmd');
  const [pauseMenuOpen, setPauseMenuOpen] = useState(false);
  const [researchOpen, setResearchOpen] = useState(false);
  const [showRetreatConfirm, setConfirmRetreatOpen] = useState(false);
  const [showRetreatReport, setShowRetreatReport] = useState(false);
  const [restartNonce, setRestartNonce] = useState(0);
  const [savedSlots, setSavedSlots] = useState<TacticalSaveSlotMeta[]>(() => listTacticalSaves());
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [liveComm, setLiveComm] = useState<{
    character: CampaignCharacter;
    trigger: BattleCommTrigger;
    timestamp: number;
  } | null>(null);
  const [, setTick] = useState(0);

  const tTac = (key: string) => TACTICAL_I18N[lang][key] ?? TACTICAL_I18N.en[key] ?? key;

  const showToast = (msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMsg(null);
      toastTimerRef.current = null;
    }, 2400);
  };

  const setArmedOrderMode = (mode: ArmedOrderMode) => {
    armedOrderRef.current = mode;
    setArmedOrderModeState(mode);
    rendererRef.current?.setArmedOrderMode(mode);
  };

  const setTouchMode = (m: TouchMode) => {
    setTouchModeState(m);
    rendererRef.current?.setTouchMode(m);
    audioService.playClick();
  };

  const refreshSavedSlots = () => {
    setSavedSlots(listTacticalSaves());
  };

  // Sync live Graphics Quality & Accessibility Display Options into PixiJS renderer
  useEffect(() => {
    rendererRef.current?.setQuality(quality);
  }, [quality]);

  useEffect(() => {
    colorblindRef.current = colorblindPalette;
    rendererRef.current?.setDisplayOptions({
      panSpeed,
      healthBarMode,
      colorblindPalette,
    });
  }, [panSpeed, healthBarMode, colorblindPalette]);

  // MED-13: Auto-pause simulation & block battle hotkeys whenever Pause Menu, Settings, or Retreat modals are open
  const anyModalOpen =
    settingsOpen ||
    pauseMenuOpen ||
    showRetreatConfirm ||
    showRetreatReport ||
    Boolean(stateRef.current?.winner);

  useEffect(() => {
    const st = stateRef.current;
    rendererRef.current?.setHotkeysBlocked(anyModalOpen);
    if (!st || st.winner) return;

    if (settingsOpen || pauseMenuOpen || showRetreatConfirm) {
      if (pauseBeforeModalRef.current === null) {
        pauseBeforeModalRef.current = st.paused;
      }
      st.paused = true;
      setTick((t) => t + 1);
    } else if (pauseBeforeModalRef.current !== null && !showRetreatReport) {
      st.paused = pauseBeforeModalRef.current;
      pauseBeforeModalRef.current = null;
      setTick((t) => t + 1);
    }
  }, [settingsOpen, pauseMenuOpen, showRetreatConfirm, showRetreatReport, anyModalOpen]);

  const applyLoadedTacticalState = (loadedState: TacticalState) => {
    stateRef.current = loadedState;
    fanfarePlayedRef.current = Boolean(loadedState.winner);
    pauseBeforeModalRef.current = null;
    loadedState.paused = false;
    setArmedOrderMode('none');
    setPauseMenuOpen(false);
    setResearchOpen(false);
    setConfirmRetreatOpen(false);
    setShowRetreatReport(false);
    const hq = loadedState.buildings.find((b) => b.team === 'player' && b.kind === 'hq');
    if (hq) {
      rendererRef.current?.centerOnGrid(hq.gx + 1, hq.gy + 1);
    }
    audioService.playBuildComplete();
    showToast(tTac('tactical.pause.loadedToast'));
    setTick((t) => t + 1);
  };

  useEffect(() => {
    const el = mountRef.current;
    if (!el || !activeTacticalConfig) return;

    fanfarePlayedRef.current = false;
    pauseBeforeModalRef.current = null;
    firedCommsRef.current = new Set();
    setLiveComm(null);
    setPauseMenuOpen(false);
    setResearchOpen(false);
    setConfirmRetreatOpen(false);
    setShowRetreatReport(false);
    armedOrderRef.current = 'none';
    setArmedOrderModeState('none');

    // Helper to trigger scripted campaign character radio comms once per milestone
    const triggerCampaignComm = (trigger: BattleCommTrigger, charIdx = 0) => {
      if (!activeTacticalConfig.campaignId) return;
      if (firedCommsRef.current.has(trigger)) return;
      const chars = getCharactersForCampaign(activeTacticalConfig.campaignId);
      const character = chars[charIdx % Math.max(1, chars.length)];
      if (!character) return;
      firedCommsRef.current.add(trigger);
      audioService.playRadioChirp();
      setLiveComm({ character, trigger, timestamp: Date.now() });
    };

    // Wire Audio 2.0 tactical music & biome ambient bed
    audioService.setMusicMode('tactical');
    audioService.setBiomeAmbience(activeTacticalConfig.biome);

    const storeSnapshot = useGameStore.getState();
    let initial: TacticalState;
    if (storeSnapshot.pendingLoadedTacticalState && restartNonce === 0) {
      initial = storeSnapshot.pendingLoadedTacticalState;
      storeSnapshot.clearPendingLoadedTacticalState();
      initial.paused = false;
    } else {
      initial = createInitialTacticalState(activeTacticalConfig);
    }
    stateRef.current = initial;

    const renderer = new IsometricBattleRenderer({
      onSelectEntities: (unitIds, buildingId) => {
        const st = stateRef.current;
        if (!st) return;
        for (const u of st.units) u.selected = unitIds.includes(u.id);
        for (const b of st.buildings) b.selected = b.id === buildingId;
        if (unitIds.length > 0 || buildingId) {
          st.selectedBridgeId = null;
          audioService.playClick();
        }
        setTick((t) => t + 1);
      },
      onSelectBridge: (bridgeId) => {
        const st = stateRef.current;
        if (!st) return;
        st.selectedBridgeId = bridgeId;
        audioService.playClick();
        setTick((t) => t + 1);
      },
      onRightClickBridge: (bridgeId) => {
        const st = stateRef.current;
        if (!st) return;
        setArmedOrderMode('none');
        const bridge = st.bridges?.find((b) => b.id === bridgeId);
        if (!bridge) return;
        const selUnits = st.units.filter((u) => u.selected && u.team === 'player');
        if (selUnits.length === 0) return;
        const selIds = selUnits.map((u) => u.id);
        if (bridge.state === 'destroyed' || bridge.state === 'repairing') {
          if (orderUnitsRepairBridge(st, selIds, bridgeId) > 0) {
            audioService.playRadioAck();
            setTick((t) => t + 1);
          }
        } else {
          if (orderUnitsAttackBridge(st, selIds, bridgeId) > 0) {
            audioService.playRadioAck();
            setTick((t) => t + 1);
          }
        }
      },
      onRightClickGround: (gx, gy, attackMove) => {
        const st = stateRef.current;
        if (!st) return;
        setArmedOrderMode('none');
        const selUnits = st.units.filter((u) => u.selected && u.team === 'player');
        if (selUnits.length > 0) {
          orderUnitsMove(
            st,
            selUnits.map((u) => u.id),
            gx,
            gy,
            attackMove
          );
          audioService.playRadioAck();
        } else {
          const selBld = st.buildings.find((b) => b.selected && b.team === 'player');
          if (selBld) {
            selBld.rallyPoint = { x: gx, y: gy };
            audioService.playClick();
          }
        }
      },
      onRightClickEnemy: (entityId) => {
        const st = stateRef.current;
        if (!st) return;
        setArmedOrderMode('none');
        const selUnits = st.units.filter((u) => u.selected && u.team === 'player');
        if (selUnits.length > 0) {
          orderUnitsAttackTarget(
            st,
            selUnits.map((u) => u.id),
            entityId
          );
          audioService.playRadioAck();
        }
      },
      onPatrolTargetClick: (gx, gy) => {
        const st = stateRef.current;
        if (!st) return;
        setArmedOrderMode('none');
        const selIds = st.units.filter((u) => u.selected && u.team === 'player').map((u) => u.id);
        if (selIds.length > 0) {
          orderUnitsPatrol(st, selIds, gx, gy);
          audioService.playRadioAck();
          setTick((t) => t + 1);
        }
      },
      onGuardTargetClick: (target) => {
        const st = stateRef.current;
        if (!st) return;
        setArmedOrderMode('none');
        const selIds = st.units.filter((u) => u.selected && u.team === 'player').map((u) => u.id);
        if (selIds.length > 0) {
          orderUnitsGuard(st, selIds, target);
          audioService.playRadioAck();
          setTick((t) => t + 1);
        }
      },
      onPlaceBuildingClick: (gx, gy) => {
        const st = stateRef.current;
        if (!st || !st.buildPlacementKind) return;
        if (placeBuilding(st, 'player', st.buildPlacementKind, gx, gy)) {
          audioService.playOrder();
          setTick((t) => t + 1);
        }
      },
      onAbilityTargetClick: (gx, gy) => {
        const st = stateRef.current;
        if (!st) return;
        if (triggerPlayerGeneralAbility(st, gx, gy)) {
          audioService.playExplosion(true);
          setTick((t) => t + 1);
        }
      },
      onAtomicTargetClick: (gx, gy) => {
        const st = stateRef.current;
        if (!st) return;
        if (triggerPlayerAtomicStrike(st, gx, gy)) {
          audioService.playWarHorn();
          setTick((t) => t + 1);
        }
      },
    });
    rendererRef.current = renderer;

    renderer.init(el, initial, storeSnapshot.quality).then(() => {
      const latestStore = useGameStore.getState();
      renderer.setDisplayOptions({
        panSpeed: latestStore.panSpeed,
        healthBarMode: latestStore.healthBarMode,
        colorblindPalette: latestStore.colorblindPalette,
      });
      renderer.render(initial, 0.016);
    });

    // Modern RTS Hybrid Hotkeys (Complete AAA Control Suite):
    // WASD/Arrows pan camera (handled by renderer)
    // Q = Attack-Move, P = Patrol, F = Guard, G = Hold Position, R = Retreat to HQ, X = Stop
    // D = Infantry Bridge Demolition Charge (25 AM), V = Cycle Formation, H = Focus HQ
    // Ctrl+1..9 / 1..9 = Control Groups, -/+ = Tactical Speed (0.5x..2x)
    // F5 = Quick-Save, F9 = Quick-Load, Space = Pause Toggle, Esc = Cancel / Pause Menu
    const onKeyDown = (e: KeyboardEvent) => {
      const st = stateRef.current;
      if (!st || st.winner) return;
      const isSettingsOpen = useGameStore.getState().settingsOpen;
      if (settingsOpen || isSettingsOpen) return;
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;

      const key = e.key.toLowerCase();

      // Quick-Save [F5] & Quick-Load [F9] work even while Pause Menu is open
      if (e.key === 'F5') {
        e.preventDefault();
        const res = quickSaveTacticalBattle(st);
        refreshSavedSlots();
        if (res.ok) {
          audioService.playOrder();
          showToast(TACTICAL_I18N[useGameStore.getState().lang]['tactical.pause.savedToast'] ?? 'BATTLE SAVED');
        } else {
          showToast(res.error ?? 'SAVE FAILED');
        }
        return;
      }
      if (e.key === 'F9') {
        e.preventDefault();
        const loaded = quickLoadTacticalBattle();
        if (loaded) {
          applyLoadedTacticalState(loaded.state);
        }
        return;
      }

      // Esc hierarchy: Retreat Confirm -> Research Drawer -> Pause Menu -> Cancel Armed/Targeting -> Deselect -> Open Pause Menu
      if (key === 'escape') {
        if (document.querySelector('[data-retreat-modal="true"]')) {
          setConfirmRetreatOpen(false);
          return;
        }
        if (document.querySelector('[data-research-modal="true"]')) {
          setResearchOpen(false);
          return;
        }
        if (document.querySelector('[data-pause-modal="true"]')) {
          setPauseMenuOpen(false);
          return;
        }
        if (
          st.buildPlacementKind ||
          st.abilityTargeting ||
          st.atomicTargeting ||
          armedOrderRef.current !== 'none'
        ) {
          st.buildPlacementKind = null;
          st.abilityTargeting = false;
          st.atomicTargeting = false;
          setArmedOrderMode('none');
          setTick((t) => t + 1);
          return;
        }
        const hadSelection =
          st.units.some((u) => u.selected) ||
          st.buildings.some((b) => b.selected) ||
          Boolean(st.selectedBridgeId);
        if (hadSelection) {
          for (const u of st.units) u.selected = false;
          for (const b of st.buildings) b.selected = false;
          st.selectedBridgeId = null;
          setTick((t) => t + 1);
          return;
        }
        refreshSavedSlots();
        setPauseMenuOpen(true);
        audioService.playClick();
        return;
      }

      // Block all other battle hotkeys while any modal is open
      if (document.querySelector('[data-modal-open="true"]')) return;

      if (key >= '1' && key <= '9') {
        const grp = Number(key) as ControlGroupNumber;
        if (e.ctrlKey || e.metaKey) {
          e.preventDefault();
          if (assignControlGroup(st, grp) > 0) {
            audioService.playRadioAck();
            setTick((t) => t + 1);
          }
        } else {
          const res = selectControlGroup(st, grp);
          if (res.count > 0) {
            audioService.playClick();
            const now = Date.now();
            if (lastGroupTapRef.current.group === grp && now - lastGroupTapRef.current.at < 360 && res.centroid) {
              renderer.centerOnGrid(res.centroid.x, res.centroid.y);
            }
            lastGroupTapRef.current = { group: grp, at: now };
            setTick((t) => t + 1);
          }
        }
        return;
      }

      if (key === 'q' && !e.ctrlKey && !e.metaKey) {
        const hasUnits = st.units.some((u) => u.selected && u.team === 'player');
        if (hasUnits) {
          const next: ArmedOrderMode = armedOrderRef.current === 'attack_move' ? 'none' : 'attack_move';
          setArmedOrderMode(next);
          audioService.playClick();
        }
      } else if (key === 'p' && !e.ctrlKey && !e.metaKey) {
        const hasUnits = st.units.some((u) => u.selected && u.team === 'player');
        if (hasUnits) {
          const next: ArmedOrderMode = armedOrderRef.current === 'patrol' ? 'none' : 'patrol';
          setArmedOrderMode(next);
          audioService.playClick();
        }
      } else if (key === 'f' && !e.ctrlKey && !e.metaKey) {
        const hasUnits = st.units.some((u) => u.selected && u.team === 'player');
        if (hasUnits) {
          const next: ArmedOrderMode = armedOrderRef.current === 'guard' ? 'none' : 'guard';
          setArmedOrderMode(next);
          audioService.playClick();
        }
      } else if (key === 'd' && !e.ctrlKey && !e.metaKey) {
        const bridges = st.bridges ?? [];
        if (bridges.length > 0) {
          const selIds = st.units.filter((u) => u.selected && u.team === 'player').map((u) => u.id);
          const candidateIds =
            selIds.length > 0
              ? selIds
              : st.units.filter((u) => u.team === 'player' && u.kind === 'infantry').map((u) => u.id);
          let targetBridgeId = st.selectedBridgeId ?? null;
          if (!targetBridgeId && candidateIds.length > 0) {
            const inf = st.units.find((u) => candidateIds.includes(u.id) && u.kind === 'infantry');
            if (inf) {
              const nearest = [...bridges]
                .filter((b) => b.state !== 'destroyed')
                .sort((a, b) => {
                  const ca = getBridgeCenter(a);
                  const cb = getBridgeCenter(b);
                  return Math.hypot(ca.x - inf.x, ca.y - inf.y) - Math.hypot(cb.x - inf.x, cb.y - inf.y);
                })[0];
              targetBridgeId = nearest?.id ?? null;
            }
          }
          if (targetBridgeId && demolishBridgeCharge(st, candidateIds, targetBridgeId)) {
            audioService.playBridgeCollapse();
            const curLang = useGameStore.getState().lang;
            showToast(curLang === 'th' ? 'ระเบิดสะพานสำเร็จ!' : 'BRIDGE SPAN DEMOLISHED!');
            triggerCampaignComm('bridge_destroyed', 2);
            setTick((t) => t + 1);
          }
        }
      } else if (key === 'v' && !e.ctrlKey && !e.metaKey) {
        const curIdx = FORMATION_ORDER.indexOf(st.formation ?? 'line');
        const nextForm = FORMATION_ORDER[(curIdx + 1) % FORMATION_ORDER.length];
        setTacticalFormation(st, nextForm);
        audioService.playClick();
        setTick((t) => t + 1);
      } else if ((key === '-' || key === '_') && !e.ctrlKey && !e.metaKey) {
        const curIdx = SPEED_STEPS.indexOf(st.gameSpeed ?? 1);
        const nextSpd = SPEED_STEPS[Math.max(0, (curIdx < 0 ? 1 : curIdx) - 1)];
        setTacticalSpeed(st, nextSpd);
        audioService.playClick();
        setTick((t) => t + 1);
      } else if ((key === '=' || key === '+') && !e.ctrlKey && !e.metaKey) {
        const curIdx = SPEED_STEPS.indexOf(st.gameSpeed ?? 1);
        const nextSpd = SPEED_STEPS[Math.min(SPEED_STEPS.length - 1, (curIdx < 0 ? 1 : curIdx) + 1)];
        setTacticalSpeed(st, nextSpd);
        audioService.playClick();
        setTick((t) => t + 1);
      } else if (key === 'x' && !e.ctrlKey && !e.metaKey) {
        const selIds = st.units.filter((u) => u.selected && u.team === 'player').map((u) => u.id);
        if (selIds.length > 0) {
          setArmedOrderMode('none');
          issueStopOrder(st, selIds);
          audioService.playRadioAck();
        }
      } else if (key === 'r' && !e.ctrlKey && !e.metaKey) {
        const selIds = st.units.filter((u) => u.selected && u.team === 'player').map((u) => u.id);
        if (selIds.length > 0) {
          setArmedOrderMode('none');
          orderUnitsRetreat(st, selIds);
          audioService.playRetreatWhistle();
          setTick((t) => t + 1);
        }
      } else if (key === 'g' && !e.ctrlKey && !e.metaKey) {
        const selIds = st.units.filter((u) => u.selected && u.team === 'player').map((u) => u.id);
        if (selIds.length > 0) {
          setArmedOrderMode('none');
          orderUnitsHoldPosition(st, selIds);
          audioService.playRadioAck();
          setTick((t) => t + 1);
        }
      } else if (key === 'h' && !e.ctrlKey && !e.metaKey) {
        const hq = st.buildings.find((b) => b.team === 'player' && b.kind === 'hq');
        renderer.centerOnGrid(hq ? hq.gx + 1 : 7, hq ? hq.gy + 1 : 31);
        audioService.playClick();
      } else if (e.code === 'Space') {
        e.preventDefault();
        st.paused = !st.paused;
        audioService.playClick();
        setTick((t) => t + 1);
      }
    };
    window.addEventListener('keydown', onKeyDown);

    let rafId = 0;
    let lastTime = performance.now();
    let hudAccum = 0;

    const loop = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      const st = stateRef.current;
      if (st) {
        const ev = tickTactical(st, dt);
        for (const wk of ev.firedKinds) audioService.playWeaponFire(wk);
        if (ev.atomicDetonated) audioService.playAtomicDetonation();
        else if (ev.heavyExplosions > 0) audioService.playExplosion(true);
        else if (ev.lightExplosions > 0) audioService.playExplosion(false);
        if (ev.flankHit) audioService.playFlankHit();
        for (const owner of ev.vpCaptured) {
          audioService.playVpCapture(owner === 'player');
        }
        for (const sc of ev.sectorCaptured) {
          audioService.playVpCapture(sc.team === 'player');
        }
        if ((ev.bridgeCollapsed ?? 0) > 0) {
          audioService.playBridgeCollapse();
          const curLang = useGameStore.getState().lang;
          showToast(curLang === 'th' ? 'สะพานพังทลายลงสู่แม่น้ำ!' : 'BRIDGE SPAN COLLAPSED!');
          triggerCampaignComm('bridge_destroyed', 2);
        }
        if ((ev.bridgeRepaired ?? 0) > 0) {
          audioService.playBuildComplete();
          const curLang = useGameStore.getState().lang;
          showToast(curLang === 'th' ? 'ซ่อมแซมสะพานเสร็จสมบูรณ์!' : 'BRIDGE SPAN REBUILT!');
          triggerCampaignComm('bridge_rebuilt', 2);
        }
        if (ev.buildComplete) audioService.playBuildComplete();
        if (ev.unitReady) audioService.playUnitReady();
        if (ev.vetUp) audioService.playVeterancyUp();
        if (ev.upgradeComplete) {
          audioService.playVeterancyUp();
          const lastUp = st.playerUpgrades[st.playerUpgrades.length - 1];
          const upBp = lastUp ? FIELD_UPGRADE_BLUEPRINTS[lastUp] : null;
          if (upBp) {
            const curLang = useGameStore.getState().lang;
            showToast(`${tText(upBp.name, curLang).toUpperCase()} — ${TACTICAL_I18N[curLang]['tactical.research.done']}`);
          }
        }
        if (ev.enemyAbilityTriggered) {
          audioService.playWarHorn();
          const curLang = useGameStore.getState().lang;
          showToast(curLang === 'th' ? 'เตือน: ศัตรูใช้ความสามารถแม่ทัพ!' : 'WARNING: HOSTILE COMMAND ABILITY!');
        }
        audioService.setCombatIntensity(ev.combatIntensity);

        // Scripted Campaign Character Radio Comms
        if (activeTacticalConfig.campaignId && !st.winner) {
          if (st.elapsedSec >= 1.5 && !firedCommsRef.current.has('start')) {
            triggerCampaignComm('start', 0);
          } else if (
            !firedCommsRef.current.has('halfway') &&
            (st.elapsedSec >= 45 ||
              (st.maxEnemyTickets > 0 && st.enemyTickets <= st.maxEnemyTickets * 0.55))
          ) {
            triggerCampaignComm('halfway', 1);
          } else if (
            !firedCommsRef.current.has('victory_near') &&
            st.maxEnemyTickets > 0 &&
            st.enemyTickets <= st.maxEnemyTickets * 0.25
          ) {
            triggerCampaignComm('victory_near', 0);
          }
        }

        if (st.winner && !fanfarePlayedRef.current) {
          fanfarePlayedRef.current = true;
          if (st.winner === 'player' && activeTacticalConfig.missionId) {
            recordMissionVictory(
              activeTacticalConfig.missionId,
              activeTacticalConfig.aiDifficulty ?? 'commander',
              st.elapsedSec
            );
          }
          audioService.playVictoryFanfare(st.winner === 'player');
          setTick((t) => t + 1);
        }

        renderer.render(st, dt);

        hudAccum += dt;
        if (hudAccum >= 0.14) {
          hudAccum = 0;
          const poly = renderer.getVisibleGridPolygon();
          drawMinimap(minimapRef.current, st, poly, colorblindRef.current);
          drawMinimap(mobileMinimapRef.current, st, poly, colorblindRef.current);
          setTick((t) => t + 1);
        }
      }
      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      cancelAnimationFrame(rafId);
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
        toastTimerRef.current = null;
      }
      renderer.destroy();
      rendererRef.current = null;
      audioService.setBiomeAmbience(null);
      audioService.setMusicMode(useGameStore.getState().strategic ? 'strategic' : 'homepage');
    };
  }, [activeTacticalConfig, restartNonce]);

  if (!activeTacticalConfig) return null;
  const st = stateRef.current;
  const playerDef = FACTIONS[activeTacticalConfig.playerFaction];
  const enemyDef = FACTIONS[activeTacticalConfig.enemyFaction];
  const abilityMunitionsCost = getGeneralAbilityMunitionsCost(activeTacticalConfig.playerFaction);

  const selectedUnits = st ? st.units.filter((u) => u.selected && u.team === 'player') : [];
  const selectedBuilding = st ? st.buildings.find((b) => b.selected && b.team === 'player') ?? null : null;
  const selectedBridge =
    st && st.selectedBridgeId ? st.bridges?.find((b) => b.id === st.selectedBridgeId) ?? null : null;

  const focusPlayerHq = () => {
    if (!st) return;
    const hq = st.buildings.find((b) => b.team === 'player' && b.kind === 'hq');
    rendererRef.current?.centerOnGrid(hq ? hq.gx + 1 : 7, hq ? hq.gy + 1 : 31);
    audioService.playClick();
  };

  const handleDemolishSelectedBridge = () => {
    if (!st || !selectedBridge) return;
    const candidateIds =
      selectedUnits.length > 0
        ? selectedUnits.map((u) => u.id)
        : st.units.filter((u) => u.team === 'player' && u.kind === 'infantry').map((u) => u.id);
    if (demolishBridgeCharge(st, candidateIds, selectedBridge.id)) {
      audioService.playBridgeCollapse();
      showToast(lang === 'th' ? 'ระเบิดสะพานสำเร็จ!' : 'BRIDGE SPAN DEMOLISHED!');
      setTick((t) => t + 1);
    } else {
      showToast(
        lang === 'th'
          ? 'ต้องมีทหารราบใกล้สะพานและกระสุนอย่างน้อย 25 AM'
          : 'REQUIRES INFANTRY NEAR BRIDGE & 25 AMMO'
      );
    }
  };

  const handleAttackSelectedBridge = () => {
    if (!st || !selectedBridge) return;
    const ids =
      selectedUnits.length > 0
        ? selectedUnits.map((u) => u.id)
        : st.units.filter((u) => u.team === 'player').map((u) => u.id);
    if (orderUnitsAttackBridge(st, ids, selectedBridge.id) > 0) {
      audioService.playRadioAck();
      setTick((t) => t + 1);
    }
  };

  const handleRebuildSelectedBridge = () => {
    if (!st || !selectedBridge) return;
    const ids =
      selectedUnits.some((u) => u.kind === 'infantry')
        ? selectedUnits.map((u) => u.id)
        : st.units.filter((u) => u.team === 'player' && u.kind === 'infantry').map((u) => u.id);
    if (orderUnitsRepairBridge(st, ids, selectedBridge.id) > 0) {
      audioService.playRadioAck();
      showToast(lang === 'th' ? 'ส่งทหารราบไปซ่อมสะพาน (35 AM · 12S)' : 'SAPPERS DISPATCHED TO REBUILD (35 AM · 12S)');
      setTick((t) => t + 1);
    } else {
      showToast(lang === 'th' ? 'ต้องมีทหารราบเพื่อซ่อมสะพาน' : 'INFANTRY REQUIRED TO REBUILD BRIDGE');
    }
  };

  const formatCostLabel = (mp: number, ammo: number, fuel: number) => {
    if (ammo === 0 && fuel === 0) return `${mp} MP`;
    const parts: string[] = [`${mp}M`];
    if (ammo > 0) parts.push(`${ammo}A`);
    if (fuel > 0) parts.push(`${fuel}F`);
    return parts.join(' ');
  };

  const handleSelectAllUnits = () => {
    if (!st) return;
    for (const b of st.buildings) b.selected = false;
    for (const u of st.units) u.selected = u.team === 'player';
    setTouchMode('order');
    setTick((t) => t + 1);
  };

  const handleStopSelected = () => {
    if (!st) return;
    const ids = st.units.filter((u) => u.selected && u.team === 'player').map((u) => u.id);
    if (ids.length > 0) {
      setArmedOrderMode('none');
      issueStopOrder(st, ids);
      audioService.playRadioAck();
    }
  };

  const handleHoldSelected = () => {
    if (!st) return;
    const ids = st.units.filter((u) => u.selected && u.team === 'player').map((u) => u.id);
    if (ids.length > 0) {
      setArmedOrderMode('none');
      orderUnitsHoldPosition(st, ids);
      audioService.playRadioAck();
      setTick((t) => t + 1);
    }
  };

  const handleRetreatSelected = () => {
    if (!st) return;
    const ids = st.units.filter((u) => u.selected && u.team === 'player').map((u) => u.id);
    if (ids.length > 0) {
      setArmedOrderMode('none');
      orderUnitsRetreat(st, ids);
      audioService.playRetreatWhistle();
      setTick((t) => t + 1);
    }
  };

  const handleCycleFormation = () => {
    if (!st) return;
    const curIdx = FORMATION_ORDER.indexOf(st.formation ?? 'line');
    const next = FORMATION_ORDER[(curIdx + 1) % FORMATION_ORDER.length];
    setTacticalFormation(st, next);
    audioService.playClick();
    setTick((t) => t + 1);
  };

  const handleCycleSpeed = () => {
    if (!st) return;
    const curIdx = SPEED_STEPS.indexOf(st.gameSpeed ?? 1);
    const next = SPEED_STEPS[(curIdx + 1) % SPEED_STEPS.length];
    setTacticalSpeed(st, next);
    audioService.playClick();
    setTick((t) => t + 1);
  };

  const handleControlGroupChip = (grp: ControlGroupNumber) => {
    if (!st) return;
    const hasMembers = st.units.some((u) => u.team === 'player' && u.controlGroup === grp);
    const hasSelected = st.units.some((u) => u.team === 'player' && u.selected);
    if (!hasMembers && hasSelected) {
      assignControlGroup(st, grp);
      audioService.playRadioAck();
      setTick((t) => t + 1);
      return;
    }
    const res = selectControlGroup(st, grp);
    if (res.count > 0) {
      audioService.playClick();
      const now = Date.now();
      if (lastGroupTapRef.current.group === grp && now - lastGroupTapRef.current.at < 360 && res.centroid) {
        rendererRef.current?.centerOnGrid(res.centroid.x, res.centroid.y);
      }
      lastGroupTapRef.current = { group: grp, at: now };
      setTick((t) => t + 1);
    }
  };

  const handleTriggerGeneralAbility = () => {
    if (!st) return;
    if (st.playerAbilityCooldown > 0 || st.playerMunitions < abilityMunitionsCost) return;
    st.buildPlacementKind = null;
    st.atomicTargeting = false;
    setArmedOrderMode('none');
    if (
      playerDef.specialAbility.type === 'blitz_charge' ||
      playerDef.specialAbility.type === 'fortify_line' ||
      playerDef.specialAbility.type === 'cipher_reveal'
    ) {
      if (triggerPlayerGeneralAbility(st, 20, 20)) {
        audioService.playRadioAck();
      }
    } else {
      st.abilityTargeting = !st.abilityTargeting;
      audioService.playClick();
    }
    setTick((t) => t + 1);
  };

  const handleToggleAtomicStrike = () => {
    if (!st || !st.config.playerAtomicUnlocked || st.playerAtomicUsed || st.pendingAtomicStrike) return;
    st.buildPlacementKind = null;
    st.abilityTargeting = false;
    setArmedOrderMode('none');
    st.atomicTargeting = !st.atomicTargeting;
    audioService.playClick();
    setTick((t) => t + 1);
  };

  const handleStartUpgrade = (id: FieldUpgradeId) => {
    if (!st) return;
    if (startFieldUpgrade(st, 'player', id)) {
      audioService.playOrder();
      setTick((t) => t + 1);
    }
  };

  const handleQuickSave = () => {
    if (!st) return;
    const res = quickSaveTacticalBattle(st);
    refreshSavedSlots();
    if (res.ok) {
      audioService.playOrder();
      showToast(tTac('tactical.pause.savedToast'));
    } else {
      showToast(res.error ?? 'SAVE FAILED');
    }
  };

  const handleQuickLoad = () => {
    const loaded = quickLoadTacticalBattle();
    if (loaded) {
      applyLoadedTacticalState(loaded.state);
    }
  };

  const handleSaveSlot = (slotId: string) => {
    if (!st) return;
    const res = saveTacticalBattle(st, slotId);
    refreshSavedSlots();
    if (res.ok) {
      audioService.playOrder();
      showToast(tTac('tactical.pause.savedToast'));
    } else {
      showToast(res.error ?? 'SAVE FAILED');
    }
  };

  const handleLoadSlot = (slotId: string) => {
    const loaded = loadTacticalBattle(slotId);
    if (loaded) {
      applyLoadedTacticalState(loaded.state);
    }
  };

  const handleDeleteSlot = (slotId: string) => {
    if (deleteTacticalSave(slotId)) {
      audioService.playClick();
      refreshSavedSlots();
    }
  };

  const handleRestartMatch = () => {
    audioService.playOrder();
    setPauseMenuOpen(false);
    setRestartNonce((n) => n + 1);
  };

  const handleFinishBattle = (forcedRetreat = false) => {
    if (st) {
      const playerWon = !forcedRetreat && st.winner === 'player';
      const pForce = summarizeSurvivingForce(st, 'player');
      const eForce = summarizeSurvivingForce(st, 'enemy');
      const pVetAvg = computeAverageVeterancy(st, 'player');
      const eVetAvg = computeAverageVeterancy(st, 'enemy');

      audioService.playOrder();
      applyTacticalResult({
        playerWon,
        forcedRetreat,
        survivingPlayerForce: pForce,
        survivingEnemyForce: eForce,
        survivingPlayerVetAvg: pVetAvg,
        survivingEnemyVetAvg: eVetAvg,
      });
    }
  };

  const renderMinimapClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!st) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const gx = ((e.clientX - rect.left) / rect.width) * st.width;
    const gy = ((e.clientY - rect.top) / rect.height) * st.height;
    rendererRef.current?.centerOnGrid(gx, gy);
  };

  const getTechLockTooltip = (uk: UnitKind): string => {
    const reqId = getRequiredTechForUnit(uk);
    const node = reqId ? TECH_TREE.find((t) => t.id === reqId) : null;
    if (!node) return tTac('tactical.techLocked');
    return `${tTac('tactical.techLocked')}: ${tText(node.name, lang)} (${node.id})`;
  };

  // Show control groups 1..4 always + any populated groups 5..9 (tablet-safe width!)
  const visibleControlGroups: ControlGroupNumber[] = st
    ? ([1, 2, 3, 4, 5, 6, 7, 8, 9] as ControlGroupNumber[]).filter(
        (g) => g <= 4 || st.units.some((u) => u.team === 'player' && u.controlGroup === g)
      )
    : [1, 2, 3, 4];

  const quickSaveMeta = savedSlots.find((s) => s.id === 'quick') ?? null;

  return (
    <div className="h-[100dvh] w-full flex flex-col overflow-hidden bg-[#090d14] text-[#111111] select-none">
      {/* TOP SWISS TACTICAL STATUS BAR (Always-visible VP bar on all viewports) */}
      <header className="shrink-0 z-20 h-11 bg-[#FAFAF7] border-b-2 border-[#111111] flex items-stretch justify-between">
        <div className="flex items-center gap-2 px-2.5 md:px-4 border-r-2 border-[#111111] bg-[#111111] text-[#FAFAF7] min-w-0">
          <span className="w-2 h-2 bg-[#D92B2B] shrink-0" />
          <div className="min-w-0">
            <div className="font-display text-[10px] md:text-xs font-black uppercase tracking-wider leading-none truncate max-w-[90px] sm:max-w-[180px] md:max-w-none">
              {lang === 'th' ? activeTacticalConfig.provinceNameTh : activeTacticalConfig.provinceNameEn}
            </div>
            <div className="font-mono-num text-[9px] text-[#CCCCCC] mt-0.5">
              {playerDef.id} VS {enemyDef.id}
            </div>
          </div>
        </div>

        {st && (
          <div className="flex items-center gap-1.5 md:gap-3 font-mono-num text-xs px-1.5 md:px-3 min-w-0">
            {/* Dynamic always-visible Objective Bar per victoryMode (never hidden on mobile) */}
            {st.victoryMode === 'annihilation' ? (
              <div className="flex items-center gap-1.5 md:gap-2.5">
                <span className="px-1.5 py-0.5 bg-[#D92B2B] text-[#FAFAF7] font-black text-[9px] md:text-[10px] shrink-0">
                  {tTac('annihilation.hud.strictFow')}
                </span>
                <span className="font-black text-[#D92B2B] text-[10px] md:text-xs whitespace-nowrap">
                  {tTac('annihilation.hud.enemyBases')}:{' '}
                  {st.buildings.filter((b) => b.team === 'enemy' && b.hp > 0).length} ·{' '}
                  {tTac('annihilation.hud.enemyUnits')}:{' '}
                  {st.units.filter((u) => u.team === 'enemy' && u.hp > 0 && !u.dead).length}
                </span>
                <span className="hidden md:inline font-bold text-[#1B3B6F] text-[11px] whitespace-nowrap">
                  | {tTac('annihilation.hud.yourBases')}:{' '}
                  {st.buildings.filter((b) => b.team === 'player' && b.hp > 0).length} ·{' '}
                  {st.units.filter((u) => u.team === 'player' && u.hp > 0 && !u.dead).length}
                </span>
              </div>
            ) : st.victoryMode === 'destroy_hq' ? (
              (() => {
                const enemyHq = st.buildings.find((b) => b.team === 'enemy' && b.kind === 'hq' && b.hp > 0);
                const pct = enemyHq ? Math.max(0, Math.round((enemyHq.hp / enemyHq.maxHp) * 100)) : 0;
                return (
                  <div className="flex items-center gap-1.5 md:gap-2">
                    <span className="px-1.5 py-0.5 bg-[#D92B2B] text-[#FAFAF7] font-black text-[9px] md:text-[10px]">
                      {tTac('annihilation.hud.enemyHqHp')}
                    </span>
                    <div className="w-16 sm:w-28 md:w-36 h-2.5 border border-[#111111] bg-[#E8E4DA]">
                      <div className="h-full bg-[#D92B2B]" style={{ width: `${pct}%` }} />
                    </div>
                    <span className="font-black text-[#D92B2B] text-[10px] md:text-xs">{pct}%</span>
                  </div>
                );
              })()
            ) : st.victoryMode === 'hold_the_line' ? (
              (() => {
                const rem = Math.max(0, Math.ceil((st.config.surviveDurationSec ?? 180) - st.elapsedSec));
                const mm = String(Math.floor(rem / 60)).padStart(2, '0');
                const ss = String(rem % 60).padStart(2, '0');
                return (
                  <div className="flex items-center gap-1.5 md:gap-2">
                    <span className="px-1.5 py-0.5 bg-[#1B3B6F] text-[#FAFAF7] font-black text-[9px] md:text-[10px]">
                      {tTac('annihilation.hud.surviveTimer')}
                    </span>
                    <span className="font-black text-[#1B3B6F] text-xs md:text-sm tracking-wider">
                      {mm}:{ss}
                    </span>
                  </div>
                );
              })()
            ) : st.victoryMode === 'destroy_structures' ? (
              (() => {
                const targetKinds = st.config.targetBuildingKinds ?? ['armor_foundry', 'artillery_battery'];
                const left = st.buildings.filter(
                  (b) => b.team === 'enemy' && b.hp > 0 && targetKinds.includes(b.kind)
                ).length;
                const total = Math.max(left, st.initialTargetStructures || 1);
                return (
                  <div className="flex items-center gap-1.5 md:gap-2">
                    <span className="px-1.5 py-0.5 bg-[#D92B2B] text-[#FAFAF7] font-black text-[9px] md:text-[10px]">
                      {tTac('annihilation.hud.targetsLeft')}
                    </span>
                    <span className="font-black text-[#D92B2B] text-xs md:text-sm">
                      {left} / {total}
                    </span>
                  </div>
                );
              })()
            ) : (
              <div className="flex items-center gap-1 md:gap-2">
                <span className="font-black text-[#1B3B6F] text-[10px] md:text-xs">{Math.ceil(st.playerTickets)}</span>
                <div className="w-8 sm:w-16 md:w-20 h-2.5 border border-[#111111] bg-[#E8E4DA]">
                  <div
                    className="h-full bg-[#1B3B6F]"
                    style={{ width: `${Math.min(100, (st.playerTickets / Math.max(1, st.maxPlayerTickets)) * 100)}%` }}
                  />
                </div>
                {st.victoryMode === 'victory_tower' && st.victoryPoints.length > 0 ? (
                  <div className="flex items-center gap-0.5" title="Victory Towers">
                    {st.victoryPoints.map((vp, idx) => (
                      <span
                        key={vp.id}
                        className={`w-3.5 h-3.5 md:w-4 md:h-4 border border-[#111111] text-[8px] font-black flex items-center justify-center ${
                          vp.owner === 'player'
                            ? 'bg-[#1B3B6F] text-[#FAFAF7]'
                            : vp.owner === 'enemy'
                              ? 'bg-[#D92B2B] text-[#FAFAF7]'
                              : 'bg-[#F59E0B] text-[#111111]'
                        }`}
                      >
                        {idx + 1}
                      </span>
                    ))}
                  </div>
                ) : (
                  <span className="text-[9px] md:text-[10px] font-bold">VP</span>
                )}
                <div className="w-8 sm:w-16 md:w-20 h-2.5 border border-[#111111] bg-[#E8E4DA]">
                  <div
                    className="h-full bg-[#D92B2B]"
                    style={{ width: `${Math.min(100, (st.enemyTickets / Math.max(1, st.maxEnemyTickets)) * 100)}%` }}
                  />
                </div>
                <span className="font-black text-[#D92B2B] text-[10px] md:text-xs">{Math.ceil(st.enemyTickets)}</span>

                {st.victoryMode === 'victory_tower' && (
                  <span
                    className={`hidden sm:inline-block px-1.5 py-0.5 text-[9px] font-black uppercase border border-[#111111] ${
                      st.vpBleedRateEnemy > 0
                        ? 'bg-[#1B3B6F] text-[#FAFAF7]'
                        : st.vpBleedRatePlayer > 0
                          ? 'bg-[#D92B2B] text-[#FAFAF7]'
                          : 'bg-[#F4F2EC] text-[#525252]'
                    }`}
                  >
                    {st.vpBleedRateEnemy > 0
                      ? `-${st.vpBleedRateEnemy.toFixed(1)}/S${st.vpBleedRateEnemy >= 7 ? ' 3T' : ''}`
                      : st.vpBleedRatePlayer > 0
                        ? `-${st.vpBleedRatePlayer.toFixed(1)}/S`
                        : tTac('annihilation.hud.stalemate')}
                  </span>
                )}
              </div>
            )}

            <div className="flex items-center gap-1 shrink-0">
              <div
                className="px-1.5 py-0.5 border-2 border-[#111111] bg-[#F4F2EC] flex items-center gap-1"
                title={`${tTac('tactical.res.manpower')}: ${Math.floor(st.playerRequisition)} (+${st.playerIncome.manpower.toFixed(1)}/s)`}
              >
                <Users className="w-3 h-3 text-[#1B3B6F] shrink-0" />
                <span className="font-black text-[10px] md:text-[11px] text-[#111111]">
                  {Math.floor(st.playerRequisition)}
                </span>
                <span className="hidden xl:inline text-[9px] font-bold text-[#1B3B6F]">
                  +{st.playerIncome.manpower.toFixed(1)}
                </span>
              </div>
              <div
                className="px-1.5 py-0.5 border-2 border-[#111111] bg-[#FEF3C7] flex items-center gap-1"
                title={`${tTac('tactical.res.munitions')}: ${Math.floor(st.playerMunitions)} (+${st.playerIncome.munitions.toFixed(1)}/s)`}
              >
                <Flame className="w-3 h-3 text-[#B45309] shrink-0" />
                <span className="font-black text-[10px] md:text-[11px] text-[#92400E]">
                  {Math.floor(st.playerMunitions)}
                </span>
                <span className="hidden xl:inline text-[9px] font-bold text-[#B45309]">
                  +{st.playerIncome.munitions.toFixed(1)}
                </span>
              </div>
              <div
                className="px-1.5 py-0.5 border-2 border-[#111111] bg-[#CCFBF1] flex items-center gap-1"
                title={`${tTac('tactical.res.fuel')}: ${Math.floor(st.playerFuel)} (+${st.playerIncome.fuel.toFixed(1)}/s)`}
              >
                <Fuel className="w-3 h-3 text-[#0F766E] shrink-0" />
                <span className="font-black text-[10px] md:text-[11px] text-[#115E59]">
                  {Math.floor(st.playerFuel)}
                </span>
                <span className="hidden xl:inline text-[9px] font-bold text-[#0F766E]">
                  +{st.playerIncome.fuel.toFixed(1)}
                </span>
              </div>
              <div
                className="hidden lg:flex items-center px-1.5 py-0.5 border border-[#111111] bg-[#FAFAF7] text-[9px] font-black uppercase text-[#111111] whitespace-nowrap"
                title={tTac('tactical.res.captureHint')}
              >
                {st.resourceSectors.filter((s) => s.owner === 'player').length}/{st.resourceSectors.length}
              </div>
            </div>

            {st.cipherRevealTimer > 0 && (
              <div className="hidden md:flex items-center gap-1 px-2 py-0.5 bg-[#1B3B6F] text-[#FAFAF7] font-bold text-[10px]">
                <Radio className="w-3 h-3" />
                <span>{Math.ceil(st.cipherRevealTimer)}S</span>
              </div>
            )}
          </div>
        )}

        <div className="flex items-stretch border-l-2 border-[#111111] shrink-0">
          {st && (
            <button
              type="button"
              data-testid="tactical-speed-btn"
              onClick={handleCycleSpeed}
              title="Game Speed (- / + to adjust)"
              className={`px-2 border-r border-[#111111] font-mono-num text-[10px] font-black cursor-pointer transition-colors ${
                (st.gameSpeed ?? 1) !== 1
                  ? 'bg-[#1B3B6F] text-[#FAFAF7]'
                  : 'bg-[#F4F2EC] hover:bg-[#111111] hover:text-white'
              }`}
            >
              {st.gameSpeed ?? 1}×
            </button>
          )}
          {st && (
            <button
              type="button"
              data-testid="tactical-pause-btn"
              onClick={() => {
                audioService.playClick();
                refreshSavedSlots();
                setPauseMenuOpen((prev) => !prev);
              }}
              className={`px-2 md:px-2.5 border-r border-[#111111] cursor-pointer flex items-center gap-1 font-mono-num text-[10px] font-black uppercase ${
                st.paused || pauseMenuOpen
                  ? 'bg-[#111111] text-[#FAFAF7]'
                  : 'hover:bg-[#111111] hover:text-white'
              }`}
              title="Pause & Save Menu (Esc) · Quick Pause (Space)"
              aria-label={st.paused ? 'Resume Battle' : 'Pause Battle'}
            >
              {st.paused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
              <span className="hidden md:inline">{st.paused ? 'PAUSED' : 'MENU'}</span>
            </button>
          )}
          <button
            onClick={toggleLang}
            className="hidden sm:flex items-center px-2 border-r border-[#111111] text-[10px] font-bold uppercase hover:bg-[#111111] hover:text-white cursor-pointer"
          >
            {lang === 'en' ? 'TH' : 'EN'}
          </button>
          <button
            onClick={() => {
              audioService.playClick();
              setSettingsOpen(true);
            }}
            className="px-2 border-r border-[#111111] hover:bg-[#111111] hover:text-white cursor-pointer flex items-center"
            title="Settings & Accessibility"
            aria-label="Open Settings"
          >
            <Settings className="w-4 h-4" />
          </button>
          <button
            onClick={() => setMuted(audioService.toggleMute())}
            className="hidden sm:flex items-center px-2 border-r border-[#111111] hover:bg-[#111111] hover:text-white cursor-pointer"
            aria-label={muted ? 'Unmute Audio' : 'Mute Audio'}
          >
            {muted ? <VolumeX className="w-4 h-4 text-[#D92B2B]" /> : <Volume2 className="w-4 h-4" />}
          </button>
          <button
            onClick={() => {
              audioService.playClick();
              setConfirmRetreatOpen(true);
            }}
            className="px-2 md:px-2.5 bg-[#D92B2B] hover:bg-[#111111] text-white font-mono-num text-[10px] font-bold uppercase flex items-center gap-1 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{tText(UI_STRINGS.battle.retreat, lang)}</span>
          </button>
        </div>
      </header>

      {/* MIDDLE: PIXIJS 2D ISOMETRIC BATTLEFIELD + FLOATING TOUCH & STANCE ACTION BAR */}
      <div className="relative flex-1 min-h-0 w-full overflow-hidden">
        <div ref={mountRef} className="absolute inset-0 touch-none" />

        {/* TRANSIENT SWISS TACTICAL NOTIFICATION TOAST */}
        {toastMsg && (
          <div
            data-testid="tactical-toast"
            className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 z-30 px-4 py-1.5 border-2 border-[#111111] bg-[#111111] text-[#FAFAF7] font-mono-num text-[11px] font-black uppercase tracking-[0.12em] shadow-md"
          >
            {toastMsg}
          </div>
        )}

        {/* ARMED TARGETING BANNER */}
        {armedOrderMode !== 'none' && (
          <div className="pointer-events-none absolute top-3 left-3 z-25 px-3 py-1 border-2 border-[#111111] bg-[#D92B2B] text-[#FAFAF7] font-mono-num text-[10px] font-black uppercase tracking-wider">
            {armedOrderMode === 'patrol'
              ? lang === 'th'
                ? 'คลิกจุดปลายทางเพื่อลาดตระเวน (ESC ยกเลิก)'
                : 'CLICK DESTINATION FOR PATROL ROUTE (ESC CANCEL)'
              : armedOrderMode === 'guard'
                ? lang === 'th'
                  ? 'คลิกยูนิต/ฐาน/พื้นที่เพื่อคุ้มกัน (ESC ยกเลิก)'
                  : 'CLICK ALLY OR GROUND TO GUARD (ESC CANCEL)'
                : lang === 'th'
                  ? 'คลิกจุดหมายเพื่อรุกโจมตี (ESC ยกเลิก)'
                  : 'CLICK DESTINATION TO ATTACK-MOVE (ESC CANCEL)'}
          </div>
        )}

        {/* MULTI-FACTION SCOREBOARD PILL (2–8 PLAYERS) */}
        {st && (st.slots?.length ?? 0) > 2 && armedOrderMode === 'none' && (
          <div
            data-testid="multi-slot-scoreboard"
            className="pointer-events-auto absolute top-2 left-2 z-20 flex flex-wrap gap-1 max-w-[380px]"
          >
            {st.slots!.map((slot) => {
              const unitCount = st.units.filter((u) => (u.ownerSlotId ?? (u.team === 'player' ? 0 : 1)) === slot.slotId && !u.dead).length;
              return (
                <div
                  key={slot.slotId}
                  className={`px-1.5 py-0.5 border border-[#111111] font-mono-num text-[9px] font-black uppercase flex items-center gap-1 ${
                    slot.eliminated ? 'bg-[#525252]/80 text-[#CCCCCC] line-through' : 'bg-[#FAFAF7]/95 text-[#111111]'
                  }`}
                >
                  <span className="w-2 h-2 border border-[#111111] shrink-0" style={{ backgroundColor: slot.color }} />
                  <span>{slot.factionId}</span>
                  <span className="opacity-65">T{slot.allianceTeam}</span>
                  <span className="text-[#1B3B6F]">·{unitCount}</span>
                </div>
              );
            })}
          </div>
        )}

        {/* BRIDGE QUICK-STATUS & FOCUS PILL (Bridge Maps) */}
        {st && (st.bridges?.length ?? 0) > 0 && (
          <div className="pointer-events-auto absolute top-2 right-2 z-20 flex items-center gap-1">
            {st.bridges!.map((br, idx) => {
              const isSel = st.selectedBridgeId === br.id;
              return (
                <button
                  key={br.id}
                  type="button"
                  data-testid={`bridge-pill-${br.id}`}
                  onClick={() => {
                    st.selectedBridgeId = br.id;
                    const c = getBridgeCenter(br);
                    rendererRef.current?.centerOnGrid(c.x, c.y);
                    audioService.playClick();
                    setTick((t) => t + 1);
                  }}
                  className={`px-2 py-1 border-2 border-[#111111] font-mono-num text-[9px] font-black uppercase cursor-pointer transition-colors ${
                    isSel
                      ? 'bg-[#111111] text-[#FAFAF7]'
                      : br.state === 'destroyed'
                        ? 'bg-[#D92B2B] text-[#FAFAF7]'
                        : br.state === 'repairing'
                          ? 'bg-[#0F766E] text-[#FAFAF7]'
                          : br.state === 'damaged'
                            ? 'bg-[#F59E0B] text-[#111111]'
                            : 'bg-[#FAFAF7] text-[#111111] hover:bg-[#E8E4DA]'
                  }`}
                >
                  BR-{idx + 1} · {Math.round((br.hp / Math.max(1, br.maxHp)) * 100)}%
                </button>
              );
            })}
          </div>
        )}

        {/* CONTEXTUAL DESTRUCTIBLE BRIDGE CONTROL STRIP */}
        {st && selectedBridge && (
          <div
            data-testid="bridge-control-strip"
            className="pointer-events-auto absolute top-11 right-2 z-25 bg-[#FAFAF7] border-2 border-[#111111] p-2 flex flex-wrap items-center gap-2 shadow-md"
          >
            <div className="font-mono-num text-[10px] leading-tight">
              <div className="font-black uppercase text-[#111111]">
                {tTac('tactical.bridge.selected')} · {tTac(`tactical.bridge.${selectedBridge.state}`)}
              </div>
              <div className="text-[#525252]">
                HP {Math.ceil(selectedBridge.hp)}/{selectedBridge.maxHp}
                {selectedBridge.state === 'repairing'
                  ? ` · ${Math.round(selectedBridge.repairProgress * 100)}%`
                  : ''}
              </div>
            </div>
            {selectedBridge.state !== 'destroyed' ? (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  data-testid="bridge-demolish-btn"
                  onClick={handleDemolishSelectedBridge}
                  className="px-2 py-1 border border-[#111111] bg-[#D92B2B] hover:bg-[#111111] text-[#FAFAF7] font-mono-num text-[9px] font-black uppercase cursor-pointer"
                >
                  {tTac('tactical.bridge.blow')}
                </button>
                <button
                  type="button"
                  data-testid="bridge-attack-btn"
                  onClick={handleAttackSelectedBridge}
                  className="px-2 py-1 border border-[#111111] bg-[#F4F2EC] hover:bg-[#111111] hover:text-[#FAFAF7] font-mono-num text-[9px] font-black uppercase cursor-pointer"
                >
                  {tTac('tactical.bridge.attack')}
                </button>
              </div>
            ) : (
              <button
                type="button"
                data-testid="bridge-rebuild-btn"
                onClick={handleRebuildSelectedBridge}
                className="px-2 py-1 border border-[#111111] bg-[#0F766E] hover:bg-[#111111] text-[#FAFAF7] font-mono-num text-[9px] font-black uppercase cursor-pointer"
              >
                {tTac('tactical.bridge.rebuild')}
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                st.selectedBridgeId = null;
                setTick((t) => t + 1);
              }}
              aria-label="Close bridge strip"
              className="p-0.5 border border-[#111111] hover:bg-[#111111] hover:text-[#FAFAF7] cursor-pointer"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
        )}

        {/* CAMPAIGN LIVE RADIO & BOTTOM-UP WAR CONSEQUENCE WIDGET */}
        {st && activeTacticalConfig.campaignId && !st.winner && (
          <CampaignConsequenceWidget
            campaignId={activeTacticalConfig.campaignId}
            lang={lang}
            missionOrder={
              activeTacticalConfig.missionId
                ? (getMissionById(activeTacticalConfig.missionId)?.order ?? 6)
                : 6
            }
            liveComm={liveComm}
            variant="battle"
          />
        )}

        {/* SWISS TOUCH-SCREEN & MODERN RTS HYBRID CONTROL STRIP */}
        <div className="absolute bottom-2 left-2 right-2 z-20 flex items-end justify-between gap-1.5 pointer-events-none">
          <div className="pointer-events-auto flex flex-wrap items-center gap-1">
            <div className="flex border-2 border-[#111111] divide-x divide-[#111111] bg-[#FAFAF7]">
              <button
                type="button"
                onClick={() => {
                  setArmedOrderMode('none');
                  setTouchMode('select');
                }}
                className={`px-1.5 py-1.5 font-mono-num text-[10px] font-bold uppercase flex items-center gap-1 cursor-pointer ${
                  touchMode === 'select' && armedOrderMode === 'none'
                    ? 'bg-[#111111] text-[#FAFAF7]'
                    : 'hover:bg-[#E8E4DA]'
                }`}
              >
                <MousePointer2 className="w-3 h-3" />
                <span>{lang === 'th' ? 'เลือก' : 'SEL'}</span>
              </button>
              <button
                type="button"
                data-testid="cmd-attack-move"
                onClick={() => {
                  if (selectedUnits.length > 0) {
                    setArmedOrderMode(armedOrderMode === 'attack_move' ? 'none' : 'attack_move');
                    audioService.playClick();
                  } else {
                    setTouchMode('order');
                  }
                }}
                title="Attack-Move (Q or Shift+RMB)"
                className={`px-1.5 py-1.5 font-mono-num text-[10px] font-bold uppercase flex items-center gap-1 cursor-pointer ${
                  touchMode === 'order' || armedOrderMode === 'attack_move'
                    ? 'bg-[#D92B2B] text-[#FAFAF7]'
                    : 'hover:bg-[#E8E4DA]'
                }`}
              >
                <Crosshair className="w-3 h-3" />
                <span>{tTac('tactical.stance.attackMove')}</span>
              </button>
              <button
                type="button"
                data-testid="cmd-patrol"
                disabled={selectedUnits.length === 0}
                onClick={() => {
                  setArmedOrderMode(armedOrderMode === 'patrol' ? 'none' : 'patrol');
                  audioService.playClick();
                }}
                title="Patrol Route (P)"
                className={`hidden sm:flex px-1.5 py-1.5 font-mono-num text-[10px] font-bold uppercase items-center gap-1 disabled:opacity-35 cursor-pointer ${
                  armedOrderMode === 'patrol'
                    ? 'bg-[#0284C7] text-[#FAFAF7]'
                    : 'bg-[#F4F2EC] hover:bg-[#0284C7] hover:text-white'
                }`}
              >
                <Compass className="w-3 h-3" />
                <span>{tTac('tactical.stance.patrol')}</span>
              </button>
              <button
                type="button"
                data-testid="cmd-guard"
                disabled={selectedUnits.length === 0}
                onClick={() => {
                  setArmedOrderMode(armedOrderMode === 'guard' ? 'none' : 'guard');
                  audioService.playClick();
                }}
                title="Guard Area or Ally (F)"
                className={`hidden sm:flex px-1.5 py-1.5 font-mono-num text-[10px] font-bold uppercase items-center gap-1 disabled:opacity-35 cursor-pointer ${
                  armedOrderMode === 'guard'
                    ? 'bg-[#15803D] text-[#FAFAF7]'
                    : 'bg-[#F4F2EC] hover:bg-[#15803D] hover:text-white'
                }`}
              >
                <Eye className="w-3 h-3" />
                <span>{tTac('tactical.stance.guard')}</span>
              </button>
              <button
                type="button"
                onClick={handleHoldSelected}
                disabled={selectedUnits.length === 0}
                className="hidden sm:flex px-1.5 py-1.5 font-mono-num text-[10px] font-bold uppercase items-center gap-1 bg-[#F4F2EC] hover:bg-[#1B3B6F] hover:text-white disabled:opacity-35 cursor-pointer"
                title="Hold Position (G)"
              >
                <Shield className="w-3 h-3" />
                <span>{tTac('tactical.stance.hold')}</span>
              </button>
              <button
                type="button"
                onClick={handleRetreatSelected}
                disabled={selectedUnits.length === 0}
                className="hidden md:flex px-1.5 py-1.5 font-mono-num text-[10px] font-bold uppercase items-center gap-1 bg-[#F4F2EC] hover:bg-[#D92B2B] hover:text-white disabled:opacity-35 cursor-pointer"
                title="Retreat Selected Squads to HQ (R)"
              >
                <Undo2 className="w-3 h-3" />
                <span>{tTac('tactical.stance.retreat')}</span>
              </button>
              <button
                type="button"
                onClick={handleStopSelected}
                disabled={selectedUnits.length === 0}
                className="hidden xl:flex px-1.5 py-1.5 font-mono-num text-[10px] font-bold uppercase items-center gap-1 bg-[#F4F2EC] hover:bg-[#111111] hover:text-white disabled:opacity-35 cursor-pointer"
                title="Stop Selected Units (X)"
              >
                <Square className="w-3 h-3" />
                <span>{tTac('tactical.stance.stop')}</span>
              </button>
              <button
                type="button"
                onClick={() => setTouchMode('pan')}
                className={`px-1.5 py-1.5 font-mono-num text-[10px] font-bold uppercase flex items-center gap-1 cursor-pointer ${
                  touchMode === 'pan' ? 'bg-[#1B3B6F] text-[#FAFAF7]' : 'hover:bg-[#E8E4DA]'
                }`}
                title="Pan Mode"
              >
                <Hand className="w-3 h-3" />
              </button>
              <button
                type="button"
                onClick={handleSelectAllUnits}
                className="px-1.5 py-1.5 font-mono-num text-[10px] font-bold uppercase flex items-center gap-1 bg-[#F4F2EC] hover:bg-[#111111] hover:text-white cursor-pointer"
                title="Select All Friendly Units"
              >
                <Users className="w-3 h-3" />
                <span>ALL</span>
              </button>
            </div>

            {/* Formation Cycle & Field Doctrine Research Strip */}
            {st && (
              <div className="flex border-2 border-[#111111] divide-x divide-[#111111] bg-[#FAFAF7]">
                <button
                  type="button"
                  data-testid="cmd-formation"
                  onClick={handleCycleFormation}
                  title="Cycle Formation (V): LINE / WEDGE / COLUMN / BOX"
                  className="px-2 py-1.5 font-mono-num text-[10px] font-black uppercase flex items-center gap-1 bg-[#F4F2EC] hover:bg-[#111111] hover:text-[#FAFAF7] cursor-pointer"
                >
                  <LayoutGrid className="w-3 h-3 text-[#1B3B6F]" />
                  <span>{tTac(`tactical.formation.${st.formation ?? 'line'}`)}</span>
                </button>
                <button
                  type="button"
                  data-testid="cmd-research"
                  onClick={() => {
                    audioService.playClick();
                    setResearchOpen((prev) => !prev);
                  }}
                  title={tTac('tactical.research.title')}
                  className={`px-2 py-1.5 font-mono-num text-[10px] font-black uppercase flex items-center gap-1 cursor-pointer transition-colors ${
                    researchOpen
                      ? 'bg-[#111111] text-[#FAFAF7]'
                      : st.playerActiveUpgrade
                        ? 'bg-[#F59E0B] text-[#111111]'
                        : 'bg-[#FAFAF7] hover:bg-[#1B3B6F] hover:text-[#FAFAF7]'
                  }`}
                >
                  <FlaskConical className="w-3 h-3" />
                  <span>
                    {st.playerActiveUpgrade
                      ? `${Math.ceil(st.playerActiveUpgrade.remainingSec)}S`
                      : `${tTac('tactical.research.btn')} ${st.playerUpgrades.length}/6`}
                  </span>
                </button>
              </div>
            )}

            {/* Control Group Chips [1]..[4] + populated [5]..[9] */}
            {st && (
              <div className="hidden lg:flex border-2 border-[#111111] divide-x divide-[#111111] bg-[#FAFAF7]">
                {visibleControlGroups.map((grp) => {
                  const count = st.units.filter((u) => u.team === 'player' && u.controlGroup === grp).length;
                  return (
                    <button
                      key={grp}
                      type="button"
                      onClick={() => handleControlGroupChip(grp)}
                      title={`Control Group ${grp} (Ctrl+${grp} to assign, ${grp} to select)`}
                      className={`px-1.5 py-1.5 font-mono-num text-[10px] font-black cursor-pointer ${
                        count > 0 ? 'bg-[#1B3B6F] text-[#FAFAF7]' : 'bg-[#F4F2EC] text-[#525252] hover:bg-[#111111] hover:text-white'
                      }`}
                    >
                      [{grp}]{count > 0 ? `·${count}` : ''}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="pointer-events-auto flex border-2 border-[#111111] divide-x divide-[#111111] bg-[#FAFAF7] shrink-0">
            <button
              type="button"
              onClick={() => rendererRef.current?.zoomBy(1.2)}
              className="w-8 h-8 flex items-center justify-center hover:bg-[#111111] hover:text-white cursor-pointer"
              aria-label="Zoom In"
            >
              <Plus className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => rendererRef.current?.zoomBy(0.84)}
              className="w-8 h-8 flex items-center justify-center hover:bg-[#111111] hover:text-white cursor-pointer"
              aria-label="Zoom Out"
            >
              <Minus className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* DESKTOP / LANDSCAPE TABLET BOTTOM SWISS COMMAND DOCK (lg+) */}
      {st && (
        <footer className="hidden lg:grid shrink-0 z-20 h-40 pb-[env(safe-area-inset-bottom)] bg-[#FAFAF7] border-t-2 border-[#111111] grid-cols-12 divide-x-2 divide-[#111111]">
          <div className="col-span-3 p-2.5 flex items-center gap-3 bg-[#F4F2EC]">
            <canvas
              ref={minimapRef}
              width={120}
              height={120}
              onClick={renderMinimapClick}
              className="w-28 h-28 border-2 border-[#111111] bg-[#111111] cursor-crosshair shrink-0"
            />
            <div className="font-mono-num text-[11px] space-y-1">
              <div className="font-black uppercase text-xs">{lang === 'th' ? 'กำลังพล' : 'FORCES'}</div>
              <div>UNITS: {st.units.filter((u) => u.team === 'player').length}</div>
              <div>BLDGS: {st.buildings.filter((b) => b.team === 'player').length}</div>
              <button
                onClick={focusPlayerHq}
                className="px-2 py-1 border border-[#111111] bg-[#FAFAF7] hover:bg-[#111111] hover:text-white text-[10px] font-bold uppercase cursor-pointer"
              >
                FOCUS HQ [H]
              </button>
            </div>
          </div>

          <div className="col-span-5 p-2.5 flex flex-col justify-between bg-[#FAFAF7] overflow-y-auto">
            {selectedBuilding ? (
              <>
                <div className="flex items-center justify-between border-b border-[#111111] pb-1">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <img
                      src={getBuildingSpriteUrl(selectedBuilding.factionId, selectedBuilding.kind)}
                      alt={selectedBuilding.kind}
                      className="w-6 h-6 object-contain shrink-0"
                    />
                    <span className="font-display text-xs font-black uppercase truncate">
                      {tText(
                        getFactionBuildingLabel(selectedBuilding.factionId, selectedBuilding.kind) ??
                          BUILDING_BLUEPRINTS[selectedBuilding.kind].name,
                        lang
                      )}
                    </span>
                  </div>
                  <span className="font-mono-num text-[11px] font-bold shrink-0">
                    HP {Math.ceil(selectedBuilding.hp)}/{selectedBuilding.maxHp}
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5 my-1">
                  {BUILDING_BLUEPRINTS[selectedBuilding.kind].trainableUnits.length === 0 ? (
                    <span className="font-mono-num text-xs text-[#525252]">SUPPORT / DEFENSIVE STRUCTURE</span>
                  ) : (
                    BUILDING_BLUEPRINTS[selectedBuilding.kind].trainableUnits.map((uk: UnitKind) => {
                      const ubp = UNIT_BLUEPRINTS[uk];
                      const facLabel = getFactionUnitLabel(st.config.playerFaction, uk) ?? ubp.name;
                      const unlocked = isUnitUnlocked(st, 'player', uk);
                      const affordable = canAffordCost(st, 'player', ubp.cost, ubp.munitionsCost, ubp.fuelCost);
                      const costStr = formatCostLabel(ubp.cost, ubp.munitionsCost, ubp.fuelCost);
                      const disabled = !unlocked || !affordable || selectedBuilding.buildProgress < 1;
                      return (
                        <button
                          key={uk}
                          disabled={disabled}
                          title={unlocked ? `${tText(facLabel, lang)} — ${costStr}` : getTechLockTooltip(uk)}
                          onClick={() => {
                            if (queueUnitProduction(st, selectedBuilding.id, uk)) {
                              audioService.playOrder();
                              setTick((t) => t + 1);
                            }
                          }}
                          className="px-2 py-1 border border-[#111111] bg-[#F4F2EC] hover:bg-[#111111] hover:text-[#FAFAF7] disabled:opacity-35 text-left cursor-pointer flex items-center gap-2"
                        >
                          <img
                            src={getUnitSpriteUrl(st.config.playerFaction, uk)}
                            alt={tText(facLabel, lang)}
                            className="w-8 h-8 object-contain shrink-0 bg-[#FAFAF7] border border-[#111111]/25 p-0.5"
                          />
                          <div>
                            <div className="text-[11px] font-bold uppercase flex items-center gap-1">
                              {!unlocked && <Lock className="w-3 h-3 text-[#D92B2B]" />}
                              <span>{tText(facLabel, lang)}</span>
                            </div>
                            <div className="font-mono-num text-[10px] opacity-80">
                              {unlocked ? `${costStr} • ${ubp.buildTime}S` : getRequiredTechForUnit(uk)?.toUpperCase() ?? 'LOCKED'}
                            </div>
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>
                <div className="font-mono-num text-[10px] text-[#525252] uppercase">
                  {selectedBuilding.queue.length > 0
                    ? `TRAINING: ${tText(getFactionUnitLabel(st.config.playerFaction, selectedBuilding.queue[0].unitKind) ?? UNIT_BLUEPRINTS[selectedBuilding.queue[0].unitKind].name, lang)} (${Math.ceil(selectedBuilding.queue[0].remainingSec)}S)`
                    : 'RMB ON GROUND TO SET RALLY POINT'}
                </div>
              </>
            ) : selectedUnits.length > 0 ? (
              <div>
                <div className="font-mono-num text-xs font-black uppercase border-b border-[#111111] pb-1 mb-1.5 flex items-center justify-between">
                  <span>{selectedUnits.length} UNIT(S) SELECTED</span>
                  <span className="text-[10px] text-[#525252]">RMB MOVE • Q A-MOVE • G HOLD • R RETREAT</span>
                </div>
                <div className="flex flex-wrap gap-1 max-h-22 overflow-y-auto">
                  {selectedUnits.slice(0, 12).map((u) => {
                    const uLabel = getFactionUnitLabel(u.factionId, u.kind) ?? UNIT_BLUEPRINTS[u.kind].name;
                    return (
                      <div key={u.id} className="px-2 py-1 border border-[#111111] bg-[#F4F2EC] text-[10px] flex items-center gap-1.5">
                        <img
                          src={getUnitSpriteUrl(u.factionId, u.kind)}
                          alt={u.kind}
                          className="w-6 h-6 object-contain shrink-0"
                        />
                        <div>
                          <div className="font-bold uppercase">
                            {tText(uLabel, lang)} {u.vetRank > 0 ? '★'.repeat(u.vetRank) : ''}
                          </div>
                          <div className="font-mono-num text-[#1B3B6F]">
                            {Math.ceil(u.hp)}/{u.maxHp}
                            {u.stance !== 'normal' ? ` · ${u.stance.toUpperCase()}` : ''}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="h-full flex flex-col justify-center font-mono-num text-[11px] text-[#525252] space-y-1">
                <div className="font-bold text-[#111111] uppercase">
                  WASD/ARROWS PAN • RMB MOVE • Q A-MOVE • G HOLD • R RETREAT • X STOP
                </div>
                <div>{tTac('tactical.res.captureHint')}</div>
              </div>
            )}
          </div>

          <div className="col-span-4 p-2.5 flex flex-col justify-between bg-[#F4F2EC]">
            <div>
              <div className="flex items-center justify-between mb-1">
                <span className="font-mono-num text-[10px] font-bold uppercase tracking-[0.14em]">
                  {tText(UI_STRINGS.battle.buildMenu, lang)}
                </span>
                {st.buildPlacementKind && (
                  <button
                    onClick={() => {
                      st.buildPlacementKind = null;
                      setTick((t) => t + 1);
                    }}
                    className="font-mono-num text-[10px] font-bold text-[#D92B2B] uppercase underline cursor-pointer"
                  >
                    CANCEL
                  </button>
                )}
              </div>
              <div className="grid grid-cols-4 gap-1">
                {BUILDABLE_KINDS.map((kind) => {
                  const bp = BUILDING_BLUEPRINTS[kind];
                  const facBldLabel = getFactionBuildingLabel(st.config.playerFaction, kind) ?? bp.name;
                  const active = st.buildPlacementKind === kind;
                  const affordable = canAffordCost(st, 'player', bp.cost, bp.munitionsCost, bp.fuelCost);
                  const costStr = formatCostLabel(bp.cost, bp.munitionsCost, bp.fuelCost);
                  return (
                    <button
                      key={kind}
                      data-testid={`build-btn-${kind}`}
                      disabled={!affordable}
                      title={`${tText(facBldLabel, lang)} — ${costStr}`}
                      onClick={() => {
                        st.abilityTargeting = false;
                        st.atomicTargeting = false;
                        st.buildPlacementKind = active ? null : kind;
                        audioService.playClick();
                        setTick((t) => t + 1);
                      }}
                      className={`px-1 py-0.5 border border-[#111111] text-left cursor-pointer disabled:opacity-30 transition-colors flex items-center gap-1 ${
                        active ? 'bg-[#D92B2B] text-white' : 'bg-[#FAFAF7] hover:bg-[#111111] hover:text-white'
                      }`}
                    >
                      <img
                        src={getBuildingSpriteUrl(st.config.playerFaction, kind)}
                        alt={tText(facBldLabel, lang)}
                        className="w-6 h-6 object-contain shrink-0 bg-[#F4F2EC] border border-[#111111]/20 p-0.5"
                      />
                      <div className="min-w-0">
                        <div className="text-[8px] font-bold uppercase truncate leading-tight">{tText(facBldLabel, lang)}</div>
                        <div className="font-mono-num text-[8px] opacity-80 truncate leading-tight">{costStr}</div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="mt-1.5 flex gap-1.5">
              <button
                disabled={st.playerAbilityCooldown > 0 || st.playerMunitions < abilityMunitionsCost}
                onClick={handleTriggerGeneralAbility}
                className={`flex-1 py-1.5 px-2 border-2 border-[#111111] flex items-center justify-between font-mono-num text-[10px] font-bold uppercase cursor-pointer disabled:opacity-40 transition-colors ${
                  st.abilityTargeting
                    ? 'bg-[#D92B2B] text-white'
                    : 'bg-[#111111] hover:bg-[#D92B2B] text-[#FAFAF7]'
                }`}
              >
                <span className="truncate">{tText(playerDef.specialAbility.name, lang)}</span>
                <span className="ml-1 shrink-0 text-[#FDE68A]">
                  {st.playerAbilityCooldown > 0
                    ? `${Math.ceil(st.playerAbilityCooldown)}S`
                    : st.abilityTargeting
                      ? 'TARGET'
                      : `${abilityMunitionsCost} AM`}
                </span>
              </button>

              {st.config.playerAtomicUnlocked && (
                <button
                  disabled={st.playerAtomicUsed || Boolean(st.pendingAtomicStrike)}
                  onClick={handleToggleAtomicStrike}
                  className={`py-1.5 px-2 border-2 border-[#111111] flex items-center gap-1 font-mono-num text-[10px] font-black uppercase cursor-pointer disabled:opacity-40 transition-colors ${
                    st.atomicTargeting
                      ? 'bg-[#F59E0B] text-[#111111]'
                      : 'bg-[#D92B2B] hover:bg-[#111111] text-[#FAFAF7]'
                  }`}
                  title={tTac('tactical.atomic.title')}
                >
                  <Radiation className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {st.pendingAtomicStrike
                      ? `${Math.ceil(st.pendingAtomicStrike.countdown)}S`
                      : st.playerAtomicUsed
                        ? tTac('tactical.atomic.expended')
                        : st.atomicTargeting
                          ? 'TARGET'
                          : 'ATOM'}
                  </span>
                </button>
              )}
            </div>
          </div>
        </footer>
      )}

      {/* COMPACT MOBILE / LANDSCAPE TABBED SWISS COMMAND DOCK (< lg, MED-12) */}
      {st && (
        <footer className="lg:hidden shrink-0 z-20 h-32 sm:h-36 pb-[env(safe-area-inset-bottom)] bg-[#FAFAF7] border-t-2 border-[#111111] flex flex-col">
          <div className="grid grid-cols-3 border-b border-[#111111] divide-x divide-[#111111] font-mono-num text-[10px] font-bold uppercase">
            {(['cmd', 'build', 'map'] as MobileDockTab[]).map((tab) => (
              <button
                key={tab}
                onClick={() => {
                  audioService.playClick();
                  setMobileTab(tab);
                }}
                className={`py-1.5 cursor-pointer ${
                  mobileTab === tab ? 'bg-[#111111] text-[#FAFAF7]' : 'bg-[#F4F2EC]'
                }`}
              >
                {tab === 'cmd' ? '01 CMD' : tab === 'build' ? '02 BUILD' : '03 MAP'}
              </button>
            ))}
          </div>

          <div className="flex-1 p-2 overflow-y-auto bg-[#FAFAF7]">
            {mobileTab === 'cmd' && (
              <div className="space-y-1.5">
                {selectedBuilding && BUILDING_BLUEPRINTS[selectedBuilding.kind].trainableUnits.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {BUILDING_BLUEPRINTS[selectedBuilding.kind].trainableUnits.map((uk: UnitKind) => {
                      const ubp = UNIT_BLUEPRINTS[uk];
                      const facLabel = getFactionUnitLabel(st.config.playerFaction, uk) ?? ubp.name;
                      const unlocked = isUnitUnlocked(st, 'player', uk);
                      const affordable = canAffordCost(st, 'player', ubp.cost, ubp.munitionsCost, ubp.fuelCost);
                      const costStr = formatCostLabel(ubp.cost, ubp.munitionsCost, ubp.fuelCost);
                      return (
                        <button
                          key={uk}
                          disabled={!unlocked || !affordable || selectedBuilding.buildProgress < 1}
                          title={unlocked ? `${tText(facLabel, lang)} — ${costStr}` : getTechLockTooltip(uk)}
                          onClick={() => {
                            if (queueUnitProduction(st, selectedBuilding.id, uk)) {
                              audioService.playOrder();
                              setTick((t) => t + 1);
                            }
                          }}
                          className="px-2 py-1 border border-[#111111] bg-[#F4F2EC] active:bg-[#111111] active:text-white disabled:opacity-35 text-left cursor-pointer flex items-center gap-1.5"
                        >
                          <img
                            src={getUnitSpriteUrl(st.config.playerFaction, uk)}
                            alt={tText(facLabel, lang)}
                            className="w-7 h-7 object-contain shrink-0 bg-[#FAFAF7] border border-[#111111]/20 p-0.5"
                          />
                          <div>
                            <div className="text-[10px] font-bold uppercase flex items-center gap-1">
                              {!unlocked && <Lock className="w-3 h-3 text-[#D92B2B]" />}
                              <span>{tText(facLabel, lang)}</span>
                            </div>
                            <div className="font-mono-num text-[9px]">{unlocked ? costStr : 'LOCKED'}</div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <div className="flex items-center justify-between gap-2">
                    <div className="font-mono-num text-[10px] text-[#525252] truncate">
                      {selectedUnits.length > 0
                        ? `${selectedUnits.length} SQUADS SELECTED`
                        : tTac('tactical.res.captureHint')}
                    </div>
                    {selectedUnits.length > 0 && (
                      <div className="flex gap-1 shrink-0">
                        <button
                          onClick={handleHoldSelected}
                          className="px-2 py-1 border border-[#111111] bg-[#1B3B6F] text-white font-mono-num text-[9px] font-bold uppercase"
                        >
                          HOLD
                        </button>
                        <button
                          onClick={handleRetreatSelected}
                          className="px-2 py-1 border border-[#111111] bg-[#D92B2B] text-white font-mono-num text-[9px] font-bold uppercase"
                        >
                          RET
                        </button>
                      </div>
                    )}
                  </div>
                )}

                <div className="flex gap-1.5">
                  <button
                    disabled={st.playerAbilityCooldown > 0 || st.playerMunitions < abilityMunitionsCost}
                    onClick={handleTriggerGeneralAbility}
                    className="flex-1 py-1.5 px-2.5 border-2 border-[#111111] bg-[#D92B2B] text-white font-mono-num text-[10px] font-bold uppercase flex items-center justify-between disabled:opacity-40 cursor-pointer"
                  >
                    <span className="truncate">{tText(playerDef.specialAbility.name, lang)}</span>
                    <span>{st.playerAbilityCooldown > 0 ? `${Math.ceil(st.playerAbilityCooldown)}S` : `${abilityMunitionsCost} AM`}</span>
                  </button>
                  {st.config.playerAtomicUnlocked && (
                    <button
                      disabled={st.playerAtomicUsed || Boolean(st.pendingAtomicStrike)}
                      onClick={handleToggleAtomicStrike}
                      className="py-1.5 px-2.5 border-2 border-[#111111] bg-[#111111] text-[#F59E0B] font-mono-num text-[10px] font-black uppercase flex items-center gap-1 disabled:opacity-40 cursor-pointer"
                    >
                      <Radiation className="w-3.5 h-3.5" />
                      <span>ATOM</span>
                    </button>
                  )}
                </div>
              </div>
            )}

            {mobileTab === 'build' && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1">
                {BUILDABLE_KINDS.map((kind) => {
                  const bp = BUILDING_BLUEPRINTS[kind];
                  const facBldLabel = getFactionBuildingLabel(st.config.playerFaction, kind) ?? bp.name;
                  const active = st.buildPlacementKind === kind;
                  const affordable = canAffordCost(st, 'player', bp.cost, bp.munitionsCost, bp.fuelCost);
                  const costStr = formatCostLabel(bp.cost, bp.munitionsCost, bp.fuelCost);
                  return (
                    <button
                      key={kind}
                      disabled={!affordable}
                      onClick={() => {
                        st.abilityTargeting = false;
                        st.atomicTargeting = false;
                        st.buildPlacementKind = active ? null : kind;
                        setTouchMode('select');
                        setTick((t) => t + 1);
                      }}
                      className={`p-1 border border-[#111111] text-left disabled:opacity-30 cursor-pointer flex items-center gap-1 ${
                        active ? 'bg-[#D92B2B] text-white' : 'bg-[#F4F2EC]'
                      }`}
                    >
                      <img
                        src={getBuildingSpriteUrl(st.config.playerFaction, kind)}
                        alt={tText(facBldLabel, lang)}
                        className="w-6 h-6 object-contain shrink-0 bg-[#FAFAF7] border border-[#111111]/20 p-0.5"
                      />
                      <div className="min-w-0">
                        <div className="text-[9px] font-bold uppercase truncate">{tText(facBldLabel, lang)}</div>
                        <div className="font-mono-num text-[9px] truncate">{costStr}</div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            {mobileTab === 'map' && (
              <div className="flex items-center gap-3">
                <canvas
                  ref={mobileMinimapRef}
                  width={92}
                  height={92}
                  onClick={renderMinimapClick}
                  className="w-22 h-22 border-2 border-[#111111] bg-[#111111] cursor-crosshair shrink-0"
                />
                <div className="font-mono-num text-[10px] space-y-1">
                  <div className="font-black">VP: {Math.ceil(st.playerTickets)} / {Math.ceil(st.enemyTickets)}</div>
                  <div>UNITS: {st.units.filter((u) => u.team === 'player').length}</div>
                  <button
                    onClick={focusPlayerHq}
                    className="px-2 py-1 border border-[#111111] bg-[#F4F2EC] font-bold text-[10px] uppercase cursor-pointer"
                  >
                    FOCUS HQ
                  </button>
                </div>
              </div>
            )}
          </div>
        </footer>
      )}

      {/* FIELD DOCTRINE RESEARCH MODAL (6 IN-MATCH UPGRADES) */}
      {researchOpen && st && !st.winner && (
        <div
          data-research-modal="true"
          className="fixed inset-0 z-35 bg-[#111111]/60 flex items-center justify-center p-3"
          onClick={() => setResearchOpen(false)}
        >
          <div
            data-testid="tactical-research-modal"
            className="w-full max-w-2xl bg-[#FAFAF7] border-2 border-[#111111] text-[#111111] max-h-[85dvh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-[#111111] text-[#FAFAF7] px-4 py-2.5 border-b-2 border-[#111111] flex items-center justify-between">
              <div className="flex items-center gap-2">
                <FlaskConical className="w-4 h-4 text-[#F59E0B]" />
                <span className="font-display text-xs sm:text-sm font-black uppercase tracking-wider">
                  {tTac('tactical.research.title')}
                </span>
              </div>
              <div className="flex items-center gap-3 font-mono-num text-[10px]">
                <span className="text-[#FDE68A] font-black">{Math.floor(st.playerMunitions)} AMMO</span>
                <span className="text-[#5EEAD4] font-black">{Math.floor(st.playerFuel)} FUEL</span>
                <button
                  type="button"
                  onClick={() => setResearchOpen(false)}
                  className="p-1 hover:bg-[#D92B2B] cursor-pointer"
                  aria-label="Close Research"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="p-4 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {FIELD_UPGRADE_IDS.map((uid) => {
                const bp = FIELD_UPGRADE_BLUEPRINTS[uid];
                const isDone = st.playerUpgrades.includes(uid);
                const isActive = st.playerActiveUpgrade?.upgradeId === uid;
                const anyActive = Boolean(st.playerActiveUpgrade);
                const affordable =
                  st.playerMunitions >= bp.munitionsCost && st.playerFuel >= bp.fuelCost;
                const disabled = isDone || anyActive || !affordable;
                const pct = isActive && st.playerActiveUpgrade
                  ? Math.round(
                      ((st.playerActiveUpgrade.totalSec - st.playerActiveUpgrade.remainingSec) /
                        Math.max(1, st.playerActiveUpgrade.totalSec)) *
                        100
                    )
                  : 0;
                return (
                  <button
                    key={uid}
                    type="button"
                    data-testid={`research-upgrade-${uid}`}
                    disabled={disabled}
                    onClick={() => handleStartUpgrade(uid)}
                    className={`p-3 border-2 border-[#111111] text-left transition-colors flex flex-col justify-between gap-2 ${
                      isDone
                        ? 'bg-[#DCFCE7] border-[#15803D] cursor-default'
                        : isActive
                          ? 'bg-[#FEF3C7] border-[#D97706] cursor-default'
                          : disabled
                            ? 'bg-[#F4F2EC] opacity-50 cursor-not-allowed'
                            : 'bg-[#FAFAF7] hover:bg-[#111111] hover:text-[#FAFAF7] cursor-pointer'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-display text-xs font-black uppercase">
                          {tText(bp.name, lang)}
                        </span>
                        {isDone ? (
                          <span className="font-mono-num text-[9px] font-black uppercase text-[#15803D] flex items-center gap-0.5">
                            <CheckCircle2 className="w-3 h-3" />
                            {tTac('tactical.research.done')}
                          </span>
                        ) : isActive && st.playerActiveUpgrade ? (
                          <span className="font-mono-num text-[9px] font-black uppercase text-[#B45309]">
                            {tTac('tactical.research.active')} {Math.ceil(st.playerActiveUpgrade.remainingSec)}S
                          </span>
                        ) : (
                          <span className="font-mono-num text-[9px] font-black opacity-80">
                            {bp.researchTimeSec}S
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] opacity-85 mt-1 leading-snug">
                        {tText(bp.summary, lang)}
                      </p>
                    </div>

                    {isActive ? (
                      <div className="w-full h-2 border border-[#111111] bg-[#FAFAF7]">
                        <div className="h-full bg-[#D97706]" style={{ width: `${pct}%` }} />
                      </div>
                    ) : !isDone ? (
                      <div className="flex items-center gap-2 font-mono-num text-[10px] font-black">
                        {bp.munitionsCost > 0 && (
                          <span className="px-1.5 py-0.5 bg-[#FEF3C7] text-[#92400E] border border-[#111111]">
                            {bp.munitionsCost} AMMO
                          </span>
                        )}
                        {bp.fuelCost > 0 && (
                          <span className="px-1.5 py-0.5 bg-[#CCFBF1] text-[#115E59] border border-[#111111]">
                            {bp.fuelCost} FUEL
                          </span>
                        )}
                      </div>
                    ) : null}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* SWISS-EDITORIAL TACTICAL PAUSE & 5-SLOT SAVE/LOAD MENU */}
      {pauseMenuOpen && st && !st.winner && (
        <div
          data-modal-open="true"
          data-pause-modal="true"
          className="fixed inset-0 z-40 bg-[#111111]/70 flex items-center justify-center p-3"
          onClick={() => setPauseMenuOpen(false)}
        >
          <div
            data-testid="tactical-pause-modal"
            className="w-full max-w-xl bg-[#FAFAF7] border-2 border-[#111111] text-[#111111] max-h-[90dvh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-[#111111] text-[#FAFAF7] px-4 py-3 border-b-2 border-[#111111] flex items-center justify-between">
              <div className="font-display text-sm font-black uppercase tracking-wider">
                {tTac('tactical.pause.title')}
              </div>
              <button
                type="button"
                onClick={() => setPauseMenuOpen(false)}
                className="p-1 hover:bg-[#D92B2B] cursor-pointer"
                aria-label="Close Pause Menu"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 overflow-y-auto space-y-4">
              {/* Primary Actions Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                <button
                  type="button"
                  data-testid="pause-resume-btn"
                  onClick={() => {
                    audioService.playClick();
                    setPauseMenuOpen(false);
                  }}
                  className="py-2.5 px-3 border-2 border-[#111111] bg-[#1B3B6F] hover:bg-[#111111] text-[#FAFAF7] font-mono-num text-[11px] font-black uppercase flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>{tTac('tactical.pause.resume')}</span>
                </button>
                <button
                  type="button"
                  data-testid="pause-quicksave-btn"
                  onClick={handleQuickSave}
                  className="py-2.5 px-3 border-2 border-[#111111] bg-[#F4F2EC] hover:bg-[#111111] hover:text-[#FAFAF7] font-mono-num text-[11px] font-black uppercase flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{tTac('tactical.pause.quickSave')}</span>
                </button>
                <button
                  type="button"
                  data-testid="pause-quickload-btn"
                  disabled={!quickSaveMeta}
                  onClick={handleQuickLoad}
                  className="py-2.5 px-3 border-2 border-[#111111] bg-[#F4F2EC] hover:bg-[#111111] hover:text-[#FAFAF7] disabled:opacity-35 font-mono-num text-[11px] font-black uppercase flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <FolderOpen className="w-3.5 h-3.5" />
                  <span>{tTac('tactical.pause.quickLoad')}</span>
                </button>
                <button
                  type="button"
                  data-testid="pause-restart-btn"
                  onClick={handleRestartMatch}
                  className="py-2 px-3 border border-[#111111] bg-[#FAFAF7] hover:bg-[#111111] hover:text-[#FAFAF7] font-mono-num text-[10px] font-bold uppercase flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>{tTac('tactical.pause.restart')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    audioService.playClick();
                    setPauseMenuOpen(false);
                    setSettingsOpen(true);
                  }}
                  className="py-2 px-3 border border-[#111111] bg-[#FAFAF7] hover:bg-[#111111] hover:text-[#FAFAF7] font-mono-num text-[10px] font-bold uppercase flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Settings className="w-3.5 h-3.5" />
                  <span>{lang === 'th' ? 'ตั้งค่า' : 'SETTINGS'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    audioService.playClick();
                    setPauseMenuOpen(false);
                    setConfirmRetreatOpen(true);
                  }}
                  className="py-2 px-3 border border-[#111111] bg-[#D92B2B] hover:bg-[#111111] text-[#FAFAF7] font-mono-num text-[10px] font-bold uppercase flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>{tText(UI_STRINGS.battle.retreat, lang)}</span>
                </button>
              </div>

              {/* 5 Named Tactical Save Slots */}
              <div className="border-t-2 border-[#111111] pt-3">
                <div className="font-mono-num text-[10px] font-black uppercase tracking-[0.14em] text-[#525252] mb-2">
                  {tTac('tactical.pause.saveSlots')}
                </div>
                <div className="border-2 border-[#111111] divide-y divide-[#111111] bg-[#F4F2EC]">
                  {Array.from({ length: MAX_TACTICAL_SLOTS }, (_, i) => {
                    const slotId = `slot_${i + 1}`;
                    const meta = savedSlots.find((s) => s.id === slotId) ?? null;
                    return (
                      <div
                        key={slotId}
                        className="px-3 py-2 flex items-center justify-between gap-2 bg-[#FAFAF7]"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="font-mono-num text-[10px] font-black uppercase flex items-center gap-1.5">
                            <span className="px-1 py-0.5 bg-[#111111] text-[#FAFAF7]">0{i + 1}</span>
                            <span className="truncate">
                              {meta ? meta.name : tTac('tactical.pause.emptySlot')}
                            </span>
                          </div>
                          {meta && (
                            <div className="font-mono-num text-[9px] text-[#525252] truncate mt-0.5">
                              {lang === 'th' ? meta.provinceNameTh : meta.provinceNameEn} ·{' '}
                              {new Date(meta.savedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                            </div>
                          )}
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            data-testid={`tactical-save-${slotId}`}
                            onClick={() => handleSaveSlot(slotId)}
                            className="px-2 py-1 border border-[#111111] bg-[#F4F2EC] hover:bg-[#111111] hover:text-[#FAFAF7] font-mono-num text-[10px] font-black uppercase cursor-pointer"
                          >
                            {tTac('tactical.pause.saveHere')}
                          </button>
                          <button
                            type="button"
                            data-testid={`tactical-load-${slotId}`}
                            disabled={!meta}
                            onClick={() => handleLoadSlot(slotId)}
                            className="px-2 py-1 border border-[#111111] bg-[#1B3B6F] hover:bg-[#111111] text-[#FAFAF7] disabled:opacity-30 font-mono-num text-[10px] font-black uppercase cursor-pointer"
                          >
                            {tTac('tactical.pause.loadHere')}
                          </button>
                          {meta && (
                            <button
                              type="button"
                              onClick={() => handleDeleteSlot(slotId)}
                              className="p-1 border border-[#111111] bg-[#FAFAF7] hover:bg-[#D92B2B] hover:text-[#FAFAF7] cursor-pointer"
                              aria-label={`Delete ${slotId}`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* HIGH-10: EXPLICIT TACTICAL RETREAT CONFIRMATION MODAL */}
      {showRetreatConfirm && st && !st.winner && (
        <div
          data-modal-open="true"
          data-retreat-modal="true"
          className="fixed inset-0 z-40 bg-[#111111]/70 flex items-center justify-center p-4"
          onClick={() => setConfirmRetreatOpen(false)}
        >
          <div
            className="w-full max-w-md bg-[#FAFAF7] border-2 border-[#111111] text-[#111111]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-[#D92B2B] text-[#FAFAF7] px-5 py-3 border-b-2 border-[#111111] font-display text-sm font-black uppercase tracking-wider">
              {tTac('tactical.retreatConfirm.title')}
            </div>
            <div className="p-5 space-y-4">
              <p className="text-xs leading-relaxed text-[#333333]">
                {tTac('tactical.retreatConfirm.body')}
              </p>
              <div className="flex gap-2">
                <button
                  onClick={() => {
                    audioService.playClick();
                    setConfirmRetreatOpen(false);
                  }}
                  className="flex-1 py-2.5 px-4 border-2 border-[#111111] bg-[#F4F2EC] hover:bg-[#E8E4DA] font-mono-num text-xs font-black uppercase cursor-pointer"
                >
                  {tTac('tactical.retreatConfirm.cancel')}
                </button>
                <button
                  onClick={() => {
                    audioService.playRetreatWhistle();
                    setConfirmRetreatOpen(false);
                    setShowRetreatReport(true);
                  }}
                  className="flex-1 py-2.5 px-4 border-2 border-[#111111] bg-[#D92B2B] hover:bg-[#111111] text-[#FAFAF7] font-mono-num text-xs font-black uppercase cursor-pointer"
                >
                  {tTac('tactical.retreatConfirm.confirm')}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SWISS AFTER-ACTION REPORT MODAL (Victory, Defeat, or Confirmed Tactical Retreat) */}
      {st && (st.winner || showRetreatReport) && (() => {
        const nextMissionDef = activeTacticalConfig.missionId
          ? getNextMissionInCampaign(activeTacticalConfig.missionId)
          : null;
        return (
          <div data-modal-open="true">
            <AfterActionModal
              state={st}
              lang={lang}
              forcedRetreat={!st.winner && showRetreatReport}
              nextMission={
                nextMissionDef
                  ? { id: nextMissionDef.id, code: nextMissionDef.code, title: nextMissionDef.title }
                  : null
              }
              onContinue={() => handleFinishBattle(!st.winner && showRetreatReport)}
              onReturnHub={
                activeTacticalConfig.mode === 'skirmish'
                  ? () => {
                      audioService.playClick();
                      returnToAnnihilationHub(activeTacticalConfig.missionId ? 'campaign' : 'skirmish');
                    }
                  : undefined
              }
              onNextMission={
                nextMissionDef
                  ? () => {
                      audioService.playOrder();
                      const mods = computeCampaignConsequenceMods(
                        nextMissionDef.campaignId,
                        nextMissionDef.order
                      );
                      const nextCfg = buildMissionBattleConfig(
                        nextMissionDef,
                        activeTacticalConfig.aiDifficulty ?? nextMissionDef.recommendedDifficulty,
                        mods
                      );
                      startAnnihilationMission(nextCfg);
                    }
                  : undefined
              }
              onRematch={
                activeTacticalConfig.mode === 'skirmish'
                  ? () => {
                      audioService.playOrder();
                      if (activeTacticalConfig.missionId) {
                        const missionDef = getMissionById(activeTacticalConfig.missionId);
                        if (missionDef) {
                          const mods = computeCampaignConsequenceMods(
                            missionDef.campaignId,
                            missionDef.order
                          );
                          startAnnihilationMission(
                            buildMissionBattleConfig(
                              missionDef,
                              activeTacticalConfig.aiDifficulty,
                              mods
                            )
                          );
                          return;
                        }
                      }
                      startSkirmishBattle(
                        activeTacticalConfig.playerFaction,
                        activeTacticalConfig.enemyFaction,
                        activeTacticalConfig.biome,
                        {
                          aiDifficulty: activeTacticalConfig.aiDifficulty,
                          mapPreset: activeTacticalConfig.mapPreset,
                          mapSize: activeTacticalConfig.mapSize,
                          slots: activeTacticalConfig.slots,
                          victoryMode:
                            activeTacticalConfig.victoryMode === 'annihilation'
                              ? 'annihilation'
                              : 'victory_tower',
                        }
                      );
                    }
                  : undefined
              }
            />
          </div>
        );
      })()}
    </div>
  );
};

function drawMinimap(
  canvas: HTMLCanvasElement | null,
  st: TacticalState,
  viewPoly: Point2D[] | null,
  colorblindPalette = false
): void {
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const playerBldColor = colorblindPalette ? '#0EA5E9' : '#60A5FA';
  const enemyColor = colorblindPalette ? '#F97316' : '#D92B2B';
  const playerUnitColor = colorblindPalette ? '#38BDF8' : '#FAFAF7';

  const w = canvas.width;
  const h = canvas.height;
  const sx = w / st.width;
  const sy = h / st.height;
  // Subsample stride so 512x512 minimap draws in <0.3ms instead of 262k fillRects
  const step = Math.max(1, Math.floor(st.width / Math.max(60, w)));
  const cellW = Math.max(1, Math.ceil(sx * step));
  const cellH = Math.max(1, Math.ceil(sy * step));

  ctx.fillStyle = '#111111';
  ctx.fillRect(0, 0, w, h);

  for (let y = 0; y < st.height; y += step) {
    for (let x = 0; x < st.width; x += step) {
      const f = st.fog[y * st.width + x];
      if (f === 0 && st.cipherRevealTimer <= 0) continue;
      const t = st.tiles[y * st.width + x];
      const lit = f === 2 || st.cipherRevealTimer > 0;
      ctx.fillStyle =
        t === 'water'
          ? lit
            ? '#1E4E75'
            : '#102B40'
          : t === 'river_ford'
            ? lit
              ? '#3E7B9C'
              : '#22475B'
            : t === 'bridge'
              ? '#C9A96E'
              : t === 'road'
                ? '#8A867C'
                : t === 'resource_node'
                  ? '#D97706'
                  : t === 'forest' || t === 'ruins' || t === 'sandbags' || t === 'trench'
                    ? lit
                      ? '#314D36'
                      : '#1E2C20'
                    : lit
                      ? '#4A5D4E'
                      : '#273129';
      ctx.fillRect(x * sx, y * sy, cellW, cellH);
    }
  }

  // Destructible bridges on minimap (gold = intact, amber = damaged, red = destroyed, teal = rebuilding)
  if (st.bridges && st.bridges.length > 0) {
    for (const br of st.bridges) {
      const c = getBridgeCenter(br);
      ctx.fillStyle =
        br.state === 'destroyed'
          ? '#D92B2B'
          : br.state === 'repairing'
            ? '#14B8A6'
            : br.state === 'damaged'
              ? '#F59E0B'
              : '#EAB308';
      ctx.fillRect(c.x * sx - 3, c.y * sy - 2, 6, 4);
    }
  }

  // Territory Resource Sectors (Fuel = teal, Munitions = amber, Manpower = cobalt; owner rim blue/red)
  for (const sec of st.resourceSectors) {
    const px = (sec.gx + 0.5) * sx;
    const py = (sec.gy + 0.5) * sy;
    const fill = sec.kind === 'fuel' ? '#14B8A6' : sec.kind === 'munitions' ? '#F59E0B' : '#3B82F6';
    ctx.fillStyle = fill;
    ctx.fillRect(px - 2.2, py - 2.2, 4.4, 4.4);
    if (sec.owner) {
      ctx.strokeStyle = sec.owner === 'player' ? '#E0F2FE' : enemyColor;
      ctx.lineWidth = 1.1;
      ctx.strokeRect(px - 3, py - 3, 6, 6);
    }
  }

  for (const vp of st.victoryPoints) {
    ctx.fillStyle = vp.owner === 'player' ? '#38BDF8' : vp.owner === 'enemy' ? enemyColor : '#F4F2EC';
    ctx.fillRect(vp.gx * sx - 2.5, vp.gy * sy - 2.5, 5, 5);
  }

  const hasMultiSlots = (st.slots?.length ?? 0) > 2;
  const resolveSlotColor = (slotId: number | undefined, team: 'player' | 'enemy', isBld: boolean) => {
    if (hasMultiSlots && slotId !== undefined && st.slots) {
      const slot = st.slots.find((s) => s.slotId === slotId);
      if (slot) return slot.color;
    }
    if (team === 'player') return isBld ? playerBldColor : playerUnitColor;
    return enemyColor;
  };

  for (const b of st.buildings) {
    if (b.team === 'enemy' && st.cipherRevealTimer <= 0 && st.fog[b.gy * st.width + b.gx] === 0) continue;
    ctx.fillStyle = resolveSlotColor(b.ownerSlotId, b.team, true);
    ctx.fillRect(b.gx * sx - 2, b.gy * sy - 2, 5, 5);
  }

  for (const u of st.units) {
    const gx = Math.max(0, Math.min(st.width - 1, Math.round(u.x)));
    const gy = Math.max(0, Math.min(st.height - 1, Math.round(u.y)));
    if (u.team === 'enemy' && st.cipherRevealTimer <= 0 && st.fog[gy * st.width + gx] < 2) continue;
    ctx.fillStyle = resolveSlotColor(u.ownerSlotId, u.team, false);
    ctx.fillRect(u.x * sx - 1.5, u.y * sy - 1.5, 3, 3);
  }

  // LOW-07: Accurate rotated isometric camera viewport parallelogram
  if (viewPoly && viewPoly.length === 4) {
    ctx.save();
    ctx.strokeStyle = '#FAFAF7';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(viewPoly[0].x * sx, viewPoly[0].y * sy);
    for (let i = 1; i < 4; i++) {
      ctx.lineTo(viewPoly[i].x * sx, viewPoly[i].y * sy);
    }
    ctx.closePath();
    ctx.stroke();
    ctx.restore();
  }
}
