// Dòng trận và hộp chi tiết trận, dùng chung cho hai trang danh sách trận của trọng tài.
/* eslint-disable react/prop-types */
import { useEffect } from "react";
import { Link } from "react-router-dom";
import Icon from "@mui/material/Icon";

import {
  Alert,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Skeleton,
} from "dreamspos/ui";
import { Facts, Fold, MATCH_STATUS, StatusTag, Tag, fmtDateTime } from "dreamspos/kit";
import { useSocket } from "context/SocketContext";
import { useGetMatchQuery } from "slices/tournamentsApiSlice";
import {
  bracketText,
  courtName,
  errorText,
  matchCode,
  poolText,
  refereeNames,
  roundText,
  teamKnown,
  teamName,
} from "./matchInfo";
import "./referee.css";

export const consolePath = (id) => `/admin/referee/console?matchId=${id}`;

export function Teams({ match }) {
  return (
    <span className="rf-teams">
      <span className={teamKnown(match, "A") ? undefined : "rf-wait"}>{teamName(match, "A")}</span>
      <i>gặp</i>
      <span className={teamKnown(match, "B") ? undefined : "rf-wait"}>{teamName(match, "B")}</span>
    </span>
  );
}

export function MatchRow({ match, round, onDetail, showReferee }) {
  const names = refereeNames(match);
  const court = courtName(match);
  const scores = (match.gameScores || []).map((g) => `${g?.a ?? 0}-${g?.b ?? 0}`).join(", ");
  return (
    <li className="kit-item rf-row">
      <div>
        <div className="rf-tags">
          <span className="rf-code">{matchCode(match)}</span>
          <StatusTag map={MATCH_STATUS} value={match.status} />
          {court ? <Tag tone="info">{court}</Tag> : null}
          {scores ? <span className="kit-num">{scores}</span> : null}
        </div>
        <Teams match={match} />
        <div className="rf-note">
          {[match.tournament?.name, bracketText(match), poolText(match), roundText(match, round)]
            .filter(Boolean)
            .join(" · ")}
        </div>
        {showReferee ? (
          <div className="rf-note">
            {names.length ? `Trọng tài: ${names.join(", ")}` : "Chưa phân trọng tài"}
          </div>
        ) : null}
      </div>
      <div className="kit-row">
        <Button size="small" variant="outlined" color="inherit" onClick={() => onDetail(match._id)}>
          Chi tiết
        </Button>
        <Button
          size="small"
          variant="outlined"
          component={Link}
          to={consolePath(match._id)}
          startIcon={<Icon>scoreboard</Icon>}
        >
          Chấm điểm
        </Button>
      </div>
    </li>
  );
}

export function RowsLoading() {
  return (
    <ul className="kit-list" aria-busy="true">
      {[1, 2, 3, 4].map((n) => (
        <li className="kit-item" key={n}>
          <Skeleton width="25%" height={18} />
          <Skeleton width="60%" height={22} />
          <Skeleton width="45%" height={16} />
        </li>
      ))}
    </ul>
  );
}

export function MatchDetailDialog({ matchId, onClose, roundOf }) {
  const socket = useSocket();
  const {
    currentData: match,
    isFetching,
    error,
    refetch,
  } = useGetMatchQuery(matchId, { skip: !matchId });

  // Vào phòng của trận khi mở hộp thoại để tỉ số tự cập nhật
  useEffect(() => {
    if (!socket || !matchId) return undefined;
    socket.emit("match:join", { matchId });
    const onUpd = (payload) => {
      if (payload?.matchId === String(matchId)) refetch();
    };
    const events = ["match:patched", "score:updated", "status:updated", "winner:updated"];
    events.forEach((e) => socket.on(e, onUpd));
    return () => {
      socket.emit("match:leave", { matchId });
      events.forEach((e) => socket.off(e, onUpd));
    };
  }, [socket, matchId, refetch]);

  let body = null;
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
        Chưa tải được chi tiết trận. {errorText(error, "")}
      </Alert>
    );
  } else if (match) {
    const games = match.gameScores || [];
    const names = refereeNames(match);
    body = (
      <>
        <div className="rf-tags">
          <span className="rf-code">{matchCode(match)}</span>
          <StatusTag map={MATCH_STATUS} value={match.status} />
          <span className="rf-note">{match.tournament?.name}</span>
        </div>
        <div className="rf-result">
          {["A", "B"].map((side) => (
            <div key={side} data-win={match.winner === side || undefined}>
              <span className="kit-sub">Đội {side}</span>
              <strong>{teamName(match, side)}</strong>
              {match.winner === side ? <Tag tone="good">Thắng trận</Tag> : null}
            </div>
          ))}
        </div>
        {games.length ? (
          <table className="kit-table">
            <thead>
              <tr>
                <th>Ván</th>
                <th>Đội A</th>
                <th>Đội B</th>
              </tr>
            </thead>
            <tbody>
              {games.map((g, i) => (
                <tr key={g?._id || `van-${i + 1}`}>
                  <td>Ván {i + 1}</td>
                  <td className="kit-num">{g?.a ?? "—"}</td>
                  <td className="kit-num">{g?.b ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="kit-sub">Trận chưa có điểm.</p>
        )}
        <div style={{ margin: "16px 0" }}>
          <Facts
            rows={[
              ["Giai đoạn", bracketText(match) || "—"],
              [
                "Vị trí",
                [poolText(match), roundText(match, roundOf?.(match))].filter(Boolean).join(", ") ||
                  "—",
              ],
              ["Sân", courtName(match) || "Chưa gán sân"],
              ["Giờ dự kiến", fmtDateTime(match.scheduledAt)],
              ["Trọng tài", names.join(", ") || "Chưa phân"],
            ]}
          />
        </div>
        <Fold>
          <Facts rows={[["Mã nội bộ của trận", match._id]]} />
        </Fold>
      </>
    );
  } else if (isFetching) {
    body = (
      <div aria-busy="true">
        <Skeleton width="40%" height={20} />
        <Skeleton height={64} />
        <Skeleton width="70%" height={20} />
      </div>
    );
  }

  return (
    <Dialog open={Boolean(matchId)} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>Chi tiết trận</DialogTitle>
      <DialogContent>{body}</DialogContent>
      <DialogActions>
        <Button variant="outlined" color="inherit" onClick={onClose}>
          Đóng
        </Button>
        {match ? (
          <Button variant="contained" component={Link} to={consolePath(match._id)}>
            Chấm điểm trận này
          </Button>
        ) : null}
      </DialogActions>
    </Dialog>
  );
}
