/* eslint-disable react/prop-types */
import { useState } from "react";
import {
  Alert,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  TextField,
} from "dreamspos/ui";
import { Facts, Fold, fmtBytes } from "dreamspos/kit";
import { useLazyCheckOtaUpdateQuery } from "../../../slices/otaApiSlice";
import { errText } from "../../settings/parts";

export default function TestUpdateModal({ open, onClose, platform }) {
  const [checkUpdate, { data: result, isFetching, error }] = useLazyCheckOtaUpdateQuery();
  const [form, setForm] = useState({ bundleVersion: "", appVersion: "1.0.0" });
  const set = (key) => (e) => setForm((prev) => ({ ...prev, [key]: e.target.value }));
  const system = platform === "android" ? "Android" : "iOS";

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>Thử kiểm tra cập nhật trên {system}</DialogTitle>
      <DialogContent className="ht">
        <p className="ht-lead">
          Hỏi máy chủ giống như app đang hỏi, để biết một phiên bản app sẽ nhận bản cập nhật nào.
          Không phát hành gì.
        </p>
        <div className="ht-form">
          <TextField
            fullWidth
            label="Phiên bản app"
            value={form.appVersion}
            onChange={set("appVersion")}
            placeholder="1.0.25"
            helperText="Số phiên bản tải từ App Store hoặc Google Play."
          />
          <TextField
            fullWidth
            label="Mã bản cập nhật đang có"
            value={form.bundleVersion}
            onChange={set("bundleVersion")}
            helperText="Để trống nếu máy chưa nhận bản cập nhật nào."
          />
        </div>
        {error ? (
          <Alert severity="error" className="ht-gap">
            Chưa kiểm tra được. {errText(error)}
          </Alert>
        ) : result ? (
          <div className="ht-gap">
            <Alert severity={result.updateAvailable ? "success" : "info"}>
              {result.updateAvailable
                ? "Có bản cập nhật cho máy này."
                : "Không có bản cập nhật. App đã mới nhất, hoặc chưa có bản nào cho phiên bản app này."}
            </Alert>
            {result.updateAvailable ? (
              <>
                <div className="ht-gap">
                  <Facts
                    rows={[
                      ["Cho phiên bản app", result.targetAppVersion || result.version || "Không rõ"],
                      [
                        "Kênh",
                        !result.channel || result.channel === "production"
                          ? "Người dùng thật"
                          : result.channel,
                      ],
                      ["Dung lượng", fmtBytes(result.size, "Không rõ")],
                      ["Bắt buộc cập nhật", result.mandatory ? "Có" : "Không"],
                      result.description && ["Ghi chú", result.description],
                    ]}
                  />
                </div>
                <div className="ht-sect">
                  <Fold>
                    <Facts
                      rows={[
                        ["Mã bản cập nhật", result.bundleId || "Không có"],
                        result.hash && ["Mã kiểm tra tệp", result.hash],
                        result.downloadUrl && ["Địa chỉ tải", result.downloadUrl],
                        result.status && ["Máy chủ trả lời", result.status],
                      ]}
                    />
                  </Fold>
                </div>
              </>
            ) : null}
          </div>
        ) : null}
      </DialogContent>
      <DialogActions>
        <Button variant="outlined" color="inherit" onClick={onClose}>
          Đóng
        </Button>
        <Button
          variant="contained"
          disabled={isFetching}
          onClick={() =>
            checkUpdate({
              platform,
              bundleVersion: form.bundleVersion,
              appVersion: form.appVersion,
            })
          }
        >
          {isFetching ? "Đang kiểm tra…" : "Kiểm tra"}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
