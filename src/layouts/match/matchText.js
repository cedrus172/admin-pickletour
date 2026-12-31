// Cách gọi tên trận, vòng, luật đấu và nguồn của một ô còn trống. Dùng chung cho danh sách trận,
// chi tiết trận và sơ đồ để mọi trang nói cùng một kiểu.
import { getTournamentNameDisplayMode, getTournamentPairName } from "utils/tournamentName";

export const idOf = (x) => String((x && typeof x === "object" ? x._id ?? x.id : x) ?? "");
const num = (v) => (v === null || v === undefined || v === "" || !Number.isFinite(Number(v)) ? null : Number(v));
const sum = (list) => list.reduce((a, b) => a + b, 0);

/* ── Giai đoạn ── */
export const isGroupType = (t) =>
  ["group", "roundrobin", "round_robin", "gsl"].includes(String(t || "").toLowerCase());

// Vòng loại trực tiếp gọi theo số đội còn lại
export const koRoundName = (matches) =>
  ({ 1: "Chung kết", 2: "Bán kết", 4: "Tứ kết" }[matches] || `Vòng ${matches * 2} đội`);

const drawSizeOf = (b) => {
  const n = Number(b?.meta?.drawSize || b?.config?.blueprint?.drawSize || 0);
  return n >= 2 && Number.isInteger(Math.log2(n)) ? n : 0;
};
export const koDrawSize = (bracket, matches) => {
  const size = drawSizeOf(bracket);
  // số đội khai báo chỉ dùng khi khớp với các trận đang có
  const fits = matches.every((m) => {
    const slots = size / 2 ** (num(m.round) || 1);
    return m.isThirdPlace || (num(m.order) || 0) < slots;
  });
  return size && fits ? size : 0;
};

const roundsOf = (bracket, matches) => {
  if (isGroupType(bracket?.type)) return 1;
  const seen = Math.max(0, ...matches.map((m) => num(m?.round) || 0));
  const size = drawSizeOf(bracket);
  const planned =
    bracket?.type === "knockout" && size
      ? Math.log2(size)
      : num(bracket?.meta?.maxRounds) || num(bracket?.config?.blueprint?.maxRounds) || 0;
  return Math.max(1, seen, planned);
};

/* ── Mã trận V…-B…-T… ── */
const CODE_RE = /^V\d+(?:-B\d+)?-T\d+$/;
export const cleanCode = (value) => {
  const text = String(value || "").trim().toUpperCase();
  return CODE_RE.test(text) ? text : "";
};

export const poolIndexOf = (m) => {
  const p = m?.pool || {};
  const list = [p.index, p.idx, p.no, p.order, p.code, p.name, m?.poolName, m?.poolKey, m?.group];
  list.push(m?.groupCode, m?.groupNo);
  for (let i = 0; i < list.length; i += 1) {
    const text = String(list[i] ?? "").trim().toUpperCase();
    const hit = /^B?(\d+)$/.exec(text);
    if (hit && Number(hit[1]) > 0) return Number(hit[1]);
    if (/^[A-Z]$/.test(text)) return text.charCodeAt(0) - 64;
  }
  return num(m?.groupIndex) === null ? null : Number(m.groupIndex) + 1;
};
export const poolNameOf = (m) => {
  const p = m?.pool ?? m?.group ?? m?.groupName;
  const raw = typeof p === "object" ? p?.name || p?.code || p?.label : p;
  if (raw) return String(raw).trim();
  return num(m?.groupIndex) === null ? "" : String.fromCharCode(65 + Number(m.groupIndex));
};

// Bộ tính mã trận của một giải: số vòng cộng dồn qua các giai đoạn, theo thứ tự stage rồi order
export function makeCoder(brackets, matches) {
  const groups = new Map();
  const add = (b) => {
    const id = idOf(b);
    if (id && !groups.has(id)) groups.set(id, { b: typeof b === "object" ? b : {}, list: [] });
    return groups.get(id);
  };
  (brackets || []).forEach(add);
  (matches || []).forEach((m) => {
    const g = add(m.bracket);
    if (g) g.list.push(m);
  });
  const sorted = [...groups.entries()].sort(
    ([ia, x], [ib, y]) =>
      (num(x.b.stage) ?? 9999) - (num(y.b.stage) ?? 9999) ||
      (num(x.b.order) ?? 9999) - (num(y.b.order) ?? 9999) ||
      ia.localeCompare(ib)
  );
  const base = new Map();
  const byStage = new Map();
  sorted.forEach(([id, g], i) => {
    const start = 1 + sum(sorted.slice(0, i).map(([, x]) => roundsOf(x.b, x.list)));
    base.set(id, start);
    if (!byStage.has(num(g.b.stage))) byStage.set(num(g.b.stage), start);
  });
  const byId = new Map((matches || []).map((m) => [idOf(m), m]));

  const codeOf = (m) => {
    const ready = cleanCode(m?.globalCode);
    if (ready) return ready;
    const start = base.get(idOf(m?.bracket)) || 1;
    const t = num(m?.order) === null ? "" : `-T${Number(m.order) + 1}`;
    if (isGroupType(m?.bracket?.type || m?.format)) {
      const pool = poolIndexOf(m);
      return `V${start}${pool ? `-B${pool}` : ""}${t}`;
    }
    return `V${start + (num(m?.round) || 1) - 1}${t}`;
  };
  // Nguồn có khi ghi bảng theo số thứ tự ("4") trong khi bảng tên là "D"
  const groupName = (stage, code) => {
    const list = sorted.find(([, g]) => num(g.b.stage) === num(stage))?.[1].b.groups || [];
    const text = String(code ?? "");
    if (!/^\d+$/.test(text) || list.some((g) => String(g.name) === text)) return text;
    return list[Number(text) - 1]?.name || text;
  };
  return {
    codeOf,
    groupName,
    match: (id) => byId.get(idOf(id)) || null,
    codeByStage: (stage, round, order) =>
      byStage.has(num(stage)) ? `V${byStage.get(num(stage)) + round - 1}-T${order + 1}` : "",
  };
}

// Dùng khi chỉ có từng trận lẻ, không nạp được cả giải: tin mã máy chủ gửi kèm
export const singleCoder = {
  codeOf: (m) => {
    const ready = [m?.displayCode, m?.codeResolved, m?.code, m?.globalCode].map(cleanCode).find(Boolean);
    if (ready) return ready;
    const order = num(m?.order);
    if (order === null) return "";
    if (num(m?.globalRound) !== null) {
      const pool = isGroupType(m?.bracket?.type) && poolIndexOf(m);
      return `V${m.globalRound}${pool ? `-B${pool}` : ""}-T${order + 1}`;
    }
    return isGroupType(m?.bracket?.type) ? `${order + 1}` : `${order + 1}, vòng ${num(m?.round) || 1}`;
  },
  match: () => null,
  codeByStage: () => "",
};

/* ── Tên đội ── */
export const isSingles = (m) => {
  const et = String(m?.tournament?.eventType || m?.eventType || "").toLowerCase();
  if (et.startsWith("single")) return true;
  if (et.startsWith("double")) return false;
  return Boolean(m?.pairA || m?.pairB) && !m?.pairA?.player2 && !m?.pairB?.player2;
};
export const teamName = (m, side, tour) => {
  const source = tour || m;
  const single = isSingles(tour ? { eventType: tour.eventType } : m);
  return getTournamentPairName(
    m?.[`pair${side}`],
    single ? "single" : "double",
    getTournamentNameDisplayMode(source),
    { fallback: "" }
  );
};

const RANK = { 1: "Nhất", 2: "Nhì" };
const groupRankText = (seed, coder) => {
  const ref = seed.ref || {};
  const hit = /B(\w+)-#(\d+)/i.exec(seed.label || "");
  const rank = num(ref.rank) || (hit ? Number(hit[2]) : null);
  if (num(ref.wildcardOrder)) return `Hạng ${rank || "?"} xuất sắc thứ ${ref.wildcardOrder}`;
  const code = ref.group?.name || ref.groupCode || hit?.[1];
  const group = coder?.groupName ? coder.groupName(ref.stage, code) : code;
  if (!group || !rank) return seed.label || "Đội từ vòng bảng";
  return `${RANK[rank] || `Hạng ${rank}`} bảng ${group}`;
};

// Ô chưa có đội: nói đội sẽ đến từ đâu. Trả về { text, waiting } hoặc null khi không biết.
export function feedOf(m, side, coder) {
  const seed = m?.[`seed${side}`];
  const prev = m?.[`previous${side}`];
  if (seed?.type === "bye") return { text: "Không có đối thủ", bye: true };
  if (seed?.type === "groupRank") return { text: groupRankText(seed, coder) };
  const loser = seed?.type === "stageMatchLoser";
  const word = loser ? "Thua" : "Thắng";
  const ref = seed?.ref || {};
  const hasRef = String(seed?.type || "").startsWith("stageMatch") && num(ref.round) !== null;

  const source = coder?.match(prev?.matchId || prev || ref.matchId);
  if (source) return { text: `${word} trận ${coder.codeOf(source)}`, source, loser };

  const own = /^V(\d+)/.exec(coder ? coder.codeOf(m) : cleanCode(m?.code) || cleanCode(m?.globalCode));
  const shift = own ? Number(own[1]) - (num(m?.round) || 1) : null;
  const sameStage = !hasRef || num(ref.stageIndex) === num(m?.bracket?.stage);
  const round = hasRef ? num(ref.round) : num(prev?.round);
  const order = hasRef ? num(ref.order) : num(prev?.order);
  if (round === null || order === null) return null;
  const code = sameStage
    ? shift !== null && `V${round + shift}-T${order + 1}`
    : coder?.codeByStage(ref.stageIndex, round, order);
  if (code) return { text: `${word} trận ${code}`, loser };
  const where = sameStage ? "" : `, giai đoạn ${ref.stageIndex}`;
  return { text: `${word} trận ${order + 1} vòng ${round}${where}`, loser };
}

// Tên hiển thị của một bên. known = false khi mới chỉ biết đội sẽ đến từ đâu.
export function sideOf(m, side, { coder, tour, empty = "Chưa có đội" } = {}) {
  const name = teamName(m, side, tour);
  if (name) return { text: name, known: true };
  const feed = feedOf(m, side, coder);
  const src = feed?.source;
  if (src?.status === "finished" && (src.winner === "A" || src.winner === "B")) {
    const other = src.winner === "A" ? "B" : "A";
    const came = teamName(src, feed.loser ? other : src.winner, tour);
    if (came) return { text: came, known: true };
  }
  return { text: feed?.text || empty, known: false };
}

/* ── Luật, tỉ số, trọng tài, sân ── */
export const rulesText = (r) => {
  if (!r) return "";
  const best = Number(r.bestOf) || 0;
  return [
    best > 1 ? `Thắng ${Math.ceil(best / 2)} trong ${best} ván` : best === 1 && "1 ván",
    r.pointsToWin && `chạm ${r.pointsToWin}`,
    r.pointsToWin && (r.winByTwo ? "hơn 2 điểm mới thắng" : "chạm điểm là thắng"),
  ]
    .filter(Boolean)
    .join(", ");
};
export const gamesOf = (m) =>
  (Array.isArray(m?.gameScores) ? m.gameScores : [])
    .map((g) =>
      Array.isArray(g)
        ? { a: num(g[0]), b: num(g[1]) }
        : { a: num(g?.a ?? g?.A ?? g?.home ?? g?.p1), b: num(g?.b ?? g?.B ?? g?.away ?? g?.p2) }
    )
    .filter((g) => g.a !== null || g.b !== null);

const people = (v) => (Array.isArray(v) ? v : [v]).filter((x) => x && typeof x === "object");
export const refereeId = (m) => idOf(Array.isArray(m?.referee) ? m.referee[0] : m?.referee);
export const refereeText = (m) =>
  people(m?.referee)
    .map((r) => r.nickname || r.nickName || r.name || r.fullName)
    .filter(Boolean)
    .join(", ");
export const courtText = (m) => m?.courtStationName || m?.courtStationLabel || m?.courtLabel || "";

/* ── Diễn biến trận: mỗi việc một câu ── */
export const LOG_TYPE = {
  point: { label: "Ghi điểm", tone: "good" },
  undo: { label: "Hoàn tác", tone: "warn" },
  start: { label: "Bắt đầu", tone: "info" },
  finish: { label: "Kết thúc", tone: "info" },
  forfeit: { label: "Bỏ cuộc", tone: "warn" },
  serve: { label: "Giao bóng" },
  sideout: { label: "Đổi quyền giao" },
  rotate: { label: "Đổi vị trí" },
  slots: { label: "Đổi vị trí" },
  "next-game": { label: "Sang ván mới", tone: "info" },
  rules: { label: "Đổi luật", tone: "warn" },
};
const END_REASON = { forfeit: "bỏ cuộc", manual: "trọng tài kết thúc" };

export function logText(row, names) {
  const p = row?.payload || {};
  const team = (side) => (side === "A" || side === "B" ? names[side].text : "");
  switch (row?.type) {
    case "point": {
      const step = num(p.step) ?? 1;
      const who = team(p.team);
      if (!who) return "";
      return step < 0 ? `Trừ ${-step} điểm của ${who}` : `${who} thêm ${step} điểm`;
    }
    case "undo":
      return "Bỏ thao tác vừa làm";
    case "finish":
    case "forfeit": {
      const parts = [];
      if (team(p.winner)) parts.push(`${team(p.winner)} thắng`);
      if (team(p.forfeitedSide)) parts.push(`${team(p.forfeitedSide)} bỏ cuộc`);
      else if (p.reason) parts.push(`lý do: ${END_REASON[p.reason] || p.reason}`);
      return parts.join(", ");
    }
    case "serve":
    case "sideout": {
      const s = p.next || p.nextServe || p;
      if (!team(s.side)) return "";
      return `${team(s.side)} giao bóng${num(s.server) ? `, người giao thứ ${s.server}` : ""}`;
    }
    case "next-game":
      return num(p.previousGame) === null ? "" : `Xong ván ${Number(p.previousGame) + 1}`;
    case "rules": {
      const from = rulesText(p.from);
      const to = rulesText(p.to);
      return to ? [from && `Từ: ${from}.`, `Thành: ${to}`].filter(Boolean).join(" ") : "";
    }
    default:
      return "";
  }
}
