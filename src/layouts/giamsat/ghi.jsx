// Dùng chung cho các trang bản ghi, xuất Drive, bình luận viên AI: nhãn tiếng Việt và khối nhỏ.
/* eslint-disable react/prop-types */
import { Button } from "dreamspos/ui";
import {
  Fold,
  StatusTag,
  Tag,
  fmtBytes,
  fmtDateTime,
  fmtDuration,
  fmtRelative,
} from "dreamspos/kit";
import { Bar } from "./parts";
import "./ghi.css";

const T = (label, tone = "default") => ({ label, tone });
export const REC_STATUS = {
  recording: T("Đang ghi", "info"),
  uploading: T("Đang tải lên", "info"),
  uploaded: T("Chờ xuất", "purple"),
  pending_export_window: T("Chờ giờ xuất", "purple"),
  exporting: T("Đang xuất", "info"),
  ready: T("Sẵn sàng", "good"),
  failed: T("Lỗi", "bad"),
};
export const COMMENTARY_STATUS = {
  completed: T("Đã có bình luận AI", "good"),
  running: T("Đang lồng tiếng", "info"),
  queued: T("Đang xếp hàng", "purple"),
  failed: T("Lồng tiếng lỗi", "bad"),
  canceled: T("Đã huỷ", "warn"),
  idle: T("Chưa có bình luận AI"),
};
export const SEGMENT_STATUS = {
  presigned: T("Sắp tải lên"),
  uploading_parts: T("Đang tải lên", "info"),
  uploaded: T("Đã tải xong", "good"),
  failed: T("Lỗi", "bad"),
  aborted: T("Đã huỷ", "warn"),
};
const MODE = {
  "Livestream + Record": "Vừa phát vừa ghi",
  "Record only": "Chỉ ghi hình",
  "Livestream only": "Chỉ phát trực tiếp",
};
export const modeText = (row) => MODE[row?.modeLabel] || row?.modeLabel || "Chưa rõ chế độ";

/* ── Đang ở bước nào khi xuất video ── */
const at = (time, text) => (time ? `${text} ${fmtDateTime(time)}.` : "");
export const STAGES = {
  delayed_until_window: {
    label: "Chờ khung giờ đêm",
    tone: "purple",
    say: (p) => at(p.scheduledExportAt, "Vào hàng chờ lúc") || "Tới giờ sẽ chạy lần lượt.",
  },
  waiting_facebook_vod: {
    label: "Chờ video từ Facebook",
    tone: "purple",
    say: (p) => at(p.scheduledExportAt, "Thử lại lúc") || "Facebook chưa xử lý xong video.",
  },
  downloading_facebook_vod: { label: "Đang lấy video từ Facebook", tone: "info" },
  queued: {
    label: "Đang xếp hàng",
    tone: "purple",
    say: (p) => (p.queuePosition ? `Thứ ${p.queuePosition} trong hàng chờ.` : ""),
  },
  queued_retry: {
    label: "Chờ thử lại",
    tone: "purple",
    say: (p) => (p.queuePosition ? `Thứ ${p.queuePosition} trong nhóm chờ thử lại.` : ""),
  },
  awaiting_queue_sync: {
    label: "Vừa vào hàng chờ",
    tone: "info",
    say: () => "Trạng thái sẽ rõ trong ít phút.",
  },
  downloading: { label: "Đang lấy các đoạn video", tone: "info" },
  merging: { label: "Đang ghép video", tone: "info" },
  uploading_drive: { label: "Đang tải lên Drive", tone: "info" },
  cleaning_r2: { label: "Đang dọn kho tạm", tone: "info" },
  completed: { label: "Hoàn tất", tone: "good" },
  failed: { label: "Xuất không thành công", tone: "bad" },
  stale_no_job: {
    label: "Bị kẹt",
    tone: "bad",
    say: () => "Không còn trong hàng chờ, cần xuất lại.",
  },
  worker_offline: {
    label: "Máy xuất không chạy",
    tone: "bad",
    say: () => "Bản ghi sẽ chờ cho tới khi máy xuất video chạy lại.",
  },
};
const WORKING = [
  "downloading",
  "downloading_facebook_vod",
  "merging",
  "uploading_drive",
  "cleaning_r2",
];
export const stageOf = (row) => {
  const p = row?.exportPipeline || {};
  const known = STAGES[p.stage];
  if (!known) return { label: p.label || "", detail: p.detail || "", tone: "default" };
  let detail = known.say
    ? known.say({ ...p, scheduledExportAt: p.scheduledExportAt || row?.scheduledExportAt })
    : "";
  if (WORKING.includes(p.stage) && p.startedAt) detail = `Bắt đầu ${fmtRelative(p.startedAt)}.`;
  return { label: known.label, tone: known.tone, detail };
};

/* ── Lỗi máy chủ trả bằng tiếng Anh ── */
const ERRORS = [
  [/before the first segment was created/i, "Hết giờ chờ mà máy quay chưa gửi đoạn video nào."],
  [/before the first segment upload started/i, "Hết giờ chờ mà chưa đoạn nào bắt đầu tải lên."],
  [/before any segment finished uploading/i, "Hết giờ chờ mà chưa đoạn nào tải xong."],
  [/export worker is offline/i, "Máy xuất video không chạy. Cần xuất lại."],
  [/\b401\b|unauthori[sz]ed/i, "Dịch vụ từ chối vì sai khoá truy cập."],
  [/ETIMEDOUT|timed? ?out/i, "Quá thời gian chờ, mạng hoặc dịch vụ bên ngoài không trả lời."],
  [/export job was lost/i, "Lượt xuất bị mất khỏi hàng chờ. Cần xuất lại."],
];
export const errorVi = (text) => {
  const raw = String(text || "").trim();
  return (ERRORS.find(([re]) => re.test(raw)) || [null, raw])[1];
};

/* ── Tên trận ── */
export const pairText = (row) => {
  const a = row?.teamALabel || row?.teamAName || "";
  const b = row?.teamBLabel || row?.teamBName || "";
  const unknown = (v) => !v || /chưa rõ/i.test(v);
  if (!unknown(a) || !unknown(b)) return `${a || "Đội A chưa rõ"} gặp ${b || "Đội B chưa rõ"}`;
  const label = String(row?.participantsLabel || "");
  if (!label || /unknown match|chưa rõ/i.test(label)) return "Chưa rõ hai đội";
  return label.replace(/\s+vs\.?\s+/i, " gặp ");
};
export const placeText = (row) =>
  [row?.tournamentName, row?.bracketName, row?.courtLabel].filter(Boolean).join(", ") ||
  row?.competitionLabel ||
  "";

export function MatchName({ row, code, onOpen }) {
  const name = pairText(row);
  const sub = [code ? `Trận ${code}` : "", placeText(row)].filter(Boolean).join(", ");
  return (
    <div>
      {onOpen ? (
        <button type="button" className="gh-name kit-item-name" onClick={onOpen}>
          {name}
        </button>
      ) : (
        <strong className="kit-item-name">{name}</strong>
      )}
      <div className="kit-sub gh-wrap">{sub || "Chưa rõ giải"}</div>
    </div>
  );
}

/* ── Đường dẫn mở ở thẻ mới ── */
export const openUrl = (url) => window.open(url, "_blank", "noopener,noreferrer");
export const rawUrl = (row) =>
  (row?.rawStreamAvailable ? row?.rawStreamUrl || row?.driveRawUrl : row?.driveRawUrl) || null;
export function OpenLink({ href, children, variant = "outlined", color = "inherit" }) {
  if (!href) return null;
  return (
    <Button
      size="small"
      variant={variant}
      color={color}
      href={href}
      target="_blank"
      rel="noopener noreferrer"
    >
      {children}
    </Button>
  );
}

/* ── Các đoạn video của một bản ghi ── */
const doneBytes = (s) => {
  const done = Number(s?.completedBytes || 0);
  if (done > 0) return done;
  return s?.uploadStatus === "uploaded" ? Number(s?.totalSizeBytes || s?.sizeBytes || 0) : 0;
};
export function SegmentList({ segments }) {
  return (
    <ul className="gh-segs">
      {segments.map((s) => {
        const st = SEGMENT_STATUS[s.uploadStatus] || T(s.uploadStatus || "Chưa rõ");
        const percent = s.uploadStatus === "uploaded" ? 100 : Number(s.percent || 0);
        const total = Number(s.totalSizeBytes || 0);
        const facts = [
          `Dài ${fmtDuration(s.durationSeconds || 0)}`,
          total > 0
            ? `đã tải ${fmtBytes(doneBytes(s))} trên ${fmtBytes(total)}`
            : `dung lượng ${fmtBytes(s.sizeBytes || 0)}`,
          Number(s.totalParts) > 0 ? `${s.completedPartCount || 0} trên ${s.totalParts} phần` : "",
        ].filter(Boolean);
        const times = [
          s.startedAt ? `Bắt đầu ${fmtDateTime(s.startedAt)}` : "",
          s.lastPartUploadedAt ? `phần gần nhất ${fmtDateTime(s.lastPartUploadedAt)}` : "",
          s.uploadedAt ? `tải xong ${fmtDateTime(s.uploadedAt)}` : "",
        ].filter(Boolean);
        return (
          <li key={s.index}>
            <div className="kit-row">
              <strong>
                Đoạn {s.index}
                {s.isFinal ? ", đoạn cuối" : ""}
              </strong>
              <Tag tone={st.tone}>{st.label}</Tag>
              {s.uploadStatus !== "uploaded" ? <span className="kit-sub">{percent}%</span> : null}
            </div>
            {s.uploadStatus !== "uploaded" ? (
              <Bar value={percent} tone={s.uploadStatus === "failed" ? "bad" : undefined} />
            ) : null}
            <div className="kit-sub">{facts.join(", ")}</div>
            {times.length ? <div className="kit-sub">{times.join(", ")}</div> : null}
            {s.objectKey ? <div className="kit-sub gs-code">{s.objectKey}</div> : null}
          </li>
        );
      })}
    </ul>
  );
}

/* ── Bình luận AI ── */
export const commentaryKey = (commentary) => {
  const status = String(commentary?.status || "idle").toLowerCase();
  return COMMENTARY_STATUS[status] ? status : "idle";
};
// Bước đang chạy: máy chủ có lúc trả chữ không dấu nên dịch theo mã bước
const STEPS = {
  resolve_source: "Chuẩn bị video gốc",
  tts: "Tạo giọng đọc",
  mix_video: "Ghép giọng đọc vào video",
};
const STEP_WORDS = [
  [/khung h/i, "Xem hình trong video"],
  [/transcript/i, "Nghe tiếng trong video"],
  [/k.ch b.n/i, "Viết lời bình luận"],
  [/gi.ng .*v.o video/i, "Ghép giọng đọc vào video"],
  [/render gi.ng/i, "Tạo giọng đọc"],
  [/upload/i, "Tải video lên Drive"],
];
export const stepText = (job) => {
  const key = job?.currentStepKey || job?.currentStep;
  if (STEPS[key]) return STEPS[key];
  const label = String(job?.currentStepLabel || "");
  const found = STEP_WORDS.find(([re]) => re.test(label));
  if (found) return found[1];
  return label || COMMENTARY_STATUS[commentaryKey(job)].label;
};

const clock = (seconds) => {
  const total = Math.max(0, Math.round(Number(seconds) || 0));
  const parts = [Math.floor((total % 3600) / 60), total % 60];
  if (total >= 3600) parts.unshift(Math.floor(total / 3600));
  return parts.map((n) => String(n).padStart(2, "0")).join(":");
};
const span = (x) => `${clock(x.startSec)} đến ${clock(x.endSec)}`;
const list = (v) => (Array.isArray(v) ? v : []);

// Lời bình luận AI đang soạn, theo từng cảnh
export function JobPreview({ job }) {
  const summary = job?.summary || {};
  const scenes = list(job?.analysisPreview?.sceneWindows);
  const heard = list(job?.analysisPreview?.transcriptSnippets);
  const script = list(job?.analysisPreview?.scriptPreview);
  if (!scenes.length && !heard.length && !script.length) return null;
  return (
    <Fold title="Xem trước lời bình luận">
      <div className="gs-gap">
        <p className="kit-sub">
          {summary.sceneCount ?? 0} cảnh, {summary.alignedSceneCount ?? 0} cảnh đã khớp lời,{" "}
          {summary.transcriptSnippetCount ?? 0} đoạn nghe được, {summary.segmentCount ?? 0} câu bình
          luận.
        </p>
        {scenes.length ? (
          <ul className="gh-segs">
            {scenes.slice(0, 4).map((scene) => (
              <li key={`${scene.sceneIndex}-${scene.startSec}`}>
                <strong>
                  Cảnh {scene.sceneIndex + 1}, {span(scene)}
                </strong>
                {scene.visualSummary ? <div>{scene.visualSummary}</div> : null}
                {scene.audioSnippet ? (
                  <div className="kit-sub">Nghe được: {scene.audioSnippet}</div>
                ) : null}
                {script
                  .filter((x) => Number(x?.sceneIndex) === Number(scene?.sceneIndex) && x?.text)
                  .slice(0, 2)
                  .map((x) => (
                    <div className="kit-sub" key={x.segmentIndex}>
                      Lời bình {span(x)}: {x.text}
                    </div>
                  ))}
              </li>
            ))}
          </ul>
        ) : null}
        {heard.length ? (
          <div>
            <h6 className="gs-h">Tiếng nghe được trong video</h6>
            {heard.slice(0, 3).map((x) => (
              <div className="kit-sub" key={`${x.startSec}-${x.endSec}`}>
                {span(x)}: {x.text}
              </div>
            ))}
          </div>
        ) : null}
        {script.length ? (
          <div>
            <h6 className="gs-h">Lời bình luận</h6>
            {script.slice(0, 4).map((x) => (
              <div className="kit-sub" key={`${x.segmentIndex}-${x.startSec}`}>
                {x.sceneIndex !== null && x.sceneIndex !== undefined
                  ? `Cảnh ${x.sceneIndex + 1}, `
                  : ""}
                {span(x)}: {x.text}
              </div>
            ))}
          </div>
        ) : null}
      </div>
    </Fold>
  );
}

/* ── Dịch vụ AI: phần viết lời và phần đọc ── */
const GATEWAY = {
  online: "đang chạy tốt",
  degraded: "không ổn định",
  auth_error: "sai khoá truy cập",
  misconfigured: "sai địa chỉ dịch vụ",
  not_configured: "chưa được cài đặt",
};
export const gatewayPart = (part) => GATEWAY[part?.status] || "chưa rõ tình trạng";
export const gatewayText = (gateway) =>
  gateway?.overallStatus === "online"
    ? "Dịch vụ viết lời và đọc đều đang chạy tốt."
    : `Dịch vụ viết lời ${gatewayPart(gateway?.script)}, dịch vụ đọc ${gatewayPart(gateway?.tts)}.`;
export const VOICES = {
  vi_male_pro: "Nam, tiếng Việt",
  vi_female_pro: "Nữ, tiếng Việt",
  en_male_pro: "Nam, tiếng Anh",
  en_female_pro: "Nữ, tiếng Anh",
};
export const TONES = {
  professional: "Chuyên nghiệp",
  energetic: "Sôi động",
  dramatic: "Kịch tính",
};
export const LANGUAGES = { vi: "Tiếng Việt", en: "Tiếng Anh" };

export function JobRow({ job, detailed = false }) {
  const url = job.artifacts?.dubbedPlaybackUrl;
  let key = commentaryKey(job);
  if (key === "idle" && url) key = "completed";
  const st = COMMENTARY_STATUS[key];
  const percent = Number(job.progressPercent) || 0;
  const working = ["queued", "running"].includes(key);
  return (
    <div className="gh-prog">
      <div className="kit-row">
        <strong>{pairText(job)}</strong>
        <Tag tone={st.tone}>{key === "completed" ? "Đã xong" : st.label}</Tag>
        <OpenLink href={url}>Xem bản có bình luận</OpenLink>
      </div>
      <div className="kit-sub">
        {[job.matchCode ? `Trận ${job.matchCode}` : "", job.tournamentName]
          .filter(Boolean)
          .join(", ")}
      </div>
      {working ? <Bar value={percent} /> : null}
      <div className="kit-sub">
        {working ? `${stepText(job)}, xong ${percent}%. ` : ""}
        {!working && key === "failed" ? `Dừng ở bước: ${stepText(job).toLowerCase()}. ` : ""}
        {job.startedAt && detailed
          ? `Bắt đầu ${fmtDateTime(job.startedAt)}, cập nhật ${fmtRelative(job.updatedAt)}.`
          : `Tạo lúc ${fmtDateTime(job.createdAt)}.`}
      </div>
      {job.lastError ? <div className="gs-bad">{errorVi(job.lastError)}</div> : null}
      <JobPreview job={job} />
    </div>
  );
}

/* ── Trạng thái một bản ghi: nhãn, câu giải thích, bình luận AI ── */
export const canPlay = (row) =>
  Boolean(row?.playbackUrl) && (row?.status === "ready" || row?.temporaryPlaybackReady);
export const playText = (row) => (row?.status === "ready" ? "Xem video" : "Xem bản tạm");
export const isStuck = (row) =>
  ["stale_no_job", "worker_offline"].includes(row?.exportPipeline?.stage);

export const showsStage = (row) =>
  isStuck(row) || row?.exportPipeline?.stage === "awaiting_queue_sync";

export function StageTag({ row }) {
  if (showsStage(row)) {
    const stage = stageOf(row);
    return <Tag tone={stage.tone}>{stage.label}</Tag>;
  }
  return <StatusTag map={REC_STATUS} value={row?.status} />;
}

// Một câu nói bản ghi đang ở đâu, vướng gì
export function StageText({ row }) {
  const stage = stageOf(row);
  let main = stage.label;
  let { detail } = stage;
  let bad = stage.tone === "bad";
  if (row.error) {
    main = errorVi(row.error);
    detail = "";
    bad = true;
  } else if (row.status === "ready") {
    const missing = !row.driveRawUrl && !row.drivePreviewUrl;
    main = missing ? "Thiếu đường dẫn Drive" : "Đã có trên Drive";
    detail = missing ? "Video đã xong nhưng chưa thấy tệp trên Drive." : "";
    bad = missing;
  } else if (row.status === "failed" && !main) {
    main = "Không rõ nguyên nhân lỗi.";
  }
  if (!row.error && detail && showsStage(row)) {
    // Nhãn đã nói tên bước, chỉ cần nói thêm phần giải thích
    main = detail;
    detail = "";
  }
  if (!detail && row.scheduledExportAt && row.status === "pending_export_window") {
    detail = `Hẹn lúc ${fmtDateTime(row.scheduledExportAt)}.`;
  }
  return (
    <div className="gh-prog">
      <div>
        <StageTag row={row} />
      </div>
      <div className={bad ? "gs-bad" : undefined}>{main || "Chờ xuất video"}</div>
      {detail ? <div className="kit-sub">{detail}</div> : null}
      {row.exportPipeline?.forceReason === "stale_reconciliation" ? (
        <div className="kit-sub">Hệ thống đã tự xếp lại vào hàng chờ.</div>
      ) : null}
    </div>
  );
}

export function commentaryNote(row, enabled, auto) {
  const commentary = row.aiCommentary || {};
  if (!enabled) return "Đang tắt cho toàn hệ thống.";
  if (row.status !== "ready") return "Chạy được khi video đã lên Drive.";
  if (commentary.error) return errorVi(commentary.error);
  if (commentary.renderedAt) return `Xong ${fmtRelative(commentary.renderedAt)}.`;
  return auto ? "Sẽ tự chạy." : "Tự chạy đang tắt, cần bấm tay.";
}
