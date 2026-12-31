// Phần dùng chung của trang phát trực tiếp theo sân và trang nguồn video đã lưu.
/* eslint-disable react/prop-types */
import { useState } from "react";
import Icon from "@mui/material/Icon";

import {
  Alert,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  InputAdornment,
  MenuItem,
  TextField,
} from "dreamspos/ui";
import "./live.css";

export const CORNERS = [
  { value: "top-left", label: "Trên, bên trái" },
  { value: "top-right", label: "Trên, bên phải" },
  { value: "bottom-left", label: "Dưới, bên trái" },
  { value: "bottom-right", label: "Dưới, bên phải" },
];
export const TRANSPORTS = [
  { value: "tcp", label: "TCP (mặc định)" },
  { value: "udp", label: "UDP" },
  { value: "udp_multicast", label: "UDP phát nhóm (multicast)" },
  { value: "http", label: "HTTP" },
];
export const DEFAULT_LAYOUT = {
  scoreboard: "top-left",
  brand: "top-right",
  sponsor: "bottom-right",
};
const LAYOUT_ITEMS = [
  { key: "scoreboard", label: "Bảng điểm" },
  { key: "brand", label: "Logo PickleTour" },
  { key: "sponsor", label: "Nhà tài trợ" },
];

// Che tài khoản, mật khẩu và mã nằm trong đường dẫn hoặc trong câu báo lỗi có kèm đường dẫn
export const maskUrl = (text) =>
  String(text || "")
    .replace(/([a-z][a-z0-9+.-]*:\/\/)\S*@/gi, "$1••••@")
    .replace(/([?&][^=&\s]*(?:pass|pwd|token|key|auth|secret|sig)[^=&\s]*=)[^&\s]*/gi, "$1••••");
export const hasSecret = (url) => maskUrl(url) !== String(url || "");

/* ── Danh sách chọn có nhãn và câu giải thích. options: [{ value, label }] ── */
export function Choice({ label, value, onChange, options, hint, disabled }) {
  return (
    <TextField
      select
      fullWidth
      size="small"
      label={label}
      value={value}
      disabled={disabled}
      helperText={hint}
      onChange={(e) => onChange(e.target.value)}
    >
      {options.map((o) => (
        <MenuItem key={String(o.value)} value={o.value}>
          {o.label}
        </MenuItem>
      ))}
    </TextField>
  );
}

/* ── Ô chứa mật khẩu hoặc đường dẫn có mật khẩu: che sẵn, bấm con mắt mới hiện ── */
export function SecretInput({ label, value, onChange, hint, placeholder, plain, ...rest }) {
  const [show, setShow] = useState(false);
  const visible = show || plain;
  return (
    <TextField
      {...rest}
      fullWidth
      size="small"
      label={label}
      value={value}
      type={visible ? "text" : "password"}
      placeholder={placeholder}
      helperText={hint}
      onChange={(e) => onChange(e.target.value)}
      inputProps={{ autoComplete: "new-password", spellCheck: false }}
      InputProps={{
        endAdornment: plain ? null : (
          <InputAdornment position="end">
            <button
              type="button"
              className="al-eye"
              title={show ? "Che lại" : "Hiện nội dung"}
              aria-label={show ? "Che lại" : "Hiện nội dung"}
              aria-pressed={show}
              onClick={() => setShow((v) => !v)}
            >
              <Icon fontSize="small">{show ? "visibility_off" : "visibility"}</Icon>
            </button>
          </InputAdornment>
        ),
      }}
    />
  );
}

/* ── Khung hình thu nhỏ cho thấy ba lớp chữ nằm ở góc nào ── */
export function LayoutPreview({ layout }) {
  return (
    <div className="al-frame" aria-hidden="true">
      {CORNERS.map((c) => (
        <div key={c.value} data-at={c.value}>
          {LAYOUT_ITEMS.filter((it) => layout?.[it.key] === c.value).map((it) => (
            <span key={it.key} data-kind={it.key}>
              {it.label}
            </span>
          ))}
        </div>
      ))}
    </div>
  );
}

export function LayoutPicker({ layout, onChange }) {
  const corners = LAYOUT_ITEMS.map((it) => layout[it.key]);
  const clash = new Set(corners).size < corners.length;
  return (
    <div className="al-layout" role="group" aria-label="Vị trí chữ và logo trên hình">
      <div>
        {LAYOUT_ITEMS.map((it) => (
          <Choice
            key={it.key}
            label={it.label}
            value={layout[it.key]}
            options={CORNERS}
            onChange={(v) => onChange({ ...layout, [it.key]: v })}
          />
        ))}
      </div>
      <div>
        <LayoutPreview layout={layout} />
        <p className="kit-sub">
          {clash ? "Có hai mục cùng một góc nên sẽ đè lên nhau." : "Hình minh hoạ vị trí."}
        </p>
      </div>
    </div>
  );
}

export const errorText = (e, fallback) => e?.data?.message || e?.error || e?.message || fallback;

/* ── Hộp thoại nhập liệu: Enter để lưu, lỗi hiện ngay trong hộp ── */
export function FormDialog({ title, onClose, onSubmit, submitText, busy, error, children }) {
  return (
    <Dialog open onClose={onClose} maxWidth="sm" fullWidth>
      <form
        className="al-dlg"
        onSubmit={(e) => {
          e.preventDefault();
          onSubmit();
        }}
      >
        <DialogTitle>{title}</DialogTitle>
        <DialogContent>
          <div className="al-form">
            {children}
            {error ? <Alert severity="error">{error}</Alert> : null}
          </div>
        </DialogContent>
        <DialogActions>
          <Button variant="outlined" color="inherit" onClick={onClose}>
            Huỷ
          </Button>
          <Button variant="contained" type="submit" disabled={busy}>
            {busy ? "Đang lưu" : submitText}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}

// onSave(body) trả về Promise, lỗi hiện ngay trong hộp thoại
export function useSave(onSave, onClose) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const save = async (body) => {
    setBusy(true);
    setError("");
    try {
      await onSave(body);
      onClose();
    } catch (e) {
      setError(errorText(e, "Chưa lưu được, thử lại sau."));
      setBusy(false);
    }
  };
  return { busy, error, setError, save };
}
