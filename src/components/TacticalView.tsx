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
  getGeneralAbilityMunitionsCost,
  getRequiredTechForUnit,
  issueStopOrder,
  isUnitUnlocked,
  orderUnitsAttackTarget,
  orderUnitsHoldPosition,
  orderUnitsMove,
  orderUnitsRetreat,
  placeBuilding,
  queueUnitProduction,
  selectControlGroup,
  summarizeSurvivingForce,
  tickTactical,
  triggerPlayerAtomicStrike,
  triggerPlayerGeneralAbility,
} from '../engine/tactical/tacticalEngine';
import { IsometricBattleRenderer } from '../renderers/IsometricBattleRenderer';
import { audioService } from '../services/audioService';
import { AfterActionModal } from './AfterActionModal';
import {
  buildMissionBattleConfig,
  getMissionById,
  getNextMissionInCampaign,
} from '../data/annihilationCampaigns';
import { recordMissionVictory } from '../services/campaignProgressService';

const BUILDABLE_KINDS: BuildingKind[] = [
  'supply_depot',
  'barracks',
  'armor_foundry',
  'artillery_battery',
  'bunker',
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

  const [touchMode, setTouchModeState] = useState<TouchMode>('select');
  const [attackMoveArmed, setAttackMoveArmed] = useState(false);
  const [mobileTab, setMobileTab] = useState<MobileDockTab>('cmd');
  const [showRetreatConfirm, setConfirmRetreatOpen] = useState(false);
  const [showRetreatReport, setShowRetreatReport] = useState(false);
  const [, setTick] = useState(0);

  const tTac = (key: string) => TACTICAL_I18N[lang][key] ?? TACTICAL_I18N.en[key] ?? key;

  const setTouchMode = (m: TouchMode) => {
    setTouchModeState(m);
    rendererRef.current?.setTouchMode(m);
    audioService.playClick();
  };

  // Sync live Graphics Quality changes from SettingsDrawer into PixiJS renderer
  useEffect(() => {
    rendererRef.current?.setQuality(quality);
  }, [quality]);

  // MED-13: Auto-pause simulation & block battle hotkeys whenever Settings or Retreat modals are open
  const anyModalOpen = settingsOpen || showRetreatConfirm || showRetreatReport || Boolean(stateRef.current?.winner);
  useEffect(() => {
    const st = stateRef.current;
    rendererRef.current?.setHotkeysBlocked(anyModalOpen);
    if (!st || st.winner) return;

    if (settingsOpen || showRetreatConfirm) {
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
  }, [settingsOpen, showRetreatConfirm, showRetreatReport, anyModalOpen]);

  useEffect(() => {
    const el = mountRef.current;
    if (!el || !activeTacticalConfig) return;

    fanfarePlayedRef.current = false;
    pauseBeforeModalRef.current = null;
    setConfirmRetreatOpen(false);
    setShowRetreatReport(false);

    // Wire Audio 2.0 tactical music & biome ambient bed
    audioService.setMusicMode('tactical');
    audioService.setBiomeAmbience(activeTacticalConfig.biome);

    const initial = createInitialTacticalState(activeTacticalConfig);
    stateRef.current = initial;

    const renderer = new IsometricBattleRenderer({
      onSelectEntities: (unitIds, buildingId) => {
        const st = stateRef.current;
        if (!st) return;
        for (const u of st.units) u.selected = unitIds.includes(u.id);
        for (const b of st.buildings) b.selected = b.id === buildingId;
        if (unitIds.length > 0 || buildingId) audioService.playClick();
        setTick((t) => t + 1);
      },
      onRightClickGround: (gx, gy, attackMove) => {
        const st = stateRef.current;
        if (!st) return;
        setAttackMoveArmed(false);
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
        setAttackMoveArmed(false);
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

    renderer.init(el, initial, useGameStore.getState().quality).then(() => {
      renderer.render(initial, 0.016);
    });

    // Modern RTS Hybrid Hotkeys (CRIT-03):
    // WASD/Arrows pan camera (handled by renderer)
    // Q = Attack-Move, X = Stop, R = Retreat to HQ, G = Hold Position, H = Focus HQ
    // Ctrl+1..4 / 1..4 = Control Groups, Space = Pause, Esc = Cancel / Deselect
    const onKeyDown = (e: KeyboardEvent) => {
      const st = stateRef.current;
      if (!st || st.winner) return;
      const { settingsOpen: activeSettings } = useGameStore.getState();
      if (settingsOpen || activeSettings) return;
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;

      const key = e.key.toLowerCase();

      // Allow Esc to close confirmation modal
      if (key === 'escape') {
        setConfirmRetreatOpen((prev) => {
          if (prev) return false;
          if (st.buildPlacementKind || st.abilityTargeting || st.atomicTargeting) {
            st.buildPlacementKind = null;
            st.abilityTargeting = false;
            st.atomicTargeting = false;
          } else {
            for (const u of st.units) u.selected = false;
            for (const b of st.buildings) b.selected = false;
          }
          setAttackMoveArmed(false);
          renderer.setAttackMoveArmed(false);
          setTick((t) => t + 1);
          return false;
        });
        return;
      }

      // Block all other battle hotkeys while Retreat modal is open
      if (document.querySelector('[data-modal-open="true"]')) return;

      if (key >= '1' && key <= '4') {
        const grp = Number(key) as 1 | 2 | 3 | 4;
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
          setAttackMoveArmed((prev) => {
            const next = !prev;
            renderer.setAttackMoveArmed(next);
            return next;
          });
          audioService.playClick();
        }
      } else if (key === 'x' && !e.ctrlKey && !e.metaKey) {
        const selIds = st.units.filter((u) => u.selected && u.team === 'player').map((u) => u.id);
        if (selIds.length > 0) {
          issueStopOrder(st, selIds);
          audioService.playRadioAck();
        }
      } else if (key === 'r' && !e.ctrlKey && !e.metaKey) {
        const selIds = st.units.filter((u) => u.selected && u.team === 'player').map((u) => u.id);
        if (selIds.length > 0) {
          orderUnitsRetreat(st, selIds);
          audioService.playRetreatWhistle();
          setTick((t) => t + 1);
        }
      } else if (key === 'g' && !e.ctrlKey && !e.metaKey) {
        const selIds = st.units.filter((u) => u.selected && u.team === 'player').map((u) => u.id);
        if (selIds.length > 0) {
          orderUnitsHoldPosition(st, selIds);
          audioService.playRadioAck();
          setTick((t) => t + 1);
        }
      } else if (key === 'h' && !e.ctrlKey && !e.metaKey) {
        renderer.centerOnGrid(7, 31);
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
        if (ev.buildComplete) audioService.playBuildComplete();
        if (ev.unitReady) audioService.playUnitReady();
        if (ev.vetUp) audioService.playVeterancyUp();
        audioService.setCombatIntensity(ev.combatIntensity);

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
          drawMinimap(minimapRef.current, st, poly);
          drawMinimap(mobileMinimapRef.current, st, poly);
          setTick((t) => t + 1);
        }
      }
      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      cancelAnimationFrame(rafId);
      renderer.destroy();
      rendererRef.current = null;
      audioService.setBiomeAmbience(null);
      audioService.setMusicMode(useGameStore.getState().strategic ? 'strategic' : 'homepage');
    };
  }, [activeTacticalConfig]);

  if (!activeTacticalConfig) return null;
  const st = stateRef.current;
  const playerDef = FACTIONS[activeTacticalConfig.playerFaction];
  const enemyDef = FACTIONS[activeTacticalConfig.enemyFaction];
  const abilityMunitionsCost = getGeneralAbilityMunitionsCost(activeTacticalConfig.playerFaction);

  const selectedUnits = st ? st.units.filter((u) => u.selected && u.team === 'player') : [];
  const selectedBuilding = st ? st.buildings.find((b) => b.selected && b.team === 'player') ?? null : null;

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
      issueStopOrder(st, ids);
      audioService.playRadioAck();
    }
  };

  const handleHoldSelected = () => {
    if (!st) return;
    const ids = st.units.filter((u) => u.selected && u.team === 'player').map((u) => u.id);
    if (ids.length > 0) {
      orderUnitsHoldPosition(st, ids);
      audioService.playRadioAck();
      setTick((t) => t + 1);
    }
  };

  const handleRetreatSelected = () => {
    if (!st) return;
    const ids = st.units.filter((u) => u.selected && u.team === 'player').map((u) => u.id);
    if (ids.length > 0) {
      orderUnitsRetreat(st, ids);
      audioService.playRetreatWhistle();
      setTick((t) => t + 1);
    }
  };

  const handleControlGroupChip = (grp: 1 | 2 | 3 | 4) => {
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
    st.atomicTargeting = !st.atomicTargeting;
    audioService.playClick();
    setTick((t) => t + 1);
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
              onClick={() => {
                st.paused = !st.paused;
                audioService.playClick();
                setTick((t) => t + 1);
              }}
              className="px-2 md:px-2.5 border-r border-[#111111] hover:bg-[#111111] hover:text-white cursor-pointer"
              aria-label={st.paused ? 'Resume Battle' : 'Pause Battle'}
            >
              {st.paused ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
            </button>
          )}
          <button
            onClick={toggleLang}
            className="hidden sm:flex items-center px-2.5 border-r border-[#111111] text-[10px] font-bold uppercase hover:bg-[#111111] hover:text-white cursor-pointer"
          >
            {lang === 'en' ? 'TH' : 'EN'}
          </button>
          <button
            onClick={() => {
              audioService.playClick();
              setSettingsOpen(true);
            }}
            className="px-2 md:px-2.5 border-r border-[#111111] hover:bg-[#111111] hover:text-white cursor-pointer flex items-center"
            title="Settings & Hotkeys"
            aria-label="Open Settings"
          >
            <Settings className="w-4 h-4" />
          </button>
          <button
            onClick={() => setMuted(audioService.toggleMute())}
            className="hidden sm:flex items-center px-2.5 border-r border-[#111111] hover:bg-[#111111] hover:text-white cursor-pointer"
            aria-label={muted ? 'Unmute Audio' : 'Mute Audio'}
          >
            {muted ? <VolumeX className="w-4 h-4 text-[#D92B2B]" /> : <Volume2 className="w-4 h-4" />}
          </button>
          <button
            onClick={() => {
              audioService.playClick();
              setConfirmRetreatOpen(true);
            }}
            className="px-2 md:px-3 bg-[#D92B2B] hover:bg-[#111111] text-white font-mono-num text-[10px] font-bold uppercase flex items-center gap-1 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{tText(UI_STRINGS.battle.retreat, lang)}</span>
          </button>
        </div>
      </header>

      {/* MIDDLE: PIXIJS 2D ISOMETRIC BATTLEFIELD + FLOATING TOUCH & STANCE ACTION BAR */}
      <div className="relative flex-1 min-h-0 w-full overflow-hidden">
        <div ref={mountRef} className="absolute inset-0 touch-none" />

        {/* SWISS TOUCH-SCREEN & MODERN RTS HYBRID CONTROL STRIP */}
        <div className="absolute bottom-2 left-2 right-2 z-20 flex items-center justify-between gap-2 pointer-events-none">
          <div className="pointer-events-auto flex flex-wrap items-center gap-1.5">
            <div className="flex border-2 border-[#111111] divide-x divide-[#111111] bg-[#FAFAF7]">
              <button
                onClick={() => setTouchMode('select')}
                className={`px-2 py-1.5 font-mono-num text-[10px] font-bold uppercase flex items-center gap-1 cursor-pointer ${
                  touchMode === 'select' && !attackMoveArmed ? 'bg-[#111111] text-[#FAFAF7]' : 'hover:bg-[#E8E4DA]'
                }`}
              >
                <MousePointer2 className="w-3.5 h-3.5" />
                <span>{lang === 'th' ? 'เลือก' : 'SELECT'}</span>
              </button>
              <button
                onClick={() => {
                  if (selectedUnits.length > 0) {
                    setAttackMoveArmed((prev) => {
                      const next = !prev;
                      rendererRef.current?.setAttackMoveArmed(next);
                      return next;
                    });
                    audioService.playClick();
                  } else {
                    setTouchMode('order');
                  }
                }}
                title="Attack-Move (Q or Shift+RMB)"
                className={`px-2 py-1.5 font-mono-num text-[10px] font-bold uppercase flex items-center gap-1 cursor-pointer ${
                  touchMode === 'order' || attackMoveArmed ? 'bg-[#D92B2B] text-[#FAFAF7]' : 'hover:bg-[#E8E4DA]'
                }`}
              >
                <Crosshair className="w-3.5 h-3.5" />
                <span>{tTac('tactical.stance.attackMove')}</span>
              </button>
              <button
                onClick={() => setTouchMode('pan')}
                className={`px-2 py-1.5 font-mono-num text-[10px] font-bold uppercase flex items-center gap-1 cursor-pointer ${
                  touchMode === 'pan' ? 'bg-[#1B3B6F] text-[#FAFAF7]' : 'hover:bg-[#E8E4DA]'
                }`}
              >
                <Hand className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{lang === 'th' ? 'เลื่อน' : 'PAN'}</span>
              </button>
              <button
                onClick={handleSelectAllUnits}
                className="px-2 py-1.5 font-mono-num text-[10px] font-bold uppercase flex items-center gap-1 bg-[#F4F2EC] hover:bg-[#111111] hover:text-white cursor-pointer"
              >
                <Users className="w-3.5 h-3.5" />
                <span>ALL</span>
              </button>
              <button
                onClick={handleHoldSelected}
                disabled={selectedUnits.length === 0}
                className="hidden sm:flex px-2 py-1.5 font-mono-num text-[10px] font-bold uppercase items-center gap-1 bg-[#F4F2EC] hover:bg-[#1B3B6F] hover:text-white disabled:opacity-35 cursor-pointer"
                title="Hold Position (G)"
              >
                <Shield className="w-3 h-3" />
                <span>{tTac('tactical.stance.hold')}</span>
              </button>
              <button
                onClick={handleRetreatSelected}
                disabled={selectedUnits.length === 0}
                className="hidden sm:flex px-2 py-1.5 font-mono-num text-[10px] font-bold uppercase items-center gap-1 bg-[#F4F2EC] hover:bg-[#D92B2B] hover:text-white disabled:opacity-35 cursor-pointer"
                title="Retreat Selected Squads to HQ (R)"
              >
                <Undo2 className="w-3 h-3" />
                <span>{tTac('tactical.stance.retreat')}</span>
              </button>
              <button
                onClick={handleStopSelected}
                disabled={selectedUnits.length === 0}
                className="hidden md:flex px-2 py-1.5 font-mono-num text-[10px] font-bold uppercase items-center gap-1 bg-[#F4F2EC] hover:bg-[#111111] hover:text-white disabled:opacity-35 cursor-pointer"
                title="Stop Selected Units (X)"
              >
                <Square className="w-3 h-3" />
                <span>{tTac('tactical.stance.stop')}</span>
              </button>
            </div>

            {/* Control Group Chips [1]..[4] */}
            {st && (
              <div className="hidden lg:flex border-2 border-[#111111] divide-x divide-[#111111] bg-[#FAFAF7]">
                {([1, 2, 3, 4] as const).map((grp) => {
                  const count = st.units.filter((u) => u.team === 'player' && u.controlGroup === grp).length;
                  return (
                    <button
                      key={grp}
                      onClick={() => handleControlGroupChip(grp)}
                      title={`Control Group ${grp} (Ctrl+${grp} to assign, ${grp} to select)`}
                      className={`px-2 py-1.5 font-mono-num text-[10px] font-black cursor-pointer ${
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

          <div className="pointer-events-auto flex border-2 border-[#111111] divide-x divide-[#111111] bg-[#FAFAF7]">
            <button
              onClick={() => rendererRef.current?.zoomBy(1.2)}
              className="w-8 h-8 md:w-9 md:h-9 flex items-center justify-center hover:bg-[#111111] hover:text-white cursor-pointer"
              aria-label="Zoom In"
            >
              <Plus className="w-4 h-4" />
            </button>
            <button
              onClick={() => rendererRef.current?.zoomBy(0.84)}
              className="w-8 h-8 md:w-9 md:h-9 flex items-center justify-center hover:bg-[#111111] hover:text-white cursor-pointer"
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
                onClick={() => rendererRef.current?.centerOnGrid(7, 31)}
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
              <div className="grid grid-cols-3 gap-1">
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
                      title={`${tText(facBldLabel, lang)} — ${costStr}`}
                      onClick={() => {
                        st.abilityTargeting = false;
                        st.atomicTargeting = false;
                        st.buildPlacementKind = active ? null : kind;
                        audioService.playClick();
                        setTick((t) => t + 1);
                      }}
                      className={`px-1.5 py-1 border border-[#111111] text-left cursor-pointer disabled:opacity-30 transition-colors flex items-center gap-1.5 ${
                        active ? 'bg-[#D92B2B] text-white' : 'bg-[#FAFAF7] hover:bg-[#111111] hover:text-white'
                      }`}
                    >
                      <img
                        src={getBuildingSpriteUrl(st.config.playerFaction, kind)}
                        alt={tText(facBldLabel, lang)}
                        className="w-7 h-7 object-contain shrink-0 bg-[#F4F2EC] border border-[#111111]/20 p-0.5"
                      />
                      <div className="min-w-0">
                        <div className="text-[9px] font-bold uppercase truncate">{tText(facBldLabel, lang)}</div>
                        <div className="font-mono-num text-[9px] opacity-80 truncate">{costStr}</div>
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
              <div className="grid grid-cols-3 gap-1">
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
                      className={`p-1.5 border border-[#111111] text-left disabled:opacity-30 cursor-pointer flex items-center gap-1.5 ${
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
                    onClick={() => rendererRef.current?.centerOnGrid(7, 31)}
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

      {/* HIGH-10: EXPLICIT TACTICAL RETREAT CONFIRMATION MODAL */}
      {showRetreatConfirm && st && !st.winner && (
        <div
          data-modal-open="true"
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
                      const nextCfg = buildMissionBattleConfig(
                        nextMissionDef,
                        activeTacticalConfig.aiDifficulty ?? nextMissionDef.recommendedDifficulty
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
                          startAnnihilationMission(
                            buildMissionBattleConfig(missionDef, activeTacticalConfig.aiDifficulty)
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
  viewPoly: Point2D[] | null
): void {
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const w = canvas.width;
  const h = canvas.height;
  const sx = w / st.width;
  const sy = h / st.height;

  ctx.fillStyle = '#111111';
  ctx.fillRect(0, 0, w, h);

  for (let y = 0; y < st.height; y++) {
    for (let x = 0; x < st.width; x++) {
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
              ? '#A38B6D'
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
      ctx.fillRect(x * sx, y * sy, Math.ceil(sx), Math.ceil(sy));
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
      ctx.strokeStyle = sec.owner === 'player' ? '#E0F2FE' : '#EF4444';
      ctx.lineWidth = 1.1;
      ctx.strokeRect(px - 3, py - 3, 6, 6);
    }
  }

  for (const vp of st.victoryPoints) {
    ctx.fillStyle = vp.owner === 'player' ? '#38BDF8' : vp.owner === 'enemy' ? '#D92B2B' : '#F4F2EC';
    ctx.fillRect(vp.gx * sx - 2.5, vp.gy * sy - 2.5, 5, 5);
  }

  for (const b of st.buildings) {
    if (b.team === 'enemy' && st.cipherRevealTimer <= 0 && st.fog[b.gy * st.width + b.gx] === 0) continue;
    ctx.fillStyle = b.team === 'player' ? '#60A5FA' : '#D92B2B';
    ctx.fillRect(b.gx * sx - 2, b.gy * sy - 2, 5, 5);
  }

  for (const u of st.units) {
    const gx = Math.max(0, Math.min(st.width - 1, Math.round(u.x)));
    const gy = Math.max(0, Math.min(st.height - 1, Math.round(u.y)));
    if (u.team === 'enemy' && st.cipherRevealTimer <= 0 && st.fog[gy * st.width + gx] < 2) continue;
    ctx.fillStyle = u.team === 'player' ? '#FAFAF7' : '#D92B2B';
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
