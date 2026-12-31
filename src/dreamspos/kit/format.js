// Cách viết ngày, giờ, số và tiền dùng chung cho mọi trang quản trị.
const asDate = (v) => {
  if (v === null || v === undefined || v === "") return null;
  const d = v instanceof Date ? v : new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
};
const pad = (n) => String(n).padStart(2, "0");

export const fmtDate = (v, empty = "—") => {
  const d = asDate(v);
  return d ? `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}` : empty;
};
export const fmtTime = (v, empty = "—") => {
  const d = asDate(v);
  return d ? `${pad(d.getHours())}:${pad(d.getMinutes())}` : empty;
};
export const fmtDateTime = (v, empty = "—") => {
  const d = asDate(v);
  return d ? `${fmtTime(d)} ${fmtDate(d)}` : empty;
};
export const fmtDateRange = (a, b, empty = "—") => {
  const from = fmtDate(a, "");
  const to = fmtDate(b, "");
  if (!from && !to) return empty;
  if (!to || from === to) return from || to;
  if (!from) return to;
  return from.slice(-4) === to.slice(-4) ? `${from.slice(0, 5)} đến ${to}` : `${from} đến ${to}`;
};

export const fmtNumber = (v, empty = "0") => {
  const n = Number(v);
  return v === null || v === undefined || v === "" || !Number.isFinite(n)
    ? empty
    : n.toLocaleString("vi-VN");
};
export const fmtMoney = (v, empty = "0đ") => {
  const n = Number(v);
  return v === null || v === undefined || v === "" || !Number.isFinite(n)
    ? empty
    : `${Math.round(n).toLocaleString("vi-VN")}đ`;
};
// Điểm trình lưu dạng số thực (2.8200000000000003) → tối đa 3 chữ số thập phân
export const fmtRating = (v, empty = "—") => {
  const n = Number(v);
  return v === null || v === undefined || v === "" || !Number.isFinite(n)
    ? empty
    : String(Math.round(n * 1000) / 1000);
};
export const fmtBytes = (v, empty = "—") => {
  let n = Number(v);
  if (v === null || v === undefined || !Number.isFinite(n)) return empty;
  const units = ["B", "KB", "MB", "GB", "TB"];
  let i = 0;
  while (n >= 1024 && i < units.length - 1) {
    n /= 1024;
    i += 1;
  }
  return `${(i === 0 || n >= 100 ? Math.round(n) : Math.round(n * 10) / 10).toLocaleString("vi-VN")} ${units[i]}`;
};
export const fmtDuration = (seconds, empty = "—") => {
  const s = Math.round(Number(seconds));
  if (seconds === null || seconds === undefined || !Number.isFinite(s)) return empty;
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (h) return m ? `${h} giờ ${m} phút` : `${h} giờ`;
  if (m) return s % 60 ? `${m} phút ${s % 60} giây` : `${m} phút`;
  return `${s} giây`;
};
// "5 phút trước", "sau 3 ngày"
export const fmtRelative = (v, empty = "—") => {
  const d = asDate(v);
  if (!d) return empty;
  const diff = Date.now() - d.getTime();
  const abs = Math.abs(diff);
  const say = (n, unit) => (diff >= 0 ? `${n} ${unit} trước` : `sau ${n} ${unit}`);
  if (abs < 45e3) return "vừa xong";
  if (abs < 36e5) return say(Math.max(1, Math.round(abs / 6e4)), "phút");
  if (abs < 864e5) return say(Math.round(abs / 36e5), "giờ");
  if (abs < 30 * 864e5) return say(Math.round(abs / 864e5), "ngày");
  return fmtDate(d);
};
