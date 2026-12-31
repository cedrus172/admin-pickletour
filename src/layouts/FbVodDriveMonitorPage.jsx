/* eslint-disable react/prop-types */
import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "react-toastify";
import { Alert, Button, CircularProgress } from "dreamspos/ui";
import {
  Empty,
  FilterBar,
  Fold,
  MoreMenu,
  PageTop,
  Pick,
  SearchBox,
  Section,
  Stats,
  Tag,
  confirmDialog,
  fmtDateTime,
  fmtNumber,
  fmtRelative,
} from "dreamspos/kit";
import DashboardLayout from "examples/LayoutContainers/DashboardLayout";
import DashboardNavbar from "examples/Navbars/DashboardNavbar";
import Footer from "examples/Footer";
import { useSocket } from "context/SocketContext";
import useInfinitePagedQuery from "hooks/useInfinitePagedQuery";
import useInfiniteScrollSentinel from "hooks/useInfiniteScrollSentinel";
import {
  useEnsureFbVodDriveExportMutation,
  useForceLiveRecordingExportMutation,
  useLazyGetFbVodDriveMonitorQuery,
  useRetryLiveRecordingExportMutation,
} from "slices/liveApiSlice";
import { Health, LoadError, LoadingRows, OutLink, copyText, errText, viFb } from "./liveShared";

const PAGE_SIZE = 0;
const STATE = {
  missing_fallback: {
    label: "Chưa chép",
    tone: "warn",
    note: "Chưa có bản lưu trên Drive. Bấm Chép sang Drive.",
  },
  failed: { label: "Chép lỗi", tone: "bad", note: "Bấm Chạy lại để thử lần nữa." },
  waiting_facebook_vod: {
    label: "Chờ Facebook",
    tone: "info",
    note: "Facebook chưa xử lý xong video, hệ thống sẽ tự thử lại.",
  },
  exporting: { label: "Đang chép", tone: "info", note: "Đang làm hoặc chờ tới lượt." },
  ready: { label: "Đã có trên Drive", tone: "good", note: "" },
};
const RANGE_OPTIONS = [
  { value: "7d", label: "7 ngày qua" },
  { value: "30d", label: "30 ngày qua" },
  { value: "all", label: "Từ trước tới nay" },
];
const STATUS_OPTIONS = [
  { value: "all", label: "Tất cả" },
  ...["missing_fallback", "failed", "waiting_facebook_vod", "exporting", "ready"].map((value) => ({
    value,
    label: STATE[value].label,
  })),
];
// Bước đang chạy, máy chủ trả bằng mã tiếng Anh
const STAGE = {
  queued: "Đang chờ tới lượt",
  queued_retry: "Chờ chạy lại",
  downloading: "Đang tải video từ Facebook",
  merging: "Đang ghép video",
  uploading: "Đang đưa lên Drive",
  uploading_drive: "Đang đưa lên Drive",
  delayed_until_window: "Chờ tới khung giờ đêm",
  awaiting_queue_sync: "Đang xếp hàng",
  stale_no_job: "Bị kẹt, cần chạy lại",
  worker_offline: "Máy xử lý video đang tắt",
};

function Row({ row, busy, working, actions, main }) {
  const st = STATE[row.state] || { label: row.stateLabel || "Chưa rõ", tone: "default", note: "" };
  const stage =
    row.state === "ready"
      ? ""
      : STAGE[String(row.pipelineStage || "").toLowerCase()] ||
        (st.note ? "" : String(row.pipelineDetail || "").replace(/\.$/, ""));
  const names =
    !row.participantsLabel || row.participantsLabel === "Unknown match"
      ? "Trận chưa rõ tên đội"
      : row.participantsLabel;
  const court = String(row.courtLabel || "").replace(/^Court\b/, "Sân");
  const place = [row.tournamentName, row.bracketName, court].filter(Boolean).join(", ");
  return (
    <li className="kit-item lv-row4">
      <div>
        <div className="lv-name">{names}</div>
        <div className="kit-sub">
          Trận {row.matchCode || "chưa có mã"}
          {place ? `, ${place}` : ""}
        </div>
      </div>
      <div>
        <Tag tone={st.tone}>{st.label}</Tag>
        {row.lastError ? <div className="lv-err">{viFb(row.lastError)}</div> : null}
        {stage || st.note ? <div className="kit-sub">{stage ? `${stage}.` : st.note}</div> : null}
        {row.state !== "ready" && row.nextAttemptAt ? (
          <div className="kit-sub">
            Thử lại lúc {fmtDateTime(row.nextAttemptAt)}
            {row.deadlineAt ? `, bỏ cuộc sau ${fmtDateTime(row.deadlineAt)}` : ""}
          </div>
        ) : null}
      </div>
      <div>
        <div className="kit-sub">
          {row.facebook?.endedAt ? `Phát xong ${fmtDateTime(row.facebook.endedAt)}` : "Chưa rõ giờ phát xong"}
        </div>
        <div className="kit-sub">Cập nhật {fmtRelative(row.updatedAt)}</div>
        <div className="kit-row" style={{ gap: "2px 14px" }}>
          <OutLink href={row.facebook?.watchUrl}>Facebook</OutLink>
          <OutLink href={row.playbackUrl}>Xem lại</OutLink>
          <OutLink href={row.drivePreviewUrl}>Drive</OutLink>
        </div>
      </div>
      <div className="lv-do">
        {main ? (
          <Button size="small" variant="outlined" color="inherit" disabled={busy} onClick={main.onClick}>
            {working ? "Đang gửi…" : main.label}
          </Button>
        ) : null}
        <MoreMenu label={`Thao tác khác với trận ${row.matchCode || ""}`} items={actions} />
      </div>
    </li>
  );
}

export default function FbVodDriveMonitorPage() {
  const socket = useSocket();
  const [socketOn, setSocketOn] = useState(Boolean(socket?.connected));
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [range, setRange] = useState("7d");
  const deferredSearch = useDeferredValue(search);
  const [ensuringMatchId, setEnsuringMatchId] = useState(null);
  const [retryingRecordingId, setRetryingRecordingId] = useState(null);
  const [forcingRecordingId, setForcingRecordingId] = useState(null);
  const realtimeTimerRef = useRef(null);
  const lastRealtimeRefetchAtRef = useRef(0);
  const [triggerMonitorQuery] = useLazyGetFbVodDriveMonitorQuery();

  const queryArgs = useMemo(
    () => ({
      range,
      status: statusFilter,
      q: deferredSearch.trim(),
    }),
    [deferredSearch, range, statusFilter]
  );

  const {
    rows,
    summary,
    count: total,
    error: queryError,
    hasMore,
    isInitialLoading,
    isLoadingMore,
    isRefreshing,
    loadMore,
    refresh,
  } = useInfinitePagedQuery({
    trigger: triggerMonitorQuery,
    baseArgs: queryArgs,
    pageSize: PAGE_SIZE,
    getRowId: (row) => row?.id,
    pollingInterval: socketOn ? 0 : 15000,
  });
  const sentinelRef = useInfiniteScrollSentinel({
    enabled: true,
    hasMore,
    loading: isInitialLoading || isLoadingMore || isRefreshing,
    onLoadMore: loadMore,
  });

  const [ensureExport] = useEnsureFbVodDriveExportMutation();
  const [retryExport] = useRetryLiveRecordingExportMutation();
  const [forceExport] = useForceLiveRecordingExportMutation();

  const scheduleRealtimeRefetch = useCallback(
    (delayMs = 200) => {
      const now = Date.now();
      const gapMs = Math.max(0, 1500 - (now - lastRealtimeRefetchAtRef.current));
      const waitMs = Math.max(delayMs, gapMs);
      if (realtimeTimerRef.current) return;
      realtimeTimerRef.current = setTimeout(() => {
        realtimeTimerRef.current = null;
        lastRealtimeRefetchAtRef.current = Date.now();
        refresh().catch(() => {}); // lỗi đã nằm trong queryError
      }, waitMs);
    },
    [refresh]
  );

  useEffect(
    () => () => {
      if (realtimeTimerRef.current) {
        clearTimeout(realtimeTimerRef.current);
        realtimeTimerRef.current = null;
      }
    },
    []
  );

  useEffect(() => {
    if (!socket) return undefined;

    const handleConnect = () => {
      setSocketOn(true);
      try {
        socket.emit("recordings-v2:watch");
        socket.emit("fb-vod-monitor:watch");
      } catch (_) {}
      scheduleRealtimeRefetch(100);
    };
    const handleDisconnect = () => setSocketOn(false);
    const handleUpdate = () => scheduleRealtimeRefetch();

    setSocketOn(Boolean(socket.connected));
    socket.on("connect", handleConnect);
    socket.on("disconnect", handleDisconnect);
    socket.on("recordings-v2:update", handleUpdate);
    socket.on("fb-vod-monitor:update", handleUpdate);
    if (socket.connected) {
      handleConnect();
    }

    return () => {
      try {
        socket.emit("recordings-v2:unwatch");
        socket.emit("fb-vod-monitor:unwatch");
      } catch (_) {}
      socket.off("connect", handleConnect);
      socket.off("disconnect", handleDisconnect);
      socket.off("recordings-v2:update", handleUpdate);
      socket.off("fb-vod-monitor:update", handleUpdate);
    };
  }, [scheduleRealtimeRefetch, socket]);

  const busy = Boolean(ensuringMatchId || retryingRecordingId || forcingRecordingId);
  const reload = () => refresh().catch(() => {});

  const handleEnsureExport = async (matchId) => {
    try {
      setEnsuringMatchId(matchId);
      const response = await ensureExport(matchId).unwrap();
      if (response?.skipped) {
        toast.info(response?.message || "Trận này chưa chép được.");
      } else {
        toast.success("Đã xếp hàng chép video sang Drive");
      }
      await reload();
    } catch (e) {
      toast.error(errText(e, "Chưa xếp hàng được"));
    } finally {
      setEnsuringMatchId(null);
    }
  };

  const handleRetryExport = async (recordingId) => {
    try {
      setRetryingRecordingId(recordingId);
      await retryExport(recordingId).unwrap();
      toast.success("Đã xếp hàng chạy lại");
      await reload();
    } catch (e) {
      toast.error(errText(e, "Chưa chạy lại được"));
    } finally {
      setRetryingRecordingId(null);
    }
  };

  const handleForceExport = async (recordingId) => {
    const ok = await confirmDialog({
      title: "Chép ngay bây giờ?",
      text: "Không chờ khung giờ đêm. Nếu đang có trận phát trực tiếp, việc chép có thể làm máy chủ chậm lại.",
      confirm: "Chép ngay",
    });
    if (!ok) return;
    try {
      setForcingRecordingId(recordingId);
      await forceExport(recordingId).unwrap();
      toast.success("Đang chép ngay");
      await reload();
    } catch (e) {
      toast.error(errText(e, "Chưa chép ngay được"));
    } finally {
      setForcingRecordingId(null);
    }
  };

  const ensureAct = (row) =>
    row.canEnsureExport
      ? { label: "Chép sang Drive", icon: "cloud_upload", onClick: () => handleEnsureExport(row.matchId) }
      : null;
  const retryAct = (row) =>
    row.canRetryExport && row.recordingId
      ? { label: "Chạy lại", icon: "replay", onClick: () => handleRetryExport(row.recordingId) }
      : null;
  const forceAct = (row) =>
    row.canForceExport && row.recordingId
      ? {
          label: "Chép ngay",
          hint: "Không chờ khung giờ đêm",
          icon: "bolt",
          onClick: () => handleForceExport(row.recordingId),
        }
      : null;

  const filtering = Boolean(search || statusFilter !== "all" || range !== "7d");
  const clear = () => {
    setSearch("");
    setStatusFilter("all");
    setRange("7d");
  };
  const loading = isInitialLoading || isLoadingMore || isRefreshing;
  const failed = summary.failed || 0;
  const missing = summary.missingFallback || 0;
  const pickState = (value) => () => setStatusFilter((s) => (s === value ? "all" : value));

  let health = null;
  if (!queryError && !isInitialLoading && summary.total) {
    if (failed) {
      health = (
        <Health
          tone="bad"
          title={`${failed} trận chép lỗi`}
          text="Lọc các trận lỗi, xem lý do rồi bấm Chạy lại. Nên làm sớm, phòng khi video trên Facebook bị xoá."
          action={
            statusFilter === "failed" ? null : (
              <Button variant="outlined" color="inherit" onClick={() => setStatusFilter("failed")}>
                Xem các trận lỗi
              </Button>
            )
          }
        />
      );
    } else if (missing) {
      health = (
        <Health
          tone="warn"
          title={`${missing} trận chưa có bản lưu trên Drive`}
          text="Bấm Chép sang Drive ở từng trận để giữ video."
        />
      );
    } else {
      health = <Health tone="good" title="Việc chép video đang chạy bình thường" />;
    }
  }

  let body;
  if (queryError && !rows.length) {
    body = (
      <div className="kit-card-body">
        <LoadError error={queryError} what="danh sách trận" onRetry={reload} />
      </div>
    );
  } else if (isInitialLoading && !rows.length) {
    body = <LoadingRows />;
  } else if (!rows.length) {
    body = (
      <Empty
        icon={filtering ? "search_off" : "video_library"}
        title={filtering ? "Không có trận nào khớp" : "7 ngày qua không có trận nào cần chép"}
        text={
          filtering
            ? "Thử gõ ngắn hơn hoặc bỏ bớt điều kiện lọc."
            : "Trang này chỉ hiện trận phát trên Facebook mà không có bản ghi riêng."
        }
        action={
          filtering ? (
            <Button variant="outlined" onClick={clear}>
              Xoá lọc
            </Button>
          ) : (
            <Button variant="outlined" onClick={() => setRange("30d")}>
              Xem 30 ngày qua
            </Button>
          )
        }
      />
    );
  } else {
    body = (
      <>
        <ul className="kit-list" aria-busy={loading}>
          {rows.map((row) => {
            const acts = [retryAct(row), ensureAct(row), forceAct(row)].filter(Boolean);
            return (
              <Row
                key={row.id}
                row={row}
                busy={busy}
                working={
                  (ensuringMatchId && ensuringMatchId === row.matchId) ||
                  (row.recordingId && [retryingRecordingId, forcingRecordingId].includes(row.recordingId))
                }
                main={acts[0]}
                actions={[
                  ...acts.slice(1).map((a) => ({ ...a, disabled: busy })),
                  row.driveRawUrl
                    ? {
                        label: "Mở tệp gốc trên Drive",
                        icon: "download",
                        onClick: () => window.open(row.driveRawUrl, "_blank", "noopener"),
                      }
                    : null,
                  row.rawStreamUrl
                    ? {
                        label: "Mở luồng video gốc",
                        icon: "play_circle",
                        onClick: () => window.open(row.rawStreamUrl, "_blank", "noopener"),
                      }
                    : null,
                  row.facebook?.videoId
                    ? {
                        label: "Chép mã video Facebook",
                        icon: "content_copy",
                        onClick: () => copyText(row.facebook.videoId),
                      }
                    : null,
                ]}
              />
            );
          })}
        </ul>
        <div className="kit-pager">
          <span>
            Đang hiện {fmtNumber(rows.length)} trong {fmtNumber(total)} trận
          </span>
          {hasMore ? <span>Kéo xuống để xem thêm</span> : null}
        </div>
      </>
    );
  }

  return (
    <DashboardLayout>
      <DashboardNavbar />
      <PageTop
        desc="Các trận chỉ có video trên Facebook, được chép sang Google Drive để giữ lâu dài."
        actions={
          <>
            <Tag tone={socketOn ? "good" : "warn"}>
              {socketOn ? "Đang cập nhật trực tiếp" : "Mất kết nối, tự tải lại mỗi 15 giây"}
            </Tag>
            <Button variant="outlined" color="inherit" onClick={reload} disabled={loading}>
              {loading ? "Đang tải…" : "Tải lại"}
            </Button>
          </>
        }
      />
      <div className="kit-stack">
        {health}
        <Stats
          items={[
            {
              label: "Tất cả trận",
              value: fmtNumber(summary.total),
              active: statusFilter === "all",
              onClick: () => setStatusFilter("all"),
            },
            {
              label: "Chưa chép",
              value: fmtNumber(missing),
              tone: missing ? "warn" : undefined,
              active: statusFilter === "missing_fallback",
              onClick: pickState("missing_fallback"),
            },
            {
              label: "Chép lỗi",
              value: fmtNumber(failed),
              tone: failed ? "bad" : undefined,
              active: statusFilter === "failed",
              onClick: pickState("failed"),
            },
            {
              label: "Chờ Facebook",
              value: fmtNumber(summary.waitingFacebookVod),
              active: statusFilter === "waiting_facebook_vod",
              onClick: pickState("waiting_facebook_vod"),
            },
            {
              label: "Đang chép",
              value: fmtNumber(summary.exporting),
              active: statusFilter === "exporting",
              onClick: pickState("exporting"),
            },
            {
              label: "Đã có trên Drive",
              value: fmtNumber(summary.ready),
              active: statusFilter === "ready",
              onClick: pickState("ready"),
            },
          ]}
        />
        <FilterBar onClear={filtering ? clear : undefined}>
          <SearchBox value={search} onChange={setSearch} placeholder="Tìm mã trận, đội, giải, lỗi" />
          <Pick label="Thời gian" value={range} onChange={setRange} options={RANGE_OPTIONS} />
          <Pick
            label="Trạng thái"
            value={statusFilter}
            onChange={setStatusFilter}
            options={STATUS_OPTIONS}
          />
        </FilterBar>
        {queryError && rows.length ? (
          <Alert severity="warning">
            Chưa tải được số liệu mới, đang hiện số liệu cũ. {errText(queryError)}
          </Alert>
        ) : null}
        <Section flush className="tl-card">
          {body}
        </Section>
        <div ref={sentinelRef}>
          {isLoadingMore ? (
            <div className="kit-row" style={{ justifyContent: "center" }}>
              <CircularProgress size={16} />
              <span className="kit-sub">Đang tải thêm…</span>
            </div>
          ) : null}
        </div>
        <Fold title="Trạng thái nghĩa là gì">
          <ul className="lv-notes">
            {Object.values(STATE).map((s) => (
              <li key={s.label}>
                <strong>{s.label}</strong>: {s.note || "Video đã nằm trên Drive, xem lại được bất cứ lúc nào."}
              </li>
            ))}
          </ul>
        </Fold>
      </div>
      <Footer />
    </DashboardLayout>
  );
}
