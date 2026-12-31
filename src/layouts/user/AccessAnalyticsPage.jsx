/* eslint-disable react/prop-types */
// Thống kê truy cập: bao nhiêu người đăng nhập trong 1, 7, 30 ngày và họ là ai.
import { useEffect, useState } from "react";
import Icon from "@mui/material/Icon";
import { Button } from "dreamspos/ui";
import {
  Empty,
  FilterBar,
  PageTop,
  SearchBox,
  Section,
  Segments,
  Stats,
  Tag,
  fmtDateTime,
  fmtNumber,
  fmtRelative,
} from "dreamspos/kit";
import DashboardLayout from "examples/LayoutContainers/DashboardLayout";
import DashboardNavbar from "examples/Navbars/DashboardNavbar";
import Footer from "examples/Footer";
import {
  useGetAccessAnalyticsSummaryQuery,
  useGetAccessAnalyticsUsersQuery,
} from "slices/adminApiSlice";
import { CHANNEL_LABEL, LoadError, Pager, Person, RowsLoading, deviceOf } from "./ndShared";

const PAGE_SIZE = 30;
const WINDOWS = [
  { days: 1, key: "d1", label: "24 giờ qua" },
  { days: 7, key: "d7", label: "7 ngày qua" },
  { days: 30, key: "d30", label: "30 ngày qua" },
];
const CHANNELS = ["web", "mobile", "admin", "unknown"];

const noteOf = (d) => {
  if (!d) return "";
  const parts = CHANNELS.filter((k) => d.byChannel?.[k]?.uniqueUsers || d.byChannel?.[k]?.totalLogins).map(
    (k) => `${CHANNEL_LABEL[k]} ${fmtNumber(d.byChannel[k].uniqueUsers)}`
  );
  return [`${fmtNumber(d.totalLogins)} lượt đăng nhập`, parts.join(", ")]
    .filter(Boolean)
    .join(". ");
};

export default function AccessAnalyticsPage() {
  const [days, setDays] = useState(1);
  const [channel, setChannel] = useState("");
  const [page, setPage] = useState(1);
  const [searchInput, setSearchInput] = useState("");
  const [keyword, setKeyword] = useState("");

  useEffect(() => {
    const t = setTimeout(() => {
      setKeyword(searchInput.trim());
      setPage(1);
    }, 350);
    return () => clearTimeout(t);
  }, [searchInput]);

  const summary = useGetAccessAnalyticsSummaryQuery();
  const users = useGetAccessAnalyticsUsersQuery({
    days,
    channel,
    page,
    pageSize: PAGE_SIZE,
    keyword,
  });
  const items = users.data?.items || [];
  const total = users.data?.total || 0;
  const filtering = Boolean(keyword || channel);
  const clear = () => {
    setSearchInput("");
    setChannel("");
    setPage(1);
  };
  const windowLabel = WINDOWS.find((w) => w.days === days).label;

  let body;
  if (users.isError) {
    body = <LoadError what="danh sách người truy cập" error={users.error} onRetry={users.refetch} />;
  } else if (!users.data) {
    body = <RowsLoading />;
  } else if (!items.length) {
    body = (
      <Empty
        icon="person_search"
        title={filtering ? "Không có ai khớp" : "Chưa có ai đăng nhập"}
        text={
          filtering
            ? "Thử bỏ bớt điều kiện lọc."
            : `Không có lượt đăng nhập nào trong ${windowLabel.toLowerCase()}.`
        }
      />
    );
  } else {
    body = (
      <>
        <div style={{ overflowX: "auto" }}>
          <table className="kit-table nd-stack" style={{ opacity: users.isFetching ? 0.6 : 1 }}>
            <thead>
              <tr>
                <th>Tài khoản</th>
                <th>Đăng nhập lần cuối</th>
                <th className="kit-end">Số lần</th>
                <th>Vào từ</th>
                <th>Thiết bị</th>
              </tr>
            </thead>
            <tbody>
              {items.map((r, i) => {
                const u = r.user;
                return (
                  <tr key={u?._id || `${i}-${r.lastLoginAt}`}>
                    <td className="nd-wide" style={{ minWidth: 200 }}>
                      <Person
                        user={u}
                        size="sm"
                        name={u?.nickname || u?.name || r.loginKey || "Không rõ tài khoản"}
                        sub={[u?.phone, u?.email].filter(Boolean).join(" · ") || r.loginKey}
                      />
                    </td>
                    <td>
                      {fmtRelative(r.lastLoginAt)}
                      <div className="nd-sub kit-num">{fmtDateTime(r.lastLoginAt)}</div>
                    </td>
                    <td className="kit-end kit-num" title={`${fmtNumber(r.loginCount)} lần đăng nhập`}>
                      {fmtNumber(r.loginCount)} lần
                    </td>
                    <td>
                      <div className="nd-tags">
                        {(r.channels || []).map((c) => (
                          <Tag key={c}>{CHANNEL_LABEL[c] || c}</Tag>
                        ))}
                      </div>
                    </td>
                    <td title={r.lastUserAgent || undefined}>
                      {deviceOf(r.lastUserAgent)}
                      {r.lastIp ? <div className="nd-sub kit-num">IP {r.lastIp}</div> : null}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <Pager
          page={page}
          pageSize={PAGE_SIZE}
          shown={items.length}
          total={total}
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
        desc="Bao nhiêu người đã đăng nhập gần đây và họ là ai. Mỗi tài khoản chỉ tính một lần."
        actions={
          <Button
            variant="outlined"
            color="inherit"
            startIcon={<Icon>refresh</Icon>}
            disabled={summary.isFetching || users.isFetching}
            onClick={() => {
              summary.refetch();
              users.refetch();
            }}
          >
            Tải lại
          </Button>
        }
      />
      <div className="kit-stack">
        {summary.isError ? (
          <Section flush>
            <LoadError what="số liệu tổng" error={summary.error} onRetry={summary.refetch} />
          </Section>
        ) : (
          <Stats
            items={WINDOWS.map((w) => {
              const d = summary.data?.windows?.[w.key];
              return {
                label: w.label,
                value: d ? `${fmtNumber(d.uniqueUsers)} người` : "—",
                note: noteOf(d),
                active: days === w.days,
                onClick: () => {
                  setDays(w.days);
                  setPage(1);
                },
              };
            })}
          />
        )}
        <FilterBar onClear={filtering ? clear : undefined}>
          <SearchBox
            value={searchInput}
            onChange={setSearchInput}
            placeholder="Tên, số điện thoại, email, IP"
          />
          <Segments
            label="Vào từ đâu"
            value={channel}
            onChange={(v) => {
              setChannel(v);
              setPage(1);
            }}
            options={[
              { value: "", label: "Mọi nơi" },
              ...CHANNELS.map((c) => ({ value: c, label: CHANNEL_LABEL[c] })),
            ]}
          />
        </FilterBar>
        <Section
          flush
          title={`Ai đã đăng nhập trong ${windowLabel.toLowerCase()}`}
          desc="Người đăng nhập gần nhất ở trên cùng."
        >
          {body}
        </Section>
      </div>
      <Footer />
    </DashboardLayout>
  );
}
