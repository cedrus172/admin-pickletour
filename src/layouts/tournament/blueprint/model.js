// Phần tính toán của trang dựng sơ đồ giải: tên suất, danh sách suất, lỗi cần sửa, mẫu dựng nhanh.
// Hàm thuần, không đụng React.
import { lateRematchPairs, mayHaveMet } from "../lateRematch";

export const BYE = { type: "bye", ref: null, label: "BYE" };
export const BLANK = { type: "registration", ref: {}, label: "" };
export const pow2 = (n) => (n <= 1 ? 1 : 2 ** Math.ceil(Math.log2(n)));
export const roundRobin = (n) => (n >= 2 ? (n * (n - 1)) / 2 : 0);

export const maxPoRounds = (n) => {
  const losers = Math.floor(Math.max(0, Number(n) || 0) / 2);
  return Math.max(1, 1 + (losers > 0 ? Math.floor(Math.log2(losers)) : 0));
};
export const poMatches = (n, round) => {
  let teams = Math.max(0, Number(n) || 0);
  for (let r = 1; r < round; r += 1) teams = Math.floor(teams / 2);
  return Math.max(1, Math.ceil(teams / 2));
};

export const roundName = (matches) =>
  ({ 1: "Chung kết", 2: "Bán kết", 4: "Tứ kết" }[matches] || `Vòng ${matches * 2} đội`);

const PLACE = { 1: "Nhất", 2: "Nhì", 3: "Ba", 4: "Tư" };
export const placeName = (rank) => PLACE[rank] || `Hạng ${rank}`;

const refOf = (s) => s?.ref || {};
const scopeOf = (s) => (Array.isArray(refOf(s).groupCodes) ? refOf(s).groupCodes.join(",") : "");
const stageOf = (s) => Number(refOf(s).stageIndex ?? refOf(s).stage ?? 0) || 0;
const groupOf = (s) => String(refOf(s).groupCode ?? refOf(s).group ?? "").trim();
const hasTeam = (s) => {
  const r = refOf(s);
  return !!(r.registration || r.reg || r._id || r.id || r.team || r.teamId);
};

export const isBye = (s) => s?.type === "bye" || String(s?.label || "").trim().toUpperCase() === "BYE";
export const isGroupSeat = (s) => s?.type === "groupRank";
export const isWinnerSeat = (s) => s?.type === "stageMatchWinner";
export const isLoserSeat = (s) => s?.type === "stageMatchLoser";
/** Suất chưa có gì (kể cả chỗ chờ "Đội 1", "Đội 2"… của playoff). */
export const isBlank = (s) =>
  !s?.type || (s.type === "registration" && !hasTeam(s) && !isBye(s));

/** Khoá so trùng của một suất; rỗng nghĩa là không cần so. */
export function seatKey(s) {
  if (isBye(s) || isBlank(s)) return "";
  const r = refOf(s);
  if (isGroupSeat(s))
    return `g:${stageOf(s) || 1}:${groupOf(s)}:${Number(r.rank) || 1}:${
      groupOf(s) ? 0 : `${Number(r.wildcardOrder) || 1}[${scopeOf(s)}]`
    }`;
  if (isWinnerSeat(s) || isLoserSeat(s))
    return `${isWinnerSeat(s) ? "w" : "l"}:${stageOf(s)}:${Number(r.round) || 1}:${Number(r.order) || 0}`;
  return `t:${String(r.registration || r.reg || r._id || r.id || r.team || r.teamId)}`;
}

/** Tên suất cho người đọc. blank: chữ dùng khi suất còn trống. */
export function seatName(s, blank = "Suất trống") {
  if (isBye(s)) return "Miễn trận đầu";
  if (isBlank(s)) return String(s?.label || "").trim() || blank;
  const r = refOf(s);
  if (isGroupSeat(s)) {
    const rank = Number(r.rank) || 1;
    return groupOf(s)
      ? `${placeName(rank)} bảng ${groupOf(s)}`
      : `Hạng ${rank} tốt thứ ${Number(r.wildcardOrder) || 1}${
          scopeOf(s) ? ` (bảng ${scopeOf(s)})` : ""
        }`;
  }
  if (isWinnerSeat(s) || isLoserSeat(s))
    return `${isWinnerSeat(s) ? "Thắng" : "Thua"} playoff V${Number(r.round) || 1} · trận ${
      (Number(r.order) || 0) + 1
    }`;
  return String(s?.label || "").trim() || "Đội đã gán";
}

// Màu theo nguồn: hai suất cùng màu là cùng bảng (hoặc cùng nhánh playoff), nhìn là biết đã tách xa chưa.
const HUES = [212, 28, 152, 340, 264, 48, 188, 4, 96, 300, 232, 172];
export function seatHue(s) {
  if (isGroupSeat(s) && groupOf(s)) {
    const code = groupOf(s);
    const n = /^\d+$/.test(code) ? Number(code) - 1 : code.toUpperCase().charCodeAt(0) - 65;
    return HUES[((n % HUES.length) + HUES.length) % HUES.length];
  }
  if (isWinnerSeat(s) || isLoserSeat(s)) return HUES[(Number(refOf(s).round) || 1) - 1] ?? 212;
  return null;
}
export function seatBadge(s) {
  if (isGroupSeat(s)) return groupOf(s) || "★";
  if (isWinnerSeat(s) || isLoserSeat(s)) return `V${Number(refOf(s).round) || 1}`;
  return "";
}

/* ───────── Nguồn suất ───────── */
export const groupSeat = (stage, groupCode, rank) => ({
  type: "groupRank",
  ref: { stage, groupCode: String(groupCode), rank },
  label: `V${stage}-B${groupCode}-#${rank}`,
});
export const wildcardSeat = (stage, rank, order) => ({
  type: "groupRank",
  ref: { stage, groupCode: "", rank, wildcardOrder: order },
  label: `V${stage}-Top ${order} hạng ${rank}`,
});
export const matchSeat = (stageIndex, round, order, loser = false) => ({
  type: loser ? "stageMatchLoser" : "stageMatchWinner",
  ref: { stageIndex, round, order },
  label: `${loser ? "L" : "W"}-V${round}-T${order + 1}`,
});

export const groupSeats = (groupCount, topN, stage = 1) =>
  Array.from({ length: Math.max(1, topN) }, (_, r) =>
    Array.from({ length: Math.max(0, groupCount) }, (__, g) => groupSeat(stage, g + 1, r + 1))
  ).flat();
export const poWinners = (drawSize, maxRounds, stageIndex) =>
  Array.from({ length: Math.max(1, maxRounds) }, (_, r) =>
    Array.from({ length: poMatches(drawSize, r + 1) }, (__, i) => matchSeat(stageIndex, r + 1, i))
  ).flat();

export const seatsOf = (pairs) =>
  (pairs || []).flatMap((p) => [
    { pair: Number(p.pair), slot: "A", seed: p.A },
    { pair: Number(p.pair), slot: "B", seed: p.B },
  ]);

/** Những suất được đi tiếp vào loại trực tiếp theo cấu trúc hiện tại. */
export function koEntrants({ includeGroup, groupCount, topN, includePO, poPlan }) {
  const fromGroup = includeGroup ? groupSeats(groupCount, topN) : [];
  if (!includePO) return fromGroup;
  const inPo = new Set(seatsOf(poPlan?.seeds).map((x) => seatKey(x.seed)));
  const direct = fromGroup.filter((s) => !inPo.has(seatKey(s)));
  // chưa đưa đội nào từ bảng vào playoff thì chưa coi là được vào thẳng
  return [
    ...(direct.length < fromGroup.length ? direct : []),
    ...poWinners(poPlan?.drawSize, poPlan?.maxRounds, includeGroup ? 2 : 1),
  ];
}

/** Đưa đội từ vòng bảng vào playoff: hạng cao gặp hạng thấp, tránh cùng bảng. */
export function fillPlayoffFromGroups(groupCount, topN) {
  const list = groupSeats(groupCount, topN);
  const half = Math.ceil(list.length / 2);
  const top = list.slice(0, half);
  const low = list.slice(half).reverse();
  for (let i = 0; i < low.length; i += 1) {
    if (groupOf(top[i]) === groupOf(low[i])) {
      const j = low.findIndex(
        (x, k) => groupOf(x) !== groupOf(top[i]) && groupOf(top[k]) !== groupOf(low[i])
      );
      if (j >= 0) [low[i], low[j]] = [low[j], low[i]];
    }
  }
  return {
    drawSize: list.length,
    seeds: top.map((A, i) => ({ pair: i + 1, A, B: low[i] || BYE })),
  };
}

/** Cỡ sơ đồ hợp với số suất: giữ cỡ đang chọn nếu còn hợp lý, nếu không thì lấy cỡ vừa khít. */
export const fitDrawSize = (count, current, min = 2) => {
  const size = Math.max(min, pow2(current || min));
  return count > size || count <= size / 2 ? Math.max(min, pow2(count)) : size;
};

/* ───────── Kiểm tra ───────── */
const meetRound = (i, j) => 32 - Math.clz32(i ^ j); // 1: gặp ngay trận đầu

/** Vòng sớm nhất mà hai đội đã gặp nhau có thể gặp lại; null nếu không có. */
export function earliestRematch(koSeeds, drawSize, poSeeds = []) {
  const at = seatsOf(koSeeds)
    .filter((x) => (isGroupSeat(x.seed) && groupOf(x.seed)) || isWinnerSeat(x.seed))
    .map((x) => ({ ...x, i: (x.pair - 1) * 2 + (x.slot === "B" ? 1 : 0) }));
  let best = null;
  for (let i = 0; i < at.length; i += 1)
    for (let j = i + 1; j < at.length; j += 1)
      if (mayHaveMet(at[i].seed, at[j].seed, poSeeds)) {
        const round = meetRound(at[i].i, at[j].i);
        if (!best || round < best.round) best = { round, a: at[i], b: at[j] };
      }
  if (!best) return null;
  const matches = Math.max(1, drawSize / 2 ** best.round);
  return { ...best, matches, name: roundName(matches), isFinal: matches === 1 };
}

// xếp thử tốn vài chục mili giây ở sơ đồ lớn nên nhớ lại kết quả gần nhất
const bestRounds = new Map();
function canMeetLater(koPlan, rematch, poPlan, includePO) {
  const poSeeds = includePO ? poPlan.seeds : [];
  const key = [koPlan.drawSize, ...seatsOf(koPlan.seeds).map((x) => seatKey(x.seed)).sort()]
    .concat("po", ...seatsOf(poSeeds).map((x) => `${x.pair}${seatKey(x.seed)}`))
    .join("|");
  if (!bestRounds.has(key)) {
    const seeds = rearrange(koPlan, poSeeds);
    const best = seeds && earliestRematch(seeds, koPlan.drawSize, poSeeds);
    if (bestRounds.size > 50) bestRounds.clear();
    bestRounds.set(key, !seeds ? 0 : best ? best.round : Infinity);
  }
  return bestRounds.get(key) > rematch.round;
}

export function checkPlan(ctx) {
  const { includeGroup, groupCount, groupSizes, groupRemainder, includePO, poPlan, koPlan, topN } = ctx;
  const stageNo = { group: 1, po: includeGroup ? 2 : 1 };
  const minSize = groupSizes.length ? Math.min(...groupSizes) : 0;
  const issues = [];
  const add = (stage, level, text, extra) => issues.push({ stage, level, text, ...extra });

  if (includeGroup) {
    if (groupCount < 1) add("groups", "error", "Cần ít nhất 1 bảng.");
    else if (minSize < 2) add("groups", "error", "Có bảng ít hơn 2 đội.");
    else if (minSize <= topN && groupCount > 1)
      add("groups", "warn", `Bảng ít nhất có ${minSize} đội mà lấy ${topN} đội: đội nào cũng đi tiếp.`);
    if (groupRemainder > 0)
      add("groups", "error", `Còn ${groupRemainder} đội chưa chia vào bảng nào.`);
  }

  const missing = (seed) => {
    if (isGroupSeat(seed)) {
      if (!includeGroup || stageOf(seed) > 1) return true;
      const rank = Number(refOf(seed).rank) || 1;
      const code = groupOf(seed);
      if (!code) return rank > minSize || (Number(refOf(seed).wildcardOrder) || 1) > groupCount;
      const idx = /^\d+$/.test(code) ? Number(code) - 1 : -1;
      return idx >= 0 && (idx >= groupCount || rank > (groupSizes[idx] || 0));
    }
    if (isWinnerSeat(seed) || isLoserSeat(seed)) {
      const round = Number(refOf(seed).round) || 1;
      return (
        !includePO ||
        stageOf(seed) !== stageNo.po ||
        round > poPlan.maxRounds ||
        (Number(refOf(seed).order) || 0) >= poMatches(poPlan.drawSize, round)
      );
    }
    return false;
  };

  const scan = (stage, seats) => {
    const seen = new Map();
    seats.forEach((x) => {
      const key = seatKey(x.seed);
      if (key) seen.set(key, [...(seen.get(key) || []), x]);
    });
    const marks = {};
    const mark = (x, level) => {
      marks[`${x.pair}${x.slot}`] = level;
    };
    const twice = [...seen.values()].filter((v) => v.length > 1);
    twice.forEach((v) => v.forEach((x) => mark(x, "error")));
    if (twice.length)
      add(stage, "error", `${twice.map((v) => seatName(v[0].seed)).join(", ")} đang nằm ở nhiều chỗ.`);
    const gone = seats.filter((x) => seatKey(x.seed) && missing(x.seed));
    gone.forEach((x) => mark(x, "error"));
    if (gone.length)
      add(
        stage,
        "error",
        `${gone.length} suất không còn tồn tại sau khi đổi vòng trước (${gone
          .slice(0, 3)
          .map((x) => seatName(x.seed))
          .join(", ")}${gone.length > 3 ? "…" : ""}).`,
        { fix: true }
      );
    return { seen, marks };
  };

  let poMarks = {};
  if (includePO) {
    const N = Number(poPlan.drawSize) || 0;
    if (N < 2) add("po", "error", "Playoff cần ít nhất 2 đội.");
    const seats = seatsOf(poPlan.seeds).filter((x) => x.pair <= Math.ceil(N / 2));
    poMarks = scan("po", seats).marks;
    if (includeGroup && !seats.some((x) => isGroupSeat(x.seed)))
      add("po", "warn", "Playoff chưa lấy đội nào từ vòng bảng.", { fill: true });
  }

  const drawSize = Number(koPlan.drawSize) || 2;
  const koSeats = seatsOf(koPlan.seeds).filter((x) => x.pair <= drawSize / 2);
  const { seen, marks: koMarks } = scan("ko", koSeats);
  const entrants = koEntrants(ctx);
  const waiting = entrants.filter((s) => !seen.has(seatKey(s)));
  const empty = drawSize - koSeats.filter((x) => !isBlank(x.seed)).length;
  if (entrants.length > drawSize)
    add("ko", "error", `Có ${entrants.length} đội đi tiếp nhưng sơ đồ chỉ có ${drawSize} suất.`, {
      fix: true,
    });
  else if (waiting.length)
    add("ko", "error", `${waiting.length} suất đi tiếp chưa có chỗ trong sơ đồ.`, { fix: true });
  if (entrants.length && empty)
    add("ko", "warn", `Còn ${empty} chỗ trống trong sơ đồ.`, { fix: !waiting.length });
  koPlan.seeds.forEach((p) => {
    if (Number(p.pair) <= drawSize / 2 && isBye(p.A) && isBye(p.B)) {
      koMarks[`${p.pair}A`] = "error";
      koMarks[`${p.pair}B`] = "error";
      add("ko", "error", `Trận ${p.pair} có hai suất miễn đấu gặp nhau.`, { fix: true });
    }
  });
  const rematch = earliestRematch(koSeats.length ? koPlan.seeds : [], drawSize, includePO ? poPlan.seeds : []);
  // chỉ nhắc khi còn cách xếp tốt hơn; nhiều thể thức buộc phải gặp lại sớm thì báo cũng vô ích
  if (rematch) rematch.canWait = !rematch.isFinal && canMeetLater(koPlan, rematch, poPlan, includePO);
  if (rematch?.round === 1 && rematch.canWait) {
    koMarks[`${rematch.a.pair}A`] = koMarks[`${rematch.a.pair}A`] || "warn";
    koMarks[`${rematch.a.pair}B`] = koMarks[`${rematch.a.pair}B`] || "warn";
    add(
      "ko",
      "warn",
      `${seatName(rematch.a.seed)} và ${seatName(rematch.b.seed)} ${isWinnerSeat(rematch.a.seed) ? "có thể " : ""}gặp lại ngay trận đầu.`,
      { fix: true }
    );
  }
  return { issues, entrants, waiting, rematch, koMarks, poMarks };
}

/* ───────── Sửa chỗ ngồi ───────── */
export function putSeat(pairs, pair, slot, seed) {
  const list = (pairs || []).map((p) => ({ ...p }));
  let row = list.find((p) => Number(p.pair) === pair);
  if (!row) {
    row = { pair, A: null, B: null };
    list.push(row);
  }
  row[slot] = seed;
  return list.sort((a, b) => a.pair - b.pair);
}
export function readSeat(pairs, pair, slot) {
  return (pairs || []).find((p) => Number(p.pair) === pair)?.[slot] || null;
}

/** Xếp lại đúng những suất đang có. null: có đội gán tay nên không tự xếp. */
export function rearrange(koPlan, poSeeds = []) {
  const all = seatsOf(koPlan.seeds)
    .map((x) => x.seed)
    .filter((s) => !isBlank(s) && !isBye(s));
  if (!all.every((s) => isGroupSeat(s) || isWinnerSeat(s))) return null;
  return lateRematchPairs(all, koPlan.drawSize, poSeeds);
}

/* ───────── Mẫu dựng nhanh ───────── */
export const evenSizes = (total, count) =>
  Array.from({ length: count }, (_, i) => Math.floor(total / count) + (i < total % count ? 1 : 0));

const sizesText = (sizes) => {
  const lo = Math.min(...sizes);
  const hi = Math.max(...sizes);
  return lo === hi ? `${lo} đội` : `${lo}–${hi} đội`;
};

export function quickPlans(teams) {
  const n = Math.max(0, Math.floor(Number(teams) || 0));
  if (n < 3) return [];
  const out = [];
  [1, 2, 3, 4, 5, 6, 8, 10, 12, 16, 24, 32].forEach((g) => {
    const sizes = evenSizes(n, g);
    const lo = Math.min(...sizes);
    if (lo < 3 || Math.max(...sizes) > 6) return;
    const into = g * 2;
    out.push({
      key: `g${g}`,
      kind: "groups",
      title: g === 1 ? "Một bảng, hai đội đầu đá chung kết" : `${g} bảng, lấy nhất và nhì`,
      steps: [
        g === 1 ? `${n} đội vòng tròn` : `${g} bảng × ${sizesText(sizes)}`,
        roundName(pow2(into) / 2),
      ],
      matches: sizes.reduce((a, s) => a + roundRobin(s), 0) + into - 1,
      // ưu tiên bảng 4 đội và sơ đồ vừa khít, không phải miễn trận đầu
      score: Math.abs(n / g - 4) + (pow2(into) === into ? 0 : 1.5),
      plan: {
        groups: { count: g, totalTeams: n, groupSizes: sizes, qualifiersPerGroup: 2 },
        po: null,
        ko: { drawSize: pow2(into), seeds: lateRematchPairs(groupSeats(g, 2), pow2(into)) },
      },
    });
  });
  const picks = out.sort((a, b) => a.score - b.score).slice(0, 3);
  if (n >= 6) {
    const rounds = Math.min(2, maxPoRounds(n));
    const seats = poWinners(n, rounds, 1);
    picks.push({
      key: "po",
      kind: "po",
      title: "Playoff 2 vòng, thua vòng 1 vẫn còn cơ hội",
      steps: [`${n} đội playoff`, "Đội thua đá vòng 2", roundName(pow2(seats.length) / 2)],
      matches: Math.floor(n / 2) + Math.floor(Math.floor(n / 2) / 2) + seats.length - 1,
      plan: {
        groups: null,
        po: { drawSize: n, maxRounds: rounds, seeds: [] },
        ko: { drawSize: pow2(seats.length), seeds: lateRematchPairs(seats, pow2(seats.length)) },
      },
    });
  }
  if (pow2(n) === n && n >= 4)
    picks.push({
      key: "ko",
      kind: "ko",
      title: "Loại trực tiếp ngay từ đầu",
      steps: [`${n} đội`, roundName(n / 2)],
      matches: n - 1,
      plan: { groups: null, po: null, ko: { drawSize: n, seeds: [] } },
    });
  return picks;
}

/* ───────── Luật ───────── */
export function ruleText(r) {
  const bits = [`${r.bestOf} ván`, `${r.pointsToWin} điểm`];
  if (r.winByTwo) bits.push("cách 2");
  if (r?.cap?.mode && r.cap.mode !== "none" && r.cap.points)
    bits.push(`chạm ${r.cap.points} là thắng`);
  return bits.join(" · ");
}
export const sameRule = (a, b) => JSON.stringify(a) === JSON.stringify(b);
