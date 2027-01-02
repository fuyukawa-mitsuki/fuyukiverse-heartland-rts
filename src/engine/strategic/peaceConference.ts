import { ALL_FACTION_IDS, FACTIONS, FactionId } from '../../data/factions';
import {
  PROVINCE_BY_ID,
  STATE_BY_ID,
  WORLD_PROVINCES,
  WORLD_STATES,
} from '../../data/worldMap';
import { isCoastalProvince } from './autoResolve';
import {
  PeaceConferenceState,
  PeaceDemand,
  PeaceDemandKind,
  StrategicState,
  relationKey,
} from './types';
import {
  checkCampaignOutcome,
  computeSupplyStatus,
  consolidateProvinceArmies,
  ensureFactionCommandStructure,
  ensureStatesInitialized,
  findNearestFriendlyProvince,
  getArmyTotalBrigades,
  getFastProvinceArray,
  getRelation,
  refreshAllFactionEconomicSnapshots,
  setRelation,
  syncStateControllers,
} from './strategicEngine';

export const CAPITULATION_VP_THRESHOLD = 0.75;
export const TRUCE_DURATION_DAYS = 365;

export interface CoreVpStatus {
  totalCoreVp: number;
  heldCoreVp: number;
  lostRatio: number;
  totalOwnedProvinces: number;
  coreStatesTotal: number;
  coreStatesHeld: number;
}

export interface ClaimLegalityResult {
  legal: boolean;
  reasonEn: string;
  reasonTh: string;
  isTreatyPort?: boolean;
  isContiguous?: boolean;
  isCore?: boolean;
  ownedProvCount?: number;
}

export interface BilateralScoreFactor {
  labelEn: string;
  labelTh: string;
  delta: number;
}

export interface BilateralEvaluationResult {
  accepted: boolean;
  score: number;
  breakdown: BilateralScoreFactor[];
}

export interface PeaceDemandDraft {
  kind: PeaceDemandKind;
  claimant: FactionId;
  targetFaction: FactionId;
  stateId?: string;
  provinceId?: string;
  beneficiaryFaction?: FactionId;
  side?: 'A' | 'B';
}

/**
 * Evaluates how much of a faction's canonical Core Victory Points it currently holds.
 * When `lostRatio >= CAPITULATION_VP_THRESHOLD` (75%) during an active war, the faction capitulates.
 */
export function getFactionCoreVpRatio(state: StrategicState, factionId: FactionId): CoreVpStatus {
  let totalCoreVp = 0;
  let heldCoreVp = 0;
  let totalOwnedProvinces = 0;
  const statesMap = ensureStatesInitialized(state);

  for (let i = 0; i < WORLD_PROVINCES.length; i++) {
    const tpl = WORLD_PROVINCES[i];
    const prov = state.provinces[tpl.id];
    if (!prov) continue;
    if (prov.owner === factionId) {
      totalOwnedProvinces++;
    }
    if (tpl.owner === factionId) {
      const vp = Math.max(1, prov.vp || tpl.vp || 1);
      totalCoreVp += vp;
      if (prov.owner === factionId) {
        heldCoreVp += vp;
      }
    }
  }

  let coreStatesTotal = 0;
  let coreStatesHeld = 0;
  for (let i = 0; i < WORLD_STATES.length; i++) {
    const stTpl = WORLD_STATES[i];
    if (stTpl.owner !== factionId) continue;
    coreStatesTotal++;
    if (statesMap[stTpl.id]?.controller === factionId) {
      coreStatesHeld++;
    }
  }

  const lostRatio = totalCoreVp > 0 ? Math.max(0, Math.min(1, 1 - heldCoreVp / totalCoreVp)) : 1;
  return {
    totalCoreVp,
    heldCoreVp,
    lostRatio,
    totalOwnedProvinces,
    coreStatesTotal,
    coreStatesHeld,
  };
}

/**
 * Returns true if `factionId` owns at least one coastal province (or is already claiming one in `existingDemands`).
 */
export function factionHasCoastalAccess(
  state: StrategicState,
  factionId: FactionId,
  existingDemands: PeaceDemand[] = []
): boolean {
  for (let i = 0; i < WORLD_PROVINCES.length; i++) {
    const tpl = WORLD_PROVINCES[i];
    if (state.provinces[tpl.id]?.owner === factionId && isCoastalProvince(tpl.id)) {
      return true;
    }
  }
  for (const d of existingDemands) {
    if (d.claimant !== factionId) continue;
    if (d.kind === 'take_province' && d.provinceId && isCoastalProvince(d.provinceId)) {
      return true;
    }
    if (d.kind === 'take_state' && d.stateId) {
      const stTpl = STATE_BY_ID.get(d.stateId);
      if (stTpl?.isCoastal) return true;
    }
  }
  return false;
}

function collectClaimantPlannedProvinces(
  state: StrategicState,
  claimant: FactionId,
  existingDemands: PeaceDemand[]
): Set<string> {
  const claimed = new Set<string>();
  for (const d of existingDemands) {
    if (d.claimant !== claimant) continue;
    if (d.kind === 'take_province' && d.provinceId) {
      claimed.add(d.provinceId);
    } else if (d.kind === 'take_state' && d.stateId) {
      const stTpl = STATE_BY_ID.get(d.stateId);
      if (stTpl) {
        for (const pid of stTpl.provinceIds) {
          if (state.provinces[pid]?.owner === d.targetFaction) {
            claimed.add(pid);
          }
        }
      }
    }
  }
  return claimed;
}

/**
 * Strict Anti-Bordergore Legality Validator for Single-Province Claims.
 *
 * Single-province claims are ONLY legal if:
 *   1. Target province is owned by `targetFaction` and not already claimed; AND
 *   2. Either:
 *      (a) It is a Treaty Port / Coastal Hub (`isTreatyPort`, `navalPort >= 2`, or coastal VP >= 3) AND `claimant` has coastal access; OR
 *      (b) It is directly land-contiguous with a province owned by or already claimed by `claimant`; OR
 *      (c) It is `claimant`'s own canonical Core (`tpl.owner === claimant`).
 *
 * Hard-blocks isolated landlocked 1-tile enclaves for BOTH player and AI!
 */
export function isSingleProvinceClaimLegal(
  state: StrategicState,
  claimant: FactionId,
  targetFaction: FactionId,
  provinceId: string,
  existingDemands: PeaceDemand[] = []
): ClaimLegalityResult {
  const tpl = PROVINCE_BY_ID.get(provinceId);
  const prov = state.provinces[provinceId];
  if (!tpl || !prov) {
    return {
      legal: false,
      reasonEn: 'Province does not exist.',
      reasonTh: 'ไม่พบจังหวัดนี้ในแผนที่',
    };
  }
  if (prov.owner !== targetFaction) {
    return {
      legal: false,
      reasonEn: 'Province is not owned by the target nation.',
      reasonTh: 'จังหวัดนี้ไม่ได้อยู่ภายใต้การปกครองของประเทศเป้าหมาย',
    };
  }
  if (claimant === targetFaction) {
    return {
      legal: false,
      reasonEn: 'Cannot claim your own territory.',
      reasonTh: 'ไม่สามารถเรียกร้องดินแดนของตนเองได้',
    };
  }

  for (const d of existingDemands) {
    if (d.kind === 'take_province' && d.provinceId === provinceId) {
      return {
        legal: false,
        reasonEn: 'Province is already claimed in this treaty.',
        reasonTh: 'จังหวัดนี้ถูกเรียกร้องไว้แล้วในสนธิสัญญา',
      };
    }
    if (
      (d.kind === 'take_state' || d.kind === 'return_core' || d.kind === 'liberate') &&
      d.stateId === tpl.stateId &&
      d.targetFaction === targetFaction
    ) {
      return {
        legal: false,
        reasonEn: 'Parent State is already included in a territorial transfer.',
        reasonTh: 'รัฐแม่ของจังหวัดนี้ถูกโอนย้ายทั้งรัฐแล้ว',
      };
    }
  }

  const isCore = tpl.owner === claimant;
  const isPortHub =
    Boolean(tpl.isTreatyPort) ||
    (prov.navalPort ?? 0) >= 2 ||
    (isCoastalProvince(provinceId) && prov.vp >= 3);
  const claimantPlanned = collectClaimantPlannedProvinces(state, claimant, existingDemands);
  let isContiguous = false;
  for (let i = 0; i < tpl.neighbors.length; i++) {
    const nbId = tpl.neighbors[i];
    if (state.provinces[nbId]?.owner === claimant || claimantPlanned.has(nbId)) {
      isContiguous = true;
      break;
    }
  }

  if (isPortHub) {
    const hasCoast = factionHasCoastalAccess(state, claimant, existingDemands);
    if (hasCoast || isContiguous || isCore) {
      return {
        legal: true,
        isTreatyPort: true,
        isContiguous,
        isCore,
        reasonEn: tpl.isTreatyPort
          ? 'Legal Treaty Port claim (coastal naval access verified).'
          : 'Legal Coastal Hub / Port claim.',
        reasonTh: tpl.isTreatyPort
          ? 'อ้างสิทธิ์เมืองท่าสนธิสัญญาได้ถูกต้อง (มีเส้นทางเรือเข้าถึง)'
          : 'อ้างสิทธิ์เมืองท่าชายฝั่งได้ถูกต้อง',
      };
    }
    return {
      legal: false,
      isTreatyPort: true,
      isContiguous: false,
      isCore: false,
      reasonEn: 'Claimant is landlocked and lacks coastal access to hold this Treaty Port.',
      reasonTh: 'ฝ่ายอ้างสิทธิ์ไม่มีทางออกทะเล ไม่สามารถยึดครองเมืองท่าโพ้นทะเลนี้ได้',
    };
  }

  if (isContiguous) {
    return {
      legal: true,
      isTreatyPort: false,
      isContiguous: true,
      isCore,
      reasonEn: 'Legal direct land-contiguous border adjustment.',
      reasonTh: 'ปรับแนวพรมแดนติดกันโดยตรงได้ถูกต้อง',
    };
  }

  if (isCore) {
    return {
      legal: true,
      isTreatyPort: false,
      isContiguous: false,
      isCore: true,
      reasonEn: 'Legal reclamation of national core province.',
      reasonTh: 'ทวงคืนจังหวัดแกนกลางของชาติได้ถูกต้อง',
    };
  }

  return {
    legal: false,
    isTreatyPort: false,
    isContiguous: false,
    isCore: false,
    reasonEn: 'Blocked (Anti-Bordergore): Isolated landlocked single-province enclaves are prohibited. Claim the full State, a Treaty Port, or a contiguous border.',
    reasonTh: 'ถูกบล็อก (กันพรมแดนแหว่ง): ห้ามยึดจังหวัดเดี่ยวที่ไร้พรมแดนติดกันและไม่ใช่เมืองท่า กรุณาอ้างสิทธิ์ทั้งรัฐหรือจังหวัดติดชายแดน',
  };
}

/**
 * Validates whether a State-level transfer (`take_state`) is legal & clean.
 */
export function isStateClaimLegal(
  state: StrategicState,
  claimant: FactionId,
  targetFaction: FactionId,
  stateId: string,
  existingDemands: PeaceDemand[] = []
): ClaimLegalityResult {
  const stTpl = STATE_BY_ID.get(stateId);
  if (!stTpl) {
    return {
      legal: false,
      reasonEn: 'State does not exist.',
      reasonTh: 'ไม่พบรัฐนี้ในแผนที่',
    };
  }
  if (claimant === targetFaction) {
    return {
      legal: false,
      reasonEn: 'Cannot claim your own State.',
      reasonTh: 'ไม่สามารถเรียกร้องรัฐของตนเองได้',
    };
  }

  let ownedProvCount = 0;
  let isCore = stTpl.owner === claimant;
  let isContiguous = false;
  const claimantPlanned = collectClaimantPlannedProvinces(state, claimant, existingDemands);

  for (let i = 0; i < stTpl.provinceIds.length; i++) {
    const pid = stTpl.provinceIds[i];
    const p = state.provinces[pid];
    if (!p || p.owner !== targetFaction) continue;
    ownedProvCount++;
    const pTpl = PROVINCE_BY_ID.get(pid);
    if (!pTpl) continue;
    if (pTpl.owner === claimant) isCore = true;
    if (!isContiguous) {
      for (let k = 0; k < pTpl.neighbors.length; k++) {
        const nbId = pTpl.neighbors[k];
        if (state.provinces[nbId]?.owner === claimant || claimantPlanned.has(nbId)) {
          isContiguous = true;
          break;
        }
      }
    }
  }

  if (ownedProvCount === 0) {
    return {
      legal: false,
      ownedProvCount: 0,
      reasonEn: 'Target faction owns no provinces in this State.',
      reasonTh: 'ฝ่ายเป้าหมายไม่ได้ครอบครองจังหวัดใดในรัฐนี้',
    };
  }

  for (const d of existingDemands) {
    if (
      (d.kind === 'take_state' || d.kind === 'return_core' || d.kind === 'liberate') &&
      d.stateId === stateId &&
      d.targetFaction === targetFaction
    ) {
      return {
        legal: false,
        ownedProvCount,
        reasonEn: 'State is already claimed in this treaty.',
        reasonTh: 'รัฐนี้ถูกเรียกร้องไว้แล้วในสนธิสัญญา',
      };
    }
  }

  const canReachBySea = stTpl.isCoastal && factionHasCoastalAccess(state, claimant, existingDemands);
  if (isContiguous || canReachBySea || isCore) {
    return {
      legal: true,
      ownedProvCount,
      isContiguous,
      isCore,
      reasonEn: isCore
        ? 'Legal reclamation of national core State (50% Peace Point discount).'
        : isContiguous
          ? 'Legal contiguous State annexation.'
          : 'Legal coastal State transfer via naval access.',
      reasonTh: isCore
        ? 'ทวงคืนรัฐแกนกลางของชาติ (ลดค่าคะแนนสันติภาพ 50%)'
        : isContiguous
          ? 'ผนวกทั้งรัฐที่ติดพรมแดนได้ถูกต้อง'
          : 'โอนย้ายรัฐชายฝั่งผ่านเส้นทางเดินเรือได้ถูกต้อง',
    };
  }

  // Allow inland State claims only if claimant has zero contiguous/coastal enemy states left (e.g. coalition partner)
  return {
    legal: true,
    ownedProvCount,
    isContiguous: false,
    isCore: false,
    reasonEn: 'Remote State annexation (+35% Peace Point penalty for non-contiguous territory).',
    reasonTh: 'ผนวกทั้งรัฐห่างไกล (เพิ่มค่าคะแนนสันติภาพ +35% เนื่องจากไม่ติดพรมแดน)',
  };
}

/**
 * Computes Peace Points cost for any Peace Treaty clause.
 */
export function computeDemandCost(state: StrategicState, draft: PeaceDemandDraft): number {
  const statesMap = ensureStatesInitialized(state);
  switch (draft.kind) {
    case 'take_state': {
      const stTpl = draft.stateId ? STATE_BY_ID.get(draft.stateId) : undefined;
      if (!stTpl) return 60;
      let vpSum = 0;
      let ownedCount = 0;
      for (const pid of stTpl.provinceIds) {
        const p = state.provinces[pid];
        if (p && p.owner === draft.targetFaction) {
          vpSum += Math.max(1, p.vp || 1);
          ownedCount++;
        }
      }
      const stRt = statesMap[stTpl.id];
      const indBonus = stRt ? (stRt.civFactories + stRt.milFactories) * 4 : 0;
      const base = 40 + Math.min(35, vpSum) * 6 + Math.min(60, indBonus) + Math.min(30, ownedCount);
      const coreDiscount = stTpl.owner === draft.claimant ? 0.5 : 1.0;
      return Math.max(20, Math.round(base * coreDiscount));
    }
    case 'take_province': {
      const pTpl = draft.provinceId ? PROVINCE_BY_ID.get(draft.provinceId) : undefined;
      const prov = draft.provinceId ? state.provinces[draft.provinceId] : undefined;
      const vp = Math.max(1, prov?.vp ?? pTpl?.vp ?? 1);
      const treatyPortBonus = pTpl?.isTreatyPort ? 15 : 0;
      const coreDiscount = pTpl?.owner === draft.claimant ? 0.5 : 1.0;
      return Math.max(15, Math.round((25 + vp * 5 + treatyPortBonus) * coreDiscount));
    }
    case 'puppet': {
      let targetStates = 0;
      for (const st of Object.values(statesMap)) {
        if (st.controller === draft.targetFaction) targetStates++;
      }
      return Math.min(340, 120 + targetStates * 12);
    }
    case 'liberate':
      return 60;
    case 'return_core':
      return 30;
    case 'war_reparations':
      return 55;
    case 'demilitarize':
      return 45;
    case 'force_bloc':
      return 80;
    default:
      return 50;
  }
}

/**
 * Opens a HOI4-style Capitulation Peace Conference between winning coalition `sideA` and defeated `sideB`.
 */
export function openCapitulationPeaceConference(
  state: StrategicState,
  sideA: FactionId[],
  sideB: FactionId[]
): PeaceConferenceState {
  ensureStatesInitialized(state);
  const winners = Array.from(new Set(sideA)).filter((f) => Boolean(state.factions[f]));
  const losers = Array.from(new Set(sideB)).filter((f) => Boolean(state.factions[f]));

  // Compute War Participation % from state.warScores + occupied loser provinces
  const rawScore: Record<string, number> = {};
  let totalRaw = 0;
  const loserSet = new Set(losers);

  for (const w of winners) {
    let sc = Math.max(25, state.warScores?.[w] ?? 25);
    // Add bonus for holding core provinces of the defeated nations
    for (let i = 0; i < WORLD_PROVINCES.length; i++) {
      const tpl = WORLD_PROVINCES[i];
      if (loserSet.has(tpl.owner) && state.provinces[tpl.id]?.owner === w) {
        sc += 6 + (tpl.vp || 1) * 2;
      }
    }
    rawScore[w] = sc;
    totalRaw += sc;
  }

  // Total conference Peace Point pool scales with defeated territory size (at least 600, up to 2400)
  let loserStateCount = 0;
  for (const st of Object.values(state.states ?? {})) {
    if (loserSet.has(st.controller)) loserStateCount++;
  }
  const totalPool = Math.max(600, Math.min(2600, 420 + loserStateCount * 55));

  const participation: Record<string, number> = {};
  const scoreBudget: Record<string, number> = {};
  const initialBudget: Record<string, number> = {};

  for (const w of winners) {
    const share = totalRaw > 0 ? rawScore[w] / totalRaw : 1 / Math.max(1, winners.length);
    const pct = Math.max(1, Math.round(share * 100));
    const pts = Math.max(140, Math.round(totalPool * share));
    participation[w] = pct;
    scoreBudget[w] = pts;
    initialBudget[w] = pts;
  }
  for (const l of losers) {
    participation[l] = 0;
    scoreBudget[l] = 0;
    initialBudget[l] = 0;
  }

  const primaryWinner = winners[0];
  const primaryLoser = losers[0];
  const loserNameEn = FACTIONS[primaryLoser]?.shortName.en ?? primaryLoser;
  const loserNameTh = FACTIONS[primaryLoser]?.shortName.th ?? primaryLoser;

  const conf: PeaceConferenceState = {
    id: `peace_${state.nextId++}`,
    mode: 'capitulation',
    titleEn: `Peace Conference of ${loserNameEn}`,
    titleTh: `การประชุมสันติภาพแห่ง ${loserNameTh}`,
    round: 1,
    sideA: winners,
    sideB: losers,
    participation,
    scoreBudget,
    initialBudget,
    demands: [],
    passedFactions: [],
    log: [
      {
        round: 1,
        textEn: `${loserNameEn} has capitulated! ${FACTIONS[primaryWinner]?.shortName.en ?? primaryWinner} and coalition allies convene to draft the post-war settlement.`,
        textTh: `${loserNameTh} ยอมจำนนแล้ว! ${FACTIONS[primaryWinner]?.shortName.th ?? primaryWinner} และฝ่ายพันธมิตรเปิดการประชุมร่างสนธิสัญญาสันติภาพหลังสงคราม`,
      },
    ],
  };

  state.activePeaceConference = conf;
  return conf;
}

/**
 * Opens a Mid-War Bilateral Negotiated Peace Treaty between `initiator` and `target`.
 * Supports two-sided give-and-take clauses (Side A demands + Side B concessions).
 */
export function openBilateralPeaceConference(
  state: StrategicState,
  initiator: FactionId,
  target: FactionId
): PeaceConferenceState | null {
  if (initiator === target) return null;
  if (getRelation(state, initiator, target) !== 'war') return null;
  ensureStatesInitialized(state);

  // Gather active war coalition partners for display while keeping initiator & target as lead negotiators
  const sideA: FactionId[] = [initiator];
  const sideB: FactionId[] = [target];

  for (const fid of ALL_FACTION_IDS) {
    if (fid === initiator || fid === target) continue;
    if (!state.factions[fid]) continue;
    if (getRelation(state, fid, initiator) === 'ally' && getRelation(state, fid, target) === 'war') {
      sideA.push(fid);
    } else if (getRelation(state, fid, target) === 'ally' && getRelation(state, fid, initiator) === 'war') {
      sideB.push(fid);
    }
  }

  const participation: Record<string, number> = {};
  const scoreBudget: Record<string, number> = {};
  const initialBudget: Record<string, number> = {};

  for (const f of [...sideA, ...sideB]) {
    participation[f] = f === initiator || f === target ? 100 : 25;
    scoreBudget[f] = 1400;
    initialBudget[f] = 1400;
  }

  const initNameEn = FACTIONS[initiator]?.shortName.en ?? initiator;
  const initNameTh = FACTIONS[initiator]?.shortName.th ?? initiator;
  const tgtNameEn = FACTIONS[target]?.shortName.en ?? target;
  const tgtNameTh = FACTIONS[target]?.shortName.th ?? target;

  const conf: PeaceConferenceState = {
    id: `peace_${state.nextId++}`,
    mode: 'bilateral',
    titleEn: `Treaty Negotiation: ${initNameEn} — ${tgtNameEn}`,
    titleTh: `เจรจาสนธิสัญญาสันติภาพ: ${initNameEn} — ${tgtNameTh}`,
    round: 1,
    sideA,
    sideB,
    participation,
    scoreBudget,
    initialBudget,
    demands: [],
    passedFactions: [],
    log: [
      {
        round: 1,
        textEn: `${initNameEn} opened bilateral peace talks with ${tgtNameEn}. Draft mutual demands and concessions to reach an acceptable settlement.`,
        textTh: `${initNameTh} เปิดโต๊ะเจรจาสันติภาพทวิภาคีกับ ${tgtNameTh} สามารถยื่นข้อเรียกร้องและข้อแลกเปลี่ยนทั้งสองฝ่าย`,
      },
    ],
  };

  state.activePeaceConference = conf;
  return conf;
}

/**
 * Adds a validated clause to an active Peace Conference draft.
 */
export function addPeaceDemand(
  state: StrategicState,
  conf: PeaceConferenceState,
  draft: PeaceDemandDraft
): { ok: boolean; errorEn?: string; errorTh?: string; demand?: PeaceDemand } {
  const side: 'A' | 'B' = draft.side ?? (conf.sideA.includes(draft.claimant) ? 'A' : 'B');

  // Validate clause-specific legality
  if (draft.kind === 'take_province') {
    if (!draft.provinceId) {
      return { ok: false, errorEn: 'Select a province first.', errorTh: 'กรุณาเลือกจังหวัดก่อน' };
    }
    const leg = isSingleProvinceClaimLegal(
      state,
      draft.claimant,
      draft.targetFaction,
      draft.provinceId,
      conf.demands
    );
    if (!leg.legal) {
      return { ok: false, errorEn: leg.reasonEn, errorTh: leg.reasonTh };
    }
  } else if (draft.kind === 'take_state') {
    if (!draft.stateId) {
      return { ok: false, errorEn: 'Select a State first.', errorTh: 'กรุณาเลือกรัฐก่อน' };
    }
    const leg = isStateClaimLegal(
      state,
      draft.claimant,
      draft.targetFaction,
      draft.stateId,
      conf.demands
    );
    if (!leg.legal) {
      return { ok: false, errorEn: leg.reasonEn, errorTh: leg.reasonTh };
    }
  } else if (draft.kind === 'war_reparations' || draft.kind === 'demilitarize') {
    if (!draft.stateId) {
      return { ok: false, errorEn: 'Select a State first.', errorTh: 'กรุณาเลือกรัฐก่อน' };
    }
    const dup = conf.demands.some(
      (d) =>
        d.kind === draft.kind &&
        d.stateId === draft.stateId &&
        d.targetFaction === draft.targetFaction
    );
    if (dup) {
      return { ok: false, errorEn: 'Clause already drafted for this State.', errorTh: 'มีข้อตกลงนี้ในรัฐนี้แล้ว' };
    }
  } else if (draft.kind === 'return_core') {
    if (!draft.stateId) {
      return { ok: false, errorEn: 'Select a State first.', errorTh: 'กรุณาเลือกรัฐก่อน' };
    }
    const stTpl = STATE_BY_ID.get(draft.stateId);
    const beneficiary = draft.beneficiaryFaction ?? stTpl?.owner;
    if (!stTpl || !beneficiary || beneficiary === draft.targetFaction) {
      return {
        ok: false,
        errorEn: 'This State is already held by its core nation.',
        errorTh: 'รัฐนี้อยู่ภายใต้ชาติแกนกลางเดิมอยู่แล้ว',
      };
    }
    const dup = conf.demands.some(
      (d) =>
        (d.kind === 'return_core' || d.kind === 'take_state' || d.kind === 'liberate') &&
        d.stateId === draft.stateId &&
        d.targetFaction === draft.targetFaction
    );
    if (dup) {
      return { ok: false, errorEn: 'State already assigned in treaty.', errorTh: 'รัฐนี้ถูกกำหนดไว้ในสนธิสัญญาแล้ว' };
    }
    draft = { ...draft, beneficiaryFaction: beneficiary };
  } else if (draft.kind === 'liberate') {
    const beneficiary = draft.beneficiaryFaction;
    if (!beneficiary || beneficiary === draft.targetFaction) {
      return {
        ok: false,
        errorEn: 'Select an occupied nation to liberate.',
        errorTh: 'กรุณาเลือกชาติที่ถูกยึดครองเพื่อปลดปล่อย',
      };
    }
    const dup = conf.demands.some(
      (d) => d.kind === 'liberate' && d.beneficiaryFaction === beneficiary && d.targetFaction === draft.targetFaction
    );
    if (dup) {
      return { ok: false, errorEn: 'Nation liberation already drafted.', errorTh: 'กำหนดปลดปล่อยชาตินี้ไว้แล้ว' };
    }
  } else if (draft.kind === 'puppet' || draft.kind === 'force_bloc') {
    const dup = conf.demands.some(
      (d) => d.kind === draft.kind && d.targetFaction === draft.targetFaction
    );
    if (dup) {
      return {
        ok: false,
        errorEn: 'This diplomatic subordination clause is already drafted.',
        errorTh: 'มีการกำหนดเงื่อนไขทางการทูตนี้แล้ว',
      };
    }
  }

  let cost = computeDemandCost(state, draft);
  // Apply +35% Peace Point penalty for non-contiguous remote States in capitulation mode
  if (draft.kind === 'take_state' && draft.stateId) {
    const leg = isStateClaimLegal(state, draft.claimant, draft.targetFaction, draft.stateId, conf.demands);
    const stTpl = STATE_BY_ID.get(draft.stateId);
    const hasSea = stTpl?.isCoastal && factionHasCoastalAccess(state, draft.claimant, conf.demands);
    if (!leg.isContiguous && !leg.isCore && !hasSea) {
      cost = Math.round(cost * 1.35);
    }
  }

  if (conf.mode === 'capitulation') {
    const rem = conf.scoreBudget[draft.claimant] ?? 0;
    if (rem < cost) {
      return {
        ok: false,
        errorEn: `Insufficient Peace Points (${rem} remaining, need ${cost}).`,
        errorTh: `คะแนนสันติภาพไม่พอ (เหลือ ${rem} ต้องการ ${cost})`,
      };
    }
    conf.scoreBudget[draft.claimant] = rem - cost;
  }

  const demand: PeaceDemand = {
    id: `pd_${state.nextId++}`,
    kind: draft.kind,
    claimant: draft.claimant,
    targetFaction: draft.targetFaction,
    stateId: draft.stateId,
    provinceId: draft.provinceId,
    beneficiaryFaction: draft.beneficiaryFaction,
    cost,
    side,
  };

  conf.demands.push(demand);
  conf.passedFactions = conf.passedFactions.filter((f) => f !== draft.claimant);
  return { ok: true, demand };
}

/**
 * Removes a drafted clause and refunds Peace Points in capitulation mode.
 */
export function removePeaceDemand(conf: PeaceConferenceState, demandId: string): boolean {
  const idx = conf.demands.findIndex((d) => d.id === demandId);
  if (idx < 0) return false;
  const [removed] = conf.demands.splice(idx, 1);
  if (conf.mode === 'capitulation') {
    conf.scoreBudget[removed.claimant] = (conf.scoreBudget[removed.claimant] ?? 0) + removed.cost;
  }
  return true;
}

/**
 * Evaluates AI acceptance for a Mid-War Bilateral Negotiated Peace Treaty.
 * Positive total score (`>= 0`) means Side B accepts the proposed treaty.
 */
export function evaluateBilateralTreaty(
  state: StrategicState,
  conf: PeaceConferenceState
): BilateralEvaluationResult {
  const breakdown: BilateralScoreFactor[] = [];
  const primaryA = conf.sideA[0];
  const primaryB = conf.sideB[0];
  const facA = state.factions[primaryA];
  const facB = state.factions[primaryB];

  // 1. Base diplomatic inertia (nations prefer fighting over hasty peace unless pressured)
  breakdown.push({
    labelEn: 'Base Diplomatic Inertia',
    labelTh: 'แรงต้านทานทางการทูตพื้นฐาน',
    delta: -18,
  });

  // 2. Core VP Loss Pressure on Side B vs Side A
  const vpA = getFactionCoreVpRatio(state, primaryA);
  const vpB = getFactionCoreVpRatio(state, primaryB);
  const vpPressure = Math.round((vpB.lostRatio - vpA.lostRatio) * 140);
  if (vpPressure !== 0) {
    breakdown.push({
      labelEn: 'Occupied Territory & VP Pressure',
      labelTh: 'แรงกดดันจากพื้นที่และจุดชัยชนะที่เสียไป',
      delta: vpPressure,
    });
  }

  // 3. War Score Differential
  const wsA = state.warScores?.[primaryA] ?? 0;
  const wsB = state.warScores?.[primaryB] ?? 0;
  const wsDelta = Math.max(-45, Math.min(65, Math.round((wsA - wsB) * 0.14)));
  if (wsDelta !== 0) {
    breakdown.push({
      labelEn: 'Battlefield War Score Balance',
      labelTh: 'ดุลคะแนนการรบในสมรภูมิ',
      delta: wsDelta,
    });
  }

  // 4. Side B War Exhaustion & Stability Crisis
  const key = relationKey(primaryA, primaryB);
  const warDays = Math.max(0, state.day - (state.warStartDays?.[key] ?? state.day));
  const stabB = facB?.stability ?? 80;
  const exhaustionBonus = Math.min(
    45,
    Math.round(warDays * 0.06 + Math.max(0, 75 - stabB) * 0.65 + (facB?.lastUpkeep?.inDeficit ? 15 : 0))
  );
  if (exhaustionBonus > 0) {
    breakdown.push({
      labelEn: 'Opponent War Exhaustion & Stability',
      labelTh: 'ความเหนื่อยล้าสงครามและเสถียรภาพฝ่ายตรงข้าม',
      delta: exhaustionBonus,
    });
  }

  // 5. Relative Military Strength Balance
  let brigA = 0;
  let brigB = 0;
  const setA = new Set(conf.sideA);
  const setB = new Set(conf.sideB);
  for (const a of state.armies) {
    if (setA.has(a.factionId)) brigA += getArmyTotalBrigades(a);
    else if (setB.has(a.factionId)) brigB += getArmyTotalBrigades(a);
  }
  const strengthRatio = (brigA + 6) / (brigB + 6);
  const milDelta = Math.max(-30, Math.min(40, Math.round((strengthRatio - 1) * 28)));
  if (milDelta !== 0) {
    breakdown.push({
      labelEn: 'Relative Coalition Military Balance',
      labelTh: 'ดุลกำลังทหารระหว่างสองฝ่าย',
      delta: milDelta,
    });
  }

  // 6. Side A Demands vs Side B Concessions (Give-and-Take)
  let demandPenalty = 0;
  let concessionBonus = 0;
  for (const d of conf.demands) {
    if (d.side === 'A') {
      const weight =
        d.kind === 'puppet'
          ? 0.9
          : d.kind === 'force_bloc'
            ? 0.7
            : d.kind === 'take_state'
              ? 0.55
              : 0.45;
      demandPenalty += Math.round(d.cost * weight);
    } else {
      concessionBonus += Math.round(d.cost * 0.65);
    }
  }

  if (demandPenalty > 0) {
    breakdown.push({
      labelEn: 'Our Territorial & Treaty Demands',
      labelTh: 'ข้อเรียกร้องดินแดนและเงื่อนไขของเรา',
      delta: -demandPenalty,
    });
  }
  if (concessionBonus > 0) {
    breakdown.push({
      labelEn: 'Concessions Offered to Opponent',
      labelTh: 'ข้อแลกเปลี่ยนที่เรามอบให้ฝ่ายตรงข้าม',
      delta: concessionBonus,
    });
  }

  // 7. White Peace bonus if zero demands and war has dragged on
  if (conf.demands.length === 0 && warDays >= 45 && facA) {
    breakdown.push({
      labelEn: 'Mutual White Peace Willingness',
      labelTh: 'ความพร้อมในการสงบศึกแบบไม่เสียดินแดน',
      delta: 22,
    });
  }

  const score = breakdown.reduce((s, item) => s + item.delta, 0);
  return {
    accepted: score >= 0,
    score,
    breakdown,
  };
}

/**
 * Advances one HOI4 Peace Conference bidding round:
 * AI winners spend remaining Peace Points cleanly on Cores, contiguous States, Treaty Ports,
 * War Reparations, or Puppet clauses without EVER creating isolated landlocked enclaves.
 */
export function stepPeaceConferenceRound(
  state: StrategicState,
  conf: PeaceConferenceState,
  includePlayerAsAi = false
): { addedDemands: number; allPassed: boolean } {
  if (conf.mode !== 'capitulation') {
    return { addedDemands: 0, allPassed: true };
  }

  const statesMap = ensureStatesInitialized(state);
  let addedDemands = 0;

  // Sort winners by remaining Peace Points descending
  const activeWinners = conf.sideA
    .filter((fid) => includePlayerAsAi || fid !== state.playerFaction)
    .filter((fid) => !conf.passedFactions.includes(fid))
    .sort((a, b) => (conf.scoreBudget[b] ?? 0) - (conf.scoreBudget[a] ?? 0));

  for (const winner of activeWinners) {
    const budget = conf.scoreBudget[winner] ?? 0;
    if (budget < 20) {
      if (!conf.passedFactions.includes(winner)) conf.passedFactions.push(winner);
      continue;
    }

    let picked = false;
    const winnerNameEn = FACTIONS[winner]?.shortName.en ?? winner;
    const winnerNameTh = FACTIONS[winner]?.shortName.th ?? winner;

    // Candidate 1: Legal States owned by sideB (strongly prefer Cores > Contiguous > Coastal)
    interface StateCandidate {
      stateId: string;
      targetFaction: FactionId;
      score: number;
      cost: number;
    }
    const candidates: StateCandidate[] = [];

    for (let i = 0; i < WORLD_STATES.length; i++) {
      const stTpl = WORLD_STATES[i];
      const stRt = statesMap[stTpl.id];
      if (!stRt) continue;
      for (const loser of conf.sideB) {
        const leg = isStateClaimLegal(state, winner, loser, stTpl.id, conf.demands);
        if (!leg.legal || (leg.ownedProvCount ?? 0) === 0) continue;
        const hasCoastalReach =
          stTpl.isCoastal && factionHasCoastalAccess(state, winner, conf.demands);
        // AI strictly avoids taking random disconnected inland States when it isn't a Core!
        if (!leg.isCore && !leg.isContiguous && !hasCoastalReach) continue;

        const baseCost = computeDemandCost(state, {
          kind: 'take_state',
          claimant: winner,
          targetFaction: loser,
          stateId: stTpl.id,
        });
        if (baseCost > budget) continue;

        let score = (leg.ownedProvCount ?? 1) * 4 + (stRt.civFactories + stRt.milFactories) * 6;
        if (leg.isCore) score += 200;
        if (leg.isContiguous) score += 90;
        if (hasCoastalReach) score += 35;
        candidates.push({ stateId: stTpl.id, targetFaction: loser, score, cost: baseCost });
      }
    }

    candidates.sort((a, b) => b.score - a.score);
    if (candidates.length > 0) {
      const best = candidates[0];
      const res = addPeaceDemand(state, conf, {
        kind: 'take_state',
        claimant: winner,
        targetFaction: best.targetFaction,
        stateId: best.stateId,
        side: 'A',
      });
      if (res.ok) {
        picked = true;
        addedDemands++;
        const stName = STATE_BY_ID.get(best.stateId)?.name.en ?? best.stateId;
        conf.log.push({
          round: conf.round,
          textEn: `${winnerNameEn} claimed ${stName} (${best.cost} pts).`,
          textTh: `${winnerNameTh} อ้างสิทธิ์ผนวก ${stName} (${best.cost} คะแนน)`,
        });
      }
    }

    // Candidate 2: Legal Treaty Port if no whole State affordable/reachable
    if (!picked && factionHasCoastalAccess(state, winner, conf.demands)) {
      for (let i = 0; i < WORLD_PROVINCES.length; i++) {
        const tpl = WORLD_PROVINCES[i];
        if (!tpl.isTreatyPort) continue;
        const prov = state.provinces[tpl.id];
        if (!prov || !conf.sideB.includes(prov.owner)) continue;
        const leg = isSingleProvinceClaimLegal(state, winner, prov.owner, tpl.id, conf.demands);
        if (!leg.legal) continue;
        const cost = computeDemandCost(state, {
          kind: 'take_province',
          claimant: winner,
          targetFaction: prov.owner,
          provinceId: tpl.id,
        });
        if (cost <= budget) {
          const res = addPeaceDemand(state, conf, {
            kind: 'take_province',
            claimant: winner,
            targetFaction: prov.owner,
            provinceId: tpl.id,
            side: 'A',
          });
          if (res.ok) {
            picked = true;
            addedDemands++;
            conf.log.push({
              round: conf.round,
              textEn: `${winnerNameEn} seized Treaty Port ${tpl.name.en} (${cost} pts).`,
              textTh: `${winnerNameTh} ยึดเมืองท่าสนธิสัญญา ${tpl.name.th} (${cost} คะแนน)`,
            });
            break;
          }
        }
      }
    }

    // Candidate 3: Puppet or War Reparations on primary loser
    if (!picked) {
      const primaryLoser = conf.sideB[0];
      const puppetCost = computeDemandCost(state, {
        kind: 'puppet',
        claimant: winner,
        targetFaction: primaryLoser,
      });
      if (
        puppetCost <= budget &&
        !conf.demands.some((d) => d.kind === 'puppet' && d.targetFaction === primaryLoser)
      ) {
        const res = addPeaceDemand(state, conf, {
          kind: 'puppet',
          claimant: winner,
          targetFaction: primaryLoser,
          side: 'A',
        });
        if (res.ok) {
          picked = true;
          addedDemands++;
          conf.log.push({
            round: conf.round,
            textEn: `${winnerNameEn} demanded satellite puppet government over ${FACTIONS[primaryLoser]?.shortName.en ?? primaryLoser}.`,
            textTh: `${winnerNameTh} เรียกร้องตั้งรัฐบาลหุ่นเชิดใน ${FACTIONS[primaryLoser]?.shortName.th ?? primaryLoser}`,
          });
        }
      }
    }

    if (!picked) {
      // Try War Reparations on a remaining loser State
      for (const st of Object.values(statesMap)) {
        if (!conf.sideB.includes(st.controller)) continue;
        const repCost = computeDemandCost(state, {
          kind: 'war_reparations',
          claimant: winner,
          targetFaction: st.controller,
          stateId: st.id,
        });
        if (repCost <= budget) {
          const res = addPeaceDemand(state, conf, {
            kind: 'war_reparations',
            claimant: winner,
            targetFaction: st.controller,
            stateId: st.id,
            side: 'A',
          });
          if (res.ok) {
            picked = true;
            addedDemands++;
            const stName = STATE_BY_ID.get(st.id)?.name.en ?? st.id;
            conf.log.push({
              round: conf.round,
              textEn: `${winnerNameEn} imposed 365-day War Reparations on ${stName}.`,
              textTh: `${winnerNameTh} เรียกค่าปฏิกรรมสงคราม 365 วันจาก ${stName}`,
            });
            break;
          }
        }
      }
    }

    if (!picked && !conf.passedFactions.includes(winner)) {
      conf.passedFactions.push(winner);
    }
  }

  conf.round += 1;
  const allPassed = conf.sideA.every(
    (fid) => (!includePlayerAsAi && fid === state.playerFaction) || conf.passedFactions.includes(fid)
  );
  return { addedDemands, allPassed };
}

/**
 * Atomically enforces a signed Peace Treaty (both Capitulation & Bilateral modes).
 * Applies territory transfers, Treaty Ports, Puppets, Liberations, Return Cores,
 * War Reparations (365d), DMZs (365d), Force Bloc, 365-day Truces, and clean army evacuation.
 */
export function executePeaceTreaty(
  state: StrategicState,
  conf: PeaceConferenceState
): { appliedCount: number; summaryEn: string; summaryTh: string } {
  const statesMap = ensureStatesInitialized(state);
  if (!state.truces) state.truces = {};
  if (!state.puppets) state.puppets = {};
  if (!state.warScores) state.warScores = {};

  let appliedCount = 0;
  let statesTransferred = 0;
  let portsClaimed = 0;
  const puppeted: string[] = [];
  const liberated: string[] = [];
  const dmzStates = new Set<string>();

  // Phase 1: Territorial Transfers (take_state, take_province, return_core, liberate)
  for (const d of conf.demands) {
    if (d.kind === 'take_state' && d.stateId) {
      const stTpl = STATE_BY_ID.get(d.stateId);
      if (!stTpl) continue;
      let moved = 0;
      for (const pid of stTpl.provinceIds) {
        const prov = state.provinces[pid];
        if (!prov || prov.owner !== d.targetFaction) continue;
        prov.owner = d.claimant;
        const pTpl = PROVINCE_BY_ID.get(pid);
        if (pTpl?.owner === d.claimant) {
          delete prov.resistance;
          delete prov.compliance;
        } else {
          prov.resistance = 12;
          prov.compliance = 20;
        }
        moved++;
      }
      if (moved > 0) {
        syncStateControllers(state, d.stateId);
        statesTransferred++;
        appliedCount++;
      }
    } else if (d.kind === 'take_province' && d.provinceId) {
      const prov = state.provinces[d.provinceId];
      const pTpl = PROVINCE_BY_ID.get(d.provinceId);
      if (!prov || !pTpl || prov.owner !== d.targetFaction) continue;
      prov.owner = d.claimant;
      if (pTpl.owner === d.claimant) {
        delete prov.resistance;
        delete prov.compliance;
      } else {
        prov.resistance = 8;
        prov.compliance = 30;
      }
      syncStateControllers(state, pTpl.stateId);
      portsClaimed++;
      appliedCount++;
    } else if (d.kind === 'return_core' && d.stateId) {
      const stTpl = STATE_BY_ID.get(d.stateId);
      const beneficiary = d.beneficiaryFaction ?? stTpl?.owner;
      if (!stTpl || !beneficiary || !state.factions[beneficiary]) continue;
      let moved = 0;
      for (const pid of stTpl.provinceIds) {
        const prov = state.provinces[pid];
        if (!prov || prov.owner !== d.targetFaction) continue;
        prov.owner = beneficiary;
        delete prov.resistance;
        delete prov.compliance;
        moved++;
      }
      if (moved > 0) {
        syncStateControllers(state, d.stateId);
        statesTransferred++;
        appliedCount++;
      }
    } else if (d.kind === 'liberate' && d.beneficiaryFaction) {
      const beneficiary = d.beneficiaryFaction;
      const benFac = state.factions[beneficiary];
      if (!benFac) continue;
      let moved = 0;
      let spawnProv: string | null = null;
      for (let i = 0; i < WORLD_PROVINCES.length; i++) {
        const pTpl = WORLD_PROVINCES[i];
        if (pTpl.owner !== beneficiary) continue;
        const prov = state.provinces[pTpl.id];
        if (!prov || prov.owner !== d.targetFaction) continue;
        prov.owner = beneficiary;
        delete prov.resistance;
        delete prov.compliance;
        if (!spawnProv) spawnProv = pTpl.id;
        moved++;
      }
      if (moved > 0) {
        syncStateControllers(state);
        benFac.resources.industry = Math.max(benFac.resources.industry, 100);
        benFac.resources.manpower = Math.max(benFac.resources.manpower, 80);
        benFac.resources.oil = Math.max(benFac.resources.oil, 40);
        benFac.resources.politicalPower = Math.max(benFac.resources.politicalPower, 30);
        benFac.stability = Math.max(benFac.stability ?? 70, 70);
        benFac.puppetOf = null;
        delete state.puppets[beneficiary];
        if (spawnProv && !state.armies.some((a) => a.factionId === beneficiary)) {
          state.armies.push({
            id: `army_${state.nextId++}`,
            name: `${FACTIONS[beneficiary]?.shortName.en ?? beneficiary} Provisional Guard`,
            factionId: beneficiary,
            provinceId: spawnProv,
            targetProvinceId: null,
            path: [],
            moveProgress: 0,
            infantry: 2,
            armor: 0,
            artillery: 0,
            airSupport: 0,
            brigades: { infantry: 6, armor: 0, artillery: 0, airSupport: 0 },
            morale: 90,
            unsupplied: false,
            veterancy: 0,
            commandGroupId: null,
          });
          ensureFactionCommandStructure(state, beneficiary);
        }
        liberated.push(beneficiary);
        appliedCount++;
      }
    }
  }

  // Phase 2: State-level Treaty Modifiers (War Reparations & Demilitarized Zones)
  const expiryDay = Math.floor(state.day) + TRUCE_DURATION_DAYS;
  for (const d of conf.demands) {
    if (d.kind === 'war_reparations' && d.stateId) {
      const st = statesMap[d.stateId];
      if (!st) continue;
      st.reparationsTo = d.claimant;
      st.reparationsUntilDay = expiryDay;
      appliedCount++;
    } else if (d.kind === 'demilitarize' && d.stateId) {
      const st = statesMap[d.stateId];
      if (!st) continue;
      st.dmzUntilDay = expiryDay;
      dmzStates.add(d.stateId);
      appliedCount++;
    }
  }

  // Phase 3: Diplomatic Subordination (Puppet & Force Bloc)
  const alignedPairs = new Set<string>();
  for (const d of conf.demands) {
    if (d.kind === 'puppet') {
      const targetFac = state.factions[d.targetFaction];
      const overlordFac = state.factions[d.claimant];
      if (!targetFac || !overlordFac) continue;
      targetFac.puppetOf = d.claimant;
      state.puppets[d.targetFaction] = d.claimant;
      if (overlordFac.blocId !== 'NON_ALIGNED') {
        targetFac.blocId = overlordFac.blocId;
      }
      setRelation(state, d.claimant, d.targetFaction, 'ally');
      alignedPairs.add(relationKey(d.claimant, d.targetFaction));
      puppeted.push(d.targetFaction);
      appliedCount++;
    } else if (d.kind === 'force_bloc') {
      const targetFac = state.factions[d.targetFaction];
      const overlordFac = state.factions[d.claimant];
      if (!targetFac || !overlordFac) continue;
      if (overlordFac.blocId !== 'NON_ALIGNED') {
        targetFac.blocId = overlordFac.blocId;
      }
      setRelation(state, d.claimant, d.targetFaction, 'ally');
      alignedPairs.add(relationKey(d.claimant, d.targetFaction));
      appliedCount++;
    }
  }

  // Phase 4: End Wars & Enforce 365-Day Truces between Side A and Side B
  for (const a of conf.sideA) {
    state.warScores[a] = 0;
    for (const b of conf.sideB) {
      state.warScores[b] = 0;
      if (a === b) continue;
      const k = relationKey(a, b);
      if (!alignedPairs.has(k) && getRelation(state, a, b) === 'war') {
        setRelation(state, a, b, 'neutral');
      }
      if (state.warStartDays) {
        delete state.warStartDays[k];
      }
      state.truces[k] = expiryDay;
    }
  }

  // Phase 5: Evacuate stranded armies (on foreign non-allied land OR inside a newly created DMZ)
  const removeArmyIds = new Set<string>();
  const evacCountByProv = new Map<string, number>();
  const touchedFactions = new Set<FactionId>();
  for (const army of state.armies) {
    const prov = state.provinces[army.provinceId];
    const pTpl = PROVINCE_BY_ID.get(army.provinceId);
    const inDmz = pTpl ? dmzStates.has(pTpl.stateId) : false;
    const isForeignNonAlly =
      prov &&
      prov.owner !== army.factionId &&
      getRelation(state, army.factionId, prov.owner) !== 'ally';

    if (isForeignNonAlly || inDmz) {
      let safePid = findNearestFriendlyProvince(state, army.factionId, army.provinceId);
      // Avoid evacuating back into a DMZ state if another owned province exists
      if (safePid && dmzStates.has(PROVINCE_BY_ID.get(safePid)?.stateId ?? '')) {
        for (let i = 0; i < WORLD_PROVINCES.length; i++) {
          const cand = WORLD_PROVINCES[i];
          if (state.provinces[cand.id]?.owner === army.factionId && !dmzStates.has(cand.stateId)) {
            safePid = cand.id;
            break;
          }
        }
      }
      // Spread evacuated armies across neighboring friendly non-DMZ provinces so they don't pile onto one tile
      if (safePid) {
        const key = `${safePid}|${army.factionId}`;
        if ((evacCountByProv.get(key) ?? 0) >= 2) {
          const safeTpl = PROVINCE_BY_ID.get(safePid);
          const alt = safeTpl?.neighbors.find(
            (nb) =>
              state.provinces[nb]?.owner === army.factionId &&
              !dmzStates.has(PROVINCE_BY_ID.get(nb)?.stateId ?? '') &&
              (evacCountByProv.get(`${nb}|${army.factionId}`) ?? 0) < 2
          );
          if (alt) safePid = alt;
        }
      }
      if (safePid && safePid !== army.provinceId) {
        army.provinceId = safePid;
        army.targetProvinceId = null;
        army.path = [];
        army.moveProgress = 0;
        const key = `${safePid}|${army.factionId}`;
        evacCountByProv.set(key, (evacCountByProv.get(key) ?? 0) + 1);
        touchedFactions.add(army.factionId);
      } else if (isForeignNonAlly) {
        removeArmyIds.add(army.id);
      }
    }
  }
  if (removeArmyIds.size > 0) {
    state.armies = state.armies.filter((a) => !removeArmyIds.has(a.id));
  }
  for (const fid of touchedFactions) {
    consolidateProvinceArmies(state, fid);
  }

  // Phase 6: Finalize state, clear conference & pending battle, refresh supply & economy
  state.pendingBattle = null;
  state.activePeaceConference = null;
  syncStateControllers(state);
  computeSupplyStatus(state);
  refreshAllFactionEconomicSnapshots(state);
  checkCampaignOutcome(state);

  const leadAEn = FACTIONS[conf.sideA[0]]?.shortName.en ?? conf.sideA[0];
  const leadATh = FACTIONS[conf.sideA[0]]?.shortName.th ?? conf.sideA[0];
  const leadBEn = FACTIONS[conf.sideB[0]]?.shortName.en ?? conf.sideB[0];
  const leadBTh = FACTIONS[conf.sideB[0]]?.shortName.th ?? conf.sideB[0];

  const clausesEn: string[] = [];
  const clausesTh: string[] = [];
  if (statesTransferred > 0) {
    clausesEn.push(`${statesTransferred} State(s) transferred`);
    clausesTh.push(`โอนย้าย ${statesTransferred} รัฐ`);
  }
  if (portsClaimed > 0) {
    clausesEn.push(`${portsClaimed} Treaty Port/border prov(s)`);
    clausesTh.push(`อ้างสิทธิ์ ${portsClaimed} เมืองท่า/พรมแดน`);
  }
  if (puppeted.length > 0) {
    clausesEn.push(`Puppeted ${puppeted.join(', ')}`);
    clausesTh.push(`ตั้งรัฐหุ่นเชิด ${puppeted.join(', ')}`);
  }
  if (liberated.length > 0) {
    clausesEn.push(`Liberated ${liberated.join(', ')}`);
    clausesTh.push(`ปลดปล่อย ${liberated.join(', ')}`);
  }
  if (dmzStates.size > 0) {
    clausesEn.push(`${dmzStates.size} DMZ`);
    clausesTh.push(`เขตปลอดทหาร ${dmzStates.size} รัฐ`);
  }
  if (clausesEn.length === 0) {
    clausesEn.push('White Peace');
    clausesTh.push('สงบศึกโดยไม่เสียดินแดน');
  }

  const summaryEn = `PEACE TREATY SIGNED (${leadAEn} — ${leadBEn}): ${clausesEn.join(', ')}. 365-day Truce enacted.`;
  const summaryTh = `ลงนามสนธิสัญญาสันติภาพ (${leadATh} — ${leadBTh}): ${clausesTh.join(', ')} พร้อมสงบศึก 365 วัน`;

  state.newsLog.unshift({
    id: `news_${state.nextId++}`,
    day: Math.floor(state.day),
    textEn: summaryEn,
    textTh: summaryTh,
    type: 'diplomacy',
  });

  return { appliedCount, summaryEn, summaryTh };
}

/**
 * Checks all active wars for faction capitulations (>= 75% Core VP lost).
 * - If the player is involved (and not in Observe Mode), opens `state.activePeaceConference` for interactive negotiation.
 * - If AI-only war (or Observe Mode), automatically settles via multi-round AI Peace Conference so wars conclude cleanly.
 */
export function checkCapitulationsAndTriggerPeace(state: StrategicState): boolean {
  if (state.activePeaceConference) return false;

  // Build adjacency of active wars
  const warEnemies = new Map<FactionId, FactionId[]>();
  for (const [k, rel] of Object.entries(state.relations)) {
    if (rel !== 'war') continue;
    const [a, b] = k.split('|') as [FactionId, FactionId];
    if (!a || !b) continue;
    if (!warEnemies.has(a)) warEnemies.set(a, []);
    if (!warEnemies.has(b)) warEnemies.set(b, []);
    warEnemies.get(a)!.push(b);
    warEnemies.get(b)!.push(a);
  }
  if (warEnemies.size === 0) return false;

  // Single O(P) pass to compute core VP held & total owned provinces for all warring factions
  const provArr = getFastProvinceArray(state);
  const totalCoreVp: Record<string, number> = {};
  const heldCoreVp: Record<string, number> = {};
  const ownedProvs: Record<string, number> = {};
  for (let i = 0; i < WORLD_PROVINCES.length; i++) {
    const prov = provArr[i];
    if (!prov) continue;
    const tpl = WORLD_PROVINCES[i];
    ownedProvs[prov.owner] = (ownedProvs[prov.owner] ?? 0) + 1;
    if (warEnemies.has(tpl.owner)) {
      const vp = Math.max(1, prov.vp || tpl.vp || 1);
      totalCoreVp[tpl.owner] = (totalCoreVp[tpl.owner] ?? 0) + vp;
      if (prov.owner === tpl.owner) {
        heldCoreVp[tpl.owner] = (heldCoreVp[tpl.owner] ?? 0) + vp;
      }
    }
  }

  for (const [fid, enemies] of warEnemies.entries()) {
    if (enemies.length === 0) continue;
    const totCore = totalCoreVp[fid] ?? 0;
    const heldCore = heldCoreVp[fid] ?? 0;
    const lostRatio = totCore > 0 ? 1 - heldCore / totCore : 1;
    const owned = ownedProvs[fid] ?? 0;
    const hasCapitulated =
      (totCore > 0 && lostRatio >= CAPITULATION_VP_THRESHOLD) ||
      owned === 0;
    if (!hasCapitulated) continue;

    // Ensure at least one enemy is still alive
    const aliveEnemies = enemies.filter((e) => (ownedProvs[e] ?? 0) > 0);
    if (aliveEnemies.length === 0) continue;

    // Sort enemies so highest war score (or player if involved) leads Side A
    aliveEnemies.sort((a, b) => (state.warScores?.[b] ?? 0) - (state.warScores?.[a] ?? 0));

    const playerInvolved =
      !state.observeMode &&
      (fid === state.playerFaction || aliveEnemies.includes(state.playerFaction));

    const conf = openCapitulationPeaceConference(state, aliveEnemies, [fid]);

    if (playerInvolved) {
      // Pause for interactive HOI4 Peace Conference Modal!
      return true;
    }

    // AI-only war or Observe Mode: auto-resolve 4 AI rounds and sign cleanly
    for (let r = 0; r < 4; r++) {
      const step = stepPeaceConferenceRound(state, conf, true);
      if (step.allPassed || step.addedDemands === 0) break;
    }
    executePeaceTreaty(state, conf);
    return true;
  }

  return false;
}
