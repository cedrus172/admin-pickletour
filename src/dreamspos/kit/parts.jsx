// Các khối dựng trang dùng chung: thẻ số liệu, thanh lọc, bộ chọn dạng nút, khung trống, nhãn trạng
// thái, menu thao tác, phần thông tin kỹ thuật gập lại.
/* eslint-disable react/prop-types */
import { useId, useState } from "react";
import Icon from "@mui/material/Icon";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import { Link } from "react-router-dom";
import { cx } from "dreamspos/ui/core";
import { statusOf } from "./labels";

/* ── Thẻ có tiêu đề ── */
export function Section({ title, desc, actions, children, className, flush }) {
  return (
    <section className={cx("kit-card", className)}>
      {title || actions ? (
        <header className="kit-card-head">
          <div>
            {title ? <h5>{title}</h5> : null}
            {desc ? <p>{desc}</p> : null}
          </div>
          {actions ? <div className="kit-row">{actions}</div> : null}
        </header>
      ) : null}
      <div className={flush ? "kit-card-flush" : "kit-card-body"}>{children}</div>
    </section>
  );
}

/* ── Hàng số liệu. items: [{ label, value, note, tone, onClick, active }] ── */
export function Stats({ items, className }) {
  return (
    <div className={cx("kit-stats", className)}>
      {items.filter(Boolean).map((s) => {
        const body = (
          <>
            <span className="kit-stat-label">{s.label}</span>
            <strong className="kit-stat-value">{s.value ?? "—"}</strong>
            {s.note ? <small className="kit-stat-note">{s.note}</small> : null}
          </>
        );
        const common = {
          className: "kit-stat",
          "data-tone": s.tone || undefined,
          "data-on": s.active || undefined,
        };
        return s.onClick ? (
          <button
            type="button"
            key={s.label}
            aria-pressed={Boolean(s.active)}
            onClick={s.onClick}
            className={common.className}
            data-tone={common["data-tone"]}
            data-on={common["data-on"]}
          >
            {body}
          </button>
        ) : (
          <div
            key={s.label}
            className={common.className}
            data-tone={common["data-tone"]}
            data-on={common["data-on"]}
          >
            {body}
          </div>
        );
      })}
    </div>
  );
}

/* ── Ô tìm kiếm ── */
export function SearchBox({ value, onChange, placeholder = "Tìm…", onEnter, label }) {
  return (
    <div className="kit-search">
      <Icon>search</Icon>
      <input
        type="search"
        value={value}
        placeholder={placeholder}
        aria-label={label || placeholder}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && onEnter) onEnter();
        }}
      />
      {value ? (
        <button type="button" aria-label="Xoá chữ đang tìm" onClick={() => onChange("")}>
          <Icon>close</Icon>
        </button>
      ) : null}
    </div>
  );
}

/* ── Danh sách chọn gọn cho thanh lọc. options: [{ value, label }] ── */
export function Pick({ label, value, onChange, options, disabled }) {
  const id = useId();
  return (
    <label className="kit-pick" htmlFor={id} data-on={value !== options[0]?.value || undefined}>
      <span>{label}</span>
      <select
        id={id}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(options.find((o) => String(o.value) === e.target.value).value)}
      >
        {options.map((o) => (
          <option key={String(o.value)} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}

/* ── Chọn một trong vài mục, hiện hết ra. options: [{ value, label, count }] ── */
export function Segments({ label, value, onChange, options }) {
  return (
    <div className="kit-seg" role="group" aria-label={label}>
      {options.map((o) => (
        <button
          type="button"
          key={String(o.value)}
          aria-pressed={o.value === value}
          onClick={() => onChange(o.value)}
        >
          {o.label}
          {o.count !== undefined ? <b>{o.count}</b> : null}
        </button>
      ))}
    </div>
  );
}

/* ── Thanh lọc: các ô lọc bên trái, phần phụ bên phải, nút xoá lọc khi đang lọc ── */
export function FilterBar({ children, end, onClear }) {
  return (
    <div className="kit-filter">
      <div className="kit-row">
        {children}
        {onClear ? (
          <button type="button" className="kit-link" onClick={onClear}>
            Xoá lọc
          </button>
        ) : null}
      </div>
      {end ? <div className="kit-row">{end}</div> : null}
    </div>
  );
}

/* ── Nhãn trạng thái ── */
export function Tag({ tone = "default", children, title }) {
  return (
    <span className="kit-tag" data-tone={tone} title={title}>
      {children}
    </span>
  );
}
export function StatusTag({ map = {}, value }) {
  const s = statusOf(map, value);
  return <Tag tone={s.tone}>{s.label}</Tag>;
}

/* ── Khi không có gì để hiện: nói rõ vì sao và làm gì tiếp ── */
export function Empty({ icon = "inbox", title, text, action }) {
  return (
    <div className="kit-empty">
      <Icon>{icon}</Icon>
      <strong>{title}</strong>
      {text ? <p>{text}</p> : null}
      {action}
    </div>
  );
}

/* ── Chi tiết dành cho kỹ thuật (mã, JSON, địa chỉ máy) gập lại cho gọn ── */
export function Fold({ title = "Thông tin kỹ thuật", children, open = false }) {
  return (
    <details className="kit-fold" open={open}>
      <summary>
        <Icon>chevron_right</Icon>
        {title}
      </summary>
      <div>{children}</div>
    </details>
  );
}

/* ── Danh sách tên và giá trị. rows: [[tên, giá trị]] ── */
export function Facts({ rows }) {
  return (
    <dl className="kit-facts">
      {rows.filter(Boolean).map(([k, v]) => (
        <div key={k}>
          <dt>{k}</dt>
          <dd>{v ?? "—"}</dd>
        </div>
      ))}
    </dl>
  );
}

/* ── Hàng có công tắc: tên việc, giải thích, công tắc ở cuối ── */
export function SwitchRow({ label, hint, checked, onChange, disabled }) {
  return (
    <label className="kit-switch" data-disabled={disabled || undefined}>
      <span>
        <strong>{label}</strong>
        {hint ? <small>{hint}</small> : null}
      </span>
      <input
        type="checkbox"
        role="switch"
        checked={Boolean(checked)}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
      />
      <i aria-hidden="true" />
    </label>
  );
}

/* ── Nút ba chấm gom các thao tác ít dùng.
      items: [{ label, icon, onClick, to, danger, disabled, hint } | "-"] ── */
export function MoreMenu({ items, label = "Thao tác khác", icon = "more_horiz" }) {
  const [at, setAt] = useState(null);
  const id = useId();
  const list = items.filter(Boolean);
  if (!list.length) return null;
  return (
    <>
      <button
        type="button"
        className="kit-icon"
        aria-label={label}
        title={label}
        aria-haspopup="menu"
        aria-expanded={Boolean(at)}
        aria-controls={at ? id : undefined}
        onClick={(e) => {
          e.stopPropagation();
          setAt(e.currentTarget);
        }}
      >
        <Icon>{icon}</Icon>
      </button>
      <Menu
        id={id}
        anchorEl={at}
        open={Boolean(at)}
        onClose={() => setAt(null)}
        onClick={(e) => e.stopPropagation()}
        anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
        transformOrigin={{ vertical: "top", horizontal: "right" }}
        PaperProps={{ className: "kit-menu" }}
      >
        {list.map((it, i) => {
          // eslint-disable-next-line react/no-array-index-key
          if (it === "-") return <hr key={`-${i}`} />;
          const go = () => {
            setAt(null);
            if (it.onClick) it.onClick();
          };
          const inner = (
            <>
              <Icon>{it.icon || "chevron_right"}</Icon>
              <span>
                {it.label}
                {it.hint ? <small>{it.hint}</small> : null}
              </span>
            </>
          );
          const cls = it.danger ? "kit-menu-danger" : undefined;
          return it.to ? (
            <MenuItem
              key={it.label}
              component={Link}
              to={it.to}
              className={cls}
              disabled={it.disabled}
              onClick={go}
            >
              {inner}
            </MenuItem>
          ) : (
            <MenuItem key={it.label} className={cls} disabled={it.disabled} onClick={go}>
              {inner}
            </MenuItem>
          );
        })}
      </Menu>
    </>
  );
}
