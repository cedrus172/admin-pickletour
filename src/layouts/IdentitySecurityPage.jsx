// An toàn tài khoản: tài khoản nào đăng nhập khác thường, vì sao, và nên làm gì.
/* eslint-disable react/prop-types */
import { useEffect, useMemo, useState } from "react";
import { Navigate } from "react-router-dom";
import Icon from "@mui/material/Icon";
import { toast } from "react-toastify";
import {
  Alert,
  Button,
  CircularProgress,
  LinearProgress,
  MenuItem,
  TextField,
} from "dreamspos/ui";
import {
  Empty,
  Facts,
  Fold,
  PageTop,
  Pick,
  Section,
  Segments,
  Stats,
  SwitchRow,
  Tag,
  confirmDialog,
  fmtDateTime,
  fmtNumber,
} from "dreamspos/kit";
import DashboardLayout from "examples/LayoutContainers/DashboardLayout";
import DashboardNavbar from "examples/Navbars/DashboardNavbar";
import Footer from "examples/Footer";
import { LoadError, Person, RowsLoading, errorText } from "layouts/user/ndShared";
import { useVerifyQuery } from "slices/authApiSlice";
import {
  useExplainIdentitySecurityUserMutation,
  useGetIdentitySecurityOverviewQuery,
  useGetIdentitySecuritySettingsQuery,
  useGetIdentitySecurityUserQuery,
  useUpdateIdentitySecuritySettingsMutation,
} from "slices/identitySecurityApiSlice";
import { isStrictSuperAdminUser } from "utils/authz";

/* ---------- Chữ máy chủ trả về bằng tiếng Anh, đổi sang tiếng Việt ---------- */
const LEVEL = {
  high_risk: { label: "Rủi ro cao", tone: "bad" },
  watch: { label: "Cần để ý", tone: "warn" },
  normal: { label: "Bình thường", tone: "default" },
  high_trust: { label: "Rất tin cậy", tone: "good" },
};
const levelOf = (level) => LEVEL[level] || { label: "Chưa rõ", tone: "default" };

const ACTION = {
  allow: "Không cần làm gì",
  monitor: "Theo dõi thêm",
  challenge: "Yêu cầu xác minh lại",
  cooldown: "Tạm ngưng một lúc",
  lock: "Khoá tài khoản",
};
const TEXT = {
  "New IP for this account": "Đăng nhập từ địa chỉ IP chưa từng dùng",
  "New device fingerprint": "Đăng nhập bằng thiết bị chưa từng dùng",
  "Failure burst": "Sai mật khẩu nhiều lần liên tiếp",
  "Failed attempts before success": "Sai vài lần rồi mới đăng nhập được",
  "Unusual login hour": "Đăng nhập vào giờ khác thường ngày",
  "Mature account age": "Tài khoản dùng đã lâu",
  "Very new account": "Tài khoản vừa tạo",
  "Account is verified": "Tài khoản đã xác minh",
  "KYC is verified": "Căn cước đã xác minh",
  "Phone is verified": "Số điện thoại đã xác minh",
  "Stable device baseline": "Dùng thiết bị quen thuộc",
  "Several accounts share identity signals": "Nhiều tài khoản dùng chung IP hoặc thiết bị",
  "Many device changes in recent sessions": "Đổi thiết bị nhiều lần gần đây",
  "Account is disabled or deleted": "Tài khoản đã bị khoá hoặc xoá",
  "Require re-authentication": "Yêu cầu đăng nhập lại",
  "Ask the user to confirm recent activity": "Hỏi người dùng có phải họ vừa đăng nhập không",
  "Review shared IP/device graph": "Xem các tài khoản dùng chung IP, thiết bị",
  "Keep monitoring the next login": "Theo dõi lần đăng nhập tới",
  "Use step-up verification for sensitive changes": "Xác minh thêm khi đổi thông tin quan trọng",
  "Allow normal access": "Cho dùng bình thường",
  "Keep baseline collection active": "Tiếp tục ghi nhận thói quen đăng nhập",
};
const viText = (s) => {
  const raw = String(s || "");
  const failed = raw.match(/^(\d+) failed auth events in 24h$/);
  if (failed) return `Đăng nhập hỏng ${failed[1]} lần trong 24 giờ qua`;
  return TEXT[raw] || raw;
};
const deviceText = (s) => {
  const raw = String(s || "");
  if (!raw || raw === "Unknown device") return "Không rõ thiết bị";
  return raw
    .replace("Unknown client", "Trình duyệt lạ")
    .replace("Mobile app", "Ứng dụng")
    .replace("Unknown OS", "máy không rõ")
    .replace(" on ", " trên ");
};
const FLAG = {
  missing_ip: "Không có địa chỉ IP",
  missing_user_agent: "Không rõ thiết bị",
};
const NODE = {
  user: "Tài khoản",
  email: "Email",
  phone: "Số điện thoại",
  ip: "Địa chỉ IP",
  device: "Thiết bị",
  related_user: "Tài khoản liên quan",
};
const EDGE = {
  owns_email: "Email của tài khoản",
  owns_phone: "Số điện thoại của tài khoản",
  used_ip: "Đã dùng IP",
  used_device: "Đã dùng thiết bị",
  shared_ip: "Dùng chung IP",
  shared_device: "Dùng chung thiết bị",
};
const CONFIDENCE = { low: "thấp", medium: "vừa", high: "cao" };
const SEVERITY = [
  { value: "low", label: "Nhẹ" },
  { value: "medium", label: "Vừa" },
  { value: "high", label: "Nặng" },
];
const RULES = {
  newIp: { label: "Địa chỉ IP mới", unit: "Số IP" },
  newDevice: { label: "Thiết bị mới", unit: "Số thiết bị" },
  failureBurst: { label: "Sai mật khẩu liên tiếp", unit: "Số lần sai" },
  failedThenSuccess: { label: "Sai vài lần rồi vào được", unit: "Ngưỡng" },
  offHour: { label: "Đăng nhập giờ khác thường", unit: "Ngưỡng" },
  sharedAccounts: { label: "Nhiều tài khoản chung IP, thiết bị", unit: "Số tài khoản" },
  deviceChanges: { label: "Đổi thiết bị nhiều lần", unit: "Số thiết bị" },
};

// "Chrome trên Windows (3)" thay vì lặp lại ba lần
const groupText = (labels) => {
  const count = new Map();
  labels.forEach((x) => count.set(x, (count.get(x) || 0) + 1));
  return [...count].map(([x, n]) => (n > 1 ? `${x} (${n})` : x)).join(", ");
};

const accountName = (u) => u?.name || u?.nickname || u?.email || u?.phone || "Không rõ tên";

/* ---------- Chi tiết một tài khoản ---------- */
function Signals({ title, items, empty }) {
  return (
    <div>
      <strong>{title}</strong>
      {items.length ? (
        <ul className="nd-ul">
          {items.map((x) => (
            <li key={x}>{x}</li>
          ))}
        </ul>
      ) : (
        <p className="kit-sub">{empty}</p>
      )}
    </div>
  );
}

function AccountDetail({ detail, explanation, onExplain, explaining }) {
  const trust = detail.trust || {};
  const baseline = detail.baseline || {};
  const totals = baseline.totals || {};
  const graph = detail.graph || {};
  const sessions = detail.sessions || {};
  const ux = detail.explainableUx || {};
  const lv = levelOf(trust.level);
  const anomalies = (baseline.anomalies || []).map((a) => viText(a.label));
  const negative = [...new Set([...(trust.negative || []).map(viText), ...anomalies])];
  const list = sessions.sessions || [];
  const isAi = explanation?.source === "ai";
  return (
    <>
      <Section
        title={accountName(detail.user)}
        actions={
          <Button
            size="small"
            variant="outlined"
            color="inherit"
            startIcon={<Icon>auto_awesome</Icon>}
            onClick={onExplain}
            disabled={explaining}
          >
            {explaining ? "AI đang đọc…" : "Nhờ AI giải thích"}
          </Button>
        }
      >
        <div className="kit-stack">
          <div>
            <div className="nd-score">
              <strong className="kit-num">{trust.score ?? 0}</strong>
              <span className="kit-sub">trên 100 điểm tin cậy</span>
              <Tag tone={lv.tone}>{lv.label}</Tag>
            </div>
            <LinearProgress
              variant="determinate"
              value={trust.score || 0}
              color={{ bad: "error", warn: "warning", good: "success" }[lv.tone] || "primary"}
              sx={{ mt: 1 }}
            />
            <p className="kit-sub" style={{ margin: "8px 0 0" }}>
              Gợi ý: {(ACTION[trust.recommendedAction] || ACTION.allow).toLowerCase()}. Trang này chỉ
              gợi ý, không tự khoá ai.
            </p>
          </div>
          <div className="nd-form">
            <Signals title="Điều đáng lo" items={negative} empty="Không thấy gì khác thường." />
            <Signals
              title="Điều yên tâm"
              items={(trust.positive || []).map(viText)}
              empty="Chưa có dấu hiệu nào."
            />
          </div>
          {explanation ? (
            <Alert severity="info">
              <strong>{isAi ? "AI giải thích" : "Tóm tắt có sẵn, chưa dùng được AI"}</strong>
              {isAi ? (
                <p style={{ margin: "4px 0" }}>{explanation.summary}</p>
              ) : (
                <p style={{ margin: "4px 0" }}>
                  Điểm tin cậy {trust.score ?? 0} trên 100, {fmtNumber(totals.failedLast24h)} lần đăng
                  nhập hỏng trong 24 giờ qua.
                </p>
              )}
              {explanation.recommendedActions?.length ? (
                <ul className="nd-ul">
                  {explanation.recommendedActions.map((x) => (
                    <li key={x}>{viText(x)}</li>
                  ))}
                </ul>
              ) : null}
              {isAi && explanation.confidence ? (
                <span className="nd-sub">
                  Độ chắc chắn: {CONFIDENCE[explanation.confidence] || explanation.confidence}
                </span>
              ) : null}
            </Alert>
          ) : null}
        </div>
      </Section>

      <Section title="Thói quen đăng nhập">
        <Facts
          rows={[
            ["Lượt đăng nhập, đăng ký", fmtNumber(totals.events)],
            ["Hỏng trong 24 giờ qua", fmtNumber(totals.failedLast24h)],
            ["Địa chỉ IP đã dùng", fmtNumber(totals.uniqueIps)],
            ["Thiết bị đã dùng", fmtNumber(totals.uniqueDevices)],
            [
              "Giờ hay đăng nhập",
              (baseline.usualHours || []).map((h) => `${h} giờ`).join(", ") || "Chưa đủ dữ liệu",
            ],
          ]}
        />
      </Section>

      <Section
        flush
        title="Các lần đăng nhập gần đây"
        desc={`${fmtNumber(sessions.summary?.sessions)} lần, ${fmtNumber(sessions.summary?.deviceChanges)} thiết bị, ${fmtNumber(sessions.summary?.ipChanges)} địa chỉ IP, ${fmtNumber(sessions.summary?.failedSessions)} lần hỏng.`}
      >
        {list.length ? (
          <ul className="kit-list">
            {list.slice(0, 8).map((s) => {
              const flags = (s.flags || []).map((f) => FLAG[f]).filter(Boolean);
              return (
                <li className="kit-item nd-log" key={s.id}>
                  <time>{fmtDateTime(s.at)}</time>
                  <div>
                    {deviceText(s.device)}
                    <div className="nd-sub">
                      {[s.ipMasked && `IP ${s.ipMasked}`, ...flags].filter(Boolean).join(", ")}
                    </div>
                  </div>
                  <Tag tone={s.success ? "good" : "bad"}>{s.success ? "Vào được" : "Hỏng"}</Tag>
                </li>
              );
            })}
          </ul>
        ) : (
          <Empty icon="login" title="Chưa có lần đăng nhập nào" />
        )}
      </Section>

      <Section
        title="Tài khoản và thiết bị liên quan"
        desc={
          graph.summary?.relatedAccounts
            ? `Có ${fmtNumber(graph.summary.relatedAccounts)} tài khoản khác dùng chung địa chỉ IP.`
            : "Không có tài khoản nào khác dùng chung địa chỉ IP."
        }
      >
        <div className="kit-stack">
          {(graph.nodes || []).some((n) => n.type !== "user") ? (
            <Facts
              rows={["related_user", "device", "ip", "email", "phone"].map((type) => {
                const nodes = (graph.nodes || []).filter((n) => n.type === type);
                return nodes.length
                  ? [
                      NODE[type],
                      groupText(
                        nodes.map((n) => (type === "device" ? deviceText(n.label) : n.label))
                      ),
                    ]
                  : null;
              })}
            />
          ) : null}
          <Fold title="Lời nhắn mẫu và thông tin kỹ thuật">
            <Facts
              rows={[
                ["Lời nhắn mẫu cho người dùng", ux.userMessage || "—"],
                ["Mức tin cậy", trust.level || "—"],
                ["Gợi ý xử lý", trust.recommendedAction || "—"],
                [
                  "Sơ đồ liên quan",
                  `${fmtNumber(graph.summary?.nodes)} điểm, ${fmtNumber(graph.summary?.edges)} mối nối`,
                ],
              ]}
            />
            {(ux.adminSummary || []).length ? (
              <ul className="nd-ul">
                {ux.adminSummary.map((x) => (
                  <li key={x}>{x}</li>
                ))}
              </ul>
            ) : null}
            {(graph.edges || []).length ? (
              <table className="kit-table" style={{ marginTop: 12 }}>
                <thead>
                  <tr>
                    <th>Mối nối</th>
                    <th className="kit-end">Số lần</th>
                  </tr>
                </thead>
                <tbody>
                  {graph.edges.slice(0, 14).map((e) => (
                    <tr key={`${e.source}:${e.target}:${e.type}`}>
                      <td>{EDGE[e.type] || e.type}</td>
                      <td className="kit-end kit-num">{fmtNumber(e.weight || 1)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : null}
            {list.length ? (
              <ul className="nd-ul">
                {list.slice(0, 8).map((s) => (
                  <li key={s.id}>
                    {fmtDateTime(s.at)}: {s.method || "password"}
                    {s.flags?.length ? `, ${s.flags.join(", ")}` : ""}
                  </li>
                ))}
              </ul>
            ) : null}
          </Fold>
        </div>
      </Section>
    </>
  );
}

/* ---------- Cài đặt ---------- */
const getPath = (target, path, fallback) =>
  path.split(".").reduce((acc, key) => acc?.[key], target) ?? fallback;
const withPath = (target, path, value) => {
  const next = JSON.parse(JSON.stringify(target || {}));
  const keys = path.split(".");
  let cursor = next;
  keys.slice(0, -1).forEach((key) => {
    cursor[key] = { ...(cursor[key] || {}) };
    cursor = cursor[key];
  });
  cursor[keys[keys.length - 1]] = value;
  return next;
};

const GENERAL_FIELDS = [
  ["analysis.defaultWindowDays", "Xem lại bao nhiêu ngày", 1, 180],
  ["analysis.overviewLimit", "Số tài khoản trong danh sách", 3, 30],
  ["analysis.eventLimit", "Số lượt đọc mỗi tài khoản", 20, 240],
];
const LEVEL_FIELDS = [
  ["trust.baseScore", "Điểm ban đầu", 0, 100],
  ["trust.highTrustMin", "Rất tin cậy từ", 0, 100],
  ["trust.normalMin", "Bình thường từ", 0, 100],
  ["trust.watchMin", "Cần để ý từ", 0, 100],
];
const BONUS_FIELDS = [
  ["trust.matureAccountDays", "Tài khoản lâu năm: từ (ngày)", 0, 2000],
  ["trust.matureAccountBonus", "Tài khoản lâu năm: cộng", 0, 100],
  ["trust.newAccountDays", "Tài khoản mới: dưới (ngày)", 0, 365],
  ["trust.newAccountPenalty", "Tài khoản mới: trừ", 0, 100],
  ["trust.verifiedBonus", "Đã xác minh tài khoản: cộng", 0, 100],
  ["trust.kycBonus", "Đã xác minh căn cước: cộng", 0, 100],
  ["trust.phoneVerifiedBonus", "Đã xác minh số điện thoại: cộng", 0, 100],
  ["trust.stableDeviceBonus", "Dùng thiết bị quen: cộng", 0, 100],
  ["trust.failedAuthPenaltyEach", "Mỗi lần đăng nhập hỏng: trừ", 0, 100],
  ["trust.failedAuthPenaltyMax", "Đăng nhập hỏng: trừ nhiều nhất", 0, 100],
];
const ACTION_FIELDS = [
  ["actions.highRisk", "Khi rủi ro cao"],
  ["actions.watch", "Khi cần để ý"],
  ["actions.normal", "Khi bình thường"],
  ["actions.highTrust", "Khi rất tin cậy"],
];
const COPY_FIELDS = [
  ["explainableUx.normalUserMessage", "Lời nhắn khi bình thường"],
  ["explainableUx.riskyUserMessage", "Lời nhắn khi có rủi ro"],
  ["explainableUx.normalChallengeCopy", "Lời mời xác minh khi bình thường"],
  ["explainableUx.riskyChallengeCopy", "Lời mời xác minh khi có rủi ro"],
];

function NumberField({ label, value, onChange, min = 0, max = 999 }) {
  return (
    <TextField
      fullWidth
      size="small"
      type="number"
      label={label}
      value={value ?? 0}
      inputProps={{ min, max }}
      onChange={(e) => onChange(Number(e.target.value) || 0)}
    />
  );
}

function SettingsPanel({ response, onSave, saving }) {
  const [draft, setDraft] = useState(null);
  const saved = response?.settings;
  useEffect(() => {
    if (saved) setDraft(JSON.parse(JSON.stringify(saved)));
  }, [saved]);
  if (!draft) return <RowsLoading rows={4} />;

  const set = (path) => (value) => setDraft((d) => withPath(d, path, value));
  const dirty = JSON.stringify(draft) !== JSON.stringify(saved);
  const numbers = (fields) => (
    <div className="nd-form">
      {fields.map(([path, label, min, max]) => (
        <NumberField
          key={path}
          label={label}
          min={min}
          max={max}
          value={getPath(draft, path, 0)}
          onChange={set(path)}
        />
      ))}
    </div>
  );

  const save = async () => {
    try {
      await onSave(draft);
      toast.success("Đã lưu cài đặt");
    } catch (e) {
      toast.error(errorText(e, "Chưa lưu được cài đặt"));
    }
  };
  const reset = async () => {
    const ok = await confirmDialog({
      title: "Đưa mọi ô về giá trị ban đầu?",
      text: "Các ô trên trang đổi về giá trị ban đầu. Bấm Lưu cài đặt thì mới có hiệu lực.",
      confirm: "Đưa về ban đầu",
    });
    if (ok) setDraft(JSON.parse(JSON.stringify(response.defaults)));
  };

  return (
    <div className="kit-stack">
      <Section title="Chung">
        <SwitchRow
          label="Theo dõi an toàn tài khoản"
          checked={Boolean(draft.enabled)}
          onChange={set("enabled")}
        />
        <SwitchRow
          label="Cho AI giải thích"
          hint="Khi bấm Nhờ AI giải thích ở từng tài khoản."
          checked={Boolean(draft.ai?.enabled)}
          onChange={set("ai.enabled")}
        />
        <SwitchRow
          label="Dùng tóm tắt có sẵn khi AI lỗi"
          checked={draft.ai?.fallbackEnabled !== false}
          onChange={set("ai.fallbackEnabled")}
        />
        <div style={{ marginTop: 16 }}>{numbers(GENERAL_FIELDS)}</div>
        <div style={{ marginTop: 16 }}>
          <Fold>
            <div className="nd-form">
              <TextField
                fullWidth
                size="small"
                label="Tên mô hình AI"
                placeholder="Để trống thì dùng mặc định"
                value={draft.ai?.model || ""}
                onChange={(e) => set("ai.model")(e.target.value)}
              />
            </div>
          </Fold>
        </div>
      </Section>

      <Section
        title="Dấu hiệu khác thường"
        desc="Gặp dấu hiệu nào thì trừ bấy nhiêu điểm tin cậy."
      >
        {Object.entries(draft.rules || {}).map(([key, rule]) => {
          const meta = RULES[key] || { label: key, unit: "Ngưỡng" };
          return (
            <div className="nd-rule" key={key}>
              <SwitchRow
                label={meta.label}
                checked={Boolean(rule.enabled)}
                onChange={set(`rules.${key}.enabled`)}
              />
              <TextField
                select
                fullWidth
                size="small"
                label="Mức độ"
                value={rule.severity || "medium"}
                onChange={(e) => set(`rules.${key}.severity`)(e.target.value)}
              >
                {SEVERITY.map((o) => (
                  <MenuItem key={o.value} value={o.value}>
                    {o.label}
                  </MenuItem>
                ))}
              </TextField>
              <NumberField
                label={meta.unit}
                max={100}
                value={rule.threshold}
                onChange={set(`rules.${key}.threshold`)}
              />
              <NumberField
                label="Trong (phút)"
                max={1440}
                value={rule.windowMinutes}
                onChange={set(`rules.${key}.windowMinutes`)}
              />
              <NumberField
                label="Trừ điểm"
                max={100}
                value={rule.penalty}
                onChange={set(`rules.${key}.penalty`)}
              />
            </div>
          );
        })}
      </Section>

      <Section title="Điểm tin cậy" desc="Thang 100. Thấp hơn mốc Cần để ý là rủi ro cao.">
        <div className="kit-stack">
          {numbers(LEVEL_FIELDS)}
          <Fold title="Cộng và trừ điểm">{numbers(BONUS_FIELDS)}</Fold>
        </div>
      </Section>

      <Section title="Gợi ý xử lý" desc="Chỉ là gợi ý cho quản trị, hệ thống không tự khoá ai.">
        <div className="kit-stack">
          <div className="nd-form">
            {ACTION_FIELDS.map(([path, label]) => (
              <TextField
                key={path}
                select
                fullWidth
                size="small"
                label={label}
                value={getPath(draft, path, "allow")}
                onChange={(e) => set(path)(e.target.value)}
              >
                {Object.entries(ACTION).map(([value, text]) => (
                  <MenuItem key={value} value={value}>
                    {text}
                  </MenuItem>
                ))}
              </TextField>
            ))}
          </div>
          <Fold title="Lời nhắn cho người dùng">
            <p className="kit-sub">Đừng ghi địa chỉ IP hay cách hệ thống phát hiện.</p>
            <div className="nd-form">
              {COPY_FIELDS.map(([path, label]) => (
                <TextField
                  key={path}
                  className="nd-full"
                  fullWidth
                  multiline
                  minRows={2}
                  label={label}
                  value={getPath(draft, path, "")}
                  onChange={(e) => set(path)(e.target.value)}
                />
              ))}
            </div>
          </Fold>
        </div>
      </Section>

      <div className="kit-row" style={{ justifyContent: "flex-end" }}>
        {dirty ? <span className="kit-sub">Có thay đổi chưa lưu</span> : null}
        <Button variant="outlined" color="inherit" onClick={reset} disabled={!response?.defaults}>
          Đưa về ban đầu
        </Button>
        <Button variant="contained" onClick={save} disabled={saving || !dirty}>
          {saving ? "Đang lưu…" : "Lưu cài đặt"}
        </Button>
      </div>
    </div>
  );
}

/* ---------- Trang ---------- */
export default function IdentitySecurityPage() {
  const [tab, setTab] = useState("dashboard");
  const [days, setDays] = useState(30);
  const [selectedUserId, setSelectedUserId] = useState("");
  const [explanation, setExplanation] = useState(null);
  const [settingsApplied, setSettingsApplied] = useState(false);

  const { data: verifyData, isLoading: verifying } = useVerifyQuery();
  const isSuperAdmin = isStrictSuperAdminUser(verifyData?.user);

  const settingsQuery = useGetIdentitySecuritySettingsQuery(undefined, { skip: !isSuperAdmin });
  const analysis = settingsQuery.data?.settings?.analysis;
  useEffect(() => {
    if (settingsApplied || !analysis?.defaultWindowDays) return;
    setSettingsApplied(true);
    setDays(analysis.defaultWindowDays);
  }, [settingsApplied, analysis]);

  const {
    data: overview,
    error: overviewError,
    isFetching: fetchingOverview,
    refetch,
  } = useGetIdentitySecurityOverviewQuery(
    { days, limit: analysis?.overviewLimit || 12 },
    { skip: !isSuperAdmin }
  );
  const accounts = useMemo(() => overview?.accounts || [], [overview]);
  useEffect(() => {
    if (!selectedUserId && accounts[0]?.user?._id) setSelectedUserId(accounts[0].user._id);
  }, [accounts, selectedUserId]);

  const {
    currentData: detail,
    isFetching: fetchingDetail,
    error: detailError,
    refetch: refetchDetail,
  } = useGetIdentitySecurityUserQuery(
    { userId: selectedUserId, days },
    { skip: !isSuperAdmin || !selectedUserId }
  );

  const [explainUser, { isLoading: explaining }] = useExplainIdentitySecurityUserMutation();
  const [updateSettings, { isLoading: saving }] = useUpdateIdentitySecuritySettingsMutation();

  const explain = async () => {
    const userId = selectedUserId;
    try {
      const res = await explainUser({ userId, days }).unwrap();
      setExplanation(res?.explanation ? { ...res.explanation, userId } : null);
    } catch (e) {
      toast.error(errorText(e, "AI chưa giải thích được"));
    }
  };
  const saveSettings = async (payload) => {
    await updateSettings(payload).unwrap();
    await settingsQuery.refetch();
    await refetch();
  };

  if (verifying) {
    return (
      <DashboardLayout>
        <DashboardNavbar />
        <div style={{ padding: 60, textAlign: "center" }}>
          <CircularProgress />
        </div>
      </DashboardLayout>
    );
  }
  if (!isSuperAdmin) return <Navigate to="/dashboard" replace />;

  const sum = overview?.summary || {};
  const dayOptions = [...new Set([7, 30, 90, days])].sort((a, b) => a - b);

  const dashboard = overviewError ? (
    <Section flush>
      <LoadError what="số liệu an toàn tài khoản" error={overviewError} onRetry={refetch} />
    </Section>
  ) : !overview ? (
    <Section flush>
      <RowsLoading />
    </Section>
  ) : (
    <div className="kit-stack">
      <Stats
        items={[
          {
            label: "Tài khoản cần để ý",
            value: fmtNumber(sum.watchAccounts),
            note: `Trong ${fmtNumber(sum.accountsScanned)} tài khoản đăng nhập gần nhất`,
            tone: sum.watchAccounts ? "warn" : undefined,
          },
          {
            label: "Lượt đăng nhập hỏng",
            value: fmtNumber(sum.failedEvents),
            note: `Chiếm ${fmtNumber(sum.failureRate)}% tổng số lượt`,
          },
          {
            label: "Tổng lượt đăng nhập, đăng ký",
            value: fmtNumber(sum.totalEvents),
            note: `${fmtNumber(sum.successEvents)} lượt thành công`,
          },
        ]}
      />
      <div className="nd-two">
        <Section flush title="Tài khoản" desc="Điểm tin cậy thấp nhất ở trên cùng.">
          {accounts.length ? (
            <div className="nd-picks">
              {accounts.map((a) => {
                const lv = levelOf(a.trust?.level);
                const failed = a.baseline?.totals?.failedLast24h || 0;
                const related = a.graphSummary?.relatedAccounts || 0;
                const notes = [
                  failed ? `${failed} lần hỏng trong 24 giờ` : null,
                  related ? `${related} tài khoản liên quan` : null,
                ].filter(Boolean);
                return (
                  <button
                    type="button"
                    className="nd-pick"
                    key={a.user?._id}
                    aria-pressed={selectedUserId === a.user?._id}
                    onClick={() => {
                      setSelectedUserId(a.user?._id);
                      setExplanation(null);
                    }}
                  >
                    <Person
                      user={a.user}
                      size="sm"
                      name={accountName(a.user)}
                      sub={notes.join(", ") || a.user?.phone || a.user?.email}
                    />
                    <Tag tone={lv.tone}>
                      {a.trust?.score ?? 0} · {lv.label}
                    </Tag>
                  </button>
                );
              })}
            </div>
          ) : (
            <Empty
              icon="verified_user"
              title="Chưa có ai đăng nhập"
              text={`Không có lượt đăng nhập nào trong ${days} ngày qua.`}
            />
          )}
        </Section>
        <div className="kit-stack">
          {detailError ? (
            <Section flush>
              <LoadError what="chi tiết tài khoản" error={detailError} onRetry={refetchDetail} />
            </Section>
          ) : detail ? (
            <AccountDetail
              detail={detail}
              explanation={explanation?.userId === selectedUserId ? explanation : null}
              onExplain={explain}
              explaining={explaining}
            />
          ) : selectedUserId && fetchingDetail ? (
            <Section flush>
              <RowsLoading rows={4} />
            </Section>
          ) : (
            <Section flush>
              <Empty icon="person_search" title="Chọn một tài khoản để xem chi tiết" />
            </Section>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <DashboardLayout>
      <DashboardNavbar />
      <PageTop
        desc="Tài khoản nào đăng nhập khác thường, vì sao, và nên làm gì."
        actions={
          tab === "dashboard" ? (
            <>
              <Pick
                label="Trong"
                value={days}
                onChange={(v) => {
                  setDays(Number(v));
                  setExplanation(null);
                }}
                options={dayOptions.map((d) => ({ value: d, label: `${d} ngày` }))}
              />
              <Button
                variant="outlined"
                color="inherit"
                startIcon={<Icon>refresh</Icon>}
                disabled={fetchingOverview || fetchingDetail}
                onClick={() => {
                  refetch();
                  if (selectedUserId) refetchDetail();
                }}
              >
                Tải lại
              </Button>
            </>
          ) : null
        }
      />
      <div className="kit-stack">
        <div>
          <Segments
            label="Phần của trang"
            value={tab}
            onChange={setTab}
            options={[
              { value: "dashboard", label: "Theo dõi" },
              { value: "settings", label: "Cài đặt" },
            ]}
          />
        </div>
      {tab === "dashboard" ? (
        dashboard
      ) : settingsQuery.isError ? (
        <Section flush>
          <LoadError
            what="cài đặt"
            error={settingsQuery.error}
            onRetry={settingsQuery.refetch}
          />
        </Section>
      ) : (
        <SettingsPanel response={settingsQuery.data} onSave={saveSettings} saving={saving} />
      )}
      </div>
      <Footer />
    </DashboardLayout>
  );
}
