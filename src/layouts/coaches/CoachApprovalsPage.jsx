// layouts/coaches/CoachApprovalsPage.jsx
// Duyệt đơn làm huấn luyện viên và thành tích bổ sung.
/* eslint-disable react/prop-types */
import { useState } from "react";
import Icon from "@mui/material/Icon";
import { toast } from "react-toastify";

import {
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  MenuItem,
  TextField,
} from "dreamspos/ui";
import {
  Empty,
  FilterBar,
  MoreMenu,
  PageTop,
  Section,
  Segments,
  StatusTag,
  Tag,
  fmtDateTime,
  fmtMoney,
  promptDialog,
} from "dreamspos/kit";
import DashboardLayout from "examples/LayoutContainers/DashboardLayout";
import DashboardNavbar from "examples/Navbars/DashboardNavbar";
import Footer from "examples/Footer";
import {
  useApproveCoachAchievementMutation,
  useApproveCoachApplicationMutation,
  useListCoachAchievementsQuery,
  useListCoachApplicationsQuery,
  usePatchCoachAchievementMutation,
  useRejectCoachAchievementMutation,
  useRejectCoachApplicationMutation,
} from "slices/adminApiSlice";
import { LoadError, Person, RowsLoading, errorText, nameOf } from "layouts/user/ndShared";

const LEVEL_LABEL = {
  national: "Cấp quốc gia",
  regional: "Cấp khu vực",
  local: "Cấp địa phương",
  club: "Cấp câu lạc bộ",
  other: "Cấp khác",
};
const STATUS = { pending: { label: "Chờ duyệt", tone: "warn" } };
const STATUS_OPTIONS = [
  { value: "pending", label: "Chờ duyệt" },
  { value: "approved", label: "Đã duyệt" },
  { value: "rejected", label: "Từ chối" },
];
const APP_STATUS_OPTIONS = [...STATUS_OPTIONS, { value: "cancelled", label: "Người gửi đã huỷ" }];
const VIEWS = [
  { value: "apps", label: "Đơn làm huấn luyện viên" },
  { value: "achs", label: "Thành tích bổ sung" },
];

function AchievementLine({ a }) {
  return (
    <div>
      <div className="nd-tags">
        <strong>{a.title}</strong>
        {a.year ? <Tag>{a.year}</Tag> : null}
        <Tag>{LEVEL_LABEL[a.level] || LEVEL_LABEL.other}</Tag>
      </div>
      {a.description ? <div className="nd-sub">{a.description}</div> : null}
    </div>
  );
}

function Application({ app, onApprove, onReject, busy }) {
  const u = app.user || {};
  const wait = app.status === "pending";
  return (
    <li className="nd-req">
      <div className="nd-req-main">
        <Person
          user={u}
          sub={[u.name ? u.nickname : null, u.phone, u.province].filter(Boolean).join(" · ")}
        />
        <div>
          <strong>{app.headline || "Chưa viết giới thiệu ngắn"}</strong>
          <div className="nd-sub kit-num">
            {[
              app.experienceYears ? `${app.experienceYears} năm kinh nghiệm` : "Chưa khai kinh nghiệm",
              app.hourlyRate ? `${fmtMoney(app.hourlyRate)} một giờ` : "Chưa ghi giá",
              `Gửi lúc ${fmtDateTime(app.createdAt)}`,
            ].join(" · ")}
          </div>
        </div>
        {app.bio ? <p className="nd-quote">{app.bio}</p> : null}
        {app.specialties?.length ? (
          <div className="nd-tags">
            <span className="nd-sub">Chuyên môn</span>
            {app.specialties.map((s) => (
              <Tag key={s}>{s}</Tag>
            ))}
          </div>
        ) : null}
        {app.proposedAchievements?.length ? (
          <div>
            <div className="nd-sub">Thành tích kê khai ({app.proposedAchievements.length})</div>
            <ul className="nd-list">
              {app.proposedAchievements.map((a, i) => (
                <li key={`${a.title}-${i}`}>
                  <AchievementLine a={a} />
                </li>
              ))}
            </ul>
          </div>
        ) : null}
        {app.note ? <div className="nd-sub">Lời nhắn của người gửi: {app.note}</div> : null}
        {wait ? null : (
          <div className="nd-sub">
            {app.reviewedBy ? `${nameOf(app.reviewedBy)} xử lý` : "Đã xử lý"}
            {app.reviewedAt ? ` lúc ${fmtDateTime(app.reviewedAt)}` : ""}
            {app.adminNote ? `. Ghi chú: ${app.adminNote}` : ""}
          </div>
        )}
      </div>
      <div className="nd-req-do">
        {wait ? (
          <>
            <Button
              size="small"
              variant="outlined"
              color="error"
              disabled={busy}
              onClick={() => onReject(app)}
            >
              Từ chối
            </Button>
            <Button
              size="small"
              variant="outlined"
              color="success"
              disabled={busy}
              onClick={() => onApprove(app)}
            >
              Duyệt đơn
            </Button>
          </>
        ) : (
          <StatusTag map={STATUS} value={app.status} />
        )}
      </div>
    </li>
  );
}

function Achievement({ ach, onApprove, onReject, onEdit, busy }) {
  const wait = ach.status === "pending";
  return (
    <li className="nd-req">
      <div className="nd-req-main">
        <Person user={ach.coach} sub={`Gửi lúc ${fmtDateTime(ach.createdAt)}`} />
        <AchievementLine a={ach} />
        {ach.adminNote ? (
          <div className="nd-sub">Ghi chú của quản trị: {ach.adminNote}</div>
        ) : null}
      </div>
      <div className="nd-req-do">
        {wait ? (
          <>
            <Button
              size="small"
              variant="outlined"
              color="error"
              disabled={busy}
              onClick={() => onReject(ach)}
            >
              Từ chối
            </Button>
            <Button
              size="small"
              variant="outlined"
              color="success"
              disabled={busy}
              onClick={() => onApprove(ach)}
            >
              Duyệt thành tích
            </Button>
            <MoreMenu
              items={[{ label: "Sửa thành tích", icon: "edit", onClick: () => onEdit(ach) }]}
            />
          </>
        ) : (
          <StatusTag map={STATUS} value={ach.status} />
        )}
      </div>
    </li>
  );
}

function EditAchievementDialog({ ach, onClose, onSave }) {
  const [form, setForm] = useState({});
  const [saving, setSaving] = useState(false);
  const merged = { ...ach, ...form };
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const save = async () => {
    setSaving(true);
    const ok = await onSave(ach._id, form);
    if (ok) onClose();
    else setSaving(false);
  };
  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="sm">
      <DialogTitle>Sửa thành tích</DialogTitle>
      <DialogContent>
        <div className="nd-form">
          <TextField
            className="nd-full"
            fullWidth
            label="Tên thành tích"
            value={merged.title || ""}
            onChange={set("title")}
          />
          <TextField
            fullWidth
            label="Năm"
            type="number"
            value={merged.year || ""}
            onChange={set("year")}
          />
          <TextField
            select
            fullWidth
            label="Cấp"
            value={merged.level || "other"}
            onChange={set("level")}
          >
            {Object.entries(LEVEL_LABEL).map(([k, v]) => (
              <MenuItem key={k} value={k}>
                {v}
              </MenuItem>
            ))}
          </TextField>
          <TextField
            className="nd-full"
            fullWidth
            multiline
            minRows={3}
            label="Mô tả"
            value={merged.description || ""}
            onChange={set("description")}
          />
          <TextField
            select
            fullWidth
            label="Trạng thái"
            value={merged.status || "pending"}
            onChange={set("status")}
          >
            {STATUS_OPTIONS.map((o) => (
              <MenuItem key={o.value} value={o.value}>
                {o.label}
              </MenuItem>
            ))}
          </TextField>
        </div>
      </DialogContent>
      <DialogActions>
        <Button variant="outlined" color="inherit" onClick={onClose}>
          Huỷ
        </Button>
        <Button variant="contained" disabled={saving} onClick={save}>
          {saving ? "Đang lưu…" : "Lưu thay đổi"}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

export default function CoachApprovalsPage() {
  const [view, setView] = useState("apps");
  const [appStatus, setAppStatus] = useState("pending");
  const [achStatus, setAchStatus] = useState("pending");
  const [editAch, setEditAch] = useState(null);

  const isApps = view === "apps";
  const apps = useListCoachApplicationsQuery({ status: appStatus, limit: 50 });
  const achs = useListCoachAchievementsQuery({ status: achStatus, limit: 50 }, { skip: isApps });

  const [approveApp, a1] = useApproveCoachApplicationMutation();
  const [rejectApp, a2] = useRejectCoachApplicationMutation();
  const [approveAch, a3] = useApproveCoachAchievementMutation();
  const [rejectAch, a4] = useRejectCoachAchievementMutation();
  const [patchAch] = usePatchCoachAchievementMutation();
  const busy = a1.isLoading || a2.isLoading || a3.isLoading || a4.isLoading;

  const run = async (promise, message) => {
    try {
      await promise;
      toast.success(message);
      return true;
    } catch (err) {
      toast.error(errorText(err));
      return false;
    }
  };
  const onApproveApp = async (app) => {
    const adminNote = await promptDialog({
      title: `Duyệt ${nameOf(app.user)} làm huấn luyện viên?`,
      text: "Người này có hồ sơ trong danh sách huấn luyện viên, thành tích kê khai được duyệt cùng lúc.",
      label: "Ghi chú (không bắt buộc)",
      multiline: true,
      confirm: "Duyệt đơn",
    });
    if (adminNote === null) return;
    await run(approveApp({ id: app._id, adminNote }).unwrap(), "Đã duyệt đơn huấn luyện viên");
  };
  const onRejectApp = async (app) => {
    const adminNote = await promptDialog({
      title: `Từ chối đơn của ${nameOf(app.user)}?`,
      text: "Ghi rõ lý do để người gửi hiểu và sửa lại đơn.",
      label: "Lý do (không bắt buộc)",
      multiline: true,
      confirm: "Từ chối đơn",
      danger: true,
    });
    if (adminNote === null) return;
    await run(rejectApp({ id: app._id, adminNote }).unwrap(), "Đã từ chối đơn");
  };
  const onRejectAch = async (ach) => {
    const adminNote = await promptDialog({
      title: "Từ chối thành tích này?",
      text: ach.title,
      label: "Lý do (không bắt buộc)",
      multiline: true,
      confirm: "Từ chối",
      danger: true,
    });
    if (adminNote === null) return;
    await run(rejectAch({ id: ach._id, adminNote }).unwrap(), "Đã từ chối thành tích");
  };

  const q = isApps ? apps : achs;
  const status = isApps ? appStatus : achStatus;
  const items = q.currentData?.items || [];
  const what = isApps ? "đơn" : "thành tích";

  let body;
  if (q.isError) {
    body = <LoadError what={`danh sách ${what}`} error={q.error} onRetry={q.refetch} />;
  } else if (!q.currentData) {
    body = <RowsLoading rows={3} />;
  } else if (!items.length) {
    body = (
      <Empty
        icon={status === "pending" ? "task_alt" : "inbox"}
        title={status === "pending" ? `Không còn ${what} nào chờ duyệt` : `Không có ${what} nào`}
        text={
          status === "pending"
            ? "Có người gửi thêm thì sẽ hiện ở đây."
            : "Chọn trạng thái khác để xem tiếp."
        }
      />
    );
  } else {
    body = (
      <ul className="kit-list" style={{ opacity: q.isFetching ? 0.6 : 1 }}>
        {items.map((it) =>
          isApps ? (
            <Application
              key={it._id}
              app={it}
              busy={busy}
              onApprove={onApproveApp}
              onReject={onRejectApp}
            />
          ) : (
            <Achievement
              key={it._id}
              ach={it}
              busy={busy}
              onApprove={(a) => run(approveAch({ id: a._id }).unwrap(), "Đã duyệt thành tích")}
              onReject={onRejectAch}
              onEdit={setEditAch}
            />
          )
        )}
      </ul>
    );
  }

  return (
    <DashboardLayout>
      <DashboardNavbar />
      <PageTop
        desc="Xem đơn và thành tích của người muốn làm huấn luyện viên, rồi duyệt hoặc từ chối."
        actions={
          <Button
            variant="outlined"
            color="inherit"
            startIcon={<Icon>refresh</Icon>}
            disabled={q.isFetching}
            onClick={() => q.refetch()}
          >
            Tải lại
          </Button>
        }
      />
      <div className="kit-stack">
        <FilterBar
          end={
            <Segments
              label="Lọc theo trạng thái"
              value={status}
              onChange={isApps ? setAppStatus : setAchStatus}
              options={isApps ? APP_STATUS_OPTIONS : STATUS_OPTIONS}
            />
          }
        >
          <Segments label="Loại cần duyệt" value={view} onChange={setView} options={VIEWS} />
        </FilterBar>
        <Section flush className="tl-card">
          {body}
        </Section>
      </div>
      {editAch ? (
        <EditAchievementDialog
          ach={editAch}
          onClose={() => setEditAch(null)}
          onSave={(id, patch) => run(patchAch({ id, ...patch }).unwrap(), "Đã lưu thành tích")}
        />
      ) : null}
      <Footer />
    </DashboardLayout>
  );
}
