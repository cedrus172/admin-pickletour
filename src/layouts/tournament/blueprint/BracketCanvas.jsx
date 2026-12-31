/* eslint-disable react/prop-types, react/jsx-props-no-spreading */
// Sơ đồ vẽ được: thẻ trận, dây nối, kéo thả suất để đổi chỗ, phóng to thu nhỏ.
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  pointerWithin,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import { isBlank, isBye, seatBadge, seatHue, seatName } from "./model";

const W = 226;
const HEAD = 24;
const SEAT = 34;
const H = HEAD + SEAT * 2;
const GAP_Y = 18;
const GAP_X = 52;
const TITLE = 44;

// nhãn V1, V2 đã đứng ngay trước nên trong ô không nhắc lại vòng, tên vừa một dòng
const shortName = (seed, blank) => seatName(seed, blank).replace(/ V\d+ · /, " ");

export function SeatFace({ seed, blank }) {
  const hue = seatHue(seed);
  const badge = seatBadge(seed);
  return (
    <>
      {badge ? (
        <b className="bp-badge" style={hue === null ? undefined : { "--h": hue }}>
          {badge}
        </b>
      ) : null}
      <span className="bp-seat-name">{shortName(seed, blank)}</span>
    </>
  );
}

function Seat({ id, seat, editable, mark, active, onPick }) {
  const { seed } = seat;
  const movable = editable && !isBlank(seed);
  const drag = useDraggable({ id: `d:${id}`, data: { from: id, seed }, disabled: !movable });
  const drop = useDroppable({ id: `s:${id}`, disabled: !editable });
  const ref = (node) => {
    drag.setNodeRef(node);
    drop.setNodeRef(node);
  };
  if (!editable)
    return (
      <div className="bp-seat" data-blank={isBlank(seed) || undefined}>
        <SeatFace seed={seed} />
      </div>
    );
  return (
    <button
      type="button"
      ref={ref}
      className="bp-seat"
      data-editable
      data-seat={id}
      data-blank={isBlank(seed) || undefined}
      data-bye={isBye(seed) || undefined}
      data-mark={mark}
      data-over={drop.isOver || undefined}
      data-active={active || undefined}
      data-dragging={drag.isDragging || undefined}
      title={seatName(seed)}
      onClick={(e) => onPick(id, e.currentTarget)}
      {...(movable ? drag.listeners : {})}
    >
      <SeatFace seed={seed} blank="Chọn đội" />
      {movable ? <i className="bp-grip" aria-hidden="true" /> : null}
    </button>
  );
}

const Match = ({ m, x, y, stage, editable, marks, activeId, onPick }) => (
  <div className="bp-match" style={{ left: x, top: y, width: W, height: H }} data-final={m.final || undefined}>
    <div className="bp-match-head">
      <span>{m.code}</span>
      {m.note ? <em>{m.note}</em> : null}
    </div>
    {m.seats.map((s, i) => {
      const slot = i ? "B" : "A";
      return s.seed ? (
        <Seat
          key={slot}
          id={`${stage}:${m.pair}:${slot}`}
          seat={s}
          editable={editable}
          mark={marks[`${m.pair}${slot}`]}
          active={activeId === `${stage}:${m.pair}:${slot}`}
          onPick={onPick}
        />
      ) : (
        <div key={slot} className="bp-seat" data-later>
          <span className="bp-seat-name">{s.text}</span>
        </div>
      );
    })}
  </div>
);

/** Xếp vị trí các cột: vòng sau nằm giữa hai trận nuôi nó, số trận bằng nhau thì nằm ngang hàng. */
function place(columns, top) {
  const rows = [];
  columns.forEach((c, ci) => {
    const prev = rows[ci - 1];
    rows.push(
      c.matches.map((_, i) => {
        if (!prev) return top + i * (H + GAP_Y);
        if (prev.length === c.matches.length) return prev[i];
        const a = prev[i * 2];
        const b = prev[i * 2 + 1] ?? a;
        return a === undefined ? top + i * (H + GAP_Y) : (a + b) / 2;
      })
    );
  });
  return rows;
}

const wire = (x1, y1, x2, y2) => {
  const mid = (x1 + x2) / 2;
  if (Math.abs(y1 - y2) < 1) return `M${x1} ${y1}H${x2}`;
  const r = Math.min(8, Math.abs(y2 - y1) / 2);
  const s = y2 > y1 ? 1 : -1;
  return `M${x1} ${y1}H${mid - r}Q${mid} ${y1} ${mid} ${y1 + s * r}V${y2 - s * r}Q${mid} ${y2} ${mid + r} ${y2}H${x2}`;
};

function useBoard(sections) {
  return useMemo(() => {
    const cards = [];
    const wires = [];
    const titles = [];
    let top = 0;
    let width = 0;
    const ends = [];
    sections.forEach((sec) => {
      if (sec.join) return;
      if (sec.name) {
        titles.push({ x: 0, y: top, text: sec.name, big: true });
        top += 34;
      }
      const start = top + TITLE;
      const rows = place(sec.columns, start);
      sec.columns.forEach((c, ci) => {
        const x = ci * (W + GAP_X);
        titles.push({ x, y: top, text: c.title, sub: c.sub });
        c.matches.forEach((m, i) => {
          cards.push({ key: `${sec.key}-${ci}-${i}`, m, x, y: rows[ci][i] });
          const before = rows[ci - 1];
          if (!before) return;
          const from = before.length === c.matches.length ? [i] : [i * 2, i * 2 + 1];
          from
            .filter((k) => before[k] !== undefined)
            .forEach((k, n) => {
              const into = rows[ci][i] + HEAD + SEAT / 2 + (from.length > 1 && n ? SEAT : 0);
              wires.push({
                d: wire(x - GAP_X, before[k] + HEAD + SEAT, x, into),
                dashed: c.dashed,
              });
            });
        });
        width = Math.max(width, x + W);
      });
      const last = rows[rows.length - 1];
      ends.push({ x: (sec.columns.length - 1) * (W + GAP_X) + W, y: last[0] + HEAD + SEAT });
      let bottom = Math.max(...rows.flat()) + H;
      if (sec.extra) {
        const x = (sec.columns.length - 1) * (W + GAP_X);
        const y = last[0] + H + 46;
        titles.push({ x, y: y - 24, text: sec.extra.title, small: true });
        cards.push({ key: `${sec.key}-extra`, m: sec.extra.match, x, y });
        bottom = Math.max(bottom, y + H);
      }
      top = bottom + 30;
    });
    const join = sections.find((s) => s.join);
    if (join && ends.length === 2) {
      const x = width + GAP_X;
      const y = (ends[0].y + ends[1].y) / 2 - HEAD - SEAT;
      titles.push({ x, y: y - TITLE, text: join.columns[0].title });
      cards.push({ key: "join", m: join.columns[0].matches[0], x, y });
      ends.forEach((e, i) =>
        wires.push({ d: wire(e.x, e.y, x, y + HEAD + SEAT / 2 + i * SEAT) })
      );
      width = x + W;
    }
    return { cards, wires, titles, width: width + 4, height: Math.max(0, top - 30) + 8 };
  }, [sections]);
}

export function useSeatDrag(onMove) {
  const [held, setHeld] = useState(null);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }));
  const props = {
    sensors,
    collisionDetection: pointerWithin,
    onDragStart: ({ active }) => setHeld(active.data.current),
    onDragCancel: () => setHeld(null),
    onDragEnd: ({ active, over }) => {
      setHeld(null);
      if (over) onMove(active.data.current, String(over.id).replace(/^s:/, ""));
    },
  };
  return { held, props };
}

export function SeatDragArea({ onMove, children }) {
  const { held, props } = useSeatDrag(onMove);
  return (
    <DndContext {...props}>
      {children}
      {createPortal(
        <DragOverlay dropAnimation={null}>
          {held ? (
            <div className="bp-seat bp-lifted">
              <SeatFace seed={held.seed} />
            </div>
          ) : null}
        </DragOverlay>,
        document.body
      )}
    </DndContext>
  );
}

/** Các suất đi tiếp chưa có chỗ: kéo vào sơ đồ, hoặc thả một suất từ sơ đồ vào đây để bỏ ra. */
export function WaitingTray({ seats }) {
  const drop = useDroppable({ id: "tray" });
  return (
    <div className="bp-tray" ref={drop.setNodeRef} data-over={drop.isOver || undefined}>
      <strong>Chưa có chỗ ({seats.length})</strong>
      {seats.map((seed) => (
        <TraySeat key={seatName(seed)} seed={seed} />
      ))}
    </div>
  );
}
function TraySeat({ seed }) {
  const drag = useDraggable({ id: `t:${seatName(seed)}`, data: { from: "tray", seed } });
  return (
    <div
      ref={drag.setNodeRef}
      className="bp-seat bp-tray-seat"
      data-editable
      data-dragging={drag.isDragging || undefined}
      {...drag.listeners}
    >
      <SeatFace seed={seed} />
    </div>
  );
}

export default function BracketCanvas({ stage, sections, editable, marks = {}, activeId, onPick, label }) {
  const board = useBoard(sections);
  const box = useRef(null);
  const [zoom, setZoom] = useState(1);
  const touched = useRef(false);
  const fit = useCallback(() => {
    const room = (box.current?.clientWidth || 0) - 40;
    if (room > 0) setZoom(Math.max(0.7, Math.min(1, room / board.width)));
  }, [board.width]);
  useLayoutEffect(() => {
    if (!touched.current) fit();
  }, [fit]);
  useEffect(() => {
    if (!box.current || typeof ResizeObserver === "undefined") return undefined;
    const ro = new ResizeObserver(() => {
      if (!touched.current) fit();
    });
    ro.observe(box.current);
    return () => ro.disconnect();
  }, [fit]);
  const step = (d) => {
    touched.current = true;
    setZoom((z) => Math.max(0.4, Math.min(1.4, Math.round((z + d) * 10) / 10)));
  };
  return (
    <div className="bp-canvas">
      <div className="bp-zoom" role="group" aria-label="Phóng to thu nhỏ">
        <button type="button" aria-label="Thu nhỏ" onClick={() => step(-0.1)}>
          −
        </button>
        <span>{Math.round(zoom * 100)}%</span>
        <button type="button" aria-label="Phóng to" onClick={() => step(0.1)}>
          +
        </button>
        <button
          type="button"
          onClick={() => {
            touched.current = false;
            fit();
          }}
        >
          Vừa khung
        </button>
      </div>
      <div className="bp-scroll" ref={box} role="region" aria-label={label} tabIndex={0}>
        <div style={{ width: board.width * zoom, height: board.height * zoom }}>
          <div
            className="bp-board"
            style={{ width: board.width, height: board.height, transform: `scale(${zoom})` }}
          >
            <svg width={board.width} height={board.height} aria-hidden="true">
              {board.wires.map((w) => (
                <path key={w.d} d={w.d} strokeDasharray={w.dashed ? "5 5" : undefined} />
              ))}
            </svg>
            {board.titles.map((t) => (
              <div
                key={`${t.x}-${t.y}-${t.text}`}
                className={t.big ? "bp-sec" : "bp-round"}
                style={{ left: t.x, top: t.y, width: t.big ? "auto" : W }}
              >
                <strong>{t.text}</strong>
                {t.sub ? <span>{t.sub}</span> : null}
              </div>
            ))}
            {board.cards.map((c) => (
              <Match
                key={c.key}
                m={c.m}
                x={c.x}
                y={c.y}
                stage={stage}
                editable={editable}
                marks={marks}
                activeId={activeId}
                onPick={onPick}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
