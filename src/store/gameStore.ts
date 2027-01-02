import { create } from 'zustand';
import { FACTIONS, FactionId } from '../data/factions';
import type { Language } from '../data/i18n';
import { SPECIAL_CHARACTERS } from '../data/characters';
import { TECH_TREE } from '../data/techTree';
import { BiomeType, PROVINCE_BY_ID, WORLD_PROVINCES } from '../data/worldMap';
import type {
  ArmyGroup,
  ProvinceBuildingKind,
  StateBuildingKind,
  StrategicState,
} from '../engine/strategic/types';
import {
  applyBattleOutcomeToStrategic,
  buildInProvince,
  buildInState,
  createInitialStrategicState,
  getSupportingNavalAndAirForProvince,
  sanitizeAndMigrateStrategicState,
} from '../engine/strategic/strategicEngine';
import {
  PeaceDemandDraft,
  addPeaceDemand,
  evaluateBilateralTreaty,
  executePeaceTreaty,
  openBilateralPeaceConference,
  removePeaceDemand,
  stepPeaceConferenceRound,
} from '../engine/strategic/peaceConference';
import { getFactionCombatModifiers } from '../engine/strategic/autoResolve';
import type {
  TacticalBattleConfig as BaseTacticalBattleConfig,
  TacticalMapPresetKind,
  TacticalMapSize,
  TacticalSlotConfig,
  TacticalState,
  UnitKind,
} from '../engine/tactical/tacticalTypes';
import type { StrategicMapMode } from '../renderers/StrategicMapRenderer';
import { audioService, AudioVolumes } from '../services/audioService';

export type Screen =
  | 'home'
  | 'title'
  | 'nation_select'
  | 'skirmish_setup'
  | 'strategic'
  | 'tactical';
export type ScreenMode = Screen;
export type GraphicsQuality = 'low' | 'medium' | 'high';
export type AiDifficulty = 'recruit' | 'commander' | 'marshal';
export type HealthBarMode = 'always' | 'damaged' | 'selected';
export type TacticalMapPreset = TacticalMapPresetKind;

export type TacticalUnlockUnitKind =
  | UnitKind
  | 'at_gun'
  | 'light_tank';

export interface TacticalBattleConfig extends BaseTacticalBattleConfig {
  aiDifficulty?: AiDifficulty;
  mapPreset?: TacticalMapPreset;
  mapSize?: TacticalMapSize;
  slots?: TacticalSlotConfig[];
  unlockedUnits?: TacticalUnlockUnitKind[];
  playerVisionBonus?: number;
  enemyVisionBonus?: number;
  playerAtomicUnlocked?: boolean;
  enemyAtomicUnlocked?: boolean;
  playerStartVetBonus?: number;
  enemyStartVetBonus?: number;
  startingReqBonus?: number;
  startingTickets?: number;
  mapSeed?: number;
}

export type AnnihilationHubTab = 'campaign' | 'skirmish';

export interface SkirmishOptions {
  aiDifficulty?: AiDifficulty;
  mapPreset?: TacticalMapPreset;
  mapSize?: TacticalMapSize;
  slots?: TacticalSlotConfig[];
  victoryMode?: 'victory_tower' | 'annihilation';
  startingReqBonus?: number;
  startingTickets?: number;
  mapSeed?: number;
}

export interface QuickFlashpointPreset {
  id?: string;
  titleEn?: string;
  titleTh?: string;
  playerFaction: FactionId;
  enemyFaction: FactionId;
  biome: BiomeType;
  mapPreset?: TacticalMapPreset;
  mapSize?: TacticalMapSize;
  victoryMode?: 'victory_tower' | 'annihilation';
  aiDifficulty?: AiDifficulty;
  fortLevel?: number;
  startingReqBonus?: number;
  startingTickets?: number;
  mapSeed?: number;
  playerStartingForce?: { infantry: number; armor: number; artillery: number; airSupport: number; naval?: number };
  enemyStartingForce?: { infantry: number; armor: number; artillery: number; airSupport: number; naval?: number };
}

export interface TacticalResultPayload {
  playerWon?: boolean;
  winner?: 'player' | 'enemy';
  forcedRetreat?: boolean;
  survivingPlayerForce?: { infantry: number; armor: number; artillery: number; airSupport: number };
  survivingEnemyForce?: { infantry: number; armor: number; artillery: number; airSupport: number };
  playerRemaining?: { infantry: number; armor: number; artillery: number; airSupport: number };
  enemyRemaining?: { infantry: number; armor: number; artillery: number; airSupport: number };
  survivingPlayerVetAvg?: number;
  survivingEnemyVetAvg?: number;
}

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
  lang: Language;
  aiDifficulty: AiDifficulty;
  panSpeed: number;
  healthBarMode: HealthBarMode;
  colorblindPalette: boolean;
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
    lang: 'en',
    aiDifficulty: 'commander',
    panSpeed: 1.0,
    healthBarMode: 'always',
    colorblindPalette: false,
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
    const lang: Language = parsed.lang === 'th' || parsed.lang === 'en' ? parsed.lang : fallback.lang;
    const aiDifficulty: AiDifficulty =
      parsed.aiDifficulty === 'recruit' ||
      parsed.aiDifficulty === 'commander' ||
      parsed.aiDifficulty === 'marshal'
        ? parsed.aiDifficulty
        : fallback.aiDifficulty;
    const panSpeed =
      typeof parsed.panSpeed === 'number' && Number.isFinite(parsed.panSpeed)
        ? Math.max(0.5, Math.min(2.0, parsed.panSpeed))
        : fallback.panSpeed;
    const healthBarMode: HealthBarMode =
      parsed.healthBarMode === 'always' ||
      parsed.healthBarMode === 'damaged' ||
      parsed.healthBarMode === 'selected'
        ? parsed.healthBarMode
        : fallback.healthBarMode;
    const colorblindPalette = Boolean(parsed.colorblindPalette);

    audioService.setVolumes(volumes);
    audioService.setMuted(muted);
    return { quality, volumes, muted, lang, aiDifficulty, panSpeed, healthBarMode, colorblindPalette };
  } catch {
    return fallback;
  }
}

function saveSettings(s: PersistedSettings): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(s));
  } catch {
    // Ignore quota / security errors in private browsing
  }
}

const ALL_TACTICAL_UNITS: TacticalUnlockUnitKind[] = [
  'infantry',
  'anti_tank',
  'mechanized',
  'medium_tank',
  'artillery',
  'air_recon',
  'gunboat',
  'monitor',
  'fighter',
  'dive_bomber',
];

function computeFactionTacticalTechBonuses(state: StrategicState, factionId: FactionId) {
  const runtime = state.factions[factionId];
  const unlockedTechs = runtime?.unlockedTechs ?? [];
  const unlockedSet = new Set<TacticalUnlockUnitKind>([
    'infantry',
    'anti_tank',
    'mechanized',
    'gunboat',
    'monitor',
    'fighter',
    'dive_bomber',
  ]);
  let visionBonus = 0;
  let atomicUnlocked = false;

  for (const tid of unlockedTechs) {
    const node = TECH_TREE.find((t) => t.id === tid);
    if (!node) continue;
    if (node.effects.unlockUnit) unlockedSet.add(node.effects.unlockUnit);
    if (node.effects.visionBonus) visionBonus += node.effects.visionBonus;
    if (node.effects.unlockAtomicStrike) atomicUnlocked = true;
  }

  for (const cid of runtime?.activeCharacterIds ?? []) {
    const ch = SPECIAL_CHARACTERS.find((c) => c.id === cid);
    if (ch?.modifiers.visionBonus) {
      visionBonus += ch.modifiers.visionBonus;
    }
  }

  return {
    unlockedUnits: [...unlockedSet],
    visionBonus,
    atomicUnlocked,
  };
}

function deriveArmyVetBonus(army: ArmyGroup | null | undefined): number {
  if (!army) return 0;
  const extended = army as ArmyGroup & { veterancy?: number };
  if (typeof extended.veterancy === 'number' && Number.isFinite(extended.veterancy)) {
    return Math.max(0, Math.min(3, Math.floor(extended.veterancy)));
  }
  return 0;
}

const initialSettings = loadSettings();

export interface GameStore {
  screen: Screen;
  lang: Language;
  muted: boolean;
  quality: GraphicsQuality;
  aiDifficulty: AiDifficulty;
  panSpeed: number;
  healthBarMode: HealthBarMode;
  colorblindPalette: boolean;
  volumes: AudioVolumes;
  settingsOpen: boolean;
  fieldManualOpen: boolean;
  changelogOpen: boolean;
  dispatchTransition: DispatchTransition | null;

  strategic: StrategicState | null;
  selectedProvinceId: string | null;
  selectedArmyId: string | null;
  selectedAirWingId: string | null;
  mapMode: StrategicMapMode;
  activeTacticalConfig: TacticalBattleConfig | null;
  pendingLoadedTacticalState: TacticalState | null;
  annihilationHubTab: AnnihilationHubTab;
  /** Monotonic revision counter to trigger React HUD refreshes on mutable sim ticks */
  rev: number;

  setLang: (lang: Language) => void;
  toggleLang: () => void;
  setMuted: (muted: boolean) => void;
  setQuality: (quality: GraphicsQuality) => void;
  setAiDifficulty: (difficulty: AiDifficulty) => void;
  setPanSpeed: (speed: number) => void;
  setHealthBarMode: (mode: HealthBarMode) => void;
  setColorblindPalette: (enabled: boolean) => void;
  setAudioVolumes: (volumes: Partial<AudioVolumes>) => void;
  setSettingsOpen: (open: boolean) => void;
  setFieldManualOpen: (open: boolean) => void;
  setChangelogOpen: (open: boolean) => void;
  clearDispatchTransition: () => void;
  setAnnihilationHubTab: (tab: AnnihilationHubTab) => void;

  goToScreen: (screen: Screen) => void;
  startGrandCampaign: (factionId: FactionId) => void;
  loadCampaignState: (state: StrategicState) => void;
  setSelectedProvince: (pid: string | null) => void;
  setSelectedArmy: (aid: string | null) => void;
  setSelectedAirWing: (wid: string | null) => void;
  setMapMode: (mode: StrategicMapMode) => void;
  bumpRev: () => void;

  buildInStateAction: (stateId: string, kind: StateBuildingKind) => boolean;
  buildInProvinceAction: (provinceId: string, kind: ProvinceBuildingKind) => boolean;
  openBilateralPeace: (targetFaction: FactionId) => boolean;
  addPeaceDemandAction: (draft: PeaceDemandDraft) => { ok: boolean; errorEn?: string; errorTh?: string };
  removePeaceDemandAction: (demandId: string) => boolean;
  stepPeaceRoundAction: () => void;
  signPeaceTreatyAction: () => { ok: boolean; summaryEn?: string; summaryTh?: string };
  cancelPeaceConferenceAction: () => void;

  enterPendingIsometricBattle: () => void;
  startSkirmishBattle: (
    playerFaction: FactionId,
    enemyFaction: FactionId,
    biome: BiomeType,
    options?: SkirmishOptions
  ) => void;
  startAnnihilationMission: (
    config: TacticalBattleConfig,
    dispatch?: DispatchTransition
  ) => void;
  startQuickFlashpoint: (preset: QuickFlashpointPreset) => void;
  resumeSavedTacticalBattle: (savedState: TacticalState) => void;
  clearPendingLoadedTacticalState: () => void;
  applyTacticalResult: (result: TacticalResultPayload) => void;
  exitTacticalToStrategic: () => void;
  returnToAnnihilationHub: (tab?: AnnihilationHubTab) => void;
}

export const useGameStore = create<GameStore>((set, get) => {
  const persistCurrentSettings = (overrides?: Partial<PersistedSettings>) => {
    const cur = get();
    saveSettings({
      quality: overrides?.quality ?? cur.quality,
      volumes: overrides?.volumes ?? cur.volumes,
      muted: overrides?.muted ?? cur.muted,
      lang: overrides?.lang ?? cur.lang,
      aiDifficulty: overrides?.aiDifficulty ?? cur.aiDifficulty,
      panSpeed: overrides?.panSpeed ?? cur.panSpeed,
      healthBarMode: overrides?.healthBarMode ?? cur.healthBarMode,
      colorblindPalette: overrides?.colorblindPalette ?? cur.colorblindPalette,
    });
  };

  return {
    screen: 'title',
    lang: initialSettings.lang,
    muted: initialSettings.muted,
    quality: initialSettings.quality,
    aiDifficulty: initialSettings.aiDifficulty,
    panSpeed: initialSettings.panSpeed,
    healthBarMode: initialSettings.healthBarMode,
    colorblindPalette: initialSettings.colorblindPalette,
    volumes: initialSettings.volumes,
    settingsOpen: false,
    fieldManualOpen: false,
    changelogOpen: false,
    dispatchTransition: null,

    strategic: null,
    selectedProvinceId: null,
    selectedArmyId: null,
    selectedAirWingId: null,
    mapMode: 'political',
    activeTacticalConfig: null,
    pendingLoadedTacticalState: null,
    annihilationHubTab: 'campaign',
    rev: 0,

    setLang: (lang) => {
      persistCurrentSettings({ lang });
      set({ lang });
    },
    toggleLang: () => {
      const next: Language = get().lang === 'en' ? 'th' : 'en';
      persistCurrentSettings({ lang: next });
      set({ lang: next });
    },
    setMuted: (muted) => {
      audioService.setMuted(muted);
      persistCurrentSettings({ muted });
      set({ muted });
    },
    setQuality: (quality) => {
      persistCurrentSettings({ quality });
      set({ quality });
    },
    setAiDifficulty: (aiDifficulty) => {
      persistCurrentSettings({ aiDifficulty });
      set({ aiDifficulty });
    },
    setPanSpeed: (rawSpeed) => {
      const panSpeed = Math.max(0.5, Math.min(2.0, Math.round(rawSpeed * 10) / 10));
      persistCurrentSettings({ panSpeed });
      set({ panSpeed });
    },
    setHealthBarMode: (healthBarMode) => {
      persistCurrentSettings({ healthBarMode });
      set({ healthBarMode });
    },
    setColorblindPalette: (colorblindPalette) => {
      persistCurrentSettings({ colorblindPalette });
      set({ colorblindPalette });
    },
    setAudioVolumes: (partial) => {
      const nextVolumes: AudioVolumes = {
        ...get().volumes,
        ...partial,
      };
      audioService.setVolumes(nextVolumes);
      persistCurrentSettings({ volumes: nextVolumes });
      set({ volumes: nextVolumes });
    },
    setSettingsOpen: (open) => set({ settingsOpen: open }),
    setFieldManualOpen: (open) => set({ fieldManualOpen: open }),
    setChangelogOpen: (open) => set({ changelogOpen: open }),
    clearDispatchTransition: () => set({ dispatchTransition: null }),
    setAnnihilationHubTab: (annihilationHubTab) => set({ annihilationHubTab }),
    resumeSavedTacticalBattle: (savedState) => {
      set((s) => ({
        pendingLoadedTacticalState: savedState,
        activeTacticalConfig: { ...savedState.config },
        screen: 'tactical',
        rev: s.rev + 1,
      }));
    },
    clearPendingLoadedTacticalState: () => set({ pendingLoadedTacticalState: null }),

    goToScreen: (screen) => set({ screen }),

    startGrandCampaign: (factionId) => {
      const state = createInitialStrategicState(factionId);
      const cap =
        FACTIONS[factionId]?.capitalId ??
        WORLD_PROVINCES.find((p) => p.owner === factionId && p.isCapital)?.id ??
        null;
      set({
        strategic: state,
        selectedProvinceId: cap,
        selectedArmyId: null,
        screen: 'strategic',
        rev: get().rev + 1,
      });
    },

    loadCampaignState: (state) => {
      sanitizeAndMigrateStrategicState(state);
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
    setSelectedAirWing: (wid) => set({ selectedAirWingId: wid }),
    setMapMode: (mode) => set({ mapMode: mode }),
    bumpRev: () => set((s) => ({ rev: s.rev + 1 })),

    buildInStateAction: (stateId, kind) => {
      const st = get().strategic;
      if (!st) return false;
      const ok = buildInState(st, st.playerFaction, stateId, kind);
      if (ok) set((s) => ({ rev: s.rev + 1 }));
      return ok;
    },

    buildInProvinceAction: (provinceId, kind) => {
      const st = get().strategic;
      if (!st) return false;
      const ok = buildInProvince(st, st.playerFaction, provinceId, kind);
      if (ok) set((s) => ({ rev: s.rev + 1 }));
      return ok;
    },

    openBilateralPeace: (targetFaction) => {
      const st = get().strategic;
      if (!st) return false;
      const conf = openBilateralPeaceConference(st, st.playerFaction, targetFaction);
      if (!conf) return false;
      set((s) => ({ rev: s.rev + 1 }));
      return true;
    },

    addPeaceDemandAction: (draft) => {
      const st = get().strategic;
      const conf = st?.activePeaceConference;
      if (!st || !conf) return { ok: false, errorEn: 'No active peace conference.', errorTh: 'ไม่มีการประชุมสันติภาพที่เปิดอยู่' };
      const res = addPeaceDemand(st, conf, draft);
      if (res.ok) set((s) => ({ rev: s.rev + 1 }));
      return res;
    },

    removePeaceDemandAction: (demandId) => {
      const st = get().strategic;
      const conf = st?.activePeaceConference;
      if (!st || !conf) return false;
      const ok = removePeaceDemand(conf, demandId);
      if (ok) set((s) => ({ rev: s.rev + 1 }));
      return ok;
    },

    stepPeaceRoundAction: () => {
      const st = get().strategic;
      const conf = st?.activePeaceConference;
      if (!st || !conf) return;
      stepPeaceConferenceRound(st, conf, false);
      set((s) => ({ rev: s.rev + 1 }));
    },

    signPeaceTreatyAction: () => {
      const st = get().strategic;
      const conf = st?.activePeaceConference;
      if (!st || !conf) return { ok: false };
      if (conf.mode === 'bilateral') {
        const evalRes = evaluateBilateralTreaty(st, conf);
        if (!evalRes.accepted) {
          return {
            ok: false,
            summaryEn: `Opponent rejected the treaty (score ${evalRes.score} < 0). Reduce demands or add concessions.`,
            summaryTh: `ฝ่ายตรงข้ามปฏิเสธสนธิสัญญา (คะแนน ${evalRes.score} < 0) กรุณาลดข้อเรียกร้องหรือเพิ่มข้อแลกเปลี่ยน`,
          };
        }
      }
      const res = executePeaceTreaty(st, conf);
      set((s) => ({ rev: s.rev + 1 }));
      return { ok: true, summaryEn: res.summaryEn, summaryTh: res.summaryTh };
    },

    cancelPeaceConferenceAction: () => {
      const st = get().strategic;
      if (!st || !st.activePeaceConference) return;
      // Only bilateral mid-war negotiations can be cancelled without signing; capitulation conferences require settlement
      if (st.activePeaceConference.mode === 'bilateral') {
        st.activePeaceConference = null;
        set((s) => ({ rev: s.rev + 1 }));
      }
    },

    enterPendingIsometricBattle: () => {
      const st = get().strategic;
      if (!st || !st.pendingBattle) return;
      const pb = st.pendingBattle;
      const provTpl = PROVINCE_BY_ID.get(pb.provinceId) ?? null;
      const atkArmy = st.armies.find((a) => a.id === pb.attackerArmyId);
      const defArmy = pb.defenderArmyId ? st.armies.find((a) => a.id === pb.defenderArmyId) : null;

      const playerIsAttacker = pb.attackerFaction === st.playerFaction;
      const enemyFaction = playerIsAttacker ? pb.defenderFaction : pb.attackerFaction;

      const pMods = getFactionCombatModifiers(st, st.playerFaction);
      const eMods = getFactionCombatModifiers(st, enemyFaction);
      const pTech = computeFactionTacticalTechBonuses(st, st.playerFaction);
      const eTech = computeFactionTacticalTechBonuses(st, enemyFaction);

      const atkStrategic = atkArmy
        ? { infantry: atkArmy.infantry, armor: atkArmy.armor, artillery: atkArmy.artillery, airSupport: atkArmy.airSupport }
        : { infantry: 2, armor: 0, artillery: 0, airSupport: 0 };
      const defStrategic = defArmy
        ? { infantry: defArmy.infantry, armor: defArmy.armor, artillery: defArmy.artillery, airSupport: defArmy.airSupport }
        : { infantry: 1, armor: 0, artillery: 0, airSupport: 0 };

      const pStrategic = playerIsAttacker ? atkStrategic : defStrategic;
      const eStrategic = playerIsAttacker ? defStrategic : atkStrategic;

      const pSupport = getSupportingNavalAndAirForProvince(st, st.playerFaction, pb.provinceId);
      const eSupport = getSupportingNavalAndAirForProvince(st, enemyFaction, pb.provinceId);

      const pMotor = FACTIONS[st.playerFaction]?.military.motorizedSupply ?? 0.3;
      const eMotor = FACTIONS[enemyFaction]?.military.motorizedSupply ?? 0.3;

      const toTacticalDeployment = (
        strat: { infantry: number; armor: number; artillery: number; airSupport: number },
        motor: number,
        sup: { monitors: number; gunboats: number; fighters: number; diveBombers: number }
      ) => {
        const navalCount = Math.max(0, Math.min(4, sup.monitors + sup.gunboats));
        const wave: {
          infantry: number;
          armor: number;
          artillery: number;
          airSupport: number;
          naval?: number;
        } = {
          infantry: strat.infantry > 0 ? Math.min(14, Math.max(1, strat.infantry)) : 0,
          armor: Math.max(0, Math.min(8, strat.armor)),
          artillery: Math.max(0, Math.min(4, strat.artillery)),
          airSupport: Math.max(0, Math.min(3, strat.airSupport + sup.fighters + sup.diveBombers)),
          ...(navalCount > 0 ? { naval: navalCount } : {}),
        };
        const excessInf = Math.max(0, strat.infantry - wave.infantry);
        const excessArm = Math.max(0, strat.armor - wave.armor);
        const excessArt = Math.max(0, strat.artillery - wave.artillery);
        const excessAir = Math.max(0, strat.airSupport - wave.airSupport);
        const excessReq = Math.min(750, excessInf * 35 + excessArm * 65 + excessArt * 45 + excessAir * 45);
        const startingReq = Math.round(240 + motor * 200 + excessReq);
        const reqIncomeMult = Math.round((0.8 + motor * 0.5) * 100) / 100;
        return { wave, startingReq, reqIncomeMult };
      };

      const pDeploy = toTacticalDeployment(pStrategic, pMotor, pSupport);
      const eDeploy = toTacticalDeployment(eStrategic, eMotor, eSupport);
      const hasCoastalFleetAction = (pDeploy.wave.naval ?? 0) > 0 || (eDeploy.wave.naval ?? 0) > 0;

      const seed = Math.floor(st.day * 97 + pb.provinceId.length * 31) || 1935;
      const cfg: TacticalBattleConfig = {
        mode: 'campaign',
        victoryMode: 'legacy_hybrid',
        provinceId: pb.provinceId,
        provinceNameEn: provTpl?.name.en ?? pb.provinceId,
        provinceNameTh: provTpl?.name.th ?? pb.provinceId,
        biome: pb.biome,
        playerFaction: st.playerFaction,
        enemyFaction,
        playerIsAttacker,
        playerStartingForce: pDeploy.wave,
        enemyStartingForce: eDeploy.wave,
        strategicInitialPlayerForce: pStrategic,
        strategicInitialEnemyForce: eStrategic,
        playerStartingReq: pDeploy.startingReq,
        enemyStartingReq: eDeploy.startingReq,
        playerReqIncomeMult: pDeploy.reqIncomeMult,
        enemyReqIncomeMult: eDeploy.reqIncomeMult,
        fortLevel: pb.fortLevel,
        playerAttackMult: pMods.attackMult,
        playerDefenseMult: pMods.defenseMult,
        enemyAttackMult: eMods.attackMult,
        enemyDefenseMult: eMods.defenseMult,
        seed,
        mapSeed: seed,
        aiDifficulty: get().aiDifficulty,
        mapPreset: hasCoastalFleetAction
          ? 'river_crossing'
          : pb.biome === 'urban'
            ? 'urban_fortress'
            : pb.biome === 'mountain'
              ? 'mountain_pass'
              : 'standard',
        unlockedUnits: pTech.unlockedUnits,
        playerVisionBonus: pTech.visionBonus,
        enemyVisionBonus: eTech.visionBonus,
        playerAtomicUnlocked: pTech.atomicUnlocked,
        enemyAtomicUnlocked: eTech.atomicUnlocked,
        playerStartVetBonus: deriveArmyVetBonus(playerIsAttacker ? atkArmy : defArmy),
        enemyStartVetBonus: deriveArmyVetBonus(playerIsAttacker ? defArmy : atkArmy),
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

    startSkirmishBattle: (playerFaction, enemyFaction, biome, options) => {
      const difficulty = options?.aiDifficulty ?? get().aiDifficulty;
      const mapPreset = options?.mapPreset ?? 'standard';
      const mapSize = options?.mapSize ?? 128;
      const victoryMode = options?.victoryMode ?? 'victory_tower';
      const seed = options?.mapSeed ?? (Date.now() % 100000);
      const slots = options?.slots;
      const slotCount = slots?.length ?? 2;
      const modeTagEn = victoryMode === 'annihilation' ? 'TOTAL ANNIHILATION' : 'VICTORY TOWER (1,000 VP)';
      const modeTagTh = victoryMode === 'annihilation' ? 'ทำลายล้างทั้งหมด' : 'ยึดหอคอยชัยชนะ (1,000 VP)';
      const cfg: TacticalBattleConfig = {
        mode: 'skirmish',
        victoryMode,
        provinceId: 'skirmish_sector',
        provinceNameEn:
          victoryMode === 'annihilation'
            ? 'Heartland Annihilation Sector'
            : 'Heartland Victory Tower Sector',
        provinceNameTh:
          victoryMode === 'annihilation'
            ? 'สมรภูมิทำลายล้างฮาร์ทแลนด์'
            : 'สมรภูมิหอคอยชัยชนะฮาร์ทแลนด์',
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
        seed,
        mapSeed: seed,
        aiDifficulty: difficulty,
        mapPreset,
        mapSize,
        slots,
        unlockedUnits: [...ALL_TACTICAL_UNITS],
        startingReqBonus: options?.startingReqBonus ?? 0,
        startingTickets: options?.startingTickets ?? (victoryMode === 'victory_tower' ? 1000 : undefined),
      };
      set({
        activeTacticalConfig: cfg,
        annihilationHubTab: 'skirmish',
        screen: 'tactical',
        dispatchTransition: {
          titleEn: cfg.provinceNameEn.toUpperCase(),
          titleTh: cfg.provinceNameTh,
          subtitleEn: `${playerFaction} VS ${slotCount > 2 ? `${slotCount - 1} POWERS` : enemyFaction} // ${mapSize}×${mapSize} ${modeTagEn}`,
          subtitleTh: `${playerFaction} ปะทะ ${slotCount > 2 ? `${slotCount - 1} ชาติ` : enemyFaction} // ${mapSize}×${mapSize} ${modeTagTh}`,
          code: 'ANNIHILATION SKIRMISH // 1935',
        },
      });
    },

    startAnnihilationMission: (config, dispatch) => {
      set({
        activeTacticalConfig: config,
        annihilationHubTab: 'campaign',
        screen: 'tactical',
        dispatchTransition: dispatch ?? {
          titleEn: (config.missionTitle?.en ?? config.provinceNameEn).toUpperCase(),
          titleTh: config.missionTitle?.th ?? config.provinceNameTh,
          subtitleEn: `${config.playerFaction} VS ${config.enemyFaction} // ${config.biome.toUpperCase()} CAMPAIGN`,
          subtitleTh: `${config.playerFaction} ปะทะ ${config.enemyFaction} // แคมเปญ ${config.biome.toUpperCase()}`,
          code: `ANNIHILATION CAMPAIGN // ${(config.campaignId ?? 'operation').toUpperCase()}`,
        },
      });
    },

    startQuickFlashpoint: (preset) => {
      const difficulty = preset.aiDifficulty ?? get().aiDifficulty;
      const mapPreset = preset.mapPreset ?? 'standard';
      const mapSize = preset.mapSize ?? 128;
      const victoryMode = preset.victoryMode ?? 'victory_tower';
      const seed = preset.mapSeed ?? (Date.now() % 100000);
      const titleEn = preset.titleEn ?? `${preset.playerFaction} vs ${preset.enemyFaction} Flashpoint`;
      const titleTh = preset.titleTh ?? `ยุทธการสายฟ้าแลบ ${preset.playerFaction} ปะทะ ${preset.enemyFaction}`;

      const cfg: TacticalBattleConfig = {
        mode: 'skirmish',
        victoryMode,
        provinceId: preset.id ?? 'flashpoint_sector',
        provinceNameEn: titleEn,
        provinceNameTh: titleTh,
        biome: preset.biome,
        playerFaction: preset.playerFaction,
        enemyFaction: preset.enemyFaction,
        playerIsAttacker: true,
        playerStartingForce: preset.playerStartingForce ?? { infantry: 4, armor: 2, artillery: 1, airSupport: 1 },
        enemyStartingForce: preset.enemyStartingForce ?? { infantry: 4, armor: 2, artillery: 1, airSupport: 1 },
        fortLevel: preset.fortLevel ?? 1,
        playerAttackMult: 1.0,
        playerDefenseMult: 1.0,
        enemyAttackMult: 1.0,
        enemyDefenseMult: 1.0,
        seed,
        mapSeed: seed,
        aiDifficulty: difficulty,
        mapPreset,
        mapSize,
        unlockedUnits: [...ALL_TACTICAL_UNITS],
        startingReqBonus: preset.startingReqBonus ?? 120,
        startingTickets: preset.startingTickets ?? (victoryMode === 'victory_tower' ? 1000 : 250),
      };

      set({
        activeTacticalConfig: cfg,
        annihilationHubTab: 'skirmish',
        screen: 'tactical',
        dispatchTransition: {
          titleEn: titleEn.toUpperCase(),
          titleTh,
          subtitleEn: `${preset.playerFaction} VS ${preset.enemyFaction} // ${preset.biome.toUpperCase()} FLASHPOINT`,
          subtitleTh: `${preset.playerFaction} ปะทะ ${preset.enemyFaction} // แนวรบ ${preset.biome.toUpperCase()}`,
          code: '1935 FLASHPOINT DEPLOYMENT',
        },
      });
    },

    applyTacticalResult: (result) => {
      const { strategic, activeTacticalConfig } = get();
      if (strategic && strategic.pendingBattle && activeTacticalConfig?.mode === 'campaign') {
        const pb = strategic.pendingBattle;
        const rawWon =
          typeof result.playerWon === 'boolean' ? result.playerWon : result.winner === 'player';
        const playerWon = !result.forcedRetreat && rawWon;
        const winner: 'attacker' | 'defender' =
          (playerWon && activeTacticalConfig.playerIsAttacker) ||
          (!playerWon && !activeTacticalConfig.playerIsAttacker)
            ? 'attacker'
            : 'defender';

        const zeroForce = { infantry: 0, armor: 0, artillery: 0, airSupport: 0 };
        const rawPForce = result.survivingPlayerForce ?? result.playerRemaining ?? zeroForce;
        const rawEForce = result.survivingEnemyForce ?? result.enemyRemaining ?? zeroForce;

        const projectSurvival = (
          surv: { infantry: number; armor: number; artillery: number; airSupport: number },
          deployed: { infantry: number; armor: number; artillery: number; airSupport: number },
          stratInit: { infantry: number; armor: number; artillery: number; airSupport: number } | undefined,
          sideWon: boolean
        ) => {
          if (!stratInit) return surv;
          const scaleField = (
            s: number,
            d: number,
            init: number,
            isInf: boolean
          ): number => {
            if (init <= 0) return 0;
            if (d <= 0) return init;
            if (init <= d) return Math.max(0, Math.min(init, Math.round(s)));
            const ratio = Math.max(0, Math.min(1, s / d));
            const projected = Math.round(init * ratio);
            return Math.max(isInf && sideWon ? 1 : 0, projected);
          };
          return {
            infantry: scaleField(surv.infantry, deployed.infantry, stratInit.infantry, true),
            armor: scaleField(surv.armor, deployed.armor, stratInit.armor, false),
            artillery: scaleField(surv.artillery, deployed.artillery, stratInit.artillery, false),
            airSupport: scaleField(surv.airSupport, deployed.airSupport, stratInit.airSupport, false),
          };
        };

        const pForce = projectSurvival(
          rawPForce,
          activeTacticalConfig.playerStartingForce,
          activeTacticalConfig.strategicInitialPlayerForce,
          playerWon
        );
        const eForce = projectSurvival(
          rawEForce,
          activeTacticalConfig.enemyStartingForce,
          activeTacticalConfig.strategicInitialEnemyForce,
          !playerWon
        );

        const atkRemaining = activeTacticalConfig.playerIsAttacker ? pForce : eForce;
        const defRemaining = activeTacticalConfig.playerIsAttacker ? eForce : pForce;

        applyBattleOutcomeToStrategic(
          strategic,
          pb.provinceId,
          pb.attackerArmyId,
          pb.defenderArmyId,
          winner,
          atkRemaining,
          defRemaining
        );

        // Cross-layer Veterancy carryover: surviving veteran squads reinforce parent strategic army
        const applyVetCarryover = (armyId: string | null, vetAvg?: number) => {
          if (!armyId || typeof vetAvg !== 'number' || !Number.isFinite(vetAvg) || vetAvg <= 0) return;
          const army = strategic.armies.find((a) => a.id === armyId) as
            | (ArmyGroup & { veterancy?: number })
            | undefined;
          if (!army) return;
          army.morale = Math.min(100, Math.round(army.morale + vetAvg * 6));
          army.veterancy = Math.min(3, Math.max(army.veterancy ?? 0, Math.round(vetAvg * 10) / 10));
        };

        const playerArmyId = activeTacticalConfig.playerIsAttacker ? pb.attackerArmyId : pb.defenderArmyId;
        const enemyArmyId = activeTacticalConfig.playerIsAttacker ? pb.defenderArmyId : pb.attackerArmyId;
        applyVetCarryover(playerArmyId, result.survivingPlayerVetAvg);
        applyVetCarryover(enemyArmyId, result.survivingEnemyVetAvg);
      }

      set((s) => ({
        activeTacticalConfig: null,
        screen:
          activeTacticalConfig?.mode === 'campaign' && s.strategic
            ? 'strategic'
            : activeTacticalConfig?.missionId
              ? 'skirmish_setup'
              : s.strategic
                ? 'strategic'
                : 'skirmish_setup',
        rev: s.rev + 1,
      }));
    },

    exitTacticalToStrategic: () => {
      const activeCfg = get().activeTacticalConfig;
      set((s) => ({
        activeTacticalConfig: null,
        screen:
          activeCfg?.mode === 'campaign' && s.strategic
            ? 'strategic'
            : activeCfg?.mode === 'skirmish'
              ? 'skirmish_setup'
              : s.strategic
                ? 'strategic'
                : 'title',
        rev: s.rev + 1,
      }));
    },

    returnToAnnihilationHub: (tab) => {
      set((s) => ({
        activeTacticalConfig: null,
        annihilationHubTab: tab ?? s.annihilationHubTab,
        screen: 'skirmish_setup',
        rev: s.rev + 1,
      }));
    },
  };
});
