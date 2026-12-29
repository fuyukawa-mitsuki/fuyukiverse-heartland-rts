import type { AnnihilationCampaignId } from '../engine/tactical/tacticalTypes';
import type { AiDifficulty } from '../store/gameStore';
import { ANNIHILATION_CAMPAIGNS, getCampaignById, getMissionById } from '../data/annihilationCampaigns';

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

export interface CampaignProgressState {
  version: 1;
  missions: Record<string, MissionCompletionRecord>;
}

function createEmptyProgress(): CampaignProgressState {
  return { version: 1, missions: {} };
}

export function loadCampaignProgress(): CampaignProgressState {
  if (typeof window === 'undefined') return createEmptyProgress();
  try {
    const raw = window.localStorage.getItem(CAMPAIGN_PROGRESS_KEY);
    if (!raw) return createEmptyProgress();
    const parsed = JSON.parse(raw) as Partial<CampaignProgressState>;
    if (!parsed || typeof parsed.missions !== 'object' || parsed.missions === null) {
      return createEmptyProgress();
    }
    return {
      version: 1,
      missions: { ...parsed.missions },
    };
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
  const base = currentProgress ? { version: 1 as const, missions: { ...currentProgress.missions } } : loadCampaignProgress();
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
