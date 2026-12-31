/* eslint-disable react/prop-types */
// Các ô điều khiển nhỏ dùng trong trang dựng sơ đồ: tăng giảm số, chọn một trong vài mục, bật tắt.
import { useEffect, useId, useState } from "react";

export function NumberBox({ label, hint, value, onChange, min = 0, max = 999, step = 1, disabled, suffix }) {
  const id = useId();
  const [text, setText] = useState(String(value ?? ""));
  useEffect(() => setText(String(value ?? "")), [value]);
  const put = (raw) => {
    const n = Math.round(Number(raw));
    if (!Number.isFinite(n)) return setText(String(value ?? ""));
    const next = Math.max(min, Math.min(max, n));
    setText(String(next));
    if (next !== value) onChange(next);
    return undefined;
  };
  return (
    <div className="bp-field">
      <label className="bp-label" htmlFor={id}>
        {label}
      </label>
      <div className="bp-num" data-disabled={disabled || undefined}>
        <button
          type="button"
          aria-label={`Giảm ${label}`}
          disabled={disabled || Number(value) <= min}
          onClick={() => put(Number(value) - step)}
        >
          −
        </button>
        <input
          id={id}
          inputMode="numeric"
          value={text}
          disabled={disabled}
          onChange={(e) => setText(e.target.value.replace(/\D/g, ""))}
          onBlur={() => put(text === "" ? value : text)}
          onKeyDown={(e) => {
            if (e.key === "Enter") put(text === "" ? value : text);
            if (e.key === "ArrowUp" || e.key === "ArrowDown") {
              e.preventDefault();
              put(Number(value) + (e.key === "ArrowUp" ? step : -step));
            }
          }}
        />
        {suffix ? <span className="bp-num-suffix">{suffix}</span> : null}
        <button
          type="button"
          aria-label={`Tăng ${label}`}
          disabled={disabled || Number(value) >= max}
          onClick={() => put(Number(value) + step)}
        >
          +
        </button>
      </div>
      {hint ? <p className="bp-hint">{hint}</p> : null}
    </div>
  );
}

export function Choice({ label, hint, value, options, onChange, disabled }) {
  const name = useId();
  return (
    <fieldset className="bp-field" disabled={disabled}>
      <legend className="bp-label">{label}</legend>
      <div className="bp-choice">
        {options.map((o) => (
          <label key={o.value} className="bp-choice-item" data-on={o.value === value || undefined}>
            <input
              type="radio"
              name={name}
              checked={o.value === value}
              onChange={() => onChange(o.value)}
            />
            <span>{o.label}</span>
            {o.tag ? <em>{o.tag}</em> : null}
          </label>
        ))}
      </div>
      {hint ? <p className="bp-hint">{hint}</p> : null}
    </fieldset>
  );
}

export function Toggle({ label, hint, checked, onChange, disabled, bare }) {
  return (
    <label className="bp-toggle" data-disabled={disabled || undefined}>
      <input
        type="checkbox"
        role="switch"
        checked={!!checked}
        disabled={disabled}
        aria-label={bare ? label : undefined}
        onChange={(e) => onChange(e.target.checked)}
      />
      <i aria-hidden="true" />
      {bare ? null : (
        <span>
          {label}
          {hint ? <small>{hint}</small> : null}
        </span>
      )}
    </label>
  );
}
