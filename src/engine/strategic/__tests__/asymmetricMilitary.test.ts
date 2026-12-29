import { describe, it, expect } from 'vitest';
import { FACTIONS, ALL_FACTION_IDS } from '../../../data/factions';
import { WORLD_PROVINCES } from '../../../data/worldMap';
import {
  createInitialStrategicState,
  getFactionDailyIncome,
  tickStrategic,
} from '../strategicEngine';
import { computeCoastalNavalSupport } from '../autoResolve';
import { useGameStore } from '../../../store/gameStore';
import { createInitialTacticalState, tickTactical } from '../../tactical/tacticalEngine';

describe('Canonical 1935 Asymmetric Military Sizes (Military Equipment Sheet)', () => {
  it('loads exact Military Equipment sheet statistics for all 54 nations', () => {
    expect(ALL_FACTION_IDS).toHaveLength(54);

    // Great Powers
    expect(FACTIONS.RUS.military.armyDivisions).toBe(136);
    expect(FACTIONS.RUS.military.tanks).toBe(720);
    expect(FACTIONS.RUS.military.aircraft).toBe(1000);
    expect(FACTIONS.RUS.military.navyVessels).toBe(100);
    expect(FACTIONS.RUS.military.motorizedSupply).toBe(0.5);
    expect(FACTIONS.RUS.military.rank).toBe(1);

    expect(FACTIONS.CHI.military.armyDivisions).toBe(80);
    expect(FACTIONS.CHI.military.tanks).toBe(2080);
    expect(FACTIONS.CHI.military.totalArmorBattalions).toBe(52);
    expect(FACTIONS.CHI.military.maxReserves).toBe(67900000);

    expect(FACTIONS.GBR.military.armyDivisions).toBe(32);
    expect(FACTIONS.GBR.military.tanks).toBe(840);
    expect(FACTIONS.GBR.military.aircraft).toBe(1920);
    expect(FACTIONS.GBR.military.navyVessels).toBe(198);
    expect(FACTIONS.GBR.military.motorizedSupply).toBe(0.9);

    // Distinct asymmetric mid/minor powers
    expect(FACTIONS.SWE.military.tanks).toBe(480);
    expect(FACTIONS.SWE.military.totalArmorBattalions).toBe(12);
    expect(FACTIONS.THA.military.armyDivisions).toBe(15);
    expect(FACTIONS.THA.military.tanks).toBe(120);
    expect(FACTIONS.THA.military.aircraft).toBe(230);

    expect(FACTIONS.MNG.military.armyDivisions).toBe(3);
    expect(FACTIONS.MNG.military.tanks).toBe(0);
    expect(FACTIONS.MNG.military.aircraft).toBe(0);
    expect(FACTIONS.MNG.military.totalArmorBattalions).toBe(0);
    expect(FACTIONS.MNG.military.totalAirWings).toBe(0);

    expect(FACTIONS.NPL.military.armyDivisions).toBe(0);
    expect(FACTIONS.NPL.military.specializedForce).toBe(24000);
    expect(FACTIONS.NPL.military.totalInfantryDivs).toBe(2);

    expect(FACTIONS.PRY.military.armyDivisions).toBe(0);
    expect(FACTIONS.PRY.military.totalInfantryDivs).toBe(1); // 1-militia playable floor
    expect(FACTIONS.PRY.military.totalArmorBattalions).toBe(0);
    expect(FACTIONS.PRY.military.totalArtilleryRegiments).toBe(0);
    expect(FACTIONS.PRY.military.totalAirWings).toBe(0);
  });

  it('deploys higher-count frontier corps (1..12) whose exact unit totals match every nation’s canonical sheet strength', () => {
    const state = createInitialStrategicState('RUS');

    const sumNation = (fid: string) => {
      const corps = state.armies.filter((a) => a.factionId === fid);
      return {
        corpsCount: corps.length,
        infantry: corps.reduce((s, a) => s + a.infantry, 0),
        armor: corps.reduce((s, a) => s + a.armor, 0),
        artillery: corps.reduce((s, a) => s + a.artillery, 0),
        airSupport: corps.reduce((s, a) => s + a.airSupport, 0),
        corps,
      };
    };

    const rus = sumNation('RUS');
    const chi = sumNation('CHI');
    const gbr = sumNation('GBR');
    const tha = sumNation('THA');
    const mng = sumNation('MNG');
    const npl = sumNation('NPL');
    const pry = sumNation('PRY');

    // Russia deploys 12 frontier corps totaling 140 INF, 18 ARM, 41 ART, 20 AIR
    expect(rus.corpsCount).toBe(12);
    expect(rus.infantry).toBe(FACTIONS.RUS.military.totalInfantryDivs);
    expect(rus.armor).toBe(FACTIONS.RUS.military.totalArmorBattalions);
    expect(rus.artillery).toBe(FACTIONS.RUS.military.totalArtilleryRegiments);
    expect(rus.airSupport).toBe(FACTIONS.RUS.military.totalAirWings);

    // China deploys 11 frontier corps with massive 52 armor battalions (2,080 tanks)
    expect(chi.corpsCount).toBe(11);
    expect(chi.armor).toBe(52);
    expect(chi.infantry).toBe(FACTIONS.CHI.military.totalInfantryDivs);

    // Britain has superior air wings (38) and 21 armor battalions
    expect(gbr.corpsCount).toBeGreaterThanOrEqual(6);
    expect(gbr.airSupport).toBe(38);
    expect(gbr.armor).toBe(21);

    // Thailand deploys multi-corps matching 15+ divs
    expect(tha.corpsCount).toBeGreaterThanOrEqual(2);
    expect(tha.infantry).toBe(FACTIONS.THA.military.totalInfantryDivs);
    expect(tha.armor).toBe(3);

    // Mongolia has 1 corps with 0 armor and 0 air
    expect(mng.corpsCount).toBe(1);
    expect(mng.infantry).toBe(3);
    expect(mng.armor).toBe(0);
    expect(mng.airSupport).toBe(0);

    // Nepal starts with 2 Elite Specialized Gurkha divisions (veterancy 1), 0 tanks/air
    expect(npl.corpsCount).toBe(1);
    expect(npl.infantry).toBe(2);
    expect(npl.armor).toBe(0);
    expect(npl.corps[0].veterancy).toBe(1);

    // Paraguay has 1-militia floor (1 INF, 0 ARM, 0 ART, 0 AIR)
    expect(pry.corpsCount).toBe(1);
    expect(pry.infantry).toBe(1);
    expect(pry.armor).toBe(0);
    expect(pry.artillery).toBe(0);
    expect(pry.airSupport).toBe(0);

    // Verify RUS places at least one frontline corps directly bordering Mongolia (active 1935 war)
    const rusWarBorderCorps = rus.corps.filter((c) => {
      const tpl = WORLD_PROVINCES.find((p) => p.id === c.provinceId);
      return tpl?.neighbors.some((nb) => state.provinces[nb]?.owner === 'MNG');
    });
    expect(rusWarBorderCorps.length).toBeGreaterThanOrEqual(1);
  });

  it('scales manpower income by Reserves, march speed by Motorized Supply, and coastal combat by Navy Vessels', () => {
    const state = createInitialStrategicState('GBR');

    // Reserves: China (67.9M) & Russia (20.5M) daily manpower >> Bhutan (20k) & Paraguay (150k)
    const chiIncome = getFactionDailyIncome(state, 'CHI');
    const btnIncome = getFactionDailyIncome(state, 'BTN');
    expect(chiIncome.manpower).toBeGreaterThan(btnIncome.manpower * 5);

    // Motorized Supply: GBR (0.9) marches significantly faster than MNG (0.3) & BTN (0.0)
    const gbrArmy = state.armies.find((a) => a.factionId === 'GBR')!;
    const btnArmy = state.armies.find((a) => a.factionId === 'BTN')!;
    const gbrProv = WORLD_PROVINCES.find((p) => p.id === gbrArmy.provinceId)!;
    const btnProv = WORLD_PROVINCES.find((p) => p.id === btnArmy.provinceId)!;
    gbrArmy.targetProvinceId = gbrProv.neighbors[0];
    btnArmy.targetProvinceId = btnProv.neighbors[0];
    gbrArmy.moveProgress = 0;
    btnArmy.moveProgress = 0;
    tickStrategic(state, 0.5);
    expect(gbrArmy.moveProgress).toBeGreaterThan(btnArmy.moveProgress * 1.35);

    // Coastal Naval Support: applies on sea-linked provinces, zero on landlocked interior provinces
    const coastalProv = WORLD_PROVINCES.find((p) => p.seaLinks.length > 0)!;
    const inlandProv = WORLD_PROVINCES.find((p) => p.seaLinks.length === 0)!;
    const coastalNaval = computeCoastalNavalSupport('GBR', 'MNG', coastalProv.id);
    const inlandNaval = computeCoastalNavalSupport('GBR', 'MNG', inlandProv.id);

    expect(coastalNaval.isCoastal).toBe(true);
    expect(coastalNaval.attackerNavalBonus).toBeGreaterThanOrEqual(0.14);
    expect(coastalNaval.defenderNavalBonus).toBe(0);
    expect(inlandNaval.isCoastal).toBe(false);
    expect(inlandNaval.attackerNavalBonus).toBe(0);
  });

  it('scales Mode 01 Tactical Battles asymmetrically with proportional carryback while keeping Mode 02 Skirmish balanced 1:1', () => {
    // 1. Mode 02 Annihilation Skirmish MUST remain strictly balanced 1:1
    useGameStore.getState().startSkirmishBattle('RUS', 'MNG', 'steppe', { victoryMode: 'victory_tower' });
    const skCfg = useGameStore.getState().activeTacticalConfig!;
    expect(skCfg.playerStartingForce).toEqual({ infantry: 4, armor: 2, artillery: 1, airSupport: 1 });
    expect(skCfg.enemyStartingForce).toEqual({ infantry: 4, armor: 2, artillery: 1, airSupport: 1 });
    expect(skCfg.playerStartingReq).toBeUndefined();
    expect(skCfg.enemyStartingReq).toBeUndefined();

    // 2. Mode 01 Grand Strategy Battle scales asymmetrically (heavy RUS armored corps vs light MNG infantry corps)
    const strat = createInitialStrategicState('RUS');
    const rusCorps = strat.armies.find((a) => a.factionId === 'RUS')!;
    const mngCorps = strat.armies.find((a) => a.factionId === 'MNG')!;
    // Give RUS corps oversized strength (18 INF, 10 ARM, 5 ART, 4 AIR) to verify wave cap + excess REQ + proportional carryback
    rusCorps.infantry = 18;
    rusCorps.armor = 10;
    rusCorps.artillery = 5;
    rusCorps.airSupport = 4;

    strat.pendingBattle = {
      id: 'test_battle_1',
      provinceId: mngCorps.provinceId,
      attackerFaction: 'RUS',
      defenderFaction: 'MNG',
      attackerArmyId: rusCorps.id,
      defenderArmyId: mngCorps.id,
      defenderArmyIds: [mngCorps.id],
      biome: 'steppe',
      fortLevel: 0,
    };

    useGameStore.setState({ strategic: strat });
    useGameStore.getState().enterPendingIsometricBattle();
    const tacCfg = useGameStore.getState().activeTacticalConfig!;

    // Asymmetric waves & strict 0 armor/air for Mongolia
    expect(tacCfg.playerStartingForce).toEqual({ infantry: 14, armor: 8, artillery: 4, airSupport: 3 });
    expect(tacCfg.enemyStartingForce).toEqual({ infantry: 3, armor: 0, artillery: 1, airSupport: 0 });
    expect((tacCfg.playerStartingReq ?? 0)).toBeGreaterThan((tacCfg.enemyStartingReq ?? 0) + 250);
    expect((tacCfg.playerReqIncomeMult ?? 1)).toBeGreaterThan(tacCfg.enemyReqIncomeMult ?? 1);

    // Confirm tactical engine actually spawns 0 Mongolian armor/air & applies motorized REQ income
    const tacState = createInitialTacticalState(tacCfg);
    const mngArmorUnits = tacState.units.filter(
      (u) => u.team === 'enemy' && (u.kind === 'medium_tank' || u.kind === 'mechanized')
    );
    const mngAirUnits = tacState.units.filter((u) => u.team === 'enemy' && u.kind === 'air_recon');
    expect(mngArmorUnits).toHaveLength(0);
    expect(mngAirUnits).toHaveLength(0);
    expect(tacState.playerRequisition).toBe(tacCfg.playerStartingReq);
    expect(tacState.enemyRequisition).toBe(tacCfg.enemyStartingReq);
    tickTactical(tacState, 0.1);

    // 3. Proportional carryback: winning with 75% of deployed tactical wave preserves ~75% of parent 18-div RUS corps (NOT capped to 10!)
    useGameStore.getState().applyTacticalResult({
      playerWon: true,
      survivingPlayerForce: { infantry: 11, armor: 6, artillery: 3, airSupport: 3 },
      survivingEnemyForce: { infantry: 0, armor: 0, artillery: 0, airSupport: 0 },
    });
    const updatedRus = useGameStore.getState().strategic!.armies.find((a) => a.id === rusCorps.id)!;
    expect(updatedRus.infantry).toBe(14); // round(18 * 11 / 14) = 14
    expect(updatedRus.armor).toBe(8);     // round(10 * 6 / 8) = 8
    expect(updatedRus.airSupport).toBe(4); // round(4 * 3 / 3) = 4
  });
});
