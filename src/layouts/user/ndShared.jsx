// Mảnh ghép dùng chung cho các trang người dùng, đơn từ, nhật ký.
/* eslint-disable react/prop-types */
import { useState } from "react";
import { Alert, Button, Pagination, Skeleton } from "dreamspos/ui";
import { fmtNumber } from "dreamspos/kit";
import "./nguoidung.css";

export const errorText = (e, fallback = "Máy chủ chưa trả lời, hãy thử lại.") =>
  e?.data?.message || e?.error || e?.message || fallback;

export const nameOf = (u) =>
  u?.name || u?.fullName || u?.nickname || u?.phone || u?.email || "Chưa có tên";

export function Face({ src, name, size }) {
  const [broken, setBroken] = useState("");
  if (src && broken !== src) {
    return (
      <img
        className="nd-face"
        data-size={size}
        src={src}
        alt=""
        loading="lazy"
        onError={() => setBroken(src)}
      />
    );
  }
  return (
    <span className="nd-face" data-size={size} aria-hidden="true">
      {String(name || "?").trim().charAt(0).toUpperCase() || "?"}
    </span>
  );
}

// Ảnh đại diện, tên, dòng phụ. Có onClick thì tên thành nút mở chi tiết.
export function Person({ user, name, sub, onClick, size, children }) {
  const label = name || nameOf(user);
  return (
    <div className="nd-person">
      <Face src={user?.avatar} name={label} size={size} />
      <div>
        {onClick ? (
          <button type="button" className="nd-name" onClick={onClick}>
            {label}
          </button>
        ) : (
          <div className="nd-name">{label}</div>
        )}
        {sub ? <div className="nd-sub">{sub}</div> : null}
        {children}
      </div>
    </div>
  );
}

export function LoadError({ what, error, onRetry }) {
  return (
    <div className="kit-card-body">
      <Alert
        severity="error"
        action={
          onRetry ? (
            <Button size="small" onClick={onRetry}>
              Tải lại
            </Button>
          ) : null
        }
      >
        Chưa tải được {what}. {errorText(error)}
      </Alert>
    </div>
  );
}

export function RowsLoading({ rows = 5 }) {
  return (
    <ul className="kit-list" aria-busy="true" aria-label="Đang tải">
      {Array.from({ length: rows }, (_, i) => (
        <li className="kit-item" key={i}>
          <div className="nd-person">
            <Skeleton variant="circular" width={40} height={40} />
            <div style={{ flex: 1 }}>
              <Skeleton width="40%" height={18} />
              <Skeleton width="65%" height={16} />
            </div>
          </div>
        </li>
      ))}
    </ul>
  );
}

// page bắt đầu từ 1
export function Pager({ page, pageSize, shown, total, unit, onChange }) {
  const pages = Math.max(1, Math.ceil((Number(total) || 0) / Math.max(1, pageSize || 1)));
  const from = (page - 1) * pageSize;
  return (
    <div className="kit-pager">
      <span>
        {shown
          ? `${fmtNumber(from + 1)} đến ${fmtNumber(from + shown)} trong ${fmtNumber(total)} ${unit}`
          : `${fmtNumber(total)} ${unit}`}
      </span>
      {pages > 1 ? (
        <Pagination color="primary" count={pages} page={page} onChange={(_, v) => onChange(v)} />
      ) : null}
    </div>
  );
}

export const CHANNEL_LABEL = {
  web: "Trang web",
  mobile: "Ứng dụng",
  admin: "Trang quản trị",
  unknown: "Chưa rõ nơi",
};

// Đọc chuỗi trình duyệt gửi lên thành câu ngắn: "Chrome trên Windows"
export const deviceOf = (ua) => {
  const s = String(ua || "");
  if (!s) return "Không rõ thiết bị";
  const pick = (pairs) => (pairs.find(([re]) => re.test(s)) || [])[1];
  const os = pick([
    [/iphone/i, "iPhone"],
    [/ipad/i, "iPad"],
    [/android/i, "Android"],
    [/windows/i, "Windows"],
    [/mac os x|macintosh/i, "máy Mac"],
    [/cros/i, "ChromeOS"],
    [/linux/i, "Linux"],
  ]);
  const app = pick([
    [/pickletour|expo|okhttp|cfnetwork|darwin/i, "Ứng dụng"],
    [/zalo/i, "Zalo"],
    [/fban|fbav|fb_iab/i, "Facebook"],
    [/edg/i, "Edge"],
    [/opr|opera/i, "Opera"],
    [/firefox|fxios/i, "Firefox"],
    [/chrome|crios/i, "Chrome"],
    [/safari/i, "Safari"],
  ]);
  if (app && os) return `${app} trên ${os}`;
  return app || os || "Thiết bị khác";
};
