// src/layouts/tournament/AdminBracketCourtManagerPage.jsx
/* eslint-disable react/prop-types */
// Điều phối sân của một giai đoạn: sân nào đang đấu gì, trận nào vào tiếp, hàng chờ còn những gì.
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { skipToken } from "@reduxjs/toolkit/query";
import Icon from "@mui/material/Icon";
import { toast } from "react-toastify";

import { Alert, Button, Skeleton } from "dreamspos/ui";
import { DataGrid } from "dreamspos/ui/DataGrid";
import {
  Empty,
  Facts,
  Fold,
  MATCH_STATUS,
  MoreMenu,
  PageTop,
  Section,
  Stats,
  StatusTag,
  Tag,
  confirmDialog,
  fmtDateTime,
  fmtTime,
} from "dreamspos/kit";
import DashboardLayout from "examples/LayoutContainers/DashboardLayout";
import DashboardNavbar from "examples/Navbars/DashboardNavbar";
import Footer from "examples/Footer";
import { useSocket } from "context/SocketContext";
import {
  useAdvanceCourtMatchListMutation,
  useAssignNextHttpMutation,
  useAssignSpecificHttpMutation,
  useBuildGroupsQueueMutation,
  useClearCourtMatchListMutation,
  useListMatchesQuery,
  useSetCourtMatchListMutation,
  useUpsertCourtsMutation,
} from "slices/adminCourtApiSlice";
import { useGetBracketQuery } from "slices/tournamentsApiSlice";
import { Teams } from "../match/MatchParts";
import { cleanCode, courtText, idOf, isSingles, poolNameOf, sideOf, singleCoder } from "../match/matchText";
import { CourtAssignDialog, CourtListDialog, CourtSetupDialog, matchText } from "./CourtDialogs";
import TournamentTabs from "./TournamentTabs";
import "../match/match.css";

const COURT_STATUS = {
  idle: { label: "Trống" },
  assigned: { label: "Đã gán trận", tone: "info" },
  live: { label: "Đang đấu", tone: "bad" },
  maintenance: { label: "Bảo trì", tone: "warn" },
};
const NOTICE = {
  success: { label: "Xong", tone: "good" },
  warning: { label: "Lưu ý", tone: "warn" },
  error: { label: "Lỗi", tone: "bad" },
  info: { label: "Tin" },
};
const OPEN = ["scheduled", "queued", "assigned", "live"];
const errText = (e, fallback) => e?.data?.message || fallback;
const POLL = { refetchOnMountOrArgChange: true, refetchOnFocus: true, refetchOnReconnect: true };

/* ── Gộp bản của máy chủ điều phối và bản của danh sách trận thành một dòng dùng chung ── */
const codeOf = (live, listed) =>
  [listed?.globalCode, listed?.code, live?.globalCode, live?.codeDisplay, live?.code]
    .map(cleanCode)
    .find(Boolean) || singleCoder.codeOf(listed || live);

// listedMap: các trận của giai đoạn, để ô chưa có đội nói được "Thắng trận V1-T3"
const toRow = (live, listed, listedMap) => {
  const m = { ...listed, ...live, seedA: listed?.seedA, seedB: listed?.seedB };
  const empty = isSingles(m) ? "Chưa có VĐV" : "Chưa có đội";
  const code = codeOf(live, listed);
  const coder = {
    ...singleCoder,
    codeOf: (x) => (x === m ? code : codeOf(null, x)),
    match: (id) => listedMap?.get(idOf(id)) || null,
  };
  const side = (s) => {
    const named = m[`pair${s}`] && m[`pair${s}Name`];
    return named ? { text: named, known: true } : sideOf(m, s, { coder, empty });
  };
  const sides = { A: side("A"), B: side("B") };
  return {
    id: idOf(m),
    raw: m,
    code,
    sides,
    names: { A: sides.A.text, B: sides.B.text },
    status: String(m.status || "").toLowerCase(),
    open: OPEN.includes(String(m.status || "").toLowerCase()),
    pool: poolNameOf(m),
    turn: Number.isFinite(m.rrRound) ? m.rrRound : null,
    finishedAt: m.finishedAt || m.endedAt || m.updatedAt || null,
  };
};
// Vòng trước xếp trước; vòng bảng đi theo lượt: T1 của mọi bảng rồi mới tới T2
const keyOf = (code) => {
  const hit = /^V(\d+)(?:-B(\d+))?-T(\d+)$/.exec(code);
  return hit ? [Number(hit[1]), Number(hit[3]), Number(hit[2] || 0)] : [999, 999, 999];
};
const byCode = (a, b) => {
  const x = keyOf(a.code);
  const y = keyOf(b.code);
  return x[0] - y[0] || x[1] - y[1] || x[2] - y[2];
};

export default function AdminBracketCourtManagerPage() {
  const { bracketId: bracket } = useParams();
  const socket = useSocket();
  const navigate = useNavigate();
  const { state, search } = useLocation();
  const params = new URLSearchParams(search || "");

  // Giải lấy từ chính giai đoạn; đường dẫn cũ có kèm mã giải thì dùng tạm trong lúc chờ
  const {
    data: info,
    error: infoError,
    isFetching: infoLoading,
    refetch: refetchInfo,
  } = useGetBracketQuery(bracket, { skip: !bracket });
  const tournamentId =
    idOf(info?.tournament) || state?.tournamentId || params.get("tournamentId") || params.get("t") || "";
  const bracketName = info?.name || state?.bracketName || "";
  const tournamentName = info?.tournament?.name || state?.tournamentName || "";

  const [courts, setCourts] = useState(null); // null: chưa nhận trạng thái
  const [liveMatches, setLiveMatches] = useState([]);
  const [notices, setNotices] = useState([]);
  const [setupOpen, setSetupOpen] = useState(false);
  const [listCourt, setListCourt] = useState(null);
  const [assignCourt, setAssignCourt] = useState(null);

  const [upsertCourts, { isLoading: savingCourts }] = useUpsertCourtsMutation();
  const [buildQueue, { isLoading: buildingQueue }] = useBuildGroupsQueueMutation();
  const [assignNext, { isLoading: assigningNext }] = useAssignNextHttpMutation();
  const [assignSpecific, { isLoading: assigning }] = useAssignSpecificHttpMutation();
  const [setCourtList, { isLoading: savingList }] = useSetCourtMatchListMutation();
  const [clearCourtList, { isLoading: clearingList }] = useClearCourtMatchListMutation();
  const [advanceCourt, { isLoading: advancing }] = useAdvanceCourtMatchListMutation();

  const ready = Boolean(bracket && tournamentId);
  const finishedQ = useListMatchesQuery(
    ready ? { tournamentId, bracket, status: "finished", limit: 500 } : skipToken,
    POLL
  );
  const allQ = useListMatchesQuery(ready ? { tournamentId, bracket, limit: 500 } : skipToken, POLL);
  const refetchFinished = finishedQ.refetch;
  const refetchAll = allQ.refetch;

  const askState = useCallback(
    () => socket?.emit?.("scheduler:requestState", { tournamentId, bracket }),
    [socket, tournamentId, bracket]
  );
  const reload = useCallback(() => {
    if (!ready) return;
    askState();
    refetchFinished();
    refetchAll();
  }, [ready, askState, refetchFinished, refetchAll]);

  /* ── Cập nhật trực tiếp ── */
  useEffect(() => {
    if (!socket || !ready) return undefined;
    const onState = (s) => {
      setCourts(s?.courts || []);
      setLiveMatches(s?.matches || []);
    };
    const onNotify = (msg) => {
      setNotices((prev) => [msg, ...prev].slice(0, 20));
      const show = toast[msg?.level] || toast.info;
      if (msg?.message) show(msg.message);
    };
    const onUpdate = () => {
      askState();
      refetchAll();
    };
    const join = () => {
      socket.emit("scheduler:join", { tournamentId, bracket });
      askState();
    };
    socket.on("scheduler:state", onState);
    socket.on("scheduler:notify", onNotify);
    socket.on("match:finish", reload);
    socket.on("match:update", onUpdate);
    join();
    refetchFinished();
    refetchAll();
    const timer = setInterval(reload, 60000);
    return () => {
      clearInterval(timer);
      socket.emit("scheduler:leave", { tournamentId, bracket });
      socket.off("scheduler:state", onState);
      socket.off("scheduler:notify", onNotify);
      socket.off("match:finish", reload);
      socket.off("match:update", onUpdate);
    };
  }, [socket, ready, tournamentId, bracket, askState, reload, refetchFinished, refetchAll]);

  /* ── Dữ liệu đã gộp ── */
  const listed = useMemo(
    () => new Map([...(finishedQ.data || []), ...(allQ.data || [])].map((m) => [idOf(m), m])),
    [finishedQ.data, allQ.data]
  );
  const queue = useMemo(
    () => liveMatches.map((m) => toRow(m, listed.get(idOf(m)), listed)),
    [liveMatches, listed]
  );
  const rows = useMemo(() => {
    const map = new Map([...listed].map(([id, m]) => [id, toRow(null, m, listed)]));
    queue.forEach((r) => map.set(r.id, r));
    return [...map.values()].sort(byCode);
  }, [listed, queue]);
  const rowById = useMemo(() => new Map(rows.map((r) => [r.id, r])), [rows]);
  const finished = useMemo(
    () =>
      rows
        .filter((r) => r.status === "finished")
        .sort((a, b) => new Date(b.finishedAt || 0) - new Date(a.finishedAt || 0)),
    [rows]
  );

  const courtList = courts || [];
  const courtName = new Map(courtList.map((c) => [idOf(c), c.name]));
  const courtOf = (r) => courtText(r.raw) || courtName.get(idOf(r.raw.court)) || r.raw.courtName || "";
  const withCourt = (r) => ({ ...r, court: courtOf(r) });
  const currentOf = (c) => {
    const id = idOf(c?.currentMatchObj || c?.currentMatch);
    if (!id) return null;
    return rowById.get(id) || (c.currentMatchObj ? toRow(c.currentMatchObj) : null);
  };
  const statusOfCourt = (c) => {
    if (c?.status) return c.status;
    const m = currentOf(c);
    if (!m) return "idle";
    return m.status === "live" ? "live" : "assigned";
  };
  const pendingOf = (c) => {
    const now = idOf(c?.currentMatch);
    return (c?.manualAssignment?.items || [])
      .filter((it) => it?.state === "pending")
      .map((it) => ({ id: idOf(it.match) || idOf(it.matchId), match: it.match }))
      .filter((it) => it.id && it.id !== now);
  };
  const nextOf = (c) => {
    const pending = pendingOf(c).map((it) => rowById.get(it.id) || (it.match && toRow(it.match)));
    const first = c?.nextMatch ? rowById.get(idOf(c.nextMatch)) || toRow(c.nextMatch) : null;
    return (first ? [first] : pending).filter(Boolean).slice(0, 2);
  };
  // Vì sao không thể đưa trận này vào sân
  const blockOf = (r, court) => {
    const here = idOf(court);
    const reserved = idOf(r.raw.manualAssignmentCourtId);
    if (reserved && reserved !== here)
      return `Đã nằm trong danh sách của ${r.raw.manualAssignmentCourtName || "sân khác"}`;
    const at = idOf(r.raw.court);
    if (at && at !== here && ["assigned", "live"].includes(r.status))
      return `Đang ở ${courtOf(r) || "sân khác"}`;
    return "";
  };

  /* ── Thao tác ── */
  const run = async (job, done, fail) => {
    try {
      const res = await job();
      toast.success(typeof done === "function" ? done(res) : done);
      return true;
    } catch (e) {
      toast.error(errText(e, fail));
      return false;
    } finally {
      askState();
    }
  };
  const saveCourts = async (body) => {
    const ok = await run(
      () => upsertCourts({ tournamentId, bracket, ...body }).unwrap(),
      body.autoAssign ? "Đã lưu sân và gán trận vào sân trống" : "Đã lưu danh sách sân",
      "Chưa lưu được danh sách sân"
    );
    if (ok) setSetupOpen(false);
  };
  const handleBuild = () =>
    run(
      () => buildQueue({ tournamentId, bracket }).unwrap(),
      (res) => `Đã xếp ${res?.totalQueued ?? 0} trận vào hàng chờ`,
      "Chưa xếp được hàng chờ"
    );
  const handleNext = async (c) => {
    try {
      const res = await assignNext({ tournamentId, courtId: idOf(c), bracket }).unwrap();
      if (res?.match) toast.success(`Đã gán trận kế tiếp vào ${c.name}`);
      else toast.info("Không có trận nào sẵn sàng. Bấm Xếp hàng chờ rồi thử lại.");
    } catch (e) {
      toast.error(errText(e, "Chưa gán được trận kế tiếp"));
    } finally {
      askState();
    }
  };
  const saveAssign = async (matchId) => {
    const ok = await run(
      () =>
        assignSpecific({
          tournamentId,
          bracket,
          courtId: idOf(assignCourt),
          matchId,
          replace: true,
        }).unwrap(),
      `Đã gán trận vào ${assignCourt.name}`,
      "Chưa gán được trận"
    );
    if (ok) setAssignCourt(null);
  };
  const saveList = async (matchIds) => {
    const ok = await run(
      () =>
        setCourtList({ tournamentId, courtId: idOf(listCourt), bracket, matchIds }).unwrap(),
      `Đã lưu danh sách trận của ${listCourt.name}`,
      "Chưa lưu được danh sách trận"
    );
    if (ok) setListCourt(null);
  };
  const handleClearList = async (c) => {
    const yes = await confirmDialog({
      title: `Xoá danh sách trận của ${c.name}?`,
      text: "Các trận trong danh sách trở về hàng chờ chung. Trận đang ở trên sân không đổi.",
      confirm: "Xoá danh sách",
      danger: true,
    });
    if (!yes) return;
    const ok = await run(
      () => clearCourtList({ tournamentId, courtId: idOf(c), bracket }).unwrap(),
      `Đã xoá danh sách trận của ${c.name}`,
      "Chưa xoá được danh sách trận"
    );
    if (ok) setListCourt(null);
  };
  const handleSkip = async (c) => {
    const now = currentOf(c);
    const yes = await confirmDialog({
      title: `Bỏ qua trận ${now?.code || "hiện tại"} ở ${c.name}?`,
      text: "Trận rời khỏi sân và sân nhận trận kế tiếp.",
      items: now ? [matchText(now)] : undefined,
      confirm: "Sang trận kế",
      danger: now?.status === "live",
    });
    if (!yes) return;
    run(
      () =>
        advanceCourt({
          tournamentId,
          courtId: idOf(c),
          bracket,
          action: "skip_current",
        }).unwrap(),
      `${c.name} đã sang trận kế tiếp`,
      "Chưa chuyển được sang trận kế"
    );
  };
  const handleReset = async () => {
    const busy = courtList.filter((c) => c.currentMatch).length;
    const yes = await confirmDialog({
      title: "Gỡ hết trận khỏi sân và xếp lại?",
      text: "Mọi sân của giai đoạn bị gỡ trận và xoá danh sách trận riêng, sau đó hệ thống xếp lại hàng chờ và gán lại từ đầu.",
      items: busy ? [`${busy} sân đang có trận`] : undefined,
      confirm: "Gỡ và xếp lại",
      danger: true,
    });
    if (!yes) return;
    socket?.emit?.("scheduler:resetAll", { tournamentId, bracket });
    toast.info("Đã gửi lệnh xếp lại, danh sách sân sẽ tự cập nhật");
    reload();
  };

  /* ── Hiển thị ── */
  const openMatch = (p) => navigate(`/admin/matches/${p.row.id}`);
  const hasPool = rows.some((r) => r.pool);
  const hasTurn = rows.some((r) => r.turn !== null);
  const teamsCol = {
    field: "teams",
    headerName: "Hai đội",
    flex: 1,
    minWidth: 260,
    valueGetter: (p) => `${p.row.names.A} ${p.row.names.B}`,
    renderCell: (p) => (
      <span className="md-teams">
        <Teams m={p.row.raw} names={p.row.sides} />
      </span>
    ),
  };
  const codeCol = {
    field: "code",
    headerName: "Mã trận",
    width: 110,
    renderCell: (p) => <strong>{p.row.code}</strong>,
  };
  const courtCol = {
    field: "court",
    headerName: "Sân",
    width: 130,
    valueGetter: (p) => courtOf(p.row),
    renderCell: (p) => courtOf(p.row) || "—",
  };
  const groupCols = [
    hasPool && { field: "pool", headerName: "Bảng", width: 90 },
    hasTurn && { field: "turn", headerName: "Lượt", width: 80 },
  ].filter(Boolean);
  const queueCols = [
    {
      field: "queueOrder",
      headerName: "Thứ tự",
      width: 90,
      valueGetter: (p) => p.row.raw.queueOrder ?? null,
      renderCell: (p) => p.row.raw.queueOrder ?? "—",
    },
    codeCol,
    teamsCol,
    ...groupCols,
    courtCol,
    {
      field: "status",
      headerName: "Trạng thái",
      width: 130,
      renderCell: (p) => <StatusTag map={MATCH_STATUS} value={p.row.status} />,
    },
  ];
  const doneCols = [
    codeCol,
    teamsCol,
    ...groupCols,
    courtCol,
    {
      field: "finishedAt",
      headerName: "Kết thúc",
      width: 160,
      renderCell: (p) => fmtDateTime(p.row.finishedAt),
    },
  ];

  const count = (key) => courtList.filter((c) => statusOfCourt(c) === key).length;
  const waiting = queue.filter((r) => ["scheduled", "queued"].includes(r.status)).length;

  let body;
  if (!tournamentId && infoLoading) {
    body = (
      <Section>
        <div aria-busy="true">
          <Skeleton height={60} />
          <Skeleton height={60} />
        </div>
      </Section>
    );
  } else if (!tournamentId) {
    body = (
      <Section>
        <Empty
          icon="wrong_location"
          title="Không tìm thấy giai đoạn này"
          text={`Giai đoạn có thể đã bị xoá hoặc đường dẫn sai. ${errText(infoError, "")}`}
          action={
            <span className="kit-row">
              <Button variant="outlined" color="inherit" onClick={refetchInfo}>
                Tải lại
              </Button>
              <Button variant="contained" component={Link} to="/admin/tournaments">
                Về danh sách giải
              </Button>
            </span>
          }
        />
      </Section>
    );
  } else {
    body = (
      <>
        {courtList.length ? (
          <Stats
            items={[
              { label: "Đang đấu", value: count("live"), tone: count("live") ? "bad" : undefined },
              { label: "Đã gán, chờ đấu", value: count("assigned") },
              { label: "Sân trống", value: count("idle"), tone: count("idle") ? "warn" : undefined },
              { label: "Trận chưa lên sân", value: waiting },
            ]}
          />
        ) : null}

        <Section
          flush
          title="Sân"
          desc={courtList.length ? `${courtList.length} sân, tự cập nhật` : undefined}
          actions={
            courtList.length ? (
              <Button
                variant="outlined"
                color="inherit"
                startIcon={<Icon>tune</Icon>}
                onClick={() => setSetupOpen(true)}
              >
                Thiết lập sân
              </Button>
            ) : null
          }
        >
          {courts === null ? (
            <div className="md-note" aria-busy="true">
              <Skeleton height={48} />
              <Skeleton height={48} />
            </div>
          ) : null}
          {courts && !courts.length ? (
            <Empty
              icon="grid_view"
              title="Giai đoạn này chưa có sân"
              text="Khai báo các sân dùng cho giai đoạn, sau đó gán trận cho từng sân."
              action={
                <Button variant="contained" onClick={() => setSetupOpen(true)}>
                  Thiết lập sân
                </Button>
              }
            />
          ) : null}
          {courtList.length ? (
            <ul className="kit-list">
              {courtList.map((c) => {
                const now = currentOf(c);
                const next = nextOf(c);
                const st = statusOfCourt(c);
                return (
                  <li className="kit-item md-item md-court" key={idOf(c)}>
                    <div className="md-code">
                      <strong>{c.name}</strong>
                      <StatusTag map={COURT_STATUS} value={st} />
                    </div>
                    {now ? (
                      <Link
                        className="md-teams"
                        to={`/admin/matches/${now.id}`}
                        title="Mở trang chi tiết trận"
                      >
                        <span className="kit-sub">
                          Trận {now.code}
                          {now.pool ? `, bảng ${now.pool}` : ""}
                          {now.turn !== null ? `, lượt ${now.turn}` : ""}
                        </span>
                        <Teams m={now.raw} names={now.sides} />
                      </Link>
                    ) : (
                      <span className="kit-sub">Chưa có trận trên sân</span>
                    )}
                    <div className="md-info kit-sub">
                      {next.length ? (
                        next.map((r, i) => (
                          <div key={r.id}>
                            {i ? "Sau đó" : "Kế tiếp"} {matchText(r)}
                          </div>
                        ))
                      ) : (
                        <div>Chưa chọn trước trận kế tiếp</div>
                      )}
                      {c.listEnabled ? (
                        <div>
                          <Tag tone="info">Danh sách riêng còn {c.remainingCount || 0} trận</Tag>
                        </div>
                      ) : null}
                    </div>
                    <div className="md-do">
                      {st === "idle" ? (
                        <Button
                          size="small"
                          variant="outlined"
                          onClick={() => handleNext(c)}
                          disabled={assigningNext}
                        >
                          Gán trận kế tiếp
                        </Button>
                      ) : null}
                      {now ? (
                        <Button
                          size="small"
                          variant="outlined"
                          color="inherit"
                          onClick={() => handleSkip(c)}
                          disabled={advancing}
                        >
                          Sang trận kế
                        </Button>
                      ) : null}
                      <MoreMenu
                        label={`Thao tác khác với ${c.name}`}
                        items={[
                          {
                            label: now ? "Đổi trận trên sân" : "Chọn trận vào sân",
                            icon: "swap_horiz",
                            onClick: () => setAssignCourt(c),
                          },
                          {
                            label: c.listEnabled ? "Sửa danh sách trận" : "Chọn danh sách trận",
                            icon: "playlist_add",
                            onClick: () => setListCourt(c),
                          },
                          "-",
                          {
                            label: "Xoá danh sách trận",
                            icon: "playlist_remove",
                            danger: true,
                            disabled: !c.listEnabled || clearingList,
                            hint: c.listEnabled ? undefined : "Sân chưa có danh sách riêng",
                            onClick: () => handleClearList(c),
                          },
                        ]}
                      />
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : null}
        </Section>

        <Section
          flush
          title="Hàng chờ"
          desc="Vòng bảng xếp theo lượt: trận 1 của mọi bảng, rồi trận 2. VĐV đang trên sân không bị gọi trùng."
          actions={
            <Button
              variant="outlined"
              color="inherit"
              startIcon={<Icon>queue_play_next</Icon>}
              onClick={handleBuild}
              disabled={buildingQueue}
            >
              {buildingQueue ? "Đang xếp" : "Xếp hàng chờ"}
            </Button>
          }
        >
          {queue.length ? (
            <DataGrid
              autoHeight
              rows={queue}
              columns={queueCols}
              pageSizeOptions={[10, 25, 50]}
              initialState={{ pagination: { paginationModel: { pageSize: 25 } } }}
              onRowClick={openMatch}
            />
          ) : (
            <Empty
              icon="hourglass_empty"
              title="Chưa có trận nào chờ"
              text="Tạo trận cho giai đoạn, rồi bấm Xếp hàng chờ."
            />
          )}
        </Section>

        <Section flush title="Trận đã kết thúc" desc={`${finished.length} trận, mới nhất ở trên`}>
          {finishedQ.error ? (
            <div className="md-note">
              <Alert
                severity="error"
                action={
                  <Button size="small" onClick={reload}>
                    Tải lại
                  </Button>
                }
              >
                Chưa tải được các trận đã kết thúc. {errText(finishedQ.error, "")}
              </Alert>
            </div>
          ) : null}
          {!finishedQ.error && finished.length ? (
            <DataGrid
              autoHeight
              rows={finished}
              columns={doneCols}
              pageSizeOptions={[10, 25, 50]}
              initialState={{ pagination: { paginationModel: { pageSize: 25 } } }}
              onRowClick={openMatch}
            />
          ) : null}
          {!finishedQ.error && !finished.length ? (
            <p className="md-note">Chưa có trận nào kết thúc.</p>
          ) : null}
        </Section>

        {notices.length ? (
          <Section title="Thông báo gần đây">
            <ul className="md-notices">
              {notices.map((n, i) => (
                // eslint-disable-next-line react/no-array-index-key
                <li key={i}>
                  <span className="kit-sub">{fmtTime(n.at)}</span>
                  <StatusTag map={NOTICE} value={n.level || "info"} />
                  <span>{n.message}</span>
                </li>
              ))}
            </ul>
          </Section>
        ) : null}

        <Fold>
          <Facts
            rows={[
              ["Mã giai đoạn", bracket],
              ["Mã giải", tournamentId],
            ]}
          />
        </Fold>
      </>
    );
  }

  const selectable = rows.map(withCourt);
  const stageOf = [bracketName && `Giai đoạn ${bracketName}`, tournamentName].filter(Boolean);
  return (
    <DashboardLayout>
      <DashboardNavbar />
      <PageTop
        desc={stageOf.join(", ") || undefined}
        back={
          tournamentId
            ? { to: `/admin/tournaments/${tournamentId}/brackets`, label: "Các giai đoạn" }
            : "/admin/tournaments"
        }
        actions={
          tournamentId ? (
            <>
              <Button
                variant="outlined"
                color="inherit"
                startIcon={<Icon>refresh</Icon>}
                onClick={reload}
              >
                Tải lại
              </Button>
              <MoreMenu
                items={[
                  {
                    label: "Gỡ hết trận và xếp lại",
                    icon: "restart_alt",
                    danger: true,
                    disabled: !courtList.length,
                    hint: courtList.length ? undefined : "Giai đoạn chưa có sân",
                    onClick: handleReset,
                  },
                ]}
              />
            </>
          ) : null
        }
      />
      {tournamentId ? <TournamentTabs id={tournamentId} active="brackets" /> : null}
      <div className="kit-stack">{body}</div>
      <CourtSetupDialog
        open={setupOpen}
        courts={courtList}
        saving={savingCourts}
        onClose={() => setSetupOpen(false)}
        onSave={saveCourts}
      />
      <CourtListDialog
        court={listCourt}
        current={currentOf(listCourt)}
        initial={pendingOf(listCourt).map((it) => it.id)}
        matches={selectable}
        saving={savingList}
        blockOf={blockOf}
        onClose={() => setListCourt(null)}
        onClear={handleClearList}
        onSave={saveList}
      />
      <CourtAssignDialog
        court={assignCourt}
        current={currentOf(assignCourt)}
        matches={selectable}
        saving={assigning}
        blockOf={blockOf}
        onClose={() => setAssignCourt(null)}
        onSave={saveAssign}
      />
      <Footer />
    </DashboardLayout>
  );
}
