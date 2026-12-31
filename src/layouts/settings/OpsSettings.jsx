// Giám sát và cảnh báo sự cố qua Telegram
/* eslint-disable react/prop-types */
import { toast } from "react-toastify";

import { Alert, Button, Skeleton, TextField } from "dreamspos/ui";
import { Empty, Section, StatusTag, SwitchRow, Tag, fmtDateTime } from "dreamspos/kit";
import {
  useGetOpsStatusQuery,
  useRunOpsCheckMutation,
  useSendOpsDigestMutation,
  useTestOpsChannelMutation,
} from "slices/settingsApiSlice";
import { SecretField } from "./SecretField";

const OPS_STATUS = {
  ok: { label: "Ổn", tone: "good" },
  warn: { label: "Cần chú ý", tone: "warn" },
  error: { label: "Đang lỗi", tone: "bad" },
  critical: { label: "Nghiêm trọng", tone: "bad" },
  skip: { label: "Không kiểm", tone: "default" },
};
const ORDER = ["critical", "error", "warn", "ok", "skip"];

export const hydrateOps = (data) => {
  const src = data.opsMonitor || {};
  return {
    enabled: src.enabled === true,
    digestEnabled: src.digestEnabled !== false,
    chatId: src.chatId || "",
    threadId: src.threadId || "",
    appLabel: src.appLabel || "",
    botToken: "",
  };
};
export const opsPayload = (f) => {
  const opsMonitor = {
    enabled: f.enabled,
    digestEnabled: f.digestEnabled,
    chatId: f.chatId.trim(),
    threadId: f.threadId.trim(),
    appLabel: f.appLabel.trim(),
  };
  if (f.botToken.trim()) opsMonitor.botToken = f.botToken.trim();
  return { opsMonitor };
};
export const opsSaved = (f) => ({ ...f, botToken: "" });

export function OpsSettings({ draft, saved }) {
  const { form, set } = draft;
  const { data: status, isFetching, isError, refetch } = useGetOpsStatusQuery({});
  const [testChannel, { isLoading: testing }] = useTestOpsChannelMutation();
  const [runCheck, { isLoading: running }] = useRunOpsCheckMutation();
  const [sendDigest, { isLoading: sending }] = useSendOpsDigestMutation();

  const onTest = async () => {
    try {
      const res = await testChannel().unwrap();
      if (res?.delivered) toast.success("Đã gửi tin thử, mở nhóm Telegram để xem");
      else toast.warning(res?.message || "Chưa gửi được. Kiểm tra mã bot và mã nhóm.");
    } catch (err) {
      toast.error(err?.data?.message || "Chưa gửi được tin thử");
    }
  };
  const onRunCheck = async () => {
    try {
      const res = await runCheck({ notify: true }).unwrap();
      toast.success(`Đã kiểm tra xong, gửi ${res?.notified?.length || 0} cảnh báo`);
      refetch();
    } catch (err) {
      toast.error(err?.data?.message || "Chưa kiểm tra được");
    }
  };
  const onSendDigest = async () => {
    try {
      await sendDigest().unwrap();
      toast.success("Đã gửi báo cáo tổng hợp");
    } catch (err) {
      toast.error(err?.data?.message || "Chưa gửi được báo cáo");
    }
  };

  const snapshot = status?.snapshot;
  const results = [...(Array.isArray(snapshot?.results) ? snapshot.results : [])].sort(
    (a, b) => ORDER.indexOf(a.status) - ORDER.indexOf(b.status)
  );
  const counts = snapshot?.counts || {};
  const summary = [
    `${(counts.error || 0) + (counts.critical || 0)} đang lỗi`,
    `${counts.warn || 0} cần chú ý`,
    `${counts.ok || 0} ổn`,
    `${counts.skip || 0} không kiểm`,
  ].join(", ");

  let list = (
    <Empty
      icon="fact_check"
      title="Chưa có lần kiểm tra nào"
      text="Bấm Kiểm tra ngay để xem các kết nối và chứng chỉ còn chạy không."
    />
  );
  if (results.length) {
    list = (
      <ul className="kit-list st-checks">
        {results.map((r) => (
          <li className="kit-item" key={r.key}>
            <StatusTag map={OPS_STATUS} value={r.status} />
            <div>
              <strong>{r.label || r.key}</strong>
              <div>{r.message}</div>
              {r.hint ? <div className="kit-sub">Cách xử lý: {r.hint}</div> : null}
            </div>
          </li>
        ))}
      </ul>
    );
  } else if (isFetching) {
    list = (
      <div className="kit-card-body" aria-busy="true">
        <Skeleton height={28} />
        <Skeleton height={28} width="70%" />
      </div>
    );
  } else if (isError) {
    list = (
      <div className="kit-card-body">
        <Alert
          severity="error"
          action={
            <Button size="small" onClick={refetch}>
              Tải lại
            </Button>
          }
        >
          Chưa tải được kết quả kiểm tra.
        </Alert>
      </div>
    );
  }

  return (
    <>
      <Section
        flush
        title="Tình trạng hiện tại"
        desc={
          results.length
            ? `${summary}. Kiểm tra lúc ${fmtDateTime(snapshot?.checkedAt)}.`
            : undefined
        }
        actions={
          <Button
            size="small"
            variant="outlined"
            color="inherit"
            onClick={onRunCheck}
            disabled={running}
            title="Kiểm tra lại và gửi cảnh báo mới vào Telegram nếu có"
          >
            {running ? "Đang kiểm tra…" : "Kiểm tra ngay"}
          </Button>
        }
      >
        {list}
      </Section>

      <Section
        title="Cảnh báo qua Telegram"
        desc="Báo khi mã kết nối hoặc chứng chỉ sắp hết hạn, máy chủ lỗi, có phiếu hỗ trợ và đơn duyệt đang chờ."
        actions={
          saved.botTokenSet ? (
            <Tag tone="good">Đã có mã bot</Tag>
          ) : (
            <Tag tone="warn">Chưa lưu mã bot</Tag>
          )
        }
      >
        <SwitchRow
          label="Gửi cảnh báo sự cố"
          hint="Tắt thì hệ thống không tự kiểm tra và không gửi gì vào nhóm."
          checked={form.enabled}
          onChange={(v) => set("enabled", v)}
        />
        <SwitchRow
          label="Gửi báo cáo tổng hợp mỗi sáng"
          hint="Bật thì nhóm nhận một bản tóm tắt mỗi ngày, mặc định lúc 08:00."
          checked={form.digestEnabled}
          disabled={!form.enabled}
          onChange={(v) => set("digestEnabled", v)}
        />
        <div className="st-run st-input">
          <SecretField
            label="Mã bot Telegram"
            saved={saved.botTokenSet}
            value={form.botToken}
            onChange={(v) => set("botToken", v)}
            helperText="Tạo bot ở @BotFather rồi thêm bot vào nhóm nhận cảnh báo. Để trống thì dùng bot cài sẵn trên máy chủ."
          />
          <TextField
            label="Mã nhóm nhận cảnh báo"
            placeholder="Ví dụ: -1004307465456"
            fullWidth
            value={form.chatId}
            onChange={(e) => set("chatId", e.target.value)}
            helperText="Thường bắt đầu bằng -100. Nhiều nhóm thì ngăn bằng dấu phẩy. Hỏi @userinfobot hoặc gõ /getchatid để lấy mã."
          />
          <TextField
            label="Mã chủ đề trong nhóm"
            fullWidth
            value={form.threadId}
            onChange={(e) => set("threadId", e.target.value)}
            helperText="Chỉ cần khi nhóm chia theo chủ đề."
          />
          <TextField
            label="Tên hệ thống trong tin nhắn"
            placeholder="PickleTour"
            fullWidth
            value={form.appLabel}
            onChange={(e) => set("appLabel", e.target.value)}
            helperText="Để phân biệt khi một nhóm nhận tin từ nhiều hệ thống."
          />
        </div>
        <div className="kit-row">
          <Button variant="outlined" color="inherit" onClick={onTest} disabled={testing}>
            {testing ? "Đang gửi…" : "Gửi tin thử"}
          </Button>
          <Button variant="outlined" color="inherit" onClick={onSendDigest} disabled={sending}>
            {sending ? "Đang gửi…" : "Gửi báo cáo ngay"}
          </Button>
          {status ? (
            <span className="kit-sub">
              Đang dùng cấu hình{" "}
              {status.configSource === "settings" ? "lưu ở trang này" : "cài sẵn trên máy chủ"}, gửi
              vào {status.chatCount} nhóm.
            </span>
          ) : null}
        </div>
      </Section>
    </>
  );
}
