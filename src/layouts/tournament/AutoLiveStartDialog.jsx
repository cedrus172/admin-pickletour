// Hộp thoại bắt đầu phát trực tiếp cho một sân: chọn nguồn hình, kênh phát, vị trí chữ trên hình.
/* global process */
/* eslint-disable react/prop-types */
import { useEffect, useMemo, useRef, useState } from "react";
import Icon from "@mui/material/Icon";
import { toast } from "react-toastify";

import {
  Alert,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  TextField,
} from "dreamspos/ui";
import { Fold, Segments, SwitchRow, confirmDialog } from "dreamspos/kit";
import {
  useCreateRtspSourceMutation,
  useDeleteRtspSourceMutation,
  useGetVenueDahuaQuery,
  useListAdminFbPagesQuery,
  useListAvailableCamsQuery,
  useListRtspSourcesQuery,
  useSetVenueDahuaMutation,
  useStartAutoLiveMutation,
  useUpdateRtspSourceMutation,
} from "slices/tournamentAutoLiveApiSlice";
import { useListVenuesAdminQuery } from "slices/venueAdminApiSlice";
import {
  Choice,
  DEFAULT_LAYOUT,
  LayoutPicker,
  SecretInput,
  TRANSPORTS,
  hasSecret,
} from "./liveParts";

export const DEST_LABEL = { fb: "Facebook", youtube: "YouTube", rtmp: "Kênh khác" };
const errorText = (e, fallback) => e?.data?.message || e?.error || fallback;

/* ── Camera Imou đã gắn vào sân ── */
function CamPicker({ deviceId, onChange }) {
  const { data: cams = [], isLoading, error, refetch } = useListAvailableCamsQuery();
  const items = useMemo(
    () =>
      [...cams].sort(
        (a, b) =>
          (a.venueName || "").localeCompare(b.venueName || "") ||
          (a.courtName || "").localeCompare(b.courtName || "") ||
          (a.camName || "").localeCompare(b.camName || "")
      ),
    [cams]
  );
  if (error) {
    return (
      <Alert
        severity="error"
        action={
          <Button size="small" onClick={refetch}>
            Tải lại
          </Button>
        }
      >
        Chưa tải được danh sách camera. {errorText(error, "")}
      </Alert>
    );
  }
  if (!isLoading && !items.length) {
    return (
      <Alert severity="warning">
        Chưa có camera Imou nào gắn vào sân. Chủ sân cần đăng nhập Imou trong ứng dụng PickleTour
        rồi gắn camera vào sân.
      </Alert>
    );
  }
  return (
    <Choice
      label="Camera"
      value={deviceId}
      disabled={isLoading}
      hint={isLoading ? "Đang tải danh sách camera" : undefined}
      onChange={(id) =>
        onChange(
          id,
          items.find((c) => c.deviceId === id)
        )
      }
      options={items.map((c) => ({
        value: c.deviceId,
        label: `${c.venueName}, ${c.courtName}: ${c.camName}`,
      }))}
    />
  );
}

/* ── Đầu thu Dahua lấy hình từ xa bằng số sê-ri và mật khẩu (mật khẩu mã hoá ở máy chủ) ── */
function DahuaSourcePicker({ venueId, channel, onChange }) {
  const { data: venuesRes, isLoading: loadingVenues } = useListVenuesAdminQuery({ limit: 200 });
  const venues =
    venuesRes?.venues ||
    venuesRes?.data ||
    venuesRes?.items ||
    (Array.isArray(venuesRes) ? venuesRes : []);
  const { data: dahua } = useGetVenueDahuaQuery(venueId, { skip: !venueId });
  const [setVenueDahua, { isLoading: saving }] = useSetVenueDahuaMutation();
  const [form, setForm] = useState({
    serial: "",
    username: "admin",
    password: "",
    channels: 8,
    directHost: "",
  });
  const [err, setErr] = useState("");
  const setF = (patch) => setForm((f) => ({ ...f, ...patch }));

  useEffect(() => {
    if (!dahua) return;
    setF({
      serial: dahua.serial || "",
      username: dahua.username || "admin",
      channels: dahua.channels || 8,
      directHost: dahua.directHost || "",
      password: "", // không bao giờ hiện lại mật khẩu cũ
    });
  }, [dahua]);

  const channelCount = Math.max(1, Number(dahua?.channels || form.channels || 8));
  const saveCfg = async () => {
    setErr("");
    if (!form.serial.trim()) {
      setErr("Chưa nhập số sê-ri của đầu thu.");
      return;
    }
    try {
      await setVenueDahua({
        venueId,
        serial: form.serial.trim(),
        username: form.username.trim() || "admin",
        password: form.password || undefined,
        channels: Number(form.channels) || 8,
        directHost: (form.directHost || "").trim(),
      }).unwrap();
      toast.success("Đã lưu thông tin đầu thu");
      setF({ password: "" });
    } catch (e) {
      setErr(`Chưa lưu được thông tin đầu thu. ${errorText(e, "")}`);
    }
  };

  return (
    <>
      <div className="al-two">
        <Choice
          label="Sân có đầu thu"
          value={venueId || ""}
          disabled={loadingVenues}
          onChange={(id) => onChange(id, channel)}
          options={venues.map((v) => ({ value: v._id, label: v.name }))}
        />
        {venueId && dahua?.hasPassword ? (
          <Choice
            label="Camera trên đầu thu"
            value={channel || 1}
            onChange={(n) => onChange(venueId, Number(n))}
            options={Array.from({ length: channelCount }, (_, i) => ({
              value: i + 1,
              label: `Kênh ${i + 1}`,
            }))}
          />
        ) : null}
      </div>
      {venueId && dahua && !dahua.hasPassword ? (
        <Alert severity="warning">
          Sân này chưa khai báo đầu thu. Mở phần Thông tin đầu thu bên dưới để nhập.
        </Alert>
      ) : null}
      {venueId ? (
        <Fold title="Thông tin đầu thu">
          <div className="al-form">
            <p className="kit-sub" style={{ margin: 0 }}>
              Máy chủ lấy hình từ xa bằng số sê-ri và mật khẩu, không cần mở cổng mạng. Đầu thu chỉ
              cho xem một camera một lúc theo cách này.
            </p>
            <div className="al-two">
              <TextField
                size="small"
                fullWidth
                label="Số sê-ri đầu thu"
                value={form.serial}
                onChange={(e) => setF({ serial: e.target.value })}
              />
              <TextField
                size="small"
                fullWidth
                type="number"
                label="Số kênh camera"
                value={form.channels}
                onChange={(e) => setF({ channels: e.target.value })}
              />
              <TextField
                size="small"
                fullWidth
                label="Tài khoản"
                value={form.username}
                onChange={(e) => setF({ username: e.target.value })}
              />
              <SecretInput
                label="Mật khẩu"
                value={form.password}
                onChange={(password) => setF({ password })}
                hint={dahua?.hasPassword ? "Đã có. Để trống thì giữ mật khẩu cũ." : undefined}
              />
            </div>
            <TextField
              size="small"
              fullWidth
              label="Địa chỉ trực tiếp của đầu thu (nên có)"
              placeholder="192.168.1.10:554"
              value={form.directHost}
              onChange={(e) => setF({ directHost: e.target.value })}
              helperText="Có địa chỉ này thì hình nét và ổn định hơn. Cần mở cổng 554 trên bộ định tuyến, hoặc máy chủ cùng mạng với đầu thu."
            />
            {err ? <Alert severity="error">{err}</Alert> : null}
            <div>
              <Button variant="outlined" color="inherit" onClick={saveCfg} disabled={saving}>
                {saving ? "Đang lưu" : "Lưu thông tin đầu thu"}
              </Button>
            </div>
          </div>
        </Fold>
      ) : null}
    </>
  );
}

/* ── Ảnh xem thử từ đầu thu: lấy một khung hình, 2,5 giây làm mới một lần ── */
function DahuaSnapshotPreview({ venueId, channel, subtype, fill }) {
  const [src, setSrc] = useState("");
  const [err, setErr] = useState("");
  const havingFrame = useRef(false);
  const prevUrl = useRef("");
  useEffect(() => {
    let alive = true;
    let timer;
    havingFrame.current = false;
    setSrc("");
    setErr("");
    const base = String(process.env.REACT_APP_API_URL || "").replace(/\/$/, "");
    let token = "";
    try {
      token = JSON.parse(localStorage.getItem("userInfo") || "{}")?.token || "";
    } catch {
      token = "";
    }
    const tick = async () => {
      try {
        const res = await fetch(
          `${base}/tournament-auto-live/dahua-snapshot?venueId=${venueId}&channel=${channel}&subtype=${subtype}&_=${Date.now()}`,
          { headers: token ? { authorization: `Bearer ${token}` } : {} }
        );
        if (!alive) return;
        if (res.ok) {
          const blob = await res.blob();
          if (!alive) return;
          const url = URL.createObjectURL(blob);
          if (prevUrl.current) URL.revokeObjectURL(prevUrl.current);
          prevUrl.current = url;
          havingFrame.current = true;
          setSrc(url);
          setErr("");
        } else if (!havingFrame.current) {
          const body = await res.json().catch(() => null);
          if (alive) setErr(body?.message || "Đang chờ camera, nguồn chưa sẵn sàng.");
        }
      } catch {
        if (alive && !havingFrame.current) setErr("Chưa lấy được hình xem thử.");
      } finally {
        if (alive) timer = setTimeout(tick, 2500);
      }
    };
    tick();
    return () => {
      alive = false;
      clearTimeout(timer);
      if (prevUrl.current) URL.revokeObjectURL(prevUrl.current);
    };
  }, [venueId, channel, subtype]);

  return (
    <div className="al-shot">
      {src ? (
        <img
          src={src}
          alt="Hình xem thử từ camera"
          style={{ objectFit: fill ? "cover" : "contain" }}
        />
      ) : null}
      {!src || err ? <p>{err || "Đang lấy hình từ camera"}</p> : null}
    </div>
  );
}

export default function AutoLiveStartDialog({ tournamentId, court, onClose }) {
  const [srcType, setSrcType] = useState("imou"); // imou | dahua | url
  const [deviceId, setDeviceId] = useState("");
  const [venueId, setVenueId] = useState("");
  const [layout, setLayout] = useState(DEFAULT_LAYOUT);
  const [perMatchLive, setPerMatchLive] = useState(false);
  const [err, setErr] = useState("");

  const [adv, setAdv] = useState({
    resolutionH: 1080,
    fps: 0,
    videoBitrateKbps: 4500,
    audioBitrateKbps: 128,
    encoder: "auto",
  });
  const setA = (key) => (value) => setAdv((a) => ({ ...a, [key]: value }));
  const [imouStreamId, setImouStreamId] = useState("0");
  const [imouAudio, setImouAudio] = useState("0");
  const [resyncSec, setResyncSec] = useState(600);
  const [dahuaChannel, setDahuaChannel] = useState(1);
  // Mặc định luồng phụ: lấy hình từ xa băng thông thấp, luồng chính hay đứt sau khoảng một phút
  const [dahuaSubtype, setDahuaSubtype] = useState(1);
  const [dahuaPreview, setDahuaPreview] = useState(false);
  const [dahuaFill, setDahuaFill] = useState(true);

  /* Kênh phát */
  const [destinations, setDestinations] = useState([]);
  const [dtype, setDtype] = useState("fb");
  const [durl, setDurl] = useState("");
  const [dkey, setDkey] = useState("");
  const [ytKey, setYtKey] = useState("");
  const [selectedFbPage, setSelectedFbPage] = useState("");
  const { data: fbPages = [] } = useListAdminFbPagesQuery();
  const [startAutoLive, { isLoading }] = useStartAutoLiveMutation();

  /* Đường dẫn đã lưu */
  const { data: rtspSources = [], refetch: refetchRtsp } = useListRtspSourcesQuery();
  const [createRtspSource, { isLoading: savingRtsp }] = useCreateRtspSourceMutation();
  const [updateRtspSource] = useUpdateRtspSourceMutation();
  const [deleteRtspSource] = useDeleteRtspSourceMutation();
  const [sourceUrl, setSourceUrl] = useState("");
  const [rtspTransport, setRtspTransport] = useState("tcp");
  const [savedSrcId, setSavedSrcId] = useState("");
  const [saveOpen, setSaveOpen] = useState(false);
  const [saveLabel, setSaveLabel] = useState("");
  const savedSource = rtspSources.find((x) => x._id === savedSrcId);

  const applyRtspSource = (id) => {
    setSavedSrcId(id);
    const s = rtspSources.find((x) => x._id === id);
    if (!s) return;
    setSourceUrl(s.url || "");
    setRtspTransport(s.transport || "tcp");
    if (s.layout) {
      setLayout({
        scoreboard: s.layout.scoreboard,
        brand: s.layout.brand,
        sponsor: s.layout.sponsor,
      });
    }
  };
  const doSaveRtsp = async () => {
    setErr("");
    const label = saveLabel.trim();
    if (!label) {
      setErr("Chưa đặt tên cho nguồn video.");
      return;
    }
    const body = { label, url: sourceUrl.trim(), transport: rtspTransport, layout };
    try {
      if (savedSrcId) await updateRtspSource({ id: savedSrcId, ...body }).unwrap();
      else {
        const created = await createRtspSource(body).unwrap();
        if (created?._id) setSavedSrcId(created._id);
      }
      setSaveOpen(false);
      setSaveLabel("");
      refetchRtsp();
      toast.success("Đã lưu nguồn video");
    } catch (e) {
      setErr(`Chưa lưu được nguồn video. ${errorText(e, "")}`);
    }
  };
  const doDeleteRtsp = async () => {
    if (!savedSrcId) return;
    const ok = await confirmDialog({
      title: "Xoá nguồn video đã lưu?",
      text: `"${
        savedSource?.label || ""
      }" sẽ mất khỏi danh sách dùng chung và không khôi phục được.`,
      confirm: "Xoá nguồn",
      danger: true,
    });
    if (!ok) return;
    try {
      await deleteRtspSource(savedSrcId).unwrap();
      setSavedSrcId("");
      refetchRtsp();
      toast.success("Đã xoá nguồn video");
    } catch (e) {
      setErr(`Chưa xoá được nguồn video. ${errorText(e, "")}`);
    }
  };

  const addDest = () => {
    setErr("");
    if (dtype === "fb") {
      const page = fbPages.find((p) => p.pageId === selectedFbPage);
      if (!page) {
        setErr("Chưa chọn trang Facebook để thêm.");
        return;
      }
      setDestinations((d) => [
        ...d,
        {
          type: "fb",
          label: page.pageName,
          pageId: page.pageId,
          pageName: page.pageName,
          streamUrl: "", // máy chủ điền sau khi tạo buổi phát
        },
      ]);
      return;
    }
    if (dtype === "youtube") {
      // Có khoá thì dùng khoá, để trống thì máy chủ tự tạo buổi phát bằng tài khoản đã kết nối
      setDestinations((d) => [
        ...d,
        ytKey.trim()
          ? {
              type: "youtube",
              label: "YouTube",
              streamUrl: "rtmp://a.rtmp.youtube.com/live2",
              streamKey: ytKey.trim(),
            }
          : { type: "youtube", label: "YouTube (tự tạo qua API)" },
      ]);
      setYtKey("");
      return;
    }
    if (!durl) {
      setErr("Chưa nhập địa chỉ RTMP của kênh.");
      return;
    }
    setDestinations((d) => [
      ...d,
      { type: dtype, label: dtype.toUpperCase(), streamUrl: durl, streamKey: dkey },
    ]);
    setDurl("");
    setDkey("");
  };

  const submit = async () => {
    setErr("");
    if (srcType === "imou" && !deviceId) return setErr("Chưa chọn camera.");
    if (srcType === "dahua" && !venueId) return setErr("Chưa chọn sân có đầu thu.");
    if (srcType === "url" && !sourceUrl.trim()) return setErr("Chưa nhập đường dẫn nguồn video.");
    if (destinations.length === 0) {
      return setErr("Chưa có kênh phát nào. Chọn kênh rồi bấm Thêm kênh.");
    }
    const advanced = {
      resolutionH: Number(adv.resolutionH) || 1080,
      fps: Number(adv.fps) || 0,
      videoBitrateKbps: Number(adv.videoBitrateKbps) || 4500,
      audioBitrateKbps: Number(adv.audioBitrateKbps) || 128,
      encoder: adv.encoder || "auto",
      ...(srcType === "imou" ? { imouStreamId, imouAudio, resyncSec: Number(resyncSec) || 0 } : {}),
      ...(srcType === "dahua" ? { fillScreen: dahuaFill } : {}),
    };
    try {
      await startAutoLive({
        tournamentId,
        courtStationId: court._id,
        imouDeviceId: srcType === "imou" ? deviceId : "",
        venueId: srcType === "imou" || srcType === "dahua" ? venueId : "",
        sourceUrl: srcType === "url" ? sourceUrl.trim() : "",
        rtspTransport: srcType === "url" ? rtspTransport : undefined,
        dahuaP2p:
          srcType === "dahua"
            ? { channel: Number(dahuaChannel) || 1, subtype: Number(dahuaSubtype) }
            : undefined,
        destinations,
        layout,
        advanced,
        perMatchLive,
      }).unwrap();
      toast.success(`Đang mở buổi phát cho ${court.label || court.name}`);
      onClose();
    } catch (e) {
      setErr(`Chưa bắt đầu phát được. ${errorText(e, String(e))}`);
    }
    return undefined;
  };

  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="md">
      <DialogTitle>Phát trực tiếp {court.label || court.name}</DialogTitle>
      <DialogContent>
        <div className="al-form">
          <h6>1. Hình lấy từ đâu</h6>
          <div>
            <Segments
              label="Nguồn hình"
              value={srcType}
              onChange={setSrcType}
              options={[
                { value: "imou", label: "Camera Imou" },
                { value: "dahua", label: "Đầu thu Dahua" },
                { value: "url", label: "Đường dẫn" },
              ]}
            />
          </div>

          {srcType === "imou" ? (
            <>
              <CamPicker
                deviceId={deviceId}
                onChange={(id, cam) => {
                  setDeviceId(id);
                  setVenueId(cam?.venueId || "");
                }}
              />
              <div className="al-two">
                <Choice
                  label="Chất lượng hình"
                  value={imouStreamId}
                  onChange={setImouStreamId}
                  options={[
                    { value: "0", label: "Nét, nặng" },
                    { value: "1", label: "Nhẹ, ít trễ" },
                  ]}
                />
                <Choice
                  label="Tiếng từ camera"
                  value={imouAudio}
                  onChange={setImouAudio}
                  options={[
                    { value: "0", label: "Tắt (nên dùng)" },
                    { value: "1", label: "Bật" },
                  ]}
                />
                <Choice
                  label="Tự bắt kịp hình mới"
                  value={resyncSec}
                  onChange={setResyncSec}
                  hint="Bỏ phần hình bị trễ dồn lại."
                  options={[
                    { value: 0, label: "Tắt" },
                    { value: 300, label: "Mỗi 5 phút" },
                    { value: 600, label: "Mỗi 10 phút" },
                    { value: 900, label: "Mỗi 15 phút" },
                  ]}
                />
              </div>
            </>
          ) : null}

          {srcType === "dahua" ? (
            <>
              <DahuaSourcePicker
                venueId={venueId}
                channel={dahuaChannel}
                onChange={(vid, ch) => {
                  setVenueId(vid);
                  setDahuaChannel(ch || 1);
                }}
              />
              <Choice
                label="Chất lượng hình"
                value={dahuaSubtype}
                onChange={setDahuaSubtype}
                hint="Lấy hình từ xa mà chọn bản nét thì thường giật sau khoảng một phút."
                options={[
                  { value: 1, label: "Nhẹ, ổn định (nên dùng khi lấy từ xa)" },
                  { value: 0, label: "Nét, nặng (chỉ khi cùng mạng hoặc có địa chỉ trực tiếp)" },
                ]}
              />
              <SwitchRow
                label="Phủ kín khung hình"
                hint="Cắt bớt viền để hình không có hai dải đen hai bên."
                checked={dahuaFill}
                onChange={setDahuaFill}
              />
              <div>
                <Button
                  variant="outlined"
                  color="inherit"
                  disabled={!venueId}
                  startIcon={<Icon>{dahuaPreview ? "visibility_off" : "visibility"}</Icon>}
                  onClick={() => setDahuaPreview((v) => !v)}
                >
                  {dahuaPreview ? "Ẩn hình xem thử" : "Xem thử camera"}
                </Button>
              </div>
              {dahuaPreview && venueId ? (
                <DahuaSnapshotPreview
                  venueId={venueId}
                  channel={dahuaChannel}
                  subtype={dahuaSubtype}
                  fill={dahuaFill}
                />
              ) : null}
            </>
          ) : null}

          {srcType === "url" ? (
            <>
              {rtspSources.length ? (
                <Choice
                  label="Nguồn đã lưu"
                  value={savedSrcId}
                  onChange={applyRtspSource}
                  hint="Chọn nguồn đã lưu thì vị trí chữ trên hình cũng được điền theo."
                  options={[
                    { value: "", label: "Tự nhập đường dẫn" },
                    ...rtspSources.map((s) => ({ value: s._id, label: s.label })),
                  ]}
                />
              ) : null}
              <SecretInput
                label="Đường dẫn video"
                placeholder="rtsp://… hoặc https://…/index.m3u8"
                value={sourceUrl}
                onChange={setSourceUrl}
                plain={!hasSecret(sourceUrl)}
                hint="Nhận RTSP, HLS và RTMP. Camera cùng mạng với máy chủ cho hình mượt nhất."
              />
              <Choice
                label="Cách truyền RTSP"
                value={rtspTransport}
                onChange={setRtspTransport}
                hint='Đổi sang UDP khi đầu thu báo lỗi "461 Unsupported Transport".'
                options={TRANSPORTS}
              />
              {saveOpen ? (
                <div className="al-two" style={{ alignItems: "end" }}>
                  <TextField
                    size="small"
                    fullWidth
                    autoFocus
                    label="Tên nguồn"
                    placeholder="Lã Vọng - Sân 1"
                    value={saveLabel}
                    onChange={(e) => setSaveLabel(e.target.value)}
                  />
                  <div className="kit-row">
                    <Button variant="outlined" disabled={savingRtsp} onClick={doSaveRtsp}>
                      Lưu nguồn
                    </Button>
                    <Button
                      variant="outlined"
                      color="inherit"
                      onClick={() => {
                        setSaveOpen(false);
                        setSaveLabel("");
                      }}
                    >
                      Huỷ
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="kit-row">
                  <Button
                    variant="outlined"
                    color="inherit"
                    disabled={!sourceUrl.trim()}
                    onClick={() => {
                      setSaveLabel(savedSource?.label || "");
                      setSaveOpen(true);
                    }}
                  >
                    {savedSrcId ? "Cập nhật nguồn đã lưu" : "Lưu để dùng lại"}
                  </Button>
                  {savedSrcId ? (
                    <Button color="error" onClick={doDeleteRtsp}>
                      Xoá nguồn đã lưu
                    </Button>
                  ) : null}
                </div>
              )}
            </>
          ) : null}

          <h6>2. Phát lên kênh nào</h6>
          {destinations.length ? (
            <div className="al-dest" style={{ margin: 0 }}>
              {destinations.map((d, i) => (
                // eslint-disable-next-line react/no-array-index-key
                <span key={i}>
                  {DEST_LABEL[d.type] || d.type}
                  {d.type === "fb" ? `: ${d.label}` : null}
                  {d.type === "youtube"
                    ? d.streamKey
                      ? ": khoá tự nhập"
                      : ": tự tạo buổi phát"
                    : null}
                  <button
                    type="button"
                    aria-label={`Bỏ kênh ${DEST_LABEL[d.type] || d.type}`}
                    onClick={() => setDestinations((arr) => arr.filter((_, j) => j !== i))}
                  >
                    <Icon fontSize="small">close</Icon>
                  </button>
                </span>
              ))}
            </div>
          ) : (
            <p className="kit-sub" style={{ margin: 0 }}>
              Chưa có kênh nào. Thêm được nhiều kênh, hình sẽ phát cùng lúc.
            </p>
          )}
          <div>
            <Segments
              label="Loại kênh"
              value={dtype}
              onChange={setDtype}
              options={[
                { value: "fb", label: "Facebook" },
                { value: "youtube", label: "YouTube" },
                { value: "rtmp", label: "Kênh khác (RTMP)" },
              ]}
            />
          </div>
          {dtype === "fb" ? (
            <Choice
              label="Trang Facebook"
              value={selectedFbPage}
              onChange={setSelectedFbPage}
              hint={fbPages.length ? undefined : "Chưa có trang Facebook nào được kết nối."}
              options={fbPages.map((p) => ({ value: p.pageId, label: p.pageName }))}
            />
          ) : null}
          {dtype === "youtube" ? (
            <SecretInput
              label="Khoá luồng YouTube (không bắt buộc)"
              value={ytKey}
              onChange={setYtKey}
              hint="Để trống thì hệ thống tự tạo buổi phát bằng tài khoản YouTube đã kết nối."
            />
          ) : null}
          {dtype === "rtmp" ? (
            <div className="al-two">
              <TextField
                size="small"
                fullWidth
                label="Địa chỉ RTMP"
                placeholder="rtmp://…"
                value={durl}
                onChange={(e) => setDurl(e.target.value)}
              />
              <SecretInput label="Khoá luồng" value={dkey} onChange={setDkey} />
            </div>
          ) : null}
          <div>
            <Button variant="outlined" startIcon={<Icon>add</Icon>} onClick={addDest}>
              Thêm kênh
            </Button>
          </div>
          <SwitchRow
            label="Mỗi trận một buổi phát riêng"
            hint={
              perMatchLive
                ? "Hết trận thì kết thúc buổi phát cũ và tạo buổi mới, gián đoạn vài giây khi chuyển trận."
                : "Đang tắt: mọi trận nằm trong một buổi phát liên tục (nên dùng)."
            }
            checked={perMatchLive}
            onChange={setPerMatchLive}
          />

          <h6>3. Chữ và logo trên hình</h6>
          <LayoutPicker layout={layout} onChange={setLayout} />

          <Fold title="Chất lượng phát và máy nén hình">
            <div className="al-two">
              <Choice
                label="Độ phân giải"
                value={adv.resolutionH}
                onChange={setA("resolutionH")}
                options={[1080, 720, 480].map((n) => ({ value: n, label: `${n}p` }))}
              />
              <Choice
                label="Khung hình mỗi giây"
                value={adv.fps}
                onChange={setA("fps")}
                options={[
                  { value: 0, label: "Theo camera" },
                  ...[30, 25, 20, 15].map((n) => ({ value: n, label: String(n) })),
                ]}
              />
              <Choice
                label="Bộ nén hình"
                value={adv.encoder}
                onChange={setA("encoder")}
                options={[
                  { value: "auto", label: "Tự chọn, ưu tiên card đồ hoạ" },
                  { value: "x264", label: "x264 (bộ xử lý)" },
                  { value: "nvenc", label: "NVIDIA NVENC" },
                  { value: "videotoolbox", label: "Apple VideoToolbox" },
                  { value: "qsv", label: "Intel QuickSync" },
                ]}
              />
              <TextField
                size="small"
                fullWidth
                type="number"
                label="Tốc độ hình (kbps)"
                value={adv.videoBitrateKbps}
                onChange={(e) => setA("videoBitrateKbps")(e.target.value)}
                helperText="Mạng yếu 2000 đến 3000, mạng khoẻ 5000 đến 8000."
              />
              <Choice
                label="Tốc độ tiếng (kbps)"
                value={adv.audioBitrateKbps}
                onChange={setA("audioBitrateKbps")}
                options={[64, 96, 128, 160].map((n) => ({ value: n, label: String(n) }))}
              />
            </div>
          </Fold>
        </div>
      </DialogContent>
      {err ? (
        <Alert severity="error" sx={{ mx: 2.5, mb: 1.5 }}>
          {err}
        </Alert>
      ) : null}
      <DialogActions>
        <Button variant="outlined" color="inherit" onClick={onClose}>
          Huỷ
        </Button>
        <Button variant="contained" onClick={submit} disabled={isLoading}>
          {isLoading ? "Đang bắt đầu" : "Bắt đầu phát"}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
