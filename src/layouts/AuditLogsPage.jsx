// Lịch sử thay đổi tài khoản: ai sửa gì, lúc nào, trước và sau.
/* global process */
/* eslint-disable react/prop-types */
import { useEffect, useMemo, useState } from "react";
import Icon from "@mui/material/Icon";
import {
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  TextField,
} from "dreamspos/ui";
import {
  Empty,
  Facts,
  FilterBar,
  Fold,
  PageTop,
  Pick,
  SearchBox,
  Section,
  Segments,
  Tag,
  fmtDate,
  fmtDateTime,
  fmtNumber,
  fmtRelative,
} from "dreamspos/kit";
import DashboardLayout from "examples/LayoutContainers/DashboardLayout";
import DashboardNavbar from "examples/Navbars/DashboardNavbar";
import Footer from "examples/Footer";
import { useGetAuditUsersSummaryQuery, useGetUserAuditQuery } from "slices/adminApiSlice";
import { LoadError, Pager, Person, RowsLoading, deviceOf } from "layouts/user/ndShared";
import { GENDER_LABEL, KYC_STATUS, roleText } from "layouts/user/userConstants";

const LIMIT = 20;

const ACTIONS = {
  UPDATE: { label: "Sửa", verb: "đã sửa", tone: "info", count: "updateCount" },
  CREATE: { label: "Tạo mới", verb: "đã tạo", tone: "good", count: "createCount" },
  DELETE: { label: "Xoá", verb: "đã xoá", tone: "bad", count: "deleteCount" },
  OTHER: { label: "Việc khác", verb: "đã đổi", tone: "default", count: "otherCount" },
};
const ACTION_OPTIONS = [
  { value: "", label: "Tất cả" },
  ...Object.entries(ACTIONS).map(([value, a]) => ({ value, label: a.label })),
];
const CATEGORY_OPTIONS = [
  { value: "all", label: "Tất cả" },
  { value: "profile", label: "Hồ sơ" },
  { value: "kyc", label: "Căn cước" },
  { value: "security", label: "Bảo mật" },
  { value: "ranking", label: "Điểm trình" },
  { value: "permission", label: "Vai trò và quyền" },
];

const FIELD_LABEL = {
  name: "Họ tên",
  nickname: "Biệt danh",
  avatar: "Ảnh đại diện",
  cover: "Ảnh bìa",
  dob: "Ngày sinh",
  gender: "Giới tính",
  province: "Tỉnh, thành phố",
  phone: "Số điện thoại",
  email: "Email",
  bio: "Giới thiệu",
  cccd: "Số căn cước",
  cccdStatus: "Trạng thái căn cước",
  cccdImages: "Ảnh căn cước",
  "cccdImages.front": "Ảnh căn cước mặt trước",
  "cccdImages.back": "Ảnh căn cước mặt sau",
  verified: "Xác minh tài khoản",
  phoneVerified: "Xác minh số điện thoại",
  password: "Mật khẩu",
  role: "Vai trò",
  roles: "Vai trò",
  isSuperUser: "Quyền quản trị cấp cao",
  isAdmin: "Quyền quản trị",
  isCoach: "Huấn luyện viên",
  isCommentator: "Bình luận viên",
  isDeleted: "Đã xoá tài khoản",
  single: "Điểm đơn",
  double: "Điểm đôi",
  "localRatings.singles": "Điểm đơn",
  "localRatings.doubles": "Điểm đôi",
  "evaluator.enabled": "Quyền chấm trình",
  "evaluator.gradingScopes.provinces": "Tỉnh được chấm trình",
  "evaluator.gradingScopes.sports": "Môn được chấm trình",
};
const fieldLabel = (f) => FIELD_LABEL[f] || f || "Mục khác";

const VALUE_LABEL = {
  gender: GENDER_LABEL,
  cccdStatus: Object.fromEntries(Object.entries(KYC_STATUS).map(([k, v]) => [k, v.label])),
  verified: { pending: "Chờ xác minh", verified: "Đã xác minh" },
};
const ISO_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/;

const fmtVal = (field, v) => {
  if (v === null || v === undefined || v === "") return "Trống";
  if (/password|token|secret/i.test(field)) return "Đã ẩn";
  if (typeof v === "boolean") return v ? "Có" : "Không";
  if (field === "role") return roleText(v);
  if (VALUE_LABEL[field]?.[v]) return VALUE_LABEL[field][v];
  if (typeof v === "string" && ISO_RE.test(v)) return field === "dob" ? fmtDate(v) : fmtDateTime(v);
  let s = v;
  if (Array.isArray(v) && v.every((x) => typeof x !== "object")) s = v.join(", ") || "Trống";
  else if (typeof v === "object") s = JSON.stringify(v);
  s = String(s).trim() || "Trống";
  return s.length > 220 ? `${s.slice(0, 220)}…` : s;
};

/* ---- image diff helpers ---- */
const ASSET_ORIGIN = (() => {
  try {
    return new URL(process.env.REACT_APP_API_URL || "").origin;
  } catch {
    return "";
  }
})();

const IMAGE_EXT_RE = /\.(png|jpe?g|webp|gif|avif|bmp|svg)(\?|#|$)/i;
const IMAGE_FIELD_RE = /(avatar|cover|cccd|image|photo|banner|logo|poster|thumb)/i;

function resolveAssetUrl(v) {
  const s = String(v || "").trim();
  if (!s) return "";
  if (/^https?:\/\//i.test(s)) return s;
  if (s.startsWith("/uploads/")) return ASSET_ORIGIN ? `${ASSET_ORIGIN}${s}` : s;
  if (s.startsWith("uploads/")) return ASSET_ORIGIN ? `${ASSET_ORIGIN}/${s}` : `/${s}`;
  return "";
}

// Lấy danh sách URL ảnh từ giá trị thay đổi (string / array / object)
function extractImageUrls(field, val) {
  const fieldIsImage = IMAGE_FIELD_RE.test(String(field || ""));
  const out = [];
  const push = (x) => {
    const u = resolveAssetUrl(x);
    if (u && (IMAGE_EXT_RE.test(u) || fieldIsImage)) out.push(u);
  };
  const walk = (v) => {
    if (!v) return;
    if (typeof v === "string") push(v);
    else if (Array.isArray(v)) v.forEach(walk);
    else if (typeof v === "object") Object.values(v).forEach(walk);
  };
  walk(val);
  return [...new Set(out)];
}

// Tên việc do máy chủ ghi kèm
const NOTE = {
  updateUserProfile: "Tự sửa trong trang hồ sơ",
  managerUpdateRegPlayerAvatar: "Đổi ảnh trong đơn đăng ký giải",
};

const userName = (row) =>
  row?.user?.name || row?.user?.email || row?.user?.phone || "Tài khoản không còn";

const actorText = (log) => {
  const { id, kind } = log?.actor || {};
  if (id && String(id) === String(log.entityId)) return "Chính người dùng";
  if (kind === "admin") return "Quản trị viên";
  if (kind === "system") return "Hệ thống";
  return id ? "Người dùng khác" : "Không rõ ai";
};

function ImageThumb({ url }) {
  const [err, setErr] = useState(false);
  if (err) return <span className="nd-sub">Không mở được ảnh</span>;
  return (
    <a href={url} target="_blank" rel="noreferrer" title="Mở ảnh gốc">
      <img className="nd-thumb" src={url} alt="" loading="lazy" onError={() => setErr(true)} />
    </a>
  );
}

function DiffValue({ field, value, label }) {
  const imgs = useMemo(() => extractImageUrls(field, value), [field, value]);
  return (
    <div>
      <span className="nd-sub">{label}</span>
      {imgs.length ? (
        <div className="kit-row">
          {imgs.map((u) => (
            <ImageThumb key={u} url={u} />
          ))}
        </div>
      ) : (
        <div className="nd-diff-val">{fmtVal(field, value)}</div>
      )}
    </div>
  );
}

function LogRow({ log, onActor }) {
  const a = ACTIONS[log.action] || ACTIONS.UPDATE;
  const changes = log.changes || [];
  const names = [...new Set(changes.map((c) => fieldLabel(c.field)))];
  const what =
    names.length > 3
      ? `${names.slice(0, 3).join(", ")} và ${names.length - 3} mục khác`
      : names.join(", ");
  const actorId = log?.actor?.id;
  const diff = (c, i) => (
    <div className="nd-diff" key={`${log._id}-${i}`}>
      <strong>{fieldLabel(c.field)}</strong>
      <DiffValue field={c.field} value={c.from} label="Trước" />
      <DiffValue field={c.field} value={c.to} label="Sau" />
    </div>
  );
  return (
    <li className="kit-item nd-log">
      <time dateTime={log.createdAt}>{fmtDateTime(log.createdAt)}</time>
      <div>
        <strong>{actorText(log)}</strong> {a.verb} {what || "tài khoản"}
        {log.note ? <div className="nd-sub">{NOTE[log.note] || log.note}</div> : null}
        {changes.slice(0, 4).map(diff)}
        {changes.length > 4 ? (
          <Fold title={`Xem ${changes.length - 4} thay đổi còn lại`}>
            {changes.slice(4).map((c, i) => diff(c, i + 4))}
          </Fold>
        ) : null}
        <Fold>
          <Facts
            rows={[
              ["Mã người làm", actorId || "—"],
              ["Thiết bị", deviceOf(log?.actor?.userAgent)],
              ["Địa chỉ IP", log?.actor?.ip || "—"],
              ["Tên trường đã đổi", changes.map((c) => c.field).join(", ") || "—"],
              ["Mã bản ghi", log._id],
            ]}
          />
          {actorId ? (
            <Button
              size="small"
              variant="outlined"
              color="inherit"
              sx={{ mt: 1.5 }}
              onClick={() => onActor(String(actorId))}
            >
              Chỉ xem việc của người này
            </Button>
          ) : null}
        </Fold>
      </div>
      <Tag tone={a.tone}>{a.label}</Tag>
    </li>
  );
}

// Máy chủ hiểu "không chọn việc" là chỉ xem việc sửa, nên ở đây luôn chọn rõ một việc.
const firstAction = (row) =>
  Object.keys(ACTIONS).find((k) => row?.[ACTIONS[k].count] > 0) || "UPDATE";

function UserHistoryDialog({ row, onClose }) {
  const empty = { category: "all", from: "", to: "", field: "", actorId: "" };
  const [action, setAction] = useState(() => firstAction(row));
  const [f, setF] = useState(empty);
  const [page, setPage] = useState(1);
  const set = (patch) => {
    setF((s) => ({ ...s, ...patch }));
    setPage(1);
  };
  const { data, isFetching, error, refetch } = useGetUserAuditQuery({
    userId: row.userId || row._id,
    page,
    limit: LIMIT,
    action,
    category: f.category || undefined,
    from: f.from || undefined,
    to: f.to || undefined,
    field: f.field.trim() || undefined,
    actorId: f.actorId.trim() || undefined,
  });
  const items = data?.items || [];
  const extra = [f.field, f.actorId].filter((v) => v.trim()).length;
  const filtering = f.category !== "all" || f.from || f.to || extra > 0;

  let body;
  if (error) {
    body = <LoadError what="lịch sử" error={error} onRetry={refetch} />;
  } else if (!data) {
    body = <RowsLoading rows={3} />;
  } else if (!items.length) {
    body = (
      <Empty
        icon="history"
        title="Không có thay đổi nào khớp"
        text="Thử chọn việc khác hoặc bỏ bớt điều kiện lọc."
      />
    );
  } else {
    body = (
      <>
        <ul className="kit-list" style={{ opacity: isFetching ? 0.6 : 1 }}>
          {items.map((log) => (
            <LogRow key={log._id} log={log} onActor={(actorId) => set({ actorId })} />
          ))}
        </ul>
        <Pager
          page={page}
          pageSize={LIMIT}
          shown={items.length}
          total={data.total}
          unit="lần"
          onChange={setPage}
        />
      </>
    );
  }

  return (
    <Dialog open onClose={onClose} maxWidth="lg" fullWidth>
      <DialogTitle>Lịch sử của {userName(row)}</DialogTitle>
      <DialogContent>
        <div className="kit-stack">
          <p className="kit-sub">{[row.user?.email, row.user?.phone].filter(Boolean).join(" · ")}</p>
          <FilterBar onClear={filtering ? () => set(empty) : undefined}>
            <Segments
              label="Việc"
              value={action}
              onChange={(v) => {
                setAction(v);
                setPage(1);
              }}
              options={Object.entries(ACTIONS).map(([value, a]) => ({
                value,
                label: a.label,
              }))}
            />
            <Pick
              label="Phần"
              value={f.category}
              onChange={(category) => set({ category })}
              options={CATEGORY_OPTIONS}
            />
            <DateRange from={f.from} to={f.to} onChange={set} />
          </FilterBar>
          <Fold title={extra ? `Lọc thêm (đang dùng ${extra})` : "Lọc thêm"}>
            <div className="nd-form">
              <TextField
                fullWidth
                size="small"
                label="Tên trường"
                placeholder="avatar"
                helperText="Gõ đúng tên trường trong hệ thống"
                value={f.field}
                onChange={(e) => set({ field: e.target.value })}
              />
              <TextField
                fullWidth
                size="small"
                label="Mã người làm"
                value={f.actorId}
                onChange={(e) => set({ actorId: e.target.value })}
              />
            </div>
          </Fold>
          <div>{body}</div>
        </div>
      </DialogContent>
      <DialogActions>
        <Button color="inherit" variant="outlined" onClick={refetch} disabled={isFetching}>
          Tải lại
        </Button>
        <Button color="inherit" variant="outlined" onClick={onClose}>
          Đóng
        </Button>
      </DialogActions>
    </Dialog>
  );
}

function DateRange({ from, to, onChange }) {
  return (
    <>
      <label className="nd-date">
        <span>Từ</span>
        <input
          type="date"
          value={from}
          max={to || undefined}
          onChange={(e) => onChange({ from: e.target.value })}
        />
      </label>
      <label className="nd-date">
        <span>Đến</span>
        <input
          type="date"
          value={to}
          min={from || undefined}
          onChange={(e) => onChange({ to: e.target.value })}
        />
      </label>
    </>
  );
}

export default function AuditLogsPage() {
  const [searchInput, setSearchInput] = useState("");
  const [q, setQ] = useState("");
  const [action, setAction] = useState("");
  const [category, setCategory] = useState("all");
  const [range, setRange] = useState({ from: "", to: "" });
  const [page, setPage] = useState(1);
  const [openUser, setOpenUser] = useState(null);

  useEffect(() => {
    const t = setTimeout(() => {
      setQ(searchInput.trim());
      setPage(1);
    }, 350);
    return () => clearTimeout(t);
  }, [searchInput]);

  const { data, isFetching, refetch, error } = useGetAuditUsersSummaryQuery(
    {
      page,
      limit: LIMIT,
      q: q || undefined,
      action: action || undefined,
      category: category || undefined,
      from: range.from || undefined,
      to: range.to || undefined,
    },
    { refetchOnMountOrArgChange: true }
  );
  const items = data?.items || [];
  const sum = (key) => items.reduce((n, x) => n + (x[key] || 0), 0);
  const filtering = Boolean(
    searchInput || action || category !== "all" || range.from || range.to
  );
  const clear = () => {
    setSearchInput("");
    setAction("");
    setCategory("all");
    setRange({ from: "", to: "" });
    setPage(1);
  };

  let body;
  if (error) {
    body = <LoadError what="lịch sử thay đổi" error={error} onRetry={refetch} />;
  } else if (!data) {
    body = <RowsLoading />;
  } else if (!items.length) {
    body = (
      <Empty
        icon="history"
        title={filtering ? "Không có tài khoản nào khớp" : "Chưa có thay đổi nào"}
        text={
          filtering
            ? "Thử bỏ bớt điều kiện lọc hoặc chọn khoảng ngày rộng hơn."
            : "Khi người dùng tự sửa hồ sơ, hoặc ban tổ chức đổi ảnh của họ trong đơn đăng ký giải, lần sửa đó hiện ở đây."
        }
      />
    );
  } else {
    body = (
      <>
        <ul className="kit-list" style={{ opacity: isFetching ? 0.6 : 1 }}>
          {items.map((row) => {
            const last = ACTIONS[row.lastAction] || ACTIONS.OTHER;
            const fields = (row.lastFields || []).filter(Boolean).map(fieldLabel);
            return (
              <li className="kit-item nd-audit" key={row.userId}>
                <Person
                  user={row.user}
                  name={userName(row)}
                  sub={[row.user?.phone, row.user?.email].filter(Boolean).join(" · ")}
                  onClick={() => setOpenUser(row)}
                >
                  {row.user?.role && row.user.role !== "user" ? (
                    <Tag tone="purple">{roleText(row.user.role)}</Tag>
                  ) : null}
                </Person>
                <div>
                  <div title={fmtDateTime(row.lastAt)}>
                    {last.label} {fields.length ? fields.join(", ").toLowerCase() : "tài khoản"},{" "}
                    {fmtRelative(row.lastAt)}
                  </div>
                  <div className="nd-sub">
                    {fmtNumber(row.total)} lần:{" "}
                    {Object.values(ACTIONS)
                      .filter((a) => row[a.count] > 0)
                      .map((a) => `${fmtNumber(row[a.count])} ${a.label.toLowerCase()}`)
                      .join(", ")}
                  </div>
                </div>
                <Button
                  size="small"
                  variant="outlined"
                  color="inherit"
                  onClick={() => setOpenUser(row)}
                >
                  Xem lịch sử
                </Button>
              </li>
            );
          })}
        </ul>
        <Pager
          page={page}
          pageSize={LIMIT}
          shown={items.length}
          total={data.total}
          unit="tài khoản"
          onChange={setPage}
        />
      </>
    );
  }

  return (
    <DashboardLayout>
      <DashboardNavbar />
      <PageTop
        desc="Hồ sơ của ai đã đổi, đổi gì và lúc nào, có trước và sau. Việc quản trị viên sửa ở trang Quản lý người dùng chưa được ghi ở đây."
        actions={
          <Button
            variant="outlined"
            color="inherit"
            startIcon={<Icon>refresh</Icon>}
            disabled={isFetching}
            onClick={() => refetch()}
          >
            Tải lại
          </Button>
        }
      />
      <div className="kit-stack">
        <FilterBar onClear={filtering ? clear : undefined}>
          <SearchBox
            value={searchInput}
            onChange={setSearchInput}
            placeholder="Tên, email, số điện thoại, mã người dùng"
          />
          <Pick
            label="Việc"
            value={action}
            onChange={(v) => {
              setAction(v);
              setPage(1);
            }}
            options={ACTION_OPTIONS}
          />
          <Pick
            label="Phần"
            value={category}
            onChange={(v) => {
              setCategory(v);
              setPage(1);
            }}
            options={CATEGORY_OPTIONS}
          />
          <DateRange
            from={range.from}
            to={range.to}
            onChange={(patch) => {
              setRange((r) => ({ ...r, ...patch }));
              setPage(1);
            }}
          />
        </FilterBar>
        <Section
          flush
          title="Tài khoản có thay đổi"
          desc={
            items.length
              ? `Trang này có ${fmtNumber(sum("total"))} lần thay đổi: ${Object.values(ACTIONS)
                  .map((a) => `${fmtNumber(sum(a.count))} ${a.label.toLowerCase()}`)
                  .join(", ")}.`
              : undefined
          }
        >
          {body}
        </Section>
      </div>
      <Footer />
      {openUser ? (
        <UserHistoryDialog key={openUser.userId} row={openUser} onClose={() => setOpenUser(null)} />
      ) : null}
    </DashboardLayout>
  );
}
