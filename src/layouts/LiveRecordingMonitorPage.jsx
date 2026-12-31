/* eslint-disable react/prop-types */
import {
  startTransition,
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useDispatch } from "react-redux";
import { toast } from "react-toastify";
import Icon from "@mui/material/Icon";
import {
  Alert,
  Autocomplete,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  LinearProgress,
  Pagination,
  Skeleton,
  TextField,
} from "dreamspos/ui";
import {
  Empty,
  Facts,
  FilterBar,
  Fold,
  MoreMenu,
  PageTop,
  Pick,
  SearchBox,
  Section,
  Stats,
  StatusTag,
  TOURNAMENT_STATUS,
  Tag,
  confirmDialog,
  fmtBytes,
  fmtDateTime,
  fmtDuration,
  fmtNumber,
  fmtRelative,
} from "dreamspos/kit";
import DashboardLayout from "examples/LayoutContainers/DashboardLayout";
import DashboardNavbar from "examples/Navbars/DashboardNavbar";
import Footer from "examples/Footer";
import { useSocket } from "context/SocketContext";
import {
  liveApiSlice,
  useForceLiveRecordingExportMutation,
  useGetLiveRecordingMonitorMetaQuery,
  useGetLiveRecordingMonitorRowsQuery,
  useGetLiveRecordingMonitorStorageQuery,
  useGetLiveRecordingMonitorSummaryQuery,
  useGetLiveRecordingMonitorTournamentsQuery,
  useGetLiveRecordingWorkerHealthQuery,
  useLazyGetLiveRecordingMonitorRowQuery,
  useTrashLiveRecordingR2AssetsMutation,
} from "slices/liveApiSlice";
import { Bar, LiveMark, Verdict } from "./giamsat/parts";
import {
  MatchName,
  OpenLink,
  REC_STATUS,
  SEGMENT_STATUS,
  SegmentList,
  errorVi,
  modeText,
  openUrl,
  pairText,
  placeText,
  rawUrl,
  stageOf,
} from "./giamsat/ghi";

const DEFAULT_PAGE_SIZE = 25;
const PAGE_SIZE_OPTIONS = [10, 25, 50, 100];
const MONITOR_AUXILIARY_POLLING_INTERVAL = 60000;
const MONITOR_SOCKET_SOFT_SYNC_MIN_GAP_MS = 8000;
const MONITOR_SOCKET_HARD_SYNC_MIN_GAP_MS = 1200;
const MONITOR_SOCKET_AUXILIARY_POLLING_INTERVAL = 5 * 60000;
const MONITOR_SOCKET_WORKER_HEALTH_POLLING_INTERVAL = 60000;
const AUTO_EXPORT_COUNTDOWN_TICK_MS = 5000;
const DETAIL_SEGMENTS_PAGE_SIZE = 20;

const MONITOR_STATUS_PRIORITY = {
  recording: 0,
  uploading: 1,
  pending_export_window: 2,
  exporting: 3,
  failed: 4,
  ready: 5,
};

const STATUS_OPTIONS = [
  { value: "ALL", label: "Tất cả" },
  { value: "recording", label: "Đang ghi" },
  { value: "uploading", label: "Đang tải lên" },
  { value: "pending_export_window", label: "Chờ giờ xuất" },
  { value: "exporting", label: "Đang xuất" },
  { value: "ready", label: "Sẵn sàng" },
  { value: "failed", label: "Lỗi" },
];
const SORT_OPTIONS = [
  { value: "newest", label: "Mới cập nhật" },
  { value: "oldest", label: "Cập nhật lâu nhất" },
  { value: "status", label: "Trạng thái" },
  { value: "mode", label: "Chế độ ghi" },
];
const byTime = (a, b) =>
  new Date(b?.updatedAt || 0).getTime() - new Date(a?.updatedAt || 0).getTime();

function normalizeRealtimeRecordingId(value) {
  return String(value || "").trim();
}

function sortMonitorRows(rows = []) {
  return [...rows].sort((a, b) => {
    const priorityA = MONITOR_STATUS_PRIORITY[String(a?.status || "").toLowerCase()] ?? 99;
    const priorityB = MONITOR_STATUS_PRIORITY[String(b?.status || "").toLowerCase()] ?? 99;
    if (priorityA !== priorityB) return priorityA - priorityB;
    return new Date(b?.updatedAt || 0).getTime() - new Date(a?.updatedAt || 0).getTime();
  });
}

function extractPublicMatchCode(value) {
  const text = String(value || "").trim();
  if (!text) return "";
  const match = text.match(
    /\b(?:V\d+(?:-B[^-\s]+)?(?:-NT)?-T\d+|WB\d+-T\d+|LB\d+-T\d+|GF(?:\d+)?-T\d+)\b/i
  );
  return match ? match[0].toUpperCase() : "";
}

function buildMonitorRowSearchText(row) {
  return [
    row?.recordingId,
    row?.recordingSessionId,
    row?.matchCode,
    row?.participantsLabel,
    row?.tournamentName,
    row?.bracketName,
    row?.bracketStage,
    row?.courtLabel,
    row?.competitionLabel,
    row?.error,
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
}

function rowMatchesMonitorFilters(row, { status = "ALL", search = "", tournament = "" } = {}) {
  if (!row) return false;

  const normalizedStatus = String(status || "ALL").trim();
  if (
    normalizedStatus &&
    normalizedStatus !== "ALL" &&
    String(row?.status || "")
      .trim()
      .toLowerCase() !== normalizedStatus.toLowerCase()
  ) {
    return false;
  }

  const normalizedTournament = String(tournament || "")
    .trim()
    .toLowerCase();
  if (
    normalizedTournament &&
    String(row?.tournamentName || "")
      .trim()
      .toLowerCase() !== normalizedTournament
  ) {
    return false;
  }

  const normalizedSearch = String(search || "")
    .trim()
    .toLowerCase();
  if (normalizedSearch && !buildMonitorRowSearchText(row).includes(normalizedSearch)) {
    return false;
  }

  return true;
}

function buildMonitorSummaryContribution(row) {
  const status = String(row?.status || "")
    .trim()
    .toLowerCase();
  const commentaryStatus = String(row?.aiCommentary?.status || "")
    .trim()
    .toLowerCase();
  const commentaryReady = Boolean(row?.aiCommentary?.ready);
  const totalSegments = Number(row?.segmentSummary?.totalSegments || 0);
  const uploadedSegments = Number(row?.segmentSummary?.uploadedSegments || 0);
  const hasDriveLinks = Boolean(
    row?.playbackUrl ||
      row?.drivePreviewUrl ||
      row?.driveRawUrl ||
      row?.rawStreamAvailable ||
      row?.rawStreamUrl
  );

  return {
    total: 1,
    active: ["recording", "uploading", "pending_export_window", "exporting"].includes(status)
      ? 1
      : 0,
    recording: status === "recording" ? 1 : 0,
    uploading: status === "uploading" ? 1 : 0,
    pendingExportWindow: status === "pending_export_window" ? 1 : 0,
    exporting: status === "exporting" ? 1 : 0,
    ready: status === "ready" ? 1 : 0,
    failed: status === "failed" ? 1 : 0,
    commentaryReady: commentaryReady ? 1 : 0,
    commentaryMissing:
      status === "ready" && !commentaryReady && !["queued", "running"].includes(commentaryStatus)
        ? 1
        : 0,
    needsAction: status !== "ready" || !hasDriveLinks ? 1 : 0,
    totalDurationSeconds: Number(row?.durationSeconds || 0),
    totalSizeBytes: Number(row?.sizeBytes || 0),
    totalSegments,
    uploadedSegments,
    pendingSegments: Math.max(0, totalSegments - uploadedSegments),
  };
}

function applyMonitorSummaryDelta(summary = {}, previousRow = null, nextRow = null) {
  const previous = previousRow ? buildMonitorSummaryContribution(previousRow) : null;
  const next = nextRow ? buildMonitorSummaryContribution(nextRow) : null;
  const keys = [
    "total",
    "active",
    "recording",
    "uploading",
    "pendingExportWindow",
    "exporting",
    "ready",
    "failed",
    "commentaryReady",
    "commentaryMissing",
    "needsAction",
    "totalDurationSeconds",
    "totalSizeBytes",
    "totalSegments",
    "uploadedSegments",
    "pendingSegments",
  ];

  for (const key of keys) {
    const currentValue = Number(summary?.[key] || 0);
    const previousValue = Number(previous?.[key] || 0);
    const nextValue = Number(next?.[key] || 0);
    summary[key] = Math.max(0, currentValue - previousValue + nextValue);
  }
}

function getRowProgressSummary(row) {
  const summary = row?.segmentSummary || {};
  const activeSegment = summary.activeUploadSegment || null;
  const latestSegment = summary.latestSegment || null;
  const displaySegment = activeSegment || latestSegment || null;
  const totalSegments = Number(summary.totalSegments || 0);
  const uploadedSegments = Number(summary.uploadedSegments || 0);
  const segmentPercent =
    displaySegment?.uploadStatus === "uploaded" ? 100 : Number(displaySegment?.percent || 0);

  let overallPercent = 0;
  if (totalSegments > 0) {
    const fractionalSegment =
      displaySegment && displaySegment.uploadStatus !== "uploaded"
        ? Math.max(0, Math.min(0.999, segmentPercent / 100))
        : 0;
    overallPercent = Math.round(((uploadedSegments + fractionalSegment) / totalSegments) * 100);
  }

  if (uploadedSegments >= totalSegments && totalSegments > 0) {
    overallPercent = 100;
  }

  return {
    displaySegment,
    totalSegments,
    uploadedSegments,
    segmentPercent,
    overallPercent: Math.max(0, Math.min(100, overallPercent)),
  };
}

function canForceRowToExport(row) {
  const totalSegments = Number(row?.segmentSummary?.totalSegments || 0);
  const uploadedSegments = Number(row?.segmentSummary?.uploadedSegments || 0);
  return row?.status === "uploading" && totalSegments > 0 && uploadedSegments === totalSegments;
}

function canCleanR2Row(row) {
  if (!row?.recordingId) return false;

  const status = String(row?.status || "")
    .trim()
    .toLowerCase();
  if (["recording", "uploading", "exporting"].includes(status)) {
    return false;
  }

  if (Number(row?.r2SourceBytes) > 0) {
    return true;
  }

  if (Number(row?.segmentSummary?.totalSegments || 0) > 0) {
    return true;
  }

  return Boolean(String(row?.error || "").trim());
}

// Xếp lại các dòng đang hiện, giống bấm tiêu đề cột
function sortVisible(rows, sort) {
  if (sort === "status") return sortMonitorRows(rows);
  const next = [...rows];
  if (sort === "oldest") return next.sort((a, b) => byTime(b, a));
  if (sort === "mode") {
    return next.sort((a, b) => modeText(a).localeCompare(modeText(b), "vi") || byTime(a, b));
  }
  return next.sort(byTime);
}

function autoExportText(row, nowMs) {
  if (String(row?.status || "").toLowerCase() !== "uploading") return "";
  const autoExport = row?.autoExport || {};
  const triggerAtMs = autoExport?.triggerAt ? new Date(autoExport.triggerAt).getTime() : 0;
  const remaining =
    Number.isFinite(triggerAtMs) && triggerAtMs > 0
      ? Math.max(0, Math.ceil((triggerAtMs - nowMs) / 1000))
      : Number(autoExport?.remainingSeconds);
  if (!Number.isFinite(remaining)) return "";
  if (remaining <= 0) return "Đã đủ thời gian chờ, sắp tự chuyển sang xuất.";
  return `Không có đoạn mới thì ${fmtDuration(remaining)} nữa tự chuyển sang xuất.`;
}

/* ── Việc đang diễn ra của một bản ghi, nói bằng một câu ── */
function Progress({ row, nowMs }) {
  const { displaySegment, totalSegments, uploadedSegments, segmentPercent, overallPercent } =
    getRowProgressSummary(row);
  const count = `${uploadedSegments} trên ${totalSegments} đoạn đã tải lên`;

  if (row.status === "failed") {
    return (
      <div className="gh-prog">
        <div className="gs-bad">{errorVi(row.error) || "Không rõ nguyên nhân lỗi."}</div>
        <div className="kit-sub">{count}</div>
      </div>
    );
  }
  if (["exporting", "pending_export_window", "uploaded"].includes(row.status)) {
    const stage = stageOf(row);
    return (
      <div className="gh-prog">
        <div className={stage.tone === "bad" ? "gs-bad" : undefined}>
          {stage.label || "Chờ xuất video"}
        </div>
        <div className="kit-sub">{stage.detail || "Đang chờ máy xuất video báo về."}</div>
        {row.error ? <div className="kit-sub gs-bad">{errorVi(row.error)}</div> : null}
      </div>
    );
  }
  if (row.status === "ready") {
    return (
      <div className="gh-prog">
        <div>Video đã xong</div>
        <div className="kit-sub">{count}</div>
        {row.error ? <div className="kit-sub gs-bad">{errorVi(row.error)}</div> : null}
      </div>
    );
  }

  const total = Number(displaySegment?.totalSizeBytes || 0);
  let hint = "Chưa có đoạn video nào.";
  if (totalSegments > 0 && uploadedSegments >= totalSegments && row.status === "uploading") {
    hint = "Đã tải đủ các đoạn hiện có, đang chờ đoạn mới.";
  } else if (displaySegment?.uploadStatus === "uploading_parts" && !total) {
    hint = `Đoạn ${displaySegment.index} vừa bắt đầu tải.`;
  } else if (displaySegment && total) {
    hint = `Đoạn ${displaySegment.index}: ${segmentPercent}% của ${fmtBytes(total)}.`;
  } else if (displaySegment) {
    const label = SEGMENT_STATUS[displaySegment.uploadStatus]?.label || "chưa rõ trạng thái";
    hint = `Đoạn ${displaySegment.index}: ${label.toLowerCase()}.`;
  } else if (totalSegments > 0) {
    hint = "Chưa đoạn nào bắt đầu tải.";
  }
  const auto = autoExportText(row, nowMs);
  return (
    <div className="gh-prog">
      <div>{totalSegments ? count : hint}</div>
      {totalSegments ? <Bar value={overallPercent} /> : null}
      {totalSegments ? <div className="kit-sub">{hint}</div> : null}
      {auto ? <div className="kit-sub gs-warn">{auto}</div> : null}
      {row.error ? <div className="kit-sub gs-bad">{errorVi(row.error)}</div> : null}
    </div>
  );
}

function RecordingRow({ row, nowMs, checked, onCheck, onOpen, onForceExport, onDelete, busy }) {
  const canPlay = row.status === "ready" && Boolean(row.playbackUrl);
  const canForce = canForceRowToExport(row);
  let main = (
    <Button size="small" variant="outlined" color="inherit" onClick={onOpen}>
      Xem
    </Button>
  );
  if (canForce) {
    main = (
      <Button
        size="small"
        variant="outlined"
        color="inherit"
        disabled={busy}
        onClick={() => onForceExport(row)}
      >
        Chuyển sang xuất
      </Button>
    );
  } else if (canPlay) {
    main = <OpenLink href={row.playbackUrl}>Xem video</OpenLink>;
  }
  return (
    <li className="kit-item gh-row gh-rec" data-on={checked || undefined}>
      <input
        type="checkbox"
        className="gh-check"
        checked={checked}
        onChange={onCheck}
        aria-label={`Chọn bản ghi ${pairText(row)}`}
      />
      <MatchName row={row} code={extractPublicMatchCode(row.matchCode)} onOpen={onOpen} />
      <div>
        <StatusTag map={REC_STATUS} value={row.status} />
        <div className="kit-sub">{modeText(row)}</div>
      </div>
      <Progress row={row} nowMs={nowMs} />
      <div className="kit-sub">
        <div className="kit-num" title={fmtDateTime(row.updatedAt)}>
          {fmtRelative(row.updatedAt)}
        </div>
        <div>{fmtDuration(row.durationSeconds || 0)}</div>
        <div>{fmtBytes(row.sizeBytes || 0)}</div>
      </div>
      <div className="gh-do">
        {main}
        <MoreMenu
          label={`Thao tác khác với ${pairText(row)}`}
          items={[
            { label: "Chi tiết bản ghi", icon: "info", onClick: onOpen },
            row.status === "uploading" && !canForce
              ? {
                  label: "Chuyển sang xuất",
                  hint: "Chờ tải đủ các đoạn",
                  icon: "cloud_upload",
                  disabled: true,
                }
              : null,
            rawUrl(row)
              ? { label: "Tải tệp gốc", icon: "download", onClick: () => openUrl(rawUrl(row)) }
              : null,
            row.drivePreviewUrl
              ? {
                  label: "Mở trên Drive",
                  icon: "open_in_new",
                  onClick: () => openUrl(row.drivePreviewUrl),
                }
              : null,
            canCleanR2Row(row) ? "-" : null,
            canCleanR2Row(row)
              ? {
                  label: "Xoá bản ghi",
                  hint: `Kho tạm đang giữ ${fmtBytes(row.r2SourceBytes || 0)}`,
                  icon: "delete",
                  danger: true,
                  disabled: busy,
                  onClick: () => onDelete(row),
                }
              : null,
          ]}
        />
      </div>
    </li>
  );
}

function RecordingDetailDialog({ row, open, onClose, loadingDetail = false, detailError = null }) {
  const segments = useMemo(() => row?.segmentSummary?.segments || [], [row]);
  const [visibleSegmentCount, setVisibleSegmentCount] = useState(DETAIL_SEGMENTS_PAGE_SIZE);
  const { totalSegments, uploadedSegments, overallPercent } = row
    ? getRowProgressSummary(row)
    : { totalSegments: 0, uploadedSegments: 0, overallPercent: 0 };
  const visibleSegments = useMemo(
    () => segments.slice(0, visibleSegmentCount),
    [segments, visibleSegmentCount]
  );
  const hasMoreSegments = visibleSegmentCount < segments.length;

  const loadMoreSegments = useCallback(() => {
    if (!hasMoreSegments) return;
    startTransition(() => {
      setVisibleSegmentCount((current) =>
        Math.min(segments.length, current + DETAIL_SEGMENTS_PAGE_SIZE)
      );
    });
  }, [hasMoreSegments, segments.length]);

  const handleDialogScroll = useCallback(
    (event) => {
      if (!hasMoreSegments) return;
      const target = event.currentTarget;
      if (target.scrollTop + target.clientHeight >= target.scrollHeight - 320) {
        loadMoreSegments();
      }
    },
    [hasMoreSegments, loadMoreSegments]
  );

  useEffect(() => {
    setVisibleSegmentCount(DETAIL_SEGMENTS_PAGE_SIZE);
  }, [open, row?.recordingId]);

  if (!row) return null;
  const stage = stageOf(row);
  const code = extractPublicMatchCode(row.matchCode);

  return (
    <Dialog open={open} onClose={onClose} maxWidth="md" fullWidth scroll="paper">
      <DialogTitle>Chi tiết bản ghi</DialogTitle>
      <DialogContent dividers onScroll={handleDialogScroll}>
        <div className="kit-stack gs-facts">
          <div className="gs-gap">
            <MatchName row={row} code={code} />
            <div className="gs-tags">
              <StatusTag map={REC_STATUS} value={row.status} />
              <Tag>{modeText(row)}</Tag>
            </div>
          </div>
          {row.error ? <Alert severity="error">{errorVi(row.error)}</Alert> : null}
          {stage.label && !["failed", "ready"].includes(row.status) ? (
            <Alert severity={stage.tone === "bad" ? "warning" : "info"}>
              {stage.label}. {stage.detail}
            </Alert>
          ) : null}
          <div className="kit-row">
            <OpenLink href={row.status === "ready" ? row.playbackUrl : null}>Xem video</OpenLink>
            <OpenLink href={rawUrl(row)}>Tải tệp gốc</OpenLink>
            <OpenLink href={row.drivePreviewUrl}>Mở trên Drive</OpenLink>
          </div>
          <Facts
            rows={[
              ["Đã tải lên", `${uploadedSegments} trên ${totalSegments} đoạn (${overallPercent}%)`],
              ["Thời lượng", fmtDuration(row.durationSeconds || 0)],
              ["Dung lượng video", fmtBytes(row.sizeBytes || 0)],
              ["Đang giữ ở kho tạm", fmtBytes(row.r2SourceBytes || 0)],
              ["Bắt đầu ghi", fmtDateTime(row.createdAt)],
              ["Cập nhật", fmtDateTime(row.updatedAt)],
            ]}
          />
          {detailError ? (
            <Alert severity="warning">
              Chưa tải được danh sách đoạn mới nhất, đang hiện số liệu tóm tắt.
            </Alert>
          ) : null}
          {loadingDetail ? <LinearProgress /> : null}
          {segments.length ? (
            <Fold title={`Từng đoạn video (${fmtNumber(segments.length)})`}>
              <SegmentList segments={visibleSegments} />
              {hasMoreSegments ? (
                <button type="button" className="kit-link" onClick={loadMoreSegments}>
                  Xem thêm{" "}
                  {Math.min(DETAIL_SEGMENTS_PAGE_SIZE, segments.length - visibleSegments.length)}{" "}
                  đoạn
                </button>
              ) : null}
            </Fold>
          ) : null}
          {!segments.length && !loadingDetail ? (
            <p className="kit-sub">Chưa có đoạn video nào được lưu.</p>
          ) : null}
          <Fold>
            <div className="gs-gap">
              <Facts
                rows={[
                  [
                    "Mã bản ghi",
                    <span key="id" className="gs-code">
                      {row.recordingId || "—"}
                    </span>,
                  ],
                  [
                    "Mã phiên ghi",
                    <span key="ss" className="gs-code">
                      {row.recordingSessionId || "—"}
                    </span>,
                  ],
                  ["Mã trận", row.matchCode || row.matchId || "—"],
                  ["Kho chứa", row.r2BucketName || row.r2TargetId || "—"],
                ]}
              />
              <div className="kit-row">
                <OpenLink href={row.rawStatusUrl}>Xem trạng thái tệp gốc</OpenLink>
              </div>
            </div>
          </Fold>
        </div>
      </DialogContent>
      <DialogActions>
        <Button variant="outlined" color="inherit" onClick={onClose}>
          Đóng
        </Button>
      </DialogActions>
    </Dialog>
  );
}

/* ── Kho tạm chứa các đoạn video chưa xuất ── */
const usedTone = (percent) => {
  if (percent >= 90) return "bad";
  return percent >= 75 ? "warn" : undefined;
};
function StoreBar({ name, note, used, total, remaining, percent }) {
  return (
    <div>
      <strong>{name}</strong>
      {total ? <Bar value={percent} tone={usedTone(percent)} /> : null}
      <div>
        {used === null ? "Chưa đo được" : `Đang dùng ${fmtBytes(used)}`}
        {total ? ` trên ${fmtBytes(total)}` : ""}
      </div>
      <div className="kit-sub">
        {[remaining === null ? "" : `Còn trống ${fmtBytes(remaining)}`, note]
          .filter(Boolean)
          .join(", ")}
      </div>
    </div>
  );
}
const num = (v) => (v === null || v === undefined ? null : Number(v || 0));

function StorageSection({ storage, error, onRetry }) {
  const targets = Array.isArray(storage?.targetBreakdown)
    ? [...storage.targetBreakdown].sort((a, b) =>
        String(a?.label || a?.id || "").localeCompare(String(b?.label || b?.id || ""))
      )
    : [];
  const targetCount = Number(storage?.configuredTargetCount || targets.length || 0);
  const measured = targets.filter((target) => target?.measured !== false).length;
  const scanError = String(storage?.scanError || "").trim();

  if (error && !storage) {
    return (
      <Section title="Kho tạm">
        <Alert
          severity="warning"
          action={
            <Button size="small" onClick={onRetry}>
              Tải lại
            </Button>
          }
        >
          Chưa tải được số liệu kho tạm.
        </Alert>
      </Section>
    );
  }
  if (!storage) {
    return (
      <Section title="Kho tạm">
        <Skeleton variant="rounded" height={72} />
      </Section>
    );
  }
  return (
    <Section
      title="Kho tạm"
      desc="Nơi giữ các đoạn video trước khi ghép và đưa lên Drive. Đầy kho thì máy quay không gửi thêm được."
    >
      <div className="gs-gap">
        <StoreBar
          name="Tất cả các kho"
          used={Number(storage.usedBytes || 0)}
          total={num(storage.totalBytes)}
          remaining={num(storage.remainingBytes)}
          percent={Number(storage.percentUsed || 0)}
          note={`${fmtNumber(storage.recordingsWithSourceOnR2)} bản ghi còn giữ video gốc`}
        />
        {scanError ? (
          <Alert severity="warning">
            Chưa đo trực tiếp được kho, số trên là ước tính từ hệ thống.
          </Alert>
        ) : null}
        <Fold title={`Từng kho (${fmtNumber(targets.length)})`}>
          <div className="gs-gap">
            {targets.length ? (
              <div className="gh-store">
                {targets.map((target) => (
                  <StoreBar
                    key={target?.id || target?.label}
                    name={target?.label || target?.id || "Kho chưa đặt tên"}
                    used={num(target?.usedBytes)}
                    total={target?.measured === false ? null : num(target?.capacityBytes)}
                    remaining={num(target?.remainingBytes)}
                    percent={Number(target?.percentUsed || 0)}
                    note={[
                      target?.measured === false ? "chưa đo" : "",
                      num(target?.capacityBytes) === null ? "không đặt giới hạn" : "",
                      num(target?.objectCount) === null
                        ? ""
                        : `${fmtNumber(target.objectCount)} tệp`,
                      num(target?.recordingsWithSourceOnR2) === null
                        ? ""
                        : `${fmtNumber(target.recordingsWithSourceOnR2)} bản ghi`,
                      target?.bucketName || "",
                    ]
                      .filter(Boolean)
                      .join(", ")}
                  />
                ))}
              </div>
            ) : (
              <p className="kit-sub">
                Chưa khai báo kho nào. Người quản trị máy chủ thêm kho ở biến{" "}
                <span className="gs-code">R2_RECORDINGS_TARGETS_JSON</span>.
              </p>
            )}
            <p className="kit-sub">
              {storage.source === "r2_scan"
                ? "Đo trực tiếp từ kho Cloudflare R2"
                : "Ước tính theo dữ liệu hệ thống"}
              {storage.scannedAt ? `, lúc ${fmtDateTime(storage.scannedAt)}` : ""}. {measured} trên{" "}
              {targetCount} kho đã có số đo.
            </p>
            {scanError ? <pre className="gs-pre">{scanError}</pre> : null}
          </div>
        </Fold>
      </div>
    </Section>
  );
}

export default function LiveRecordingMonitorPage() {
  const dispatch = useDispatch();
  const socket = useSocket();
  const [socketOn, setSocketOn] = useState(Boolean(socket?.connected));
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [tournamentFilter, setTournamentFilter] = useState(null);
  const [paginationModel, setPaginationModel] = useState({
    page: 0,
    pageSize: DEFAULT_PAGE_SIZE,
  });
  const [selectionModel, setSelectionModel] = useState([]);
  const [selectedRowId, setSelectedRowId] = useState(null);
  const [forceExportingId, setForceExportingId] = useState(null);
  const [cleaningR2Id, setCleaningR2Id] = useState(null);
  const [sort, setSort] = useState("newest");
  const [bulkAction, setBulkAction] = useState(null);
  const [actionError, setActionError] = useState("");
  const [countdownNowMs, setCountdownNowMs] = useState(() => Date.now());
  const deferredSearch = useDeferredValue(search);
  const trimmedSearch = deferredSearch.trim();
  const monitorPollingInterval = socketOn ? 0 : 15000;
  const monitorAuxiliaryPollingInterval = socketOn
    ? MONITOR_SOCKET_AUXILIARY_POLLING_INTERVAL
    : MONITOR_AUXILIARY_POLLING_INTERVAL;
  const workerHealthPollingInterval = socketOn
    ? MONITOR_SOCKET_WORKER_HEALTH_POLLING_INTERVAL
    : 30000;
  const realtimeTimerRef = useRef(null);
  const lastRealtimeRefetchAtRef = useRef(0);
  const selectedRowDetailRefreshTimerRef = useRef(null);
  const [loadMonitorRowDetail, monitorRowDetailQuery] = useLazyGetLiveRecordingMonitorRowQuery();

  const rowsQueryArgs = useMemo(
    () => ({
      section: "all",
      status: statusFilter,
      q: trimmedSearch,
      tournament: tournamentFilter || "",
      page: paginationModel.page + 1,
      limit: paginationModel.pageSize,
    }),
    [paginationModel.page, paginationModel.pageSize, statusFilter, tournamentFilter, trimmedSearch]
  );

  const {
    data: summaryData,
    error: summaryError,
    isLoading: isSummaryInitialLoading,
    isFetching: isSummaryFetching,
    refetch: refetchSummary,
  } = useGetLiveRecordingMonitorSummaryQuery(
    {
      section: "all",
    },
    {
      pollingInterval: monitorPollingInterval,
      refetchOnFocus: true,
      refetchOnReconnect: true,
    }
  );
  const {
    data: metaData,
    error: metaError,
    isLoading: isMetaInitialLoading,
    isFetching: isMetaFetching,
    refetch: refetchMeta,
  } = useGetLiveRecordingMonitorMetaQuery(undefined, {
    pollingInterval: monitorPollingInterval,
    refetchOnFocus: true,
    refetchOnReconnect: true,
  });
  const {
    data: tournamentData,
    error: tournamentError,
    refetch: refetchTournaments,
  } = useGetLiveRecordingMonitorTournamentsQuery(
    {
      section: "all",
    },
    {
      pollingInterval: monitorAuxiliaryPollingInterval,
      refetchOnFocus: true,
      refetchOnReconnect: true,
    }
  );
  const {
    data: storageData,
    error: storageError,
    refetch: refetchStorage,
  } = useGetLiveRecordingMonitorStorageQuery(undefined, {
    pollingInterval: monitorAuxiliaryPollingInterval,
    refetchOnFocus: true,
    refetchOnReconnect: true,
  });
  const {
    data: rowsData,
    error: rowsError,
    isLoading: isRowsInitialLoading,
    isFetching: isRowsFetching,
    refetch: refetchRows,
  } = useGetLiveRecordingMonitorRowsQuery(rowsQueryArgs, {
    pollingInterval: monitorPollingInterval,
    refetchOnFocus: true,
    refetchOnReconnect: true,
  });

  const rows = useMemo(() => {
    return Array.isArray(rowsData?.rows) ? rowsData.rows : [];
  }, [rowsData?.rows]);
  const rowIdSet = useMemo(() => new Set(rows.map((row) => String(row.id))), [rows]);
  const hasAutoExportCountdown = useMemo(
    () =>
      rows.some(
        (row) =>
          String(row?.status || "").toLowerCase() === "uploading" &&
          (row?.autoExport?.triggerAt || Number.isFinite(Number(row?.autoExport?.remainingSeconds)))
      ),
    [rows]
  );
  const summary = summaryData?.summary || {};
  const meta = metaData?.meta || {};
  const count = Number(rowsData?.count || 0);
  const queryError = rowsError || summaryError || metaError;
  const auxiliaryError = tournamentError || storageError;
  const isInitialLoading = isRowsInitialLoading || isSummaryInitialLoading || isMetaInitialLoading;
  const isRefreshing =
    (isRowsFetching && !isRowsInitialLoading) ||
    (isSummaryFetching && !isSummaryInitialLoading) ||
    (isMetaFetching && !isMetaInitialLoading);

  const [forceLiveRecordingExport] = useForceLiveRecordingExportMutation();
  const [trashLiveRecordingR2Assets] = useTrashLiveRecordingR2AssetsMutation();
  const { data: workerHealthPoll, refetch: refetchWorkerHealth } =
    useGetLiveRecordingWorkerHealthQuery(undefined, {
      pollingInterval: workerHealthPollingInterval,
      refetchOnFocus: true,
      refetchOnReconnect: true,
    });
  const refreshRealtime = useCallback(async () => {
    await Promise.allSettled([
      refetchSummary(),
      refetchMeta(),
      refetchRows(),
      refetchWorkerHealth(),
    ]);
  }, [refetchMeta, refetchRows, refetchSummary, refetchWorkerHealth]);
  const refresh = useCallback(async () => {
    await Promise.allSettled([
      refetchSummary(),
      refetchMeta(),
      refetchRows(),
      refetchTournaments(),
      refetchStorage(),
      refetchWorkerHealth(),
    ]);
  }, [
    refetchMeta,
    refetchRows,
    refetchStorage,
    refetchSummary,
    refetchTournaments,
    refetchWorkerHealth,
  ]);

  const applyRealtimeUpdate = useCallback(
    (payload = {}) => {
      const normalizedRecordingIds = Array.from(
        new Set(
          (Array.isArray(payload?.recordingIds) ? payload.recordingIds : [])
            .map(normalizeRealtimeRecordingId)
            .filter(Boolean)
        )
      );
      const missingRecordingIds = new Set(
        (Array.isArray(payload?.missingRecordingIds) ? payload.missingRecordingIds : [])
          .map(normalizeRealtimeRecordingId)
          .filter(Boolean)
      );
      const incomingRows = Array.isArray(payload?.rows) ? payload.rows : [];
      const incomingRowsById = new Map(
        incomingRows
          .map((row) => [normalizeRealtimeRecordingId(row?.recordingId || row?.id), row])
          .filter(([recordingId]) => recordingId)
      );
      let shouldSync = payload?.mode === "reconcile";
      const filterState = {
        status: statusFilter,
        search: trimmedSearch,
        tournament: tournamentFilter || "",
      };
      const summaryChanges = [];

      if (payload?.meta && typeof payload.meta === "object") {
        dispatch(
          liveApiSlice.util.updateQueryData("getLiveRecordingMonitorMeta", undefined, (draft) => {
            if (!draft || typeof draft !== "object") return;
            draft.meta = {
              ...(draft.meta || {}),
              ...payload.meta,
            };
          })
        );
      }

      if (incomingRowsById.size || missingRecordingIds.size) {
        dispatch(
          liveApiSlice.util.updateQueryData(
            "getLiveRecordingMonitorRows",
            rowsQueryArgs,
            (draft) => {
              if (!draft || !Array.isArray(draft.rows)) return;

              let changed = false;
              const nextRows = [];

              for (const currentRow of draft.rows) {
                const recordingId = normalizeRealtimeRecordingId(
                  currentRow?.recordingId || currentRow?.id
                );
                if (!recordingId) {
                  nextRows.push(currentRow);
                  continue;
                }

                if (missingRecordingIds.has(recordingId)) {
                  changed = true;
                  shouldSync = true;
                  continue;
                }

                const incomingRow = incomingRowsById.get(recordingId);
                if (!incomingRow) {
                  nextRows.push(currentRow);
                  continue;
                }

                incomingRowsById.delete(recordingId);
                changed = true;

                if (!rowMatchesMonitorFilters(incomingRow, filterState)) {
                  shouldSync = true;
                  continue;
                }

                summaryChanges.push({
                  previousRow: currentRow,
                  nextRow: incomingRow,
                });
                nextRows.push(incomingRow);
              }

              if (changed) {
                draft.rows = sortMonitorRows(nextRows);
              }
            }
          )
        );
      }

      if (summaryChanges.length) {
        dispatch(
          liveApiSlice.util.updateQueryData(
            "getLiveRecordingMonitorSummary",
            { section: "all" },
            (draft) => {
              if (!draft || typeof draft !== "object") return;
              draft.summary = {
                ...(draft.summary || {}),
              };
              summaryChanges.forEach(({ previousRow, nextRow }) => {
                applyMonitorSummaryDelta(draft.summary, previousRow, nextRow);
              });
            }
          )
        );
      }

      if (incomingRowsById.size) {
        shouldSync = true;
      }

      if (
        selectedRowId &&
        (normalizedRecordingIds.includes(normalizeRealtimeRecordingId(selectedRowId)) ||
          incomingRowsById.has(normalizeRealtimeRecordingId(selectedRowId)) ||
          missingRecordingIds.has(normalizeRealtimeRecordingId(selectedRowId)))
      ) {
        if (!selectedRowDetailRefreshTimerRef.current) {
          selectedRowDetailRefreshTimerRef.current = setTimeout(() => {
            selectedRowDetailRefreshTimerRef.current = null;
            void loadMonitorRowDetail(selectedRowId, true);
          }, 250);
        }
      }

      return shouldSync;
    },
    [
      dispatch,
      loadMonitorRowDetail,
      rowsQueryArgs,
      selectedRowId,
      statusFilter,
      tournamentFilter,
      trimmedSearch,
    ]
  );

  useEffect(() => {
    setPaginationModel((current) => (current.page === 0 ? current : { ...current, page: 0 }));
  }, [deferredSearch, statusFilter, tournamentFilter]);

  useEffect(() => {
    const lastPage = Math.max(0, Math.ceil(count / paginationModel.pageSize) - 1);
    if (paginationModel.page <= lastPage) return;
    setPaginationModel((current) => {
      const safeLastPage = Math.max(0, Math.ceil(count / current.pageSize) - 1);
      return current.page <= safeLastPage ? current : { ...current, page: safeLastPage };
    });
  }, [count, paginationModel.page, paginationModel.pageSize]);

  const scheduleRealtimeRefetch = useCallback(
    (delayMs = 200, { urgent = false } = {}) => {
      const now = Date.now();
      const minGapMs = urgent
        ? MONITOR_SOCKET_HARD_SYNC_MIN_GAP_MS
        : MONITOR_SOCKET_SOFT_SYNC_MIN_GAP_MS;
      const gapMs = Math.max(0, minGapMs - (now - lastRealtimeRefetchAtRef.current));
      const waitMs = Math.max(delayMs, gapMs);
      if (realtimeTimerRef.current) return;
      realtimeTimerRef.current = setTimeout(() => {
        realtimeTimerRef.current = null;
        lastRealtimeRefetchAtRef.current = Date.now();
        void refreshRealtime();
      }, waitMs);
    },
    [refreshRealtime]
  );

  useEffect(
    () => () => {
      if (realtimeTimerRef.current) {
        clearTimeout(realtimeTimerRef.current);
        realtimeTimerRef.current = null;
      }
      if (selectedRowDetailRefreshTimerRef.current) {
        clearTimeout(selectedRowDetailRefreshTimerRef.current);
        selectedRowDetailRefreshTimerRef.current = null;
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
      } catch (_) {}
      scheduleRealtimeRefetch(100, { urgent: true });
    };
    const handleDisconnect = () => setSocketOn(false);
    const handleUpdate = (payload = {}) => {
      const shouldSync = applyRealtimeUpdate(payload);
      if (shouldSync) {
        scheduleRealtimeRefetch(250, {
          urgent: true,
        });
      }
    };

    try {
      socket.on("connect", handleConnect);
      socket.on("disconnect", handleDisconnect);
      socket.on("recordings-v2:update", handleUpdate);
      if (socket.connected) {
        handleConnect();
      }
    } catch (_) {}

    return () => {
      try {
        socket.emit("recordings-v2:unwatch");
        socket.off("connect", handleConnect);
        socket.off("disconnect", handleDisconnect);
        socket.off("recordings-v2:update", handleUpdate);
      } catch (_) {}
    };
  }, [applyRealtimeUpdate, scheduleRealtimeRefetch, socket]);

  const r2Storage = storageData?.storage || {};
  const workerHealth = workerHealthPoll || meta?.workerHealth || null;

  const tournamentOptions = useMemo(() => {
    return Array.isArray(tournamentData?.tournaments) ? tournamentData.tournaments : [];
  }, [tournamentData?.tournaments]);

  useEffect(() => {
    if (!hasAutoExportCountdown) return undefined;
    setCountdownNowMs(Date.now());
    const timer = setInterval(() => {
      setCountdownNowMs(Date.now());
    }, AUTO_EXPORT_COUNTDOWN_TICK_MS);
    return () => clearInterval(timer);
  }, [hasAutoExportCountdown]);

  useEffect(() => {
    setSelectionModel((previous) => previous.filter((id) => rowIdSet.has(String(id))));
  }, [rowIdSet]);

  const selectionIdSet = useMemo(
    () => new Set(selectionModel.map((id) => String(id))),
    [selectionModel]
  );

  const selectedRows = useMemo(
    () => rows.filter((row) => selectionIdSet.has(String(row.id))),
    [rows, selectionIdSet]
  );
  const selectedForceRows = useMemo(
    () => selectedRows.filter((row) => canForceRowToExport(row)),
    [selectedRows]
  );
  const selectedCleanR2Rows = useMemo(
    () => selectedRows.filter((row) => canCleanR2Row(row)),
    [selectedRows]
  );

  const selectedRow = useMemo(
    () => rows.find((row) => row.id === selectedRowId) || null,
    [rows, selectedRowId]
  );
  const selectedRowDetail = useMemo(() => {
    const requestedRecordingId = String(monitorRowDetailQuery?.originalArgs || "").trim();
    const detailRow = monitorRowDetailQuery?.data?.row || null;
    if (!selectedRow?.recordingId || !detailRow) return null;
    return requestedRecordingId === String(selectedRow.recordingId) ? detailRow : null;
  }, [
    monitorRowDetailQuery?.data?.row,
    monitorRowDetailQuery?.originalArgs,
    selectedRow?.recordingId,
  ]);
  const selectedRowDetailError = useMemo(() => {
    const requestedRecordingId = String(monitorRowDetailQuery?.originalArgs || "").trim();
    if (!selectedRow?.recordingId) return null;
    return requestedRecordingId === String(selectedRow.recordingId)
      ? monitorRowDetailQuery?.error || null
      : null;
  }, [monitorRowDetailQuery?.error, monitorRowDetailQuery?.originalArgs, selectedRow?.recordingId]);
  const selectedRowForDialog = selectedRowDetail || selectedRow;
  const selectedRowDetailLoading = Boolean(
    selectedRow && !selectedRowDetail && monitorRowDetailQuery?.isFetching
  );

  useEffect(() => {
    if (!selectedRow?.recordingId) return;
    void loadMonitorRowDetail(selectedRow.recordingId, true);
  }, [loadMonitorRowDetail, selectedRow?.recordingId]);

  const handleForceExport = useCallback(
    async (row) => {
      if (!row?.recordingId || forceExportingId || !canForceRowToExport(row)) {
        return;
      }

      setActionError("");
      setForceExportingId(row.recordingId);
      try {
        await forceLiveRecordingExport(row.recordingId).unwrap();
        toast.success("Đã chuyển sang hàng chờ xuất video");
        await refresh();
      } catch (error) {
        toast.error(
          error?.data?.message || error?.error || "Chưa chuyển sang xuất được, thử lại sau."
        );
        setActionError(
          error?.data?.message || error?.error || "Chưa chuyển sang xuất được, thử lại sau."
        );
      } finally {
        setForceExportingId(null);
      }
    },
    [forceExportingId, forceLiveRecordingExport, refresh]
  );

  const handleCleanR2 = useCallback(
    async (row) => {
      if (!row?.recordingId || cleaningR2Id) return;
      if (
        !(await confirmDialog({
          title: "Xoá hẳn bản ghi này?",
          text: "Các đoạn video trong kho tạm và bản ghi trên hệ thống sẽ mất hẳn, không lấy lại được.",
          items: [[pairText(row), placeText(row)].filter(Boolean).join(", ")],
          confirm: "Xoá bản ghi",
          danger: true,
        }))
      ) {
        return;
      }

      setActionError("");
      setCleaningR2Id(row.recordingId);
      try {
        const result = await trashLiveRecordingR2Assets(row.recordingId).unwrap();
        toast.success(result?.message || "Đã xoá bản ghi và các đoạn video trong kho tạm");
        await refresh();
      } catch (error) {
        toast.error(error?.data?.message || error?.error || "Chưa xoá được bản ghi, thử lại sau.");
        setActionError(
          error?.data?.message || error?.error || "Chưa xoá được bản ghi, thử lại sau."
        );
      } finally {
        setCleaningR2Id(null);
      }
    },
    [cleaningR2Id, trashLiveRecordingR2Assets, refresh]
  );

  const runBulkAction = useCallback(
    async ({ rows: targetRows, label, runner, ask = null }) => {
      if (!targetRows.length) {
        toast.info("Không có bản ghi nào phù hợp trong số đã chọn");
        return;
      }

      if (ask && !(await confirmDialog(ask))) {
        return;
      }

      setActionError("");
      setBulkAction({ label, total: targetRows.length, done: 0 });
      let successCount = 0;
      let errorCount = 0;
      let firstErrorMessage = "";

      for (let index = 0; index < targetRows.length; index += 1) {
        try {
          await runner(targetRows[index], index);
          successCount += 1;
        } catch (error) {
          errorCount += 1;
          if (!firstErrorMessage) {
            firstErrorMessage =
              error?.data?.message || error?.error || error?.message || "Chưa rõ nguyên nhân.";
          }
        } finally {
          setBulkAction({ label, total: targetRows.length, done: index + 1 });
        }
      }

      setBulkAction(null);
      await refresh();

      if (successCount > 0) {
        toast.success(`${label}: xong ${successCount} trên ${targetRows.length} bản ghi`);
      }
      if (errorCount > 0) {
        toast.warn(
          `${label}: ${errorCount} trên ${targetRows.length} bản ghi bị lỗi.${
            firstErrorMessage ? ` ${firstErrorMessage}` : ""
          }`
        );
      }
    },
    [refresh]
  );

  const handleBulkForceExport = useCallback(async () => {
    await runBulkAction({
      rows: selectedForceRows,
      label: "Chuyển sang xuất",
      runner: (row) => forceLiveRecordingExport(row.recordingId).unwrap(),
    });
  }, [forceLiveRecordingExport, runBulkAction, selectedForceRows]);

  const handleBulkCleanR2 = useCallback(async () => {
    await runBulkAction({
      rows: selectedCleanR2Rows,
      label: "Xoá bản ghi",
      ask: {
        title: `Xoá hẳn ${selectedCleanR2Rows.length} bản ghi đã chọn?`,
        text: "Các đoạn video trong kho tạm và bản ghi trên hệ thống sẽ mất hẳn, không lấy lại được.",
        items: [
          ...selectedCleanR2Rows
            .slice(0, 6)
            .map((row) =>
              [pairText(row), extractPublicMatchCode(row.matchCode), fmtDateTime(row.createdAt)]
                .filter(Boolean)
                .join(", ")
            ),
          ...(selectedCleanR2Rows.length > 6
            ? [`và ${selectedCleanR2Rows.length - 6} bản ghi khác`]
            : []),
        ],
        confirm: `Xoá ${selectedCleanR2Rows.length} bản ghi`,
        danger: true,
      },
      runner: (row) => trashLiveRecordingR2Assets(row.recordingId).unwrap(),
    });
  }, [runBulkAction, selectedCleanR2Rows, trashLiveRecordingR2Assets]);
  const busy = Boolean(forceExportingId || cleaningR2Id || bulkAction);

  const visibleRows = useMemo(() => sortVisible(rows, sort), [rows, sort]);
  const failed = Number(summary.failed || 0);
  const live = Number(summary.recording || 0) + Number(summary.uploading || 0);
  const workerDown = Boolean(workerHealth && !workerHealth.alive);
  let workerText = "Chưa rõ";
  if (workerHealth) workerText = workerDown ? "Không phản hồi" : "Đang chạy";
  const exporting = Number(summary.exporting || 0);
  const storePercent = Number(r2Storage.percentUsed || 0);
  const showOnly = (status) => {
    setSearch("");
    setTournamentFilter(null);
    setStatusFilter(status);
  };

  const issues = [];
  if (workerDown && exporting > 0) {
    issues.push({
      tone: "bad",
      text: `Máy xuất video không phản hồi, ${fmtNumber(exporting)} bản ghi đang chờ.`,
      action: "Xem các bản ghi này",
      onClick: () => showOnly("exporting"),
    });
  }
  if (failed) {
    issues.push({
      tone: "warn",
      text: `${fmtNumber(failed)} bản ghi bị lỗi.`,
      action: "Xem bản ghi lỗi",
      onClick: () => showOnly("failed"),
    });
  }
  if (storePercent >= 75) {
    issues.push({
      tone: storePercent >= 90 ? "bad" : "warn",
      text: `Kho tạm đã dùng ${fmtNumber(storePercent)}%, nên xoá bớt bản ghi cũ.`,
    });
  }
  if (auxiliaryError) {
    issues.push({
      tone: "warn",
      text: "Chưa tải được danh sách giải hoặc số liệu kho tạm, danh sách bản ghi vẫn dùng được.",
    });
  }
  const liveText = live
    ? `${fmtNumber(live)} trận đang được ghi hoặc tải lên.`
    : "Hiện không có trận nào đang ghi.";
  let verdict = (
    <Verdict
      tone={issues.some((it) => it.tone === "bad") ? "bad" : "warn"}
      title={issues.length === 1 ? "Có một việc cần xem" : `Có ${issues.length} việc cần xem`}
      text={liveText}
      issues={issues}
    />
  );
  if (!issues.length) {
    verdict = <Verdict tone="good" title="Ghi hình đang chạy tốt" text={liveText} />;
  }
  if (queryError) {
    verdict = (
      <Verdict
        tone="bad"
        title="Chưa tải được số liệu bản ghi"
        text={
          rows.length
            ? "Danh sách bên dưới là số liệu của lần tải trước."
            : "Máy chủ chưa trả lời. Bấm Tải lại, nếu vẫn lỗi thì xem trang Tình trạng máy chủ."
        }
        end={
          <Button variant="contained" onClick={() => void refresh()}>
            Tải lại
          </Button>
        }
      />
    );
  } else if (isInitialLoading) {
    verdict = <Skeleton variant="rounded" height={84} />;
  }

  const filtering = Boolean(search || tournamentFilter || statusFilter !== "ALL");
  const allChecked = rows.length > 0 && selectedRows.length === rows.length;
  const toggleRow = (id) =>
    setSelectionModel((current) =>
      current.some((x) => String(x) === String(id))
        ? current.filter((x) => String(x) !== String(id))
        : [...current, id]
    );
  const totalPages = Math.max(1, Math.ceil(count / paginationModel.pageSize) || 1);
  const stat = (label, status, note, tone) => ({
    label,
    value: summaryData
      ? fmtNumber(summary[status === "pending_export_window" ? "pendingExportWindow" : status])
      : "—",
    note: summaryData ? note : "",
    tone,
    active: statusFilter === status,
    onClick: () => setStatusFilter(statusFilter === status ? "ALL" : status),
  });

  let list;
  if (!rowsData && rowsError) {
    list = (
      <Empty
        icon="cloud_off"
        title="Chưa tải được danh sách bản ghi"
        action={
          <Button variant="outlined" color="inherit" onClick={() => void refresh()}>
            Tải lại
          </Button>
        }
      />
    );
  } else if (!rowsData) {
    list = (
      <div className="kit-card-body" aria-busy="true">
        <Skeleton variant="rounded" height={260} />
      </div>
    );
  } else if (!rows.length) {
    list = (
      <Empty
        icon={filtering ? "search_off" : "videocam_off"}
        title={filtering ? "Không có bản ghi nào khớp" : "Chưa có bản ghi nào"}
        text={
          filtering
            ? "Thử bỏ bớt điều kiện lọc."
            : "Khi trận được phát hoặc ghi hình từ app, bản ghi sẽ hiện ở đây."
        }
      />
    );
  } else {
    list = (
      <>
        <div className="gh-all">
          <label htmlFor="gh-all">
            <input
              id="gh-all"
              type="checkbox"
              className="gh-check"
              checked={allChecked}
              disabled={Boolean(bulkAction)}
              onChange={() => setSelectionModel(allChecked ? [] : rows.map((row) => row.id))}
            />
            Chọn tất cả trên trang này
          </label>
          <span className="kit-sub">
            Đã ghi {fmtDuration(summary.totalDurationSeconds || 0)},{" "}
            {fmtNumber(summary.uploadedSegments)} trên {fmtNumber(summary.totalSegments)} đoạn đã
            tải lên
          </span>
        </div>
        <ul className="kit-list">
          {visibleRows.map((row) => (
            <RecordingRow
              key={row.id}
              row={row}
              nowMs={countdownNowMs}
              checked={selectionIdSet.has(String(row.id))}
              onCheck={() => toggleRow(row.id)}
              onOpen={() => setSelectedRowId(row.id)}
              onForceExport={handleForceExport}
              onDelete={handleCleanR2}
              busy={busy}
            />
          ))}
        </ul>
        <div className="kit-pager">
          <span>{fmtNumber(count)} bản ghi</span>
          {totalPages > 1 ? (
            <Pagination
              color="primary"
              page={paginationModel.page + 1}
              count={totalPages}
              onChange={(_, page) =>
                setPaginationModel((current) =>
                  current.page === page - 1 ? current : { ...current, page: page - 1 }
                )
              }
            />
          ) : null}
        </div>
      </>
    );
  }

  return (
    <DashboardLayout>
      <DashboardNavbar />
      <PageTop
        desc="Theo dõi video các trận từ lúc máy quay gửi về tới khi xem lại được."
        actions={
          <>
            <LiveMark on={socketOn}>
              {socketOn
                ? "Đang cập nhật trực tiếp"
                : `Mất kết nối trực tiếp, tự tải lại mỗi ${Math.round(
                    monitorPollingInterval / 1000
                  )} giây`}
            </LiveMark>
            <Button
              variant="outlined"
              color="inherit"
              startIcon={<Icon>refresh</Icon>}
              onClick={() => void refresh()}
              disabled={isInitialLoading || isRefreshing}
            >
              Tải lại
            </Button>
          </>
        }
      />
      <div className="kit-stack">
        {verdict}
        {actionError ? (
          <Alert severity="error" onClose={() => setActionError("")}>
            {actionError}
          </Alert>
        ) : null}
        <Stats
          items={[
            stat("Đang ghi", "recording", "Máy quay đang chạy"),
            stat(
              "Đang tải lên",
              "uploading",
              `${fmtNumber(summary.pendingSegments)} đoạn đang chờ`
            ),
            stat(
              "Đang xuất",
              "exporting",
              `${fmtNumber(summary.pendingExportWindow)} bản ghi chờ tới giờ`,
              workerDown && exporting ? "bad" : undefined
            ),
            stat("Sẵn sàng", "ready", `Tổng ${fmtBytes(summary.totalSizeBytes || 0)}`),
            stat(
              "Lỗi",
              "failed",
              failed ? "Cần xem lại" : "Không có lỗi",
              failed ? "bad" : undefined
            ),
          ]}
        />
        <FilterBar
          onClear={filtering ? () => showOnly("ALL") : undefined}
          end={
            <>
              <Pick label="Xếp theo" value={sort} onChange={setSort} options={SORT_OPTIONS} />
              <Pick
                label="Mỗi trang"
                value={paginationModel.pageSize}
                onChange={(value) => setPaginationModel({ page: 0, pageSize: Number(value) })}
                options={[
                  DEFAULT_PAGE_SIZE,
                  ...PAGE_SIZE_OPTIONS.filter((n) => n !== DEFAULT_PAGE_SIZE),
                ].map((n) => ({ value: n, label: `${n} dòng` }))}
              />
            </>
          }
        >
          <SearchBox value={search} onChange={setSearch} placeholder="Tìm trận, giải, sân, lỗi" />
          <Autocomplete
            className="gh-tour"
            size="small"
            value={tournamentFilter}
            onChange={(_, newValue) => setTournamentFilter(newValue)}
            options={tournamentOptions.map((t) => t.name)}
            noOptionsText="Không có giải nào"
            renderInput={(params) => (
              // eslint-disable-next-line react/jsx-props-no-spreading
              <TextField {...params} placeholder="Tất cả giải" aria-label="Lọc theo giải" />
            )}
            renderOption={(props, option) => {
              const { key, ...rest } = props;
              const info = tournamentOptions.find((t) => t.name === option);
              return (
                // eslint-disable-next-line react/jsx-props-no-spreading
                <li key={key || option} {...rest}>
                  <div>
                    <div className="gh-wrap">{option}</div>
                    <div className="kit-row kit-sub">
                      {info?.status ? (
                        <StatusTag map={TOURNAMENT_STATUS} value={info.status} />
                      ) : null}
                      {fmtNumber(info?.count)} bản ghi
                    </div>
                  </div>
                </li>
              );
            }}
            clearOnEscape
          />
          <Pick
            label="Trạng thái"
            value={statusFilter}
            onChange={setStatusFilter}
            options={STATUS_OPTIONS}
          />
        </FilterBar>
        {selectionModel.length ? (
          <div className="gh-bulk">
            <strong>
              {bulkAction
                ? `${bulkAction.label}: ${bulkAction.done} trên ${bulkAction.total}`
                : `Đã chọn ${selectionModel.length} bản ghi`}
            </strong>
            <div className="kit-row">
              <Button
                size="small"
                variant="outlined"
                color="inherit"
                onClick={() => void handleBulkForceExport()}
                disabled={busy || selectedForceRows.length === 0}
              >
                Chuyển {selectedForceRows.length} bản ghi sang xuất
              </Button>
              <Button
                size="small"
                variant="outlined"
                color="error"
                onClick={() => void handleBulkCleanR2()}
                disabled={busy || selectedCleanR2Rows.length === 0}
              >
                Xoá {selectedCleanR2Rows.length} bản ghi
              </Button>
              <Button
                size="small"
                color="inherit"
                onClick={() => setSelectionModel([])}
                disabled={Boolean(bulkAction)}
              >
                Bỏ chọn
              </Button>
            </div>
            {bulkAction ? (
              <Bar value={bulkAction.total ? (bulkAction.done / bulkAction.total) * 100 : 0} />
            ) : null}
          </div>
        ) : null}
        <Section flush>{list}</Section>
        <StorageSection
          storage={storageData?.storage}
          error={storageError}
          onRetry={() => void refetchStorage()}
        />
        <Section className="gs-foldcard">
          <Fold title="Thông tin kỹ thuật về cập nhật trực tiếp">
            <Facts
              rows={[
                [
                  "Cách cập nhật gần nhất",
                  meta.lastPublishMode === "reconcile"
                    ? "Máy chủ đối chiếu lại toàn bộ"
                    : "Báo ngay khi có thay đổi",
                ],
                ["Sự kiện gần nhất", fmtRelative(meta.lastEventAt)],
                ["Lần báo gần nhất", fmtRelative(meta.lastPublishAt)],
                [
                  "Mã sự kiện",
                  <span key="r" className="gs-code">
                    {meta.lastEventReason || "bootstrap"}
                  </span>,
                ],
                ["Máy xuất video", workerText],
                ["Máy xuất báo về lúc", fmtRelative(workerHealth?.lastHeartbeatAt)],
              ]}
            />
          </Fold>
        </Section>
      </div>
      <Footer />
      <RecordingDetailDialog
        row={selectedRowForDialog}
        open={Boolean(selectedRow)}
        onClose={() => setSelectedRowId(null)}
        loadingDetail={selectedRowDetailLoading}
        detailError={selectedRowDetailError}
      />
    </DashboardLayout>
  );
}
