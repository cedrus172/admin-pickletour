// src/layouts/booking/BookingListPage.jsx — Các lượt đặt sân
import { useState } from "react";
import { Link } from "react-router-dom";
import { Button } from "dreamspos/ui";
import {
  Empty,
  FilterBar,
  PageTop,
  Pick,
  Section,
  StatusTag,
  fmtDate,
  fmtMoney,
  fmtTime,
} from "dreamspos/kit";
import DashboardLayout from "examples/LayoutContainers/DashboardLayout";
import DashboardNavbar from "examples/Navbars/DashboardNavbar";
import Footer from "examples/Footer";
import { useListBookingsAdminQuery } from "slices/venueAdminApiSlice";
import { DatePick, LoadError, LoadRows, Pager, todayStr } from "../noidung/parts";
import { BOOKING_STATUS, PAY_STATUS, optionsOf } from "../venue/venueLabels";

const LIMIT = 20;
const NO_FILTER = { status: "", payment: "", from: "", to: "" };
const COLUMNS =
  "minmax(0, 1.5fr) minmax(0, 1.2fr) minmax(100px, 0.8fr) minmax(90px, 0.7fr) minmax(170px, 1fr)";

export default function BookingListPage() {
  const [page, setPage] = useState(1);
  const [filters, setFilters] = useState(NO_FILTER);
  const { data, error, isFetching, refetch } = useListBookingsAdminQuery(
    { page, limit: LIMIT, ...filters },
    { refetchOnMountOrArgChange: true }
  );

  const items = data?.items || [];
  const today = todayStr();
  const filtering = Object.values(filters).some(Boolean);
  const onlyToday = filters.from === today && filters.to === today;
  const apply = (next) => {
    setFilters((s) => ({ ...s, ...next }));
    setPage(1);
  };
  const set = (key) => (value) => apply({ [key]: value });

  let body;
  if (error && !data) {
    body = <LoadError what="danh sách đặt sân" error={error} onRetry={refetch} />;
  } else if (!data) body = <LoadRows />;
  else if (!items.length) {
    body = (
      <Empty
        icon="event_busy"
        title={filtering ? "Không có lượt đặt nào khớp bộ lọc" : "Chưa có lượt đặt sân nào"}
        action={
          filtering ? (
            <Button variant="outlined" color="inherit" onClick={() => apply(NO_FILTER)}>
              Xoá lọc
            </Button>
          ) : null
        }
      />
    );
  } else {
    body = (
      <>
        <ul className="kit-list" aria-busy={isFetching}>
          {items.map((b) => (
            <li key={b._id} className="kit-item ct-row" style={{ "--ct": COLUMNS }}>
              <div>
                {b.venue?._id ? (
                  <Link className="kit-item-name" to={`/admin/venues/${b.venue._id}`}>
                    {b.venue.name}
                  </Link>
                ) : (
                  <span className="kit-item-name">Cụm sân đã xoá</span>
                )}
                <div className="kit-sub">
                  {[b.court?.name, b.code && `mã ${b.code}`].filter(Boolean).join(", ")}
                </div>
              </div>
              <div>
                <div>{b.customerName || b.user?.name || "Khách"}</div>
                <div className="kit-sub">{b.customerPhone || b.user?.phone || ""}</div>
              </div>
              <div>
                <div>
                  {fmtTime(b.startAt)}
                  {b.endAt ? ` đến ${fmtTime(b.endAt)}` : ""}
                </div>
                <div className="kit-sub">{fmtDate(b.startAt)}</div>
              </div>
              <strong className="kit-num">{fmtMoney(b.totalPrice)}</strong>
              <div className="ct-tags">
                <StatusTag map={BOOKING_STATUS} value={b.status} />
                <StatusTag
                  map={PAY_STATUS}
                  value={b.payment?.status === "Paid" ? "Paid" : "Unpaid"}
                />
              </div>
            </li>
          ))}
        </ul>
        <Pager
          page={page}
          pageSize={LIMIT}
          shown={items.length}
          total={data.total || 0}
          unit="lượt đặt"
          onPage={setPage}
        />
      </>
    );
  }

  return (
    <DashboardLayout>
      <DashboardNavbar />
      <PageTop desc="Mọi lượt đặt sân của các cụm sân, giờ chơi muộn nhất xếp trước." />
      <div className="kit-stack">
        <FilterBar
          onClear={filtering ? () => apply(NO_FILTER) : undefined}
          end={
            <Button
              variant="outlined"
              color="inherit"
              disabled={onlyToday}
              onClick={() => apply({ from: today, to: today })}
            >
              Hôm nay
            </Button>
          }
        >
          <Pick
            label="Trạng thái"
            value={filters.status}
            onChange={set("status")}
            options={optionsOf(BOOKING_STATUS)}
          />
          <Pick
            label="Tiền"
            value={filters.payment}
            onChange={set("payment")}
            options={optionsOf(PAY_STATUS)}
          />
          <DatePick
            label="Từ"
            value={filters.from}
            max={filters.to || undefined}
            onChange={set("from")}
          />
          <DatePick
            label="Đến"
            value={filters.to}
            min={filters.from || undefined}
            onChange={set("to")}
          />
        </FilterBar>
        <Section flush className="ct-flat">
          {body}
        </Section>
      </div>
      <Footer />
    </DashboardLayout>
  );
}
