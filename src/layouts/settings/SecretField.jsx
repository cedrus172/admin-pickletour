// Ô nhập khoá bí mật: luôn che, để trống nghĩa là giữ khoá cũ
/* eslint-disable react/prop-types */
import { TextField } from "dreamspos/ui";

export function SecretField({ label, saved, value, onChange, placeholder, helperText }) {
  return (
    <TextField
      label={label}
      type="password"
      fullWidth
      autoComplete="new-password"
      placeholder={saved ? "•••••• để trống là giữ khoá cũ" : placeholder || "Chưa có, dán vào đây"}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      helperText={helperText}
    />
  );
}
