// Theo dõi các lượt gửi thông báo đẩy tới app. Trang chỉ xem, không gửi gì.
/* eslint-disable react/prop-types */
import { useEffect, useMemo, useState } from "react";

import {
  Alert,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  LinearProgress,
} from "dreamspos/ui";
import { DataGrid } from "dreamspos/ui/DataGrid";
import {
  Empty,
  Facts,
  FilterBar,
  Fold,
  PageTop,
  Pick,
  Section,
  Stats,
  StatusTag,
  Tag,
  fmtDateTime,
  fmtNumber,
  fmtRelative,
  fmtTime,
} from "dreamspos/kit";
import DashboardLayout from "examples/LayoutContainers/DashboardLayout";
import DashboardNavbar from "examples/Navbars/DashboardNavbar";
import Footer from "examples/Footer";
import { useSocket } from "context/SocketContext";
import {
  useGetPushDispatchSummaryQuery,
  useGetPushDispatchesQuery,
  useLazyGetPushDispatchByIdQuery,
} from "slices/pushDispatchApiSlice";
import { Bars, Lb, LoadError, Loading, errText } from "../settings/parts";
import {
  PUSH_EVENTS,
  PUSH_PLATFORM,
  PUSH_SOURCE,
  PUSH_STATUS,
  eventLabel,
  pushErrorLabel,
  skipReason,
} from "../settings/pushText";

const NO_FILTER = { status: "", sourceKind: "", eventName: "", platform: "", from: "", to: "" };
const optionsOf = (map) => [
  { value: "", label: "Tất cả" },
  ...Object.entries(map).map(([value, x]) => ({ value, label: x.label || x })),
];

function Progress({ progress = {} }) {
  const done = Number(progress?.processedTokens || 0);
  const total = Number(progress?.totalTokens || 0);
  if (!total) return <span className="kit-sub">Không có máy nhận</span>;
  return (
    <span className="ht-progress">
      <LinearProgress
        variant="determinate"
        value={Math.max(0, Math.min(100, Math.round((done / total) * 100)))}
      />
      <small className="kit-num">
        {fmtNumber(done)} trong {fmtNumber(total)} máy
      </small>
    </span>
  );
}

const Json = ({ title, value }) =>
  value && Object.keys(value).length ? (
    <>
      <p className="kit-sub ht-gap">{title}</p>
      <pre className="ht-code">{JSON.stringify(value, null, 2)}</pre>
    </>
  ) : null;

function DetailBody({ d }) {
  const errors = Object.entries(d.summary?.errorBreakdown || {});
  const failures = d.sampleFailures || [];
  return (
    <>
      <div className="ht-push">
        <strong>{d.payload?.title || "Không có tiêu đề"}</strong>
        <p>{d.payload?.body || "Không có nội dung"}</p>
      </div>
      {d.status === "skipped" ? (
        <Alert severity="warning" className="ht-gap">
          {skipReason(d)}
        </Alert>
      ) : null}
      {d.status === "failed" ? (
        <Alert severity="error" className="ht-gap">
          Lượt gửi này bị lỗi. {d.note}
        </Alert>
      ) : null}
      <div className="ht-gap">
        <Facts
          rows={[
            ["Trạng thái", <StatusTag key="s" map={PUSH_STATUS} value={d.status} />],
            ["Loại", eventLabel(d.eventName)],
            [
              "Ai gửi",
              [PUSH_SOURCE[d.sourceKind] || d.sourceKind, d.triggeredBy?.name]
                .filter(Boolean)
                .join(": "),
            ],
            ["Tạo lúc", fmtDateTime(d.createdAt)],
            ["Người nhận", fmtNumber(d.target?.audienceCount)],
            ["Máy nhận", fmtNumber(d.summary?.tokens)],
            [
              "Đã gửi đi",
              `${fmtNumber(d.progress?.processedTokens)} trong ${fmtNumber(d.progress?.totalTokens)} máy`,
            ],
            [
              "Dịch vụ gửi nhận",
              `${fmtNumber(d.summary?.ticketOk)} được, ${fmtNumber(d.summary?.ticketError)} lỗi`,
            ],
            [
              "Tới máy",
              `${fmtNumber(d.summary?.receiptOk)} được, ${fmtNumber(d.summary?.receiptError)} lỗi`,
            ],
            ["Máy bị gỡ khỏi danh sách", fmtNumber(d.summary?.disabledTokens)],
            ["Cập nhật lần cuối", fmtDateTime(d.lastProgressAt, "Chưa có")],
          ]}
        />
      </div>
      {errors.length ? (
        <div className="ht-sect">
          <h6>Lý do lỗi</h6>
          <Bars items={errors.map(([k, v]) => ({ label: pushErrorLabel(k), value: v }))} />
        </div>
      ) : null}
      {failures.length ? (
        <div className="ht-sect">
          <h6>Một vài máy bị lỗi</h6>
          <div className="ht-scroll">
            <table className="kit-table">
              <tbody>
                {failures.map((f, i) => (
                  // eslint-disable-next-line react/no-array-index-key
                  <tr key={i}>
                    <td>{PUSH_PLATFORM[f.platform] || f.platform || "Không rõ"}</td>
                    <td>
                      <span className="ht-two">
                        <span>{pushErrorLabel(f.error)}</span>
                        <small>{f.message}</small>
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}
      <div className="ht-sect">
        <Fold>
          <Facts
            rows={[
              ["Mã lượt gửi", d._id],
              ["Mã loại", d.eventName],
              ["Phạm vi", d.target?.scope || "Không có"],
              ["Chủ đề", d.target?.topicType || "Không có"],
              ["Mã chủ đề", d.target?.topicId || "Không có"],
              ["Mã người nhận", d.target?.userId || "Không có"],
              [
                "Số đợt gửi",
                `${fmtNumber(d.progress?.processedBatches)} trong ${fmtNumber(d.progress?.totalBatches)}`,
              ],
            ]}
          />
          <Json title="Nội dung gửi" value={d.payload} />
          <Json title="Điều kiện chọn người nhận" value={d.target?.filters} />
          <Json title="Ngữ cảnh" value={d.context} />
          <Json title="Máy lỗi" value={failures} />
        </Fold>
      </div>
    </>
  );
}

export default function PushRealtimePage() {
  const socket = useSocket();
  const [socketOn, setSocketOn] = useState(Boolean(socket?.connected));
  const [lastSocketAt, setLastSocketAt] = useState("");
  const [filters, setFilters] = useState(NO_FILTER);
  const [paging, setPaging] = useState({ page: 0, pageSize: 25 });
  const [selectedId, setSelectedId] = useState("");

  const queryArgs = useMemo(
    () => ({
      page: paging.page + 1,
      limit: paging.pageSize,
      ...(filters.status ? { status: filters.status } : {}),
      ...(filters.sourceKind ? { sourceKind: filters.sourceKind } : {}),
      ...(filters.eventName ? { eventName: filters.eventName.trim() } : {}),
      ...(filters.platform ? { platform: filters.platform } : {}),
      ...(filters.from ? { from: filters.from } : {}),
      ...(filters.to ? { to: filters.to } : {}),
    }),
    [filters, paging]
  );
  const sumQ = useGetPushDispatchSummaryQuery();
  const listQ = useGetPushDispatchesQuery(queryArgs);
  const [loadDetail, detailQ] = useLazyGetPushDispatchByIdQuery();
  const refetchSummary = sumQ.refetch;
  const refetchList = listQ.refetch;
  const summary = sumQ.data;

  useEffect(() => {
    if (!socket) return undefined;
    let timer = null;
    const handleConnect = () => {
      setSocketOn(true);
      socket.emit("push-monitor:watch");
    };
    const handleDisconnect = () => setSocketOn(false);
    const handleUpdate = (payload = {}) => {
      setSocketOn(Boolean(socket.connected));
      clearTimeout(timer);
      setLastSocketAt(payload?.ts || new Date().toISOString());
      timer = setTimeout(() => {
        refetchSummary();
        refetchList();
        if (selectedId) loadDetail(selectedId, false);
      }, 250);
    };
    socket.on("connect", handleConnect);
    socket.on("disconnect", handleDisconnect);
    socket.on("push-monitor:update", handleUpdate);
    if (socket.connected) handleConnect();
    return () => {
      clearTimeout(timer);
      socket.emit("push-monitor:unwatch");
      socket.off("connect", handleConnect);
      socket.off("disconnect", handleDisconnect);
      socket.off("push-monitor:update", handleUpdate);
    };
  }, [socket, refetchSummary, refetchList, loadDetail, selectedId]);

  const reload = () => {
    refetchSummary();
    refetchList();
    if (selectedId) loadDetail(selectedId, false);
  };
  const change = (name, value) => {
    setPaging((prev) => ({ ...prev, page: 0 }));
    setFilters((prev) => ({ ...prev, [name]: value }));
  };
  const openDetail = (id) => {
    setSelectedId(id);
    loadDetail(id, false);
  };
  const detail = detailQ.data?._id === selectedId ? detailQ.data : null;

  const rows = (listQ.data?.items || []).map((x) => ({ ...x, id: x._id }));
  // Loại lạ xuất hiện trong danh sách cũng chọn lọc được
  const eventNames = [
    ...new Set([...PUSH_EVENTS, filters.eventName, ...rows.map((x) => x.eventName)]),
  ].filter(Boolean);
  const filtering = Object.values(filters).some(Boolean);
  const columns = [
    {
      field: "createdAt",
      headerName: "Lúc",
      width: 145,
      sortable: false,
      renderCell: ({ value }) => (
        <span className="ht-two">
          <span className="kit-num">{fmtDateTime(value)}</span>
          <small>{fmtRelative(value)}</small>
        </span>
      ),
    },
    {
      field: "title",
      headerName: "Thông báo",
      flex: 1.6,
      minWidth: 240,
      sortable: false,
      renderCell: ({ row }) => (
        <span className="ht-two">
          <strong>{row.payload?.title || eventLabel(row.eventName)}</strong>
          <small>
            {eventLabel(row.eventName)}. {PUSH_SOURCE[row.sourceKind] || row.sourceKind}
          </small>
        </span>
      ),
    },
    {
      field: "status",
      headerName: "Trạng thái",
      width: 210,
      sortable: false,
      renderCell: ({ row }) => (
        <span className="ht-result">
          <StatusTag map={PUSH_STATUS} value={row.status} />
          {row.status === "skipped" ? <small>{skipReason(row)}</small> : null}
        </span>
      ),
    },
    {
      field: "audience",
      headerName: "Người nhận",
      width: 105,
      align: "right",
      headerAlign: "right",
      sortable: false,
      renderCell: ({ row }) => (
        <span className="kit-num">
          <Lb>Người nhận</Lb>
          {fmtNumber(row.target?.audienceCount)}
        </span>
      ),
    },
    {
      field: "progress",
      headerName: "Đã gửi",
      width: 170,
      sortable: false,
      renderCell: ({ row }) => <Progress progress={row.progress} />,
    },
    {
      field: "actions",
      headerName: "",
      width: 90,
      align: "right",
      sortable: false,
      renderCell: ({ row }) => (
        <button type="button" className="kit-link" onClick={() => openDetail(row.id)}>
          Chi tiết
        </button>
      ),
    },
  ];

  const day = summary?.dispatches?.last24h || {};
  const week = summary?.dispatches?.last7d || {};
  const tokens = summary?.tokens || {};
  const running = summary?.runningDispatches || [];

  return (
    <DashboardLayout>
      <DashboardNavbar />
      <PageTop
        desc="Mọi thông báo đẩy máy chủ gửi tới app và web, cùng số máy nhận được. Trang này chỉ để xem."
        actions={
          <>
            <Tag
              tone={socketOn ? "good" : "warn"}
              title={lastSocketAt ? `Tin mới nhất lúc ${fmtDateTime(lastSocketAt)}` : undefined}
            >
              {socketOn
                ? `Đang cập nhật trực tiếp${lastSocketAt ? `, ${fmtTime(lastSocketAt)}` : ""}`
                : "Mất cập nhật trực tiếp"}
            </Tag>
            <Button
              variant="outlined"
              color="inherit"
              onClick={reload}
              disabled={sumQ.isFetching || listQ.isFetching}
            >
              Tải lại
            </Button>
          </>
        }
      />
      <div className="kit-stack ht">
        {sumQ.error ? (
          <Alert severity="error">Chưa tải được số liệu tổng. {errText(sumQ.error)}</Alert>
        ) : null}
        {sumQ.isLoading ? (
          <Loading rows={1} height={96} />
        ) : summary ? (
          <Stats
            items={[
              {
                label: "Lượt gửi 24 giờ qua",
                value: fmtNumber(day.total),
                note: `${fmtNumber(day.completed)} xong, ${fmtNumber(day.failed)} lỗi`,
              },
              {
                label: "Lượt gửi 7 ngày qua",
                value: fmtNumber(week.total),
                note: `${fmtNumber(week.skipped)} không gửi`,
              },
              {
                label: "Đang gửi",
                value: fmtNumber(summary.dispatches?.running),
                note: `${fmtNumber(summary.dispatches?.queued)} đang chờ`,
              },
              {
                label: "Máy bật thông báo",
                value: fmtNumber(tokens.enabled),
                note: `${fmtNumber(tokens.active24h)} máy mở app 24 giờ qua`,
              },
            ]}
          />
        ) : null}
        {running.length ? (
          <Section title="Đang gửi" flush>
            <div className="kit-list">
              {running.map((x) => (
                <div className="kit-item" key={x._id || `${x.eventName}-${x.title}`}>
                  <span className="ht-two">
                    <strong>{x.title || eventLabel(x.eventName)}</strong>
                    <small>
                      {eventLabel(x.eventName)}. {PUSH_SOURCE[x.sourceKind] || x.sourceKind}
                    </small>
                  </span>
                  <Progress progress={x.progress} />
                </div>
              ))}
            </div>
          </Section>
        ) : null}

        <FilterBar
          onClear={
            filtering
              ? () => {
                  setFilters(NO_FILTER);
                  setPaging((prev) => ({ ...prev, page: 0 }));
                }
              : null
          }
        >
          <Pick
            label="Trạng thái"
            value={filters.status}
            onChange={(v) => change("status", v)}
            options={optionsOf(PUSH_STATUS)}
          />
          <Pick
            label="Loại"
            value={filters.eventName}
            onChange={(v) => change("eventName", v)}
            options={[
              { value: "", label: "Tất cả" },
              ...eventNames.map((v) => ({ value: v, label: eventLabel(v) })),
            ]}
          />
          <Pick
            label="Ai gửi"
            value={filters.sourceKind}
            onChange={(v) => change("sourceKind", v)}
            options={optionsOf(PUSH_SOURCE)}
          />
          <Pick
            label="Máy nhận"
            value={filters.platform}
            onChange={(v) => change("platform", v)}
            options={optionsOf(PUSH_PLATFORM)}
          />
          <label className="ht-when" htmlFor="pr-from">
            Từ
            <input
              id="pr-from"
              type="date"
              value={filters.from}
              onChange={(e) => change("from", e.target.value)}
            />
          </label>
          <label className="ht-when" htmlFor="pr-to">
            Đến
            <input
              id="pr-to"
              type="date"
              value={filters.to}
              onChange={(e) => change("to", e.target.value)}
            />
          </label>
        </FilterBar>
        <Section flush className="ht-flush">
          {listQ.isLoading ? (
            <div className="ht-bar">
              <Loading rows={6} />
            </div>
          ) : listQ.error ? (
            <LoadError
              title="Chưa tải được lịch sử gửi"
              error={listQ.error}
              onRetry={refetchList}
              busy={listQ.isFetching}
            />
          ) : !rows.length && !paging.page ? (
            <Empty
              icon="notifications"
              title={filtering ? "Không có lượt gửi nào khớp" : "Chưa gửi thông báo nào"}
              text={
                filtering
                  ? "Đổi điều kiện lọc hoặc khoảng ngày."
                  : "Khi hệ thống hoặc quản trị viên gửi thông báo, lượt gửi sẽ hiện ở đây."
              }
            />
          ) : (
            <DataGrid
              className="ht-grid"
              autoHeight
              rows={rows}
              columns={columns}
              rowCount={listQ.data?.total || 0}
              paginationMode="server"
              paginationModel={paging}
              onPaginationModelChange={setPaging}
              pageSizeOptions={[10, 25, 50, 100]}
              loading={listQ.isFetching}
              onRowClick={({ row }) => openDetail(row.id)}
            />
          )}
        </Section>

        {summary ? (
          <div className="ht-vm">
            <Section title="Máy nhận theo hệ máy">
              <Bars
                items={Object.entries(tokens.byPlatform || {}).map(([k, s]) => ({
                  label: PUSH_PLATFORM[k] || k,
                  value: s?.enabled || 0,
                  note: `${fmtNumber(s?.active24h)} máy mở app 24 giờ qua, ${fmtNumber(s?.disabled)} máy đã tắt`,
                }))}
                empty="Chưa có máy nào bật thông báo."
              />
            </Section>
            <Section title="Phiên bản app dùng nhiều">
              <Bars
                items={(tokens.byVersion || []).slice(0, 8).map((x) => ({
                  label: `${PUSH_PLATFORM[x.platform] || x.platform} ${x.appVersion}`,
                  value: x.enabled || 0,
                  note: `Trong ${fmtNumber(x.total)} máy từng đăng ký`,
                }))}
              />
            </Section>
            <Section title="Lỗi gửi hay gặp">
              <Bars
                items={(summary.topTokenErrors || []).map((x) => ({
                  label: pushErrorLabel(x.error),
                  value: x.count,
                }))}
                empty="Chưa ghi nhận lỗi nào."
              />
            </Section>
            <Section title="Máy lâu không mở app">
              <Facts
                rows={[
                  ["Mở trong 7 ngày qua", fmtNumber(tokens.active7d)],
                  ["Không mở hơn 7 ngày", fmtNumber(tokens.inactive?.olderThan7d)],
                  ["Không mở hơn 30 ngày", fmtNumber(tokens.inactive?.olderThan30d)],
                  ["Đã tắt thông báo", fmtNumber(tokens.disabled)],
                ]}
              />
            </Section>
          </div>
        ) : null}
      </div>

      <Dialog open={Boolean(selectedId)} onClose={() => setSelectedId("")} fullWidth maxWidth="md">
        <DialogTitle>Chi tiết lượt gửi</DialogTitle>
        <DialogContent className="ht">
          {detail ? (
            <DetailBody d={detail} />
          ) : detailQ.isError ? (
            <LoadError
              title="Chưa tải được chi tiết"
              error={detailQ.error}
              onRetry={() => loadDetail(selectedId, false)}
              busy={detailQ.isFetching}
            />
          ) : (
            <Loading rows={4} />
          )}
        </DialogContent>
        <DialogActions>
          <Button variant="outlined" color="inherit" onClick={() => setSelectedId("")}>
            Đóng
          </Button>
        </DialogActions>
      </Dialog>
      <Footer />
    </DashboardLayout>
  );
}
