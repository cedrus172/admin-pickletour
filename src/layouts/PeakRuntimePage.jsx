/* eslint-disable react/prop-types */
import { useMemo, useState } from "react";
import { useSelector } from "react-redux";
import { Navigate } from "react-router-dom";
import Icon from "@mui/material/Icon";
import { Alert, Box, Button, CircularProgress, Skeleton } from "dreamspos/ui";
import { DataGrid } from "dreamspos/ui/DataGrid";
import {
  Empty,
  Facts,
  Fold,
  PageTop,
  Section,
  Stats,
  StatusTag,
  Tag,
  fmtNumber,
  statusOf,
} from "dreamspos/kit";
import DashboardLayout from "examples/LayoutContainers/DashboardLayout";
import DashboardNavbar from "examples/Navbars/DashboardNavbar";
import Footer from "examples/Footer";
import { useVerifyQuery } from "slices/authApiSlice";
import { useGetPeakRuntimeQuery } from "slices/dashboardApiSlice";
import { isAdminUser } from "utils/authz";
import {
  AutoRefresh,
  Bar,
  HOT_PATHS,
  Verdict,
  errorText,
  fmtClock,
  fmtDec,
  fmtMb,
  fmtMs,
  has,
  level,
} from "./giamsat/parts";

// Ngưỡng cảnh báo của máy chủ
const MAX_REQ_PER_SEC = 25;
const SLOW_MS = 700;
const TOO_SLOW_MS = 1000;
const RAM_WARN_MB = 700;
const RAM_MAX_MB = 800;

function extractUser(data) {
  if (!data) return null;
  if (data.user && typeof data.user === "object") return data.user;
  return data;
}

const perSecond = (reqPerMin) => (has(reqPerMin) ? Number(reqPerMin) / 60 : undefined);

const timeColumns = [
  {
    field: "reqPerMin",
    headerName: "Yêu cầu mỗi phút",
    width: 160,
    renderCell: ({ value }) => <span className="kit-num">{fmtDec(value, 2)}</span>,
  },
  {
    field: "reqPerSec",
    headerName: "Mỗi giây",
    width: 100,
    sortable: false,
    renderCell: ({ row }) => <span className="kit-num">{fmtDec(perSecond(row.reqPerMin), 2)}</span>,
  },
  {
    field: "avgMs",
    headerName: "Trung bình",
    width: 120,
    renderCell: ({ value }) => <span className="kit-num">{fmtMs(value)}</span>,
  },
  {
    field: "p95Ms",
    headerName: "Lúc chậm",
    width: 130,
    renderCell: ({ value }) => {
      const tone = level(value, SLOW_MS, TOO_SLOW_MS);
      return tone === "good" ? (
        <span className="kit-num">{fmtMs(value)}</span>
      ) : (
        <Tag tone={tone}>{fmtMs(value)}</Tag>
      );
    },
  },
];

const hotPathColumns = [
  {
    field: "key",
    headerName: "Việc",
    flex: 1,
    minWidth: 240,
    renderCell: ({ value }) => HOT_PATHS[value] || <span className="gs-code">{value}</span>,
  },
  ...timeColumns,
];

const endpointColumns = [
  { field: "method", headerName: "Kiểu", width: 80 },
  {
    field: "path",
    headerName: "Địa chỉ",
    flex: 1,
    minWidth: 260,
    renderCell: ({ value }) => <span className="gs-code">{value}</span>,
  },
  ...timeColumns,
  {
    field: "errors",
    headerName: "Từ chối / Lỗi",
    width: 130,
    sortable: false,
    renderCell: ({ row }) => (
      <span className={`kit-num${Number(row.errors5xx) > 0 ? " gs-bad" : ""}`}>
        {fmtNumber(row.errors4xx)} / {fmtNumber(row.errors5xx)}
      </span>
    ),
  },
];

const plainGrid = { border: "none" };
const rowId = (row) => row.id;
const byTraffic = {
  pagination: { paginationModel: { pageSize: 10, page: 0 } },
  sorting: { sortModel: [{ field: "reqPerMin", sort: "desc" }] },
};

// Đối chiếu số liệu với ngưỡng, trả về những chỗ cần xử lý
function findIssues({ totals, processInfo, hotPathRows, worker, counts }) {
  const issues = [];
  const rps = perSecond(totals.reqPerMin);
  if (rps > MAX_REQ_PER_SEC) {
    issues.push({
      tone: "bad",
      overload: true,
      text: `Lượng truy cập ${fmtDec(rps, 1)} yêu cầu mỗi giây, vượt mức ${MAX_REQ_PER_SEC}.`,
    });
  }
  const ram = level(processInfo.rssMb, RAM_WARN_MB, RAM_MAX_MB);
  if (ram === "warn" || ram === "bad") {
    issues.push({
      tone: ram,
      overload: true,
      text: `Bộ nhớ đang dùng ${fmtMb(processInfo.rssMb)} trên mức cho phép ${RAM_MAX_MB} MB.`,
    });
  }
  const slow = level(totals.p95Ms, SLOW_MS, TOO_SLOW_MS);
  if (slow === "warn" || slow === "bad") {
    issues.push({
      tone: slow,
      overload: true,
      text: `Toàn máy chủ phản hồi chậm, có lúc tới ${fmtMs(totals.p95Ms)}.`,
    });
  }
  hotPathRows.forEach((row) => {
    const tone = level(row.p95Ms, SLOW_MS, TOO_SLOW_MS);
    if (tone === "warn" || tone === "bad") {
      issues.push({
        tone,
        overload: true,
        text: `"${HOT_PATHS[row.key] || row.key}" phản hồi chậm, có lúc tới ${fmtMs(row.p95Ms)}.`,
      });
    }
  });
  if (Number(totals.errors5xx) > 0) {
    issues.push({
      tone: "warn",
      text: `${fmtNumber(
        totals.errors5xx
      )} yêu cầu vừa bị lỗi máy chủ. Mở chi tiết kỹ thuật để xem địa chỉ nào lỗi.`,
    });
  }
  if (!worker.alive) {
    const waiting = Number(counts.waiting) || 0;
    issues.push({
      tone: waiting ? "bad" : "warn",
      text: waiting
        ? `Máy xử lý bản ghi không chạy, ${fmtNumber(waiting)} bản ghi đang phải chờ.`
        : "Máy xử lý bản ghi không chạy. Video ghi trận mới sẽ chưa được ghép và tải lên.",
    });
  }
  return issues;
}

export default function PeakRuntimePage() {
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
  const isAllowed = useMemo(() => isAdminUser(currentUser), [currentUser]);

  const [autoRefresh, setAutoRefresh] = useState(true);
  const { data, error, isLoading, isFetching, refetch } = useGetPeakRuntimeQuery(undefined, {
    skip: !isAllowed,
    pollingInterval: autoRefresh ? 10000 : 0,
    refetchOnFocus: false,
    refetchOnReconnect: true,
  });

  const runtime = data?.runtime || {};
  const totals = runtime?.totals || {};
  const processInfo = runtime?.process || {};
  const hotPaths = runtime?.hotPaths || {};
  const recordingQueue = data?.recordingExport?.queue || {};
  const recordingWorker = data?.recordingExport?.worker || {};

  const endpointRows = useMemo(
    () =>
      (runtime?.endpoints || []).map((row) => ({
        id: row.key,
        ...row,
      })),
    [runtime?.endpoints]
  );

  const hotPathRows = useMemo(
    () =>
      Object.entries(hotPaths).map(([key, value]) => ({
        id: key,
        key,
        ...value,
      })),
    [hotPaths]
  );

  const issues = data
    ? findIssues({
        totals,
        processInfo,
        hotPathRows,
        worker: recordingWorker,
        counts: recordingQueue?.counts || {},
      })
    : [];

  if (!hasLocalSession) {
    return <Navigate to="/authentication/sign-in" replace />;
  }

  if (isVerifying && !extractUser(verifyData) && !isAdminUser(userInfo)) {
    return (
      <DashboardLayout>
        <DashboardNavbar />
        <Box py={8} display="flex" justifyContent="center">
          <CircularProgress />
        </Box>
      </DashboardLayout>
    );
  }

  if (!isAllowed) {
    return <Navigate to="/dashboard" replace />;
  }

  const counts = recordingQueue?.counts || {};
  const overloaded = issues.some((it) => it.overload);
  const broken = issues.some((it) => it.tone === "bad");
  const ramTone = level(processInfo.rssMb, RAM_WARN_MB, RAM_MAX_MB);
  const slowTone = level(totals.p95Ms, SLOW_MS, TOO_SLOW_MS);
  const quiet = (tone) => (tone === "good" ? undefined : tone);

  let verdict;
  if (issues.length) {
    verdict = (
      <Verdict
        tone={broken ? "bad" : "warn"}
        title={broken ? "Máy chủ đang có vấn đề" : "Máy chủ vẫn chạy, có chỗ cần để ý"}
        issues={issues}
        text={
          overloaded
            ? "Nên tạm dừng máy xử lý bản ghi trước, rồi đóng bớt các trang quản trị nặng cho tới khi số liệu hạ xuống."
            : undefined
        }
      />
    );
  } else {
    verdict = (
      <Verdict
        tone="good"
        title="Máy chủ đang chạy tốt"
        text="Lượng truy cập, tốc độ phản hồi và bộ nhớ đều trong mức an toàn."
      />
    );
  }

  const table = (rows, columns, sizes, emptyText) => {
    if (isLoading) {
      return (
        <div className="kit-card-body">
          <Skeleton height={36} />
          <Skeleton height={36} />
          <Skeleton height={36} />
        </div>
      );
    }
    if (!rows.length) {
      return <Empty icon="speed" title="Chưa có số liệu" text={emptyText} />;
    }
    return (
      <DataGrid
        autoHeight
        getRowId={rowId}
        disableRowSelectionOnClick
        sx={plainGrid}
        rows={rows}
        columns={columns}
        pageSizeOptions={sizes}
        initialState={byTraffic}
      />
    );
  };

  return (
    <DashboardLayout>
      <DashboardNavbar />
      <PageTop
        desc="Xem máy chủ có chịu nổi lượng truy cập không, nhất là khi đang có giải phát trực tiếp."
        actions={
          <>
            <AutoRefresh on={autoRefresh} onChange={setAutoRefresh} seconds={10} />
            <Button
              variant="outlined"
              color="inherit"
              startIcon={<Icon>refresh</Icon>}
              onClick={() => refetch()}
              disabled={isFetching}
            >
              Tải lại
            </Button>
          </>
        }
      />
      <div className="kit-stack">
        {error ? (
          <Alert
            severity="error"
            action={
              <Button size="small" onClick={() => refetch()}>
                Tải lại
              </Button>
            }
          >
            Chưa tải được số liệu máy chủ. {errorText(error, "Kiểm tra kết nối rồi thử lại.")}
          </Alert>
        ) : null}

        {isLoading ? <Skeleton variant="rounded" height={84} /> : null}

        {data ? (
          <>
            {verdict}
            <Stats
              items={[
                {
                  label: "Lượng truy cập",
                  value: `${fmtDec(perSecond(totals.reqPerMin), 2)} / giây`,
                  note: `${fmtDec(
                    totals.reqPerMin,
                    1
                  )} yêu cầu mỗi phút, mức tối đa ${MAX_REQ_PER_SEC} / giây`,
                  tone: perSecond(totals.reqPerMin) > MAX_REQ_PER_SEC ? "bad" : undefined,
                },
                {
                  label: "Phản hồi lúc chậm",
                  value: fmtMs(totals.p95Ms),
                  note: `Trung bình ${fmtMs(totals.avgMs)}`,
                  tone: quiet(slowTone),
                },
                {
                  label: "Bộ nhớ đang dùng",
                  value: fmtMb(processInfo.rssMb),
                  note: `Mức cho phép ${RAM_MAX_MB} MB`,
                  tone: quiet(ramTone),
                },
                {
                  label: "Yêu cầu bị lỗi",
                  value: fmtNumber(totals.errors5xx),
                  note: `${fmtNumber(totals.errors4xx)} yêu cầu bị từ chối`,
                  tone: Number(totals.errors5xx) > 0 ? "warn" : undefined,
                },
              ]}
            />

            <Section
              title="Máy xử lý bản ghi"
              desc="Ghép và tải video trận lên kho. Chạy riêng nên có thể tạm dừng khi máy chủ quá tải."
              actions={
                recordingWorker?.alive ? (
                  <StatusTag value={recordingWorker?.status || "active"} />
                ) : (
                  <Tag tone="bad">{statusOf({}, recordingWorker?.status || "offline").label}</Tag>
                )
              }
            >
              <div className="gs-facts">
                <Facts
                  rows={[
                    ["Đang chờ", fmtNumber(counts.waiting, "—")],
                    ["Đang xử lý", fmtNumber(counts.active, "—")],
                    ["Hẹn chạy sau", fmtNumber(counts.delayed, "—")],
                  ]}
                />
              </div>
            </Section>
          </>
        ) : null}

        <Section
          flush
          title="Việc nào đang tốn máy chủ nhất"
          desc="Những việc chạy nhiều khi có giải. Lúc chậm: cứ 100 yêu cầu thì 95 yêu cầu nhanh hơn mức này."
        >
          {table(hotPathRows, hotPathColumns, [5, 10, 25], "Chưa có yêu cầu nào thuộc nhóm này.")}
        </Section>

        <Section className="gs-foldcard">
          <Fold title={`Chi tiết kỹ thuật (${fmtNumber(endpointRows.length)} địa chỉ)`}>
            <div className="gs-gap">
              <Facts
                rows={[
                  ["Số liệu lúc", fmtClock(data?.updatedAt || runtime?.capturedAt)],
                  [
                    "Bộ nhớ heap",
                    `${fmtMb(processInfo.heapUsedMb)} / ${fmtMb(processInfo.heapTotalMb)}`,
                  ],
                  ["Tổng bộ nhớ tiến trình (RSS)", fmtMb(processInfo.rssMb)],
                ]}
              />
              <Bar
                value={(Number(processInfo.rssMb || 0) / RAM_MAX_MB) * 100}
                tone={ramTone === "good" ? undefined : ramTone}
              />
              <p className="kit-sub">
                Ngưỡng nguy hiểm: trên {MAX_REQ_PER_SEC} yêu cầu mỗi giây, phản hồi lúc chậm (P95)
                trên {SLOW_MS} đến {TOO_SLOW_MS} ms, bộ nhớ trên {RAM_WARN_MB} đến {RAM_MAX_MB} MB.
              </p>
              {table(endpointRows, endpointColumns, [10, 25, 50], "Máy chủ chưa nhận yêu cầu nào.")}
            </div>
          </Fold>
        </Section>
      </div>
      <Footer />
    </DashboardLayout>
  );
}
