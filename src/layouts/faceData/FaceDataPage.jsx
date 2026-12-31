// layouts/faceData/FaceDataPage.jsx
// Dữ liệu "Tra cứu ảnh VĐV": lấy dữ liệu mới từng nguồn (SportConnect, PickleballVN, PVNA, PickleTour),
// quét khuôn mặt trong ảnh, quét lại toàn bộ khi cần.
/* eslint-disable react/prop-types */
import { useEffect, useState } from "react";
import Icon from "@mui/material/Icon";
import { toast } from "react-toastify";
import {
  Alert,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  LinearProgress,
} from "dreamspos/ui";
import {
  Empty,
  Facts,
  Fold,
  MoreMenu,
  PageTop,
  Section,
  Tag,
  confirmDialog,
  fmtDateTime,
  fmtNumber,
  fmtRelative,
} from "dreamspos/kit";
import DashboardLayout from "examples/LayoutContainers/DashboardLayout";
import DashboardNavbar from "examples/Navbars/DashboardNavbar";
import Footer from "examples/Footer";
import { LoadError, RowsLoading, errorText } from "layouts/user/ndShared";
import {
  useCreateFaceWorkerKeyMutation,
  useGetFaceSourcesQuery,
  useRunFaceSourceMutation,
} from "slices/faceDataApiSlice";

const STATUS = {
  idle: { label: "Chưa chạy", tone: "default" },
  pulling: { label: "Đang lấy dữ liệu", tone: "info" },
  indexing: { label: "Đang quét ảnh", tone: "info" },
  done: { label: "Đã xong", tone: "good" },
  failed: { label: "Lỗi", tone: "bad" },
  stopped: { label: "Đã dừng", tone: "warn" },
};

function SourceCard({ s, onRun, running }) {
  const busy = s.status === "pulling" || s.status === "indexing";
  const pct = s.total ? Math.round((s.done / s.total) * 100) : 0;
  const st = STATUS[s.status] || STATUS.idle;
  const changed =
    s.added != null
      ? `${fmtNumber(s.added)} người mới, ${fmtNumber(s.updated)} người đổi thông tin, ${fmtNumber(s.removed)} người bị bỏ`
      : null;
  return (
    <Section
      title={
        <span className="nd-tags">
          {s.label}
          <Tag tone={st.tone}>{st.label}</Tag>
          {busy && s.mode === "reindex" ? <Tag>Quét lại toàn bộ</Tag> : null}
          {busy && s.runner === "windows" ? <Tag>Chạy trên máy Windows</Tag> : null}
        </span>
      }
      actions={
        <>
          {busy ? (
            <Button
              size="small"
              variant="outlined"
              color="error"
              disabled={!!running}
              onClick={() => onRun(s, "stop")}
            >
              {running === `${s.source}:stop` ? "Đang dừng…" : "Dừng"}
            </Button>
          ) : (
            <Button
              size="small"
              variant="outlined"
              color="inherit"
              startIcon={<Icon>cloud_download</Icon>}
              disabled={!!running}
              onClick={() => onRun(s, "sync")}
            >
              {running === `${s.source}:sync` ? "Đang bắt đầu…" : "Lấy dữ liệu mới"}
            </Button>
          )}
          <MoreMenu
            items={[
              {
                label: "Quét lại toàn bộ ảnh",
                icon: "replay",
                disabled: busy || !!running,
                hint: "Khoảng một ảnh mỗi giây",
                onClick: () => onRun(s, "reindex"),
              },
            ]}
          />
        </>
      }
    >
      <div className="kit-stack">
        {busy ? (
          <div>
            <p className="kit-sub" style={{ margin: "0 0 6px" }}>
              {s.status === "pulling"
                ? "Đang tải và cập nhật dữ liệu."
                : `Đã quét ${fmtNumber(s.done)} trên ${fmtNumber(s.total)} ảnh (${pct}%). Trong lúc quét vẫn tra cứu được.`}
            </p>
            {s.status === "pulling" ? (
              <LinearProgress />
            ) : (
              <LinearProgress variant="determinate" value={pct} />
            )}
          </div>
        ) : null}
        {s.error ? <Alert severity="error">{s.error}</Alert> : null}
        <Facts
          rows={[
            ["Vận động viên", fmtNumber(s.rows)],
            [
              s.source === "pt" ? "Ảnh (đại diện và căn cước)" : "Có ảnh đại diện",
              fmtNumber(s.withAvatar),
            ],
            ["Đã nhận được khuôn mặt", fmtNumber(s.faces)],
            [
              "Lấy dữ liệu lần cuối",
              s.pulledAt ? `${fmtRelative(s.pulledAt)}${changed ? `: ${changed}` : ""}` : "Chưa lần nào",
            ],
          ]}
        />
        <Fold>
          <Facts
            rows={[
              ["Địa chỉ nguồn", s.url || "—"],
              ["Lấy dữ liệu lúc", fmtDateTime(s.pulledAt)],
              ["Bắt đầu quét ảnh", fmtDateTime(s.startedAt)],
              ["Quét ảnh xong", fmtDateTime(s.finishedAt)],
            ]}
          />
        </Fold>
      </div>
    </Section>
  );
}

export default function FaceDataPage() {
  const [poll, setPoll] = useState(0);
  const { data, isLoading, error, refetch } = useGetFaceSourcesQuery(undefined, {
    pollingInterval: poll,
  });
  const [run] = useRunFaceSourceMutation();
  const [running, setRunning] = useState("");
  const sources = data?.sources || [];
  const anyBusy = sources.some((s) => s.status === "pulling" || s.status === "indexing");
  useEffect(() => setPoll(anyBusy ? 4000 : 0), [anyBusy]);

  const [createKey, { isLoading: creatingKey }] = useCreateFaceWorkerKeyMutation();
  const [newKey, setNewKey] = useState("");

  const onRun = async (s, mode) => {
    if (mode === "reindex") {
      const hours = Math.max(1, Math.round((s.withAvatar || 0) / 3600));
      const ok = await confirmDialog({
        title: `Quét lại toàn bộ ảnh ${s.label}?`,
        text: `Lấy dữ liệu mới rồi quét lại ${fmtNumber(s.withAvatar)} ảnh, mất khoảng ${fmtNumber(hours)} giờ và chạy nền. Trong lúc quét vẫn tra cứu được bằng kết quả cũ.`,
        confirm: "Quét lại toàn bộ",
      });
      if (!ok) return;
    }
    setRunning(`${s.source}:${mode}`);
    try {
      await run({ source: s.source, mode }).unwrap();
      toast.success(
        {
          stop: `Đã dừng ${s.label}`,
          reindex: `Đã bắt đầu quét lại ${s.label}`,
          sync: `Đang lấy dữ liệu ${s.label}`,
        }[mode]
      );
      setPoll(4000);
    } catch (e) {
      toast.error(errorText(e, "Chưa chạy được"));
    } finally {
      setRunning("");
    }
  };

  const makeKey = async () => {
    if (data?.workerKey) {
      const ok = await confirmDialog({
        title: "Tạo mã kết nối mới?",
        text: "Mã cũ hết hiệu lực ngay. Máy Windows đang dùng mã cũ phải dán mã mới thì mới quét tiếp được.",
        confirm: "Tạo mã mới",
        danger: true,
      });
      if (!ok) return;
    }
    try {
      const r = await createKey().unwrap();
      setNewKey(r.key);
    } catch (e) {
      toast.error(errorText(e, "Chưa tạo được mã"));
    }
  };

  const copyKey = async () => {
    try {
      await navigator.clipboard.writeText(newKey);
      toast.success("Đã chép mã");
    } catch {
      toast.error("Trình duyệt không cho chép, hãy bôi đen mã rồi chép tay");
    }
  };

  return (
    <DashboardLayout>
      <DashboardNavbar />
      <PageTop desc="Nguồn ảnh cho tính năng Tra cứu ảnh vận động viên trên web và ứng dụng. Lấy dữ liệu mới chỉ quét ảnh của người mới hoặc vừa đổi ảnh." />
      <div className="kit-stack">
        {isLoading ? (
          <Section flush>
            <RowsLoading rows={4} />
          </Section>
        ) : error ? (
          <Section flush>
            <LoadError what="trạng thái các nguồn" error={error} onRetry={refetch} />
          </Section>
        ) : (
          <>
            {sources.map((s) => (
              <SourceCard key={s.source} s={s} onRun={onRun} running={running} />
            ))}
            {!sources.length ? (
              <Section flush>
                <Empty icon="face" title="Chưa có nguồn ảnh nào" />
              </Section>
            ) : null}
            <Section
              title="Quét bằng máy Windows"
              desc="Để máy khác tải ảnh và nhận khuôn mặt rồi gửi kết quả về, máy chủ đỡ phải làm. Chạy lại thì làm tiếp từ chỗ dừng."
              actions={
                <Button
                  size="small"
                  variant="outlined"
                  color="inherit"
                  startIcon={<Icon>key</Icon>}
                  disabled={creatingKey}
                  onClick={makeKey}
                >
                  {creatingKey ? "Đang tạo…" : data?.workerKey ? "Tạo mã mới" : "Tạo mã kết nối"}
                </Button>
              }
            >
              <p className="kit-sub">
                {data?.workerKey
                  ? `Đã có mã kết nối, tạo lúc ${fmtDateTime(data.workerKey.createdAt)}.`
                  : "Chưa có mã kết nối."}
              </p>
              <Fold title="Cách chạy trên máy Windows">
                <Facts
                  rows={[
                    ["Thư mục bộ quét", "face-service/windows-worker"],
                    ["Chỉ quét ảnh mới hoặc đổi", "quet-anh-moi.bat"],
                    ["Quét lại toàn bộ", "reindex-toan-bo.bat"],
                  ]}
                />
              </Fold>
            </Section>
          </>
        )}
      </div>
      <Footer />
      <Dialog open={!!newKey} onClose={() => setNewKey("")} maxWidth="sm" fullWidth>
        <DialogTitle>Mã kết nối bộ quét</DialogTitle>
        <DialogContent>
          <Alert severity="warning">Mã chỉ hiện một lần. Hãy chép trước khi đóng.</Alert>
          <p className="kit-sub" style={{ margin: "12px 0 6px" }}>
            Dán vào bộ quét khi được hỏi, hoặc sửa mục &quot;key&quot; trong tệp config.json.
          </p>
          <pre className="nd-pre">{newKey}</pre>
        </DialogContent>
        <DialogActions>
          <Button variant="outlined" color="inherit" onClick={() => setNewKey("")}>
            Đóng
          </Button>
          <Button variant="contained" onClick={copyKey}>
            Chép mã
          </Button>
        </DialogActions>
      </Dialog>
    </DashboardLayout>
  );
}
