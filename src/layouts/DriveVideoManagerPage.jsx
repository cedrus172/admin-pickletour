/* eslint-disable react/prop-types */
import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "react-toastify";
import Icon from "@mui/material/Icon";
import {
  Alert,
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
  useBulkTrashLiveRecordingDriveAssetsMutation,
  useForceLiveRecordingExportMutation,
  useGetLiveRecordingAiCommentaryMonitorQuery,
  useGetLiveRecordingMonitorRowsQuery,
  useGetLiveRecordingMonitorSummaryQuery,
  useGetLiveRecordingMonitorTournamentsQuery,
  useLazyGetLiveRecordingDriveAssetQuery,
  useLazyGetLiveRecordingMonitorRowQuery,
  useMoveLiveRecordingDriveAssetMutation,
  useQueueLiveRecordingAiCommentaryMutation,
  useRenameLiveRecordingDriveAssetMutation,
  useRerenderLiveRecordingAiCommentaryMutation,
  useRetryLiveRecordingExportMutation,
  useTrashLiveRecordingDriveAssetMutation,
} from "slices/liveApiSlice";
import { Bar, LiveMark, Verdict } from "./giamsat/parts";
import {
  COMMENTARY_STATUS,
  LANGUAGES,
  MatchName,
  OpenLink,
  SegmentList,
  StageTag,
  StageText,
  VOICES,
  canPlay,
  commentaryKey,
  commentaryNote,
  errorVi,
  modeText,
  openUrl,
  pairText,
  playText,
  rawUrl,
} from "./giamsat/ghi";

const DEFAULT_PAGE_SIZE = 25;
const PAGE_SIZE_OPTIONS = [10, 25, 50, 100];
// Mục đầu là mặc định của trang
const STATUS_OPTIONS = [
  { value: "ready", label: "Sẵn sàng" },
  { value: "needs_action", label: "Chưa hoàn tất" },
  { value: "all", label: "Tất cả" },
  { value: "failed", label: "Lỗi" },
  { value: "pending_export_window", label: "Chờ giờ xuất" },
  { value: "exporting", label: "Đang xuất" },
  { value: "recording", label: "Đang ghi" },
  { value: "uploading", label: "Đang tải lên" },
];
const COMMENTARY_OPTIONS = [
  { value: "all", label: "Tất cả" },
  { value: "ready", label: "Đã có" },
  { value: "processing", label: "Đang chạy, đang chờ" },
  { value: "missing", label: "Chưa có" },
  { value: "failed", label: "Bị lỗi" },
];

async function copyTextToClipboard(value, successMessage = "Đã chép") {
  const normalized = String(value || "").trim();
  if (!normalized) {
    toast.info("Không có gì để chép");
    return false;
  }

  try {
    await navigator.clipboard.writeText(normalized);
    toast.success(successMessage);
    return true;
  } catch (_) {
    toast.error("Trình duyệt không cho chép, hãy chép tay.");
    return false;
  }
}

function getDriveAssetLabel(target) {
  return target === "ai" ? "bản có bình luận AI" : "video gốc";
}

function getDriveAssetFileId(row, target) {
  if (target === "ai") {
    return String(row?.aiCommentary?.dubbedDriveFileId || "").trim();
  }
  return String(row?.driveFileId || "").trim();
}

function canQueueAiCommentary(row, commentaryGlobalEnabled) {
  const status = String(row?.aiCommentary?.status || "idle").toLowerCase();
  return (
    commentaryGlobalEnabled && row?.status === "ready" && !["queued", "running"].includes(status)
  );
}

function canRerenderAiCommentary(row, commentaryGlobalEnabled) {
  return commentaryGlobalEnabled && row?.status === "ready";
}

function canRetryExport(row) {
  const stage = String(row?.exportPipeline?.stage || "").toLowerCase();
  const staleReason = String(row?.exportPipeline?.staleReason || "").toLowerCase();
  return (
    row?.status === "failed" ||
    stage === "stale_no_job" ||
    staleReason === "stale_no_job" ||
    staleReason === "worker_offline"
  );
}

function canForceExport(row) {
  return row?.status === "pending_export_window";
}

const aiKey = (commentary) => (commentary?.ready ? "completed" : commentaryKey(commentary));

/* ── Một video trong danh sách ── */
function VideoRow({ row, checked, onCheck, onOpen, act }) {
  const ai = row.aiCommentary || {};
  const raw = rawUrl(row);
  const retry = canRetryExport(row);
  const force = canForceExport(row);
  const sending = act.sendingId === row.recordingId;
  let main = (
    <Button size="small" variant="outlined" color="inherit" onClick={onOpen}>
      Xem chi tiết
    </Button>
  );
  if (retry || force) {
    const run = retry ? act.retry : act.force;
    main = (
      <Button
        size="small"
        variant="outlined"
        color="inherit"
        disabled={act.busy}
        onClick={() => run(row.recordingId)}
      >
        {sending ? "Đang gửi…" : retry ? "Xuất lại" : "Xuất ngay"}
      </Button>
    );
  } else if (canPlay(row)) {
    main = <OpenLink href={row.playbackUrl}>{playText(row)}</OpenLink>;
  }
  return (
    <li className="kit-item gh-row gh-drv" data-on={checked || undefined}>
      <input
        type="checkbox"
        className="gh-check"
        checked={checked}
        onChange={onCheck}
        aria-label={`Chọn ${pairText(row)}`}
      />
      <MatchName row={row} code={row.matchCode} onOpen={onOpen} />
      <StageText row={row} />
      <div className="gh-prog">
        <div>
          <StatusTag map={COMMENTARY_STATUS} value={aiKey(ai)} />
        </div>
        <div className={ai.error && act.aiOn && row.status === "ready" ? "gs-bad" : "kit-sub"}>
          {commentaryNote(row, act.aiOn, act.aiAuto)}
        </div>
      </div>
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
            { label: "Chi tiết, đổi tên, chuyển thư mục", icon: "info", onClick: onOpen },
            canPlay(row) && (retry || force)
              ? {
                  label: playText(row),
                  icon: "play_circle",
                  onClick: () => openUrl(row.playbackUrl),
                }
              : null,
            raw ? { label: "Tải tệp gốc", icon: "download", onClick: () => openUrl(raw) } : null,
            row.drivePreviewUrl
              ? {
                  label: "Mở trên Drive",
                  icon: "open_in_new",
                  onClick: () => openUrl(row.drivePreviewUrl),
                }
              : null,
            retry && force
              ? {
                  label: "Xuất ngay",
                  icon: "bolt",
                  disabled: act.busy,
                  onClick: () => act.force(row.recordingId),
                }
              : null,
            "-",
            ai.ready && ai.dubbedPlaybackUrl
              ? {
                  label: "Xem bản có bình luận AI",
                  icon: "record_voice_over",
                  onClick: () => openUrl(ai.dubbedPlaybackUrl),
                }
              : null,
            {
              label: "Lồng tiếng AI",
              icon: "mic",
              disabled: !canQueueAiCommentary(row, act.aiOn) || act.busy,
              onClick: () => act.comment(row.recordingId, false),
            },
            {
              label: "Lồng tiếng lại",
              icon: "replay",
              disabled: !canRerenderAiCommentary(row, act.aiOn) || act.busy,
              onClick: () => act.comment(row.recordingId, true),
            },
            row.driveFileId || ai.dubbedDriveFileId ? "-" : null,
            row.driveFileId
              ? {
                  label: "Xoá video gốc",
                  icon: "delete",
                  danger: true,
                  disabled: act.driveBusy,
                  onClick: () => act.drive(row, "source", "trash"),
                }
              : null,
            ai.dubbedDriveFileId
              ? {
                  label: "Xoá bản có bình luận AI",
                  icon: "delete",
                  danger: true,
                  disabled: act.driveBusy,
                  onClick: () => act.drive(row, "ai", "trash"),
                }
              : null,
          ]}
        />
      </div>
    </li>
  );
}

/* ── Đổi tên, chuyển thư mục, xoá một tệp trên Drive ── */
const ACTION_TEXT = {
  rename: {
    title: "Đổi tên",
    note: "Tên mới hiện ngay trên Google Drive.",
    submit: "Lưu tên mới",
  },
  move: {
    title: "Chuyển thư mục",
    note: "Tệp được chuyển sang thư mục khác trên Google Drive.",
    submit: "Chuyển thư mục",
  },
  trash: {
    title: "Xoá vĩnh viễn",
    note: "Tệp trên Google Drive sẽ mất hẳn, không lấy lại được. Người xem cũng không mở được video này nữa.",
    submit: "Xoá vĩnh viễn",
  },
};
function DriveAssetActionDialog({
  open,
  row,
  target,
  mode,
  assetQuery,
  draftName,
  draftFolderId,
  submitting,
  onChangeName,
  onChangeFolderId,
  onClose,
  onSubmit,
}) {
  if (!open || !row) return null;
  const words = ACTION_TEXT[mode];
  const file = assetQuery?.data?.file || null;
  const fileId = getDriveAssetFileId(row, target);
  const errorMessage =
    assetQuery?.error?.data?.message ||
    assetQuery?.error?.error ||
    assetQuery?.error?.message ||
    "";
  let name = file?.name || "Chưa rõ";
  if (assetQuery?.isFetching) name = "Đang đọc từ Drive…";

  return (
    <Dialog open={open} onClose={submitting ? undefined : onClose} maxWidth="sm" fullWidth>
      <DialogTitle>
        {words.title} {getDriveAssetLabel(target)}
      </DialogTitle>
      <DialogContent dividers>
        <div className="gs-gap">
          <MatchName row={row} code={row.matchCode} />
          <Facts rows={[["Tên tệp hiện tại", name]]} />
          {mode === "trash" ? (
            <Alert severity="warning">{words.note}</Alert>
          ) : (
            <p className="kit-sub">{words.note}</p>
          )}
          {errorMessage ? (
            <Alert severity="warning">Chưa đọc được tệp trên Drive. {errorMessage}</Alert>
          ) : null}
          {mode === "rename" ? (
            <TextField
              autoFocus
              fullWidth
              size="small"
              label="Tên mới"
              value={draftName}
              onChange={(event) => onChangeName(event.target.value)}
              disabled={submitting}
            />
          ) : null}
          {mode === "move" ? (
            <TextField
              autoFocus
              fullWidth
              size="small"
              label="Mã thư mục đích"
              value={draftFolderId}
              onChange={(event) => onChangeFolderId(event.target.value)}
              helperText="Là đoạn cuối trong địa chỉ khi mở thư mục trên Drive. Để trống thì dùng thư mục mặc định."
              disabled={submitting}
            />
          ) : null}
          <Fold>
            <Facts
              rows={[
                ["Mã tệp trên Drive", fileId || "—"],
                [
                  "Mã thư mục hiện tại",
                  Array.isArray(file?.parents) && file.parents.length
                    ? file.parents.join(", ")
                    : "—",
                ],
              ]}
            />
          </Fold>
        </div>
      </DialogContent>
      <DialogActions>
        <Button variant="outlined" color="inherit" onClick={onClose} disabled={submitting}>
          Huỷ
        </Button>
        <Button
          onClick={onSubmit}
          color={mode === "trash" ? "error" : "primary"}
          variant="contained"
          disabled={submitting || !fileId || (mode === "rename" && !String(draftName || "").trim())}
        >
          {submitting ? "Đang xử lý…" : words.submit}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

function FileMenu({ row, target, act }) {
  if (!getDriveAssetFileId(row, target)) return null;
  const item = (mode, label, icon, danger) => ({
    label,
    icon,
    danger,
    disabled: act.driveBusy,
    onClick: () => act.drive(row, target, mode),
  });
  return (
    <MoreMenu
      label={`Sửa tệp ${getDriveAssetLabel(target)} trên Drive`}
      items={[
        item("rename", "Đổi tên tệp", "edit"),
        item("move", "Chuyển thư mục", "drive_file_move"),
        "-",
        item("trash", "Xoá vĩnh viễn", "delete", true),
      ]}
    />
  );
}

function RecordingDetailDialog({ row, open, onClose, act, loadingDetail, detailError }) {
  if (!row) return null;
  const segments = Array.isArray(row?.segmentSummary?.segments) ? row.segmentSummary.segments : [];
  const raw = rawUrl(row);
  const ai = row?.aiCommentary || {};
  const missingDriveLinks =
    row.status === "ready" && !raw && !row.drivePreviewUrl && !row.playbackUrl;
  const retry = canRetryExport(row);
  const force = canForceExport(row);

  return (
    <Dialog open={open} onClose={onClose} maxWidth="md" fullWidth scroll="paper">
      <DialogTitle>Chi tiết video</DialogTitle>
      <DialogContent dividers>
        <div className="kit-stack gs-facts">
          <div className="gs-gap">
            <MatchName row={row} code={row.matchCode} />
            <div className="gs-tags">
              <StageTag row={row} />
              <Tag>{modeText(row)}</Tag>
            </div>
          </div>
          {row.error ? <Alert severity="error">{errorVi(row.error)}</Alert> : null}
          {missingDriveLinks ? (
            <Alert severity="warning">
              Video báo đã xong nhưng chưa có đường dẫn xem hay tệp trên Drive.
            </Alert>
          ) : null}
          {row.status !== "ready" && !row.error ? <StageText row={row} /> : null}
          {retry || force ? (
            <div className="kit-row">
              {retry ? (
                <Button
                  size="small"
                  variant="outlined"
                  color="inherit"
                  disabled={act.busy}
                  onClick={() => act.retry(row.recordingId)}
                >
                  Xuất lại
                </Button>
              ) : null}
              {force ? (
                <Button
                  size="small"
                  variant="outlined"
                  color="inherit"
                  disabled={act.busy}
                  onClick={() => act.force(row.recordingId)}
                >
                  Xuất ngay
                </Button>
              ) : null}
            </div>
          ) : null}

          <div className="gs-gap">
            <h6 className="gs-h">Video gốc</h6>
            <div className="kit-row">
              <OpenLink href={row.playbackUrl}>{playText(row)}</OpenLink>
              <OpenLink href={raw}>Tải tệp gốc</OpenLink>
              <OpenLink href={row.drivePreviewUrl}>Mở trên Drive</OpenLink>
              <FileMenu row={row} target="source" act={act} />
            </div>
            <Facts
              rows={[
                ["Thời lượng", fmtDuration(row.durationSeconds || 0)],
                ["Dung lượng", fmtBytes(row.sizeBytes || 0)],
                [
                  "Đoạn đã tải lên",
                  `${row.segmentSummary?.uploadedSegments || 0} trên ${
                    row.segmentSummary?.totalSegments || 0
                  }`,
                ],
                ["Số lần đã xuất", fmtNumber(row.exportAttempts)],
                ["Bắt đầu ghi", fmtDateTime(row.createdAt)],
                ["Ghi xong", fmtDateTime(row.finalizedAt)],
                row.scheduledExportAt ? ["Hẹn xuất", fmtDateTime(row.scheduledExportAt)] : null,
                ["Xem được từ", fmtDateTime(row.readyAt)],
                ["Cập nhật", fmtRelative(row.updatedAt)],
              ].filter(Boolean)}
            />
          </div>

          <div className="gs-gap">
            <h6 className="gs-h">Bản có bình luận AI</h6>
            <div className="kit-row">
              <StatusTag map={COMMENTARY_STATUS} value={aiKey(ai)} />
              <OpenLink href={ai.ready ? ai.dubbedPlaybackUrl : null}>
                Xem bản có bình luận
              </OpenLink>
              <FileMenu row={row} target="ai" act={act} />
            </div>
            {ai.error ? <Alert severity="error">{errorVi(ai.error)}</Alert> : null}
            {ai.renderedAt || ai.voicePreset || ai.language ? (
              <Facts
                rows={[
                  ["Ngôn ngữ", LANGUAGES[ai.language] || ai.language || "—"],
                  ["Giọng", VOICES[ai.voicePreset] || ai.voicePreset || "—"],
                  ["Xong lúc", fmtDateTime(ai.renderedAt)],
                ]}
              />
            ) : null}
          </div>

          {detailError ? (
            <Alert severity="warning">
              Chưa tải được danh sách đoạn mới nhất, đang hiện số liệu tóm tắt.
            </Alert>
          ) : null}
          {loadingDetail ? <LinearProgress /> : null}
          {segments.length ? (
            <Fold title={`Từng đoạn video (${fmtNumber(segments.length)})`}>
              <SegmentList segments={segments} />
            </Fold>
          ) : null}
          {!segments.length && !loadingDetail ? (
            <p className="kit-sub">Chưa có đoạn video nào được lưu.</p>
          ) : null}
          <Fold>
            <div className="gs-gap">
              <Facts
                rows={[
                  ["Mã bản ghi", row.recordingId || "—"],
                  ["Mã trận", row.matchId || "—"],
                  ["Mã tệp gốc trên Drive", row.driveFileId || "—"],
                  ["Mã tệp có bình luận", ai.dubbedDriveFileId || "—"],
                  ["Cách đăng nhập Drive", row.driveAuthMode || "—"],
                  ["Nguồn video", row.source?.label || row.source?.type || "—"],
                  ["Mã video nguồn", row.source?.videoId || "—"],
                  ["Mã trang nguồn", row.source?.pageId || "—"],
                  ["Kho tạm", [row.r2TargetId, row.r2BucketName].filter(Boolean).join(", ") || "—"],
                  ["Bước đang ghi nhận", row.exportPipeline?.stage || "—"],
                  ["Mã lượt lồng tiếng", ai.latestJobId || "—"],
                  ["Dấu nhận diện video", ai.sourceFingerprint || "—"],
                ]}
              />
              <div className="kit-row">
                {row.driveFileId ? (
                  <Button
                    size="small"
                    variant="outlined"
                    color="inherit"
                    onClick={() => copyTextToClipboard(row.driveFileId, "Đã chép mã tệp Drive")}
                  >
                    Chép mã tệp Drive
                  </Button>
                ) : null}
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

export default function DriveVideoManagerPage() {
  const socket = useSocket();
  const [socketOn, setSocketOn] = useState(Boolean(socket?.connected));
  const [search, setSearch] = useState("");
  const [viewMode, setViewMode] = useState("ready");
  const [statusFilter, setStatusFilter] = useState("ready");
  const [commentaryFilter, setCommentaryFilter] = useState("all");
  const [tournamentFilter, setTournamentFilter] = useState("");
  const [paginationModel, setPaginationModel] = useState({
    page: 0,
    pageSize: DEFAULT_PAGE_SIZE,
  });
  const [selectionModel, setSelectionModel] = useState([]);
  const [selectedRowId, setSelectedRowId] = useState(null);
  const [retryingRecordingId, setRetryingRecordingId] = useState(null);
  const [forcingRecordingId, setForcingRecordingId] = useState(null);
  const [queueingCommentaryId, setQueueingCommentaryId] = useState(null);
  const [rerenderingCommentaryId, setRerenderingCommentaryId] = useState(null);
  const [bulkAction, setBulkAction] = useState(null);
  const [bulkTrashSourceSubmitting, setBulkTrashSourceSubmitting] = useState(false);
  const [driveActionDialog, setDriveActionDialog] = useState({
    open: false,
    rowId: null,
    target: "source",
    mode: "rename",
  });
  const [driveActionName, setDriveActionName] = useState("");
  const [driveActionFolderId, setDriveActionFolderId] = useState("");
  const [driveActionSubmitting, setDriveActionSubmitting] = useState(false);
  const deferredSearch = useDeferredValue(search);
  const realtimeTimerRef = useRef(null);
  const lastRealtimeRefetchAtRef = useRef(0);

  const rowsQueryArgs = useMemo(
    () => ({
      section: "all",
      status: statusFilter,
      commentary: commentaryFilter,
      view: viewMode,
      tournament: tournamentFilter,
      q: deferredSearch.trim(),
      page: paginationModel.page + 1,
      limit: paginationModel.pageSize,
    }),
    [
      commentaryFilter,
      deferredSearch,
      paginationModel.page,
      paginationModel.pageSize,
      statusFilter,
      tournamentFilter,
      viewMode,
    ]
  );
  const {
    data: rowsPage,
    error: rowsError,
    isLoading: isRowsLoading,
    isFetching: isRowsFetching,
    refetch: refetchRows,
  } = useGetLiveRecordingMonitorRowsQuery(rowsQueryArgs, {
    pollingInterval: socketOn ? 0 : 15000,
    refetchOnMountOrArgChange: true,
  });
  const {
    data: summaryData,
    error: summaryError,
    isFetching: isSummaryFetching,
    refetch: refetchSummary,
  } = useGetLiveRecordingMonitorSummaryQuery(
    { section: "all" },
    {
      pollingInterval: socketOn ? 0 : 15000,
      refetchOnMountOrArgChange: true,
    }
  );
  const {
    data: tournamentsData,
    isFetching: isTournamentsFetching,
    refetch: refetchTournaments,
  } = useGetLiveRecordingMonitorTournamentsQuery(
    { section: "all" },
    {
      pollingInterval: socketOn ? 300000 : 60000,
      refetchOnMountOrArgChange: true,
    }
  );
  const {
    data: commentaryMonitor,
    isFetching: commentaryFetching,
    refetch: refetchCommentaryMonitor,
  } = useGetLiveRecordingAiCommentaryMonitorQuery(undefined, {
    pollingInterval: socketOn ? 0 : 15000,
    refetchOnMountOrArgChange: true,
  });

  const [retryExport] = useRetryLiveRecordingExportMutation();
  const [forceExport] = useForceLiveRecordingExportMutation();
  const [queueAiCommentary] = useQueueLiveRecordingAiCommentaryMutation();
  const [rerenderAiCommentary] = useRerenderLiveRecordingAiCommentaryMutation();
  const [loadDriveAsset, driveAssetQuery] = useLazyGetLiveRecordingDriveAssetQuery();
  const [loadMonitorRowDetail, monitorRowDetailQuery] = useLazyGetLiveRecordingMonitorRowQuery();
  const [renameDriveAsset] = useRenameLiveRecordingDriveAssetMutation();
  const [moveDriveAsset] = useMoveLiveRecordingDriveAssetMutation();
  const [trashDriveAsset] = useTrashLiveRecordingDriveAssetMutation();
  const [bulkTrashDriveAssets] = useBulkTrashLiveRecordingDriveAssetsMutation();
  const commentaryGlobalEnabled = Boolean(commentaryMonitor?.settings?.enabled);
  const commentaryAutoEnabled = Boolean(commentaryMonitor?.settings?.autoGenerateAfterDriveUpload);
  const queryError = rowsError || summaryError || null;
  // Giữ nguyên một mảng giữa các lần vẽ: mảng [] mới mỗi lần sẽ làm effect bên dưới chạy mãi
  const rows = useMemo(() => (Array.isArray(rowsPage?.rows) ? rowsPage.rows : []), [rowsPage]);
  const summary =
    summaryData?.summary &&
    typeof summaryData.summary === "object" &&
    !Array.isArray(summaryData.summary)
      ? summaryData.summary
      : {};
  const count = Number(rowsPage?.count || 0);
  const pageCount = Math.max(1, Number(rowsPage?.pages || 1));

  useEffect(() => {
    setSelectionModel((previous) => {
      const next = previous.filter((id) => rows.some((row) => String(row.id) === String(id)));
      return next.length === previous.length ? previous : next;
    });
  }, [rows]);

  useEffect(() => {
    setSelectionModel([]);
    setPaginationModel((previous) => (previous.page === 0 ? previous : { ...previous, page: 0 }));
  }, [commentaryFilter, deferredSearch, statusFilter, tournamentFilter, viewMode]);

  useEffect(() => {
    if (!rowsPage?.page) return;
    const nextPageIndex = Math.max(0, Number(rowsPage.page || 1) - 1);
    setPaginationModel((previous) =>
      previous.page === nextPageIndex ? previous : { ...previous, page: nextPageIndex }
    );
  }, [rowsPage?.page]);

  const tournamentOptions = useMemo(() => {
    const items = Array.isArray(tournamentsData?.tournaments) ? tournamentsData.tournaments : [];
    return items
      .map((item) => ({
        value: String(item?.name || "").trim(),
        label: String(item?.name || "").trim(),
        count: Number(item?.count || 0),
      }))
      .filter((item) => item.value);
  }, [tournamentsData?.tournaments]);

  const selectedRows = useMemo(
    () => rows.filter((row) => selectionModel.includes(row.id)),
    [rows, selectionModel]
  );

  const selectedRetryRows = useMemo(
    () => selectedRows.filter((row) => canRetryExport(row)),
    [selectedRows]
  );
  const selectedForceRows = useMemo(
    () => selectedRows.filter((row) => canForceExport(row)),
    [selectedRows]
  );
  const selectedQueueAiRows = useMemo(
    () => selectedRows.filter((row) => canQueueAiCommentary(row, commentaryGlobalEnabled)),
    [commentaryGlobalEnabled, selectedRows]
  );
  const selectedRerenderAiRows = useMemo(
    () => selectedRows.filter((row) => canRerenderAiCommentary(row, commentaryGlobalEnabled)),
    [commentaryGlobalEnabled, selectedRows]
  );
  const selectedTrashSourceRows = useMemo(
    () => selectedRows.filter((row) => Boolean(getDriveAssetFileId(row, "source"))),
    [selectedRows]
  );
  const selectedFileIds = useMemo(
    () =>
      [
        ...new Set(selectedRows.map((row) => String(row.driveFileId || "").trim()).filter(Boolean)),
      ].join("\n"),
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
  const driveActionRow = useMemo(
    () => rows.find((row) => row.id === driveActionDialog.rowId) || null,
    [driveActionDialog.rowId, rows]
  );
  const activeDriveAssetQuery = useMemo(() => {
    const queryArgs = driveAssetQuery?.originalArgs || {};
    if (!driveActionDialog.open) {
      return {
        data: null,
        error: null,
        isFetching: false,
      };
    }

    const sameRow =
      String(queryArgs.recordingId || "") === String(driveActionRow?.recordingId || "");
    const sameTarget =
      String(queryArgs.target || "source") === String(driveActionDialog.target || "source");

    return {
      data: sameRow && sameTarget ? driveAssetQuery?.data || null : null,
      error: sameRow && sameTarget ? driveAssetQuery?.error || null : null,
      isFetching: Boolean(driveAssetQuery?.isFetching && sameRow && sameTarget),
    };
  }, [
    driveActionDialog.open,
    driveActionDialog.target,
    driveActionRow?.recordingId,
    driveAssetQuery?.data,
    driveAssetQuery?.error,
    driveAssetQuery?.isFetching,
    driveAssetQuery?.originalArgs,
  ]);

  useEffect(() => {
    if (!driveActionDialog.open) return;
    const file = activeDriveAssetQuery?.data?.file || null;
    if (!file) return;

    if (driveActionDialog.mode === "rename") {
      setDriveActionName(file?.name || "");
    } else if (driveActionDialog.mode === "move") {
      setDriveActionFolderId(file?.parentId || "");
    }
  }, [activeDriveAssetQuery?.data, driveActionDialog.mode, driveActionDialog.open]);

  useEffect(() => {
    if (!selectedRow?.recordingId) return;
    void loadMonitorRowDetail(selectedRow.recordingId, true);
  }, [loadMonitorRowDetail, selectedRow?.recordingId]);

  const refreshRealtime = useCallback(() => {
    refetchRows();
    refetchSummary();
    refetchCommentaryMonitor();
  }, [refetchCommentaryMonitor, refetchRows, refetchSummary]);

  const refreshAll = useCallback(() => {
    refreshRealtime();
    refetchTournaments();
  }, [refreshRealtime, refetchTournaments]);

  const scheduleRealtimeRefetch = useCallback(
    (delayMs = 200) => {
      const now = Date.now();
      const gapMs = Math.max(0, 1500 - (now - lastRealtimeRefetchAtRef.current));
      const waitMs = Math.max(delayMs, gapMs);
      if (realtimeTimerRef.current) return;
      realtimeTimerRef.current = setTimeout(() => {
        realtimeTimerRef.current = null;
        lastRealtimeRefetchAtRef.current = Date.now();
        refreshRealtime();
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
      scheduleRealtimeRefetch(100);
    };
    const handleDisconnect = () => setSocketOn(false);
    const handleUpdate = (payload = {}) => {
      const changedRecordingIds = Array.isArray(payload?.recordingIds)
        ? payload.recordingIds.map((value) => String(value || "").trim())
        : [];
      if (
        selectedRow?.recordingId &&
        changedRecordingIds.includes(String(selectedRow.recordingId))
      ) {
        void loadMonitorRowDetail(selectedRow.recordingId, true);
      }
      scheduleRealtimeRefetch();
    };

    setSocketOn(Boolean(socket.connected));
    socket.on("connect", handleConnect);
    socket.on("disconnect", handleDisconnect);
    socket.on("recordings-v2:update", handleUpdate);
    if (socket.connected) {
      handleConnect();
    }

    return () => {
      try {
        socket.emit("recordings-v2:unwatch");
      } catch (_) {}
      socket.off("connect", handleConnect);
      socket.off("disconnect", handleDisconnect);
      socket.off("recordings-v2:update", handleUpdate);
    };
  }, [loadMonitorRowDetail, scheduleRealtimeRefetch, selectedRow?.recordingId, socket]);

  const busy = Boolean(
    retryingRecordingId ||
      forcingRecordingId ||
      queueingCommentaryId ||
      rerenderingCommentaryId ||
      bulkTrashSourceSubmitting ||
      driveActionSubmitting ||
      bulkAction
  );

  const runBulkAction = useCallback(
    async ({ rows: targetRows, label, runner }) => {
      if (!targetRows.length) {
        toast.info(`Không có video nào phù hợp để ${label.toLowerCase()}.`);
        return;
      }

      setBulkAction({ label, total: targetRows.length, done: 0 });
      let successCount = 0;
      let errorCount = 0;
      let firstErrorMessage = "";

      for (let index = 0; index < targetRows.length; index += 1) {
        try {
          await runner(targetRows[index], index);
          successCount += 1;
        } catch (apiError) {
          errorCount += 1;
          if (!firstErrorMessage) {
            firstErrorMessage =
              apiError?.data?.message ||
              apiError?.error ||
              apiError?.message ||
              "Không rõ nguyên nhân.";
          }
        } finally {
          setBulkAction({ label, total: targetRows.length, done: index + 1 });
        }
      }

      setBulkAction(null);
      refreshAll();

      if (successCount > 0) {
        toast.success(`${label}: xong ${successCount} trên ${targetRows.length} video.`);
      }
      if (errorCount > 0) {
        toast.warn(
          `${label}: ${errorCount} trên ${targetRows.length} video bị lỗi.${
            firstErrorMessage ? ` ${firstErrorMessage}` : ""
          }`
        );
      }
    },
    [refreshAll]
  );

  const handleRetryExport = async (recordingId) => {
    try {
      setRetryingRecordingId(recordingId);
      await retryExport(recordingId).unwrap();
      toast.success("Đã đưa vào hàng chờ xuất lại");
      refreshAll();
    } catch (apiError) {
      toast.error(apiError?.data?.message || apiError?.error || "Chưa xuất lại được, thử lại sau.");
    } finally {
      setRetryingRecordingId(null);
    }
  };

  const handleForceExport = async (recordingId) => {
    try {
      setForcingRecordingId(recordingId);
      await forceExport(recordingId).unwrap();
      toast.success("Đã chuyển lên xuất ngay");
      refreshAll();
    } catch (apiError) {
      toast.error(
        apiError?.data?.message || apiError?.error || "Chưa xuất ngay được, thử lại sau."
      );
    } finally {
      setForcingRecordingId(null);
    }
  };

  const handleQueueCommentary = async (recordingId, rerender = false) => {
    try {
      if (rerender) {
        setRerenderingCommentaryId(recordingId);
        await rerenderAiCommentary(recordingId).unwrap();
        toast.success("Đã xếp hàng để lồng tiếng lại");
      } else {
        setQueueingCommentaryId(recordingId);
        await queueAiCommentary(recordingId).unwrap();
        toast.success("Đã xếp hàng để lồng tiếng AI");
      }
      refreshAll();
    } catch (apiError) {
      toast.error(
        apiError?.data?.message ||
          apiError?.error ||
          (rerender
            ? "Chưa lồng tiếng lại được, thử lại sau."
            : "Chưa xếp hàng lồng tiếng được, thử lại sau.")
      );
    } finally {
      setQueueingCommentaryId(null);
      setRerenderingCommentaryId(null);
    }
  };

  const closeDriveActionDialog = useCallback(() => {
    setDriveActionDialog({
      open: false,
      rowId: null,
      target: "source",
      mode: "rename",
    });
    setDriveActionName("");
    setDriveActionFolderId("");
  }, []);

  const openDriveActionDialog = useCallback(
    (row, target, mode) => {
      const fileId = getDriveAssetFileId(row, target);
      if (!fileId) {
        toast.info(`Chưa có ${getDriveAssetLabel(target)} trên Drive.`);
        return;
      }

      setDriveActionDialog({
        open: true,
        rowId: row.id,
        target,
        mode,
      });
      setDriveActionName("");
      setDriveActionFolderId("");

      loadDriveAsset({
        recordingId: row.recordingId,
        target,
      })
        .unwrap()
        .catch((apiError) => {
          toast.warn(
            apiError?.data?.message ||
              apiError?.error ||
              `Chưa đọc được thông tin ${getDriveAssetLabel(target)} trên Drive.`
          );
        });
    },
    [loadDriveAsset]
  );

  const handleSubmitDriveAction = useCallback(async () => {
    if (!driveActionRow) return;

    try {
      setDriveActionSubmitting(true);
      const payload = {
        recordingId: driveActionRow.recordingId,
        target: driveActionDialog.target,
      };
      const assetLabel = getDriveAssetLabel(driveActionDialog.target);

      if (driveActionDialog.mode === "rename") {
        await renameDriveAsset({
          ...payload,
          name: String(driveActionName || "").trim(),
        }).unwrap();
        toast.success(`Đã đổi tên ${assetLabel}`);
      } else if (driveActionDialog.mode === "move") {
        await moveDriveAsset({
          ...payload,
          folderId: String(driveActionFolderId || "").trim(),
        }).unwrap();
        toast.success(`Đã chuyển thư mục cho ${assetLabel}`);
      } else {
        await trashDriveAsset(payload).unwrap();
        toast.success(`Đã xoá vĩnh viễn ${assetLabel} trên Drive`);
      }

      closeDriveActionDialog();
      refreshAll();
    } catch (apiError) {
      toast.error(
        apiError?.data?.message ||
          apiError?.error ||
          `Chưa xử lý được ${getDriveAssetLabel(driveActionDialog.target)}, thử lại sau.`
      );
    } finally {
      setDriveActionSubmitting(false);
    }
  }, [
    closeDriveActionDialog,
    driveActionDialog.mode,
    driveActionDialog.target,
    driveActionFolderId,
    driveActionName,
    driveActionRow,
    moveDriveAsset,
    refreshAll,
    renameDriveAsset,
    trashDriveAsset,
  ]);

  const handleSubmitBulkTrashSource = useCallback(async () => {
    if (!selectedTrashSourceRows.length) {
      toast.info("Các video đã chọn chưa có tệp gốc trên Drive.");
      return;
    }

    const recordingIds = [
      ...new Set(
        selectedTrashSourceRows.map((row) => String(row.recordingId || "").trim()).filter(Boolean)
      ),
    ];

    const ok = await confirmDialog({
      title: `Xoá vĩnh viễn ${recordingIds.length} video gốc?`,
      text: "Tệp trên Google Drive sẽ mất hẳn, không lấy lại được. Bản có bình luận AI vẫn giữ nguyên.",
      items: selectedTrashSourceRows.map((row) =>
        [pairText(row), row.matchCode ? `trận ${row.matchCode}` : ""].filter(Boolean).join(", ")
      ),
      confirm: `Xoá ${recordingIds.length} video`,
      danger: true,
    });
    if (!ok) return;

    try {
      setBulkTrashSourceSubmitting(true);
      const result = await bulkTrashDriveAssets({
        recordingIds,
        target: "source",
      }).unwrap();
      const failedRecordingIds = new Set(
        (Array.isArray(result?.results) ? result.results : [])
          .filter((item) => item && item.ok === false)
          .map((item) => String(item.recordingId || "").trim())
          .filter(Boolean)
      );
      const total = Number(result?.total || recordingIds.length);
      const deletedCount = Number(result?.deletedCount || 0);
      const failedCount =
        Number(result?.failedCount || 0) +
        (Array.isArray(result?.invalidRecordingIds) ? result.invalidRecordingIds.length : 0);
      const firstErrorMessage =
        (Array.isArray(result?.results)
          ? result.results.find((item) => item && item.ok === false)?.message
          : "") || "";

      refreshAll();
      setSelectionModel(
        selectedTrashSourceRows
          .filter((row) => failedRecordingIds.has(String(row.recordingId || "").trim()))
          .map((row) => row.id)
      );

      if (deletedCount > 0) {
        toast.success(`Đã xoá ${deletedCount} trên ${total} video gốc`);
      }
      if (failedCount > 0) {
        toast.warn(
          `${failedCount} trên ${total} video chưa xoá được.${
            firstErrorMessage ? ` ${firstErrorMessage}` : ""
          }`
        );
      }
    } catch (apiError) {
      toast.error(
        apiError?.data?.message || apiError?.error || "Chưa xoá được các video gốc, thử lại sau."
      );
    } finally {
      setBulkTrashSourceSubmitting(false);
    }
  }, [bulkTrashDriveAssets, refreshAll, selectedTrashSourceRows]);

  const handlePresetChange = useCallback((nextValue) => {
    setViewMode(nextValue);
    if (nextValue === "ready") {
      setStatusFilter("ready");
      setCommentaryFilter("all");
      return;
    }
    if (nextValue === "needs_action") {
      setStatusFilter("needs_action");
      setCommentaryFilter("all");
      return;
    }
    if (nextValue === "ai_ready") {
      setStatusFilter("all");
      setCommentaryFilter("ready");
      return;
    }
    setStatusFilter("all");
    setCommentaryFilter("all");
  }, []);

  // Đổi trạng thái thì đổi luôn nhóm đang xem, để hai điều kiện không loại trừ nhau
  const changeStatus = (value) => {
    setStatusFilter(value);
    setViewMode(["ready", "needs_action"].includes(value) ? value : "all");
  };
  const changeCommentary = (value) => {
    setCommentaryFilter(value);
    if (viewMode === "ai_ready" && value !== "ready") setViewMode("all");
  };
  const clearFilters = () => {
    setSearch("");
    setTournamentFilter("");
    handlePresetChange("ready");
  };
  const filtering = Boolean(
    search || tournamentFilter || statusFilter !== "ready" || commentaryFilter !== "all"
  );

  const act = {
    busy,
    driveBusy: driveActionSubmitting,
    sendingId: retryingRecordingId || forcingRecordingId,
    aiOn: commentaryGlobalEnabled,
    aiAuto: commentaryAutoEnabled,
    retry: handleRetryExport,
    force: handleForceExport,
    comment: handleQueueCommentary,
    drive: openDriveActionDialog,
  };

  const failed = Number(summary.failed || 0);
  const needsAction = Number(summary.needsAction || 0);
  const processing = Number(summary.exporting || 0) + Number(summary.pendingExportWindow || 0);
  // "needsAction" của máy chủ gồm mọi video chưa sẵn sàng, trừ phần đang chạy bình thường
  const missingLinks = Math.max(
    0,
    needsAction -
      failed -
      processing -
      Number(summary.recording || 0) -
      Number(summary.uploading || 0)
  );
  let verdict = (
    <Verdict
      tone="good"
      title="Kho video đang ổn"
      text={
        processing
          ? `${fmtNumber(processing)} video đang chờ hoặc đang được đưa lên Drive.`
          : "Không có video nào lỗi, kẹt hay thiếu đường dẫn."
      }
    />
  );
  if (queryError) {
    verdict = (
      <Verdict
        tone="bad"
        title="Chưa tải được kho video"
        text={
          rowsPage
            ? "Danh sách bên dưới là số liệu của lần tải trước."
            : "Máy chủ chưa trả lời. Bấm Tải lại, nếu vẫn lỗi thì xem trang Tình trạng máy chủ."
        }
        end={
          <Button variant="contained" onClick={refreshAll}>
            Tải lại
          </Button>
        }
      />
    );
  } else if (!summaryData) {
    verdict = <Skeleton variant="rounded" height={84} />;
  } else if (failed || missingLinks) {
    const issues = [];
    if (failed) {
      issues.push({
        tone: "bad",
        text: `${fmtNumber(failed)} video xuất không thành công.`,
        action: "Xem và xuất lại",
        onClick: () => changeStatus("failed"),
      });
    }
    if (missingLinks) {
      issues.push({
        tone: "warn",
        text: `${fmtNumber(missingLinks)} video bị kẹt hoặc thiếu đường dẫn Drive.`,
        action: "Xem video chưa hoàn tất",
        onClick: () => handlePresetChange("needs_action"),
      });
    }
    verdict = (
      <Verdict
        tone={failed ? "bad" : "warn"}
        title={issues.length === 1 ? "Có một việc cần xem" : `Có ${issues.length} việc cần xem`}
        text={
          processing
            ? `${fmtNumber(processing)} video khác đang chờ hoặc đang được đưa lên Drive.`
            : "Các video còn lại đều ổn."
        }
        issues={issues}
      />
    );
  }

  const stat = (label, value, note, active, onClick, tone) => ({
    label,
    value: summaryData ? fmtNumber(value) : "—",
    note,
    tone,
    active,
    onClick,
  });
  const allOn = statusFilter === "all" && commentaryFilter === "all";

  const pageIds = rows.map((row) => row.id);
  const allChecked = Boolean(pageIds.length) && selectionModel.length === pageIds.length;
  const toggle = (id) =>
    setSelectionModel((previous) =>
      previous.includes(id) ? previous.filter((x) => x !== id) : [...previous, id]
    );
  const bulkButton = (label, targets, runner) => (
    <Button
      size="small"
      variant="outlined"
      color="inherit"
      disabled={busy || !targets.length}
      onClick={() => runBulkAction({ rows: targets, label, runner })}
    >
      {label} ({fmtNumber(targets.length)})
    </Button>
  );

  let list;
  if (!rowsPage && rowsError) {
    list = (
      <Empty
        icon="cloud_off"
        title="Chưa tải được danh sách video"
        action={
          <Button variant="outlined" color="inherit" onClick={refreshAll}>
            Tải lại
          </Button>
        }
      />
    );
  } else if (isRowsLoading || !rowsPage) {
    list = (
      <div className="kit-card-body" aria-busy="true">
        <Skeleton variant="rounded" height={260} />
      </div>
    );
  } else if (!rows.length) {
    list = (
      <Empty
        icon={filtering ? "search_off" : "movie"}
        title={filtering ? "Không có video nào khớp" : "Chưa có video nào trên Drive"}
        text={
          filtering
            ? "Thử bỏ bớt điều kiện lọc."
            : "Trận ghi xong và xuất thành công sẽ hiện ở đây."
        }
        action={
          filtering ? null : (
            <Button variant="outlined" color="inherit" onClick={() => handlePresetChange("all")}>
              Xem mọi bản ghi
            </Button>
          )
        }
      />
    );
  } else {
    list = (
      <>
        <div className="gh-all">
          <label htmlFor="gh-drive-all">
            <input
              id="gh-drive-all"
              type="checkbox"
              className="gh-check"
              checked={allChecked}
              onChange={() => setSelectionModel(allChecked ? [] : pageIds)}
            />
            Chọn tất cả trên trang này
          </label>
        </div>
        <ul className="kit-list">
          {rows.map((row) => (
            <VideoRow
              key={row.id}
              row={row}
              checked={selectionModel.includes(row.id)}
              onCheck={() => toggle(row.id)}
              onOpen={() => setSelectedRowId(row.id)}
              act={act}
            />
          ))}
        </ul>
        <div className="kit-pager">
          <span>{fmtNumber(count)} video</span>
          {pageCount > 1 ? (
            <Pagination
              color="primary"
              page={paginationModel.page + 1}
              count={pageCount}
              onChange={(_, page) =>
                setPaginationModel((previous) =>
                  previous.page === page - 1 ? previous : { ...previous, page: page - 1 }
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
        desc="Xem, tải, đổi tên, chuyển thư mục và xoá video trận đã lưu trên Google Drive."
        actions={
          <>
            <LiveMark on={socketOn}>
              {socketOn
                ? "Đang cập nhật trực tiếp"
                : "Mất kết nối trực tiếp, tự tải lại mỗi 15 giây"}
            </LiveMark>
            <Button
              variant="outlined"
              color="inherit"
              startIcon={<Icon>refresh</Icon>}
              onClick={refreshAll}
              disabled={
                isRowsFetching || isSummaryFetching || isTournamentsFetching || commentaryFetching
              }
            >
              Tải lại
            </Button>
          </>
        }
      />
      <div className="kit-stack">
        {verdict}
        <Stats
          items={[
            stat(
              "Sẵn sàng",
              summary.ready,
              "Đã có trên Drive",
              statusFilter === "ready" && commentaryFilter === "all",
              () => handlePresetChange("ready")
            ),
            stat(
              "Chưa hoàn tất",
              summary.needsAction,
              "Chưa xong hoặc thiếu đường dẫn",
              statusFilter === "needs_action",
              () => handlePresetChange("needs_action")
            ),
            stat(
              "Lỗi",
              summary.failed,
              "Cần xuất lại",
              statusFilter === "failed",
              () => changeStatus("failed"),
              failed ? "bad" : undefined
            ),
            {
              label: "Đang xử lý",
              value: summaryData ? fmtNumber(processing) : "—",
              note: "Đang xuất và chờ giờ xuất",
            },
            stat(
              "Có bình luận AI",
              summary.commentaryReady,
              "Đã lồng tiếng xong",
              viewMode === "ai_ready",
              () => handlePresetChange("ai_ready")
            ),
            stat("Tất cả", summary.total, "Mọi bản ghi", allOn, () => handlePresetChange("all")),
          ]}
        />
        <FilterBar
          onClear={filtering ? clearFilters : undefined}
          end={
            <Pick
              label="Mỗi trang"
              value={paginationModel.pageSize}
              onChange={(value) => setPaginationModel({ page: 0, pageSize: Number(value) })}
              options={[
                DEFAULT_PAGE_SIZE,
                ...PAGE_SIZE_OPTIONS.filter((n) => n !== DEFAULT_PAGE_SIZE),
              ].map((n) => ({ value: n, label: `${n} dòng` }))}
            />
          }
        >
          <SearchBox value={search} onChange={setSearch} placeholder="Tìm trận, giải, tệp, lỗi" />
          <Pick
            label="Trạng thái"
            value={statusFilter}
            onChange={changeStatus}
            options={STATUS_OPTIONS}
          />
          <Pick
            label="Bình luận AI"
            value={commentaryFilter}
            onChange={changeCommentary}
            options={COMMENTARY_OPTIONS}
          />
          <Pick
            label="Giải"
            value={tournamentFilter}
            onChange={setTournamentFilter}
            options={[
              { value: "", label: "Tất cả" },
              ...tournamentOptions.map((option) => ({
                value: option.value,
                label: `${option.label} (${option.count})`,
              })),
            ]}
          />
        </FilterBar>
        {selectionModel.length || bulkAction ? (
          <div className="gh-bulk">
            <strong>Đã chọn {fmtNumber(selectionModel.length)} video</strong>
            <div className="kit-row">
              {bulkButton("Xuất lại", selectedRetryRows, (row) =>
                retryExport(row.recordingId).unwrap()
              )}
              {bulkButton("Xuất ngay", selectedForceRows, (row) =>
                forceExport(row.recordingId).unwrap()
              )}
              {bulkButton("Lồng tiếng AI", selectedQueueAiRows, (row) =>
                queueAiCommentary(row.recordingId).unwrap()
              )}
              {bulkButton("Lồng tiếng lại", selectedRerenderAiRows, (row) =>
                rerenderAiCommentary(row.recordingId).unwrap()
              )}
              <Button
                size="small"
                variant="outlined"
                color="error"
                disabled={busy || !selectedTrashSourceRows.length}
                onClick={handleSubmitBulkTrashSource}
              >
                {bulkTrashSourceSubmitting
                  ? "Đang xoá…"
                  : `Xoá video gốc (${fmtNumber(selectedTrashSourceRows.length)})`}
              </Button>
              <Button
                size="small"
                color="inherit"
                disabled={busy}
                onClick={() => setSelectionModel([])}
              >
                Bỏ chọn
              </Button>
              <MoreMenu
                label="Thao tác khác với video đã chọn"
                items={[
                  {
                    label: "Chép mã tệp Drive",
                    icon: "content_copy",
                    disabled: !selectedFileIds,
                    onClick: () =>
                      copyTextToClipboard(selectedFileIds, "Đã chép mã tệp của các video đã chọn"),
                  },
                ]}
              />
            </div>
            {bulkAction ? (
              <>
                <span className="kit-sub">
                  {bulkAction.label}: {bulkAction.done} trên {bulkAction.total}, đang làm lần lượt
                  từng video.
                </span>
                <Bar
                  value={
                    bulkAction.total > 0
                      ? Math.round((bulkAction.done / bulkAction.total) * 100)
                      : 0
                  }
                />
              </>
            ) : null}
          </div>
        ) : null}
        <Section flush>{list}</Section>
      </div>
      <Footer />

      <RecordingDetailDialog
        row={selectedRowForDialog}
        open={Boolean(selectedRow)}
        onClose={() => setSelectedRowId(null)}
        act={act}
        loadingDetail={selectedRowDetailLoading}
        detailError={selectedRowDetailError}
      />
      <DriveAssetActionDialog
        open={driveActionDialog.open && Boolean(driveActionRow)}
        row={driveActionRow}
        target={driveActionDialog.target}
        mode={driveActionDialog.mode}
        assetQuery={activeDriveAssetQuery}
        draftName={driveActionName}
        draftFolderId={driveActionFolderId}
        submitting={driveActionSubmitting}
        onChangeName={setDriveActionName}
        onChangeFolderId={setDriveActionFolderId}
        onClose={closeDriveActionDialog}
        onSubmit={handleSubmitDriveAction}
      />
    </DashboardLayout>
  );
}
