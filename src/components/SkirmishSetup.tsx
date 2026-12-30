import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpRight,
  CheckCircle2,
  Crosshair,
  Flag,
  FolderOpen,
  Lock,
  Radio,
  Search,
  Shield,
  Skull,
  Swords,
} from 'lucide-react';
import { FACTIONS, FactionId, PLAYABLE_FACTIONS } from '../data/factions';
import { getBuildingSpriteUrl, getUnitSpriteUrl } from '../data/factionSprites';
import {
  ANNIHILATION_CAMPAIGNS,
  AnnihilationMissionDef,
  buildMissionBattleConfig,
} from '../data/annihilationCampaigns';
import { BiomeType } from '../data/worldMap';
import { UI_STRINGS, tText } from '../data/i18n';
import { TACTICAL_I18N } from '../data/tacticalI18n';
import type { AnnihilationCampaignId, TacticalVictoryMode } from '../engine/tactical/tacticalTypes';
import {
  getCampaignCompletionCount,
  isMissionUnlocked,
  loadCampaignProgress,
} from '../services/campaignProgressService';
import { listTacticalSaves, loadTacticalBattle } from '../services/tacticalSaveService';
import { AiDifficulty, TacticalMapPreset, useGameStore } from '../store/gameStore';
import { audioService } from '../services/audioService';

const BIOMES: BiomeType[] = ['plains', 'urban', 'steppe', 'desert', 'mountain', 'jungle', 'snow'];
const DIFFICULTIES: AiDifficulty[] = ['recruit', 'commander', 'marshal'];
const MAP_PRESETS: TacticalMapPreset[] = [
  'standard',
  'river_crossing',
  'urban_fortress',
  'open_steppe',
  'mountain_pass',
];

function getVictoryModeBadgeKey(mode: TacticalVictoryMode): string {
  switch (mode) {
    case 'victory_tower':
      return 'annihilation.victoryMode.victory_tower';
    case 'annihilation':
      return 'annihilation.victoryMode.annihilation';
    case 'destroy_hq':
      return 'annihilation.victoryMode.destroy_hq';
    case 'hold_the_line':
      return 'annihilation.victoryMode.hold_the_line';
    case 'destroy_structures':
      return 'annihilation.victoryMode.destroy_structures';
    default:
      return 'annihilation.victoryMode.victory_tower';
  }
}

export const SkirmishSetup: React.FC = () => {
  const {
    lang,
    aiDifficulty: storeDiff,
    setAiDifficulty,
    annihilationHubTab,
    setAnnihilationHubTab,
    goToScreen,
    startSkirmishBattle,
    startAnnihilationMission,
    resumeSavedTacticalBattle,
  } = useGameStore();

  const savedBattles = useMemo(() => listTacticalSaves(), []);

  // Campaign tab state
  const [selectedCampaignId, setSelectedCampaignId] = useState<AnnihilationCampaignId>('imperial');
  const progress = useMemo(() => loadCampaignProgress(), []);
  const activeCampaign = useMemo(
    () => ANNIHILATION_CAMPAIGNS.find((c) => c.id === selectedCampaignId) ?? ANNIHILATION_CAMPAIGNS[0],
    [selectedCampaignId]
  );

  const defaultMissionForCampaign = (cid: AnnihilationCampaignId): AnnihilationMissionDef => {
    const camp = ANNIHILATION_CAMPAIGNS.find((c) => c.id === cid) ?? ANNIHILATION_CAMPAIGNS[0];
    // Highlight the latest unlocked uncompleted mission, else mission 1
    const nextUnfinished = camp.missions.find(
      (m) => isMissionUnlocked(m.id, progress) && !progress.missions[m.id]?.completed
    );
    return nextUnfinished ?? camp.missions[0];
  };

  const [selectedMissionId, setSelectedMissionId] = useState<string>(() =>
    defaultMissionForCampaign('imperial').id
  );
  const selectedMission = useMemo(
    () =>
      activeCampaign.missions.find((m) => m.id === selectedMissionId) ?? activeCampaign.missions[0],
    [activeCampaign, selectedMissionId]
  );
  const [missionDiff, setMissionDiff] = useState<AiDifficulty>(
    selectedMission.recommendedDifficulty
  );

  // Skirmish tab state
  const [playerFac, setPlayerFac] = useState<FactionId>('CHI');
  const [enemyFac, setEnemyFac] = useState<FactionId>('JPN');
  const [biome, setBiome] = useState<BiomeType>('steppe');
  const [difficulty, setDifficulty] = useState<AiDifficulty>(storeDiff);
  const [mapPreset, setMapPreset] = useState<TacticalMapPreset>('standard');
  const [victoryMode, setVictoryMode] = useState<'victory_tower' | 'annihilation'>('victory_tower');
  const [searchQuery, setSearchQuery] = useState('');

  const tTac = (key: string) => TACTICAL_I18N[lang][key] ?? TACTICAL_I18N.en[key] ?? key;

  const filteredFactions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return PLAYABLE_FACTIONS;
    return PLAYABLE_FACTIONS.filter((fid) => {
      const f = FACTIONS[fid];
      return (
        fid.toLowerCase().includes(q) ||
        f.shortName.en.toLowerCase().includes(q) ||
        f.shortName.th.toLowerCase().includes(q) ||
        f.name.en.toLowerCase().includes(q)
      );
    });
  }, [searchQuery]);

  const handleSelectCampaign = (cid: AnnihilationCampaignId) => {
    audioService.playClick();
    setSelectedCampaignId(cid);
    const mission = defaultMissionForCampaign(cid);
    setSelectedMissionId(mission.id);
    setMissionDiff(mission.recommendedDifficulty);
  };

  const handleSelectMission = (mission: AnnihilationMissionDef) => {
    audioService.playClick();
    setSelectedMissionId(mission.id);
    setMissionDiff(mission.recommendedDifficulty);
  };

  const selectedUnlocked = isMissionUnlocked(selectedMission.id, progress);
  const selectedRecord = progress.missions[selectedMission.id];
  const playerFactionDef = FACTIONS[selectedMission.playerFaction];
  const enemyFactionDef = FACTIONS[selectedMission.enemyFaction];

  return (
    <div className="h-[100dvh] w-full bg-[#F4F2EC] text-[#111111] flex flex-col overflow-hidden safe-pad">
      {/* Top Swiss Editorial Bar + Mode Switcher */}
      <header className="shrink-0 border-b-2 border-[#111111] bg-[#FAFAF7] flex flex-wrap sm:flex-nowrap items-stretch justify-between">
        <div className="flex items-stretch min-w-0">
          <button
            onClick={() => {
              audioService.playClick();
              goToScreen('title');
            }}
            className="px-3 sm:px-4 h-12 border-r border-[#111111] hover:bg-[#111111] hover:text-[#FAFAF7] flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>{tText(UI_STRINGS.back, lang)}</span>
          </button>
          <div className="px-3 sm:px-4 h-12 flex items-center gap-2.5 min-w-0">
            <span className="font-mono-num text-[10px] font-black px-1.5 py-0.5 bg-[#D92B2B] text-[#FAFAF7] shrink-0">
              MODE 02
            </span>
            <h1 className="font-display text-xs sm:text-sm font-black uppercase tracking-[0.08em] truncate">
              {tTac('annihilation.hubTitle')}
            </h1>
          </div>
        </div>

        {/* 2-Tab Top Switcher: 01 // CAMPAIGN | 02 // SKIRMISH */}
        <div className="w-full sm:w-auto flex items-stretch border-t sm:border-t-0 sm:border-l-2 border-[#111111] divide-x-2 divide-[#111111]">
          <button
            type="button"
            data-testid="annihilation-tab-campaign"
            onClick={() => {
              audioService.playClick();
              setAnnihilationHubTab('campaign');
            }}
            className={`flex-1 sm:flex-none px-4 py-2.5 sm:py-0 sm:h-12 font-mono-num text-[11px] font-black uppercase tracking-wider flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
              annihilationHubTab === 'campaign'
                ? 'bg-[#111111] text-[#FAFAF7]'
                : 'bg-[#F4F2EC] text-[#111111] hover:bg-[#E8E4DA]'
            }`}
          >
            <Flag className="w-3.5 h-3.5" />
            <span>{tTac('annihilation.tab.campaign')}</span>
          </button>
          <button
            type="button"
            data-testid="annihilation-tab-skirmish"
            onClick={() => {
              audioService.playClick();
              setAnnihilationHubTab('skirmish');
            }}
            className={`flex-1 sm:flex-none px-4 py-2.5 sm:py-0 sm:h-12 font-mono-num text-[11px] font-black uppercase tracking-wider flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
              annihilationHubTab === 'skirmish'
                ? 'bg-[#111111] text-[#FAFAF7]'
                : 'bg-[#F4F2EC] text-[#111111] hover:bg-[#E8E4DA]'
            }`}
          >
            <Swords className="w-3.5 h-3.5" />
            <span>{tTac('annihilation.tab.skirmish')}</span>
          </button>
        </div>
      </header>

      {/* Saved Mid-Battle Resume Strip (shown when tactical saves exist) */}
      {savedBattles.length > 0 && (
        <div className="shrink-0 border-b-2 border-[#111111] bg-[#111111] text-[#FAFAF7] px-3 sm:px-5 py-2 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-mono-num text-[10px] sm:text-[11px] font-bold uppercase">
            <FolderOpen className="w-3.5 h-3.5 text-[#F59E0B] shrink-0" />
            <span>{tTac('tactical.resumeSaved')}:</span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {savedBattles.slice(0, 3).map((meta) => (
              <button
                key={meta.id}
                type="button"
                data-testid={`skirmish-resume-${meta.id}`}
                onClick={() => {
                  const loaded = loadTacticalBattle(meta.id);
                  if (loaded) {
                    audioService.playOrder();
                    resumeSavedTacticalBattle(loaded.state);
                  }
                }}
                className="px-2.5 py-1 border border-[#FAFAF7] bg-[#1B3B6F] hover:bg-[#D92B2B] text-[#FAFAF7] font-mono-num text-[10px] font-black uppercase cursor-pointer transition-colors"
              >
                {meta.isQuickSave ? 'F9' : meta.id.toUpperCase()} · {meta.playerFaction} VS {meta.enemyFaction}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <main className="flex-1 min-h-0 flex items-start justify-center p-3 md:p-5 overflow-y-auto safe-pb">
        {annihilationHubTab === 'campaign' ? (
          /* ======================== TAB 1: CAMPAIGN (3 SECTIONS x 5 MISSIONS) ======================== */
          <div className="w-full max-w-5xl border-2 border-[#111111] bg-[#FAFAF7]">
            {/* 3 Campaign Section Selector Strip */}
            <div className="grid grid-cols-1 md:grid-cols-3 border-b-2 border-[#111111] divide-y md:divide-y-0 md:divide-x-2 divide-[#111111]">
              {ANNIHILATION_CAMPAIGNS.map((camp) => {
                const isActive = camp.id === activeCampaign.id;
                const { completed, total } = getCampaignCompletionCount(camp.id, progress);
                return (
                  <button
                    key={camp.id}
                    type="button"
                    data-testid={`campaign-section-${camp.id}`}
                    onClick={() => handleSelectCampaign(camp.id)}
                    className={`p-3.5 text-left transition-colors cursor-pointer flex flex-col justify-between ${
                      isActive
                        ? 'bg-[#111111] text-[#FAFAF7]'
                        : 'bg-[#F4F2EC] text-[#111111] hover:bg-[#E8E4DA]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <div className="flex items-center gap-2">
                        <span
                          className="w-3 h-3 border border-current shrink-0"
                          style={{ backgroundColor: camp.accentColor }}
                        />
                        <span className="font-mono-num text-[10px] font-black uppercase tracking-[0.14em] opacity-80">
                          SECTION 0{camp.order} // {camp.factionId}
                        </span>
                      </div>
                      <span
                        className={`font-mono-num text-[10px] font-black px-1.5 py-0.5 border ${
                          isActive
                            ? 'border-[#FAFAF7]/40 bg-[#FAFAF7]/10 text-[#FAFAF7]'
                            : 'border-[#111111] bg-[#FAFAF7] text-[#111111]'
                        }`}
                      >
                        {completed} / {total}
                      </span>
                    </div>
                    <div className="font-display text-base font-black uppercase tracking-tight">
                      {tText(camp.title, lang)}
                    </div>
                    <div className="text-[11px] opacity-75 truncate mt-0.5">
                      {tText(camp.subtitle, lang)}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Campaign Overview Strip */}
            <div className="px-4 py-2.5 border-b-2 border-[#111111] bg-[#F4F2EC] flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-[#333333] font-medium">
                {tText(activeCampaign.overview, lang)}
              </p>
              <span className="font-mono-num text-[10px] font-bold uppercase tracking-wider text-[#525252]">
                {tText(activeCampaign.motto, lang)}
              </span>
            </div>

            {/* 2-Column Mission List (Left) + Mission Intelligence Briefing (Right) */}
            <div className="grid grid-cols-1 lg:grid-cols-12 divide-y-2 lg:divide-y-0 lg:divide-x-2 divide-[#111111]">
              {/* Left 5 Cols: 5 Sequential Mission Cards */}
              <div className="lg:col-span-5 divide-y divide-[#111111] bg-[#F4F2EC]">
                {activeCampaign.missions.map((mission) => {
                  const unlocked = isMissionUnlocked(mission.id, progress);
                  const record = progress.missions[mission.id];
                  const isSelected = mission.id === selectedMission.id;
                  return (
                    <button
                      key={mission.id}
                      type="button"
                      data-testid={`mission-card-${mission.id}`}
                      onClick={() => handleSelectMission(mission)}
                      className={`w-full p-3.5 text-left transition-colors cursor-pointer flex items-start justify-between gap-2.5 ${
                        isSelected
                          ? 'bg-[#111111] text-[#FAFAF7]'
                          : unlocked
                            ? 'bg-[#FAFAF7] hover:bg-[#E8E4DA] text-[#111111]'
                            : 'bg-[#EBE8DF] text-[#525252] hover:bg-[#E2DFD5]'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 mb-1">
                          <span
                            className={`font-mono-num text-[10px] font-black px-1.5 py-0.5 ${
                              isSelected
                                ? 'bg-[#D92B2B] text-[#FAFAF7]'
                                : unlocked
                                  ? 'bg-[#111111] text-[#FAFAF7]'
                                  : 'bg-[#525252]/25 text-[#525252]'
                            }`}
                          >
                            {mission.code}
                          </span>
                          <span className="font-mono-num text-[9px] font-bold uppercase tracking-wider opacity-75 truncate">
                            {tTac(getVictoryModeBadgeKey(mission.victoryMode))}
                          </span>
                        </div>
                        <div className="font-display text-sm font-black uppercase leading-tight truncate">
                          {tText(mission.title, lang)}
                        </div>
                        <div className="font-mono-num text-[10px] opacity-75 mt-0.5 truncate">
                          {mission.playerFaction} VS {mission.enemyFaction} · {tText(UI_STRINGS.biomes[mission.biome], lang)}
                        </div>
                      </div>
                      <div className="shrink-0 flex flex-col items-end gap-1">
                        {record?.completed ? (
                          <>
                            <CheckCircle2 className="w-4 h-4 text-[#22C55E]" />
                            <span className="font-mono-num text-[9px] font-black uppercase px-1 bg-[#22C55E]/20 text-[#15803D]">
                              {tTac(`tactical.difficulty.${record.bestDifficulty}`)}
                            </span>
                          </>
                        ) : !unlocked ? (
                          <Lock className="w-4 h-4 opacity-60" />
                        ) : (
                          <span className="font-mono-num text-[9px] font-black uppercase px-1.5 py-0.5 border border-current opacity-80">
                            {tTac(`tactical.difficulty.${mission.recommendedDifficulty}`)}
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Right 7 Cols: Mission Intelligence Briefing + Launch CTA */}
              <div className="lg:col-span-7 p-4 md:p-5 flex flex-col justify-between bg-[#FAFAF7] gap-4">
                <div className="space-y-3.5">
                  <div className="flex items-start justify-between gap-3 border-b-2 border-[#111111] pb-3">
                    <div>
                      <div className="font-mono-num text-[10px] font-black uppercase tracking-[0.16em] text-[#D92B2B]">
                        {selectedMission.code} // {tText(selectedMission.theater, lang)}
                      </div>
                      <h2 className="font-display text-xl md:text-2xl font-black uppercase tracking-tight mt-0.5">
                        {tText(selectedMission.title, lang)}
                      </h2>
                      <div className="font-mono-num text-[11px] text-[#525252] mt-0.5">
                        {lang === 'th' ? 'ผู้บัญชาการข้าศึก' : 'HOSTILE COMMAND'}:{' '}
                        <span className="font-bold text-[#111111]">
                          {tText(selectedMission.enemyCommander, lang)}
                        </span>
                      </div>
                    </div>
                    <div className="font-mono-num text-right shrink-0">
                      <div className="text-[10px] font-black px-2 py-0.5 bg-[#1B3B6F] text-[#FAFAF7]">
                        {tTac(getVictoryModeBadgeKey(selectedMission.victoryMode))}
                      </div>
                      <div className="text-[10px] text-[#525252] mt-1 uppercase">
                        {tText(UI_STRINGS.biomes[selectedMission.biome], lang)} · {tTac(`tactical.mapPreset.${selectedMission.mapPreset}`)}
                      </div>
                    </div>
                  </div>

                  {/* Faction Force Visual Preview */}
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="border border-[#111111] bg-[#F4F2EC] p-2.5 flex items-center gap-2.5">
                      <img
                        src={getUnitSpriteUrl(selectedMission.playerFaction, 'medium_tank')}
                        alt={selectedMission.playerFaction}
                        className="w-12 h-12 object-contain bg-[#FAFAF7] border border-[#111111] p-1 shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="font-mono-num text-[9px] font-black uppercase text-[#1B3B6F]">
                          {lang === 'th' ? 'กองกำลังของคุณ' : 'YOUR FORCE'} ({selectedMission.playerFaction})
                        </div>
                        <div className="font-display text-xs font-black uppercase truncate">
                          {tText(playerFactionDef.shortName, lang)}
                        </div>
                        <div className="font-mono-num text-[10px] text-[#525252]">
                          INF:{selectedMission.playerStartingForce.infantry} ARM:{selectedMission.playerStartingForce.armor} ART:{selectedMission.playerStartingForce.artillery}
                        </div>
                      </div>
                    </div>

                    <div className="border border-[#111111] bg-[#F4F2EC] p-2.5 flex items-center gap-2.5">
                      <img
                        src={getBuildingSpriteUrl(selectedMission.enemyFaction, 'hq')}
                        alt={selectedMission.enemyFaction}
                        className="w-12 h-12 object-contain bg-[#FAFAF7] border border-[#111111] p-1 shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="font-mono-num text-[9px] font-black uppercase text-[#D92B2B]">
                          {lang === 'th' ? 'กองกำลังข้าศึก' : 'HOSTILE FORCE'} ({selectedMission.enemyFaction})
                        </div>
                        <div className="font-display text-xs font-black uppercase truncate">
                          {tText(enemyFactionDef.shortName, lang)}
                        </div>
                        <div className="font-mono-num text-[10px] text-[#525252]">
                          INF:{selectedMission.enemyStartingForce.infantry} ARM:{selectedMission.enemyStartingForce.armor} ART:{selectedMission.enemyStartingForce.artillery}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Intelligence Briefing */}
                  <p className="text-xs md:text-sm text-[#222222] leading-relaxed border-l-4 border-[#111111] pl-3">
                    {tText(selectedMission.briefing, lang)}
                  </p>

                  {/* Primary Objective Box */}
                  <div className="border-2 border-[#111111] bg-[#F4F2EC] p-3">
                    <div className="font-mono-num text-[10px] font-black uppercase tracking-[0.14em] text-[#1B3B6F] flex items-center gap-1.5 mb-1">
                      <Crosshair className="w-3.5 h-3.5" />
                      <span>{lang === 'th' ? 'ภารกิจหลักเพื่อชัยชนะ' : 'PRIMARY VICTORY OBJECTIVE'}</span>
                    </div>
                    <div className="text-xs font-bold text-[#111111]">
                      {tText(selectedMission.objectiveSummary, lang)}
                    </div>
                    {selectedRecord?.completed && (
                      <div className="font-mono-num text-[10px] text-[#15803D] font-bold mt-1.5">
                        ✓ {tTac('annihilation.campaign.cleared')} · {tTac(`tactical.difficulty.${selectedRecord.bestDifficulty}`)} ·{' '}
                        {Math.floor(selectedRecord.bestTimeSec / 60)}:
                        {String(selectedRecord.bestTimeSec % 60).padStart(2, '0')}
                      </div>
                    )}
                  </div>

                  {/* Mission AI Difficulty Selector */}
                  <div>
                    <div className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#525252] mb-1.5">
                      {tTac('tactical.difficulty.label')} ({lang === 'th' ? 'แนะนำ' : 'RECOMMENDED'}:{' '}
                      {tTac(`tactical.difficulty.${selectedMission.recommendedDifficulty}`)})
                    </div>
                    <div className="grid grid-cols-3 border border-[#111111] divide-x divide-[#111111]">
                      {DIFFICULTIES.map((diff) => (
                        <button
                          key={diff}
                          type="button"
                          onClick={() => {
                            audioService.playClick();
                            setMissionDiff(diff);
                            setAiDifficulty(diff);
                          }}
                          className={`py-2 font-mono-num text-[11px] font-black uppercase cursor-pointer transition-colors ${
                            missionDiff === diff
                              ? 'bg-[#D92B2B] text-[#FAFAF7]'
                              : 'bg-[#F4F2EC] hover:bg-[#E8E4DA]'
                          }`}
                        >
                          {tTac(`tactical.difficulty.${diff}`)}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Deploy Mission CTA */}
                <button
                  type="button"
                  data-testid="deploy-mission-btn"
                  disabled={!selectedUnlocked}
                  onClick={() => {
                    if (!selectedUnlocked) return;
                    audioService.playOrder();
                    const cfg = buildMissionBattleConfig(selectedMission, missionDiff);
                    startAnnihilationMission(cfg);
                  }}
                  className="w-full py-3.5 border-2 border-[#111111] bg-[#D92B2B] hover:bg-[#111111] disabled:bg-[#9CA3AF] disabled:cursor-not-allowed text-[#FAFAF7] font-display text-sm font-black uppercase tracking-[0.12em] flex items-center justify-center gap-2 cursor-pointer transition-colors"
                >
                  {selectedUnlocked ? (
                    <>
                      <span>
                        {tTac('annihilation.campaign.deploy')} — {selectedMission.code}
                      </span>
                      <ArrowUpRight className="w-4 h-4" />
                    </>
                  ) : (
                    <>
                      <Lock className="w-4 h-4" />
                      <span>{tTac('annihilation.campaign.locked')}</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        ) : (
          /* ======================== TAB 2: SKIRMISH (54 NATIONS + 2 VICTORY MODES) ======================== */
          <div className="w-full max-w-4xl border-2 border-[#111111] bg-[#FAFAF7]">
            {/* Nation Search Bar */}
            <div className="px-4 py-2.5 border-b-2 border-[#111111] bg-[#F4F2EC] flex items-center gap-2">
              <Search className="w-4 h-4 text-[#525252] shrink-0" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={tTac('tactical.skirmish.searchNations')}
                aria-label="Search nations"
                className="w-full bg-transparent text-xs font-mono-num focus:outline-none placeholder:text-[#525252]"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="font-mono-num text-[10px] font-bold uppercase text-[#D92B2B] cursor-pointer"
                >
                  CLEAR
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x-2 divide-[#111111]">
              <div className="p-4">
                <div className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#1B3B6F] mb-2">
                  01 // {lang === 'th' ? 'ฝ่ายของคุณ' : 'PLAYER FORCE'} ({filteredFactions.length})
                </div>
                <div className="divide-y divide-[#111111] border border-[#111111] max-h-48 overflow-y-auto">
                  {filteredFactions.map((fid) => (
                    <button
                      key={fid}
                      type="button"
                      onClick={() => {
                        audioService.playClick();
                        setPlayerFac(fid);
                        if (fid === enemyFac) {
                          setEnemyFac(PLAYABLE_FACTIONS.find((x) => x !== fid) ?? 'RUS');
                        }
                      }}
                      className={`w-full text-left px-3 py-2 text-xs font-bold uppercase flex items-center gap-2.5 cursor-pointer transition-colors ${
                        playerFac === fid
                          ? 'bg-[#111111] text-[#FAFAF7]'
                          : 'bg-[#F4F2EC] hover:bg-[#E8E4DA]'
                      }`}
                    >
                      <span
                        className="w-3 h-3 border border-current shrink-0"
                        style={{ backgroundColor: FACTIONS[fid].color }}
                      />
                      <span className="font-mono-num opacity-65">{fid}</span>
                      <span className="truncate">{tText(FACTIONS[fid].shortName, lang)}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="p-4">
                <div className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#D92B2B] mb-2">
                  02 // {lang === 'th' ? 'ฝ่ายศัตรู (AI)' : 'HOSTILE FORCE (AI)'}
                </div>
                <div className="divide-y divide-[#111111] border border-[#111111] max-h-48 overflow-y-auto">
                  {filteredFactions.map((fid) => (
                    <button
                      key={fid}
                      type="button"
                      disabled={fid === playerFac}
                      onClick={() => {
                        audioService.playClick();
                        setEnemyFac(fid);
                      }}
                      className={`w-full text-left px-3 py-2 text-xs font-bold uppercase flex items-center gap-2.5 cursor-pointer disabled:opacity-25 transition-colors ${
                        enemyFac === fid
                          ? 'bg-[#D92B2B] text-[#FAFAF7]'
                          : 'bg-[#F4F2EC] hover:bg-[#E8E4DA]'
                      }`}
                    >
                      <span
                        className="w-3 h-3 border border-current shrink-0"
                        style={{ backgroundColor: FACTIONS[fid].color }}
                      />
                      <span className="font-mono-num opacity-65">{fid}</span>
                      <span className="truncate">{tText(FACTIONS[fid].shortName, lang)}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* 03 Biome */}
            <div className="p-4 border-t-2 border-[#111111] bg-[#F4F2EC]">
              <div className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#525252] mb-2">
                03 // {tText(UI_STRINGS.province.biome, lang)}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {BIOMES.map((b) => (
                  <button
                    key={b}
                    type="button"
                    onClick={() => {
                      audioService.playClick();
                      setBiome(b);
                    }}
                    className={`px-3 py-1.5 border border-[#111111] text-xs font-bold uppercase cursor-pointer transition-colors ${
                      biome === b ? 'bg-[#111111] text-[#FAFAF7]' : 'bg-[#FAFAF7] hover:bg-[#E8E4DA]'
                    }`}
                  >
                    {tText(UI_STRINGS.biomes[b], lang)}
                  </button>
                ))}
              </div>
            </div>

            {/* 04 Map Preset & 05 AI Difficulty */}
            <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x-2 divide-[#111111] border-t-2 border-[#111111] bg-[#FAFAF7]">
              <div className="p-4">
                <div className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#525252] mb-2">
                  04 // {tTac('tactical.mapPreset.label')}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {MAP_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => {
                        audioService.playClick();
                        setMapPreset(preset);
                      }}
                      className={`px-2.5 py-1.5 border border-[#111111] font-mono-num text-[11px] font-bold uppercase cursor-pointer transition-colors ${
                        mapPreset === preset ? 'bg-[#1B3B6F] text-[#FAFAF7]' : 'bg-[#F4F2EC] hover:bg-[#E8E4DA]'
                      }`}
                    >
                      {tTac(`tactical.mapPreset.${preset}`)}
                    </button>
                  ))}
                </div>
              </div>

              <div className="p-4">
                <div className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#525252] mb-2">
                  05 // {tTac('tactical.difficulty.label')}
                </div>
                <div className="grid grid-cols-3 border border-[#111111] divide-x divide-[#111111]">
                  {DIFFICULTIES.map((diff) => (
                    <button
                      key={diff}
                      type="button"
                      onClick={() => {
                        audioService.playClick();
                        setDifficulty(diff);
                        setAiDifficulty(diff);
                      }}
                      className={`py-2 font-mono-num text-[11px] font-black uppercase cursor-pointer transition-colors ${
                        difficulty === diff ? 'bg-[#D92B2B] text-[#FAFAF7]' : 'bg-[#F4F2EC] hover:bg-[#E8E4DA]'
                      }`}
                    >
                      {tTac(`tactical.difficulty.${diff}`)}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* 06 // VICTORY MODE SELECTOR (Capture Victory Tower vs Annihilation) */}
            <div className="p-4 border-t-2 border-[#111111] bg-[#F4F2EC]">
              <div className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#525252] mb-2.5 flex items-center gap-1.5">
                <Shield className="w-3.5 h-3.5 text-[#111111]" />
                <span>{tTac('annihilation.victoryMode.label')}</span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <button
                  type="button"
                  data-testid="victory-mode-tower"
                  onClick={() => {
                    audioService.playClick();
                    setVictoryMode('victory_tower');
                  }}
                  className={`p-3.5 border-2 border-[#111111] text-left cursor-pointer transition-colors ${
                    victoryMode === 'victory_tower'
                      ? 'bg-[#1B3B6F] text-[#FAFAF7]'
                      : 'bg-[#FAFAF7] text-[#111111] hover:bg-[#E8E4DA]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className="font-display text-sm font-black uppercase tracking-tight flex items-center gap-1.5">
                      <Radio className="w-4 h-4" />
                      <span>{tTac('annihilation.victoryMode.victory_tower')}</span>
                    </span>
                    <span className="font-mono-num text-[10px] font-black px-1.5 py-0.5 border border-current">
                      3 TOWERS · 1,000 VP
                    </span>
                  </div>
                  <p className="text-[11px] opacity-85 leading-snug">
                    {tTac('annihilation.victoryMode.victory_tower.desc')}
                  </p>
                </button>

                <button
                  type="button"
                  data-testid="victory-mode-annihilation"
                  onClick={() => {
                    audioService.playClick();
                    setVictoryMode('annihilation');
                  }}
                  className={`p-3.5 border-2 border-[#111111] text-left cursor-pointer transition-colors ${
                    victoryMode === 'annihilation'
                      ? 'bg-[#D92B2B] text-[#FAFAF7]'
                      : 'bg-[#FAFAF7] text-[#111111] hover:bg-[#E8E4DA]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className="font-display text-sm font-black uppercase tracking-tight flex items-center gap-1.5">
                      <Skull className="w-4 h-4" />
                      <span>{tTac('annihilation.victoryMode.annihilation')}</span>
                    </span>
                    <span className="font-mono-num text-[10px] font-black px-1.5 py-0.5 border border-current">
                      100% WIPE · STRICT FOW
                    </span>
                  </div>
                  <p className="text-[11px] opacity-85 leading-snug">
                    {tTac('annihilation.victoryMode.annihilation.desc')}
                  </p>
                </button>
              </div>
            </div>

            <button
              type="button"
              data-testid="launch-skirmish-btn"
              onClick={() => {
                audioService.playOrder();
                startSkirmishBattle(playerFac, enemyFac, biome, {
                  aiDifficulty: difficulty,
                  mapPreset,
                  victoryMode,
                });
              }}
              className="w-full py-4 border-t-2 border-[#111111] bg-[#D92B2B] hover:bg-[#111111] text-[#FAFAF7] font-display text-sm font-black uppercase tracking-[0.12em] flex items-center justify-center gap-2 cursor-pointer transition-colors"
            >
              <span>
                {tText(UI_STRINGS.battle.enterIsometric, lang)} —{' '}
                {tTac(getVictoryModeBadgeKey(victoryMode))}
              </span>
              <ArrowUpRight className="w-4 h-4" />
            </button>
          </div>
        )}
      </main>
    </div>
  );
};
