/* eslint-disable react/prop-types */
import { useEffect, useState } from "react";
import { toast } from "react-toastify";
import { Alert, Button, MenuItem, Skeleton, TextField } from "dreamspos/ui";
import { PageTop, Section, SwitchRow, fmtDuration } from "dreamspos/kit";

import DashboardLayout from "examples/LayoutContainers/DashboardLayout";
import DashboardNavbar from "examples/Navbars/DashboardNavbar";
import Footer from "examples/Footer";
import { useGetFbLiveConfigQuery, useUpdateFbLiveConfigMutation } from "slices/fbLiveConfigApiSlice";
import { LoadError, errText } from "./liveShared";

// Máy chủ lưu mili giây, màn hình cho nhập giây
const DEFAULT_TIMING = {
  safeFreeDelayMs: 180000,
  fastFreeDelayMs: 45000,
  staleIdleFreeDelayMs: 60000,
  staleBusyMs: 900000,
  leaseHeartbeatMs: 15000,
  leaseTimeoutMs: 120000,
};
const toSec = (ms) => String(Number(ms) / 1000);
const toMs = (sec) => Math.round(Number(String(sec).replace(",", ".")) * 1000);
const validSec = (v) => v.trim() !== "" && Number.isFinite(toMs(v));

const PRIVACY = [
  ["EVERYONE", "Công khai, ai cũng xem được"],
  ["FRIENDS", "Bạn bè"],
  ["ALL_FRIENDS", "Tất cả bạn bè"],
  ["SELF", "Chỉ mình tôi"],
];
const RELEASE_FIELDS = [
  [
    "fastFreeDelayMs",
    "Nghỉ sau khi kết thúc bình thường",
    "Facebook báo đã kết thúc buổi phát, chờ chừng này rồi mới cho trận khác dùng trang.",
  ],
  [
    "safeFreeDelayMs",
    "Nghỉ sau khi kết thúc bị lỗi",
    "Facebook không xác nhận kết thúc, chờ lâu hơn cho chắc.",
  ],
];
const STUCK_FIELDS = [
  [
    "staleBusyMs",
    "Bận bao lâu thì đi kiểm tra",
    "Trang bận quá mức này mà không có tin gì thì hệ thống hỏi lại Facebook.",
  ],
  [
    "staleIdleFreeDelayMs",
    "Nhả trang bị kẹt sau",
    "Facebook báo trang không phát gì, chờ thêm chừng này rồi nhả trang.",
  ],
  [
    "leaseHeartbeatMs",
    "Máy phát báo tin mỗi",
    "Ứng dụng phát trực tiếp báo máy chủ là vẫn đang phát theo nhịp này.",
  ],
  [
    "leaseTimeoutMs",
    "Coi là mất máy phát sau",
    "Quá mức này không nhận được tin nào thì trang được thu lại.",
  ],
];

function PrivacySelect({ label, value, onChange, helperText }) {
  const known = PRIVACY.some(([v]) => v === value);
  return (
    <TextField
      select
      fullWidth
      label={label}
      value={value}
      helperText={helperText}
      onChange={(e) => onChange(e.target.value)}
    >
      {PRIVACY.map(([v, text]) => (
        <MenuItem key={v} value={v}>
          {text}
        </MenuItem>
      ))}
      {known ? null : <MenuItem value={value}>{value}</MenuItem>}
    </TextField>
  );
}

export default function FbLiveConfigPage() {
  const { data, isLoading, isError, error, refetch } = useGetFbLiveConfigQuery();
  const [updateCfg, { isLoading: saving }] = useUpdateFbLiveConfigMutation();

  const [status, setStatus] = useState("LIVE_NOW");
  const [privacyValueOnCreate, setPrivacy] = useState("EVERYONE");
  const [embeddable, setEmbeddable] = useState(true);
  const [ensurePrivacyAfterEnd, setEnsureAfterEnd] = useState("EVERYONE");
  const [timing, setTiming] = useState(() =>
    Object.fromEntries(Object.entries(DEFAULT_TIMING).map(([k, v]) => [k, toSec(v)]))
  );

  useEffect(() => {
    if (!data) return;
    setStatus(data.status ?? "LIVE_NOW");
    setPrivacy(data.privacyValueOnCreate ?? "EVERYONE");
    setEmbeddable(data.embeddable ?? true);
    setEnsureAfterEnd(data.ensurePrivacyAfterEnd ?? "EVERYONE");
    setTiming(
      Object.fromEntries(
        Object.entries(DEFAULT_TIMING).map(([k, fallback]) => [k, toSec(data[k] ?? fallback)])
      )
    );
  }, [data]);

  const canSave = Object.values(timing).every(validSec);
  const tooTight =
    canSave && toMs(timing.leaseTimeoutMs) < toMs(timing.leaseHeartbeatMs) * 2;

  const handleSave = async () => {
    try {
      await updateCfg({
        status,
        privacyValueOnCreate,
        embeddable,
        ensurePrivacyAfterEnd,
        ...Object.fromEntries(Object.entries(timing).map(([k, v]) => [k, toMs(v)])),
      }).unwrap();
      toast.success("Đã lưu cài đặt phát Facebook");
    } catch (e) {
      toast.error(errText(e, "Chưa lưu được cài đặt"));
    }
  };

  const timeField = ([key, label, hint]) => (
    <TextField
      key={key}
      fullWidth
      label={`${label} (giây)`}
      value={timing[key]}
      error={!validSec(timing[key])}
      onChange={(e) => {
        const next = e.target.value.replace(/[^\d.,]/g, "");
        setTiming((prev) => ({ ...prev, [key]: next }));
      }}
      helperText={
        validSec(timing[key]) ? `${hint} Hiện là ${fmtDuration(toMs(timing[key]) / 1000)}.` : "Nhập số giây."
      }
      inputProps={{ inputMode: "decimal" }}
    />
  );

  let body;
  if (isError) {
    body = <LoadError error={error} what="cài đặt phát Facebook" onRetry={refetch} />;
  } else if (isLoading) {
    body = (
      <Section title="Buổi phát mới">
        <Skeleton height={44} />
        <Skeleton height={44} />
        <Skeleton height={44} />
      </Section>
    );
  } else {
    body = (
      <>
        <Section
          title="Buổi phát mới"
          desc="Áp dụng cho các buổi phát tạo sau khi lưu, không đổi buổi đang phát."
        >
          <div className="lv-two">
            <TextField
              select
              fullWidth
              label="Khi tạo buổi phát"
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              helperText="Chọn hẹn giờ thì buổi phát được tạo nhưng chưa hiện trên trang."
            >
              <MenuItem value="LIVE_NOW">Phát ngay</MenuItem>
              <MenuItem value="SCHEDULED_UNPUBLISHED">Hẹn giờ, chưa công khai</MenuItem>
            </TextField>
            <PrivacySelect
              label="Ai xem được lúc đang phát"
              value={privacyValueOnCreate}
              onChange={setPrivacy}
            />
            <PrivacySelect
              label="Ai xem lại được sau khi kết thúc"
              value={ensurePrivacyAfterEnd}
              onChange={setEnsureAfterEnd}
            />
          </div>
          <div style={{ marginTop: 8 }}>
            <SwitchRow
              label="Cho phép nhúng video ở nơi khác"
              hint="Tắt đi thì video chỉ xem được trên Facebook, không hiện trong web và ứng dụng PickleTour."
              checked={embeddable}
              onChange={setEmbeddable}
            />
          </div>
        </Section>

        <Section
          title="Khi nào trang được dùng lại"
          desc="Mỗi trang Facebook chỉ phát một trận một lúc. Đặt quá ngắn thì trận sau có thể bị Facebook từ chối."
        >
          <div className="lv-two">{RELEASE_FIELDS.map(timeField)}</div>
        </Section>

        <Section
          title="Khi trang bị kẹt hoặc máy phát mất kết nối"
          desc="Thường không cần đổi. Chỉ chỉnh khi trang hay bị giữ mãi hoặc bị thu lại giữa trận."
        >
          <div className="lv-two">{STUCK_FIELDS.map(timeField)}</div>
          {tooTight ? (
            <Alert severity="warning" sx={{ mt: 2 }}>
              Thời gian coi là mất máy phát nên gấp ít nhất hai lần nhịp báo tin, nếu không trang có thể
              bị thu lại khi mạng chập chờn.
            </Alert>
          ) : null}
        </Section>

        <div className="kit-row">
          <Button variant="contained" onClick={handleSave} disabled={saving || !canSave}>
            {saving ? "Đang lưu…" : "Lưu thay đổi"}
          </Button>
        </div>
      </>
    );
  }

  return (
    <DashboardLayout>
      <DashboardNavbar />
      <PageTop desc="Cách hệ thống tạo buổi phát trên trang Facebook và khi nào một trang được dùng cho trận kế tiếp." />
      <div className="kit-stack">{body}</div>
      <Footer />
    </DashboardLayout>
  );
}
