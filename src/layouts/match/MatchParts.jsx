/* eslint-disable react/prop-types */
// Dòng trận trong danh sách và hộp xem nhanh một trận.
import Icon from "@mui/material/Icon";
import { Link } from "react-router-dom";
import {
  Alert,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Skeleton,
} from "dreamspos/ui";
import { BRACKET_TYPE, Facts, Fold, MATCH_STATUS, StatusTag, fmtDateTime, statusOf } from "dreamspos/kit";
import { cx } from "dreamspos/ui/core";
import { useGetMatchQuery } from "slices/tournamentsApiSlice";
import { courtText, gamesOf, idOf, isSingles, refereeText, rulesText, sideOf, singleCoder } from "./matchText";
import "./match.css";

/* ── Hai đội xếp chồng, tỉ số từng ván thẳng cột ── */
export function Teams({ m, names }) {
  const games = gamesOf(m);
  const done = m?.status === "finished";
  return ["A", "B"].map((side) => {
    const s = names[side];
    const key = side === "A" ? "a" : "b";
    const other = side === "A" ? "b" : "a";
    const won = done && m?.winner === side;
    return (
      <span className="md-team" key={side} data-side={won ? "win" : (!s.known && "wait") || undefined}>
        <span>{s.text}</span>
        {won ? <Icon titleAccess="Thắng">check_circle</Icon> : null}
        {games.length ? (
          <span className="md-score">
            {games.map((g, i) => (
              // eslint-disable-next-line react/no-array-index-key
              <b key={i} data-win={g[key] > g[other] || undefined}>
                {g[key] ?? "–"}
              </b>
            ))}
          </span>
        ) : null}
      </span>
    );
  });
}

// Cả nhóm cùng một luật thì nói một lần ở đầu nhóm
export const sharedRules = (list) => {
  const all = [...new Set(list.map((m) => rulesText(m.rules)))];
  return all.length === 1 ? all[0] : "";
};

export function MatchRow({ m, code, names, onOpen, actions, hit, hideRules, compact }) {
  const court = courtText(m);
  const when = m.status === "finished" ? m.finishedAt : m.startedAt || m.scheduledAt;
  return (
    <li className={cx("kit-item md-item", hit && "md-hit", compact && "md-compact")} id={hit ? `match-${m._id}` : undefined}>
      <div className="md-code">
        <strong>{code}</strong>
        <StatusTag map={MATCH_STATUS} value={m.status} />
      </div>
      {onOpen ? (
        <button type="button" className="md-teams" onClick={onOpen} title="Xem nhanh trận này">
          <Teams m={m} names={names} />
        </button>
      ) : (
        <Link className="md-teams" to={`/admin/matches/${m._id}`} title="Mở trang chi tiết trận">
          <Teams m={m} names={names} />
        </Link>
      )}
      <div className="md-info kit-sub">
        <div>{[court, when && fmtDateTime(when)].filter(Boolean).join(", ") || "Chưa có sân và giờ"}</div>
        {hideRules ? null : <div>{rulesText(m.rules)}</div>}
        <div>Trọng tài: {refereeText(m) || "chưa phân"}</div>
      </div>
      {actions ? <div className="md-do">{actions}</div> : null}
    </li>
  );
}

const phones = (pair, single) =>
  [pair?.player1?.phone, !single && pair?.player2?.phone].filter(Boolean).join(", ");
const skill = (pair, single) => {
  const a = pair?.player1?.score;
  const b = pair?.player2?.score;
  if (single) return a ?? "";
  if (a === undefined && b === undefined) return "";
  const both = typeof a === "number" && typeof b === "number";
  return `${a ?? "?"} + ${b ?? "?"}${both ? ` = ${Math.round((a + b) * 1000) / 1000}` : ""}`;
};

export function MatchBoard({ m, names }) {
  const single = isSingles(m);
  const games = gamesOf(m);
  const team = (side) => {
    const s = names[side];
    const pair = m?.[`pair${side}`];
    const phone = phones(pair, single);
    const points = skill(pair, single);
    return (
      <div>
        <div className="kit-sub">{single ? `VĐV ${side}` : `Đội ${side}`}</div>
        <h4 data-wait={!s.known || undefined}>{s.text}</h4>
        {m?.status === "finished" && m?.winner === side ? (
          <StatusTag map={{ win: { label: "Thắng", tone: "good" } }} value="win" />
        ) : null}
        {phone ? <div className="kit-sub">Điện thoại: {phone}</div> : null}
        {points !== "" ? <div className="kit-sub">Điểm trình lúc đăng ký: {points}</div> : null}
      </div>
    );
  };
  return (
    <div className="md-board">
      {team("A")}
      {games.length ? (
        <div className="md-big">
          {games.map((g, i) => (
            // eslint-disable-next-line react/no-array-index-key
            <span key={i}>
              {games.length > 1 ? <small>Ván {i + 1}</small> : null}
              {g.a ?? "–"} : {g.b ?? "–"}
            </span>
          ))}
        </div>
      ) : (
        <div className="md-big" data-empty>
          Chưa có điểm
        </div>
      )}
      {team("B")}
    </div>
  );
}

export const winnerText = (m, names) =>
  m?.winner === "A" || m?.winner === "B" ? names[m.winner].text : "Chưa xác định";

export function MatchDialog({ id, code, coder, onClose }) {
  const { currentData: m, error, refetch } = useGetMatchQuery(id, { skip: !id });
  const empty = isSingles(m) ? "Chưa có VĐV" : "Chưa có đội";
  const names = { A: sideOf(m, "A", { coder, empty }), B: sideOf(m, "B", { coder, empty }) };
  let body;
  if (error) {
    body = (
      <Alert
        severity="error"
        action={
          <Button size="small" onClick={refetch}>
            Tải lại
          </Button>
        }
      >
        Chưa tải được trận này. {error?.data?.message || ""}
      </Alert>
    );
  } else if (!m) {
    body = (
      <div aria-busy="true">
        <Skeleton width="70%" height={28} />
        <Skeleton width="50%" height={28} />
        <Skeleton width="90%" height={80} />
      </div>
    );
  } else {
    body = (
      <div className="kit-stack">
        <MatchBoard m={m} names={names} />
        <Facts
          rows={[
            ["Trạng thái", <StatusTag key="s" map={MATCH_STATUS} value={m.status} />],
            ["Bên thắng", winnerText(m, names)],
            ["Trọng tài", refereeText(m) || "Chưa phân"],
            ["Sân", courtText(m) || "Chưa gán"],
            ["Giờ dự kiến", fmtDateTime(m.scheduledAt)],
            ["Luật đấu", rulesText(m.rules) || "Chưa đặt"],
            [
              "Giai đoạn",
              [m.bracket?.name, m.bracket?.type && statusOf(BRACKET_TYPE, m.bracket.type).label]
                .filter((x, i, a) => x && a.indexOf(x) === i)
                .join(", ") || "—",
            ],
            m.note && ["Ghi chú", m.note],
          ]}
        />
        <Fold>
          <Facts rows={[["Mã trận trong hệ thống", idOf(m)]]} />
        </Fold>
      </div>
    );
  }
  return (
    <Dialog open={Boolean(id)} onClose={onClose} maxWidth="md" fullWidth>
      <DialogTitle>
        Trận {code || (m && singleCoder.codeOf(m))}
        {m?.tournament?.name ? <div className="kit-sub">{m.tournament.name}</div> : null}
      </DialogTitle>
      <DialogContent dividers>{body}</DialogContent>
      <DialogActions>
        <Button variant="outlined" color="inherit" onClick={onClose}>
          Đóng
        </Button>
        <Button variant="contained" component={Link} to={`/admin/matches/${id}`}>
          Mở trang chi tiết
        </Button>
      </DialogActions>
    </Dialog>
  );
}
