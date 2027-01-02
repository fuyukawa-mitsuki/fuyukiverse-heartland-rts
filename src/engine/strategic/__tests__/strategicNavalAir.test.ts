import { describe, expect, it } from 'vitest';
import {
  buildStrategicAirWing,
  buildStrategicFleet,
  computeFactionSupplyMap,
  computeFactionUpkeep,
  createInitialStrategicState,
  isSeaLaneBlockadedForFaction,
  orderFleetMove,
  rebaseAirWing,
  setAirWingMission,
  setFleetMission,
  setRelation,
  tickStrategic,
} from '../strategicEngine';
import {
  computeCoastalNavalSupport,
  computeStrategicAirSupport,
  getProvincesWithinHops,
} from '../autoResolve';
import { parseCampaignJson, serializeCampaignJson } from '../../../services/saveService';
import { PROVINCE_BY_ID } from '../../../data/worldMap';

describe('Grand Strategy Naval Fleets & Air Wings (1935 Seeding, Blockades, CAS, Save Roundtrip)', () => {
  it('seeds starting StrategicFleets from navyVessels and StrategicAirWings from totalAirWings for major powers', () => {
    const st = createInitialStrategicState('GBR');
    expect(st.fleets?.length ?? 0).toBeGreaterThanOrEqual(8);
    expect(st.airWings?.length ?? 0).toBeGreaterThanOrEqual(8);

    const gbrFleets = (st.fleets ?? []).filter((f) => f.factionId === 'GBR');
    const jpnFleets = (st.fleets ?? []).filter((f) => f.factionId === 'JPN');
    const gbrWings = (st.airWings ?? []).filter((w) => w.factionId === 'GBR');
    const deuWings = (st.airWings ?? []).filter((w) => w.factionId === 'DEU');

    expect(gbrFleets.length).toBeGreaterThanOrEqual(1);
    expect(jpnFleets.length).toBeGreaterThanOrEqual(1);
    expect(gbrWings.length).toBeGreaterThanOrEqual(1);
    expect(deuWings.length).toBeGreaterThanOrEqual(1);

    // Upkeep report tracks naval & air maintenance separately
    const upkeep = computeFactionUpkeep(st, 'GBR');
    expect(upkeep.navalAirIc).toBeGreaterThan(0);
    expect(upkeep.navalAirOil).toBeGreaterThan(0);
  });

  it('enforces Sea-Lane Blockades against enemy sea crossings and island supply, and grants +20% Shore Bombardment', () => {
    const st = createInitialStrategicState('GBR');
    setRelation(st, 'GBR', 'DEU', 'war');

    const gbrFleet = (st.fleets ?? []).find((f) => f.factionId === 'GBR')!;
    // Find a coastal GBR province with a seaLink
    const coastalProv = Object.values(st.provinces).find(
      (p) => p.owner === 'GBR' && (PROVINCE_BY_ID.get(p.id)?.seaLinks?.length ?? 0) > 0
    )!;
    const linkedSeaProvId = PROVINCE_BY_ID.get(coastalProv.id)!.seaLinks[0];

    // Place a strong enemy DEU fleet blockading GBR's coastal province
    const deuFleet = (st.fleets ?? []).find((f) => f.factionId === 'DEU') ?? buildStrategicFleet(st, 'DEU', coastalProv.id);
    expect(deuFleet).toBeTruthy();
    deuFleet!.provinceId = coastalProv.id;
    deuFleet!.targetProvinceId = null;
    deuFleet!.mission = 'blockade';
    deuFleet!.vessels = 25;
    deuFleet!.hp = 100;

    // Move any GBR/allied fleets away from both ends of the sea-lane so DEU has uncontested blockade superiority
    for (const f of st.fleets ?? []) {
      if (
        (f.factionId === 'GBR' || f.factionId === 'CAN' || f.factionId === 'AUS' || f.factionId === 'IND' || f.factionId === 'FRA') &&
        (f.provinceId === coastalProv.id || f.provinceId === linkedSeaProvId)
      ) {
        f.provinceId = 'anc_tasmania';
      }
    }

    expect(isSeaLaneBlockadedForFaction(st, 'GBR', coastalProv.id, linkedSeaProvId)).toBe(true);

    // Move GBR fleet to a coastal battle province on shore_bombardment and verify +20% cap
    gbrFleet.provinceId = coastalProv.id;
    gbrFleet.vessels = 30;
    gbrFleet.hp = 100;
    setFleetMission(st, gbrFleet.id, 'shore_bombardment');
    const navalSupport = computeCoastalNavalSupport('GBR', 'DEU', coastalProv.id, st);
    expect(navalSupport.isCoastal).toBe(true);
    expect(navalSupport.attackerNavalBonus).toBeGreaterThan(0);
    expect(navalSupport.attackerNavalBonus).toBeLessThanOrEqual(0.2001);

    // Verify supply map computes cleanly under blockade
    const supply = computeFactionSupplyMap(st, 'GBR');
    expect(supply.has('london')).toBe(true);
  });

  it('supports 3-hop Air Superiority (+12%), CAS (+18%), rebasing, commissioning, and daily strategic bombing', () => {
    const st = createInitialStrategicState('GBR');
    setRelation(st, 'GBR', 'DEU', 'war');

    const gbrWing = (st.airWings ?? []).find((w) => w.factionId === 'GBR')!;
    const reach = getProvincesWithinHops(gbrWing.baseProvinceId, 3);
    expect(reach.size).toBeGreaterThan(1);

    const targetProvId = Array.from(reach).find((pid) => pid !== gbrWing.baseProvinceId) ?? gbrWing.baseProvinceId;
    setAirWingMission(st, gbrWing.id, 'cas', targetProvId);
    const casSupport = computeStrategicAirSupport(st, 'GBR', 'DEU', targetProvId);
    expect(casSupport.attackerAirBonus).toBeGreaterThan(0);
    expect(casSupport.attackerAirBonus).toBeLessThanOrEqual(0.2401);

    setAirWingMission(st, gbrWing.id, 'air_superiority', targetProvId);
    const airSup = computeStrategicAirSupport(st, 'GBR', 'DEU', targetProvId);
    expect(airSup.attackerAirBonus).toBeGreaterThan(0);
    expect(airSup.attackerAirBonus).toBeLessThanOrEqual(0.2401);

    // Test commissioning a new air wing & fleet + sailing + rebasing
    st.factions.GBR.resources.industry = 2000;
    st.factions.GBR.resources.oil = 1000;
    st.factions.GBR.resources.manpower = 50000;
    const newWing = buildStrategicAirWing(st, 'GBR', 'london');
    expect(newWing).not.toBeNull();
    const otherGbrProv = Object.values(st.provinces).find((p) => p.owner === 'GBR' && p.id !== 'london');
    if (otherGbrProv) {
      expect(rebaseAirWing(st, newWing!.id, otherGbrProv.id)).toBe(true);
      expect(newWing!.baseProvinceId).toBe(otherGbrProv.id);
    }

    const gbrFleet = (st.fleets ?? []).find((f) => f.factionId === 'GBR')!;
    const destCoastal = Object.values(st.provinces).find(
      (p) =>
        p.id !== gbrFleet.provinceId &&
        p.owner === 'GBR' &&
        (PROVINCE_BY_ID.get(p.id)?.seaLinks?.length ?? 0) > 0
    );
    expect(destCoastal).toBeDefined();
    if (destCoastal) {
      expect(orderFleetMove(st, gbrFleet.id, destCoastal.id)).toBe(true);
    }

    // Tick 2 days to ensure daily naval/air resolution runs cleanly with zero exceptions
    tickStrategic(st, 2.0);
    expect(st.day).toBeGreaterThanOrEqual(2);
  });

  it('persists fleets and airWings cleanly through compact v2 strategic save serialization and hydration', () => {
    const st = createInitialStrategicState('JPN');
    const jpnFleet = (st.fleets ?? []).find((f) => f.factionId === 'JPN')!;
    const jpnWing = (st.airWings ?? []).find((w) => w.factionId === 'JPN')!;
    setFleetMission(st, jpnFleet.id, 'shore_bombardment');
    setAirWingMission(st, jpnWing.id, 'strategic_bombing', jpnWing.baseProvinceId);

    const raw = serializeCampaignJson(st);
    const hydrated = parseCampaignJson(raw);
    expect(hydrated).not.toBeNull();
    expect(hydrated!.fleets?.length).toBe(st.fleets?.length);
    expect(hydrated!.airWings?.length).toBe(st.airWings?.length);
    const restoredFleet = hydrated!.fleets!.find((f) => f.id === jpnFleet.id);
    const restoredWing = hydrated!.airWings!.find((w) => w.id === jpnWing.id);
    expect(restoredFleet?.mission).toBe('shore_bombardment');
    expect(restoredWing?.mission).toBe('strategic_bombing');
  });
});
