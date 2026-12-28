import { create } from 'zustand';
import { FactionId } from '../data/factions';
import { Language } from '../data/i18n';
import { BiomeType, WORLD_PROVINCES } from '../data/worldMap';
import { StrategicState } from '../engine/strategic/types';
import { createInitialStrategicState } from '../engine/strategic/strategicEngine';
import { getFactionCombatModifiers } from '../engine/strategic/autoResolve';
import { TacticalBattleConfig } from '../engine/tactical/tacticalTypes';
import { StrategicMapMode } from '../renderers/StrategicMapRenderer';
import { audioService, AudioVolumes } from '../services/audioService';

export type ScreenMode = 'title' | 'nation_select' | 'skirmish_setup' | 'strategic' | 'tactical';
export type GraphicsQuality = 'low' | 'medium' | 'high';

export interface DispatchTransition {
  titleEn: string;
  titleTh: string;
  subtitleEn: string;
  subtitleTh: string;
  code: string;
}

const SETTINGS_KEY = 'fv_settings_v1';

interface PersistedSettings {
  quality: GraphicsQuality;
  volumes: AudioVolumes;
  muted: boolean;
}

function detectDefaultQuality(): GraphicsQuality {
  if (typeof window === 'undefined') return 'high';
  const isTouchOrCompact = window.innerWidth < 1024 || (navigator.maxTouchPoints ?? 0) > 1;
  return isTouchOrCompact ? 'medium' : 'high';
}

function loadSettings(): PersistedSettings {
  const fallback: PersistedSettings = {
    quality: detectDefaultQuality(),
    volumes: { master: 0.75, music: 0.38, sfx: 0.85 },
    muted: false,
  };
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(SETTINGS_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<PersistedSettings>;
    const quality: GraphicsQuality =
      parsed.quality === 'low' || parsed.quality === 'medium' || parsed.quality === 'high'
        ? parsed.quality
        : fallback.quality;
    const volumes: AudioVolumes = {
      master: typeof parsed.volumes?.master === 'number' ? parsed.volumes.master : fallback.volumes.master,
      music: typeof parsed.volumes?.music === 'number' ? parsed.volumes.music : fallback.volumes.music,
      sfx: typeof parsed.volumes?.sfx === 'number' ? parsed.volumes.sfx : fallback.volumes.sfx,
    };
    const muted = Boolean(parsed.muted);
    audioService.setVolumes(volumes);
    audioService.setMuted(muted);
    return { quality, volumes, muted };
  } catch {
    return fallback;
  }
}

function saveSettings(s: PersistedSettings): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(s));
  } catch {
    // Ignore quota errors in private mode
  }
}

const initialSettings = loadSettings();

interface GameStore {
  screen: ScreenMode;
  lang: Language;
  muted: boolean;
  quality: GraphicsQuality;
  volumes: AudioVolumes;
  settingsOpen: boolean;
  dispatchTransition: DispatchTransition | null;

  strategic: StrategicState | null;
  selectedProvinceId: string | null;
  selectedArmyId: string | null;
  mapMode: StrategicMapMode;
  activeTacticalConfig: TacticalBattleConfig | null;
  /** Monotonic revision counter to trigger React HUD refreshes on mutable sim ticks */
  rev: number;

  setLang: (lang: Language) => void;
  toggleLang: () => void;
  setMuted: (muted: boolean) => void;
  setQuality: (quality: GraphicsQuality) => void;
  setAudioVolumes: (volumes: Partial<AudioVolumes>) => void;
  setSettingsOpen: (open: boolean) => void;
  clearDispatchTransition: () => void;

  goToScreen: (screen: ScreenMode) => void;
  startGrandCampaign: (factionId: FactionId) => void;
  loadCampaignState: (state: StrategicState) => void;
  setSelectedProvince: (pid: string | null) => void;
  setSelectedArmy: (aid: string | null) => void;
  setMapMode: (mode: StrategicMapMode) => void;
  bumpRev: () => void;

  enterPendingIsometricBattle: () => void;
  startSkirmishBattle: (playerFaction: FactionId, enemyFaction: FactionId, biome: BiomeType) => void;
  exitTacticalToStrategic: () => void;
}

export const useGameStore = create<GameStore>((set, get) => ({
  screen: 'title',
  lang: 'en',
  muted: initialSettings.muted,
  quality: initialSettings.quality,
  volumes: initialSettings.volumes,
  settingsOpen: false,
  dispatchTransition: null,

  strategic: null,
  selectedProvinceId: null,
  selectedArmyId: null,
  mapMode: 'political',
  activeTacticalConfig: null,
  rev: 0,

  setLang: (lang) => set({ lang }),
  toggleLang: () => set((s) => ({ lang: s.lang === 'en' ? 'th' : 'en' })),
  setMuted: (muted) => {
    audioService.setMuted(muted);
    const { quality, volumes } = get();
    saveSettings({ quality, volumes, muted });
    set({ muted });
  },
  setQuality: (quality) => {
    const { volumes, muted } = get();
    saveSettings({ quality, volumes, muted });
    set({ quality });
  },
  setAudioVolumes: (partial) => {
    const nextVolumes: AudioVolumes = {
      ...get().volumes,
      ...partial,
    };
    audioService.setVolumes(nextVolumes);
    const { quality, muted } = get();
    saveSettings({ quality, volumes: nextVolumes, muted });
    set({ volumes: nextVolumes });
  },
  setSettingsOpen: (open) => set({ settingsOpen: open }),
  clearDispatchTransition: () => set({ dispatchTransition: null }),

  goToScreen: (screen) => set({ screen }),

  startGrandCampaign: (factionId) => {
    const state = createInitialStrategicState(factionId);
    const cap = WORLD_PROVINCES.find((p) => p.owner === factionId && p.isCapital)?.id ?? null;
    set({
      strategic: state,
      selectedProvinceId: cap,
      selectedArmyId: null,
      screen: 'strategic',
      rev: get().rev + 1,
    });
  },

  loadCampaignState: (state) => {
    set({
      strategic: state,
      selectedProvinceId: null,
      selectedArmyId: null,
      screen: 'strategic',
      rev: get().rev + 1,
    });
  },

  setSelectedProvince: (pid) => set({ selectedProvinceId: pid }),
  setSelectedArmy: (aid) => set({ selectedArmyId: aid }),
  setMapMode: (mode) => set({ mapMode: mode }),
  bumpRev: () => set((s) => ({ rev: s.rev + 1 })),

  enterPendingIsometricBattle: () => {
    const st = get().strategic;
    if (!st || !st.pendingBattle) return;
    const pb = st.pendingBattle;
    const provTpl = WORLD_PROVINCES.find((p) => p.id === pb.provinceId);
    const atkArmy = st.armies.find((a) => a.id === pb.attackerArmyId);
    const defArmy = pb.defenderArmyId ? st.armies.find((a) => a.id === pb.defenderArmyId) : null;

    const playerIsAttacker = pb.attackerFaction === st.playerFaction;
    const enemyFaction = playerIsAttacker ? pb.defenderFaction : pb.attackerFaction;

    const pMods = getFactionCombatModifiers(st, st.playerFaction);
    const eMods = getFactionCombatModifiers(st, enemyFaction);

    const atkForce = atkArmy
      ? { infantry: atkArmy.infantry, armor: atkArmy.armor, artillery: atkArmy.artillery, airSupport: atkArmy.airSupport }
      : { infantry: 3, armor: 1, artillery: 1, airSupport: 0 };
    const defForce = defArmy
      ? { infantry: defArmy.infantry, armor: defArmy.armor, artillery: defArmy.artillery, airSupport: defArmy.airSupport }
      : { infantry: 3, armor: 0, artillery: 1, airSupport: 0 };

    const cfg: TacticalBattleConfig = {
      mode: 'campaign',
      provinceId: pb.provinceId,
      provinceNameEn: provTpl?.name.en ?? pb.provinceId,
      provinceNameTh: provTpl?.name.th ?? pb.provinceId,
      biome: pb.biome,
      playerFaction: st.playerFaction,
      enemyFaction,
      playerIsAttacker,
      playerStartingForce: playerIsAttacker ? atkForce : defForce,
      enemyStartingForce: playerIsAttacker ? defForce : atkForce,
      fortLevel: pb.fortLevel,
      playerAttackMult: pMods.attackMult,
      playerDefenseMult: pMods.defenseMult,
      enemyAttackMult: eMods.attackMult,
      enemyDefenseMult: eMods.defenseMult,
      seed: Math.floor(st.day * 97 + pb.provinceId.length * 31) || 1935,
    };

    set({
      activeTacticalConfig: cfg,
      screen: 'tactical',
      dispatchTransition: {
        titleEn: cfg.provinceNameEn.toUpperCase(),
        titleTh: cfg.provinceNameTh,
        subtitleEn: `${st.playerFaction} VS ${enemyFaction} // ${pb.biome.toUpperCase()} SECTOR`,
        subtitleTh: `${st.playerFaction} ปะทะ ${enemyFaction} // สมรภูมิ ${pb.biome.toUpperCase()}`,
        code: 'DEPLOYING TO SECTOR // 1935',
      },
    });
  },

  startSkirmishBattle: (playerFaction, enemyFaction, biome) => {
    const cfg: TacticalBattleConfig = {
      mode: 'skirmish',
      provinceId: 'skirmish_sector',
      provinceNameEn: 'Heartland Skirmish Sector',
      provinceNameTh: 'สมรภูมิฮาร์ทแลนด์ (Skirmish)',
      biome,
      playerFaction,
      enemyFaction,
      playerIsAttacker: true,
      playerStartingForce: { infantry: 4, armor: 2, artillery: 1, airSupport: 1 },
      enemyStartingForce: { infantry: 4, armor: 2, artillery: 1, airSupport: 1 },
      fortLevel: 1,
      playerAttackMult: 1.0,
      playerDefenseMult: 1.0,
      enemyAttackMult: 1.0,
      enemyDefenseMult: 1.0,
      seed: Date.now() % 100000,
    };
    set({
      activeTacticalConfig: cfg,
      screen: 'tactical',
      dispatchTransition: {
        titleEn: 'HEARTLAND SKIRMISH SECTOR',
        titleTh: 'สมรภูมิฮาร์ทแลนด์ (SKIRMISH)',
        subtitleEn: `${playerFaction} VS ${enemyFaction} // ${biome.toUpperCase()} OPERATION`,
        subtitleTh: `${playerFaction} ปะทะ ${enemyFaction} // ยุทธการ ${biome.toUpperCase()}`,
        code: 'TACTICAL DISPATCH // 1935',
      },
    });
  },

  exitTacticalToStrategic: () => {
    set((s) => ({
      activeTacticalConfig: null,
      screen: s.strategic ? 'strategic' : 'title',
      rev: s.rev + 1,
    }));
  },
}));
