import type { BilingualText } from '../data/i18n';
import type {
  AnnihilationCampaignId,
  CampaignMissionConsequenceMods,
} from '../engine/tactical/tacticalTypes';
import type { AiDifficulty } from '../store/gameStore';
import {
  ANNIHILATION_CAMPAIGNS,
  CAMPAIGN_ENDINGS,
  CampaignDecisionEffects,
  CampaignEndingDef,
  CampaignEndingTier,
  getCampaignById,
  getMissionById,
} from '../data/annihilationCampaigns';

export const CAMPAIGN_PROGRESS_KEY = 'fv1935_annihilation_progress_v1';

const DIFFICULTY_RANK: Record<AiDifficulty, number> = {
  recruit: 1,
  commander: 2,
  marshal: 3,
};

export interface MissionCompletionRecord {
  completed: boolean;
  bestDifficulty: AiDifficulty;
  bestTimeSec: number;
  completedAt: number;
}

export interface CampaignDecisionRecord {
  missionId: string;
  missionCode: string;
  campaignId: AnnihilationCampaignId;
  choiceId: string;
  code: string;
  title: BilingualText;
  summary: BilingualText;
  consequenceTag: BilingualText;
  honorDelta: number;
  effects: CampaignDecisionEffects;
  decidedAt: number;
}

export interface CampaignProgressState {
  version: 1 | 2;
  missions: Record<string, MissionCompletionRecord>;
  decisions?: Record<string, CampaignDecisionRecord>;
}

function createEmptyProgress(): CampaignProgressState {
  return { version: 2, missions: {}, decisions: {} };
}

export function migrateCampaignProgress(raw: unknown): CampaignProgressState {
  if (!raw || typeof raw !== 'object') return createEmptyProgress();
  const obj = raw as {
    version?: number;
    missions?: Record<string, MissionCompletionRecord>;
    decisions?: Record<string, CampaignDecisionRecord>;
  };
  if (!obj.missions || typeof obj.missions !== 'object') return createEmptyProgress();
  const decisions: Record<string, CampaignDecisionRecord> =
    obj.decisions && typeof obj.decisions === 'object' ? { ...obj.decisions } : {};
  return {
    version: 2,
    missions: { ...obj.missions },
    decisions,
  };
}

export function loadCampaignProgress(): CampaignProgressState {
  if (typeof window === 'undefined') return createEmptyProgress();
  try {
    const raw = window.localStorage.getItem(CAMPAIGN_PROGRESS_KEY);
    if (!raw) return createEmptyProgress();
    const parsed = JSON.parse(raw);
    return migrateCampaignProgress(parsed);
  } catch {
    return createEmptyProgress();
  }
}

export function saveCampaignProgress(progress: CampaignProgressState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(CAMPAIGN_PROGRESS_KEY, JSON.stringify(progress));
  } catch {
    // Ignore storage quota or private mode restrictions
  }
}

export function isMissionUnlocked(
  missionId: string,
  progress?: CampaignProgressState
): boolean {
  const mission = getMissionById(missionId);
  if (!mission) return false;
  if (mission.order <= 1) return true;
  const campaign = getCampaignById(mission.campaignId);
  if (!campaign) return false;
  const prevMission = campaign.missions.find((m) => m.order === mission.order - 1);
  if (!prevMission) return true;
  const state = progress ?? loadCampaignProgress();
  return Boolean(state.missions[prevMission.id]?.completed);
}

export function recordMissionVictory(
  missionId: string,
  difficulty: AiDifficulty,
  durationSec: number,
  currentProgress?: CampaignProgressState
): CampaignProgressState {
  const base: CampaignProgressState = currentProgress
    ? {
        version: 2,
        missions: { ...currentProgress.missions },
        decisions: { ...(currentProgress.decisions ?? {}) },
      }
    : loadCampaignProgress();
  const prev = base.missions[missionId];
  const safeDuration = Math.max(1, Math.round(durationSec));
  const bestDifficulty =
    prev && DIFFICULTY_RANK[prev.bestDifficulty] > DIFFICULTY_RANK[difficulty]
      ? prev.bestDifficulty
      : difficulty;
  const bestTimeSec =
    prev && prev.bestTimeSec > 0 ? Math.min(prev.bestTimeSec, safeDuration) : safeDuration;

  base.missions[missionId] = {
    completed: true,
    bestDifficulty,
    bestTimeSec,
    completedAt: Date.now(),
  };

  saveCampaignProgress(base);
  return base;
}

export function recordMissionDecision(
  missionId: string,
  choiceId: string,
  currentProgress?: CampaignProgressState
): CampaignProgressState {
  const mission = getMissionById(missionId);
  const base: CampaignProgressState = currentProgress
    ? {
        version: 2,
        missions: { ...currentProgress.missions },
        decisions: { ...(currentProgress.decisions ?? {}) },
      }
    : loadCampaignProgress();
  if (!mission) return base;
  const option = mission.consequenceChoices.find((c) => c.id === choiceId);
  if (!option) return base;

  const decisions = { ...(base.decisions ?? {}) };
  base.decisions = decisions;
  decisions[missionId] = {
    missionId: mission.id,
    missionCode: mission.code,
    campaignId: mission.campaignId,
    choiceId: option.id,
    code: option.code,
    title: option.title,
    summary: option.summary,
    consequenceTag: option.consequenceTag,
    honorDelta: option.honorDelta,
    effects: { ...option.effects },
    decidedAt: Date.now(),
  };

  saveCampaignProgress(base);
  return base;
}

export function getCampaignDecisions(
  campaignId: AnnihilationCampaignId,
  progress?: CampaignProgressState
): CampaignDecisionRecord[] {
  const campaign = getCampaignById(campaignId);
  if (!campaign) return [];
  const state = progress ?? loadCampaignProgress();
  const out: CampaignDecisionRecord[] = [];
  for (const m of campaign.missions) {
    const rec = state.decisions?.[m.id];
    if (rec) out.push(rec);
  }
  return out;
}

export function computeCampaignConsequenceMods(
  campaignId: AnnihilationCampaignId,
  beforeMissionOrder: number,
  progress?: CampaignProgressState
): CampaignMissionConsequenceMods {
  const campaign = getCampaignById(campaignId);
  const state = progress ?? loadCampaignProgress();
  const mods: CampaignMissionConsequenceMods = {
    reqBonus: 0,
    munitionsBonus: 0,
    fuelBonus: 0,
    extraInfantry: 0,
    extraArmor: 0,
    extraNaval: 0,
    extraAir: 0,
    enemyFortDelta: 0,
    bridgePreDamaged: false,
    activeSummary: [],
  };
  if (!campaign) return mods;

  for (const m of campaign.missions) {
    if (m.order >= beforeMissionOrder) continue;
    const dec = state.decisions?.[m.id];
    if (!dec) continue;
    const e = dec.effects;
    mods.reqBonus = (mods.reqBonus ?? 0) + (e.reqBonus ?? 0);
    mods.munitionsBonus = (mods.munitionsBonus ?? 0) + (e.munitionsBonus ?? 0);
    mods.fuelBonus = (mods.fuelBonus ?? 0) + (e.fuelBonus ?? 0);
    mods.extraInfantry = (mods.extraInfantry ?? 0) + (e.extraInfantry ?? 0);
    mods.extraArmor = (mods.extraArmor ?? 0) + (e.extraArmor ?? 0);
    mods.extraNaval = (mods.extraNaval ?? 0) + (e.extraNaval ?? 0);
    mods.extraAir = (mods.extraAir ?? 0) + (e.extraAir ?? 0);
    mods.enemyFortDelta = (mods.enemyFortDelta ?? 0) + (e.enemyFortDelta ?? 0);
    if (e.bridgePreDamaged) mods.bridgePreDamaged = true;
    mods.activeSummary?.push({
      en: `${dec.missionCode}: ${dec.title.en} (${dec.consequenceTag.en})`,
      th: `${dec.missionCode}: ${dec.title.th} (${dec.consequenceTag.th})`,
    });
  }

  // Keep bonuses bounded so late-campaign missions remain challenging & balanced
  mods.reqBonus = Math.min(260, mods.reqBonus ?? 0);
  mods.munitionsBonus = Math.min(180, mods.munitionsBonus ?? 0);
  mods.fuelBonus = Math.min(140, mods.fuelBonus ?? 0);
  mods.extraInfantry = Math.min(3, mods.extraInfantry ?? 0);
  mods.extraArmor = Math.min(2, mods.extraArmor ?? 0);
  mods.extraNaval = Math.min(2, mods.extraNaval ?? 0);
  mods.extraAir = Math.min(2, mods.extraAir ?? 0);
  mods.enemyFortDelta = Math.max(-2, Math.min(2, mods.enemyFortDelta ?? 0));

  return mods;
}

export interface CampaignEndingSummary {
  tier: CampaignEndingTier;
  ending: CampaignEndingDef;
  honorScore: number;
  decidedCount: number;
  completedCount: number;
  totalMissions: number;
  isFinalized: boolean;
}

export function getCampaignEnding(
  campaignId: AnnihilationCampaignId,
  progress?: CampaignProgressState
): CampaignEndingSummary {
  const state = progress ?? loadCampaignProgress();
  const decisions = getCampaignDecisions(campaignId, state);
  const { completed, total } = getCampaignCompletionCount(campaignId, state);
  const honorScore = decisions.reduce((acc, d) => acc + d.honorDelta, 0);

  let tier: CampaignEndingTier = 'pragmatic';
  if (honorScore >= 2) tier = 'heroic';
  else if (honorScore <= -2) tier = 'iron_fist';

  const ending = CAMPAIGN_ENDINGS[campaignId][tier];
  return {
    tier,
    ending,
    honorScore,
    decidedCount: decisions.length,
    completedCount: completed,
    totalMissions: total,
    isFinalized: completed >= total && total > 0,
  };
}

export function getCampaignCompletionCount(
  campaignId: AnnihilationCampaignId,
  progress?: CampaignProgressState
): { completed: number; total: number } {
  const campaign = ANNIHILATION_CAMPAIGNS.find((c) => c.id === campaignId);
  if (!campaign) return { completed: 0, total: 0 };
  const state = progress ?? loadCampaignProgress();
  const completed = campaign.missions.filter((m) => Boolean(state.missions[m.id]?.completed)).length;
  return { completed, total: campaign.missions.length };
}

export function clearCampaignProgress(): CampaignProgressState {
  const empty = createEmptyProgress();
  saveCampaignProgress(empty);
  return empty;
}
