// Máy chủ phát lại video: bật phát lại qua kho lưu trữ và quản lý các kho R2 chứa bản ghi.
/* eslint-disable react/prop-types */
import * as React from "react";
import Icon from "@mui/material/Icon";
import { toast } from "react-toastify";
import {
  Alert,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  TextField,
} from "dreamspos/ui";
import {
  Empty,
  Fold,
  MoreMenu,
  PageTop,
  Section,
  Stats,
  SwitchRow,
  Tag,
  confirmDialog,
  fmtBytes,
  fmtDateTime,
  fmtNumber,
  statusOf,
} from "dreamspos/kit";
import DashboardLayout from "examples/LayoutContainers/DashboardLayout";
import DashboardNavbar from "examples/Navbars/DashboardNavbar";
import Footer from "examples/Footer";
import {
  useGetAdminLivePlaybackConfigQuery,
  useUpdateAdminLivePlaybackConfigMutation,
} from "slices/adminLivePlaybackApiSlice";
import { Health, LoadError, LoadingRows, errText } from "./liveShared";

const GB = 1024 ** 3;
// Mã lỗi hay gặp của Cloudflare R2
const STORE_ERROR = {
  AccessDenied: "Kho từ chối khoá này.",
  InvalidAccessKeyId: "Mã truy cập không đúng.",
  SignatureDoesNotMatch: "Khoá bí mật không đúng.",
  NoSuchBucket: "Không có thùng chứa tên này.",
  ENOTFOUND: "Không tìm thấy địa chỉ kết nối.",
};
const HEALTH = {
  alive: { label: "Hoạt động", tone: "good" },
  dead: { label: "Không kết nối được", tone: "bad" },
  disabled: { label: "Đang tắt", tone: "default" },
  unknown: { label: "Chưa kiểm tra", tone: "warn" },
};

function normalizeStorageTargetsForForm(targets = []) {
  return (Array.isArray(targets) ? targets : []).map((target) => ({
    id: target.id || "",
    label: target.label || "",
    accountName: target.accountName || "",
    publicDevUrl: target.publicDevUrl || "",
    enabled: target.enabled !== false,
    endpoint: target.endpoint || "",
    accessKeyId: target.accessKeyId || "",
    secretAccessKey: target.secretAccessKey || "",
    hasSecretAccessKey: Boolean(target.hasSecretAccessKey),
    bucketName: target.bucketName || "",
    capacityBytes:
      target.capacityBytes == null || Number(target.capacityBytes || 0) <= 0
        ? ""
        : String(target.capacityBytes),
    publicBaseUrl: target.configuredPublicBaseUrl || "",
  }));
}

function buildNextTargetId(targets = []) {
  const existing = new Set((targets || []).map((target) => String(target.id || "")));
  for (let index = 1; index <= 999; index += 1) {
    const candidate = `r2-${String(index).padStart(2, "0")}`;
    if (!existing.has(candidate)) {
      return candidate;
    }
  }
  return `r2-${Date.now()}`;
}

function createEmptyStorageTarget(targets = []) {
  return {
    id: buildNextTargetId(targets),
    label: "",
    accountName: "",
    publicDevUrl: "",
    enabled: true,
    endpoint: "",
    accessKeyId: "",
    secretAccessKey: "",
    bucketName: "",
    capacityBytes: "",
    publicBaseUrl: "",
  };
}

function validateStorageTargetDraft(target, existingTargets = []) {
  const trimmedId = String(target?.id || "").trim();
  const trimmedEndpoint = String(target?.endpoint || "").trim();
  const trimmedAccessKeyId = String(target?.accessKeyId || "").trim();
  const trimmedSecretAccessKey = String(target?.secretAccessKey || "").trim();
  const trimmedBucketName = String(target?.bucketName || "").trim();
  const idTaken = existingTargets.some(
    (existingTarget) => String(existingTarget?.id || "").trim() === trimmedId
  );

  return {
    trimmedId,
    idTaken,
    canSubmit:
      Boolean(trimmedId) &&
      Boolean(trimmedEndpoint) &&
      Boolean(trimmedAccessKeyId) &&
      Boolean(trimmedSecretAccessKey || target?.hasSecretAccessKey) &&
      Boolean(trimmedBucketName) &&
      !idTaken,
  };
}

const toForm = (data) => ({
  enabled: Boolean(data?.config?.enabled),
  delaySeconds: Number(data?.config?.delaySeconds || 60),
  manifestName: data?.config?.manifestName || "live-manifest.json",
  globalPublicBaseUrl: data?.config?.globalPublicBaseUrl || "",
  storageTargets: normalizeStorageTargetsForForm(data?.storageTargets),
});

/** Thêm hoặc sửa một kho. Chỉ đổi bản nháp trên trang, chưa gửi lên máy chủ. */
function StoreDialog({ initial, others, isNew, onClose, onDone }) {
  const [t, setT] = React.useState(initial);
  const [gb, setGb] = React.useState(() =>
    Number(initial.capacityBytes) > 0
      ? String(Number((Number(initial.capacityBytes) / GB).toFixed(2)))
      : ""
  );
  const [gbTouched, setGbTouched] = React.useState(false);
  const check = validateStorageTargetDraft(t, others);
  const field = (key, label, extra = {}) => (
    <TextField
      fullWidth
      label={label}
      value={t[key]}
      onChange={(e) => setT((x) => ({ ...x, [key]: e.target.value }))}
      {...extra}
    />
  );
  const done = () => {
    const clean = Object.fromEntries(
      Object.entries(t).map(([k, v]) => [k, typeof v === "string" ? v.trim() : v])
    );
    if (gbTouched) clean.capacityBytes = Number(gb) > 0 ? String(Math.round(Number(gb) * GB)) : "";
    onDone(clean);
  };
  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="md">
      <DialogTitle>{isNew ? "Thêm kho lưu video" : `Sửa kho ${initial.label || initial.id}`}</DialogTitle>
      <DialogContent dividers>
        <div className="lv-form" style={{ maxWidth: "none" }}>
          <SwitchRow
            label="Dùng kho này"
            hint="Tắt thì hệ thống không ghi thêm video vào kho."
            checked={Boolean(t.enabled)}
            onChange={(v) => setT((x) => ({ ...x, enabled: v }))}
          />
          <div className="lv-two">
            {field("label", "Tên gọi", { placeholder: "Ví dụ: Kho chính" })}
            {field("id", "Mã kho", {
              required: true,
              error: check.idTaken,
              helperText: check.idTaken
                ? "Mã này đã có, chọn mã khác."
                : "Không trùng với kho khác. Ví dụ: r2-02",
            })}
            {field("bucketName", "Tên thùng chứa (bucket)", { required: true })}
            <TextField
              fullWidth
              type="number"
              label="Dung lượng (GB)"
              value={gb}
              onChange={(e) => {
                setGb(e.target.value);
                setGbTouched(true);
              }}
              helperText="Để trống nếu không giới hạn."
            />
            {field("accountName", "Tài khoản Cloudflare", { placeholder: "Để nhớ kho thuộc tài khoản nào" })}
          </div>
          {field("endpoint", "Địa chỉ kết nối", {
            required: true,
            placeholder: "https://xxx.r2.cloudflarestorage.com",
          })}
          <div className="lv-two">
            {field("accessKeyId", "Mã truy cập", { required: true, autoComplete: "off" })}
            {field("secretAccessKey", "Khoá bí mật", {
              required: !t.hasSecretAccessKey,
              helperText: t.hasSecretAccessKey ? "Đã có khoá. Để trống nếu không đổi." : undefined,
              type: "password",
              autoComplete: "new-password",
            })}
          </div>
          {field("publicBaseUrl", "Địa chỉ xem công khai", {
            placeholder: "https://pickletour.vn/cdn/r2-01",
            helperText: "Để trống thì dùng địa chỉ chung ở phần Cài đặt phát lại.",
          })}
          {field("publicDevUrl", "Địa chỉ thử của Cloudflare", { placeholder: "https://pub-xxxx.r2.dev" })}
        </div>
      </DialogContent>
      <DialogActions>
        {check.canSubmit ? null : (
          <span className="kit-sub" style={{ marginRight: "auto" }}>
            {check.idTaken ? "Mã kho bị trùng." : "Điền đủ các ô có dấu *."}
          </span>
        )}
        <Button variant="outlined" color="inherit" onClick={onClose}>
          Huỷ
        </Button>
        <Button variant="contained" onClick={done} disabled={!check.canSubmit}>
          {isNew ? "Thêm vào danh sách" : "Xong"}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

function StoreRow({ target, runtime, fallbackUrl, onEdit, onRemove }) {
  const name = target.label || target.id || "Kho chưa có tên";
  let st = statusOf(HEALTH, String(runtime?.healthStatus || "unknown").toLowerCase());
  if (!runtime) st = { label: "Chưa lưu", tone: "warn" };
  else if (!target.enabled) st = HEALTH.disabled;
  const url = runtime?.effectivePublicBaseUrl || target.publicBaseUrl || fallbackUrl;
  let detail = runtime?.healthMessage || "";
  if (!detail && runtime && !runtime.healthProbeable) detail = "Kho chưa đủ thông tin nên không kiểm tra được.";
  return (
    <li className="kit-item lv-job">
      <div>
        <div className="lv-name">{name}</div>
        <div className="kit-sub">
          {[
            target.bucketName ? `thùng ${target.bucketName}` : "chưa có thùng chứa",
            Number(target.capacityBytes) > 0 ? fmtBytes(Number(target.capacityBytes)) : "không giới hạn dung lượng",
            target.accountName ? `tài khoản ${target.accountName}` : "",
          ]
            .filter(Boolean)
            .join(", ")}
        </div>
        {runtime?.healthStatus === "dead" ? (
          <div className="lv-err">
            {STORE_ERROR[runtime.healthErrorCode] || errText({ message: detail }) || "Không rõ lý do."} Kiểm
            tra địa chỉ kết nối và khoá.
          </div>
        ) : null}
        {runtime && target.enabled && !runtime.runtimeUsable ? (
          <div className="lv-err">Chưa dùng được vì thiếu thông tin. Bấm Sửa để điền nốt.</div>
        ) : null}
      </div>
      <div className="lv-do">
        <Tag tone={st.tone}>{st.label}</Tag>
        <Button size="small" variant="outlined" color="inherit" onClick={onEdit}>
          Sửa
        </Button>
        <MoreMenu
          label={`Thao tác khác với ${name}`}
          items={[{ label: "Bỏ kho khỏi danh sách", icon: "delete", danger: true, onClick: onRemove }]}
        />
      </div>
      <Fold>
        <dl className="kit-facts">
          {[
            ["Mã kho", target.id],
            ["Địa chỉ xem đang dùng", url || "Chưa có"],
            ["Địa chỉ thử của Cloudflare", target.publicDevUrl],
            ["Tệp danh sách mẫu", runtime?.manifestExampleUrl],
            ["Kiểm tra lúc", runtime ? fmtDateTime(runtime.healthCheckedAt, "Chưa kiểm tra") : ""],
            ["Thời gian trả lời", runtime?.healthLatencyMs != null ? `${runtime.healthLatencyMs} ms` : ""],
            ["Ghi chú kiểm tra", errText({ message: detail })],
            ["Mã lỗi", runtime?.healthErrorCode],
          ]
            .filter(([, v]) => v)
            .map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd className="lv-wrapany">{v}</dd>
              </div>
            ))}
        </dl>
      </Fold>
    </li>
  );
}

export default function AdminLivePlaybackPage() {
  const [healthRefreshToken, setHealthRefreshToken] = React.useState(0);
  const queryArg = React.useMemo(
    () =>
      healthRefreshToken > 0 ? { forceHealth: true, refreshToken: healthRefreshToken } : undefined,
    [healthRefreshToken]
  );
  const { data, error, isFetching, refetch } = useGetAdminLivePlaybackConfigQuery(queryArg);
  const [updateConfig, { isLoading: isSaving }] = useUpdateAdminLivePlaybackConfigMutation();
  const [form, setForm] = React.useState(() => toForm(null));
  const [edit, setEdit] = React.useState(null); // { index, target }

  React.useEffect(() => {
    if (data?.config) setForm(toForm(data));
  }, [data]);

  const dirty = Boolean(data?.config) && JSON.stringify(form) !== JSON.stringify(toForm(data));
  const set = (patch) => setForm((prev) => ({ ...prev, ...patch }));
  const setTargets = (fn) =>
    setForm((prev) => ({ ...prev, storageTargets: fn(prev.storageTargets) }));

  const recheck = async () => {
    if (dirty) {
      const ok = await confirmDialog({
        title: "Bỏ các thay đổi chưa lưu?",
        text: "Kiểm tra lại sẽ tải số liệu mới từ máy chủ và xoá những gì bạn vừa sửa trên trang này.",
        confirm: "Bỏ thay đổi",
        danger: true,
      });
      if (!ok) return;
      setForm(toForm(data));
    }
    setHealthRefreshToken(Date.now());
  };

  const removeTarget = async (index) => {
    const t = form.storageTargets[index];
    const ok = await confirmDialog({
      title: `Bỏ kho "${t.label || t.id}"?`,
      text: "Video đã ghi trong kho không bị xoá, nhưng hệ thống không dùng kho này nữa. Có hiệu lực sau khi bấm Lưu thay đổi.",
      confirm: "Bỏ kho",
      danger: true,
    });
    if (ok) setTargets((list) => list.filter((_, i) => i !== index));
  };

  const doneEdit = (target) => {
    setTargets((list) =>
      edit.index < 0 ? [...list, target] : list.map((x, i) => (i === edit.index ? target : x))
    );
    setEdit(null);
  };

  const handleSave = async () => {
    try {
      await updateConfig({
        enabled: Boolean(form.enabled),
        delaySeconds: Number(form.delaySeconds || 60),
        manifestName: form.manifestName,
        globalPublicBaseUrl: form.globalPublicBaseUrl,
        storageTargets: form.storageTargets.map((target, index) => ({
          id: String(target.id || "").trim() || `r2-${String(index + 1).padStart(2, "0")}`,
          label: String(target.label || "").trim(),
          accountName: String(target.accountName || "").trim(),
          publicDevUrl: String(target.publicDevUrl || "").trim(),
          enabled: Boolean(target.enabled),
          endpoint: String(target.endpoint || "").trim(),
          accessKeyId: String(target.accessKeyId || "").trim(),
          secretAccessKey: String(target.secretAccessKey || "").trim(),
          bucketName: String(target.bucketName || "").trim(),
          capacityBytes:
            Number(target.capacityBytes || 0) > 0 ? Number(target.capacityBytes) : null,
          publicBaseUrl: String(target.publicBaseUrl || "").trim(),
        })),
      }).unwrap();
      toast.success("Đã lưu cài đặt phát lại");
    } catch (e) {
      toast.error(errText(e, "Chưa lưu được cài đặt"));
    }
  };

  const summary = data?.summary || {};
  const dead = Number(summary.deadTargetCount || 0);
  const usable = Number(summary.runtimeTargetCount || 0);
  const saved = data?.storageTargets || [];

  let health;
  if (dead) {
    health = (
      <Health
        tone="bad"
        title={`${dead} kho không kết nối được`}
        text="Xem lý do ở từng kho bên dưới, bấm Sửa để thay địa chỉ hoặc khoá, rồi lưu."
      />
    );
  } else if (summary.enabled && !usable) {
    health = (
      <Health
        tone="bad"
        title="Đang bật phát lại nhưng chưa có kho nào dùng được"
        text="Người xem sẽ không xem lại được từ kho. Thêm kho lưu video ở bên dưới."
      />
    );
  } else if (!summary.enabled) {
    health = (
      <Health
        tone="info"
        title="Phát lại từ kho đang tắt"
        text={
          usable
            ? "Các kho vẫn sẵn sàng. Bật ở phần Cài đặt phát lại khi cần."
            : "Muốn dùng, hãy thêm kho lưu video rồi bật ở phần Cài đặt phát lại."
        }
      />
    );
  } else {
    health = (
      <Health
        tone="good"
        title="Phát lại từ kho đang hoạt động"
        text={`${usable} kho dùng được, hình chậm ${summary.delaySeconds || 60} giây so với trực tiếp.`}
      />
    );
  }

  // Danh sách kho đang lấy từ máy chủ: cho lưu ngay để chuyển sang quản lý trên trang này
  const fromServer = summary.storageTargetsSource === "env" && form.storageTargets.length > 0;
  const saveBtn = (
    <Button
      variant="contained"
      startIcon={<Icon>save</Icon>}
      onClick={handleSave}
      disabled={isSaving || !(dirty || fromServer)}
    >
      {isSaving ? "Đang lưu…" : "Lưu thay đổi"}
    </Button>
  );

  let body;
  if (error && !data) body = <LoadError error={error} what="cài đặt phát lại" onRetry={refetch} />;
  else if (!data)
    body = (
      <Section flush className="tl-card">
        <LoadingRows />
      </Section>
    );
  else
    body = (
      <>
        {health}
        <Stats
          items={[
            { label: "Kho đã khai báo", value: fmtNumber(summary.targetCount || 0) },
            { label: "Dùng được", value: fmtNumber(usable) },
            {
              label: "Đang hoạt động",
              value: fmtNumber(summary.healthyTargetCount || 0),
              note: `Kiểm tra lúc ${fmtDateTime(summary.healthCheckedAt)}`,
            },
            {
              label: "Không kết nối được",
              value: fmtNumber(dead),
              tone: dead ? "bad" : undefined,
              note: summary.unprobeableTargetCount
                ? `${summary.unprobeableTargetCount} kho chưa kiểm tra được`
                : undefined,
            },
          ]}
        />
        <Section
          flush
          title="Kho lưu video"
          desc="Nơi chứa bản ghi các trận để người xem xem lại."
          actions={
            <Button
              size="small"
              variant="outlined"
              color="inherit"
              startIcon={<Icon>add</Icon>}
              onClick={() =>
                setEdit({ index: -1, target: createEmptyStorageTarget(form.storageTargets) })
              }
            >
              Thêm kho
            </Button>
          }
        >
          {form.storageTargets.length ? (
            <ul className="kit-list">
              {form.storageTargets.map((t, i) => (
                <StoreRow
                  // eslint-disable-next-line react/no-array-index-key
                  key={`${t.id}-${i}`}
                  target={t}
                  runtime={saved.find((x) => x.id === t.id) || null}
                  fallbackUrl={form.globalPublicBaseUrl}
                  onEdit={() => setEdit({ index: i, target: t })}
                  onRemove={() => removeTarget(i)}
                />
              ))}
            </ul>
          ) : (
            <Empty
              icon="storage"
              title="Chưa có kho nào"
              text={
                saved.length
                  ? "Nếu lưu khi danh sách trống, hệ thống quay về dùng kho khai báo sẵn trên máy chủ."
                  : "Bấm Thêm kho để khai báo kho đầu tiên."
              }
            />
          )}
        </Section>
        <Section title="Cài đặt phát lại">
          <div className="lv-form">
            <SwitchRow
              label="Cho xem lại từ kho"
              hint="Người xem có thêm một nguồn để xem khi nguồn chính gặp lỗi."
              checked={Boolean(form.enabled)}
              onChange={(v) => set({ enabled: v })}
            />
            <TextField
              fullWidth
              type="number"
              label="Chậm hơn trực tiếp (giây)"
              value={form.delaySeconds}
              onChange={(e) => set({ delaySeconds: e.target.value })}
              inputProps={{ min: 15, max: 600 }}
              helperText="Từ 15 đến 600 giây. Càng lâu càng ít giật."
            />
            <TextField
              fullWidth
              label="Địa chỉ xem chung"
              placeholder="https://pickletour.vn/cdn"
              value={form.globalPublicBaseUrl}
              onChange={(e) => set({ globalPublicBaseUrl: e.target.value })}
              helperText="Dùng cho kho chưa có địa chỉ xem riêng."
            />
          </div>
          <div className="lv-fold">
            <Fold>
              <div className="lv-form">
                <TextField
                  fullWidth
                  label="Tên tệp danh sách"
                  value={form.manifestName}
                  onChange={(e) => set({ manifestName: e.target.value })}
                  helperText="Thường là live-manifest.json. Chỉ đổi khi người lập trình yêu cầu."
                />
                <span className="kit-sub">
                  {summary.storageTargetsSource && summary.storageTargetsSource !== "env"
                    ? "Danh sách kho đang lấy từ trang này."
                    : "Danh sách kho đang lấy từ khai báo sẵn trên máy chủ. Lưu ở đây thì hệ thống dùng danh sách trên trang này thay thế."}{" "}
                  Bỏ hết kho rồi lưu sẽ quay về khai báo trên máy chủ.
                </span>
              </div>
            </Fold>
          </div>
        </Section>
      </>
    );

  return (
    <DashboardLayout>
      <DashboardNavbar />
      <PageTop
        desc="Kho chứa video đã ghi và cách phát lại cho người xem. Chỉ quản trị cấp cao sửa được."
        actions={
          <>
            <Button variant="outlined" color="inherit" onClick={recheck} disabled={isFetching}>
              {isFetching ? "Đang kiểm tra…" : "Kiểm tra lại các kho"}
            </Button>
            {saveBtn}
          </>
        }
      />
      <div className="kit-stack">
        {dirty ? (
          <div className="lv-savebar">
            <Alert
              severity="warning"
              action={
                <Button size="small" variant="outlined" color="inherit" onClick={handleSave} disabled={isSaving}>
                  Lưu
                </Button>
              }
            >
              Có thay đổi chưa lưu.
            </Alert>
          </div>
        ) : null}
        {body}
      </div>
      {edit ? (
        <StoreDialog
          initial={edit.target}
          isNew={edit.index < 0}
          others={form.storageTargets.filter((_, i) => i !== edit.index)}
          onClose={() => setEdit(null)}
          onDone={doneEdit}
        />
      ) : null}
      <Footer />
    </DashboardLayout>
  );
}
