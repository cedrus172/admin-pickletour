/* eslint-disable react/prop-types */
// Vẽ sơ đồ nhánh bằng lưới: mỗi vòng một cột, trận vòng sau nằm giữa hai trận nuôi nó.
// rounds: [{ title, cells: [{ id, m, code, names }] }], third: ô tranh hạng ba (nếu có).
import { Link } from "react-router-dom";
import { MATCH_STATUS, StatusTag, fmtDateTime } from "dreamspos/kit";
import { Teams } from "../match/MatchParts";
import { courtText } from "../match/matchText";
import "../match/match.css";

function Node({ cell }) {
  const { m, code, names } = cell;
  if (!m) {
    return (
      <div className="md-node" data-off="">
        <header>
          <span>{names ? "Dự kiến" : "Chưa có trận"}</span>
        </header>
        {names ? <Teams names={names} /> : null}
      </div>
    );
  }
  const plan = [courtText(m), m.scheduledAt && fmtDateTime(m.scheduledAt)].filter(Boolean).join(", ");
  return (
    <Link
      className="md-node"
      to={`/admin/matches/${m._id}`}
      data-live={m.status === "live" || undefined}
      title="Mở trang chi tiết trận"
    >
      <header>
        <strong>{code}</strong>
        {m.status === "scheduled" && plan ? (
          <span>{plan}</span>
        ) : (
          <StatusTag map={MATCH_STATUS} value={m.status} />
        )}
      </header>
      <Teams m={m} names={names} />
    </Link>
  );
}

export default function BracketTree({ rounds, third }) {
  const most = Math.max(1, ...rounds.map((r) => r.cells.length));
  // chỉ căn giữa và nối dây khi số trận các vòng chia hết cho nhau
  const even = rounds.every((r) => r.cells.length && most % r.cells.length === 0);
  const link = (i, k) => {
    const now = rounds[i].cells.length;
    const next = rounds[i + 1]?.cells.length;
    if (!even || !next || rounds[i + 1].loose) return undefined;
    if (next === now) return "flat";
    if (next * 2 !== now) return undefined;
    return k % 2 ? "up" : "down";
  };
  return (
    <div className="md-tree-wrap">
      <div
        className="md-tree"
        style={{
          gridTemplateColumns: `repeat(${rounds.length}, minmax(250px, 340px))`,
          gridTemplateRows: `auto repeat(${most}, ${even ? "1fr" : "auto"})`,
        }}
      >
        {rounds.map((r, i) => (
          <div className="md-tree-head" key={r.title} style={{ gridColumn: i + 1, gridRow: 1 }}>
            {r.title}
          </div>
        ))}
        {rounds.map((r, i) =>
          r.cells.map((cell, k) => {
            const span = even ? most / r.cells.length : 1;
            return (
              <div
                key={cell.id}
                className="md-cell"
                data-out={link(i, k)}
                data-in={(i > 0 && link(i - 1, 0)) || undefined}
                style={{ gridColumn: i + 1, gridRow: `${2 + k * span} / span ${span}` }}
              >
                <Node cell={cell} />
              </div>
            );
          })
        )}
        {third ? (
          <div className="md-cell" style={{ gridColumn: rounds.length, gridRow: most + 2 }}>
            <div className="md-third">Tranh hạng ba</div>
            <Node cell={third} />
          </div>
        ) : null}
      </div>
    </div>
  );
}
