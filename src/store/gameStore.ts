import { create } from 'zustand';
import { FactionId } from '../data/factions';
import { Language } from '../data/i18n';
import { BiomeType, WORLD_PROVINCES } from '../data/worldMap';
import { StrategicState } from '../engine/strategic/types';
import { createInitialStrategicState } from '../engine/strategic/strategicEngine';
import { getFactionCombatModifiers } from '../engine/strategic/autoResolve';
import { TacticalBattleConfig } from '../engine/tactical/tacticalTypes';
import { StrategicMapMode } from '../renderers/StrategicMapRenderer';

export type ScreenMode = 'title' | 'nation_select' | 'skirmish_setup' | 'strategic' | 'tactical';

interface GameStore {
  screen: ScreenMode;
  lang: Language;
  muted: boolean;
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
  muted: false,
  strategic: null,
  selectedProvinceId: null,
  selectedArmyId: null,
  mapMode: 'political',
  activeTacticalConfig: null,
  rev: 0,

  setLang: (lang) => set({ lang }),
  toggleLang: () => set((s) => ({ lang: s.lang === 'en' ? 'th' : 'en' })),
  setMuted: (muted) => set({ muted }),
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

    set({ activeTacticalConfig: cfg, screen: 'tactical' });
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
    set({ activeTacticalConfig: cfg, screen: 'tactical' });
  },

  exitTacticalToStrategic: () => {
    set((s) => ({
      activeTacticalConfig: null,
      screen: s.strategic ? 'strategic' : 'title',
      rev: s.rev + 1,
    }));
  },
}));
