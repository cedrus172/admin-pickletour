// Trang dựng sơ đồ giải: chọn thể thức, xếp nhánh bằng kéo thả, xem thay đổi rồi áp dụng vào giải.
import React, { useMemo, useState, useEffect, useRef, startTransition } from "react";
import { Button, Dialog, DialogActions, DialogContent, DialogTitle, Menu, MenuItem } from "dreamspos/ui";
import { Redo as RedoIcon, Undo as UndoIcon } from "@mui/icons-material";
import { useNavigate, useParams } from "react-router-dom";
import { toast } from "react-toastify";
import {
  useGetTournamentQuery,
  useCommitTournamentPlanMutation,
  useGetTournamentBracketsQuery,
  useSuggestTournamentPlanMutation,
  useGetRegistrationsQuery,
  useGetTournamentPlanQuery,
  useUpdateTournamentPlanMutation,
  useRebuildKnockoutBracketMutation,
} from "slices/tournamentsApiSlice";
import DashboardLayout from "examples/LayoutContainers/DashboardLayout";
import DashboardNavbar from "examples/Navbars/DashboardNavbar";
import { PageTop, Tag, confirmDialog } from "dreamspos/kit";
import TournamentTabs from "./TournamentTabs";
import { getTournamentNameDisplayMode, getTournamentTeamName } from "utils/tournamentName";
import useBlueprintDraft from "./useBlueprintDraft";
import useBlueprintImpact from "./useBlueprintImpact";
import { lateRematchPairs, planWithLateRematch } from "./lateRematch";
import BracketCanvas, { SeatDragArea, WaitingTray } from "./blueprint/BracketCanvas";
import FlowBar from "./blueprint/FlowBar";
import GroupsBoard from "./blueprint/GroupsBoard";
import SeatPicker from "./blueprint/SeatPicker";
import QuickStart from "./blueprint/QuickStart";
import RulesCard from "./blueprint/RulesCard";
import ApplyDialog, { plainReason } from "./blueprint/ApplyDialog";
import { Choice, NumberBox, Toggle } from "./blueprint/parts";
import { doubleElimSections, knockoutSections, playoffSections } from "./blueprint/boards";
import {
  BLANK,
  checkPlan,
  evenSizes,
  fillPlayoffFromGroups,
  fitDrawSize,
  isBlank,
  koEntrants,
  maxPoRounds,
  putSeat,
  readSeat,
  roundRobin,
  sameRule,
  seatKey,
  seatsOf,
} from "./blueprint/model";
import "./blueprint/blueprint.css";

/* ===== Helpers ===== */
const ceilPow2 = (n) => (n <= 1 ? 1 : 1 << Math.ceil(Math.log2(n)));
const nextPow2 = ceilPow2;
const RR_MATCHES = (size) => (size >= 2 ? (size * (size - 1)) / 2 : 0);
const makeStageId = (idx) => `V${idx + 1}`; // V1, V2,...
const BYE = { type: "bye", ref: null, label: "BYE" };
const KO_FORMAT_SINGLE = "single_elim";
const KO_FORMAT_DOUBLE = "double_elim";
const KO_ROUND_KEYS = ["F", "SF", "QF", "R16", "R32", "R64", "R128", "R256", "R512", "R1024"];
const isTruthyFlag = (value) => value === true || value === 1 || value === "true" || value === "1";
const getKoAvoidRematchBranchesFlag = (plan = {}, fallback = {}) =>
  isTruthyFlag(
    plan.avoidRematchBranches ??
      plan.protectRematches ??
      plan.avoidRematches ??
      fallback.avoidRematchBranches ??
      fallback.protectRematches ??
      fallback.avoidRematches
  );
const normalizeKoFormat = (value) =>
  String(value || KO_FORMAT_SINGLE).trim().toLowerCase() === KO_FORMAT_DOUBLE
    ? KO_FORMAT_DOUBLE
    : KO_FORMAT_SINGLE;
const normalizeKoRoundKey = (value) => {
  if (!value) return null;
  const upper = String(value).trim().toUpperCase();
  return KO_ROUND_KEYS.includes(upper) ? upper : null;
};
const getKoRoundKeyFromDrawSize = (drawSize) => {
  const size = Math.max(2, nextPow2(Number(drawSize || 2)));
  if (size === 2) return "F";
  if (size === 4) return "SF";
  if (size === 8) return "QF";
  return `R${size}`;
};
const getKoDrawSizeFromRoundKey = (roundKey) => {
  const normalized = normalizeKoRoundKey(roundKey);
  if (!normalized) return 0;
  if (normalized === "F") return 2;
  if (normalized === "SF") return 4;
  if (normalized === "QF") return 8;
  if (normalized.startsWith("R")) return Math.max(2, nextPow2(Number(normalized.slice(1)) || 0));
  return 0;
};
const getKoMinDrawSize = (format) =>
  normalizeKoFormat(format) === KO_FORMAT_DOUBLE ? 4 : 2;
const getKoConfiguredDrawSize = (plan = {}) => {
  const format = normalizeKoFormat(plan?.format);
  const min = getKoMinDrawSize(format);
  return Math.max(min, nextPow2(Number(plan?.drawSize || min)));
};
const clampDoubleElimStartRoundKey = (roundKey, configuredDrawSize) => {
  const maxSize = Math.max(4, nextPow2(Number(configuredDrawSize || 4)));
  const normalized = normalizeKoRoundKey(roundKey);
  if (normalized) {
    const roundSize = getKoDrawSizeFromRoundKey(normalized);
    if (roundSize >= 4 && roundSize <= maxSize) return normalized;
  }
  return getKoRoundKeyFromDrawSize(maxSize);
};
const getKoDrawSize = (plan = {}) => getKoConfiguredDrawSize(plan);
const buildKoPlanState = (plan = {}, fallback = {}) => {
  const format = normalizeKoFormat(plan.format ?? fallback.format);
  const stateDrawSize = getKoConfiguredDrawSize({
    format,
    drawSize: plan.drawSize ?? fallback.drawSize,
  });
  const startRoundKey =
    format === KO_FORMAT_DOUBLE
      ? clampDoubleElimStartRoundKey(
          plan?.doubleElim?.startRoundKey ?? fallback?.doubleElim?.startRoundKey,
          stateDrawSize
        )
      : null;
  return {
    ...fallback,
    ...plan,
    drawSize: stateDrawSize,
    seeds: Array.isArray(plan.seeds)
      ? plan.seeds
      : Array.isArray(fallback.seeds)
        ? fallback.seeds
        : [],
    avoidRematchBranches: getKoAvoidRematchBranchesFlag(plan, fallback),
    format,
    ...(format === KO_FORMAT_DOUBLE
      ? {
          doubleElim: {
            hasGrandFinalReset:
              !!(
                plan?.doubleElim?.hasGrandFinalReset ??
                fallback?.doubleElim?.hasGrandFinalReset
              ),
            startRoundKey,
          },
        }
      : {
          doubleElim: undefined,
        }),
  };
};

/* ===== PO (non-2^n) helpers ===== */
const maxPoRoundsFor = (n) => {
  const N = Math.max(0, Number(n) || 0);
  const losers1 = Math.floor(N / 2);
  return Math.max(1, 1 + (losers1 > 0 ? Math.floor(Math.log2(losers1)) : 0));
};
const poMatchesForRound = (n, round) => {
  const N = Math.max(0, Number(n) || 0);
  const r = Math.max(1, Number(round) || 1);
  if (r === 1) return Math.max(1, Math.ceil(N / 2)); // lẻ thì trận cuối BYE
  let losersPool = Math.floor(N / 2);
  for (let k = 2; k < r; k++) losersPool = Math.floor(losersPool / 2);
  return Math.max(1, Math.ceil(losersPool / 2)); // lẻ thì trận cuối BYE
};
const roundTitleByPairs = (pairs) => {
  if (pairs === 1) return "Chung kết";
  if (pairs === 2) return "Bán kết";
  if (pairs === 4) return "Tứ kết";
  if (pairs === 8) return "Vòng 1/8";
  return `Vòng (${pairs} trận)`;
};

const getKoStartRoundLabel = (roundKeyOrDrawSize) => {
  const size =
    typeof roundKeyOrDrawSize === "number"
      ? Math.max(2, nextPow2(Number(roundKeyOrDrawSize || 2)))
      : getKoDrawSizeFromRoundKey(roundKeyOrDrawSize);
  if (!size) return "Chưa xác định";
  return `${roundTitleByPairs(size / 2)} (${size} đội)`;
};

const buildDoubleElimStartRoundOptions = (currentDrawSize = 4) => {
  const maxSize = Math.max(4, nextPow2(Number(currentDrawSize || 4)));
  const options = [];
  for (let size = maxSize; size >= 4; size /= 2) {
    options.push({
      value: getKoRoundKeyFromDrawSize(size),
      label: getKoStartRoundLabel(size),
    });
  }
  return options;
};

const formatGroupRankLabel = ({ stage, groupCode, rank, wildcardOrder }) => {
  const st = stage ?? "?";
  const group = groupCode ? String(groupCode) : "";
  const place = rank ?? "?";
  const wildcard = Math.max(1, Number(wildcardOrder || 1));
  if (group) return `V${st}-B${group}-#${place}`;
  return `V${st}-Top ${wildcard} hạng ${place}`;
};

/* ===== PO rematch helpers for ladder (ước lượng theo losers-cascade) ===== */
function _extractRoundOrder1(seed) {
  // order trả về 1-based
  const r = Number(seed?.ref?.round || 0);
  const t1 = Number((seed?.ref?.order ?? -1) + 1);
  return { r, t1 };
}
/** Trong PO losers-cascade:
 *  Winner ở Vr, thứ tự t1 => đến từ block losers V1 có kích thước 2^(r-1), bắt đầu tại (t1-1)*block+1
 *  n1 = số trận V1 (ceil(drawSize/2))
 */
function _v1BlockRangeFor(weakRound, t1, n1) {
  const bs = Math.max(1, 1 << Math.max(0, weakRound - 1)); // 2^(r-1)
  const start = (t1 - 1) * bs + 1;
  const end = Math.min(n1, start + bs - 1);
  return [start, end];
}
/** Ước lượng: a và b đã gặp nhau ở PO chưa?
 *  - Nếu một là W-V1-Tx và cái kia là W-Vr-Ty (r>=2), kiểm tra Tx có nằm trong block V1 losers của Ty không.
 *  - Trường hợp cả hai đều r>=2: bỏ qua (không chắc chắn), coi như không đánh dấu "đã gặp".
 */
function _hasRematchPO(a, b, poDrawSize) {
  if (!a || !b) return false;
  if (a.type !== "stageMatchWinner" || b.type !== "stageMatchWinner") return false;

  const n1 = poMatchesForRound(poDrawSize, 1); // số trận V1
  const { r: ra, t1: ta } = _extractRoundOrder1(a);
  const { r: rb, t1: tb } = _extractRoundOrder1(b);

  if (ra === 1 && rb >= 2) {
    const [lo, hi] = _v1BlockRangeFor(rb, tb, n1);
    return ta >= lo && ta <= hi;
  }
  if (rb === 1 && ra >= 2) {
    const [lo, hi] = _v1BlockRangeFor(ra, ta, n1);
    return tb >= lo && tb <= hi;
  }
  return false; // cả hai r>=2: không khẳng định -> không tính là tái đấu
}

const seedLabel = (seed) => {
  if (!seed || !seed.type) return "—";
  if (seed.label) return seed.label;
  switch (seed.type) {
    case "groupRank": {
      const st = seed.ref?.stage ?? "?";
      const g = seed.ref?.groupCode;
      const r = seed.ref?.rank ?? "?";
      const wildcardOrder = Number(seed.ref?.wildcardOrder || 0);
      return formatGroupRankLabel({ stage: st, groupCode: g, rank: r, wildcardOrder });
    }
    case "stageMatchWinner": {
      const r = seed.ref?.round ?? "?";
      const t = (seed.ref?.order ?? -1) + 1;
      return `W-V${r}-T${t}`;
    }
    case "stageMatchLoser": {
      const r = seed.ref?.round ?? "?";
      const t = (seed.ref?.order ?? -1) + 1;
      return `L-V${r}-T${t}`;
    }
    case "bye":
      return "BYE";
    case "registration": {
      const hasReg = !!(seed.ref && (seed.ref.registration || seed.ref.reg));
      return hasReg ? "Registration" : "—";
    }
    default:
      return "—";
  }
};

/* ====== Rules Editor + CAP ====== */
const DEFAULT_RULES = {
  bestOf: 1,
  pointsToWin: 11,
  winByTwo: true,
  cap: { mode: "none", points: null },
};

// ✅ PO mặc định BO1
const DEFAULT_PO_RULES = {
  bestOf: 1,
  pointsToWin: 11,
  winByTwo: true,
  cap: { mode: "none", points: null },
};

// Số timeout mỗi đội/game + nghỉ y tế toàn trận. Trống = mặc định của trận (2 / 1).
const TIMEOUT_RULE_KEYS = ["timeoutPerGame", "medicalTimeouts"];
const pickTimeoutRules = (r) => {
  const out = {};
  TIMEOUT_RULE_KEYS.forEach((key) => {
    const raw = r?.[key];
    if (raw === null || raw === undefined || raw === "") return;
    const n = Number(raw);
    if (Number.isFinite(n) && n >= 0 && n <= 20) out[key] = Math.trunc(n);
  });
  return out;
};

const normalizeRulesForState = (r = {}, fallback = DEFAULT_RULES) => ({
  bestOf: Number(r.bestOf ?? fallback.bestOf),
  pointsToWin: Number(r.pointsToWin ?? fallback.pointsToWin),
  winByTwo: !!(r.winByTwo ?? fallback.winByTwo),
  cap: {
    mode: String(r?.cap?.mode ?? fallback.cap.mode),
    points: r?.cap?.points === null || r?.cap?.points === undefined ? null : Number(r.cap.points),
  },
  ...pickTimeoutRules(r),
});
const winnerRoundMatchCode = (baseRound, roundIndex, order) =>
  `V${baseRound + roundIndex - 1}-T${order}`;

  const loserRoundMatchCode = (baseRound, roundIndex, order) =>
    `V${baseRound + roundIndex - 1}-NT-T${order}`;

const grandFinalMatchCode = (baseRound, finalLbRoundIndex, order = 1) =>
  `V${baseRound + finalLbRoundIndex}-T${order}`;

const previewMatchCodePrefix = (matchCode) => String(matchCode || "").replace(/-T\d+$/, "");

const getLosersRoundPreviewTitle = (losersBaseRound, roundNo, finalRoundIndex) => {
  const currentPrefix = previewMatchCodePrefix(loserRoundMatchCode(losersBaseRound, roundNo, 1));
  if (roundNo === finalRoundIndex) return `${currentPrefix} • Chung kết nhánh thua`;
  return `${currentPrefix} • Nhánh thua ${roundNo}`;
};

function buildDoubleElimPreviewFromPlan(planKO, baseRound = 1) {
  const drawSize = getKoConfiguredDrawSize({ ...planKO, format: KO_FORMAT_DOUBLE });
  const winnersRounds = Math.round(Math.log2(drawSize));
  const firstPairs = drawSize / 2;
  const startRoundKey = clampDoubleElimStartRoundKey(planKO?.doubleElim?.startRoundKey, drawSize);
  const startDrawSize = Math.max(4, getKoDrawSizeFromRoundKey(startRoundKey) || drawSize);
  const startWinnersRoundIndex = Math.max(
    1,
    Math.round(Math.log2(drawSize / startDrawSize)) + 1
  );
  const losersBaseRound = baseRound + startWinnersRoundIndex - 1;

  const winnersBracket = [];
  const r1 = Array.from({ length: firstPairs }, (_, i) => {
    const found = (planKO?.seeds || []).find((seed) => Number(seed.pair) === i + 1);
    const A = found?.A || { type: "registration", label: "—" };
    const B = found?.B || { type: "registration", label: "—" };
    return {
      id: winnerRoundMatchCode(baseRound, 1, i + 1),
      pairIndex: i + 1,
      teams: [
        { name: seedLabel(A), __seed: A, __pair: i + 1, __slot: "A" },
        { name: seedLabel(B), __seed: B, __pair: i + 1, __slot: "B" },
      ],
    };
  });
  winnersBracket.push({
    title: `${roundTitleByPairs(firstPairs)} nhánh thắng`,
    seeds: r1,
  });

  let prevPairs = firstPairs;
  for (let roundIndex = 2; roundIndex <= winnersRounds; roundIndex += 1) {
    const pairs = Math.ceil(prevPairs / 2);
    winnersBracket.push({
      title: `${roundTitleByPairs(pairs)} nhánh thắng`,
      seeds: Array.from({ length: pairs }, (_, idx) => ({
        id: winnerRoundMatchCode(baseRound, roundIndex, idx + 1),
        teams: [
          { name: `W-${winnerRoundMatchCode(baseRound, roundIndex - 1, idx * 2 + 1)}` },
          { name: `W-${winnerRoundMatchCode(baseRound, roundIndex - 1, idx * 2 + 2)}` },
        ],
      })),
    });
    prevPairs = pairs;
  }

  const losersBracket = [];
  const openingPairs = Math.max(1, startDrawSize / 4);
  let currentLosersRoundIndex = 1;

  losersBracket.push({
    title: "",
    seeds: Array.from({ length: openingPairs }, (_, idx) => ({
      id: loserRoundMatchCode(losersBaseRound, currentLosersRoundIndex, idx + 1),
      teams: [
        {
          name: `L-${winnerRoundMatchCode(
            baseRound,
            startWinnersRoundIndex,
            idx * 2 + 1
          )}`,
        },
        {
          name: `L-${winnerRoundMatchCode(
            baseRound,
            startWinnersRoundIndex,
            idx * 2 + 2
          )}`,
        },
      ],
    })),
  });

  for (
    let winnersRound = startWinnersRoundIndex + 1;
    winnersRound < winnersRounds;
    winnersRound += 1
  ) {
    const entryRoundIndex = currentLosersRoundIndex + 1;
    const consolidateRoundIndex = currentLosersRoundIndex + 2;
    const winnersRoundMatchCount = Math.max(1, drawSize / 2 ** winnersRound);

    losersBracket.push({
      title: "",
      seeds: Array.from({ length: winnersRoundMatchCount }, (_, idx) => ({
        id: loserRoundMatchCode(losersBaseRound, entryRoundIndex, idx + 1),
        teams: [
          {
            name: `W-${loserRoundMatchCode(
              losersBaseRound,
              entryRoundIndex - 1,
              idx + 1
            )}`,
          },
          { name: `L-${winnerRoundMatchCode(baseRound, winnersRound, idx + 1)}` },
        ],
      })),
    });

    losersBracket.push({
      title: "",
      seeds: Array.from({ length: Math.ceil(winnersRoundMatchCount / 2) }, (_, idx) => ({
        id: loserRoundMatchCode(losersBaseRound, consolidateRoundIndex, idx + 1),
        teams: [
          {
            name: `W-${loserRoundMatchCode(
              losersBaseRound,
              entryRoundIndex,
              idx * 2 + 1
            )}`,
          },
          {
            name: `W-${loserRoundMatchCode(
              losersBaseRound,
              entryRoundIndex,
              idx * 2 + 2
            )}`,
          },
        ],
      })),
    });

    currentLosersRoundIndex = consolidateRoundIndex;
  }

  const finalLbRoundIndex = currentLosersRoundIndex + 1;
  const finalLbSourceRoundIndex = Math.max(1, finalLbRoundIndex - 1);
  losersBracket.push({
    title: "",
    seeds: [
      {
        id: loserRoundMatchCode(losersBaseRound, finalLbRoundIndex, 1),
        teams: [
          { name: `W-${loserRoundMatchCode(losersBaseRound, finalLbSourceRoundIndex, 1)}` },
          { name: `L-${winnerRoundMatchCode(baseRound, winnersRounds, 1)}` },
        ],
      },
    ],
  });

  const grandFinalRound = losersBaseRound + finalLbRoundIndex;
  const grandFinal = [
    {
      title: `${grandFinalMatchCode(losersBaseRound, finalLbRoundIndex)} • Chung kết tổng`,
      seeds: [
        {
          id: grandFinalMatchCode(losersBaseRound, finalLbRoundIndex, 1),
          teams: [
            { name: `W-${winnerRoundMatchCode(baseRound, winnersRounds, 1)}` },
            { name: `W-${loserRoundMatchCode(losersBaseRound, finalLbRoundIndex, 1)}` },
          ],
        },
      ],
    },
  ];

  if (winnersBracket[0]) {
    winnersBracket[0].title = `${winnerRoundMatchCode(baseRound, 1, 1).split("-T")[0]} • ${roundTitleByPairs(firstPairs)} nhánh thắng`;
  }
  for (let roundIndex = 2; roundIndex <= winnersRounds; roundIndex += 1) {
    const pairs = Math.ceil(firstPairs / 2 ** (roundIndex - 1));
    if (winnersBracket[roundIndex - 1]) {
      winnersBracket[roundIndex - 1].title = `${winnerRoundMatchCode(baseRound, roundIndex, 1).split("-T")[0]} • ${roundTitleByPairs(Math.max(1, pairs))} nhánh thắng`;
    }
  }
  losersBracket.forEach((round, idx) => {
    const roundNo = idx + 1;
    round.title = getLosersRoundPreviewTitle(
      losersBaseRound,
      roundNo,
      finalLbRoundIndex
    );
  });
  if (grandFinal[0]) {
    grandFinal[0].title = `V${grandFinalRound}-T1 • Chung kết tổng`;
  }

  return { winnersBracket, losersBracket, grandFinal };
}

/* ===== Compute PO qualifiers list (winners of V1..Vmax, in order) ===== */
function computePoQualifiers(planPO, poStageIndex /* 0-based in stages */) {
  const N = Math.max(0, Number(planPO?.drawSize || 0));
  const maxR = Math.max(1, Math.min(maxPoRoundsFor(N), Number(planPO?.maxRounds || 1)));
  const list = [];
  for (let r = 1; r <= maxR; r++) {
    const pairs = poMatchesForRound(N, r);
    for (let i = 1; i <= pairs; i++) {
      list.push({
        type: "stageMatchWinner",
        ref: { stageIndex: poStageIndex + 1, round: r, order: i - 1 },
        label: `W-V${r}-T${i}`,
      });
    }
  }
  return list;
}

/* ===== Group → qualifiers matrix ===== */
function buildGroupQualMatrix(groupStage, groupStageIndex, topN) {
  const stNum = groupStageIndex + 1;
  const groups = (groupStage?.config?.groups || []).map(String);
  const N = Math.max(1, Number(topN) || 1);

  const ranks = Array.from({ length: N }, (_, r) =>
    groups.map((g) => ({
      type: "groupRank",
      ref: { stage: stNum, groupCode: g, rank: r + 1 },
      label: `V${stNum}-B${g}-#${r + 1}`,
      __group: g,
      __rank: r + 1,
    }))
  );
  return { groups, ranks };
}

// Random có seed
function seededShuffle(arr = [], seedStr = "42") {
  const input = Array.isArray(arr) ? arr : [];
  let seed = 0;
  for (let i = 0; i < seedStr.length; i++) seed = (seed * 31 + seedStr.charCodeAt(i)) >>> 0;
  function rand() {
    seed = (1664525 * seed + 1013904223) >>> 0;
    return seed / 0xffffffff;
  }
  const a = input.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
/* ===== BYE helpers & fixers ===== */
const isBye = (s) => s?.type === "bye" || s?.label === "BYE" || s?.name === "BYE";

// --- Section helpers: tách nửa/quarter/eighth... để tránh cùng bảng gặp nhau sớm ---
function makeSectionHelpers(firstPairs) {
  const L = Math.max(0, Math.round(Math.log2(Math.max(1, firstPairs))));
  // trọng số: va chạm cùng nửa phạt nặng hơn cùng quarter/eighth...
  const weights = Array.from({ length: L }, (_, i) => 1 << (L - i + 2)); // ví dụ [8,4,2,1]
  const occ = new Map(); // groupCode -> [Set(level0), Set(level1), ...]

  const ensure = (g) => {
    if (!occ.has(g))
      occ.set(
        g,
        Array.from({ length: L }, () => new Set())
      );
    return occ.get(g);
  };

  const sectionsOf = (pairIndexZeroBased) => {
    const ids = [];
    for (let lvl = 1; lvl <= L; lvl++) {
      const buckets = 1 << lvl; // số vùng ở level này
      const size = firstPairs / buckets; // số cặp/pairs mỗi vùng
      const id = Math.floor(pairIndexZeroBased / size);
      ids.push(id); // 0..buckets-1
    }
    return ids; // [halfId, quarterId, eighthId, ...]
  };

  const scoreFor = (groupCodes /* array of string */, pairIndexOneBased) => {
    const pz = (pairIndexOneBased || 1) - 1;
    const secs = sectionsOf(pz);
    let s = 0;
    for (const g of groupCodes) {
      const o = ensure(g);
      for (let k = 0; k < secs.length; k++) {
        if (o[k].has(secs[k])) s += weights[k];
      }
    }
    return s;
  };

  const commit = (groupCodes, pairIndexOneBased) => {
    const pz = (pairIndexOneBased || 1) - 1;
    const secs = sectionsOf(pz);
    for (const g of groupCodes) {
      const o = ensure(g);
      for (let k = 0; k < secs.length; k++) o[k].add(secs[k]);
    }
  };

  return { scoreFor, commit };
}

/** Sửa cặp BYE–BYE bằng cách mượn 1 đội từ cặp phía sau */
function fixDoubleByes(pairs) {
  const totalPairs = pairs.length;
  const nonByeCount = pairs.reduce(
    (acc, p) => acc + (isBye(p.A) ? 0 : 1) + (isBye(p.B) ? 0 : 1),
    0
  );
  if (nonByeCount === 0) return pairs;

  // Không đủ 1 đội/ cặp: dàn đều 1 đội vào các cặp BYE–BYE trước
  if (nonByeCount < totalPairs) {
    const pool = [];
    for (const p of pairs) {
      if (!isBye(p.A)) pool.push(p.A);
      if (!isBye(p.B)) pool.push(p.B);
    }
    for (let i = 0; i < pairs.length && pool.length; i++) {
      if (isBye(pairs[i].A) && isBye(pairs[i].B)) {
        pairs[i].A = pool.shift();
      }
    }
    return pairs;
  }

  // Đủ 1 đội/ cặp: loại bỏ BYE–BYE bằng swap từ cặp sau
  for (let i = 0; i < pairs.length; i++) {
    if (isBye(pairs[i].A) && isBye(pairs[i].B)) {
      // Ưu tiên mượn B từ cặp có 2 đội thật
      let donor = -1;
      for (let j = i + 1; j < pairs.length; j++) {
        if (!isBye(pairs[j].A) && !isBye(pairs[j].B)) {
          donor = j;
          break;
        }
      }
      if (donor >= 0) {
        pairs[i].B = pairs[donor].B;
        pairs[donor].B = BYE;
        continue;
      }
      // Fallback: mượn 1 đội ở cặp 1-đội
      for (let j = i + 1; j < pairs.length; j++) {
        const oneTeam =
          (!isBye(pairs[j].A) && isBye(pairs[j].B)) || (isBye(pairs[j].A) && !isBye(pairs[j].B));
        if (oneTeam) {
          if (!isBye(pairs[j].A)) {
            pairs[i].B = pairs[j].A;
            pairs[j].A = BYE;
          } else {
            pairs[i].B = pairs[j].B;
            pairs[j].B = BYE;
          }
          break;
        }
      }
    }
  }
  return pairs;
}

/** Vị trí seed tiêu chuẩn 2^n (1-indexed seed -> position) */
function seedPositionsPow2(n) {
  const build = (m) => {
    if (m === 1) return [1];
    const prev = build(m >> 1);
    const left = prev.map((p) => 2 * p - 1);
    const right = prev.map((p) => 2 * p);
    return left.concat(right);
  };
  return build(n); // array length n, giá trị 1..n
}
function arrangeLinearIntoKO(linearSeeds, firstPairs, method = "default", seedKey = "ko") {
  const capacity = firstPairs * 2;
  const pool = linearSeeds.slice(0, capacity);
  while (pool.length < capacity) pool.push(BYE);

  const pairs = [];

  if (method === "cross") {
    const half = capacity / 2;
    const left = pool.slice(0, half);
    const right = pool.slice(half);
    for (let i = 0; i < firstPairs; i++) {
      pairs.push({ pair: i + 1, A: left[i] || BYE, B: right[i] || BYE });
    }
  } else if (method === "shift") {
    const left = pool.filter((_, idx) => idx % 2 === 0);
    let right = pool.filter((_, idx) => idx % 2 === 1);
    const s = Math.max(1, Math.floor(firstPairs / 2));
    if (right.length) right = right.slice(s).concat(right.slice(0, s));
    for (let i = 0; i < firstPairs; i++) {
      pairs.push({ pair: i + 1, A: left[i] || BYE, B: right[i] || BYE });
    }
  } else if (method === "random") {
    const shuffled = seededShuffle(pool, seedKey + "_rand");
    for (let i = 0; i < firstPairs; i++) {
      pairs.push({
        pair: i + 1,
        A: shuffled[2 * i] || BYE,
        B: shuffled[2 * i + 1] || BYE,
      });
    }
  } else {
    // default: (1 vs 2), (3 vs 4), ...
    for (let i = 0; i < firstPairs; i++) {
      pairs.push({
        pair: i + 1,
        A: pool[2 * i] || BYE,
        B: pool[2 * i + 1] || BYE,
      });
    }
  }

  // ❗ Chặn BYE–BYE (khi có thể)
  return fixDoubleByes(pairs);
}

/* ----- Rematch-avoid helper dùng _hasRematchPO ----- */
// Ghép "đầu–cuối": lấy mạnh từ đầu, yếu từ cuối; nếu conflict thì dịch dần để tránh.
// Hết yếu -> BYE. Dư yếu -> tự ghép với nhau. Luôn chạy fixDoubleByes ở cuối.
function buildPairsStrongWeakNoRematch(strongArr, weakArr, firstPairs, poDrawSize) {
  const S = strongArr.slice(); // W-V1-T1.. (tăng)
  const W = weakArr.slice(); // W-V2/V3/... (tăng)
  const pairs = [];

  for (let i = 0; i < firstPairs; i++) {
    if (S.length) {
      const s = S.shift();
      if (W.length) {
        // ưu tiên yếu nhất còn lại (cuối mảng); nếu conflict thì tìm ứng viên khác
        let pick = -1;
        for (let idx = W.length - 1; idx >= 0; idx--) {
          if (!_hasRematchPO(s, W[idx], poDrawSize)) {
            pick = idx;
            break;
          }
        }
        if (pick === -1) pick = W.length - 1; // không tránh được thì chấp nhận
        const w = W.splice(pick, 1)[0];
        pairs.push({ pair: i + 1, A: s, B: w });
      } else {
        pairs.push({ pair: i + 1, A: s, B: BYE });
      }
    } else if (W.length >= 2) {
      const b = W.pop();
      const a = W.pop() || BYE;
      pairs.push({ pair: i + 1, A: a, B: b });
    } else if (W.length === 1) {
      pairs.push({ pair: i + 1, A: W.pop(), B: BYE });
    } else {
      pairs.push({ pair: i + 1, A: BYE, B: BYE });
    }
  }
  return fixDoubleByes(pairs);
}

export default function TournamentBlueprintPage() {
  const { id: tournamentId } = useParams();
  const navigate = useNavigate();

  const { data: tournament, isLoading, error } = useGetTournamentQuery(tournamentId);

  // Lấy danh sách brackets đã tạo
  const {
    data: existingBracketsRaw = [],
    isLoading: loadingBrackets,
    isError: bracketsError,
    refetch: refetchBrackets,
  } = useGetTournamentBracketsQuery(tournamentId);

  const existingBrackets = Array.isArray(existingBracketsRaw)
    ? existingBracketsRaw
    : existingBracketsRaw?.items || existingBracketsRaw?.data || [];
  // Lấy plan đã lưu (nếu có)
  const {
    data: savedPlan,
    isLoading: loadingPlan,
    isError: planError,
  } = useGetTournamentPlanQuery(tournamentId);

  // Cập nhật plan (PUT /plan)
  const [updateTournamentPlan, { isLoading: savingDraft }] = useUpdateTournamentPlanMutation();
  const [applyOpen, setApplyOpen] = useState(false);
  const [rebuildAsk, setRebuildAsk] = useState(false);
  const [stageKey, setStageKey] = useState("ko"); // chặng đang chỉnh: groups | po | ko
  const [begun, setBegun] = useState(false);
  const [startOpen, setStartOpen] = useState(false);
  const [seatAt, setSeatAt] = useState(null); // { id, anchor }
  const [methodAnchor, setMethodAnchor] = useState(null);

  // ===== Auto (OpenAI) =====
  const [askingAI, setAskingAI] = useState(false);
  const [suggestTournamentPlan] = useSuggestTournamentPlanMutation();
  // stage toggles (order: Group -> PO -> KO)
  const [includeGroup, setIncludeGroup] = useState(true);
  const [includePO, setIncludePO] = useState(false);

  // Group defaults
  const [groupCount, setGroupCount] = useState(4);
  const [groupSize, setGroupSize] = useState(4);
  const [groupTotal, setGroupTotal] = useState(0);
  const [groupTopN, setGroupTopN] = useState(1);
  const [manualRemainder, setManualRemainder] = useState(false);
  const [groupExtras, setGroupExtras] = useState([]); // mảng extra cho từng bảng (0..groupCount-1)

  // Lấy danh sách đội đăng ký của giải & đếm đội đã thanh toán
  const {
    data: registrations,
    isError: regsError,
  } = useGetRegistrationsQuery(tournamentId); // truyền đúng params slice của bạn

  const paidCount = useMemo(() => {
    const list = Array.isArray(registrations) ? registrations : registrations?.items || [];
    const isPaid = (r) => {
      const s =
        r?.status?.toLowerCase?.() ||
        r?.paymentStatus?.toLowerCase?.() ||
        r?.payment?.status?.toLowerCase?.() ||
        "";
      return (
        r?.isPaid === true ||
        r?.invoice?.paid === true ||
        s === "paid" ||
        s === "success" ||
        s === "completed"
      );
    };
    return list.filter(isPaid).length;
  }, [registrations]);

  const [commitTournamentPlan, { isLoading: committing }] = useCommitTournamentPlanMutation();
  const [rebuildKnockoutBracket, { isLoading: rebuildingKnockout }] =
    useRebuildKnockoutBracketMutation();

  // PO defaults (non-2^n)
  const [poPlan, setPoPlan] = useState({
    drawSize: 8,
    maxRounds: 2,
    seeds: [],
  });

  // KO defaults
  const [koPlan, setKoPlan] = useState(() =>
    buildKoPlanState({ drawSize: 16, seeds: [], format: KO_FORMAT_SINGLE })
  );
  const setKoPlanState = (nextOrUpdater) => {
    setKoPlan((prev) => {
      const next =
        typeof nextOrUpdater === "function" ? nextOrUpdater(prev) : nextOrUpdater;
      return buildKoPlanState(next, prev);
    });
  };
  const koIsDoubleElim = normalizeKoFormat(koPlan?.format) === KO_FORMAT_DOUBLE;
  const koConfiguredDrawSize = getKoConfiguredDrawSize(koPlan);
  const koStartRoundKey = koIsDoubleElim
    ? clampDoubleElimStartRoundKey(koPlan?.doubleElim?.startRoundKey, koConfiguredDrawSize)
    : null;
  const koStartRoundOptions = useMemo(
    () => buildDoubleElimStartRoundOptions(koConfiguredDrawSize),
    [koConfiguredDrawSize]
  );

  // ===== Rules per stage (có CAP) =====
  const [groupRules, setGroupRules] = useState(DEFAULT_RULES);

  // ✅ PO: rule tổng + rule từng vòng
  const [poRules, setPoRules] = useState(DEFAULT_PO_RULES);
  const [poRoundRules, setPoRoundRules] = useState([DEFAULT_PO_RULES]);

  const [koRules, setKoRules] = useState(DEFAULT_RULES);

  // KO Final override
  const [koFinalOverride, setKoFinalOverride] = useState(false);
  const [koFinalRules, setKoFinalRules] = useState({
    bestOf: 3,
    pointsToWin: 11,
    winByTwo: true,
    cap: { mode: "none", points: null },
  });

  // ✅ NEW: KO Semi-final override
  const [koSemiOverride, setKoSemiOverride] = useState(false);
  const [koSemiRules, setKoSemiRules] = useState({
    bestOf: 3,
    pointsToWin: 11,
    winByTwo: true,
    cap: { mode: "none", points: null },
  });

  // ✅ NEW: có trận tranh hạng 3–4 (thua 2 trận bán kết)
  const [koThirdPlace, setKoThirdPlace] = useState(false);

  // Prefill flags
  const prefillOnceRef = useRef(false);

  // Khi đổi số vòng PO thì sync mảng rule
  useEffect(() => {
    setPoRoundRules((prev) => {
      const need = Math.max(1, Number(poPlan.maxRounds || 1));
      const next = [];
      for (let i = 0; i < need; i++) {
        next.push(normalizeRulesForState(prev[i] || poRules || DEFAULT_PO_RULES, DEFAULT_PO_RULES));
      }
      return next;
    });
  }, [poPlan.maxRounds, poRules]);

  function applyPlanToManual(plan) {
    if (!plan) return;

    // GROUP
    if (plan.groups) {
      setIncludeGroup(true);
      if (Number(plan.groups.totalTeams || 0) > 0) {
        setGroupCount(Number(plan.groups.count || 0));
        setGroupTotal(Number(plan.groups.totalTeams || 0));
        if (Array.isArray(plan.groups.groupSizes)) {
          setManualRemainder(true);
          setGroupExtras(() => {
            const base = Math.floor((plan.groups.totalTeams || 0) / (plan.groups.count || 1));
            return Array.from({ length: plan.groups.count || 0 }, (_, i) =>
              Math.max(0, (Number(plan.groups.groupSizes[i]) || 0) - base)
            );
          });
        } else {
          setManualRemainder(false);
        }
      } else {
        setGroupCount(Number(plan.groups.count || groupCount));
        setGroupSize(Number(plan.groups.size || groupSize));
        setGroupTotal(0);
        setManualRemainder(false);
      }
      setGroupTopN(Number(plan.groups.qualifiersPerGroup || 1));
      if (plan.groups.rules)
        setGroupRules(normalizeRulesForState(plan.groups.rules, DEFAULT_RULES));
    } else {
      setIncludeGroup(false);
      setGroupTotal(0);
      setManualRemainder(false);
    }

    // PO
    if (plan.po) {
      setIncludePO(true);
      const ds = Number(plan.po.drawSize || 0);
      const mr = Math.max(1, Number(plan.po.maxRounds || 1));
      setPoPlan({
        drawSize: ds,
        maxRounds: mr,
        seeds: Array.isArray(plan.po.seeds) ? plan.po.seeds : [],
      });

      // rule tổng
      if (plan.po.rules) setPoRules(normalizeRulesForState(plan.po.rules, DEFAULT_PO_RULES));
      else setPoRules(DEFAULT_PO_RULES);

      // ✅ rule từng vòng nếu BE có
      if (Array.isArray(plan.po.roundRules) && plan.po.roundRules.length) {
        setPoRoundRules(plan.po.roundRules.map((r) => normalizeRulesForState(r, DEFAULT_PO_RULES)));
      } else {
        setPoRoundRules(
          Array.from({ length: mr }, () =>
            normalizeRulesForState(plan.po.rules || DEFAULT_PO_RULES, DEFAULT_PO_RULES)
          )
        );
      }
    } else {
      setIncludePO(false);
      setPoPlan((p) => ({ ...p, seeds: [] }));
      setPoRules(DEFAULT_PO_RULES);
      setPoRoundRules([DEFAULT_PO_RULES]);
    }

    // KO
    // KO
    if (plan.ko) {
      const nextKoPlan = buildKoPlanState(
        {
          drawSize: Number(plan.ko.drawSize || 2),
          seeds: Array.isArray(plan.ko.seeds) ? plan.ko.seeds : [],
          format: plan.ko.format,
          doubleElim: plan.ko.doubleElim,
          avoidRematchBranches: getKoAvoidRematchBranchesFlag(plan.ko),
        },
        koPlan
      );
      const isDoubleKo = normalizeKoFormat(nextKoPlan.format) === KO_FORMAT_DOUBLE;
      setKoPlanState({
        drawSize: Number(plan.ko.drawSize || 2),
        seeds: Array.isArray(plan.ko.seeds) ? plan.ko.seeds : [],
        format: nextKoPlan.format,
        doubleElim: nextKoPlan.doubleElim,
        avoidRematchBranches: nextKoPlan.avoidRematchBranches,
      });
      if (plan.ko.rules) setKoRules(normalizeRulesForState(plan.ko.rules, DEFAULT_RULES));

      // ✅ NEW: third-place flag
      setKoThirdPlace(!isDoubleKo && !!plan.ko.thirdPlace);

      // NEW: semi-final rules
      if (!isDoubleKo && plan.ko.semiRules) {
        setKoSemiOverride(true);
        setKoSemiRules(normalizeRulesForState(plan.ko.semiRules, DEFAULT_RULES));
      } else {
        setKoSemiOverride(false);
      }
      if (plan.ko.finalRules) {
        setKoFinalOverride(true);
        setKoFinalRules(normalizeRulesForState(plan.ko.finalRules, DEFAULT_RULES));
      } else {
        setKoFinalOverride(false);
      }
    }
  }

  useEffect(() => {
    if (!includeGroup) {
      setGroupExtras([]);
      setManualRemainder(false);
      return;
    }
    setGroupExtras((prev) =>
      Array.from({ length: Math.max(0, groupCount) }, (_, i) => prev[i] || 0)
    );
  }, [includeGroup, groupCount]);

  const groupRemainder = useMemo(() => {
    if (!includeGroup || groupCount <= 0) return 0;
    const total = Math.max(0, Number(groupTotal) || 0);
    if (total <= 0) return 0;
    const base = Math.floor(total / groupCount);
    const rem = total - base * groupCount;
    const used = (groupExtras || []).slice(0, groupCount).reduce((a, b) => a + (Number(b) || 0), 0);
    return Math.max(0, rem - used);
  }, [includeGroup, groupCount, groupTotal, groupExtras]);

  // Tính groupSizes hiển thị (ưu tiên total)
  const groupSizes = useMemo(() => {
    if (!includeGroup || groupCount <= 0) return [];
    const total = Math.max(0, Number(groupTotal) || 0);

    if (total > 0) {
      const base = Math.floor(total / groupCount);
      const arr = new Array(groupCount).fill(base);
      const rem = total - base * groupCount;

      if (manualRemainder) {
        const extras = (groupExtras || [])
          .slice(0, groupCount)
          .map((x) => Math.max(0, Number(x) || 0));
        // đảm bảo tổng extras ≤ rem
        let sum = extras.reduce((a, b) => a + b, 0);
        if (sum > rem) {
          let over = sum - rem;
          for (let i = extras.length - 1; i >= 0 && over > 0; i--) {
            const take = Math.min(extras[i], over);
            extras[i] -= take;
            over -= take;
          }
        }
        for (let i = 0; i < groupCount; i++) arr[i] += extras[i] || 0;
      } else {
        // Giữ hành vi cũ: dồn dư vào bảng cuối
        if (groupCount > 0) arr[groupCount - 1] += rem;
      }
      return arr;
    }

    // Không nhập "Tổng số đội" → dùng size đều
    return new Array(groupCount).fill(Math.max(0, Number(groupSize) || 0));
  }, [includeGroup, groupCount, groupSize, groupTotal, manualRemainder, groupExtras]);

  const minGroupSize = useMemo(() => {
    if (!includeGroup || !groupSizes.length) return Math.max(0, Number(groupSize) || 0);
    return Math.max(0, Math.min(...groupSizes.map((v) => Number(v) || 0)));
  }, [includeGroup, groupSizes, groupSize]);

  const { planPayload, stageRuntimeMap, stageCards } = useBlueprintDraft({
    includeGroup,
    includePO,
    groupCount,
    groupSize,
    groupTotal,
    groupTopN,
    manualRemainder,
    groupSizes,
    minGroupSize,
    groupRules,
    poPlan,
    poRules,
    poRoundRules,
    koPlan,
    koRules,
    koSemiOverride,
    koSemiRules,
    koFinalOverride,
    koFinalRules,
    koThirdPlace,
    normalizeRulesForState,
    normalizeSeedsPO,
    normalizeSeedsKO,
    defaultRules: DEFAULT_RULES,
    defaultPoRules: DEFAULT_PO_RULES,
    existingBrackets,
  });
  const { impact, impactError, loadingImpact, refreshImpact, setImpact } = useBlueprintImpact({
    tournamentId,
    planPayload,
    enabled: applyOpen,
  });

  // computed stages (UI preview only)
  const stages = useMemo(() => {
    const arr = [];
    if (includeGroup) {
      arr.push({
        id: makeStageId(arr.length),
        type: "group",
        title: "Vòng bảng",
        config: {
          groupCount,
          groupSize,
          groups: Array.from({ length: groupCount }, (_, i) => String(i + 1)),
          groupSizes,
          matchesPerGroupArr: groupSizes.map((sz) => RR_MATCHES(sz)),
        },
      });
    }
    if (includePO) {
      arr.push({
        id: makeStageId(arr.length),
        type: "po",
        title: "Play-Off (cắt bớt)",
        config: { ...poPlan },
      });
    }
    const koPreviewPlan =
      koPlan?.avoidRematchBranches && planPayload?.ko
        ? buildKoPlanState(
            {
              ...koPlan,
              drawSize: planPayload.ko.drawSize,
              seeds: planPayload.ko.seeds,
              format: planPayload.ko.format,
              doubleElim: planPayload.ko.doubleElim,
            },
            koPlan
          )
        : buildKoPlanState(koPlan);
    arr.push({
      id: makeStageId(arr.length),
      type: "ko",
      title: "Knockout",
      config: { ...koPreviewPlan, thirdPlace: koIsDoubleElim ? false : koThirdPlace },
    });
    return arr;
  }, [
    includeGroup,
    includePO,
    groupCount,
    groupSize,
    groupSizes,
    poPlan,
    koPlan,
    koThirdPlace,
    koIsDoubleElim,
    planPayload,
  ]);

  const askAI = async (modeHint) => {
    try {
      setAskingAI(true);
      if (regsError) {
        toast.error("Không lấy được danh sách đăng ký.");
        return;
      }
      const resp = await suggestTournamentPlan({
        tournamentId,
        body: { paidCount: Math.max(0, Number(paidCount) || 0), modeHint },
      }).unwrap();
      applyPlanToManual(planWithLateRematch(resp?.plan ?? resp));
      setBegun(true);
      setStartOpen(false);
      setStageKey("ko");
      toast.success("AI đã dựng xong sơ đồ. Không ưng thì bấm Hoàn tác.");
    } catch (e) {
      toast.error(e?.data?.message || e?.message || "AI chưa gợi ý được, bạn thử lại nhé.");
    } finally {
      setAskingAI(false);
    }
  };

  /* ===== Đổ KO từ PO (nhiều kiểu) ===== */
  const prefillKOfromPO = (method = "default") => {
    const poIdx = stages.findIndex((s) => s.type === "po");
    if (poIdx < 0) return toast.info("Chưa bật playoff nên chưa có đội để xếp.");

    const qualifiers = computePoQualifiers(poPlan, poIdx); // linear W-Vr-Ti (r↑, i↑)

    // Nhóm theo round
    const byRound = new Map();
    for (const q of qualifiers) {
      const r = q?.ref?.round || 1;
      if (!byRound.has(r)) byRound.set(r, []);
      byRound.get(r).push(q);
    }
    const roundsAsc = [...byRound.keys()].sort((a, b) => a - b);

    setKoPlanState((prev) => {
      const size = getKoDrawSize(prev);
      const firstPairs = size / 2;
      const capacity = firstPairs * 2;
      const poN = Number(poPlan?.drawSize || 0);

      // ====== Option: V1 vs V2+ (đầu–cuối, tránh tái đấu) ======
      if (method === "v1v2") {
        // mạnh: chỉ V1
        const strong = (byRound.get(1) || []).slice().sort((a, b) => a.ref.order - b.ref.order);
        // yếu: gộp toàn bộ V2, V3, V4...
        const weak = [];
        for (const r of roundsAsc)
          if (r >= 2) {
            const arr = (byRound.get(r) || []).slice().sort((a, b) => a.ref.order - b.ref.order);
            weak.push(...arr);
          }

        const pairs = buildPairsStrongWeakNoRematch(strong, weak, firstPairs, poN);
        return { ...prev, drawSize: size, seeds: pairs };
      }

      // ====== Option: Ladder (giữ dáng + tránh tái đấu) ======
      if (method === "ladder") {
        // 1) Gom qualifiers: mạnh = toàn bộ W-V1 (sắp theo T1..), yếu = gộp W-V2, V3, ...
        const strong = (byRound.get(1) || [])
          .slice()
          .sort((a, b) => (a.ref.order || 0) - (b.ref.order || 0));
        const weak = [];
        for (const r of roundsAsc)
          if (r >= 2) {
            const arr = (byRound.get(r) || [])
              .slice()
              .sort((a, b) => (a.ref.order || 0) - (b.ref.order || 0));
            weak.push(...arr);
          }

        // Nếu KO nhỏ hơn số V1 thì phần "mạnh" dư sẽ tràn sang pool yếu
        const S = Math.min(firstPairs, strong.length);
        const remainingStrong = strong.slice(S);

        // Pool ứng viên cho bên "yếu" (đối thủ của mạnh) + mọi phần dư
        const weakPool = [...weak, ...remainingStrong];

        // 2) Dáng ladder: seed #rank -> cặp theo vị trí chuẩn
        const positions = seedPositionsPow2(size); // mảng 1..size
        const pairIndexForRank = (rank) => Math.ceil(positions[rank - 1] / 2); // 1-based

        // Khởi tạo cặp kết quả
        const resultPairs = Array.from({ length: firstPairs }, (_, i) => ({
          pair: i + 1,
          A: BYE,
          B: BYE,
        }));

        // 3) Đặt S seed mạnh vào đúng cặp "chuẩn ladder"
        for (let rank = 1; rank <= S; rank++) {
          const pIdx = pairIndexForRank(rank) - 1; // 0-based
          resultPairs[pIdx].A = strong[rank - 1];
        }

        // 4) Chọn đối thủ cho từng cặp có "mạnh": ưu tiên tránh tái đấu
        const pickWeakFor = (sSeed) => {
          if (!weakPool.length) return null;
          let idx = weakPool.findIndex((w) => !_hasRematchPO(sSeed, w, poN));
          if (idx === -1) idx = 0; // nếu bất khả kháng, chấp nhận tái đấu
          return weakPool.splice(idx, 1)[0];
        };

        for (let rank = 1; rank <= S; rank++) {
          const pIdx = pairIndexForRank(rank) - 1;
          const sSeed = resultPairs[pIdx].A;
          resultPairs[pIdx].B = pickWeakFor(sSeed) || BYE;
        }

        // 5) Điền các cặp còn lại (không có "mạnh")
        for (let i = 0; i < resultPairs.length; i++) {
          const p = resultPairs[i];
          if (isBye(p.A) && isBye(p.B)) {
            p.A = weakPool.shift() || BYE;
            p.B = weakPool.shift() || BYE;
          } else if (isBye(p.B)) {
            p.B = weakPool.shift() || BYE;
          }
        }

        // 6) Cải thiện cục bộ: hoán đổi "B" giữa các cặp mạnh nếu giảm tổng tái đấu
        const conflict = (pair) =>
          !isBye(pair.A) && !isBye(pair.B) && _hasRematchPO(pair.A, pair.B, poN) ? 1 : 0;

        let improved = true;
        let iter = 0;
        while (improved && iter < 20) {
          improved = false;
          iter++;
          for (let i = 0; i < resultPairs.length; i++) {
            for (let j = i + 1; j < resultPairs.length; j++) {
              const p1 = resultPairs[i];
              const p2 = resultPairs[j];
              if (isBye(p1.A) || isBye(p2.A) || isBye(p1.B) || isBye(p2.B)) continue;

              const cur = conflict(p1) + conflict(p2);

              const swapP1 = { ...p1, B: p2.B };
              const swapP2 = { ...p2, B: p1.B };
              const sw = conflict(swapP1) + conflict(swapP2);

              if (sw < cur) {
                const tmp = p1.B;
                p1.B = p2.B;
                p2.B = tmp;
                improved = true;
              }
            }
          }
        }

        const finalPairs = fixDoubleByes(resultPairs);

        return { drawSize: size, seeds: finalPairs };
      }

      // ====== Option: Ladder ngược (giữ dáng ladder + tránh tái đấu + ghép “xa” nhất) ======
      if (method === "ladderReverse") {
        const strong = (byRound.get(1) || [])
          .slice()
          .sort((a, b) => (a.ref.order || 0) - (b.ref.order || 0));

        const weak = [];
        for (const r of roundsAsc)
          if (r >= 2) {
            const arr = (byRound.get(r) || [])
              .slice()
              .sort((a, b) => (a.ref.order || 0) - (b.ref.order || 0));
            weak.push(...arr);
          }

        const S = Math.min(firstPairs, strong.length);
        const remainingStrong = strong.slice(S);
        const weakPool = [...weak, ...remainingStrong];

        // Dáng ladder
        const positions = seedPositionsPow2(size);
        const pairIndexForRank = (rank) => Math.ceil(positions[rank - 1] / 2);

        const resultPairs = Array.from({ length: firstPairs }, (_, i) => ({
          pair: i + 1,
          A: BYE,
          B: BYE,
        }));
        for (let rank = 1; rank <= S; rank++) {
          const pIdx = pairIndexForRank(rank) - 1;
          resultPairs[pIdx].A = strong[rank - 1];
        }

        // Tham chiếu “độ xa”
        const weakRef = weak.slice(); // r↑, t↑
        const weakIndex = new Map(weakRef.map((w, idx) => [w, idx])); // identity-based

        const pickWeakForReverse = (sSeed, rank) => {
          if (!weakPool.length) return null;
          const desired = Math.max(0, weakRef.length - rank); // muốn “xa” về cuối
          let bestIdx = -1;
          let bestScore = -Infinity;
          for (let i = 0; i < weakPool.length; i++) {
            const cand = weakPool[i];
            const refIdx = weakIndex.has(cand) ? weakIndex.get(cand) : weakRef.length + i; // đẩy dư về cuối
            const dist = Math.abs(refIdx - desired);
            const rematch = _hasRematchPO(sSeed, cand, poN);
            const score = (rematch ? 0 : 1_000_000) + dist; // ưu tiên không tái đấu rồi mới tối đa dist
            if (score > bestScore) {
              bestScore = score;
              bestIdx = i;
            }
          }
          return bestIdx >= 0 ? weakPool.splice(bestIdx, 1)[0] : null;
        };

        for (let rank = 1; rank <= S; rank++) {
          const pIdx = pairIndexForRank(rank) - 1;
          const sSeed = resultPairs[pIdx].A;
          resultPairs[pIdx].B = pickWeakForReverse(sSeed, rank) || BYE;
        }

        // Điền phần còn lại
        for (let i = 0; i < resultPairs.length; i++) {
          const p = resultPairs[i];
          if (isBye(p.A) && isBye(p.B)) {
            p.A = weakPool.shift() || BYE;
            p.B = weakPool.shift() || BYE;
          } else if (isBye(p.B)) {
            p.B = weakPool.shift() || BYE;
          }
        }

        // Hoán đổi cục bộ giảm tái đấu
        const conflict = (pair) =>
          !isBye(pair.A) && !isBye(pair.B) && _hasRematchPO(pair.A, pair.B, poN) ? 1 : 0;

        let improved = true;
        let iter = 0;
        while (improved && iter < 20) {
          improved = false;
          iter++;
          for (let i = 0; i < resultPairs.length; i++) {
            for (let j = i + 1; j < resultPairs.length; j++) {
              const p1 = resultPairs[i];
              const p2 = resultPairs[j];
              if (isBye(p1.A) || isBye(p2.A) || isBye(p1.B) || isBye(p2.B)) continue;

              const cur = conflict(p1) + conflict(p2);
              const swapP1 = { ...p1, B: p2.B };
              const swapP2 = { ...p2, B: p1.B };
              const sw = conflict(swapP1) + conflict(swapP2);

              if (sw < cur) {
                const tmp = p1.B;
                p1.B = p2.B;
                p2.B = tmp;
                improved = true;
              }
            }
          }
        }

        const finalPairs = fixDoubleByes(resultPairs);

        return { drawSize: size, seeds: finalPairs };
      }

      // ====== Option: V1 ưu tiên BYE (thừa mới gặp V2+) — 2 biến thể ======
      // Ý tưởng: trong Play-Off, đội thắng V1 "mạnh" hơn đội từ V2/V3 (vốn là đội thua
      // vòng trước). Nên cho V1 gặp BYE trước để đi tiếp thẳng; chỉ khi HẾT suất BYE thì
      // V1 dư mới phải đánh, và đánh với đội yếu (V2+). BYE ưu tiên hạt giống V1 hàng đầu,
      // đặt theo dáng ladder nên tự rải ra các nhánh khác nhau (V1 gặp nhau muộn nhất).
      if (method === "v1ByeFirst" || method === "v1ByeBalanced") {
        const strong = (byRound.get(1) || [])
          .slice()
          .sort((a, b) => (a.ref.order || 0) - (b.ref.order || 0)); // V1: T1..Tn
        const weak = [];
        for (const r of roundsAsc)
          if (r >= 2)
            weak.push(
              ...(byRound.get(r) || [])
                .slice()
                .sort((a, b) => (a.ref.order || 0) - (b.ref.order || 0))
            ); // V2,V3,… (mạnh→yếu theo round)

        const Q = strong.length + weak.length; // tổng đội thật
        const byeSlots = Math.max(0, capacity - Q); // số suất BYE khả dụng

        const positions = seedPositionsPow2(size); // dáng ladder chuẩn
        const pairIndexForRank = (rank) => Math.ceil(positions[rank - 1] / 2);

        const resultPairs = Array.from({ length: firstPairs }, (_, i) => ({
          pair: i + 1,
          A: BYE,
          B: BYE,
        }));

        const S = Math.min(firstPairs, strong.length); // số V1 đặt được vào nhánh
        const overflowStrong = strong.slice(S); // V1 dư (KO nhỏ hơn số V1)
        for (let rank = 1; rank <= S; rank++) {
          resultPairs[pairIndexForRank(rank) - 1].A = strong[rank - 1];
        }

        // Số V1 được BYE = tối đa min(số V1, số suất BYE); ưu tiên hạt giống đầu.
        const byeForV1 = Math.min(S, byeSlots);

        // Pool đối thủ "yếu" cho các V1 phải đánh (kèm V1 dư nếu có)
        const weakPool = [...weak, ...overflowStrong];
        const pickOpponent = (sSeed) => {
          if (!weakPool.length) return null;
          if (method === "v1ByeBalanced") {
            // Ưu tiên đối YẾU NHẤT (cuối pool = round cao nhất) & không tái đấu → V1 dễ đi tiếp
            for (let i = weakPool.length - 1; i >= 0; i--) {
              if (!_hasRematchPO(sSeed, weakPool[i], poN))
                return weakPool.splice(i, 1)[0];
            }
            return weakPool.pop();
          }
          // v1ByeFirst: lấy đối đầu-pool, chỉ tránh tái đấu
          let idx = weakPool.findIndex((w) => !_hasRematchPO(sSeed, w, poN));
          if (idx === -1) idx = 0;
          return weakPool.splice(idx, 1)[0];
        };

        // V1 dư (ngoài suất BYE) → ghép đối thủ yếu
        for (let rank = byeForV1 + 1; rank <= S; rank++) {
          const p = resultPairs[pairIndexForRank(rank) - 1];
          const opp = pickOpponent(p.A);
          p.B = opp || BYE;
        }

        // Các cặp trống còn lại (không có V1): đổ nốt weak. Nếu còn dư suất BYE
        // (byeSlots > số V1), phần dư tự rơi vào đây → đội V2+ auto đi tiếp.
        for (let i = 0; i < resultPairs.length; i++) {
          const p = resultPairs[i];
          if (isBye(p.A) && isBye(p.B)) {
            p.A = weakPool.shift() || BYE;
            p.B = weakPool.shift() || BYE;
          }
        }

        const finalPairs = fixDoubleByes(resultPairs);
        return { ...prev, drawSize: size, seeds: finalPairs };
      }

      // ====== Option: Bảo toàn theo TẦNG (V1>V2>V3…, BYE dồn tầng cao) ======
      // Tổng quát cho PO nhiều vòng: suất BYE dồn cho các đội MẠNH nhất theo tầng
      // (V1 hết mới tới V2, V2 hết mới tới V3…). Phần phải đánh ghép mạnh–yếu
      // (đầu–cuối) để tầng cao gặp tầng thấp, tránh tái đấu.
      if (method === "tierCascade") {
        const ordered = [];
        for (const r of roundsAsc)
          ordered.push(
            ...(byRound.get(r) || [])
              .slice()
              .sort((a, b) => (a.ref.order || 0) - (b.ref.order || 0))
          ); // toàn bộ, mạnh(V1)→yếu(Vmax)
        const trimmed = ordered.slice(0, capacity);
        const byeSlots = Math.max(0, capacity - trimmed.length);

        // BYE cho byeSlots đội mạnh nhất (đầu danh sách = tầng cao nhất)
        const byeTeams = trimmed.slice(0, byeSlots);
        const rest = trimmed.slice(byeSlots); // phải đánh, đã mạnh→yếu

        const positions = seedPositionsPow2(size);
        const pairIndexForRank = (rank) => Math.ceil(positions[rank - 1] / 2);

        const resultPairs = Array.from({ length: firstPairs }, (_, i) => ({
          pair: i + 1,
          A: BYE,
          B: BYE,
        }));

        // 1) Đội được BYE vào các vị trí hạt giống hàng đầu (ladder tự rải ra các nhánh)
        let rank = 1;
        for (const t of byeTeams) {
          if (rank > firstPairs) break;
          resultPairs[pairIndexForRank(rank) - 1].A = t; // đối thủ giữ BYE
          rank++;
        }

        // 2) Phần "rest": ghép đầu–cuối (mạnh gặp yếu), tránh tái đấu.
        //    Đặt nửa mạnh vào các vị trí hạt giống tiếp theo, đối thủ lấy từ cuối (yếu nhất).
        const half = Math.ceil(rest.length / 2);
        const strongRest = rest.slice(0, half); // mạnh hơn
        const weakRest = rest.slice(half); // yếu hơn
        const weakPool = weakRest.slice().reverse(); // yếu nhất trước → đối đầu mạnh nhất
        const pickWeak = (sSeed) => {
          if (!weakPool.length) return null;
          let idx = weakPool.findIndex((w) => !_hasRematchPO(sSeed, w, poN));
          if (idx === -1) idx = 0;
          return weakPool.splice(idx, 1)[0];
        };
        for (const s of strongRest) {
          if (rank > firstPairs) break;
          const p = resultPairs[pairIndexForRank(rank) - 1];
          p.A = s;
          p.B = pickWeak(s) || BYE;
          rank++;
        }
        // đội yếu còn dư (nếu lẻ) đổ vào cặp trống
        for (let i = 0; i < resultPairs.length && weakPool.length; i++) {
          const p = resultPairs[i];
          if (isBye(p.A) && isBye(p.B)) {
            p.A = weakPool.shift() || BYE;
            p.B = weakPool.shift() || BYE;
          }
        }

        // ===== Tối ưu TRÁNH TÁI ĐẤU SÂU (chỉ dựa quan hệ V1 — V2/V3 chưa xác định được
        // đội nên bỏ qua). Đẩy các đội có quan hệ V1 (_hasRematchPO) ra các NHÁNH XA nhau
        // để gặp lại càng MUỘN càng tốt ở KO. Chỉ hoán vị TRONG CÙNG VAI (bye↔bye,
        // mạnh↔mạnh, yếu↔yếu) nên KHÔNG phá ưu tiên BYE theo tầng lẫn thế mạnh–yếu — chỉ
        // đổi ĐỘI nào đứng ở NHÁNH nào. =====
        {
          // Mỗi "ô" = một vị trí có đội thật, gắn vai theo cách đã xếp ở trên.
          const cells = [];
          resultPairs.forEach((p, pi) => {
            if (!isBye(p.A))
              cells.push({ pi, side: "A", group: isBye(p.B) ? "bye" : "strong" });
            if (!isBye(p.B)) cells.push({ pi, side: "B", group: "weak" });
          });

          const keyOf = (s) =>
            s
              ? `${s?.ref?.round}:${s?.ref?.order}:${
                  s?.ref?.stageIndex ?? s?.ref?.stage ?? 0
                }`
              : "";
          // Tập các cặp đội có quan hệ V1 (tính 1 lần theo đội, không theo vị trí).
          const rematch = new Set();
          const seeds0 = cells.map((c) => resultPairs[c.pi][c.side]);
          for (let i = 0; i < seeds0.length; i++)
            for (let j = i + 1; j < seeds0.length; j++)
              if (_hasRematchPO(seeds0[i], seeds0[j], poN)) {
                const ka = keyOf(seeds0[i]);
                const kb = keyOf(seeds0[j]);
                rematch.add(ka < kb ? `${ka}|${kb}` : `${kb}|${ka}`);
              }
          const isRematch = (a, b) => {
            const ka = keyOf(a);
            const kb = keyOf(b);
            return rematch.has(ka < kb ? `${ka}|${kb}` : `${kb}|${ka}`);
          };

          // Vòng KO 2 cặp gặp lại theo dáng chuẩn: cùng cặp = 1; khác cặp = ⌊log2(i^j)⌋+2.
          const meetRound = (pi, pj) =>
            pi === pj ? 1 : Math.floor(Math.log2(pi ^ pj)) + 2;
          // Gặp lại càng SỚM phạt càng nặng → tối ưu = đẩy xa nhất có thể.
          const penalty = (r) => Math.pow(6, Math.max(0, 9 - r));
          const totalCost = () => {
            let sum = 0;
            for (let i = 0; i < cells.length; i++)
              for (let j = i + 1; j < cells.length; j++) {
                const si = resultPairs[cells[i].pi][cells[i].side];
                const sj = resultPairs[cells[j].pi][cells[j].side];
                if (isRematch(si, sj))
                  sum += penalty(meetRound(cells[i].pi, cells[j].pi));
              }
            return sum;
          };

          if (rematch.size) {
            let improved = true;
            let iter = 0;
            while (improved && iter < 80) {
              improved = false;
              iter++;
              for (let a = 0; a < cells.length; a++)
                for (let b = a + 1; b < cells.length; b++) {
                  if (cells[a].group !== cells[b].group) continue; // giữ đúng vai
                  const ca = cells[a];
                  const cb = cells[b];
                  const before = totalCost();
                  const tmp = resultPairs[ca.pi][ca.side];
                  resultPairs[ca.pi][ca.side] = resultPairs[cb.pi][cb.side];
                  resultPairs[cb.pi][cb.side] = tmp;
                  if (totalCost() < before) {
                    improved = true;
                  } else {
                    // hoàn tác nếu không cải thiện
                    const t2 = resultPairs[ca.pi][ca.side];
                    resultPairs[ca.pi][ca.side] = resultPairs[cb.pi][cb.side];
                    resultPairs[cb.pi][cb.side] = t2;
                  }
                }
            }
          }
        }

        const finalPairs = fixDoubleByes(resultPairs);
        return { ...prev, drawSize: size, seeds: finalPairs };
      }

      // ====== Các cách cũ (default|cross|shift|random|lateFirst|interleave|pairSplit|snake) ======
      let linear = qualifiers.slice(0, capacity);
      switch (method) {
        case "lateFirst": {
          const roundsDesc = [...roundsAsc].reverse();
          linear = [];
          for (const r of roundsDesc) linear.push(...(byRound.get(r) || []));
          break;
        }
        case "interleave": {
          linear = [];
          const maxLen = Math.max(...roundsAsc.map((r) => (byRound.get(r) || []).length));
          for (let c = 0; c < maxLen; c++) {
            for (const r of roundsAsc) {
              const arr = byRound.get(r) || [];
              if (arr[c]) linear.push(arr[c]);
            }
          }
          break;
        }
        case "pairSplit": {
          const base = qualifiers.slice(0, capacity);
          const odds = base.filter((_, i) => i % 2 === 0);
          const evens = base.filter((_, i) => i % 2 === 1);
          linear = [...odds, ...evens];
          break;
        }
        case "snake": {
          const base = qualifiers.slice(0, capacity);
          linear = [];
          const step = 8;
          for (let i = 0; i < base.length; i += step) {
            const chunk = base.slice(i, i + step);
            if ((i / step) % 2 === 1) chunk.reverse();
            linear.push(...chunk);
          }
          break;
        }
        default:
          break;
      }

      const pairingMethod = ["default", "cross", "shift", "random"].includes(method)
        ? method
        : "default";
      const pairs = arrangeLinearIntoKO(
        linear,
        firstPairs,
        pairingMethod,
        String(tournamentId || "pt")
      );
      return { ...prev, drawSize: size, seeds: pairs };
    });
  };

  /* ===== Đổ KO từ Vòng bảng (nhiều kiểu) ===== */
  const prefillKOfromGroups = (method = "default") => {
    const gIdx = stages.findIndex((s) => s.type === "group");
    if (gIdx < 0) return toast.info("Chưa bật vòng bảng nên chưa có đội để xếp.");

    const seedKey = String(tournamentId || "pt");
    const groupStage = stages[gIdx];
    const N = Math.max(1, Math.min(Number(groupTopN) || 1, minGroupSize || 1)); // topN/bảng
    const { groups, ranks } = buildGroupQualMatrix(groupStage, gIdx, N);

    setKoPlanState((prev) => {
      const size = getKoDrawSize(prev);
      const firstPairs = size / 2;
      const capacity = firstPairs * 2;

      const winners = ranks[0] || [];
      const runners = ranks[1] || [];
      const othersFlat = ranks.slice(2).flat() || [];

      let linear = []; // sẽ đưa vào arrangeLinearIntoKO

      if (method === "cross" && winners.length >= 1) {
        // Cặp bảng: (G1,G2),(G3,G4)... => A1–B2, B1–A2
        for (let i = 0; i < groups.length; i += 2) {
          const gA = groups[i];
          const gB = groups[i + 1];
          const A1 = winners.find((x) => x.__group === gA);
          const B1 = gB ? winners.find((x) => x.__group === gB) : null;
          const A2 = runners.find((x) => x.__group === gA);
          const B2 = gB ? runners.find((x) => x.__group === gB) : null;

          if (gB) {
            if (A1) linear.push(A1);
            if (B2) linear.push(B2);
            if (B1) linear.push(B1);
            if (A2) linear.push(A2);
          } else {
            if (A1) linear.push(A1);
            if (A2) linear.push(A2);
          }
        }
        linear.push(...othersFlat);
      } else if (method === "shift" && winners.length && runners.length) {
        // #2 xoay nửa vòng, tránh gặp cùng bảng khi có thể
        const shift = Math.ceil(groups.length / 2);
        for (let i = 0; i < groups.length; i++) {
          const g = groups[i];
          const a = winners.find((x) => x.__group === g);
          if (a) linear.push(a);
          let b = runners.find((x) => x.__group === groups[(i + shift) % groups.length]);
          if (b?.__group === g) {
            b = runners.find((x) => x.__group === groups[(i + shift + 1) % groups.length]);
          }
          if (b) linear.push(b);
        }
        linear.push(...othersFlat);
      } else if (method === "random") {
        // Ngẫu nhiên (ưu tiên tránh cùng bảng ở vị trí kề)
        const pool = seededShuffle(ranks.flat(), seedKey + "_g");
        linear = pool;
      } else if (method === "snake") {
        // Serpentine theo block hạng
        const rows = ranks.map((row, idx) => (idx % 2 === 0 ? row : row.slice().reverse()));
        linear = rows.flat();
      } else if (method === "pot") {
          const size = getKoDrawSize(koPlan);
          const firstPairs = size / 2;
  
        const W = seededShuffle(Array.isArray(winners) ? winners : [], seedKey + "_potW");
        const R = seededShuffle(Array.isArray(runners) ? runners : [], seedKey + "_potR");

        if (W.length === 0 || R.length === 0) {
          // Không đủ Pot #2 → fallback an toàn, không crash/đơ
          const linearDefault = ranks.flat();
          const pairs = arrangeLinearIntoKO(linearDefault, firstPairs, "default", seedKey);
          startTransition(() => {
            setKoPlanState((prev) => ({ ...prev, drawSize: size, seeds: pairs }));
          });
          toast.info("Kiểu này cần mỗi bảng lấy ít nhất 2 đội, nên đã xếp theo thứ hạng.");
          return;
        }

        const usedR = new Set();
        const linear = [];

        // Ghép 1 vs 2, cố tránh cùng bảng
        for (let i = 0; i < W.length && linear.length < capacity; i++) {
          const a = W[i];
          let pick = -1;

          // Ưu tiên R khác bảng
          for (let j = 0; j < R.length; j++) {
            if (!usedR.has(j) && R[j].__group !== a.__group) {
              pick = j;
              break;
            }
          }
          // Nếu không tránh được, lấy bất kỳ R chưa dùng
          if (pick === -1) {
            for (let j = 0; j < R.length; j++) {
              if (!usedR.has(j)) {
                pick = j;
                break;
              }
            }
          }

          // Đẩy vào linear (giới hạn capacity)
          if (linear.length < capacity) linear.push(a);
          if (pick !== -1 && linear.length < capacity) {
            linear.push(R[pick]);
            usedR.add(pick);
          }
        }

        // Thêm phần R còn thừa (nếu còn slot)
        for (let j = 0; j < R.length && linear.length < capacity; j++) {
          if (!usedR.has(j)) linear.push(R[j]);
        }
        // Thêm các hạng khác (nếu còn slot)
        for (let k = 0; k < othersFlat.length && linear.length < capacity; k++) {
          linear.push(othersFlat[k]);
        }

        const pairs = arrangeLinearIntoKO(linear, firstPairs, "default", seedKey);
        startTransition(() => {
          setKoPlanState((prev) => ({ ...prev, drawSize: size, seeds: pairs }));
        });
      } else if (method === "strongWeak") {
        const size = getKoDrawSize(prev);
        const firstPairs = size / 2;

        // các “pot” theo hạng: ranks[0] = Top1 (mạnh), ranks[1] = Top2 (yếu hơn), ...
        const winners = (ranks[0] || []).slice(); // Top1
        const tiers = ranks.slice(1).map((row) => row.slice()); // Top2, Top3, ...

        // khởi tạo cặp KO
        const result = Array.from({ length: firstPairs }, (_, i) => ({
          pair: i + 1,
          A: BYE,
          B: BYE,
        }));

        // helper phân vùng để tránh cùng bảng “gặp sớm”
        const section = makeSectionHelpers(firstPairs);

        // vị trí “ladder” để rải Top1 xa nhau
        const positions = seedPositionsPow2(size);
        const pairIndexForRank = (rank) => Math.ceil(positions[rank - 1] / 2);

        // 1) Đặt Top1 vào A-slots theo ladder (rải đều các nửa/quarter/eighth)
        let rankCounter = 1;
        for (const a of winners) {
          if (rankCounter > firstPairs) break;
          let p = pairIndexForRank(rankCounter); // 1-based
          // nếu A đã có thì tìm cặp trống tiếp theo (hiếm khi xảy ra)
          let spins = 0;
          while (spins < firstPairs && !isBye(result[p - 1].A)) {
            p = (p % firstPairs) + 1;
            spins++;
          }
          result[p - 1].A = a;
          section.commit([String(a.__group || "")], p);
          rankCounter++;
        }

        // 2) Với mỗi A=Top1, chọn đối thủ “yếu nhất có thể” nhưng khác bảng và ít xung đột nhất
        const takeBestOpponentFor = (a, pairNo) => {
          let best = null,
            bestTier = -1,
            bestIdx = -1,
            bestScore = Infinity;
          for (let t = 0; t < tiers.length; t++) {
            const arr = tiers[t];
            for (let j = 0; j < arr.length; j++) {
              const cand = arr[j];
              if (!cand) continue;
              if (cand.__group === a.__group) continue; // cấm cùng bảng ở vòng hiện tại
              const sc = section.scoreFor(
                [String(a.__group || ""), String(cand.__group || "")],
                pairNo
              );
              // Ưu tiên yếu hơn (tier lớn hơn), sau đó ưu tiên ít xung đột
              if (sc < bestScore || (sc === bestScore && t > bestTier)) {
                best = cand;
                bestTier = t;
                bestIdx = j;
                bestScore = sc;
              }
            }
          }
          if (best) tiers[bestTier].splice(bestIdx, 1);
          return best;
        };

        for (const p of result) {
          if (!isBye(p.A) && isBye(p.B)) {
            const opp = takeBestOpponentFor(p.A, p.pair);
            if (opp) {
              p.B = opp;
              section.commit([String(opp.__group || "")], p.pair);
            } else {
              p.B = BYE; // không còn đối thủ hợp lệ → BYE
            }
          }
        }

        // 3) Ghép phần còn lại: luôn “mạnh vs yếu” (tier nhỏ gặp tier lớn) + tránh cùng bảng + tránh gặp sớm
        let remaining = [];
        for (let t = 0; t < tiers.length; t++) {
          for (const s of tiers[t]) remaining.push({ s, t });
        }
        // mạnh trước (t nhỏ), yếu sau (t lớn)
        remaining.sort((a, b) => a.t - b.t);

        const pickBestForPair = (pair, anchor /* có thể null */) => {
          let bestIdx = -1,
            bestScore = Infinity,
            bestTier = -1;
          for (let k = 0; k < remaining.length; k++) {
            const r = remaining[k];
            // cấm cùng bảng với anchor nếu có
            if (anchor && r.s.__group === anchor.__group) continue;
            // điểm xung đột theo phân vùng
            const sc = section.scoreFor(
              anchor
                ? [String(anchor.__group || ""), String(r.s.__group || "")]
                : [String(r.s.__group || "")],
              pair.pair
            );
            if (sc < bestScore || (sc === bestScore && r.t > bestTier)) {
              bestScore = sc;
              bestTier = r.t; // ưu tiên yếu hơn nếu cùng score
              bestIdx = k;
            }
          }
          return bestIdx;
        };

        for (const p of result) {
          // cặp rỗng hoàn toàn
          if (isBye(p.A) && isBye(p.B)) {
            // lấy 1 đội mạnh nhất còn lại
            const first = remaining.shift();
            if (first) {
              p.A = first.s;
              section.commit([String(p.A.__group || "")], p.pair);
              // tìm đối thủ yếu nhất có thể ở cặp này
              const idx = pickBestForPair(p, p.A);
              if (idx >= 0) {
                p.B = remaining.splice(idx, 1)[0].s;
                section.commit([String(p.B.__group || "")], p.pair);
              } else {
                p.B = BYE;
              }
            }
          } else if (!isBye(p.A) && isBye(p.B)) {
            // đã có A (thường là Top1) mà chưa có B → kiếm đối thủ
            const idx = pickBestForPair(p, p.A);
            if (idx >= 0) {
              p.B = remaining.splice(idx, 1)[0].s;
              section.commit([String(p.B.__group || "")], p.pair);
            } else {
              p.B = BYE;
            }
          }
        }

        const finalPairs = fixDoubleByes(result);
        return { drawSize: size, seeds: finalPairs };
      } else if (method === "antiSameGroup") {
        // Greedy để tránh cùng bảng tối đa
        const remW = [...winners];
        const remR = [...runners];
        while (remW.length) {
          const a = remW.shift();
          let idx = remR.findIndex((x) => x.__group !== a.__group);
          if (idx === -1) idx = remR.length ? 0 : -1;
          linear.push(a);
          if (idx !== -1) linear.push(remR.splice(idx, 1)[0]);
        }
        linear.push(...remR);
        linear.push(...othersFlat);
      } else if (method === "strongWeakSpread") {
        // Mạnh–Yếu toàn cục:
        // - Ưu tiên rank nhỏ hơn (Top1 > Top2 > Top3 > ...)
        // - Nếu cùng rank: bảng số nhỏ hơn mạnh hơn (B1 > B2 > ... > Bn)
        // - Ghép: mạnh nhất vs yếu nhất, dần vào giữa, cố tránh cùng bảng.

        const all = ranks.flat();

        if (!all.length) {
          toast.info("Vòng bảng chưa có đội đi tiếp để xếp.");
          return { drawSize: size, seeds: [] };
        }

        const parseGroupIndex = (g) => {
          if (g === undefined || g === null || g === "") return 999;
          const m = String(g).match(/\d+/);
          return m ? parseInt(m[0], 10) || 999 : 999;
        };

        // sort mạnh -> yếu
        const strongOrder = [...all].sort((a, b) => {
          const ra = a.__rank || a.ref?.rank || 999;
          const rb = b.__rank || b.ref?.rank || 999;
          if (ra !== rb) return ra - rb;
          const ga = parseGroupIndex(a.__group ?? a.ref?.groupCode);
          const gb = parseGroupIndex(b.__group ?? b.ref?.groupCode);
          return ga - gb;
        });

        // sort yếu -> mạnh
        const weakOrder = [...all].sort((a, b) => {
          const ra = a.__rank || a.ref?.rank || 999;
          const rb = b.__rank || b.ref?.rank || 999;
          if (ra !== rb) return rb - ra;
          const ga = parseGroupIndex(a.__group ?? a.ref?.groupCode);
          const gb = parseGroupIndex(b.__group ?? b.ref?.groupCode);
          return gb - ga;
        });

        const used = new Set();
        const linearSW = [];

        const takeStrong = () => {
          for (const q of strongOrder) {
            if (!used.has(q)) return q;
          }
          return null;
        };

        const takeWeak = (avoidGroup) => {
          let fallback = null;
          for (const q of weakOrder) {
            if (used.has(q)) continue;
            const g = q.__group ?? q.ref?.groupCode;
            if (avoidGroup && g === avoidGroup) {
              if (!fallback) fallback = q; // giữ lại nếu bắt buộc
              continue;
            }
            return q; // khác bảng -> ưu tiên
          }
          return fallback;
        };

        // Ghép mạnh nhất vs yếu nhất, lần lượt tới khi hết slot KO
        while (linearSW.length + 1 < capacity) {
          const s = takeStrong();
          if (!s) break;

          const sGroup = s.__group ?? s.ref?.groupCode;
          const w = takeWeak(sGroup);

          used.add(s);
          linearSW.push(s);

          if (w && linearSW.length < capacity) {
            used.add(w);
            linearSW.push(w);
          } else {
            // không còn đối thủ phù hợp: dừng (sẽ fill sau)
            break;
          }
        }

        // Nếu còn slot trống, nhét phần còn lại theo thứ tự mạnh→yếu rồi yếu→mạnh
        for (const q of strongOrder) {
          if (linearSW.length >= capacity) break;
          if (!used.has(q)) {
            used.add(q);
            linearSW.push(q);
          }
        }
        for (const q of weakOrder) {
          if (linearSW.length >= capacity) break;
          if (!used.has(q)) {
            used.add(q);
            linearSW.push(q);
          }
        }

        const pairs = arrangeLinearIntoKO(linearSW, firstPairs, "default", seedKey);

        return { drawSize: size, seeds: pairs };
      } else {
        // default – theo khối hạng
        linear = ranks.flat();
      }

      // Pair và đệm BYE theo sức chứa KO
      const pairs = arrangeLinearIntoKO(linear, firstPairs, "default", seedKey);

      return { drawSize: size, seeds: pairs };
    });
  };

  // Prefill từ sơ đồ đã có (brackets)
  const prefillFromExisting = (list) => {
    if (!Array.isArray(list) || !list.length) return;

    const bGroup = list.find((b) => b.type === "group");
    const bPO = list.find((b) => b.type === "po");
    const bKO = list.find((b) => b.type === "ko");

    // Group
    if (bGroup) {
      const cfg = bGroup.config || {};
      const groupsArr = Array.isArray(cfg.groups) ? cfg.groups : [];
      const gCount = groupsArr.length || Number(cfg.groupCount || 0) || 0;

      const sizes = Array.isArray(cfg.groupSizes) ? cfg.groupSizes : [];
      const sum = sizes.reduce((a, b) => a + (Number(b) || 0), 0);
      const gSize = Number(cfg.groupSize || 0);
      const qualifiersPerGroup =
        Number(cfg.qualifiersPerGroup || bGroup.meta?.qualifiersPerGroup || 1) || 1;

      setIncludeGroup(true);
      setGroupCount(gCount || 0);
      if (sum > 0) {
        setGroupTotal(sum);
        setGroupSize(gSize || (gCount ? Math.floor(sum / gCount) : 0));

        // Nếu có groupSizes → bật chia dư thủ công và khôi phục extras
        if (gCount > 0 && sizes.length === gCount) {
          const base = Math.floor(sum / gCount);
          const extras = sizes.map((s) => Math.max(0, (Number(s) || 0) - base));
          setManualRemainder(extras.some((e) => e > 0));
          setGroupExtras(Array.from({ length: gCount }, (_, i) => extras[i] || 0));
        } else {
          setManualRemainder(false);
          setGroupExtras(Array.from({ length: gCount }, () => 0));
        }
      } else {
        setGroupTotal(0);
        setGroupSize(gSize || 0);
        setManualRemainder(false);
        setGroupExtras(Array.from({ length: gCount || 0 }, () => 0));
      }
      setGroupTopN(Math.max(1, qualifiersPerGroup));

      const rules = normalizeRulesForState(
        bGroup.rules || cfg.rules || DEFAULT_RULES,
        DEFAULT_RULES
      );
      setGroupRules(rules);
    } else {
      setIncludeGroup(false);
    }

    // PO
    if (bPO) {
      const cfg = bPO.config || {};
      const drawSize = Number(cfg.drawSize || 0);
      const maxRounds = Number(cfg.maxRounds || maxPoRoundsFor(drawSize) || 1);
      const seeds = Array.isArray(cfg.seeds) ? cfg.seeds : [];
      setIncludePO(true);
      setPoPlan({ drawSize, maxRounds, seeds });
      const rules = normalizeRulesForState(
        bPO.rules || cfg.rules || DEFAULT_PO_RULES,
        DEFAULT_PO_RULES
      );
      setPoRules(rules);

      // ✅ nếu bracket có rule từng vòng
      if (Array.isArray(bPO.roundRules) && bPO.roundRules.length) {
        setPoRoundRules(bPO.roundRules.map((r) => normalizeRulesForState(r, DEFAULT_PO_RULES)));
      } else {
        setPoRoundRules(
          Array.from({ length: maxRounds }, () =>
            normalizeRulesForState(bPO.rules || cfg.rules || DEFAULT_PO_RULES, DEFAULT_PO_RULES)
          )
        );
      }
    } else {
      setIncludePO(false);
      setPoPlan((p) => ({ ...p, seeds: [] }));
      setPoRules(DEFAULT_PO_RULES);
      setPoRoundRules([DEFAULT_PO_RULES]);
    }

    // KO
    if (bKO) {
      const cfg = bKO.config || {};
      const blueprintCfg = cfg.blueprint || {};
      const drawSize = Number(cfg.drawSize || blueprintCfg.drawSize || 2);
      const seeds = Array.isArray(cfg.seeds)
        ? cfg.seeds
        : Array.isArray(blueprintCfg.seeds)
          ? blueprintCfg.seeds
          : [];
      const format = normalizeKoFormat(
        bKO.type === "double_elim" ? KO_FORMAT_DOUBLE : cfg.format || blueprintCfg.format
      );
      const doubleElim = cfg.doubleElim || blueprintCfg.doubleElim;
      setKoPlanState({
        drawSize,
        seeds,
        format,
        doubleElim,
        avoidRematchBranches: getKoAvoidRematchBranchesFlag(cfg, blueprintCfg),
      });

      const rules = normalizeRulesForState(bKO.rules || cfg.rules || DEFAULT_RULES, DEFAULT_RULES);
      setKoRules(rules);

      // ✅ NEW: third-place từ bracket/config
      const thirdPlace = bKO.thirdPlace ?? cfg.thirdPlace ?? blueprintCfg.thirdPlace ?? false;
      setKoThirdPlace(format !== KO_FORMAT_DOUBLE && !!thirdPlace);

      const finalRules = bKO.finalRules || cfg.finalRules || null;
      if (finalRules) {
        setKoFinalOverride(true);
        setKoFinalRules(normalizeRulesForState(finalRules, DEFAULT_RULES));
      } else {
        setKoFinalOverride(false);
      }

      // ✅ NEW: semiRules
      const semiRules = bKO.semiRules || cfg.semiRules || blueprintCfg.semiRules || null;
      if (format !== KO_FORMAT_DOUBLE && semiRules) {
        setKoSemiOverride(true);
        setKoSemiRules(normalizeRulesForState(semiRules, DEFAULT_RULES));
      } else {
        setKoSemiOverride(false);
      }
    }

  };

  // Prefill từ plan đã lưu (ưu tiên hơn việc đoán từ brackets)
  useEffect(() => {
    if (loadingPlan || !savedPlan) return;

    // cho phép BE trả { plan: {...} } hoặc trả thẳng {...}
    const plan = savedPlan?.plan ?? savedPlan;
    if (plan && (plan.groups || plan.po || plan.ko)) {
      applyPlanToManual(plan);
      prefillOnceRef.current = true;
    }
  }, [loadingPlan, savedPlan]);

  // chạy prefill 1 lần khi có dữ liệu brackets
  useEffect(() => {
    if (prefillOnceRef.current) return;
    if (!loadingBrackets && Array.isArray(existingBrackets) && existingBrackets.length) {
      prefillFromExisting(existingBrackets);
      prefillOnceRef.current = true;
    }
  }, [loadingBrackets, existingBrackets]);

  const tournamentNameDisplayMode = useMemo(
    () => getTournamentNameDisplayMode(tournament),
    [tournament]
  );
  const publishedGroupPreview = useMemo(() => {
    const publishedGroupStage = (existingBrackets || []).find((stage) => stage.type === "group");
    const groups = Array.isArray(publishedGroupStage?.groups) ? publishedGroupStage.groups : [];

    return groups.map((group, index) => {
      const registrations = Array.isArray(group?.regIds) ? group.regIds : [];
      const names = registrations
        .map((registration) =>
          getTournamentTeamName(
            registration,
            tournament?.eventType,
            tournamentNameDisplayMode,
            { fallback: "—" }
          )
        )
        .filter(Boolean);
      const expectedSize = Number(group?.expectedSize || 0);
      return {
        key: String(group?._id || group?.name || index + 1),
        code: String(group?.name || index + 1),
        size: Math.max(expectedSize, names.length, registrations.length, 0),
        names,
      };
    });
  }, [existingBrackets, tournament?.eventType, tournamentNameDisplayMode]);
  // suất đã gán đội cụ thể: sơ đồ chỉ lưu mã đăng ký, vẽ thì phải ra tên đội
  const teamNames = useMemo(() => {
    const list = Array.isArray(registrations) ? registrations : registrations?.items || [];
    return new Map(
      list.map((reg) => [
        String(reg?._id),
        getTournamentTeamName(reg, tournament?.eventType, tournamentNameDisplayMode, {
          fallback: "",
        }),
      ])
    );
  }, [registrations, tournament?.eventType, tournamentNameDisplayMode]);
  const groupRuntime = stageRuntimeMap.groups;
  const poRuntime = stageRuntimeMap.po;
  const koRuntime = stageRuntimeMap.ko;
  const existingKoBracket = useMemo(
    () =>
      (existingBrackets || []).find(
        (stage) =>
          stage?.semanticStage === "ko" ||
          stage?.type === "ko" ||
          stage?.type === "knockout" ||
          stage?.type === "double_elim"
      ) || null,
    [existingBrackets]
  );
  const existingKoBracketId =
    koRuntime?.publishedBracketId ||
    existingKoBracket?.publishedBracketId ||
    existingKoBracket?._id ||
    "";
  const lockPreviousStageLayoutForKoRebuild = !!existingKoBracketId;
  const hasLockedStages = stageCards.some((stage) => stage.runtime?.locked);
  const saveDraft = async (nextPayload = planPayload, options = {}) => {
    const { silent = false } = options;
    try {
      await updateTournamentPlan({
        tournamentId,
        body: nextPayload,
      }).unwrap();
      setSavedKey(JSON.stringify(nextPayload));
      if (!silent) {
        toast.success("Đã lưu nháp. Giải đang chạy chưa thay đổi gì.");
      }
      return true;
    } catch (e) {
      toast.error(e?.data?.message || e?.error || "Lưu bản nháp thất bại.");
      throw e;
    }
  };

  const handleRebuildPublishedKnockout = async () => {
    if (!existingKoBracketId) {
      toast.error("Chưa thấy vòng loại trực tiếp nào trong giải để dựng lại.");
      return;
    }
    if (koIsDoubleElim) {
      toast.error("Chỉ dựng lại riêng được vòng loại trực tiếp một lần thua.");
      return;
    }
    const size = koConfiguredDrawSize;
    setRebuildAsk(false);

    try {
      const normalizedKo = planPayload?.ko || normalizeSeedsKO(koPlan);
      await saveDraft(planPayload, { silent: true });
      const result = await rebuildKnockoutBracket({
        tournamentId,
        bracketId: existingKoBracketId,
        body: {
          drawSize: size,
          seeds: normalizedKo.seeds,
          rules: normalizeRulesForState(koRules, DEFAULT_RULES),
          semiRules: koSemiOverride ? normalizeRulesForState(koSemiRules, DEFAULT_RULES) : null,
          finalRules: koFinalOverride ? normalizeRulesForState(koFinalRules, DEFAULT_RULES) : null,
          preserveSeeds: false,
          thirdPlace: koThirdPlace,
        },
      }).unwrap();

      await refetchBrackets();
      if (applyOpen) {
        refreshImpact(planPayload).catch(() => {});
      }
      toast.success(
        `Đã dựng lại vòng loại trực tiếp ${result?.drawSize || size} suất (${result?.created || 0} trận).`
      );
    } catch (e) {
      toast.error(e?.data?.message || e?.error || "Chưa dựng lại được vòng loại trực tiếp.");
    }
  };

  const replaceAllPlan = async () => {
    try {
      await saveDraft(planPayload, { silent: true });
      const result = await commitTournamentPlan({
        tournamentId,
        body: {
          ...planPayload,
          mode: "replace_all",
        },
      }).unwrap();

      setImpact(result);
      if (result?.syncWarning) {
        toast.info(result.syncWarning);
      }
      toast.success("Đã thay toàn bộ sơ đồ.");
      navigate(`/admin/tournaments/${tournamentId}/brackets`);
    } catch (e) {
      if (e?.data?.code === "BLUEPRINT_STAGE_LOCKED") {
        toast.warning(e?.data?.message || "Không thay toàn bộ được vì có vòng đã khoá.");
        setApplyOpen(true);
        refreshImpact(planPayload).catch(() => {});
        return;
      }
      toast.error(e?.data?.message || e?.error || "Chưa thay được sơ đồ.");
    }
  };

  const commitPlan = async () => {
    try {
      await updateTournamentPlan({
        tournamentId,
        body: planPayload,
      }).unwrap();

      const result = await commitTournamentPlan({
        tournamentId,
        body: {
          ...planPayload,
          mode: "safe_apply",
        },
      }).unwrap();

      setImpact(result);
      if (result?.syncWarning) {
        toast.info(result.syncWarning);
      }
      toast.success("Đã áp dụng sơ đồ vào giải.");
      navigate(`/admin/tournaments/${tournamentId}/brackets`);
    } catch (e) {
      if (e?.data?.code === "BLUEPRINT_STAGE_LOCKED") {
        toast.warning(e?.data?.message || "Có thay đổi ở vòng đã khoá.");
        setApplyOpen(true);
        refreshImpact(planPayload).catch(() => {});
        return;
      }
      toast.error(e?.data?.message || e?.error || "Chưa áp dụng được sơ đồ.");
    }
  };

  /* ===== Trạng thái chung của trang ===== */
  const hasExisting = Array.isArray(existingBrackets) && existingBrackets.length > 0;
  const ready = !(isLoading || loadingBrackets || loadingPlan);
  const topN = Math.max(1, Math.min(Number(groupTopN) || 1, Math.max(1, minGroupSize || 1)));
  const poRounds = Math.max(1, Math.min(maxPoRounds(poPlan.drawSize), Number(poPlan.maxRounds) || 1));
  // bật "tách đội đã gặp nhau" ở bản lưu cũ thì sơ đồ được xếp lại khi lưu: vẽ đúng bản sẽ lưu
  const shownKo = useMemo(
    () => ({
      ...koPlan,
      drawSize: koConfiguredDrawSize,
      seeds: koPlan?.avoidRematchBranches ? planPayload.ko.seeds : normalizeSeedsKO(koPlan).seeds,
    }),
    [koPlan, koConfiguredDrawSize, planPayload]
  );
  const shownPo = useMemo(() => ({ ...poPlan, maxRounds: poRounds }), [poPlan, poRounds]);
  const structure = { includeGroup, groupCount, topN, includePO, poPlan: shownPo };
  const spare = manualRemainder ? groupRemainder : 0;
  const check = useMemo(
    () =>
      checkPlan({
        includeGroup,
        groupCount,
        groupSizes,
        groupRemainder: spare,
        includePO,
        poPlan: shownPo,
        koPlan: shownKo,
        topN,
      }),
    [includeGroup, groupCount, groupSizes, spare, includePO, shownPo, shownKo, topN]
  );

  const groupLocked = !!groupRuntime?.locked || lockPreviousStageLayoutForKoRebuild;
  const poLocked = !!poRuntime?.locked || lockPreviousStageLayoutForKoRebuild;
  const poSeatsLocked = !!poRuntime?.locked;
  const koLocked = !!koRuntime?.locked && !existingKoBracketId;

  /* ===== Đã lưu hay chưa, hoàn tác ===== */
  const payloadKey = JSON.stringify(planPayload);
  const [savedKey, setSavedKey] = useState(null);
  const past = useRef({ list: [], at: -1, replaying: false });
  const [, redraw] = useState(0);
  const loadedPlan = savedPlan?.plan ?? savedPlan;
  const hasPlan = hasExisting || !!(loadedPlan && (loadedPlan.groups || loadedPlan.po || loadedPlan.ko));
  useEffect(() => {
    if (!ready || (!hasPlan && !begun)) return undefined;
    const timer = setTimeout(() => {
      const h = past.current;
      if (h.at < 0) {
        h.list = [payloadKey];
        h.at = 0;
        if (hasPlan) setSavedKey(payloadKey);
      } else if (h.replaying) {
        h.list[h.at] = payloadKey;
        h.replaying = false;
      } else if (h.list[h.at] !== payloadKey) {
        h.list = [...h.list.slice(Math.max(0, h.at - 48), h.at + 1), payloadKey];
        h.at = h.list.length - 1;
      } else return;
      redraw((x) => x + 1);
    }, 300);
    return () => clearTimeout(timer);
  }, [payloadKey, ready, hasPlan, begun]);
  const travel = (d) => {
    const h = past.current;
    const next = h.list[h.at + d];
    if (!next) return;
    h.at += d;
    h.replaying = true;
    applyPlanToManual(JSON.parse(next));
    redraw((x) => x + 1);
  };
  const travelRef = useRef(travel);
  travelRef.current = travel;
  useEffect(() => {
    const onKey = (e) => {
      if (!(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== "z") return;
      if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName) && e.target.type !== "checkbox") return;
      e.preventDefault();
      travelRef.current(e.shiftKey ? 1 : -1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  const dirty = past.current.at >= 0 && payloadKey !== savedKey;
  useEffect(() => {
    if (!dirty) return undefined;
    const stay = (e) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", stay);
    return () => window.removeEventListener("beforeunload", stay);
  }, [dirty]);

  /* ===== Sửa suất ===== */
  const seedsOf = (stage) => (stage === "po" ? normalizeSeedsPO(shownPo).seeds : shownKo.seeds);
  const setSeeds = (stage, seeds) =>
    stage === "po"
      ? setPoPlan((p) => ({ ...p, seeds }))
      : setKoPlanState((p) => ({ ...p, seeds, avoidRematchBranches: false }));
  // chỗ trống của playoff để null cho hiện lại "Đội 1", "Đội 2"…
  const emptied = (stage, seed) => (isBlank(seed) ? (stage === "po" ? null : BLANK) : seed);
  const parseSeat = (id) => {
    const [stage, pair, slot] = id.split(":");
    return { stage, pair: Number(pair), slot };
  };
  const moveSeat = ({ from, seed }, toId) => {
    if (from === toId) return;
    if (toId === "tray") {
      if (from === "tray") return;
      const a = parseSeat(from);
      setSeeds(a.stage, putSeat(seedsOf(a.stage), a.pair, a.slot, emptied(a.stage, BLANK)));
      return;
    }
    const b = parseSeat(toId);
    const seeds = seedsOf(b.stage);
    const there = readSeat(seeds, b.pair, b.slot);
    let next = putSeat(seeds, b.pair, b.slot, seed);
    if (from !== "tray") {
      const a = parseSeat(from);
      if (a.stage !== b.stage) return;
      next = putSeat(next, a.pair, a.slot, emptied(b.stage, there));
    }
    setSeeds(b.stage, next);
  };
  const seatInfo = seatAt ? parseSeat(seatAt.id) : null;
  const usedSeats = useMemo(() => {
    const map = new Map();
    if (seatInfo)
      seatsOf(seedsOf(seatInfo.stage)).forEach((x) => {
        const key = seatKey(x.seed);
        if (key) map.set(key, x);
      });
    return map;
  }, [seatAt, shownKo, shownPo]);
  const pickSeat = (seed) => {
    const at = usedSeats.get(seatKey(seed));
    if (at) moveSeat({ from: `${seatInfo.stage}:${at.pair}:${at.slot}`, seed: at.seed }, seatAt.id);
    else
      setSeeds(
        seatInfo.stage,
        putSeat(seedsOf(seatInfo.stage), seatInfo.pair, seatInfo.slot, emptied(seatInfo.stage, seed))
      );
    setSeatAt(null);
  };

  /* ===== Xếp nhánh ===== */
  const autoKo = (next, current = koConfiguredDrawSize) => {
    const list = koEntrants(next);
    // không có vòng trước thì mọi đội vào thẳng sơ đồ: giữ đủ chỗ cho số đội đang có
    const teamCount = includeGroup
      ? groupSizes.reduce((a, b) => a + b, 0)
      : includePO
      ? Number(poPlan.drawSize) || 0
      : current;
    const size = fitDrawSize(list.length || teamCount, current, getKoMinDrawSize(koPlan?.format));
    return {
      drawSize: size,
      seeds: list.length ? lateRematchPairs(list, size, next.poPlan?.seeds || []) : [],
    };
  };
  const keysOf = (seeds) =>
    seatsOf(seeds)
      .map((x) => seatKey(x.seed) || (isBlank(x.seed) ? "" : "bye"))
      .join("|");
  const applyKo = (ko) => setKoPlanState((p) => ({ ...p, ...ko, avoidRematchBranches: false }));
  const arrange = (method = "late") => {
    setMethodAnchor(null);
    if (!check.entrants.length) {
      toast.info("Giải đá loại trực tiếp ngay từ đầu, đội sẽ được gán khi bốc thăm.");
      return;
    }
    const ko = autoKo(structure);
    applyKo(ko);
    if (method === "late") toast.success("Đã xếp: các đội đã gặp nhau gặp lại muộn nhất có thể.");
    else {
      if (includePO) prefillKOfromPO(method);
      else prefillKOfromGroups(method);
      const [, label] = (includePO ? PO_METHODS : GROUP_METHODS).find(([key]) => key === method);
      toast.success(`Đã xếp nhánh theo kiểu “${label}”.`);
    }
  };
  /**
   * Đổi cấu trúc các vòng trước. Nhánh đang đúng như máy tự xếp thì xếp theo luôn;
   * đã chỉnh tay (hoặc bản lưu xếp kiểu khác) thì giữ nguyên và báo chỗ lệch.
   */
  const restructure = (patch, force = false) => {
    const next = { ...structure, ...patch };
    if (next.includePO && next.includeGroup && !patch.poPlan) {
      const now = fillPlayoffFromGroups(groupCount, topN);
      if (keysOf(seedsOf("po")) === keysOf(now.seeds)) {
        const filled = fillPlayoffFromGroups(next.groupCount, next.topN);
        next.poPlan = {
          ...shownPo,
          ...filled,
          maxRounds: Math.min(poRounds, maxPoRounds(filled.drawSize)),
        };
      }
    }
    const auto = force || keysOf(shownKo.seeds) === keysOf(autoKo(structure).seeds);
    if (next.poPlan !== shownPo) setPoPlan(next.poPlan);
    if (auto) applyKo(autoKo(next));
  };

  const setTeams = (total, count = groupCount) => {
    const sizes = evenSizes(total, Math.max(1, count));
    const base = Math.min(...sizes);
    setGroupCount(count);
    setGroupTotal(total);
    setGroupExtras(sizes.map((s) => s - base));
    setManualRemainder(sizes.some((s) => s > base));
    restructure({ groupCount: count, topN: Math.min(topN, Math.max(1, base)) });
  };
  const setCount = (count) => {
    if (groupTotal > 0) setTeams(Math.max(groupTotal, count * 2), count);
    else {
      setGroupCount(count);
      restructure({ groupCount: count });
    }
  };
  const toggleGroup = (on) => {
    setIncludeGroup(on);
    const filled = on && includePO ? fillPlayoffFromGroups(groupCount, topN) : { seeds: [] };
    const drawSize = filled.drawSize || shownPo.drawSize;
    restructure(
      {
        includeGroup: on,
        poPlan: {
          ...shownPo,
          ...filled,
          drawSize,
          maxRounds: Math.min(shownPo.maxRounds, maxPoRounds(drawSize)),
        },
      },
      true
    );
    setStageKey(on ? "groups" : "ko");
  };
  const togglePo = (on) => {
    setIncludePO(on);
    const filled = includeGroup ? fillPlayoffFromGroups(groupCount, topN) : { seeds: [] };
    const drawSize = filled.drawSize || Math.max(4, Number(poPlan.drawSize) || 8);
    restructure(
      {
        includePO: on,
        poPlan: { ...poPlan, ...filled, drawSize, maxRounds: Math.min(2, maxPoRounds(drawSize)) },
      },
      true
    );
    setStageKey(on ? "po" : "ko");
  };
  const setPo = (patch) => {
    const drawSize = patch.drawSize ?? shownPo.drawSize;
    restructure({
      poPlan: {
        ...shownPo,
        ...patch,
        maxRounds: Math.min(patch.maxRounds ?? shownPo.maxRounds, maxPoRounds(drawSize)),
      },
    });
  };
  const fillPo = () => {
    const filled = fillPlayoffFromGroups(groupCount, topN);
    restructure(
      {
        poPlan: {
          ...shownPo,
          ...filled,
          maxRounds: Math.min(shownPo.maxRounds, maxPoRounds(filled.drawSize)),
        },
      },
      true
    );
  };
  const setKoSize = (drawSize) =>
    setKoPlanState((prev) => ({
      ...prev,
      seeds: shownKo.seeds,
      drawSize,
      ...(koIsDoubleElim
        ? {
            doubleElim: {
              ...(prev?.doubleElim || {}),
              startRoundKey: clampDoubleElimStartRoundKey(prev?.doubleElim?.startRoundKey, drawSize),
            },
          }
        : {}),
    }));
  const setKoFormat = (format) => {
    setKoPlanState((prev) => {
      const drawSize = getKoConfiguredDrawSize({ format, drawSize: prev?.drawSize });
      return {
        ...prev,
        format,
        drawSize,
        ...(format === KO_FORMAT_DOUBLE
          ? { doubleElim: { ...(prev?.doubleElim || {}), startRoundKey: null } }
          : {}),
      };
    });
    if (format === KO_FORMAT_DOUBLE) {
      setKoThirdPlace(false);
      setKoSemiOverride(false);
    }
  };

  const applyQuick = (quick, teams) => {
    const { groups, po, ko } = quick.plan;
    const even = !groups || groups.groupSizes.every((s) => s === groups.groupSizes[0]);
    applyPlanToManual({
      groups: groups
        ? { ...groups, groupSizes: even ? undefined : groups.groupSizes, rules: groupRules }
        : null,
      po: po ? { ...po, rules: poRules } : null,
      ko: { ...ko, format: KO_FORMAT_SINGLE, thirdPlace: koThirdPlace, rules: koRules },
    });
    setBegun(true);
    setStartOpen(false);
    setStageKey("ko");
    toast.success(`Đã dựng sơ đồ cho ${teams} đội. Bạn chỉnh tiếp thoải mái.`);
  };
  const startBlank = () => {
    if (!begun && !hasPlan) {
      setGroupTopN(2);
      applyKo(autoKo({ ...structure, topN: 2 }, 8));
    }
    setBegun(true);
    setStartOpen(false);
    setStageKey("groups");
  };

  if (!ready) {
    return (
      <DashboardLayout>
        <DashboardNavbar />
        <p className="bp-wait">Đang tải sơ đồ…</p>
      </DashboardLayout>
    );
  }
  if (error || bracketsError || planError) {
    return (
      <DashboardLayout>
        <DashboardNavbar />
        <p className="bp-wait">Không tải được dữ liệu giải. Bạn tải lại trang giúp mình nhé.</p>
      </DashboardLayout>
    );
  }

  const leaveOk = () =>
    confirmDialog({
      title: "Rời trang khi chưa lưu nháp?",
      text: "Những thay đổi trên sơ đồ từ lần lưu gần nhất sẽ mất.",
      confirm: "Rời trang",
      cancel: "Ở lại",
      danger: true,
    });

  /* ===== Dữ liệu để vẽ ===== */
  const stage = (stageKey === "groups" && !includeGroup) || (stageKey === "po" && !includePO) ? "ko" : stageKey;
  const teams = groupSizes.reduce((a, b) => a + b, 0);
  const poReal = Array.from({ length: poRounds }, (_, r) => Math.floor(poPlan.drawSize / 2 ** (r + 1)));
  const into = check.entrants.length || koConfiguredDrawSize;
  const koGames = koIsDoubleElim ? 2 * into - 2 : into - 1 + (koThirdPlace && into > 3 ? 1 : 0);
  const games =
    (includeGroup ? groupSizes.reduce((a, s) => a + roundRobin(s), 0) : 0) +
    (includePO ? poReal.reduce((a, b) => a + b, 0) : 0) +
    Math.max(0, koGames);
  const entryTeams = includeGroup ? teams : includePO ? Number(poPlan.drawSize) || 0 : koConfiguredDrawSize;
  const summary = `${entryTeams} đội · khoảng ${games} trận`;
  const baseRound = 1 + (includeGroup ? 1 : 0) + (includePO ? poRounds : 0);
  const named = (seed) => {
    const id = seed?.ref?.registration || seed?.ref?.reg;
    const name = id && teamNames.get(String(id?._id || id));
    return name ? { ...seed, label: name } : seed;
  };
  const drawn =
    stage === "po"
      ? playoffSections(shownPo)
      : koIsDoubleElim
      ? doubleElimSections(buildDoubleElimPreviewFromPlan(shownKo, baseRound))
      : knockoutSections(shownKo, { baseRound, thirdPlace: koThirdPlace });
  const sections = drawn.map((sec) => ({
    ...sec,
    columns: sec.columns.map((col) => ({
      ...col,
      matches: col.matches.map((m) => ({
        ...m,
        seats: m.seats.map((x) => (x.seed ? { ...x, seed: named(x.seed) } : x)),
      })),
    })),
  }));

  const problemsOf = (key) => check.issues.filter((x) => x.stage === key);
  const flag = (key) => {
    const list = problemsOf(key);
    return {
      errors: list.length,
      tone: list.some((x) => x.level === "error") ? "bad" : "warn",
    };
  };
  const flow = [
    {
      key: "groups",
      title: "Vòng bảng",
      off: !includeGroup,
      locked: !!groupRuntime?.locked,
      text: includeGroup ? `${groupCount} bảng, mỗi bảng lấy ${topN} đội` : "Không có",
      onToggle: toggleGroup,
      toggleLocked: groupLocked,
      ...flag("groups"),
    },
    {
      key: "po",
      title: "Playoff",
      off: !includePO,
      locked: !!poRuntime?.locked,
      arrive: includeGroup && includePO ? `${groupCount * topN} đội` : "",
      text: includePO ? `${poPlan.drawSize} đội, ${poRounds} vòng` : "Không có",
      onToggle: togglePo,
      toggleLocked: poLocked,
      ...flag("po"),
    },
    {
      key: "ko",
      title: "Loại trực tiếp",
      locked: koLocked,
      arrive: check.entrants.length ? `${check.entrants.length} đội` : "",
      text: `${koConfiguredDrawSize} suất${koIsDoubleElim ? ", nhánh thắng nhánh thua" : ""}`,
      ...flag("ko"),
    },
  ];
  const lockNote = { groups: groupRuntime, po: poRuntime, ko: koRuntime }[stage];
  const structureLocked = { groups: groupLocked, po: poLocked, ko: koLocked }[stage];
  const sharedPoRule = poRoundRules.slice(0, poRounds).every((r) =>
    sameRule(normalizeRulesForState(r, DEFAULT_PO_RULES), normalizeRulesForState(poRules, DEFAULT_PO_RULES))
  );
  const setAllPoRules = (rule) => {
    setPoRules(rule);
    setPoRoundRules((prev) => prev.map(() => rule));
  };
  const drawSizes = [2, 4, 8, 16, 32, 64, 128].filter(
    (n) => n >= getKoMinDrawSize(koPlan?.format) && (n <= 64 || n <= koConfiguredDrawSize)
  );
  if (!drawSizes.includes(koConfiguredDrawSize)) drawSizes.push(koConfiguredDrawSize);
  const snug = check.entrants.length
    ? Math.max(getKoMinDrawSize(koPlan?.format), nextPow2(check.entrants.length))
    : 0;
  const publishedNames = publishedGroupPreview.some((g) => g.names.length > 0);
  const boardGroups = publishedNames
    ? publishedGroupPreview
    : groupSizes.map((size, i) => ({ key: String(i + 1), code: String(i + 1), size }));

  const starter = (
    <QuickStart
      teams={paidCount >= 3 ? paidCount : entryTeams || 16}
      paidCount={paidCount}
      onUse={applyQuick}
      onBlank={startBlank}
      onAskAI={askAI}
      askingAI={askingAI}
      blankLabel={begun || hasPlan ? "Giữ sơ đồ hiện tại" : "Tự dựng từ đầu"}
    />
  );
  const started = begun || hasPlan;

  const settings = {
    groups: (
      <>
        <Choice
          label="Cách chia đội"
          value={groupTotal > 0 ? "total" : "each"}
          disabled={structureLocked}
          onChange={(v) => {
            if (v === "total") setTeams(Math.max(teams, groupCount * 2));
            else {
              setGroupSize(Math.max(2, ...groupSizes));
              setGroupTotal(0);
              setManualRemainder(false);
            }
          }}
          options={[
            { value: "total", label: "Theo tổng số đội" },
            { value: "each", label: "Mỗi bảng bằng nhau" },
          ]}
        />
        <div className="bp-two">
          <NumberBox
            label="Số bảng"
            value={groupCount}
            min={1}
            max={64}
            disabled={structureLocked}
            onChange={setCount}
          />
          {groupTotal > 0 ? (
            <NumberBox
              label="Tổng số đội"
              value={groupTotal}
              min={groupCount * 2}
              max={512}
              disabled={structureLocked}
              onChange={(n) => setTeams(n)}
            />
          ) : (
            <NumberBox
              label="Đội mỗi bảng"
              value={groupSize}
              min={2}
              max={32}
              disabled={structureLocked}
              onChange={(n) => {
                setGroupSize(n);
                if (n < topN) restructure({ topN: n });
              }}
            />
          )}
        </div>
        {groupTotal > 0 && !manualRemainder && groupTotal % groupCount ? (
          <p className="bp-hint">
            {groupTotal % groupCount} đội lẻ đang dồn vào bảng cuối.{" "}
            <button
              type="button"
              className="bp-link"
              disabled={structureLocked}
              onClick={() => setTeams(groupTotal)}
            >
              Rải đều các bảng
            </button>
          </p>
        ) : null}
        {manualRemainder && !structureLocked ? (
          <p className="bp-hint">Bấm − và + trên từng bảng để chuyển đội lẻ sang bảng khác.</p>
        ) : null}
        <NumberBox
          label="Mỗi bảng lấy mấy đội đi tiếp"
          value={topN}
          min={1}
          max={Math.max(1, minGroupSize || 1)}
          disabled={!!groupRuntime?.locked}
          onChange={(n) => {
            setGroupTopN(n);
            restructure({ topN: n });
          }}
          hint={`${groupCount * topN} đội vào ${includePO ? "playoff" : "loại trực tiếp"}`}
        />
        <RulesCard
          title="Luật vòng bảng"
          value={normalizeRulesForState(groupRules, DEFAULT_RULES)}
          onChange={setGroupRules}
        />
      </>
    ),
    po: (
      <>
        <NumberBox
          label="Số đội đá playoff"
          value={Number(poPlan.drawSize) || 0}
          min={2}
          max={256}
          disabled={structureLocked}
          onChange={(drawSize) => setPo({ drawSize })}
        />
        {includeGroup ? (
          <Button size="small" variant="outlined" disabled={poSeatsLocked || structureLocked} onClick={fillPo}>
            Lấy {groupCount * topN} đội từ vòng bảng
          </Button>
        ) : null}
        <Choice
          label="Số vòng playoff"
          value={poRounds}
          disabled={structureLocked}
          onChange={(maxRounds) => setPo({ maxRounds })}
          options={Array.from({ length: maxPoRounds(poPlan.drawSize) }, (_, i) => ({
            value: i + 1,
            label: `${i + 1} vòng`,
            tag: i === 1 ? "nên dùng" : "",
          }))}
          hint={
            poRounds > 1
              ? "Thắng vòng 1 đi tiếp. Các đội thua gặp nhau ở vòng sau, thắng thì vẫn được đi tiếp."
              : "Thắng đi tiếp, thua là dừng."
          }
        />
        <p className="bp-hint">{check.entrants.length} đội vào loại trực tiếp.</p>
        {sharedPoRule ? (
          <RulesCard
            title="Luật playoff, mọi vòng"
            value={normalizeRulesForState(poRules, DEFAULT_PO_RULES)}
            onChange={setAllPoRules}
          />
        ) : null}
        {poRounds > 1 && !sharedPoRule
          ? Array.from({ length: poRounds }, (_, i) => (
              <RulesCard
                key={`po-${i + 1}`}
                title={`Luật playoff vòng ${i + 1}`}
                value={normalizeRulesForState(poRoundRules[i] || poRules, DEFAULT_PO_RULES)}
                onChange={(rule) =>
                  setPoRoundRules((prev) => prev.map((r, k) => (k === i ? rule : r)))
                }
              />
            ))
          : null}
        {poRounds > 1 ? (
          <button
            type="button"
            className="bp-link"
            onClick={() => {
              const first = normalizeRulesForState(poRoundRules[0] || poRules, DEFAULT_PO_RULES);
              if (!sharedPoRule) setAllPoRules(first);
              else
                setPoRoundRules((prev) =>
                  prev.map((r, i) => (i === poRounds - 1 ? { ...first, pointsToWin: first.pointsToWin === 11 ? 15 : 11 } : r))
                );
            }}
          >
            {sharedPoRule ? "Đặt luật riêng cho từng vòng" : "Dùng luật vòng 1 cho mọi vòng"}
          </button>
        ) : null}
      </>
    ),
    ko: (
      <>
        <Choice
          label="Số suất trong sơ đồ"
          value={koConfiguredDrawSize}
          disabled={structureLocked}
          onChange={setKoSize}
          options={drawSizes.map((n) => ({
            value: n,
            label: String(n),
            tag: n === snug ? "vừa khít" : "",
          }))}
          hint={
            check.entrants.length && check.entrants.length < koConfiguredDrawSize
              ? `${check.entrants.length} đội đi tiếp, ${
                  koConfiguredDrawSize - check.entrants.length
                } đội được miễn trận đầu.`
              : null
          }
        />
        <Choice
          label="Kiểu đấu"
          value={normalizeKoFormat(koPlan?.format)}
          disabled={structureLocked}
          onChange={setKoFormat}
          options={[
            { value: KO_FORMAT_SINGLE, label: "Thua là dừng" },
            { value: KO_FORMAT_DOUBLE, label: "Nhánh thắng, nhánh thua" },
          ]}
        />
        {koIsDoubleElim ? (
          <Choice
            label="Nhánh thua bắt đầu nhận đội từ"
            value={koStartRoundKey || "SF"}
            onChange={(startRoundKey) =>
              setKoPlanState((prev) => ({
                ...prev,
                doubleElim: { ...(prev?.doubleElim || {}), startRoundKey },
              }))
            }
            options={koStartRoundOptions}
          />
        ) : (
          <Toggle
            label="Có trận tranh hạng ba"
            hint="Hai đội thua bán kết gặp nhau"
            checked={koThirdPlace}
            onChange={setKoThirdPlace}
          />
        )}
        <RulesCard
          title="Luật loại trực tiếp"
          value={normalizeRulesForState(koRules, DEFAULT_RULES)}
          onChange={setKoRules}
        />
        {koIsDoubleElim ? null : (
          <>
            <Toggle label="Bán kết dùng luật riêng" checked={koSemiOverride} onChange={setKoSemiOverride} />
            {koSemiOverride ? (
              <RulesCard
                title="Luật bán kết"
                value={normalizeRulesForState(koSemiRules, DEFAULT_RULES)}
                onChange={setKoSemiRules}
              />
            ) : null}
          </>
        )}
        <Toggle label="Chung kết dùng luật riêng" checked={koFinalOverride} onChange={setKoFinalOverride} />
        {koFinalOverride ? (
          <RulesCard
            title="Luật chung kết"
            value={normalizeRulesForState(koFinalRules, DEFAULT_RULES)}
            onChange={setKoFinalRules}
          />
        ) : null}
        {existingKoBracketId && !koIsDoubleElim ? (
          <div className="bp-note" data-tone="warn">
            <strong>Vòng này đã có trong giải</strong>
            <p>Sửa xong, bấm nút dưới để dựng lại riêng vòng loại trực tiếp. Vòng trước giữ nguyên.</p>
            <Button
              size="small"
              variant="outlined"
              color="warning"
              disabled={rebuildingKnockout}
              onClick={() => setRebuildAsk(true)}
            >
              {rebuildingKnockout ? "Đang dựng lại…" : "Dựng lại vòng loại trực tiếp"}
            </Button>
          </div>
        ) : null}
      </>
    ),
  }[stage];

  const problems = problemsOf(stage);
  const boardTitle = { groups: "Các bảng", po: "Sơ đồ playoff", ko: "Sơ đồ loại trực tiếp" }[stage];
  const { rematch } = check;

  return (
    <DashboardLayout>
      <DashboardNavbar />
      <div className="bp">
        <PageTop
          title={tournament?.name}
          desc={
            <>
              {started ? `${summary} ` : "Chưa có sơ đồ "}
              {started ? (
                <Tag tone={dirty ? "warn" : "good"}>{dirty ? "Chưa lưu" : "Đã lưu"}</Tag>
              ) : null}
            </>
          }
          actions={
            started ? (
              <>
                <button
                  type="button"
                  className="bp-icon"
                  disabled={past.current.at <= 0}
                  onClick={() => travel(-1)}
                  title="Hoàn tác (Ctrl Z)"
                >
                  <UndoIcon fontSize="small" /> Hoàn tác
                </button>
                <button
                  type="button"
                  className="bp-icon"
                  disabled={past.current.at >= past.current.list.length - 1}
                  onClick={() => travel(1)}
                  title="Làm lại (Ctrl Shift Z)"
                  aria-label="Làm lại"
                >
                  <RedoIcon fontSize="small" />
                </button>
                <Button
                  variant="outlined"
                  color="secondary"
                  disabled={hasLockedStages || !!existingKoBracketId}
                  onClick={() => setStartOpen(true)}
                >
                  Mẫu nhanh
                </Button>
                <Button variant="outlined" disabled={savingDraft || !dirty} onClick={() => saveDraft().catch(() => {})}>
                  {savingDraft ? "Đang lưu…" : "Lưu nháp"}
                </Button>
                <Button variant="contained" onClick={() => setApplyOpen(true)}>
                  Áp dụng vào giải
                </Button>
              </>
            ) : null
          }
        />
        <TournamentTabs id={tournamentId} active="blueprint" guard={dirty ? leaveOk : undefined} />

        {started ? (
          <>
            <FlowBar stages={flow} current={stage} onSelect={setStageKey} />
            <div className="bp-work">
              <aside className="bp-side" aria-label={`Cài đặt ${boardTitle}`}>
                {structureLocked ? (
                  <div className="bp-note" data-tone="info">
                    {stage !== "ko" && !lockNote?.locked
                      ? "Vòng loại trực tiếp đã có trong giải nên cấu trúc vòng này được giữ cố định. Luật trận vẫn đổi được."
                      : "Vòng này đã bốc thăm hoặc đang đấu nên cấu trúc được giữ cố định. Luật trận vẫn đổi được."}
                    {(lockNote?.lockReasons || []).map((r) => (
                      <p key={r}>{plainReason(r)}</p>
                    ))}
                  </div>
                ) : null}
                {settings}
              </aside>
              <SeatDragArea onMove={moveSeat}>
                <main className="bp-main">
                  <div className="bp-main-head">
                    <h6>{boardTitle}</h6>
                    {stage === "ko" && rematch && !koIsDoubleElim ? (
                      <span className="bp-pill" data-tone={rematch.isFinal ? "good" : "info"}>
                        {rematch.isFinal ? "Đội đã gặp nhau chỉ gặp lại ở " : "Đội đã gặp nhau có thể gặp lại từ "}
                        <b>{rematch.name.toLowerCase()}</b>
                        {rematch.isFinal || rematch.canWait ? "" : ", không xếp muộn hơn được"}
                      </span>
                    ) : null}
                    {stage === "ko" && check.entrants.length && !koLocked ? (
                      <div className="bp-main-do">
                        <Button size="small" variant="text" onClick={(e) => setMethodAnchor(e.currentTarget)}>
                          Cách xếp khác
                        </Button>
                        <Button size="small" variant="outlined" onClick={() => arrange("late")}>
                          Tự xếp nhánh
                        </Button>
                      </div>
                    ) : null}
                  </div>
                  {problems.length ? (
                    <div className="bp-note" data-tone={flag(stage).tone} role="status">
                      <ul>
                        {problems.map((x) => (
                          <li key={x.text}>{x.text}</li>
                        ))}
                      </ul>
                      {stage === "ko" && problems.some((x) => x.fix) && check.entrants.length ? (
                        <Button size="small" variant="contained" onClick={() => arrange("late")}>
                          Xếp lại cho khớp
                        </Button>
                      ) : null}
                      {stage === "po" && includeGroup && problems.some((x) => x.fill || x.fix) && !poSeatsLocked ? (
                        <Button size="small" variant="contained" onClick={fillPo}>
                          Lấy đội từ vòng bảng
                        </Button>
                      ) : null}
                    </div>
                  ) : null}
                  {stage === "groups" ? (
                    <GroupsBoard
                      groups={boardGroups}
                      topN={topN}
                      published={publishedNames}
                      extras={groupExtras}
                      spare={spare}
                      onAdd={
                        manualRemainder && !structureLocked && !publishedNames
                          ? (i) => setGroupExtras((p) => p.map((n, k) => (k === i ? n + 1 : n)))
                          : null
                      }
                      onRemove={(i) =>
                        setGroupExtras((p) => p.map((n, k) => (k === i ? Math.max(0, n - 1) : n)))
                      }
                    />
                  ) : (
                    <>
                      {(stage === "ko" ? !koLocked : !poSeatsLocked && includeGroup) ? (
                        <p className="bp-hint">
                          Kéo một suất thả sang suất khác để đổi chỗ, hoặc bấm vào suất để chọn đội.
                          {includeGroup && stage === "ko" && !includePO ? " Cùng màu là cùng bảng." : ""}
                        </p>
                      ) : null}
                      {stage === "ko" && check.waiting.length && !koLocked ? (
                        <WaitingTray seats={check.waiting} />
                      ) : null}
                      <BracketCanvas
                        key={stage}
                        stage={stage}
                        label={boardTitle}
                        sections={sections}
                        editable={stage === "ko" ? !koLocked : !poSeatsLocked}
                        marks={stage === "ko" ? check.koMarks : check.poMarks}
                        activeId={seatAt?.id}
                        onPick={(id, anchor) => setSeatAt({ id, anchor })}
                      />
                    </>
                  )}
                </main>
              </SeatDragArea>
            </div>
          </>
        ) : (
          <section className="bp-first">
            <h4>Dựng sơ đồ trong một phút</h4>
            <p>Chọn mẫu gần đúng nhất, sơ đồ sẽ được xếp sẵn. Mọi thứ vẫn chỉnh được sau đó.</p>
            {starter}
          </section>
        )}
      </div>

      <Menu anchorEl={methodAnchor} open={!!methodAnchor} onClose={() => setMethodAnchor(null)}>
        {(includePO ? PO_METHODS : GROUP_METHODS).map(([value, label]) => (
          <MenuItem key={value} onClick={() => arrange(value)}>
            {label}
          </MenuItem>
        ))}
      </Menu>
      <SeatPicker
        anchor={seatAt?.anchor}
        stage={seatInfo?.stage}
        current={seatInfo ? readSeat(seedsOf(seatInfo.stage), seatInfo.pair, seatInfo.slot) : null}
        used={usedSeats}
        source={{ ...structure, groupSizes }}
        onPick={pickSeat}
        onClose={() => setSeatAt(null)}
      />
      <Dialog open={startOpen} onClose={() => setStartOpen(false)} maxWidth="md" fullWidth>
        <DialogTitle>Dựng lại theo mẫu</DialogTitle>
        <DialogContent>{starter}</DialogContent>
      </Dialog>
      <ApplyDialog
        open={applyOpen}
        onClose={() => setApplyOpen(false)}
        impact={impact}
        impactError={impactError}
        loading={loadingImpact}
        busy={committing || savingDraft}
        issues={check.issues}
        summary={summary}
        onRefresh={() => refreshImpact(planPayload).catch(() => {})}
        onApply={commitPlan}
        onReplaceAll={replaceAllPlan}
      />
      <Dialog open={rebuildAsk} onClose={() => setRebuildAsk(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Dựng lại vòng loại trực tiếp?</DialogTitle>
        <DialogContent>
          <p className="bp-confirm">
            Các trận và tỉ số đang có của vòng loại trực tiếp sẽ bị xoá, rồi dựng lại thành{" "}
            {koConfiguredDrawSize} suất. Vòng trước giữ nguyên và đội vẫn tự vào nhánh như bình thường.
          </p>
        </DialogContent>
        <DialogActions>
          <Button variant="outlined" onClick={() => setRebuildAsk(false)}>
            Để sau
          </Button>
          <Button variant="contained" color="error" onClick={handleRebuildPublishedKnockout}>
            Xoá và dựng lại
          </Button>
        </DialogActions>
      </Dialog>
    </DashboardLayout>
  );
}

const GROUP_METHODS = [
  ["late", "Gặp lại muộn nhất (nên dùng)"],
  ["default", "Theo thứ hạng"],
  ["cross", "So le: nhất bảng 1 gặp nhì bảng 2"],
  ["shift", "Xoay lệch: nhì bảng xoay nửa vòng"],
  ["snake", "Hình rắn: nhất xuôi, nhì ngược"],
  ["antiSameGroup", "Tránh cùng bảng"],
  ["strongWeak", "Mạnh gặp yếu, tránh cùng bảng"],
  ["strongWeakSpread", "Mạnh nhất gặp yếu nhất"],
  ["random", "Ngẫu nhiên, khác bảng"],
];
const PO_METHODS = [
  ["late", "Gặp lại muộn nhất (nên dùng)"],
  ["default", "Theo thứ tự trận"],
  ["cross", "So le nửa nhánh"],
  ["shift", "Xoay lệch"],
  ["lateFirst", "Ưu tiên đội thắng vòng sau"],
  ["interleave", "Đan xen theo vòng"],
  ["pairSplit", "Tách trận lẻ và chẵn"],
  ["snake", "Hình rắn"],
  ["v1v2", "Thắng vòng 1 gặp thắng vòng 2"],
  ["v1ByeFirst", "Thắng vòng 1 được miễn trận đầu"],
  ["v1ByeBalanced", "Thắng vòng 1 được miễn, còn lại gặp đối yếu nhất"],
  ["tierCascade", "Giữ thứ bậc theo vòng"],
  ["ladder", "Bậc thang, tránh gặp lại"],
  ["ladderReverse", "Bậc thang ngược, ghép xa nhất"],
  ["random", "Ngẫu nhiên"],
];

/* ===== Normalizers for payload ===== */
function normalizeSeedsKO(plan) {
  const format = normalizeKoFormat(plan?.format);
  const configuredDrawSize = getKoConfiguredDrawSize({ ...plan, format });
  const firstPairs = configuredDrawSize / 2;
  const map = new Map((plan?.seeds || []).map((s) => [Number(s.pair), s]));
  const placeholder = () => ({ type: "registration", ref: {}, label: "" });
  const seeds = Array.from({ length: firstPairs }, (_, i) => {
    const pair = i + 1;
    const cur = map.get(pair) || { pair, A: null, B: null };
    return {
      pair,
      A: cur.A && cur.A.type ? cur.A : placeholder(),
      B: cur.B && cur.B.type ? cur.B : placeholder(),
    };
  });
  return {
    drawSize: configuredDrawSize,
    seeds,
    format,
    ...(format === KO_FORMAT_DOUBLE
      ? {
          doubleElim: {
            hasGrandFinalReset: !!plan?.doubleElim?.hasGrandFinalReset,
            startRoundKey: clampDoubleElimStartRoundKey(
              plan?.doubleElim?.startRoundKey,
              configuredDrawSize
            ),
          },
        }
      : {}),
  };
}
function normalizeSeedsPO(plan) {
  const N = Math.max(0, Number(plan?.drawSize || 0));
  const firstPairs = Math.max(1, Math.ceil(N / 2));
  const map = new Map((plan?.seeds || []).map((s) => [Number(s.pair), s]));
  const seeds = Array.from({ length: firstPairs }, (_, i) => {
    const pair = i + 1;
    const idxA = i * 2 + 1;
    const idxB = i * 2 + 2;
    const cur = map.get(pair) || { pair, A: null, B: null };
    const A = cur.A && cur.A.type ? cur.A : { type: "registration", ref: {}, label: `Đội ${idxA}` };
    const B =
      cur.B && cur.B.type
        ? cur.B
        : idxB <= N
        ? { type: "registration", ref: {}, label: `Đội ${idxB}` }
        : { type: "bye", ref: null, label: "BYE" };
    return { pair, A, B };
  });
  return {
    drawSize: N,
    maxRounds: Math.max(1, Math.min(maxPoRoundsFor(N), Number(plan?.maxRounds || 1))),
    seeds,
  };
}
