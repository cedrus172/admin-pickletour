// Bản cập nhật qua mạng của app: xem số máy đã nhận, tắt bản lỗi. Phát hành vẫn làm bằng lệnh.
import { useState } from "react";
import { toast } from "react-toastify";

import {
  Alert,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
} from "dreamspos/ui";
import { DataGrid } from "dreamspos/ui/DataGrid";
import {
  Empty,
  Facts,
  FilterBar,
  Fold,
  MoreMenu,
  PageTop,
  Pick,
  Section,
  Segments,
  Stats,
  Tag,
  confirmDialog,
  fmtBytes,
  fmtDateTime,
  fmtNumber,
} from "dreamspos/kit";
import {
  useDeactivateOtaVersionMutation,
  useGetOtaAnalyticsQuery,
  useGetOtaVersionsQuery,
} from "../../slices/otaApiSlice";
import DashboardLayout from "examples/LayoutContainers/DashboardLayout";
import DashboardNavbar from "examples/Navbars/DashboardNavbar";
import Footer from "examples/Footer";
import AnalyticsChart from "./components/AnalyticsChart";
import FailedUpdatesTable from "./components/FailedUpdatesTable";
import TestUpdateModal from "./components/TestUpdateModal";
import { Lb, LoadError, Loading, errText } from "../settings/parts";

const channelLabel = (c) =>
  !c || c === "production" ? "Người dùng thật" : c === "staging" ? "Chạy thử" : c;
const noteOf = (b) => b.message || b.description || "Không có ghi chú";

export default function OTAAdminPage() {
  const [platform, setPlatform] = useState("android");
  const [testOpen, setTestOpen] = useState(false);
  const [days, setDays] = useState(7);
  const [status, setStatus] = useState("");
  const [picked, setPicked] = useState(null);

  const listQ = useGetOtaVersionsQuery(platform);
  const statQ = useGetOtaAnalyticsQuery({ platform, days });
  const [deactivate, { isLoading: deactivating }] = useDeactivateOtaVersionMutation();
  // currentData: đổi hệ máy thì không để lẫn số liệu của hệ máy trước
  const all = listQ.currentData || [];
  const rows = all.filter((b) => !status || Boolean(b.enabled) === (status === "on"));
  const totals = statQ.currentData?.totals;
  const system = platform === "android" ? "Android" : "iOS";

  const turnOff = async (bundle) => {
    const yes = await confirmDialog({
      title: "Tắt bản cập nhật này?",
      text: `${noteOf(bundle)}. Máy ${system} chưa nhận sẽ không nhận bản này nữa. Trang này không có nút bật lại, muốn dùng lại phải làm bằng lệnh phát hành.`,
      confirm: "Tắt bản này",
      danger: true,
    });
    if (!yes) return;
    try {
      await deactivate({ platform, bundleId: bundle.bundleId }).unwrap();
      setPicked(null);
      toast.success("Đã tắt bản cập nhật.");
    } catch (e) {
      toast.error(`Chưa tắt được bản cập nhật. ${errText(e)}`);
    }
  };

  const columns = [
    {
      field: "message",
      headerName: "Bản cập nhật",
      flex: 1.6,
      minWidth: 260,
      renderCell: ({ row }) => (
        <span className="ht-two">
          <strong>{noteOf(row)}</strong>
          <small>
            {channelLabel(row.channel)}, {fmtBytes(row.size, "không rõ dung lượng")}
          </small>
        </span>
      ),
    },
    {
      field: "targetAppVersion",
      headerName: "Cho app",
      width: 95,
      renderCell: ({ value }) => (
        <span>
          <Lb>Cho app</Lb>
          {value || "Không rõ"}
        </span>
      ),
    },
    {
      field: "enabled",
      headerName: "Trạng thái",
      width: 165,
      renderCell: ({ row }) => (
        <span className="kit-row">
          <Tag tone={row.enabled ? "good" : "default"}>{row.enabled ? "Đang bật" : "Đã tắt"}</Tag>
          {row.isLatest ? <Tag tone="info">Mới nhất</Tag> : null}
          {row.shouldForceUpdate ? <Tag tone="warn">Bắt buộc</Tag> : null}
        </span>
      ),
    },
    {
      field: "successfulUpdates",
      headerName: "Đã cài",
      width: 140,
      type: "number",
      valueGetter: ({ row }) => row?.stats?.successfulUpdates || 0,
      renderCell: ({ row, value }) => (
        <span className="ht-two">
          <span className="kit-num">
            <Lb>Đã cài</Lb>
            {fmtNumber(value)} máy
          </span>
          <small>{fmtNumber(row.stats?.downloads)} lượt tải</small>
        </span>
      ),
    },
    {
      field: "failedUpdates",
      headerName: "Lỗi",
      width: 75,
      type: "number",
      valueGetter: ({ row }) => row?.stats?.failedUpdates || 0,
      renderCell: ({ value }) => (
        <span className="kit-num">
          <Lb>Lỗi</Lb>
          {fmtNumber(value)}
        </span>
      ),
    },
    {
      field: "createdAt",
      headerName: "Phát hành lúc",
      width: 145,
      renderCell: ({ value }) => (
        <span className="kit-num">
          <Lb>Phát hành</Lb>
          {fmtDateTime(value)}
        </span>
      ),
    },
    {
      field: "actions",
      headerName: "",
      width: 130,
      align: "right",
      sortable: false,
      renderCell: ({ row }) => (
        <span className="kit-row ht-end0">
          <button type="button" className="kit-link" onClick={() => setPicked(row)}>
            Chi tiết
          </button>
          {row.enabled ? (
            <MoreMenu
              items={[
                {
                  label: "Tắt bản này",
                  icon: "block",
                  danger: true,
                  disabled: deactivating,
                  onClick: () => turnOff(row),
                },
              ]}
            />
          ) : null}
        </span>
      ),
    },
  ];

  const offCount = statQ.currentData?.recentDisabledBundles?.length || 0;

  return (
    <DashboardLayout>
      <DashboardNavbar />
      <PageTop
        desc="Bản sửa lỗi app tự tải về, không cần lên App Store hay Google Play. Phát hành bản mới vẫn làm bằng lệnh trên máy lập trình."
        actions={
          <>
            <Button variant="outlined" color="inherit" onClick={() => setTestOpen(true)}>
              Thử kiểm tra cập nhật
            </Button>
            <Button
              variant="outlined"
              color="inherit"
              disabled={listQ.isFetching || statQ.isFetching}
              onClick={() => {
                listQ.refetch();
                statQ.refetch();
              }}
            >
              {listQ.isFetching || statQ.isFetching ? "Đang tải…" : "Tải lại"}
            </Button>
          </>
        }
      />
      <div className="kit-stack ht">
        <Segments
          label="Hệ máy"
          value={platform}
          onChange={setPlatform}
          options={[
            { value: "android", label: "Android" },
            { value: "ios", label: "iOS" },
          ]}
        />
        {totals ? (
          <Stats
            items={[
              { label: "Lượt tải", value: fmtNumber(totals.downloads), note: `${days} ngày qua` },
              { label: "Cài thành công", value: fmtNumber(totals.success), note: `${days} ngày qua` },
              {
                label: "Cài lỗi",
                value: fmtNumber(totals.failed),
                note: `${days} ngày qua`,
                tone: totals.failed ? "bad" : undefined,
              },
              {
                label: "Bản đã phát hành",
                value: fmtNumber(totals.deployments),
                note: `${offCount ? `${fmtNumber(offCount)} bản đã tắt gần đây, ` : ""}${fmtNumber(totals.channels)} kênh`,
              },
            ]}
          />
        ) : statQ.isFetching ? (
          <Loading rows={1} height={96} />
        ) : statQ.error ? (
          <Alert severity="error">Chưa tải được số liệu cài đặt. {errText(statQ.error)}</Alert>
        ) : null}
        <FilterBar onClear={status ? () => setStatus("") : null}>
          <Pick
            label="Trạng thái"
            value={status}
            onChange={setStatus}
            options={[
              { value: "", label: "Tất cả" },
              { value: "on", label: "Đang bật" },
              { value: "off", label: "Đã tắt" },
            ]}
          />
        </FilterBar>
        <Section flush className="ht-flush">
          {listQ.isFetching && !listQ.currentData ? (
            <div className="ht-bar">
              <Loading rows={5} />
            </div>
          ) : listQ.error ? (
            <LoadError
              title="Chưa tải được danh sách bản cập nhật"
              error={listQ.error}
              onRetry={listQ.refetch}
              busy={listQ.isFetching}
            />
          ) : !rows.length ? (
            <Empty
              icon="system_update"
              title={all.length ? "Không có bản nào khớp" : `Chưa có bản cập nhật ${system} nào`}
              text={all.length ? "Đổi trạng thái đang lọc." : "Bản phát hành bằng lệnh sẽ hiện ở đây."}
            />
          ) : (
            <DataGrid
              className="ht-grid"
              rows={rows}
              columns={columns}
              getRowId={(row) => row._id || row.bundleId}
              loading={listQ.isFetching}
              pageSizeOptions={[10, 25, 50, 100]}
              initialState={{ pagination: { paginationModel: { pageSize: 10, page: 0 } } }}
              onRowClick={({ row }) => setPicked(row)}
              autoHeight
            />
          )}
        </Section>
        <div className="kit-split">
          <AnalyticsChart platform={platform} days={days} onDaysChange={setDays} />
          <FailedUpdatesTable platform={platform} />
        </div>
      </div>

      <Dialog open={Boolean(picked)} onClose={() => setPicked(null)} maxWidth="sm" fullWidth>
        <DialogTitle>Chi tiết bản cập nhật</DialogTitle>
        <DialogContent className="ht">
          {picked ? (
            <>
              <p className="ht-lead">{noteOf(picked)}</p>
              <Facts
                rows={[
                  ["Trạng thái", picked.enabled ? "Đang bật" : "Đã tắt"],
                  ["Hệ máy", system],
                  ["Cho phiên bản app", picked.targetAppVersion || "Không rõ"],
                  ["Kênh", channelLabel(picked.channel)],
                  ["Bắt buộc cập nhật", picked.shouldForceUpdate ? "Có" : "Không"],
                  ["Dung lượng", fmtBytes(picked.size, "Không rõ")],
                  ["Phát hành lúc", fmtDateTime(picked.createdAt)],
                  ["Được báo có bản mới", `${fmtNumber(picked.stats?.updateAvailable)} lượt`],
                  ["Đã tải", `${fmtNumber(picked.stats?.downloads)} lượt`],
                  ["Cài thành công", `${fmtNumber(picked.stats?.successfulUpdates)} máy`],
                  ["Cài lỗi", `${fmtNumber(picked.stats?.failedUpdates)} máy`],
                ]}
              />
              <div className="ht-sect">
                <Fold>
                  <Facts
                    rows={[
                      ["Mã bản cập nhật", picked.bundleId],
                      ["Tên kênh", picked.channel || "production"],
                      ["Mã phiên bản mã nguồn", picked.gitCommitHash || "Không có"],
                      ["Mã kiểm tra tệp", picked.fileHash || "Không có"],
                      ["Dấu vân tay bản app", picked.fingerprintHash || "Không có"],
                      ["Nơi lưu tệp", picked.storageUri || "Không có"],
                      ["Nguồn số liệu", statQ.currentData?.source || "hot-updater"],
                    ]}
                  />
                </Fold>
              </div>
            </>
          ) : null}
        </DialogContent>
        <DialogActions>
          {picked?.enabled ? (
            <Button
              variant="outlined"
              color="error"
              disabled={deactivating}
              onClick={() => turnOff(picked)}
            >
              Tắt bản này
            </Button>
          ) : null}
          <Button variant="outlined" color="inherit" onClick={() => setPicked(null)}>
            Đóng
          </Button>
        </DialogActions>
      </Dialog>
      <TestUpdateModal open={testOpen} onClose={() => setTestOpen(false)} platform={platform} />
      <Footer />
    </DashboardLayout>
  );
}
