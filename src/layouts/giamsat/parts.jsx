// Khối dùng chung cho các trang theo dõi: câu kết luận đầu trang, dấu cập nhật trực tiếp, khung chữ máy.
/* eslint-disable react/prop-types */
import Icon from "@mui/material/Icon";
import { fmtDate, fmtNumber } from "dreamspos/kit";
import "./giamsat.css";

const ICONS = {
  good: "check_circle",
  warn: "warning_amber",
  bad: "error_outline",
  info: "info_outlined",
  default: "help_outline",
};

// Câu trả lời đầu trang: đang tốt hay có vấn đề, vấn đề ở đâu, bấm gì.
// issues: [{ text, action, onClick }]
export function Verdict({ tone = "default", title, text, issues = [], end }) {
  return (
    <section className="gs-verdict" data-tone={tone} role="status">
      <span className="gs-verdict-icon">
        <Icon>{ICONS[tone] || ICONS.default}</Icon>
      </span>
      <div>
        <h5>{title}</h5>
        {text ? <p>{text}</p> : null}
        {issues.length ? (
          <ul>
            {issues.map((it) => (
              <li key={it.text} data-tone={it.tone}>
                <span>{it.text}</span>
                {it.onClick ? (
                  <button type="button" className="kit-link" onClick={it.onClick}>
                    {it.action}
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
        ) : null}
      </div>
      {end ? <div className="gs-verdict-end">{end}</div> : null}
    </section>
  );
}

export function LiveMark({ on, children }) {
  return (
    <span className="gs-live" data-on={on || undefined}>
      {children}
    </span>
  );
}

// Dấu tự cập nhật kèm nút tạm dừng
export function AutoRefresh({ on, onChange, seconds = 10 }) {
  return (
    <span className="kit-row">
      <LiveMark on={on}>
        {on ? `Tự cập nhật mỗi ${seconds} giây` : "Đang tạm dừng cập nhật"}
      </LiveMark>
      <button type="button" className="kit-link" onClick={() => onChange(!on)}>
        {on ? "Tạm dừng" : "Bật lại"}
      </button>
    </span>
  );
}

export function Bar({ value, tone }) {
  const width = Math.max(0, Math.min(100, Number(value) || 0));
  return (
    <div className="gs-bar" data-tone={tone} aria-hidden="true">
      <i style={{ width: `${width}%` }} />
    </div>
  );
}

const pad = (n) => String(n).padStart(2, "0");
// Giờ có cả giây, cần khi dò sự cố
export const fmtClock = (v, empty = "—") => {
  if (!v) return empty;
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return empty;
  return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())} ${fmtDate(d)}`;
};
export const has = (v) => v !== null && v !== undefined && v !== "" && Number.isFinite(Number(v));
export const fmtDec = (v, digits = 1) =>
  has(v) ? fmtNumber(Math.round(Number(v) * 10 ** digits) / 10 ** digits) : "—";
export const fmtMs = (v) => {
  if (!has(v)) return "—";
  const n = Number(v);
  return n >= 1000 ? `${fmtDec(n / 1000, 2)} giây` : `${fmtDec(n, n >= 100 ? 0 : 1)} ms`;
};
export const fmtMb = (v) => (has(v) ? `${fmtDec(v, Number(v) >= 100 ? 0 : 1)} MB` : "—");
// Mức theo ngưỡng: dưới ngưỡng là tốt
export const level = (v, warn, bad) => {
  if (!has(v)) return undefined;
  if (Number(v) >= bad) return "bad";
  return Number(v) >= warn ? "warn" : "good";
};
// Lỗi đọc dữ liệu hay mất mạng của trình duyệt (SyntaxError, TypeError…) không giúp gì cho người xem
export const errorText = (e, fallback) => {
  const text = e?.data?.message || e?.data?.error || (typeof e?.error === "string" ? e.error : "");
  return text && !/^\w*Error:/.test(text) ? text : fallback;
};

// Tên dễ hiểu của các nhóm yêu cầu máy chủ theo dõi riêng (requestMetrics.service.js)
export const HOT_PATHS = {
  courtRuntime: "Trạng thái sân trong app phát trực tiếp",
  matchRuntime: "Trạng thái trận trong app phát trực tiếp",
  overlayMatch: "Bảng điểm trên hình của trận",
  overlayNextCourt: "Trận kế tiếp trên sân",
  courtInfo: "Thông tin sân",
  liveMatches: "Danh sách trận đang phát",
  tournamentBrackets: "Các giai đoạn của giải",
  tournamentInfo: "Thông tin giải",
  tournamentMatchesBracket: "Trận theo sơ đồ giải",
  tournamentMatchesGeneric: "Danh sách trận của giải",
  recordingSegmentPresign: "Xin chỗ tải đoạn ghi hình",
  recordingSegmentPresignBatch: "Xin chỗ tải nhiều đoạn ghi hình",
  recordingSegmentComplete: "Báo đã tải xong đoạn ghi hình",
  recordingMultipartStart: "Bắt đầu tải đoạn lớn",
  recordingMultipartPartUrl: "Xin chỗ tải từng phần",
  recordingMultipartProgress: "Báo tiến độ tải từng phần",
  recordingMultipartComplete: "Ghép các phần đã tải",
  recordingFinalize: "Chốt bản ghi",
};
