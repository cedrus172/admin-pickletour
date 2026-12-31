// Phần dùng chung của các trang phát trực tiếp: câu trả lời "đang ổn hay hỏng" ở đầu trang, ô bí mật
// che sẵn, nút chép, và cách nói tiếng Việt cho các mã lỗi máy chủ trả về.
/* eslint-disable react/prop-types */
import { useState } from "react";
import Icon from "@mui/material/Icon";
import { toast } from "react-toastify";
import { Alert, Button, Skeleton } from "dreamspos/ui";
import "./liveShared.css";

const T = (label, tone = "default", fix = "") => ({ label, tone, fix });

// Lỗi Facebook hay kèm nguyên địa chỉ gọi, trong đó có mã kết nối: luôn che trước khi hiện
export const hideSecrets = (text) =>
  String(text || "")
    .replace(/(access_token|client_secret|refresh_token|fb_exchange_token|input_token)=[^\s&)"']+/gi, "$1=(đã che)")
    .replace(/\bEAA[A-Za-z0-9]{12,}/g, "(mã đã che)")
    .replace(/(rtsps?:\/\/[^:/\s]+:)[^@\s]+@/gi, "$1(đã che)@");
// Lỗi do trình duyệt hoặc thư viện tự đặt, toàn tiếng Anh
const NET_ERROR = {
  FETCH_ERROR: "Không nối được máy chủ, kiểm tra mạng rồi thử lại.",
  PARSING_ERROR: "Máy chủ đang gặp lỗi, thử lại sau ít phút.",
  TIMEOUT_ERROR: "Máy chủ trả lời quá lâu, thử lại sau ít phút.",
};
export const errText = (e, fallback = "") =>
  hideSecrets(
    e?.data?.message ||
      NET_ERROR[e?.status] ||
      (typeof e?.error === "string" ? e.error : "") ||
      e?.message ||
      fallback
  );

/* ── Kết nối của một trang Facebook ── */
export const FB_LINK_STATUS = {
  OK: T("Kết nối tốt", "good"),
  UNKNOWN: T("Chưa kiểm tra", "default", "Bấm Kiểm tra để biết kết nối còn dùng được không."),
  USER_EXPIRED: T(
    "Tài khoản hết hạn",
    "warn",
    "Vào Tài khoản Facebook gốc, thêm lại mã của tài khoản quản lý trang này."
  ),
  EXPIRED: T("Kết nối hết hạn", "bad", "Vào Tài khoản Facebook gốc, thêm lại mã của tài khoản này."),
  INVALID: T("Mã kết nối hỏng", "bad", "Vào Tài khoản Facebook gốc, xoá mã cũ và thêm mã mới."),
  CHECKPOINT: T(
    "Facebook đang khoá xác minh",
    "bad",
    "Đăng nhập facebook.com bằng tài khoản quản lý trang, làm theo bước xác minh rồi kiểm tra lại."
  ),
  MISSING_SCOPES: T("Thiếu quyền", "bad", "Lấy lại mã kết nối và chọn đủ quyền đăng bài, phát trực tiếp."),
  NEEDS_REAUTH: T(
    "Cần đăng nhập lại",
    "bad",
    "Vào Tài khoản Facebook gốc, thêm lại mã của tài khoản quản lý trang này."
  ),
  MISSING_PAGE_TOKEN: T("Chưa có mã kết nối", "bad", "Thêm tài khoản quản lý trang này ở Tài khoản Facebook gốc."),
  ISSUE: T("Có vấn đề", "warn", "Bấm Kiểm tra để xem lý do."),
  DISABLED: T("Đang tắt"),
};
// Mã lạ máy chủ mới thêm: vẫn đọc được, mã gốc xem trong hộp chi tiết
export const fbLink = (code) => FB_LINK_STATUS[code] || (code ? FB_LINK_STATUS.ISSUE : FB_LINK_STATUS.UNKNOWN);

const PHRASES = [
  // Địa chỉ gọi Facebook không giúp gì cho người đọc
  [/\s*\(Facebook:[^]*https?:[^]*$/, ""],
  [/\s*\(?https?:\/\/graph\.facebook\.com\S*( che\)\S*)?/g, ""],
  [/^debug_error$/g, "Không hỏi được Facebook ở lần kiểm tra gần nhất"],
  [/Token của (fan)?page/gi, "Mã kết nối của trang"],
  [/ — hãy /g, ". Hãy "],
  [/ — vào /g, ". Vào "],
  [/ → /g, ", mở "],
  [/Error validating access token:?\s*/gi, "Mã kết nối không còn hiệu lực. "],
  [/Session has expired[^.;]*\.?/gi, "Phiên đăng nhập Facebook đã hết hạn."],
  [/quotaExceeded[^.;]*\.?/gi, "YouTube đã hết lượt tải lên hôm nay, thử lại vào ngày mai."],
  [/Request failed( with status code)?/gi, "Gọi Facebook không thành công"],
  [/Invalid OAuth access token[^.;]*/gi, "Facebook không nhận mã kết nối này"],
  [/\bINVALID_OAUTH\b/g, "Facebook không nhận mã kết nối này"],
  [/USER_TOKEN_INVALID/g, "Mã của tài khoản không còn dùng được"],
  [/USER_TOKEN_EXPIRED/g, "Mã của tài khoản đã hết hạn"],
  [/PAGE_TOKEN_MISSING|NO_PAGE_TOKEN/g, "Trang chưa có mã kết nối"],
  [/PAGE_TOKEN_INVALID/g, "Mã kết nối của trang không còn dùng được"],
  [/MISSING_SCOPES:\s*/g, "Thiếu quyền: "],
  [/PAGE_READ_DENIED/g, "Facebook không cho đọc thông tin trang"],
  [/LIVE_NOT_ALLOWED/g, "Facebook không cho trang phát trực tiếp"],
  [/\bCHECKPOINT\b/g, "Facebook đang khoá xác minh tài khoản"],
  [/\bDENIED\b/g, "Bị từ chối"],
  [/,(?=pages_|publish_)/g, ", "],
  [/pages_read_engagement/g, "đọc tương tác của trang"],
  [/pages_manage_posts/g, "đăng bài lên trang"],
  [/pages_manage_metadata/g, "quản lý cài đặt trang"],
  [/pages_show_list/g, "xem danh sách trang"],
  [/publish_video/g, "đăng video"],
  [/Page token not found/gi, "Không tìm thấy trang này"],
  [/Page đang bị disable \(không dùng tự động\)/g, "Trang đang tắt, hệ thống không tự chọn"],
  [/\(live:[^)]*\)/g, ""],
  [/Page cần reauth|Cần reauth/gi, "Cần đăng nhập lại Facebook"],
  [/Chưa có page token/gi, "Chưa có mã kết nối"],
  [/^Page /g, "Trang "],
  [/\bpage\b/g, "trang"],
  [/ffmpeg/g, "Bộ phát hình"],
  [/thoát code (\S+)/g, "tự thoát (mã $1)"],
];
export const viFb = (text) =>
  PHRASES.reduce((s, [from, to]) => s.replace(from, to), hideSecrets(text)).trim();

/* ── Phiên phát thử ── */
export const LIVE_TEST_STATUS = {
  starting: T("Đang khởi động", "warn"),
  live: T("Đang phát", "good"),
  stopped: T("Đã dừng"),
  error: T("Lỗi", "bad"),
};

/* ── Câu trả lời đầu trang: ổn hay hỏng, hỏng gì, bấm gì ── */
const HEALTH_ICON = { good: "check_circle", warn: "error_outline", bad: "error", info: "info" };
export function Health({ tone = "info", title, text, action }) {
  return (
    <div className="lv-health" data-tone={tone} role="status">
      <Icon>{HEALTH_ICON[tone] || "info"}</Icon>
      <div>
        <strong>{title}</strong>
        {text ? <p>{text}</p> : null}
      </div>
      {action ? <div className="kit-row">{action}</div> : null}
    </div>
  );
}

export const copyText = async (value, done = "Đã chép") => {
  try {
    await navigator.clipboard.writeText(String(value ?? ""));
    toast.success(done);
  } catch {
    toast.error("Trình duyệt chặn việc chép. Hãy bôi đen rồi chép tay.");
  }
};

export function CopyButton({ value, label = "Chép" }) {
  return (
    <button
      type="button"
      className="kit-icon"
      aria-label={label}
      title={label}
      disabled={!value}
      onClick={() => copyText(value)}
    >
      <Icon>content_copy</Icon>
    </button>
  );
}

// Giá trị bí mật chỉ đọc: che sẵn, bấm mắt mới hiện, chép được khi đang che
export function SecretField({ label, value, secret = true }) {
  const [show, setShow] = useState(!secret);
  return (
    <div className="lv-secret">
      <span>{label}</span>
      <div>
        <input
          readOnly
          aria-label={label}
          type={show ? "text" : "password"}
          autoComplete="off"
          value={value || ""}
        />
        {secret ? (
          <button
            type="button"
            className="kit-icon"
            aria-label={show ? `Che ${label}` : `Hiện ${label}`}
            title={show ? "Che lại" : "Hiện ra"}
            onClick={() => setShow((s) => !s)}
          >
            <Icon>{show ? "visibility_off" : "visibility"}</Icon>
          </button>
        ) : null}
        <CopyButton value={value} label={`Chép ${label}`} />
      </div>
    </div>
  );
}

export function OutLink({ href, children }) {
  if (!href) return null;
  return (
    <a className="lv-link" href={href} target="_blank" rel="noopener noreferrer">
      {children}
      <Icon>open_in_new</Icon>
    </a>
  );
}

export function LoadError({ error, what, onRetry }) {
  return (
    <Alert
      severity="error"
      action={
        onRetry ? (
          <Button size="small" color="inherit" variant="outlined" onClick={() => onRetry()}>
            Tải lại
          </Button>
        ) : undefined
      }
    >
      Chưa tải được {what}. {errText(error)}
    </Alert>
  );
}

export function LoadingRows({ rows = 4 }) {
  return (
    <ul className="kit-list" aria-busy="true" aria-label="Đang tải">
      {Array.from({ length: rows }, (_, i) => (
        <li className="kit-item" key={i}>
          <Skeleton width="45%" height={20} />
          <Skeleton width="70%" height={16} />
        </li>
      ))}
    </ul>
  );
}
