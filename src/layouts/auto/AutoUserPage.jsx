// src/layouts/auto/AutoUserPage.jsx
// Tạo nhiều tài khoản cùng lúc, hoặc tạo tay từng người.
/* eslint-disable react/prop-types */
import { useEffect, useMemo, useRef, useState } from "react";
import Icon from "@mui/material/Icon";
import { toast } from "react-toastify";
import {
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  InputAdornment,
  LinearProgress,
  MenuItem,
  TextField,
} from "dreamspos/ui";
import { DataGrid } from "dreamspos/ui/DataGrid";
import {
  Empty,
  Facts,
  Fold,
  PageTop,
  SearchBox,
  Section,
  Segments,
  SwitchRow,
  confirmDialog,
  fmtDate,
  fmtNumber,
} from "dreamspos/kit";
import DashboardLayout from "examples/LayoutContainers/DashboardLayout";
import DashboardNavbar from "examples/Navbars/DashboardNavbar";
import Footer from "examples/Footer";
import {
  useCreateAutoUsersMutation,
  usePreviewAutoUsersMutation,
  useUploadAvatarMutation, // nhận trực tiếp File/Blob, field "avatar" được thêm trong slice
} from "slices/tournamentsApiSlice";
import { useAdminCreateUserMutation } from "slices/adminUsersApiSlice";
import { Face, errorText } from "layouts/user/ndShared";
import { GENDER_LABEL, KYC_STATUS, roleText } from "layouts/user/userConstants";

/* Tên tỉnh theo đúng cách máy chủ của tính năng này nhận */
const PROVINCES = [
  "An Giang",
  "Bà Rịa - Vũng Tàu",
  "Bắc Giang",
  "Bắc Kạn",
  "Bạc Liêu",
  "Bắc Ninh",
  "Bến Tre",
  "Bình Định",
  "Bình Dương",
  "Bình Phước",
  "Bình Thuận",
  "Cà Mau",
  "Cần Thơ",
  "Cao Bằng",
  "Đà Nẵng",
  "Đắk Lắk",
  "Đắk Nông",
  "Điện Biên",
  "Đồng Nai",
  "Đồng Tháp",
  "Gia Lai",
  "Hà Giang",
  "Hà Nam",
  "Hà Nội",
  "Hà Tĩnh",
  "Hải Dương",
  "Hải Phòng",
  "Hậu Giang",
  "Hòa Bình",
  "Hưng Yên",
  "Khánh Hòa",
  "Kiên Giang",
  "Kon Tum",
  "Lai Châu",
  "Lâm Đồng",
  "Lạng Sơn",
  "Lào Cai",
  "Long An",
  "Nam Định",
  "Nghệ An",
  "Ninh Bình",
  "Ninh Thuận",
  "Phú Thọ",
  "Phú Yên",
  "Quảng Bình",
  "Quảng Nam",
  "Quảng Ngãi",
  "Quảng Ninh",
  "Quảng Trị",
  "Sóc Trăng",
  "Sơn La",
  "Tây Ninh",
  "Thái Bình",
  "Thái Nguyên",
  "Thanh Hóa",
  "Thừa Thiên Huế",
  "Tiền Giang",
  "TP. Hồ Chí Minh",
  "Trà Vinh",
  "Tuyên Quang",
  "Vĩnh Long",
  "Vĩnh Phúc",
  "Yên Bái",
];

function toCSV(rows) {
  if (!rows?.length) return "";
  const cols = [
    "name",
    "email",
    "role",
    "verified",
    "gender",
    "province",
    "nickname",
    "phone",
    "dob",
    "cccd",
    "cccdStatus",
    "plainPassword",
    "_id",
    "createdAt",
  ];
  const esc = (v) => {
    if (v === null || v === undefined) return "";
    const s = String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines = [cols.join(","), ...rows.map((r) => cols.map((c) => esc(r[c] ?? "")).join(","))];
  return lines.join("\n");
}

/* ------------------ Utils ------------------ */
const randFrom = (arr) => arr[Math.floor(Math.random() * arr.length)];
const genPassword = (len = 12) => {
  const U = "ABCDEFGHJKLMNPQRSTUVWXYZ";
  const L = "abcdefghijkmnopqrstuvwxyz";
  const D = "23456789";
  const S = "!@#$%^&*()-_=+[]{}";
  const all = U + L + D + S;
  const base = [randFrom(U), randFrom(L), randFrom(D), randFrom(S)];
  while (base.length < len) base.push(randFrom(all));
  for (let i = base.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [base[i], base[j]] = [base[j], base[i]];
  }
  return base.join("");
};

const VERIFIED_LABEL = { pending: "Chờ xác minh", verified: "Đã xác minh" };
const asOptions = (map) => Object.entries(map).map(([value, label]) => ({ value, label }));

function PasswordField({ value, onChange, onShuffle, ...rest }) {
  const [show, setShow] = useState(false);
  return (
    <TextField
      fullWidth
      autoComplete="new-password"
      type={show ? "text" : "password"}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      InputProps={{
        endAdornment: (
          <InputAdornment position="end">
            <IconButton
              edge="end"
              aria-label={show ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
              onClick={() => setShow((v) => !v)}
            >
              <Icon fontSize="small">{show ? "visibility_off" : "visibility"}</Icon>
            </IconButton>
            {onShuffle ? (
              <IconButton edge="end" aria-label="Tạo mật khẩu khác" onClick={onShuffle}>
                <Icon fontSize="small">shuffle</Icon>
              </IconButton>
            ) : null}
          </InputAdornment>
        ),
      }}
      {...rest}
    />
  );
}

/* ------------------ Tạo tay một tài khoản ------------------ */
function ManualCreateUserDialog({ onClose, onCreated }) {
  const [uploadAvatar, { isLoading: uploading }] = useUploadAvatarMutation();
  const [adminCreateUser, { isLoading: creating }] = useAdminCreateUserMutation();
  const fileRef = useRef(null);
  const [form, setForm] = useState(() => ({
    name: "",
    nickname: "",
    phone: "",
    password: genPassword(12),
    avatarFile: null,
    avatarPreview: "",
  }));
  const set = (patch) => setForm((s) => ({ ...s, ...patch }));
  const busy = uploading || creating;

  // Thu hồi ảnh xem trước khi đổi ảnh hoặc đóng hộp
  useEffect(
    () => () => {
      if (form.avatarPreview) URL.revokeObjectURL(form.avatarPreview);
    },
    [form.avatarPreview]
  );

  const onPickAvatar = (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    if (!f.type.startsWith("image/")) {
      toast.error("Tệp này không phải ảnh, hãy chọn ảnh khác");
      return;
    }
    set({ avatarFile: f, avatarPreview: URL.createObjectURL(f) });
  };
  const clearAvatar = () => {
    set({ avatarFile: null, avatarPreview: "" });
    if (fileRef.current) fileRef.current.value = "";
  };

  const canSubmit = Boolean(form.name.trim() && form.nickname.trim() && form.password);

  const handleCreate = async () => {
    try {
      let avatarUrl = "";
      if (form.avatarFile) {
        const up = await uploadAvatar(form.avatarFile).unwrap();
        avatarUrl =
          up?.url ||
          up?.avatar ||
          up?.path ||
          up?.Location ||
          up?.secure_url ||
          up?.data?.url ||
          "";
      }
      const payload = {
        role: "user",
        name: form.name.trim(),
        nickname: form.nickname.trim(),
        phone: form.phone.trim(),
        password: form.password.trim() || genPassword(12),
        verified: "pending",
        gender: "unspecified",
      };
      if (avatarUrl) payload.avatar = avatarUrl;
      const res = await adminCreateUser(payload).unwrap();
      toast.success(`Đã tạo tài khoản cho ${payload.name}`);
      onCreated({ plainPassword: payload.password, ...(res?.user || res) });
      onClose();
    } catch (e) {
      toast.error(errorText(e, "Chưa tạo được tài khoản"));
    }
  };

  return (
    <Dialog open onClose={busy ? undefined : onClose} maxWidth="sm" fullWidth>
      <DialogTitle>Tạo một tài khoản</DialogTitle>
      <DialogContent>
        <div className="kit-stack">
          <div className="nd-person">
            <Face src={form.avatarPreview} name={form.name || form.nickname} size="lg" />
            <div className="kit-row">
              <Button
                component="label"
                size="small"
                variant="outlined"
                color="inherit"
                disabled={busy}
              >
                Chọn ảnh đại diện
                <input ref={fileRef} type="file" hidden accept="image/*" onChange={onPickAvatar} />
              </Button>
              {form.avatarPreview ? (
                <Button size="small" color="error" disabled={busy} onClick={clearAvatar}>
                  Bỏ ảnh
                </Button>
              ) : null}
            </div>
          </div>
          <div className="nd-form">
            <TextField
              className="nd-full"
              fullWidth
              required
              label="Họ tên"
              value={form.name}
              onChange={(e) => set({ name: e.target.value })}
            />
            <TextField
              fullWidth
              required
              label="Biệt danh"
              helperText="Không được trùng với người khác"
              value={form.nickname}
              onChange={(e) => set({ nickname: e.target.value })}
            />
            <TextField
              fullWidth
              label="Số điện thoại"
              value={form.phone}
              onChange={(e) => set({ phone: e.target.value })}
              inputProps={{ inputMode: "tel" }}
            />
            <PasswordField
              className="nd-full"
              required
              label="Mật khẩu"
              helperText="Đã tạo sẵn một mật khẩu ngẫu nhiên. Bấm hình con mắt để xem rồi gửi cho người dùng."
              value={form.password}
              onChange={(password) => set({ password })}
              onShuffle={() => set({ password: genPassword(12) })}
            />
          </div>
          {busy ? <LinearProgress /> : null}
        </div>
      </DialogContent>
      <DialogActions>
        <Button variant="outlined" color="inherit" onClick={onClose} disabled={busy}>
          Huỷ
        </Button>
        <Button variant="contained" onClick={handleCreate} disabled={!canSubmit || busy}>
          {busy ? "Đang tạo…" : "Tạo tài khoản"}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

function Line({ title, hint, children }) {
  return (
    <div className="nd-block">
      <h6>{title}</h6>
      {hint ? <p>{hint}</p> : null}
      {children}
    </div>
  );
}

/* ------------------ Trang chính ------------------ */
export default function AutoUserPage() {
  const [form, setForm] = useState({
    count: 10,
    role: "user",
    emailDomain: "example.com",
    passwordMode: "random",
    fixedPassword: "P@ssw0rd!",
    randomLength: 10,
    verified: "pending",
    withCCCD: false,
    cccdStatus: "unverified",
    gender: "unspecified",
    province: "",
    seed: "",
  });
  const set = (key) => (val) => setForm((s) => ({ ...s, [key]: val }));
  const type = (key) => (e) => set(key)(e.target.value);

  const [preview, { isLoading: loadingPreview }] = usePreviewAutoUsersMutation();
  const [createUsers, { isLoading: loadingCreate }] = useCreateAutoUsersMutation();
  const busy = loadingPreview || loadingCreate;

  const [rows, setRows] = useState([]);
  const [created, setCreated] = useState(false); // bảng đang hiện là tài khoản đã tạo thật
  const [filter, setFilter] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [openManual, setOpenManual] = useState(false);

  const payload = useMemo(() => {
    const p = { ...form };
    if (!p.seed) delete p.seed;
    if (!p.province) delete p.province;
    if (p.passwordMode !== "fixed") delete p.fixedPassword;
    return p;
  }, [form]);

  const count = Number(form.count) || 0;
  const who = `${fmtNumber(count)} tài khoản ${roleText(form.role).toLowerCase()}`;
  const badCount = count < 1 || count > 1000;

  const doPreview = async () => {
    try {
      const res = await preview(payload).unwrap();
      setRows(res.users || []);
      setCreated(false);
      toast.info(`Xem trước ${fmtNumber(res.count)} tài khoản, chưa tạo gì`);
    } catch (e) {
      toast.error(errorText(e, "Chưa xem trước được"));
    }
  };
  const doCreate = async () => {
    const ok = await confirmDialog({
      title: `Tạo ${who}?`,
      text: "Các tài khoản này đăng nhập được ngay. Hãy tải danh sách về sau khi tạo để giữ mật khẩu.",
      confirm: "Tạo tài khoản",
    });
    if (!ok) return;
    try {
      const res = await createUsers(payload).unwrap();
      setRows(res.users || []);
      setCreated(true);
      toast.success(`Đã tạo ${fmtNumber(res.created)} tài khoản`);
    } catch (e) {
      toast.error(errorText(e, "Chưa tạo được tài khoản"));
    }
  };

  const filteredRows = useMemo(() => {
    if (!filter) return rows;
    const q = filter.toLowerCase();
    return rows.filter((r) => [r.name, r.email, r.nickname].some((v) => v?.toLowerCase().includes(q)));
  }, [rows, filter]);
  const gridRows = useMemo(
    () => filteredRows.map((r, i) => ({ id: r._id || `${r.email || "row"}-${i}`, stt: i + 1, ...r })),
    [filteredRows]
  );

  const downloadCSV = () => {
    const blob = new Blob([toCSV(filteredRows)], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "auto-users.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  const columns = useMemo(
    () => [
      { field: "stt", headerName: "STT", width: 70, sortable: false },
      { field: "name", headerName: "Họ tên", flex: 1, minWidth: 160 },
      { field: "nickname", headerName: "Biệt danh", width: 150 },
      { field: "email", headerName: "Email", flex: 1.2, minWidth: 220 },
      { field: "phone", headerName: "Số điện thoại", width: 140 },
      {
        field: "plainPassword",
        headerName: "Mật khẩu",
        width: 150,
        sortable: false,
        filterable: false,
        renderCell: (params) =>
          params.value ? (
            <span className="nd-code">{showPassword ? params.value : "••••••••"}</span>
          ) : (
            ""
          ),
      },
      {
        field: "role",
        headerName: "Vai trò",
        width: 130,
        renderCell: ({ value }) => (value ? roleText(value) : ""),
      },
      {
        field: "verified",
        headerName: "Xác minh",
        width: 130,
        renderCell: ({ value }) => VERIFIED_LABEL[value] || value || "",
      },
      {
        field: "gender",
        headerName: "Giới tính",
        width: 110,
        renderCell: ({ value }) => GENDER_LABEL[value] || value || "",
      },
      { field: "province", headerName: "Tỉnh, thành phố", width: 160 },
      {
        field: "dob",
        headerName: "Ngày sinh",
        width: 120,
        renderCell: ({ value }) => fmtDate(value, ""),
      },
      { field: "cccd", headerName: "Số căn cước", width: 150 },
      {
        field: "cccdStatus",
        headerName: "Căn cước",
        width: 130,
        renderCell: ({ value }) => KYC_STATUS[value]?.label || value || "",
      },
      { field: "_id", headerName: "Mã nội bộ", flex: 1, minWidth: 220 },
    ],
    [showPassword]
  );

  return (
    <DashboardLayout>
      <DashboardNavbar />
      <PageTop
        desc="Tạo nhiều tài khoản cùng lúc với thông tin sinh sẵn, tự tránh trùng lặp. Có thể xem trước rồi mới tạo."
        actions={
          <Button
            variant="outlined"
            color="inherit"
            startIcon={<Icon>person_add</Icon>}
            onClick={() => setOpenManual(true)}
          >
            Tạo một tài khoản
          </Button>
        }
      />
      <div className="kit-stack">
        <div className="kit-split">
          <Section title="Tài khoản sẽ tạo">
            <Line
              title="Vai trò"
              hint={
                form.role === "user"
                  ? "Mỗi người dùng có sẵn biệt danh, số điện thoại và ngày sinh."
                  : undefined
              }
            >
              <Segments
                label="Vai trò"
                value={form.role}
                onChange={set("role")}
                options={["user", "referee", "admin"].map((v) => ({ value: v, label: roleText(v) }))}
              />
            </Line>
            <div className="nd-block nd-form">
              <TextField
                fullWidth
                label="Số lượng"
                type="number"
                inputProps={{ min: 1, max: 1000 }}
                value={form.count}
                error={badCount}
                helperText="Từ 1 đến 1.000"
                onChange={(e) => set("count")(Number(e.target.value))}
              />
              <TextField
                fullWidth
                label="Đuôi email"
                placeholder="example.com"
                helperText="Dùng để đặt email, ví dụ caulacbo.vn"
                value={form.emailDomain}
                onChange={type("emailDomain")}
                InputProps={{ startAdornment: <InputAdornment position="start">@</InputAdornment> }}
              />
            </div>
            <Line title="Mật khẩu">
              <div className="kit-stack">
                <div>
                  <Segments
                    label="Cách đặt mật khẩu"
                    value={form.passwordMode}
                    onChange={set("passwordMode")}
                    options={[
                      { value: "random", label: "Mỗi người một mật khẩu ngẫu nhiên" },
                      { value: "fixed", label: "Dùng chung một mật khẩu" },
                    ]}
                  />
                </div>
                <div className="nd-form">
                  {form.passwordMode === "fixed" ? (
                    <PasswordField
                      label="Mật khẩu dùng chung"
                      value={form.fixedPassword}
                      onChange={set("fixedPassword")}
                    />
                  ) : (
                    <TextField
                      fullWidth
                      label="Độ dài mật khẩu"
                      type="number"
                      value={form.randomLength}
                      onChange={(e) => set("randomLength")(Number(e.target.value))}
                    />
                  )}
                </div>
              </div>
            </Line>
            <div className="nd-block kit-row" style={{ gap: "16px 32px" }}>
              <div>
                <h6>Trạng thái xác minh</h6>
                <Segments
                  label="Trạng thái xác minh"
                  value={form.verified}
                  onChange={set("verified")}
                  options={asOptions(VERIFIED_LABEL)}
                />
              </div>
              <div>
                <h6>Giới tính</h6>
                <Segments
                  label="Giới tính"
                  value={form.gender}
                  onChange={set("gender")}
                  options={asOptions(GENDER_LABEL)}
                />
              </div>
            </div>
            <div style={{ marginTop: 18 }}>
              <Fold title="Tỉnh, căn cước và tuỳ chọn khác">
                <div className="nd-form">
                  <TextField
                    select
                    fullWidth
                    label="Tỉnh, thành phố"
                    value={form.province}
                    onChange={type("province")}
                  >
                    <MenuItem value="">Ngẫu nhiên</MenuItem>
                    {PROVINCES.map((p) => (
                      <MenuItem key={p} value={p}>
                        {p}
                      </MenuItem>
                    ))}
                  </TextField>
                  <TextField
                    fullWidth
                    label="Khoá lặp lại (không bắt buộc)"
                    helperText="Gõ cùng một chữ thì lần nào cũng ra cùng danh sách"
                    value={form.seed}
                    onChange={type("seed")}
                  />
                </div>
                <SwitchRow
                  label="Kèm số căn cước"
                  hint="Mỗi tài khoản có một số căn cước sinh ngẫu nhiên."
                  checked={form.withCCCD}
                  onChange={set("withCCCD")}
                />
                {form.withCCCD ? (
                  <div className="nd-form">
                    <TextField
                      select
                      fullWidth
                      label="Trạng thái căn cước"
                      value={form.cccdStatus}
                      onChange={type("cccdStatus")}
                    >
                      {Object.entries(KYC_STATUS).map(([v, s]) => (
                        <MenuItem key={v} value={v}>
                          {s.label}
                        </MenuItem>
                      ))}
                    </TextField>
                  </div>
                ) : null}
              </Fold>
            </div>
          </Section>

          <Section title={badCount ? "Số lượng chưa đúng" : `Sắp tạo ${who}`}>
            <Facts
              rows={[
                ["Email", `…@${form.emailDomain || "example.com"}`],
                ["Mật khẩu", form.passwordMode === "fixed" ? "Dùng chung" : "Ngẫu nhiên"],
                ["Xác minh", VERIFIED_LABEL[form.verified]],
                ["Tỉnh", form.province || "Ngẫu nhiên"],
              ]}
            />
            <div className="kit-row" style={{ marginTop: 18 }}>
              <Button
                variant="outlined"
                color="inherit"
                onClick={doPreview}
                disabled={busy || badCount}
              >
                {loadingPreview ? "Đang tính…" : "Xem trước"}
              </Button>
              <Button variant="contained" onClick={doCreate} disabled={busy || badCount}>
                {loadingCreate ? "Đang tạo…" : "Tạo tài khoản"}
              </Button>
            </div>
            {busy ? <LinearProgress sx={{ mt: 2 }} /> : null}
          </Section>
        </div>

        <Section
          flush
          title={
            rows.length
              ? `${created ? "Đã tạo" : "Xem trước"} ${fmtNumber(rows.length)} tài khoản`
              : "Danh sách"
          }
          desc={
            rows.length
              ? created
                ? "Tải danh sách về ngay: rời trang này là không xem lại được mật khẩu."
                : "Chưa tạo gì. Lúc tạo thật, thông tin có thể khác nếu không dùng khoá lặp lại."
              : undefined
          }
          actions={
            rows.length ? (
              <>
                <SearchBox value={filter} onChange={setFilter} placeholder="Tên, email, biệt danh" />
                {rows.some((r) => r.plainPassword) ? (
                  <Button
                    size="small"
                    variant="outlined"
                    color="inherit"
                    onClick={() => setShowPassword((s) => !s)}
                  >
                    {showPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
                  </Button>
                ) : null}
                <Button
                  size="small"
                  variant="outlined"
                  color="inherit"
                  startIcon={<Icon>download</Icon>}
                  onClick={downloadCSV}
                  disabled={!gridRows.length}
                >
                  Tải danh sách (CSV)
                </Button>
              </>
            ) : null
          }
        >
          {rows.length ? (
            <div style={{ height: 520, width: "100%" }}>
              <DataGrid
                rows={gridRows}
                columns={columns}
                disableRowSelectionOnClick
                density="compact"
                pageSizeOptions={[25, 50, 100]}
                initialState={{
                  pagination: { paginationModel: { pageSize: 25, page: 0 } },
                  columns: { columnVisibilityModel: { _id: false } },
                }}
              />
            </div>
          ) : (
            <Empty
              icon="group_add"
              title="Chưa có danh sách"
              text="Bấm Xem trước để xem thử thông tin sẽ sinh ra, hoặc Tạo tài khoản để tạo luôn."
            />
          )}
        </Section>
      </div>
      {openManual ? (
        <ManualCreateUserDialog
          onClose={() => setOpenManual(false)}
          onCreated={(u) => {
            if (!u) return;
            setRows((prev) => (created ? [u, ...prev] : [u]));
            setCreated(true);
          }}
        />
      ) : null}
      <Footer />
    </DashboardLayout>
  );
}
