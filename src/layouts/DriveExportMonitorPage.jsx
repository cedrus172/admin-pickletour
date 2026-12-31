/* eslint-disable react/prop-types */
import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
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
  useForceLiveRecordingExportMutation,
  useGetLiveRecordingAiCommentaryMonitorQuery,
  useGetLiveRecordingMonitorExportQueueQuery,
  useGetLiveRecordingMonitorRowQuery,
  useGetLiveRecordingMonitorRowsQuery,
  useGetLiveRecordingMonitorSummaryQuery,
  useGetLiveRecordingWorkerHealthQuery,
  useQueueLiveRecordingAiCommentaryMutation,
  useCleanLiveRecordingR2SourceMutation,
  useRerenderLiveRecordingAiCommentaryMutation,
  useRetryLiveRecordingExportMutation,
} from "slices/liveApiSlice";
import { Bar, LiveMark, Verdict } from "./giamsat/parts";
import {
  COMMENTARY_STATUS,
  JobRow,
  LANGUAGES,
  MatchName,
  OpenLink,
  SegmentList,
  StageTag,
  StageText,
  TONES,
  VOICES,
  canPlay,
  commentaryKey,
  commentaryNote,
  errorVi,
  gatewayText,
  isStuck,
  modeText,
  openUrl,
  pairText,
  playText,
  rawUrl,
  showsStage,
  stageOf,
} from "./giamsat/ghi";

const AI_PAGE = "/admin/live-recording-ai-commentary-monitor";
const DEFAULT_PAGE_SIZE = 25;
const PAGE_SIZE_OPTIONS = [10, 25, 50, 100];

const STATUS_OPTIONS = [
  { value: "ALL", label: "Tất cả" },
  { value: "pending_export_window", label: "Chờ giờ xuất" },
  { value: "exporting", label: "Đang xuất" },
  { value: "ready", label: "Sẵn sàng" },
  { value: "failed", label: "Lỗi" },
];
const SORT_OPTIONS = [
  { value: "newest", label: "Mới cập nhật" },
  { value: "oldest", label: "Cập nhật lâu nhất" },
  { value: "status", label: "Trạng thái" },
];

function getTimestampMs(value) {
  const ts = new Date(value || 0).getTime();
  return Number.isFinite(ts) ? ts : 0;
}

function buildQueueSnapshotItems(
  entriesByRecordingId = {},
  rowsByRecordingId = new Map(),
  kind = "waiting"
) {
  return Object.entries(entriesByRecordingId || {}).map(([recordingId, entry]) => ({
    kind,
    recordingId: String(recordingId || ""),
    position:
      Number.isFinite(Number(entry?.position)) && Number(entry.position) > 0
        ? Number(entry.position)
        : null,
    jobId: entry?.jobId ? String(entry.jobId) : null,
    scheduledAt: entry?.scheduledAt || null,
    row: rowsByRecordingId.get(String(recordingId || "")) || null,
  }));
}

function buildFallbackQueueItem(row, kind = "waiting") {
  if (!row?.recordingId) return null;
  return {
    kind,
    recordingId: String(row.recordingId),
    position:
      Number.isFinite(Number(row?.exportPipeline?.queuePosition)) &&
      Number(row.exportPipeline.queuePosition) > 0
        ? Number(row.exportPipeline.queuePosition)
        : null,
    jobId: row?.exportPipeline?.jobId || null,
    scheduledAt: row?.scheduledExportAt || row?.exportPipeline?.scheduledExportAt || null,
    row,
  };
}

function dedupeQueueItems(items = []) {
  const seen = new Set();
  return items.filter((item) => {
    const key = String(item?.recordingId || "").trim();
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function sortQueueItemsByPosition(items = []) {
  return [...items].sort((a, b) => {
    const aPos = Number.isFinite(Number(a?.position))
      ? Number(a.position)
      : Number.MAX_SAFE_INTEGER;
    const bPos = Number.isFinite(Number(b?.position))
      ? Number(b.position)
      : Number.MAX_SAFE_INTEGER;
    if (aPos !== bPos) return aPos - bPos;

    const aUpdatedAt = getTimestampMs(a?.row?.updatedAt || a?.scheduledAt);
    const bUpdatedAt = getTimestampMs(b?.row?.updatedAt || b?.scheduledAt);
    if (aUpdatedAt !== bUpdatedAt) return aUpdatedAt - bUpdatedAt;

    return String(a?.recordingId || "").localeCompare(String(b?.recordingId || ""));
  });
}

function sortQueueItemsBySchedule(items = []) {
  return [...items].sort((a, b) => {
    const aScheduledAt = getTimestampMs(
      a?.scheduledAt || a?.row?.scheduledExportAt || a?.row?.exportPipeline?.scheduledExportAt
    );
    const bScheduledAt = getTimestampMs(
      b?.scheduledAt || b?.row?.scheduledExportAt || b?.row?.exportPipeline?.scheduledExportAt
    );
    if (aScheduledAt !== bScheduledAt) return aScheduledAt - bScheduledAt;

    const aUpdatedAt = getTimestampMs(a?.row?.updatedAt);
    const bUpdatedAt = getTimestampMs(b?.row?.updatedAt);
    if (aUpdatedAt !== bUpdatedAt) return aUpdatedAt - bUpdatedAt;

    return String(a?.recordingId || "").localeCompare(String(b?.recordingId || ""));
  });
}

function canRetryExport(row) {
  const stage = row?.exportPipeline?.stage || "";
  const staleReason = row?.exportPipeline?.staleReason || "";
  return (
    row?.status === "failed" ||
    stage === "stale_no_job" ||
    staleReason === "stale_no_job" ||
    staleReason === "worker_offline"
  );
}

function canForceExportNow(row) {
  const stage = row?.exportPipeline?.stage || "";
  return (
    row?.status === "pending_export_window" ||
    row?.status === "uploading" ||
    (row?.status === "exporting" &&
      [
        "queued",
        "queued_retry",
        "delayed_until_window",
        "awaiting_queue_sync",
        "stale_no_job",
      ].includes(stage))
  );
}

function canCleanR2Source(row) {
  return Boolean(
    row?.sourceCleanupStatus !== "completed" &&
      (row?.driveFileId || row?.driveRawUrl || row?.drivePreviewUrl || row?.status === "ready")
  );
}

// Mốc ước lượng cho từng bước, máy xuất không báo phần trăm thật
const PIPELINE_STAGE_PERCENT = {
  delayed_until_window: 10,
  queued: 5,
  queued_retry: 5,
  awaiting_queue_sync: 8,
  downloading: 25,
  merging: 55,
  uploading_drive: 80,
  cleaning_r2: 95,
  completed: 100,
};

const ACTIVE_QUEUE_STAGES = new Set([
  "downloading",
  "downloading_facebook_vod",
  "merging",
  "uploading_drive",
  "cleaning_r2",
]);

const SCHEDULED_QUEUE_STAGES = new Set([
  "queued_retry",
  "delayed_until_window",
  "waiting_facebook_vod",
]);

/* ── Nút của một bản ghi, dùng ở danh sách, hàng chờ và hộp chi tiết ── */
function ExportRow({ row, act, onOpen }) {
  const key = commentaryKey(row.aiCommentary);
  const ready = row.status === "ready";
  const canQueue = act.aiOn && ready && !["queued", "running"].includes(key);
  const canRerender = act.aiOn && ready;
  const retry = canRetryExport(row);
  const force = canForceExportNow(row);
  let main = (
    <Button size="small" variant="outlined" color="inherit" onClick={onOpen}>
      Xem
    </Button>
  );
  if (retry) {
    main = (
      <Button
        size="small"
        variant="outlined"
        color="inherit"
        disabled={act.busy}
        onClick={() => act.retry(row.recordingId)}
      >
        {act.retryingId === row.recordingId ? "Đang gửi…" : "Xuất lại"}
      </Button>
    );
  } else if (force) {
    main = (
      <Button
        size="small"
        variant="outlined"
        color="inherit"
        disabled={act.busy}
        onClick={() => act.force(row.recordingId)}
      >
        {act.forcingId === row.recordingId ? "Đang gửi…" : "Xuất ngay"}
      </Button>
    );
  } else if (canPlay(row)) {
    main = <OpenLink href={row.playbackUrl}>{playText(row)}</OpenLink>;
  }
  const raw = rawUrl(row);
  return (
    <li className="kit-item gh-row gh-exp">
      <MatchName row={row} code={row.matchCode} onOpen={onOpen} />
      <StageText row={row} />
      <div className="gh-prog">
        <div>
          <StatusTag map={COMMENTARY_STATUS} value={key} />
        </div>
        <div className={row.aiCommentary?.error && act.aiOn && ready ? "gs-bad" : "kit-sub"}>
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
            { label: "Chi tiết bản ghi", icon: "info", onClick: onOpen },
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
            row.aiCommentary?.ready && row.aiCommentary?.dubbedPlaybackUrl
              ? {
                  label: "Xem bản có bình luận AI",
                  icon: "record_voice_over",
                  onClick: () => openUrl(row.aiCommentary.dubbedPlaybackUrl),
                }
              : null,
            {
              label: "Lồng tiếng AI",
              icon: "mic",
              disabled: !canQueue || act.aiBusy,
              onClick: () => act.comment(row.recordingId, false),
            },
            {
              label: "Lồng tiếng lại",
              icon: "replay",
              disabled: !canRerender || act.aiBusy,
              onClick: () => act.comment(row.recordingId, true),
            },
            canCleanR2Source(row) ? "-" : null,
            canCleanR2Source(row)
              ? {
                  label: "Dọn kho tạm",
                  hint: "Xoá các đoạn gốc, giữ video trên Drive",
                  icon: "delete_sweep",
                  danger: true,
                  disabled: act.busy,
                  onClick: () => act.clean(row.recordingId),
                }
              : null,
          ]}
        />
      </div>
    </li>
  );
}

function WorkerSection({ health, error, currentExportRow }) {
  const worker = health?.worker || null;
  const stage = currentExportRow?.exportPipeline?.stage || null;
  const busy = health?.alive && worker?.currentRecordingId;
  const percent = stage ? PIPELINE_STAGE_PERCENT[stage] ?? null : null;
  let state = <Tag>Đang tắt</Tag>;
  if (health?.status === "busy") state = <Tag tone="info">Đang xuất video</Tag>;
  else if (health?.alive) state = <Tag tone="good">Đang chạy, chưa có việc</Tag>;
  else if (health?.status === "stale") state = <Tag tone="warn">Không phản hồi</Tag>;

  return (
    <Section
      title="Máy xuất video"
      desc="Ghép các đoạn thành một video rồi tải lên Drive, mỗi lần một bản ghi."
      actions={error && !health ? null : state}
    >
      <div className="gs-gap gs-facts">
        {error && !health ? (
          <Alert severity="error">Chưa tải được tình trạng máy xuất video.</Alert>
        ) : null}
        {busy ? (
          <div className="gh-prog">
            <strong>
              {currentExportRow ? pairText(currentExportRow) : "Đang xử lý một bản ghi"}
            </strong>
            {percent !== null ? <Bar value={percent} /> : <LinearProgress />}
            <div className="kit-sub">
              {[
                currentExportRow?.matchCode ? `Trận ${currentExportRow.matchCode}` : "",
                stage ? stageOf(currentExportRow).label.toLowerCase() : "",
                percent !== null ? `khoảng ${percent}%` : "",
                worker?.currentJobStartedAt
                  ? `bắt đầu ${fmtRelative(worker.currentJobStartedAt)}`
                  : "",
              ]
                .filter(Boolean)
                .join(", ")}
            </div>
          </div>
        ) : null}
        <Facts
          rows={[
            ["Báo về lần cuối", fmtRelative(health?.lastHeartbeatAt, "Chưa từng")],
            ["Xong bản gần nhất", fmtDateTime(worker?.lastCompletedAt, "Chưa có")],
          ]}
        />
        {worker?.lastFailedReason ? (
          <Alert severity="warning">
            Lỗi gần nhất lúc {fmtDateTime(worker.lastFailedAt)}: {errorVi(worker.lastFailedReason)}
          </Alert>
        ) : null}
        <Fold>
          <Facts
            rows={[
              ["Tên chương trình", worker?.workerName || "—"],
              ["Máy", worker?.hostname || "—"],
              ["Số tiến trình", worker?.pid || "—"],
              ["Bản ghi đang xử lý", worker?.currentRecordingId || "Không có"],
              ["Bắt đầu lúc", fmtDateTime(worker?.currentJobStartedAt)],
              ["Tín hiệu còn hạn", health?.ttlSeconds > 0 ? `${health.ttlSeconds} giây` : "Đã hết"],
            ]}
          />
        </Fold>
      </div>
    </Section>
  );
}

function CommentarySection({ monitor, error, currentRow }) {
  const settings = monitor?.settings || {};
  const { activeJob } = monitor || {};
  const summary = monitor?.summary || {};
  const recent = Array.isArray(monitor?.recentJobs) ? monitor.recentJobs.slice(0, 4) : [];
  const current = currentRow?.aiCommentary || null;
  let state = null;
  if (monitor && !settings.enabled) state = <Tag>Đang tắt</Tag>;
  else if (monitor) {
    state = settings.autoGenerateAfterDriveUpload ? (
      <Tag tone="good">Tự chạy sau khi lên Drive</Tag>
    ) : (
      <Tag tone="info">Bật, chỉ chạy khi bấm tay</Tag>
    );
  }
  return (
    <Section
      title="Bình luận viên AI"
      desc="Lồng tiếng bình luận vào video sau khi đã lên Drive."
      actions={state}
    >
      <div className="gs-gap gs-facts">
        {error ? <Alert severity="error">Chưa tải được tình trạng bình luận viên AI.</Alert> : null}
        {!monitor && !error ? <Skeleton variant="rounded" height={90} /> : null}
        {monitor && monitor.gatewayHealth?.overallStatus !== "online" ? (
          <Alert severity="warning">{gatewayText(monitor.gatewayHealth)}</Alert>
        ) : null}
        {activeJob ? <JobRow job={activeJob} detailed /> : null}
        {monitor ? (
          <Facts
            rows={[
              ["Đang xếp hàng", fmtNumber(summary.queued)],
              ["Đang chạy", fmtNumber(summary.running)],
              ["Bị lỗi", fmtNumber(summary.failed)],
            ]}
          />
        ) : null}
        {current?.ready && current?.dubbedPlaybackUrl ? (
          <div className="kit-row">
            <span className="kit-sub">Bản ghi đang xử lý đã có sẵn một bản bình luận AI.</span>
            <OpenLink href={current.dubbedPlaybackUrl}>Xem bản có bình luận</OpenLink>
          </div>
        ) : null}
        <Link className="kit-link" to={AI_PAGE}>
          Mở trang Bình luận viên AI
        </Link>
        {recent.length ? (
          <Fold title={`Lần chạy gần đây (${recent.length})`}>
            <ul className="gh-segs">
              {recent.map((job) => (
                <li key={job.id}>
                  <JobRow job={job} />
                </li>
              ))}
            </ul>
          </Fold>
        ) : null}
        {monitor ? (
          <Fold title="Giọng đang dùng">
            <Facts
              rows={[
                [
                  "Giọng",
                  VOICES[settings.defaultVoicePreset] || settings.defaultVoicePreset || "—",
                ],
                [
                  "Ngôn ngữ",
                  LANGUAGES[settings.defaultLanguage] || settings.defaultLanguage || "—",
                ],
                [
                  "Tông giọng",
                  TONES[settings.defaultTonePreset] || settings.defaultTonePreset || "—",
                ],
              ]}
            />
          </Fold>
        ) : null}
      </div>
    </Section>
  );
}

function ActionButtons({ row, act, onOpen }) {
  return (
    <div className="kit-row">
      {onOpen ? (
        <Button size="small" variant="outlined" color="inherit" onClick={() => onOpen(row)}>
          Xem chi tiết
        </Button>
      ) : null}
      {canRetryExport(row) ? (
        <Button
          size="small"
          variant="outlined"
          color="inherit"
          disabled={act.busy}
          onClick={() => act.retry(row.recordingId)}
        >
          {act.retryingId === row.recordingId ? "Đang gửi…" : "Xuất lại"}
        </Button>
      ) : null}
      {canForceExportNow(row) ? (
        <Button
          size="small"
          variant="outlined"
          color="inherit"
          disabled={act.busy}
          onClick={() => act.force(row.recordingId)}
        >
          {act.forcingId === row.recordingId ? "Đang gửi…" : "Xuất ngay"}
        </Button>
      ) : null}
      <OpenLink href={canPlay(row) ? row.playbackUrl : null}>{playText(row)}</OpenLink>
    </div>
  );
}

function RecordingDetailDialog({ row, open, onClose, loadingDetail, detailError, act }) {
  if (!row) return null;
  const segments = row?.segmentSummary?.segments || [];
  const stage = stageOf(row);
  const raw = rawUrl(row);
  const missingDriveLinks =
    row.status === "ready" && !raw && !row.drivePreviewUrl && !row.playbackUrl;
  return (
    <Dialog open={open} onClose={onClose} maxWidth="md" fullWidth scroll="paper">
      <DialogTitle>Chi tiết xuất video</DialogTitle>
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
              Bản ghi báo đã xong nhưng chưa có đường dẫn xem hay tệp trên Drive.
            </Alert>
          ) : null}
          {!["ready", "failed"].includes(row.status) && stage.label ? (
            <Alert severity={stage.tone === "bad" ? "warning" : "info"}>
              {stage.label}. {stage.detail}
            </Alert>
          ) : null}
          <ActionButtons row={row} act={act} />
          <div className="kit-row">
            <OpenLink href={raw}>Tải tệp gốc</OpenLink>
            <OpenLink href={row.drivePreviewUrl}>Mở trên Drive</OpenLink>
            {canCleanR2Source(row) ? (
              <Button
                size="small"
                color="error"
                disabled={act.busy}
                onClick={() => act.clean(row.recordingId)}
              >
                {act.cleaningId === row.recordingId ? "Đang dọn…" : "Dọn kho tạm"}
              </Button>
            ) : null}
          </div>
          <Facts
            rows={[
              ["Thời lượng", fmtDuration(row.durationSeconds || 0)],
              ["Dung lượng video", fmtBytes(row.sizeBytes || 0)],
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
                  ["Mã trận", row.matchCode || row.matchId || "—"],
                  ["Mã lượt xuất", row.exportPipeline?.jobId || "—"],
                  ["Bước đang ghi nhận", row.exportPipeline?.stage || "—"],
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

/* ── Hàng chờ xuất ── */
function QueueItem({ item, act, onOpenDetail }) {
  const { row } = item;
  const scheduledAt =
    item.scheduledAt || row?.scheduledExportAt || row?.exportPipeline?.scheduledExportAt || null;
  const stage = row ? stageOf(row) : null;
  let line = row?.error ? errorVi(row.error) : stage?.detail || "";
  if (!line && scheduledAt) line = `Dự kiến lúc ${fmtDateTime(scheduledAt)}.`;
  if (!line && !["active", "attention"].includes(item.kind)) line = "Đang chờ tới lượt.";
  return (
    <li>
      <div className="kit-row">
        {item.position ? <Tag tone="info">Thứ {item.position}</Tag> : null}
        {row ? <StageTag row={row} /> : null}
      </div>
      {row ? (
        <MatchName row={row} code={row.matchCode} />
      ) : (
        <strong>
          Bản ghi <span className="gs-code">{item.recordingId}</span>
        </strong>
      )}
      <div>
        {[row?.error || showsStage(row) ? "" : stage?.label, line].filter(Boolean).join(". ") ||
          "Không rõ nguyên nhân."}
      </div>
      {row?.updatedAt ? (
        <div className="kit-sub">
          Cập nhật {fmtRelative(row.updatedAt)}
          {item.jobId ? (
            <>
              , mã lượt <span className="gs-code">{String(item.jobId).slice(0, 24)}</span>
            </>
          ) : null}
        </div>
      ) : null}
      {row ? <ActionButtons row={row} act={act} onOpen={onOpenDetail} /> : null}
    </li>
  );
}

function QueueGroup({ title, hint, items, empty, act, onOpenDetail }) {
  return (
    <div>
      <h6 className="gs-h">
        {title} ({fmtNumber(items.length)})
      </h6>
      <p className="kit-sub">{items.length ? hint : empty}</p>
      <ul className="gh-segs">
        {items.map((item) => (
          <QueueItem
            key={`${item.kind}-${item.recordingId}`}
            item={item}
            act={act}
            onOpenDetail={onOpenDetail}
          />
        ))}
      </ul>
    </div>
  );
}

function ExportQueueDialog({
  open,
  onClose,
  onRefresh,
  onOpenDetail,
  act,
  rows = [],
  currentExportRow = null,
  queueSnapshot = null,
  generatedAt = null,
}) {
  const queueData = useMemo(() => {
    const safeRows = Array.isArray(rows) ? rows : [];
    const rowsByRecordingId = new Map(
      safeRows.filter((row) => row?.recordingId).map((row) => [String(row.recordingId), row])
    );

    const activeItems = dedupeQueueItems(
      [
        ...buildQueueSnapshotItems(queueSnapshot?.activeByRecordingId, rowsByRecordingId, "active"),
        ...(currentExportRow ? [buildFallbackQueueItem(currentExportRow, "active")] : []),
        ...safeRows
          .filter(
            (row) =>
              row?.exportPipeline?.inWorker ||
              ACTIVE_QUEUE_STAGES.has(String(row?.exportPipeline?.stage || ""))
          )
          .map((row) => buildFallbackQueueItem(row, "active")),
      ].filter(Boolean)
    );

    const waitingItems = sortQueueItemsByPosition(
      dedupeQueueItems(
        [
          ...buildQueueSnapshotItems(
            queueSnapshot?.waitingByRecordingId,
            rowsByRecordingId,
            "waiting"
          ),
          ...safeRows
            .filter((row) => String(row?.exportPipeline?.stage || "") === "queued")
            .map((row) => buildFallbackQueueItem(row, "waiting")),
        ].filter(Boolean)
      )
    );

    const delayedItems = sortQueueItemsBySchedule(
      dedupeQueueItems(
        [
          ...buildQueueSnapshotItems(
            queueSnapshot?.delayedByRecordingId,
            rowsByRecordingId,
            "delayed"
          ),
          ...safeRows
            .filter(
              (row) =>
                row?.status === "pending_export_window" ||
                SCHEDULED_QUEUE_STAGES.has(String(row?.exportPipeline?.stage || ""))
            )
            .map((row) => buildFallbackQueueItem(row, "delayed")),
        ].filter(Boolean)
      )
    );

    const syncingItems = dedupeQueueItems(
      safeRows
        .filter((row) => String(row?.exportPipeline?.stage || "") === "awaiting_queue_sync")
        .map((row) => buildFallbackQueueItem(row, "sync"))
        .filter(Boolean)
    ).sort((a, b) => getTimestampMs(b?.row?.updatedAt) - getTimestampMs(a?.row?.updatedAt));

    const attentionItems = dedupeQueueItems(
      safeRows
        .filter((row) => canRetryExport(row))
        .map((row) => buildFallbackQueueItem(row, "attention"))
        .filter(Boolean)
    ).sort((a, b) => getTimestampMs(b?.row?.updatedAt) - getTimestampMs(a?.row?.updatedAt));

    return {
      activeItems,
      waitingItems,
      delayedItems,
      syncingItems,
      attentionItems,
    };
  }, [currentExportRow, queueSnapshot, rows]);

  const activeCount = Math.max(
    queueData.activeItems.length,
    Number(queueSnapshot?.activeCount) || 0
  );
  const waitingCount = Math.max(
    queueData.waitingItems.length,
    Number(queueSnapshot?.waitingCount) || 0
  );
  const delayedCount = Math.max(
    queueData.delayedItems.length,
    Number(queueSnapshot?.delayedCount) || 0
  );

  return (
    <Dialog open={open} onClose={onClose} maxWidth="md" fullWidth scroll="paper">
      <DialogTitle>Hàng chờ xuất video</DialogTitle>
      <DialogContent dividers>
        <div className="kit-stack">
          <Stats
            items={[
              { label: "Đang chạy", value: fmtNumber(activeCount) },
              { label: "Chờ tới lượt", value: fmtNumber(waitingCount) },
              { label: "Hẹn giờ, chờ thử lại", value: fmtNumber(delayedCount) },
              { label: "Vừa vào hàng", value: fmtNumber(queueData.syncingItems.length) },
            ]}
          />
          {delayedCount > 0 ? (
            <p className="kit-sub">
              Giờ hẹn là lúc bắt đầu xếp hàng. Máy xuất vẫn làm lần lượt từng video nên bản ghi ở
              cuối hàng sẽ xong muộn hơn.
            </p>
          ) : null}
          {queueData.attentionItems.length ? (
            <QueueGroup
              title="Cần xử lý"
              hint="Các bản ghi này bị lỗi hoặc kẹt, không còn trong hàng chờ. Bấm Xuất lại để chạy tiếp."
              items={queueData.attentionItems}
              act={act}
              onOpenDetail={onOpenDetail}
            />
          ) : null}
          <QueueGroup
            title="Đang chạy"
            hint="Máy xuất làm mỗi lần một bản ghi."
            empty="Chưa có video nào đang xuất."
            items={queueData.activeItems}
            act={act}
            onOpenDetail={onOpenDetail}
          />
          <QueueGroup
            title="Chờ tới lượt"
            hint="Chạy lần lượt theo thứ tự bên dưới."
            empty="Không có bản ghi nào đang chờ."
            items={queueData.waitingItems}
            act={act}
            onOpenDetail={onOpenDetail}
          />
          <QueueGroup
            title="Hẹn giờ, chờ thử lại"
            hint="Chờ tới khung giờ đêm hoặc tới lần thử lại kế tiếp."
            empty="Không có bản ghi nào được hẹn giờ."
            items={queueData.delayedItems}
            act={act}
            onOpenDetail={onOpenDetail}
          />
          {queueData.syncingItems.length ? (
            <QueueGroup
              title="Vừa vào hàng chờ"
              hint="Trạng thái sẽ rõ trong ít phút."
              items={queueData.syncingItems}
              act={act}
              onOpenDetail={onOpenDetail}
            />
          ) : null}
          <p className="kit-sub">
            Số liệu lúc {fmtDateTime(generatedAt)}
            {queueSnapshot?.queueName ? (
              <>
                , hàng chờ <span className="gs-code">{queueSnapshot.queueName}</span>
              </>
            ) : null}
          </p>
        </div>
      </DialogContent>
      <DialogActions>
        <Button variant="outlined" color="inherit" onClick={onRefresh}>
          Tải lại
        </Button>
        <Button variant="outlined" color="inherit" onClick={onClose}>
          Đóng
        </Button>
      </DialogActions>
    </Dialog>
  );
}

export default function DriveExportMonitorPage() {
  const socket = useSocket();
  const [socketOn, setSocketOn] = useState(Boolean(socket?.connected));
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [selectedRowId, setSelectedRowId] = useState(null);
  const [sort, setSort] = useState("newest");
  const [queueDialogOpen, setQueueDialogOpen] = useState(false);
  const [retryingRecordingId, setRetryingRecordingId] = useState(null);
  const [forcingRecordingId, setForcingRecordingId] = useState(null);
  const [cleaningR2SourceId, setCleaningR2SourceId] = useState(null);
  const [queueingCommentaryId, setQueueingCommentaryId] = useState(null);
  const [rerenderingCommentaryId, setRerenderingCommentaryId] = useState(null);
  const [paginationModel, setPaginationModel] = useState({
    page: 0,
    pageSize: DEFAULT_PAGE_SIZE,
  });
  const deferredSearch = useDeferredValue(search);
  const monitorPollingInterval = socketOn ? 0 : 15000;
  const realtimeTimerRef = useRef(null);
  const lastRealtimeRefetchAtRef = useRef(0);

  const rowsQueryArgs = useMemo(
    () => ({
      section: "export",
      status: statusFilter,
      q: deferredSearch.trim(),
      page: paginationModel.page + 1,
      limit: paginationModel.pageSize,
    }),
    [deferredSearch, paginationModel.page, paginationModel.pageSize, statusFilter]
  );

  const {
    data: summaryData,
    error: summaryError,
    isLoading: isSummaryInitialLoading,
    isFetching: isSummaryFetching,
    refetch: refetchSummary,
  } = useGetLiveRecordingMonitorSummaryQuery(
    {
      section: "export",
    },
    {
      pollingInterval: monitorPollingInterval,
      refetchOnFocus: true,
      refetchOnReconnect: true,
    }
  );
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
  const {
    data: exportQueueData,
    error: exportQueueError,
    isFetching: isExportQueueFetching,
    refetch: refetchExportQueue,
  } = useGetLiveRecordingMonitorExportQueueQuery(undefined, {
    pollingInterval: monitorPollingInterval,
    refetchOnFocus: true,
    refetchOnReconnect: true,
  });
  const [retryExport] = useRetryLiveRecordingExportMutation();
  const [forceExport] = useForceLiveRecordingExportMutation();
  const [cleanR2Source] = useCleanLiveRecordingR2SourceMutation();
  const [queueAiCommentary] = useQueueLiveRecordingAiCommentaryMutation();
  const [rerenderAiCommentary] = useRerenderLiveRecordingAiCommentaryMutation();
  const {
    data: workerHealth,
    isError: workerHealthError,
    refetch: refetchWorkerHealth,
  } = useGetLiveRecordingWorkerHealthQuery(undefined, {
    pollingInterval: socketOn ? 60000 : 30000,
    refetchOnMountOrArgChange: true,
  });
  const {
    data: commentaryMonitor,
    isFetching: isCommentaryMonitorFetching,
    isError: commentaryMonitorError,
    refetch: refetchCommentaryMonitor,
  } = useGetLiveRecordingAiCommentaryMonitorQuery(undefined, {
    pollingInterval: socketOn ? 0 : 15000,
    refetchOnMountOrArgChange: true,
  });

  const rows = useMemo(() => {
    return Array.isArray(rowsData?.rows) ? rowsData.rows : [];
  }, [rowsData?.rows]);
  const summary = summaryData?.summary || {};
  const count = Number(rowsData?.count || 0);
  const exportQueueRows = useMemo(() => {
    return Array.isArray(exportQueueData?.rows) ? exportQueueData.rows : [];
  }, [exportQueueData?.rows]);
  const isInitialLoading = isRowsInitialLoading || isSummaryInitialLoading;
  const isRefreshing =
    (isRowsFetching && !isRowsInitialLoading) ||
    (isSummaryFetching && !isSummaryInitialLoading) ||
    isExportQueueFetching;
  const queryError = rowsError || summaryError;

  const refreshRealtime = useCallback(async () => {
    await Promise.allSettled([
      refetchRows(),
      refetchSummary(),
      refetchExportQueue(),
      refetchWorkerHealth(),
      refetchCommentaryMonitor(),
    ]);
  }, [
    refetchCommentaryMonitor,
    refetchExportQueue,
    refetchRows,
    refetchSummary,
    refetchWorkerHealth,
  ]);

  const refreshAll = useCallback(async () => {
    await refreshRealtime();
  }, [refreshRealtime]);

  const scheduleRealtimeRefetch = useCallback(
    (delayMs = 200) => {
      const now = Date.now();
      const gapMs = Math.max(0, 1500 - (now - lastRealtimeRefetchAtRef.current));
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
  const selectedRowRecordingIdRef = useRef("");
  const selectedRowDetailRefetchRef = useRef(() => Promise.resolve());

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
    setPaginationModel((current) => (current.page === 0 ? current : { ...current, page: 0 }));
  }, [deferredSearch, statusFilter]);

  useEffect(() => {
    const lastPage = Math.max(0, Math.ceil(count / paginationModel.pageSize) - 1);
    if (paginationModel.page <= lastPage) return;
    setPaginationModel((current) => {
      const safeLastPage = Math.max(0, Math.ceil(count / current.pageSize) - 1);
      return current.page <= safeLastPage ? current : { ...current, page: safeLastPage };
    });
  }, [count, paginationModel.page, paginationModel.pageSize]);

  useEffect(() => {
    if (!socket) return undefined;

    const handleConnect = () => {
      setSocketOn(true);
      try {
        socket.emit("recordings-v2:watch");
      } catch (_) {}
      void refreshAll();
    };
    const handleDisconnect = () => setSocketOn(false);
    const handleUpdate = (payload = {}) => {
      const changedRecordingIds = Array.isArray(payload?.recordingIds)
        ? payload.recordingIds.map((value) => String(value || "").trim())
        : [];
      if (
        selectedRowRecordingIdRef.current &&
        changedRecordingIds.includes(selectedRowRecordingIdRef.current)
      ) {
        void selectedRowDetailRefetchRef.current?.();
      }
      scheduleRealtimeRefetch();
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
  }, [socket, refreshAll, scheduleRealtimeRefetch]);

  const selectedRow = useMemo(
    () =>
      rows.find((row) => row.id === selectedRowId) ||
      exportQueueRows.find((row) => row.id === selectedRowId) ||
      null,
    [exportQueueRows, rows, selectedRowId]
  );
  const {
    data: selectedRowDetailData,
    error: selectedRowDetailError,
    isFetching: isSelectedRowDetailFetching,
    refetch: refetchSelectedRowDetail,
  } = useGetLiveRecordingMonitorRowQuery(selectedRow?.recordingId, {
    skip: !selectedRow?.recordingId,
    refetchOnFocus: true,
    refetchOnReconnect: true,
  });
  const selectedRowDetail = selectedRowDetailData?.row || null;
  const selectedRowForDialog = selectedRowDetail || selectedRow;
  const selectedRowDetailLoading = Boolean(
    selectedRow && !selectedRowDetail && isSelectedRowDetailFetching
  );

  useEffect(() => {
    selectedRowRecordingIdRef.current = String(selectedRow?.recordingId || "").trim();
    selectedRowDetailRefetchRef.current = refetchSelectedRowDetail;
  }, [refetchSelectedRowDetail, selectedRow?.recordingId]);

  const effectiveWorkerHealth = workerHealth || null;

  const currentExportRow = useMemo(() => {
    const currentRecordingId = effectiveWorkerHealth?.worker?.currentRecordingId;
    if (!currentRecordingId) return null;
    return exportQueueRows.find((row) => row.recordingId === currentRecordingId) || null;
  }, [effectiveWorkerHealth, exportQueueRows]);
  const queueSnapshot = exportQueueData?.queueSnapshot || null;

  const workerAlertVisible =
    ["stale", "offline"].includes(effectiveWorkerHealth?.status || "offline") &&
    Number(summary.exporting || 0) > 0;
  const commentaryGlobalEnabled = Boolean(commentaryMonitor?.settings?.enabled);
  const commentaryAutoEnabled = Boolean(commentaryMonitor?.settings?.autoGenerateAfterDriveUpload);
  const activeCommentaryRecordingId = String(
    commentaryMonitor?.activeJob?.recordingId || ""
  ).trim();
  const { data: commentaryCurrentRowData } = useGetLiveRecordingMonitorRowQuery(
    activeCommentaryRecordingId,
    {
      skip: !activeCommentaryRecordingId,
      refetchOnFocus: true,
      refetchOnReconnect: true,
    }
  );
  const commentaryCurrentRow = commentaryCurrentRowData?.row || null;

  const handleRetryExport = async (recordingId) => {
    try {
      setRetryingRecordingId(recordingId);
      await retryExport(recordingId).unwrap();
      toast.success("Đã đưa vào hàng chờ xuất lại");
      await refreshAll();
    } catch (apiError) {
      toast.error(apiError?.data?.message || apiError?.error || "Chưa xuất lại được, thử lại sau.");
    } finally {
      setRetryingRecordingId(null);
    }
  };

  const handleForceExportNow = async (recordingId) => {
    try {
      setForcingRecordingId(recordingId);
      await forceExport(recordingId).unwrap();
      toast.success("Đã chuyển lên xuất ngay");
      await refreshAll();
    } catch (apiError) {
      toast.error(
        apiError?.data?.message || apiError?.error || "Chưa xuất ngay được, thử lại sau."
      );
    } finally {
      setForcingRecordingId(null);
    }
  };

  const handleCleanR2Source = useCallback(
    async (recordingId) => {
      if (!recordingId || cleaningR2SourceId) return;
      if (
        !(await confirmDialog({
          title: "Dọn các đoạn video gốc?",
          text: "Các đoạn video trong kho tạm sẽ bị xoá và không lấy lại được, nên không xuất lại được nữa. Video trên Drive và bản ghi vẫn giữ nguyên.",
          confirm: "Dọn kho tạm",
          danger: true,
        }))
      ) {
        return;
      }

      try {
        setCleaningR2SourceId(recordingId);
        const result = await cleanR2Source(recordingId).unwrap();
        toast.success(
          result?.message || `Đã dọn ${Number(result?.deletedObjects || 0)} tệp trong kho tạm`
        );
        await refreshAll();
      } catch (apiError) {
        toast.error(
          apiError?.data?.message || apiError?.error || "Chưa dọn được kho tạm, thử lại sau."
        );
      } finally {
        setCleaningR2SourceId(null);
      }
    },
    [cleanR2Source, cleaningR2SourceId, refreshAll]
  );

  const handleOpenQueueDetail = useCallback((row) => {
    if (!row?.id) return;
    setQueueDialogOpen(false);
    setSelectedRowId(row.id);
  }, []);

  const handleQueueCommentary = async (recordingId, forceRerender = false) => {
    try {
      if (forceRerender) {
        setRerenderingCommentaryId(recordingId);
        await rerenderAiCommentary(recordingId).unwrap();
        toast.success("Đã xếp hàng để lồng tiếng lại");
      } else {
        setQueueingCommentaryId(recordingId);
        await queueAiCommentary(recordingId).unwrap();
        toast.success("Đã xếp hàng để lồng tiếng AI");
      }
      await refreshAll();
    } catch (error) {
      toast.error(
        error?.data?.message ||
          error?.error ||
          (forceRerender
            ? "Chưa lồng tiếng lại được, thử lại sau."
            : "Chưa xếp hàng lồng tiếng được, thử lại sau.")
      );
    } finally {
      setQueueingCommentaryId(null);
      setRerenderingCommentaryId(null);
    }
  };

  const act = {
    busy: Boolean(retryingRecordingId || forcingRecordingId || cleaningR2SourceId),
    aiBusy: Boolean(
      retryingRecordingId || forcingRecordingId || queueingCommentaryId || rerenderingCommentaryId
    ),
    retryingId: retryingRecordingId,
    forcingId: forcingRecordingId,
    cleaningId: cleaningR2SourceId,
    aiOn: commentaryGlobalEnabled,
    aiAuto: commentaryAutoEnabled,
    retry: handleRetryExport,
    force: handleForceExportNow,
    clean: handleCleanR2Source,
    comment: handleQueueCommentary,
  };

  const visibleRows = useMemo(() => {
    const time = (row) => getTimestampMs(row?.updatedAt);
    const next = [...rows].sort((a, b) => time(b) - time(a));
    if (sort === "oldest") next.reverse();
    if (sort === "status") {
      const order = STATUS_OPTIONS.map((o) => o.value);
      next.sort((a, b) => order.indexOf(a.status) - order.indexOf(b.status));
    }
    return next;
  }, [rows, sort]);

  const failed = Number(summary.failed || 0);
  const stuck = exportQueueRows.filter((row) => row.status !== "failed" && isStuck(row)).length;
  const showOnly = (status) => {
    setSearch("");
    setStatusFilter(status);
  };
  const issues = [];
  if (workerAlertVisible) {
    issues.push({
      tone: "bad",
      text: `Máy xuất video không phản hồi, ${fmtNumber(
        summary.exporting
      )} bản ghi đang chờ. Cần người quản trị máy chủ chạy lại.`,
    });
  }
  if (workerHealth && !workerHealth.alive && !workerAlertVisible) {
    issues.push({
      tone: "warn",
      text: "Máy xuất video đang không chạy, bản ghi mới sẽ chưa được đưa lên Drive.",
    });
  }
  if (stuck) {
    issues.push({
      tone: "bad",
      text: `${fmtNumber(stuck)} bản ghi bị kẹt.`,
      action: "Mở hàng chờ",
      onClick: () => setQueueDialogOpen(true),
    });
  }
  if (failed) {
    issues.push({
      tone: "warn",
      text: `${fmtNumber(failed)} bản ghi xuất không thành công.`,
      action: "Xem và xuất lại",
      onClick: () => showOnly("failed"),
    });
  }
  if (exportQueueError) {
    issues.push({
      tone: "warn",
      text: "Chưa tải được hàng chờ, danh sách bên dưới vẫn dùng được.",
    });
  }
  let nowText = "Không có video nào đang xuất.";
  if (currentExportRow) nowText = `Đang xuất ${pairText(currentExportRow)}.`;
  else if (Number(summary.exporting)) nowText = `${fmtNumber(summary.exporting)} video đang xuất.`;

  let verdict = <Verdict tone="good" title="Xuất video đang chạy tốt" text={nowText} />;
  if (queryError) {
    verdict = (
      <Verdict
        tone="bad"
        title="Chưa tải được số liệu xuất video"
        text={
          rows.length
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
  } else if (isInitialLoading) {
    verdict = <Skeleton variant="rounded" height={84} />;
  } else if (issues.length) {
    verdict = (
      <Verdict
        tone={issues.some((it) => it.tone === "bad") ? "bad" : "warn"}
        title={issues.length === 1 ? "Có một việc cần xem" : `Có ${issues.length} việc cần xem`}
        text={nowText}
        issues={issues}
      />
    );
  }

  const filtering = Boolean(search || statusFilter !== "ALL");
  const totalPages = Math.max(1, Math.ceil(count / paginationModel.pageSize));
  const stat = (label, status, value, note, tone) => ({
    label,
    value: summaryData ? fmtNumber(value) : "—",
    note,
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
          <Button variant="outlined" color="inherit" onClick={refreshAll}>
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
        icon={filtering ? "search_off" : "movie"}
        title={filtering ? "Không có bản ghi nào khớp" : "Chưa có bản ghi nào để xuất"}
        text={
          filtering
            ? "Thử bỏ bớt điều kiện lọc."
            : "Trận ghi xong sẽ tự vào đây để ghép và tải lên Drive."
        }
      />
    );
  } else {
    list = (
      <>
        <ul className="kit-list">
          {visibleRows.map((row) => (
            <ExportRow key={row.id} row={row} act={act} onOpen={() => setSelectedRowId(row.id)} />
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
        desc="Theo dõi việc ghép video trận và đưa lên Google Drive để xem lại."
        actions={
          <>
            <LiveMark on={socketOn}>
              {socketOn
                ? "Đang cập nhật trực tiếp"
                : `Mất kết nối trực tiếp, tự tải lại mỗi ${Math.round(
                    monitorPollingInterval / 1000
                  )} giây`}
            </LiveMark>
            <Button variant="outlined" color="inherit" onClick={() => setQueueDialogOpen(true)}>
              Hàng chờ xuất
            </Button>
            <Button
              variant="outlined"
              color="inherit"
              startIcon={<Icon>refresh</Icon>}
              onClick={refreshAll}
              disabled={isInitialLoading || isRefreshing || isCommentaryMonitorFetching}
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
              "Chờ giờ xuất",
              "pending_export_window",
              summary.pendingExportWindow,
              "Chạy vào khung giờ đêm"
            ),
            stat(
              "Đang xuất",
              "exporting",
              summary.exporting,
              "Đang ghép, tải lên Drive",
              workerAlertVisible ? "bad" : undefined
            ),
            stat("Sẵn sàng", "ready", summary.ready, "Đã có trên Drive"),
            stat(
              "Lỗi",
              "failed",
              summary.failed,
              failed ? "Bấm để xem và xuất lại" : "Không có lỗi",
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
          <SearchBox value={search} onChange={setSearch} placeholder="Tìm trận, giải, tệp, lỗi" />
          <Pick
            label="Trạng thái"
            value={statusFilter}
            onChange={setStatusFilter}
            options={STATUS_OPTIONS}
          />
        </FilterBar>
        <Section flush>{list}</Section>
        <div className="kit-cols">
          <WorkerSection
            health={effectiveWorkerHealth}
            error={workerHealthError}
            currentExportRow={currentExportRow}
          />
          <CommentarySection
            monitor={commentaryMonitor}
            error={commentaryMonitorError}
            currentRow={commentaryCurrentRow}
          />
        </div>
      </div>
      <Footer />

      <ExportQueueDialog
        open={queueDialogOpen}
        onClose={() => setQueueDialogOpen(false)}
        onRefresh={refreshAll}
        onOpenDetail={handleOpenQueueDetail}
        act={act}
        rows={exportQueueRows}
        currentExportRow={currentExportRow}
        queueSnapshot={queueSnapshot}
        generatedAt={exportQueueData?.generatedAt}
      />
      <RecordingDetailDialog
        row={selectedRowForDialog}
        open={Boolean(selectedRow)}
        onClose={() => setSelectedRowId(null)}
        act={act}
        loadingDetail={selectedRowDetailLoading}
        detailError={selectedRowDetailError}
      />
    </DashboardLayout>
  );
}
