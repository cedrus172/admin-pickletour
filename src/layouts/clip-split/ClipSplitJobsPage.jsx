/* eslint-disable react/prop-types */
// Theo dõi mọi việc cắt video trận lên Google Drive (và chép sang Telegram) của các giải. Tự tải lại mỗi 2 giây.
import React, { useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "react-toastify";
import { Alert, Button, LinearProgress } from "dreamspos/ui";
import {
  Empty,
  Fold,
  MoreMenu,
  PageTop,
  Section,
  Segments,
  Tag,
  fmtBytes,
  fmtDuration,
  fmtNumber,
  statusOf,
} from "dreamspos/kit";
import DashboardLayout from "examples/LayoutContainers/DashboardLayout";
import DashboardNavbar from "examples/Navbars/DashboardNavbar";
import Footer from "examples/Footer";
import {
  useClipSplitJobsQuery,
  useStartClipSplitMutation,
  useStartMigrateMutation,
} from "slices/clipSplitApiSlice";
import { Health, LoadError, LoadingRows, OutLink, copyText, errText } from "../liveShared";

const STATE = {
  running: { label: "Đang chạy", tone: "info" },
  done: { label: "Xong", tone: "good" },
  error: { label: "Có lỗi", tone: "bad" },
  idle: { label: "Đang chờ", tone: "default" },
};
const PHASE = {
  download: "Đang tải video gốc",
  cut: "Đang cắt",
  upload: "Đang đưa lên Drive",
  "upload-tg": "Đang đưa lên Telegram",
};
const driveLink = (r) =>
  r.viewUrl || (r.fileId ? `https://drive.google.com/file/d/${r.fileId}/view` : "");
const isPending = (j) =>
  j.state !== "running" &&
  (j.state === "error" || (Number(j.total || 0) > 0 && Number(j.done || 0) < Number(j.total)));

function CurrentActivity({ cur }) {
  if (!cur) return null;
  const pct = Math.max(0, Math.min(100, Number(cur.percent || 0)));
  const head = PHASE[cur.phase] || "Đang xử lý";
  const parts = [];
  if (cur.phase !== "download") {
    parts.push(`trận ${cur.segIndex} trong ${cur.segTotal}`);
    if (cur.title) parts.push(cur.title);
  } else if (cur.title) parts.push(cur.title);
  if (cur.phase === "download" || cur.phase === "upload") {
    const got = cur.phase === "download" ? cur.downloadedBytes : cur.uploadedBytes;
    parts.push(
      `${fmtBytes(got || 0)}${cur.totalBytes ? ` trong ${fmtBytes(cur.totalBytes)}` : ""}`
    );
    if (Number(cur.speed)) parts.push(`${fmtBytes(cur.speed)} mỗi giây`);
    if (Number(cur.eta)) parts.push(`còn khoảng ${fmtDuration(cur.eta)}`);
  } else if (cur.phase === "upload-tg" && cur.totalBytes) parts.push(fmtBytes(cur.totalBytes));
  if (pct > 0) parts.push(`xong ${Math.round(pct)}%`);
  return (
    <div>
      <div className="lv-wrapany">
        {head}: {parts.join(", ")}
      </div>
      <LinearProgress
        variant={pct > 0 ? "determinate" : "indeterminate"}
        value={pct}
        sx={{ mt: 0.75 }}
      />
    </div>
  );
}

function JobCard({ job }) {
  const total = Number(job.total || 0);
  const done = Number(job.done || 0);
  const failed = Number(job.failed || 0);
  const running = job.state === "running";
  const results = Array.isArray(job.results) ? job.results : [];
  const st = statusOf(STATE, job.state);
  const partial = job.state === "done" && isPending(job);
  const [log, setLog] = useState(false);
  const name = job.tournamentName || "Giải chưa rõ tên";

  const [startClip, { isLoading: clipRetrying }] = useStartClipSplitMutation();
  const [startMigrate, { isLoading: migRetrying }] = useStartMigrateMutation();
  const retrying = clipRetrying || migRetrying;
  // Chạy lại không kèm danh sách trận và force=false: máy chủ tự bỏ qua trận đã xong
  const retryFailed = async () => {
    try {
      if (job.kind === "migrate") await startMigrate({ tournamentId: job.tournament }).unwrap();
      else await startClip({ tournamentId: job.tournament, force: false }).unwrap();
      toast.success("Đang chạy lại, trận đã xong được giữ nguyên");
    } catch (e) {
      toast.error(errText(e, "Chưa chạy lại được"));
    }
  };

  const summary = [
    job.kind === "migrate" ? "Chép từ Drive sang Telegram" : "Cắt video trận lên Drive",
    total ? `xong ${fmtNumber(done)} trong ${fmtNumber(total)} trận` : "",
    failed ? `${fmtNumber(failed)} trận lỗi` : "",
    running && Number(job.etaSec) ? `còn khoảng ${fmtDuration(job.etaSec)}` : "",
  ].filter(Boolean);

  return (
    <li className="kit-item lv-job">
      <div>
        <div className="lv-name">{name}</div>
        <div className="kit-sub">{summary.join(", ")}</div>
      </div>
      <div className="lv-do">
        <Tag tone={partial ? "warn" : st.tone}>{partial ? "Xong một phần" : st.label}</Tag>
        {isPending(job) ? (
          <Button size="small" variant="outlined" color="inherit" onClick={retryFailed} disabled={retrying}>
            {retrying ? "Đang gửi…" : "Chạy lại trận chưa xong"}
          </Button>
        ) : null}
        <MoreMenu
          label={`Thao tác khác với ${name}`}
          items={[
            {
              label: "Mở sơ đồ của giải",
              icon: "open_in_new",
              onClick: () =>
                window.open(`/admin/tournaments/${job.tournament}/brackets`, "_blank", "noopener"),
            },
            {
              label: log ? "Ẩn nhật ký chạy" : "Xem nhật ký chạy",
              icon: "notes",
              onClick: () => setLog((v) => !v),
            },
          ]}
        />
      </div>
      {job.error ? <Alert severity="error">{errText({ message: job.error })}</Alert> : null}
      {job.current ? <CurrentActivity cur={job.current} /> : null}
      {results.length ? (
        <Fold title={`Video đã xong (${results.length})`}>
          <ul className="kit-list">
            {results.map((r) => (
              <li className="kit-item lv-row3" style={{ padding: "8px 0" }} key={r.fileId || r.matchId}>
                <div>
                  <span className="lv-name">{r.title || "Trận chưa rõ tên"}</span>{" "}
                  {r.sizeBytes ? <span className="kit-sub">{fmtBytes(r.sizeBytes)}</span> : null}
                </div>
                <div className="lv-tags">
                  {r.fileId ? <OutLink href={driveLink(r)}>Drive</OutLink> : null}
                  <OutLink href={r.telegramUrl}>Telegram</OutLink>
                </div>
                <div className="lv-do">
                  <button
                    type="button"
                    className="kit-link"
                    onClick={() => copyText(driveLink(r) || r.telegramUrl || "", "Đã chép đường dẫn")}
                  >
                    Chép đường dẫn
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </Fold>
      ) : null}
      {log ? (
        <pre className="lv-log">{(job.logs || []).slice(-80).join("\n") || "Chưa có dòng nào."}</pre>
      ) : null}
    </li>
  );
}

export default function ClipSplitJobsPage() {
  const { data, error, refetch } = useClipSplitJobsQuery(undefined, { pollingInterval: 2000 });
  const [view, setView] = useState("all");
  const jobs = data?.jobs || [];
  const running = jobs.filter((j) => j.state === "running").length;
  const pending = jobs.filter(isPending).length;
  const shown = jobs.filter((j) => {
    if (view === "running") return j.state === "running";
    if (view === "pending") return isPending(j);
    return true;
  });

  let health = null;
  if (jobs.length) {
    if (pending) {
      health = (
        <Health
          tone="bad"
          title={`${pending} giải còn trận chưa có video`}
          text="Bấm Chạy lại trận chưa xong ở giải đó. Trận đã xong không phải làm lại."
        />
      );
    } else if (running) {
      health = <Health tone="info" title={`Đang cắt video cho ${running} giải`} text="Có thể đóng trang này." />;
    } else health = <Health tone="good" title="Mọi giải đều đã cắt xong" />;
  }

  let body;
  if (error && !data) body = <LoadError error={error} what="danh sách việc cắt video" onRetry={refetch} />;
  else if (!data)
    body = (
      <Section flush className="tl-card">
        <LoadingRows rows={3} />
      </Section>
    );
  else if (!shown.length)
    body = (
      <Section flush className="tl-card">
        <Empty
          icon="content_cut"
          title={jobs.length ? "Không có giải nào ở mục này" : "Chưa cắt video cho giải nào"}
          text={
            jobs.length
              ? "Chọn Tất cả để xem lại toàn bộ."
              : "Mở một giải, vào trang Sơ đồ rồi bấm Cắt và tải lên từng trận."
          }
          action={
            jobs.length ? (
              <Button variant="outlined" onClick={() => setView("all")}>
                Xem tất cả
              </Button>
            ) : (
              <Button component={Link} to="/admin/tournaments" variant="outlined">
                Mở danh sách giải
              </Button>
            )
          }
        />
      </Section>
    );
  else
    body = (
      <Section flush className="tl-card">
        <ul className="kit-list">
          {shown.map((j) => (
            <JobCard key={`${j.kind || "clip"}-${j.tournament}`} job={j} />
          ))}
        </ul>
      </Section>
    );

  return (
    <DashboardLayout>
      <DashboardNavbar />
      <PageTop
        desc="Việc cắt từng trận ra khỏi video dài rồi đưa lên Google Drive. Trang tự cập nhật."
        actions={
          <Button variant="outlined" color="inherit" onClick={refetch}>
            Tải lại
          </Button>
        }
      />
      <div className="kit-stack">
        {health}
        {error && data ? (
          <Alert severity="warning">Mất kết nối với máy chủ, đang hiện số liệu cũ.</Alert>
        ) : null}
        {jobs.length > 1 ? (
          <div>
            <Segments
              label="Lọc theo tình trạng"
              value={view}
              onChange={setView}
              options={[
                { value: "all", label: "Tất cả", count: jobs.length },
                { value: "running", label: "Đang chạy", count: running },
                { value: "pending", label: "Cần chạy lại", count: pending },
              ]}
            />
          </div>
        ) : null}
        {body}
      </div>
      <Footer />
    </DashboardLayout>
  );
}
