// Nguồn video đã lưu (RTSP, HLS, RTMP): thư viện dùng lại khi phát trực tiếp theo sân.
// Dùng API /tournament-auto-live/rtsp-sources (list, create, update, delete, test, bulk-credentials).
import { useMemo, useState } from "react";
import Icon from "@mui/material/Icon";
import { toast } from "react-toastify";

import {
  Alert,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Skeleton,
  TextField,
} from "dreamspos/ui";
import {
  Empty,
  FilterBar,
  MoreMenu,
  PageTop,
  Pick,
  SearchBox,
  Section,
  Tag,
  confirmDialog,
  fmtNumber,
} from "dreamspos/kit";
import DashboardLayout from "examples/LayoutContainers/DashboardLayout";
import DashboardNavbar from "examples/Navbars/DashboardNavbar";
import Footer from "examples/Footer";

import {
  useListRtspSourcesAllQuery,
  useCreateRtspSourceMutation,
  useUpdateRtspSourceMutation,
  useDeleteRtspSourceMutation,
  useTestRtspSourcesMutation,
  useBulkUpdateRtspCredentialsMutation,
  useBulkSetRtspDisabledMutation,
} from "slices/tournamentAutoLiveApiSlice";
import {
  CORNERS,
  Choice,
  DEFAULT_LAYOUT,
  LayoutPicker,
  SecretInput,
  TRANSPORTS,
  hasSecret,
  maskUrl,
} from "./liveParts";

const EMPTY_FORM = { label: "", url: "", transport: "tcp", note: "", layout: DEFAULT_LAYOUT };
const EMPTY_BULK = { user: "", pass: "", ip: "", port: "" };
const ON_OFF = [
  { value: "", label: "Tất cả" },
  { value: "on", label: "Đang bật" },
  { value: "off", label: "Đã tắt" },
];
const errorText = (e, fallback) => e?.data?.message || e?.error || fallback;
const cornerLabel = (v) => (CORNERS.find((c) => c.value === v)?.label || v || "").toLowerCase();

const layoutText = (l) => {
  if (
    !l ||
    Object.keys(DEFAULT_LAYOUT).every((k) => (l[k] || DEFAULT_LAYOUT[k]) === DEFAULT_LAYOUT[k])
  ) {
    return "chữ và logo ở vị trí mặc định";
  }
  return `bảng điểm ${cornerLabel(l.scoreboard)}; logo ${cornerLabel(
    l.brand
  )}; tài trợ ${cornerLabel(l.sponsor)}`;
};

// Chia nguồn theo cụm sân, suy từ tên: "Lã Vọng - Sân 1" hoặc "Sân 1 - Thành Nam Ninh Bình".
// Tên không có " - " (ví dụ "S25 Ultra") vào nhóm "Khác".
const OTHER_VENUE = "Khác";
const isCourtPart = (p) => /^sân(\s|\d|$)/i.test(p);
function splitRtspLabel(label) {
  const clean = String(label || "")
    .replace(/\s+/g, " ")
    .trim();
  const parts = clean.split(/\s+-\s+/).filter(Boolean);
  if (parts.length < 2) return { venue: "", court: clean };
  if (isCourtPart(parts[0]) && !isCourtPart(parts[parts.length - 1])) {
    return { venue: parts.slice(1).join(" - "), court: parts[0] };
  }
  return { venue: parts[0], court: parts.slice(1).join(" - ") };
}
const viCompare = (a, b) => a.localeCompare(b, "vi", { numeric: true, sensitivity: "base" });
function groupRtspByVenue(list) {
  const map = new Map();
  list.forEach((source) => {
    const { venue, court } = splitRtspLabel(source?.label);
    const name = venue || OTHER_VENUE;
    const key = name.toLowerCase();
    if (!map.has(key)) map.set(key, { venue: name, items: [] });
    map.get(key).items.push({ source, court });
  });
  return [...map.values()]
    .sort(
      (a, b) => (a.venue === OTHER_VENUE) - (b.venue === OTHER_VENUE) || viCompare(a.venue, b.venue)
    )
    .map((g) => ({ ...g, items: g.items.sort((x, y) => viCompare(x.court, y.court)) }));
}

/* ── Kết quả thử kết nối gần nhất ── */
// eslint-disable-next-line react/prop-types
function TestResult({ result, testing }) {
  if (testing) return <Tag tone="info">Đang thử</Tag>;
  if (!result) return <span className="kit-sub">Chưa thử kết nối</span>;
  /* eslint-disable react/prop-types */
  if (!result.ok) {
    return (
      <>
        <Tag tone="bad">Không kết nối được</Tag>
        {result.error ? <div className="al-err">{maskUrl(result.error)}</div> : null}
      </>
    );
  }
  const info = result.info || {};
  const detail = [
    info.codec,
    info.width && info.height ? `${info.width}×${info.height}` : "",
    info.fps ? `${info.fps} khung hình mỗi giây` : "",
    `${fmtNumber(result.ms)} ms`,
  ];
  /* eslint-enable react/prop-types */
  return (
    <>
      <Tag tone="good">Kết nối tốt</Tag>
      <div className="kit-sub">{detail.filter(Boolean).join(" · ")}</div>
    </>
  );
}

export default function RtspSourcesPage() {
  const {
    data: sources = [],
    isLoading,
    isFetching,
    error,
    refetch,
  } = useListRtspSourcesAllQuery();
  const [bulkDisable, { isLoading: toggling }] = useBulkSetRtspDisabledMutation();
  const [createSource, { isLoading: creating }] = useCreateRtspSourceMutation();
  const [updateSource, { isLoading: updating }] = useUpdateRtspSourceMutation();
  const [deleteSource] = useDeleteRtspSourceMutation();
  const [testSources] = useTestRtspSourcesMutation();
  const [bulkCreds, { isLoading: bulkSaving }] = useBulkUpdateRtspCredentialsMutation();

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [err, setErr] = useState("");

  const [q, setQ] = useState("");
  const [state, setState] = useState("");
  const [ticked, setTicked] = useState([]); // mã các nguồn đã đánh dấu
  const [results, setResults] = useState({}); // mã nguồn -> { ok, info, error, ms }
  const [testingIds, setTestingIds] = useState([]);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulk, setBulk] = useState(EMPTY_BULK);
  const [bulkErr, setBulkErr] = useState("");

  const saving = creating || updating;
  const testing = testingIds.length > 0;
  const setF = (patch) => setForm((f) => ({ ...f, ...patch }));
  const setB = (patch) => setBulk((b) => ({ ...b, ...patch }));

  const groups = useMemo(() => {
    const words = q.trim().toLowerCase();
    return groupRtspByVenue(
      sources.filter(
        (s) =>
          (!state || (state === "off") === Boolean(s.disabled)) &&
          (!words ||
            [s.label, s.note, maskUrl(s.url)].some((x) =>
              String(x || "")
                .toLowerCase()
                .includes(words)
            ))
      )
    );
  }, [sources, q, state]);

  // Chỉ thao tác trên nguồn đang nhìn thấy, để bộ lọc không giấu mất nguồn đã đánh dấu
  const visibleIds = groups.flatMap((g) => g.items.map((it) => it.source._id));
  const selected = visibleIds.filter((id) => ticked.includes(id));
  const selectedSet = new Set(selected);
  const allChecked = visibleIds.length > 0 && selected.length === visibleIds.length;

  const toggleOne = (id) =>
    setTicked((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  const toggleMany = (ids) =>
    setTicked((s) =>
      ids.every((id) => s.includes(id))
        ? s.filter((x) => !ids.includes(x))
        : [...s, ...ids.filter((id) => !s.includes(id))]
    );

  const openAdd = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setErr("");
    setDialogOpen(true);
  };
  const openEdit = (s) => {
    setEditingId(s._id);
    setForm({
      label: s.label || "",
      url: s.url || "",
      transport: s.transport || "tcp",
      note: s.note || "",
      layout: {
        scoreboard: s.layout?.scoreboard || DEFAULT_LAYOUT.scoreboard,
        brand: s.layout?.brand || DEFAULT_LAYOUT.brand,
        sponsor: s.layout?.sponsor || DEFAULT_LAYOUT.sponsor,
      },
    });
    setErr("");
    setDialogOpen(true);
  };

  const onSave = async () => {
    setErr("");
    if (!form.label.trim()) return setErr("Chưa nhập tên nguồn.");
    if (!form.url.trim()) return setErr("Chưa nhập đường dẫn video.");
    const body = {
      label: form.label.trim(),
      url: form.url.trim(),
      transport: form.transport,
      note: form.note.trim(),
      layout: form.layout,
    };
    try {
      if (editingId) await updateSource({ id: editingId, ...body }).unwrap();
      else await createSource(body).unwrap();
      setDialogOpen(false);
      toast.success(editingId ? "Đã lưu nguồn video" : "Đã thêm nguồn video");
      refetch();
    } catch (e) {
      setErr(`Chưa lưu được nguồn video. ${errorText(e, "")}`);
    }
    return undefined;
  };

  const onDelete = async (s) => {
    const ok = await confirmDialog({
      title: "Xoá nguồn video?",
      text: `"${s.label}" sẽ mất khỏi thư viện và không khôi phục được. Nếu chỉ muốn tạm ẩn, hãy tắt nguồn.`,
      confirm: "Xoá nguồn",
      danger: true,
    });
    if (!ok) return;
    try {
      await deleteSource(s._id).unwrap();
      setTicked((ids) => ids.filter((id) => id !== s._id));
      toast.success("Đã xoá nguồn video");
      refetch();
    } catch (e) {
      toast.error(errorText(e, "Chưa xoá được nguồn video"));
    }
  };

  const runTest = async (list) => {
    if (!list.length) return;
    setTestingIds((ids) => [...ids, ...list]);
    try {
      const res = await testSources({ ids: list }).unwrap();
      const map = {};
      (res?.results || []).forEach((x) => {
        map[x.id] = x;
      });
      setResults((r) => ({ ...r, ...map }));
    } catch (e) {
      toast.error(errorText(e, "Chưa thử được kết nối"));
    } finally {
      setTestingIds((ids) => ids.filter((id) => !list.includes(id)));
    }
  };

  const applyBulk = async () => {
    setBulkErr("");
    if (!bulk.user.trim() && !bulk.pass && !bulk.ip.trim() && !bulk.port.trim()) {
      return setBulkErr("Nhập ít nhất một trong bốn ô.");
    }
    try {
      const res = await bulkCreds({
        ids: selected,
        user: bulk.user,
        pass: bulk.pass,
        ip: bulk.ip,
        port: bulk.port,
      }).unwrap();
      setBulkOpen(false);
      setBulk(EMPTY_BULK);
      refetch();
      toast.success(`Đã đổi ${res?.count ?? selected.length} nguồn, đang thử lại kết nối`);
      runTest(selected); // thử lại ngay các nguồn vừa đổi để xác nhận
    } catch (e) {
      setBulkErr(`Chưa đổi được thông tin. ${errorText(e, "")}`);
    }
    return undefined;
  };

  // Nguồn tắt bị ẩn khỏi danh sách chọn khi phát trực tiếp
  const applyDisabled = async (ids, disabled) => {
    if (!ids.length) return;
    if (disabled && ids.length > 1) {
      const ok = await confirmDialog({
        title: `Tắt ${ids.length} nguồn video?`,
        text: "Các nguồn này không còn trong danh sách chọn khi bắt đầu phát. Có thể bật lại bất cứ lúc nào.",
        items: sources.filter((s) => ids.includes(s._id)).map((s) => s.label),
        confirm: "Tắt nguồn",
      });
      if (!ok) return;
    }
    try {
      const res = await bulkDisable({ ids, disabled }).unwrap();
      refetch();
      toast.success(`Đã ${disabled ? "tắt" : "bật"} ${res?.count ?? ids.length} nguồn`);
    } catch (e) {
      toast.error(errorText(e, disabled ? "Chưa tắt được nguồn" : "Chưa bật được nguồn"));
    }
  };

  const addButton = (
    <Button variant="contained" startIcon={<Icon>add</Icon>} onClick={openAdd}>
      Thêm nguồn
    </Button>
  );

  let body;
  if (error) {
    body = (
      <div className="kit-card-body">
        <Alert
          severity="error"
          action={
            <Button size="small" onClick={refetch}>
              Tải lại
            </Button>
          }
        >
          Chưa tải được danh sách nguồn video. {errorText(error, "")}
        </Alert>
      </div>
    );
  } else if (isLoading) {
    body = (
      <div className="kit-card-body" aria-busy="true">
        <Skeleton height={48} />
        <Skeleton height={48} />
        <Skeleton height={48} />
      </div>
    );
  } else if (!sources.length) {
    body = (
      <Empty
        icon="videocam"
        title="Chưa có nguồn video nào"
        text="Lưu đường dẫn camera một lần, sau đó chọn theo tên mỗi khi phát trực tiếp."
      />
    );
  } else if (!groups.length) {
    body = (
      <Empty
        icon="search_off"
        title="Không có nguồn phù hợp"
        text="Thử từ khoá hoặc bộ lọc khác."
      />
    );
  } else {
    body = groups.map((g) => {
      const ids = g.items.map((it) => it.source._id);
      const picked = ids.filter((id) => selectedSet.has(id)).length;
      return (
        <div key={g.venue}>
          <label className="al-group">
            <input
              type="checkbox"
              checked={picked === ids.length}
              ref={(el) => {
                if (el) el.indeterminate = picked > 0 && picked < ids.length;
              }}
              onChange={() => toggleMany(ids)}
            />
            {g.venue}
            <span>{ids.length} nguồn</span>
          </label>
          <ul className="kit-list">
            {g.items.map(({ source: s }) => (
              <li key={s._id} className="kit-item al-src" data-off={s.disabled ? "" : undefined}>
                <label className="al-pick">
                  <input
                    type="checkbox"
                    aria-label={`Chọn ${s.label}`}
                    checked={selectedSet.has(s._id)}
                    onChange={() => toggleOne(s._id)}
                  />
                </label>
                <div>
                  <div className="kit-row">
                    <span className="kit-item-name">{s.label}</span>
                    {s.disabled ? <Tag>Đã tắt</Tag> : null}
                  </div>
                  <div className="al-code">{maskUrl(s.url)}</div>
                  <div className="kit-sub">
                    Truyền {TRANSPORTS.find((t) => t.value === s.transport)?.label || s.transport}
                    {" · "}
                    {layoutText(s.layout)}
                  </div>
                  {s.note ? <div className="kit-sub">Ghi chú: {s.note}</div> : null}
                </div>
                <div>
                  <TestResult result={results[s._id]} testing={testingIds.includes(s._id)} />
                </div>
                <MoreMenu
                  items={[
                    {
                      label: "Thử kết nối",
                      icon: "network_check",
                      onClick: () => runTest([s._id]),
                      disabled: testingIds.includes(s._id),
                    },
                    { label: "Sửa", icon: "edit", onClick: () => openEdit(s) },
                    {
                      label: s.disabled ? "Bật nguồn" : "Tắt nguồn",
                      icon: s.disabled ? "toggle_on" : "toggle_off",
                      onClick: () => applyDisabled([s._id], !s.disabled),
                    },
                    "-",
                    { label: "Xoá", icon: "delete", danger: true, onClick: () => onDelete(s) },
                  ]}
                />
              </li>
            ))}
          </ul>
        </div>
      );
    });
  }

  return (
    <DashboardLayout>
      <DashboardNavbar />
      <PageTop
        desc="Đường dẫn camera có đặt tên, để chọn nhanh khi bắt đầu phát trực tiếp theo sân."
        actions={
          <>
            <Button
              variant="outlined"
              color="inherit"
              startIcon={<Icon>refresh</Icon>}
              onClick={refetch}
              disabled={isFetching}
            >
              Tải lại
            </Button>
            {addButton}
          </>
        }
      />
      <div className="kit-stack">
        <FilterBar
          onClear={
            q || state
              ? () => {
                  setQ("");
                  setState("");
                }
              : undefined
          }
        >
          <SearchBox value={q} onChange={setQ} placeholder="Tìm theo tên, ghi chú, địa chỉ" />
          <Pick label="Trạng thái" value={state} onChange={setState} options={ON_OFF} />
        </FilterBar>
        {selected.length ? (
          <div className="al-bulk" role="region" aria-label="Thao tác với nguồn đã chọn">
            <span>Đã chọn {selected.length} nguồn</span>
            <div className="kit-row">
              <Button
                size="small"
                variant="outlined"
                onClick={() => runTest(selected)}
                disabled={testing}
              >
                {testing ? "Đang thử" : "Thử kết nối"}
              </Button>
              <Button
                size="small"
                variant="outlined"
                color="inherit"
                onClick={() => {
                  setBulkErr("");
                  setBulkOpen(true);
                }}
              >
                Đổi mật khẩu, địa chỉ
              </Button>
              <Button
                size="small"
                variant="outlined"
                color="inherit"
                disabled={toggling}
                onClick={() => applyDisabled(selected, false)}
              >
                Bật
              </Button>
              <Button
                size="small"
                variant="outlined"
                color="inherit"
                disabled={toggling}
                onClick={() => applyDisabled(selected, true)}
              >
                Tắt
              </Button>
              <Button size="small" color="inherit" onClick={() => setTicked([])}>
                Bỏ chọn
              </Button>
            </div>
          </div>
        ) : null}
        <Section
          flush
          title={sources.length ? `${visibleIds.length} nguồn video` : "Nguồn video"}
          actions={
            visibleIds.length && !allChecked ? (
              <Button
                size="small"
                variant="outlined"
                color="inherit"
                onClick={() => setTicked(visibleIds)}
              >
                Chọn tất cả
              </Button>
            ) : null
          }
        >
          {body}
        </Section>
      </div>
      <Footer />

      <Dialog open={dialogOpen} onClose={() => setDialogOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>{editingId ? "Sửa nguồn video" : "Thêm nguồn video"}</DialogTitle>
        <DialogContent>
          <div className="al-form">
            <TextField
              size="small"
              fullWidth
              label="Tên nguồn"
              value={form.label}
              onChange={(e) => setF({ label: e.target.value })}
              placeholder="Lã Vọng - Sân 1"
              helperText='Đặt theo mẫu "Cụm sân - Tên sân" để tự xếp vào đúng nhóm.'
            />
            <SecretInput
              key={editingId || "new"}
              label="Đường dẫn video"
              value={form.url}
              onChange={(url) => setF({ url })}
              plain={!hasSecret(form.url)}
              placeholder="rtsp://… hoặc https://…/index.m3u8"
              hint="Nhận RTSP, HLS và RTMP. Đường dẫn có mật khẩu sẽ được che."
            />
            <Choice
              label="Cách truyền RTSP"
              value={form.transport}
              onChange={(transport) => setF({ transport })}
              options={TRANSPORTS}
              hint='Đổi sang UDP khi đầu thu báo lỗi "461 Unsupported Transport".'
            />
            <h6>Vị trí chữ và logo trên hình</h6>
            <LayoutPicker layout={form.layout} onChange={(layout) => setF({ layout })} />
            <TextField
              size="small"
              fullWidth
              multiline
              minRows={2}
              label="Ghi chú"
              value={form.note}
              onChange={(e) => setF({ note: e.target.value })}
            />
          </div>
        </DialogContent>
        {err ? (
          <Alert severity="error" sx={{ mx: 2.5, mb: 1.5 }}>
            {err}
          </Alert>
        ) : null}
        <DialogActions>
          <Button variant="outlined" color="inherit" onClick={() => setDialogOpen(false)}>
            Huỷ
          </Button>
          <Button variant="contained" onClick={onSave} disabled={saving}>
            {saving ? "Đang lưu" : "Lưu nguồn"}
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={bulkOpen} onClose={() => setBulkOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Đổi mật khẩu, địa chỉ của {selected.length} nguồn</DialogTitle>
        <DialogContent>
          <div className="al-form">
            <p className="kit-sub" style={{ margin: 0 }}>
              Ô nào để trống thì từng nguồn giữ giá trị cũ. Kênh và phần còn lại của đường dẫn không
              đổi. Mật khẩu có ký tự đặc biệt (@, :) được tự mã hoá.
            </p>
            <div className="al-two">
              <TextField
                size="small"
                fullWidth
                label="Tài khoản"
                placeholder="admin"
                value={bulk.user}
                onChange={(e) => setB({ user: e.target.value })}
              />
              <SecretInput label="Mật khẩu" value={bulk.pass} onChange={(pass) => setB({ pass })} />
              <TextField
                size="small"
                fullWidth
                label="Địa chỉ camera hoặc đầu thu"
                placeholder="192.168.1.10"
                value={bulk.ip}
                onChange={(e) => setB({ ip: e.target.value })}
              />
              <TextField
                size="small"
                fullWidth
                label="Cổng"
                placeholder="554"
                value={bulk.port}
                onChange={(e) => setB({ port: e.target.value })}
              />
            </div>
            {bulkErr ? <Alert severity="error">{bulkErr}</Alert> : null}
          </div>
        </DialogContent>
        <DialogActions>
          <Button variant="outlined" color="inherit" onClick={() => setBulkOpen(false)}>
            Huỷ
          </Button>
          <Button variant="contained" onClick={applyBulk} disabled={bulkSaving}>
            {bulkSaving ? "Đang đổi" : "Đổi và thử lại kết nối"}
          </Button>
        </DialogActions>
      </Dialog>
    </DashboardLayout>
  );
}
