/* eslint-disable react/prop-types */
import { useEffect, useMemo, useRef, useState } from "react";
import { Navigate } from "react-router-dom";
import { toast } from "react-toastify";
import Icon from "@mui/material/Icon";
import {
  Alert,
  Autocomplete,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  LinearProgress,
  MenuItem,
  Pagination,
  Skeleton,
  TextField,
} from "dreamspos/ui";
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
  Tag,
  confirmDialog,
  fmtDateTime,
  fmtNumber,
  fmtRelative,
  statusOf,
} from "dreamspos/kit";
import DashboardLayout from "examples/LayoutContainers/DashboardLayout";
import DashboardNavbar from "examples/Navbars/DashboardNavbar";
import Footer from "examples/Footer";
import { useVerifyQuery } from "slices/authApiSlice";
import {
  useGetCheckpointAdminEventsQuery,
  useGetCheckpointAdminOverviewQuery,
  useGetCheckpointAdminPolicyQuery,
  useGetCheckpointAdminSessionDetailQuery,
  useGetCheckpointAdminSettingsQuery,
  useGetCheckpointAdminSessionsQuery,
  useGetCheckpointSubjectInsightQuery,
  useGetCheckpointMandatesQuery,
  useLazySearchCheckpointUsersQuery,
  useCreateCheckpointMandateMutation,
  useCancelCheckpointMandateMutation,
  useUnlockCheckpointSubjectMutation,
  useResolveCheckpointAdminSessionMutation,
  useSimulateCheckpointRiskMutation,
  useUpdateCheckpointAdminSettingsMutation,
} from "slices/checkpointAdminApiSlice";
import { isStrictSuperAdminUser } from "utils/authz";
import { Verdict } from "./giamsat/parts";
import "./checkpoint.css";

const T = (label, tone = "default") => ({ label, tone });
const STATUS = {
  pending: T("Chờ người dùng xác minh", "warn"),
  review_required: T("Cần duyệt", "bad"),
  passed: T("Đã qua", "good"),
  failed: T("Không qua", "bad"),
  expired: T("Hết hạn"),
  cancelled: T("Đã huỷ"),
};
const CATEGORY = {
  auth: T("Đăng nhập"),
  admin_route: T("Vào trang quản trị"),
  spam: T("Thao tác dồn dập"),
  abuse: T("Lạm dụng"),
  checkpoint: T("Xác minh"),
  client_signal: T("Thiết bị bất thường"),
  rate_limit: T("Vượt giới hạn gửi"),
  system: T("Hệ thống"),
  critical: T("Rủi ro cao"),
};
const OUTCOME = {
  success: T("Thành công", "good"),
  failed: T("Thất bại", "warn"),
  denied: T("Bị từ chối", "warn"),
  blocked: T("Đã chặn", "warn"),
  rate_limited: T("Bị giới hạn", "warn"),
  suspicious: T("Đáng ngờ", "bad"),
  observed: T("Đã ghi nhận"),
};
const SEVERITY = {
  info: T("Thông tin", "info"),
  low: T("Thấp"),
  medium: T("Vừa", "warn"),
  high: T("Cao", "bad"),
  critical: T("Rất cao", "bad"),
};
const MANDATE_STATUS = {
  active: T("Đang áp dụng", "warn"),
  consumed: T("Đã xác minh xong", "good"),
  cancelled: T("Đã huỷ"),
  expired: T("Hết hạn"),
};
const EVENT_TYPE = {
  action_checkpoint_required: "Thao tác cần xác minh trước",
  admin_route_denied: "Bị từ chối vào trang quản trị",
  checkpoint_admin_unlock_user: "Quản trị mở khoá cho người dùng",
  checkpoint_code_failed: "Nhập sai mã xác minh",
  checkpoint_code_resend: "Gửi lại mã xác minh",
  checkpoint_manual_mandate_cancelled: "Quản trị huỷ yêu cầu xác minh",
  checkpoint_manual_mandate_created: "Quản trị đặt yêu cầu xác minh",
  checkpoint_passed: "Xác minh thành công",
  checkpoint_required: "Bị yêu cầu xác minh",
  checkpoint_review_required: "Chờ quản trị duyệt xác minh",
  checkpoint_session_reused: "Dùng lại lượt xác minh đang mở",
  checkpoint_settings_updated: "Thay đổi cài đặt xác minh",
  impactful_write: "Thao tác thay đổi dữ liệu",
  login_failed_bad_password: "Đăng nhập sai mật khẩu",
  login_failed_unknown_account: "Đăng nhập tài khoản không tồn tại",
  login_success: "Đăng nhập thành công",
  rate_limited: "Gửi yêu cầu quá nhanh",
};
const FACTOR = {
  email_otp: "Mã gửi qua email",
  phone_otp: "Mã gửi qua điện thoại",
  email_otp_or_phone_otp: "Mã gửi qua email hoặc điện thoại",
  cccd_upload: "Ảnh căn cước",
  face_video: "Video khuôn mặt",
};
const FACTOR_STATUS = {
  pending: T("chưa làm"),
  sent: T("đã gửi mã"),
  submitted: T("đã gửi, chờ duyệt", "warn"),
  passed: T("đã qua", "good"),
  failed: T("không đạt", "bad"),
};
const METHOD = { email_otp: "Email", zalo_otp: "Điện thoại (Zalo)" };
const DECISION = { approved: "duyệt", rejected: "từ chối", cancelled: "huỷ" };
const LEVEL_NOTE = {
  1: "Mức 1: nhập mã",
  2: "Mức 2: mã và căn cước",
  3: "Mức 3: mã, căn cước và khuôn mặt",
};
const CONFIDENCE = {
  low: "Thấp",
  medium: "Vừa",
  high: "Cao",
  allowlisted: "Được miễn",
  role_bypass: "Miễn theo vai trò",
  trusted_device: "Thiết bị đã tin cậy",
  manual_admin: "Do quản trị đặt",
  no_manual_mandate: "Không có yêu cầu nào",
  missing_factor: "Tài khoản thiếu email và điện thoại",
  system_disabled: "Hệ thống đang tắt",
};
const WINDOW = {
  "1h": "trong 1 giờ",
  "24h": "trong 24 giờ",
  "7d": "trong 7 ngày",
  "30d": "trong 30 ngày",
};

const options = (map, all) => [
  { value: "", label: all },
  ...Object.entries(map).map(([value, s]) => ({ value, label: s.label })),
];
const STATUS_OPTIONS = options(STATUS, "Tất cả");
const CATEGORY_OPTIONS = options(
  Object.fromEntries(Object.entries(CATEGORY).filter(([key]) => key !== "critical")),
  "Tất cả"
);
const OUTCOME_OPTIONS = options(OUTCOME, "Tất cả");
const SEVERITY_OPTIONS = options(SEVERITY, "Tất cả");
// Mặc định chỉ xem yêu cầu đang áp dụng nên để lên đầu
const MANDATE_STATUS_OPTIONS = options(MANDATE_STATUS, "Tất cả").sort(
  (a, b) => (b.value === "active") - (a.value === "active")
);
const LEVEL_OPTIONS = [
  { value: "", label: "Tất cả" },
  { value: "1", label: "Mức 1" },
  { value: "2", label: "Mức 2" },
  { value: "3", label: "Mức 3" },
];
const pageSizes = (first) =>
  [first, ...[10, 20, 30, 50, 100].filter((n) => n !== first)].map((n) => ({
    value: n,
    label: `${n} dòng`,
  }));
const DAY_OPTIONS = [
  { value: 30, label: "30 ngày" },
  { value: 1, label: "24 giờ" },
  { value: 7, label: "7 ngày" },
  { value: 90, label: "90 ngày" },
];
const TABS = [
  { value: "overview", label: "Tổng quan" },
  { value: "sessions", label: "Lượt xác minh" },
  { value: "events", label: "Nhật ký an ninh" },
  { value: "manual", label: "Đặt thủ công" },
  { value: "insight", label: "Tra cứu" },
  { value: "config", label: "Cài đặt" },
];
const CONFIG_TABS = [
  { value: "settings", label: "Quy tắc" },
  { value: "allowlist", label: "Danh sách miễn xác minh" },
  { value: "simulator", label: "Chạy thử quy tắc" },
  { value: "policy", label: "Đang áp dụng" },
];
const isConfigTab = (tab) => CONFIG_TABS.some((t) => t.value === tab);

const RULE_LABELS = {
  authFailedDay: "Đăng nhập sai trong ngày",
  authFailedDayBurst: "Đăng nhập sai dồn dập trong ngày",
  authFailedWeek: "Đăng nhập sai nhiều ngày",
  adminDeniedDay: "Bị từ chối vào trang quản trị trong ngày",
  adminDeniedWeek: "Bị từ chối vào trang quản trị trong tuần",
  spamHour: "Thao tác dồn dập trong giờ",
  spamDay: "Thao tác dồn dập trong ngày",
  rateLimitedDay: "Gửi yêu cầu quá nhanh trong ngày",
  checkpointFailedWeek: "Xác minh sai trong tuần",
  abuseWeek: "Lạm dụng bị chặn trong tuần",
  clientSuspiciousDay: "Thiết bị bất thường trong ngày",
  criticalMonth: "Rủi ro cao trong tháng",
};

const DAMPENER_LABELS = {
  authSuccessWeek: "Đăng nhập thành công gần đây",
  checkpointPassedMonth: "Đã qua xác minh gần đây",
  verifiedIdentity: "Đã xác minh căn cước",
  agedAccount: "Tài khoản lâu năm",
};
const DAMPENER_UNIT = {
  authSuccessWeek: "Từ (lần)",
  checkpointPassedMonth: "Từ (lần)",
  verifiedIdentity: "Từ (lần)",
  agedAccount: "Từ (ngày)",
};

const COUNTER_FIELDS = [
  ["authFailedDay", "Đăng nhập sai, 24 giờ"],
  ["authFailedWeek", "Đăng nhập sai, 7 ngày"],
  ["authSuccessWeek", "Đăng nhập đúng, 7 ngày"],
  ["adminDeniedDay", "Bị từ chối vào quản trị, 24 giờ"],
  ["adminDeniedWeek", "Bị từ chối vào quản trị, 7 ngày"],
  ["spamHour", "Thao tác dồn dập, 1 giờ"],
  ["spamDay", "Thao tác dồn dập, 24 giờ"],
  ["rateLimitedDay", "Gửi quá nhanh, 24 giờ"],
  ["checkpointFailedWeek", "Xác minh sai, 7 ngày"],
  ["checkpointPassedMonth", "Đã qua xác minh, 30 ngày"],
  ["abuseWeek", "Lạm dụng, 7 ngày"],
  ["clientSuspiciousDay", "Thiết bị bất thường, 24 giờ"],
  ["criticalMonth", "Rủi ro cao, 30 ngày"],
];

const ALLOWLIST_GROUPS = [
  ["users", "Mã người dùng"],
  ["emails", "Email"],
  ["phones", "Số điện thoại"],
  ["deviceIds", "Mã thiết bị"],
  ["ips", "Địa chỉ IP"],
];

const OPEN_STATUSES = ["pending", "review_required"];
const levelTone = (level) => {
  if (level >= 3) return "bad";
  return level >= 2 ? "warn" : "default";
};

const userOptionId = (user) => String(user?._id || user?.id || "").trim();

const mergeUserOptions = (...groups) => {
  const map = new Map();
  groups
    .flat()
    .filter(Boolean)
    .forEach((user) => {
      const key = userOptionId(user);
      if (key) map.set(key, user);
    });
  return Array.from(map.values());
};

const userSearchOptionLabel = (user) => {
  if (!user) return "";
  const nickname = String(user.nickname || user.nickName || "").trim();
  const name = String(user.name || user.fullName || "").trim();
  const email = String(user.email || "").trim();
  const phone = String(user.phone || "").trim();
  const main = nickname || name || email || phone || userOptionId(user);
  const tail = [name && name !== main ? name : "", email, phone].filter(Boolean).join(", ");
  return tail ? `${main}, ${tail}` : main;
};

const jsonPreview = (value) => {
  try {
    return JSON.stringify(value || {}, null, 2);
  } catch {
    return String(value || "");
  }
};

const clone = (value) => JSON.parse(JSON.stringify(value || {}));

const apiErrorMessage = (error, fallback = "Chưa làm được, thử lại sau.") =>
  error?.data?.message || error?.data?.error || error?.error || error?.message || fallback;

const apiErrorKey = (error, fallback = "Chưa làm được, thử lại sau.") =>
  `${error?.status || error?.originalStatus || "api"}:${apiErrorMessage(error, fallback)}`;

const getPathValue = (target, path, fallback = "") =>
  path.split(".").reduce((acc, key) => acc?.[key], target) ?? fallback;

const setPathValue = (target, path, value) => {
  const keys = path.split(".");
  let cursor = target;
  keys.slice(0, -1).forEach((key) => {
    cursor[key] = { ...(cursor[key] || {}) };
    cursor = cursor[key];
  });
  cursor[keys[keys.length - 1]] = value;
  return target;
};

const sameJson = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

const toNumber = (value) => {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
};

/* ── Khối nhỏ dùng lại ── */
function UserName({ user }) {
  if (!user) return <span className="kit-sub">Chưa đăng nhập</span>;
  const name = user.name || user.nickname || user.email || user.phone || "Chưa có tên";
  const contact = [user.email, user.phone].filter((v) => v && v !== name)[0];
  return (
    <div>
      <strong className="kit-item-name">{name}</strong>
      {contact ? <div className="kit-sub ck-wrap">{contact}</div> : null}
    </div>
  );
}

function LevelTag({ level }) {
  return <Tag tone={levelTone(level)}>Mức {level ?? 0}</Tag>;
}

function FactorTags({ factors }) {
  const items = Array.isArray(factors) ? factors : [];
  if (!items.length) return null;
  return (
    <div className="gs-tags">
      {items.map((factor) => {
        const st = FACTOR_STATUS[factor.status] || T(factor.status || "chưa rõ");
        return (
          <Tag key={factor.key} tone={st.tone}>
            {FACTOR[factor.key] || factor.key}: {st.label}
          </Tag>
        );
      })}
    </div>
  );
}

const riskReasons = (risk) =>
  (Array.isArray(risk?.signals) ? risk.signals : []).map(
    (signal) => signal.reason || RULE_LABELS[signal.key] || signal.key
  );

function EvidenceLinks({ evidence }) {
  const items = Array.isArray(evidence) ? evidence : [];
  if (!items.length) return <p className="kit-sub">Người dùng chưa gửi ảnh hay video nào.</p>;
  const kinds = { front: "mặt trước", back: "mặt sau", video: "video", image: "ảnh" };
  return (
    <div className="kit-row">
      {items.map((item, index) => (
        <Button
          // eslint-disable-next-line react/no-array-index-key
          key={`${item.url}-${index}`}
          size="small"
          variant="outlined"
          color="inherit"
          href={item.url}
          target="_blank"
          rel="noreferrer"
        >
          Xem {(FACTOR[item.factor] || item.factor || "tệp").toLowerCase()}{" "}
          {kinds[item.kind] || item.kind || index + 1}
        </Button>
      ))}
    </div>
  );
}

function Counts({ counts, map = {}, name }) {
  const rows = Object.entries(counts || {}).filter(([, count]) => Number(count || 0) > 0);
  if (!rows.length) return <p className="kit-sub">Chưa có số liệu.</p>;
  return (
    <ul className="ck-counts">
      {rows.map(([key, count]) => (
        <li key={key}>
          <span>{name ? name(key) : statusOf(map, key).label}</span>
          <b className="kit-num">{fmtNumber(count)}</b>
        </li>
      ))}
    </ul>
  );
}

function EventRows({ events, showUser = false, emptyText = "Chưa ghi nhận sự kiện nào." }) {
  if (!events?.length) return <p className="kit-sub">{emptyText}</p>;
  return (
    <ul className="gs-events">
      {events.map((event) => {
        const user = event.subjectUser || event.user;
        const where = [
          showUser && user ? user.name || user.nickname || user.email || user.phone : "",
          event.deviceName,
          event.ip ? `IP ${event.ip}` : "",
        ].filter(Boolean);
        return (
          <li key={event._id}>
            <div>
              <div className="kit-row">
                <strong>{EVENT_TYPE[event.type] || event.type}</strong>
                <StatusTag map={OUTCOME} value={event.outcome} />
                {["high", "critical"].includes(event.severity) ? (
                  <Tag tone="bad">
                    Rủi ro {statusOf(SEVERITY, event.severity).label.toLowerCase()}
                  </Tag>
                ) : null}
              </div>
              <div className="kit-sub">
                {[statusOf(CATEGORY, event.category).label, ...where].join(", ")}
              </div>
            </div>
            <span className="kit-sub kit-num" title={fmtDateTime(event.createdAt)}>
              {fmtRelative(event.createdAt)}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

function NumberSetting({ label, value, onChange, min = 0, max = 10000, hint }) {
  return (
    <TextField
      size="small"
      type="number"
      label={label}
      value={value ?? 0}
      onChange={(event) => onChange(toNumber(event.target.value))}
      inputProps={{ min, max }}
      helperText={hint}
      fullWidth
    />
  );
}

function TabLoading() {
  return (
    <div className="kit-stack" aria-busy="true">
      <Skeleton variant="rounded" height={84} />
      <Skeleton variant="rounded" height={260} />
    </div>
  );
}

function TabError({ error, text, onRetry }) {
  return (
    <Alert
      severity="error"
      action={
        <Button size="small" onClick={onRetry}>
          Tải lại
        </Button>
      }
    >
      {text} {apiErrorMessage(error, "")}
    </Alert>
  );
}

function Pager({ query, filters, onPage, unit }) {
  const totalPages = query.data?.totalPages || 1;
  return (
    <div className="kit-pager">
      <span>
        {fmtNumber(query.data?.total)} {unit}
      </span>
      {totalPages > 1 ? (
        <Pagination
          color="primary"
          page={filters.page}
          count={totalPages}
          onChange={(_, page) => onPage(page)}
        />
      ) : null}
    </div>
  );
}

/* ── Duyệt, từ chối, huỷ một lượt xác minh ── */
const RESOLVE = {
  approve: {
    title: "Duyệt lượt xác minh này?",
    text: "Người dùng vào được tài khoản ngay và thiết bị của họ được tin cậy trong thời gian đã cài đặt.",
    button: "Duyệt",
    color: "primary",
  },
  reject: {
    title: "Từ chối lượt xác minh này?",
    text: "Người dùng chưa vào được tài khoản. Hãy ghi rõ lý do để người khác trong đội biết.",
    button: "Từ chối",
    color: "error",
  },
  cancel: {
    title: "Huỷ lượt xác minh này?",
    text: "Lượt này dừng lại và không dùng được nữa. Lần đăng nhập sau hệ thống sẽ xét lại từ đầu.",
    button: "Huỷ lượt xác minh",
    color: "error",
  },
};

function ResolveDialog({ session, action, noteRequired, onClose, onConfirm, loading }) {
  const [note, setNote] = useState("");
  const copy = RESOLVE[action] || RESOLVE.cancel;
  const needNote = action === "reject" && noteRequired;
  const handleConfirm = async () => {
    try {
      await onConfirm({ id: session?._id, action, note });
      setNote("");
    } catch {
      // Thông báo lỗi đã hiện ở hàm cha.
    }
  };
  return (
    <Dialog open onClose={loading ? undefined : onClose} maxWidth="xs" fullWidth>
      <DialogTitle>{copy.title}</DialogTitle>
      <DialogContent>
        <div className="gs-gap">
          <UserName user={session?.user} />
          <p>{copy.text}</p>
          <TextField
            label={needNote ? "Lý do (bắt buộc)" : "Ghi chú"}
            value={note}
            onChange={(event) => setNote(event.target.value)}
            multiline
            minRows={3}
            fullWidth
          />
        </div>
      </DialogContent>
      <DialogActions>
        <Button variant="outlined" color="inherit" onClick={onClose} disabled={loading}>
          Quay lại
        </Button>
        <Button
          variant="contained"
          color={copy.color}
          onClick={handleConfirm}
          disabled={loading || !session?._id || (needNote && !note.trim())}
        >
          {loading ? "Đang xử lý…" : copy.button}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

function SessionDetailDialog({ session, events = [], loadingEvents, open, onClose, onResolve }) {
  if (!session) return null;
  const isOpen = OPEN_STATUSES.includes(session.status);
  const reasons = riskReasons(session.risk);
  const review = session.review || {};

  return (
    <Dialog open={open} onClose={onClose} maxWidth="md" fullWidth>
      <DialogTitle>Lượt xác minh</DialogTitle>
      <DialogContent dividers>
        <div className="kit-stack gs-facts">
          <div className="ck-top">
            <UserName user={session.user} />
            <div className="gs-tags">
              <StatusTag map={STATUS} value={session.status} />
              <LevelTag level={session.level} />
            </div>
          </div>
          {review.decision ? (
            <Alert severity="info">
              {review.reviewedBy?.name || review.reviewedBy?.email || "Quản trị viên"} đã{" "}
              {DECISION[review.decision] || review.decision} lúc {fmtDateTime(review.reviewedAt)}
              {review.note ? `. Ghi chú: ${review.note}` : "."}
            </Alert>
          ) : null}
          <div>
            <h6 className="gs-h">Vì sao phải xác minh</h6>
            {reasons.length ? (
              <ul className="ck-reasons">
                {reasons.map((reason) => (
                  <li key={reason}>{reason}</li>
                ))}
              </ul>
            ) : (
              <p className="kit-sub">Hệ thống không ghi lại dấu hiệu cụ thể.</p>
            )}
          </div>
          <div>
            <h6 className="gs-h">Các bước xác minh</h6>
            {session.factors?.length ? (
              <FactorTags factors={session.factors} />
            ) : (
              <p className="kit-sub">Chưa có bước nào.</p>
            )}
          </div>
          <div>
            <h6 className="gs-h">Ảnh và video đã gửi</h6>
            <EvidenceLinks evidence={session.evidence} />
          </div>
          <Facts
            rows={[
              ["Bắt đầu lúc", fmtDateTime(session.createdAt)],
              ["Hết hạn lúc", fmtDateTime(session.expiresAt)],
              ["Tin cậy thiết bị tới", fmtDateTime(session.trustExpiresAt)],
              ["Gửi mã qua", METHOD[session.delivery?.method] || session.delivery?.method],
              ["Nơi nhận mã", session.delivery?.targetMasked || "—"],
              ["Thiết bị", session.request?.deviceName || "Chưa rõ tên"],
              ["Địa chỉ IP", session.request?.ip || "—"],
              ["Điểm rủi ro", fmtNumber(session.risk?.score)],
            ]}
          />
          <div>
            <h6 className="gs-h">Diễn biến liên quan</h6>
            {loadingEvents ? (
              <LinearProgress />
            ) : (
              <EventRows events={(events || []).slice(0, 30)} />
            )}
          </div>
          <Fold>
            <div className="gs-gap">
              <Facts
                rows={[
                  ["Mã lượt xác minh", session._id],
                  ["Mã thiết bị", session.request?.deviceId || "—"],
                  ["Lý do yêu cầu", session.request?.reason || "—"],
                  ["Điểm trước khi giảm", fmtNumber(session.risk?.rawScore ?? session.risk?.score)],
                  [
                    "Độ chắc chắn",
                    CONFIDENCE[session.risk?.confidence] || session.risk?.confidence || "Thấp",
                  ],
                ]}
              />
              <h6 className="gs-h">Số lần ghi nhận</h6>
              <pre className="gs-pre">{jsonPreview(session.risk?.counters)}</pre>
              <h6 className="gs-h">Điểm được giảm</h6>
              <pre className="gs-pre">{jsonPreview(session.risk?.dampeners)}</pre>
            </div>
          </Fold>
        </div>
      </DialogContent>
      <DialogActions>
        <Button variant="outlined" color="inherit" onClick={onClose}>
          Đóng
        </Button>
        {isOpen ? (
          <>
            <Button color="error" onClick={() => onResolve(session, "cancel")}>
              Huỷ lượt này
            </Button>
            <Button variant="outlined" color="error" onClick={() => onResolve(session, "reject")}>
              Từ chối
            </Button>
            <Button variant="contained" onClick={() => onResolve(session, "approve")}>
              Duyệt
            </Button>
          </>
        ) : null}
      </DialogActions>
    </Dialog>
  );
}

/* ── Một dòng lượt xác minh, dùng ở tổng quan, danh sách và tra cứu ── */
function SessionRow({ session, onOpenDetail, onResolve, resolving }) {
  const isOpen = OPEN_STATUSES.includes(session.status);
  const reasons = riskReasons(session.risk);
  return (
    <li className="kit-item ck-session">
      <div>
        <UserName user={session.user} />
        <div className="kit-sub" title={fmtDateTime(session.createdAt)}>
          {session.createdAt ? fmtRelative(session.createdAt) : null}
        </div>
      </div>
      <div className="gs-tags">
        <StatusTag map={STATUS} value={session.status} />
        <LevelTag level={session.level} />
      </div>
      <div className="ck-why">
        <div>{reasons[0] || "Không ghi lại dấu hiệu cụ thể"}</div>
        <div className="kit-sub">
          Điểm rủi ro {fmtNumber(session.risk?.score)}
          {reasons.length > 1 ? `, thêm ${reasons.length - 1} dấu hiệu khác` : ""}
          {session.request?.ip ? `, IP ${session.request.ip}` : ""}
        </div>
      </div>
      <div className="ck-do">
        <Button
          size="small"
          variant="outlined"
          color="inherit"
          onClick={() => onOpenDetail(session)}
        >
          {session.status === "review_required" ? "Xem và duyệt" : "Xem"}
        </Button>
        {isOpen && onResolve ? (
          <MoreMenu
            label="Xử lý nhanh lượt này"
            items={[
              {
                label: "Duyệt",
                hint: "Cho người dùng vào tài khoản",
                icon: "check_circle",
                disabled: resolving,
                onClick: () => onResolve(session, "approve"),
              },
              "-",
              {
                label: "Từ chối",
                icon: "block",
                danger: true,
                disabled: resolving,
                onClick: () => onResolve(session, "reject"),
              },
              {
                label: "Huỷ lượt này",
                icon: "cancel",
                danger: true,
                disabled: resolving,
                onClick: () => onResolve(session, "cancel"),
              },
            ]}
          />
        ) : null}
      </div>
    </li>
  );
}

function OverviewTab({ query, days, onOpenSessions, onOpenDetail, onResolve, resolving, onTab }) {
  if (query.isLoading) return <TabLoading />;
  if (query.error) {
    return (
      <TabError
        error={query.error}
        text="Chưa tải được phần tổng quan."
        onRetry={() => query.refetch()}
      />
    );
  }
  const overview = query.data;
  const summary = overview?.summary || {};
  const off = overview?.policy && overview.policy.enabled === false;
  const review = Number(summary.reviewRequiredSessions || 0);
  const latest = overview?.latestReviewSessions || [];

  let verdict = (
    <Verdict
      tone="good"
      title="Không có lượt xác minh nào chờ duyệt"
      text="Hệ thống đang tự yêu cầu xác minh khi thấy đăng nhập bất thường."
    />
  );
  if (off) {
    verdict = (
      <Verdict
        tone="bad"
        title="Xác minh khi đăng nhập lạ đang tắt"
        text="Tài khoản bị đăng nhập bất thường sẽ không được hỏi thêm mã hay giấy tờ."
        end={
          <Button variant="outlined" color="inherit" onClick={() => onTab("settings")}>
            Mở cài đặt
          </Button>
        }
      />
    );
  } else if (review) {
    verdict = (
      <Verdict
        tone="warn"
        title={`${fmtNumber(review)} lượt xác minh đang chờ bạn duyệt`}
        text="Những người này chưa vào được tài khoản cho tới khi được duyệt."
        end={
          <Button variant="contained" onClick={() => onOpenSessions({ status: "review_required" })}>
            Duyệt ngay
          </Button>
        }
      />
    );
  }

  return (
    <>
      {verdict}
      <Stats
        items={[
          {
            label: "Cần duyệt",
            value: fmtNumber(review),
            note: "Chờ quản trị viên",
            tone: review ? "warn" : undefined,
            onClick: () => onOpenSessions({ status: "review_required" }),
          },
          {
            label: "Chờ người dùng",
            value: fmtNumber(summary.pendingSessions),
            note: "Chưa làm xong các bước",
            onClick: () => onOpenSessions({ status: "pending" }),
          },
          {
            label: "Tổng lượt xác minh",
            value: fmtNumber(summary.totalSessions),
            note: `${fmtNumber(summary.passRate)}% đã qua`,
            onClick: () => onOpenSessions({ status: "" }),
          },
          {
            label: "Dấu hiệu ghi nhận",
            value: fmtNumber(summary.totalEvents),
            note: `${fmtNumber(summary.level3Sessions)} lượt ở mức 3`,
            onClick: () => onTab("events"),
          },
        ]}
      />
      <Section flush title="Lượt mới cần xử lý">
        {latest.length ? (
          <ul className="kit-list">
            {latest.map((session) => (
              <SessionRow
                key={session._id}
                session={session}
                onOpenDetail={onOpenDetail}
                onResolve={onResolve}
                resolving={resolving}
              />
            ))}
          </ul>
        ) : (
          <Empty icon="verified_user" title="Không có lượt nào cần xử lý" />
        )}
      </Section>
      <div className="kit-cols">
        <Section title="Dấu hiệu gặp nhiều nhất">
          {overview?.topSignals?.length ? (
            <ul className="ck-counts">
              {overview.topSignals.map((signal) => (
                <li key={signal.key}>
                  <span>{signal.reason || RULE_LABELS[signal.key] || signal.key}</span>
                  <b className="kit-num">{fmtNumber(signal.count)}</b>
                </li>
              ))}
            </ul>
          ) : (
            <p className="kit-sub">Chưa có dấu hiệu nào trong khoảng thời gian này.</p>
          )}
        </Section>
        <Section title="Sự kiện mới nhất">
          <EventRows events={(overview?.recentEvents || []).slice(0, 6)} showUser />
          {overview?.recentEvents?.length ? (
            <button type="button" className="kit-link" onClick={() => onTab("events")}>
              Xem toàn bộ nhật ký
            </button>
          ) : null}
        </Section>
      </div>
      <Section className="gs-foldcard">
        <Fold title={`Phân loại chi tiết trong ${days === 1 ? "24 giờ" : `${days} ngày`}`}>
          <div className="kit-cols">
            <div>
              <h6 className="gs-h">Kết quả lượt xác minh</h6>
              <Counts counts={overview?.statusCounts} map={STATUS} />
            </div>
            <div>
              <h6 className="gs-h">Mức xác minh</h6>
              <Counts
                counts={overview?.levelCounts}
                name={(key) => `Mức ${String(key).replace(/\D/g, "")}`}
              />
            </div>
            <div>
              <h6 className="gs-h">Gửi mã qua</h6>
              <Counts counts={overview?.deliveryCounts} name={(key) => METHOD[key] || key} />
            </div>
            <div>
              <h6 className="gs-h">Loại sự kiện</h6>
              <Counts counts={overview?.eventCategoryCounts} map={CATEGORY} />
            </div>
            <div>
              <h6 className="gs-h">Kết quả sự kiện</h6>
              <Counts counts={overview?.eventOutcomeCounts} map={OUTCOME} />
            </div>
            <div>
              <h6 className="gs-h">Mức rủi ro</h6>
              <Counts counts={overview?.eventSeverityCounts} map={SEVERITY} />
            </div>
            <div>
              <h6 className="gs-h">Điểm rủi ro</h6>
              <ul className="ck-counts">
                <li>
                  <span>Trung bình</span>
                  <b className="kit-num">{fmtNumber(summary.avgRiskScore)}</b>
                </li>
                <li>
                  <span>Cao nhất</span>
                  <b className="kit-num">{fmtNumber(summary.maxRiskScore)}</b>
                </li>
              </ul>
            </div>
          </div>
        </Fold>
      </Section>
    </>
  );
}

function SessionsTab({ query, filters, onFilter, onPage, onOpenDetail, onResolve, resolving }) {
  const sessions = query.data?.sessions || [];
  const filtering = Boolean(filters.q || filters.status || filters.level || filters.deliveryMethod);
  let body;
  if (query.error) {
    body = (
      <div className="kit-card-body">
        <TabError
          error={query.error}
          text="Chưa tải được các lượt xác minh."
          onRetry={() => query.refetch()}
        />
      </div>
    );
  } else if (!query.data) {
    body = (
      <div className="kit-card-body">
        <TabLoading />
      </div>
    );
  } else if (!sessions.length) {
    body = (
      <Empty
        icon={filtering ? "search_off" : "verified_user"}
        title={filtering ? "Không có lượt nào khớp" : "Chưa có lượt xác minh nào"}
        text={
          filtering
            ? "Thử bỏ bớt điều kiện lọc hoặc chọn khoảng thời gian dài hơn."
            : "Khi có đăng nhập bất thường, lượt xác minh sẽ hiện ở đây."
        }
      />
    );
  } else {
    body = (
      <>
        <ul className="kit-list" style={{ opacity: query.isFetching ? 0.6 : 1 }}>
          {sessions.map((session) => (
            <SessionRow
              key={session._id}
              session={session}
              onOpenDetail={onOpenDetail}
              onResolve={onResolve}
              resolving={resolving}
            />
          ))}
        </ul>
        <Pager query={query} filters={filters} onPage={onPage} unit="lượt xác minh" />
      </>
    );
  }
  return (
    <>
      <FilterBar
        onClear={
          filtering
            ? () => ["q", "status", "level", "deliveryMethod"].forEach((key) => onFilter(key, ""))
            : undefined
        }
      >
        <SearchBox
          value={filters.q}
          onChange={(value) => onFilter("q", value)}
          placeholder="Tìm người dùng, IP, thiết bị"
        />
        <Pick
          label="Trạng thái"
          value={filters.status}
          onChange={(value) => onFilter("status", value)}
          options={STATUS_OPTIONS}
        />
        <Pick
          label="Mức"
          value={filters.level}
          onChange={(value) => onFilter("level", value)}
          options={LEVEL_OPTIONS}
        />
        <Pick
          label="Gửi mã qua"
          value={filters.deliveryMethod}
          onChange={(value) => onFilter("deliveryMethod", value)}
          options={[
            { value: "", label: "Tất cả" },
            { value: "email_otp", label: "Email" },
            { value: "zalo_otp", label: "Điện thoại" },
          ]}
        />
        <Pick
          label="Mỗi trang"
          value={filters.pageSize}
          onChange={(value) => onFilter("pageSize", Number(value))}
          options={pageSizes(20)}
        />
      </FilterBar>
      <Section flush className="tl-card">
        {body}
      </Section>
    </>
  );
}

function EventItem({ event }) {
  const user = event.subjectUser || event.user;
  return (
    <li className="kit-item ck-event">
      <div>
        <strong className="kit-item-name">{EVENT_TYPE[event.type] || event.type}</strong>
        <div className="kit-sub">{statusOf(CATEGORY, event.category).label}</div>
      </div>
      <div className="gs-tags">
        <StatusTag map={OUTCOME} value={event.outcome} />
        <Tag tone={statusOf(SEVERITY, event.severity).tone}>
          Rủi ro {statusOf(SEVERITY, event.severity).label.toLowerCase()}
        </Tag>
      </div>
      <div>
        <UserName user={user} />
        <div className="kit-sub ck-wrap">
          {[event.deviceName, event.ip ? `IP ${event.ip}` : ""].filter(Boolean).join(", ")}
        </div>
      </div>
      <div className="kit-sub kit-num">{fmtDateTime(event.createdAt)}</div>
      <div className="ck-fold">
        <Fold title="Chi tiết kỹ thuật">
          <div className="gs-gap">
            <Facts
              rows={[
                ["Mã sự kiện", event._id],
                ["Loại", event.type],
                [
                  "Địa chỉ gọi",
                  [event.method, event.path || event.routeGroup].filter(Boolean).join(" ") || "—",
                ],
                ["Mã thiết bị", event.deviceId || "—"],
                ["Trọng số", fmtNumber(event.weight)],
              ]}
            />
            <pre className="gs-pre">{jsonPreview(event.metadata)}</pre>
          </div>
        </Fold>
      </div>
    </li>
  );
}

function EventsTab({ query, filters, onFilter, onPage }) {
  const events = query.data?.events || [];
  const filtering = Boolean(filters.q || filters.category || filters.outcome || filters.severity);
  let body;
  if (query.error) {
    body = (
      <div className="kit-card-body">
        <TabError
          error={query.error}
          text="Chưa tải được nhật ký an ninh."
          onRetry={() => query.refetch()}
        />
      </div>
    );
  } else if (!query.data) {
    body = (
      <div className="kit-card-body">
        <TabLoading />
      </div>
    );
  } else if (!events.length) {
    body = (
      <Empty
        icon={filtering ? "search_off" : "history"}
        title={filtering ? "Không có sự kiện nào khớp" : "Chưa ghi nhận sự kiện nào"}
        text="Thử chọn khoảng thời gian dài hơn hoặc bỏ bớt điều kiện lọc."
      />
    );
  } else {
    body = (
      <>
        <ul className="kit-list" style={{ opacity: query.isFetching ? 0.6 : 1 }}>
          {events.map((event) => (
            <EventItem key={event._id} event={event} />
          ))}
        </ul>
        <Pager query={query} filters={filters} onPage={onPage} unit="sự kiện" />
      </>
    );
  }
  return (
    <>
      <FilterBar
        onClear={
          filtering
            ? () => ["q", "category", "outcome", "severity"].forEach((key) => onFilter(key, ""))
            : undefined
        }
      >
        <SearchBox
          value={filters.q}
          onChange={(value) => onFilter("q", value)}
          placeholder="Tìm người dùng, IP, địa chỉ"
        />
        <Pick
          label="Loại"
          value={filters.category}
          onChange={(value) => onFilter("category", value)}
          options={CATEGORY_OPTIONS}
        />
        <Pick
          label="Kết quả"
          value={filters.outcome}
          onChange={(value) => onFilter("outcome", value)}
          options={OUTCOME_OPTIONS}
        />
        <Pick
          label="Rủi ro"
          value={filters.severity}
          onChange={(value) => onFilter("severity", value)}
          options={SEVERITY_OPTIONS}
        />
        <Pick
          label="Mỗi trang"
          value={filters.pageSize}
          onChange={(value) => onFilter("pageSize", Number(value))}
          options={pageSizes(30)}
        />
      </FilterBar>
      <Section flush className="tl-card">
        {body}
      </Section>
    </>
  );
}

function ManualCheckpointTab({
  query,
  filters,
  onFilter,
  onPage,
  onCreate,
  onCancel,
  onUnlock,
  creating,
  cancelling,
  unlocking,
}) {
  const userSearchTimerRef = useRef(null);
  const [searchUsers, userSearchQuery] = useLazySearchCheckpointUsersQuery();
  const [selectedUser, setSelectedUser] = useState(null);
  const [userOptions, setUserOptions] = useState([]);
  const [form, setForm] = useState({
    userId: "",
    identifier: "",
    level: 1,
    expiresInHours: 72,
    reason: "",
    note: "",
  });
  const [message, setMessage] = useState("");

  const mandates = query.data?.mandates || [];
  const searchResults = userSearchQuery.data?.users || [];

  const updateForm = (key, value) => setForm((current) => ({ ...current, [key]: value }));

  useEffect(() => {
    setUserOptions((current) =>
      mergeUserOptions(selectedUser ? [selectedUser] : [], current, searchResults)
    );
  }, [searchResults, selectedUser]);

  useEffect(
    () => () => {
      if (userSearchTimerRef.current) {
        clearTimeout(userSearchTimerRef.current);
      }
    },
    []
  );

  useEffect(() => {
    if (userSearchQuery.error) {
      toast.error(apiErrorMessage(userSearchQuery.error, "Chưa tìm được người dùng, thử lại sau."));
    }
  }, [userSearchQuery.error]);

  const handleUserSearchInput = (value) => {
    updateForm("identifier", value);
    if (selectedUser && value !== userSearchOptionLabel(selectedUser)) {
      setSelectedUser(null);
      updateForm("userId", "");
    }

    const keyword = String(value || "").trim();
    if (userSearchTimerRef.current) {
      clearTimeout(userSearchTimerRef.current);
      userSearchTimerRef.current = null;
    }
    if (keyword.length < 2) return;

    userSearchTimerRef.current = setTimeout(() => {
      searchUsers({ q: keyword, limit: 12 });
    }, 250);
  };

  const handleUserSelect = (_, user) => {
    setSelectedUser(user || null);
    setForm((current) => ({
      ...current,
      userId: userOptionId(user),
      identifier: user ? userSearchOptionLabel(user) : "",
    }));
  };

  const handleCreate = async () => {
    setMessage("");
    const userId = userOptionId(selectedUser) || String(form.userId || "").trim();
    try {
      const result = await onCreate({
        ...form,
        userId: userId || undefined,
        identifier: userId ? "" : String(form.identifier || "").trim(),
      });
      if (result?.mandate) {
        setSelectedUser(null);
        setUserOptions([]);
        setMessage(
          "Đã đặt yêu cầu xác minh. Nếu người này đang mở web, họ sẽ được chuyển sang trang xác minh trong ít phút."
        );
        setForm((current) => ({
          ...current,
          userId: "",
          identifier: "",
          reason: "",
          note: "",
        }));
      }
    } catch {
      // Toast đã được hiển thị ở handler cha.
    }
  };

  const handleUnlock = async () => {
    setMessage("");
    const userId = userOptionId(selectedUser) || String(form.userId || "").trim();
    try {
      const result = await onUnlock({
        userId: userId || undefined,
        identifier: userId ? "" : String(form.identifier || "").trim(),
        note: String(form.note || "").trim(),
      });
      if (result?.ok) {
        setSelectedUser(null);
        setUserOptions([]);
        setMessage(
          result.unlocked
            ? "Đã mở khoá. Người này dùng tiếp được ngay khi trang của họ tự cập nhật."
            : "Người này hiện không bị yêu cầu xác minh nên không có gì để mở."
        );
        setForm((current) => ({
          ...current,
          userId: "",
          identifier: "",
          note: "",
        }));
      }
    } catch {
      // Toast đã được hiển thị ở handler cha.
    }
  };

  const askCancel = async (mandate) => {
    const who = mandate.user?.name || mandate.user?.email || mandate.user?.phone || "người này";
    const ok = await confirmDialog({
      title: "Huỷ yêu cầu xác minh?",
      text: `${who} sẽ đăng nhập bình thường, không phải xác minh theo yêu cầu này nữa.`,
      confirm: "Huỷ yêu cầu",
      cancel: "Giữ lại",
      danger: true,
    });
    if (!ok) return;
    onCancel({ id: mandate._id, note: "Admin huỷ manual checkpoint" }).catch(() => {});
  };

  const filtering = Boolean(filters.q || filters.status !== "active" || filters.level);
  let list;
  if (query.error) {
    list = (
      <div className="kit-card-body">
        <TabError
          error={query.error}
          text="Chưa tải được các yêu cầu đặt thủ công."
          onRetry={() => query.refetch()}
        />
      </div>
    );
  } else if (!query.data) {
    list = (
      <div className="kit-card-body">
        <TabLoading />
      </div>
    );
  } else if (!mandates.length) {
    list = (
      <Empty
        icon="fact_check"
        title={filtering ? "Không có yêu cầu nào khớp" : "Không có yêu cầu nào đang áp dụng"}
      />
    );
  } else {
    list = (
      <>
        <ul className="kit-list" style={{ opacity: query.isFetching ? 0.6 : 1 }}>
          {mandates.map((mandate) => (
            <li className="kit-item ck-session" key={mandate._id}>
              <div>
                <UserName user={mandate.user} />
                <div className="kit-sub">Đặt lúc {fmtDateTime(mandate.createdAt)}</div>
              </div>
              <div className="gs-tags">
                <StatusTag map={MANDATE_STATUS} value={mandate.status} />
                <LevelTag level={mandate.level} />
              </div>
              <div className="ck-why">
                <div>{mandate.reason || "Không ghi lý do"}</div>
                <div className="kit-sub">
                  Hết hạn {fmtDateTime(mandate.expiresAt)}
                  {mandate.createdBy
                    ? `, đặt bởi ${mandate.createdBy.name || mandate.createdBy.email}`
                    : ""}
                </div>
                {mandate.consumedBySession ? (
                  <div className="kit-sub">
                    Mã lượt xác minh <span className="gs-code">{mandate.consumedBySession}</span>
                  </div>
                ) : null}
              </div>
              <div className="ck-do">
                {mandate.status === "active" ? (
                  <Button
                    size="small"
                    color="error"
                    variant="outlined"
                    disabled={cancelling}
                    onClick={() => askCancel(mandate)}
                  >
                    Huỷ yêu cầu
                  </Button>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
        <Pager query={query} filters={filters} onPage={onPage} unit="yêu cầu" />
      </>
    );
  }

  return (
    <>
      {message ? <Alert severity="success">{message}</Alert> : null}
      <Section
        title="Yêu cầu một người xác minh, hoặc mở khoá cho họ"
        desc="Dùng khi nghi tài khoản bị chiếm, hoặc khi người dùng thật bị kẹt ở bước xác minh."
      >
        <div className="gs-gap">
          <Autocomplete
            size="small"
            options={userOptions}
            value={selectedUser}
            inputValue={form.identifier}
            loading={userSearchQuery.isFetching}
            onChange={handleUserSelect}
            onInputChange={(_, value, reason) => {
              if (reason === "input") handleUserSearchInput(value);
              if (reason === "clear") handleUserSelect(null, null);
            }}
            getOptionLabel={userSearchOptionLabel}
            isOptionEqualToValue={(option, value) => userOptionId(option) === userOptionId(value)}
            filterOptions={(list_) => list_}
            noOptionsText="Không thấy người dùng nào"
            loadingText="Đang tìm…"
            renderOption={(props, option) => {
              const { key, ...rest } = props;
              return (
                // eslint-disable-next-line react/jsx-props-no-spreading
                <li key={key} {...rest}>
                  <UserName user={option} />
                </li>
              );
            }}
            renderInput={(params) => (
              <TextField
                // eslint-disable-next-line react/jsx-props-no-spreading
                {...params}
                label="Người dùng"
                placeholder="Tên, biệt danh, email, số điện thoại"
                helperText={selectedUser ? "Đã chọn người này." : "Gõ ít nhất 2 chữ rồi chọn."}
                fullWidth
              />
            )}
          />
          <div className="ck-form">
            <TextField
              select
              size="small"
              label="Phải xác minh những gì"
              value={form.level}
              onChange={(event) => updateForm("level", Number(event.target.value))}
              fullWidth
            >
              {[1, 2, 3].map((n) => (
                <MenuItem key={n} value={n}>
                  {LEVEL_NOTE[n]}
                </MenuItem>
              ))}
            </TextField>
            <NumberSetting
              label="Yêu cầu có hiệu lực (giờ)"
              value={form.expiresInHours}
              min={1}
              max={720}
              onChange={(value) => updateForm("expiresInHours", value)}
            />
          </div>
          <TextField
            size="small"
            label="Lý do người dùng nhìn thấy"
            value={form.reason}
            onChange={(event) => updateForm("reason", event.target.value)}
            fullWidth
          />
          <TextField
            size="small"
            label="Ghi chú nội bộ"
            value={form.note}
            onChange={(event) => updateForm("note", event.target.value)}
            multiline
            minRows={2}
            fullWidth
          />
          <div className="kit-row">
            <Button
              variant="contained"
              onClick={handleCreate}
              disabled={creating || !form.identifier.trim()}
            >
              {creating ? "Đang đặt…" : "Yêu cầu xác minh"}
            </Button>
            <Button
              variant="outlined"
              color="inherit"
              onClick={handleUnlock}
              disabled={unlocking || !form.identifier.trim()}
            >
              {unlocking ? "Đang mở…" : "Mở khoá cho người này"}
            </Button>
          </div>
        </div>
      </Section>
      <FilterBar
        onClear={
          filtering
            ? () => {
                onFilter("q", "");
                onFilter("status", "active");
                onFilter("level", "");
              }
            : undefined
        }
      >
        <SearchBox
          value={filters.q}
          onChange={(value) => onFilter("q", value)}
          placeholder="Tìm người dùng, lý do"
        />
        <Pick
          label="Trạng thái"
          value={filters.status}
          onChange={(value) => onFilter("status", value)}
          options={MANDATE_STATUS_OPTIONS}
        />
        <Pick
          label="Mức"
          value={filters.level}
          onChange={(value) => onFilter("level", value)}
          options={LEVEL_OPTIONS}
        />
        <Pick
          label="Mỗi trang"
          value={filters.pageSize}
          onChange={(value) => onFilter("pageSize", Number(value))}
          options={pageSizes(20)}
        />
      </FilterBar>
      <Section flush className="tl-card">
        {list}
      </Section>
    </>
  );
}

/* ── Thanh lưu ở cuối phần cài đặt ── */
function SaveBar({ dirty, saving, onSave, children, label }) {
  return (
    <div className="ck-save">
      <span className="kit-sub">{dirty ? "Có thay đổi chưa lưu." : "Chưa có thay đổi nào."}</span>
      <div className="kit-row">
        {children}
        <Button variant="contained" onClick={onSave} disabled={saving || !dirty}>
          {saving ? "Đang lưu…" : label}
        </Button>
      </div>
    </div>
  );
}

function SettingsTab({ settingsResponse, loading, error, onRetry, onSave, saving }) {
  const [draft, setDraft] = useState(null);

  useEffect(() => {
    if (settingsResponse?.settings) setDraft(clone(settingsResponse.settings));
  }, [settingsResponse]);

  const setValue = (path, value) => {
    setDraft((current) => setPathValue(clone(current), path, value));
  };

  const handleReset = () => {
    if (!settingsResponse?.defaults) return;
    setDraft(clone(settingsResponse.defaults));
    toast.info("Đã điền giá trị mặc định, bấm Lưu quy tắc để áp dụng");
  };

  const handleSave = async () => {
    if (draft.enabled === false && settingsResponse?.settings?.enabled !== false) {
      const ok = await confirmDialog({
        title: "Tắt xác minh khi đăng nhập lạ?",
        text: "Tài khoản bị đăng nhập bất thường sẽ không được hỏi thêm mã hay giấy tờ. Bật lại lúc nào cũng được.",
        confirm: "Tắt và lưu",
        danger: true,
      });
      if (!ok) return;
    }
    try {
      await onSave(draft);
      toast.success("Đã lưu quy tắc xác minh");
    } catch {
      // Thông báo lỗi đã hiện ở hàm cha.
    }
  };

  if (loading) return <TabLoading />;
  if (error) return <TabError error={error} text="Chưa tải được cài đặt." onRetry={onRetry} />;
  if (!draft) return <Empty icon="settings" title="Chưa có cài đặt nào" />;

  const num = (label, path, min, max, hint) => (
    <NumberSetting
      key={path}
      label={label}
      hint={hint}
      value={getPathValue(draft, path, 0)}
      min={min}
      max={max}
      onChange={(value) => setValue(path, value)}
    />
  );

  return (
    <>
      <Section title="Bật tắt">
        <SwitchRow
          label="Yêu cầu xác minh khi đăng nhập lạ"
          hint="Tắt thì không ai bị hỏi thêm mã hay giấy tờ, kể cả khi có dấu hiệu bất thường."
          checked={draft.enabled !== false}
          onChange={(value) => setValue("enabled", value)}
        />
        <SwitchRow
          label="Miễn cho quản trị viên và trọng tài"
          hint="Để họ không bị chặn giữa lúc đang điều hành giải."
          checked={draft.roleBypassEnabled !== false}
          onChange={(value) => setValue("roleBypassEnabled", value)}
        />
        <SwitchRow
          label="Bắt buộc ghi lý do khi từ chối"
          hint="Người duyệt phải viết lý do trước khi từ chối một lượt xác minh."
          checked={draft.review?.requireNoteOnReject !== false}
          onChange={(value) => setValue("review.requireNoteOnReject", value)}
        />
      </Section>
      <Section
        title="Thời gian và số lần"
        desc="Áp dụng cho các lượt xác minh mới và lần gửi mã tiếp theo."
      >
        <div className="ck-form">
          {num("Thời gian để xác minh (phút)", "sessionTtlMinutes", 5, 240)}
          {num("Mã có hiệu lực (phút)", "codeTtlMinutes", 1, 60)}
          {num("Chờ trước khi gửi lại mã (giây)", "resendCooldownSeconds", 10, 600)}
          {num("Số lần nhập sai tối đa", "maxAttempts", 1, 20)}
          {num("Tin cậy thiết bị sau khi qua (ngày)", "trustDays", 1, 365)}
          {num(
            "Quản trị phải duyệt từ mức",
            "manualReviewLevel",
            1,
            4,
            "Đặt 4 để không cần duyệt."
          )}
          {num("Gia hạn thêm sau khi duyệt (phút)", "review.extendPendingMinutesOnApprove", 1, 120)}
        </div>
      </Section>
      <Section
        title="Bao nhiêu điểm thì phải xác minh"
        desc="Mỗi dấu hiệu bất thường cộng thêm điểm. Đủ điểm và đủ số dấu hiệu khác nhau thì mới bị yêu cầu, để tránh làm phiền người dùng thật."
      >
        <div className="ck-form">
          {num("Điểm lên mức 1", "thresholds.level1Score", 0, 200, "Nhập mã.")}
          {num("Điểm lên mức 2", "thresholds.level2Score", 0, 200, "Thêm ảnh căn cước.")}
          {num("Điểm lên mức 3", "thresholds.level3Score", 0, 240, "Thêm video khuôn mặt.")}
          {num("Số dấu hiệu tối thiểu, mức 1", "thresholds.minSignalsForLevel1", 1, 12)}
          {num("Số loại dấu hiệu tối thiểu, mức 2", "thresholds.minCategoriesForLevel2", 1, 12)}
          {num("Số loại dấu hiệu tối thiểu, mức 3", "thresholds.minCategoriesForLevel3", 1, 12)}
        </div>
        <div className="ck-gap">
          <h6 className="gs-h">Dấu hiệu nặng</h6>
          <p className="kit-sub">
            Đạt số lần này thì tính là dấu hiệu nặng, đủ để tự yêu cầu xác minh.
          </p>
        </div>
        <div className="ck-form">
          {Object.keys(draft.hardSignals || {}).map((key) =>
            num(RULE_LABELS[key] || key, `hardSignals.${key}`, 0, 1000)
          )}
        </div>
      </Section>
      <Section title="Dấu hiệu làm tăng điểm rủi ro">
        <ul className="ck-rules">
          {Object.entries(draft.rules || {}).map(([key, rule]) => (
            <li key={key}>
              <SwitchRow
                label={RULE_LABELS[key] || key}
                hint={`${statusOf(CATEGORY, rule.category || "system").label}, tính ${
                  WINDOW[rule.window] || rule.window || "mọi lúc"
                }. Từ ${fmtNumber(rule.threshold)} lần thì cộng ${fmtNumber(rule.points)} điểm.`}
                checked={rule.enabled !== false}
                onChange={(value) => setValue(`rules.${key}.enabled`, value)}
              />
              <Fold title="Sửa con số và lý do">
                <div className="gs-gap">
                  <div className="ck-form">
                    {num("Từ số lần", `rules.${key}.threshold`, 0, 10000)}
                    {num("Cộng điểm", `rules.${key}.points`, -200, 240)}
                    {num("Gợi ý mức", `rules.${key}.levelHint`, 1, 3)}
                  </div>
                  <TextField
                    size="small"
                    label="Lý do hiện cho người duyệt"
                    value={rule.reason || ""}
                    onChange={(event) => setValue(`rules.${key}.reason`, event.target.value)}
                    fullWidth
                  />
                </div>
              </Fold>
            </li>
          ))}
        </ul>
      </Section>
      <Section
        title="Điều kiện được giảm điểm"
        desc="Giúp người dùng quen thuộc ít bị hỏi xác minh nhầm."
      >
        <ul className="ck-rules">
          {Object.entries(draft.dampeners || {}).map(([key, item]) => (
            <li key={key}>
              <SwitchRow
                label={DAMPENER_LABELS[key] || key}
                hint={`Giảm ${fmtNumber(Math.abs(Number(item.points) || 0))} điểm.`}
                checked={item.enabled !== false}
                onChange={(value) => setValue(`dampeners.${key}.enabled`, value)}
              />
              <Fold title="Sửa con số và lý do">
                <div className="gs-gap">
                  <div className="ck-form">
                    {num(DAMPENER_UNIT[key] || "Từ", `dampeners.${key}.threshold`, 0, 10000)}
                    {num("Điểm (số âm để giảm)", `dampeners.${key}.points`, -200, 0)}
                  </div>
                  <TextField
                    size="small"
                    label="Lý do hiện cho người duyệt"
                    value={item.reason || ""}
                    onChange={(event) => setValue(`dampeners.${key}.reason`, event.target.value)}
                    fullWidth
                  />
                </div>
              </Fold>
            </li>
          ))}
        </ul>
      </Section>
      <SaveBar
        dirty={!sameJson(draft, settingsResponse?.settings)}
        saving={saving}
        onSave={handleSave}
        label="Lưu quy tắc"
      >
        <Button variant="outlined" color="inherit" onClick={handleReset}>
          Điền giá trị mặc định
        </Button>
      </SaveBar>
    </>
  );
}

function AllowlistTab({ settingsResponse, loading, error, onRetry, onSave, saving }) {
  const [allowlist, setAllowlist] = useState(null);
  const [group, setGroup] = useState("users");
  const [value, setValue] = useState("");
  const [reason, setReason] = useState("");
  const [expiresAt, setExpiresAt] = useState("");

  useEffect(() => {
    if (settingsResponse?.settings?.allowlist) {
      setAllowlist(clone(settingsResponse.settings.allowlist));
    }
  }, [settingsResponse]);

  const addEntry = (event) => {
    event.preventDefault();
    const clean = value.trim();
    if (!clean) return;
    setAllowlist((current) => ({
      ...(current || {}),
      [group]: [
        ...(current?.[group] || []),
        {
          value: clean,
          reason: reason.trim(),
          expiresAt: expiresAt ? new Date(expiresAt).toISOString() : null,
          createdAt: new Date().toISOString(),
        },
      ],
    }));
    setValue("");
    setReason("");
    setExpiresAt("");
  };

  const removeEntry = (targetGroup, index) => {
    setAllowlist((current) => ({
      ...(current || {}),
      [targetGroup]: (current?.[targetGroup] || []).filter((_, idx) => idx !== index),
    }));
  };

  const handleSave = async () => {
    try {
      await onSave({ allowlist });
      toast.success("Đã lưu danh sách miễn xác minh");
    } catch {
      // Thông báo lỗi đã hiện ở hàm cha.
    }
  };

  if (loading) return <TabLoading />;
  if (error) {
    return <TabError error={error} text="Chưa tải được danh sách miễn." onRetry={onRetry} />;
  }
  if (!allowlist) return <Empty icon="playlist_add_check" title="Chưa có danh sách miễn" />;

  const rows = ALLOWLIST_GROUPS.flatMap(([key, label]) =>
    (allowlist[key] || []).map((entry, index) => ({ key, label, entry, index }))
  );
  return (
    <>
      <Section
        title="Ai không phải xác minh"
        desc="Chỉ thêm khi đã chắc là người thật bị hỏi nhầm. Nên ghi lý do và đặt ngày hết hạn."
      >
        <SwitchRow
          label="Áp dụng danh sách miễn"
          hint="Tắt thì mọi người trong danh sách lại bị xét như bình thường."
          checked={allowlist.enabled !== false}
          onChange={(on) => setAllowlist((current) => ({ ...(current || {}), enabled: on }))}
        />
        <form className="ck-form ck-add" onSubmit={addEntry}>
          <TextField
            select
            size="small"
            label="Miễn theo"
            value={group}
            onChange={(event) => setGroup(event.target.value)}
            fullWidth
          >
            {ALLOWLIST_GROUPS.map(([key, label]) => (
              <MenuItem key={key} value={key}>
                {label}
              </MenuItem>
            ))}
          </TextField>
          <TextField
            size="small"
            label={ALLOWLIST_GROUPS.find(([key]) => key === group)[1]}
            value={value}
            onChange={(event) => setValue(event.target.value)}
            fullWidth
          />
          <TextField
            size="small"
            label="Lý do"
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            fullWidth
          />
          <TextField
            size="small"
            type="datetime-local"
            label="Hết hạn"
            value={expiresAt}
            onChange={(event) => setExpiresAt(event.target.value)}
            InputLabelProps={{ shrink: true }}
            helperText="Để trống nếu không giới hạn."
            fullWidth
          />
          <Button type="submit" variant="outlined" color="inherit" disabled={!value.trim()}>
            Thêm vào danh sách
          </Button>
        </form>
      </Section>
      <Section flush title={`${fmtNumber(rows.length)} mục được miễn`}>
        {rows.length ? (
          <table className="kit-table">
            <thead>
              <tr>
                <th>Được miễn</th>
                <th>Lý do</th>
                <th>Hết hạn</th>
                <th aria-label="Thao tác" />
              </tr>
            </thead>
            <tbody>
              {rows.map(({ key, label, entry, index }) => (
                <tr key={`${key}-${entry.value}-${entry.createdAt || index}`}>
                  <td>
                    <strong className="ck-wrap">{entry.value}</strong>
                    <div className="kit-sub">{label}</div>
                  </td>
                  <td>{entry.reason || "Không ghi lý do"}</td>
                  <td>{entry.expiresAt ? fmtDateTime(entry.expiresAt) : "Không giới hạn"}</td>
                  <td className="kit-end">
                    <Button size="small" color="error" onClick={() => removeEntry(key, index)}>
                      Bỏ
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <Empty icon="playlist_add_check" title="Chưa miễn cho ai" />
        )}
      </Section>
      <SaveBar
        dirty={!sameJson(allowlist, settingsResponse?.settings?.allowlist)}
        saving={saving}
        onSave={handleSave}
        label="Lưu danh sách"
      />
    </>
  );
}

function SimulatorTab({ onSimulate, result, loading }) {
  const [counters, setCounters] = useState(() =>
    COUNTER_FIELDS.reduce((acc, [key]) => ({ ...acc, [key]: 0 }), {})
  );
  const [user, setUser] = useState({
    hasEmail: true,
    hasPhone: true,
    cccdStatus: "",
    accountAgeDays: 45,
  });

  const run = async () => {
    const accountAgeMs = Number(user.accountAgeDays || 0) * 24 * 60 * 60 * 1000;
    try {
      await onSimulate({
        intent: "login",
        counters,
        user: {
          email: user.hasEmail ? "demo@example.com" : "",
          phone: user.hasPhone ? "0900000000" : "",
          cccdStatus: user.cccdStatus,
          createdAt: new Date(Date.now() - accountAgeMs).toISOString(),
        },
      });
    } catch {
      // Thông báo lỗi đã hiện ở hàm cha.
    }
  };

  const decision = result?.decision;
  const reasons = riskReasons(decision);

  return (
    <>
      {decision ? (
        <Verdict
          tone={decision.required ? "warn" : "good"}
          title={
            decision.required
              ? `Người này sẽ phải xác minh ở mức ${decision.level || 0}`
              : "Người này đăng nhập bình thường, không phải xác minh"
          }
          text={`Điểm rủi ro ${fmtNumber(decision.score)}, trước khi giảm là ${fmtNumber(
            decision.rawScore
          )}. Độ chắc chắn: ${(
            CONFIDENCE[decision.confidence] ||
            decision.confidence ||
            "Thấp"
          ).toLowerCase()}.`}
          issues={reasons.map((text) => ({ text }))}
        />
      ) : null}
      <Section
        title="Thử với một người dùng giả định"
        desc="Nhập số lần gặp từng dấu hiệu để xem quy tắc hiện tại xử lý ra sao. Không ảnh hưởng tới ai."
      >
        <div className="ck-form">
          {COUNTER_FIELDS.map(([key, label]) => (
            <NumberSetting
              key={key}
              label={label}
              value={counters[key]}
              min={0}
              max={10000}
              onChange={(value) => setCounters((current) => ({ ...current, [key]: value }))}
            />
          ))}
          <NumberSetting
            label="Tuổi tài khoản (ngày)"
            value={user.accountAgeDays}
            min={0}
            max={3000}
            onChange={(value) => setUser((current) => ({ ...current, accountAgeDays: value }))}
          />
        </div>
        <SwitchRow
          label="Tài khoản có email"
          checked={user.hasEmail}
          onChange={(value) => setUser((current) => ({ ...current, hasEmail: value }))}
        />
        <SwitchRow
          label="Tài khoản có số điện thoại"
          checked={user.hasPhone}
          onChange={(value) => setUser((current) => ({ ...current, hasPhone: value }))}
        />
        <SwitchRow
          label="Đã xác minh căn cước"
          checked={user.cccdStatus === "verified"}
          onChange={(value) =>
            setUser((current) => ({ ...current, cccdStatus: value ? "verified" : "" }))
          }
        />
        <Button variant="contained" onClick={run} disabled={loading}>
          {loading ? "Đang chạy…" : "Chạy thử"}
        </Button>
      </Section>
    </>
  );
}

function InsightTab({ queryArgs, setQueryArgs, query, onSearch, onOpenDetail }) {
  const { data } = query;
  const set = (key) => (event) =>
    setQueryArgs((current) => ({ ...current, [key]: event.target.value }));
  const empty = !queryArgs.userId && !queryArgs.ip && !queryArgs.deviceId;
  return (
    <>
      <Section
        title="Tra lịch sử an ninh"
        desc="Nhập ít nhất một ô. Mã người dùng lấy ở trang Người dùng, IP và mã thiết bị lấy ở nhật ký an ninh."
      >
        <form
          className="ck-form ck-add"
          onSubmit={(event) => {
            event.preventDefault();
            onSearch();
          }}
        >
          <TextField
            size="small"
            label="Mã người dùng"
            value={queryArgs.userId}
            onChange={set("userId")}
            fullWidth
          />
          <TextField
            size="small"
            label="Địa chỉ IP"
            value={queryArgs.ip}
            onChange={set("ip")}
            fullWidth
          />
          <TextField
            size="small"
            label="Mã thiết bị"
            value={queryArgs.deviceId}
            onChange={set("deviceId")}
            fullWidth
          />
          <TextField
            select
            size="small"
            label="Trong khoảng"
            value={queryArgs.days}
            onChange={(event) =>
              setQueryArgs((current) => ({ ...current, days: Number(event.target.value) }))
            }
            fullWidth
          >
            {[7, 30, 90].map((n) => (
              <MenuItem key={n} value={n}>
                {n} ngày
              </MenuItem>
            ))}
          </TextField>
          <Button type="submit" variant="contained" disabled={empty}>
            Tra cứu
          </Button>
        </form>
      </Section>
      {query.isFetching ? <LinearProgress /> : null}
      {query.error ? (
        <TabError error={query.error} text="Chưa tra cứu được." onRetry={() => query.refetch()} />
      ) : null}
      {data ? (
        <>
          <Stats
            items={[
              {
                label: "Sự kiện",
                value: fmtNumber(data.summary?.events),
                note: `Trong ${fmtNumber(data.window?.days)} ngày`,
              },
              {
                label: "Lượt xác minh",
                value: fmtNumber(data.summary?.sessions),
                note: `${fmtNumber(data.summary?.reviewRequired)} cần duyệt`,
                tone: Number(data.summary?.reviewRequired) ? "warn" : undefined,
              },
              { label: "Đã qua", value: fmtNumber(data.summary?.passed) },
              {
                label: "Chưa qua",
                value: fmtNumber(data.summary?.failed),
                note: "Gồm không qua, hết hạn, đã huỷ",
              },
            ]}
          />
          <Section title="Dấu hiệu gặp nhiều nhất">
            {data.topSignals?.length ? (
              <ul className="ck-counts">
                {data.topSignals.map((signal) => (
                  <li key={signal.key}>
                    <span>{signal.reason || RULE_LABELS[signal.key] || signal.key}</span>
                    <b className="kit-num">{fmtNumber(signal.count)}</b>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="kit-sub">Không có dấu hiệu bất thường.</p>
            )}
          </Section>
          <Section flush title="Lượt xác minh gần đây">
            {data.sessions?.length ? (
              <ul className="kit-list">
                {data.sessions.slice(0, 10).map((session) => (
                  <SessionRow key={session._id} session={session} onOpenDetail={onOpenDetail} />
                ))}
              </ul>
            ) : (
              <Empty icon="verified_user" title="Chưa từng bị yêu cầu xác minh" />
            )}
          </Section>
          <Section title="Sự kiện gần đây">
            <EventRows events={(data.events || []).slice(0, 12)} showUser />
          </Section>
        </>
      ) : null}
    </>
  );
}

function PolicyTab({ policy, loading, error, onRetry }) {
  if (loading) return <TabLoading />;
  if (error) {
    return (
      <TabError error={error} text="Chưa tải được chính sách đang áp dụng." onRetry={onRetry} />
    );
  }
  const data = policy || {};
  const shape = data.scoringShape || {};
  const order = data.primaryContactPriority?.length
    ? data.primaryContactPriority
    : ["email_otp", "phone_otp"];
  return (
    <>
      <Verdict
        tone={data.enabled ? "good" : "warn"}
        title={
          data.enabled ? "Xác minh khi đăng nhập lạ đang bật" : "Xác minh khi đăng nhập lạ đang tắt"
        }
        text={
          data.roleBypassEnabled
            ? "Quản trị viên và trọng tài được miễn."
            : "Áp dụng cho cả quản trị viên và trọng tài."
        }
      />
      <Section title="Mỗi mức phải làm gì">
        <Facts
          rows={(data.levels || []).map((level) => [
            `Mức ${level.level}`,
            <>
              {(level.factors || [])
                .map((factor, i) => {
                  const text = FACTOR[factor] || factor;
                  return i ? text.toLowerCase() : text;
                })
                .join(", ")}
              {level.reviewRequired ? ". Quản trị viên phải duyệt." : ""}
            </>,
          ])}
        />
      </Section>
      <Section title="Cách tính">
        <div className="gs-gap">
          <Facts
            rows={[
              [
                "Ưu tiên gửi mã",
                order
                  .map((key, i) => (i ? (FACTOR[key] || key).toLowerCase() : FACTOR[key] || key))
                  .join(", rồi "),
              ],
              [
                "Tin cậy thiết bị",
                `${fmtNumber(Math.round((shape.trustedDeviceWindowMs || 0) / 86400000))} ngày`,
              ],
              ["Giảm điểm cho người quen", shape.usesDampeners ? "Có" : "Không"],
              [
                "Khoảng thời gian xét",
                (shape.windows || [])
                  .map((key) => (WINDOW[key] || key).replace("trong ", ""))
                  .join(", ") || "—",
              ],
            ]}
          />
          <div>
            <h6 className="gs-h">Loại dấu hiệu được theo dõi</h6>
            <div className="gs-tags">
              {(data.observedCategories || []).map((key) => (
                <Tag key={key}>{statusOf(CATEGORY, key).label}</Tag>
              ))}
            </div>
          </div>
        </div>
      </Section>
    </>
  );
}

export default function CheckpointManagerPage() {
  const [tab, setTab] = useState("overview");
  const [days, setDays] = useState(30);
  const [selectedSession, setSelectedSession] = useState(null);
  const [resolveState, setResolveState] = useState({ open: false, session: null, action: "" });
  const [simulatorResult, setSimulatorResult] = useState(null);
  const [insightArgs, setInsightArgs] = useState({ userId: "", ip: "", deviceId: "", days: 30 });
  const [activeInsightArgs, setActiveInsightArgs] = useState(null);
  const [sessionFilters, setSessionFilters] = useState({
    page: 1,
    pageSize: 20,
    q: "",
    status: "",
    level: "",
    deliveryMethod: "",
  });
  const [eventFilters, setEventFilters] = useState({
    page: 1,
    pageSize: 30,
    q: "",
    category: "",
    outcome: "",
    severity: "",
  });
  const [mandateFilters, setMandateFilters] = useState({
    page: 1,
    pageSize: 20,
    q: "",
    status: "active",
    level: "",
  });
  const lastApiToastRef = useRef("");

  const { data: verifyData, isLoading: verifying } = useVerifyQuery();
  const isSuperAdmin = isStrictSuperAdminUser(verifyData?.user);

  const overviewQuery = useGetCheckpointAdminOverviewQuery({ days }, { skip: !isSuperAdmin });
  const policyQuery = useGetCheckpointAdminPolicyQuery(undefined, { skip: !isSuperAdmin });
  const settingsQuery = useGetCheckpointAdminSettingsQuery(undefined, { skip: !isSuperAdmin });
  const sessionsQuery = useGetCheckpointAdminSessionsQuery(
    { ...sessionFilters, days },
    { skip: !isSuperAdmin || tab !== "sessions" }
  );
  const eventsQuery = useGetCheckpointAdminEventsQuery(
    { ...eventFilters, days },
    { skip: !isSuperAdmin || tab !== "events" }
  );
  const mandatesQuery = useGetCheckpointMandatesQuery(mandateFilters, {
    skip: !isSuperAdmin || tab !== "manual",
  });
  const sessionDetailQuery = useGetCheckpointAdminSessionDetailQuery(selectedSession?._id, {
    skip: !isSuperAdmin || !selectedSession?._id,
  });
  const insightQuery = useGetCheckpointSubjectInsightQuery(activeInsightArgs || {}, {
    skip:
      !isSuperAdmin ||
      !activeInsightArgs ||
      (!activeInsightArgs.userId && !activeInsightArgs.ip && !activeInsightArgs.deviceId),
  });
  const [resolveSession, { isLoading: resolving }] = useResolveCheckpointAdminSessionMutation();
  const [createMandate, { isLoading: creatingMandate }] = useCreateCheckpointMandateMutation();
  const [cancelMandate, { isLoading: cancellingMandate }] = useCancelCheckpointMandateMutation();
  const [unlockCheckpointSubject, { isLoading: unlockingCheckpoint }] =
    useUnlockCheckpointSubjectMutation();
  const [updateSettings, { isLoading: savingSettings }] =
    useUpdateCheckpointAdminSettingsMutation();
  const [simulateRisk, { isLoading: simulating }] = useSimulateCheckpointRiskMutation();

  useEffect(() => {
    const entry = [
      { error: overviewQuery.error, fallback: "Chưa tải được phần tổng quan." },
      { error: policyQuery.error, fallback: "Chưa tải được chính sách đang áp dụng." },
      { error: settingsQuery.error, fallback: "Chưa tải được cài đặt." },
      { error: sessionsQuery.error, fallback: "Chưa tải được các lượt xác minh." },
      { error: eventsQuery.error, fallback: "Chưa tải được nhật ký an ninh." },
      { error: mandatesQuery.error, fallback: "Chưa tải được các yêu cầu đặt thủ công." },
      { error: sessionDetailQuery.error, fallback: "Chưa tải được chi tiết lượt xác minh." },
      { error: insightQuery.error, fallback: "Chưa tra cứu được." },
    ].find((item) => item.error);

    if (!entry) return;
    const key = apiErrorKey(entry.error, entry.fallback);
    if (lastApiToastRef.current === key) return;
    lastApiToastRef.current = key;
    toast.error(apiErrorMessage(entry.error, entry.fallback));
  }, [
    eventsQuery.error,
    insightQuery.error,
    mandatesQuery.error,
    overviewQuery.error,
    policyQuery.error,
    sessionDetailQuery.error,
    sessionsQuery.error,
    settingsQuery.error,
  ]);

  const activeFetching = useMemo(
    () =>
      overviewQuery.isFetching ||
      policyQuery.isFetching ||
      settingsQuery.isFetching ||
      sessionsQuery.isFetching ||
      eventsQuery.isFetching ||
      mandatesQuery.isFetching,
    [
      eventsQuery.isFetching,
      overviewQuery.isFetching,
      policyQuery.isFetching,
      mandatesQuery.isFetching,
      sessionsQuery.isFetching,
      settingsQuery.isFetching,
    ]
  );

  const handleRefresh = () => {
    overviewQuery.refetch();
    policyQuery.refetch();
    settingsQuery.refetch();
    if (tab === "sessions") sessionsQuery.refetch();
    if (tab === "events") eventsQuery.refetch();
    if (tab === "manual") mandatesQuery.refetch();
  };

  const setSessionFilter = (key, value) => {
    setSessionFilters((current) => ({
      ...current,
      [key]: value,
      page: key === "page" ? value : 1,
    }));
  };

  const setEventFilter = (key, value) => {
    setEventFilters((current) => ({
      ...current,
      [key]: value,
      page: key === "page" ? value : 1,
    }));
  };

  const setMandateFilter = (key, value) => {
    setMandateFilters((current) => ({
      ...current,
      [key]: value,
      page: key === "page" ? value : 1,
    }));
  };

  const openSessions = (filters) => {
    setSessionFilters((current) => ({
      ...current,
      q: "",
      level: "",
      deliveryMethod: "",
      ...filters,
      page: 1,
    }));
    setTab("sessions");
  };

  const openResolveDialog = (session, action) => {
    setResolveState({ open: true, session, action });
  };

  const handleResolve = async ({ id, action, note }) => {
    try {
      await resolveSession({ id, action, note }).unwrap();
      setResolveState({ open: false, session: null, action: "" });
      setSelectedSession(null);
      overviewQuery.refetch();
      toast.success(
        action === "approve"
          ? "Đã duyệt, người dùng vào được tài khoản"
          : action === "reject"
          ? "Đã từ chối lượt xác minh"
          : "Đã huỷ lượt xác minh"
      );
    } catch (error) {
      toast.error(apiErrorMessage(error, "Chưa xử lý được lượt xác minh."));
      throw error;
    }
  };

  const handleSaveSettings = async (payload) => {
    try {
      await updateSettings(payload).unwrap();
      await settingsQuery.refetch();
      await policyQuery.refetch();
      await overviewQuery.refetch();
    } catch (error) {
      toast.error(apiErrorMessage(error, "Chưa lưu được cài đặt."));
      throw error;
    }
  };

  const handleSimulate = async (payload) => {
    try {
      const result = await simulateRisk(payload).unwrap();
      setSimulatorResult(result);
    } catch (error) {
      toast.error(apiErrorMessage(error, "Chưa chạy thử được."));
      throw error;
    }
  };

  const handleCreateMandate = async (payload) => {
    try {
      const result = await createMandate(payload).unwrap();
      await mandatesQuery.refetch();
      await overviewQuery.refetch();
      toast.success("Đã đặt yêu cầu xác minh");
      return result;
    } catch (error) {
      toast.error(apiErrorMessage(error, "Chưa đặt được yêu cầu xác minh."));
      throw error;
    }
  };

  const handleCancelMandate = async (payload) => {
    try {
      await cancelMandate(payload).unwrap();
      await mandatesQuery.refetch();
      await overviewQuery.refetch();
      toast.success("Đã huỷ yêu cầu xác minh");
    } catch (error) {
      toast.error(apiErrorMessage(error, "Chưa huỷ được yêu cầu xác minh."));
      throw error;
    }
  };

  const handleUnlockCheckpointSubject = async (payload) => {
    try {
      const result = await unlockCheckpointSubject(payload).unwrap();
      if (!mandatesQuery.isUninitialized) await mandatesQuery.refetch();
      if (!sessionsQuery.isUninitialized) await sessionsQuery.refetch();
      await overviewQuery.refetch();
      if (result?.unlocked) {
        toast.success("Đã mở khoá cho người dùng");
      } else {
        toast.info("Người này hiện không bị yêu cầu xác minh.");
      }
      return result;
    } catch (error) {
      toast.error(apiErrorMessage(error, "Chưa mở khoá được."));
      throw error;
    }
  };

  if (verifying) {
    return (
      <DashboardLayout>
        <DashboardNavbar />
        <div className="kit-stack">
          <TabLoading />
        </div>
      </DashboardLayout>
    );
  }

  if (!isSuperAdmin) {
    return <Navigate to="/dashboard" replace />;
  }

  const usesDays = ["overview", "sessions", "events"].includes(tab);

  return (
    <DashboardLayout>
      <DashboardNavbar />
      <PageTop
        desc="Khi có đăng nhập bất thường, người dùng phải nhập mã hoặc gửi giấy tờ. Ở đây bạn duyệt các lượt đó và chỉnh quy tắc."
        actions={
          <Button
            variant="outlined"
            color="inherit"
            startIcon={<Icon>refresh</Icon>}
            onClick={handleRefresh}
            disabled={activeFetching}
          >
            Tải lại
          </Button>
        }
      />
      <div className="kit-stack">
        <FilterBar
          end={
            usesDays ? (
              <Pick label="Trong" value={days} onChange={setDays} options={DAY_OPTIONS} />
            ) : undefined
          }
        >
          <Segments
            label="Mục đang xem"
            value={isConfigTab(tab) ? "config" : tab}
            onChange={(value) => {
              if (value !== "config") setTab(value);
              else if (!isConfigTab(tab)) setTab("settings");
            }}
            options={TABS}
          />
        </FilterBar>
        {isConfigTab(tab) ? (
          <FilterBar>
            <Segments label="Phần cài đặt" value={tab} onChange={setTab} options={CONFIG_TABS} />
          </FilterBar>
        ) : null}

        {tab === "overview" ? (
          <OverviewTab
            query={overviewQuery}
            days={days}
            onOpenSessions={openSessions}
            onOpenDetail={setSelectedSession}
            onResolve={openResolveDialog}
            resolving={resolving}
            onTab={setTab}
          />
        ) : null}

        {tab === "sessions" ? (
          <SessionsTab
            query={sessionsQuery}
            filters={sessionFilters}
            onFilter={setSessionFilter}
            onPage={(page) => setSessionFilter("page", page)}
            onOpenDetail={setSelectedSession}
            onResolve={openResolveDialog}
            resolving={resolving}
          />
        ) : null}

        {tab === "events" ? (
          <EventsTab
            query={eventsQuery}
            filters={eventFilters}
            onFilter={setEventFilter}
            onPage={(page) => setEventFilter("page", page)}
          />
        ) : null}

        {tab === "manual" ? (
          <ManualCheckpointTab
            query={mandatesQuery}
            filters={mandateFilters}
            onFilter={setMandateFilter}
            onPage={(page) => setMandateFilter("page", page)}
            onCreate={handleCreateMandate}
            onCancel={handleCancelMandate}
            onUnlock={handleUnlockCheckpointSubject}
            creating={creatingMandate}
            cancelling={cancellingMandate}
            unlocking={unlockingCheckpoint}
          />
        ) : null}

        {tab === "settings" ? (
          <SettingsTab
            settingsResponse={settingsQuery.data}
            loading={settingsQuery.isLoading}
            error={settingsQuery.error}
            saving={savingSettings}
            onRetry={() => settingsQuery.refetch()}
            onSave={handleSaveSettings}
          />
        ) : null}

        {tab === "allowlist" ? (
          <AllowlistTab
            settingsResponse={settingsQuery.data}
            loading={settingsQuery.isLoading}
            error={settingsQuery.error}
            saving={savingSettings}
            onRetry={() => settingsQuery.refetch()}
            onSave={handleSaveSettings}
          />
        ) : null}

        {tab === "simulator" ? (
          <SimulatorTab onSimulate={handleSimulate} result={simulatorResult} loading={simulating} />
        ) : null}

        {tab === "insight" ? (
          <InsightTab
            queryArgs={insightArgs}
            setQueryArgs={setInsightArgs}
            query={insightQuery}
            onSearch={() => setActiveInsightArgs({ ...insightArgs })}
            onOpenDetail={setSelectedSession}
          />
        ) : null}

        {tab === "policy" ? (
          <PolicyTab
            policy={policyQuery.data || overviewQuery.data?.policy}
            loading={policyQuery.isLoading}
            error={policyQuery.error}
            onRetry={() => policyQuery.refetch()}
          />
        ) : null}
      </div>
      <Footer />

      <SessionDetailDialog
        session={sessionDetailQuery.data?.session || selectedSession}
        events={sessionDetailQuery.data?.events || []}
        loadingEvents={sessionDetailQuery.isFetching}
        open={Boolean(selectedSession)}
        onClose={() => setSelectedSession(null)}
        onResolve={openResolveDialog}
      />
      {resolveState.open ? (
        <ResolveDialog
          key={`${resolveState.session?._id}-${resolveState.action}`}
          session={resolveState.session}
          action={resolveState.action}
          noteRequired={settingsQuery.data?.settings?.review?.requireNoteOnReject !== false}
          onClose={() => setResolveState({ open: false, session: null, action: "" })}
          onConfirm={handleResolve}
          loading={resolving}
        />
      ) : null}
    </DashboardLayout>
  );
}
