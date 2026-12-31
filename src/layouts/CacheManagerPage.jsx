// Bộ nhớ đệm của máy chủ: xem đang giữ gì, xoá để web và app lấy dữ liệu mới
import { useMemo, useState } from "react";
import { useSelector } from "react-redux";
import { Navigate } from "react-router-dom";
import { toast } from "react-toastify";

import { Alert, Button } from "dreamspos/ui";
import { DataGrid } from "dreamspos/ui/DataGrid";
import {
  Empty,
  Facts,
  FilterBar,
  Fold,
  PageTop,
  Pick,
  SearchBox,
  Section,
  Stats,
  confirmDialog,
  fmtDateTime,
  fmtDuration,
  fmtNumber,
  fmtRelative,
} from "dreamspos/kit";
import DashboardLayout from "examples/LayoutContainers/DashboardLayout";
import DashboardNavbar from "examples/Navbars/DashboardNavbar";
import Footer from "examples/Footer";
import { useVerifyQuery } from "slices/authApiSlice";
import {
  useClearAllCachesMutation,
  useClearCacheGroupMutation,
  useGetCacheSummaryQuery,
} from "slices/adminCacheApiSlice";
import { isStrictSuperAdminUser } from "utils/authz";
import { Lb, LoadError, Loading, errText } from "./settings/parts";

const GROUP = {
  liveMultiSourceConfig: ["Cấu hình phát nhiều nguồn", "Cách ghép nhiều nguồn khi phát trực tiếp"],
  liveRecordingStorageTargetsConfig: ["Nơi lưu bản ghi", "Danh sách nơi lưu video trận"],
  configValues: ["Biến cấu hình", "Giá trị ở trang Biến cấu hình"],
  cmsContact: ["Khối liên hệ", "Thông tin liên hệ trên website"],
  cmsHero: ["Khối đầu trang chủ", "Ảnh và chữ đầu trang chủ"],
  leaderboard: ["Bảng thành tích", "Bảng thành tích công khai"],
  liveFeed: ["Danh sách đang phát", "Các buổi phát trực tiếp trên web và app"],
  newsDetail: ["Nội dung bài viết", "Từng bài tin tức"],
  newsList: ["Danh sách tin tức", "Trang tin tức"],
  publicHome: ["Số liệu trang chủ", "Các con số trên trang chủ"],
  publicOverlayConfig: ["Cấu hình lớp phủ", "Bảng điểm chèn lên video"],
  rankingPodiums: ["Bục vinh danh", "Người đứng đầu trên bảng xếp hạng"],
  rankings: ["Bảng xếp hạng", "Danh sách xếp hạng và kết quả tìm"],
  weatherKit: ["Thời tiết", "Dự báo thời tiết theo sân"],
};
const CATEGORY = { public: "Nội dung công khai", config: "Cấu hình" };
const SCOPE = { public: "Mọi người", internal: "Chỉ máy chủ", "user-vary": "Khác theo người dùng" };

const nameOf = (g) => GROUP[g.id]?.[0] || g.label || g.id;

function extractUser(data) {
  if (!data) return null;
  if (data.user && typeof data.user === "object") return data.user;
  return data;
}

function ttlText(ttlMs) {
  const v = Number(ttlMs);
  if (!Number.isFinite(v) || v <= 0) return "Tới khi xoá";
  return v < 1000 ? "Dưới 1 giây" : fmtDuration(v / 1000);
}

const mb = (v) => {
  const n = Number(v);
  if (!Number.isFinite(n) || n <= 0) return "0 MB";
  return `${n.toLocaleString("vi-VN", { maximumFractionDigits: n >= 100 ? 0 : 1 })} MB`;
};

const hitRate = (hits, misses) => {
  const h = Number(hits) || 0;
  const all = h + (Number(misses) || 0);
  return all ? `${Math.round((h / all) * 100)}%` : "Chưa dùng";
};

export default function CacheManagerPage() {
  const { userInfo } = useSelector((state) => state.auth || {});
  const hasLocalSession = Boolean(userInfo?.token);
  const { data: verifyData, isFetching: isVerifying } = useVerifyQuery(undefined, {
    skip: !hasLocalSession,
    refetchOnMountOrArgChange: true,
  });
  const currentUser = useMemo(
    () => extractUser(verifyData) || userInfo || null,
    [verifyData, userInfo]
  );
  const isAllowed = useMemo(() => isStrictSuperAdminUser(currentUser), [currentUser]);

  const [autoRefresh, setAutoRefresh] = useState(true);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [scopeFilter, setScopeFilter] = useState("ALL");
  const [clearingId, setClearingId] = useState(null);

  const { data, error, isLoading, isFetching, refetch } = useGetCacheSummaryQuery(undefined, {
    skip: !isAllowed,
    pollingInterval: autoRefresh ? 15000 : 0,
    refetchOnFocus: false,
    refetchOnReconnect: true,
  });
  const [clearCacheGroup, { isLoading: isClearingGroup }] = useClearCacheGroupMutation();
  const [clearAllCaches, { isLoading: isClearingAll }] = useClearAllCachesMutation();

  const groups = useMemo(() => data?.groups || [], [data]);
  const totals = data?.totals || {};
  const processInfo = data?.process || {};

  const optionsOf = (field, map) => [
    { value: "ALL", label: "Tất cả" },
    ...Array.from(new Set(groups.map((g) => g[field]).filter(Boolean))).map((v) => ({
      value: v,
      label: map[v] || v,
    })),
  ];

  const filteredRows = useMemo(() => {
    const keyword = search.trim().toLowerCase();
    return groups.filter((g) => {
      if (categoryFilter !== "ALL" && g.category !== categoryFilter) return false;
      if (scopeFilter !== "ALL" && g.scope !== scopeFilter) return false;
      if (!keyword) return true;
      return [g.id, g.label, ...(GROUP[g.id] || []), CATEGORY[g.category], g.category, g.scope, g.kind]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .includes(keyword);
    });
  }, [groups, search, categoryFilter, scopeFilter]);

  const handleClearGroup = async (group) => {
    try {
      setClearingId(group.id);
      await clearCacheGroup(group.id).unwrap();
      toast.success(`Đã xoá bộ nhớ đệm “${nameOf(group)}”.`);
      await refetch();
    } catch (e) {
      toast.error(`Chưa xoá được “${nameOf(group)}”. ${errText(e)}`);
    } finally {
      setClearingId(null);
    }
  };

  const handleClearAll = async () => {
    const yes = await confirmDialog({
      title: `Xoá cả ${groups.length} nhóm bộ nhớ đệm?`,
      text: "Không mất dữ liệu nào. Vài phút đầu web và app có thể chậm hơn vì máy chủ phải đọc lại từ đầu. Bộ nhớ đệm của Cloudflare, nginx và Redis không bị ảnh hưởng.",
      confirm: "Xoá tất cả",
      danger: true,
    });
    if (!yes) return;
    try {
      await clearAllCaches().unwrap();
      toast.success("Đã xoá toàn bộ bộ nhớ đệm.");
      await refetch();
    } catch (e) {
      toast.error(`Chưa xoá được bộ nhớ đệm. ${errText(e)}`);
    }
  };

  const columns = useMemo(
    () => [
      {
        field: "label",
        headerName: "Nhóm dữ liệu",
        flex: 1.4,
        minWidth: 220,
        valueGetter: ({ row }) => nameOf(row),
        renderCell: ({ row }) => (
          <span className="ht-two">
            <strong>{nameOf(row)}</strong>
            <small>{GROUP[row.id]?.[1] || CATEGORY[row.category] || row.category}</small>
          </span>
        ),
      },
      {
        field: "entries",
        headerName: "Đang giữ",
        width: 105,
        type: "number",
        renderCell: ({ row }) =>
          row.entries ? (
            <strong className="kit-num">{fmtNumber(row.entries)} mục</strong>
          ) : (
            <span className="kit-sub">Trống</span>
          ),
      },
      {
        field: "ttlMs",
        headerName: "Tự làm mới sau",
        width: 135,
        renderCell: ({ row }) => (
          <span>
            <Lb>Tự làm mới sau</Lb>
            {ttlText(row.ttlMs)}
          </span>
        ),
      },
      {
        field: "traffic",
        headerName: "Tỉ lệ dùng lại",
        width: 150,
        sortable: false,
        renderCell: ({ row }) => (
          <span className="ht-two">
            <span className="kit-num">
              <Lb>Tỉ lệ dùng lại</Lb>
              {hitRate(row.hits, row.misses)}
            </span>
            <small>
              {fmtNumber(row.hits)} trong {fmtNumber((row.hits || 0) + (row.misses || 0))} lượt
            </small>
          </span>
        ),
      },
      {
        field: "lastSetAt",
        headerName: "Cập nhật lần cuối",
        width: 160,
        renderCell: ({ row }) => (
          <span className="ht-two" title={fmtDateTime(row.lastSetAt)}>
            <span>
              <Lb>Cập nhật</Lb>
              {fmtRelative(row.lastSetAt, "Chưa có")}
            </span>
            {row.lastClearAt ? <small>Xoá {fmtRelative(row.lastClearAt)}</small> : null}
          </span>
        ),
      },
      {
        field: "actions",
        headerName: "",
        width: 90,
        align: "right",
        sortable: false,
        renderCell: ({ row }) => (
          <button
            type="button"
            className="kit-link"
            disabled={isClearingAll || isClearingGroup}
            onClick={() => handleClearGroup(row)}
          >
            {isClearingGroup && clearingId === row.id ? "Đang xoá…" : "Xoá"}
          </button>
        ),
      },
    ],
    [clearingId, isClearingAll, isClearingGroup]
  );

  if (!hasLocalSession) return <Navigate to="/authentication/sign-in" replace />;

  if (isVerifying && !extractUser(verifyData) && !isStrictSuperAdminUser(userInfo)) {
    return (
      <DashboardLayout>
        <DashboardNavbar />
        <Section>
          <Loading rows={5} />
        </Section>
      </DashboardLayout>
    );
  }

  if (!isAllowed) return <Navigate to="/dashboard" replace />;

  const filtering = Boolean(search) || categoryFilter !== "ALL" || scopeFilter !== "ALL";

  return (
    <DashboardLayout>
      <DashboardNavbar />
      <PageTop
        desc="Dữ liệu máy chủ giữ sẵn để web và app mở nhanh. Sửa nội dung mà ngoài web chưa đổi thì xoá nhóm tương ứng."
        actions={
          <>
            <Button
              variant="outlined"
              color="inherit"
              onClick={() => refetch()}
              disabled={isFetching}
            >
              {isFetching ? "Đang tải…" : "Tải lại"}
            </Button>
            <Button
              variant="outlined"
              color="error"
              onClick={handleClearAll}
              disabled={isClearingAll || isClearingGroup || groups.length === 0}
            >
              {isClearingAll ? "Đang xoá…" : "Xoá tất cả"}
            </Button>
          </>
        }
      />
      <div className="kit-stack ht">
        {error && data ? (
          <Alert severity="warning">
            Không cập nhật được, đang hiện lần đọc trước. {errText(error)}
          </Alert>
        ) : null}
        {isLoading || (error && !data) ? null : (
          <Stats
            items={[
              {
                label: "Nhóm đang có dữ liệu",
                value: `${fmtNumber(totals.activeGroups)}/${fmtNumber(totals.groups)}`,
              },
              { label: "Mục đang giữ", value: fmtNumber(totals.entries) },
              {
                label: "Tỉ lệ dùng lại",
                value: hitRate(totals.hits, totals.misses),
                note: `${fmtNumber(totals.hits)} lần dùng lại, ${fmtNumber(totals.misses)} lần đọc mới`,
              },
              {
                label: "Máy chủ đã chạy",
                value: fmtDuration(processInfo.uptimeSeconds),
                note: "Khởi động lại thì bộ nhớ đệm trống",
              },
            ]}
          />
        )}
        <FilterBar
          onClear={
            filtering
              ? () => {
                  setSearch("");
                  setCategoryFilter("ALL");
                  setScopeFilter("ALL");
                }
              : null
          }
          end={
            <label className="ht-tick" htmlFor="cm-auto">
              <input
                id="cm-auto"
                type="checkbox"
                checked={autoRefresh}
                onChange={(e) => setAutoRefresh(e.target.checked)}
              />
              Tự cập nhật 15 giây một lần
            </label>
          }
        >
          <SearchBox value={search} onChange={setSearch} placeholder="Tên nhóm dữ liệu" />
          <Pick
            label="Loại"
            value={categoryFilter}
            onChange={setCategoryFilter}
            options={optionsOf("category", CATEGORY)}
          />
          <Pick
            label="Dùng cho"
            value={scopeFilter}
            onChange={setScopeFilter}
            options={optionsOf("scope", SCOPE)}
          />
        </FilterBar>
        <Section flush className="ht-flush">
          {isLoading ? (
            <div className="ht-bar">
              <Loading rows={6} />
            </div>
          ) : error && !data ? (
            <LoadError
              title="Chưa đọc được bộ nhớ đệm"
              error={error}
              onRetry={refetch}
              busy={isFetching}
            />
          ) : !filteredRows.length ? (
            <Empty
              title={filtering ? "Không có nhóm nào khớp" : "Máy chủ chưa đăng ký nhóm nào"}
              text={filtering ? "Đổi từ tìm hoặc bộ lọc." : undefined}
            />
          ) : (
            <DataGrid
              className="ht-grid"
              autoHeight
              rows={filteredRows}
              columns={columns}
              getRowId={(row) => row.id}
              pageSizeOptions={[10, 25, 50]}
              initialState={{
                pagination: { paginationModel: { pageSize: 25, page: 0 } },
                sorting: { sortModel: [{ field: "entries", sort: "desc" }] },
              }}
            />
          )}
        </Section>
        {data ? (
          <Section>
            <Facts
              rows={[
                ["Bộ nhớ máy chủ đang dùng", mb(processInfo.rssMb)],
                ["Phần dành cho dữ liệu", mb(processInfo.heapUsedMb)],
                ["Đọc số liệu lúc", fmtDateTime(data.updatedAt)],
              ]}
            />
            <div className="ht-sect">
              <Fold title="Mã nhóm và cách lưu">
                <p className="kit-sub">Mã tiến trình: {processInfo.pid || "không rõ"}</p>
                <div className="ht-scroll">
                  <table className="kit-table">
                    <thead>
                      <tr>
                        <th>Nhóm</th>
                        <th>Mã</th>
                        <th>Cách lưu</th>
                        <th>Dùng lại lần cuối</th>
                        <th>Xoá lần cuối</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredRows.map((g) => (
                        <tr key={g.id}>
                          <td>{nameOf(g)}</td>
                          <td className="ht-mono">{g.id}</td>
                          <td className="ht-mono">
                            {[g.category, g.scope, g.kind].filter(Boolean).join(", ")}
                          </td>
                          <td>{fmtDateTime(g.lastHitAt)}</td>
                          <td>{fmtDateTime(g.lastClearAt)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Fold>
            </div>
          </Section>
        ) : null}
      </div>
      <Footer />
    </DashboardLayout>
  );
}
