// layouts/NicknameRequestsPage.jsx
// Duyệt yêu cầu đổi biệt danh.
import { useState } from "react";
import Icon from "@mui/material/Icon";
import { toast } from "react-toastify";

import { Button } from "dreamspos/ui";
import {
  Empty,
  FilterBar,
  PageTop,
  Section,
  Segments,
  StatusTag,
  confirmDialog,
  fmtDateTime,
  promptDialog,
} from "dreamspos/kit";
import DashboardLayout from "examples/LayoutContainers/DashboardLayout";
import DashboardNavbar from "examples/Navbars/DashboardNavbar";
import Footer from "examples/Footer";
import {
  useApproveNicknameRequestMutation,
  useListNicknameRequestsQuery,
  useRejectNicknameRequestMutation,
} from "slices/nicknameRequestsApiSlice";
import { LoadError, Person, RowsLoading, errorText } from "layouts/user/ndShared";

const STATUS = { pending: { label: "Chờ duyệt", tone: "warn" } };
const STATUS_OPTIONS = [
  { value: "pending", label: "Chờ duyệt" },
  { value: "approved", label: "Đã duyệt" },
  { value: "rejected", label: "Từ chối" },
  { value: "cancelled", label: "Đã huỷ" },
  { value: "all", label: "Tất cả" },
];
const whoOf = (row) =>
  row.user?.name || row.snapshot?.name || row.user?.nickname || "Chưa có tên";

export default function NicknameRequestsPage() {
  const [status, setStatus] = useState("pending");
  const { currentData, isFetching, isError, error, refetch } = useListNicknameRequestsQuery({
    status,
    limit: 50,
  });
  const [approve, { isLoading: approving }] = useApproveNicknameRequestMutation();
  const [reject, { isLoading: rejecting }] = useRejectNicknameRequestMutation();
  const [counts, setCounts] = useState({});
  if (currentData?.counts && currentData.counts !== counts) setCounts(currentData.counts);

  const items = currentData?.items || [];
  const busy = approving || rejecting;

  const doApprove = async (row) => {
    const ok = await confirmDialog({
      title: "Duyệt đổi biệt danh?",
      text: `${whoOf(row)} đổi từ "${row.oldNickname || "chưa có"}" thành "${row.newNickname}".`,
      confirm: "Duyệt",
    });
    if (!ok) return;
    try {
      await approve(row._id).unwrap();
      toast.success("Đã duyệt đổi biệt danh");
    } catch (err) {
      toast.error(errorText(err, "Chưa duyệt được"));
    }
  };
  const doReject = async (row) => {
    const reason = await promptDialog({
      title: `Từ chối biệt danh "${row.newNickname}"?`,
      text: `${whoOf(row)} nhận được thông báo kèm lý do và vẫn còn nguyên lần đổi.`,
      label: "Lý do từ chối",
      placeholder: "Ví dụ: tên chứa từ nhạy cảm",
      multiline: true,
      confirm: "Từ chối",
      danger: true,
    });
    if (reason === null) return;
    try {
      await reject({ id: row._id, reason }).unwrap();
      toast.success("Đã từ chối yêu cầu");
    } catch (err) {
      toast.error(errorText(err, "Chưa từ chối được"));
    }
  };

  let body;
  if (isError) {
    body = <LoadError what="danh sách yêu cầu" error={error} onRetry={refetch} />;
  } else if (!currentData) {
    body = <RowsLoading rows={3} />;
  } else if (!items.length) {
    body = (
      <Empty
        icon={status === "pending" ? "task_alt" : "inbox"}
        title={status === "pending" ? "Không còn yêu cầu nào chờ duyệt" : "Không có yêu cầu nào"}
        text={
          status === "pending"
            ? "Có người xin đổi biệt danh thì sẽ hiện ở đây."
            : "Chọn trạng thái khác để xem tiếp."
        }
      />
    );
  } else {
    body = (
      <ul className="kit-list" style={{ opacity: isFetching ? 0.6 : 1 }}>
        {items.map((row) => (
          <li className="nd-req" key={row._id}>
            <div className="nd-req-main">
              <Person
                user={row.user}
                name={whoOf(row)}
                sub={[
                  row.user?.phone || row.snapshot?.phone,
                  `Gửi lúc ${fmtDateTime(row.requestedAt || row.createdAt)}`,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              />
              <div className="nd-tags" style={{ fontSize: 16 }}>
                <span className="kit-sub" style={{ fontSize: 16 }}>
                  {row.oldNickname || "Chưa có biệt danh"}
                </span>
                <Icon fontSize="small" aria-label="đổi thành">
                  arrow_forward
                </Icon>
                <strong>{row.newNickname}</strong>
              </div>
              {row.status === "rejected" && row.rejectionReason ? (
                <div className="nd-sub">Lý do từ chối: {row.rejectionReason}</div>
              ) : null}
              {row.status !== "pending" && (row.resolvedBy || row.resolvedAt) ? (
                <div className="nd-sub">
                  Xử lý {row.resolvedAt ? `lúc ${fmtDateTime(row.resolvedAt)}` : ""}
                  {row.resolvedBy?.name || row.resolvedBy?.nickname
                    ? ` bởi ${row.resolvedBy.name || row.resolvedBy.nickname}`
                    : ""}
                </div>
              ) : null}
            </div>
            <div className="nd-req-do">
              {row.status === "pending" ? (
                <>
                  <Button
                    size="small"
                    variant="outlined"
                    color="error"
                    disabled={busy}
                    onClick={() => doReject(row)}
                  >
                    Từ chối
                  </Button>
                  <Button
                    size="small"
                    variant="outlined"
                    color="success"
                    disabled={busy}
                    onClick={() => doApprove(row)}
                  >
                    Duyệt
                  </Button>
                </>
              ) : (
                <StatusTag map={STATUS} value={row.status} />
              )}
            </div>
          </li>
        ))}
      </ul>
    );
  }

  return (
    <DashboardLayout>
      <DashboardNavbar />
      <PageTop
        desc="Người dùng xin đổi biệt danh. Từ chối thì họ vẫn còn nguyên lần đổi."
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
        <FilterBar>
          <Segments
            label="Lọc theo trạng thái"
            value={status}
            onChange={setStatus}
            options={STATUS_OPTIONS.map((o) => ({ ...o, count: counts[o.value] }))}
          />
        </FilterBar>
        <Section flush className="tl-card">
          {body}
        </Section>
      </div>
      <Footer />
    </DashboardLayout>
  );
}
