// Khai báo tài khoản Microsoft Azure dùng để bật, tắt máy ảo ghi hình
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "react-toastify";

import { Button } from "dreamspos/ui";
import { PageTop, Section, confirmDialog } from "dreamspos/kit";
import DashboardLayout from "examples/LayoutContainers/DashboardLayout";
import DashboardNavbar from "examples/Navbars/DashboardNavbar";
import Footer from "examples/Footer";
import { useGetSystemSettingsQuery, useUpdateSystemSettingsMutation } from "slices/settingsApiSlice";
import SystemSettingsAzureEditor from "./SystemSettingsAzureEditor";
import { LoadError, Loading, errText } from "./settings/parts";

export default function AdminAzureConfigPage() {
  const { data: serverSettings, error, isFetching, refetch } = useGetSystemSettingsQuery();
  const [updateSystemSettings, { isLoading: isSaving }] = useUpdateSystemSettingsMutation();
  const [form, setForm] = useState(null);

  useEffect(() => {
    if (serverSettings) setForm(structuredClone(serverSettings));
  }, [serverSettings]);

  const dirty =
    Boolean(serverSettings && form) &&
    JSON.stringify(serverSettings.azure) !== JSON.stringify(form.azure);

  useEffect(() => {
    if (!dirty) return undefined;
    const warn = (e) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const handleSave = async () => {
    const off = serverSettings.azure?.enabled && !form.azure?.enabled;
    const yes = await confirmDialog({
      title: "Lưu tài khoản Azure?",
      text: off
        ? "Bạn đang tắt Azure: hệ thống sẽ không bật hay tắt máy ảo được nữa."
        : "Khoá mới có hiệu lực ngay cho toàn hệ thống. Khoá sai thì không bật, tắt máy ảo và không xem được chi phí.",
      confirm: "Lưu thay đổi",
    });
    if (!yes) return;
    try {
      await updateSystemSettings({ azure: form.azure }).unwrap();
      toast.success("Đã lưu tài khoản Azure.");
    } catch (err) {
      toast.error(errText(err, "Chưa lưu được tài khoản Azure."));
    }
  };

  const undo = async () => {
    if (
      await confirmDialog({
        title: "Bỏ các thay đổi chưa lưu?",
        confirm: "Bỏ thay đổi",
        danger: true,
      })
    )
      setForm(structuredClone(serverSettings));
  };

  return (
    <DashboardLayout>
      <DashboardNavbar />
      <PageTop
        desc="Tài khoản Microsoft Azure để hệ thống bật, tắt máy ảo xử lý video từ xa."
        actions={
          <Button component={Link} to="/admin/azure-manager" variant="outlined" color="inherit">
            Xem máy ảo và chi phí
          </Button>
        }
      />
      <div className="kit-stack ht">
        {form ? (
          <SystemSettingsAzureEditor form={form} setForm={setForm} />
        ) : (
          <Section>
            {error ? (
              <LoadError
                title="Chưa tải được cấu hình Azure"
                error={error}
                onRetry={refetch}
                busy={isFetching}
              />
            ) : (
              <Loading rows={3} height={90} />
            )}
          </Section>
        )}
        {dirty ? (
          <div className="ht-save" role="status">
            Có thay đổi chưa lưu
            <div className="kit-row">
              <Button variant="outlined" color="inherit" onClick={undo} disabled={isSaving}>
                Bỏ thay đổi
              </Button>
              <Button variant="contained" onClick={handleSave} disabled={isSaving}>
                {isSaving ? "Đang lưu…" : "Lưu thay đổi"}
              </Button>
            </div>
          </div>
        ) : null}
      </div>
      <Footer />
    </DashboardLayout>
  );
}
