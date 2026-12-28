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
} from 'lucide-react';
import { FACTIONS } from '../data/factions';
import { UI_STRINGS, tText } from '../data/i18n';
import { useGameStore } from '../store/gameStore';
import {
  BUILDING_BLUEPRINTS,
  BuildingKind,
  TacticalState,
  UNIT_BLUEPRINTS,
  UnitKind,
} from '../engine/tactical/tacticalTypes';
import {
  createInitialTacticalState,
  orderUnitsAttackTarget,
  orderUnitsMove,
  placeBuilding,
  queueUnitProduction,
  summarizeSurvivingForce,
  tickTactical,
  triggerPlayerGeneralAbility,
} from '../engine/tactical/tacticalEngine';
import { applyBattleOutcomeToStrategic } from '../engine/strategic/strategicEngine';
import { IsometricBattleRenderer } from '../renderers/IsometricBattleRenderer';
import { audioService } from '../services/audioService';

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
    strategic,
    lang,
    toggleLang,
    muted,
    setMuted,
    exitTacticalToStrategic,
  } = useGameStore();

  const mountRef = useRef<HTMLDivElement | null>(null);
  const minimapRef = useRef<HTMLCanvasElement | null>(null);
  const mobileMinimapRef = useRef<HTMLCanvasElement | null>(null);
  const rendererRef = useRef<IsometricBattleRenderer | null>(null);
  const stateRef = useRef<TacticalState | null>(null);
  const [touchMode, setTouchModeState] = useState<TouchMode>('select');
  const [mobileTab, setMobileTab] = useState<MobileDockTab>('cmd');
  const [, setTick] = useState(0);

  const setTouchMode = (m: TouchMode) => {
    setTouchModeState(m);
    rendererRef.current?.setTouchMode(m);
    audioService.playClick();
  };

  useEffect(() => {
    const el = mountRef.current;
    if (!el || !activeTacticalConfig) return;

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
      onRightClickGround: (gx, gy) => {
        const st = stateRef.current;
        if (!st) return;
        const selUnits = st.units.filter((u) => u.selected && u.team === 'player');
        if (selUnits.length > 0) {
          orderUnitsMove(
            st,
            selUnits.map((u) => u.id),
            gx,
            gy,
            true
          );
          audioService.playOrder();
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
        const selUnits = st.units.filter((u) => u.selected && u.team === 'player');
        if (selUnits.length > 0) {
          orderUnitsAttackTarget(
            st,
            selUnits.map((u) => u.id),
            entityId
          );
          audioService.playOrder();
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
          audioService.playExplosion();
          setTick((t) => t + 1);
        }
      },
    });
    rendererRef.current = renderer;

    renderer.init(el, initial).then(() => {
      renderer.render(initial);
    });

    let rafId = 0;
    let lastTime = performance.now();
    let hudAccum = 0;

    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      const st = stateRef.current;
      if (st) {
        const { firedSfx, explosionSfx } = tickTactical(st, dt);
        if (firedSfx) audioService.playGunshot();
        if (explosionSfx) audioService.playExplosion();
        renderer.render(st);

        hudAccum += dt;
        if (hudAccum >= 0.14) {
          hudAccum = 0;
          drawMinimap(minimapRef.current, st);
          drawMinimap(mobileMinimapRef.current, st);
          setTick((t) => t + 1);
        }
      }
      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(rafId);
      renderer.destroy();
      rendererRef.current = null;
    };
  }, [activeTacticalConfig]);

  if (!activeTacticalConfig) return null;
  const st = stateRef.current;
  const playerDef = FACTIONS[activeTacticalConfig.playerFaction];
  const enemyDef = FACTIONS[activeTacticalConfig.enemyFaction];

  const selectedUnits = st ? st.units.filter((u) => u.selected && u.team === 'player') : [];
  const selectedBuilding = st ? st.buildings.find((b) => b.selected && b.team === 'player') ?? null : null;

  const handleSelectAllUnits = () => {
    if (!st) return;
    for (const b of st.buildings) b.selected = false;
    for (const u of st.units) u.selected = u.team === 'player';
    setTouchMode('order');
    setTick((t) => t + 1);
  };

  const handleFinishBattle = (forcedRetreat = false) => {
    if (st && strategic && strategic.pendingBattle && activeTacticalConfig.mode === 'campaign') {
      const pb = strategic.pendingBattle;
      const playerWon = !forcedRetreat && st.winner === 'player';
      const winner: 'attacker' | 'defender' =
        (playerWon && activeTacticalConfig.playerIsAttacker) ||
        (!playerWon && !activeTacticalConfig.playerIsAttacker)
          ? 'attacker'
          : 'defender';

      const pForce = summarizeSurvivingForce(st, 'player');
      const eForce = summarizeSurvivingForce(st, 'enemy');

      applyBattleOutcomeToStrategic(
        strategic,
        pb.provinceId,
        pb.attackerArmyId,
        pb.defenderArmyId,
        winner,
        activeTacticalConfig.playerIsAttacker ? pForce : eForce,
        activeTacticalConfig.playerIsAttacker ? eForce : pForce
      );
    }
    audioService.playOrder();
    exitTacticalToStrategic();
  };

  const renderMinimapClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!st) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const gx = ((e.clientX - rect.left) / rect.width) * st.width;
    const gy = ((e.clientY - rect.top) / rect.height) * st.height;
    rendererRef.current?.centerOnGrid(gx, gy);
  };

  return (
    <div className="h-[100dvh] w-full flex flex-col overflow-hidden bg-[#090d14] text-[#111111] select-none">
      {/* TOP SWISS TACTICAL STATUS BAR */}
      <header className="shrink-0 z-20 h-11 bg-[#FAFAF7] border-b-2 border-[#111111] flex items-stretch justify-between">
        <div className="flex items-center gap-2.5 px-3 md:px-4 border-r-2 border-[#111111] bg-[#111111] text-[#FAFAF7]">
          <span className="w-2.5 h-2.5 bg-[#D92B2B] shrink-0" />
          <div>
            <div className="font-display text-[11px] md:text-xs font-black uppercase tracking-wider leading-none truncate max-w-[120px] sm:max-w-none">
              {lang === 'th' ? activeTacticalConfig.provinceNameTh : activeTacticalConfig.provinceNameEn}
            </div>
            <div className="font-mono-num text-[9px] text-[#CCCCCC] mt-0.5">
              {playerDef.id} VS {enemyDef.id}
            </div>
          </div>
        </div>

        {st && (
          <div className="flex items-center gap-2 md:gap-4 font-mono-num text-xs px-2 md:px-3">
            <div className="hidden sm:flex items-center gap-2">
              <span className="font-black text-[#1B3B6F]">{Math.ceil(st.playerTickets)}</span>
              <div className="w-16 md:w-24 h-2.5 border border-[#111111] bg-[#E8E4DA]">
                <div className="h-full bg-[#1B3B6F]" style={{ width: `${(st.playerTickets / 300) * 100}%` }} />
              </div>
              <span className="text-[10px] font-bold">VP</span>
              <div className="w-16 md:w-24 h-2.5 border border-[#111111] bg-[#E8E4DA]">
                <div className="h-full bg-[#D92B2B]" style={{ width: `${(st.enemyTickets / 300) * 100}%` }} />
              </div>
              <span className="font-black text-[#D92B2B]">{Math.ceil(st.enemyTickets)}</span>
            </div>

            <div className="px-2 py-0.5 border-2 border-[#111111] bg-[#F4F2EC] font-black text-[11px]">
              REQ: {Math.floor(st.playerRequisition)}
            </div>
          </div>
        )}

        <div className="flex items-stretch border-l-2 border-[#111111]">
          {st && (
            <button
              onClick={() => {
                st.paused = !st.paused;
                audioService.playClick();
                setTick((t) => t + 1);
              }}
              className="px-2.5 border-r border-[#111111] hover:bg-[#111111] hover:text-white cursor-pointer"
            >
              {st.paused ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
            </button>
          )}
          <button
            onClick={toggleLang}
            className="px-2.5 border-r border-[#111111] text-[10px] font-bold uppercase hover:bg-[#111111] hover:text-white cursor-pointer"
          >
            {lang === 'en' ? 'TH' : 'EN'}
          </button>
          <button
            onClick={() => setMuted(audioService.toggleMute())}
            className="hidden sm:flex items-center px-2.5 border-r border-[#111111] hover:bg-[#111111] hover:text-white cursor-pointer"
          >
            {muted ? <VolumeX className="w-4 h-4 text-[#D92B2B]" /> : <Volume2 className="w-4 h-4" />}
          </button>
          <button
            onClick={() => handleFinishBattle(true)}
            className="px-2.5 md:px-3 bg-[#D92B2B] hover:bg-[#111111] text-white font-mono-num text-[10px] font-bold uppercase flex items-center gap-1 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{tText(UI_STRINGS.battle.retreat, lang)}</span>
          </button>
        </div>
      </header>

      {/* MIDDLE: PIXIJS 2D ISOMETRIC BATTLEFIELD + FLOATING TOUCH ACTION BAR */}
      <div className="relative flex-1 min-h-0 w-full overflow-hidden">
        <div ref={mountRef} className="absolute inset-0 touch-none" />

        {/* SWISS TOUCH-SCREEN RTS CONTROL STRIP pinned cleanly inside battlefield */}
        <div className="absolute bottom-2.5 left-2.5 right-2.5 z-20 flex items-center justify-between pointer-events-none">
          <div className="pointer-events-auto flex border-2 border-[#111111] divide-x divide-[#111111] bg-[#FAFAF7]">
            <button
              onClick={() => setTouchMode('select')}
              className={`px-2.5 py-2 font-mono-num text-[10px] font-bold uppercase flex items-center gap-1 cursor-pointer ${
                touchMode === 'select' ? 'bg-[#111111] text-[#FAFAF7]' : 'hover:bg-[#E8E4DA]'
              }`}
            >
              <MousePointer2 className="w-3.5 h-3.5" />
              <span>{lang === 'th' ? 'เลือก' : 'SELECT'}</span>
            </button>
            <button
              onClick={() => setTouchMode('order')}
              className={`px-2.5 py-2 font-mono-num text-[10px] font-bold uppercase flex items-center gap-1 cursor-pointer ${
                touchMode === 'order' ? 'bg-[#D92B2B] text-[#FAFAF7]' : 'hover:bg-[#E8E4DA]'
              }`}
            >
              <Crosshair className="w-3.5 h-3.5" />
              <span>{lang === 'th' ? 'เดิน/ตี' : 'MOVE/ATK'}</span>
            </button>
            <button
              onClick={() => setTouchMode('pan')}
              className={`px-2.5 py-2 font-mono-num text-[10px] font-bold uppercase flex items-center gap-1 cursor-pointer ${
                touchMode === 'pan' ? 'bg-[#1B3B6F] text-[#FAFAF7]' : 'hover:bg-[#E8E4DA]'
              }`}
            >
              <Hand className="w-3.5 h-3.5" />
              <span>{lang === 'th' ? 'เลื่อน' : 'PAN'}</span>
            </button>
            <button
              onClick={handleSelectAllUnits}
              className="px-2.5 py-2 font-mono-num text-[10px] font-bold uppercase flex items-center gap-1 bg-[#F4F2EC] hover:bg-[#111111] hover:text-white cursor-pointer"
            >
              <Users className="w-3.5 h-3.5" />
              <span>ALL</span>
            </button>
          </div>

          <div className="pointer-events-auto flex border-2 border-[#111111] divide-x divide-[#111111] bg-[#FAFAF7]">
            <button
              onClick={() => rendererRef.current?.zoomBy(1.2)}
              className="w-9 h-9 flex items-center justify-center hover:bg-[#111111] hover:text-white cursor-pointer"
              aria-label="Zoom In"
            >
              <Plus className="w-4 h-4" />
            </button>
            <button
              onClick={() => rendererRef.current?.zoomBy(0.84)}
              className="w-9 h-9 flex items-center justify-center hover:bg-[#111111] hover:text-white cursor-pointer"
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
                FOCUS HQ
              </button>
            </div>
          </div>

          <div className="col-span-5 p-2.5 flex flex-col justify-between bg-[#FAFAF7] overflow-y-auto">
            {selectedBuilding ? (
              <>
                <div className="flex items-center justify-between border-b border-[#111111] pb-1">
                  <span className="font-display text-xs font-black uppercase">
                    {tText(BUILDING_BLUEPRINTS[selectedBuilding.kind].name, lang)}
                  </span>
                  <span className="font-mono-num text-[11px] font-bold">
                    HP {Math.ceil(selectedBuilding.hp)}/{selectedBuilding.maxHp}
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5 my-1">
                  {BUILDING_BLUEPRINTS[selectedBuilding.kind].trainableUnits.length === 0 ? (
                    <span className="font-mono-num text-xs text-[#525252]">SUPPORT / DEFENSIVE STRUCTURE</span>
                  ) : (
                    BUILDING_BLUEPRINTS[selectedBuilding.kind].trainableUnits.map((uk: UnitKind) => {
                      const ubp = UNIT_BLUEPRINTS[uk];
                      return (
                        <button
                          key={uk}
                          disabled={st.playerRequisition < ubp.cost}
                          onClick={() => {
                            if (queueUnitProduction(st, selectedBuilding.id, uk)) {
                              audioService.playOrder();
                              setTick((t) => t + 1);
                            }
                          }}
                          className="px-2.5 py-1.5 border border-[#111111] bg-[#F4F2EC] hover:bg-[#111111] hover:text-[#FAFAF7] disabled:opacity-30 text-left cursor-pointer"
                        >
                          <div className="text-[11px] font-bold uppercase">{tText(ubp.name, lang)}</div>
                          <div className="font-mono-num text-[10px] opacity-80">
                            {ubp.cost} REQ • {ubp.buildTime}S
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>
                <div className="font-mono-num text-[10px] text-[#525252] uppercase">
                  {selectedBuilding.queue.length > 0
                    ? `TRAINING: ${tText(UNIT_BLUEPRINTS[selectedBuilding.queue[0].unitKind].name, lang)} (${Math.ceil(selectedBuilding.queue[0].remainingSec)}S)`
                    : 'RMB OR MOVE/ATK MODE TO SET RALLY POINT'}
                </div>
              </>
            ) : selectedUnits.length > 0 ? (
              <div>
                <div className="font-mono-num text-xs font-black uppercase border-b border-[#111111] pb-1 mb-1.5">
                  {selectedUnits.length} UNIT(S) SELECTED
                </div>
                <div className="flex flex-wrap gap-1 max-h-22 overflow-y-auto">
                  {selectedUnits.slice(0, 12).map((u) => (
                    <div key={u.id} className="px-2 py-1 border border-[#111111] bg-[#F4F2EC] text-[10px]">
                      <div className="font-bold uppercase">{tText(UNIT_BLUEPRINTS[u.kind].name, lang)}</div>
                      <div className="font-mono-num text-[#1B3B6F]">
                        {Math.ceil(u.hp)}/{u.maxHp}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="h-full flex flex-col justify-center font-mono-num text-[11px] text-[#525252] space-y-1">
                <div className="font-bold text-[#111111] uppercase">
                  {tText(UI_STRINGS.battle.controlsHint, lang)}
                </div>
                <div>
                  {lang === 'th'
                    ? 'คลิกเลือกฐานทัพเพื่อฝึกหน่วยรบ หรือแตะ ALL + MOVE/ATK เพื่อสั่งการทันที'
                    : 'SELECT A BUILDING TO TRAIN UNITS OR TAP ALL + MOVE/ATK TO COMMAND.'}
                </div>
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
                  const active = st.buildPlacementKind === kind;
                  return (
                    <button
                      key={kind}
                      disabled={st.playerRequisition < bp.cost}
                      onClick={() => {
                        st.abilityTargeting = false;
                        st.buildPlacementKind = active ? null : kind;
                        audioService.playClick();
                        setTick((t) => t + 1);
                      }}
                      className={`px-1.5 py-1 border border-[#111111] text-left cursor-pointer disabled:opacity-30 transition-colors ${
                        active ? 'bg-[#D92B2B] text-white' : 'bg-[#FAFAF7] hover:bg-[#111111] hover:text-white'
                      }`}
                    >
                      <div className="text-[9px] font-bold uppercase truncate">{tText(bp.name, lang)}</div>
                      <div className="font-mono-num text-[9px] opacity-80">{bp.cost} REQ</div>
                    </button>
                  );
                })}
              </div>
            </div>

            <button
              disabled={st.playerAbilityCooldown > 0}
              onClick={() => {
                st.buildPlacementKind = null;
                if (
                  playerDef.specialAbility.type === 'blitz_charge' ||
                  playerDef.specialAbility.type === 'fortify_line'
                ) {
                  triggerPlayerGeneralAbility(st, 20, 20);
                  audioService.playOrder();
                } else {
                  st.abilityTargeting = !st.abilityTargeting;
                  audioService.playClick();
                }
                setTick((t) => t + 1);
              }}
              className={`mt-1.5 w-full py-1.5 px-2.5 border-2 border-[#111111] flex items-center justify-between font-mono-num text-[10px] font-bold uppercase cursor-pointer disabled:opacity-40 transition-colors ${
                st.abilityTargeting
                  ? 'bg-[#D92B2B] text-white'
                  : 'bg-[#111111] hover:bg-[#D92B2B] text-[#FAFAF7]'
              }`}
            >
              <span className="truncate">{tText(playerDef.specialAbility.name, lang)}</span>
              <span>
                {st.playerAbilityCooldown > 0
                  ? `${Math.ceil(st.playerAbilityCooldown)}S`
                  : st.abilityTargeting
                    ? 'TARGET'
                    : 'READY'}
              </span>
            </button>
          </div>
        </footer>
      )}

      {/* MOBILE TABBED SWISS COMMAND DOCK (< lg) */}
      {st && (
        <footer className="lg:hidden shrink-0 z-20 h-40 pb-[env(safe-area-inset-bottom)] bg-[#FAFAF7] border-t-2 border-[#111111] flex flex-col">
          <div className="grid grid-cols-3 border-b border-[#111111] divide-x divide-[#111111] font-mono-num text-[11px] font-bold uppercase">
            {(['cmd', 'build', 'map'] as MobileDockTab[]).map((tab) => (
              <button
                key={tab}
                onClick={() => {
                  audioService.playClick();
                  setMobileTab(tab);
                }}
                className={`py-2 cursor-pointer ${
                  mobileTab === tab ? 'bg-[#111111] text-[#FAFAF7]' : 'bg-[#F4F2EC]'
                }`}
              >
                {tab === 'cmd' ? '01 CMD' : tab === 'build' ? '02 BUILD' : '03 MAP'}
              </button>
            ))}
          </div>

          <div className="flex-1 p-2.5 overflow-y-auto bg-[#FAFAF7]">
            {mobileTab === 'cmd' && (
              <div className="space-y-2">
                {selectedBuilding && BUILDING_BLUEPRINTS[selectedBuilding.kind].trainableUnits.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {BUILDING_BLUEPRINTS[selectedBuilding.kind].trainableUnits.map((uk: UnitKind) => {
                      const ubp = UNIT_BLUEPRINTS[uk];
                      return (
                        <button
                          key={uk}
                          disabled={st.playerRequisition < ubp.cost}
                          onClick={() => {
                            if (queueUnitProduction(st, selectedBuilding.id, uk)) {
                              audioService.playOrder();
                              setTick((t) => t + 1);
                            }
                          }}
                          className="px-3 py-2 border border-[#111111] bg-[#F4F2EC] active:bg-[#111111] active:text-white disabled:opacity-30 text-left cursor-pointer"
                        >
                          <div className="text-[11px] font-bold uppercase">{tText(ubp.name, lang)}</div>
                          <div className="font-mono-num text-[10px]">{ubp.cost} REQ</div>
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <div className="font-mono-num text-[11px] text-[#525252]">
                    {selectedUnits.length > 0
                      ? `${selectedUnits.length} SQUADS READY — SWITCH TO MOVE/ATK & TAP TARGET`
                      : 'TAP A BUILDING TO TRAIN, OR TAP ALL TO COMMAND SQUADS.'}
                  </div>
                )}

                <button
                  disabled={st.playerAbilityCooldown > 0}
                  onClick={() => {
                    st.buildPlacementKind = null;
                    if (
                      playerDef.specialAbility.type === 'blitz_charge' ||
                      playerDef.specialAbility.type === 'fortify_line'
                    ) {
                      triggerPlayerGeneralAbility(st, 20, 20);
                      audioService.playOrder();
                    } else {
                      st.abilityTargeting = !st.abilityTargeting;
                      audioService.playClick();
                    }
                    setTick((t) => t + 1);
                  }}
                  className="w-full py-2.5 px-3 border-2 border-[#111111] bg-[#D92B2B] text-white font-mono-num text-[11px] font-bold uppercase flex items-center justify-between disabled:opacity-40 cursor-pointer"
                >
                  <span className="truncate">{tText(playerDef.specialAbility.name, lang)}</span>
                  <span>{st.playerAbilityCooldown > 0 ? `${Math.ceil(st.playerAbilityCooldown)}S` : 'READY'}</span>
                </button>
              </div>
            )}

            {mobileTab === 'build' && (
              <div className="grid grid-cols-3 gap-1.5">
                {BUILDABLE_KINDS.map((kind) => {
                  const bp = BUILDING_BLUEPRINTS[kind];
                  const active = st.buildPlacementKind === kind;
                  return (
                    <button
                      key={kind}
                      disabled={st.playerRequisition < bp.cost}
                      onClick={() => {
                        st.abilityTargeting = false;
                        st.buildPlacementKind = active ? null : kind;
                        setTouchMode('select');
                        setTick((t) => t + 1);
                      }}
                      className={`p-2 border border-[#111111] text-left disabled:opacity-30 cursor-pointer ${
                        active ? 'bg-[#D92B2B] text-white' : 'bg-[#F4F2EC]'
                      }`}
                    >
                      <div className="text-[10px] font-bold uppercase truncate">{tText(bp.name, lang)}</div>
                      <div className="font-mono-num text-[9px]">{bp.cost} REQ</div>
                    </button>
                  );
                })}
              </div>
            )}

            {mobileTab === 'map' && (
              <div className="flex items-center gap-3">
                <canvas
                  ref={mobileMinimapRef}
                  width={112}
                  height={112}
                  onClick={renderMinimapClick}
                  className="w-28 h-28 border-2 border-[#111111] bg-[#111111] cursor-crosshair shrink-0"
                />
                <div className="font-mono-num text-[11px] space-y-1">
                  <div className="font-black">VP: {Math.ceil(st.playerTickets)} / {Math.ceil(st.enemyTickets)}</div>
                  <div>UNITS: {st.units.filter((u) => u.team === 'player').length}</div>
                  <button
                    onClick={() => rendererRef.current?.centerOnGrid(7, 31)}
                    className="px-2.5 py-1.5 border border-[#111111] bg-[#F4F2EC] font-bold text-[10px] uppercase cursor-pointer"
                  >
                    FOCUS HQ
                  </button>
                </div>
              </div>
            )}
          </div>
        </footer>
      )}

      {/* VICTORY / DEFEAT SWISS MODAL */}
      {st && st.winner && (
        <div className="fixed inset-0 z-50 bg-[#111111]/80 flex items-center justify-center p-4">
          <div className="w-full max-w-md border-2 border-[#111111] bg-[#FAFAF7] p-8 text-center">
            <h2
              className={`font-display text-4xl font-black uppercase tracking-tight mb-2 ${
                st.winner === 'player' ? 'text-[#111111]' : 'text-[#D92B2B]'
              }`}
            >
              {st.winner === 'player'
                ? tText(UI_STRINGS.battle.victory, lang)
                : tText(UI_STRINGS.battle.defeat, lang)}
            </h2>
            <p className="text-sm text-[#444444] mb-6">
              {st.winner === 'player'
                ? lang === 'th'
                  ? 'กองทัพของคุณยึดครองสมรภูมิได้อย่างสมบูรณ์'
                  : 'Your forces have secured total control of the battlefield.'
                : lang === 'th'
                  ? 'กองบัญชาการสนามถูกทำลาย'
                  : 'Your field command has fallen.'}
            </p>
            <button
              onClick={() => handleFinishBattle(false)}
              className="w-full py-3.5 bg-[#D92B2B] hover:bg-[#111111] text-[#FAFAF7] font-mono-num text-xs font-bold uppercase tracking-widest cursor-pointer"
            >
              {activeTacticalConfig.mode === 'campaign'
                ? tText(UI_STRINGS.battle.returnToMap, lang)
                : tText(UI_STRINGS.battle.returnToTitle, lang)}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

function drawMinimap(canvas: HTMLCanvasElement | null, st: TacticalState): void {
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
      if (f === 0) continue;
      const t = st.tiles[y * st.width + x];
      ctx.fillStyle =
        t === 'road'
          ? '#8A867C'
          : t === 'resource_node'
            ? '#D92B2B'
            : f === 2
              ? '#4A5D4E'
              : '#273129';
      ctx.fillRect(x * sx, y * sy, Math.ceil(sx), Math.ceil(sy));
    }
  }

  for (const vp of st.victoryPoints) {
    ctx.fillStyle = vp.owner === 'player' ? '#1B3B6F' : vp.owner === 'enemy' ? '#D92B2B' : '#F4F2EC';
    ctx.fillRect(vp.gx * sx - 2, vp.gy * sy - 2, 5, 5);
  }

  for (const b of st.buildings) {
    if (b.team === 'enemy' && st.fog[b.gy * st.width + b.gx] === 0) continue;
    ctx.fillStyle = b.team === 'player' ? '#60A5FA' : '#D92B2B';
    ctx.fillRect(b.gx * sx - 2, b.gy * sy - 2, 5, 5);
  }

  for (const u of st.units) {
    const gx = Math.max(0, Math.min(st.width - 1, Math.round(u.x)));
    const gy = Math.max(0, Math.min(st.height - 1, Math.round(u.y)));
    if (u.team === 'enemy' && st.fog[gy * st.width + gx] < 2) continue;
    ctx.fillStyle = u.team === 'player' ? '#FAFAF7' : '#D92B2B';
    ctx.fillRect(u.x * sx - 1.5, u.y * sy - 1.5, 3, 3);
  }
}
