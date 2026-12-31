// Đổi nhật ký thay đổi của một đăng ký (tên trường, mã tiếng Anh) sang câu người vận hành đọc được.
import { COMMON_STATUS, fmtDateTime, fmtRating } from "dreamspos/kit";

export const REGISTRATION_STATUS = {
  approved: { label: "Chính thức", tone: "good" },
  waitlisted: { label: "Chờ chỗ trống", tone: "warn" },
  rejected: { label: "Bị từ chối", tone: "bad" },
  withdrawn: { label: "Đã rút", tone: "default" },
};
export const PAYMENT_STATUS = {
  Paid: { label: "Đã thanh toán", tone: "good" },
  Unpaid: { label: "Chưa thanh toán", tone: "warn" },
};
export const ACTIONS = {
  CREATE: { label: "Tạo đăng ký", tone: "good" },
  UPDATE: { label: "Sửa đăng ký", tone: "info" },
  DELETE: { label: "Xoá đăng ký", tone: "bad" },
  OTHER: { label: "Thao tác khác", tone: "default" },
};
const ACTOR_KIND = { admin: "Quản trị viên", user: "Người dùng", system: "Hệ thống" };

const PLAYER_FIELD = {
  fullName: "họ tên",
  nickName: "biệt danh",
  phone: "số điện thoại",
  score: "điểm trình",
};
const FIELD = {
  code: "Mã đăng ký",
  message: "Ghi chú",
  status: "Trạng thái",
  "payment.status": "Thanh toán",
  "payment.paidAt": "Thanh toán lúc",
  approvedAt: "Duyệt lúc",
  teamFactionName: "Phe",
  lookingForPartner: "Đang tìm đồng đội",
};

export const fieldLabel = (field) => {
  const [head, tail] = String(field || "").split(".");
  if ((head === "player1" || head === "player2") && PLAYER_FIELD[tail]) {
    return `Vận động viên ${head.slice(-1)}, ${PLAYER_FIELD[tail]}`;
  }
  return FIELD[field] || "";
};

const asText = (value) => {
  if (value === null || value === undefined || value === "") return "trống";
  if (typeof value === "boolean") return value ? "có" : "không";
  if (typeof value === "string" || typeof value === "number") return String(value);
  if (Array.isArray(value)) return value.length ? value.map(asText).join(", ") : "trống";
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
};

export const fieldValue = (field, value) => {
  const f = String(field || "");
  if (value !== null && value !== undefined && value !== "") {
    if (f === "status") return (REGISTRATION_STATUS[value] || COMMON_STATUS[value])?.label || asText(value);
    if (f === "payment.status") return PAYMENT_STATUS[value]?.label || asText(value);
    if (/At$/.test(f)) return fmtDateTime(value, asText(value));
    if (/\.score$/.test(f)) return fmtRating(value, asText(value));
  }
  return asText(value);
};

export const actorName = (item) => {
  const actor = item?.actor?.id;
  return (
    actor?.nickname || actor?.name || actor?.phone || ACTOR_KIND[item?.actor?.kind] || "Hệ thống"
  );
};

// Ghi chú máy chủ viết dạng "adminUpdateRegistration": không có nghĩa với người vận hành
export const readableNote = (note) => (/^[A-Za-z][A-Za-z0-9_]*$/.test(note || "") ? "" : note || "");
