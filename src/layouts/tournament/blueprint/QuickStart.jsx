/* eslint-disable react/prop-types */
// Bắt đầu nhanh: nhập số đội, chọn một mẫu, sơ đồ được xếp sẵn.
import { useState } from "react";
import { Button } from "dreamspos/ui";
import { NumberBox, Toggle } from "./parts";
import { quickPlans } from "./model";

export default function QuickStart({ teams, paidCount, onUse, onBlank, onAskAI, askingAI, blankLabel }) {
  const [n, setN] = useState(teams);
  const [ai, setAi] = useState({ group: true, po: false });
  const plans = quickPlans(n);
  return (
    <div className="bp-start">
      <div className="bp-start-top">
        <NumberBox
          label="Giải có bao nhiêu đội?"
          value={n}
          min={3}
          max={256}
          onChange={setN}
          suffix="đội"
          hint={
            paidCount
              ? `${paidCount} đội đã thanh toán. Bạn đổi được số này để dựng trước.`
              : "Chưa có đội nào thanh toán, cứ nhập số dự kiến."
          }
        />
      </div>
      {plans.length ? (
        <ul className="bp-plans">
          {plans.map((p, i) => (
            <li key={p.key}>
              <button type="button" onClick={() => onUse(p, n)}>
                <span className="bp-plan-title">
                  {p.title}
                  {i === 0 ? <em className="bp-tag" data-tone="good">Hợp nhất</em> : null}
                </span>
                <span className="bp-plan-steps">
                  {p.steps.map((s) => (
                    <i key={s}>{s}</i>
                  ))}
                </span>
                <span className="bp-plan-sum">{p.matches} trận</span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="bp-hint">Cần từ 3 đội trở lên để có mẫu.</p>
      )}
      <div className="bp-start-other">
        <div>
          <strong>Nhờ AI gợi ý</strong>
          <p className="bp-hint">{paidCount < 2
              ? "Cần ít nhất 2 đội đã thanh toán thì AI mới gợi ý được."
              : `AI chọn thể thức theo ${paidCount} đội đã thanh toán.`}</p>
          <div className="bp-start-ai">
            <Toggle
              label="Có vòng bảng"
              checked={ai.group}
              onChange={(group) => setAi({ group, po: group ? false : ai.po })}
            />
            <Toggle
              label="Có playoff"
              checked={ai.po}
              onChange={(po) => setAi({ po, group: po ? false : ai.group })}
            />
            <Button
              variant="outlined"
              size="small"
              disabled={askingAI || paidCount < 2}
              onClick={() => onAskAI(ai.group ? "group" : ai.po ? "po" : "auto")}
            >
              {askingAI ? "AI đang nghĩ…" : "Hỏi AI"}
            </Button>
          </div>
        </div>
        <Button variant="text" onClick={onBlank}>
          {blankLabel}
        </Button>
      </div>
    </div>
  );
}
