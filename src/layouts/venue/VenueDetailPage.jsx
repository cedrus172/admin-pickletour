// src/layouts/venue/VenueDetailPage.jsx — Chi tiết một cụm sân
import { useState } from "react";
import { useParams } from "react-router-dom";
import { toast } from "react-toastify";
import Icon from "@mui/material/Icon";
import { Button } from "dreamspos/ui";
import {
  Empty,
  Facts,
  MoreMenu,
  PageTop,
  Section,
  Stats,
  StatusTag,
  Tag,
  confirmDialog,
  fmtDateTime,
  fmtMoney,
  fmtNumber,
} from "dreamspos/kit";
import DashboardLayout from "examples/LayoutContainers/DashboardLayout";
import DashboardNavbar from "examples/Navbars/DashboardNavbar";
import Footer from "examples/Footer";
import { useGetVenueAdminQuery, useSetVenueStatusMutation } from "slices/venueAdminApiSlice";
import { LoadError, LoadRows, errorText } from "../noidung/parts";
import VenueEditDialog from "./VenueEditDialog";
import { BOOKING_STATUS, LOCK_TEXT, PAY_STATUS, VENUE_STATUS } from "./venueLabels";

const COURT_STATUS = {
  maintenance: { label: "Bảo trì", tone: "warn" },
};
const COURT_OK = { label: "Hoạt động", tone: "good" };
const back = { to: "/admin/venues", label: "Danh sách cụm sân" };

export default function VenueDetailPage() {
  const { id } = useParams();
  const { data, error, refetch } = useGetVenueAdminQuery(id);
  const [setVenueStatus, { isLoading: saving }] = useSetVenueStatusMutation();
  const [editing, setEditing] = useState(null);

  const venue = data?.venue;
  const status = venue?.status || "active";
  const courts = data?.courts || [];
  const bookings = data?.recentBookings || [];
  const counts = data?.statusCounts || {};

  const changeStatus = async (next) => {
    if (next !== "active") {
      const ok = await confirmDialog({
        title: next === "suspended" ? `Tạm khoá ${venue.name}?` : "Chuyển về chờ duyệt?",
        text: LOCK_TEXT,
        confirm: next === "suspended" ? "Tạm khoá" : "Chuyển về chờ duyệt",
        danger: next === "suspended",
      });
      if (!ok) return;
    }
    try {
      await setVenueStatus({ id, status: next, isActive: next === "active" }).unwrap();
      toast.success(
        next === "active" ? "Cụm sân đang mở cho khách đặt" : "Đã đổi trạng thái cụm sân"
      );
    } catch (e) {
      toast.error(errorText(e, "Chưa đổi được trạng thái"));
    }
  };

  if (!venue) {
    return (
      <DashboardLayout>
        <DashboardNavbar />
        <PageTop title="Chi tiết cụm sân" back={back} />
        <Section flush className="ct-flat">
          {error ? (
            <LoadError what="cụm sân này" error={error} onRetry={refetch} />
          ) : (
            <LoadRows rows={6} />
          )}
        </Section>
        <Footer />
      </DashboardLayout>
    );
  }

  const percent = (n) => `${fmtNumber(n || 0)}%`;
  const closed = status !== "active" || venue.isActive === false;
  return (
    <DashboardLayout>
      <DashboardNavbar />
      <PageTop
        title={venue.name}
        desc={[venue.address, venue.province].filter(Boolean).join(", ") || "Chưa có địa chỉ"}
        back={back}
        actions={
          <>
            {closed ? (
              <Button variant="contained" disabled={saving} onClick={() => changeStatus("active")}>
                {status === "pending" ? "Duyệt cụm sân" : "Mở lại"}
              </Button>
            ) : null}
            <Button
              variant="outlined"
              color="inherit"
              startIcon={<Icon>edit</Icon>}
              onClick={() => setEditing(venue)}
            >
              Sửa thông tin
            </Button>
            <MoreMenu
              items={[
                status !== "pending" && {
                  label: "Chuyển về chờ duyệt",
                  icon: "hourglass_empty",
                  disabled: saving,
                  onClick: () => changeStatus("pending"),
                },
                status !== "suspended" && {
                  label: "Tạm khoá",
                  icon: "lock",
                  danger: true,
                  disabled: saving,
                  onClick: () => changeStatus("suspended"),
                },
              ]}
            />
          </>
        }
      />
      <div className="kit-stack">
        <Stats
          items={[
            {
              label: "Doanh thu đã thu",
              value: fmtMoney(data.paidRevenue),
              note: `${fmtNumber(data.paidCount || 0)} lượt đã trả tiền`,
            },
            { label: "Số sân", value: fmtNumber(courts.length) },
            { label: "Chờ khách thanh toán", value: fmtNumber(counts.pending || 0), note: "lượt" },
            {
              label: "Chờ duyệt chuyển khoản",
              value: fmtNumber(counts.awaiting_approval || 0),
              note: "lượt",
              tone: counts.awaiting_approval ? "warn" : undefined,
            },
          ]}
        />
        <Section title="Thông tin cụm sân">
          <Facts
            rows={[
              [
                "Trạng thái",
                status === "active" && venue.isActive === false ? (
                  <Tag tone="bad">Đang ẩn</Tag>
                ) : (
                  <StatusTag map={VENUE_STATUS} value={status} />
                ),
              ],
              ["Chủ sân", venue.owner?.name || "Chưa rõ"],
              ["Điện thoại chủ sân", venue.owner?.phone || "Chưa có"],
              ["Điện thoại cụm sân", venue.phone || "Chưa có"],
              ["Giá mặc định", `${fmtMoney(venue.defaultPricePerHour)}/giờ`],
              ["Tiền cọc", percent(venue.depositPercent)],
              ["Hoa hồng PickleTour", percent(venue.commissionPercent)],
            ]}
          />
        </Section>
        <div className="kit-split">
          <Section flush title="Lượt đặt gần đây" desc="20 lượt mới nhất">
            {bookings.length ? (
              <ul className="kit-list">
                {bookings.map((b) => (
                  <li key={b._id} className="kit-item fi-two">
                    <div>
                      <div className="kit-item-name">
                        {b.customerName || b.user?.name || "Khách"}
                      </div>
                      <div className="kit-sub">
                        {[b.court?.name, fmtDateTime(b.startAt), b.code]
                          .filter(Boolean)
                          .join(", ")}
                      </div>
                      <div className="ct-tags">
                        <StatusTag map={BOOKING_STATUS} value={b.status} />
                        <StatusTag
                          map={PAY_STATUS}
                          value={b.payment?.status === "Paid" ? "Paid" : "Unpaid"}
                        />
                      </div>
                    </div>
                    <strong className="ct-nowrap">{fmtMoney(b.totalPrice)}</strong>
                  </li>
                ))}
              </ul>
            ) : (
              <Empty icon="event_busy" title="Chưa có lượt đặt nào" />
            )}
          </Section>
          <Section flush title="Danh sách sân">
            {courts.length ? (
              <ul className="kit-list">
                {courts.map((c) => (
                  <li key={c._id} className="kit-item fi-two">
                    <div>
                      <div className="kit-item-name">{c.name}</div>
                      <div className="kit-sub">
                        {fmtMoney(c.defaultPricePerHour)}/giờ
                        {c.priceRules?.length ? `, ${c.priceRules.length} khung giá riêng` : ""}
                      </div>
                    </div>
                    <Tag tone={(COURT_STATUS[c.status] || COURT_OK).tone}>
                      {(COURT_STATUS[c.status] || COURT_OK).label}
                    </Tag>
                  </li>
                ))}
              </ul>
            ) : (
              <Empty icon="sports_tennis" title="Chưa có sân nào" />
            )}
          </Section>
        </div>
      </div>
      <VenueEditDialog venue={editing} onClose={() => setEditing(null)} />
      <Footer />
    </DashboardLayout>
  );
}
