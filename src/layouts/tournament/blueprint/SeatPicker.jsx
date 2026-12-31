/* eslint-disable react/prop-types */
// Chọn đội cho một suất. Suất đã nằm chỗ khác thì hai suất đổi chỗ cho nhau.
import { useMemo, useState } from "react";
import { Popover } from "@mui/material";
import {
  BLANK,
  BYE,
  groupSeat,
  matchSeat,
  placeName,
  poMatches,
  seatKey,
  seatName,
  wildcardSeat,
} from "./model";
import { SeatFace } from "./BracketCanvas";

export default function SeatPicker({ anchor, onClose, onPick, current, used, source, stage }) {
  const [more, setMore] = useState(false);
  const { includeGroup, groupCount, groupSizes, topN, includePO, poPlan } = source;
  const sections = useMemo(() => {
    const out = [];
    const maxRank = Math.max(1, ...groupSizes);
    if (includeGroup) {
      const ranks = more ? maxRank : Math.max(1, topN);
      for (let r = 1; r <= ranks; r += 1)
        out.push({
          title: `${placeName(r)} bảng`,
          seats: Array.from({ length: groupCount }, (_, g) => g)
            .filter((g) => (groupSizes[g] || 0) >= r)
            .map((g) => groupSeat(1, g + 1, r)),
        });
      if (more)
        out.push({
          title: `Các đội hạng ${Math.min(maxRank, topN + 1)} tốt nhất`,
          seats: Array.from({ length: groupCount }, (_, i) =>
            wildcardSeat(1, Math.min(maxRank, topN + 1), i + 1)
          ),
        });
    }
    if (stage === "ko" && includePO) {
      const idx = includeGroup ? 2 : 1;
      for (let r = 1; r <= poPlan.maxRounds; r += 1) {
        const count = poMatches(poPlan.drawSize, r);
        out.push({
          title: `Thắng playoff vòng ${r}`,
          seats: Array.from({ length: count }, (_, i) => matchSeat(idx, r, i)),
        });
        if (more)
          out.push({
            title: `Thua playoff vòng ${r}`,
            seats: Array.from({ length: count }, (_, i) => matchSeat(idx, r, i, true)),
          });
      }
    }
    return out;
  }, [more, includeGroup, groupCount, groupSizes, topN, includePO, poPlan, stage]);
  const now = seatKey(current);
  return (
    <Popover
      open={!!anchor}
      anchorEl={anchor}
      onClose={onClose}
      anchorOrigin={{ vertical: "bottom", horizontal: "left" }}
      slotProps={{ paper: { className: "bp-picker" } }}
      PaperProps={{ className: "bp-picker" }}
    >
      <div className="bp-picker-in" role="dialog" aria-label="Chọn đội cho suất này">
        <header>
          <strong>Ai ngồi suất này?</strong>
          <span>Đang là: {seatName(current)}</span>
        </header>
        <div className="bp-picker-row">
          <button type="button" className="bp-chip" onClick={() => onPick(BYE)}>
            Miễn trận đầu
          </button>
          <button type="button" className="bp-chip" onClick={() => onPick(BLANK)}>
            Để trống, gán đội sau
          </button>
        </div>
        {sections.map((sec) => (
          <section key={sec.title}>
            <h6>{sec.title}</h6>
            <div className="bp-picker-list">
              {sec.seats.map((s) => {
                const key = seatKey(s);
                const at = used.get(key);
                return (
                  <button
                    key={key}
                    type="button"
                    className="bp-seat"
                    data-editable
                    data-active={key === now || undefined}
                    onClick={() => onPick(s)}
                  >
                    <SeatFace seed={s} />
                    {at && key !== now ? <small>trận {at.pair} · đổi chỗ</small> : null}
                    {!at ? <small data-free>chưa có chỗ</small> : null}
                  </button>
                );
              })}
            </div>
          </section>
        ))}
        {sections.length ? (
          <button type="button" className="bp-link" onClick={() => setMore((x) => !x)}>
            {more ? "Ẩn bớt" : "Lấy đội khác: hạng thấp hơn, đội thua…"}
          </button>
        ) : (
          <p className="bp-hint">
            Giải đá loại trực tiếp ngay từ đầu nên đội sẽ được gán khi bốc thăm.
          </p>
        )}
      </div>
    </Popover>
  );
}
