/* eslint-disable react/prop-types */
import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "react-toastify";
import Icon from "@mui/material/Icon";
import { Alert, Button, LinearProgress, MenuItem, Skeleton, TextField } from "dreamspos/ui";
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
  Segments,
  Stats,
  StatusTag,
  SwitchRow,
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
  useGetLiveRecordingAiCommentaryMonitorQuery,
  useLazyGetLiveRecordingMonitorQuery,
  useQueueLiveRecordingAiCommentaryMutation,
  useRerenderLiveRecordingAiCommentaryMutation,
} from "slices/liveApiSlice";
import {
  useGetSystemSettingsQuery,
  useUpdateSystemSettingsMutation,
} from "slices/settingsApiSlice";
import { Bar, LiveMark, Verdict } from "./giamsat/parts";
import {
  COMMENTARY_STATUS,
  JobRow,
  LANGUAGES,
  MatchName,
  OpenLink,
  REC_STATUS,
  TONES,
  VOICES,
  commentaryKey,
  errorVi,
  gatewayPart,
  gatewayText,
  openUrl,
  pairText,
  stepText,
} from "./giamsat/ghi";

const PAGE_SIZE = 0;
const DRIVE_PAGE = "/admin/live-recording-drive-monitor";

const FILTER_OPTIONS = [
  { value: "all", label: "Tất cả" },
  { value: "processing", label: "Đang chạy, đang chờ" },
  { value: "ready", label: "Đã có bình luận" },
  { value: "failed", label: "Bị lỗi" },
  { value: "missing", label: "Chưa có bình luận" },
];
const SORT_OPTIONS = [
  { value: "newest", label: "Mới cập nhật" },
  { value: "oldest", label: "Cập nhật lâu nhất" },
];
const TABS = [
  { value: "monitor", label: "Theo dõi" },
  { value: "settings", label: "Cài đặt" },
];

function normalizeAiGatewayBaseUrl(value = "") {
  let next = String(value || "").trim();
  if (!next) return "";
  next = next.replace(/\/+$/, "");
  next = next.replace(/\/responses$/i, "");
  next = next.replace(/\/models$/i, "");
  next = next.replace(/\/audio\/speech$/i, "");
  return next;
}

function buildAiGatewayModelsUrl(value = "") {
  const baseUrl = normalizeAiGatewayBaseUrl(value);
  return baseUrl ? `${baseUrl}/models` : "";
}

function buildAiGatewayResponsesUrl(value = "") {
  const baseUrl = normalizeAiGatewayBaseUrl(value);
  return baseUrl ? `${baseUrl}/responses` : "";
}

function buildAiGatewaySpeechUrl(value = "") {
  const baseUrl = normalizeAiGatewayBaseUrl(value);
  return baseUrl ? `${baseUrl}/audio/speech` : "";
}

function buildLocalEdgeTtsBaseUrl() {
  if (typeof window === "undefined") return "";
  const origin = String(window.location?.origin || "").trim();
  return origin ? `${origin}/api/ai-tts/v1` : "";
}

function hydrateAiSettings(source) {
  return {
    enabled: source?.liveRecording?.aiCommentary?.enabled ?? false,
    autoGenerateAfterDriveUpload:
      source?.liveRecording?.aiCommentary?.autoGenerateAfterDriveUpload ?? true,
    defaultLanguage: source?.liveRecording?.aiCommentary?.defaultLanguage ?? "vi",
    defaultVoicePreset: source?.liveRecording?.aiCommentary?.defaultVoicePreset ?? "vi_male_pro",
    scriptBaseUrl: source?.liveRecording?.aiCommentary?.scriptBaseUrl ?? "",
    scriptModel: source?.liveRecording?.aiCommentary?.scriptModel ?? "",
    ttsBaseUrl: source?.liveRecording?.aiCommentary?.ttsBaseUrl ?? "",
    ttsModel: source?.liveRecording?.aiCommentary?.ttsModel ?? "",
    defaultTonePreset: source?.liveRecording?.aiCommentary?.defaultTonePreset ?? "professional",
    keepOriginalAudioBed: source?.liveRecording?.aiCommentary?.keepOriginalAudioBed ?? true,
    audioBedLevelDb: source?.liveRecording?.aiCommentary?.audioBedLevelDb ?? -18,
    duckAmountDb: source?.liveRecording?.aiCommentary?.duckAmountDb ?? -12,
  };
}

function getSourcePlaybackUrl(row) {
  return row?.playbackUrl || row?.drivePreviewUrl || row?.driveRawUrl || row?.rawStreamUrl || null;
}

/* ── Một video và bản bình luận của nó ── */
function CommentaryText({ row, auto }) {
  const commentary = row.aiCommentary || {};
  const key = commentary.ready ? "completed" : commentaryKey(commentary);
  const job = row.commentaryJob;
  const working = job && ["queued", "running"].includes(commentaryKey(job));
  const error = commentary.error || job?.lastError;
  let note = auto ? "Hệ thống sẽ tự lồng tiếng." : "Tự chạy đang tắt, cần bấm Lồng tiếng.";
  if (row.status !== "ready") note = "Chạy được khi video đã lên Drive.";
  if (commentary.renderedAt) note = `Xong ${fmtRelative(commentary.renderedAt)}.`;
  return (
    <div className="gh-prog">
      <div>
        <StatusTag map={COMMENTARY_STATUS} value={key} />
      </div>
      {working ? <Bar value={Number(job.progressPercent) || 0} /> : null}
      {working ? (
        <div className="kit-sub">
          {stepText(job)}, xong {Number(job.progressPercent) || 0}%. Cập nhật{" "}
          {fmtRelative(job.updatedAt)}.
        </div>
      ) : null}
      {error ? <div className="gs-bad">{errorVi(error)}</div> : null}
      {!working && !error ? <div className="kit-sub">{note}</div> : null}
    </div>
  );
}

function VideoRow({ row, enabled, auto, busy, queueing, rerendering, onRun }) {
  const commentary = row.aiCommentary || {};
  const ready = row.status === "ready";
  const running = ["queued", "running"].includes(String(commentary.status || "").toLowerCase());
  const canQueue = enabled && ready && !running;
  const canRerender = enabled && ready;
  const dubbed = commentary.ready ? commentary.dubbedPlaybackUrl : null;
  const source = getSourcePlaybackUrl(row);
  let main;
  if (queueing || rerendering) {
    main = (
      <Button size="small" variant="outlined" color="inherit" disabled>
        Đang xếp hàng…
      </Button>
    );
  } else if (dubbed) {
    main = <OpenLink href={dubbed}>Xem bản có bình luận</OpenLink>;
  } else {
    main = (
      <Button
        size="small"
        variant="outlined"
        color="inherit"
        disabled={!canQueue || busy}
        onClick={() => onRun(row.recordingId, false)}
      >
        Lồng tiếng
      </Button>
    );
  }
  return (
    <li className="kit-item gh-row gh-ai">
      <div>
        <MatchName row={row} code={row.matchCode} />
        {ready ? null : <StatusTag map={REC_STATUS} value={row.status} />}
      </div>
      <CommentaryText row={row} auto={auto} />
      <div className="kit-sub kit-num" title={fmtDateTime(row.updatedAt)}>
        {fmtRelative(row.updatedAt)}
      </div>
      <div className="gh-do">
        {main}
        <MoreMenu
          label={`Thao tác khác với ${pairText(row)}`}
          items={[
            source
              ? { label: "Xem video gốc", icon: "play_circle", onClick: () => openUrl(source) }
              : null,
            dubbed
              ? {
                  label: "Lồng tiếng thêm bản nữa",
                  icon: "mic",
                  disabled: !canQueue || busy,
                  onClick: () => onRun(row.recordingId, false),
                }
              : null,
            {
              label: "Lồng tiếng lại từ đầu",
              hint: canRerender ? "" : "Cần bật bình luận AI và có video trên Drive",
              icon: "replay",
              disabled: !canRerender || busy,
              onClick: () => onRun(row.recordingId, true),
            },
          ]}
        />
      </div>
    </li>
  );
}

export default function AiCommentaryMonitorPage() {
  const socket = useSocket();
  const [socketOn, setSocketOn] = useState(Boolean(socket?.connected));
  const [search, setSearch] = useState("");
  const [commentaryFilter, setCommentaryFilter] = useState("all");
  const [tab, setTab] = useState("monitor");
  const [sort, setSort] = useState("newest");
  const [aiSettings, setAiSettings] = useState(null);
  const [queueingCommentaryId, setQueueingCommentaryId] = useState(null);
  const [rerenderingCommentaryId, setRerenderingCommentaryId] = useState(null);
  const deferredSearch = useDeferredValue(search);
  const realtimeTimerRef = useRef(null);
  const lastRealtimeRefetchAtRef = useRef(0);
  const [triggerMonitorQuery] = useLazyGetLiveRecordingMonitorQuery();

  const {
    data: systemSettingsData,
    isError: isSettingsError,
    refetch: refetchSettings,
  } = useGetSystemSettingsQuery();
  const [updateSystemSettings, { isLoading: isSavingSettings }] = useUpdateSystemSettingsMutation();

  const queryArgs = useMemo(
    () => ({
      section: "commentary",
      commentary: commentaryFilter,
      q: deferredSearch.trim(),
    }),
    [commentaryFilter, deferredSearch]
  );

  const {
    rows: recordingRows,
    summary,
    count,
    error: recordingError,
    hasMore,
    isInitialLoading,
    isLoadingMore,
    isRefreshing,
    loadMore,
    refresh: refreshRecordingMonitor,
  } = useInfinitePagedQuery({
    trigger: triggerMonitorQuery,
    baseArgs: queryArgs,
    pageSize: PAGE_SIZE,
    getRowId: (row) => row?.id,
    pollingInterval: socketOn ? 0 : 30000,
  });
  const sentinelRef = useInfiniteScrollSentinel({
    enabled: true,
    hasMore,
    loading: isInitialLoading || isLoadingMore || isRefreshing,
    onLoadMore: loadMore,
  });
  const {
    data: commentaryMonitor,
    isFetching: isCommentaryFetching,
    isError: isCommentaryError,
    refetch: refetchCommentaryMonitor,
  } = useGetLiveRecordingAiCommentaryMonitorQuery(undefined, {
    pollingInterval: socketOn ? 0 : 5000,
    refetchOnMountOrArgChange: true,
    refetchOnFocus: true,
  });
  const [queueAiCommentary] = useQueueLiveRecordingAiCommentaryMutation();
  const [rerenderAiCommentary] = useRerenderLiveRecordingAiCommentaryMutation();

  useEffect(() => {
    if (systemSettingsData) {
      setAiSettings(hydrateAiSettings(systemSettingsData));
    }
  }, [systemSettingsData]);

  const scheduleRealtimeRefetch = useCallback(
    (delayMs = 200) => {
      const now = Date.now();
      const gapMs = Math.max(0, 1500 - (now - lastRealtimeRefetchAtRef.current));
      const waitMs = Math.max(delayMs, gapMs);
      if (realtimeTimerRef.current) return;
      realtimeTimerRef.current = setTimeout(() => {
        realtimeTimerRef.current = null;
        lastRealtimeRefetchAtRef.current = Date.now();
        void refreshRecordingMonitor();
        void refetchCommentaryMonitor();
      }, waitMs);
    },
    [refreshRecordingMonitor, refetchCommentaryMonitor]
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
      void refreshRecordingMonitor();
      void refetchCommentaryMonitor();
    };
    const handleDisconnect = () => setSocketOn(false);
    const handleUpdate = () => scheduleRealtimeRefetch();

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
  }, [refreshRecordingMonitor, refetchCommentaryMonitor, scheduleRealtimeRefetch, socket]);

  const recentJobs = Array.isArray(commentaryMonitor?.recentJobs)
    ? commentaryMonitor.recentJobs
    : [];
  const activeJob = commentaryMonitor?.activeJob || null;
  const latestJobByRecordingId = useMemo(() => {
    const map = new Map();
    if (activeJob?.recordingId) {
      map.set(activeJob.recordingId, activeJob);
    }
    recentJobs.forEach((job) => {
      if (!job?.recordingId || map.has(job.recordingId)) return;
      map.set(job.recordingId, job);
    });
    return map;
  }, [activeJob, recentJobs]);

  const rows = useMemo(() => {
    return recordingRows
      .filter((row) => {
        const commentaryStatus = String(row?.aiCommentary?.status || "").toLowerCase();
        return (
          row?.status === "ready" ||
          Boolean(row?.aiCommentary?.ready) ||
          ["queued", "running", "failed", "completed"].includes(commentaryStatus)
        );
      })
      .map((row) => ({
        ...row,
        commentaryJob: latestJobByRecordingId.get(row.recordingId) || null,
      }));
  }, [latestJobByRecordingId, recordingRows]);

  const commentaryGlobalEnabled = Boolean(commentaryMonitor?.settings?.enabled);
  const commentaryAutoEnabled = Boolean(commentaryMonitor?.settings?.autoGenerateAfterDriveUpload);
  const gateway = commentaryMonitor?.gatewayHealth || {};
  const commentaryScriptGateway = gateway?.script || {};
  const commentaryTtsGateway = gateway?.tts || {};
  const gatewayOnline = gateway?.overallStatus === "online";
  const commentaryScriptModels = Array.isArray(commentaryScriptGateway?.availableModels)
    ? commentaryScriptGateway.availableModels
    : [];
  const commentaryTtsModels = Array.isArray(commentaryTtsGateway?.availableModels)
    ? commentaryTtsGateway.availableModels
    : [];
  const voiceOptions = Array.isArray(commentaryMonitor?.presets?.voice)
    ? commentaryMonitor.presets.voice
    : [];
  const toneOptions = Array.isArray(commentaryMonitor?.presets?.tone)
    ? commentaryMonitor.presets.tone
    : [];

  const refreshAll = () => {
    refreshRecordingMonitor();
    refetchCommentaryMonitor();
  };

  const updateAiSettingsField = (path, value) => {
    setAiSettings((prev) => {
      const next = structuredClone(prev || {});
      const segments = path.split(".");
      let cursor = next;
      for (let i = 0; i < segments.length - 1; i += 1) {
        if (!cursor[segments[i]]) cursor[segments[i]] = {};
        cursor = cursor[segments[i]];
      }
      cursor[segments.at(-1)] = value;
      return next;
    });
  };

  const onAiToggle = (path) => (checked) => updateAiSettingsField(path, checked);

  const onAiChange = (path) => (event) => {
    updateAiSettingsField(path, event.target.value);
  };

  const onAiNumber =
    (path, { min, max, step = 1 } = {}) =>
    (event) => {
      const raw = event.target.value;
      if (raw === "") return;
      let value = Number(raw);
      if (!Number.isFinite(value)) return;
      if (min != null) value = Math.max(min, value);
      if (max != null) value = Math.min(max, value);
      value = Math.round(value / step) * step;
      updateAiSettingsField(path, value);
    };

  const handleSaveAiSettings = async () => {
    try {
      const updated = await updateSystemSettings({
        liveRecording: {
          aiCommentary: aiSettings,
        },
      }).unwrap();
      setAiSettings(hydrateAiSettings(updated));
      toast.success("Đã lưu cài đặt bình luận viên AI");
      await refetchCommentaryMonitor();
    } catch (error) {
      toast.error(error?.data?.message || error?.message || "Chưa lưu được cài đặt, thử lại sau.");
    }
  };

  const applyFreeTtsPreset = () => {
    const localBaseUrl = buildLocalEdgeTtsBaseUrl();
    setAiSettings((prev) => ({
      ...(prev || {}),
      ttsBaseUrl: localBaseUrl || prev?.ttsBaseUrl || "",
      ttsModel: "edge-tts-free",
    }));
    toast.success("Đã điền giọng đọc miễn phí, bấm Lưu cài đặt để áp dụng");
  };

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
      refreshAll();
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

  const summaryJobs = commentaryMonitor?.summary || {};
  const visibleRows = useMemo(() => {
    const time = (row) => new Date(row?.updatedAt || 0).getTime();
    return [...rows].sort((a, b) => (sort === "oldest" ? time(a) - time(b) : time(b) - time(a)));
  }, [rows, sort]);
  const savedSettings = useMemo(
    () => (systemSettingsData ? hydrateAiSettings(systemSettingsData) : null),
    [systemSettingsData]
  );
  const dirty = Boolean(
    aiSettings && savedSettings && JSON.stringify(aiSettings) !== JSON.stringify(savedSettings)
  );
  const showOnly = (value) => {
    setTab("monitor");
    setSearch("");
    setCommentaryFilter(value);
  };

  const failed = Number(summaryJobs.failed || 0);
  const working = Number(summaryJobs.queued || 0) + Number(summaryJobs.running || 0);
  const issues = [];
  if (commentaryMonitor && !gatewayOnline) {
    issues.push({
      tone: commentaryGlobalEnabled ? "bad" : "warn",
      text: gatewayText(gateway),
      action: "Mở cài đặt",
      onClick: () => setTab("settings"),
    });
  }
  if (recordingError) {
    issues.push({ tone: "bad", text: "Chưa tải được danh sách video." });
  }
  if (failed) {
    issues.push({
      tone: "warn",
      text: `${fmtNumber(failed)} lần lồng tiếng bị lỗi.`,
      action: "Xem video bị lỗi",
      onClick: () => showOnly("failed"),
    });
  }
  const nowText = working
    ? `${fmtNumber(working)} video đang được lồng tiếng hoặc chờ tới lượt.`
    : "Không có video nào đang được lồng tiếng.";

  let verdict = <Verdict tone="good" title="Bình luận viên AI đang chạy tốt" text={nowText} />;
  if (isCommentaryError && !commentaryMonitor) {
    verdict = (
      <Verdict
        tone="bad"
        title="Chưa tải được tình trạng bình luận viên AI"
        text="Máy chủ chưa trả lời. Bấm Tải lại, nếu vẫn lỗi thì xem trang Tình trạng máy chủ."
        end={
          <Button variant="outlined" color="inherit" onClick={refreshAll}>
            Tải lại
          </Button>
        }
      />
    );
  } else if (!commentaryMonitor) {
    verdict = <Skeleton variant="rounded" height={84} />;
  } else if (!commentaryGlobalEnabled) {
    verdict = (
      <Verdict
        tone="warn"
        title="Bình luận viên AI đang tắt"
        text="Không video nào được lồng tiếng, kể cả khi bấm tay."
        issues={issues}
        end={
          tab === "settings" ? null : (
            <Button variant="outlined" color="inherit" onClick={() => setTab("settings")}>
              Bật trong cài đặt
            </Button>
          )
        }
      />
    );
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

  const stat = (label, filter, value, note, tone, loaded = commentaryMonitor) => ({
    label,
    value: loaded ? fmtNumber(value) : "—",
    note,
    tone,
    active: commentaryFilter === filter,
    onClick: () => setCommentaryFilter(commentaryFilter === filter ? "all" : filter),
  });

  const filtering = Boolean(search || commentaryFilter !== "all");
  let list;
  if (recordingError && !recordingRows.length) {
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
  } else if (isInitialLoading && !rows.length) {
    list = (
      <div className="kit-card-body" aria-busy="true">
        <Skeleton variant="rounded" height={220} />
      </div>
    );
  } else if (!rows.length) {
    list = (
      <Empty
        icon={filtering ? "search_off" : "record_voice_over"}
        title={filtering ? "Không có video nào khớp" : "Chưa có video nào"}
        text={
          filtering
            ? "Thử bỏ bớt điều kiện lọc."
            : "Video trận đã lên Drive sẽ hiện ở đây để lồng tiếng."
        }
      />
    );
  } else {
    list = (
      <>
        <ul className="kit-list">
          {visibleRows.map((row) => (
            <VideoRow
              key={row.id}
              row={row}
              enabled={commentaryGlobalEnabled}
              auto={commentaryAutoEnabled}
              busy={Boolean(queueingCommentaryId || rerenderingCommentaryId)}
              queueing={queueingCommentaryId === row.recordingId}
              rerendering={rerenderingCommentaryId === row.recordingId}
              onRun={handleQueueCommentary}
            />
          ))}
        </ul>
        <div className="kit-pager">
          <span>
            {rows.length === Number(count)
              ? `${fmtNumber(count)} video`
              : `Đang hiện ${fmtNumber(rows.length)} trên ${fmtNumber(count)} video`}
          </span>
          {hasMore ? <span>Kéo xuống để xem thêm</span> : null}
        </div>
      </>
    );
  }

  const text = (path, label, props = {}) => (
    <TextField
      size="small"
      label={label}
      value={aiSettings?.[path] ?? ""}
      onChange={onAiChange(path)}
      fullWidth
      // eslint-disable-next-line react/jsx-props-no-spreading
      {...props}
    />
  );
  // Giữ giá trị đang lưu trong danh sách kể cả khi máy chủ chưa trả danh sách về
  const withCurrent = (list_, current) =>
    current && !list_.includes(current) ? [current, ...list_] : list_;
  const presetIds = (options, names) =>
    options.length ? options.map((o) => o.id) : Object.keys(names);
  const presetLabel = (options, names, id) =>
    names[id] || options.find((o) => o.id === id)?.label || id;
  const selectField = (path, label, ids, labelOf, props = {}) =>
    text(path, label, {
      select: true,
      ...props,
      children: withCurrent(ids, aiSettings?.[path]).map((id) => (
        <MenuItem key={id || "auto"} value={id}>
          {labelOf(id)}
        </MenuItem>
      )),
    });

  let settingsBody = <Skeleton variant="rounded" height={320} />;
  if (isSettingsError && !aiSettings) {
    settingsBody = (
      <Alert
        severity="error"
        action={
          <Button size="small" onClick={() => refetchSettings()}>
            Tải lại
          </Button>
        }
      >
        Chưa tải được cài đặt.
      </Alert>
    );
  } else if (aiSettings) {
    settingsBody = (
      <>
        <Section title="Khi nào lồng tiếng">
          <SwitchRow
            label="Bật bình luận viên AI"
            hint="Tắt thì không tự chạy và cũng không bấm tay được."
            checked={Boolean(aiSettings.enabled)}
            onChange={onAiToggle("enabled")}
          />
          <SwitchRow
            label="Tự lồng tiếng sau khi video lên Drive"
            hint="Chỉ chạy khi trận đã kết thúc và video đã sẵn sàng."
            checked={Boolean(aiSettings.autoGenerateAfterDriveUpload)}
            onChange={onAiToggle("autoGenerateAfterDriveUpload")}
          />
        </Section>
        <Section title="Giọng và âm thanh">
          <div className="gh-form">
            {selectField(
              "defaultLanguage",
              "Ngôn ngữ",
              Object.keys(LANGUAGES),
              (id) => LANGUAGES[id] || id
            )}
            {selectField("defaultVoicePreset", "Giọng", presetIds(voiceOptions, VOICES), (id) =>
              presetLabel(voiceOptions, VOICES, id)
            )}
            {selectField("defaultTonePreset", "Tông giọng", presetIds(toneOptions, TONES), (id) =>
              presetLabel(toneOptions, TONES, id)
            )}
          </div>
          <SwitchRow
            label="Giữ tiếng sân làm nền"
            hint="Tiếng cổ vũ vẫn còn, tự nhỏ xuống khi bình luận viên nói."
            checked={Boolean(aiSettings.keepOriginalAudioBed)}
            onChange={onAiToggle("keepOriginalAudioBed")}
          />
          <div className="gh-form">
            <TextField
              size="small"
              type="number"
              label="Tiếng sân lúc bình thường (dB)"
              inputProps={{ min: -40, max: 0 }}
              value={aiSettings.audioBedLevelDb ?? -18}
              onChange={onAiNumber("audioBedLevelDb", { min: -40, max: 0 })}
              helperText="Từ -40 đến 0, số càng nhỏ càng khẽ. Mặc định -18."
              fullWidth
            />
            <TextField
              size="small"
              type="number"
              label="Giảm thêm khi bình luận viên nói (dB)"
              inputProps={{ min: -30, max: 0 }}
              value={aiSettings.duckAmountDb ?? -12}
              onChange={onAiNumber("duckAmountDb", { min: -30, max: 0 })}
              helperText="Từ -30 đến 0. Mặc định -12."
              fullWidth
            />
          </div>
        </Section>
        <Section
          title="Dịch vụ AI"
          desc="Một dịch vụ viết lời bình luận, một dịch vụ đọc thành tiếng."
        >
          <div className="gs-gap gs-facts">
            <Facts
              rows={[
                [
                  "Dịch vụ viết lời",
                  isCommentaryFetching && !commentaryMonitor
                    ? "Đang kiểm tra"
                    : gatewayPart(commentaryScriptGateway),
                ],
                [
                  "Dịch vụ đọc",
                  isCommentaryFetching && !commentaryMonitor
                    ? "Đang kiểm tra"
                    : gatewayPart(commentaryTtsGateway),
                ],
              ]}
            />
            <Fold title="Địa chỉ và mô hình">
              <div className="gs-gap">
                <h6 className="gs-h">Dịch vụ viết lời</h6>
                <div className="gh-form">
                  {text("scriptBaseUrl", "Địa chỉ", {
                    placeholder: "http://localhost:8080/v1",
                  })}
                  {selectField(
                    "scriptModel",
                    "Mô hình",
                    ["", ...commentaryScriptModels],
                    (id) => id || "Tự động",
                    {
                      helperText: `Đang dùng: ${
                        commentaryScriptGateway?.effectiveModel || "chưa có"
                      }`,
                    }
                  )}
                </div>
                <h6 className="gs-h">Dịch vụ đọc</h6>
                <div className="gh-form">
                  {text("ttsBaseUrl", "Địa chỉ", {
                    placeholder: "http://localhost:5000/api/ai-tts/v1",
                  })}
                  {selectField(
                    "ttsModel",
                    "Mô hình",
                    ["", ...commentaryTtsModels],
                    (id) => (id === "edge-tts-free" ? "Edge TTS (miễn phí)" : id || "Tự động"),
                    {
                      helperText: `Đang dùng: ${commentaryTtsGateway?.effectiveModel || "chưa có"}`,
                    }
                  )}
                </div>
                <div className="kit-row">
                  <Button
                    size="small"
                    variant="outlined"
                    color="inherit"
                    onClick={applyFreeTtsPreset}
                  >
                    Dùng giọng đọc miễn phí Edge TTS
                  </Button>
                  <span className="kit-sub">
                    Điền sẵn địa chỉ và mô hình. Máy chủ cần cài gói Python{" "}
                    <span className="gs-code">edge-tts</span>.
                  </span>
                </div>
                <h6 className="gs-h">Địa chỉ hệ thống sẽ gọi</h6>
                <Facts
                  rows={[
                    ["Viết lời", buildAiGatewayResponsesUrl(aiSettings.scriptBaseUrl) || "—"],
                    ["Mô hình viết lời", buildAiGatewayModelsUrl(aiSettings.scriptBaseUrl) || "—"],
                    ["Đọc", buildAiGatewaySpeechUrl(aiSettings.ttsBaseUrl) || "—"],
                    ["Mô hình đọc", buildAiGatewayModelsUrl(aiSettings.ttsBaseUrl) || "—"],
                    [
                      "Nhịp kiểm tra hàng chờ",
                      `${fmtNumber(
                        Math.round((commentaryMonitor?.meta?.tickMs || 0) / 1000)
                      )} giây`,
                    ],
                  ]}
                />
                {[commentaryScriptGateway?.message, commentaryTtsGateway?.message].some(Boolean) ? (
                  <pre className="gs-pre">
                    {[commentaryScriptGateway?.message, commentaryTtsGateway?.message]
                      .filter(Boolean)
                      .join("\n")}
                  </pre>
                ) : null}
              </div>
            </Fold>
          </div>
        </Section>
        <div className="gh-save">
          <span className="kit-sub">
            {dirty ? "Có thay đổi chưa lưu." : "Chưa có thay đổi nào."}
          </span>
          <div className="kit-row">
            {dirty ? (
              <Button
                variant="outlined"
                color="inherit"
                onClick={() => setAiSettings(savedSettings)}
              >
                Bỏ thay đổi
              </Button>
            ) : null}
            <Button
              variant="contained"
              onClick={handleSaveAiSettings}
              disabled={!dirty || isSavingSettings}
            >
              {isSavingSettings ? "Đang lưu…" : "Lưu cài đặt"}
            </Button>
          </div>
        </div>
      </>
    );
  }

  return (
    <DashboardLayout>
      <DashboardNavbar />
      <PageTop
        desc="Tự viết lời và lồng tiếng bình luận cho video trận đã lên Drive."
        actions={
          <>
            <LiveMark on={socketOn}>
              {socketOn
                ? "Đang cập nhật trực tiếp"
                : "Mất kết nối trực tiếp, tự tải lại mỗi 5 giây"}
            </LiveMark>
            <Button variant="outlined" color="inherit" component={Link} to={DRIVE_PAGE}>
              Xuất video lên Drive
            </Button>
            <Button
              variant="outlined"
              color="inherit"
              startIcon={<Icon>refresh</Icon>}
              onClick={refreshAll}
              disabled={isInitialLoading || isLoadingMore || isRefreshing || isCommentaryFetching}
            >
              Tải lại
            </Button>
          </>
        }
      />
      <div className="kit-stack">
        {verdict}
        <FilterBar>
          <Segments label="Mục đang xem" value={tab} onChange={setTab} options={TABS} />
        </FilterBar>
        {tab === "settings" ? settingsBody : null}
        <div className="kit-stack" hidden={tab !== "monitor"}>
          <Stats
            items={[
              stat(
                "Đang chạy, đang chờ",
                "processing",
                working,
                `${fmtNumber(summaryJobs.running)} đang chạy, ${fmtNumber(
                  summaryJobs.queued
                )} đang chờ`
              ),
              stat("Đã xong", "ready", summaryJobs.completed, "Tính theo số lần lồng tiếng"),
              stat(
                "Bị lỗi",
                "failed",
                failed,
                failed ? "Bấm để xem" : "Không có lỗi",
                failed ? "bad" : undefined
              ),
              stat(
                "Chưa có bình luận",
                "missing",
                summary.commentaryMissing,
                `Trong ${fmtNumber(summary.ready)} video đã lên Drive`,
                undefined,
                !isInitialLoading && !recordingError
              ),
            ]}
          />
          <div className="kit-cols">
            <Section title="Đang chạy">
              {activeJob ? (
                <div className="gs-gap gs-facts">
                  <JobRow job={activeJob} detailed />
                  {activeJob.worker?.hostname ? (
                    <Fold>
                      <Facts
                        rows={[
                          ["Máy", activeJob.worker.hostname],
                          ["Số tiến trình", activeJob.worker.pid || "—"],
                          ["Mã lượt", activeJob.id || "—"],
                        ]}
                      />
                    </Fold>
                  ) : null}
                </div>
              ) : (
                <p className="kit-sub">Không có video nào đang chạy hay chờ tới lượt.</p>
              )}
            </Section>
            <Section title="Lần chạy gần đây">
              {recentJobs.length ? (
                <ul className="gh-segs">
                  {recentJobs.slice(0, 6).map((job) => (
                    <li key={job.id}>
                      <JobRow job={job} />
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="kit-sub">Chưa có lần chạy nào.</p>
              )}
            </Section>
          </div>
          <FilterBar
            onClear={filtering ? () => showOnly("all") : undefined}
            end={<Pick label="Xếp theo" value={sort} onChange={setSort} options={SORT_OPTIONS} />}
          >
            <SearchBox
              value={search}
              onChange={setSearch}
              placeholder="Tìm trận, giải, trạng thái"
            />
            <Pick
              label="Bình luận"
              value={commentaryFilter}
              onChange={setCommentaryFilter}
              options={FILTER_OPTIONS}
            />
          </FilterBar>
          <Section flush>{list}</Section>
          <div ref={sentinelRef} className="gh-more">
            {isLoadingMore ? <LinearProgress /> : null}
          </div>
        </div>
      </div>
      <Footer />
    </DashboardLayout>
  );
}
