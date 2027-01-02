import { afterEach, describe, expect, it, vi } from 'vitest';
import { PROVINCE_BY_ID } from '../../../src/data/worldMap';
import { calculateAutoResolve } from '../../../src/engine/strategic/autoResolve';
import { runStrategicAI } from '../../../src/engine/strategic/strategicAI';
import {
  applyBattleOutcomeToStrategic,
  buildInProvince,
  createInitialStrategicState,
  getRelation,
  orderArmyMove,
  recruitDivision,
  resolveEventChoice,
  setRelation,
  startResearch,
  tickStrategic,
} from '../../../src/engine/strategic/strategicEngine';
import {
  listSaveSlots,
  parseCampaignJson,
  saveCampaignToSlot,
  serializeCampaignJson,
} from '../../../src/services/saveService';
import { stubBrowserGlobals } from '../helpers/testUtils';

describe('Tier 4.2 — Scenarios 2 & 3: 60-Day 1935 World War Live Sim & 30-Day Save/Export/Resume Lifecycle', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('Scenario 2: runs a 60-day 1935 World War live simulation with AI marches, battles, events & zero NaN/ghost/trespass bugs', () => {
    const state = createInitialStrategicState('GBR');
    // Escalate European theater alongside canonical RUS-MNG and PAL-HEJ wars
    setRelation(state, 'FRA', 'ITA', 'war');
    setRelation(state, 'GBR', 'ITA', 'war');

    const initialOwners = new Map<string, string>(
      Object.values(state.provinces).map((p) => [p.id, p.owner]),
    );
    let battlesResolved = 0;
    let eventsResolved = 0;
    let marchesObserved = 0;

    for (let day = 0; day < 60; day += 1) {
      runStrategicAI(state);
      tickStrategic(state, 1);

      if (state.armies.some((a) => a.targetProvinceId !== null)) {
        marchesObserved += 1;
      }

      // Resolve any triggered lore event deterministically
      if (state.activeEvent) {
        const choice = state.activeEvent.choices[0];
        if (choice) resolveEventChoice(state, choice);
        state.activeEvent = null;
        eventsResolved += 1;
      }

      // Auto-resolve any player pending battle so simulation runs continuously
      if (state.pendingBattle) {
        const pb = state.pendingBattle;
        const atk = state.armies.find((a) => a.id === pb.attackerArmyId);
        const def = pb.defenderArmyId ? state.armies.find((a) => a.id === pb.defenderArmyId) ?? null : null;
        if (atk) {
          const res = calculateAutoResolve(state, atk, def, pb.defenderFaction, pb.biome, pb.fortLevel, 1935 + day);
          applyBattleOutcomeToStrategic(
            state,
            pb.provinceId,
            pb.attackerArmyId,
            pb.defenderArmyId,
            res.winner,
            res.attackerRemaining,
            res.defenderRemaining,
          );
          battlesResolved += 1;
        }
        state.pendingBattle = null;
      }

      // Per-day invariants
      for (const a of state.armies) {
        const total = a.infantry + a.armor + a.artillery + a.airSupport;
        expect(total, `Day ${day}: ghost 0-strength army ${a.id} (${a.factionId})`).toBeGreaterThan(0);
        expect(PROVINCE_BY_ID.has(a.provinceId), `Day ${day}: invalid provinceId ${a.provinceId}`).toBe(true);
        expect(Number.isFinite(a.morale) && Number.isFinite(a.moveProgress)).toBe(true);

        const provOwner = state.provinces[a.provinceId]?.owner;
        if (provOwner && provOwner !== a.factionId) {
          const rel = getRelation(state, a.factionId, provOwner);
          expect(
            rel === 'ally' || rel === 'war',
            `Day ${day}: army ${a.id} (${a.factionId}) trespassing on neutral ${provOwner} province ${a.provinceId}`,
          ).toBe(true);
        }
      }
    }

    // Post-60-day global integrity checks
    expect(state.day).toBeGreaterThanOrEqual(60);
    for (const [fid, f] of Object.entries(state.factions)) {
      expect(Number.isFinite(f.resources.industry), `NaN industry for ${fid}`).toBe(true);
      expect(Number.isFinite(f.resources.manpower), `NaN manpower for ${fid}`).toBe(true);
      expect(Number.isFinite(f.resources.oil), `NaN oil for ${fid}`).toBe(true);
      expect(Number.isFinite(f.resources.politicalPower), `NaN PP for ${fid}`).toBe(true);
    }

    let provinceFlips = 0;
    for (const p of Object.values(state.provinces)) {
      if (initialOwners.get(p.id) !== p.owner) provinceFlips += 1;
    }

    // Living 1935 world assertions: AI must actually march, events trigger, and world progresses
    expect(marchesObserved, 'Expected Strategic AI armies to actively march during 60-day World War sim').toBeGreaterThanOrEqual(5);
    expect(eventsResolved, 'Expected at least 1 canonical 1935 lore event to fire within 60 days').toBeGreaterThanOrEqual(1);
    expect(
      battlesResolved + provinceFlips + state.newsLog.length,
      'Expected meaningful world activity (news/battles/captures) across 60 days',
    ).toBeGreaterThanOrEqual(3);
  });

  it('Scenario 3: plays 30 days as DEU, saves/exports compact JSON, re-imports, and resumes cleanly to Day 40', () => {
    stubBrowserGlobals();
    const state = createInitialStrategicState('DEU');

    // Start research, build a factory, recruit infantry, and march an army
    const targetTech = !state.factions.DEU.unlockedTechs.includes('hard_2') ? 'hard_2' : 'soft_1';
    state.factions.DEU.resources.politicalPower = 300;
    state.factions.DEU.resources.industry = 500;
    state.factions.DEU.resources.manpower = 400;
    expect(startResearch(state, 'DEU', targetTech)).toBe(true);

    const deuProv = Object.values(state.provinces).find((p) => p.owner === 'DEU' && p.factories < 8)!;
    const factoriesBefore = deuProv.factories;
    expect(buildInProvince(state, 'DEU', deuProv.id, 'factory')).toBe(true);
    expect(deuProv.factories).toBe(factoriesBefore + 1);

    expect(recruitDivision(state, 'DEU', deuProv.id, 'infantry')).toBe(true);

    const army = state.armies.find((a) => a.factionId === 'DEU')!;
    const neighbor = [...(PROVINCE_BY_ID.get(army.provinceId)?.neighbors ?? [])].find(
      (n) => state.provinces[n]?.owner === 'DEU',
    );
    if (neighbor) {
      expect(orderArmyMove(state, army.id, neighbor)).toBe(true);
    }

    // Advance 30 days
    for (let d = 0; d < 30; d += 1) {
      runStrategicAI(state);
      tickStrategic(state, 1);
      if (state.activeEvent) {
        if (state.activeEvent.choices[0]) resolveEventChoice(state, state.activeEvent.choices[0]);
        state.activeEvent = null;
      }
      state.pendingBattle = null;
    }

    expect(state.day).toBeGreaterThanOrEqual(30);
    // Research should have progressed significantly (or completed!) with DEU's Heisenberg/research bonuses
    const researchedOrAdvanced =
      state.factions.DEU.unlockedTechs.includes(targetTech) ||
      (state.factions.DEU.activeResearch?.progressDays ?? 0) > 30;
    expect(researchedOrAdvanced, 'DEU 30-day research must reflect researchSpeed multipliers (>30 progress days or completed)').toBe(
      true,
    );

    // Save to slot & Export compact JSON
    const savedSlot = saveCampaignToSlot('DEU Day 30 Checkpoint', state);
    expect(savedSlot).not.toBeNull();
    expect(listSaveSlots().length).toBeGreaterThanOrEqual(1);

    const exportedJson = serializeCampaignJson(state);
    expect(Buffer.byteLength(exportedJson, 'utf8'), 'Exported compact v3 JSON (10,986 provinces + 842 states) should stay < 500 KB').toBeLessThan(500 * 1024);

    // Import & Resume 10 more days (Day 30 -> Day 40)
    const restored = parseCampaignJson(exportedJson);
    expect(restored).not.toBeNull();
    expect(restored!.day).toBe(state.day);
    expect(restored!.playerFaction).toBe('DEU');
    expect(restored!.provinces[deuProv.id].factories).toBe(deuProv.factories);

    for (let d = 0; d < 10; d += 1) {
      runStrategicAI(restored!);
      tickStrategic(restored!, 1);
      restored!.activeEvent = null;
      restored!.pendingBattle = null;
    }

    expect(restored!.day).toBeGreaterThanOrEqual(40);
    expect(Number.isFinite(restored!.factions.DEU.resources.industry)).toBe(true);
  });
});
