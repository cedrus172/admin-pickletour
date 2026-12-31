// Các hàm thuần dùng chung cho trang Giai đoạn: quy mô, tên giai đoạn, mã trận, luật, nguồn đội.
import { BRACKET_TYPE, fmtDate, fmtTime, statusOf } from "dreamspos/kit";
import { getTournamentPairName } from "utils/tournamentName";

export const idOf = (x) => String(x?._id ?? x);

/* ── Lỗi máy chủ: câu tiếng Anh hay gặp ở trang này đổi sang tiếng Việt ── */
const SERVER_TEXT = [
  [/referee không hợp lệ/i, "Máy chủ từ chối ô trọng tài khi tạo trận nên trận chưa được tạo. Cần sửa ở máy chủ."],
  [/đang có \d+ trận live\/finished/i, "Đã có trận đang đấu hoặc đã xong nên không dựng lại được. Chưa có gì bị xoá."],
  [/No KO target brackets/i, "Giai đoạn nhận đội phải là loại trực tiếp."],
  [/No source brackets/i, "Không có giai đoạn nào mang số thứ tự nguồn đã nhập."],
  [
    /koRound.*required/i,
    'Nguồn là playoff hoặc loại trực tiếp: chọn cách lấy "Đội thắng một vòng" và nhập số vòng.',
  ],
  [/Source stage must contain/i, "Giai đoạn nguồn phải là playoff hoặc loại trực tiếp."],
  [/not enough entrants/i, "Chưa đủ đội để tạo trận. Giai đoạn nguồn có thể chưa đấu xong."],
  [/entrants must be even/i, "Số đội phải là số chẵn. Đổi số đội lấy mỗi bảng hoặc giới hạn tổng."],
  [/requires an even number of entrants/i, "Số đội phải là số chẵn mới ghép cặp được."],
  [/Cannot update round 1 match/i, "Vòng 1 đã có trận đang đấu hoặc đã xong nên không ghi đè được."],
  [/Unsupported pairing/i, "Cách ghép cặp này chưa dùng được cho phiên bốc thăm. Chọn cách khác."],
  [/Failed to fetch|FETCH_ERROR/i, "Mất kết nối tới máy chủ. Kiểm tra mạng rồi thử lại."],
];
export const errorText = (e, fallback) => {
  const raw = e?.data?.message || e?.data?.error || e?.error || "";
  const hit = SERVER_TEXT.find(([re]) => re.test(String(raw)));
  return hit ? hit[1] : raw || fallback;
};

/* ── Quy mô nhánh đấu ── */
export const floorPow2 = (n) => (n <= 1 ? 1 : 1 << Math.floor(Math.log2(n)));
export const ceilPow2 = (n) => (n <= 1 ? 1 : 1 << Math.ceil(Math.log2(n)));
export const pow2OptionsUpTo = (n) => {
  const list = [];
  for (let x = 2; x <= Math.max(2, n); x *= 2) list.push(x);
  return list;
};
export const toRounds = (size) => Math.max(1, Math.round(Math.log2(Math.max(2, size))));
export const fromRounds = (n) => 1 << Math.max(1, Number(n) || 1);
export const sizeLabel = (n) => `${n} đội, ${toRounds(n)} vòng (vòng đầu ${n / 2} trận)`;

export const isPaidReg = (r) => {
  const s = String(r?.payment?.status || r?.status || "").toLowerCase();
  return (
    r?.paid === true || r?.payment?.isPaid === true || ["paid", "completed", "success"].includes(s)
  );
};
export const roundElimSize = (br) =>
  Number(
    br?.config?.roundElim?.drawSize || br?.config?.blueprint?.drawSize || br?.meta?.drawSize || 0
  );
export const stageSize = (br) =>
  Number(br?.meta?.drawSize) || (br?.type === "roundElim" ? roundElimSize(br) : 0);

export const typeName = (type) => statusOf(BRACKET_TYPE, type).label;

/* ── Người dùng ── */
export const isSuperAdminUser = (user) => {
  const roles = [...(Array.isArray(user?.roles) ? user.roles : []), user?.role]
    .filter(Boolean)
    .map((r) => String(r).trim().toLowerCase());
  return Boolean(
    user?.isSuperUser ||
      user?.isSuperAdmin ||
      roles.includes("superadmin") ||
      roles.includes("superuser")
  );
};
export const refName = (u) => u?.nickName || u?.name || u?.email || "Trọng tài";
export const isSingleType = (t) =>
  ["single", "singles"].includes(String(t || "").toLowerCase());
export const regName = (reg, evType, displayMode) =>
  getTournamentPairName(reg, evType, displayMode, { fallback: "Chưa rõ tên" });

/* ── Mã trận dạng V1-B2-T3 (vòng, bảng, trận) ── */
const dash = (...parts) => parts.filter(Boolean).join("-");
export const matchCode = (mt, brType) => {
  if (!mt) return "";
  if (mt.code) return String(mt.code).replace(/\s+/g, "-");
  const v = mt.vLabel || `V${Number(mt.round || 1)}`;
  const t = mt.tLabel || `T${Number(mt.order ?? 0) + 1}`;
  if (brType !== "group") return dash(v, t);
  const group = mt.group?.name || mt.groupName;
  return dash(v, mt.bLabel || (group ? `B${String(group).toUpperCase()}` : ""), t);
};
export const seedRefCode = (seed) => {
  const raw = String(seed?.label || "")
    .trim()
    .replace(/^[WL]-/i, "")
    .replace(/^(winner|loser) of\s+/i, "")
    .replace(/\s+/g, "-");
  if (raw) return raw;
  const round = Number(seed?.ref?.round);
  const order = Number(seed?.ref?.order);
  return Number.isFinite(round) && Number.isFinite(order) ? `V${round}-T${order + 1}` : "?";
};

export const isThirdPlace = (mt) => {
  if (mt?.isThirdPlace === true || mt?.meta?.thirdPlace === true) return true;
  const label = String(mt?.meta?.stageLabel || mt?.roundName || "").toLowerCase();
  return label.includes("hạng 3") || label.includes("3/4");
};
export const thirdPlaceLabel = (mt) => String(mt?.meta?.stageLabel || "Tranh hạng 3/4").trim();

/* ── Bảng đấu ── */
export const NO_GROUP = "__UNGROUPED__";
export const groupKeyOf = (m) => {
  const g = m.group ?? m.groupName ?? m.pool ?? m.table ?? m.groupLabel ?? null;
  if (typeof g === "string" && g.trim()) return g.trim();
  if (g && typeof g === "object") return g.name || g.code || g.label || g._id || NO_GROUP;
  if (typeof m.groupIndex === "number") return String.fromCharCode(65 + m.groupIndex);
  return NO_GROUP;
};
export const groupTitle = (key) => {
  if (!key || key === NO_GROUP) return "Chưa phân bảng";
  return `Bảng ${/^[A-Za-z]$/.test(key) ? key.toUpperCase() : key}`;
};

/* ── Tên vòng ── */
export const roundTitle = (br, round) => {
  const total = Number(br?.meta?.maxRounds) || Number(br?.drawRounds) || 0;
  if (br?.type === "knockout" && total >= round) {
    const teams = 1 << (total - round + 1);
    if (teams === 2) return "Chung kết";
    if (teams === 4) return "Bán kết";
    if (teams === 8) return "Tứ kết";
    return `Vòng ${teams} đội`;
  }
  return `Vòng ${round}`;
};

/* ── Luật đấu viết thành câu ── */
export const gamesLabel = (bestOf) => {
  const n = Number(bestOf) || 1;
  return n === 1 ? "1 ván" : `Thắng ${(n + 1) / 2} trong ${n} ván`;
};
export const ruleText = (rules) => {
  if (!rules) return "";
  const parts = [gamesLabel(rules.bestOf), `đến ${rules.pointsToWin ?? 11} điểm`];
  if (rules.winByTwo) parts.push("cách 2");
  const cap = rules.cap || {};
  if (cap.mode === "hard") {
    parts.push(cap.points ? `chạm ${cap.points} là thắng` : "có điểm chạm là thắng");
  } else if (cap.mode === "soft") {
    parts.push(cap.points ? `từ ${cap.points} điểm chỉ cần hơn 1` : "có điểm chạm mềm");
  }
  return parts.join(", ");
};

/* ── Sân, giờ ── */
export const courtOf = (mt) =>
  String(mt?.courtStationLabel || mt?.courtLabel || mt?.court?.name || "").trim() ||
  (mt?.court || mt?.courtStation ? "Đã gán sân" : "");
export const timeOf = (mt) =>
  mt?.scheduledAt ? `${fmtTime(mt.scheduledAt)}, ${fmtDate(mt.scheduledAt).slice(0, 5)}` : "";

export const refereeIds = (field) =>
  (Array.isArray(field) ? field : [field]).filter(Boolean).map(idOf);

export const sanitizeVideo = (s) => String(s || "").trim();

// Tìm không phân biệt hoa thường và dấu
export const fold = (s) =>
  String(s || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d");

/* ── Danh sách chọn dùng ở nhiều hộp thoại. Giá trị gửi đi giữ nguyên ── */
export const SEED_METHODS = [
  ["rating", "Theo điểm trình"],
  ["tiered", "Theo nhóm hạt giống, rồi điểm trình"],
  ["random", "Ngẫu nhiên"],
  ["keep", "Giữ thứ tự từ giai đoạn trước"],
];
export const PAIRINGS = [
  ["standard", "Đầu gặp cuối (1 gặp N, 2 gặp N-1)"],
  ["snake", "Rắn (vòng đầu giống đầu gặp cuối)"],
  ["adjacent", "Liền kề (1 gặp 2, 3 gặp 4)"],
  ["cross", "Nửa trên gặp nửa dưới (1 gặp N/2+1)"],
  ["by_order", "Giữ thứ tự danh sách"],
  ["random", "Bốc ngẫu nhiên"],
];
// Phiên bốc thăm trên máy chủ chỉ nhận hai cách ghép này
export const DRAW_PAIRINGS = ["standard", "snake"];
export const DEFAULT_RULES = { bestOf: 3, pointsToWin: 11, winByTwo: true };
