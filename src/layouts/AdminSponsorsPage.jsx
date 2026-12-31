/* eslint-disable react/prop-types */
// src/layouts/AdminSponsorsPage.jsx — Nhà tài trợ: logo, hạng, giải áp dụng, thứ tự hiện
import { useEffect, useMemo, useRef, useState } from "react";
import Icon from "@mui/material/Icon";
import { toast } from "react-toastify";
import {
  Autocomplete,
  Box,
  Button,
  Checkbox,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  LinearProgress,
  MenuItem,
  TextField,
} from "dreamspos/ui";
import {
  Empty,
  FilterBar,
  Fold,
  MoreMenu,
  PageTop,
  Pick,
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
  useGetSponsorsQuery,
  useCreateSponsorMutation,
  useUpdateSponsorMutation,
  useDeleteSponsorMutation,
} from "slices/sponsorsApiSlice";
import { useGetTournamentsQuery } from "slices/tournamentsApiSlice";
import { useUploadV2Mutation } from "slices/uploadApiSlice";
import { LoadError, LoadRows, Pager, Thumb, errorText } from "./noidung/parts";

// Giá trị gửi lên máy chủ giữ nguyên tiếng Anh, chỉ đổi chữ hiện ra
const TIERS = [
  { value: "Platinum", label: "Bạch kim" },
  { value: "Gold", label: "Vàng" },
  { value: "Silver", label: "Bạc" },
  { value: "Bronze", label: "Đồng" },
  { value: "Partner", label: "Đối tác" },
  { value: "Media", label: "Truyền thông" },
  { value: "Other", label: "Khác" },
];
const tierLabel = (v) => TIERS.find((t) => t.value === v)?.label || v || "Khác";

// Giữ ảnh chất lượng cao lúc tải lên: chỉ đổi sang webp và giới hạn kích thước, phần thu nhỏ để dùng
// trên livestream do chính bảng điểm livestream xử lý theo khung hiển thị.
const SPONSOR_LOGO_MAX_W = 1600;
const SPONSOR_LOGO_MAX_H = 1600;
const SPONSOR_LOGO_QUALITY = 92;

/* ===== Crop ảnh logo (tự viết, không thêm thư viện) ===== */
function ImageCropDialog({ open, file, uploading, onCancel, onConfirm }) {
  const [imgUrl, setImgUrl] = useState("");
  const [nat, setNat] = useState({ w: 0, h: 0 });
  const [crop, setCrop] = useState(null); // toạ độ theo pixel GỐC {x,y,w,h}
  const imgRef = useRef(null);
  const dragRef = useRef(null);
  const DISP_W = Math.min(560, window.innerWidth - 96);
  const DISP_H = 400;
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

  useEffect(() => {
    setCrop(null);
    setNat({ w: 0, h: 0 });
    if (!file) {
      setImgUrl("");
      return undefined;
    }
    const url = URL.createObjectURL(file);
    setImgUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const scale = nat.w && nat.h ? Math.min(DISP_W / nat.w, DISP_H / nat.h, 1) : 1;

  const onImgLoad = (e) => {
    const w = e.target.naturalWidth || 0;
    const h = e.target.naturalHeight || 0;
    setNat({ w, h });
    const cw = Math.round(w * 0.9);
    const ch = Math.round(h * 0.9);
    setCrop({ x: Math.round((w - cw) / 2), y: Math.round((h - ch) / 2), w: cw, h: ch });
  };

  useEffect(() => {
    const onMove = (ev) => {
      const d = dragRef.current;
      if (!d) return;
      const dx = (ev.clientX - d.sx) / scale;
      const dy = (ev.clientY - d.sy) / scale;
      let { x, y, w, h } = d.c;
      const MIN = 16;
      if (d.mode === "move") {
        x = clamp(x + dx, 0, nat.w - w);
        y = clamp(y + dy, 0, nat.h - h);
      } else {
        if (d.mode.includes("w")) {
          const nx = clamp(x + dx, 0, x + w - MIN);
          w += x - nx;
          x = nx;
        }
        if (d.mode.includes("e")) w = clamp(w + dx, MIN, nat.w - x);
        if (d.mode.includes("n")) {
          const ny = clamp(y + dy, 0, y + h - MIN);
          h += y - ny;
          y = ny;
        }
        if (d.mode.includes("s")) h = clamp(h + dy, MIN, nat.h - y);
      }
      setCrop({ x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h) });
    };
    const onUp = () => {
      dragRef.current = null;
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
  }, [scale, nat]);

  const startDrag = (mode) => (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    if (!crop) return;
    dragRef.current = { mode, sx: ev.clientX, sy: ev.clientY, c: crop };
  };

  const doCrop = () => {
    if (!crop || !imgRef.current || !nat.w) return;
    const canvas = document.createElement("canvas");
    canvas.width = crop.w;
    canvas.height = crop.h;
    const cx = canvas.getContext("2d");
    cx.drawImage(imgRef.current, crop.x, crop.y, crop.w, crop.h, 0, 0, crop.w, crop.h);
    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        const base = String(file?.name || "sponsor").replace(/\.[^.]+$/, "");
        onConfirm(new File([blob], `${base}-crop.png`, { type: "image/png" }));
      },
      "image/png"
    );
  };

  const dispW = Math.round(nat.w * scale);
  const dispH = Math.round(nat.h * scale);
  const box = crop
    ? { left: crop.x * scale, top: crop.y * scale, width: crop.w * scale, height: crop.h * scale }
    : null;
  const handleSx = {
    position: "absolute",
    width: 14,
    height: 14,
    bgcolor: "#fff",
    border: "2px solid var(--dp-primary)",
    borderRadius: "50%",
    boxSizing: "border-box",
  };

  return (
    <Dialog open={open} onClose={onCancel} maxWidth="md">
      <DialogTitle>Cắt ảnh logo</DialogTitle>
      <DialogContent>
        <p className="kit-sub">
          Kéo khung để di chuyển, kéo bốn góc để đổi kích thước. Chỉ phần trong khung được dùng.
        </p>
        <Box
          sx={{
            mt: 1.5,
            display: "flex",
            justifyContent: "center",
            bgcolor: "#111",
            borderRadius: 1,
            p: 1,
          }}
        >
          <Box
            sx={{
              position: "relative",
              width: dispW || 200,
              height: dispH || 120,
              touchAction: "none",
              userSelect: "none",
            }}
          >
            {imgUrl && (
              <img
                ref={imgRef}
                src={imgUrl}
                onLoad={onImgLoad}
                draggable={false}
                alt=""
                style={{ width: dispW || "auto", height: dispH || "auto", display: "block" }}
              />
            )}
            {box && (
              <Box
                onPointerDown={startDrag("move")}
                sx={{
                  position: "absolute",
                  left: box.left,
                  top: box.top,
                  width: box.width,
                  height: box.height,
                  border: "2px solid var(--dp-primary)",
                  boxShadow: "0 0 0 9999px rgba(0,0,0,0.45)",
                  cursor: "move",
                  boxSizing: "border-box",
                }}
              >
                <Box onPointerDown={startDrag("nw")} sx={{ ...handleSx, left: -8, top: -8, cursor: "nwse-resize" }} />
                <Box onPointerDown={startDrag("ne")} sx={{ ...handleSx, right: -8, top: -8, cursor: "nesw-resize" }} />
                <Box onPointerDown={startDrag("sw")} sx={{ ...handleSx, left: -8, bottom: -8, cursor: "nesw-resize" }} />
                <Box onPointerDown={startDrag("se")} sx={{ ...handleSx, right: -8, bottom: -8, cursor: "nwse-resize" }} />
              </Box>
            )}
          </Box>
        </Box>
        {crop && (
          <p className="kit-sub kit-num" style={{ marginTop: 8 }}>
            Khung cắt: {crop.w}×{crop.h} điểm ảnh
          </p>
        )}
      </DialogContent>
      <DialogActions>
        <Button variant="outlined" color="inherit" onClick={onCancel} disabled={uploading}>
          Huỷ
        </Button>
        <Button variant="outlined" color="inherit" onClick={() => onConfirm(file)} disabled={uploading}>
          Dùng ảnh gốc
        </Button>
        <Button variant="contained" onClick={doCrop} disabled={uploading || !crop}>
          Cắt và dùng
        </Button>
      </DialogActions>
    </Dialog>
  );
}

const EMPTY = {
  name: "",
  slug: "",
  logoUrl: "",
  websiteUrl: "",
  refLink: "",
  tier: "Other",
  description: "",
  featured: false,
  weight: 0,
  tournamentIds: [],
};

function Row({ s, busy, onEdit, onDelete, onFeatured, onWeight }) {
  const [all, setAll] = useState(false);
  const ts = Array.isArray(s.tournaments) ? s.tournaments.filter(Boolean) : [];
  const shown = all ? ts : ts.slice(0, 2);
  const link = s.refLink || s.websiteUrl;
  return (
    <li
      className="kit-item ct-row ct-pic"
      style={{ "--ct": "96px minmax(180px, 1.1fr) minmax(200px, 1.4fr) 170px auto" }}
    >
      <Thumb src={s.logoUrl} w={96} h={54} fit="contain" />
      <div>
        <button type="button" className="kit-item-name" onClick={() => onEdit(s)}>
          {s.name}
        </button>
        <div className="ct-tags">
          <Tag>{tierLabel(s.tier)}</Tag>
          {s.featured ? <Tag tone="good">Nổi bật</Tag> : null}
        </div>
      </div>
      <div>
        {ts.length ? (
          <div className="ct-tags" style={{ marginTop: 0 }}>
            {shown.map((t) => (
              <span key={t._id}>{t.name}</span>
            ))}
            {ts.length > 2 ? (
              <button type="button" className="kit-link" onClick={() => setAll((v) => !v)}>
                {all ? "Thu gọn" : `và ${ts.length - 2} giải khác`}
              </button>
            ) : null}
          </div>
        ) : (
          <span className="kit-sub">Chưa gắn với giải nào</span>
        )}
      </div>
      <div className="kit-row">
        <span className="kit-sub">Độ ưu tiên</span>
        <strong className="kit-num">{s.weight ?? 0}</strong>
        <span>
          <button
            type="button"
            className="kit-icon"
            aria-label={`Tăng ưu tiên của ${s.name}`}
            title="Hiện lên trước"
            disabled={busy}
            onClick={() => onWeight(s, 1)}
          >
            <Icon>arrow_upward</Icon>
          </button>
          <button
            type="button"
            className="kit-icon"
            aria-label={`Giảm ưu tiên của ${s.name}`}
            title="Hiện ra sau"
            disabled={busy}
            onClick={() => onWeight(s, -1)}
          >
            <Icon>arrow_downward</Icon>
          </button>
        </span>
      </div>
      <div className="ct-do">
        <Button size="small" variant="outlined" color="inherit" onClick={() => onEdit(s)}>
          Sửa
        </Button>
        <MoreMenu
          label={`Thao tác khác với ${s.name}`}
          items={[
            {
              label: s.featured ? "Bỏ nổi bật" : "Đánh dấu nổi bật",
              icon: s.featured ? "star" : "star_outline",
              disabled: busy,
              onClick: () => onFeatured(s),
            },
            link && {
              label: "Mở trang của nhà tài trợ",
              hint: link,
              icon: "open_in_new",
              onClick: () => window.open(link, "_blank", "noopener,noreferrer"),
            },
            "-",
            {
              label: "Xoá nhà tài trợ",
              icon: "delete",
              danger: true,
              onClick: () => onDelete(s),
            },
          ]}
        />
      </div>
    </li>
  );
}

export default function AdminSponsorsPage() {
  const [search, setSearch] = useState("");
  const [tier, setTier] = useState("");
  const [featuredOnly, setFeaturedOnly] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [tournamentFilter, setTournamentFilter] = useState(null); // { _id, name }
  const [tSearch, setTSearch] = useState("");
  const filterBy = (set) => (v) => {
    set(v);
    setPage(1);
  };

  const queryArgs = useMemo(
    () => ({
      page,
      limit: pageSize,
      search: search || undefined,
      tier: tier || undefined,
      featured: featuredOnly ? 1 : undefined,
      sort: "weight:desc,createdAt:desc",
      tournamentId: tournamentFilter?._id,
    }),
    [page, pageSize, search, tier, featuredOnly, tournamentFilter]
  );
  const { data, isFetching, error, refetch } = useGetSponsorsQuery(queryArgs, {
    refetchOnMountOrArgChange: true,
  });
  const rows = data?.items || [];

  const { data: tRes, isFetching: tLoading } = useGetTournamentsQuery({ q: tSearch || "" });
  const tournamentOptions = useMemo(() => tRes?.tournaments || [], [tRes]);

  const [createSponsor, { isLoading: creating }] = useCreateSponsorMutation();
  const [updateSponsor, { isLoading: updating }] = useUpdateSponsorMutation();
  const [deleteSponsor, { isLoading: deleting }] = useDeleteSponsorMutation();
  const [uploadV2, { isLoading: uploading }] = useUploadV2Mutation();
  const saving = creating || updating || deleting;

  const [formOpen, setFormOpen] = useState(false);
  const [editItem, setEditItem] = useState(null);
  const [form, setForm] = useState(EMPTY);
  const [selectedTournaments, setSelectedTournaments] = useState([]);
  const set = (key) => (e) => {
    const { value } = e.target;
    setForm((f) => ({ ...f, [key]: value }));
  };

  const [previewUrl, setPreviewUrl] = useState("");
  const [cropFile, setCropFile] = useState(null);
  const [cropOpen, setCropOpen] = useState(false);
  const fileInputRef = useRef(null);
  useEffect(() => () => previewUrl && URL.revokeObjectURL(previewUrl), [previewUrl]);

  const openCreate = () => {
    setEditItem(null);
    setForm(EMPTY);
    setSelectedTournaments([]);
    setPreviewUrl("");
    setFormOpen(true);
  };
  const openEdit = (row) => {
    setEditItem(row);
    const ts = Array.isArray(row.tournaments) ? row.tournaments.filter(Boolean) : [];
    setSelectedTournaments(ts);
    setForm({
      name: row.name || "",
      slug: row.slug || "",
      logoUrl: row.logoUrl || "",
      websiteUrl: row.websiteUrl || "",
      refLink: row.refLink || "",
      tier: row.tier || "Other",
      description: row.description || "",
      featured: !!row.featured,
      weight: row.weight ?? 0,
      tournamentIds: ts.map((x) => x?._id).filter(Boolean),
    });
    setPreviewUrl("");
    setFormOpen(true);
  };

  const submitForm = async () => {
    try {
      const payload = {
        ...form,
        weight: Number(form.weight) || 0,
        tournamentIds: form.tournamentIds || [],
      };
      if (editItem?._id) {
        await updateSponsor({ id: editItem._id, ...payload }).unwrap();
        toast.success("Đã lưu nhà tài trợ");
      } else {
        await createSponsor(payload).unwrap();
        toast.success("Đã thêm nhà tài trợ");
      }
      setFormOpen(false);
      refetch();
    } catch (e) {
      toast.error(errorText(e, "Chưa lưu được nhà tài trợ"));
    }
  };

  const handleDelete = async (row) => {
    const ts = (row.tournaments || []).filter(Boolean).length;
    const ok = await confirmDialog({
      title: "Xoá nhà tài trợ này?",
      text: `"${row.name}" sẽ bị xoá và không khôi phục được.`,
      items: ts ? [`Logo sẽ không còn hiện ở ${ts} giải đang gắn`] : undefined,
      confirm: "Xoá nhà tài trợ",
      danger: true,
    });
    if (!ok) return;
    try {
      await deleteSponsor(row._id).unwrap();
      toast.success("Đã xoá nhà tài trợ");
      refetch();
    } catch (e) {
      toast.error(errorText(e, "Chưa xoá được nhà tài trợ"));
    }
  };

  const toggleFeatured = async (row) => {
    try {
      await updateSponsor({ id: row._id, featured: !row.featured }).unwrap();
      toast.success(row.featured ? "Đã bỏ nổi bật" : "Đã đánh dấu nổi bật");
      refetch();
    } catch (e) {
      toast.error(errorText(e, "Chưa đổi được"));
    }
  };

  const bumpWeight = async (row, delta) => {
    try {
      await updateSponsor({ id: row._id, weight: (row.weight || 0) + delta }).unwrap();
      refetch();
    } catch (e) {
      toast.error(errorText(e, "Chưa đổi được độ ưu tiên"));
    }
  };

  // Chọn tệp → mở hộp cắt ảnh trước khi tải lên
  const onPickFile = (e) => {
    const file = e.target.files?.[0];
    if (e.target) e.target.value = ""; // cho phép chọn lại cùng một tệp
    if (!file) return;
    setCropFile(file);
    setCropOpen(true);
  };
  const closeCrop = () => {
    setCropOpen(false);
    setCropFile(null);
  };

  const uploadLogoFile = async (file) => {
    if (!file) return;
    setPreviewUrl(URL.createObjectURL(file));
    try {
      const res = await uploadV2({
        file,
        format: "webp",
        width: SPONSOR_LOGO_MAX_W,
        height: SPONSOR_LOGO_MAX_H,
        quality: SPONSOR_LOGO_QUALITY,
      }).unwrap();
      const url = res?.url || res?.secure_url || res?.path || res?.data?.url || res?.data?.path;
      if (url) setForm((s) => ({ ...s, logoUrl: url }));
      else toast.warning("Ảnh đã tải lên nhưng máy chủ không trả về đường dẫn. Hãy thử lại.");
    } catch (err) {
      toast.error(errorText(err, "Chưa tải được ảnh lên"));
    }
  };

  const filtering = Boolean(search || tier || featuredOnly || tournamentFilter);
  const clear = () => {
    setSearch("");
    setTier("");
    setFeaturedOnly(false);
    setTournamentFilter(null);
    setTSearch("");
    setPage(1);
  };

  let body;
  if (error && !data) body = <LoadError what="danh sách nhà tài trợ" error={error} onRetry={refetch} />;
  else if (!data) body = <LoadRows />;
  else if (!rows.length) {
    body = filtering ? (
      <Empty
        icon="search_off"
        title="Không có nhà tài trợ nào khớp"
        action={
          <Button variant="outlined" color="inherit" onClick={clear}>
            Xoá lọc
          </Button>
        }
      />
    ) : (
      <Empty
        icon="handshake"
        title="Chưa có nhà tài trợ nào"
        text="Thêm nhà tài trợ rồi gắn với giải để logo hiện ở trang giải và trên livestream."
        action={
          <Button variant="outlined" onClick={openCreate}>
            Thêm nhà tài trợ
          </Button>
        }
      />
    );
  } else {
    body = (
      <>
        <ul className="kit-list" aria-busy={isFetching} style={{ opacity: isFetching ? 0.6 : 1 }}>
          {rows.map((s) => (
            <Row
              key={s._id}
              s={s}
              busy={updating}
              onEdit={openEdit}
              onDelete={handleDelete}
              onFeatured={toggleFeatured}
              onWeight={bumpWeight}
            />
          ))}
        </ul>
        <Pager
          page={page}
          pageSize={pageSize}
          shown={rows.length}
          total={data.total || 0}
          unit="nhà tài trợ"
          onPage={setPage}
          onPageSize={filterBy(setPageSize)}
          sizes={[20, 10, 50, 100]}
        />
      </>
    );
  }

  return (
    <DashboardLayout>
      <DashboardNavbar />
      <PageTop
        desc="Logo hiện ở trang giải và trên livestream. Độ ưu tiên cao hơn thì hiện trước."
        actions={
          <>
            <Button
              variant="outlined"
              color="inherit"
              startIcon={<Icon>refresh</Icon>}
              onClick={refetch}
            >
              Tải lại
            </Button>
            <Button variant="contained" startIcon={<Icon>add</Icon>} onClick={openCreate}>
              Thêm nhà tài trợ
            </Button>
          </>
        }
      />
      <div className="kit-stack">
        <FilterBar onClear={filtering ? clear : undefined}>
          <SearchBox
            value={search}
            onChange={filterBy(setSearch)}
            placeholder="Tìm tên nhà tài trợ"
          />
          <Pick
            label="Hạng"
            value={tier}
            onChange={filterBy(setTier)}
            options={[{ value: "", label: "Tất cả" }, ...TIERS]}
          />
          <Segments
            label="Lọc nhà tài trợ nổi bật"
            value={featuredOnly}
            onChange={filterBy(setFeaturedOnly)}
            options={[
              { value: false, label: "Mọi nhà tài trợ" },
              { value: true, label: "Chỉ nổi bật" },
            ]}
          />
          <Autocomplete
            sx={{ width: 260, maxWidth: "100%" }}
            size="small"
            options={tournamentOptions}
            loading={tLoading}
            value={tournamentFilter}
            onChange={(_, v) => filterBy(setTournamentFilter)(v)}
            inputValue={tSearch}
            onInputChange={(_, v) => setTSearch(v)}
            filterOptions={(x) => x} // máy chủ đã lọc sẵn
            openOnFocus
            isOptionEqualToValue={(o, v) => o?._id === v?._id}
            getOptionLabel={(o) => o?.name || ""}
            renderOption={(props, option) => (
              <li {...props} key={option._id}>
                {option.name}
              </li>
            )}
            noOptionsText={tLoading ? "Đang tải…" : "Không có giải nào"}
            renderInput={(params) => <TextField {...params} placeholder="Lọc theo giải đấu" />}
          />
        </FilterBar>
        <Section flush className="ct-flat">
          {body}
        </Section>
      </div>
      <Footer />

      <Dialog open={formOpen} onClose={() => setFormOpen(false)} fullWidth maxWidth="md">
        <DialogTitle>{editItem ? "Sửa nhà tài trợ" : "Thêm nhà tài trợ"}</DialogTitle>
        <DialogContent dividers>
          <div className="ct-form">
            <div className="ct-4">
              <Thumb
                src={previewUrl || form.logoUrl}
                w="100%"
                h={130}
                fit="contain"
                icon="add_photo_alternate"
              />
              {uploading ? <LinearProgress /> : null}
            </div>
            <div className="ct-8">
              <Button
                variant="outlined"
                color="inherit"
                startIcon={<Icon>upload</Icon>}
                disabled={uploading}
                onClick={() => fileInputRef.current?.click()}
              >
                {uploading ? "Đang tải ảnh lên…" : "Chọn logo từ máy"}
              </Button>
              <input ref={fileInputRef} type="file" accept="image/*" hidden onChange={onPickFile} />
              <p className="kit-sub" style={{ margin: "6px 0 12px" }}>
                Nên dùng ảnh rõ nét, nền trong suốt. Ảnh được giữ tối đa {SPONSOR_LOGO_MAX_W} điểm
                ảnh nên lên livestream không bị mờ.
              </p>
              <TextField
                label="Hoặc dán đường dẫn ảnh"
                value={form.logoUrl}
                onChange={set("logoUrl")}
                fullWidth
                placeholder="https://…"
              />
            </div>
            <TextField
              className="ct-8"
              label="Tên nhà tài trợ"
              value={form.name}
              onChange={set("name")}
              fullWidth
              required
            />
            <TextField
              className="ct-4"
              label="Hạng"
              select
              value={form.tier}
              onChange={set("tier")}
              fullWidth
            >
              {TIERS.map((t) => (
                <MenuItem key={t.value} value={t.value}>
                  {t.label}
                </MenuItem>
              ))}
            </TextField>
            <TextField
              className="ct-6"
              label="Trang web"
              value={form.websiteUrl}
              onChange={set("websiteUrl")}
              fullWidth
              placeholder="https://…"
            />
            <TextField
              className="ct-6"
              label="Đường dẫn giới thiệu"
              value={form.refLink}
              onChange={set("refLink")}
              fullWidth
              placeholder="https://…"
              helperText="Có đường dẫn này thì bấm logo sẽ mở nó thay cho trang web."
            />
            <TextField
              label="Mô tả"
              value={form.description}
              onChange={set("description")}
              multiline
              minRows={3}
              fullWidth
            />
            <Autocomplete
              multiple
              disableCloseOnSelect
              options={tournamentOptions}
              loading={tLoading}
              value={selectedTournaments}
              onChange={(_, list) => {
                setSelectedTournaments(list);
                setForm((s) => ({ ...s, tournamentIds: list.map((o) => o?._id).filter(Boolean) }));
              }}
              getOptionLabel={(o) => o?.name || ""}
              isOptionEqualToValue={(o, v) => o?._id === v?._id}
              noOptionsText={tLoading ? "Đang tải…" : "Không có giải nào"}
              renderOption={(props, option, { selected }) => (
                <li {...props} key={option._id}>
                  <Checkbox checked={selected} />
                  {option.name}
                </li>
              )}
              renderInput={(params) => (
                <TextField {...params} label="Hiện ở các giải" placeholder="Chọn giải" />
              )}
            />
            <TextField
              className="ct-4"
              label="Độ ưu tiên"
              type="number"
              value={form.weight}
              onChange={set("weight")}
              fullWidth
              helperText="Số lớn hơn hiện trước."
            />
            <div className="ct-8">
              <SwitchRow
                label="Nhà tài trợ nổi bật"
                hint="Được ưu tiên hiện ở những chỗ chỉ lấy nhà tài trợ nổi bật"
                checked={form.featured}
                onChange={(v) => setForm((s) => ({ ...s, featured: v }))}
              />
            </div>
            <Fold title="Tên trên đường dẫn">
              <TextField
                label="Tên trên đường dẫn (không bắt buộc)"
                value={form.slug}
                onChange={set("slug")}
                fullWidth
                helperText="Để trống thì hệ thống tự tạo từ tên."
              />
            </Fold>
          </div>
        </DialogContent>
        <DialogActions>
          <Button variant="outlined" color="inherit" onClick={() => setFormOpen(false)}>
            Huỷ
          </Button>
          <Button
            onClick={submitForm}
            variant="contained"
            disabled={!form.name?.trim() || saving || uploading}
          >
            {saving ? "Đang lưu…" : editItem ? "Lưu thay đổi" : "Thêm nhà tài trợ"}
          </Button>
        </DialogActions>
      </Dialog>

      <ImageCropDialog
        open={cropOpen}
        file={cropFile}
        uploading={uploading}
        onCancel={closeCrop}
        onConfirm={(f) => {
          closeCrop();
          uploadLogoFile(f);
        }}
      />
    </DashboardLayout>
  );
}
