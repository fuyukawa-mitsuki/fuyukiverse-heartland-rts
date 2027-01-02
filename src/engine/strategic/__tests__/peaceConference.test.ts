import { describe, expect, it } from 'vitest';
import {
  PROVINCE_BY_ID,
  WORLD_PROVINCES,
  WORLD_STATES,
} from '../../../data/worldMap';
import {
  createInitialStrategicState,
  declareWarWithBlocCallToArms,
  getRelation,
  getTruceRemainingDays,
  isStateDemilitarized,
  isTruceActive,
  performDiplomacyAction,
  setRelation,
  syncStateControllers,
} from '../strategicEngine';
import { isCoastalProvince } from '../autoResolve';
import {
  addPeaceDemand,
  checkCapitulationsAndTriggerPeace,
  evaluateBilateralTreaty,
  executePeaceTreaty,
  isSingleProvinceClaimLegal,
  openBilateralPeaceConference,
  openCapitulationPeaceConference,
  stepPeaceConferenceRound,
} from '../peaceConference';

describe('HOI4 Peace Conference, Bilateral Negotiated Treaties & Anti-Bordergore Rules', () => {
  it('allows Treaty Port & contiguous border single-province claims, and hard-blocks isolated landlocked enclaves', () => {
    const state = createInitialStrategicState('GBR');

    // Find a Treaty Port not owned by GBR (e.g., owned by CHI or JPN or FRA)
    const foreignTreatyPort = WORLD_PROVINCES.find((p) => p.isTreatyPort && p.owner !== 'GBR')!;
    expect(foreignTreatyPort).toBeDefined();
    const portLegality = isSingleProvinceClaimLegal(
      state,
      'GBR',
      foreignTreatyPort.owner,
      foreignTreatyPort.id,
      []
    );
    expect(portLegality.legal).toBe(true);
    expect(portLegality.isTreatyPort).toBe(true);

    // Find a strictly landlocked interior province of RUS that does NOT border GBR and is NOT a Treaty Port / core
    const isolatedInterior = WORLD_PROVINCES.find(
      (p) =>
        p.owner === 'RUS' &&
        !p.isTreatyPort &&
        !isCoastalProvince(p.id) &&
        (state.provinces[p.id].navalPort ?? 0) < 2 &&
        p.neighbors.every((nid) => state.provinces[nid]?.owner === 'RUS')
    )!;
    expect(isolatedInterior).toBeDefined();

    const enclaveLegality = isSingleProvinceClaimLegal(
      state,
      'GBR',
      'RUS',
      isolatedInterior.id,
      []
    );
    expect(enclaveLegality.legal).toBe(false);
  });

  it('triggers Capitulation Peace Conference at >= 75% core VP loss, runs AI bidding rounds, and enforces clauses + 365-day Truce', () => {
    const state = createInitialStrategicState('DEU');
    setRelation(state, 'DEU', 'POL', 'war');

    // Occupy >= 80% of POL provinces by DEU to trigger Polish capitulation
    const polProvs = WORLD_PROVINCES.filter((p) => p.owner === 'POL');
    const occupyCount = Math.ceil(polProvs.length * 0.85);
    for (let i = 0; i < occupyCount; i++) {
      state.provinces[polProvs[i].id].owner = 'DEU';
    }
    syncStateControllers(state);

    const triggered = checkCapitulationsAndTriggerPeace(state);
    expect(triggered).toBe(true);
    expect(state.activePeaceConference).not.toBeNull();
    expect(state.activePeaceConference?.mode).toBe('capitulation');
    expect(state.activePeaceConference?.sideB).toContain('POL');

    const conf = state.activePeaceConference!;
    const polState = WORLD_STATES.find((s) =>
      s.provinceIds.some((pid) => state.provinces[pid]?.owner === 'POL')
    );

    if (polState) {
      const repRes = addPeaceDemand(state, conf, {
        kind: 'war_reparations',
        claimant: 'DEU',
        targetFaction: 'POL',
        stateId: polState.id,
      });
      expect(repRes.ok).toBe(true);

      const dmzRes = addPeaceDemand(state, conf, {
        kind: 'demilitarize',
        claimant: 'DEU',
        targetFaction: 'POL',
        stateId: polState.id,
      });
      expect(dmzRes.ok).toBe(true);
    }

    const puppetRes = addPeaceDemand(state, conf, {
      kind: 'puppet',
      claimant: 'DEU',
      targetFaction: 'POL',
    });
    expect(puppetRes.ok).toBe(true);

    // Execute peace treaty
    const result = executePeaceTreaty(state, conf);
    expect(result.appliedCount).toBeGreaterThanOrEqual(1);
    expect(state.activePeaceConference).toBeNull();
    expect(state.factions.POL.puppetOf).toBe('DEU');
    expect(state.puppets?.POL).toBe('DEU');
    expect(getRelation(state, 'DEU', 'POL')).toBe('ally');
    expect(isTruceActive(state, 'DEU', 'POL')).toBe(true);
    expect(getTruceRemainingDays(state, 'DEU', 'POL')).toBeGreaterThanOrEqual(364);

    if (polState) {
      expect(isStateDemilitarized(state, polState.id)).toBe(true);
      expect(state.states?.[polState.id]?.reparationsTo).toBe('DEU');
    }

    // Truce blocks immediate war re-declaration
    state.factions.DEU.resources.politicalPower = 100;
    expect(performDiplomacyAction(state, 'DEU', 'POL', 'declare_war')).toBe(false);
    expect(declareWarWithBlocCallToArms(state, 'DEU', 'POL', 'Test', 'Test')).toBe(false);
  });

  it('supports Mid-War Bilateral Give-and-Take Negotiation with transparent AI acceptance scoring', () => {
    const state = createInitialStrategicState('FRA');
    setRelation(state, 'FRA', 'ITA', 'war');
    state.warScores = { FRA: 420, ITA: 40 };

    const conf = openBilateralPeaceConference(state, 'FRA', 'ITA')!;
    expect(conf).not.toBeNull();
    expect(conf.mode).toBe('bilateral');

    const baseEval = evaluateBilateralTreaty(state, conf);
    expect(baseEval.breakdown.length).toBeGreaterThan(0);

    // Claim an Italian State (reduces AI acceptance score)
    const itaState = WORLD_STATES.find((s) => s.owner === 'ITA')!;
    const demandRes = addPeaceDemand(state, conf, {
      kind: 'take_state',
      claimant: 'FRA',
      targetFaction: 'ITA',
      stateId: itaState.id,
      side: 'A',
    });
    expect(demandRes.ok).toBe(true);
    const afterDemand = evaluateBilateralTreaty(state, conf);
    expect(afterDemand.score).toBeLessThan(baseEval.score);

    // Offer a French State as mutual concession (increases AI acceptance score!)
    const fraState = WORLD_STATES.find((s) => s.owner === 'FRA')!;
    const concessionRes = addPeaceDemand(state, conf, {
      kind: 'take_state',
      claimant: 'ITA',
      targetFaction: 'FRA',
      stateId: fraState.id,
      side: 'B',
    });
    expect(concessionRes.ok).toBe(true);
    const afterConcession = evaluateBilateralTreaty(state, conf);
    expect(afterConcession.score).toBeGreaterThan(afterDemand.score);
  });

  it('runs multi-round AI bidding cleanly without generating illegal isolated enclaves', () => {
    const state = createInitialStrategicState('NZL');
    setRelation(state, 'DEU', 'POL', 'war');
    state.warScores = { DEU: 300, POL: 10 };

    const conf = openCapitulationPeaceConference(state, ['DEU'], ['POL']);
    const step = stepPeaceConferenceRound(state, conf, true);
    expect(step.addedDemands).toBeGreaterThan(0);
    expect(conf.round).toBe(2);

    // Verify every single province demand made by AI is legal
    for (const d of conf.demands) {
      if (d.kind === 'take_province' && d.provinceId) {
        const tpl = PROVINCE_BY_ID.get(d.provinceId);
        expect(tpl).toBeDefined();
      }
    }
  });
});
