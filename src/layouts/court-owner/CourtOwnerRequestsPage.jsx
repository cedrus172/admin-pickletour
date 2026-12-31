// layouts/court-owner/CourtOwnerRequestsPage.jsx: duyệt yêu cầu làm chủ sân
import { useState } from "react";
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
  useApproveOwnerRequestMutation,
  useListOwnerRequestsQuery,
  useRejectOwnerRequestMutation,
} from "slices/courtOwnerAdminApiSlice";
import { LoadError, Person, RowsLoading, errorText } from "layouts/user/ndShared";

const STATUS = { pending: { label: "Chờ duyệt", tone: "warn" } };
const STATUS_OPTIONS = [
  { value: "pending", label: "Chờ duyệt" },
  { value: "approved", label: "Đã duyệt" },
  { value: "rejected", label: "Từ chối" },
];
const uname = (u) => u?.nickname || u?.name || "Chưa có tên";

export default function CourtOwnerRequestsPage() {
  const [status, setStatus] = useState("pending");
  const { currentData, isFetching, isError, error, refetch } = useListOwnerRequestsQuery({
    status,
  });
  const [approve, { isLoading: approving }] = useApproveOwnerRequestMutation();
  const [reject, { isLoading: rejecting }] = useRejectOwnerRequestMutation();
  const busy = approving || rejecting;
  const items = currentData?.items || [];

  const doApprove = async (r) => {
    const ok = await confirmDialog({
      title: `Cho ${uname(r.user)} làm chủ sân?`,
      text: "Người này sẽ tạo được cụm sân và nhận đặt sân trên PickleTour.",
      confirm: "Duyệt",
    });
    if (!ok) return;
    try {
      await approve(r._id).unwrap();
      toast.success(`Đã duyệt ${uname(r.user)} làm chủ sân`);
    } catch (e) {
      toast.error(errorText(e, "Chưa duyệt được"));
    }
  };
  const doReject = async (r) => {
    const reason = await promptDialog({
      title: `Từ chối yêu cầu của ${uname(r.user)}?`,
      label: "Lý do từ chối",
      multiline: true,
      confirm: "Từ chối",
      danger: true,
    });
    if (reason === null) return;
    try {
      await reject({ id: r._id, reason }).unwrap();
      toast.success("Đã từ chối yêu cầu");
    } catch (e) {
      toast.error(errorText(e, "Chưa từ chối được"));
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
            ? "Có người đăng ký làm chủ sân thì sẽ hiện ở đây."
            : "Chọn trạng thái khác để xem tiếp."
        }
      />
    );
  } else {
    body = (
      <ul className="kit-list" style={{ opacity: isFetching ? 0.6 : 1 }}>
        {items.map((r) => (
          <li className="nd-req" key={r._id}>
            <div className="nd-req-main">
              <Person
                user={r.user}
                name={uname(r.user)}
                sub={[r.user?.email || r.user?.phone, `Gửi lúc ${fmtDateTime(r.createdAt)}`]
                  .filter(Boolean)
                  .join(" · ")}
              />
              <div>
                <strong>{r.businessName || "Chưa ghi tên sân"}</strong>
                <div className="nd-sub">
                  {[r.address || "Chưa ghi địa chỉ", r.phone].filter(Boolean).join(" · ")}
                </div>
              </div>
              {r.note ? <p className="nd-quote">{r.note}</p> : null}
              {r.status !== "pending" && r.rejectReason ? (
                <div className="nd-sub">Lý do từ chối: {r.rejectReason}</div>
              ) : null}
            </div>
            <div className="nd-req-do">
              {r.status === "pending" ? (
                <>
                  <Button
                    size="small"
                    variant="outlined"
                    color="error"
                    disabled={busy}
                    onClick={() => doReject(r)}
                  >
                    Từ chối
                  </Button>
                  <Button
                    size="small"
                    variant="outlined"
                    color="success"
                    disabled={busy}
                    onClick={() => doApprove(r)}
                  >
                    Duyệt
                  </Button>
                </>
              ) : (
                <StatusTag map={STATUS} value={r.status} />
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
      <PageTop desc="Duyệt để người gửi tạo được cụm sân và nhận đặt sân." />
      <div className="kit-stack">
        <FilterBar>
          <Segments
            label="Lọc theo trạng thái"
            value={status}
            onChange={setStatus}
            options={STATUS_OPTIONS}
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
