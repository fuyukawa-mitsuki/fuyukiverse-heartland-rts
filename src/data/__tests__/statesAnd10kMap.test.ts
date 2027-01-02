import { describe, expect, it } from 'vitest';
import { ALL_FACTION_IDS } from '../factions';
import {
  PROVINCE_BY_ID,
  STATE_BY_ID,
  WORLD_PROVINCES,
  WORLD_STATES,
} from '../worldMap';
import {
  PROVINCE_COUNT,
  STATE_COUNT,
  FACTION_PROVINCE_COUNTS,
  FACTION_STATE_COUNTS,
} from '../worldStats';
import {
  STATE_BORDERS_SVG_PATH,
  getStateOutlinePath,
  getViewportProvinceHairlinesPath,
} from '../geoProjection';

describe('10,000+ Administrative Provinces & Named States World Architecture', () => {
  it('contains at least 10,000 provinces grouped into 600+ administrative States', () => {
    expect(WORLD_PROVINCES.length).toBeGreaterThanOrEqual(10000);
    expect(PROVINCE_COUNT).toBe(WORLD_PROVINCES.length);
    expect(WORLD_STATES.length).toBeGreaterThanOrEqual(600);
    expect(STATE_COUNT).toBe(WORLD_STATES.length);
  });

  it('links every province to a valid parent State and covers all 54 playable nations', () => {
    const provsInStates = new Set<string>();
    for (const st of WORLD_STATES) {
      expect(st.provinceIds.length).toBeGreaterThan(0);
      for (const pid of st.provinceIds) {
        const p = PROVINCE_BY_ID.get(pid);
        expect(p).toBeDefined();
        expect(p!.stateId).toBe(st.id);
        provsInStates.add(pid);
      }
    }
    expect(provsInStates.size).toBe(WORLD_PROVINCES.length);

    for (const fid of ALL_FACTION_IDS) {
      expect(FACTION_PROVINCE_COUNTS[fid] ?? 0).toBeGreaterThan(0);
      expect(FACTION_STATE_COUNTS[fid] ?? 0).toBeGreaterThan(0);
    }
  });

  it('bakes bold State border vector paths, State outlines, Treaty Ports, and zoomed viewport province hairlines', () => {
    expect(STATE_BORDERS_SVG_PATH.length).toBeGreaterThan(1000);

    const treatyPorts = WORLD_PROVINCES.filter((p) => p.isTreatyPort);
    expect(treatyPorts.length).toBeGreaterThanOrEqual(20);

    const sampleState = STATE_BY_ID.get(WORLD_PROVINCES[0].stateId);
    expect(sampleState).toBeDefined();
    const outline = getStateOutlinePath(sampleState!.id);
    expect(outline.length).toBeGreaterThan(10);

    const hairlines = getViewportProvinceHairlinesPath(900, 150, 300, 200);
    expect(hairlines.length).toBeGreaterThan(20);
  });
});
