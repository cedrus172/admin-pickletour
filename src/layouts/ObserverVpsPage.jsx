/* eslint-disable react/prop-types */
import { useEffect, useMemo, useState } from "react";
import Icon from "@mui/material/Icon";
import { Link } from "react-router-dom";
import { Alert, Button, Skeleton, TextField } from "dreamspos/ui";
import {
  Empty,
  Facts,
  FilterBar,
  Fold,
  PageTop,
  Section,
  Segments,
  Stats,
  StatusTag,
  Tag,
  fmtBytes,
  fmtDuration,
  fmtNumber,
  fmtRelative,
  statusOf,
} from "dreamspos/kit";
import DashboardLayout from "examples/LayoutContainers/DashboardLayout";
import DashboardNavbar from "examples/Navbars/DashboardNavbar";
import Footer from "examples/Footer";
import { useGetObserverOverviewQuery } from "slices/observerAdminApiSlice";
import {
  AutoRefresh,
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

const T = (label, tone = "default") => ({ label, tone });
const STREAM = {
  live: T("Đang phát", "good"),
  connecting: T("Đang kết nối", "warn"),
  reconnecting: T("Đang kết nối lại", "warn"),
  preview: T("Đang xem thử"),
  previewing: T("Đang xem thử"),
  ended: T("Đã kết thúc"),
  stopped: T("Đã dừng"),
  idle: T("Chưa phát"),
};
const SEVERITY = {
  critical: T("Nghiêm trọng", "bad"),
  error: T("Lỗi", "bad"),
  warn: T("Cảnh báo", "warn"),
  warning: T("Cảnh báo", "warn"),
  degraded: T("Chất lượng giảm", "warn"),
  info: T("Thông tin", "info"),
  recovering: T("Đang tự khôi phục", "info"),
};
const EVENT_GROUP = { generic: T("Chung"), device: T("Thiết bị"), runtime: T("Máy chủ") };
const CRASH_REASON = {
  heartbeat_timeout_while_live: "Máy mất tín hiệu khi đang phát, có thể ứng dụng đã văng",
  heartbeat_timeout_after_overlay_issue: "Máy mất tín hiệu ngay sau khi bảng điểm trên hình bị lỗi",
};
const WINDOWS = [
  { value: "15", label: "15 phút" },
  { value: "60", label: "1 giờ" },
  { value: "180", label: "3 giờ" },
  { value: "720", label: "12 giờ" },
];
const RAM_WARN_MB = 700;
const RAM_MAX_MB = 800;

function pickText(...values) {
  for (const value of values) {
    const normalized = String(value || "").trim();
    if (normalized) return normalized;
  }
  return "";
}

function isRawModelName(value) {
  const normalized = String(value || "").trim();
  return /^(SM|SC|SHV|GT|SCH|SGH|LM|XT|CPH|VOG|LYA|MHA)[-_ ]?[A-Z0-9]/i.test(normalized);
}

function formatDeviceTitle(item) {
  const deviceName = pickText(item?.deviceName, item?.device?.name);
  const model = pickText(item?.deviceModel, item?.device?.model);
  const manufacturer = pickText(item?.deviceManufacturer, item?.device?.manufacturer);
  const brand = pickText(item?.deviceBrand, item?.device?.brand, manufacturer);

  if (deviceName && !isRawModelName(deviceName)) {
    return deviceName;
  }

  const normalizedBrand = brand && !model.toLowerCase().includes(brand.toLowerCase()) ? brand : "";
  return pickText(
    [normalizedBrand, model].filter(Boolean).join(" "),
    deviceName,
    item?.deviceId,
    "Thiết bị không tên"
  );
}

function formatPlatform(item) {
  const raw = pickText(item?.platform);
  const known = { ios: "iOS", android: "Android" };
  return known[raw.toLowerCase()] || raw;
}

function formatHardware(item) {
  const model = pickText(item?.deviceModel, item?.device?.model);
  const manufacturer = pickText(item?.deviceManufacturer, item?.device?.manufacturer);
  return [manufacturer, model].filter(Boolean).join(" ");
}

function extractEventText(item) {
  const payload = item?.payload && typeof item.payload === "object" ? item.payload : {};
  return (
    pickText(
      payload.reasonText,
      payload.message,
      payload.summary,
      payload.error,
      payload.note,
      item?.type
    ) || "-"
  );
}

function EventList({ items, emptyText }) {
  if (!items.length) return <p className="kit-sub">{emptyText}</p>;
  return (
    <ul className="gs-events">
      {items.map((item) => {
        const payload = item?.payload && typeof item.payload === "object" ? item.payload : {};
        const code = pickText(payload.reasonCode, item?.type);
        const text = extractEventText(item);
        const meta = [
          pickText(payload.courtName),
          pickText(payload.matchCode),
          code !== text ? code : "",
        ].filter(Boolean);
        return (
          <li key={item.id}>
            <div>
              <div className="kit-row">
                <StatusTag map={SEVERITY} value={pickText(item?.level, "info").toLowerCase()} />
                <span>{text}</span>
              </div>
              {meta.length ? <div className="kit-sub">{meta.join(", ")}</div> : null}
            </div>
            <span className="kit-sub kit-num">
              {fmtClock(item?.occurredAt || item?.receivedAt)}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

function DeviceTags({ item }) {
  return (
    <div className="gs-tags">
      {item.isOnline ? <Tag tone="good">Đang kết nối</Tag> : <Tag>Mất tín hiệu</Tag>}
      {item.streamState ? (
        <StatusTag map={STREAM} value={String(item.streamState).toLowerCase()} />
      ) : null}
      {item.suspectedCrash ? <Tag tone="bad">Nghi văng ứng dụng</Tag> : null}
      {item.overlayIssue ? <Tag tone="bad">Bảng điểm lỗi</Tag> : null}
      {item.recoverySeverity ? (
        <Tag tone={statusOf(SEVERITY, String(item.recoverySeverity).toLowerCase()).tone}>
          Đang khôi phục:{" "}
          {statusOf(SEVERITY, String(item.recoverySeverity).toLowerCase()).label.toLowerCase()}
        </Tag>
      ) : null}
    </div>
  );
}

function DeviceList({ items, selectedDeviceId, onSelect }) {
  return (
    <ul className="gs-choose gs-scroll">
      {items.map((item) => {
        const id = pickText(item?.deviceId);
        return (
          <li key={item.id || item.deviceId}>
            <button
              type="button"
              aria-pressed={Boolean(id) && id === selectedDeviceId}
              disabled={!id}
              onClick={() => onSelect(id)}
            >
              <span>
                <strong>{formatDeviceTitle(item)}</strong>
                <span className="kit-sub">
                  {" "}
                  {[pickText(item.courtName), item.matchCode ? `trận ${item.matchCode}` : ""]
                    .filter(Boolean)
                    .join(", ") || "chưa chọn sân"}
                </span>
              </span>
              <DeviceTags item={item} />
              <span className="kit-sub">Tín hiệu cuối {fmtRelative(item.lastSeenAt)}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

function DeviceDetail({ item, deviceEvents, errorEvents }) {
  const battery = item?.battery?.levelPercent ?? item?.battery?.level;
  const thermal = pickText(item?.thermal?.state, item?.thermal?.pressure);
  const network = pickText(
    item?.network?.effectiveType,
    item?.network?.type,
    item?.network?.transport
  );
  const diagnostics = Array.isArray(item?.diagnostics) ? item.diagnostics : [];
  const warnings = Array.isArray(item?.warnings) ? item.warnings : [];
  return (
    <Section
      title={formatDeviceTitle(item)}
      desc={[formatPlatform(item), formatHardware(item)].filter(Boolean).join(", ")}
    >
      <div className="gs-gap">
        <DeviceTags item={item} />
        {item.suspectedCrash ? (
          <Alert severity="error">
            {CRASH_REASON[item.suspectedCrashReason] ||
              pickText(item.suspectedCrashReason, CRASH_REASON.heartbeat_timeout_while_live)}
            . Hãy nhờ người ở sân mở lại ứng dụng.
          </Alert>
        ) : null}
        <Facts
          rows={[
            ["Người vận hành", pickText(item.operatorName) || "Chưa rõ tên"],
            ["Sân", pickText(item.courtName) || "Chưa chọn"],
            ["Trận", pickText(item.matchCode) || "Chưa chọn"],
            ["Màn hình đang mở", pickText(item.routeLabel, item.screenState) || "—"],
            ["Pin", has(battery) ? `${fmtNumber(battery)}%` : "—"],
            ["Nhiệt độ máy", thermal || "—"],
            ["Mạng", network || "—"],
            ["Tín hiệu cuối", fmtClock(item.lastSeenAt)],
            !item.isOnline && has(item.offlineForMs)
              ? ["Mất tín hiệu đã", fmtDuration(Number(item.offlineForMs) / 1000)]
              : null,
            item.overlayIssue ? ["Lỗi bảng điểm trên hình", item.overlayIssue] : null,
            item.lastCrashRecoveredAt
              ? ["Lần văng gần nhất đã xác nhận", fmtClock(item.lastCrashRecoveredAt)]
              : null,
          ]}
        />
        {warnings.length ? (
          <div>
            <h6 className="gs-h">Máy tự cảnh báo</h6>
            <div className="gs-tags">
              {warnings.map((w) => (
                <Tag key={w} tone="warn">
                  {w}
                </Tag>
              ))}
            </div>
          </div>
        ) : null}
        <div>
          <h6 className="gs-h">Lỗi của máy này</h6>
          <EventList
            items={errorEvents}
            emptyText="Không có lỗi nào trong khoảng thời gian đang xem."
          />
        </div>
        <div>
          <h6 className="gs-h">Diễn biến của máy này</h6>
          <EventList
            items={deviceEvents}
            emptyText="Chưa ghi nhận diễn biến nào trong khoảng thời gian đang xem."
          />
        </div>
        <Fold>
          <div className="gs-gap">
            <Facts
              rows={[
                ["Mã máy", pickText(item.deviceId) || "—"],
                ["Mã sản phẩm", pickText(item.deviceProduct, item?.device?.product) || "—"],
                ["Mã người vận hành", pickText(item.operatorUserId) || "—"],
                ["Mã sân", pickText(item.courtId) || "—"],
                ["Mã trận", pickText(item.matchId) || "—"],
                ["Trạng thái luồng", pickText(item.streamState) || "—"],
              ]}
            />
            {diagnostics.length ? (
              <div>
                <h6 className="gs-h">Máy tự chẩn đoán</h6>
                <ul>
                  {diagnostics.map((d) => (
                    <li key={d} className="gs-code">
                      {d}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>
        </Fold>
      </div>
    </Section>
  );
}

function StoppedPanel({ availability, azureVm, onRefresh }) {
  return (
    <>
      <Verdict
        tone="info"
        title="Máy chủ theo dõi trên Azure đang tắt"
        text="Trang này tạm thời không có số liệu mới. Các máy phát trực tiếp vẫn chạy bình thường. Muốn theo dõi lại, bật máy ở trang Máy chủ Azure, chờ vài phút rồi bấm Kiểm tra lại."
        end={
          <>
            <Button variant="contained" component={Link} to="/admin/azure-manager">
              Mở trang Máy chủ Azure
            </Button>
            <Button variant="outlined" color="inherit" onClick={onRefresh}>
              Kiểm tra lại
            </Button>
          </>
        }
      />
      <Section>
        <Facts rows={[["Kiểm tra lúc", fmtClock(availability.checkedAt || azureVm?.checkedAt)]]} />
        <Fold>
          <Facts
            rows={[
              ["Tên máy", pickText(azureVm?.label, azureVm?.vmName, "Observer VPS")],
              ["Tên trên Azure", pickText(azureVm?.vmName) || "—"],
              ["Nhóm tài nguyên", pickText(azureVm?.resourceGroup) || "—"],
              ["Trạng thái nguồn", pickText(azureVm?.powerState) || "—"],
              ["Trạng thái theo dõi", pickText(availability.state) || "—"],
              ["Azure trả lời", pickText(availability.title, availability.message) || "—"],
            ]}
          />
        </Fold>
      </Section>
    </>
  );
}

function ServerFold({ health, summary, topEndpoints, topHotPaths, source, setSource }) {
  const runtime = summary?.runtime || {};
  const totals = runtime?.totals || {};
  const processInfo = runtime?.process || {};
  const queue = runtime?.recordingExport?.queue || {};
  const worker = runtime?.recordingExport?.worker || {};
  const backups = summary?.backups || [];
  const buckets = summary?.events?.buckets || [];
  return (
    <Section className="gs-foldcard">
      <Fold title="Số liệu máy chủ, sao lưu và nhật ký kỹ thuật">
        <div className="kit-stack">
          <TextField
            size="small"
            label="Chỉ xem một nguồn gửi số liệu"
            value={source}
            onChange={(event) => setSource(event.target.value)}
            placeholder="Ví dụ: pickletour-api-main"
            helperText="Để trống để xem mọi nguồn."
          />
          <Facts
            rows={[
              ["Máy theo dõi khởi động", fmtClock(health?.startedAt)],
              ["Số liệu máy chủ lúc", fmtClock(runtime?.capturedAt)],
              [
                "Máy chủ đã chạy",
                has(processInfo?.uptimeSeconds) ? fmtDuration(processInfo.uptimeSeconds) : "—",
              ],
              ["Yêu cầu mỗi phút", fmtDec(totals?.reqPerMin, 2)],
              ["Phản hồi lúc chậm (P95)", fmtMs(totals?.p95Ms)],
              ["Bộ nhớ đang dùng (RSS)", fmtMb(processInfo?.rssMb)],
              [
                "Bộ nhớ heap",
                `${fmtMb(processInfo?.heapUsedMb)} / ${fmtMb(processInfo?.heapTotalMb)}`,
              ],
              [
                "Bản ghi chờ / đang xử lý",
                `${fmtNumber(queue?.counts?.waiting, "—")} / ${fmtNumber(
                  queue?.counts?.active,
                  "—"
                )}`,
              ],
              ["Máy xử lý bản ghi", statusOf({}, worker?.status || "unknown").label],
            ]}
          />
          <div className="kit-cols">
            <div>
              <h6 className="gs-h">Địa chỉ được gọi nhiều nhất</h6>
              {topEndpoints.length ? (
                <ul className="gs-events">
                  {topEndpoints.map((item) => (
                    <li key={item.key}>
                      <div>
                        <span className="gs-code">
                          {pickText(item.method, "GET")} {pickText(item.path, "—")}
                        </span>
                        <div className="kit-sub">
                          Trung bình {fmtMs(item.avgMs)}, lúc chậm {fmtMs(item.p95Ms)}, từ chối{" "}
                          {fmtNumber(item.errors4xx)}, lỗi {fmtNumber(item.errors5xx)}
                        </div>
                      </div>
                      <span className="kit-sub kit-num">{fmtDec(item.reqPerMin, 2)} / phút</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="kit-sub">Chưa nhận được số liệu.</p>
              )}
            </div>
            <div>
              <h6 className="gs-h">Việc chạy nhiều nhất</h6>
              {topHotPaths.length ? (
                <ul className="gs-events">
                  {topHotPaths.map((item) => (
                    <li key={item.key}>
                      <div>{HOT_PATHS[item.key] || item.key}</div>
                      <span className="kit-sub kit-num">
                        {fmtDec(item.reqPerMin, 2)} / phút, lúc chậm {fmtMs(item.p95Ms)}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="kit-sub">Chưa nhận được số liệu.</p>
              )}
            </div>
            <div>
              <h6 className="gs-h">Sao lưu gần đây</h6>
              {backups.length ? (
                <ul className="gs-events">
                  {backups.map((item) => (
                    <li key={item.id}>
                      <div>
                        {pickText(item.scope, "Chung")}, {pickText(item.backupType, "sao lưu")}
                        <div className="kit-sub">
                          {fmtClock(item.capturedAt)}, {fmtBytes(item.sizeBytes)}
                        </div>
                      </div>
                      <StatusTag value={pickText(item.status, "unknown")} />
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="kit-sub">Chưa có lần sao lưu nào được ghi lại.</p>
              )}
            </div>
            <div>
              <h6 className="gs-h">Sự kiện theo nhóm</h6>
              {buckets.length ? (
                <ul className="gs-events">
                  {buckets.map((b) => (
                    <li key={`${b.category}-${b.level}-${b.type}`}>
                      <div>
                        <div className="kit-row">
                          <StatusTag
                            map={SEVERITY}
                            value={pickText(b.level, "info").toLowerCase()}
                          />
                          <span className="gs-code">{pickText(b.type, "event")}</span>
                        </div>
                        <div className="kit-sub">
                          {statusOf(EVENT_GROUP, pickText(b.category, "generic")).label}, mới nhất{" "}
                          {fmtClock(b.latestAt)}
                        </div>
                      </div>
                      <span className="kit-sub kit-num">{fmtNumber(b.count)} lần</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="kit-sub">Không có sự kiện nào trong khoảng thời gian đang xem.</p>
              )}
            </div>
          </div>
        </div>
      </Fold>
    </Section>
  );
}

// Câu kết luận đầu trang từ số đếm của máy theo dõi
function buildVerdict({ health, counts, summary, onlineOnly }) {
  const n = (v) => Number(v) || 0;
  const issues = [];
  if (n(counts.suspectedCrashes)) {
    issues.push({
      tone: "bad",
      text: `${fmtNumber(
        counts.suspectedCrashes
      )} máy mất tín hiệu khi đang phát, có thể ứng dụng đã văng. Nhờ người ở sân mở lại ứng dụng.`,
    });
  }
  if (n(counts.criticalRecoveries)) {
    issues.push({
      tone: "bad",
      text: `${fmtNumber(
        counts.criticalRecoveries
      )} máy đang phải tự khôi phục ở mức nghiêm trọng.`,
    });
  }
  if (n(counts.overlayIssues)) {
    issues.push({
      tone: "warn",
      text: `${fmtNumber(counts.overlayIssues)} máy bị lỗi bảng điểm trên hình.`,
    });
  }
  const ram = level(summary?.runtime?.process?.rssMb, RAM_WARN_MB, RAM_MAX_MB);
  if (ram === "warn" || ram === "bad") {
    issues.push({
      tone: ram,
      text: `Máy chủ chính đang dùng nhiều bộ nhớ: ${fmtMb(summary.runtime.process.rssMb)}.`,
    });
  }
  if (issues.length) {
    const bad = issues.some((it) => it.tone === "bad");
    return (
      <Verdict
        tone={bad ? "bad" : "warn"}
        title={bad ? "Có máy phát cần xử lý ngay" : "Có máy phát cần để ý"}
        text="Chọn máy trong danh sách bên dưới để xem lỗi cụ thể."
        issues={issues}
      />
    );
  }
  if (!health?.ok) {
    return (
      <Verdict
        tone="warn"
        title="Chưa chắc máy theo dõi còn chạy"
        text="Máy theo dõi không báo tình trạng, số liệu bên dưới có thể đã cũ. Thử bấm Tải lại sau một phút."
      />
    );
  }
  if (!n(counts.total)) {
    return (
      <Verdict
        tone="info"
        title={onlineOnly ? "Không có máy nào đang kết nối" : "Chưa có máy phát nào"}
        text="Máy sẽ hiện ở đây ngay khi có người mở ứng dụng phát trực tiếp."
      />
    );
  }
  return (
    <Verdict
      tone="good"
      title={
        n(counts.live) ? "Các máy phát đang chạy tốt" : "Không có sự cố, chưa máy nào đang phát"
      }
      text={`${fmtNumber(counts.online)} trên ${fmtNumber(counts.total)} máy đang kết nối.`}
    />
  );
}

export default function ObserverVpsPage() {
  const [source, setSource] = useState("");
  const [minutes, setMinutes] = useState("60");
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [onlineOnly, setOnlineOnly] = useState(false);
  const [selectedDeviceId, setSelectedDeviceId] = useState("");

  const queryArgs = useMemo(
    () => ({
      source: source.trim(),
      deviceId: selectedDeviceId.trim(),
      minutes: Number(minutes || 60),
      onlineOnly,
      deviceLimit: 60,
      deviceEventLimit: 40,
      errorLimit: 24,
    }),
    [minutes, onlineOnly, selectedDeviceId, source]
  );

  const { data, error, isLoading, isFetching, refetch } = useGetObserverOverviewQuery(queryArgs, {
    pollingInterval: autoRefresh ? 10000 : 0,
    refetchOnFocus: false,
    refetchOnReconnect: true,
  });

  const observerAvailability =
    data?.observerAvailability || error?.data?.observerAvailability || {};
  const observerAzureVm = data?.observerAzureVm || error?.data?.observerAzureVm || null;
  const observerAzureStopped = observerAvailability?.state === "azure_stopped";
  const health = data?.observerHealth || {};
  const summary = data?.summary || {};
  const runtime = summary?.runtime || {};
  const liveDevices = data?.liveDevices?.items || [];
  const liveCounts = data?.liveDevices?.counts || summary?.liveDevices?.counts || {};
  const deviceEvents = data?.deviceEvents?.items || [];
  const errorEvents = data?.errorEvents?.items || [];
  const selectedDevice = useMemo(
    () => liveDevices.find((item) => pickText(item?.deviceId) === selectedDeviceId) || null,
    [liveDevices, selectedDeviceId]
  );

  useEffect(() => {
    const availableDeviceIds = liveDevices.map((item) => pickText(item?.deviceId)).filter(Boolean);
    if (!availableDeviceIds.length) {
      if (selectedDeviceId) setSelectedDeviceId("");
      return;
    }
    if (!availableDeviceIds.includes(selectedDeviceId)) {
      setSelectedDeviceId(availableDeviceIds[0]);
    }
  }, [liveDevices, selectedDeviceId]);

  const topEndpoints = useMemo(() => {
    const rows = Array.isArray(runtime?.endpoints) ? [...runtime.endpoints] : [];
    return rows.sort((a, b) => Number(b?.reqPerMin || 0) - Number(a?.reqPerMin || 0)).slice(0, 8);
  }, [runtime?.endpoints]);

  const topHotPaths = useMemo(() => {
    return Object.entries(runtime?.hotPaths || {})
      .map(([key, value]) => ({ key, ...(value || {}) }))
      .sort((a, b) => Number(b?.reqPerMin || 0) - Number(a?.reqPerMin || 0))
      .slice(0, 8);
  }, [runtime?.hotPaths]);

  let content;
  if (isLoading && !data) {
    content = (
      <>
        <Skeleton variant="rounded" height={84} />
        <Skeleton variant="rounded" height={320} />
      </>
    );
  } else if (observerAzureStopped) {
    content = (
      <StoppedPanel
        availability={observerAvailability}
        azureVm={observerAzureVm}
        onRefresh={() => refetch()}
      />
    );
  } else if (data) {
    content = (
      <>
        {buildVerdict({ health, counts: liveCounts, summary, onlineOnly })}
        <Stats
          items={[
            {
              label: "Máy đang kết nối",
              value: `${fmtNumber(liveCounts?.online)} / ${fmtNumber(liveCounts?.total)}`,
              note: `${fmtNumber(liveCounts?.live)} máy đang phát`,
            },
            {
              label: "Nghi văng ứng dụng",
              value: fmtNumber(liveCounts?.suspectedCrashes),
              note: "Mất tín hiệu khi đang phát",
              tone: Number(liveCounts?.suspectedCrashes) > 0 ? "bad" : undefined,
            },
            {
              label: "Bảng điểm trên hình lỗi",
              value: fmtNumber(liveCounts?.overlayIssues),
              note: `${fmtNumber(liveCounts?.criticalRecoveries)} máy khôi phục mức nghiêm trọng`,
              tone: Number(liveCounts?.overlayIssues) > 0 ? "warn" : undefined,
            },
            {
              label: "Sự kiện ghi nhận",
              value: fmtNumber(summary?.events?.totalRecentEvents),
              note: `${fmtNumber(summary?.events?.errorRecentEvents)} sự kiện lỗi`,
              tone: Number(summary?.events?.errorRecentEvents) > 0 ? "warn" : undefined,
            },
          ]}
        />
        {liveDevices.length ? (
          <div className="ov-split">
            <Section
              flush
              title={`${fmtNumber(liveDevices.length)} máy phát`}
              desc="Chọn một máy để xem tình trạng và lỗi của riêng máy đó."
            >
              <DeviceList
                items={liveDevices}
                selectedDeviceId={selectedDeviceId}
                onSelect={setSelectedDeviceId}
              />
            </Section>
            {selectedDevice ? (
              <DeviceDetail
                item={selectedDevice}
                deviceEvents={deviceEvents}
                errorEvents={errorEvents}
              />
            ) : null}
          </div>
        ) : (
          <Section flush>
            <Empty
              icon="sensors_off"
              title={onlineOnly ? "Không có máy nào đang kết nối" : "Chưa có máy phát nào"}
              text={
                onlineOnly
                  ? "Các máy từng kết nối đang bị ẩn bởi bộ lọc."
                  : "Mở ứng dụng phát trực tiếp trên điện thoại, máy sẽ tự hiện ở đây."
              }
              action={
                onlineOnly ? (
                  <Button variant="outlined" color="inherit" onClick={() => setOnlineOnly(false)}>
                    Xem mọi máy
                  </Button>
                ) : undefined
              }
            />
          </Section>
        )}
        {!selectedDevice && errorEvents.length ? (
          <Section title="Lỗi gần đây">
            <EventList items={errorEvents} emptyText="" />
          </Section>
        ) : null}
        <ServerFold
          health={health}
          summary={summary}
          topEndpoints={topEndpoints}
          topHotPaths={topHotPaths}
          source={source}
          setSource={setSource}
        />
      </>
    );
  }

  const filtering = onlineOnly || minutes !== "60" || Boolean(source);
  return (
    <DashboardLayout>
      <DashboardNavbar />
      <PageTop
        desc="Xem các điện thoại, máy tính đang phát trực tiếp có ổn không, máy nào cần người ra sân xử lý."
        actions={
          <Button
            variant="outlined"
            color="inherit"
            startIcon={<Icon>refresh</Icon>}
            disabled={isFetching}
            onClick={() => refetch()}
          >
            Tải lại
          </Button>
        }
      />
      <div className="kit-stack">
        {observerAzureStopped ? null : (
          <FilterBar
            onClear={
              filtering
                ? () => {
                    setOnlineOnly(false);
                    setMinutes("60");
                    setSource("");
                  }
                : undefined
            }
            end={<AutoRefresh on={autoRefresh} onChange={setAutoRefresh} seconds={10} />}
          >
            <Segments
              label="Lọc máy phát"
              value={onlineOnly}
              onChange={setOnlineOnly}
              options={[
                { value: false, label: "Mọi máy" },
                { value: true, label: "Đang kết nối" },
              ]}
            />
            <Segments
              label="Xem lại trong khoảng"
              value={minutes}
              onChange={setMinutes}
              options={WINDOWS}
            />
          </FilterBar>
        )}
        {error && !observerAzureStopped ? (
          <Alert
            severity="error"
            action={
              <Button size="small" onClick={() => refetch()}>
                Tải lại
              </Button>
            }
          >
            Chưa đọc được số liệu từ máy theo dõi.{" "}
            {errorText(error, "Máy theo dõi có thể đang khởi động, thử lại sau một phút.")}
          </Alert>
        ) : null}
        {content}
      </div>
      <Footer />
    </DashboardLayout>
  );
}
