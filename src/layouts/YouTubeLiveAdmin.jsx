import { useCallback, useEffect, useState } from "react";
import Icon from "@mui/material/Icon";
import { toast } from "react-toastify";
import { Alert, Button, LinearProgress } from "dreamspos/ui";
import { Facts, Fold, MoreMenu, PageTop, Section, confirmDialog } from "dreamspos/kit";
import DashboardLayout from "examples/LayoutContainers/DashboardLayout";
import DashboardNavbar from "examples/Navbars/DashboardNavbar";
import Footer from "examples/Footer";
import { useGetConfigQuery, useYtRevokeMutation } from "slices/configApiSlice";
import { useLazyYtInitQuery, useLazyYtGetStreamKeyQuery } from "slices/youtubeAdminApiSlice";
import FbLongUserTokenPage from "./FbLongUserTokenPage";
import FbPageInfoBulk from "./FbPageInfoBulk";
import { Health, OutLink, SecretField, errText } from "./liveShared";

export default function YouTubeLiveAdmin() {
  // Giữ refetch của từng khoá cấu hình để cập nhật ngay sau khi kết nối
  const { data: chTitle, refetch: refetchChTitle } = useGetConfigQuery("YOUTUBE_CHANNEL_TITLE");
  const { data: chId, refetch: refetchChId } = useGetConfigQuery("YOUTUBE_CHANNEL_ID");
  const {
    data: token,
    isLoading: tokenLoading,
    refetch: refetchToken,
  } = useGetConfigQuery("YOUTUBE_REFRESH_TOKEN");
  const { data: streamId, refetch: refetchStreamId } = useGetConfigQuery("YOUTUBE_REUSABLE_STREAM_ID");

  const [getInit, { isFetching: initLoading }] = useLazyYtInitQuery();
  const [getKey, { isFetching: keyLoading }] = useLazyYtGetStreamKeyQuery();
  const [revoke, { isLoading: revokeLoading }] = useYtRevokeMutation();

  const [authUrl, setAuthUrl] = useState("");
  const [err, setErr] = useState("");
  const [keyData, setKeyData] = useState(null);
  const [syncing, setSyncing] = useState(false);

  const connected = Boolean(token?.value);

  const refreshStatus = useCallback(async () => {
    try {
      setSyncing(true);
      await Promise.all([refetchToken(), refetchChId(), refetchChTitle(), refetchStreamId()]);
    } catch (e) {
      setErr(errText(e, "Chưa tải lại được trạng thái"));
    } finally {
      setSyncing(false);
    }
  }, [refetchToken, refetchChId, refetchChTitle, refetchStreamId]);

  // Cửa sổ đăng nhập báo về khi xong
  useEffect(() => {
    const onMsg = (ev) => {
      try {
        if (ev.origin !== window.location.origin) return;
        if (ev?.data?.type === "yt-auth-done" && ev?.data?.ok) {
          refreshStatus();
          setAuthUrl("");
          setErr("");
        }
      } catch {}
    };
    window.addEventListener("message", onMsg);
    return () => window.removeEventListener("message", onMsg);
  }, [refreshStatus]);

  // Quay lại thẻ này thì tải lại, phòng khi cửa sổ đăng nhập không báo về được
  useEffect(() => {
    const onFocus = () => refreshStatus();
    const onVis = () => !document.hidden && refreshStatus();
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVis);
    return () => {
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [refreshStatus]);

  const openAuth = async () => {
    setErr("");
    try {
      const r = await getInit().unwrap();
      setAuthUrl(r?.authUrl || "");
      let popup = null;
      if (r?.authUrl) {
        popup = window.open(
          r.authUrl,
          "ytAuth",
          "width=520,height=700,menubar=no,toolbar=no,location=no,status=no"
        );
      }
      // Hỏi lại tối đa 30 giây, mỗi 1,5 giây một lần
      let t = 0;
      const iv = setInterval(async () => {
        try {
          if (popup && popup.closed) {
            clearInterval(iv);
            await refreshStatus();
            return;
          }
          if ((await refetchToken()).data?.value) {
            clearInterval(iv);
            await refreshStatus();
          }
        } catch {}
        t += 1500;
        if (t >= 30000) clearInterval(iv);
      }, 1500);
    } catch (e) {
      setErr(errText(e, "Chưa mở được trang đăng nhập Google"));
    }
  };

  const fetchStreamKey = async () => {
    setKeyData(null);
    setErr("");
    try {
      const r = await getKey().unwrap();
      setKeyData(r);
      await refetchStreamId();
      toast.success("Đã lấy khoá phát YouTube");
    } catch (e) {
      setErr(errText(e, "Chưa lấy được khoá phát"));
    }
  };

  const disconnect = async () => {
    if (!connected) return;
    const ok = await confirmDialog({
      title: "Ngắt kết nối YouTube?",
      text: "Hệ thống sẽ không phát được lên kênh này nữa. Muốn dùng lại phải đăng nhập Google lần nữa.",
      confirm: "Ngắt kết nối",
      danger: true,
    });
    if (!ok) return;
    try {
      await revoke().unwrap();
      setKeyData(null);
      await refreshStatus();
      toast.success("Đã ngắt kết nối YouTube");
    } catch (e) {
      setErr(errText(e, "Chưa ngắt được kết nối"));
    }
  };

  let health = (
    <Health
      tone="warn"
      title="Chưa kết nối kênh YouTube"
      text="Hệ thống chưa phát được lên YouTube. Đăng nhập tài khoản Google quản lý kênh để kết nối."
      action={
        <Button
          variant="contained"
          startIcon={<Icon>login</Icon>}
          onClick={openAuth}
          disabled={initLoading}
        >
          {initLoading ? "Đang mở…" : "Đăng nhập Google"}
        </Button>
      }
    />
  );
  if (tokenLoading) {
    health = <Health tone="info" title="Đang kiểm tra kết nối YouTube" />;
  } else if (connected) {
    health = (
      <Health
        tone="good"
        title={`Đã kết nối ${chTitle?.value ? `kênh ${chTitle.value}` : "kênh YouTube"}`}
        text="Hệ thống phát được lên kênh này."
        action={
          <MoreMenu
            label="Thao tác khác với kết nối YouTube"
            items={[
              {
                label: "Đăng nhập lại hoặc đổi kênh",
                icon: "login",
                disabled: initLoading,
                onClick: openAuth,
              },
              "-",
              {
                label: "Ngắt kết nối",
                icon: "link_off",
                danger: true,
                disabled: revokeLoading,
                onClick: disconnect,
              },
            ]}
          />
        }
      />
    );
  }

  return (
    <DashboardLayout>
      <DashboardNavbar />
      <PageTop
        desc="Kênh YouTube dùng để phát trực tiếp các trận đấu, và khoá phát cho phần mềm quay."
        actions={
          <Button variant="outlined" color="inherit" onClick={refreshStatus} disabled={syncing}>
            {syncing ? "Đang tải…" : "Tải lại"}
          </Button>
        }
      />
      <div className="kit-stack">
        {health}
        {initLoading || revokeLoading || keyLoading ? <LinearProgress /> : null}
        {err ? (
          <Alert severity="error" onClose={() => setErr("")}>
            {err}
          </Alert>
        ) : null}
        {authUrl ? (
          <Alert
            severity="info"
            action={
              <Button size="small" variant="outlined" color="inherit" onClick={refreshStatus}>
                Tôi đã đăng nhập xong
              </Button>
            }
          >
            Đăng nhập trong cửa sổ vừa mở. Không thấy cửa sổ?{" "}
            <OutLink href={authUrl}>Mở trang đăng nhập</OutLink>
          </Alert>
        ) : null}

        <Section
          title="Khoá phát cho phần mềm quay"
          desc="Dán địa chỉ và khoá này vào OBS hoặc phần mềm quay khác. Khoá dùng lại được nhiều lần."
          actions={
            <Button
              variant={connected ? "contained" : "outlined"}
              color={connected ? "primary" : "inherit"}
              startIcon={<Icon>key</Icon>}
              onClick={fetchStreamKey}
              disabled={!connected || keyLoading}
            >
              {keyLoading ? "Đang lấy…" : "Lấy khoá phát"}
            </Button>
          }
        >
          {keyData ? (
            <div className="lv-form">
              <SecretField
                label="Địa chỉ máy chủ, đường truyền bảo mật (nên dùng)"
                value={keyData.server_url_secure}
                secret={false}
              />
              <SecretField label="Khoá phát" value={keyData.stream_key} />
              <SecretField
                label="Địa chỉ máy chủ, đường truyền thường"
                value={keyData.server_url}
                secret={false}
              />
              <span className="kit-sub">
                Ai có khoá phát đều phát được lên kênh của bạn. Không gửi khoá này cho người ngoài.
              </span>
            </div>
          ) : (
            <span className="kit-sub">
              {connected
                ? "Bấm Lấy khoá phát để xem địa chỉ và khoá."
                : "Cần kết nối kênh YouTube trước rồi mới lấy được khoá phát."}
            </span>
          )}
        </Section>

        <Section
          title="Công cụ mã Facebook"
          desc="Dành cho người cài đặt. Thêm tài khoản để phát thì vào trang Tài khoản Facebook gốc."
        >
          <Fold title="Đổi mã ngắn hạn sang mã dài hạn">
            <FbLongUserTokenPage />
          </Fold>
          <Fold title="Tra cứu mã kết nối">
            <FbPageInfoBulk />
          </Fold>
        </Section>

        {chId?.value || streamId?.value ? (
          <Fold>
            <Facts
              rows={[
                ["Mã kênh", chId?.value],
                ["Mã luồng dùng lại", streamId?.value],
              ]}
            />
          </Fold>
        ) : null}
      </div>
      <Footer />
    </DashboardLayout>
  );
}
