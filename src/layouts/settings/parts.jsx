// Khối nhỏ dùng chung cho các trang thuộc nhóm Hệ thống & Cấu hình
/* eslint-disable react/prop-types */
import { Button, Skeleton } from "dreamspos/ui";
import { Empty } from "dreamspos/kit";
import "./hethong.css";

export const errText = (e, fallback = "Máy chủ không trả lời. Thử lại sau ít phút.") =>
  e?.data?.message || e?.data?.error || e?.error || e?.message || fallback;

export function LoadError({ title, error, onRetry, busy }) {
  return (
    <Empty
      icon="cloud_off"
      title={title}
      text={errText(error)}
      action={
        onRetry ? (
          <Button variant="outlined" color="inherit" onClick={onRetry} disabled={busy}>
            {busy ? "Đang tải…" : "Tải lại"}
          </Button>
        ) : null
      }
    />
  );
}

export function Loading({ rows = 4, height = 44 }) {
  return (
    <div className="ht-loading" role="status" aria-label="Đang tải">
      {Array.from({ length: rows }, (_, i) => (
        // eslint-disable-next-line react/no-array-index-key
        <Skeleton key={i} variant="rounded" height={height} />
      ))}
    </div>
  );
}

/* Tên cột đứng trước giá trị, chỉ hiện trên điện thoại khi bảng xếp dọc và mất hàng tiêu đề */
export const Lb = ({ children }) => <span className="ht-lb">{children}: </span>;

/* Hàng có thanh so sánh. items: [{ label, value, note }] */
export function Bars({ items, empty = "Chưa có số liệu." }) {
  const max = Math.max(1, ...items.map((x) => Number(x.value) || 0));
  if (!items.length) return <p className="kit-sub">{empty}</p>;
  return (
    <ul className="ht-bars">
      {items.map((x) => (
        <li key={x.label}>
          <span>{x.label}</span>
          <b className="kit-num">{x.text ?? Number(x.value || 0).toLocaleString("vi-VN")}</b>
          <i style={{ width: `${Math.max(2, ((Number(x.value) || 0) / max) * 100)}%` }} />
          {x.note ? <small>{x.note}</small> : null}
        </li>
      ))}
    </ul>
  );
}
