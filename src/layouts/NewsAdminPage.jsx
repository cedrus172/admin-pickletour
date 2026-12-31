/* eslint-disable react/prop-types */
// src/layouts/NewsAdminPage.jsx — Tin tức tự động: bài hệ thống vừa tìm được và cách chọn bài
import { useEffect, useMemo, useState } from "react";
import Icon from "@mui/material/Icon";
import {
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Slider,
  TextField,
} from "dreamspos/ui";
import { toast } from "react-toastify";
import {
  Empty,
  Facts,
  Fold,
  PageTop,
  Section,
  Segments,
  StatusTag,
  SwitchRow,
  fmtDateTime,
  fmtRating,
} from "dreamspos/kit";
import {
  useGetNewsSettingsQuery,
  useUpdateNewsSettingsMutation,
  useGetNewsCandidatesQuery,
  useRunNewsSyncMutation,
} from "slices/newsAdminApiSlice";
import DashboardLayout from "examples/LayoutContainers/DashboardLayout";
import DashboardNavbar from "examples/Navbars/DashboardNavbar";
import Footer from "examples/Footer";
import { LoadError, LoadRows, errorText } from "./noidung/parts";

const LINK_STATUS = {
  pending: { label: "Chờ lấy bài", tone: "warn" },
  crawled: { label: "Đã lấy bài", tone: "good" },
  skipped: { label: "Bỏ qua", tone: "default" },
  failed: { label: "Lỗi", tone: "bad" },
};

const parseList = (value) =>
  String(value || "")
    .split(/[,\n]/)
    .map((s) => s.trim())
    .filter(Boolean);
const joinList = (list) => (list || []).filter(Boolean).join(", ");

// Bốn danh sách giữ dạng chữ trong lúc gõ, tách thành mảng khi lưu
const toForm = (data) => ({
  enabled: !!data.enabled,
  intervalMinutes: data.intervalMinutes ?? 1440,
  allowedDomains: joinList(data.allowedDomains),
  blockedDomains: joinList(data.blockedDomains),
  mainKeywords: joinList(data.mainKeywords || ["PickleTour", "pickleball"]),
  extraKeywords: joinList(data.extraKeywords),
  minAiScore: typeof data.minAiScore === "number" ? data.minAiScore : 0.7,
  autoPublish: !!data.autoPublish,
  maxArticlesPerRun: data.maxArticlesPerRun ?? 20,
  maxArticlesPerDay: data.maxArticlesPerDay ?? 60,
  useAiNormalize: typeof data.useAiNormalize === "boolean" ? data.useAiNormalize : true,
});

function Settings() {
  const { data, error, refetch } = useGetNewsSettingsQuery();
  const [updateNewsSettings, { isLoading: isSaving }] = useUpdateNewsSettingsMutation();
  const [form, setForm] = useState(null);
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    if (data && !dirty) setForm(toForm(data));
  }, [data, dirty]);

  const set = (key, value) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setDirty(true);
  };
  const setText = (key) => (e) => set(key, e.target.value);
  const setNumber = (key) => (e) => set(key, Number(e.target.value) || 0);

  const handleSave = async () => {
    try {
      await updateNewsSettings({
        ...form,
        allowedDomains: parseList(form.allowedDomains),
        blockedDomains: parseList(form.blockedDomains),
        mainKeywords: parseList(form.mainKeywords),
        extraKeywords: parseList(form.extraKeywords),
      }).unwrap();
      toast.success("Đã lưu cài đặt tin tức");
      setDirty(false);
      refetch();
    } catch (err) {
      toast.error(errorText(err, "Chưa lưu được cài đặt"));
    }
  };

  let body;
  if (error && !form) body = <LoadError what="cài đặt tin tức" error={error} onRetry={refetch} />;
  else if (!form) body = <LoadRows rows={6} />;
  else {
    body = (
      <div className="ct-pad" style={{ paddingTop: 0 }}>
        <SwitchRow
          label="Tự tìm tin theo lịch"
          hint="Tắt thì chỉ chạy khi bạn bấm Tìm tin ngay"
          checked={form.enabled}
          onChange={(v) => set("enabled", v)}
        />
        <SwitchRow
          label="Tự đăng bài đạt yêu cầu"
          hint="Tắt thì bài lấy về nằm ở bản nháp"
          checked={form.autoPublish}
          onChange={(v) => set("autoPublish", v)}
        />
        <SwitchRow
          label="Nhờ AI sửa câu chữ"
          hint="AI viết lại bài cho gọn trước khi lưu"
          checked={form.useAiNormalize}
          onChange={(v) => set("useAiNormalize", v)}
        />
        <div className="ct-form" style={{ marginTop: 16 }}>
          <div>
            <div className="kit-row" style={{ justifyContent: "space-between" }}>
              <span>Điểm phù hợp tối thiểu</span>
              <strong className="kit-num">{Math.round(form.minAiScore * 100)}%</strong>
            </div>
            <Slider
              aria-label="Điểm phù hợp tối thiểu"
              value={form.minAiScore}
              min={0.4}
              max={0.95}
              step={0.01}
              onChange={(_, v) => set("minAiScore", v)}
            />
            <div className="kit-sub">Đặt cao hơn thì ít bài hơn nhưng sát chủ đề hơn.</div>
          </div>
          <TextField
            className="ct-6"
            label="Tối đa mỗi lần"
            type="number"
            value={form.maxArticlesPerRun}
            onChange={setNumber("maxArticlesPerRun")}
            fullWidth
          />
          <TextField
            className="ct-6"
            label="Tối đa mỗi ngày"
            type="number"
            value={form.maxArticlesPerDay}
            onChange={setNumber("maxArticlesPerDay")}
            fullWidth
          />
          <TextField
            label="Từ khoá chính"
            helperText="Cách nhau bằng dấu phẩy hoặc xuống dòng."
            multiline
            minRows={2}
            value={form.mainKeywords}
            onChange={setText("mainKeywords")}
            fullWidth
          />
          <TextField
            label="Từ khoá phụ"
            multiline
            minRows={2}
            value={form.extraKeywords}
            onChange={setText("extraKeywords")}
            fullWidth
          />
          <TextField
            label="Chỉ lấy từ các trang"
            placeholder="espn.com, usapickleball.org"
            helperText="Để trống thì lấy từ mọi trang."
            multiline
            minRows={2}
            value={form.allowedDomains}
            onChange={setText("allowedDomains")}
            fullWidth
          />
          <TextField
            label="Không lấy từ các trang"
            multiline
            minRows={2}
            value={form.blockedDomains}
            onChange={setText("blockedDomains")}
            fullWidth
          />
          <div className="ct-do">
            <Button
              variant="outlined"
              color="inherit"
              disabled={!dirty || isSaving}
              onClick={() => setDirty(false)}
            >
              Bỏ thay đổi
            </Button>
            <Button variant="outlined" onClick={handleSave} disabled={!dirty || isSaving}>
              {isSaving ? "Đang lưu…" : "Lưu cài đặt"}
            </Button>
          </div>
        </div>
      </div>
    );
  }
  return (
    <Section flush title="Cách chọn bài">
      {body}
    </Section>
  );
}

function ReasonDialog({ item, onClose }) {
  return (
    <Dialog open={Boolean(item)} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>Vì sao bài này được xử lý như vậy</DialogTitle>
      <DialogContent dividers>
        {item ? (
          <div className="kit-stack">
            <strong className="ct-strong">{item.title || "Bài không có tiêu đề"}</strong>
            <Facts
              rows={[
                ["Kết quả", <StatusTag key="s" map={LINK_STATUS} value={item.status || "pending"} />],
                item.score != null && ["Điểm phù hợp", fmtRating(item.score)],
                ["Nguồn", item.sourceName],
              ]}
            />
            {item.reason ? (
              <div className="ct-text">
                <strong>AI nhận xét:</strong> {item.reason}
              </div>
            ) : null}
            {!item.reason && !item.lastError && !item.lastErrorCode ? (
              <div className="kit-sub">Hệ thống không ghi lý do cho bài này.</div>
            ) : null}
            {item.url ? (
              <a className="ct-link" href={item.url} target="_blank" rel="noopener noreferrer">
                Mở bài gốc
              </a>
            ) : null}
            {item.lastError || item.lastErrorCode ? (
              <Fold title="Chi tiết lỗi cho kỹ thuật" open={!item.reason}>
                {item.lastErrorCode ? <div>Mã lỗi: {item.lastErrorCode}</div> : null}
                <div className="ct-text">{item.lastError}</div>
              </Fold>
            ) : null}
          </div>
        ) : null}
      </DialogContent>
      <DialogActions>
        <Button variant="outlined" color="inherit" onClick={onClose}>
          Đóng
        </Button>
      </DialogActions>
    </Dialog>
  );
}

function Candidates({ query, onReason }) {
  const { data, isFetching, error, refetch } = query;
  const [status, setStatus] = useState("");
  const all = useMemo(() => (Array.isArray(data) ? data : []), [data]);
  const list = status ? all.filter((c) => (c.status || "pending") === status) : all;
  const count = (s) => all.filter((c) => (c.status || "pending") === s).length;

  let body;
  if (error && !data) body = <LoadError what="danh sách bài" error={error} onRetry={refetch} />;
  else if (!data) body = <LoadRows height={64} />;
  else if (!list.length) {
    body = status ? (
      <Empty icon="search_off" title="Không có bài nào trong mục này" />
    ) : (
      <Empty
        icon="newspaper"
        title="Chưa tìm được bài nào"
        text="Hệ thống tự tìm theo lịch, hoặc bấm Tìm tin ngay ở đầu trang."
      />
    );
  } else {
    body = (
      <ul className="kit-list" aria-busy={isFetching} style={{ opacity: isFetching ? 0.6 : 1 }}>
        {list.map((c) => (
          <li
            key={c._id}
            className="kit-item ct-row"
            style={{ "--ct": "minmax(0, 1fr) auto", alignItems: "start" }}
          >
            <div>
              {c.url ? (
                <a
                  className="kit-item-name"
                  href={c.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  title="Mở bài gốc"
                >
                  {c.title || "Bài không có tiêu đề"}
                </a>
              ) : (
                <span className="kit-item-name">{c.title || "Bài không có tiêu đề"}</span>
              )}
              <div className="ct-tags kit-sub">
                <StatusTag map={LINK_STATUS} value={c.status || "pending"} />
                {c.score != null ? <span>Điểm phù hợp {fmtRating(c.score)}</span> : null}
                {c.sourceName ? <span>{c.sourceName}</span> : null}
                {c.publishedAt ? <span>{fmtDateTime(c.publishedAt)}</span> : null}
              </div>
              {c.reason ? <div className="kit-sub">{c.reason}</div> : null}
              {c.tags?.length ? (
                <div className="kit-sub">Từ khoá: {c.tags.slice(0, 4).join(", ")}</div>
              ) : null}
            </div>
            {c.lastError || c.lastErrorCode || c.reason ? (
              <div className="ct-do">
                <Button size="small" variant="outlined" color="inherit" onClick={() => onReason(c)}>
                  Xem lý do
                </Button>
              </div>
            ) : (
              <span />
            )}
          </li>
        ))}
      </ul>
    );
  }
  return (
    <Section
      flush
      title="Bài hệ thống vừa tìm được"
      desc="Danh sách để theo dõi. Bài đăng lên web và app là bản đã xử lý xong."
      actions={
        <Segments
          label="Lọc theo kết quả"
          value={status}
          onChange={setStatus}
          options={[
            { value: "", label: "Tất cả", count: all.length },
            ...Object.entries(LINK_STATUS).map(([value, s]) => ({
              value,
              label: s.label,
              count: count(value),
            })),
          ]}
        />
      }
    >
      {body}
    </Section>
  );
}

export default function NewsAdminPage() {
  const candidates = useGetNewsCandidatesQuery();
  const [runNewsSync, { isLoading: isRunning }] = useRunNewsSyncMutation();
  const [reason, setReason] = useState(null);

  const handleRunNow = async () => {
    const id = toast.info("Đang tìm tin mới, việc này có thể mất vài phút", { autoClose: false });
    try {
      const res = await runNewsSync().unwrap();
      const inserted = res?.discovery?.inserted ?? 0;
      const crawled = res?.crawl?.crawled ?? 0;
      const failed = res?.crawl?.failed ?? 0;
      toast.success(
        `Tìm được ${inserted} bài mới, lấy về ${crawled} bài${failed ? `, ${failed} bài lỗi` : ""}`
      );
      candidates.refetch();
    } catch (err) {
      toast.error(errorText(err, "Chưa tìm được tin mới. Thử lại sau ít phút."));
    } finally {
      toast.dismiss(id);
    }
  };

  return (
    <DashboardLayout>
      <DashboardNavbar />
      <PageTop
        desc="Hệ thống tự tìm bài báo về pickleball, chấm độ phù hợp rồi đưa lên mục tin tức."
        actions={
          <>
            <Button
              variant="outlined"
              color="inherit"
              startIcon={<Icon>refresh</Icon>}
              disabled={candidates.isFetching}
              onClick={candidates.refetch}
            >
              Tải lại
            </Button>
            <Button
              variant="contained"
              startIcon={<Icon>travel_explore</Icon>}
              disabled={isRunning}
              onClick={handleRunNow}
            >
              {isRunning ? "Đang tìm…" : "Tìm tin ngay"}
            </Button>
          </>
        }
      />
      <div className="kit-split">
        <Candidates query={candidates} onReason={setReason} />
        <Settings />
      </div>
      <ReasonDialog item={reason} onClose={() => setReason(null)} />
      <Footer />
    </DashboardLayout>
  );
}
