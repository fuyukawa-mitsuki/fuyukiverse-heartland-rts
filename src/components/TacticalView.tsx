import React, { useEffect, useRef, useState } from 'react';
import {
  Flag,
  Hammer,
  Pause,
  Play,
  Sparkles,
  Swords,
  Volume2,
  VolumeX,
  Languages,
  LogOut,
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
  const rendererRef = useRef<IsometricBattleRenderer | null>(null);
  const stateRef = useRef<TacticalState | null>(null);
  const [, setTick] = useState(0);

  // Initialize Tactical Engine & PixiJS Isometric Renderer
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

    // 60Hz render + sim loop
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

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#090d14] select-none">
      {/* PixiJS 2D Isometric Canvas */}
      <div ref={mountRef} className="absolute inset-0" />

      {/* TOP TACTICAL BAR */}
      <div className="absolute top-0 left-0 right-0 z-20 h-13 px-4 bg-[#0b101c]/92 backdrop-blur-md border-b border-amber-500/35 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Swords className="w-4 h-4 text-amber-400" />
          <div>
            <div className="text-xs font-bold text-amber-100">
              {lang === 'th' ? activeTacticalConfig.provinceNameTh : activeTacticalConfig.provinceNameEn}
            </div>
            <div className="text-[10px] text-slate-400">
              {playerDef.flagEmoji} {tText(playerDef.shortName, lang)} vs {enemyDef.flagEmoji}{' '}
              {tText(enemyDef.shortName, lang)} • {tText(UI_STRINGS.biomes[activeTacticalConfig.biome], lang)}
            </div>
          </div>
        </div>

        {/* Ticket Bars & Requisition */}
        {st && (
          <div className="flex items-center gap-5 font-mono-num text-xs">
            <div className="flex items-center gap-2">
              <span className="text-sky-300 font-bold">{Math.ceil(st.playerTickets)}</span>
              <div className="w-24 h-2.5 rounded-full bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-sky-500 transition-all"
                  style={{ width: `${(st.playerTickets / 300) * 100}%` }}
                />
              </div>
              <Flag className="w-3.5 h-3.5 text-amber-400" />
              <div className="w-24 h-2.5 rounded-full bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-rose-500 transition-all"
                  style={{ width: `${(st.enemyTickets / 300) * 100}%` }}
                />
              </div>
              <span className="text-rose-300 font-bold">{Math.ceil(st.enemyTickets)}</span>
            </div>

            <div className="px-3 py-1 rounded bg-amber-950/60 border border-amber-500/40 text-amber-200 font-bold">
              {tText(UI_STRINGS.resources.requisition, lang)}: {Math.floor(st.playerRequisition)}
            </div>
          </div>
        )}

        {/* Controls */}
        <div className="flex items-center gap-2">
          {st && (
            <button
              onClick={() => {
                st.paused = !st.paused;
                audioService.playClick();
                setTick((t) => t + 1);
              }}
              className="p-1.5 rounded bg-slate-900 border border-slate-700 text-amber-200 hover:bg-slate-800 cursor-pointer"
            >
              {st.paused ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
            </button>
          )}
          <button
            onClick={toggleLang}
            className="p-1.5 rounded bg-slate-900 border border-slate-700 text-amber-200 hover:bg-slate-800 cursor-pointer"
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
            onClick={() => handleFinishBattle(true)}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded bg-rose-950/80 border border-rose-700/70 hover:bg-rose-900 text-rose-200 text-xs font-semibold cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>{tText(UI_STRINGS.battle.retreat, lang)}</span>
          </button>
        </div>
      </div>

      {/* CONTROLS HINT */}
      <div className="absolute top-15 left-1/2 -translate-x-1/2 z-10 px-3 py-1 rounded-full bg-slate-950/75 border border-slate-800 text-[10px] text-slate-300 pointer-events-none">
        {tText(UI_STRINGS.battle.controlsHint, lang)}
      </div>

      {/* BOTTOM COMMAND DOCK */}
      {st && (
        <div className="absolute bottom-0 left-0 right-0 z-20 h-44 px-4 py-2.5 bg-[#0b101c]/95 backdrop-blur-md border-t border-amber-500/35 grid grid-cols-12 gap-4 items-stretch">
          {/* Left: Live Minimap */}
          <div className="col-span-3 flex items-center gap-3">
            <canvas
              ref={minimapRef}
              width={140}
              height={140}
              onClick={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                const gx = ((e.clientX - rect.left) / rect.width) * st.width;
                const gy = ((e.clientY - rect.top) / rect.height) * st.height;
                rendererRef.current?.centerOnGrid(gx, gy);
              }}
              className="w-34 h-34 rounded-lg border border-amber-500/40 bg-slate-950 cursor-crosshair shrink-0"
            />
            <div className="text-[11px] space-y-1 text-slate-300">
              <div className="font-bold text-amber-200">
                {lang === 'th' ? 'กำลังพลฝ่ายเรา' : 'Your Forces'}
              </div>
              <div className="font-mono-num">
                {lang === 'th' ? 'หน่วยรบ' : 'Units'}: {st.units.filter((u) => u.team === 'player').length}
              </div>
              <div className="font-mono-num">
                {lang === 'th' ? 'ฐานทัพ' : 'Structures'}: {st.buildings.filter((b) => b.team === 'player').length}
              </div>
              <button
                onClick={() => rendererRef.current?.centerOnGrid(7, 31)}
                className="mt-1 px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-[10px] text-amber-300 font-semibold cursor-pointer"
              >
                {lang === 'th' ? 'กลับฐาน HQ' : 'Focus HQ'}
              </button>
            </div>
          </div>

          {/* Center: Selection & Unit Production */}
          <div className="col-span-5 border-x border-slate-800 px-4 flex flex-col justify-between">
            {selectedBuilding ? (
              <>
                <div className="flex items-center justify-between">
                  <div className="text-xs font-bold text-amber-200">
                    {tText(BUILDING_BLUEPRINTS[selectedBuilding.kind].name, lang)}
                  </div>
                  <div className="text-[11px] font-mono-num text-emerald-300">
                    HP {Math.ceil(selectedBuilding.hp)}/{selectedBuilding.maxHp}
                  </div>
                </div>
                <div className="flex flex-wrap gap-2 my-1">
                  {BUILDING_BLUEPRINTS[selectedBuilding.kind].trainableUnits.length === 0 ? (
                    <span className="text-xs text-slate-400">
                      {lang === 'th' ? 'สิ่งปลูกสร้างสนับสนุน / ป้องกัน' : 'Support / Defensive structure'}
                    </span>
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
                          className="px-3 py-2 rounded-lg border border-sky-500/40 bg-slate-900 hover:bg-sky-950/50 disabled:opacity-35 text-left cursor-pointer"
                        >
                          <div className="text-xs font-bold text-sky-100">{tText(ubp.name, lang)}</div>
                          <div className="text-[10px] font-mono-num text-amber-300">{ubp.cost} REQ • {ubp.buildTime}s</div>
                        </button>
                      );
                    })
                  )}
                </div>
                <div className="text-[10px] text-slate-400">
                  {selectedBuilding.queue.length > 0
                    ? `${lang === 'th' ? 'กำลังฝึก:' : 'Training:'} ${tText(
                        UNIT_BLUEPRINTS[selectedBuilding.queue[0].unitKind].name,
                        lang
                      )} (${Math.ceil(selectedBuilding.queue[0].remainingSec)}s) • Queue: ${selectedBuilding.queue.length}`
                    : lang === 'th'
                      ? 'คลิกขวาบนแผนที่เพื่อกำหนดจุดรวมพล (Rally Point)'
                      : 'Right-click terrain to set Rally Point'}
                </div>
              </>
            ) : selectedUnits.length > 0 ? (
              <div>
                <div className="text-xs font-bold text-amber-200 mb-2">
                  {lang === 'th'
                    ? `เลือกหน่วยรบ ${selectedUnits.length} หน่วย`
                    : `${selectedUnits.length} Unit(s) Selected`}
                </div>
                <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
                  {selectedUnits.slice(0, 12).map((u) => (
                    <div
                      key={u.id}
                      className="px-2 py-1 rounded bg-slate-900 border border-slate-700 text-[10px]"
                    >
                      <div className="font-semibold text-white">{tText(UNIT_BLUEPRINTS[u.kind].name, lang)}</div>
                      <div className="font-mono-num text-emerald-300">
                        {Math.ceil(u.hp)}/{u.maxHp}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="h-full flex flex-col items-center justify-center text-center text-xs text-slate-400">
                <div>
                  {lang === 'th'
                    ? 'คลิกเลือกฐานทัพเพื่อฝึกกำลังพล หรือลากคลุมหน่วยรบเพื่อสั่งการ'
                    : 'Click a friendly building (HQ / Barracks) to train units, or drag-select units to command.'}
                </div>
              </div>
            )}
          </div>

          {/* Right: Base Construction & General Ability */}
          <div className="col-span-4 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-[11px] font-bold uppercase text-amber-300 flex items-center gap-1">
                  <Hammer className="w-3.5 h-3.5" /> {tText(UI_STRINGS.battle.buildMenu, lang)}
                </span>
                {st.buildPlacementKind && (
                  <button
                    onClick={() => {
                      st.buildPlacementKind = null;
                      setTick((t) => t + 1);
                    }}
                    className="text-[10px] text-rose-300 underline cursor-pointer"
                  >
                    Cancel
                  </button>
                )}
              </div>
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
                        audioService.playClick();
                        setTick((t) => t + 1);
                      }}
                      className={`p-1.5 rounded border text-left transition cursor-pointer disabled:opacity-35 ${
                        active
                          ? 'border-emerald-400 bg-emerald-950/60'
                          : 'border-slate-700 bg-slate-900 hover:border-amber-400'
                      }`}
                    >
                      <div className="text-[10px] font-bold text-slate-100 truncate">
                        {tText(bp.name, lang)}
                      </div>
                      <div className="text-[9px] font-mono-num text-amber-300">{bp.cost} REQ</div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* General Special Ability */}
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
              className={`mt-2 w-full py-2 px-3 rounded-lg border flex items-center justify-between text-xs font-bold transition cursor-pointer disabled:opacity-45 ${
                st.abilityTargeting
                  ? 'border-orange-400 bg-orange-600 text-slate-950'
                  : 'border-amber-500/50 bg-amber-950/50 hover:bg-amber-900/60 text-amber-200'
              }`}
            >
              <span className="flex items-center gap-1.5">
                <Sparkles className="w-4 h-4" />
                {tText(playerDef.specialAbility.name, lang)}
              </span>
              <span className="font-mono-num text-[11px]">
                {st.playerAbilityCooldown > 0
                  ? `${Math.ceil(st.playerAbilityCooldown)}s`
                  : st.abilityTargeting
                    ? 'CLICK TARGET'
                    : 'READY'}
              </span>
            </button>
          </div>
        </div>
      )}

      {/* VICTORY / DEFEAT OVERLAY */}
      {st && st.winner && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl border-2 border-amber-500/50 bg-[#101624] p-7 text-center shadow-2xl">
            <h2
              className={`font-display text-3xl font-extrabold tracking-wider mb-2 ${
                st.winner === 'player' ? 'text-amber-300' : 'text-rose-400'
              }`}
            >
              {st.winner === 'player'
                ? tText(UI_STRINGS.battle.victory, lang)
                : tText(UI_STRINGS.battle.defeat, lang)}
            </h2>
            <p className="text-sm text-slate-300 mb-6">
              {st.winner === 'player'
                ? lang === 'th'
                  ? 'กองทัพของคุณยึดครองสมรภูมิได้อย่างสมบูรณ์!'
                  : 'Your forces have secured total control of the battlefield!'
                : lang === 'th'
                  ? 'กองบัญชาการสนามถูกทำลาย กองทัพจำเป็นต้องถอนกำลัง'
                  : 'Your field command has fallen and your forces must withdraw.'}
            </p>
            <button
              onClick={() => handleFinishBattle(false)}
              className="w-full py-3.5 rounded-xl bg-gradient-to-r from-amber-600 to-amber-500 hover:from-amber-500 hover:to-amber-400 text-slate-950 font-bold text-sm cursor-pointer"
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

  ctx.fillStyle = '#09101a';
  ctx.fillRect(0, 0, w, h);

  // Fogged terrain preview
  for (let y = 0; y < st.height; y++) {
    for (let x = 0; x < st.width; x++) {
      const f = st.fog[y * st.width + x];
      if (f === 0) continue;
      const t = st.tiles[y * st.width + x];
      ctx.fillStyle =
        t === 'road'
          ? '#6b635b'
          : t === 'resource_node'
            ? '#f59e0b'
            : f === 2
              ? '#243a2e'
              : '#16222c';
      ctx.fillRect(x * sx, y * sy, Math.ceil(sx), Math.ceil(sy));
    }
  }

  // Victory points
  for (const vp of st.victoryPoints) {
    ctx.fillStyle = vp.owner === 'player' ? '#38bdf8' : vp.owner === 'enemy' ? '#ef4444' : '#fbbf24';
    ctx.fillRect(vp.gx * sx - 2, vp.gy * sy - 2, 5, 5);
  }

  // Buildings
  for (const b of st.buildings) {
    if (b.team === 'enemy' && st.fog[b.gy * st.width + b.gx] === 0) continue;
    ctx.fillStyle = b.team === 'player' ? '#60a5fa' : '#f87171';
    ctx.fillRect(b.gx * sx - 2, b.gy * sy - 2, 5, 5);
  }

  // Units
  for (const u of st.units) {
    const gx = Math.max(0, Math.min(st.width - 1, Math.round(u.x)));
    const gy = Math.max(0, Math.min(st.height - 1, Math.round(u.y)));
    if (u.team === 'enemy' && st.fog[gy * st.width + gx] < 2) continue;
    ctx.fillStyle = u.team === 'player' ? '#22c55e' : '#ef4444';
    ctx.fillRect(u.x * sx - 1.5, u.y * sy - 1.5, 3, 3);
  }
}
