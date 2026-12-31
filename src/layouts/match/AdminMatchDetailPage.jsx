// src/layouts/match/AdminMatchDetailPage.jsx
import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import Icon from "@mui/material/Icon";
import { toast } from "react-toastify";

import { Alert, Button, Skeleton } from "dreamspos/ui";
import {
  BRACKET_TYPE,
  Facts,
  Fold,
  MATCH_STATUS,
  PageTop,
  Section,
  Segments,
  StatusTag,
  SwitchRow,
  Tag,
  confirmDialog,
  fmtDateTime,
  statusOf,
} from "dreamspos/kit";
import DashboardLayout from "examples/LayoutContainers/DashboardLayout";
import DashboardNavbar from "examples/Navbars/DashboardNavbar";
import Footer from "examples/Footer";
import { useSocket } from "../../context/SocketContext";
import {
  useApplyMatchRatingMutation,
  useGetMatchAdminQuery,
  useGetMatchLogsQuery,
  useGetMatchRatingChangesQuery,
} from "../../slices/matchesApiSlice";
import AdminMatchLogsPanel from "./AdminMatchLogsPanel";
import AdminMatchRatingPanel from "./AdminMatchRatingPanel";
import { MatchBoard, winnerText } from "./MatchParts";
import {
  courtText,
  idOf,
  isSingles,
  poolNameOf,
  refereeText,
  rulesText,
  sideOf,
  singleCoder,
} from "./matchText";
import "./match.css";

const STATUS = { ...MATCH_STATUS, canceled: { label: "Đã huỷ" }, cancelled: { label: "Đã huỷ" } };
const errText = (e) => e?.data?.message || "";

function useConnected(socket) {
  const [on, setOn] = useState(Boolean(socket?.connected));
  useEffect(() => {
    if (!socket) return undefined;
    const sync = () => setOn(Boolean(socket.connected));
    sync();
    socket.on?.("connect", sync);
    socket.on?.("disconnect", sync);
    return () => {
      socket.off?.("connect", sync);
      socket.off?.("disconnect", sync);
    };
  }, [socket]);
  return on;
}

export default function AdminMatchDetailPage() {
  const { id } = useParams();
  const socket = useSocket();
  const connected = useConnected(socket);
  const [tab, setTab] = useState("logs");
  const [auto, setAuto] = useState(true);

  const { currentData: match, error, refetch: refetchMatch } = useGetMatchAdminQuery(id);
  const {
    currentData: logs,
    error: logsError,
    refetch: refetchLogs,
  } = useGetMatchLogsQuery(id, { pollingInterval: auto ? 4000 : 0 });
  const {
    currentData: ratingRows,
    error: ratingError,
    refetch: refetchRating,
  } = useGetMatchRatingChangesQuery(id, { pollingInterval: auto ? 6000 : 0 });
  const [applyRating, { isLoading: applying }] = useApplyMatchRatingMutation();

  const reload = useCallback(() => {
    refetchMatch();
    refetchLogs();
    refetchRating();
  }, [refetchMatch, refetchLogs, refetchRating]);

  /* ===== Cập nhật trực tiếp ===== */
  useEffect(() => {
    if (!socket || !id) return undefined;
    socket.emit?.("match:subscribe", { matchId: id });
    const onLog = () => refetchLogs();
    const onRatingUpdated = () => {
      refetchMatch();
      refetchRating();
    };
    socket.on?.("match:snapshot", reload);
    socket.on?.("match:log", onLog);
    socket.on?.("rating:updated", onRatingUpdated);
    return () => {
      socket.emit?.("match:unsubscribe", { matchId: id });
      socket.off?.("match:snapshot", reload);
      socket.off?.("match:log", onLog);
      socket.off?.("rating:updated", onRatingUpdated);
    };
  }, [socket, id, reload, refetchMatch, refetchLogs, refetchRating]);

  const empty = isSingles(match) ? "Chưa có VĐV" : "Chưa có đội";
  const names = {
    A: sideOf(match, "A", { coder: singleCoder, empty }),
    B: sideOf(match, "B", { coder: singleCoder, empty }),
  };
  const code = match ? singleCoder.codeOf(match) : "";
  const finished = match?.status === "finished";
  const canApply = Boolean(finished && !match.ratingApplied && match.pairA && match.pairB);

  const handleApply = async () => {
    const ok = await confirmDialog({
      title: `Tính điểm trình cho trận ${code}?`,
      text: "Hệ thống cộng hoặc trừ điểm trình của các VĐV theo kết quả trận. Trang này không có nút hoàn lại.",
      items: [`${names.A.text} gặp ${names.B.text}`, `Bên thắng: ${winnerText(match, names)}`],
      confirm: "Tính điểm trình",
    });
    if (!ok) return;
    try {
      await applyRating(id).unwrap();
      toast.success("Đã tính điểm trình cho trận này");
      refetchMatch();
      refetchRating();
    } catch (e) {
      toast.error(errText(e) || "Chưa tính được điểm trình. Thử lại sau.");
    }
  };

  let ratingState;
  if (match?.ratingApplied)
    ratingState = match.ratingAppliedAt ? `Đã tính lúc ${fmtDateTime(match.ratingAppliedAt)}` : "Đã tính";
  else if (!finished) ratingState = "Tính được sau khi trận kết thúc";
  else if (!canApply) ratingState = "Không tính vì trận thiếu đội";
  else ratingState = "Chưa tính";

  const panelError = tab === "logs" ? logsError : ratingError;
  const panelData = tab === "logs" ? logs : ratingRows;
  const pool = poolNameOf(match);

  let body;
  if (!match && error) {
    body = (
      <Alert
        severity="error"
        action={
          <Button size="small" onClick={reload}>
            Tải lại
          </Button>
        }
      >
        {error.status === 404
          ? "Không tìm thấy trận này. Có thể trận đã bị xoá hoặc đường dẫn sai."
          : `Chưa tải được trận này. ${errText(error)}`}
      </Alert>
    );
  } else if (!match) {
    body = (
      <Section>
        <div aria-busy="true">
          <Skeleton height={90} />
          <Skeleton height={140} />
        </div>
      </Section>
    );
  } else {
    const stageType = match.bracket?.type && statusOf(BRACKET_TYPE, match.bracket.type).label;
    body = (
      <>
        <Section
          title={
            <span className="kit-row">
              <StatusTag map={STATUS} value={match.status} />
              {match.ratingApplied ? <Tag tone="good">Đã tính điểm trình</Tag> : null}
              <Tag tone={connected ? "good" : "warn"}>
                {connected ? "Đang cập nhật trực tiếp" : "Mất kết nối trực tiếp"}
              </Tag>
            </span>
          }
        >
          <div className="kit-stack">
            <MatchBoard m={match} names={names} />
            <Facts
              rows={[
                ["Bên thắng", winnerText(match, names)],
                ["Trọng tài", refereeText(match) || "Chưa phân"],
                ["Sân", courtText(match) || "Chưa gán"],
                match.courtCluster && [
                  "Cụm sân",
                  match.courtCluster === "Main" ? "Cụm mặc định" : match.courtCluster,
                ],
                ["Giờ dự kiến", fmtDateTime(match.scheduledAt)],
                ["Bắt đầu", fmtDateTime(match.startedAt)],
                ["Kết thúc", fmtDateTime(match.finishedAt)],
                ["Luật đấu", rulesText(match.rules) || "Chưa đặt"],
                [
                  "Giải",
                  match.tournament?._id ? (
                    <Link
                      key="t"
                      className="kit-link"
                      to={`/admin/tournaments/${match.tournament._id}/matches`}
                    >
                      {match.tournament.name || "Chưa đặt tên"}
                    </Link>
                  ) : (
                    "—"
                  ),
                ],
                [
                  "Giai đoạn",
                  [match.bracket?.name, stageType, pool && `bảng ${pool}`]
                    .filter((x, i, a) => x && a.indexOf(x) === i)
                    .join(", ") || "—",
                ],
                ["Điểm trình", ratingState],
                typeof match.ratingDelta === "number" &&
                  match.ratingApplied && [
                    "Thay đổi trung bình",
                    match.ratingDelta.toFixed(4),
                  ],
              ].filter(Boolean)}
            />
            <Fold>
              <Facts
                rows={[
                  ["Mã trận trong hệ thống", idOf(match)],
                  ["Vòng trong giai đoạn", String(match.round ?? "—")],
                  ["Trận thứ", Number.isFinite(match.order) ? String(match.order + 1) : "—"],
                  match.labelKey && ["Nhãn nội bộ", match.labelKey],
                ].filter(Boolean)}
              />
            </Fold>
          </div>
        </Section>

        <Section
          flush
          title="Theo dõi trận"
          actions={
            <Segments
              label="Nội dung"
              value={tab}
              onChange={setTab}
              options={[
                { value: "logs", label: "Diễn biến", count: logs?.length },
                { value: "rating", label: "Điểm trình", count: ratingRows?.length },
              ]}
            />
          }
        >
          <div className="md-auto">
            <SwitchRow
              label="Tự cập nhật"
              hint="Nạp lại vài giây một lần. Tắt khi cần đọc kỹ một dòng."
              checked={auto}
              onChange={setAuto}
            />
          </div>
          {panelError && !panelData ? (
            <div className="md-note">
              <Alert
                severity="error"
                action={
                  <Button size="small" onClick={tab === "logs" ? refetchLogs : refetchRating}>
                    Tải lại
                  </Button>
                }
              >
                Chưa tải được {tab === "logs" ? "diễn biến trận" : "thay đổi điểm trình"}.{" "}
                {errText(panelError)}
              </Alert>
            </div>
          ) : null}
          {!(panelError && !panelData) && tab === "logs" ? (
            <AdminMatchLogsPanel logs={logs} names={names} />
          ) : null}
          {!(panelError && !panelData) && tab === "rating" ? (
            <AdminMatchRatingPanel rows={ratingRows} />
          ) : null}
        </Section>
      </>
    );
  }

  return (
    <DashboardLayout>
      <DashboardNavbar />
      <PageTop
        title={code ? `Trận ${code}` : undefined}
        desc={match?.tournament?.name}
        back="/admin/matches"
        actions={
          <>
            <Button
              variant="outlined"
              color="inherit"
              startIcon={<Icon>refresh</Icon>}
              onClick={reload}
            >
              Tải lại
            </Button>
            {match && !match.ratingApplied ? (
              <Button
                variant="contained"
                startIcon={<Icon>bolt</Icon>}
                onClick={handleApply}
                disabled={!canApply || applying}
                title={canApply ? undefined : ratingState}
              >
                {applying ? "Đang tính" : "Tính điểm trình"}
              </Button>
            ) : null}
          </>
        }
      />
      <div className="kit-stack">{body}</div>
      <Footer />
    </DashboardLayout>
  );
}
