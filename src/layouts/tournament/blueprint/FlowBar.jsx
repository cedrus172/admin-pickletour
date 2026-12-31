/* eslint-disable react/prop-types */
// Luồng của giải từ trái sang phải. Bấm một chặng để chỉnh chặng đó.
import { Toggle } from "./parts";

export default function FlowBar({ stages, current, onSelect }) {
  return (
    <ol className="bp-flow">
      {stages.map((s, i) => (
        <li key={s.key} data-off={s.off || undefined}>
          {i ? (
            <span className="bp-flow-arrow" aria-hidden="true">
              <b>{stages[i].arrive || ""}</b>
            </span>
          ) : null}
          <div className="bp-flow-card" data-on={current === s.key || undefined}>
            <button
              type="button"
              onClick={() => onSelect(s.key)}
              aria-current={current === s.key ? "step" : undefined}
              disabled={s.off}
            >
              <span className="bp-flow-name">
                {s.title}
                {s.locked ? <em className="bp-tag">Đã khoá</em> : null}
                {s.errors ? (
                  <em className="bp-tag" data-tone={s.tone}>
                    {s.errors} cần xem
                  </em>
                ) : null}
              </span>
              <span className="bp-flow-text">{s.text}</span>
            </button>
            {s.onToggle ? (
              <Toggle
                bare
                label={`${s.off ? "Bật" : "Tắt"} ${s.title}`}
                checked={!s.off}
                disabled={s.toggleLocked}
                onChange={s.onToggle}
              />
            ) : null}
          </div>
        </li>
      ))}
    </ol>
  );
}
