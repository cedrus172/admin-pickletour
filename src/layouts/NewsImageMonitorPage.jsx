/* eslint-disable react/prop-types */
/* global process */
// src/layouts/NewsImageMonitorPage.jsx — Ảnh của bài tin tức: bài nào thiếu ảnh, hàng chờ AI vẽ, cài đặt AI
import { useEffect, useState } from "react";
import Icon from "@mui/material/Icon";
import {
  Alert,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  LinearProgress,
  MenuItem,
  TextField,
} from "dreamspos/ui";
import { toast } from "react-toastify";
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
  fmtDate,
  fmtDateTime,
  fmtDuration,
  fmtNumber,
  fmtRelative,
} from "dreamspos/kit";
import {
  useGetNewsImageStatsQuery,
  useBackfillNewsImagesMutation,
  useCleanupGatewayImagesMutation,
  useQueueNewsImageRegenerationJobMutation,
  useUpdateSeoNewsImageSettingsMutation,
} from "slices/newsImageAdminApiSlice";
import DashboardLayout from "examples/LayoutContainers/DashboardLayout";
import DashboardNavbar from "examples/Navbars/DashboardNavbar";
import Footer from "examples/Footer";
import { LoadError, LoadRows, Pager, Thumb, errorText } from "./noidung/parts";

const IMAGE_ORIGIN = {
  "generated-gateway": { label: "AI vẽ", tone: "good" },
  external: { label: "Lấy từ trang gốc", tone: "info" },
  none: { label: "Chưa có ảnh", tone: "warn" },
  other: { label: "Nguồn khác", tone: "default" },
};
const ARTICLE_ORIGIN = {
  external: { label: "Lấy về", tone: "default" },
  generated: { label: "AI viết", tone: "purple" },
};
const JOB_STATE = {
  processing: { label: "Đang vẽ", tone: "info" },
  paused: { label: "Đang tạm dừng", tone: "warn" },
  cooldown: { label: "Nghỉ giữa hai ảnh", tone: "info" },
  queued: { label: "Đang xếp hàng", tone: "warn" },
};
const ORIGIN_FILTERS = [
  { value: "", label: "Tất cả" },
  { value: "external", label: "Bài lấy về" },
  { value: "generated", label: "Bài AI viết" },
];

function resolveMonitorImageUrl(url) {
  if (!url) return null;
  if (/^https?:\/\//i.test(url)) return url;
  if (url.startsWith("/")) {
    const base = process.env.REACT_APP_API_URL || "";
    return `${base.replace(/\/api\/?$/, "")}${url}`;
  }
  return url;
}
function classifyImageOrigin(heroImageUrl) {
  if (!heroImageUrl || /^data:image\//i.test(heroImageUrl)) return "none";
  if (/^\/uploads\/public\/seo-news\//.test(heroImageUrl)) return "generated-gateway";
  if (/^https?:\/\//i.test(heroImageUrl)) return "external";
  return "other";
}
function getLatestGeneratedJobItem(job) {
  const done = (Array.isArray(job?.items) ? job.items : []).filter(
    (item) => item?.status === "completed" && item?.resultHeroImageUrl
  );
  return done.sort(
    (a, b) => new Date(b?.completedAt || 0).getTime() - new Date(a?.completedAt || 0).getTime()
  )[0];
}
// Vài câu báo lỗi của máy chủ bị hỏng dấu ("T?o s?n b?i"): dùng câu của trang thay vào
const serverError = (err, fallback) => {
  const text = errorText(err, fallback);
  return /\?\p{L}|\?\?/u.test(text) ? fallback : text;
};

function PreviewButton({ url, title, onOpen, w = 72, h = 46 }) {
  const src = resolveMonitorImageUrl(url);
  if (!src) return <Thumb icon="hide_image" w={w} h={h} />;
  return (
    <button
      type="button"
      className="ni-zoom"
      aria-label={`Xem ảnh lớn: ${title}`}
      onClick={() => onOpen(src)}
    >
      <Thumb src={src} icon="broken_image" w={w} h={h} />
    </button>
  );
}

function LatestImage({ job, onPreview }) {
  const item = getLatestGeneratedJobItem(job);
  if (!item) return null;
  const title = item.title || item.slug || "Ảnh vừa vẽ";
  const when = item.completedAt ? `Vẽ xong lúc ${fmtDateTime(item.completedAt)}` : "";
  return (
    <div className="ni-latest">
      <PreviewButton
        url={item.resultHeroImageUrl}
        title={title}
        onOpen={(url) => onPreview({ url, title, subtitle: when })}
      />
      <div>
        <div>{title}</div>
        <div className="kit-sub">{when || "Ảnh mới nhất"}</div>
      </div>
    </div>
  );
}

function ActiveJob({ job, paused, intervalMs, onPreview, onFailed }) {
  const state = paused && job.state !== "processing" ? "paused" : job.state;
  const interval = Number(job.request?.itemIntervalMs) || intervalMs;
  let now = "Đang chờ máy chủ bắt đầu";
  if (job.currentItem?.title) now = `Đang vẽ cho bài: ${job.currentItem.title}`;
  else if (job.nextRunAt) now = `Ảnh tiếp theo lúc ${fmtDateTime(job.nextRunAt)}`;
  return (
    <div className="kit-stack">
      <div className="kit-row" style={{ justifyContent: "space-between" }}>
        <div className="kit-row">
          <StatusTag map={JOB_STATE} value={state || "queued"} />
          <span>{now}</span>
        </div>
        <strong className="kit-num ct-strong">
          {fmtNumber(job.completedItems)}/{fmtNumber(job.totalItems)} ảnh
        </strong>
      </div>
      <LinearProgress variant="determinate" value={job.progressPercent || 0} />
      <Facts
        rows={[
          ["Còn chờ", fmtNumber(job.queuedItems)],
          [
            "Bị lỗi",
            job.failedItems > 0 ? (
              <button key="f" type="button" className="kit-link ct-bad" onClick={onFailed}>
                Xem {fmtNumber(job.failedItems)} ảnh lỗi
              </button>
            ) : (
              "0"
            ),
          ],
          ["Nghỉ giữa hai ảnh", fmtDuration(interval / 1000)],
          ["Bắt đầu", fmtDateTime(job.createdAt)],
          ["Cập nhật", fmtRelative(job.lastProcessedAt)],
        ]}
      />
      <LatestImage job={job} onPreview={onPreview} />
      {job.lastError ? <Alert severity="warning">{job.lastError}</Alert> : null}
    </div>
  );
}

function AiSettings({ aiHealth, regeneration, onSaved }) {
  const [updateSettings, { isLoading: saving }] = useUpdateSeoNewsImageSettingsMutation();
  const models = Array.isArray(aiHealth?.availableModels) ? aiHealth.availableModels : [];
  const savedModel = aiHealth?.selectedModel || "";
  const effectiveModel = aiHealth?.effectiveModel || "";
  const savedSeconds =
    Number(regeneration?.summary?.intervalSeconds) ||
    Math.max(0, Math.round((Number(regeneration?.summary?.intervalMs) || 0) / 1000));

  const [model, setModel] = useState("");
  const [modelDirty, setModelDirty] = useState(false);
  const [delay, setDelay] = useState("");
  const [delayDirty, setDelayDirty] = useState(false);
  useEffect(() => {
    if (!modelDirty) setModel(savedModel || effectiveModel || "");
  }, [savedModel, effectiveModel, modelDirty]);
  useEffect(() => {
    if (!delayDirty) setDelay(savedSeconds ? String(savedSeconds) : "");
  }, [savedSeconds, delayDirty]);

  const seconds = Number(delay);
  const delayBad = delayDirty && (!Number.isFinite(seconds) || seconds < 5);
  const modelChanged = modelDirty && model !== savedModel && Boolean(model);
  const delayChanged = delayDirty && !delayBad && Math.floor(seconds) !== savedSeconds;

  const save = async () => {
    const payload = {};
    if (modelChanged) payload.imageGenerationModel = model;
    if (delayDirty) payload.imageGenerationDelaySeconds = Math.max(5, Math.floor(seconds));
    try {
      await updateSettings(payload).unwrap();
      setModelDirty(false);
      setDelayDirty(false);
      onSaved();
      toast.success("Đã lưu cài đặt AI vẽ ảnh");
    } catch (err) {
      toast.error(serverError(err, "Chưa lưu được cài đặt"));
    }
  };

  return (
    <Section title="Cài đặt AI vẽ ảnh">
      <div className="ct-form">
        <TextField
          className="ct-6"
          select
          label="Mô hình vẽ ảnh"
          value={models.includes(model) ? model : ""}
          disabled={!models.length || saving}
          onChange={(e) => {
            setModel(e.target.value);
            setModelDirty(true);
          }}
          helperText={effectiveModel ? `Đang dùng: ${effectiveModel}` : undefined}
          fullWidth
        >
          <MenuItem value="">
            {models.length ? "Chọn mô hình" : "Chưa kết nối AI nên chưa có danh sách"}
          </MenuItem>
          {models.map((m) => (
            <MenuItem key={m} value={m}>
              {m}
            </MenuItem>
          ))}
        </TextField>
        <TextField
          className="ct-6"
          type="number"
          label="Nghỉ giữa hai ảnh (giây)"
          value={delay}
          onChange={(e) => {
            setDelay(e.target.value);
            setDelayDirty(true);
          }}
          error={delayBad}
          helperText={
            delayBad ? "Ít nhất 5 giây." : "Áp dụng cho lượt vẽ mới, tránh gọi AI quá dồn dập."
          }
          inputProps={{ min: 5, step: 1 }}
          disabled={saving}
          fullWidth
        />
        {savedModel && aiHealth?.selectedModelAvailable === false ? (
          <Alert severity="warning">
            Mô hình đang lưu &quot;{savedModel}&quot; không còn trong danh sách. Hãy chọn mô hình
            khác.
          </Alert>
        ) : null}
        <div className="ct-do">
          <Button
            variant="outlined"
            onClick={save}
            disabled={saving || delayBad || !(modelChanged || delayChanged)}
          >
            {saving ? "Đang lưu…" : "Lưu cài đặt"}
          </Button>
        </div>
        <Fold>
          <Facts
            rows={[
              ["Địa chỉ vẽ ảnh", aiHealth?.baseUrl || "Chưa khai báo"],
              ["Địa chỉ lấy danh sách mô hình", aiHealth?.modelsUrl || "Chưa khai báo"],
              ["Thời gian phản hồi", `${fmtNumber(aiHealth?.latencyMs)} ms`],
              ["Mô hình đã lưu", savedModel || "Chưa chọn"],
              aiHealth?.message && ["Máy chủ báo", aiHealth.message],
              aiHealth?.modelsMessage && ["Danh sách mô hình", aiHealth.modelsMessage],
            ]}
          />
        </Fold>
      </div>
    </Section>
  );
}

export default function NewsImageMonitorPage() {
  const [filters, setFilters] = useState({ page: 1, imageFilter: "", origin: "", keyword: "" });
  const [search, setSearch] = useState("");
  const [failedJob, setFailedJob] = useState(null);
  const [preview, setPreview] = useState(null);
  const [refreshHealthKey, setRefreshHealthKey] = useState(0);

  const { data, isFetching, error, refetch } = useGetNewsImageStatsQuery(
    { ...filters, refreshHealth: refreshHealthKey },
    { pollingInterval: 15000, refetchOnMountOrArgChange: true }
  );
  const [backfillImages, { isLoading: isBackfilling }] = useBackfillNewsImagesMutation();
  const [cleanupImages, { isLoading: isCleaning }] = useCleanupGatewayImagesMutation();
  const [queueJob, { isLoading: isQueueing }] = useQueueNewsImageRegenerationJobMutation();
  const [updateSettings, { isLoading: isPausing }] = useUpdateSeoNewsImageSettingsMutation();

  const setFilter = (key, value) => setFilters((prev) => ({ ...prev, [key]: value, page: 1 }));
  useEffect(() => {
    const id = setTimeout(() => {
      const next = search.trim();
      setFilters((prev) => (prev.keyword === next ? prev : { ...prev, keyword: next, page: 1 }));
    }, 350);
    return () => clearTimeout(id);
  }, [search]);

  const summary = data?.summary || {};
  const items = data?.items || [];
  const regeneration = data?.regeneration || {};
  const activeJob = regeneration.activeJob || null;
  const recentJobs = Array.isArray(regeneration.recentJobs) ? regeneration.recentJobs : [];
  const aiHealth = regeneration.aiHealth || null;
  const paused = regeneration?.summary?.isPaused === true;
  const queued = Number(regeneration?.summary?.queued || 0);
  const running = Number(regeneration?.summary?.running || 0);
  const hasOpenJob = Boolean(activeJob) || queued > 0 || running > 0;
  const recheck = () => {
    setRefreshHealthKey(Date.now());
    refetch();
  };

  const run = async (waiting, call, done, fallback) => {
    const id = toast.info(waiting, { autoClose: false });
    try {
      const res = await call();
      toast.success(done(res));
      refetch();
    } catch (err) {
      toast.error(serverError(err, fallback));
    } finally {
      toast.dismiss(id);
    }
  };
  const filtering = Boolean(filters.imageFilter || filters.origin || filters.keyword);

  const handleQueue = async () => {
    const ok = await confirmDialog({
      title: "Nhờ AI vẽ lại ảnh?",
      text: filtering
        ? "Các bài AI viết khớp bộ lọc hiện tại được xếp hàng để vẽ ảnh mới. Ảnh vẽ xong thay cho ảnh đang có."
        : "Mọi bài AI viết được xếp hàng để vẽ ảnh mới. Ảnh vẽ xong thay cho ảnh đang có.",
      items: ["Mỗi ảnh tốn một lượt gọi AI", "Có thể tạm dừng bất cứ lúc nào"],
      confirm: "Xếp hàng vẽ",
    });
    if (!ok) return;
    await run(
      "Đang xếp hàng…",
      () =>
        queueJob({
          imageFilter: filters.imageFilter,
          origin: filters.origin,
          keyword: filters.keyword,
          limit: summary.total || items.length || 30,
        }).unwrap(),
      (res) => `Đã xếp ${res?.selectedCount || 0} ảnh vào hàng chờ`,
      "Chưa xếp hàng được. Thử lại sau."
    );
  };
  const handleBackfill = async () => {
    const ok = await confirmDialog({
      title: "Nhờ AI viết thêm 5 bài kèm ảnh?",
      text: 'AI viết bài mới về pickleball. Bài đạt yêu cầu sẽ được đăng nếu "Tự đăng bài đạt yêu cầu" đang bật ở trang Tin tức.',
      confirm: "Viết 5 bài",
    });
    if (!ok) return;
    await run(
      "AI đang viết bài và vẽ ảnh, việc này có thể mất vài phút",
      () => backfillImages({ count: 5, publish: false }).unwrap(),
      (res) => `Đã viết ${res?.generated ?? 0} bài, đăng ${res?.published ?? 0} bài`,
      "AI chưa viết được bài. Thử lại sau."
    );
  };
  const handleCleanup = async () => {
    const ok = await confirmDialog({
      title: "Dọn tệp ảnh trung gian?",
      text: "Xoá các tệp ảnh gốc cũ hơn 30 phút mà AI để lại sau khi vẽ, mỗi lần tối đa 100 tệp. Ảnh đang hiện trong bài không bị đụng tới.",
      confirm: "Dọn tệp",
      danger: true,
    });
    if (!ok) return;
    await run(
      "Đang dọn tệp…",
      () => cleanupImages({ olderThanMinutes: 30, limit: 100 }).unwrap(),
      (res) => `Đã xoá ${res?.deleted ?? 0} tệp, bỏ qua ${res?.skipped ?? 0} tệp`,
      "Chưa dọn được tệp"
    );
  };
  const handlePause = async () => {
    const next = !paused;
    try {
      await updateSettings({ imageRegenerationPaused: next }).unwrap();
      refetch();
      if (!next) toast.success("Đã vẽ tiếp");
      else if (activeJob?.state === "processing") toast.success("Sẽ dừng sau khi vẽ xong ảnh này");
      else toast.success("Đã tạm dừng vẽ ảnh");
    } catch (err) {
      toast.error(serverError(err, "Chưa đổi được trạng thái"));
    }
  };

  const clear = () => {
    setSearch("");
    setFilters({ page: 1, imageFilter: "", origin: "", keyword: "" });
  };
  const stat = (label, value, key, tone) => ({
    label,
    value: value === undefined ? undefined : fmtNumber(value),
    tone,
    active: filters.imageFilter === key,
    onClick: () => setFilter("imageFilter", key),
  });
  const offline = aiHealth && aiHealth.status !== "online";

  let table;
  if (error && !data) table = <LoadError what="danh sách ảnh" error={error} onRetry={refetch} />;
  else if (!data) table = <LoadRows />;
  else if (!items.length) {
    table = (
      <Empty
        icon="image_search"
        title={filtering ? "Không có bài nào khớp" : "Chưa có bài tin tức nào"}
        action={
          filtering ? (
            <Button variant="outlined" color="inherit" onClick={clear}>
              Xoá lọc
            </Button>
          ) : null
        }
      />
    );
  } else {
    table = (
      <>
        <ul className="kit-list" aria-busy={isFetching}>
          {items.map((a) => (
            <li
              key={a._id}
              className="kit-item ct-row ct-pic"
              style={{ "--ct": "84px minmax(0, 1fr) 320px 90px", alignItems: "center" }}
            >
              <PreviewButton
                url={a.heroImageUrl}
                title={a.title || a.slug}
                w={84}
                h={52}
                onOpen={(url) => setPreview({ url, title: a.title || a.slug, subtitle: a.slug })}
              />
              <div>
                <div className="kit-item-name">{a.title || "Bài không có tiêu đề"}</div>
                <div className="kit-sub">{a.slug}</div>
              </div>
              <div className="ct-tags" style={{ marginTop: 0 }}>
                <StatusTag map={IMAGE_ORIGIN} value={classifyImageOrigin(a.heroImageUrl)} />
                <StatusTag map={ARTICLE_ORIGIN} value={a.origin} />
                <StatusTag value={a.status} />
              </div>
              <div className="kit-sub kit-num">{fmtDate(a.createdAt)}</div>
            </li>
          ))}
        </ul>
        <Pager
          page={filters.page}
          pageSize={data.limit || 30}
          shown={items.length}
          total={data.total ?? items.length}
          unit="bài"
          onPage={(p) => setFilters((prev) => ({ ...prev, page: p }))}
        />
      </>
    );
  }

  return (
    <DashboardLayout>
      <DashboardNavbar />
      <PageTop
        desc="Xem bài nào còn thiếu ảnh và nhờ AI vẽ ảnh cho bài. Số liệu tự cập nhật mỗi 15 giây."
        actions={
          <>
            <Button
              variant="outlined"
              color="inherit"
              startIcon={<Icon>refresh</Icon>}
              disabled={isFetching}
              onClick={recheck}
            >
              Tải lại
            </Button>
            <Button
              variant="contained"
              startIcon={<Icon>auto_awesome</Icon>}
              disabled={isQueueing}
              onClick={handleQueue}
            >
              {isQueueing ? "Đang xếp hàng…" : "Vẽ lại ảnh AI"}
            </Button>
            <MoreMenu
              items={[
                {
                  label: isBackfilling ? "AI đang viết bài…" : "Viết thêm 5 bài AI kèm ảnh",
                  icon: "post_add",
                  disabled: isBackfilling,
                  onClick: handleBackfill,
                },
                {
                  label: isCleaning ? "Đang dọn…" : "Dọn tệp ảnh trung gian",
                  hint: "Xoá tệp gốc AI để lại sau khi vẽ",
                  icon: "cleaning_services",
                  disabled: isCleaning,
                  onClick: handleCleanup,
                },
              ]}
            />
          </>
        }
      />
      <div className="kit-stack">
        {offline ? (
          <Alert
            severity="warning"
            action={
              <Button size="small" onClick={recheck}>
                Kiểm tra lại
              </Button>
            }
          >
            {aiHealth.status === "misconfigured"
              ? "AI vẽ ảnh chưa được khai báo địa chỉ kết nối nên chưa vẽ được. Khai báo ở trang Kết nối AI."
              : "AI vẽ ảnh đang không phản hồi. Ảnh trong hàng chờ sẽ bị lỗi cho tới khi kết nối lại."}
          </Alert>
        ) : null}

        <Stats
          items={[
            stat("Tất cả bài", summary.total, ""),
            stat("Chưa có ảnh", summary.pendingImage, "pending", summary.pendingImage ? "warn" : ""),
            stat("Đã có ảnh", summary.hasImage, "has-image"),
            stat(
              "Ảnh AI vẽ",
              data ? summary.byOrigin?.["generated-gateway"] ?? 0 : undefined,
              "ai-generated"
            ),
          ]}
        />

        <Section
          title="Hàng chờ vẽ ảnh"
          desc={
            hasOpenJob
              ? `${fmtNumber(running)} lượt đang chạy, ${fmtNumber(queued)} lượt đang chờ`
              : undefined
          }
          actions={
            <>
              {aiHealth?.status === "online" ? <Tag tone="good">AI sẵn sàng</Tag> : null}
              {hasOpenJob || paused ? (
                <Button
                  size="small"
                  variant="outlined"
                  color="inherit"
                  startIcon={<Icon>{paused ? "play_arrow" : "pause"}</Icon>}
                  disabled={isPausing}
                  onClick={handlePause}
                >
                  {paused ? "Vẽ tiếp" : "Tạm dừng"}
                </Button>
              ) : null}
            </>
          }
        >
          {paused ? (
            <Alert severity="info" sx={{ mb: 2 }}>
              Việc vẽ ảnh đang tạm dừng. Bấm Vẽ tiếp để chạy lại.
            </Alert>
          ) : null}
          {activeJob ? (
            <ActiveJob
              job={activeJob}
              paused={paused}
              intervalMs={Number(regeneration?.summary?.intervalMs) || 0}
              onPreview={setPreview}
              onFailed={() => setFailedJob(activeJob)}
            />
          ) : (
            <div className="kit-sub">
              Không có ảnh nào đang vẽ. Bấm &quot;Vẽ lại ảnh AI&quot; ở đầu trang để xếp hàng.
            </div>
          )}
        </Section>

        <FilterBar
          onClear={filtering ? clear : undefined}
          end={
            summary.byOrigin ? (
              <span className="kit-sub">
                Nguồn ảnh:{" "}
                {Object.entries(summary.byOrigin)
                  .map(([k, n]) => `${IMAGE_ORIGIN[k]?.label || k} ${fmtNumber(n)}`)
                  .join(", ")}
              </span>
            ) : null
          }
        >
          <SearchBox value={search} onChange={setSearch} placeholder="Tìm tiêu đề bài" />
          <Pick
            label="Loại bài"
            value={filters.origin}
            onChange={(v) => setFilter("origin", v)}
            options={ORIGIN_FILTERS}
          />
        </FilterBar>
        <Section flush className="ct-flat">
          {table}
        </Section>

        {recentJobs.length ? (
          <Section flush title="Các lượt vẽ gần đây">
            <ul className="kit-list">
              {recentJobs.map((job) => (
                <li
                  key={job.id}
                  className="kit-item ct-row"
                  style={{ "--ct": "minmax(0, 1.1fr) minmax(0, 1fr) auto" }}
                >
                  <div>
                    <div className="kit-row">
                      <StatusTag
                        map={job.state === "processing" ? JOB_STATE : {}}
                        value={job.state === "processing" ? job.state : job.status}
                      />
                      <span className="kit-num">
                        {fmtNumber(job.completedItems)}/{fmtNumber(job.totalItems)} ảnh
                      </span>
                    </div>
                    <div className="kit-sub">
                      Bắt đầu {fmtDateTime(job.createdAt)}, cập nhật {fmtRelative(job.updatedAt)}
                    </div>
                    {job.lastError ? <div className="ct-bad">{job.lastError}</div> : null}
                    {!job.lastError && new Date(job.nextRunAt || 0).getTime() > Date.now() ? (
                      <div className="kit-sub">Ảnh tiếp theo {fmtRelative(job.nextRunAt)}</div>
                    ) : null}
                  </div>
                  <LatestImage job={job} onPreview={setPreview} />
                  <div className="ct-do">
                    {job.failedItems > 0 ? (
                      <Button
                        size="small"
                        variant="outlined"
                        color="inherit"
                        onClick={() => setFailedJob(job)}
                      >
                        Xem {fmtNumber(job.failedItems)} ảnh lỗi
                      </Button>
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
          </Section>
        ) : null}

        <AiSettings aiHealth={aiHealth} regeneration={regeneration} onSaved={recheck} />
      </div>
      <Footer />

      <Dialog open={Boolean(preview)} onClose={() => setPreview(null)} maxWidth="lg" fullWidth>
        <DialogTitle>{preview?.title || "Xem ảnh"}</DialogTitle>
        <DialogContent dividers>
          {preview?.subtitle ? <p className="kit-sub">{preview.subtitle}</p> : null}
          {preview?.url ? <img className="ni-big" src={preview.url} alt="" /> : null}
        </DialogContent>
        <DialogActions>
          <Button variant="outlined" color="inherit" onClick={() => setPreview(null)}>
            Đóng
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={Boolean(failedJob)} onClose={() => setFailedJob(null)} maxWidth="md" fullWidth>
        <DialogTitle>Ảnh bị lỗi trong lượt này</DialogTitle>
        <DialogContent dividers>
          <FailedItems job={failedJob} />
        </DialogContent>
        <DialogActions>
          <Button variant="outlined" color="inherit" onClick={() => setFailedJob(null)}>
            Đóng
          </Button>
        </DialogActions>
      </Dialog>
    </DashboardLayout>
  );
}

function FailedItems({ job }) {
  const failed = (job?.items || []).filter((i) => i.status === "failed");
  if (!failed.length) {
    return <Empty icon="image" title="Máy chủ không còn giữ danh sách ảnh lỗi của lượt này" />;
  }
  return (
    <ul className="kit-list">
      {failed.map((item) => (
        <li key={item.slug || item.title} className="kit-item" style={{ paddingInline: 0 }}>
          <div className="kit-item-name">{item.title}</div>
          <div className="kit-sub">{item.slug}</div>
          <div className="ct-bad">{item.error || "Không có chi tiết lỗi"}</div>
        </li>
      ))}
    </ul>
  );
}
