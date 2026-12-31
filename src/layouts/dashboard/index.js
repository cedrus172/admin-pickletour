// src/layouts/dashboard/index.js — Bảng điều khiển: việc đang chờ, số liệu hôm nay, 30 ngày qua, thu chi
import { useMemo, useState } from "react";
import PropTypes from "prop-types";
import Icon from "@mui/material/Icon";
import { Link } from "react-router-dom";

import { Alert, Button, Skeleton } from "dreamspos/ui";
import {
  Empty,
  PageTop,
  Section,
  Stats,
  Tag,
  fmtDate,
  fmtMoney,
  fmtNumber,
  fmtTime,
} from "dreamspos/kit";
import DashboardLayout from "examples/LayoutContainers/DashboardLayout";
import DashboardNavbar from "examples/Navbars/DashboardNavbar";
import Footer from "examples/Footer";

import { useGetDashboardMetricsQuery, useGetDashboardSeriesQuery } from "slices/dashboardApiSlice";
import { useGetFinanceSummaryQuery } from "slices/financeApiSlice";
import { useGetUsersQuery, useListCoachApplicationsQuery } from "slices/adminApiSlice";
import { useGetAdminSupportTicketsQuery } from "slices/supportAdminApiSlice";
import { useGetSelfTournamentsQuery } from "slices/selfTournamentAdminApiSlice";
import { useGetOrganizeRequestsQuery } from "slices/organizeAdminApiSlice";
import { useListOwnerRequestsQuery } from "slices/courtOwnerAdminApiSlice";
import { useListNicknameRequestsQuery } from "slices/nicknameRequestsApiSlice";
import { useAdminListFanpagesQuery } from "slices/fanpageAdminApiSlice";
import { useAdminListFeedReportsQuery } from "slices/feedAdminApiSlice";
import { fillSeries } from "./utils/chartTransforms.js";
import "./dashboard.css";

const dayText = (ymd) => `${ymd.slice(8, 10)}/${ymd.slice(5, 7)}`;
const last = (arr, back = 1) => arr?.[arr.length - back];

/* ── Việc đang chờ quản trị xử lý, gom từ chính danh sách của từng trang ── */
const FRESH = { refetchOnMountOrArgChange: 60 };
function useTodos(metrics) {
  const support = useGetAdminSupportTicketsQuery({ page: 1, limit: 1, status: "open" }, FRESH);
  const kyc = useGetUsersQuery({ page: 1, cccdStatus: "pending", pageSize: 1 }, FRESH);
  const self = useGetSelfTournamentsQuery({ tab: "pending", q: "" }, FRESH);
  const organize = useGetOrganizeRequestsQuery({ status: "new", q: "" }, FRESH);
  const owners = useListOwnerRequestsQuery({ status: "pending", page: 1, limit: 1 }, FRESH);
  const coaches = useListCoachApplicationsQuery({ status: "pending", limit: 50 }, FRESH);
  const nick = useListNicknameRequestsQuery({ status: "pending", limit: 1 }, FRESH);
  const pages = useAdminListFanpagesQuery({ status: "pending" }, FRESH);
  const reports = useAdminListFeedReportsQuery({ status: "pending", limit: 20 }, FRESH);

  const listed = (d) => ({ count: d?.items?.length || 0, more: Boolean(d?.hasMore) });
  const queries = [support, kyc, self, organize, owners, coaches, nick, pages, reports];
  const unverified = metrics?.todos?.pendingKyc || 0;
  const rows = [
    {
      q: support,
      icon: "support_agent",
      label: "Yêu cầu hỗ trợ đang mở",
      hint: support.data?.stats?.unread
        ? `${fmtNumber(support.data.stats.unread)} yêu cầu có tin chưa đọc`
        : "",
      count: support.data?.stats?.open,
      to: "/admin/support",
    },
    {
      q: self,
      icon: "emoji_events",
      label: "Giải tự tạo chờ duyệt công khai",
      count: self.data?.pending,
      to: "/admin/self-tournaments",
    },
    {
      q: organize,
      icon: "handshake",
      label: "Yêu cầu tổ chức giải chờ liên hệ",
      count: organize.data?.counts?.new,
      to: "/admin/organize-requests",
    },
    {
      q: kyc,
      icon: "badge",
      label: "Căn cước chờ duyệt",
      hint: unverified
        ? `${fmtNumber(unverified)} tài khoản chưa xác minh, tính cả người chưa nộp`
        : "",
      count: kyc.data?.total,
      to: "/users",
    },
    {
      q: reports,
      icon: "flag",
      label: "Báo cáo bài viết chờ xử lý",
      ...listed(reports.data),
      to: "/admin/feed",
    },
    {
      q: owners,
      icon: "stadium",
      label: "Yêu cầu làm chủ sân",
      count: owners.data?.total,
      to: "/admin/court-owner-requests",
    },
    {
      q: pages,
      icon: "verified",
      label: "Fanpage chờ duyệt",
      count: pages.data?.counts?.pending,
      to: "/admin/fanpages",
    },
    {
      q: coaches,
      icon: "school",
      label: "Hồ sơ huấn luyện viên chờ duyệt",
      ...listed(coaches.data),
      to: "/admin/coach-approvals",
    },
    {
      q: nick,
      icon: "drive_file_rename_outline",
      label: "Yêu cầu đổi biệt danh",
      count: nick.data?.counts?.pending,
      to: "/admin/nickname-requests",
    },
    {
      icon: "sports",
      label: "Trận chưa có trọng tài",
      hint: "Tính trên mọi trận",
      count: metrics?.todos?.needReferee ?? metrics?.cards?.unassigned?.count,
      to: "/admin/matches",
    },
    {
      icon: "how_to_reg",
      label: "Đăng ký giải chờ duyệt",
      count: metrics?.todos?.pendingApprovals,
      to: "/admin/tournaments",
    },
    {
      icon: "report",
      label: "Sự cố chưa xử lý",
      count: metrics?.todos?.incidents,
      to: "/admin/system-monitor",
    },
  ];
  return {
    rows: rows.filter((r) => r.count > 0),
    clear: rows.filter((r) => r.q?.data && !r.count).map((r) => r.label),
    failed: rows.filter((r) => r.q?.error && !r.q.data).map((r) => r.label),
    loading: queries.some((q) => q.isLoading),
    refetch: () => queries.forEach((q) => q.refetch()),
  };
}

function Todos({ todos }) {
  const { rows, clear, failed, loading } = todos;
  const total = rows.reduce((n, r) => n + r.count, 0);
  let body;
  if (loading) {
    body = (
      <div className="db-pad" aria-busy="true">
        {[1, 2, 3, 4, 5].map((n) => (
          <Skeleton key={n} height={34} style={{ marginBottom: 12 }} />
        ))}
      </div>
    );
  } else {
    body = (
      <>
        {rows.length ? (
          <ul className="db-todo">
            {rows.map((r) => (
              <li key={r.label}>
                <Link to={r.to}>
                  <Icon>{r.icon}</Icon>
                  <span>
                    <strong>{r.label}</strong>
                    {r.hint ? <small>{r.hint}</small> : null}
                  </span>
                  <b>
                    {fmtNumber(r.count)}
                    {r.more ? "+" : ""}
                  </b>
                  <Icon>chevron_right</Icon>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <Empty icon="task_alt" title="Không có việc nào đang chờ" />
        )}
        {rows.length && clear.length ? (
          <p className="db-clear">Không còn gì chờ: {clear.join(", ").toLowerCase()}.</p>
        ) : null}
        {failed.length ? (
          <p className="db-clear">Chưa đếm được: {failed.join(", ").toLowerCase()}.</p>
        ) : null}
      </>
    );
  }
  return (
    <Section
      flush
      title="Việc cần xử lý"
      desc={!loading && total ? "Bấm vào từng dòng để mở trang xử lý" : undefined}
    >
      {body}
    </Section>
  );
}
Todos.propTypes = { todos: PropTypes.object.isRequired };

/* ── Giải sắp diễn ra ── */
function deadline(t) {
  if (!t.registrationDeadline) return null;
  const end = new Date(t.registrationDeadline).getTime();
  if (end < Date.now()) return <Tag>Đã đóng đăng ký</Tag>;
  return `Nhận đăng ký đến ${fmtDate(t.registrationDeadline)}`;
}
function Upcoming({ items, loading }) {
  let body;
  if (loading) {
    body = (
      <div className="db-pad" aria-busy="true">
        {[1, 2, 3].map((n) => (
          <Skeleton key={n} height={34} style={{ marginBottom: 12 }} />
        ))}
      </div>
    );
  } else if (!items.length) {
    body = <Empty icon="event" title="Chưa có giải nào sắp tới" />;
  } else {
    body = (
      <ul className="db-soon">
        {items.map((t) => (
          <li key={String(t._id)}>
            <Link to={`/admin/tournaments/${t._id}/registrations`}>{t.name}</Link>
            <span className="kit-num db-right">{fmtDate(t.startDate)}</span>
            <span className="kit-sub">{deadline(t)}</span>
            <span className="kit-sub kit-num db-right">
              {fmtNumber(t.registered)}
              {t.maxPairs ? `/${fmtNumber(t.maxPairs)}` : ""} đăng ký
            </span>
          </li>
        ))}
      </ul>
    );
  }
  return (
    <Section
      flush
      title="Giải sắp diễn ra"
      actions={
        <Link className="kit-link" to="/admin/tournaments">
          Mọi giải
        </Link>
      }
    >
      {body}
    </Section>
  );
}
Upcoming.propTypes = { items: PropTypes.array, loading: PropTypes.bool };
Upcoming.defaultProps = { items: [], loading: false };

/* ── Cột theo ngày: rê chuột hoặc chạm để xem từng ngày ── */
function DayBars({ title, series, loading }) {
  const [at, setAt] = useState(null);
  if (loading || !series) {
    return (
      <div className="db-chart">
        <Skeleton width="50%" height={20} />
        <Skeleton variant="rounded" height={150} style={{ marginTop: 12 }} />
      </div>
    );
  }
  const { labels, data } = series;
  const total = data.reduce((a, b) => a + b, 0);
  const max = Math.max(...data, 0);
  const best = data.indexOf(max);
  let say = "Chưa có dữ liệu trong 30 ngày";
  if (at !== null) say = `Ngày ${dayText(labels[at])}: ${fmtNumber(data[at])}`;
  else if (max) say = `Cao nhất ${fmtNumber(max)}, ngày ${dayText(labels[best])}`;
  return (
    <div className="db-chart">
      <div className="db-chart-head">
        <h6>{title}</h6>
        <strong>{fmtNumber(total)}</strong>
      </div>
      <div className="db-chart-say">{say}</div>
      <div className="db-plot">
        <div
          className="db-bars"
          role="img"
          aria-label={`${title}: tổng ${fmtNumber(total)} trong 30 ngày. ${say}.`}
          onMouseLeave={() => setAt(null)}
        >
          {data.map((n, i) => (
            <i
              key={labels[i]}
              data-on={i === at || undefined}
              onMouseEnter={() => setAt(i)}
              onTouchStart={() => setAt(i)}
            >
              <i style={{ height: n ? `${Math.max(2, (n / max) * 88)}%` : 0 }} />
            </i>
          ))}
        </div>
        <div className="db-axis" aria-hidden="true">
          <span>{dayText(labels[0])}</span>
          <span>{dayText(labels[Math.floor(labels.length / 2)])}</span>
          <span>{dayText(last(labels))}</span>
        </div>
      </div>
    </div>
  );
}
DayBars.propTypes = {
  title: PropTypes.string.isRequired,
  series: PropTypes.shape({ labels: PropTypes.array, data: PropTypes.array }),
  loading: PropTypes.bool,
};
DayBars.defaultProps = { series: null, loading: false };

/* ── Thu chi ── */
function Finance({ query }) {
  const { data, isLoading, error, refetch } = query;
  const totals = data?.totals || { revenue: 0, expense: 0, profit: 0 };
  const tops = (data?.tournaments || []).slice(0, 5);
  let body;
  if (isLoading) {
    body = (
      <div className="db-pad">
        <Skeleton variant="rounded" height={120} />
      </div>
    );
  } else if (error && !data) {
    body = (
      <div className="db-pad">
        <Alert
          severity="error"
          action={
            <Button size="small" onClick={refetch}>
              Tải lại
            </Button>
          }
        >
          Chưa tải được số liệu thu chi.
        </Alert>
      </div>
    );
  } else {
    body = (
      <>
        <div className="db-money">
          <div>
            <span>Doanh thu</span>
            <strong>{fmtMoney(totals.revenue)}</strong>
          </div>
          <div>
            <span>Chi phí</span>
            <strong>{fmtMoney(totals.expense)}</strong>
          </div>
          <div data-tone={totals.profit < 0 ? "bad" : "good"}>
            <span>{totals.profit < 0 ? "Đang lỗ" : "Lợi nhuận"}</span>
            <strong>{fmtMoney(totals.profit)}</strong>
          </div>
        </div>
        {tops.length ? (
          <table className="kit-table db-table">
            <thead>
              <tr>
                <th>5 giải có lợi nhuận cao nhất</th>
                <th className="kit-end">Doanh thu</th>
                <th className="kit-end">Chi phí</th>
                <th className="kit-end">Lợi nhuận</th>
              </tr>
            </thead>
            <tbody>
              {tops.map((t) => (
                <tr key={t.name}>
                  <td>{t.name}</td>
                  <td className="kit-end">{fmtMoney(t.revenue)}</td>
                  <td className="kit-end">{fmtMoney(t.expense)}</td>
                  <td className={`kit-end ${t.profit < 0 ? "db-bad" : "db-strong"}`}>
                    {fmtMoney(t.profit)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <Empty
            icon="payments"
            title="Chưa ghi khoản thu chi nào"
            text="Ghi doanh thu và chi phí của từng giải để theo dõi lãi lỗ."
          />
        )}
      </>
    );
  }
  return (
    <Section
      flush
      title="Thu chi và lợi nhuận"
      desc="Cộng từ mọi khoản đã ghi"
      actions={
        <Link className="kit-link" to="/admin/finance">
          Mở sổ thu chi
        </Link>
      }
    >
      {body}
    </Section>
  );
}
Finance.propTypes = { query: PropTypes.object.isRequired };

function Dashboard() {
  const metricsQuery = useGetDashboardMetricsQuery();
  const seriesQuery = useGetDashboardSeriesQuery({ days: 30 });
  const financeQuery = useGetFinanceSummaryQuery();
  const { data: metrics, isLoading: mLoading } = metricsQuery;
  const { data: series, isLoading: sLoading } = seriesQuery;
  const todos = useTodos(metrics);

  const daily = useMemo(() => {
    if (!series?.range) return {};
    const fill = (points) =>
      points ? fillSeries(series.range.start, series.range.end, points) : null;
    return {
      regs: fill(series.regsDaily),
      users: fill(series.usersDaily),
      matches: fill(series.matchesFinished),
    };
  }, [series]);

  const cards = metrics?.cards || {};
  const num = (v) => {
    if (v !== undefined) return fmtNumber(v);
    return mLoading || sLoading ? <Skeleton width={48} height={30} /> : undefined;
  };
  const yesterday = (s) => (s ? `Hôm qua ${fmtNumber(last(s.data, 2))}` : undefined);
  const openDelta = cards.openTournaments?.deltaPct;
  let openNote = "Bằng tuần trước";
  if (openDelta) openNote = `${openDelta > 0 ? "Tăng" : "Giảm"} ${Math.abs(openDelta)}% so với tuần trước`;

  const failed =
    Boolean((metricsQuery.error && !metrics) || (seriesQuery.error && !series));
  const busy =
    metricsQuery.isFetching || seriesQuery.isFetching || financeQuery.isFetching || todos.loading;
  const reload = () => {
    metricsQuery.refetch();
    seriesQuery.refetch();
    financeQuery.refetch();
    todos.refetch();
  };

  return (
    <DashboardLayout>
      <DashboardNavbar />
      <PageTop
        desc="Việc đang chờ bạn xử lý và số liệu chính của PickleTour hôm nay."
        actions={
          <>
            {metrics?.updatedAt ? (
              <span className="kit-sub">Cập nhật lúc {fmtTime(metrics.updatedAt)}</span>
            ) : null}
            <Button
              variant="outlined"
              color="inherit"
              startIcon={<Icon>refresh</Icon>}
              disabled={busy}
              onClick={reload}
            >
              Tải lại
            </Button>
          </>
        }
      />
      <div className="kit-stack">
        {failed ? (
          <Alert
            severity="error"
            action={
              <Button size="small" onClick={reload}>
                Tải lại
              </Button>
            }
          >
            Chưa tải được một phần số liệu. Kiểm tra mạng rồi bấm Tải lại.
          </Alert>
        ) : null}
        <Stats
          items={[
            {
              label: "Đăng ký giải hôm nay",
              value: num(cards.newRegsToday?.count),
              note: yesterday(daily.regs),
            },
            {
              label: "Người dùng mới hôm nay",
              value: num(daily.users ? last(daily.users.data) : undefined),
              note: yesterday(daily.users),
            },
            {
              label: "Trận đang đấu",
              value: num(cards.liveMatches?.count),
              note: daily.matches
                ? `Hôm nay đã xong ${fmtNumber(last(daily.matches.data))} trận`
                : undefined,
            },
            {
              label: "Giải đang nhận đăng ký",
              value: num(cards.openTournaments?.count),
              note: metrics ? openNote : undefined,
            },
          ]}
        />
        <div className="db-two">
          <Todos todos={todos} />
          <Upcoming items={metrics?.upcoming} loading={mLoading} />
        </div>
        <Section title="30 ngày qua" desc="Rê chuột hoặc chạm vào cột để xem từng ngày">
          <div className="db-charts">
            <DayBars title="Đăng ký giải" series={daily.regs} loading={sLoading} />
            <DayBars title="Người dùng mới" series={daily.users} loading={sLoading} />
            <DayBars title="Trận đã xong" series={daily.matches} loading={sLoading} />
          </div>
        </Section>
        <Finance query={financeQuery} />
      </div>
      <Footer />
    </DashboardLayout>
  );
}

export default Dashboard;
