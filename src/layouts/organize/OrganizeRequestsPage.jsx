// Yêu cầu tổ chức giải: người dùng gửi từ nút "Tổ chức giải" trên web và ứng dụng. Quản trị viên gọi
// lại, chuyển trạng thái (người gửi nhận thông báo) và ghi chú nội bộ.
/* eslint-disable react/prop-types */
import { useEffect, useState } from "react";
import { toast } from "react-toastify";

import { Alert, Button, LinearProgress } from "dreamspos/ui";
import {
  confirmDialog,
  Empty,
  FilterBar,
  fmtDateTime,
  fmtNumber,
  fmtRelative,
  MoreMenu,
  PageTop,
  promptDialog,
  SearchBox,
  Section,
  Segments,
  StatusTag,
} from "dreamspos/kit";
import DashboardLayout from "examples/LayoutContainers/DashboardLayout";
import DashboardNavbar from "examples/Navbars/DashboardNavbar";
import Footer from "examples/Footer";
import {
  useGetOrganizeRequestsQuery,
  useUpdateOrganizeRequestMutation,
} from "slices/organizeAdminApiSlice";
import "./organizeRequests.css";

const STATUS = {
  new: { label: "Chờ liên hệ", tone: "warn", icon: "schedule" },
  contacted: { label: "Đã liên hệ", tone: "info", icon: "call" },
  organizing: { label: "Đang tổ chức", tone: "purple", icon: "emoji_events" },
  done: { label: "Hoàn tất", tone: "good", icon: "check_circle" },
  cancelled: { label: "Đã huỷ", tone: "default", icon: "cancel" },
};
// Bước kế tiếp thường gặp, đặt thành nút; các trạng thái khác nằm trong menu ba chấm
const NEXT = {
  new: ["contacted", "Đánh dấu đã liên hệ"],
  contacted: ["organizing", "Bắt đầu tổ chức"],
  organizing: ["done", "Đánh dấu hoàn tất"],
};

function RequestRow({ r }) {
  const [update, { isLoading }] = useUpdateOrganizeRequestMutation();
  const save = async (body, ok) => {
    try {
      await update({ id: r._id, ...body }).unwrap();
      toast.success(ok);
    } catch (e) {
      toast.error(e?.data?.message || "Không lưu được thay đổi. Thử lại sau ít phút.");
    }
  };
  const moveTo = async (status) => {
    const { label } = STATUS[status];
    const ok = await confirmDialog({
      title: `Chuyển sang “${label}”?`,
      text: `Người gửi yêu cầu “${r.name}” sẽ nhận được thông báo.`,
      confirm: `Chuyển sang ${label.toLowerCase()}`,
      danger: status === "cancelled",
    });
    if (ok) save({ status }, `Đã chuyển sang “${label}” và báo người gửi.`);
  };
  const editNote = async () => {
    const note = await promptDialog({
      title: "Ghi chú nội bộ",
      text: `Yêu cầu ${r.code}. Chỉ quản trị viên thấy ghi chú này.`,
      label: "Ghi chú",
      value: r.adminNote || "",
      multiline: true,
    });
    if (note !== null) save({ adminNote: note }, "Đã lưu ghi chú.");
  };
  const next = NEXT[r.status];
  const sender = r.user?.name
    ? [`${r.user.name}${r.user.nickname ? ` (${r.user.nickname})` : ""}`, r.user.phone]
        .filter(Boolean)
        .join(" · ")
    : "";

  return (
    <li className="kit-item or-item">
      <div className="or-body">
        <div className="or-line">
          <span className="kit-item-name">{r.name}</span>
          <StatusTag map={STATUS} value={r.status || "new"} />
        </div>
        <span>{[r.location, r.timeText].filter(Boolean).join(" · ")}</span>
        <span className="kit-sub">
          {[(r.events || []).join(", "), r.teams ? `dự kiến ${fmtNumber(r.teams)} đội` : ""]
            .filter(Boolean)
            .join(" · ")}
        </span>
        {r.note ? (
          <p className="or-note">
            <b>Người gửi ghi</b>
            {r.note}
          </p>
        ) : null}
        <span className="kit-sub" title={fmtDateTime(r.createdAt)}>
          {`Mã ${r.code} · gửi ${fmtRelative(r.createdAt)}`}
        </span>
      </div>
      <div className="or-body">
        <strong>{r.contactName || "Không ghi tên liên hệ"}</strong>
        {r.phone ? <a className="or-tel" href={`tel:${r.phone}`}>{r.phone}</a> : null}
        {sender ? <span className="kit-sub">Tài khoản gửi: {sender}</span> : null}
        {r.adminNote ? (
          <p className="or-note">
            <b>Ghi chú nội bộ</b>
            {r.adminNote}
          </p>
        ) : null}
        <button type="button" className="kit-link" disabled={isLoading} onClick={editNote}>
          {r.adminNote ? "Sửa ghi chú" : "Thêm ghi chú nội bộ"}
        </button>
      </div>
      <div className="or-do">
        {next ? (
          <Button
            size="small"
            variant="outlined"
            color="inherit"
            disabled={isLoading}
            onClick={() => moveTo(next[0])}
          >
            {next[1]}
          </Button>
        ) : null}
        <MoreMenu
          label="Chuyển trạng thái khác"
          items={[
            r.phone && {
              label: `Gọi ${r.phone}`,
              icon: "call",
              onClick: () => {
                window.location.href = `tel:${r.phone}`;
              },
            },
            "-",
            ...Object.entries(STATUS)
              .filter(([k]) => k !== r.status)
              .map(([k, v]) => ({
                label: `Chuyển sang ${v.label.toLowerCase()}`,
                icon: v.icon,
                danger: k === "cancelled",
                disabled: isLoading,
                onClick: () => moveTo(k),
              })),
          ]}
        />
      </div>
    </li>
  );
}

export default function OrganizeRequestsPage() {
  const [status, setStatus] = useState("");
  const [typed, setTyped] = useState("");
  const [q, setQ] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => setQ(typed.trim()), 350);
    return () => clearTimeout(timer);
  }, [typed]);

  const { data, currentData, isFetching, error, refetch } = useGetOrganizeRequestsQuery(
    { status, q },
    { pollingInterval: 60000 }
  );
  const counts = data?.counts || {};
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  const list = currentData?.requests || [];
  const filtering = Boolean(status || typed);
  const clear = () => {
    setStatus("");
    setTyped("");
  };

  return (
    <DashboardLayout>
      <DashboardNavbar />
      <PageTop desc="Người dùng gửi từ nút “Tổ chức giải” trên web và ứng dụng. Gọi lại cho họ rồi chuyển trạng thái, người gửi sẽ nhận được thông báo." />
      <div className="kit-stack">
        <FilterBar onClear={filtering ? clear : undefined}>
          <Segments
            label="Trạng thái"
            value={status}
            onChange={setStatus}
            options={[
              { value: "", label: "Tất cả", count: total },
              ...Object.entries(STATUS).map(([value, v]) => ({
                value,
                label: v.label,
                count: counts[value] || 0,
              })),
            ]}
          />
          <SearchBox
            value={typed}
            onChange={setTyped}
            placeholder="Tìm mã, tên giải, số điện thoại"
            onEnter={() => setQ(typed.trim())}
          />
        </FilterBar>

        {error ? (
          <Alert
            severity="error"
            action={
              <Button size="small" color="inherit" onClick={refetch}>
                Tải lại
              </Button>
            }
          >
            {error?.data?.message || "Không tải được danh sách yêu cầu."}
          </Alert>
        ) : null}

        {!error || list.length ? (
          <Section flush className="or-card">
            {isFetching && !currentData ? <LinearProgress /> : null}
            {list.length ? (
              <ul className="kit-list">
                {list.map((r) => (
                  <RequestRow key={r._id} r={r} />
                ))}
              </ul>
            ) : null}
            {currentData && !list.length ? (
              <Empty
                icon={filtering ? "search_off" : "inbox"}
                title={filtering ? "Không có yêu cầu nào khớp" : "Chưa có yêu cầu nào"}
                text={
                  filtering
                    ? "Thử đổi trạng thái hoặc xoá chữ đang tìm."
                    : "Khi có người bấm “Tổ chức giải”, yêu cầu sẽ hiện ở đây."
                }
                action={
                  filtering ? (
                    <Button variant="outlined" color="inherit" onClick={clear}>
                      Xoá lọc
                    </Button>
                  ) : null
                }
              />
            ) : null}
          </Section>
        ) : null}
      </div>
      <Footer />
    </DashboardLayout>
  );
}
