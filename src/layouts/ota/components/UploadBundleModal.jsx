/* eslint-disable react/prop-types */
import { useState } from "react";
import {
  Alert,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  LinearProgress,
  TextField,
} from "dreamspos/ui";
import { SwitchRow, fmtBytes } from "dreamspos/kit";
import { useUploadOtaBundleMutation } from "../../../slices/otaApiSlice";
import DropZone from "../../settings/DropZone";
import { errText } from "../../settings/parts";

const EMPTY = { version: "", description: "", minAppVersion: "1.0.0", mandatory: false };

export default function UploadBundleModal({ open, onClose, platform }) {
  const [uploadBundle, { isLoading, error }] = useUploadOtaBundleMutation();
  const [form, setForm] = useState(EMPTY);
  const [file, setFile] = useState(null);
  const set = (key) => (e) => setForm((prev) => ({ ...prev, [key]: e.target.value }));
  const close = () => {
    onClose();
    setForm(EMPTY);
    setFile(null);
  };
  const submit = async (e) => {
    e.preventDefault();
    if (!file || !form.version.trim()) return;
    try {
      await uploadBundle({ platform, ...form, file }).unwrap();
      close();
    } catch {
      // Lỗi hiện ở đầu hộp thoại
    }
  };

  return (
    <Dialog open={open} onClose={isLoading ? undefined : close} maxWidth="sm" fullWidth>
      <form onSubmit={submit}>
        <DialogTitle>Tải bản cập nhật {platform === "android" ? "Android" : "iOS"} lên</DialogTitle>
        {isLoading ? <LinearProgress /> : null}
        <DialogContent className="ht">
          {error ? (
            <Alert severity="error" className="ht-lead">
              Chưa tải lên được. {errText(error)}
            </Alert>
          ) : null}
          <DropZone
            accept=".js,.jsbundle"
            disabled={isLoading}
            onFiles={([f]) => setFile(f)}
            title={file ? file.name : "Chọn hoặc kéo tệp cập nhật vào đây"}
            hint={
              file
                ? `${fmtBytes(file.size)}. Bấm để chọn tệp khác.`
                : "Tệp .js hoặc .jsbundle, tối đa 50 MB"
            }
          />
          <div className="ht-form ht-gap">
            <TextField
              fullWidth
              required
              label="Số phiên bản"
              value={form.version}
              onChange={set("version")}
              placeholder="1.0.1"
              helperText="Ba số, ví dụ 1.0.1."
            />
            <TextField
              fullWidth
              label="Phiên bản app thấp nhất"
              value={form.minAppVersion}
              onChange={set("minAppVersion")}
              placeholder="1.0.0"
              helperText="App cũ hơn số này không nhận bản cập nhật."
            />
            <div className="ht-wide">
              <TextField
                fullWidth
                multiline
                rows={2}
                label="Ghi chú"
                value={form.description}
                onChange={set("description")}
                placeholder="Sửa lỗi văng app khi xem trực tiếp"
              />
            </div>
          </div>
          <SwitchRow
            label="Bắt buộc cập nhật"
            hint="Người dùng phải cập nhật xong mới dùng tiếp được app."
            checked={form.mandatory}
            onChange={(on) => setForm((prev) => ({ ...prev, mandatory: on }))}
          />
        </DialogContent>
        <DialogActions>
          <Button variant="outlined" color="inherit" onClick={close} disabled={isLoading}>
            Huỷ
          </Button>
          <Button
            type="submit"
            variant="contained"
            disabled={!file || !form.version.trim() || isLoading}
          >
            {isLoading ? "Đang tải lên…" : "Tải lên"}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
