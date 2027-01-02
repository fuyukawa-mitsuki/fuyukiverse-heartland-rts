import { describe, it, expect } from 'vitest';
import { ALL_FACTION_IDS, FACTIONS } from './factions';
import { PROVINCE_BY_ID, WORLD_PROVINCES } from './worldMap';
import { FACTION_PROVINCE_COUNTS, PROVINCE_COUNT, TOTAL_NATIONS } from './worldStats';
import {
  GRATICULE_SVG_PATH,
  LANDMASS_SVG_PATH,
  PRECOMPUTED_EDGES,
  getPrecomputedEdges,
} from './geoProjection';

describe('World Map Graph Connectivity, Static Stats & Baked Geo Paths', () => {
  it('preserves 10,000+ provinces and 54 canonical nations with matching static worldStats', () => {
    expect(WORLD_PROVINCES.length).toBeGreaterThanOrEqual(10000);
    expect(PROVINCE_COUNT).toBe(WORLD_PROVINCES.length);
    expect(TOTAL_NATIONS).toBe(54);
    expect(ALL_FACTION_IDS.length).toBe(54);

    const actualCounts: Record<string, number> = {};
    for (const p of WORLD_PROVINCES) {
      actualCounts[p.owner] = (actualCounts[p.owner] ?? 0) + 1;
    }

    const distinctOwners = Object.keys(actualCounts);
    expect(distinctOwners.length).toBe(54);

    const statsKeys = Object.keys(FACTION_PROVINCE_COUNTS);
    expect(statsKeys.length).toBe(54);

    const statsSum = Object.values(FACTION_PROVINCE_COUNTS).reduce((acc, n) => acc + n, 0);
    expect(statsSum).toBe(WORLD_PROVINCES.length);

    for (const fid of distinctOwners) {
      expect(FACTION_PROVINCE_COUNTS[fid]).toBe(actualCounts[fid]);
    }
  });

  it('has 0 invalid owners and 0 missing canonical capitals', () => {
    const invalidOwners = WORLD_PROVINCES.filter((p) => !FACTIONS[p.owner]);
    expect(invalidOwners).toEqual([]);

    const missingCapitals: string[] = [];
    for (const fid of ALL_FACTION_IDS) {
      const capId = FACTIONS[fid].capitalId;
      const prov = PROVINCE_BY_ID.get(capId);
      if (!prov || !prov.isCapital || prov.owner !== fid) {
        missingCapitals.push(`${fid}:${capId}`);
      }
    }
    expect(missingCapitals).toEqual([]);
  });

  it('has 0 asymmetric edges, 0 self-loops, 0 duplicate edges, and 0 dangling province references', () => {
    const errors: string[] = [];

    for (const p of WORLD_PROVINCES) {
      const seenNb = new Set<string>();
      for (const nid of p.neighbors) {
        if (nid === p.id) errors.push(`self-loop nb: ${p.id}`);
        if (seenNb.has(nid)) errors.push(`duplicate nb: ${p.id}->${nid}`);
        seenNb.add(nid);
        const q = PROVINCE_BY_ID.get(nid);
        if (!q) {
          errors.push(`missing nb target: ${p.id}->${nid}`);
        } else if (!q.neighbors.includes(p.id)) {
          errors.push(`asymmetric nb: ${p.id}->${nid}`);
        }
      }

      const seenSea = new Set<string>();
      for (const sid of p.seaLinks) {
        if (sid === p.id) errors.push(`self-loop sea: ${p.id}`);
        if (seenSea.has(sid)) errors.push(`duplicate sea: ${p.id}->${sid}`);
        seenSea.add(sid);
        const q = PROVINCE_BY_ID.get(sid);
        if (!q) {
          errors.push(`missing sea target: ${p.id}->${sid}`);
        } else if (!q.seaLinks.includes(p.id)) {
          errors.push(`asymmetric sea: ${p.id}->${sid}`);
        }
      }
    }

    expect(errors).toEqual([]);
  });

  it('forms a single connected graph (componentCount === 1) including all former isolated island clusters', () => {
    const visited = new Set<string>();
    let componentCount = 0;

    for (const start of WORLD_PROVINCES) {
      if (visited.has(start.id)) continue;
      componentCount++;
      const queue = [start.id];
      visited.add(start.id);
      let head = 0;
      while (head < queue.length) {
        const cur = PROVINCE_BY_ID.get(queue[head++])!;
        for (const nextId of [...cur.neighbors, ...cur.seaLinks]) {
          if (!visited.has(nextId)) {
            visited.add(nextId);
            queue.push(nextId);
          }
        }
      }
    }

    expect(componentCount).toBe(1);
    expect(visited.size).toBe(WORLD_PROVINCES.length);

    // Explicitly verify BFS reachability from London to former disconnected island clusters:
    // Taiwan/Philippines, Corsica/Sardinia, Hawaii/Polynesia, and Melanesia
    const reachableFromLondon = new Set<string>(['london']);
    const q = ['london'];
    let h = 0;
    while (h < q.length) {
      const cur = PROVINCE_BY_ID.get(q[h++])!;
      for (const nextId of [...cur.neighbors, ...cur.seaLinks]) {
        if (!reachableFromLondon.has(nextId)) {
          reachableFromLondon.add(nextId);
          q.push(nextId);
        }
      }
    }

    const canonicalIslandAnchors = [
      'anc_taiwan',
      'anc_luzon',
      'anc_corsica',
      'anc_sardinia',
      'anc_hokkaido',
      'anc_madagascar',
      'anc_cuba',
      'anc_nz_south',
    ];
    for (const pid of canonicalIslandAnchors) {
      expect(PROVINCE_BY_ID.has(pid)).toBe(true);
      expect(reachableFromLondon.has(pid)).toBe(true);
    }
    expect(reachableFromLondon.size).toBe(WORLD_PROVINCES.length);
  });

  it('exposes valid build-time baked SVG coastline/graticule paths and lazy PRECOMPUTED_EDGES', () => {
    expect(typeof LANDMASS_SVG_PATH).toBe('string');
    expect(LANDMASS_SVG_PATH.length).toBeGreaterThan(10000);
    expect(LANDMASS_SVG_PATH.startsWith('M')).toBe(true);

    expect(typeof GRATICULE_SVG_PATH).toBe('string');
    expect(GRATICULE_SVG_PATH.length).toBeGreaterThan(1000);
    expect(GRATICULE_SVG_PATH.startsWith('M')).toBe(true);

    const edges = getPrecomputedEdges();
    expect(edges.length).toBeGreaterThan(3000);
    expect(getPrecomputedEdges()).toBe(edges); // memoized

    // Verify transparent lazy Proxy parity with getPrecomputedEdges()
    expect(PRECOMPUTED_EDGES.length).toBe(edges.length);
    expect(PRECOMPUTED_EDGES[0]).toEqual(edges[0]);
    expect(PRECOMPUTED_EDGES.slice(0, 3)).toEqual(edges.slice(0, 3));

    let iteratedCount = 0;
    for (const edge of PRECOMPUTED_EDGES) {
      expect(edge.segment.startsWith('M')).toBe(true);
      iteratedCount++;
      if (iteratedCount >= 5) break;
    }
    expect(iteratedCount).toBe(5);
  });
});
