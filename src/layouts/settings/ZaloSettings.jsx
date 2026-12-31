// Mã OTP qua Zalo: bật tắt, khoá kết nối, gửi thử
/* eslint-disable react/prop-types */
import { useState } from "react";
import { toast } from "react-toastify";

import { Alert, Button, TextField } from "dreamspos/ui";
import { Section, SwitchRow, Tag, fmtDateTime } from "dreamspos/kit";
import { useRefreshZaloZnsTokenMutation, useTestZaloZnsMutation } from "slices/settingsApiSlice";
import { SecretField } from "./SecretField";

// Khoá bí mật luôn để trống: máy chủ không trả về, chỉ ghi đè khi nhập mới
export const hydrateZalo = (data) => {
  const src = data.zaloZns || {};
  return {
    enabled: src.enabled === true,
    forcePhoneVerification: src.forcePhoneVerification === true,
    requireVerifiedForActions: src.requireVerifiedForActions === true,
    templateId: src.templateId || "",
    appId: src.appId || "",
    accessToken: "",
    refreshToken: "",
    secretKey: "",
  };
};
export const zaloPayload = (f) => {
  const zaloZns = {
    enabled: f.enabled,
    forcePhoneVerification: f.forcePhoneVerification,
    requireVerifiedForActions: f.requireVerifiedForActions,
    templateId: f.templateId.trim(),
    appId: f.appId.trim(),
  };
  if (f.accessToken.trim()) zaloZns.accessToken = f.accessToken.trim();
  if (f.refreshToken.trim()) zaloZns.refreshToken = f.refreshToken.trim();
  if (f.secretKey.trim()) zaloZns.secretKey = f.secretKey.trim();
  return { zaloZns };
};
export const zaloSaved = (f) => ({ ...f, accessToken: "", refreshToken: "", secretKey: "" });

export function ZaloSettings({ draft, saved, refetch }) {
  const { form, set } = draft;
  const [testPhone, setTestPhone] = useState("");
  const [testZns, { isLoading: testing }] = useTestZaloZnsMutation();
  const [refreshToken, { isLoading: refreshing }] = useRefreshZaloZnsTokenMutation();

  const onTest = async () => {
    const phone = testPhone.trim();
    if (!phone) return;
    try {
      const res = await testZns({ phone }).unwrap();
      toast.success(
        `Đã gửi mã thử${res?.otp ? `, mã là ${res.otp}` : ""}. Mở Zalo của số này để đối chiếu.`
      );
    } catch (err) {
      toast.error(err?.data?.message || "Chưa gửi được mã thử");
    }
  };
  const onRefresh = async () => {
    try {
      await refreshToken().unwrap();
      toast.success("Đã làm mới mã truy cập Zalo");
      refetch();
    } catch (err) {
      toast.error(err?.data?.message || "Chưa làm mới được mã truy cập");
    }
  };

  return (
    <>
      <Section
        title="Xác thực số điện thoại"
        desc="Hệ thống gửi mã OTP vào Zalo của người dùng để chắc chắn số điện thoại là của họ."
      >
        <SwitchRow
          label="Xác thực khi đăng ký"
          hint="Bật thì ai đăng ký mới cũng phải nhập mã gửi qua Zalo."
          checked={form.enabled}
          onChange={(v) => set("enabled", v)}
        />
        <SwitchRow
          label="Bắt tài khoản cũ xác thực"
          hint="Bật thì người chưa xác thực số điện thoại phải làm xong mới dùng tiếp app."
          checked={form.forcePhoneVerification}
          disabled={!form.enabled}
          onChange={(v) => set("forcePhoneVerification", v)}
        />
        <SwitchRow
          label="Chỉ người đã xác thực mới đăng Chợ và kèo giao lưu"
          hint="Bật thì người chưa xác thực vẫn xem được nhưng không đăng tin, không tạo hay tham gia kèo."
          checked={form.requireVerifiedForActions}
          disabled={!form.enabled}
          onChange={(v) => set("requireVerifiedForActions", v)}
        />
      </Section>

      <Section
        title="Kết nối Zalo"
        desc={
          saved.tokenRefreshedAt
            ? `Mã truy cập làm mới lần cuối ${fmtDateTime(saved.tokenRefreshedAt)}.`
            : "Lấy các mã này trong trang quản trị ứng dụng Zalo."
        }
        actions={
          <>
            {saved.accessTokenSet ? (
              <Tag tone="good">Đã có mã truy cập</Tag>
            ) : (
              <Tag tone="warn">Chưa có mã truy cập</Tag>
            )}
            <Button
              size="small"
              variant="outlined"
              color="inherit"
              onClick={onRefresh}
              disabled={refreshing || !saved.refreshTokenSet}
              title={saved.refreshTokenSet ? undefined : "Cần lưu mã làm mới trước"}
            >
              {refreshing ? "Đang làm mới…" : "Làm mới mã ngay"}
            </Button>
          </>
        }
      >
        <div className="st-run st-input">
          <SecretField
            label="Mã truy cập (access_token)"
            saved={saved.accessTokenSet}
            value={form.accessToken}
            onChange={(v) => set("accessToken", v)}
          />
          <TextField
            label="Mã mẫu tin (template_id)"
            placeholder="Ví dụ: 7895417a7d3f9461cd2e"
            fullWidth
            value={form.templateId}
            onChange={(e) => set("templateId", e.target.value)}
          />
        </div>
        <Alert severity="info">
          Mã truy cập Zalo sẽ hết hạn. Điền đủ ba ô dưới đây để hệ thống tự làm mới, không phải dán lại.
        </Alert>
        <div className="st-run st-input">
          <TextField
            label="Mã ứng dụng (app_id)"
            fullWidth
            value={form.appId}
            onChange={(e) => set("appId", e.target.value)}
          />
          <SecretField
            label="Khoá bí mật (secret_key)"
            saved={saved.secretKeySet}
            value={form.secretKey}
            onChange={(v) => set("secretKey", v)}
          />
          <SecretField
            label="Mã làm mới (refresh_token)"
            saved={saved.refreshTokenSet}
            value={form.refreshToken}
            onChange={(v) => set("refreshToken", v)}
          />
        </div>
      </Section>

      <Section
        title="Gửi thử mã OTP"
        desc="Gửi một tin thật tới số bên dưới bằng cấu hình đã lưu, có tính phí như tin thường."
      >
        <div className="st-ask">
          <TextField
            label="Số điện thoại nhận thử"
            placeholder="0987654321"
            fullWidth
            value={testPhone}
            onChange={(e) => setTestPhone(e.target.value)}
          />
          <Button
            variant="outlined"
            color="inherit"
            onClick={onTest}
            disabled={testing || !testPhone.trim()}
          >
            {testing ? "Đang gửi…" : "Gửi mã thử"}
          </Button>
        </div>
      </Section>
    </>
  );
}
