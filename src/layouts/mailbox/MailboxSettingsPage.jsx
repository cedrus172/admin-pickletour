/* eslint-disable react/prop-types */
// src/layouts/mailbox/MailboxSettingsPage.jsx — Các địa chỉ email dùng ở trang Hộp thư
import { useState } from "react";
import Icon from "@mui/material/Icon";
import {
  Alert,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  TextField,
} from "dreamspos/ui";
import { toast } from "react-toastify";
import {
  Empty,
  MoreMenu,
  PageTop,
  Section,
  SwitchRow,
  Tag,
  confirmDialog,
} from "dreamspos/kit";
import DashboardLayout from "examples/LayoutContainers/DashboardLayout";
import DashboardNavbar from "examples/Navbars/DashboardNavbar";
import Footer from "examples/Footer";
import {
  useGetMailboxAccountsQuery,
  useCreateMailboxAccountMutation,
  useUpdateMailboxAccountMutation,
  useDeleteMailboxAccountMutation,
  useTestMailboxAccountMutation,
} from "slices/mailboxApiSlice";
import { LoadError, LoadRows } from "../noidung/parts";

const EMPTY = {
  email: "",
  label: "",
  fromName: "",
  username: "",
  password: "",
  imapHost: "imap.hostinger.com",
  imapPort: 993,
  imapSecure: true,
  smtpHost: "smtp.hostinger.com",
  smtpPort: 465,
  smtpSecure: true,
  enabled: true,
};
const toForm = (acc) => ({
  email: acc.email || "",
  label: acc.label || "",
  fromName: acc.fromName || "",
  username: acc.username || "",
  password: "", // để trống = giữ mật khẩu cũ
  imapHost: acc.imapHost || EMPTY.imapHost,
  imapPort: acc.imapPort || 993,
  imapSecure: acc.imapSecure !== false,
  smtpHost: acc.smtpHost || EMPTY.smtpHost,
  smtpPort: acc.smtpPort || 465,
  smtpSecure: acc.smtpSecure !== false,
  enabled: acc.enabled !== false,
});
const mailError = (e, fallback) => e?.data?.error || e?.data?.message || e?.error || fallback;

function TestResult({ result }) {
  const line = (name, r) => (
    <div>
      {name}: {r?.ok ? "kết nối được" : `chưa kết nối được. ${r?.error || ""}`}
    </div>
  );
  return (
    <Alert severity={result.ok ? "success" : "warning"}>
      {line("Nhận thư", result.imap)}
      {line("Gửi thư", result.smtp)}
    </Alert>
  );
}

function AccountDialog({ account, onClose, onSaved }) {
  const editId = account?.id || null;
  const [form, setForm] = useState(() => (account ? toForm(account) : EMPTY));
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [createAccount, { isLoading: creating }] = useCreateMailboxAccountMutation();
  const [updateAccount, { isLoading: updating }] = useUpdateMailboxAccountMutation();
  const [testAccount, { isLoading: testing }] = useTestMailboxAccountMutation();
  const saving = creating || updating;

  const set = (key, value) => setForm((f) => ({ ...f, [key]: value }));
  const text = (key) => (e) => set(key, e.target.value);

  const doTest = async () => {
    setError("");
    setResult(null);
    try {
      setResult(await testAccount({ ...form, id: editId || "new" }).unwrap());
    } catch (e) {
      setError(mailError(e, "Chưa kiểm tra được kết nối."));
    }
  };
  const save = async () => {
    setError("");
    try {
      const body = { ...form };
      if (editId && !body.password) delete body.password; // giữ mật khẩu cũ
      if (editId) await updateAccount({ id: editId, ...body }).unwrap();
      else await createAccount(body).unwrap();
      toast.success(editId ? "Đã lưu hộp thư" : "Đã thêm hộp thư");
      onSaved();
    } catch (e) {
      setError(mailError(e, "Chưa lưu được hộp thư."));
    }
  };

  const server = (kind, title, desc) => (
    <>
      <div>
        <h6 className="ct-legend">{title}</h6>
        <div className="kit-sub">{desc}</div>
      </div>
      <TextField
        className="ct-8"
        label="Địa chỉ máy chủ"
        value={form[`${kind}Host`]}
        onChange={text(`${kind}Host`)}
        fullWidth
      />
      <TextField
        className="ct-4"
        label="Cổng"
        type="number"
        value={form[`${kind}Port`]}
        onChange={text(`${kind}Port`)}
        fullWidth
      />
      <SwitchRow
        label="Kết nối mã hoá (SSL)"
        checked={form[`${kind}Secure`]}
        onChange={(v) => set(`${kind}Secure`, v)}
      />
    </>
  );

  return (
    <Dialog open onClose={saving ? undefined : onClose} maxWidth="md" fullWidth>
      <DialogTitle>{editId ? `Sửa hộp thư ${account.email}` : "Thêm hộp thư"}</DialogTitle>
      <DialogContent dividers>
        <div className="ct-form">
          {error ? <Alert severity="error">{error}</Alert> : null}
          {result ? <TestResult result={result} /> : null}
          <TextField
            className="ct-6"
            label="Địa chỉ email"
            required
            placeholder="support@pickletour.vn"
            value={form.email}
            onChange={text("email")}
            fullWidth
          />
          <TextField
            className="ct-6"
            label={editId ? "Mật khẩu mới" : "Mật khẩu"}
            type="password"
            autoComplete="new-password"
            helperText={editId ? "Để trống thì giữ mật khẩu đang dùng." : undefined}
            value={form.password}
            onChange={text("password")}
            fullWidth
          />
          <TextField
            className="ct-6"
            label="Tên người gửi"
            placeholder="PickleTour"
            helperText="Người nhận thấy tên này."
            value={form.fromName}
            onChange={text("fromName")}
            fullWidth
          />
          <TextField
            className="ct-6"
            label="Tên gọi trong trang quản trị"
            placeholder="Hỗ trợ"
            helperText="Để trống thì hiện địa chỉ email."
            value={form.label}
            onChange={text("label")}
            fullWidth
          />
          <TextField
            className="ct-6"
            label="Tên đăng nhập"
            helperText="Để trống nếu giống địa chỉ email."
            value={form.username}
            onChange={text("username")}
            fullWidth
          />
          <SwitchRow
            label="Dùng hộp thư này"
            hint="Tắt thì hộp thư không hiện ở trang Hộp thư"
            checked={form.enabled}
            onChange={(v) => set("enabled", v)}
          />
          {server("imap", "Máy chủ nhận thư (IMAP)", "Lấy ở trang hướng dẫn của nơi bạn mua email.")}
          {server("smtp", "Máy chủ gửi thư (SMTP)", "Thường cùng nhà cung cấp với máy chủ nhận thư.")}
        </div>
      </DialogContent>
      <DialogActions>
        <Button
          variant="outlined"
          color="inherit"
          onClick={doTest}
          disabled={testing || saving}
          sx={{ mr: "auto" }}
        >
          {testing ? "Đang kiểm tra…" : "Kiểm tra kết nối"}
        </Button>
        <Button variant="outlined" color="inherit" onClick={onClose} disabled={saving}>
          Huỷ
        </Button>
        <Button variant="contained" onClick={save} disabled={saving || !form.email.trim()}>
          {editId ? "Lưu" : "Thêm hộp thư"}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

export default function MailboxSettingsPage() {
  const { data, error, isFetching, refetch } = useGetMailboxAccountsQuery();
  const accounts = data?.data || [];
  const [deleteAccount] = useDeleteMailboxAccountMutation();
  const [dialog, setDialog] = useState(null); // { account } khi mở

  const remove = async (acc) => {
    const ok = await confirmDialog({
      title: `Xoá hộp thư ${acc.email}?`,
      text: "Chỉ bỏ hộp thư khỏi trang quản trị, thư trên máy chủ email vẫn còn nguyên.",
      confirm: "Xoá hộp thư",
      danger: true,
    });
    if (!ok) return;
    try {
      await deleteAccount(acc.id).unwrap();
      toast.success("Đã xoá hộp thư");
      refetch();
    } catch (e) {
      toast.error(mailError(e, "Chưa xoá được hộp thư"));
    }
  };

  let body;
  if (error && !data) {
    body = (
      <LoadError
        what="danh sách hộp thư"
        error={{ error: mailError(error, "") }}
        onRetry={refetch}
      />
    );
  } else if (!data) body = <LoadRows rows={3} />;
  else if (!accounts.length) {
    body = (
      <Empty
        icon="mail"
        title="Chưa có hộp thư nào"
        text="Thêm địa chỉ email của PickleTour để đọc và trả lời thư ở trang Hộp thư."
        action={
          <Button variant="outlined" onClick={() => setDialog({})}>
            Thêm hộp thư
          </Button>
        }
      />
    );
  } else {
    body = (
      <ul className="kit-list">
        {accounts.map((a) => (
          <li
            key={a.id}
            className="kit-item ct-row"
            style={{ "--ct": "minmax(0, 1.2fr) minmax(0, 1.3fr) 190px auto", alignItems: "center" }}
          >
            <div>
              <div className="kit-item-name">{a.email}</div>
              <div className="kit-sub">{a.label || a.fromName || ""}</div>
            </div>
            <div className="kit-sub">
              <div>
                Nhận thư: {a.imapHost}, cổng {a.imapPort}
              </div>
              <div>
                Gửi thư: {a.smtpHost}, cổng {a.smtpPort}
              </div>
            </div>
            <div className="ct-tags" style={{ marginTop: 0 }}>
              <Tag tone={a.enabled ? "good" : "default"}>{a.enabled ? "Đang dùng" : "Đã tắt"}</Tag>
              {a.hasPassword ? null : <Tag tone="warn">Chưa có mật khẩu</Tag>}
            </div>
            <div className="ct-do">
              <Button
                size="small"
                variant="outlined"
                color="inherit"
                onClick={() => setDialog({ account: a })}
              >
                Sửa
              </Button>
              <MoreMenu
                items={[
                  { label: "Xoá hộp thư", icon: "delete", danger: true, onClick: () => remove(a) },
                ]}
              />
            </div>
          </li>
        ))}
      </ul>
    );
  }

  return (
    <DashboardLayout>
      <DashboardNavbar />
      <PageTop
        desc="Các địa chỉ email của PickleTour được đọc và gửi thư ngay trong trang quản trị."
        actions={
          <>
            <Button
              variant="outlined"
              color="inherit"
              startIcon={<Icon>refresh</Icon>}
              disabled={isFetching}
              onClick={refetch}
            >
              Tải lại
            </Button>
            <Button
              variant="contained"
              startIcon={<Icon>add</Icon>}
              onClick={() => setDialog({})}
            >
              Thêm hộp thư
            </Button>
          </>
        }
      />
      <div>
        <Section flush className="ct-flat">
          {body}
        </Section>
      </div>
      {dialog ? (
        <AccountDialog
          account={dialog.account}
          onClose={() => setDialog(null)}
          onSaved={() => {
            setDialog(null);
            refetch();
          }}
        />
      ) : null}
      <Footer />
    </DashboardLayout>
  );
}
