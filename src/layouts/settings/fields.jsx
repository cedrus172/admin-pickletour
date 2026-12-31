// Vẽ từng cài đặt theo khai báo trong catalog.js
/* eslint-disable react/prop-types */
import { useState } from "react";

import { MenuItem, TextField } from "dreamspos/ui";
import { Fold, Section, SwitchRow, confirmDialog, fmtDuration } from "dreamspos/kit";
import { valueAt } from "./settingsData";

/* ── Ô số: gõ tới đâu nhận tới đó, rời ô thì hiện số đã đưa về đúng khoảng ── */
function NumberField({ f, value, onValue, disabled }) {
  const [draft, setDraft] = useState(null);
  const { min, max, step = 1, unit } = f;
  const change = (event) => {
    const raw = event.target.value;
    setDraft(raw);
    if (raw === "") return;
    let next = Number(raw);
    if (!Number.isFinite(next)) return;
    if (min != null) next = Math.max(min, next);
    if (max != null) next = Math.min(max, next);
    onValue(Math.round(next / step) * step);
  };
  const outside = draft !== null && draft !== "" && (Number(draft) < min || Number(draft) > max);
  const range = `Từ ${min.toLocaleString("vi-VN")} đến ${max.toLocaleString("vi-VN")}.`;
  let human = "";
  if (unit === "ms") {
    human =
      value < 60000
        ? `Bằng ${(value / 1000).toLocaleString("vi-VN")} giây.`
        : `Bằng ${fmtDuration(value / 1000)}.`;
  }
  return (
    <TextField
      type="number"
      fullWidth
      label={f.label}
      value={draft ?? value}
      disabled={disabled}
      error={outside}
      onChange={change}
      onBlur={() => setDraft(null)}
      inputProps={{ min, max, step }}
      InputProps={unit ? { endAdornment: unit } : undefined}
      helperText={[human, f.hint, range].filter(Boolean).join(" ")}
    />
  );
}

/* ── Chọn một trong vài cách, mỗi cách có lời giải thích ── */
export function Choice({ label, value, options, onChange, name }) {
  return (
    <div className="st-choice" role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <label key={o.value} data-on={o.value === value || undefined}>
          <input
            type="radio"
            name={name}
            value={o.value}
            checked={o.value === value}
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

export function PickField({ label, value, options, onChange, hint, disabled }) {
  const known = options.some((o) => o.value === value);
  return (
    <TextField
      select
      fullWidth
      label={label}
      value={value}
      disabled={disabled}
      helperText={hint}
      onChange={(e) => onChange(e.target.value)}
    >
      {options.map((o) => (
        <MenuItem key={o.value} value={o.value}>
          {o.label}
        </MenuItem>
      ))}
      {known ? null : <MenuItem value={value}>{value}</MenuItem>}
    </TextField>
  );
}

function Field({ f, form, onToggle, onValue, busy }) {
  const value = valueAt(form, f.path);
  const hint = typeof f.hint === "function" ? f.hint(form) : f.hint;
  const change = (next) => onValue(f.path, next);
  if (f.kind === "switch") {
    return (
      <SwitchRow
        label={f.label}
        hint={hint}
        checked={value}
        disabled={busy}
        onChange={async (next) => {
          if (next && f.ask && !(await confirmDialog(f.ask))) return;
          onToggle(f.path, next);
        }}
      />
    );
  }
  if (f.kind === "choice") {
    return (
      <Choice label={f.label} name={f.path} value={value} options={f.options} onChange={change} />
    );
  }
  if (f.kind === "select") {
    return (
      <PickField label={f.label} value={value} options={f.options} hint={hint} onChange={change} />
    );
  }
  if (f.kind === "number") return <NumberField f={f} value={value} onValue={change} />;
  return (
    <TextField
      fullWidth
      label={f.label}
      value={value ?? ""}
      placeholder={f.placeholder}
      helperText={hint}
      onChange={(e) => change(e.target.value)}
    />
  );
}

/* ── Danh sách cài đặt: công tắc mỗi mục một hàng, ô nhập xếp thành lưới ── */
export function FieldList({ fields, ...rest }) {
  const runs = [];
  fields.forEach((f) => {
    const kind = f.kind === "switch" || f.kind === "choice" ? f.kind : "input";
    const last = runs[runs.length - 1];
    if (last && last.kind === kind) last.fields.push(f);
    else runs.push({ kind, fields: [f] });
  });
  return runs.map((run) => (
    <div className={`st-run st-${run.kind}`} key={run.fields[0].path}>
      {run.fields.map((f) => (
        <div key={f.path} data-path={f.path}>
          <Field f={f} {...rest} />
        </div>
      ))}
    </div>
  ));
}

export function Group({ group, ...rest }) {
  return (
    <Section title={group.title} desc={group.desc}>
      <FieldList fields={group.fields} {...rest} />
      {group.more ? (
        <div className="st-more">
          <Fold title={group.moreTitle}>
            <FieldList fields={group.more} {...rest} />
          </Fold>
        </div>
      ) : null}
    </Section>
  );
}
