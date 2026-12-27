import { StrategicState } from '../engine/strategic/types';
import { FactionId } from '../data/factions';

const STORAGE_KEY = 'fuyukiverse_heartland_saves_v1';

export interface SaveSlot {
  id: string;
  name: string;
  savedAt: string;
  playerFaction: FactionId;
  day: number;
  state: StrategicState;
}

export function listSaveSlots(): SaveSlot[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveCampaignToSlot(name: string, state: StrategicState): SaveSlot {
  const slots = listSaveSlots();
  const slot: SaveSlot = {
    id: `save_${Date.now()}`,
    name: name.trim() || `${state.playerFaction} — Day ${Math.floor(state.day)}`,
    savedAt: new Date().toISOString(),
    playerFaction: state.playerFaction,
    day: Math.floor(state.day),
    state: JSON.parse(JSON.stringify(state)),
  };
  const updated = [slot, ...slots].slice(0, 10);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
  return slot;
}

export function deleteSaveSlot(slotId: string): void {
  const slots = listSaveSlots().filter((s) => s.id !== slotId);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(slots));
}

export function serializeCampaignJson(state: StrategicState): string {
  return JSON.stringify(
    {
      format: 'fuyukiverse-heartland-rts-save',
      version: 1,
      exportedAt: new Date().toISOString(),
      state,
    },
    null,
    2
  );
}

export function parseCampaignJson(rawJson: string): StrategicState | null {
  try {
    const parsed = JSON.parse(rawJson);
    const candidate = parsed?.state ?? parsed;
    if (
      candidate &&
      typeof candidate.day === 'number' &&
      typeof candidate.playerFaction === 'string' &&
      candidate.provinces &&
      candidate.factions &&
      Array.isArray(candidate.armies)
    ) {
      return candidate as StrategicState;
    }
    return null;
  } catch {
    return null;
  }
}
