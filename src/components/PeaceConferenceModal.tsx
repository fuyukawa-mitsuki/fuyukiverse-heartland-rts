import React, { useMemo, useState } from 'react';
import { FACTIONS, FactionId } from '../data/factions';
import {
  PROVINCE_BY_ID,
  STATE_BY_ID,
  WORLD_PROVINCES,
  WORLD_STATES,
} from '../data/worldMap';
import { getStateOutlinePath } from '../data/geoProjection';
import {
  PeaceDemand,
  StrategicState,
} from '../engine/strategic/types';
import {
  computeDemandCost,
  evaluateBilateralTreaty,
  isSingleProvinceClaimLegal,
  isStateClaimLegal,
} from '../engine/strategic/peaceConference';
import { useGameStore } from '../store/gameStore';

interface PeaceConferenceModalProps {
  strategic: StrategicState;
}

export const PeaceConferenceModal: React.FC<PeaceConferenceModalProps> = ({ strategic }) => {
  const conf = strategic.activePeaceConference;
  const lang = useGameStore((s) => s.lang);
  const addPeaceDemandAction = useGameStore((s) => s.addPeaceDemandAction);
  const removePeaceDemandAction = useGameStore((s) => s.removePeaceDemandAction);
  const stepPeaceRoundAction = useGameStore((s) => s.stepPeaceRoundAction);
  const signPeaceTreatyAction = useGameStore((s) => s.signPeaceTreatyAction);
  const cancelPeaceConferenceAction = useGameStore((s) => s.cancelPeaceConferenceAction);

  const [claimMode, setClaimMode] = useState<'state' | 'province'>('state');
  const [bilateralTab, setBilateralTab] = useState<'A' | 'B'>('A');
  const [selectedStateId, setSelectedStateId] = useState<string | null>(null);
  const [selectedProvinceId, setSelectedProvinceId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  if (!conf) return null;

  const isTh = lang === 'th';
  const isBilateral = conf.mode === 'bilateral';
  const primaryA = conf.sideA[0];
  const primaryB = conf.sideB[0];

  // Active claimant & target based on mode and bilateral side switcher
  const activeSide: 'A' | 'B' = isBilateral ? bilateralTab : 'A';
  const activeClaimant: FactionId =
    activeSide === 'A'
      ? conf.sideA.includes(strategic.playerFaction)
        ? strategic.playerFaction
        : primaryA
      : primaryB;
  const activeTargetFactions: FactionId[] = activeSide === 'A' ? conf.sideB : conf.sideA;
  const activeTargetSet = useMemo(() => new Set(activeTargetFactions), [activeTargetFactions]);

  // Compute theatre States owned by either Side A or Side B for the interactive SVG preview map
  const participantSet = useMemo(() => new Set([...conf.sideA, ...conf.sideB]), [conf.sideA, conf.sideB]);

  const theatreData = useMemo(() => {
    const statesMap = strategic.states ?? {};
    const theatreStates: Array<{
      id: string;
      nameEn: string;
      nameTh: string;
      controller: FactionId;
      coreOwner: FactionId;
      cx: number;
      cy: number;
      isCoastal: boolean;
      pathD: string;
      provCount: number;
    }> = [];

    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;

    for (let i = 0; i < WORLD_STATES.length; i++) {
      const stTpl = WORLD_STATES[i];
      const stRt = statesMap[stTpl.id];
      const controller = stRt?.controller ?? stTpl.owner;
      if (!participantSet.has(controller) && !participantSet.has(stTpl.owner)) continue;
      const pathD = getStateOutlinePath(stTpl.id);
      if (!pathD) continue;
      theatreStates.push({
        id: stTpl.id,
        nameEn: stTpl.name.en,
        nameTh: stTpl.name.th,
        controller,
        coreOwner: stTpl.owner,
        cx: stTpl.x,
        cy: stTpl.y,
        isCoastal: stTpl.isCoastal,
        pathD,
        provCount: stTpl.provinceIds.length,
      });
      if (stTpl.x < minX) minX = stTpl.x;
      if (stTpl.x > maxX) maxX = stTpl.x;
      if (stTpl.y < minY) minY = stTpl.y;
      if (stTpl.y > maxY) maxY = stTpl.y;
    }

    if (!Number.isFinite(minX)) {
      minX = 0;
      minY = 0;
      maxX = 2000;
      maxY = 1020;
    }
    const padX = Math.max(90, (maxX - minX) * 0.16);
    const padY = Math.max(60, (maxY - minY) * 0.18);
    const vx = Math.max(0, minX - padX);
    const vy = Math.max(0, minY - padY);
    const vw = Math.min(2000 - vx, Math.max(260, maxX - minX + padX * 2));
    const vh = Math.min(1020 - vy, Math.max(160, maxY - minY + padY * 2));

    return {
      theatreStates,
      viewBox: `${vx.toFixed(1)} ${vy.toFixed(1)} ${vw.toFixed(1)} ${vh.toFixed(1)}`,
    };
  }, [strategic.states, participantSet]);

  // Projected post-treaty state colors
  const projectedStateOwner = useMemo(() => {
    const map = new Map<string, { owner: FactionId; tag?: string }>();
    for (const st of theatreData.theatreStates) {
      map.set(st.id, { owner: st.controller });
    }
    for (const d of conf.demands) {
      if (d.kind === 'take_state' && d.stateId) {
        map.set(d.stateId, { owner: d.claimant, tag: 'ANNEX' });
      } else if (d.kind === 'return_core' && d.stateId && d.beneficiaryFaction) {
        map.set(d.stateId, { owner: d.beneficiaryFaction, tag: 'CORE' });
      } else if (d.kind === 'demilitarize' && d.stateId) {
        const cur = map.get(d.stateId);
        if (cur) map.set(d.stateId, { ...cur, tag: 'DMZ' });
      } else if (d.kind === 'war_reparations' && d.stateId) {
        const cur = map.get(d.stateId);
        if (cur) map.set(d.stateId, { ...cur, tag: 'REP' });
      }
    }
    return map;
  }, [theatreData.theatreStates, conf.demands]);

  // Claimable States list (target side owned) filtered by search query
  const targetStates = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return theatreData.theatreStates
      .filter((st) => activeTargetSet.has(st.controller))
      .filter((st) => !q || st.nameEn.toLowerCase().includes(q) || st.nameTh.toLowerCase().includes(q))
      .sort((a, b) => b.provCount - a.provCount);
  }, [theatreData.theatreStates, activeTargetSet, searchQuery]);

  // Selected State details & legal Treaty Ports / border provinces inside it
  const activeStateObj = useMemo(() => {
    const sid = selectedStateId ?? targetStates[0]?.id ?? null;
    if (!sid) return null;
    return STATE_BY_ID.get(sid) ?? null;
  }, [selectedStateId, targetStates]);

  const activeStateController: FactionId | null = useMemo(() => {
    if (!activeStateObj) return null;
    return strategic.states?.[activeStateObj.id]?.controller ?? activeStateObj.owner;
  }, [activeStateObj, strategic.states]);

  const selectableProvincesInState = useMemo(() => {
    if (!activeStateObj || !activeStateController) return [];
    const list: Array<{
      id: string;
      nameEn: string;
      nameTh: string;
      vp: number;
      isTreatyPort: boolean;
      legal: boolean;
      reasonEn: string;
      reasonTh: string;
      cost: number;
    }> = [];

    for (const pid of activeStateObj.provinceIds) {
      const pTpl = PROVINCE_BY_ID.get(pid);
      const prov = strategic.provinces[pid];
      if (!pTpl || !prov || !activeTargetSet.has(prov.owner)) continue;
      const leg = isSingleProvinceClaimLegal(
        strategic,
        activeClaimant,
        prov.owner,
        pid,
        conf.demands
      );
      const cost = computeDemandCost(strategic, {
        kind: 'take_province',
        claimant: activeClaimant,
        targetFaction: prov.owner,
        provinceId: pid,
      });
      list.push({
        id: pid,
        nameEn: pTpl.name.en,
        nameTh: pTpl.name.th,
        vp: prov.vp,
        isTreatyPort: Boolean(pTpl.isTreatyPort),
        legal: leg.legal,
        reasonEn: leg.reasonEn,
        reasonTh: leg.reasonTh,
        cost,
      });
    }
    // Sort legal Treaty Ports & legal border tiles first
    list.sort((a, b) => {
      if (a.legal !== b.legal) return a.legal ? -1 : 1;
      if (a.isTreatyPort !== b.isTreatyPort) return a.isTreatyPort ? -1 : 1;
      return b.vp - a.vp;
    });
    return list;
  }, [activeStateObj, activeStateController, strategic, activeTargetSet, activeClaimant, conf.demands]);

  // Liberatable nations currently occupied by active target faction(s)
  const liberatableFactions = useMemo(() => {
    const counts = new Map<FactionId, number>();
    for (let i = 0; i < WORLD_PROVINCES.length; i++) {
      const tpl = WORLD_PROVINCES[i];
      const prov = strategic.provinces[tpl.id];
      if (!prov || !activeTargetSet.has(prov.owner)) continue;
      if (tpl.owner !== prov.owner && !participantSet.has(tpl.owner)) {
        counts.set(tpl.owner, (counts.get(tpl.owner) ?? 0) + 1);
      }
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([fid]) => fid);
  }, [strategic.provinces, activeTargetSet, participantSet]);

  const bilateralEval = useMemo(
    () => (isBilateral ? evaluateBilateralTreaty(strategic, conf) : null),
    [isBilateral, strategic, conf, conf.demands.length]
  );

  const playerBudget = conf.scoreBudget[activeClaimant] ?? 0;
  const playerInitBudget = Math.max(1, conf.initialBudget[activeClaimant] ?? 1);
  const activeTargetLead: FactionId =
    (activeStateController && activeTargetSet.has(activeStateController) ? activeStateController : activeTargetFactions[0]) ??
    primaryB;

  const handleAddClause = (
    kind: PeaceDemand['kind'],
    extra?: { stateId?: string; provinceId?: string; beneficiaryFaction?: FactionId }
  ) => {
    const res = addPeaceDemandAction({
      kind,
      claimant: activeClaimant,
      targetFaction: activeTargetLead,
      stateId: extra?.stateId ?? activeStateObj?.id,
      provinceId: extra?.provinceId ?? selectedProvinceId ?? undefined,
      beneficiaryFaction: extra?.beneficiaryFaction,
      side: activeSide,
    });
    if (!res.ok) {
      setFeedback(isTh ? (res.errorTh ?? res.errorEn ?? 'ไม่สามารถเพิ่มข้อตกลงได้') : (res.errorEn ?? 'Cannot add clause.'));
    } else {
      setFeedback(null);
    }
  };

  const handleSign = () => {
    const res = signPeaceTreatyAction();
    if (!res.ok && (res.summaryEn || res.summaryTh)) {
      setFeedback(isTh ? (res.summaryTh ?? res.summaryEn ?? '') : (res.summaryEn ?? ''));
    }
  };

  const stateLegality = activeStateObj
    ? isStateClaimLegal(strategic, activeClaimant, activeTargetLead, activeStateObj.id, conf.demands)
    : null;
  const stateAnnexCost = activeStateObj
    ? computeDemandCost(strategic, {
        kind: 'take_state',
        claimant: activeClaimant,
        targetFaction: activeTargetLead,
        stateId: activeStateObj.id,
      })
    : 0;
  const puppetCost = computeDemandCost(strategic, {
    kind: 'puppet',
    claimant: activeClaimant,
    targetFaction: activeTargetLead,
  });

  const formatDemandLabel = (d: PeaceDemand) => {
    const clName = FACTIONS[d.claimant]?.shortName[lang] ?? d.claimant;
    const tgName = FACTIONS[d.targetFaction]?.shortName[lang] ?? d.targetFaction;
    const stName = d.stateId ? (STATE_BY_ID.get(d.stateId)?.name[lang] ?? d.stateId) : '';
    const pName = d.provinceId ? (PROVINCE_BY_ID.get(d.provinceId)?.name[lang] ?? d.provinceId) : '';
    const benName = d.beneficiaryFaction ? (FACTIONS[d.beneficiaryFaction]?.shortName[lang] ?? d.beneficiaryFaction) : '';

    switch (d.kind) {
      case 'take_state':
        return isTh ? `${clName} ผนวกทั้งรัฐ ${stName}` : `${clName} annexes State: ${stName}`;
      case 'take_province':
        return isTh ? `${clName} ยึดเมืองท่า/จังหวัด ${pName}` : `${clName} claims Port/Prov: ${pName}`;
      case 'puppet':
        return isTh ? `${clName} ตั้ง ${tgName} เป็นรัฐหุ่นเชิด` : `${clName} puppets ${tgName}`;
      case 'liberate':
        return isTh ? `ปลดปล่อยชาติ ${benName} จาก ${tgName}` : `Liberate ${benName} from ${tgName}`;
      case 'return_core':
        return isTh ? `คืนรัฐแกนกลาง ${stName} ให้ ${benName}` : `Return Core ${stName} → ${benName}`;
      case 'war_reparations':
        return isTh ? `ค่าปฏิกรรมสงคราม 365 วัน (${stName}) → ${clName}` : `War Reparations 365d (${stName}) → ${clName}`;
      case 'demilitarize':
        return isTh ? `เขตปลอดทหาร DMZ 365 วัน (${stName})` : `Demilitarized Zone 365d (${stName})`;
      case 'force_bloc':
        return isTh ? `บังคับ ${tgName} เข้ากลุ่มพันธมิตร ${clName}` : `Force ${tgName} into ${clName}'s Bloc`;
      default:
        return `${d.kind}`;
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#111111]/70 p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={isTh ? conf.titleTh : conf.titleEn}
    >
      <div className="flex h-full max-h-[680px] w-full max-w-[1160px] flex-col border-2 border-[#111111] bg-[#F4F2EC] text-[#111111]">
        {/* Header Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-[#111111] bg-[#111111] px-3 py-2 text-[#FAFAF7]">
          <div className="flex items-center gap-2.5">
            <span className="border border-[#D92B2B] bg-[#D92B2B] px-1.5 py-0.5 font-mono text-[10px] font-extrabold tracking-widest uppercase">
              {isBilateral
                ? isTh ? 'เจรจาทวิภาคี' : 'BILATERAL TREATY'
                : isTh ? `ประชุมสันติภาพ // รอบ ${conf.round}` : `PEACE CONFERENCE // ROUND ${conf.round}`}
            </span>
            <h2 className="font-sans text-sm font-black tracking-tight uppercase sm:text-base">
              {isTh ? conf.titleTh : conf.titleEn}
            </h2>
          </div>

          <div className="flex items-center gap-2 font-mono text-[11px]">
            {!isBilateral && (
              <div className="flex items-center gap-2 border border-[#FAFAF7]/30 bg-[#1B3B6F] px-2 py-0.5">
                <span className="text-[10px] opacity-80">{isTh ? 'คะแนนสันติภาพ' : 'PEACE PTS'}:</span>
                <span className="font-extrabold text-[#FAFAF7]">
                  {playerBudget} / {playerInitBudget}
                </span>
              </div>
            )}
            {isBilateral && bilateralEval && (
              <div
                className={`border px-2 py-0.5 font-extrabold ${
                  bilateralEval.accepted
                    ? 'border-[#16A34A] bg-[#16A34A] text-white'
                    : 'border-[#D92B2B] bg-[#D92B2B] text-white'
                }`}
              >
                {bilateralEval.accepted
                  ? isTh ? `ฝ่ายตรงข้ามยอมรับ (+${bilateralEval.score})` : `WILL ACCEPT (${bilateralEval.score >= 0 ? '+' : ''}${bilateralEval.score})`
                  : isTh ? `ฝ่ายตรงข้ามปฏิเสธ (${bilateralEval.score})` : `WILL REJECT (${bilateralEval.score})`}
              </div>
            )}
            {isBilateral && (
              <button
                type="button"
                onClick={cancelPeaceConferenceAction}
                className="cursor-pointer border border-[#FAFAF7]/40 px-2 py-0.5 text-[10px] font-bold uppercase hover:bg-[#FAFAF7] hover:text-[#111111]"
              >
                ✕ {isTh ? 'ยกเลิก' : 'CANCEL'}
              </button>
            )}
          </div>
        </div>

        {/* Participation & Coalition Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#111111] bg-[#FAFAF7] px-3 py-1.5 text-[11px]">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-mono text-[10px] font-bold text-[#1B3B6F] uppercase">
              {isBilateral ? (isTh ? 'ฝ่ายเรา (A):' : 'SIDE A:') : (isTh ? 'ฝ่ายผู้ชนะ:' : 'VICTORS:')}
            </span>
            {conf.sideA.map((fid) => (
              <span
                key={fid}
                className="inline-flex items-center gap-1 border border-[#111111] bg-[#F4F2EC] px-1.5 py-0.5 font-mono text-[10px] font-bold"
              >
                <span className="inline-block h-2 w-2" style={{ backgroundColor: FACTIONS[fid]?.color ?? '#1B3B6F' }} />
                {fid}
                {!isBilateral && ` ${conf.participation[fid] ?? 0}% (${conf.scoreBudget[fid] ?? 0}p)`}
              </span>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-mono text-[10px] font-bold text-[#D92B2B] uppercase">
              {isBilateral ? (isTh ? 'ฝ่ายตรงข้าม (B):' : 'SIDE B:') : (isTh ? 'ฝ่ายยอมจำนน:' : 'DEFEATED:')}
            </span>
            {conf.sideB.map((fid) => (
              <span
                key={fid}
                className="inline-flex items-center gap-1 border border-[#D92B2B] bg-[#FFF5F5] px-1.5 py-0.5 font-mono text-[10px] font-bold"
              >
                <span className="inline-block h-2 w-2" style={{ backgroundColor: FACTIONS[fid]?.color ?? '#D92B2B' }} />
                {fid}
              </span>
            ))}
          </div>
        </div>

        {/* Main 3-Column Swiss Grid (Responsive for 1024x600 & 1280x720) */}
        <div className="grid min-h-0 flex-1 grid-cols-1 overflow-hidden md:grid-cols-12">
          {/* LEFT + CENTER: Theatre Preview Map + Target State Picker (7 cols) */}
          <div className="flex min-h-0 flex-col border-b border-[#111111] md:col-span-7 md:border-r md:border-b-0">
            {/* Map Mode & Bilateral Side Switcher */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#111111] bg-[#E8E4DA] px-3 py-1.5">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setClaimMode('state')}
                  className={`cursor-pointer border border-[#111111] px-2 py-0.5 font-mono text-[10px] font-bold uppercase ${
                    claimMode === 'state' ? 'bg-[#1B3B6F] text-white' : 'bg-[#FAFAF7] text-[#111111]'
                  }`}
                >
                  {isTh ? 'อ้างสิทธิ์ทั้งรัฐ (ค่าเริ่มต้น)' : 'STATE CLAIM (DEFAULT)'}
                </button>
                <button
                  type="button"
                  onClick={() => setClaimMode('province')}
                  className={`cursor-pointer border border-[#111111] px-2 py-0.5 font-mono text-[10px] font-bold uppercase ${
                    claimMode === 'province' ? 'bg-[#D92B2B] text-white' : 'bg-[#FAFAF7] text-[#111111]'
                  }`}
                >
                  {isTh ? 'เมืองท่า / จังหวัดชายแดน' : 'TREATY PORT / BORDER PROV'}
                </button>
              </div>

              {isBilateral && (
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      setBilateralTab('A');
                      setSelectedStateId(null);
                      setSelectedProvinceId(null);
                    }}
                    className={`cursor-pointer border border-[#111111] px-2 py-0.5 font-mono text-[10px] font-bold uppercase ${
                      bilateralTab === 'A' ? 'bg-[#111111] text-white' : 'bg-[#FAFAF7] text-[#111111]'
                    }`}
                  >
                    {isTh ? 'เรียกร้องจากศัตรู' : 'OUR DEMANDS (A)'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setBilateralTab('B');
                      setSelectedStateId(null);
                      setSelectedProvinceId(null);
                    }}
                    className={`cursor-pointer border border-[#111111] px-2 py-0.5 font-mono text-[10px] font-bold uppercase ${
                      bilateralTab === 'B' ? 'bg-[#111111] text-white' : 'bg-[#FAFAF7] text-[#111111]'
                    }`}
                  >
                    {isTh ? 'เสนอแลกเปลี่ยน' : 'OUR CONCESSIONS (B)'}
                  </button>
                </div>
              )}
            </div>

            {/* Interactive SVG Post-Treaty Preview Map */}
            <div className="relative h-[200px] w-full shrink-0 overflow-hidden border-b border-[#111111] bg-[#DCE4EE] sm:h-[245px]">
              <svg
                viewBox={theatreData.viewBox}
                preserveAspectRatio="xMidYMid meet"
                className="h-full w-full"
              >
                {theatreData.theatreStates.map((st) => {
                  const proj = projectedStateOwner.get(st.id);
                  const ownerId = proj?.owner ?? st.controller;
                  const fillColor = FACTIONS[ownerId]?.color ?? '#94A3B8';
                  const isSel = activeStateObj?.id === st.id;
                  const isClaimable = activeTargetSet.has(st.controller);
                  return (
                    <g
                      key={st.id}
                      onClick={() => {
                        setSelectedStateId(st.id);
                        setSelectedProvinceId(null);
                        setFeedback(null);
                      }}
                      style={{ cursor: 'pointer' }}
                    >
                      <path
                        d={st.pathD}
                        fill={fillColor}
                        fillOpacity={isSel ? 0.95 : isClaimable ? 0.78 : 0.42}
                        stroke={isSel ? '#D92B2B' : '#111111'}
                        strokeWidth={isSel ? 2.4 : 0.9}
                        vectorEffect="non-scaling-stroke"
                      />
                      {proj?.tag && (
                        <text
                          x={st.cx}
                          y={st.cy}
                          textAnchor="middle"
                          fontSize="9"
                          fontWeight="800"
                          fontFamily="JetBrains Mono, monospace"
                          fill="#111111"
                          stroke="#FAFAF7"
                          strokeWidth="2.2"
                          paintOrder="stroke"
                          style={{ pointerEvents: 'none' }}
                        >
                          {proj.tag}
                        </text>
                      )}
                    </g>
                  );
                })}
              </svg>
              <div className="pointer-events-none absolute top-1.5 left-2 border border-[#111111] bg-[#FAFAF7]/95 px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase">
                {isTh ? 'แผนที่จำลองพรมแดนหลังสนธิสัญญา (คลิกรัฐเพื่อเลือก)' : 'LIVE POST-TREATY MAP PREVIEW (CLICK STATE)'}
              </div>
            </div>

            {/* Bottom Picker: State Directory OR Single-Province Treaty Port/Border Inspector */}
            <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-[#FAFAF7] p-2.5">
              {claimMode === 'state' ? (
                <>
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <span className="font-mono text-[10px] font-extrabold tracking-wider uppercase">
                      {isTh ? `รัฐเป้าหมาย (${targetStates.length})` : `TARGET STATES (${targetStates.length})`}
                    </span>
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder={isTh ? 'ค้นหาชื่อรัฐ...' : 'Filter states...'}
                      className="w-40 border border-[#111111] bg-[#F4F2EC] px-2 py-0.5 font-mono text-[10px] outline-none"
                    />
                  </div>
                  <div className="grid min-h-0 flex-1 grid-cols-2 gap-1 overflow-y-auto pr-1 sm:grid-cols-3">
                    {targetStates.map((st) => {
                      const isSel = activeStateObj?.id === st.id;
                      const claimed = conf.demands.some((d) => d.stateId === st.id);
                      const cost = computeDemandCost(strategic, {
                        kind: 'take_state',
                        claimant: activeClaimant,
                        targetFaction: st.controller,
                        stateId: st.id,
                      });
                      return (
                        <button
                          key={st.id}
                          type="button"
                          onClick={() => {
                            setSelectedStateId(st.id);
                            setSelectedProvinceId(null);
                            setFeedback(null);
                          }}
                          className={`flex cursor-pointer flex-col items-start border px-2 py-1 text-left transition-colors ${
                            isSel
                              ? 'border-[#D92B2B] bg-[#FFF5F5]'
                              : claimed
                                ? 'border-[#1B3B6F] bg-[#EEF2FA]'
                                : 'border-[#111111]/30 bg-[#F4F2EC] hover:border-[#111111]'
                          }`}
                        >
                          <span className="w-full truncate font-sans text-[11px] font-bold">
                            {isTh ? st.nameTh : st.nameEn}
                          </span>
                          <span className="font-mono text-[9px] text-[#555555]">
                            {st.controller} · {st.provCount}p · {cost}pt
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </>
              ) : (
                <>
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <span className="font-mono text-[10px] font-extrabold text-[#D92B2B] uppercase">
                      {activeStateObj
                        ? isTh
                          ? `จังหวัดในรัฐ ${activeStateObj.name.th} (กันพรมแดนแหว่ง)`
                          : `PROVINCES IN ${activeStateObj.name.en.toUpperCase()} (ANTI-BORDERGORE)`
                        : isTh ? 'เลือกรัฐจากแผนที่ก่อน' : 'SELECT A STATE ON MAP FIRST'}
                    </span>
                    <span className="font-mono text-[9px] text-[#555555]">
                      {isTh ? 'อนุญาตเฉพาะเมืองท่า / ชายแดนติดกัน / แกนกลาง' : 'TREATY PORTS / CONTIGUOUS / CORES ONLY'}
                    </span>
                  </div>
                  <div className="min-h-0 flex-1 space-y-1 overflow-y-auto pr-1">
                    {selectableProvincesInState.slice(0, 40).map((p) => (
                      <div
                        key={p.id}
                        className={`flex items-center justify-between gap-2 border px-2 py-1 ${
                          p.legal ? 'border-[#111111]/40 bg-[#F4F2EC]' : 'border-[#111111]/15 bg-[#EFECE5] opacity-65'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="truncate font-sans text-[11px] font-bold">
                              {isTh ? p.nameTh : p.nameEn}
                            </span>
                            {p.isTreatyPort && (
                              <span className="border border-[#1B3B6F] bg-[#1B3B6F] px-1 font-mono text-[8px] font-bold text-white uppercase">
                                TREATY PORT
                              </span>
                            )}
                            <span className="font-mono text-[9px] text-[#555555]">VP {p.vp}</span>
                          </div>
                          <div className="truncate font-mono text-[9px] text-[#555555]">
                            {isTh ? p.reasonTh : p.reasonEn}
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={!p.legal}
                          onClick={() => {
                            setSelectedProvinceId(p.id);
                            handleAddClause('take_province', { provinceId: p.id });
                          }}
                          className={`shrink-0 border px-2 py-0.5 font-mono text-[10px] font-bold uppercase ${
                            p.legal
                              ? 'cursor-pointer border-[#111111] bg-[#D92B2B] text-white hover:bg-[#111111]'
                              : 'cursor-not-allowed border-[#999999] bg-[#DDDDDD] text-[#777777]'
                          }`}
                        >
                          {p.legal ? `${isTh ? 'ยึด' : 'CLAIM'} (${p.cost}p)` : isTh ? 'บล็อก' : 'BLOCKED'}
                        </button>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </div>
          </div>

          {/* RIGHT: Clause Actions, Bilateral Score Breakdown, Draft Clauses & Round Log (5 cols) */}
          <div className="flex min-h-0 flex-col overflow-hidden bg-[#F4F2EC] md:col-span-5">
            {/* Selected State & Clause Action Bar */}
            <div className="border-b border-[#111111] bg-[#FAFAF7] p-2.5">
              <div className="mb-1.5 flex items-center justify-between">
                <span className="font-mono text-[10px] font-extrabold tracking-wider uppercase">
                  {activeStateObj
                    ? `${isTh ? activeStateObj.name.th : activeStateObj.name.en} (${activeStateController ?? '—'})`
                    : isTh ? 'เลือกรัฐเพื่อร่างข้อตกลง' : 'SELECT STATE TO DRAFT CLAUSE'}
                </span>
                {stateLegality && (
                  <span className="font-mono text-[9px] font-bold text-[#1B3B6F]">
                    {stateLegality.isCore ? (isTh ? 'แกนกลาง -50%' : 'CORE -50%') : `${stateAnnexCost}p`}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-2 gap-1">
                <button
                  type="button"
                  disabled={!activeStateObj || !stateLegality?.legal}
                  onClick={() => handleAddClause('take_state')}
                  className="cursor-pointer border border-[#111111] bg-[#1B3B6F] px-2 py-1 font-mono text-[10px] font-bold text-white uppercase hover:bg-[#111111] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {isTh ? `ผนวกทั้งรัฐ (${stateAnnexCost}p)` : `TAKE STATE (${stateAnnexCost}p)`}
                </button>
                <button
                  type="button"
                  disabled={!activeStateObj}
                  onClick={() => handleAddClause('war_reparations')}
                  className="cursor-pointer border border-[#111111] bg-[#FAFAF7] px-2 py-1 font-mono text-[10px] font-bold uppercase hover:bg-[#111111] hover:text-white disabled:opacity-40"
                >
                  {isTh ? 'ค่าปฏิกรรม 365วัน (55p)' : 'REPARATIONS 365D (55p)'}
                </button>
                <button
                  type="button"
                  disabled={!activeStateObj}
                  onClick={() => handleAddClause('demilitarize')}
                  className="cursor-pointer border border-[#111111] bg-[#FAFAF7] px-2 py-1 font-mono text-[10px] font-bold uppercase hover:bg-[#111111] hover:text-white disabled:opacity-40"
                >
                  {isTh ? 'เขตปลอดทหาร DMZ (45p)' : 'DEMILITARIZE (45p)'}
                </button>
                <button
                  type="button"
                  disabled={!activeStateObj || activeStateObj.owner === activeTargetLead}
                  onClick={() => handleAddClause('return_core', { beneficiaryFaction: activeStateObj?.owner })}
                  className="cursor-pointer border border-[#111111] bg-[#FAFAF7] px-2 py-1 font-mono text-[10px] font-bold uppercase hover:bg-[#111111] hover:text-white disabled:opacity-40"
                >
                  {isTh ? 'คืนรัฐแกนกลาง (30p)' : 'RETURN CORE (30p)'}
                </button>
                <button
                  type="button"
                  onClick={() => handleAddClause('puppet')}
                  className="cursor-pointer border border-[#111111] bg-[#FAFAF7] px-2 py-1 font-mono text-[10px] font-bold uppercase hover:bg-[#D92B2B] hover:text-white"
                >
                  {isTh ? `ตั้งหุ่นเชิด ${activeTargetLead} (${puppetCost}p)` : `PUPPET ${activeTargetLead} (${puppetCost}p)`}
                </button>
                <button
                  type="button"
                  onClick={() => handleAddClause('force_bloc')}
                  className="cursor-pointer border border-[#111111] bg-[#FAFAF7] px-2 py-1 font-mono text-[10px] font-bold uppercase hover:bg-[#1B3B6F] hover:text-white"
                >
                  {isTh ? `ดึงเข้ากลุ่มพันธมิตร (80p)` : `FORCE BLOC (80p)`}
                </button>
              </div>

              {liberatableFactions.length > 0 && (
                <div className="mt-1.5 flex flex-wrap items-center gap-1">
                  <span className="font-mono text-[9px] font-bold text-[#555555] uppercase">
                    {isTh ? 'ปลดปล่อย (60p):' : 'LIBERATE (60p):'}
                  </span>
                  {liberatableFactions.map((lf) => (
                    <button
                      key={lf}
                      type="button"
                      onClick={() => handleAddClause('liberate', { beneficiaryFaction: lf })}
                      className="cursor-pointer border border-[#111111] bg-[#F4F2EC] px-1.5 py-0.5 font-mono text-[9px] font-bold hover:bg-[#111111] hover:text-white"
                    >
                      {lf}
                    </button>
                  ))}
                </div>
              )}

              {feedback && (
                <div className="mt-1.5 border border-[#D92B2B] bg-[#FFF5F5] px-2 py-1 font-mono text-[10px] font-bold text-[#D92B2B]">
                  {feedback}
                </div>
              )}
            </div>

            {/* Bilateral Acceptance Breakdown (if Bilateral mode) */}
            {isBilateral && bilateralEval && (
              <div className="border-b border-[#111111] bg-[#EFECE5] px-2.5 py-1.5">
                <div className="mb-1 flex items-center justify-between font-mono text-[10px] font-extrabold uppercase">
                  <span>{isTh ? 'การประเมินการยอมรับของฝ่ายตรงข้าม' : 'AI ACCEPTANCE BREAKDOWN'}</span>
                  <span className={bilateralEval.accepted ? 'text-[#15803D]' : 'text-[#D92B2B]'}>
                    {bilateralEval.score >= 0 ? `+${bilateralEval.score}` : bilateralEval.score}
                  </span>
                </div>
                <div className="max-h-[76px] space-y-0.5 overflow-y-auto font-mono text-[9.5px]">
                  {bilateralEval.breakdown.map((f, idx) => (
                    <div key={idx} className="flex justify-between">
                      <span className="truncate pr-2 text-[#333333]">{isTh ? f.labelTh : f.labelEn}</span>
                      <span className={`font-bold ${f.delta >= 0 ? 'text-[#15803D]' : 'text-[#D92B2B]'}`}>
                        {f.delta >= 0 ? `+${f.delta}` : f.delta}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Drafted Treaty Clauses + Round Chronicle */}
            <div className="flex min-h-0 flex-1 flex-col overflow-hidden p-2.5">
              <div className="mb-1 flex items-center justify-between font-mono text-[10px] font-extrabold uppercase">
                <span>
                  {isTh ? `ร่างข้อตกลงสนธิสัญญา (${conf.demands.length})` : `DRAFT TREATY CLAUSES (${conf.demands.length})`}
                </span>
                <span className="text-[9px] text-[#555555]">
                  {isTh ? 'สงบศึกอัตโนมัติ 365 วัน' : '+365D TRUCE'}
                </span>
              </div>

              <div className="min-h-0 flex-1 space-y-1 overflow-y-auto pr-1">
                {conf.demands.length === 0 ? (
                  <div className="border border-dashed border-[#111111]/30 bg-[#FAFAF7] p-2.5 text-center font-mono text-[10px] text-[#666666]">
                    {isTh
                      ? 'ยังไม่มีข้อตกลง — หากลงนามทันทีจะเป็นการสงบศึกแบบไม่เสียดินแดน (White Peace)'
                      : 'No clauses drafted yet — signing now enacts a White Peace with a 365-day Truce.'}
                  </div>
                ) : (
                  conf.demands.map((d) => (
                    <div
                      key={d.id}
                      className="flex items-center justify-between gap-2 border border-[#111111] bg-[#FAFAF7] px-2 py-1"
                    >
                      <div className="min-w-0">
                        <span className="mr-1.5 font-mono text-[9px] font-extrabold text-[#1B3B6F]">
                          [{d.side}]
                        </span>
                        <span className="font-sans text-[10.5px] font-bold">{formatDemandLabel(d)}</span>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <span className="font-mono text-[9.5px] text-[#555555]">{d.cost}p</span>
                        <button
                          type="button"
                          onClick={() => removePeaceDemandAction(d.id)}
                          className="cursor-pointer border border-[#111111] px-1 font-mono text-[9px] font-bold hover:bg-[#D92B2B] hover:text-white"
                          title={isTh ? 'ลบข้อตกลง' : 'Remove clause'}
                        >
                          ✕
                        </button>
                      </div>
                    </div>
                  ))
                )}

                {/* Compact Conference Log */}
                {conf.log.length > 0 && (
                  <div className="mt-2 border-t border-[#111111]/25 pt-1.5">
                    <div className="mb-1 font-mono text-[9px] font-bold text-[#555555] uppercase">
                      {isTh ? 'บันทึกการประชุม' : 'CONFERENCE CHRONICLE'}
                    </div>
                    {conf.log.slice(-4).reverse().map((entry, idx) => (
                      <div key={idx} className="font-mono text-[9.5px] text-[#444444]">
                        [R{entry.round}] {isTh ? entry.textTh : entry.textEn}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Action Footer */}
            <div className="flex flex-wrap items-center justify-end gap-1.5 border-t-2 border-[#111111] bg-[#FAFAF7] px-3 py-2">
              {!isBilateral && (
                <button
                  type="button"
                  onClick={stepPeaceRoundAction}
                  className="cursor-pointer border border-[#111111] bg-[#F4F2EC] px-2.5 py-1 font-mono text-[10px] font-extrabold uppercase hover:bg-[#111111] hover:text-white"
                >
                  {isTh ? `ส่งรอบที่ ${conf.round} (AI เสนอต่อ)` : `SUBMIT ROUND ${conf.round} (AI BID)`}
                </button>
              )}
              <button
                type="button"
                onClick={handleSign}
                disabled={isBilateral && bilateralEval ? !bilateralEval.accepted : false}
                className="cursor-pointer border border-[#111111] bg-[#D92B2B] px-3.5 py-1 font-mono text-[11px] font-black tracking-wide text-white uppercase hover:bg-[#111111] disabled:cursor-not-allowed disabled:opacity-40"
              >
                {isTh ? 'ลงนามและบังคับใช้สนธิสัญญา' : 'SIGN & ENFORCE TREATY'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
