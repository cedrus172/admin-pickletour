/* eslint-disable react/prop-types */
import { useCallback, useEffect, useMemo, useState } from "react";
import Icon from "@mui/material/Icon";
import { toast } from "react-toastify";
import { Alert, Button, Skeleton, TextField } from "dreamspos/ui";
import { DataGrid } from "dreamspos/ui/DataGrid";
import {
  Empty,
  Facts,
  FilterBar,
  Fold,
  MoreMenu,
  PageTop,
  Pick,
  SearchBox,
  Section,
  Segments,
  Stats,
  SwitchRow,
  Tag,
  confirmDialog,
  fmtBytes,
  fmtNumber,
} from "dreamspos/kit";
import {
  useGetSystemSummaryQuery,
  useGetDiskUsageQuery,
  useGetTopProcessesQuery,
  useGetServicesStatusQuery,
  useGetNetworkSummaryQuery,
  useGetOpenPortsQuery,
  useGetLogTypesQuery,
  useGetLogTailQuery,
  useGetSafeCommandsQuery,
  useExecSafeCommandMutation,
  useKillProcessMutation,
  useServiceActionMutation,
} from "slices/adminSystemApiSlice";
import DashboardLayout from "examples/LayoutContainers/DashboardLayout";
import DashboardNavbar from "examples/Navbars/DashboardNavbar";
import Footer from "examples/Footer";
import { Bar, LiveMark, Verdict, errorText, fmtDec, has, level } from "./giamsat/parts";

const TABS = [
  { value: "overview", label: "Tổng quan" },
  { value: "processes", label: "Dịch vụ và chương trình" },
  { value: "logs", label: "Nhật ký" },
  { value: "network", label: "Mạng" },
  { value: "ports", label: "Cổng đang mở" },
  { value: "terminal", label: "Lệnh kiểm tra" },
];
// Nhịp tự cập nhật của từng mục, khớp với pollingInterval bên dưới
const EVERY = { overview: 10, processes: 10, network: 10, ports: 20 };
const LOG_LABEL = {
  syslog: "Hệ điều hành",
  auth: "Đăng nhập máy chủ",
  nginx_access: "Lượt truy cập web",
  nginx_error: "Lỗi web",
  app: "Ứng dụng PickleTour",
};
const COMMAND_LABEL = {
  df: "Dung lượng ổ đĩa",
  free: "Bộ nhớ còn trống",
  top: "Chương trình đang chạy nặng nhất",
  ps: "Chương trình tốn bộ nhớ nhất",
  pm2: "Các dịch vụ PickleTour (PM2)",
  netstat: "Cổng đang mở",
};
const CPU_WARN = 70;
const FULL_WARN = 80;
const FULL_BAD = 90;

const percent = (v) => (has(v) ? `${fmtDec(v, 1)}%` : "—");
const quiet = (tone) => (tone === "good" ? undefined : tone);
// Máy chủ trả cpuPercent/memRss, bản cũ đọc CPUPercent/MemRSS
const serviceCpu = (svc) => svc.cpuPercent ?? svc.CPUPercent;
const serviceRam = (svc) => svc.memRss ?? svc.MemRSS;

const formatUptime = (seconds) => {
  if (!has(seconds) || !Number(seconds)) return "—";
  const n = Number(seconds);
  const days = Math.floor(n / 86400);
  const hours = Math.floor((n % 86400) / 3600);
  const mins = Math.floor((n % 3600) / 60);
  if (days) return hours ? `${days} ngày ${hours} giờ` : `${days} ngày`;
  if (hours) return mins ? `${hours} giờ ${mins} phút` : `${hours} giờ`;
  return mins ? `${mins} phút` : `${Math.floor(n)} giây`;
};

const bytesCell = ({ value }) => <span className="kit-num">{fmtBytes(value ?? 0)}</span>;
const percentCell = ({ value }) => <span className="kit-num">{fmtDec(value || 0, 1)}%</span>;
const codeCell = ({ value }) => <span className="gs-code">{value || "—"}</span>;

const baseProcessColumns = [
  { field: "name", headerName: "Chương trình", width: 170 },
  {
    field: "cpuPercent",
    headerName: "Bộ xử lý",
    type: "number",
    width: 110,
    renderCell: percentCell,
  },
  {
    field: "memPercent",
    headerName: "Bộ nhớ",
    type: "number",
    width: 100,
    renderCell: percentCell,
  },
  { field: "memRss", headerName: "Dung lượng", type: "number", width: 120, renderCell: bytesCell },
  { field: "user", headerName: "Tài khoản chạy", width: 140 },
  { field: "pid", headerName: "Mã (PID)", width: 100 },
  { field: "command", headerName: "Lệnh", flex: 1, minWidth: 280, renderCell: codeCell },
];

const networkColumns = [
  { field: "name", headerName: "Cổng mạng", width: 140 },
  { field: "ipv4", headerName: "IPv4", width: 160, renderCell: codeCell },
  { field: "bytesRecv", headerName: "Đã nhận", type: "number", width: 120, renderCell: bytesCell },
  { field: "bytesSent", headerName: "Đã gửi", type: "number", width: 120, renderCell: bytesCell },
  {
    field: "packetsRecv",
    headerName: "Gói nhận",
    type: "number",
    width: 130,
    renderCell: ({ value }) => fmtNumber(value),
  },
  {
    field: "packetsSent",
    headerName: "Gói gửi",
    type: "number",
    width: 130,
    renderCell: ({ value }) => fmtNumber(value),
  },
  { field: "ipv6", headerName: "IPv6", flex: 1, minWidth: 220, renderCell: codeCell },
  { field: "hardwareAddr", headerName: "Địa chỉ MAC", width: 170, renderCell: codeCell },
];
const plainGrid = { border: "none" };

// Biểu đồ cột nhỏ của các lần đo gần nhất
function MiniSparkline({ data, warn }) {
  if (!data.length) return <p className="kit-sub">Chưa có lần đo nào.</p>;
  return (
    <div className="sy-spark" aria-hidden="true">
      {data.map((d) => (
        <i
          key={d.ts}
          data-tone={quiet(level(d.value, warn, FULL_BAD))}
          style={{ height: `${Math.max(2, Math.min(100, d.value))}%` }}
        />
      ))}
    </div>
  );
}

function LoadError({ error, what, onRetry }) {
  return (
    <Alert
      severity="error"
      action={
        <Button size="small" onClick={onRetry}>
          Tải lại
        </Button>
      }
    >
      Chưa tải được {what}. {errorText(error, "Dịch vụ theo dõi máy chủ không trả lời.")}
    </Alert>
  );
}

function Loading() {
  return (
    <div aria-busy="true">
      <Skeleton height={36} />
      <Skeleton height={36} />
      <Skeleton height={36} />
    </div>
  );
}

function ServiceTag({ running }) {
  return running ? <Tag tone="good">Đang chạy</Tag> : <Tag tone="bad">Đã dừng</Tag>;
}

// Tô chữ đang tìm trong nhật ký
const renderHighlightedText = (text, query) => {
  if (!query) return text;
  const lower = text.toLowerCase();
  const q = query.toLowerCase();
  const parts = [];
  let start = 0;
  let index = lower.indexOf(q, start);
  if (index === -1) return text;
  let key = 0;
  while (index !== -1) {
    if (index > start) {
      parts.push(text.slice(start, index));
    }
    parts.push(<mark key={`h-${key}`}>{text.slice(index, index + query.length)}</mark>);
    key += 1;
    start = index + query.length;
    index = lower.indexOf(q, start);
  }
  if (start < text.length) {
    parts.push(text.slice(start));
  }
  return parts;
};

export default function AdminSystemPage() {
  const [tab, setTab] = useState("overview");

  // === STATE cho processes tab ===
  const [procSortBy, setProcSortBy] = useState("cpu");
  const [procLimit, setProcLimit] = useState(20);
  const [procSearch, setProcSearch] = useState("");

  // === STATE cho logs tab ===
  const [selectedLogType, setSelectedLogType] = useState("");
  const [logLines, setLogLines] = useState(300);
  const [logAutoRefresh, setLogAutoRefresh] = useState(false);
  const [logSearch, setLogSearch] = useState("");
  const [logShowOnlyMatches, setLogShowOnlyMatches] = useState(false);

  // === STATE cho terminal tab ===
  const [selectedCmdKey, setSelectedCmdKey] = useState("");
  const [terminalOutput, setTerminalOutput] = useState("");
  const [terminalError, setTerminalError] = useState("");
  const [terminalAutoRun, setTerminalAutoRun] = useState(false);
  const [terminalIntervalSec, setTerminalIntervalSec] = useState(30);

  // === STATE cho network & ports ===
  const [networkOnlyWithIP, setNetworkOnlyWithIP] = useState(true);
  const [portsFilter, setPortsFilter] = useState("");

  // History CPU/RAM
  const [cpuHistory, setCpuHistory] = useState([]);
  const [memHistory, setMemHistory] = useState([]);

  // ======== QUERIES ========

  // Overview: summary + disk + services
  const {
    data: summary,
    error: summaryError,
    isLoading: summaryLoading,
    refetch: refetchSummary,
  } = useGetSystemSummaryQuery(undefined, {
    pollingInterval: tab === "overview" ? 10000 : 0,
  });

  const {
    data: disk,
    error: diskError,
    isLoading: diskLoading,
    refetch: refetchDisk,
  } = useGetDiskUsageQuery(undefined, {
    pollingInterval: tab === "overview" ? 20000 : 0,
  });

  const {
    data: services,
    error: servicesError,
    isLoading: servicesLoading,
    refetch: refetchServices,
  } = useGetServicesStatusQuery(undefined, {
    pollingInterval: tab === "overview" || tab === "processes" ? 20000 : 0,
  });

  // Processes tab
  const {
    data: processes,
    error: processesError,
    isLoading: processesLoading,
    refetch: refetchProcesses,
  } = useGetTopProcessesQuery(
    { sortBy: procSortBy, limit: procLimit },
    {
      pollingInterval: tab === "processes" ? 10000 : 0,
    }
  );

  // Network tab
  const {
    data: network,
    error: networkError,
    isLoading: networkLoading,
    refetch: refetchNetwork,
  } = useGetNetworkSummaryQuery(undefined, {
    pollingInterval: tab === "network" ? 10000 : 0,
  });

  // Ports tab
  const {
    data: ports,
    error: portsError,
    isLoading: portsLoading,
    refetch: refetchPorts,
  } = useGetOpenPortsQuery(undefined, {
    pollingInterval: tab === "ports" ? 20000 : 0,
  });

  // Logs tab
  const {
    data: logTypes,
    error: logTypesError,
    isLoading: logTypesLoading,
    refetch: refetchLogTypes,
  } = useGetLogTypesQuery();

  const {
    data: logTail,
    error: logTailError,
    isLoading: logTailLoading,
    refetch: refetchLogTail,
  } = useGetLogTailQuery(
    { type: selectedLogType, lines: logLines },
    {
      skip: !selectedLogType,
      pollingInterval: tab === "logs" && logAutoRefresh && selectedLogType ? 5000 : 0,
    }
  );

  // Terminal tab
  const {
    data: safeCommands,
    error: commandsError,
    isLoading: commandsLoading,
    refetch: refetchCommands,
  } = useGetSafeCommandsQuery();

  const [execSafeCommand, { isLoading: execLoading }] = useExecSafeCommandMutation();

  // New mutations
  const [killProcess, { isLoading: killLoading }] = useKillProcessMutation();
  const [serviceAction, { isLoading: serviceActionLoading }] = useServiceActionMutation();

  // Chọn default log type & cmd khi có data
  useEffect(() => {
    if (!selectedLogType && logTypes && logTypes.length > 0) {
      setSelectedLogType(logTypes[0].key);
    }
  }, [logTypes, selectedLogType]);

  useEffect(() => {
    if (!selectedCmdKey && safeCommands && safeCommands.length > 0) {
      setSelectedCmdKey(safeCommands[0].key);
    }
  }, [safeCommands, selectedCmdKey]);

  // Cập nhật CPU/RAM history theo summary
  useEffect(() => {
    if (!summary) return;
    const cpuUsage = summary?.cpu?.usagePercent;
    const memUsage = summary?.memory?.usedPercent;
    const ts = Date.now();

    if (typeof cpuUsage === "number") {
      setCpuHistory((prev) => {
        const next = [...prev, { ts, value: cpuUsage }];
        return next.slice(-60); // giữ ~60 sample gần nhất
      });
    }
    if (typeof memUsage === "number") {
      setMemHistory((prev) => {
        const next = [...prev, { ts, value: memUsage }];
        return next.slice(-60);
      });
    }
  }, [summary]);

  const runSafeCommand = useCallback(async () => {
    if (!selectedCmdKey) return;
    try {
      setTerminalError("");
      setTerminalOutput("");
      const result = await execSafeCommand({
        cmdKey: selectedCmdKey,
      }).unwrap();
      let out = result.output || "";
      if (!out.trim()) {
        out = "(Lệnh chạy xong, không in ra gì)";
      }
      const errText = result.error ? `\n[Lỗi]\n${result.error}` : "";
      setTerminalOutput(out + errText);
    } catch (err) {
      const msg = err?.data?.error || err?.error || "Chưa chạy được lệnh, thử lại sau";
      setTerminalError(msg);
      toast.error(msg);
    }
  }, [selectedCmdKey, execSafeCommand]);

  // Auto-run terminal command
  useEffect(() => {
    if (!terminalAutoRun || !selectedCmdKey) return;
    // chạy ngay lần đầu
    runSafeCommand();
    const id = setInterval(runSafeCommand, terminalIntervalSec * 1000);
    return () => clearInterval(id);
  }, [terminalAutoRun, terminalIntervalSec, selectedCmdKey, runSafeCommand]);

  const handleKillProcess = useCallback(
    async (row) => {
      if (!row?.pid) return;
      const ok = await confirmDialog({
        title: `Buộc dừng ${row.name || "chương trình này"}?`,
        text: "Chương trình sẽ bị tắt ngay, việc đang làm dở có thể mất. Nếu đây là dịch vụ của PickleTour, người dùng có thể bị gián đoạn cho tới khi nó chạy lại.",
        items: [`Mã chương trình (PID): ${row.pid}`],
        confirm: "Buộc dừng",
        danger: true,
      });
      if (!ok) return;
      try {
        await killProcess({ pid: row.pid }).unwrap();
        toast.success(`Đã gửi lệnh dừng ${row.name || `chương trình ${row.pid}`}`);
        refetchProcesses();
      } catch (err) {
        toast.error(errorText(err, "Chưa dừng được chương trình"));
      }
    },
    [killProcess, refetchProcesses]
  );

  const handleServiceRestart = async (row) => {
    if (!row?.name) return;
    const ok = await confirmDialog({
      title: `Khởi động lại ${row.name}?`,
      text: "Dịch vụ sẽ ngừng trong giây lát rồi chạy lại. Người đang dùng tính năng này có thể bị ngắt.",
      confirm: "Khởi động lại",
      danger: true,
    });
    if (!ok) return;
    try {
      await serviceAction({ name: row.name, action: "restart" }).unwrap();
      toast.success(`Đã gửi lệnh khởi động lại ${row.name}`);
      refetchServices();
    } catch (err) {
      toast.error(errorText(err, "Chưa khởi động lại được dịch vụ"));
    }
  };

  const handleCopyOutput = () => {
    if (!terminalOutput || !navigator?.clipboard?.writeText) return;
    navigator.clipboard
      .writeText(terminalOutput)
      .then(() => toast.success("Đã chép kết quả"))
      .catch(() => toast.error("Trình duyệt không cho chép, hãy bôi đen rồi chép tay"));
  };

  const processColumns = useMemo(
    () => [
      ...baseProcessColumns,
      {
        field: "actions",
        headerName: "",
        width: 60,
        sortable: false,
        renderCell: ({ row }) => (
          <MoreMenu
            label={`Thao tác với ${row.name || row.pid}`}
            items={[
              {
                label: "Buộc dừng",
                hint: "Tắt ngay chương trình này",
                icon: "cancel",
                danger: true,
                disabled: killLoading,
                onClick: () => handleKillProcess(row),
              },
            ]}
          />
        ),
      },
    ],
    [handleKillProcess, killLoading]
  );

  const reload = {
    overview: () => {
      refetchSummary();
      refetchDisk();
      refetchServices();
    },
    processes: () => {
      refetchProcesses();
      refetchServices();
    },
    network: refetchNetwork,
    ports: refetchPorts,
    logs: () => {
      refetchLogTypes();
      if (selectedLogType) refetchLogTail();
    },
    terminal: refetchCommands,
  };

  const mem = summary?.memory;
  const disks = disk || [];
  const fullest = disks.reduce(
    (top, d) => (Number(d.usedPercent || 0) > Number(top?.usedPercent || -1) ? d : top),
    null
  );
  const serviceList = services || [];
  const stopped = serviceList.filter((svc) => !svc.running);

  const renderVerdict = () => {
    if (!summary && !disk && !services) {
      if (summaryLoading || diskLoading || servicesLoading) {
        return <Skeleton variant="rounded" height={84} />;
      }
      return (
        <Verdict
          tone="bad"
          title="Không đọc được tình trạng máy chủ"
          text={`Dịch vụ theo dõi máy chủ không trả lời nên trang này chưa có số liệu. Web và ứng dụng PickleTour có thể vẫn chạy bình thường. ${errorText(
            summaryError || diskError || servicesError,
            ""
          )}`}
          end={
            <Button variant="outlined" color="inherit" onClick={reload.overview}>
              Thử lại
            </Button>
          }
        />
      );
    }
    const issues = [];
    if (stopped.length) {
      issues.push({
        tone: "bad",
        text: `${fmtNumber(stopped.length)} dịch vụ đã dừng: ${stopped
          .map((svc) => svc.name)
          .join(", ")}.`,
        action: tab === "processes" ? undefined : "Mở để khởi động lại",
        onClick: tab === "processes" ? undefined : () => setTab("processes"),
      });
    }
    disks.forEach((d) => {
      const tone = level(d.usedPercent, FULL_WARN, FULL_BAD);
      if (tone === "warn" || tone === "bad") {
        issues.push({
          tone,
          text: `Ổ đĩa ${d.mountpoint} đã dùng ${percent(d.usedPercent)}, còn trống ${fmtBytes(
            Number(d.total || 0) - Number(d.used || 0)
          )}.`,
        });
      }
    });
    const ram = level(mem?.usedPercent, FULL_WARN, FULL_BAD);
    if (ram === "warn" || ram === "bad") {
      issues.push({ tone: ram, text: `Bộ nhớ đã dùng ${percent(mem.usedPercent)}.` });
    }
    const cpu = level(summary?.cpu?.usagePercent, CPU_WARN, FULL_BAD);
    if (cpu === "warn" || cpu === "bad") {
      issues.push({ tone: cpu, text: `Bộ xử lý đang chạy ${percent(summary.cpu.usagePercent)}.` });
    }
    const failed = [
      summaryError && "bộ xử lý và bộ nhớ",
      diskError && "ổ đĩa",
      servicesError && "dịch vụ",
    ].filter(Boolean);
    if (failed.length) {
      issues.push({ tone: "warn", text: `Chưa đọc được số liệu ${failed.join(", ")}.` });
    }
    if (!issues.length) {
      return (
        <Verdict
          tone="good"
          title="Máy chủ đang chạy tốt"
          text="Các dịch vụ theo dõi đều chạy, bộ nhớ và ổ đĩa còn đủ."
        />
      );
    }
    const bad = issues.some((it) => it.tone === "bad");
    return (
      <Verdict
        tone={bad ? "bad" : "warn"}
        title={bad ? "Máy chủ đang có vấn đề" : "Máy chủ vẫn chạy, có chỗ cần để ý"}
        issues={issues}
      />
    );
  };

  const renderServices = (withActions) => {
    if (servicesError) {
      return (
        <div className="kit-card-body">
          <LoadError error={servicesError} what="danh sách dịch vụ" onRetry={refetchServices} />
        </div>
      );
    }
    if (servicesLoading && !services) {
      return (
        <div className="kit-card-body">
          <Loading />
        </div>
      );
    }
    if (!serviceList.length) {
      return (
        <Empty
          icon="dns"
          title="Chưa theo dõi dịch vụ nào"
          text="Danh sách dịch vụ cần theo dõi được đặt trên máy chủ."
        />
      );
    }
    return (
      <table className="kit-table">
        <thead>
          <tr>
            <th>Dịch vụ</th>
            <th>Tình trạng</th>
            <th className="kit-end sy-extra">Bộ xử lý</th>
            <th className="kit-end">Bộ nhớ</th>
            {withActions ? <th aria-label="Thao tác" /> : null}
          </tr>
        </thead>
        <tbody>
          {serviceList.map((svc) => (
            <tr key={svc.name}>
              <td>
                <strong>{svc.name}</strong>
              </td>
              <td>
                <ServiceTag running={svc.running} />
              </td>
              <td className="kit-end kit-num sy-extra">{percent(serviceCpu(svc) || 0)}</td>
              <td className="kit-end kit-num">{fmtBytes(serviceRam(svc))}</td>
              {withActions ? (
                <td className="kit-end">
                  <Button
                    size="small"
                    variant="outlined"
                    color="inherit"
                    disabled={serviceActionLoading}
                    onClick={() => handleServiceRestart(svc)}
                  >
                    Khởi động lại
                  </Button>
                </td>
              ) : null}
            </tr>
          ))}
        </tbody>
      </table>
    );
  };

  const renderDisks = () => {
    if (diskError) {
      return (
        <div className="kit-card-body">
          <LoadError error={diskError} what="dung lượng ổ đĩa" onRetry={refetchDisk} />
        </div>
      );
    }
    if (diskLoading && !disk) {
      return (
        <div className="kit-card-body">
          <Loading />
        </div>
      );
    }
    if (!disks.length) return <Empty icon="storage" title="Máy chủ không báo ổ đĩa nào" />;
    return (
      <table className="kit-table">
        <thead>
          <tr>
            <th>Ổ đĩa</th>
            <th>Đã dùng</th>
            <th className="kit-end">Còn trống</th>
          </tr>
        </thead>
        <tbody>
          {disks.map((d) => (
            <tr key={`${d.device}-${d.mountpoint}`}>
              <td>
                <strong>{d.mountpoint}</strong>
                <div className="kit-sub gs-code">
                  {[d.device, d.fstype].filter(Boolean).join(", ")}
                </div>
              </td>
              <td className="sy-disk">
                <div className="kit-num">
                  {percent(d.usedPercent)}{" "}
                  <span className="kit-sub">
                    {fmtBytes(d.used)} / {fmtBytes(d.total)}
                  </span>
                </div>
                <Bar
                  value={d.usedPercent}
                  tone={quiet(level(d.usedPercent, FULL_WARN, FULL_BAD))}
                />
              </td>
              <td className="kit-end kit-num">
                {fmtBytes(Number(d.total || 0) - Number(d.used || 0))}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    );
  };

  const renderOverviewTab = () => (
    <>
      {summary || disk ? (
        <Stats
          items={[
            {
              label: "Bộ xử lý",
              value: percent(summary?.cpu?.usagePercent),
              note: has(summary?.cpu?.physicalCores || summary?.cpu?.cores)
                ? `${fmtNumber(summary.cpu.physicalCores || summary.cpu.cores)} nhân`
                : undefined,
              tone: quiet(level(summary?.cpu?.usagePercent, CPU_WARN, FULL_BAD)),
            },
            {
              label: "Bộ nhớ",
              value: percent(mem?.usedPercent),
              note: mem ? `${fmtBytes(mem.used)} / ${fmtBytes(mem.total)}` : undefined,
              tone: quiet(level(mem?.usedPercent, FULL_WARN, FULL_BAD)),
            },
            {
              label: "Ổ đĩa đầy nhất",
              value: percent(fullest?.usedPercent),
              note: fullest ? `Ổ ${fullest.mountpoint}` : undefined,
              tone: quiet(level(fullest?.usedPercent, FULL_WARN, FULL_BAD)),
            },
            {
              label: "Đã chạy liên tục",
              value: formatUptime(summary?.uptimeSeconds),
              note: "Từ lần khởi động gần nhất",
            },
          ]}
        />
      ) : null}
      <div className="kit-cols">
        <Section flush title="Dịch vụ">
          {renderServices(false)}
        </Section>
        <Section flush title="Ổ đĩa">
          {renderDisks()}
        </Section>
      </div>
      {summary ? (
        <Section title="Từ lúc mở trang" desc="Mỗi cột là một lần đo, cách nhau 10 giây.">
          <div className="kit-cols">
            <div>
              <h6 className="gs-h">Bộ xử lý</h6>
              <MiniSparkline data={cpuHistory} warn={CPU_WARN} />
            </div>
            <div>
              <h6 className="gs-h">Bộ nhớ</h6>
              <MiniSparkline data={memHistory} warn={FULL_WARN} />
            </div>
          </div>
          <Fold title="Thông tin máy">
            <Facts
              rows={[
                ["Tên máy", summary.hostname || "—"],
                [
                  "Hệ điều hành",
                  [summary.platform, summary.platformVersion].filter(Boolean).join(" ") || "—",
                ],
                ["Nhân hệ điều hành", summary.kernelVersion || "—"],
                ["Loại bộ xử lý", summary.cpu?.brand || "—"],
                [
                  "Tải trung bình 1, 5, 15 phút",
                  summary.loadAvg
                    ? [summary.loadAvg.load1, summary.loadAvg.load5, summary.loadAvg.load15]
                        .map((v) => fmtDec(v, 2))
                        .join(" / ")
                    : "—",
                ],
              ]}
            />
          </Fold>
        </Section>
      ) : null}
    </>
  );

  const renderProcessesTab = () => {
    const processRows = (processes || []).map((p) => ({ id: p.pid, ...p }));
    const q = procSearch.trim().toLowerCase();
    const rows = q
      ? processRows.filter((row) =>
          [row.pid, row.name, row.user, row.command].some((v) =>
            String(v || "")
              .toLowerCase()
              .includes(q)
          )
        )
      : processRows;

    const byUser = {};
    processRows.forEach((p) => {
      const user = p.user || "Chưa rõ";
      if (!byUser[user]) byUser[user] = { user, cpu: 0, mem: 0, count: 0 };
      byUser[user].cpu += Number(p.cpuPercent || 0);
      byUser[user].mem += Number(p.memRss || 0);
      byUser[user].count += 1;
    });
    const topUsers = Object.values(byUser)
      .sort((a, b) => b.cpu - a.cpu)
      .slice(0, 5);
    const maxCpu = topUsers.reduce((m, u) => Math.max(m, u.cpu), 0) || 1;

    let table;
    if (processesError) {
      table = (
        <div className="kit-card-body">
          <LoadError
            error={processesError}
            what="danh sách chương trình"
            onRetry={refetchProcesses}
          />
        </div>
      );
    } else if (processesLoading && !processes) {
      table = (
        <div className="kit-card-body">
          <Loading />
        </div>
      );
    } else if (!rows.length) {
      table = (
        <Empty
          icon={q ? "search_off" : "memory"}
          title={q ? "Không có chương trình nào khớp" : "Máy chủ không báo chương trình nào"}
          text={q ? "Thử gõ ngắn hơn hoặc tăng số dòng lấy về." : undefined}
        />
      );
    } else {
      table = (
        <div className="gs-stick">
          {" "}
          <DataGrid
            autoHeight
            density="compact"
            rows={rows}
            columns={processColumns}
            pageSizeOptions={[10, 25, 50]}
            initialState={{ pagination: { paginationModel: { pageSize: 10, page: 0 } } }}
            disableRowSelectionOnClick
            sx={plainGrid}
          />
        </div>
      );
    }

    return (
      <>
        <Section
          flush
          title="Dịch vụ của PickleTour"
          desc="Dịch vụ đã dừng thì tính năng tương ứng ngừng hoạt động. Khởi động lại khi dịch vụ dừng hoặc treo."
        >
          {renderServices(true)}
        </Section>
        <Section flush title="Chương trình đang chạy">
          <div className="sy-pad">
            <FilterBar
              onClear={
                q || procSortBy !== "cpu"
                  ? () => {
                      setProcSearch("");
                      setProcSortBy("cpu");
                    }
                  : undefined
              }
            >
              <SearchBox
                value={procSearch}
                onChange={setProcSearch}
                placeholder="Tìm tên, mã, tài khoản, lệnh"
              />
              <Segments
                label="Xếp theo"
                value={procSortBy}
                onChange={setProcSortBy}
                options={[
                  { value: "cpu", label: "Tốn bộ xử lý" },
                  { value: "mem", label: "Tốn bộ nhớ" },
                ]}
              />
              <Pick
                label="Lấy"
                value={procLimit}
                onChange={setProcLimit}
                options={[20, 5, 10, 50, 100].map((n) => ({ value: n, label: `${n} dòng` }))}
              />
            </FilterBar>
          </div>
          {table}
        </Section>
        {topUsers.length ? (
          <Section
            title="Theo tài khoản chạy"
            desc="Cộng từ các chương trình ở bảng trên, tối đa 5 tài khoản."
          >
            <div className="gs-gap">
              {topUsers.map((u) => (
                <div key={u.user}>
                  <div className="sy-user">
                    <strong>{u.user}</strong>
                    <span className="kit-sub kit-num">
                      Bộ xử lý {fmtDec(u.cpu, 1)}%, bộ nhớ {fmtBytes(u.mem)}, {fmtNumber(u.count)}{" "}
                      chương trình
                    </span>
                  </div>
                  <Bar value={(u.cpu / maxCpu) * 100} />
                </div>
              ))}
            </div>
          </Section>
        ) : null}
      </>
    );
  };

  const renderNetworkTab = () => {
    const all = (network || []).map((iface, idx) => ({ id: iface.name || idx, ...iface }));
    const rows = networkOnlyWithIP
      ? all.filter((i) => String(i.ipv4 || "").trim() || String(i.ipv6 || "").trim())
      : all;
    let table;
    if (networkError) {
      table = (
        <div className="kit-card-body">
          <LoadError error={networkError} what="thông tin mạng" onRetry={refetchNetwork} />
        </div>
      );
    } else if (networkLoading && !network) {
      table = (
        <div className="kit-card-body">
          <Loading />
        </div>
      );
    } else if (!rows.length) {
      table = <Empty icon="lan" title="Không có cổng mạng nào để hiện" />;
    } else {
      table = (
        <DataGrid
          autoHeight
          density="compact"
          rows={rows}
          columns={networkColumns}
          pageSizeOptions={[5, 10, 25]}
          initialState={{ pagination: { paginationModel: { pageSize: 5, page: 0 } } }}
          disableRowSelectionOnClick
          sx={plainGrid}
        />
      );
    }
    return (
      <Section
        flush
        title="Cổng mạng của máy chủ"
        desc="Lượng dữ liệu tính từ lần máy khởi động gần nhất."
        actions={
          <Segments
            label="Lọc cổng mạng"
            value={networkOnlyWithIP}
            onChange={setNetworkOnlyWithIP}
            options={[
              { value: true, label: "Đang có địa chỉ" },
              { value: false, label: "Tất cả" },
            ]}
          />
        }
      >
        {table}
      </Section>
    );
  };

  const renderPortsTab = () => {
    const q = portsFilter.trim().toLowerCase();
    const output = ports?.output || "";
    const shown = q
      ? output
          .split("\n")
          .filter((line) => line.toLowerCase().includes(q))
          .join("\n")
      : output;
    let body;
    if (portsError) {
      body = <LoadError error={portsError} what="danh sách cổng" onRetry={refetchPorts} />;
    } else if (portsLoading && !ports) {
      body = <Loading />;
    } else {
      body = (
        <pre className="gs-pre" data-nowrap="">
          {shown || (q ? "Không có dòng nào khớp." : "Máy chủ không báo cổng nào.")}
        </pre>
      );
    }
    return (
      <Section
        title="Cổng đang mở"
        desc={`Dành cho kỹ thuật: chương trình nào đang nhận kết nối ở cổng nào${
          ports?.tool ? ` (đọc bằng lệnh ${ports.tool})` : ""
        }.`}
      >
        <div className="gs-gap">
          <SearchBox
            value={portsFilter}
            onChange={setPortsFilter}
            placeholder="Tìm số cổng, địa chỉ, chương trình"
          />
          {body}
        </div>
      </Section>
    );
  };

  const renderLogsTab = () => {
    const q = logSearch.trim().toLowerCase();
    const lines = (logTail?.text || "").split("\n");
    const shown =
      q && logShowOnlyMatches ? lines.filter((l) => l.toLowerCase().includes(q)) : lines;
    let body;
    if (logTypesError || logTailError) {
      body = (
        <LoadError error={logTypesError || logTailError} what="nhật ký" onRetry={reload.logs} />
      );
    } else if (logTypesLoading || logTailLoading) {
      body = <Loading />;
    } else if (!selectedLogType || !logTail) {
      body = (
        <Empty
          icon="description"
          title={selectedLogType ? "Không đọc được nhật ký này" : "Máy chủ chưa có nhật ký nào"}
          text={selectedLogType ? "Thử chọn nhật ký khác hoặc bấm Tải lại." : undefined}
        />
      );
    } else {
      body = (
        <>
          <pre className="gs-pre" data-nowrap="">
            {q && logShowOnlyMatches && !shown.length
              ? "Không có dòng nào khớp."
              : shown.map((line, idx) => (
                  // eslint-disable-next-line react/no-array-index-key
                  <span key={idx}>
                    {renderHighlightedText(line, logSearch.trim())}
                    {"\n"}
                  </span>
                ))}
          </pre>
          <p className="kit-sub">
            {fmtNumber(logTail.lines)} dòng cuối của tệp{" "}
            <span className="gs-code">{logTail.path}</span>
          </p>
        </>
      );
    }
    return (
      <Section>
        <div className="gs-gap">
          <FilterBar
            onClear={
              logSearch
                ? () => {
                    setLogSearch("");
                    setLogShowOnlyMatches(false);
                  }
                : undefined
            }
          >
            {logTypes?.length ? (
              <Pick
                label="Nhật ký"
                value={selectedLogType}
                onChange={setSelectedLogType}
                options={logTypes.map((lt) => ({
                  value: lt.key,
                  label: LOG_LABEL[lt.key] || lt.label,
                }))}
              />
            ) : null}
            <Pick
              label="Số dòng"
              value={logLines}
              onChange={setLogLines}
              options={[300, 100, 200, 500, 1000, 1500, 2000].map((n) => ({
                value: n,
                label: fmtNumber(n),
              }))}
            />
            <SearchBox value={logSearch} onChange={setLogSearch} placeholder="Tìm trong nhật ký" />
            <Segments
              label="Dòng hiển thị"
              value={logShowOnlyMatches}
              onChange={setLogShowOnlyMatches}
              options={[
                { value: false, label: "Mọi dòng" },
                { value: true, label: "Chỉ dòng khớp" },
              ]}
            />
          </FilterBar>
          <SwitchRow
            label="Theo dõi liên tục"
            hint="Tự đọc lại nhật ký mỗi 5 giây."
            checked={logAutoRefresh}
            onChange={setLogAutoRefresh}
          />
          {body}
        </div>
      </Section>
    );
  };

  const renderTerminalTab = () => (
    <Section
      title="Lệnh kiểm tra"
      desc="Chỉ gồm các lệnh đọc thông tin đã được duyệt sẵn, không thay đổi gì trên máy chủ."
    >
      <div className="gs-gap">
        {commandsError ? (
          <LoadError error={commandsError} what="danh sách lệnh" onRetry={refetchCommands} />
        ) : null}
        {commandsLoading ? <Loading /> : null}
        {safeCommands?.length ? (
          <div className="kit-row">
            <Pick
              label="Xem"
              value={selectedCmdKey}
              onChange={setSelectedCmdKey}
              options={safeCommands.map((c) => ({
                value: c.key,
                label: COMMAND_LABEL[c.key] || c.label,
              }))}
            />
            <Button
              variant="contained"
              onClick={runSafeCommand}
              disabled={!selectedCmdKey || execLoading}
            >
              {execLoading ? "Đang chạy…" : "Chạy lệnh"}
            </Button>
            <Button
              variant="outlined"
              color="inherit"
              onClick={handleCopyOutput}
              disabled={!terminalOutput}
            >
              Chép kết quả
            </Button>
            <Button
              color="inherit"
              disabled={!terminalOutput && !terminalError}
              onClick={() => {
                setTerminalOutput("");
                setTerminalError("");
              }}
            >
              Xoá kết quả
            </Button>
          </div>
        ) : null}
        <SwitchRow
          label="Tự chạy lặp lại"
          hint={`Chạy lại lệnh đang chọn mỗi ${terminalIntervalSec} giây.`}
          checked={terminalAutoRun}
          onChange={setTerminalAutoRun}
        />
        {terminalAutoRun ? (
          <TextField
            size="small"
            label="Cách nhau (giây)"
            type="number"
            value={terminalIntervalSec}
            onChange={(e) =>
              setTerminalIntervalSec(Math.max(5, Math.min(3600, Number(e.target.value) || 30)))
            }
            helperText="Từ 5 đến 3600 giây."
          />
        ) : null}
        {terminalError ? <Alert severity="error">{terminalError}</Alert> : null}
        <pre className="gs-pre sy-out" data-nowrap="">
          {execLoading && !terminalOutput
            ? "Đang chạy…"
            : terminalOutput || "Chưa có kết quả. Chọn thông tin cần xem rồi bấm Chạy lệnh."}
        </pre>
      </div>
    </Section>
  );

  return (
    <DashboardLayout>
      <DashboardNavbar />
      <PageTop
        desc="Bộ xử lý, bộ nhớ, ổ đĩa và các dịch vụ của máy chủ PickleTour."
        actions={
          <Button
            variant="outlined"
            color="inherit"
            startIcon={<Icon>refresh</Icon>}
            onClick={() => reload[tab]()}
          >
            Tải lại
          </Button>
        }
      />
      <div className="kit-stack">
        <FilterBar
          end={EVERY[tab] ? <LiveMark on>Tự cập nhật mỗi {EVERY[tab]} giây</LiveMark> : undefined}
        >
          <Segments label="Mục đang xem" value={tab} onChange={setTab} options={TABS} />
        </FilterBar>
        {tab === "overview" ? renderVerdict() : null}
        {tab === "overview" ? renderOverviewTab() : null}
        {tab === "processes" ? renderProcessesTab() : null}
        {tab === "network" ? renderNetworkTab() : null}
        {tab === "ports" ? renderPortsTab() : null}
        {tab === "logs" ? renderLogsTab() : null}
        {tab === "terminal" ? renderTerminalTab() : null}
      </div>
      <Footer />
    </DashboardLayout>
  );
}
