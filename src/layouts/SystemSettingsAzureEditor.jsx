// Danh sách tài khoản Azure. Khoá bí mật luôn che.
import PropTypes from "prop-types";

import { Button, TextField } from "dreamspos/ui";
import { Empty, MoreMenu, Section, SwitchRow, confirmDialog } from "dreamspos/kit";
import "./settings/hethong.css";

export default function SystemSettingsAzureEditor({ form, setForm }) {
  const accounts = form.azure?.accounts || [];

  const handleAddAccount = () => {
    const newAccount = {
      id: "az_" + Date.now(),
      label: "Tài khoản Azure mới",
      isActive: true,
      capabilities: { useForVmWorker: true, useForTts: false },
      clientId: "",
      clientSecret: "",
      tenantId: "",
      subscriptionId: "",
      resourceGroup: "",
      vmName: "",
      sshUser: "azureuser",
      sshPrivateKey: "",
      ttsRegion: "",
      ttsApiKey: "",
      ttsVoiceName: "vi-VN-HoaiMyNeural",
    };
    setForm((prev) => ({
      ...prev,
      azure: {
        ...prev.azure,
        accounts: [...(prev.azure?.accounts || []), newAccount],
      },
    }));
  };

  const handleRemoveAccount = async (acc) => {
    const yes = await confirmDialog({
      title: `Xoá tài khoản “${acc.label || "chưa đặt tên"}”?`,
      text: "Khoá của tài khoản này mất hẳn sau khi bạn bấm Lưu thay đổi. Máy ảo trên Azure vẫn còn nguyên.",
      confirm: "Xoá tài khoản",
      danger: true,
    });
    if (!yes) return;
    setForm((prev) => ({
      ...prev,
      azure: {
        ...prev.azure,
        accounts: prev.azure.accounts.filter((a) => a.id !== acc.id),
      },
    }));
  };

  const handleChangeAccount = (id, field, value) => {
    setForm((prev) => ({
      ...prev,
      azure: {
        ...prev.azure,
        accounts: prev.azure.accounts.map((a) => (a.id === id ? { ...a, [field]: value } : a)),
      },
    }));
  };

  const handleChangeCapability = (id, field, value) => {
    setForm((prev) => ({
      ...prev,
      azure: {
        ...prev.azure,
        accounts: prev.azure.accounts.map((a) =>
          a.id === id ? { ...a, capabilities: { ...a.capabilities, [field]: value } } : a
        ),
      },
    }));
  };

  const field = (acc, name, label, extra) => (
    <TextField
      fullWidth
      label={label}
      value={acc[name] ?? ""}
      onChange={(e) => handleChangeAccount(acc.id, name, e.target.value)}
      {...extra}
    />
  );

  return (
    <>
      <Section title="Kết nối Azure">
        <SwitchRow
          label="Cho hệ thống điều khiển máy ảo Azure"
          hint="Tắt thì hệ thống không bật, tắt máy ảo từ xa được nữa. Các tài khoản đã khai vẫn được giữ."
          checked={!!form.azure?.enabled}
          onChange={(on) => setForm((p) => ({ ...p, azure: { ...p.azure, enabled: on } }))}
        />
      </Section>

      {form.azure?.enabled ? (
        <Section
          title="Tài khoản"
          desc="Lấy các mã trong Azure Portal, mục App registrations và trang tổng quan của máy ảo."
          actions={
            <Button variant="outlined" color="inherit" onClick={handleAddAccount}>
              Thêm tài khoản
            </Button>
          }
        >
          {accounts.length ? (
            <div className="ht-boxes">
              {accounts.map((acc) => (
                <div className="ht-box" key={acc.id}>
                  <header>
                    <strong>{acc.label || "Chưa đặt tên"}</strong>
                    <MoreMenu
                      items={[
                        {
                          label: "Xoá tài khoản",
                          icon: "delete",
                          danger: true,
                          onClick: () => handleRemoveAccount(acc),
                        },
                      ]}
                    />
                  </header>
                  <div className="ht-form">
                    {field(acc, "label", "Tên gợi nhớ")}
                    {field(acc, "vmName", "Tên máy ảo", { helperText: "Azure gọi là VM name." })}
                  </div>
                  <h6>Đăng nhập Azure</h6>
                  <div className="ht-form">
                    {field(acc, "tenantId", "Mã tổ chức (Tenant ID)")}
                    {field(acc, "clientId", "Mã ứng dụng (Client ID)")}
                    {field(acc, "clientSecret", "Khoá bí mật (Client Secret)", {
                      type: "password",
                      autoComplete: "new-password",
                      helperText: acc.clientSecretSet ? "Đã có khoá. Để trống nếu không đổi." : undefined,
                    })}
                  </div>
                  <h6>Vị trí máy ảo</h6>
                  <div className="ht-form">
                    {field(acc, "subscriptionId", "Mã gói thuê bao (Subscription ID)")}
                    {field(acc, "resourceGroup", "Nhóm tài nguyên (Resource Group)")}
                  </div>
                  <h6>Dùng cho việc gì</h6>
                  <SwitchRow
                    label="Chạy máy ảo xử lý video"
                    hint="Tắt thì tài khoản này không có trong trang Máy ảo Azure."
                    checked={!!acc.capabilities?.useForVmWorker}
                    onChange={(on) => handleChangeCapability(acc.id, "useForVmWorker", on)}
                  />
                  <SwitchRow
                    label="Đọc giọng AI"
                    hint="Máy chủ chưa đọc mục này, đổi cũng chưa có tác dụng."
                    checked={!!acc.capabilities?.useForTts}
                    onChange={(on) => handleChangeCapability(acc.id, "useForTts", on)}
                  />
                </div>
              ))}
            </div>
          ) : (
            <Empty
              icon="cloud"
              title="Chưa có tài khoản nào"
              text="Bấm Thêm tài khoản rồi dán các mã lấy từ Azure Portal."
            />
          )}
        </Section>
      ) : null}
    </>
  );
}

SystemSettingsAzureEditor.propTypes = {
  form: PropTypes.shape({
    azure: PropTypes.shape({
      enabled: PropTypes.bool,
      accounts: PropTypes.arrayOf(
        PropTypes.shape({
          id: PropTypes.string,
          label: PropTypes.string,
          isActive: PropTypes.bool,
          capabilities: PropTypes.shape({
            useForVmWorker: PropTypes.bool,
            useForTts: PropTypes.bool,
          }),
          clientId: PropTypes.string,
          clientSecret: PropTypes.string,
          tenantId: PropTypes.string,
          subscriptionId: PropTypes.string,
          resourceGroup: PropTypes.string,
          vmName: PropTypes.string,
        })
      ),
    }),
  }).isRequired,
  setForm: PropTypes.func.isRequired,
};
