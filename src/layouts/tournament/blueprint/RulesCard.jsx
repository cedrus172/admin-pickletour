/* eslint-disable react/prop-types */
// Luật trận của một vòng: chọn nhanh mẫu hay dùng, cần gì thêm thì mở phần chi tiết.
import { useState } from "react";
import { Choice, NumberBox, Toggle } from "./parts";
import { ruleText } from "./model";

const PRESETS = [
  { bestOf: 1, pointsToWin: 11 },
  { bestOf: 1, pointsToWin: 15 },
  { bestOf: 1, pointsToWin: 21 },
  { bestOf: 3, pointsToWin: 11 },
];

export default function RulesCard({ title, value, onChange }) {
  const [open, setOpen] = useState(false);
  const set = (patch) => onChange({ ...value, ...patch });
  const setCount = (key, n) => {
    const next = { ...value };
    if (n === null) delete next[key];
    else next[key] = n;
    onChange(next);
  };
  const capped = value.cap?.mode && value.cap.mode !== "none";
  return (
    <div className="bp-rules">
      <div className="bp-rules-head">
        <strong>{title}</strong>
        <span>{ruleText(value)}</span>
      </div>
      <div className="bp-chips">
        {PRESETS.map((p) => (
          <button
            key={`${p.bestOf}-${p.pointsToWin}`}
            type="button"
            className="bp-chip"
            aria-pressed={value.bestOf === p.bestOf && value.pointsToWin === p.pointsToWin}
            onClick={() => set(p)}
          >
            {p.bestOf} ván {p.pointsToWin}
          </button>
        ))}
        <button
          type="button"
          className="bp-link"
          aria-expanded={open}
          onClick={() => setOpen((x) => !x)}
        >
          {open ? "Thu gọn" : "Chi tiết"}
        </button>
      </div>
      {open ? (
        <div className="bp-rules-more">
          <Choice
            label="Số ván"
            value={value.bestOf}
            onChange={(bestOf) => set({ bestOf })}
            options={[
              { value: 1, label: "1 ván" },
              { value: 3, label: "Thắng 2/3" },
              { value: 5, label: "Thắng 3/5" },
            ]}
          />
          <Choice
            label="Điểm mỗi ván"
            value={value.pointsToWin}
            onChange={(pointsToWin) => set({ pointsToWin })}
            options={[11, 15, 18, 21].map((n) => ({ value: n, label: String(n) }))}
          />
          <Toggle
            label="Phải hơn 2 điểm mới thắng"
            checked={value.winByTwo}
            onChange={(winByTwo) => set({ winByTwo })}
          />
          <Toggle
            label="Giới hạn điểm tối đa của ván"
            hint="Chạm mức này là thắng, không cần hơn 2 điểm"
            checked={capped}
            onChange={(on) =>
              set({
                cap: on
                  ? { mode: "hard", points: value.cap?.points || value.pointsToWin + 4 }
                  : { mode: "none", points: null },
              })
            }
          />
          {capped ? (
            <NumberBox
              label="Điểm tối đa"
              value={value.cap.points ?? value.pointsToWin + 4}
              min={value.pointsToWin}
              max={99}
              onChange={(points) => set({ cap: { ...value.cap, points } })}
            />
          ) : null}
          {[
            ["timeoutPerGame", "Hội ý mỗi đội, mỗi ván", 2],
            ["medicalTimeouts", "Nghỉ y tế mỗi trận", 1],
          ].map(([key, label, normal]) => (
            <div key={key}>
              <NumberBox
                label={label}
                value={value[key] ?? normal}
                max={20}
                onChange={(n) => setCount(key, n)}
                hint={value[key] === undefined ? `Đang theo mặc định (${normal})` : null}
              />
              {value[key] === undefined ? null : (
                <button type="button" className="bp-link" onClick={() => setCount(key, null)}>
                  Về mặc định
                </button>
              )}
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}
