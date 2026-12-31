// src/layouts/venue/VenueListPage.jsx — Danh sách cụm sân
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "react-toastify";
import { Button } from "dreamspos/ui";
import {
  Empty,
  FilterBar,
  MoreMenu,
  PageTop,
  Pick,
  SearchBox,
  Section,
  StatusTag,
  Tag,
  confirmDialog,
  fmtNumber,
} from "dreamspos/kit";
import DashboardLayout from "examples/LayoutContainers/DashboardLayout";
import DashboardNavbar from "examples/Navbars/DashboardNavbar";
import Footer from "examples/Footer";
import { useListVenuesAdminQuery, useSetVenueStatusMutation } from "slices/venueAdminApiSlice";
import { LoadError, LoadRows, Pager, errorText } from "../noidung/parts";
import VenueEditDialog from "./VenueEditDialog";
import { LOCK_TEXT, VENUE_STATUS, optionsOf } from "./venueLabels";

const LIMIT = 20;
const COLUMNS = "minmax(0, 2fr) minmax(0, 1.3fr) 80px 130px 160px";

export default function VenueListPage() {
  const [page, setPage] = useState(1);
  const [text, setText] = useState("");
  const [keyword, setKeyword] = useState("");
  const [status, setStatus] = useState("");
  const [editing, setEditing] = useState(null);

  useEffect(() => {
    const t = setTimeout(() => {
      setKeyword(text.trim());
      setPage(1);
    }, 350);
    return () => clearTimeout(t);
  }, [text]);

  const { data, error, isFetching, refetch } = useListVenuesAdminQuery(
    { page, limit: LIMIT, keyword, status },
    { refetchOnMountOrArgChange: true }
  );
  const [setVenueStatus, { isLoading: saving }] = useSetVenueStatusMutation();

  const items = data?.items || [];
  const filtering = Boolean(text || status);
  const clear = () => {
    setText("");
    setKeyword("");
    setStatus("");
    setPage(1);
  };

  const change = async (v, lock) => {
    if (lock) {
      const ok = await confirmDialog({
        title: `Tạm khoá ${v.name}?`,
        text: LOCK_TEXT,
        confirm: "Tạm khoá",
        danger: true,
      });
      if (!ok) return;
    }
    try {
      await setVenueStatus({
        id: v._id,
        status: lock ? "suspended" : "active",
        isActive: !lock,
      }).unwrap();
      toast.success(lock ? `Đã tạm khoá ${v.name}` : `${v.name} đang mở cho khách đặt`);
    } catch (e) {
      toast.error(errorText(e, "Chưa đổi được trạng thái"));
    }
  };

  let body;
  if (error && !data) {
    body = <LoadError what="danh sách cụm sân" error={error} onRetry={refetch} />;
  } else if (!data) body = <LoadRows />;
  else if (!items.length) {
    body = (
      <Empty
        icon="stadium"
        title={filtering ? "Không có cụm sân nào khớp" : "Chưa có cụm sân nào"}
        text={
          filtering
            ? "Thử tìm bằng tên hoặc địa chỉ ngắn hơn."
            : "Cụm sân do chủ sân tự tạo trên app sẽ hiện ở đây."
        }
        action={
          filtering ? (
            <Button variant="outlined" color="inherit" onClick={clear}>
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
          {items.map((v) => {
            const locked = v.status === "suspended" || v.isActive === false;
            const waiting = v.status === "pending";
            const contact = v.owner?.phone || v.owner?.email;
            return (
              <li key={v._id} className="kit-item ct-row" style={{ "--ct": COLUMNS }}>
                <div>
                  <Link className="kit-item-name" to={`/admin/venues/${v._id}`}>
                    {v.name}
                  </Link>
                  <div className="kit-sub">
                    {[v.address, v.province].filter(Boolean).join(", ") || "Chưa có địa chỉ"}
                  </div>
                </div>
                <div>
                  <div>{v.owner?.name || "Chưa rõ chủ sân"}</div>
                  {contact ? <div className="kit-sub">{contact}</div> : null}
                </div>
                <div>{fmtNumber(v.courtCount || 0)} sân</div>
                <div>
                  {v.status === "active" && locked ? (
                    <Tag tone="bad">Đang ẩn</Tag>
                  ) : (
                    <StatusTag map={VENUE_STATUS} value={v.status || "active"} />
                  )}
                </div>
                <div className="ct-do">
                  {locked || waiting ? (
                    <Button
                      size="small"
                      variant="outlined"
                      disabled={saving}
                      onClick={() => change(v, false)}
                    >
                      {waiting ? "Duyệt" : "Mở lại"}
                    </Button>
                  ) : null}
                  <MoreMenu
                    items={[
                      { label: "Xem chi tiết", icon: "visibility", to: `/admin/venues/${v._id}` },
                      { label: "Sửa thông tin", icon: "edit", onClick: () => setEditing(v) },
                      !locked && "-",
                      !locked && {
                        label: "Tạm khoá",
                        icon: "lock",
                        danger: true,
                        disabled: saving,
                        onClick: () => change(v, true),
                      },
                    ]}
                  />
                </div>
              </li>
            );
          })}
        </ul>
        <Pager
          page={page}
          pageSize={LIMIT}
          shown={items.length}
          total={data.total || 0}
          unit="cụm sân"
          onPage={setPage}
        />
      </>
    );
  }

  return (
    <DashboardLayout>
      <DashboardNavbar />
      <PageTop desc="Các cụm sân nhận đặt sân trên PickleTour. Duyệt sân mới, sửa thông tin hoặc tạm khoá." />
      <div className="kit-stack">
        <FilterBar onClear={filtering ? clear : undefined}>
          <SearchBox
            label="Tìm cụm sân"
            placeholder="Tìm theo tên hoặc địa chỉ"
            value={text}
            onChange={setText}
            onEnter={() => {
              setKeyword(text.trim());
              setPage(1);
            }}
          />
          <Pick
            label="Trạng thái"
            value={status}
            onChange={(v) => {
              setStatus(v);
              setPage(1);
            }}
            options={optionsOf(VENUE_STATUS)}
          />
        </FilterBar>
        <Section flush className="ct-flat">
          {body}
        </Section>
      </div>
      <VenueEditDialog venue={editing} onClose={() => setEditing(null)} />
      <Footer />
    </DashboardLayout>
  );
}
