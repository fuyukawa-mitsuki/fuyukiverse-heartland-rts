import { describe, it, expect } from 'vitest';
import { createInitialStrategicState } from '../../engine/strategic/strategicEngine';
import { parseCampaignJson, serializeCampaignJson } from '../saveService';

describe('Campaign Save/Load Serialization', () => {
  it('round-trips a full 1935 campaign state cleanly through JSON', () => {
    const original = createInitialStrategicState('USA');
    original.day = 42;
    original.factions.USA.resources.industry = 777;

    const json = serializeCampaignJson(original);
    const restored = parseCampaignJson(json);

    expect(restored).not.toBeNull();
    expect(restored?.playerFaction).toBe('USA');
    expect(restored?.day).toBe(42);
    expect(restored?.factions.USA.resources.industry).toBe(777);
    expect(Object.keys(restored!.provinces).length).toBe(Object.keys(original.provinces).length);
  });

  it('rejects malformed save strings safely', () => {
    expect(parseCampaignJson('not-json')).toBeNull();
    expect(parseCampaignJson('{}')).toBeNull();
  });
});
