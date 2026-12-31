// Chữ hiển thị của một trận, dùng chung cho bàn chấm điểm và hai trang danh sách trận của trọng tài.
import { BRACKET_TYPE, MATCH_STATUS, statusOf } from "dreamspos/kit";
import { getTournamentNameDisplayMode, getTournamentPairName } from "utils/tournamentName";

const toInt = (v) =>
  v === null || v === undefined || v === "" || !Number.isFinite(Number(v)) ? null : Number(v);
const str = (v) => (v === null || v === undefined ? "" : String(v).trim());

export const STATUS_OPTIONS = [
  { value: "all", label: "Tất cả" },
  ...["scheduled", "queued", "assigned", "live", "finished"].map((value) => ({
    value,
    label: MATCH_STATUS[value].label,
  })),
];

export const eventTypeOf = (m) => str(m?.tournament?.eventType || "double").toLowerCase();

export const courtName = (m) =>
  str(
    m?.courtStationName || m?.courtStationLabel || m?.courtLabel || m?.court?.name || m?.courtName
  );

// Đội chưa có thì nói đội đó lấy từ đâu: W-V1-T1 là đội thắng trận V1-T1, V1-B2-#1 là hạng 1 bảng 2.
const seedText = (seed) => {
  if (str(seed?.type) === "bye") return "Miễn đấu";
  const label = str(seed?.label);
  if (!label) return "";
  if (/^bye$/i.test(label)) return "Miễn đấu";
  const from = /^([WL])-(.+)$/i.exec(label);
  if (from) return `Đội ${from[1].toUpperCase() === "W" ? "thắng" : "thua"} trận ${from[2]}`;
  const rank = /^V\d+-B([^-]+)-#(\d+)$/i.exec(label);
  if (rank) return `Hạng ${rank[2]} bảng ${rank[1]}`;
  return label;
};

export const teamName = (m, side) => {
  const reg = side === "A" ? m?.pairA : m?.pairB;
  const seed = side === "A" ? m?.seedA : m?.seedB;
  return getTournamentPairName(reg, eventTypeOf(m), getTournamentNameDisplayMode(m?.tournament), {
    fallback: seedText(seed) || "Chưa xác định đội",
  });
};
export const teamKnown = (m, side) => Boolean(side === "A" ? m?.pairA : m?.pairB);

const typeOf = (m) => str(m?.bracket?.type || m?.format).toLowerCase();

const computedCode = (m) => {
  const round = toInt(m?.round);
  const order = toInt(m?.order) ?? toInt(m?.displayOrder) ?? 0;
  if (typeOf(m) !== "group") return `R${round ?? "?"}#${order}`;
  const stage =
    toInt(m?.bracket?.order) ?? toInt(m?.bracketOrder) ?? toInt(m?.stageOrder) ?? round ?? 1;
  const group =
    toInt(m?.groupIndex) ?? (str(m?.pool?.name || m?.groupName).replace(/^bảng\s*/i, "") || "?");
  const inGroup =
    toInt(m?.orderInGroup) ??
    toInt(m?.groupOrder) ??
    toInt(m?.poolOrder) ??
    toInt(m?.displayOrderInGroup) ??
    order;
  return `V${stage}-B${group}#${inGroup + 1}`;
};

// Ưu tiên mã máy chủ đã chuẩn hoá theo bảng
export const matchCode = (m) =>
  [m?.codeResolved, m?.displayCode, m?.code, m?.meta?.code, m?._code].map(str).find(Boolean) ||
  computedCode(m);

export const bracketText = (m) => {
  const name = str(m?.bracket?.name);
  const type = str(m?.bracket?.type);
  const typeLabel = type ? statusOf(BRACKET_TYPE, type).label : "";
  if (!name) return typeLabel;
  return typeLabel && typeLabel.toLowerCase() !== name.toLowerCase()
    ? `${name} (${typeLabel})`
    : name;
};

export const poolText = (m) => {
  if (typeOf(m) !== "group" && str(m?.format).toLowerCase() !== "group") return "";
  const group = str(m?.pool?.name) || str(m?.groupIndex);
  const pool = group ? `Bảng ${group.replace(/^bảng\s*/i, "")}` : "";
  const turn = toInt(m?.rrRound);
  return [pool, turn === null ? "" : `lượt ${turn}`].filter(Boolean).join(", ");
};

export const roundText = (m, round = m?.round) => {
  const order = toInt(m?.order);
  return [round ? `Vòng ${round}` : "", order === null ? "" : `trận ${order + 1}`]
    .filter(Boolean)
    .join(", ");
};

export const refereeNames = (m) =>
  []
    .concat(m?.referee || [])
    .map((r) => (typeof r === "object" ? str(r?.nickname || r?.name || r?.email) : ""))
    .filter(Boolean);

export const errorText = (e, fallback) => e?.data?.message || e?.error || fallback;
