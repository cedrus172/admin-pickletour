// Cắt Cam Sân (PickClip): bật cho từng sân, chọn camera được cắt và cấp quyền cho người dùng.
/* eslint-disable react/prop-types */
import React, { useEffect, useState } from "react";
import Icon from "@mui/material/Icon";
import { toast } from "react-toastify";
import {
  Alert,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  MenuItem,
  TextField,
} from "dreamspos/ui";
import {
  Empty,
  FilterBar,
  Fold,
  MoreMenu,
  PageTop,
  SearchBox,
  Section,
  Segments,
  SwitchRow,
  Tag,
  confirmDialog,
} from "dreamspos/kit";
import DashboardLayout from "examples/LayoutContainers/DashboardLayout";
import DashboardNavbar from "examples/Navbars/DashboardNavbar";
import Footer from "examples/Footer";
import {
  useAdminCamClipVenuesQuery,
  useCreateCamClipVenueMutation,
  useCamClipGrantsQuery,
  useCamClipCamerasQuery,
  useCamClipPiQuery,
  useAddCamClipPiCameraMutation,
  useUpdateCamClipPiCameraMutation,
  useRemoveCamClipPiCameraMutation,
  useAddCamClipPiNvrMutation,
  useTestCamClipPiNvrMutation,
  useScanCamClipPiNvrMutation,
  useAddCamClipGrantMutation,
  useUpdateCamClipGrantMutation,
  useSetCamClipConfigMutation,
  useRemoveCamClipGrantMutation,
} from "slices/camClipApiSlice";
import { Health, LoadError, LoadingRows, errText } from "./liveShared";

const DURATIONS = [
  { label: "1 tuần", days: 7 },
  { label: "1 tháng", days: 30 },
  { label: "1 năm", days: 365 },
  { label: "Không giới hạn", days: 0 },
];

function expiryLabel(expiresAt, expired) {
  if (expired) return "Hết hạn";
  if (!expiresAt) return "Không giới hạn";
  const ms = new Date(expiresAt).getTime() - Date.now();
  if (ms <= 0) return "Hết hạn";
  const h = Math.floor(ms / 3600000);
  if (h < 24) return `Còn ${h} giờ`;
  return `Còn ${Math.floor(h / 24)} ngày`;
}

const STREAMS = [
  { label: "Nét nhất", value: 0 },
  { label: "Nhẹ, mạng yếu vẫn xem được", value: 1 },
];
const VENDORS = [
  { value: "dahua", label: "Dahua" },
  { value: "hikvision", label: "Hikvision" },
];

/** Địa chỉ máy tại sân + đầu ghi: dùng chung cho Cài đặt sân và Thêm sân. */
function VenueFields({ v, set, hasPass }) {
  // Trang quản trị dạng https cần đăng nhập riêng (không phải mật khẩu đầu ghi)
  const needLogin = /^https:\/\//i.test(String(v.piAdminUrl || "").trim());
  return (
    <>
      <TextField
        fullWidth
        label="Địa chỉ xem video của sân"
        placeholder="https://tensan.pickletour.vn"
        value={v.piBaseUrl}
        onChange={(e) => set.setPiBaseUrl(e.target.value)}
        helperText="Địa chỉ công khai của máy đặt tại sân. Thiếu địa chỉ này thì sân không hiện trên ứng dụng."
      />
      <TextField
        fullWidth
        label="Địa chỉ quản trị camera"
        placeholder="http://100.x.x.x:9997 hoặc https://nvr.pickletour.vn/?nvr=1"
        value={v.piAdminUrl}
        onChange={(e) => set.setPiAdminUrl(e.target.value)}
        helperText="Cần có để thêm, sửa camera ngay tại đây. Thêm ?nvr=1 vào cuối để chỉ quản lý đầu ghi số 1."
      />
      {needLogin ? (
        <div className="lv-two">
          <TextField
            fullWidth
            label="Tài khoản trang quản trị"
            autoComplete="off"
            value={v.piAdminUser}
            onChange={(e) => set.setPiAdminUser(e.target.value)}
          />
          <TextField
            fullWidth
            type="password"
            autoComplete="new-password"
            label="Mật khẩu trang quản trị"
            value={v.piAdminPass}
            onChange={(e) => set.setPiAdminPass(e.target.value)}
            helperText={hasPass ? "Đã lưu mật khẩu. Để trống nếu không đổi." : ""}
          />
        </div>
      ) : null}
      <TextField
        select
        fullWidth
        label="Hãng đầu ghi"
        value={v.nvrVendor || "dahua"}
        onChange={(e) => set.setNvrVendor(e.target.value)}
        helperText={
          v.nvrVendor === "hikvision"
            ? "Người dùng chỉ ghi được hình đang diễn ra, không cắt lại được đoạn đã qua."
            : "Người dùng cắt được clip theo phút, tua lại và ghi hình đang diễn ra."
        }
      >
        {VENDORS.map((o) => (
          <MenuItem key={o.value} value={o.value}>
            {o.label}
          </MenuItem>
        ))}
      </TextField>
    </>
  );
}

const EMPTY_NVR = {
  name: "",
  host: "",
  user: "admin",
  password: "",
  vendor: "dahua",
  channels: 16,
  rtspPort: 554,
  webPort: 80,
};

/** Camera của sân, lưu trên máy đặt tại sân. */
function CameraSection({ venueId, piAdminUrl, nvrVendor, onSetup }) {
  const { data, isFetching, error, refetch } = useCamClipPiQuery(venueId, { skip: !piAdminUrl });
  const [addCamera, { isLoading: adding }] = useAddCamClipPiCameraMutation();
  const [updateCamera, { isLoading: updating }] = useUpdateCamClipPiCameraMutation();
  const [removeCamera] = useRemoveCamClipPiCameraMutation();
  const [addNvr, { isLoading: addingNvr }] = useAddCamClipPiNvrMutation();
  const [testNvr, { isLoading: testing }] = useTestCamClipPiNvrMutation();
  const [scanNvr, { isLoading: scanning }] = useScanCamClipPiNvrMutation();

  const cameras = data?.cameras || [];
  const nvrs = data?.nvrs || [];
  const nvrScoped = Boolean(data?.nvrScoped);

  const [editingId, setEditingId] = useState(null);
  const [nvrId, setNvrId] = useState("");
  const [channel, setChannel] = useState("");
  const [name, setName] = useState("");
  const [subtype, setSubtype] = useState(0);
  const [description, setDescription] = useState("");
  const [scanned, setScanned] = useState(null); // kênh quét được trên đầu ghi
  const [formOpen, setFormOpen] = useState(false);
  const [showNvrForm, setShowNvrForm] = useState(false);
  const freshNvr = () => ({ ...EMPTY_NVR, vendor: nvrVendor === "hikvision" ? "hikvision" : "dahua" });
  const [nvr, setNvr] = useState(freshNvr);

  // Chỉ có một đầu ghi thì chọn sẵn.
  useEffect(() => {
    if (!nvrId && nvrs.length === 1) setNvrId(nvrs[0].id);
  }, [nvrs, nvrId]);

  const resetForm = () => {
    setFormOpen(false); setScanned(null); setEditingId(null); setChannel(""); setName(""); setSubtype(0); setDescription("");
  };
  const startEdit = (c) => {
    setFormOpen(true); setEditingId(c.id); setNvrId(c.nvrId); setChannel(String(c.channel)); setName(c.name);
    setSubtype(c.subtype); setDescription(c.description || "");
  };

  const onSubmit = async () => {
    if (!nvrId) return toast.warn("Chọn đầu ghi");
    if (!(Number(channel) >= 1)) return toast.warn("Nhập số kênh trên đầu ghi (từ 1)");
    if (!name.trim()) return toast.warn("Nhập tên camera, ví dụ: Sân 4");
    const body = { channel: Number(channel), name: name.trim(), subtype, description: description.trim() };
    try {
      if (editingId) {
        await updateCamera({ venueId, cameraId: editingId, ...body }).unwrap();
        toast.success("Đã lưu camera");
      } else {
        await addCamera({ venueId, nvrId: Number(nvrId), ...body }).unwrap();
        toast.success("Đã thêm camera");
      }
      resetForm();
    } catch (e) {
      toast.error(e?.data?.message || "Không lưu được camera");
    }
  };
  const onRemove = async (c) => {
    const ok = await confirmDialog({
      title: `Gỡ camera "${c.name}"?`,
      text: "Người dùng không cắt được clip từ camera này nữa. Đầu ghi và video đang lưu không bị ảnh hưởng.",
      confirm: "Gỡ camera",
      danger: true,
    });
    if (!ok) return;
    try {
      await removeCamera({ venueId, cameraId: c.id }).unwrap();
      if (editingId === c.id) resetForm();
      toast.success("Đã gỡ camera");
    } catch (e) {
      toast.error(e?.data?.message || "Không gỡ được camera");
    }
  };
  const onTest = async () => {
    if (!nvrId) return toast.warn("Chọn đầu ghi");
    try {
      const r = await testNvr({ venueId, nvrId, channel: Number(channel) || 1 }).unwrap();
      if (r.ok) toast.success(`Kết nối được${r.detail ? `: ${r.detail}` : ""}`);
      else toast.error(`Chưa kết nối được${r.detail ? `: ${r.detail}` : ""}`);
    } catch (e) {
      toast.error(e?.data?.message || "Không thử được kết nối");
    }
  };
  const onScan = async () => {
    if (!nvrId) return toast.warn("Chọn đầu ghi");
    try {
      const r = await scanNvr({ venueId, nvrId }).unwrap();
      setScanned(r.channels || []);
      if (!r.channels?.length) toast.info("Đầu ghi không trả về kênh nào");
    } catch (e) {
      setScanned(null);
      toast.error("Không quét được kênh trên đầu ghi. Hãy nhập số kênh thủ công.");
    }
  };
  const onAddNvr = async () => {
    if (!nvr.name.trim() || !nvr.host.trim() || !nvr.user.trim() || !nvr.password) {
      return toast.warn("Nhập tên, địa chỉ IP, tài khoản và mật khẩu đầu ghi");
    }
    try {
      const r = await addNvr({ venueId, ...nvr, name: nvr.name.trim(), host: nvr.host.trim(), user: nvr.user.trim() }).unwrap();
      setNvr(freshNvr()); setShowNvrForm(false);
      if (r?.id) setNvrId(r.id);
      toast.success("Đã thêm đầu ghi");
    } catch (e) {
      toast.error(e?.data?.message || "Không thêm được đầu ghi");
    }
  };

  if (!piAdminUrl) {
    return (
      <Empty
        icon="videocam_off"
        title="Chưa quản lý được camera"
        text="Nhập Địa chỉ quản trị camera ở phần Cài đặt sân trước."
        action={
          <Button variant="outlined" onClick={onSetup}>
            Mở cài đặt sân
          </Button>
        }
      />
    );
  }
  if (isFetching && !data) return <LoadingRows rows={3} />;
  if (error)
    return <LoadError error={error} what="camera từ máy đặt tại sân" onRetry={refetch} />;

  const nvrField = (key, label, extra = {}) => (
    <TextField
      fullWidth
      label={label}
      value={nvr[key]}
      onChange={(e) =>
        setNvr({ ...nvr, [key]: extra.type === "number" ? Number(e.target.value) : e.target.value })
      }
      {...extra}
    />
  );

  return (
    <div className="kit-stack">
      <div className="kit-row">
        <strong>{cameras.length} camera được cắt clip</strong>
        <button type="button" className="kit-link" onClick={() => refetch()} disabled={isFetching}>
          {isFetching ? "Đang tải…" : "Tải lại"}
        </button>
        {!formOpen && nvrs.length ? (
          <Button
            size="small"
            variant="outlined"
            startIcon={<Icon>add</Icon>}
            onClick={() => setFormOpen(true)}
          >
            Thêm camera
          </Button>
        ) : null}
      </div>
      {!nvrs.length ? (
        <Alert severity="warning">
          {nvrScoped
            ? "Không tìm thấy đầu ghi theo số ?nvr= trong địa chỉ quản trị. Kiểm tra lại ở phần Cài đặt sân."
            : "Sân chưa có đầu ghi nào. Thêm đầu ghi ở bên dưới rồi mới thêm được camera."}
        </Alert>
      ) : null}
      {formOpen && nvrs.length ? (
        <div className="lv-box">
          <strong>{editingId ? "Sửa camera" : "Thêm camera"}</strong>
          <div className="lv-two">
            <TextField
              select
              fullWidth
              label="Đầu ghi"
              value={nvrId}
              disabled={!!editingId}
              onChange={(e) => {
                setNvrId(e.target.value);
                setScanned(null);
              }}
            >
              {nvrs.map((n) => (
                <MenuItem key={n.id} value={n.id}>
                  {n.name} ({n.host})
                </MenuItem>
              ))}
            </TextField>
            <TextField
              fullWidth
              type="number"
              label="Số kênh trên đầu ghi"
              value={channel}
              onChange={(e) => setChannel(e.target.value)}
              inputProps={{ min: 1 }}
            />
            <TextField
              fullWidth
              label="Tên camera"
              placeholder="Sân 4"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            <TextField
              select
              fullWidth
              label="Chất lượng hình"
              value={subtype}
              onChange={(e) => setSubtype(Number(e.target.value))}
            >
              {STREAMS.map((o) => (
                <MenuItem key={o.value} value={o.value}>
                  {o.label}
                </MenuItem>
              ))}
            </TextField>
          </div>
          <TextField
            fullWidth
            label="Mô tả (không bắt buộc)"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
          {scanned && scanned.length ? (
            <div>
              <div className="kit-sub">Bấm vào kênh để chọn:</div>
              <div className="kit-row" style={{ gap: 6, marginTop: 6 }}>
                {scanned.map((c) => (
                  <button
                    type="button"
                    key={c.channel}
                    className="lv-chip"
                    aria-pressed={String(c.channel) === String(channel)}
                    disabled={c.added && !editingId}
                    onClick={() => {
                      setChannel(String(c.channel));
                      if (!name.trim() && c.title) setName(c.title);
                    }}
                  >
                    Kênh {c.channel}
                    {c.title ? `, ${c.title}` : ""}
                    {c.added ? ` (đã thêm: ${c.cameraName})` : ""}
                  </button>
                ))}
              </div>
            </div>
          ) : null}
          <div className="kit-row">
            <Button variant="contained" onClick={onSubmit} disabled={adding || updating}>
              {editingId ? "Lưu camera" : "Thêm camera"}
            </Button>
            <Button variant="outlined" color="inherit" onClick={resetForm}>
              Huỷ
            </Button>
            <button type="button" className="kit-link" onClick={onScan} disabled={scanning}>
              {scanning ? "Đang tìm kênh…" : "Tìm kênh trên đầu ghi"}
            </button>
            <button type="button" className="kit-link" onClick={onTest} disabled={testing}>
              {testing ? "Đang thử…" : "Thử kết nối"}
            </button>
          </div>
        </div>
      ) : null}
      {cameras.length ? (
        <ul className="kit-list">
          {cameras.map((c) => (
            <li key={c.id} className="kit-item lv-job" style={{ paddingInline: 0 }}>
              <div>
                <div className="lv-name">{c.name}</div>
                <div className="kit-sub">
                  {[
                    c.nvrName,
                    `kênh ${c.channel}`,
                    c.subtype === 1 ? "hình nhẹ" : "hình nét",
                    c.description,
                  ]
                    .filter(Boolean)
                    .join(", ")}
                </div>
              </div>
              <div className="lv-do">
                <Button size="small" variant="outlined" color="inherit" onClick={() => startEdit(c)}>
                  Sửa
                </Button>
                <MoreMenu
                  label={`Thao tác khác với ${c.name}`}
                  items={[
                    {
                      label: "Gỡ khỏi danh sách cắt clip",
                      icon: "delete",
                      danger: true,
                      onClick: () => onRemove(c),
                    },
                  ]}
                />
              </div>
            </li>
          ))}
        </ul>
      ) : null}
      {!nvrScoped ? (
        showNvrForm ? (
          <div className="lv-box">
            <strong>Thêm đầu ghi</strong>
            <div className="lv-two">
              {nvrField("name", "Tên đầu ghi")}
              {nvrField("host", "Địa chỉ trong mạng của sân", { placeholder: "192.168.1.200" })}
              {nvrField("user", "Tài khoản", { autoComplete: "off" })}
              {nvrField("password", "Mật khẩu", { type: "password", autoComplete: "new-password" })}
              <TextField
                select
                fullWidth
                label="Hãng"
                value={nvr.vendor}
                onChange={(e) => setNvr({ ...nvr, vendor: e.target.value })}
              >
                {VENDORS.map((o) => (
                  <MenuItem key={o.value} value={o.value}>
                    {o.label}
                  </MenuItem>
                ))}
              </TextField>
              {nvrField("channels", "Số kênh", { type: "number" })}
            </div>
            <Fold title="Cổng kết nối">
              <div className="lv-two">
                {nvrField("rtspPort", "Cổng lấy hình (RTSP)", { type: "number" })}
                {nvrField("webPort", "Cổng trang quản trị", { type: "number" })}
              </div>
            </Fold>
            <div className="kit-row">
              <Button variant="contained" onClick={onAddNvr} disabled={addingNvr}>
                {addingNvr ? "Đang thêm…" : "Thêm đầu ghi"}
              </Button>
              <Button variant="outlined" color="inherit" onClick={() => setShowNvrForm(false)}>
                Huỷ
              </Button>
            </div>
          </div>
        ) : (
          <div>
            <button type="button" className="kit-link" onClick={() => setShowNvrForm(true)}>
              Thêm đầu ghi mới
            </button>
          </div>
        )
      ) : null}
    </div>
  );
}

function ManageDialog({ venue, onClose }) {
  const venueId = venue.venueId;
  const { data, isLoading, error, refetch } = useCamClipGrantsQuery(venueId);
  const [tab, setTab] = useState("grants");
  const [formOpen, setFormOpen] = useState(false);
  const { data: camData } = useCamClipCamerasQuery(venueId);
  const [setConfig, { isLoading: savingCfg }] = useSetCamClipConfigMutation();
  const [addGrant, { isLoading: adding }] = useAddCamClipGrantMutation();
  const [updateGrant, { isLoading: updating }] = useUpdateCamClipGrantMutation();
  const [removeGrant] = useRemoveCamClipGrantMutation();

  const cameras = camData?.cameras || [];
  const camName = (camId) => cameras.find((c) => c.id === camId)?.name || "Camera đã gỡ";

  const [enabled, setEnabled] = useState(false);
  const [piBaseUrl, setPiBaseUrl] = useState("");
  const [piAdminUrl, setPiAdminUrl] = useState("");
  const [piAdminUser, setPiAdminUser] = useState("");
  const [piAdminPass, setPiAdminPass] = useState("");
  const [nvrVendor, setNvrVendor] = useState("dahua");
  useEffect(() => {
    if (data?.config) {
      setPiAdminUser(data.config.piAdminUser || "");
      setPiAdminPass("");
      setNvrVendor(data.config.nvrVendor || "dahua");
      setEnabled(!!data.config.enabled);
      setPiBaseUrl(data.config.piBaseUrl || "");
      setPiAdminUrl(data.config.piAdminUrl || "");
    }
  }, [data?.config]);

  const [editingId, setEditingId] = useState(null);
  const [editingName, setEditingName] = useState("");
  const [phone, setPhone] = useState("");
  const [days, setDays] = useState(30); // -1 = giữ nguyên hạn (chỉ khi sửa)
  const [note, setNote] = useState("");
  const [camMode, setCamMode] = useState("all"); // "all" = tất cả camera; "pick" = chọn từng camera
  const [picked, setPicked] = useState([]); // channel id đã chọn
  const [replayOnly, setReplayOnly] = useState(false); // chỉ xem lại, không xem trực tiếp
  const [replayDelay, setReplayDelay] = useState("60"); // phút
  const togglePick = (camId) =>
    setPicked((prev) => (prev.includes(camId) ? prev.filter((x) => x !== camId) : [...prev, camId]));

  const resetForm = () => {
    setFormOpen(false); setEditingId(null); setEditingName(""); setPhone(""); setDays(30);
    setNote(""); setCamMode("all"); setPicked([]); setReplayOnly(false); setReplayDelay("60");
  };
  const startEdit = (g) => {
    setFormOpen(true);
    setEditingId(g._id);
    setEditingName(g.user?.name || g.user?.nickname || g.user?.phone || "Người dùng chưa có tên");
    setPhone(g.user?.phone || "");
    setNote(g.note || "");
    const cams = Array.isArray(g.cameras) ? g.cameras : [];
    setCamMode(cams.length ? "pick" : "all");
    setPicked(cams);
    setReplayOnly(Boolean(g.replayOnly));
    setReplayDelay(String(g.replayDelayMin || 60));
    setDays(-1); // mặc định giữ nguyên hạn khi sửa
  };

  const onSaveConfig = async () => {
    try {
      await setConfig({
        venueId, enabled, piBaseUrl: piBaseUrl.trim(), piAdminUrl: piAdminUrl.trim(), nvrVendor,
        piAdminUser: piAdminUser.trim(), ...(piAdminPass ? { piAdminPass } : {}),
      }).unwrap();
      setPiAdminPass("");
      toast.success("Đã lưu cài đặt sân");
    } catch (e) {
      toast.error(e?.data?.message || "Không lưu được");
    }
  };
  const onSubmit = async () => {
    if (camMode === "pick" && picked.length === 0) return toast.warn("Chọn ít nhất một camera");
    const cameras = camMode === "pick" ? picked : [];
    const delay = Math.round(Number(replayDelay));
    if (replayOnly && !(delay >= 1 && delay <= 10080)) return toast.warn("Số phút xem lại phải từ 1 đến 10080 (7 ngày)");
    const replay = { replayOnly, replayDelayMin: replayOnly ? delay : 60 };
    try {
      if (editingId) {
        await updateGrant({
          id: editingId,
          venueId,
          cameras,
          ...replay,
          note: note.trim(),
          ...(days >= 0 ? { durationDays: days } : {}), // -1 = giữ nguyên hạn
        }).unwrap();
        resetForm();
        toast.success("Đã lưu thay đổi");
      } else {
        if (!phone.trim()) return toast.warn("Nhập số điện thoại");
        await addGrant({ venueId, phone: phone.trim(), durationDays: days, note: note.trim(), cameras, ...replay }).unwrap();
        resetForm();
        toast.success("Đã cấp quyền");
      }
    } catch (e) {
      toast.error(e?.data?.message || (editingId ? "Không lưu được" : "Không cấp được"));
    }
  };
  const onRemove = async (g) => {
    const ok = await confirmDialog({
      title: `Thu hồi quyền của ${g.user?.name || g.user?.phone || "người này"}?`,
      text: "Người này không xem và cắt được video ở sân này nữa. Có thể cấp lại bất cứ lúc nào.",
      confirm: "Thu hồi",
      danger: true,
    });
    if (!ok) return;
    try {
      await removeGrant({ id: g._id, venueId }).unwrap();
      if (editingId === g._id) resetForm();
      toast.success("Đã thu hồi quyền");
    }
    catch (e) { toast.error(e?.data?.message || "Không thu hồi được"); }
  };

  const grants = data?.grants || [];

  const grantForm = (
    <div className="lv-box">
      <strong>{editingId ? `Sửa quyền của ${editingName}` : "Cấp quyền cho người dùng"}</strong>
      <div className="lv-two">
        <TextField
          fullWidth
          label="Số điện thoại"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          disabled={!!editingId}
          helperText={editingId ? "" : "Số đã đăng ký tài khoản PickleTour."}
        />
        <TextField
          select
          fullWidth
          label="Thời hạn"
          value={days}
          onChange={(e) => setDays(Number(e.target.value))}
        >
          {editingId ? <MenuItem value={-1}>Giữ nguyên hạn đang có</MenuItem> : null}
          {DURATIONS.map((d) => (
            <MenuItem key={d.label} value={d.days}>
              {d.label}
            </MenuItem>
          ))}
        </TextField>
      </div>
      <div>
        <Segments
          label="Camera được dùng"
          value={camMode}
          onChange={setCamMode}
          options={[
            { value: "all", label: "Tất cả camera" },
            { value: "pick", label: "Chọn camera" },
          ]}
        />
        {camMode === "pick" && !cameras.length ? (
          <div className="lv-err">
            {errText({ message: camData?.error }) ||
              "Chưa tải được camera của sân. Kiểm tra Địa chỉ xem video ở phần Cài đặt sân."}
          </div>
        ) : null}
        {camMode === "pick" && cameras.length ? (
          <div className="kit-row" style={{ gap: 6, marginTop: 8 }}>
            {cameras.map((c) => (
              <button
                type="button"
                key={c.id}
                className="lv-chip"
                aria-pressed={picked.includes(c.id)}
                onClick={() => togglePick(c.id)}
              >
                {c.name}
              </button>
            ))}
          </div>
        ) : null}
      </div>
      <SwitchRow
        label="Chỉ cho xem lại"
        hint="Không xem và không ghi hình đang diễn ra, chỉ xem và cắt video đã qua một thời gian."
        checked={replayOnly}
        onChange={setReplayOnly}
      />
      {replayOnly ? (
        <TextField
          type="number"
          label="Chỉ xem video cũ hơn (phút)"
          value={replayDelay}
          onChange={(e) => setReplayDelay(e.target.value)}
          inputProps={{ min: 1, max: 10080 }}
          helperText="Từ 1 đến 10080 phút (7 ngày)."
        />
      ) : null}
      <TextField
        fullWidth
        label="Ghi chú (không bắt buộc)"
        value={note}
        onChange={(e) => setNote(e.target.value)}
      />
      <div className="kit-row">
        <Button variant="contained" onClick={onSubmit} disabled={adding || updating}>
          {editingId ? "Lưu thay đổi" : "Cấp quyền"}
        </Button>
        <Button variant="outlined" color="inherit" onClick={resetForm}>
          Huỷ
        </Button>
      </div>
    </div>
  );

  const grantTab = (
    <div className="kit-stack">
      <div className="kit-row">
        <span className="kit-sub">
          Khách đặt sân qua ứng dụng tự được cắt cam trong 48 giờ từ lúc nhận sân, không cần cấp ở đây.
        </span>
        {formOpen ? null : (
          <Button
            size="small"
            variant="outlined"
            startIcon={<Icon>person_add</Icon>}
            onClick={() => setFormOpen(true)}
          >
            Cấp quyền
          </Button>
        )}
      </div>
      {formOpen ? grantForm : null}
      {grants.length ? (
        <ul className="kit-list">
          {grants.map((g) => (
            <li key={g._id} className="kit-item lv-job" style={{ paddingInline: 0 }}>
              <div>
                <div className="lv-name">
                  {g.user?.name || g.user?.nickname || "Người dùng chưa có tên"}
                </div>
                <div className="kit-sub">
                  {[
                    g.user?.phone,
                    g.cameras?.length ? g.cameras.map(camName).join(", ") : "tất cả camera",
                    g.replayOnly ? `chỉ xem lại, sau ${g.replayDelayMin || 60} phút` : "xem cả trực tiếp",
                  ]
                    .filter(Boolean)
                    .join(", ")}
                </div>
                {g.note ? <div className="kit-sub">Ghi chú: {g.note}</div> : null}
              </div>
              <div className="lv-do">
                <Tag tone={g.expired ? "bad" : "good"}>{expiryLabel(g.expiresAt, g.expired)}</Tag>
                <Button size="small" variant="outlined" color="inherit" onClick={() => startEdit(g)}>
                  Sửa
                </Button>
                <MoreMenu
                  label={`Thao tác khác với ${g.user?.name || "người dùng"}`}
                  items={[
                    { label: "Thu hồi quyền", icon: "delete", danger: true, onClick: () => onRemove(g) },
                  ]}
                />
              </div>
            </li>
          ))}
        </ul>
      ) : null}
      {!grants.length && !formOpen ? (
        <Empty
          icon="group"
          title="Chưa cấp quyền cho ai"
          text="Cấp cho huấn luyện viên, chủ sân hoặc người quay thường xuyên."
        />
      ) : null}
    </div>
  );

  const configTab = (
    <div className="lv-form">
      <SwitchRow
        label="Cho cắt cam ở sân này"
        hint="Tắt thì mọi người, kể cả khách đặt sân, không cắt được."
        checked={enabled}
        onChange={setEnabled}
      />
      <VenueFields
        v={{ piBaseUrl, piAdminUrl, piAdminUser, piAdminPass, nvrVendor }}
        set={{ setPiBaseUrl, setPiAdminUrl, setPiAdminUser, setPiAdminPass, setNvrVendor }}
        hasPass={Boolean(data?.config?.piAdminHasPass)}
      />
      {enabled && !piBaseUrl.trim() ? (
        <Alert severity="warning">Chưa có Địa chỉ xem video nên sân chưa hiện trên ứng dụng.</Alert>
      ) : null}
      <div>
        <Button variant="contained" onClick={onSaveConfig} disabled={savingCfg}>
          {savingCfg ? "Đang lưu…" : "Lưu cài đặt"}
        </Button>
      </div>
    </div>
  );

  let body;
  if (isLoading) body = <LoadingRows rows={4} />;
  else if (error && !data)
    body = <LoadError error={error} what="thông tin cắt cam của sân" onRetry={refetch} />;
  else
    body = (
      <div className="kit-stack">
        <div>
          <Segments
            label="Chọn phần cần xem"
            value={tab}
            onChange={setTab}
            options={[
              { value: "grants", label: "Người được cắt", count: grants.length },
              { value: "cameras", label: "Camera" },
              { value: "config", label: "Cài đặt sân" },
            ]}
          />
        </div>
        {tab === "grants" ? grantTab : null}
        {tab === "cameras" ? (
          <CameraSection
            venueId={venueId}
            piAdminUrl={data?.config?.piAdminUrl || ""}
            nvrVendor={data?.config?.nvrVendor || "dahua"}
            onSetup={() => setTab("config")}
          />
        ) : null}
        {tab === "config" ? configTab : null}
      </div>
    );

  return (
    <Dialog open onClose={onClose} maxWidth="md" fullWidth>
      <DialogTitle>Cắt Cam Sân: {venue.venueName}</DialogTitle>
      <DialogContent dividers>{body}</DialogContent>
      <DialogActions>
        <Button variant="outlined" color="inherit" onClick={onClose}>
          Đóng
        </Button>
      </DialogActions>
    </Dialog>
  );
}

/** Thêm sân vào Cắt Cam Sân: chọn sân có sẵn hoặc tạo sân mới. */
function AddVenueDialog({ onClose, onDone }) {
  const [mode, setMode] = useState("existing");
  const [q, setQ] = useState("");
  const [debounced, setDebounced] = useState("");
  const [picked, setPicked] = useState(null);
  const [name, setName] = useState("");
  const [address, setAddress] = useState("");
  const [province, setProvince] = useState("");
  const [ownerPhone, setOwnerPhone] = useState("");
  const [piBaseUrl, setPiBaseUrl] = useState("");
  const [piAdminUrl, setPiAdminUrl] = useState("");
  const [nvrVendor, setNvrVendor] = useState("dahua");
  const [piAdminUser, setPiAdminUser] = useState("");
  const [piAdminPass, setPiAdminPass] = useState("");

  useEffect(() => {
    const t = setTimeout(() => setDebounced(q.trim()), 400);
    return () => clearTimeout(t);
  }, [q]);
  const { data, isFetching } = useAdminCamClipVenuesQuery(debounced, { skip: mode !== "existing" || !debounced });
  const results = debounced && Array.isArray(data) ? data : [];

  const [setConfig, { isLoading: saving }] = useSetCamClipConfigMutation();
  const [createVenue, { isLoading: creating }] = useCreateCamClipVenueMutation();

  const pick = (v) => {
    setPicked(v);
    setPiBaseUrl(v.piBaseUrl || "");
    setPiAdminUrl(v.piAdminUrl || "");
    setNvrVendor(v.nvrVendor || "dahua");
    setPiAdminUser(v.piAdminUser || "");
    setPiAdminPass("");
  };

  const onSubmit = async () => {
    try {
      if (mode === "existing") {
        if (!picked) return toast.warn("Tìm và chọn một sân");
        const r = await setConfig({
          venueId: picked.venueId, enabled: true, piBaseUrl: piBaseUrl.trim(), piAdminUrl: piAdminUrl.trim(), nvrVendor,
          piAdminUser: piAdminUser.trim(), ...(piAdminPass ? { piAdminPass } : {}),
        }).unwrap();
        toast.success(`Đã bật Cắt Cam Sân cho ${picked.venueName}`);
        onDone({ ...picked, enabled: true, nvrVendor, piBaseUrl: r?.piBaseUrl ?? piBaseUrl.trim(), piAdminUrl: r?.piAdminUrl ?? piAdminUrl.trim() });
      } else {
        if (!name.trim()) return toast.warn("Nhập tên sân");
        const v = await createVenue({
          name: name.trim(), address: address.trim(), province: province.trim(), ownerPhone: ownerPhone.trim(),
          piBaseUrl: piBaseUrl.trim(), piAdminUrl: piAdminUrl.trim(), nvrVendor,
          piAdminUser: piAdminUser.trim(), ...(piAdminPass ? { piAdminPass } : {}),
        }).unwrap();
        toast.success(`Đã thêm sân ${v.venueName}`);
        onDone(v);
      }
    } catch (e) {
      toast.error(e?.data?.message || "Không thêm được sân");
    }
  };

  return (
    <Dialog open onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>Thêm sân được cắt cam</DialogTitle>
      <DialogContent dividers>
        <div className="lv-form">
          <div>
            <Segments
              label="Chọn cách thêm sân"
              value={mode}
              onChange={(v) => {
                setMode(v);
                setPicked(null);
              }}
              options={[
                { value: "existing", label: "Sân có sẵn" },
                { value: "new", label: "Tạo sân mới" },
              ]}
            />
          </div>
          {mode === "existing" ? (
            <>
              <TextField
                fullWidth
                autoFocus
                label="Tìm sân theo tên"
                value={q}
                onChange={(e) => {
                  setQ(e.target.value);
                  setPicked(null);
                }}
                helperText={
                  isFetching
                    ? "Đang tìm…"
                    : debounced && !results.length
                    ? "Không thấy sân này. Chọn Tạo sân mới ở trên."
                    : ""
                }
              />
              {results.length ? (
                <div className="lv-pick" style={{ maxHeight: 220 }}>
                  {results.map((v) => (
                    <label key={v.venueId}>
                      <input
                        type="radio"
                        name="lv-venue"
                        checked={picked?.venueId === v.venueId}
                        onChange={() => pick(v)}
                      />
                      <span style={{ flex: 1 }}>{v.venueName}</span>
                      <Tag tone={v.enabled ? "good" : "default"}>{v.enabled ? "Đang bật" : "Chưa bật"}</Tag>
                    </label>
                  ))}
                </div>
              ) : null}
            </>
          ) : (
            <>
              <TextField
                fullWidth
                autoFocus
                label="Tên sân"
                value={name}
                onChange={(e) => setName(e.target.value)}
                helperText="Sân mới chỉ dùng để cắt cam, chưa hiện trong danh sách đặt sân. Muốn cho đặt sân thì bật ở Quản lý sân."
              />
              <TextField
                fullWidth
                label="Địa chỉ (không bắt buộc)"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
              />
              <div className="lv-two">
                <TextField
                  fullWidth
                  label="Tỉnh, thành (không bắt buộc)"
                  value={province}
                  onChange={(e) => setProvince(e.target.value)}
                />
                <TextField
                  fullWidth
                  label="Số điện thoại chủ sân"
                  value={ownerPhone}
                  onChange={(e) => setOwnerPhone(e.target.value)}
                  helperText="Để trống thì bạn là chủ sân."
                />
              </div>
            </>
          )}
          {mode === "new" || picked ? (
            <VenueFields
              v={{ piBaseUrl, piAdminUrl, piAdminUser, piAdminPass, nvrVendor }}
              set={{ setPiBaseUrl, setPiAdminUrl, setPiAdminUser, setPiAdminPass, setNvrVendor }}
              hasPass={Boolean(picked?.piAdminHasPass)}
            />
          ) : null}
        </div>
      </DialogContent>
      <DialogActions>
        <Button variant="outlined" color="inherit" onClick={onClose}>
          Huỷ
        </Button>
        <Button
          variant="contained"
          onClick={onSubmit}
          disabled={saving || creating || (mode === "existing" && !picked)}
        >
          {mode === "existing" ? "Bật cho sân này" : "Tạo sân"}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

export default function CamClipGrantsPage() {
  const [q, setQ] = useState("");
  const [debounced, setDebounced] = useState("");
  const [selected, setSelected] = useState(null);
  const [adding, setAdding] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => setDebounced(q.trim()), 400);
    return () => clearTimeout(t);
  }, [q]);

  const { data, isFetching, error, refetch } = useAdminCamClipVenuesQuery(debounced);
  const venues = Array.isArray(data) ? data : [];
  const broken = venues.filter((v) => v.enabled && !v.piBaseUrl);

  let body;
  if (error) {
    body = (
      <div className="kit-card-body">
        <LoadError error={error} what="danh sách sân" onRetry={refetch} />
      </div>
    );
  } else if (!data) body = <LoadingRows />;
  else if (!venues.length) {
    body = (
      <Empty
        icon={debounced ? "search_off" : "content_cut"}
        title={debounced ? "Không tìm thấy sân" : "Chưa sân nào được cắt cam"}
        text={debounced ? "Thử gõ ngắn hơn, hoặc bấm Thêm sân để tạo mới." : "Bấm Thêm sân để bật cho sân đầu tiên."}
      />
    );
  } else {
    body = (
      <ul className="kit-list" style={{ opacity: isFetching ? 0.6 : 1 }}>
        {venues.map((v) => {
          let tag = <Tag>Chưa bật</Tag>;
          if (v.enabled)
            tag = v.piBaseUrl ? <Tag tone="good">Đang bật</Tag> : <Tag tone="bad">Thiếu địa chỉ sân</Tag>;
          return (
            <li className="kit-item lv-row3" key={v.venueId}>
              <div>
                <div className="lv-name">{v.venueName}</div>
                <div className="kit-sub lv-wrapany">
                  {[
                    v.grantCount ? `${v.grantCount} người được cấp quyền` : "Chưa cấp quyền riêng cho ai",
                    `đầu ghi ${v.nvrVendor === "hikvision" ? "Hikvision" : "Dahua"}`,
                    v.piBaseUrl,
                  ]
                    .filter(Boolean)
                    .join(", ")}
                </div>
              </div>
              <div className="lv-tags">{tag}</div>
              <div className="lv-do">
                <Button size="small" variant="outlined" color="inherit" onClick={() => setSelected(v)}>
                  Quản lý
                </Button>
              </div>
            </li>
          );
        })}
      </ul>
    );
  }

  return (
    <DashboardLayout>
      <DashboardNavbar />
      <PageTop
        desc="Sân nào cho người chơi tự cắt video từ camera, và ai được cắt. Khách đặt sân tự có quyền trong 48 giờ."
        actions={
          <Button variant="contained" startIcon={<Icon>add</Icon>} onClick={() => setAdding(true)}>
            Thêm sân
          </Button>
        }
      />
      <div className="kit-stack">
        {broken.length ? (
          <Health
            tone="bad"
            title={`${broken.length} sân đã bật nhưng chưa hiện trên ứng dụng`}
            text={`Thiếu địa chỉ xem video: ${broken.map((v) => v.venueName).join(", ")}. Bấm Quản lý, mở Cài đặt sân để nhập.`}
          />
        ) : null}
        <FilterBar>
          <SearchBox value={q} onChange={setQ} placeholder="Tìm sân theo tên, kể cả sân chưa bật" />
        </FilterBar>
        <Section flush className="tl-card">
          {body}
        </Section>
      </div>
      <Footer />
      {selected ? <ManageDialog venue={selected} onClose={() => setSelected(null)} /> : null}
      {adding ? (
        <AddVenueDialog
          onClose={() => setAdding(false)}
          onDone={(v) => {
            setAdding(false);
            setSelected(v);
          }}
        />
      ) : null}
    </DashboardLayout>
  );
}
