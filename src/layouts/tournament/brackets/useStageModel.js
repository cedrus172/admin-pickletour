// Ghép dữ liệu giải, đăng ký, giai đoạn và trận thành những thứ trang cần hiển thị:
// tên đội ở mỗi bên, nguồn của suất, danh sách trận theo giai đoạn.
import { useMemo } from "react";
import { getTournamentNameDisplayMode } from "utils/tournamentName";
import {
  idOf,
  isPaidReg,
  isSingleType,
  matchCode,
  refName,
  regName,
  seedRefCode,
  typeName,
} from "./util";

const byRound = (a, b) => (a.round || 1) - (b.round || 1) || (a.order ?? 0) - (b.order ?? 0);
const isWinnerSeed = (t) => t === "stageMatchWinner" || t === "matchWinner";
const isLoserSeed = (t) => t === "stageMatchLoser" || t === "matchLoser";
const RANKS = { 1: "Nhất", 2: "Nhì", 3: "Ba" };

export default function useStageModel({
  tournament,
  registrations,
  brackets,
  matches,
  referees,
}) {
  return useMemo(() => {
    const isSingles = isSingleType(tournament?.eventType);
    const evType = isSingles ? "single" : "double";
    const displayMode = getTournamentNameDisplayMode(tournament);
    const nameOf = (reg) => regName(reg, evType, displayMode);

    const regIndex = new Map(registrations.map((r) => [idOf(r._id), r]));
    const stageById = new Map(brackets.map((b) => [idOf(b._id), b]));
    const byId = new Map();
    const byBracketSpot = new Map();
    const byStageSpot = new Map();
    const matchesOf = new Map(brackets.map((b) => [idOf(b._id), []]));

    matches.forEach((mt) => {
      const bid = idOf(mt?.bracket);
      const spot = `${Number(mt?.round)}:${Number(mt?.order)}`;
      byId.set(idOf(mt), mt);
      byBracketSpot.set(`${bid}:${spot}`, mt);
      const stage = Number(mt?.bracket?.stage);
      if (Number.isFinite(stage)) byStageSpot.set(`${stage}:${spot}`, mt);
      if (matchesOf.has(bid)) matchesOf.get(bid).push(mt);
    });
    matchesOf.forEach((list) => list.sort(byRound));

    const stageOf = (mt) => stageById.get(idOf(mt?.bracket)) || mt?.bracket || {};
    const codeOf = (mt) => matchCode(mt, stageOf(mt)?.type);

    const sourceOfSeed = (mt, seed) => {
      if (!seed) return null;
      const mid = seed?.ref?.matchId ? idOf(seed.ref.matchId) : "";
      if (mid && byId.has(mid)) return byId.get(mid);
      const round = Number(seed?.ref?.round);
      const order = Number(seed?.ref?.order);
      if (!Number.isFinite(round) || !Number.isFinite(order)) return null;
      const stage = Number(seed?.ref?.stageIndex ?? seed?.ref?.stage);
      if (Number.isFinite(stage)) {
        const hit = byStageSpot.get(`${stage}:${round}:${order}`);
        if (hit) return hit;
      }
      return byBracketSpot.get(`${idOf(mt?.bracket)}:${round}:${order}`) || null;
    };

    // Đội đi tiếp từ một trận đã xong; null khi trận chưa có kết quả
    const advancing = (source, winner) => {
      if (source?.status !== "finished" || !source?.winner) return null;
      const side = (source.winner === "A") === winner ? source.pairA : source.pairB;
      return side || null;
    };

    // { name, note, known }: known = đã biết đội, note = đội này từ đâu tới
    const sideOf = (mt, side) => {
      const pair = mt?.[`pair${side}`];
      if (pair) return { name: nameOf(pair), known: true };
      const from = (source, code, winner) => {
        const verb = winner ? "Thắng" : "Thua";
        const reg = advancing(source, winner);
        return reg
          ? { name: nameOf(reg), note: `${verb} ${code}`, known: true }
          : { name: `${verb} trận ${code}`, known: false };
      };
      const prev = mt?.[`previous${side}`];
      if (prev) {
        const source = byId.get(idOf(prev)) || (typeof prev === "object" ? prev : null);
        return from(source, matchCode(source) || "?", true);
      }
      const seed = mt?.[`seed${side}`];
      if (!seed?.type) return { name: "Chưa có đội", known: false };
      if (seed.type === "bye") return { name: "Miễn đấu", known: false };
      if (isWinnerSeed(seed.type) || isLoserSeed(seed.type)) {
        const source = sourceOfSeed(mt, seed);
        return from(source, codeOf(source) || seedRefCode(seed), isWinnerSeed(seed.type));
      }
      if (seed.type === "registration") {
        const reg = regIndex.get(idOf(seed?.ref?.registration || seed?.ref?.reg || ""));
        if (reg) return { name: nameOf(reg), known: true };
      }
      if (seed.type === "groupRank") {
        const rank = Number(seed?.ref?.rank);
        const group = seed?.ref?.groupCode;
        if (rank && group)
          return { name: `${RANKS[rank] || `Hạng ${rank}`} bảng ${group}`, known: false };
      }
      const label = String(seed.label || "").trim();
      return { name: /^bye$/i.test(label) ? "Miễn đấu" : label || "Chưa có đội", known: false };
    };

    // Trạng thái ô "Nguồn của suất" khi mở hộp sửa trận
    const seedStateOf = (mt, side) => {
      const seed = mt?.[`seed${side}`];
      const pair = mt?.[`pair${side}`];
      const previous = mt?.[`previous${side}`];
      if (seed?.type === "bye") return { type: "bye", registration: "", matchId: "" };
      if (seed?.type === "stageMatchWinner" || seed?.type === "stageMatchLoser") {
        const source = seed?.ref?.matchId || sourceOfSeed(mt, seed);
        return { type: seed.type, registration: "", matchId: source ? idOf(source) : "" };
      }
      if (previous) return { type: "stageMatchWinner", registration: "", matchId: idOf(previous) };
      if (pair) return { type: "registration", registration: idOf(pair), matchId: "" };
      if (seed?.type === "registration") {
        const reg = seed?.ref?.registration || seed?.ref?.reg;
        return { type: "registration", registration: reg ? idOf(reg) : "", matchId: "" };
      }
      return { type: "empty", registration: "", matchId: "" };
    };

    const buildSeed = ({ type, registration, matchId }) => {
      if (type === "bye") return { type: "bye", label: "BYE", ref: null };
      if (type === "registration") {
        return registration ? { type: "registration", ref: { registration } } : null;
      }
      if (type !== "stageMatchWinner" && type !== "stageMatchLoser") return null;
      const source = byId.get(idOf(matchId));
      if (!source) return null;
      const code = codeOf(source);
      return {
        type,
        ref: {
          matchId: source._id,
          stageIndex: Number(stageOf(source)?.stage || source?.bracket?.stage || 1),
          round: Number(source.round || 1),
          order: Number(source.order || 0),
        },
        label: `${type === "stageMatchWinner" ? "W" : "L"}-${code}`,
      };
    };

    // Trận có thể làm nguồn cho một suất: vòng trước cùng giai đoạn, hoặc giai đoạn trước đó
    const seedSources = (stageId, round, currentId = "") => {
      const target = idOf(stageId);
      const targetStage = Number(stageById.get(target)?.stage || 0);
      const roundNo = Math.max(1, Number(round) || 1);
      return matches
        .filter((m) => {
          if (!m?._id || idOf(m) === idOf(currentId) || !m.bracket) return false;
          if (idOf(m.bracket) === target) return Number(m.round || 1) < roundNo;
          const stage = Number(stageOf(m)?.stage || 0);
          return targetStage && stage ? stage <= targetStage : true;
        })
        .sort(
          (a, b) =>
            Number(stageOf(a)?.stage || 0) - Number(stageOf(b)?.stage || 0) || byRound(a, b)
        );
    };

    return {
      isSingles,
      nameOf,
      regIndex,
      registrations,
      regsCount: registrations.length,
      paidCount: registrations.filter(isPaidReg).length,
      brackets,
      stageById,
      matchesOf: (id) => matchesOf.get(idOf(id)) || [],
      codeOf,
      sideOf,
      seedStateOf,
      buildSeed,
      seedSources,
      sourceLabel: (m) => `${stageOf(m)?.name || typeName(stageOf(m)?.type)}: ${codeOf(m)}`,
      refereeNames: (field) =>
        (Array.isArray(field) ? field : [field])
          .filter(Boolean)
          .map((r) =>
            typeof r === "object"
              ? refName(r)
              : referees.find((u) => idOf(u) === String(r))?.name || "Trọng tài khác"
          )
          .join(", "),
    };
  }, [tournament, registrations, brackets, matches, referees]);
}
