// Vài mảnh nhỏ dùng chung cho nhóm trang nội dung, email, tài chính, sân.
/* eslint-disable react/prop-types */
import { useId, useState } from "react";
import Icon from "@mui/material/Icon";
import { Alert, Button, Pagination, Skeleton } from "dreamspos/ui";
import { Pick, fmtNumber } from "dreamspos/kit";
import "./ct.css";

export const errorText = (e, fallback = "") => e?.data?.message || e?.error || fallback;

/* ── Không tải được: nói rõ + nút tải lại ── */
export function LoadError({ what, error, onRetry }) {
  return (
    <div className="ct-pad">
      <Alert
        severity="error"
        action={
          <Button size="small" onClick={onRetry}>
            Tải lại
          </Button>
        }
      >
        Chưa tải được {what}. {errorText(error)}
      </Alert>
    </div>
  );
}

export function LoadRows({ rows = 5, height = 44 }) {
  return (
    <div className="ct-pad" aria-busy="true">
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton key={i} variant="rounded" height={height} style={{ marginBottom: 12 }} />
      ))}
    </div>
  );
}

export function Thumb({ src, icon = "image", w = 72, h = 48, fit = "cover", alt = "" }) {
  const [broken, setBroken] = useState("");
  return (
    <span className="ct-thumb" data-fit={fit} style={{ width: w, height: h }}>
      {src && broken !== src ? (
        <img src={src} alt={alt} loading="lazy" onError={() => setBroken(src)} />
      ) : (
        <Icon>{icon}</Icon>
      )}
    </span>
  );
}

/* ── Cuối danh sách: đang xem mấy trong mấy + chuyển trang (page đếm từ 1) ── */
export function Pager({ page, pageSize, shown, total, unit, onPage, onPageSize, sizes }) {
  const pages = Math.max(1, Math.ceil(total / Math.max(1, pageSize)));
  if (!shown) return null;
  const from = (page - 1) * pageSize + 1;
  return (
    <div className="kit-pager">
      <span>
        {fmtNumber(from)} đến {fmtNumber(from + shown - 1)} trong {fmtNumber(total)} {unit}
      </span>
      <div className="kit-row">
        {onPageSize ? (
          <Pick
            label="Mỗi trang"
            value={pageSize}
            onChange={onPageSize}
            options={sizes.map((n) => ({ value: n, label: String(n) }))}
          />
        ) : null}
        {pages > 1 ? (
          <Pagination color="primary" count={pages} page={page} onChange={(_, v) => onPage(v)} />
        ) : null}
      </div>
    </div>
  );
}

/* ── Ô chọn ngày cho thanh lọc ── */
export function DatePick({ label, value, onChange, min, max }) {
  const id = useId();
  return (
    <label className="ct-date" htmlFor={id}>
      <span>{label}</span>
      <input
        id={id}
        type="date"
        value={value}
        min={min}
        max={max}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  );
}

/* ── Chọn một phương án, mỗi phương án có câu giải thích. options: [{ value, label, hint }] ── */
export function Options({ label, value, onChange, options, disabled }) {
  const name = useId();
  return (
    <div className="ct-options" role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <label className="ct-option" key={String(o.value)} data-on={o.value === value || undefined}>
          <input
            type="radio"
            name={name}
            checked={o.value === value}
            disabled={disabled}
            onChange={() => onChange(o.value)}
          />
          <span>
            <strong>{o.label}</strong>
            {o.hint ? <small>{o.hint}</small> : null}
          </span>
        </label>
      ))}
    </div>
  );
}

/* ── Thanh lưu dính đáy: chỉ hiện khi có thay đổi chưa lưu ── */
export function SaveBar({ dirty, saving, blocked, onSave, onReset, label = "Lưu thay đổi" }) {
  if (!dirty && !saving) return null;
  return (
    <div className="ct-save">
      <span>{blocked || "Có thay đổi chưa lưu."}</span>
      <Button variant="outlined" color="inherit" onClick={onReset} disabled={saving}>
        Bỏ thay đổi
      </Button>
      <Button variant="contained" onClick={onSave} disabled={saving || Boolean(blocked)}>
        {saving ? "Đang lưu…" : label}
      </Button>
    </div>
  );
}

/* ── Ngày dạng YYYY-MM-DD theo giờ Việt Nam ── */
export const todayStr = () =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Ho_Chi_Minh",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
export const addDays = (s, n) =>
  new Date(new Date(`${s}T00:00:00Z`).getTime() + n * 86400000).toISOString().slice(0, 10);
