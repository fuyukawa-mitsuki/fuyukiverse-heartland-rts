import { describe, expect, it } from 'vitest';
import { FACTIONS } from '../../../src/data/factions';
import { PROVINCE_BY_ID } from '../../../src/data/worldMap';
import {
  applyBattleOutcomeToStrategic,
  createInitialStrategicState,
  getFactionDailyIncome,
  getRelation,
  orderArmyMove,
  performDiplomacyAction,
  recruitDivision,
  resolveEventChoice,
  setRelation,
  startResearch,
  tickStrategic,
} from '../../../src/engine/strategic/strategicEngine';
import { readRepoFile } from '../helpers/testUtils';

describe('Tier 2.2 — Grand Strategy Boundary & Corner Cases', () => {
  it('handles Paraguay (PRY, 0 power index / 0 personnel) safely through campaign start and 10 days of simulation', () => {
    const state = createInitialStrategicState('PRY');
    const pryProvs = Object.values(state.provinces).filter((p) => p.owner === 'PRY');
    const pryArmies = state.armies.filter((a) => a.factionId === 'PRY');

    expect(pryProvs.length).toBeGreaterThanOrEqual(1);
    expect(PROVINCE_BY_ID.has(FACTIONS.PRY.capitalId)).toBe(true);
    expect(pryArmies.length).toBeGreaterThanOrEqual(1);
    expect(pryArmies[0].infantry).toBeGreaterThanOrEqual(1);

    const income = getFactionDailyIncome(state, 'PRY');
    expect(Number.isFinite(income.industry) && income.industry > 0).toBe(true);
    expect(Number.isFinite(income.manpower) && income.manpower > 0).toBe(true);

    for (let i = 0; i < 10; i += 1) tickStrategic(state, 1);
    expect(Number.isFinite(state.factions.PRY.resources.industry)).toBe(true);
  });

  it('removes 0-strength attacker army even when winner === "attacker" (no ghost army — HIGH-06)', () => {
    const state = createInitialStrategicState('GBR');
    const gbrArmy = state.armies.find((a) => a.factionId === 'GBR')!;
    const targetProv = Object.values(state.provinces).find((p) => p.owner !== 'GBR')!;

    applyBattleOutcomeToStrategic(
      state,
      targetProv.id,
      gbrArmy.id,
      null,
      'attacker',
      { infantry: 0, armor: 0, artillery: 0, airSupport: 0 },
      { infantry: 0, armor: 0, artillery: 0, airSupport: 0 },
    );

    const ghost = state.armies.find((a) => a.id === gbrArmy.id);
    expect(ghost, 'A 0-strength attacker army must be deleted instead of remaining as a ghost army (HIGH-06)').toBeUndefined();
  });

  it('cancels in-flight hostile marches on ceasefire and blocks neutral province trespass (HIGH-06)', () => {
    const state = createInitialStrategicState('FRA');
    // Find two adjacent FRA / ITA provinces
    const fraProv = Object.values(state.provinces).find(
      (p) =>
        p.owner === 'FRA' &&
        (PROVINCE_BY_ID.get(p.id)?.neighbors ?? []).some((nb) => state.provinces[nb]?.owner === 'ITA'),
    )!;
    const itaProvId = PROVINCE_BY_ID.get(fraProv.id)!.neighbors.find((nb) => state.provinces[nb]?.owner === 'ITA')!;

    setRelation(state, 'FRA', 'ITA', 'war');
    const army = state.armies.find((a) => a.factionId === 'FRA')!;
    army.provinceId = fraProv.id;
    army.targetProvinceId = null;

    expect(orderArmyMove(state, army.id, itaProvId)).toBe(true);
    tickStrategic(state, 1);

    // Sign peace mid-march!
    state.factions.FRA.resources.politicalPower = 200;
    expect(performDiplomacyAction(state, 'FRA', 'ITA', 'offer_peace')).toBe(true);
    expect(getRelation(state, 'FRA', 'ITA')).toBe('neutral');

    // Advance 10 days — army MUST NOT trespass into neutral ITA territory
    for (let i = 0; i < 10; i += 1) tickStrategic(state, 1);
    expect(
      army.provinceId,
      `Army trespassed into neutral ITA province ${itaProvId} after ceasefire! (HIGH-06)`,
    ).not.toBe(itaProvId);
  });

  it('engages allied garrisons and multiple stacked defenders instead of ignoring them on invasion (HIGH-06)', () => {
    const state = createInitialStrategicState('FRA');
    const fraProv = Object.values(state.provinces).find(
      (p) =>
        p.owner === 'FRA' &&
        (PROVINCE_BY_ID.get(p.id)?.neighbors ?? []).some((nb) => state.provinces[nb]?.owner === 'ITA'),
    )!;
    const itaProvId = PROVINCE_BY_ID.get(fraProv.id)!.neighbors.find((nb) => state.provinces[nb]?.owner === 'ITA')!;

    setRelation(state, 'FRA', 'ITA', 'war');
    setRelation(state, 'ITA', 'HUN', 'ally');
    setRelation(state, 'FRA', 'HUN', 'war');

    // Remove ITA armies from itaProvId and place a strong allied HUN garrison there
    state.armies = state.armies.filter((a) => a.provinceId !== itaProvId);
    const allyGarrisonId = 'army_allied_garrison_e2e';
    state.armies.push({
      id: allyGarrisonId,
      name: 'Hungarian Allied Corps',
      factionId: 'HUN',
      provinceId: itaProvId,
      targetProvinceId: null,
      moveProgress: 0,
      infantry: 6,
      armor: 2,
      artillery: 1,
      airSupport: 0,
      morale: 95,
    });

    const fraArmy = state.armies.find((a) => a.factionId === 'FRA')!;
    fraArmy.provinceId = fraProv.id;
    fraArmy.targetProvinceId = null;
    expect(orderArmyMove(state, fraArmy.id, itaProvId)).toBe(true);

    for (let i = 0; i < 10; i += 1) {
      tickStrategic(state, 1);
      if (state.pendingBattle) break;
    }

    expect(state.pendingBattle, 'Invading an allied-garrisoned hostile province must trigger a battle').not.toBeNull();
    expect(
      state.pendingBattle!.defenderArmyId,
      'Pending battle must recognize the allied HUN garrison as defenderArmyId instead of null (HIGH-06)',
    ).toBe(allyGarrisonId);
  });

  it('prevents lend_lease infinite PP/Oil spam via cooldown or limit (MED-09)', () => {
    const state = createInitialStrategicState('GBR');
    state.factions.GBR.resources.industry = 5000;
    state.factions.GBR.resources.politicalPower = 100;

    const first = performDiplomacyAction(state, 'GBR', 'FRA', 'lend_lease');
    expect(first, 'First lend_lease to ally FRA should succeed').toBe(true);

    const secondSameDay = performDiplomacyAction(state, 'GBR', 'FRA', 'lend_lease');
    expect(
      secondSameDay,
      'Second consecutive lend_lease to FRA on the same day must be rejected to prevent infinite PP/Oil exploit (MED-09)',
    ).toBe(false);
  });

  it('rejects war declaration against already-annexed 0-province nations (MED-09)', () => {
    const state = createInitialStrategicState('GBR');
    state.factions.GBR.resources.politicalPower = 500;
    // Annex PRY completely (0 provinces remaining)
    for (const p of Object.values(state.provinces)) {
      if (p.owner === 'PRY') p.owner = 'BRZ';
    }

    const declared = performDiplomacyAction(state, 'GBR', 'PRY', 'declare_war');
    expect(declared, 'Must not allow declaring war on an annexed 0-province nation (MED-09)').toBe(false);
  });

  it('blocks NON_ALIGNED nations from inviting others into NON_ALIGNED via invite_bloc (MED-09)', () => {
    const state = createInitialStrategicState('USA');
    expect(state.factions.USA.blocId).toBe('NON_ALIGNED');
    state.factions.USA.resources.politicalPower = 500;

    const invited = performDiplomacyAction(state, 'USA', 'MEX', 'invite_bloc');
    expect(invited, 'NON_ALIGNED faction must not be allowed to invite nations into NON_ALIGNED bloc (MED-09)').toBe(false);
  });

  it('formats TREATY_OF_ROME with all underscores replaced across TitleScreen, NationSelect & StrategicView (LOW-01)', () => {
    for (const rel of [
      'src/components/TitleScreen.tsx',
      'src/components/NationSelect.tsx',
      'src/components/StrategicView.tsx',
    ]) {
      const src = readRepoFile(rel);
      expect(
        src,
        `${rel} still uses single .replace('_', ' ') which formats TREATY_OF_ROME as "TREATY OF_ROME" (LOW-01)`,
      ).not.toMatch(/\.replace\(\s*['"]_['"]\s*,\s*['"] ['"]\s*\)/);
    }
  });

  it('clears activeResearch when resolveEventChoice grants the same tech and keeps recruitDivision output consistent (MED-14, LOW-08)', () => {
    const state = createInitialStrategicState('DEU');
    const techId = !state.factions.DEU.unlockedTechs.includes('soft_1') ? 'soft_1' : 'soft_2';
    state.factions.DEU.resources.politicalPower = 500;
    expect(startResearch(state, 'DEU', techId)).toBe(true);
    expect(state.factions.DEU.activeResearch?.techId).toBe(techId);

    resolveEventChoice(state, {
      id: 'e2e_crash_program',
      label: { en: 'Crash Program', th: 'โครงการเร่งด่วน' },
      effectText: { en: 'Grant tech', th: 'รับเทคโนโลยี' },
      effects: {
        grantTechId: techId,
      },
    });

    expect(state.factions.DEU.unlockedTechs).toContain(techId);
    expect(
      state.factions.DEU.activeResearch,
      'resolveEventChoice granting the currently researched tech must clear activeResearch (LOW-08)',
    ).toBeNull();

    // Verify recruitDivision consistency: recruiting infantry in an empty province vs existing idle army adds identical infantry delta
    const emptyProv = Object.values(state.provinces).find(
      (p) => p.owner === 'DEU' && !state.armies.some((a) => a.provinceId === p.id),
    )!;
    state.factions.DEU.resources.industry = 2000;
    state.factions.DEU.resources.manpower = 2000;
    state.factions.DEU.resources.oil = 2000;

    expect(recruitDivision(state, 'DEU', emptyProv.id, 'infantry')).toBe(true);
    const army = state.armies.find((a) => a.factionId === 'DEU' && a.provinceId === emptyProv.id)!;
    const firstInf = army.infantry;

    expect(recruitDivision(state, 'DEU', emptyProv.id, 'infantry')).toBe(true);
    const secondDelta = army.infantry - firstInf;
    expect(
      secondDelta,
      `recruitDivision infantry output should be consistent (empty province gave ${firstInf}, reinforcing gave +${secondDelta} — MED-14)`,
    ).toBe(firstInf);
  });
});
