/* global process */
// Sân VAR: chuẩn bị sân trên máy phân tích trước ngày giải rồi soi thử.
// Chuẩn bị xong, tên sân trên máy phân tích được dùng cho mọi lần Soi VAR nhanh của camera đó (Pickletour Studio).
import React from "react";
import PropTypes from "prop-types";
import Icon from "@mui/material/Icon";
import { useSelector } from "react-redux";
import { toast } from "react-toastify";
import { Alert, Button, LinearProgress, TextField } from "dreamspos/ui";
import {
  Empty,
  Facts,
  Fold,
  MoreMenu,
  PageTop,
  Section,
  Tag,
  confirmDialog,
  fmtBytes,
  fmtDateTime,
} from "dreamspos/kit";
import DashboardLayout from "examples/LayoutContainers/DashboardLayout";
import DashboardNavbar from "examples/Navbars/DashboardNavbar";
import Footer from "examples/Footer";
import {
  useCancelVarCourtMutation,
  useDeleteVarCourtMutation,
  useGetVarChallengeQuery,
  useGetVarCourtsQuery,
  useTestVarCourtMutation,
} from "slices/varCourtAdminApiSlice";
import { LoadError, LoadingRows, OutLink, errText } from "../liveShared";

const ACTIVE = ["uploading", "queued", "running"];
const pct = (v) => (v === null || v === undefined ? "chưa rõ" : `${Math.round(v * 100)}%`);
const DETECTOR = {
  active: "Dùng bộ riêng của sân cho mọi lần soi",
  challenge: "Dùng bộ riêng của sân khi soi VAR",
  rejected: "Dùng bộ chung, vì bộ riêng không tốt hơn",
  too_little: "Dùng bộ chung, vì video không đủ hình thấy bóng",
  failed: "Dùng bộ chung, vì luyện bộ riêng bị lỗi",
};
const CALL = {
  in: { label: "Trong sân", tone: "good" },
  out: { label: "Ngoài sân", tone: "bad" },
  net: { label: "Không qua lưới", tone: "bad" },
  unsure: { label: "Sát vạch, máy không phân xử được", tone: "warn" },
};
const LINE = { left: "biên trái", right: "biên phải", far: "vạch cuối sân phía xa", near: "vạch cuối sân phía gần" };
const cm = (m) => {
  if (m === null || m === undefined) return "?";
  const v = Math.abs(m) * 100;
  return v >= 100 ? `${(v / 100).toFixed(2).replace(".", ",")} m` : `${Math.round(v)} cm`;
};
function describe(r) {
  const line = LINE[r.nearestLine] || "vạch";
  const unc = r.uncertaintyM !== null && r.uncertaintyM !== undefined ? `, sai số ±${cm(r.uncertaintyM)}` : "";
  if (r.call === "net") return "Bóng chạm sân ở phần sân của chính bên vừa đánh nên không qua lưới.";
  if (r.call === "unsure") return `Bóng cách ${line} khoảng ${cm(r.marginM)}${unc}. Trọng tài quyết định.`;
  if (r.call === "out") return `Ngoài ${cm(r.marginM)} (${line})${unc}.`;
  return `Trong ${cm(r.marginM)} (cách ${line})${unc}.`;
}

// Địa chỉ tải video lớn: nginx chỉ mở giới hạn 6 GB ở đúng đường /api/var/prepare-uploads.
const uploadUrl = () => String(process.env.REACT_APP_API_URL || "").replace(/\/api\/api\/?$/, "/api").replace(/\/+$/, "") + "/var/prepare-uploads";

function uploadPrepare({ token, courtId, label, file, onProgress }) {
  return new Promise((resolve, reject) => {
    const form = new FormData();
    if (courtId) form.append("courtId", courtId);
    else form.append("label", label);
    form.append("file", file, file.name);
    const xhr = new XMLHttpRequest();
    xhr.open("POST", uploadUrl());
    if (token) xhr.setRequestHeader("Authorization", `Bearer ${token}`);
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded, e.total);
    xhr.onload = () => {
      let data = {};
      try {
        data = JSON.parse(xhr.responseText || "{}");
      } catch {
        data = {};
      }
      if (xhr.status >= 200 && xhr.status < 300) resolve(data);
      else reject(new Error(`${data.message || `Không tải được video (mã lỗi ${xhr.status})`}${data.hint ? ` ${data.hint}` : ""}`));
    };
    xhr.onerror = () => reject(new Error("Mất kết nối khi tải video"));
    xhr.send(form);
  });
}

function TestResult({ id }) {
  const [done, setDone] = React.useState(false);
  const { data, error } = useGetVarChallengeQuery(id, { pollingInterval: done ? 0 : 1500 });
  React.useEffect(() => {
    if (data && (data.status === "done" || data.status === "failed")) setDone(true);
    else if (!data && error?.status === 404) setDone(true); // lần soi cũ đã bị dọn, thôi hỏi
  }, [data, error]);
  if (!data) return null;
  if (data.status === "failed")
    return (
      <Alert severity="error">
        Soi thử không thành công. {data.error?.message} {data.error?.hint}
      </Alert>
    );
  if (data.status !== "done" || !data.result)
    return (
      <Alert severity="info">
        Đang soi thử 25 giây ở giữa video chuẩn bị, kết quả sẽ hiện ở đây.
      </Alert>
    );
  const r = data.result;
  const call = CALL[r.call] || { label: r.call, tone: "warn" };
  return (
    <Fold title={`Kết quả soi thử: ${call.label}`} open>
      <div className="lv-call" data-tone={call.tone}>
        {call.label}
      </div>
      <p className="kit-sub" style={{ margin: "2px 0 10px" }}>
        {describe(r)}
        {data.label ? ` (${data.label})` : ""}
      </p>
      <div className="lv-shots">
        {(data.zoomUrls || []).map((u) => (
          <a key={u} href={u} target="_blank" rel="noreferrer">
            <img src={u} alt="Ảnh phóng to chỗ bóng chạm sân" />
          </a>
        ))}
      </div>
      <OutLink href={data.replayUrl}>Xem đoạn mô phỏng</OutLink>
    </Fold>
  );
}
TestResult.propTypes = { id: PropTypes.string.isRequired };

function CourtCard({ c, onUpload, uploading }) {
  const [cancel, { isLoading: cancelling }] = useCancelVarCourtMutation();
  const [remove] = useDeleteVarCourtMutation();
  const [test, { isLoading: testing }] = useTestVarCourtMutation();
  const [testId, setTestId] = React.useState(c.lastTestId || null);
  const fileRef = React.useRef(null);
  const p = c.prepare || {};
  const active = ACTIVE.includes(p.status);
  let tag = { label: "Chưa có video", tone: "warn" };
  if (active) tag = { label: "Đang chuẩn bị", tone: "info" };
  else if (c.ready) tag = { label: "Sẵn sàng", tone: "good" };
  else if (p.status === "failed") tag = { label: "Chuẩn bị lỗi", tone: "bad" };
  const run = async (fn, ok) => {
    try {
      const r = await fn();
      if (ok) toast.success(ok);
      return r;
    } catch (e) {
      toast.error(errText(e, "Không thực hiện được"));
      return null;
    }
  };
  const doTest = async () => {
    const r = await run(() => test({ id: c.id }).unwrap());
    if (r?.challenge?.id) setTestId(r.challenge.id);
  };
  const doCancel = async () => {
    const ok = await confirmDialog({
      title: "Dừng chuẩn bị sân này?",
      text: "Máy phân tích bỏ dở việc đang làm. Muốn dùng sân phải gửi lại video.",
      confirm: "Dừng chuẩn bị",
      danger: true,
    });
    if (ok) await run(() => cancel(c.id).unwrap(), "Đã dừng chuẩn bị");
  };
  const doRemove = async () => {
    const ok = await confirmDialog({
      title: `Xoá sân "${c.label}"?`,
      text: "Sân không còn dùng được cho Soi VAR nhanh. Muốn dùng lại phải gửi video và chuẩn bị từ đầu.",
      confirm: "Xoá sân",
      danger: true,
    });
    if (ok) await run(() => remove(c.id).unwrap(), "Đã xoá sân");
  };
  const pick = () => fileRef.current?.click();
  const sendLabel = c.ready || p.status === "failed" ? "Gửi video khác" : "Gửi video";
  return (
    <li className="kit-item lv-job">
      <div>
        <div className="lv-name">{c.label}</div>
        <div className="kit-sub">
          {c.owner?.name ? `Của ${c.owner.name}, cập nhật` : "Cập nhật"} {fmtDateTime(c.updatedAt)}
        </div>
        {c.ready ? (
          <div className="kit-sub">
            Thấy bóng {pct(c.ballSeenAfter)} (trước khi học {pct(c.ballSeenBefore)}), khớp vạch sân{" "}
            {pct(c.courtLineShare)}
          </div>
        ) : null}
        {!active && !c.ready && p.status !== "failed" ? (
          <div className="kit-sub">Gửi video của đúng camera sân này để máy học sân.</div>
        ) : null}
        {c.detectorWarning ? <div className="lv-warn">{c.detectorWarning}</div> : null}
      </div>
      <div className="lv-do">
          <Tag tone={tag.tone}>{tag.label}</Tag>
          {c.canTest ? (
            <Button size="small" variant="outlined" color="inherit" disabled={testing} onClick={doTest}>
              {testing ? "Đang gửi…" : "Soi thử"}
            </Button>
          ) : null}
          {!active && !c.ready ? (
            <Button size="small" variant="outlined" color="inherit" disabled={uploading} onClick={pick}>
              {sendLabel}
            </Button>
          ) : null}
          <MoreMenu
            label={`Thao tác khác với ${c.label}`}
            items={[
              !active && c.ready
                ? {
                    label: sendLabel,
                    hint: "Chuẩn bị lại khi đổi camera, vị trí hoặc độ phóng",
                    icon: "upload",
                    disabled: uploading,
                    onClick: pick,
                  }
                : null,
              active && p.status !== "uploading"
                ? { label: "Dừng chuẩn bị", icon: "stop", disabled: cancelling, onClick: doCancel }
                : null,
              { label: "Xoá sân", icon: "delete", danger: true, onClick: doRemove },
            ]}
          />
        <input
        ref={fileRef}
        type="file"
        accept="video/*,.mkv,.ts"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) onUpload(c.id, null, f);
        }}
      />
      </div>
      {active ? (
        <div>
          <div>
            {p.stageText || "Đang chờ máy phân tích"}
            {p.progress !== null && p.progress !== undefined ? `, xong ${pct(p.progress)}` : ""}
            {p.queue?.position > 0 ? `, còn ${p.queue.position} việc đứng trước` : ""}
          </div>
          <LinearProgress
            variant="determinate"
            value={Math.round((p.progress || 0) * 100)}
            sx={{ my: 0.75 }}
          />
          <span className="kit-sub">
            Video 30 phút mất 1 đến 3 giờ. Có thể rời trang và quay lại sau.
          </span>
        </div>
      ) : null}
      {p.status === "failed" && p.error ? (
        <Alert severity="error">
          {p.error.message} {p.error.hint}
          {p.error.detail ? ` Máy phân tích báo: ${p.error.detail}` : ""}
        </Alert>
      ) : null}
      {testId ? <TestResult key={testId} id={testId} /> : null}
      {c.ready || p.video ? (
        <Fold>
          <Facts
            rows={[
              c.ready ? ["Tên sân trên máy phân tích", c.analysisCourt] : null,
              c.ready && c.size ? ["Kích thước hình", `${c.size.width}×${c.size.height}`] : null,
              c.ready && c.detector
                ? ["Cách tìm bóng", DETECTOR[c.detector.status] || c.detector.status]
                : null,
              c.ready && c.detector?.message ? ["Máy phân tích ghi", c.detector.message] : null,
              p.video ? [`Video gửi lần ${p.attempt || 1}`, p.video.name] : null,
              p.video
                ? [
                    "Thông tin video",
                    `${Math.round((p.video.durationSec || 0) / 60)} phút, ${p.video.width}×${
                      p.video.height
                    }, ${fmtBytes(p.video.sizeBytes)}${
                      p.video.available ? "" : ", đã dọn khỏi máy chủ"
                    }`,
                  ]
                : null,
            ]}
          />
        </Fold>
      ) : null}
    </li>
  );
}
CourtCard.propTypes = {
  c: PropTypes.object.isRequired,
  onUpload: PropTypes.func.isRequired,
  uploading: PropTypes.bool,
};

export default function VarCourtsPage() {
  const { userInfo } = useSelector((state) => state.auth || {});
  const { data, isLoading, error, refetch } = useGetVarCourtsQuery(undefined, { pollingInterval: 15000 });
  const [label, setLabel] = React.useState("");
  const [upload, setUpload] = React.useState(null); // { sent, total, name }
  const newFileRef = React.useRef(null);
  const items = data?.items || [];

  const onUpload = async (courtId, newLabel, file) => {
    setUpload({ sent: 0, total: file.size, name: file.name });
    try {
      await uploadPrepare({
        token: userInfo?.token,
        courtId,
        label: newLabel,
        file,
        onProgress: (sent, total) => setUpload({ sent, total, name: file.name }),
      });
      toast.success("Đã gửi video, máy phân tích bắt đầu chuẩn bị sân");
      setLabel("");
    } catch (e) {
      toast.error(errText(e));
    } finally {
      setUpload(null);
      refetch();
    }
  };

  const sent = upload?.total ? Math.round((upload.sent / upload.total) * 100) : 0;

  let list;
  if (error && !data) list = <LoadError error={error} what="danh sách sân" onRetry={refetch} />;
  else if (isLoading)
    list = (
      <Section flush className="tl-card">
        <LoadingRows rows={3} />
      </Section>
    );
  else if (!items.length)
    list = (
      <Section flush className="tl-card">
        <Empty
          icon="sports_tennis"
          title="Chưa có sân VAR nào"
          text="Đặt tên sân ở trên rồi gửi video của camera sân đó."
        />
      </Section>
    );
  else
    list = (
      <Section flush title={`Sân đã gửi (${items.length})`}>
        <ul className="kit-list">
          {items.map((c) => (
            <CourtCard key={c.id} c={c} onUpload={onUpload} uploading={!!upload} />
          ))}
        </ul>
      </Section>
    );

  return (
    <DashboardLayout>
      <DashboardNavbar />
      <PageTop desc="Cho máy học từng camera sân trước ngày giải, để Soi VAR nhanh trong Pickletour Studio nhận đúng vạch và bóng." />
      <div className="kit-stack">
        <Section
          title="Chuẩn bị sân mới"
          desc="Gửi trước ngày giải ít nhất nửa ngày. Video 30 phút mất 1 đến 3 giờ để máy học."
        >
          <div className="lv-form">
            <TextField
              fullWidth
              label="Tên sân"
              placeholder="Ví dụ: Thành Nam, sân 3, camera góc cao"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
            />
            <input
              ref={newFileRef}
              type="file"
              accept="video/*,.mkv,.ts"
              hidden
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = "";
                if (f) onUpload(null, label.trim() || f.name, f);
              }}
            />
            <div className="kit-row">
              <Button
                variant="contained"
                startIcon={<Icon>upload</Icon>}
                disabled={!!upload || !label.trim()}
                onClick={() => newFileRef.current?.click()}
              >
                Chọn video và gửi
              </Button>
              {!label.trim() && !upload ? <span className="kit-sub">Nhập tên sân trước.</span> : null}
            </div>
            {upload ? (
              <div>
                <div className="lv-wrapany">
                  Đang gửi {upload.name}: {sent}% ({fmtBytes(upload.sent)} trong {fmtBytes(upload.total)}).
                  Giữ trang này mở tới khi gửi xong.
                </div>
                <LinearProgress variant="determinate" value={sent} sx={{ mt: 0.75 }} />
              </div>
            ) : null}
          </div>
          <div className="lv-fold">
            <Fold title="Video thế nào thì dùng được" open={!isLoading && !items.length}>
              <ul className="lv-notes">
                <li>
                  Quay từ <strong>đúng camera, vị trí, độ phóng và độ phân giải sẽ dùng ngày giải</strong>. Đổi
                  một trong các thứ này thì phải chuẩn bị lại.
                </li>
                <li>
                  <strong>Hình sạch</strong>, không có bảng điểm hay logo phủ lên.
                </li>
                <li>
                  <strong>Có người đánh thật gần như liên tục, 10 đến 30 phút</strong> (ít nhất 2,5 phút), cùng
                  loại bóng và ánh sáng với ngày giải.
                </li>
                <li>
                  Người dùng cũng tự chuẩn bị được trong Studio: mở Replay, chọn Soi VAR nhanh, rồi Chuẩn bị sân.
                </li>
              </ul>
            </Fold>
          </div>
        </Section>
        {list}
      </div>
      <Footer />
    </DashboardLayout>
  );
}
