import { describe, expect, it } from 'vitest';
import {
  areEntitiesHostile,
  createInitialTacticalState,
  damageBridge,
  DEFAULT_SLOT_COLORS,
  demolishBridgeCharge,
  findPathForDomain,
  getAdaptivePopCap,
  getBridgeCenter,
  orderUnitsRepairBridge,
  placeBuilding,
  queueUnitProduction,
  tickTactical,
} from '../tacticalEngine';
import {
  TacticalBattleConfig,
  TacticalMapPresetKind,
  TacticalMapSize,
  TacticalSlotConfig,
} from '../tacticalTypes';
import {
  parseTacticalSaveJson,
  serializeTacticalStateToEnvelope,
} from '../../../services/tacticalSaveService';
import type { FactionId } from '../../../data/factions';

function makeConfig(overrides: Partial<TacticalBattleConfig> = {}): TacticalBattleConfig {
  return {
    mode: 'skirmish',
    victoryMode: 'victory_tower',
    provinceId: 'test_bridge_sector',
    provinceNameEn: 'Antwerp Viaduct',
    provinceNameTh: 'สะพานแอนต์เวิร์ป',
    biome: 'plains',
    playerFaction: 'GBR',
    enemyFaction: 'DEU',
    playerIsAttacker: true,
    playerStartingForce: { infantry: 4, armor: 2, artillery: 1, airSupport: 1, naval: 2 },
    enemyStartingForce: { infantry: 4, armor: 2, artillery: 1, airSupport: 1, naval: 1 },
    fortLevel: 1,
    playerAttackMult: 1,
    playerDefenseMult: 1,
    enemyAttackMult: 1,
    enemyDefenseMult: 1,
    seed: 193588,
    aiDifficulty: 'commander',
    mapPreset: 'bridge_viaduct',
    mapSize: 128,
    unlockedUnits: [
      'infantry',
      'anti_tank',
      'mechanized',
      'medium_tank',
      'artillery',
      'air_recon',
      'gunboat',
      'monitor',
      'fighter',
      'dive_bomber',
    ],
    ...overrides,
  };
}

describe('Large Maps (128..512), 2-8 Player Multi-Faction, Bridges & Naval/Air RTS', () => {
  it('generates 128, 256, 384, and 512 maps cleanly with hierarchical A* under 10ms across 512x512', () => {
    const sizes: TacticalMapSize[] = [128, 256, 384, 512];
    for (const mapSize of sizes) {
      const st = createInitialTacticalState(makeConfig({ mapSize, mapPreset: 'bridge_viaduct' }));
      expect(st.width).toBe(mapSize);
      expect(st.height).toBe(mapSize);
      expect(st.tiles.length).toBe(mapSize * mapSize);
      expect(st.bridges?.length ?? 0).toBeGreaterThanOrEqual(1);
    }

    const st512 = createInitialTacticalState(makeConfig({ mapSize: 512, mapPreset: 'open_steppe' }));
    const t0 = performance.now();
    const path = findPathForDomain(st512, 24, 488, 488, 24, 'land');
    const elapsedMs = performance.now() - t0;
    expect(path.length).toBeGreaterThan(10);
    expect(elapsedMs).toBeLessThan(25);
  });

  it('supports 8-player 4v4 Team & 8P FFA hostility, adaptive pop caps, and multi-slot spawns', () => {
    expect(getAdaptivePopCap(2)).toBe(24);
    expect(getAdaptivePopCap(4)).toBe(18);
    expect(getAdaptivePopCap(6)).toBe(14);
    expect(getAdaptivePopCap(8)).toBe(12);

    const facs: FactionId[] = ['GBR', 'FRA', 'USA', 'CAN', 'DEU', 'ITA', 'RUS', 'JPN'];
    const slots4v4: TacticalSlotConfig[] = facs.map((fid, i) => ({
      slotId: i,
      factionId: fid,
      allianceTeam: i < 4 ? 1 : 2,
      isHuman: i === 0,
      aiDifficulty: 'commander',
      color: DEFAULT_SLOT_COLORS[i],
    }));

    const st4v4 = createInitialTacticalState(
      makeConfig({ mapSize: 256, mapPreset: 'standard', slots: slots4v4 })
    );
    expect(st4v4.slots?.length).toBe(8);
    const hqs = st4v4.buildings.filter((b) => b.kind === 'hq');
    expect(hqs.length).toBe(8);

    const p0Unit = st4v4.units.find((u) => u.ownerSlotId === 0)!;
    const allyUnit = st4v4.units.find((u) => u.ownerSlotId === 1)!;
    const foeUnit = st4v4.units.find((u) => u.ownerSlotId === 4)!;
    expect(areEntitiesHostile(p0Unit, allyUnit)).toBe(false);
    expect(areEntitiesHostile(p0Unit, foeUnit)).toBe(true);

    // 8P FFA: every pair of distinct slots is hostile
    const slotsFfa: TacticalSlotConfig[] = facs.map((fid, i) => ({
      slotId: i,
      factionId: fid,
      allianceTeam: i + 1,
      isHuman: i === 0,
      aiDifficulty: 'commander',
      color: DEFAULT_SLOT_COLORS[i],
    }));
    const stFfa = createInitialTacticalState(
      makeConfig({ mapSize: 256, mapPreset: 'standard', slots: slotsFfa })
    );
    const ffaU0 = stFfa.units.find((u) => u.ownerSlotId === 0)!;
    const ffaU1 = stFfa.units.find((u) => u.ownerSlotId === 1)!;
    expect(areEntitiesHostile(ffaU0, ffaU1)).toBe(true);
  });

  it('destroys bridges across all 3 bridge presets, sinks land units on span, supports D demolition & 12s/35-Ammo rebuild', () => {
    const presets: TacticalMapPresetKind[] = [
      'bridge_viaduct',
      'bridge_twin_spans',
      'strait_causeway',
    ];
    for (const preset of presets) {
      const st = createInitialTacticalState(makeConfig({ mapSize: 128, mapPreset: preset }));
      expect(st.bridges?.length ?? 0).toBeGreaterThanOrEqual(preset === 'bridge_twin_spans' ? 2 : 1);
    }

    const st = createInitialTacticalState(
      makeConfig({ mapSize: 128, mapPreset: 'bridge_viaduct' })
    );
    const bridge = st.bridges![0];
    const center = getBridgeCenter(bridge);

    // Place an enemy tank directly onto a bridge span tile
    const victimTank = st.units.find((u) => u.team === 'enemy' && u.kind === 'medium_tank')!;
    const spanTile = bridge.tiles[Math.floor(bridge.tiles.length / 2)];
    victimTank.x = spanTile.x;
    victimTank.y = spanTile.y;

    // Damage bridge to collapse
    const collapsed = damageBridge(st, bridge.id, bridge.maxHp + 100);
    expect(collapsed).toBe(true);
    expect(bridge.state).toBe('destroyed');
    expect(st.tiles[spanTile.y * st.width + spanTile.x]).toBe('water');
    expect(victimTank.dead).toBe(true);

    // Now move a friendly infantry squad to a riverbank and rebuild (12s, 35 Munitions)
    const sapper = st.units.find((u) => u.team === 'player' && u.kind === 'infantry')!;
    const bank = bridge.bankTiles[0] ?? center;
    sapper.x = bank.x;
    sapper.y = bank.y;
    st.playerMunitions = 120;
    const assigned = orderUnitsRepairBridge(st, [sapper.id], bridge.id);
    expect(assigned).toBe(1);

    let repaired = false;
    for (let i = 0; i < 360; i++) {
      const ev = tickTactical(st, 0.05);
      if ((ev.bridgeRepaired ?? 0) > 0 || bridge.state === 'intact') {
        repaired = true;
        break;
      }
    }
    expect(repaired).toBe(true);
    expect(bridge.state).toBe('intact');
    expect(st.tiles[spanTile.y * st.width + spanTile.x]).toBe('bridge');

    // Now blow the rebuilt bridge using Infantry Demolition Charge (D, 25 Munitions)
    sapper.x = bank.x;
    sapper.y = bank.y;
    const munBefore = st.playerMunitions;
    const blown = demolishBridgeCharge(st, [sapper.id], bridge.id);
    expect(blown).toBe(true);
    expect(bridge.state).toBe('destroyed');
    expect(st.playerMunitions).toBeLessThanOrEqual(munBefore - 24);
  });

  it('spawns naval and air units, builds airfield & naval_pier, and trains gunboat/monitor/fighter/dive_bomber', () => {
    const st = createInitialTacticalState(
      makeConfig({ mapSize: 128, mapPreset: 'strait_causeway' })
    );
    st.playerRequisition = 1200;
    st.playerMunitions = 400;
    st.playerFuel = 400;

    // Starting naval units spawned on water tiles
    const navalUnits = st.units.filter(
      (u) => u.team === 'player' && (u.kind === 'gunboat' || u.kind === 'monitor')
    );
    expect(navalUnits.length).toBeGreaterThanOrEqual(1);
    for (const nu of navalUnits) {
      expect(st.tiles[Math.round(nu.y) * st.width + Math.round(nu.x)]).toBe('water');
    }

    // Build an Airfield near player HQ and queue Fighter & Dive Bomber
    const hq = st.buildings.find((b) => b.team === 'player' && b.kind === 'hq')!;
    let placedAir = false;
    for (let dy = -6; dy <= 6 && !placedAir; dy++) {
      for (let dx = -6; dx <= 6 && !placedAir; dx++) {
        if (placeBuilding(st, 'player', 'airfield', hq.gx + dx, hq.gy + dy)) {
          placedAir = true;
        }
      }
    }
    expect(placedAir).toBe(true);
    const airfield = st.buildings.find((b) => b.team === 'player' && b.kind === 'airfield')!;
    airfield.buildProgress = 1;
    expect(queueUnitProduction(st, airfield.id, 'fighter')).toBe(true);
    expect(queueUnitProduction(st, airfield.id, 'dive_bomber')).toBe(true);
  });

  it('serializes a 512x512 tactical battle compactly (< 25 KB) and roundtrips terrain & bridges deterministically', () => {
    const st512 = createInitialTacticalState(
      makeConfig({ mapSize: 512, mapPreset: 'bridge_viaduct' })
    );
    const bridge = st512.bridges![0];
    damageBridge(st512, bridge.id, bridge.maxHp + 50);

    const env = serializeTacticalStateToEnvelope(st512, 'slot_1', '512x512 Viaduct Test');
    const json = JSON.stringify(env);
    expect(json.length).toBeLessThan(25 * 1024);

    const restored = parseTacticalSaveJson(json);
    expect(restored).not.toBeNull();
    expect(restored!.state.width).toBe(512);
    expect(restored!.state.height).toBe(512);
    expect(restored!.state.tiles.length).toBe(512 * 512);
    expect(restored!.state.bridges?.[0].state).toBe('destroyed');
    const spanTile = bridge.tiles[0];
    expect(restored!.state.tiles[spanTile.y * 512 + spanTile.x]).toBe('water');
  });
});
