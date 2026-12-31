// Thiết bị Studio: mọi máy đang chạy Pickletour Studio
// (Mac / Windows / iPhone / iPad / Android) gửi nhịp tim lên máy chủ; trang này hiện tình trạng kết nối,
// pin, nhiệt, mạng, CPU/RAM/ổ, trạng thái phát + đích phát, ghi hình, live theo sân và cảnh báo.
// API: GET /admin/studio/devices, GET/DELETE /admin/studio/devices/:id (backend controllers/studioDeviceController.js).
import React from "react";
import PropTypes from "prop-types";
import {
  Alert,
  Avatar,
  Box,
  Button,
  CircularProgress,
  Drawer,
  IconButton,
  Tooltip,
  Typography,
} from "dreamspos/ui";
import {
  Empty,
  Facts,
  FilterBar,
  Fold,
  PageTop,
  SearchBox,
  Section,
  Segments,
  Stats,
  Tag,
  confirmDialog,
  fmtDateTime,
} from "dreamspos/kit";
import LaptopMacIcon from "@mui/icons-material/LaptopMac";
import DesktopWindowsIcon from "@mui/icons-material/DesktopWindows";
import ComputerIcon from "@mui/icons-material/Computer";
import PhoneIphoneIcon from "@mui/icons-material/PhoneIphone";
import TabletMacIcon from "@mui/icons-material/TabletMac";
import PhoneAndroidIcon from "@mui/icons-material/PhoneAndroid";
import BatteryChargingFullIcon from "@mui/icons-material/BatteryChargingFull";
import BatteryFullIcon from "@mui/icons-material/BatteryFull";
import PowerIcon from "@mui/icons-material/Power";
import EnergySavingsLeafIcon from "@mui/icons-material/EnergySavingsLeaf";
import ThermostatIcon from "@mui/icons-material/Thermostat";
import WifiIcon from "@mui/icons-material/Wifi";
import WifiOffIcon from "@mui/icons-material/WifiOff";
import SettingsEthernetIcon from "@mui/icons-material/SettingsEthernet";
import SignalCellularAltIcon from "@mui/icons-material/SignalCellularAlt";
import SpeedIcon from "@mui/icons-material/Speed";
import MemoryIcon from "@mui/icons-material/Memory";
import StorageIcon from "@mui/icons-material/Storage";
import FiberManualRecordIcon from "@mui/icons-material/FiberManualRecord";
import SportsTennisIcon from "@mui/icons-material/SportsTennis";
import VideocamIcon from "@mui/icons-material/Videocam";
import ReplayIcon from "@mui/icons-material/Replay";
import CloseIcon from "@mui/icons-material/Close";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutline";
import { toast } from "react-toastify";

import DashboardLayout from "examples/LayoutContainers/DashboardLayout";
import DashboardNavbar from "examples/Navbars/DashboardNavbar";
import Footer from "examples/Footer";
import {
  useDeleteStudioDeviceMutation,
  useGetStudioDeviceQuery,
  useGetStudioDevicesQuery,
} from "slices/studioAdminApiSlice";
import { Health, LoadError, LoadingRows, errText } from "../liveShared";
import "./studioDevices.css";

const POLL_MS = 5000;

/* ───────── nhãn + định dạng ───────── */

const STATUS = {
  online: "Đang kết nối",
  unstable: "Chập chờn",
  offline: "Mất kết nối",
};
const PLATFORM = {
  mac: { label: "Mac", Icon: LaptopMacIcon },
  windows: { label: "Windows", Icon: DesktopWindowsIcon },
  linux: { label: "Linux", Icon: ComputerIcon },
  ios: { label: "iPhone", Icon: PhoneIphoneIcon },
  ipados: { label: "iPad", Icon: TabletMacIcon },
  android: { label: "Android", Icon: PhoneAndroidIcon },
};
const THERMAL = {
  nominal: { label: "Bình thường", tone: "" },
  fair: { label: "Hơi ấm", tone: "" },
  serious: { label: "Nóng", tone: "warn" },
  critical: { label: "Quá nóng", tone: "bad" },
};
const NETWORK = {
  wifi: { label: "Wi-Fi", Icon: WifiIcon },
  ethernet: { label: "Mạng dây", Icon: SettingsEthernetIcon },
  cellular: { label: "4G, 5G", Icon: SignalCellularAltIcon },
  none: { label: "Không có mạng", Icon: WifiOffIcon },
  unknown: { label: "Không rõ", Icon: WifiIcon },
};
const STREAM = {
  idle: { label: "Không phát", tone: "off" },
  starting: { label: "Đang bắt đầu", tone: "warn" },
  live: { label: "Đang phát", tone: "live" },
  reconnecting: { label: "Đang kết nối lại", tone: "warn" },
  error: { label: "Lỗi phát", tone: "bad" },
};
const TARGET_STATE = {
  live: { label: "Đang phát", tone: "ok" },
  connecting: { label: "Đang kết nối", tone: "warn" },
  reconnecting: { label: "Kết nối lại", tone: "warn" },
  failed: { label: "Lỗi", tone: "bad" },
  idle: { label: "Chờ", tone: "off" },
};
const TARGET_KIND = { facebook: "Facebook", youtube: "YouTube", rtmp: "RTMP", srt: "SRT" };
const COURT_PHASE = { waiting: "Chờ trận", live: "Đang đấu", finished: "Đã xong" };

const nf = (n, d = 0) =>
  Number(n).toLocaleString("vi-VN", { maximumFractionDigits: d, minimumFractionDigits: 0 });
const pct = (r) => (r == null ? null : Math.round(r * 100));

function agoText(sec) {
  if (sec == null) return "chưa rõ";
  if (sec < 5) return "vừa xong";
  if (sec < 60) return `${sec} giây trước`;
  if (sec < 3600) return `${Math.floor(sec / 60)} phút trước`;
  if (sec < 86400) return `${Math.floor(sec / 3600)} giờ trước`;
  return `${Math.floor(sec / 86400)} ngày trước`;
}
function clock(sec) {
  const s = Math.max(0, Math.round(sec || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  const p = (x) => String(x).padStart(2, "0");
  return h ? `${h}:${p(m)}:${p(r)}` : `${m}:${p(r)}`;
}
const kbps = (v) => (v == null ? "—" : v >= 1000 ? `${nf(v / 1000, 1)} Mb/giây` : `${nf(v)} kb/giây`);
const userLabel = (u) => u?.nickname || u?.name || "(không tên)";

/** Đồng hồ cục bộ chạy mỗi giây (để "x giây trước" tự tăng giữa hai lần tải). */
function useNow(ms = 1000) {
  const [now, setNow] = React.useState(Date.now());
  React.useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(t);
  }, [ms]);
  return now;
}

/** Số giây kể từ nhịp cuối, đã bù lệch giờ máy chủ ↔ trình duyệt. */
const secondsAgo = (lastSeenAt, now, offsetMs) =>
  lastSeenAt ? Math.max(0, Math.round((now + offsetMs - new Date(lastSeenAt).getTime()) / 1000)) : null;

/* ───────── mảnh giao diện ───────── */

function StatusPill({ status }) {
  return (
    <span className={`sdv-pill st-${status}`}>
      <span className="sdv-dot" />
      {STATUS[status] || status}
    </span>
  );
}
StatusPill.propTypes = { status: PropTypes.string.isRequired };

function PlatformIcon({ platform }) {
  const P = PLATFORM[platform]?.Icon || ComputerIcon;
  return (
    <span className="sdv-icon">
      <P />
    </span>
  );
}
PlatformIcon.propTypes = { platform: PropTypes.string };

function Metric({ icon, label, value, sub, tone, bar, barTone, title }) {
  return (
    <div className="sdv-metric" title={title}>
      <div className="sdv-mlabel">
        {icon}
        {label}
      </div>
      <div className={`sdv-mvalue ${tone || ""}`}>
        {value}
        {sub ? <small> {sub}</small> : null}
      </div>
      {bar != null ? (
        <div className="sdv-bar">
          <span className={barTone || ""} style={{ width: `${Math.max(2, Math.min(100, bar))}%` }} />
        </div>
      ) : null}
    </div>
  );
}
Metric.propTypes = {
  icon: PropTypes.node,
  label: PropTypes.string.isRequired,
  value: PropTypes.node,
  sub: PropTypes.node,
  tone: PropTypes.string,
  bar: PropTypes.number,
  barTone: PropTypes.string,
  title: PropTypes.string,
};

function BatteryMetric({ battery }) {
  if (!battery || battery.level == null) {
    return (
      <Metric
        icon={<PowerIcon />}
        label="Nguồn"
        value="Cắm điện"
        sub={battery?.charging ? "đang sạc" : ""}
        title="Máy không có pin (hoặc không báo mức pin)"
      />
    );
  }
  const p = pct(battery.level);
  const low = p <= 20 && !battery.charging;
  const tone = low ? "bad" : p <= 35 && !battery.charging ? "warn" : "";
  return (
    <Metric
      icon={battery.charging ? <BatteryChargingFullIcon /> : <BatteryFullIcon />}
      label={battery.charging ? "Pin, đang sạc" : battery.lowPower ? "Pin, đang tiết kiệm" : "Pin"}
      value={
        <>
          {p}%
          {battery.lowPower ? (
            <Tooltip title="Chế độ tiết kiệm pin đang bật">
              <EnergySavingsLeafIcon
                sx={{ fontSize: "15px !important", ml: 0.5, verticalAlign: "-2px", color: "#28c76f" }}
              />
            </Tooltip>
          ) : null}
        </>
      }
      tone={tone}
      bar={p}
      barTone={tone}
    />
  );
}
BatteryMetric.propTypes = { battery: PropTypes.object };

function Metrics({ last }) {
  const th = THERMAL[last?.thermal];
  const net = NETWORK[last?.network?.type] || null;
  const NetIcon = net?.Icon || WifiIcon;
  const rtt = last?.network?.rttMs;
  const cpu = pct(last?.cpu?.usage);
  const mem = last?.memory;
  const disk = last?.disk;
  const memPct = mem?.usedMB != null && mem?.totalMB ? Math.round((mem.usedMB / mem.totalMB) * 100) : null;
  const diskLow = disk?.freeGB != null && disk.freeGB < 10;
  return (
    <div className="sdv-metrics">
      <BatteryMetric battery={last?.battery} />
      <Metric
        icon={<ThermostatIcon />}
        label="Nhiệt độ"
        value={th ? th.label : "Không đo"}
        tone={th?.tone}
      />
      <Metric
        icon={<NetIcon />}
        label={net ? net.label : "Mạng"}
        value={rtt != null ? `${nf(rtt)} ms` : "—"}
        sub={rtt != null ? "độ trễ" : ""}
        tone={rtt != null && rtt > 800 ? "warn" : ""}
      />
      <Metric
        icon={<SpeedIcon />}
        label={last?.cpuScope === "app" ? "Bộ xử lý (Studio)" : "Bộ xử lý"}
        value={cpu != null ? `${cpu}%` : "—"}
        bar={cpu}
        barTone={cpu != null && cpu >= 90 ? "bad" : cpu != null && cpu >= 75 ? "warn" : ""}
      />
      <Metric
        icon={<MemoryIcon />}
        label="Bộ nhớ"
        value={
          mem?.usedMB != null && mem?.totalMB
            ? `${nf(mem.usedMB / 1024, 1)}/${nf(mem.totalMB / 1024, 0)} GB`
            : mem?.appMB != null
            ? `${nf(mem.appMB)} MB`
            : "—"
        }
        sub={mem?.appMB != null && mem?.usedMB != null ? `Studio ${nf(mem.appMB)} MB` : mem?.appMB != null ? "Studio" : ""}
        bar={memPct}
        barTone={memPct != null && memPct >= 90 ? "warn" : ""}
      />
      <Metric
        icon={<StorageIcon />}
        label="Ổ trống"
        value={disk?.freeGB != null ? `${nf(disk.freeGB, disk.freeGB < 10 ? 1 : 0)} GB` : "—"}
        sub={disk?.totalGB ? `/ ${nf(disk.totalGB, 0)} GB` : ""}
        tone={diskLow ? "warn" : ""}
      />
    </div>
  );
}
Metrics.propTypes = { last: PropTypes.object };

function StreamBlock({ last, now, offsetMs }) {
  const s = last?.stream;
  const st = STREAM[s?.state] || STREAM.idle;
  const active = s && s.state && s.state !== "idle";
  const rec = last?.recording;
  const court = last?.courtLive;
  const src = last?.sources;
  const recSec = rec?.active && rec.startedAt ? Math.round((now + offsetMs - rec.startedAt) / 1000) : null;
  return (
    <div className="sdv-stream">
      <div className="sdv-stream-row">
        <span className={`sdv-tag ${st.tone}`}>
          {s?.state === "live" ? <FiberManualRecordIcon sx={{ fontSize: "10px !important" }} /> : null}
          {st.label}
        </span>
        {active && s.uptimeSec != null ? (
          <span className="sdv-kv">
            <b>{clock(s.uptimeSec)}</b>
          </span>
        ) : null}
        {active && s.bitrateKbps != null ? (
          <span className="sdv-kv">
            tốc độ gửi <b>{kbps(s.bitrateKbps)}</b>
          </span>
        ) : null}
        {active && s.droppedFrames != null ? (
          <span className="sdv-kv">
            mất hình <b>{nf(s.droppedFrames)}</b>
          </span>
        ) : null}
        {active && (s.resolution || s.fps != null) ? (
          <span className="sdv-kv">
            <b>
              {s.resolution || "—"}
              {s.fps != null ? `, ${nf(s.fps, 0)} hình/giây` : ""}
            </b>
          </span>
        ) : null}
      </div>
      {s?.targets?.length ? (
        <div className="sdv-targets">
          {s.targets.map((t, i) => {
            const ts = TARGET_STATE[t.state] || { label: "—", tone: "off" };
            return (
              // eslint-disable-next-line react/no-array-index-key
              <div className="sdv-target" key={`${t.kind}-${t.name}-${i}`}>
                <VideocamIcon sx={{ fontSize: "15px !important", color: "var(--dp-sub)" }} />
                <span className="sdv-tname">
                  {t.name || TARGET_KIND[t.kind] || "Đích phát"}
                  {t.name && TARGET_KIND[t.kind] ? (
                    <span style={{ color: "var(--dp-sub)" }}> trên {TARGET_KIND[t.kind]}</span>
                  ) : null}
                </span>
                {t.error ? (
                  <Tooltip title={t.error}>
                    <span className="sdv-terr">{t.error}</span>
                  </Tooltip>
                ) : null}
                <span className={`sdv-tag ${ts.tone}`}>{ts.label}</span>
              </div>
            );
          })}
        </div>
      ) : null}
      {s?.message ? <div className="sdv-msg">{s.message}</div> : null}
      <div className="sdv-foot">
        {rec?.active ? (
          <span className="sdv-rec">
            <FiberManualRecordIcon />
            Đang ghi hình{recSec != null && recSec >= 0 ? ` ${clock(recSec)}` : ""}
          </span>
        ) : (
          <span>
            <FiberManualRecordIcon sx={{ opacity: 0.4 }} />
            Không ghi hình
          </span>
        )}
        {court?.active ? (
          <span title="Phát theo sân">
            <SportsTennisIcon />
            {[court.clusterName, court.stationName, court.matchCode, COURT_PHASE[court.phase]]
              .filter(Boolean)
              .join(", ") || "Phát theo sân"}
          </span>
        ) : null}
        {src?.total != null ? (
          <span title="Nguồn có hình / tổng số nguồn">
            <VideocamIcon />
            {src.withPicture ?? 0}/{src.total} nguồn có hình
            {src.cameras ? `, ${src.cameras} camera` : ""}
          </span>
        ) : null}
        {last?.replay?.bufferSec ? (
          <span title="Đoạn giữ lại để chiếu chậm">
            <ReplayIcon />
            Chiếu chậm được {clock(last.replay.bufferSec)}
          </span>
        ) : null}
      </div>
    </div>
  );
}
StreamBlock.propTypes = { last: PropTypes.object, now: PropTypes.number, offsetMs: PropTypes.number };

function LicenseTag({ license }) {
  if (license?.admin) return <Tag tone="good">Quản trị viên</Tag>;
  if (license?.allowed) return <Tag tone="good">Có bản quyền</Tag>;
  const why = { disabled: "Bản quyền đang tắt", expired: "Bản quyền hết hạn" }[license?.reason];
  return <Tag tone="warn">{why || "Chưa có bản quyền"}</Tag>;
}
LicenseTag.propTypes = { license: PropTypes.object };

function DeviceHeader({ d, ago }) {
  const sub = [
    d.model || PLATFORM[d.platform]?.label,
    d.osVersion,
    d.appVersion ? `Studio ${d.appVersion}` : "",
  ]
    .filter(Boolean)
    .join(", ");
  return (
    <div className="sdv-head">
      <PlatformIcon platform={d.platform} />
      <div className="sdv-title">
        <div className="sdv-name" title={d.deviceName || d.deviceId}>
          {d.deviceName || PLATFORM[d.platform]?.label || "Thiết bị"}
        </div>
        <div className="sdv-sub" title={sub}>
          {sub || "—"}
        </div>
      </div>
      <div className="sdv-status">
        <StatusPill status={d.status} />
        <div style={{ marginTop: 4 }}>{agoText(ago)}</div>
      </div>
    </div>
  );
}
DeviceHeader.propTypes = { d: PropTypes.object.isRequired, ago: PropTypes.number };

function Warnings({ warnings }) {
  const rest = (warnings || []).filter((w) => w.code !== "suspect_drop");
  if (!rest.length) return null;
  return (
    <div className="sdv-warns">
      {rest.map((w) => (
        <span key={w.code} className={`sdv-tag ${w.level === "danger" ? "bad" : "warn"}`}>
          {w.text}
        </span>
      ))}
    </div>
  );
}
Warnings.propTypes = { warnings: PropTypes.array };

function StaleNote({ d }) {
  if (d.status !== "offline" || !d.lastSeenAt) return null;
  return (
    <div className="sdv-stale">
      Số liệu của lần báo cuối, {fmtDateTime(d.lastSeenAt)}
    </div>
  );
}
StaleNote.propTypes = { d: PropTypes.object.isRequired };

const STATUS_TONE = { online: "good", unstable: "warn", offline: "default" };
const STREAM_TONE = { live: "good", starting: "info", reconnecting: "warn", error: "bad" };

/** Tóm tắt số đo thành một dòng chữ, bỏ số nào máy không báo. */
function vitals(last) {
  const net = NETWORK[last?.network?.type];
  const out = [];
  if (last?.battery?.level != null)
    out.push(`Pin ${pct(last.battery.level)}%${last.battery.charging ? " đang sạc" : ""}`);
  if (net) out.push(last.network.rttMs != null ? `${net.label} trễ ${nf(last.network.rttMs)} ms` : net.label);
  if (THERMAL[last?.thermal]?.tone) out.push(`Máy ${THERMAL[last.thermal].label.toLowerCase()}`);
  if (last?.cpu?.usage != null) out.push(`Bộ xử lý ${pct(last.cpu.usage)}%`);
  if (last?.disk?.freeGB != null) out.push(`Ổ còn ${nf(last.disk.freeGB)} GB`);
  return out.join(", ");
}

function DeviceRow({ d, now, offsetMs, onOpen }) {
  const s = d.last?.stream;
  const offline = d.status === "offline";
  const active = s?.state && s.state !== "idle";
  const name = d.deviceName || PLATFORM[d.platform]?.label || "Thiết bị";
  const court = d.last?.courtLive;
  const where = court?.active
    ? [court.clusterName, court.stationName, COURT_PHASE[court.phase]].filter(Boolean).join(", ")
    : "";
  const targets = (s?.targets || []).map((t) => t.name || TARGET_KIND[t.kind]).filter(Boolean);
  const failed = (s?.targets || []).find((t) => t.error);
  const warnings = (d.warnings || []).filter((w) => w.code !== "suspect_drop");
  const nums = vitals(d.last);
  return (
    <li className="kit-item lv-row4">
      <div className="lv-user">
        <PlatformIcon platform={d.platform} />
        <div>
          <div className="lv-name">{name}</div>
          <div className="kit-sub">
            {d.user ? userLabel(d.user) : "Tài khoản đã xoá"}
            {d.appVersion ? `, Studio ${d.appVersion}` : ""}
          </div>
          {d.license && !d.license.admin && !d.license.allowed ? <LicenseTag license={d.license} /> : null}
        </div>
      </div>
      <div>
        <Tag tone={d.suspectDrop ? "bad" : STATUS_TONE[d.status]}>
          {d.suspectDrop ? "Mất kết nối giữa buổi phát" : STATUS[d.status] || d.status}
        </Tag>
        <div className="kit-sub">Báo về {agoText(secondsAgo(d.lastSeenAt, now, offsetMs))}</div>
        {warnings.map((w) => (
          <div key={w.code} className={w.level === "danger" ? "lv-err" : "kit-sub"}>
            {w.text}
          </div>
        ))}
      </div>
      <div>
        {active ? (
          <Tag tone={offline ? "default" : STREAM_TONE[s.state]}>
            {offline ? `Lần cuối: ${(STREAM[s.state] || STREAM.idle).label.toLowerCase()}` : (STREAM[s.state] || STREAM.idle).label}
            {s.uptimeSec != null ? ` ${clock(s.uptimeSec)}` : ""}
          </Tag>
        ) : (
          <span className="kit-sub">{offline ? "Không phát ở lần báo cuối" : "Không phát"}</span>
        )}
        {d.last?.recording?.active && !offline ? <Tag tone="info">Đang ghi hình</Tag> : null}
        {active && targets.length ? <div className="kit-sub">Lên {targets.join(", ")}</div> : null}
        {failed ? (
          <div className="lv-err">
            {failed.name || TARGET_KIND[failed.kind] || "Nơi phát"}: {failed.error}
          </div>
        ) : null}
        {s?.message ? <div className="kit-sub">{s.message}</div> : null}
        {where ? <div className="kit-sub">{where}</div> : null}
        {nums ? <div className="kit-sub">{nums}</div> : null}
      </div>
      <div className="lv-do">
        <Button size="small" variant="outlined" color="inherit" onClick={() => onOpen(d.id)}>
          Chi tiết
        </Button>
      </div>
    </li>
  );
}
DeviceRow.propTypes = {
  d: PropTypes.object.isRequired,
  now: PropTypes.number.isRequired,
  offsetMs: PropTypes.number.isRequired,
  onOpen: PropTypes.func.isRequired,
};

/* ───────── biểu đồ nhỏ (SVG, không thư viện) ───────── */

function Sparkline({ label, points, color, format, fixedMax, now }) {
  const W = 300;
  const H = 52;
  const end = now;
  // Trục thời gian: tối đa 1 giờ, tối thiểu 10 phút (máy mới kết nối thì đường không bị dồn sát mép phải).
  const firstT = points.length ? points[0].t : end;
  const start = Math.max(end - 60 * 60 * 1000, Math.min(firstT, end - 10 * 60 * 1000));
  const vals = points.filter((p) => p.v != null && p.t >= start);
  const latest = vals.length ? vals[vals.length - 1].v : null;
  const lo = vals.length ? Math.min(...vals.map((p) => p.v)) : 0;
  const hi = vals.length ? Math.max(...vals.map((p) => p.v)) : 0;
  const yMax = fixedMax ?? (hi > 0 ? hi * 1.15 : 1);
  const x = (t) => ((t - start) / (end - start)) * W;
  const y = (v) => H - 3 - (Math.max(0, v) / yMax) * (H - 8);
  // Tách đoạn khi thiếu số hoặc hai điểm cách nhau > 60 giây (mất kết nối).
  const segs = [];
  let cur = [];
  let prevT = null;
  for (const p of points.filter((x) => x.t >= start)) {
    if (p.v == null || (prevT != null && p.t - prevT > 60000)) {
      if (cur.length) segs.push(cur);
      cur = [];
    }
    if (p.v != null) cur.push(p);
    prevT = p.t;
  }
  if (cur.length) segs.push(cur);
  return (
    <div className="sdv-spark">
      <div className="sdv-spark-head">
        <span>
          {label}: <b>{latest == null ? "—" : format(latest)}</b>
        </span>
        <span>{vals.length > 1 ? `thấp ${format(lo)}, cao ${format(hi)}` : ""}</span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label={label}>
        {segs.map((seg) => {
          const line = seg.map((p) => `${x(p.t).toFixed(1)},${y(p.v).toFixed(1)}`).join(" ");
          const area =
            seg.length > 1
              ? `M${x(seg[0].t).toFixed(1)},${H} L${line.replace(/ /g, " L")} L${x(seg[seg.length - 1].t).toFixed(1)},${H} Z`
              : "";
          return (
            <g key={seg[0].t}>
              {area ? <path d={area} fill={color} fillOpacity="0.12" /> : null}
              {seg.length > 1 ? (
                <polyline
                  points={line}
                  fill="none"
                  stroke={color}
                  strokeWidth="2"
                  vectorEffect="non-scaling-stroke"
                  strokeLinejoin="round"
                />
              ) : (
                <circle cx={x(seg[0].t)} cy={y(seg[0].v)} r="2.5" fill={color} />
              )}
            </g>
          );
        })}
        {!vals.length ? (
          <text x={W / 2} y={H / 2 + 4} textAnchor="middle" fontSize="12" fill="currentColor" opacity="0.5">
            Chưa có số liệu
          </text>
        ) : null}
      </svg>
    </div>
  );
}
Sparkline.propTypes = {
  label: PropTypes.string.isRequired,
  points: PropTypes.array.isRequired,
  color: PropTypes.string.isRequired,
  format: PropTypes.func.isRequired,
  fixedMax: PropTypes.number,
  now: PropTypes.number.isRequired,
};

/* ───────── ngăn chi tiết ───────── */

function eventTime(t) {
  const d = new Date(t);
  const today = new Date().toDateString() === d.toDateString();
  return today
    ? d.toLocaleTimeString("vi-VN", { hour12: false })
    : d.toLocaleString("vi-VN", { hour12: false, day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
}

function DeviceDrawer({ id, onClose, paused, now, fallback }) {
  const { data, isLoading, isError, fulfilledTimeStamp } = useGetStudioDeviceQuery(id, {
    skip: !id,
    pollingInterval: paused ? 0 : POLL_MS,
  });
  const [del, { isLoading: deleting }] = useDeleteStudioDeviceMutation();
  const d = data && data.id === id ? data : fallback;
  const offsetMs =
    data?.serverTime && fulfilledTimeStamp ? Date.parse(data.serverTime) - fulfilledTimeStamp : 0;
  const ago = d ? secondsAgo(d.lastSeenAt, now, offsetMs) : null;
  const history = React.useMemo(
    () => (data?.history || []).map((p) => ({ ...p, t: new Date(p.t).getTime() })),
    [data?.history]
  );
  const series = (key, mul = 1) => history.map((p) => ({ t: p.t, v: p[key] == null ? null : p[key] * mul }));

  const forget = async () => {
    const ok = await confirmDialog({
      title: "Xoá thiết bị khỏi danh sách?",
      text: `Xoá "${d?.deviceName || d?.deviceId}" cùng lịch sử và sự kiện. Nếu máy vẫn đang mở Pickletour Studio, thiết bị sẽ tự hiện lại sau vài giây.`,
      confirm: "Xoá thiết bị",
      danger: true,
    });
    if (!ok) return;
    try {
      await del(id).unwrap();
      toast.success("Đã xoá thiết bị khỏi danh sách");
      onClose();
    } catch (e) {
      toast.error(errText(e, "Chưa xoá được thiết bị"));
    }
  };

  return (
    <Drawer
      anchor="right"
      open={!!id}
      onClose={onClose}
      // Theme gán sẵn cho MuiDrawer kiểu thanh bên (nowrap, lề 16px, bo góc) → trả về ngăn phải bình thường.
      sx={{ whiteSpace: "normal" }}
      PaperProps={{
        sx: {
          bgcolor: "var(--dp-card)",
          backgroundImage: "none",
          width: { xs: "100%", sm: 480 },
          maxWidth: "100vw",
          height: "100%",
          m: 0,
          borderRadius: 0,
          whiteSpace: "normal",
          overflowX: "hidden",
        },
      }}
    >
      <div className="sdv-page sdv-drawer" style={{ width: "100%" }}>
        <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", mb: 1.5 }}>
          <Typography variant="h6" fontWeight={800} sx={{ color: "var(--dp-text)" }}>
            Chi tiết thiết bị
          </Typography>
          <IconButton onClick={onClose} aria-label="Đóng">
            <CloseIcon />
          </IconButton>
        </Box>
        {!d && isLoading ? (
          <Box sx={{ p: 4, textAlign: "center" }}>
            <CircularProgress size={26} />
          </Box>
        ) : null}
        {isError && !d ? <Alert severity="error">Không tải được thiết bị này, có thể đã bị xoá khỏi danh sách.</Alert> : null}
        {d ? (
          <>
            {d.suspectDrop ? (
              <Alert severity="error" sx={{ mb: 1.5 }}>
                Có thể đã mất kết nối giữa buổi phát. Máy im lặng {agoText(ago).replace(" trước", "")} trong lúc
                đang phát hoặc ghi hình. Nhờ người ở sân kiểm tra máy và mạng.
              </Alert>
            ) : null}
            <DeviceHeader d={d} ago={ago} />
            <div className="sdv-user">
              <Avatar src={d.user?.avatar || undefined} sx={{ width: 22, height: 22 }} />
              <span className="sdv-uname">{d.user ? userLabel(d.user) : "(tài khoản đã xoá)"}</span>
              <LicenseTag license={d.license} />
            </div>
            <Warnings warnings={d.warnings} />
            <div className={d.status === "offline" ? "sdv-body is-stale" : "sdv-body"}>
              <StaleNote d={d} />
              <Metrics last={d.last} />
              <StreamBlock last={d.last} now={now} offsetMs={offsetMs} />
            </div>

            <h6 className="sdv-sec">1 giờ qua</h6>
            <Sparkline
              label="Pin"
              points={series("battery", 100)}
              color="#28c76f"
              format={(v) => `${Math.round(v)}%`}
              fixedMax={100}
              now={now + offsetMs}
            />
            <Sparkline
              label="Tốc độ gửi hình"
              points={series("bitrateKbps")}
              color="#ff9f43"
              format={kbps}
              now={now + offsetMs}
            />
            <Sparkline
              label="Độ trễ mạng"
              points={series("rttMs")}
              color="#7367f0"
              format={(v) => `${nf(v)} ms`}
              now={now + offsetMs}
            />

            <h6 className="sdv-sec">Sự kiện gần đây</h6>
            {data?.events?.length ? (
              <ul className="sdv-events">
                {data.events.map((e, i) => (
                  // eslint-disable-next-line react/no-array-index-key
                  <li key={`${e.t}-${e.type}-${i}`} className={`lv-${e.level}`}>
                    <time>{eventTime(e.t)}</time>
                    <span className="sdv-dot" />
                    <span className="sdv-etext">{e.text}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <Typography variant="body2" sx={{ color: "var(--dp-sub)" }}>
                {data ? "Chưa có sự kiện nào." : "Đang tải…"}
              </Typography>
            )}

            <h6 className="sdv-sec">Thông tin</h6>
            <Facts
              rows={[
                [
                  "Tài khoản",
                  [
                    d.user ? userLabel(d.user) : "Tài khoản đã xoá",
                    d.user?.name && d.user?.nickname && d.user.name !== d.user.nickname ? d.user.name : "",
                    d.user?.phone,
                    d.user?.email,
                  ]
                    .filter(Boolean)
                    .join(", "),
                ],
                ["Bản Studio", d.appVersion || "Chưa rõ"],
                ["Lần đầu thấy", fmtDateTime(d.firstSeenAt)],
                ["Lần cuối thấy", fmtDateTime(d.lastSeenAt)],
                ["Lần cuối phát", fmtDateTime(d.lastLiveAt, "Chưa phát lần nào")],
              ]}
            />
            <Fold>
              <Facts
                rows={[
                  ["Địa chỉ mạng", d.ip || "Chưa rõ"],
                  ["Mã thiết bị", d.deviceId],
                  d.appBuild ? ["Số bản dựng", d.appBuild] : null,
                ]}
              />
            </Fold>

            <Box sx={{ mt: 3, pb: 2 }}>
              <Button
                color="error"
                variant="outlined"
                startIcon={<DeleteOutlineIcon />}
                disabled={deleting}
                onClick={forget}
              >
                Xoá khỏi danh sách
              </Button>
            </Box>
          </>
        ) : null}
      </div>
    </Drawer>
  );
}
DeviceDrawer.propTypes = {
  id: PropTypes.string,
  onClose: PropTypes.func.isRequired,
  paused: PropTypes.bool,
  now: PropTypes.number.isRequired,
  fallback: PropTypes.object,
};

/* ───────── trang ───────── */

export default function StudioDevicesPage() {
  const [status, setStatus] = React.useState("all");
  const [keyword, setKeyword] = React.useState("");
  const [q, setQ] = React.useState("");
  const [paused, setPaused] = React.useState(false);
  const [openId, setOpenId] = React.useState(null);
  const now = useNow(1000);

  React.useEffect(() => {
    const t = setTimeout(() => setQ(keyword.trim()), 350);
    return () => clearTimeout(t);
  }, [keyword]);

  const { data, error, isFetching, isError, refetch, fulfilledTimeStamp } = useGetStudioDevicesQuery(
    { status, q },
    { pollingInterval: paused ? 0 : POLL_MS, refetchOnFocus: true }
  );
  const items = data?.items || [];
  const sum = data?.summary || { total: 0, online: 0, unstable: 0, offline: 0, live: 0, warnings: 0 };
  const offsetMs = data?.serverTime && fulfilledTimeStamp ? Date.parse(data.serverTime) - fulfilledTimeStamp : 0;
  const updatedAgo = fulfilledTimeStamp ? Math.max(0, Math.round((now - fulfilledTimeStamp) / 1000)) : null;

  const drops = items.filter((d) => d.suspectDrop);
  const filtering = Boolean(q || status !== "all");
  const clear = () => {
    setKeyword("");
    setStatus("all");
  };

  let health = null;
  if (drops.length) {
    health = (
      <Health
        tone="bad"
        title={`${drops.length} máy có thể đã mất kết nối giữa buổi phát`}
        text={`${drops
          .map((d) => d.deviceName || "Thiết bị")
          .join(", ")}. Nhờ người ở sân kiểm tra máy và mạng.`}
        action={
          <Button variant="outlined" color="inherit" onClick={() => setOpenId(drops[0].id)}>
            Xem máy này
          </Button>
        }
      />
    );
  } else if (sum.warnings) {
    health = (
      <Health
        tone="warn"
        title={`${sum.warnings} máy có cảnh báo`}
        text="Lý do ghi ngay dưới trạng thái của từng máy."
      />
    );
  } else if (sum.online || sum.unstable) {
    health = (
      <Health
        tone="good"
        title={sum.live ? `${sum.live} máy đang phát, không có cảnh báo` : "Các máy đang kết nối đều ổn"}
      />
    );
  } else if (sum.total) {
    health = (
      <Health
        tone="info"
        title="Không có máy nào đang mở Studio"
        text="Máy tự hiện là Đang kết nối khi mở Pickletour Studio và đăng nhập."
      />
    );
  }

  let body;
  if (isError && !data) {
    body = (
      <div className="kit-card-body">
        <LoadError error={error} what="danh sách thiết bị" onRetry={refetch} />
      </div>
    );
  } else if (!data) {
    body = <LoadingRows />;
  } else if (!items.length) {
    body = (
      <Empty
        icon={filtering ? "search_off" : "devices"}
        title={filtering ? "Không có máy nào khớp" : "Chưa có máy nào"}
        text={
          filtering
            ? "Thử gõ ngắn hơn hoặc bỏ bớt điều kiện lọc."
            : "Máy tự hiện ở đây khi mở Pickletour Studio và đăng nhập tài khoản PickleTour."
        }
        action={
          filtering ? (
            <Button variant="outlined" onClick={clear}>
              Xoá lọc
            </Button>
          ) : null
        }
      />
    );
  } else {
    body = (
      <ul className="kit-list">
        {[...items]
          .sort((x, y) => Number(Boolean(y.suspectDrop)) - Number(Boolean(x.suspectDrop)))
          .map((d) => (
            <DeviceRow key={d.id} d={d} now={now} offsetMs={offsetMs} onOpen={setOpenId} />
          ))}
      </ul>
    );
  }

  return (
    <DashboardLayout>
      <DashboardNavbar />
      <PageTop
        desc="Các máy tính, điện thoại đang chạy Pickletour Studio ở sân: còn kết nối không, đang phát không, pin và mạng thế nào."
        actions={
          <>
            <span className="kit-sub">
              {paused
                ? "Đã tạm dừng cập nhật"
                : `Tự cập nhật${updatedAgo != null ? `, ${agoText(updatedAgo)}` : ""}`}
            </span>
            <Button variant="outlined" color="inherit" onClick={() => setPaused((v) => !v)}>
              {paused ? "Tiếp tục cập nhật" : "Tạm dừng"}
            </Button>
            <Button variant="outlined" color="inherit" onClick={refetch} disabled={isFetching}>
              Tải lại
            </Button>
          </>
        }
      />
      <div className="kit-stack sdv-page">
        {health}
        <Stats
          items={[
            { label: "Tổng số máy", value: nf(sum.total) },
            {
              label: "Đang kết nối",
              value: nf(sum.online),
              note: sum.unstable ? `${sum.unstable} máy chập chờn` : undefined,
            },
            { label: "Đang phát", value: nf(sum.live), tone: sum.live ? "good" : undefined },
            { label: "Có cảnh báo", value: nf(sum.warnings), tone: sum.warnings ? "warn" : undefined },
          ]}
        />
        <FilterBar onClear={filtering ? clear : undefined}>
          <SearchBox value={keyword} onChange={setKeyword} placeholder="Tìm tên máy, tài khoản" />
          <Segments
            label="Lọc theo kết nối"
            value={status}
            onChange={setStatus}
            options={[
              { value: "all", label: "Tất cả", count: sum.total },
              { value: "online", label: "Đang kết nối", count: sum.online },
              { value: "unstable", label: "Chập chờn", count: sum.unstable },
              { value: "offline", label: "Mất kết nối", count: sum.offline },
            ]}
          />
        </FilterBar>
        {isError && data ? (
          <Alert severity="warning">Chưa tải được số liệu mới, đang hiện số liệu cũ.</Alert>
        ) : null}
        <Section flush className="tl-card">
          {body}
        </Section>
      </div>
      <Footer />
      <DeviceDrawer
        id={openId}
        onClose={() => setOpenId(null)}
        paused={paused}
        now={now}
        fallback={items.find((x) => x.id === openId) || null}
      />
    </DashboardLayout>
  );
}
