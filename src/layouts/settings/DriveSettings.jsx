// Lưu bản ghi lên Google Drive: chọn nơi lưu, kết nối tài khoản, chọn thư mục
/* eslint-disable react/prop-types */
import { useEffect, useRef } from "react";
import { toast } from "react-toastify";

import { Alert, Button, TextField } from "dreamspos/ui";
import { Facts, Fold, MoreMenu, Section, SwitchRow, Tag, confirmDialog } from "dreamspos/kit";
import {
  useDisconnectRecordingDriveMutation,
  useLazyRecordingDriveOAuthInitQuery,
  useLazyRecordingDrivePickerSessionQuery,
} from "slices/settingsApiSlice";
import { Choice } from "./fields";
import { loadGooglePickerSdk, openRecordingDriveFolderPicker } from "./googlePicker";
import { getInitialRecordingDriveMode } from "./settingsData";

const PLACES = [
  {
    value: "serviceAccount",
    label: "Drive dùng chung",
    hint: "Hệ thống tự đăng nhập bằng tài khoản dịch vụ, không phụ thuộc người nào.",
  },
  {
    value: "oauthUser",
    label: "Drive của một người",
    hint: "Cần một người đăng nhập Google và cho phép. Người đó đổi mật khẩu thì phải kết nối lại.",
  },
];
const errorText = (e, fallback) => e?.data?.message || e?.message || fallback;

export function DriveSettings({ main, persist, refetch, driveQuery }) {
  const { form, base, set } = main;
  const drive = form.recordingDrive;
  const { data: status, isFetching: checking, refetch: refetchStatus } = driveQuery;
  const popupRef = useRef(null);
  const [getAuth, { isFetching: connecting }] = useLazyRecordingDriveOAuthInitQuery();
  const [getPicker, { isFetching: picking }] = useLazyRecordingDrivePickerSessionQuery();
  const [disconnect, { isLoading: disconnecting }] = useDisconnectRecordingDriveMutation();

  const personal = drive.mode === "oauthUser";
  const modern = drive.useModernPickerFlow !== false;

  // Cửa sổ đăng nhập Google báo xong bằng localStorage (Brave xoá window.opener) hoặc postMessage
  useEffect(() => {
    const done = async (ok) => {
      if (popupRef.current && !popupRef.current.closed) {
        try {
          popupRef.current.close();
        } catch (_) {
          /* cửa sổ đã tự đóng */
        }
      }
      popupRef.current = null;
      await Promise.all([refetch(), refetchStatus()]);
      window.setTimeout(() => {
        refetch();
        refetchStatus();
      }, 1200);
      if (ok) toast.success("Đã kết nối Google Drive cho bản ghi");
      else toast.error("Chưa kết nối được Google Drive");
    };
    const onStorage = (event) => {
      if (event.key !== "recording-drive-auth-done") return;
      try {
        const payload = JSON.parse(event.newValue || "{}");
        done(payload.ok !== false);
      } catch (_) {
        done(true);
      }
      try {
        localStorage.removeItem("recording-drive-auth-done");
      } catch (_) {
        /* trình duyệt chặn bộ nhớ */
      }
    };
    const onMessage = (event) => {
      if (event.data?.type !== "recording-drive-auth-done") return;
      done(event.data?.ok);
    };
    window.addEventListener("storage", onStorage);
    window.addEventListener("message", onMessage);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("message", onMessage);
    };
  }, [refetch, refetchStatus]);

  const onConnect = async () => {
    try {
      if (!modern && !drive.folderId?.trim()) {
        toast.error("Nhập mã thư mục trước rồi kết nối lại");
        return;
      }
      await persist(form);
      const result = await getAuth().unwrap();
      if (!result?.authUrl) throw new Error("Không tạo được đường dẫn kết nối Google Drive");
      const popup = window.open(
        result.authUrl,
        "recording-drive-auth",
        "popup=yes,width=720,height=800"
      );
      popupRef.current = popup || null;
      if (!popup) toast.error("Trình duyệt đã chặn cửa sổ bật lên. Cho phép rồi thử lại.");
    } catch (error) {
      toast.error(errorText(error, "Chưa mở được trang kết nối Google Drive"));
    }
  };

  const onPick = async () => {
    try {
      const session = await getPicker().unwrap();
      await loadGooglePickerSdk();
      const folder = await openRecordingDriveFolderPicker(session);
      const next = structuredClone(form);
      next.recordingDrive = {
        ...(next.recordingDrive || {}),
        enabled: true,
        mode: "oauthUser",
        folderId: folder.id,
      };
      await persist(next);
      toast.success(folder.name ? `Đã chọn thư mục ${folder.name}` : "Đã chọn thư mục");
    } catch (error) {
      if (error?.cancelled) return;
      toast.error(errorText(error, "Chưa mở được hộp chọn thư mục Google"));
    }
  };

  const onDisconnect = async () => {
    const ok = await confirmDialog({
      title: "Ngắt kết nối Google Drive?",
      text: "Bản ghi mới sẽ không lên Drive cho tới khi kết nối lại. Các file đã lưu vẫn còn nguyên.",
      confirm: "Ngắt kết nối",
      danger: true,
    });
    if (!ok) return;
    try {
      await disconnect().unwrap();
      toast.success("Đã ngắt kết nối Google Drive");
      refetchStatus();
    } catch (error) {
      toast.error(errorText(error, "Chưa ngắt kết nối được Google Drive"));
    }
  };

  const typed = drive.folderId !== base?.recordingDrive?.folderId;
  const folderId = typed ? drive.folderId : status?.folderId || drive.folderId || "";
  const locked = personal && modern;

  let severity = "info";
  if (status?.ready) severity = "success";
  else if (status?.configured || status?.connected) severity = "warning";

  return (
    <Section
      title="Lưu bản ghi lên Google Drive"
      desc="Video trận sau khi ghép xong được chuyển vào thư mục này."
      actions={
        <>
          {status?.ready ? <Tag tone="good">Đang hoạt động</Tag> : <Tag tone="warn">Chưa sẵn sàng</Tag>}
          <MoreMenu
            label="Thao tác khác với Google Drive"
            items={[
              {
                label: "Kiểm tra lại kết nối",
                icon: "sync",
                disabled: checking,
                onClick: () => refetchStatus(),
              },
              {
                label: "Ngắt kết nối",
                hint: "Chỉ khi đang dùng Drive của một người",
                icon: "link_off",
                danger: true,
                disabled: !personal || !status?.connected || disconnecting,
                onClick: onDisconnect,
              },
            ]}
          />
        </>
      }
    >
      <div data-path="recordingDrive.enabled">
        <SwitchRow
          label="Tự đưa bản ghi lên Drive"
          hint="Tắt thì video ở lại trên máy chủ và dần chiếm hết dung lượng."
          checked={drive.enabled}
          onChange={(v) => set("recordingDrive.enabled", v)}
        />
      </div>
      <div data-path="recordingDrive.mode" className="st-run">
        <Choice
          label="Nơi lưu"
          name="recordingDrive.mode"
          value={getInitialRecordingDriveMode(drive.mode)}
          options={PLACES}
          onChange={(v) => set("recordingDrive.mode", getInitialRecordingDriveMode(v))}
        />
      </div>
      <Alert severity={severity}>
        {checking
          ? "Đang kiểm tra kết nối Google Drive…"
          : status?.message || "Chưa biết tình trạng Google Drive."}
      </Alert>
      <div className="st-run">
        <Facts
          rows={[
            [
              "Đang lưu vào",
              status?.mode === "oauthUser" ? "Drive của một người" : "Drive dùng chung",
            ],
            ["Tài khoản Google", status?.accountEmail || "Chưa kết nối"],
            ["Thư mục", status?.folderName || (folderId ? "Đã đặt, chưa rõ tên" : "Chưa chọn")],
          ]}
        />
      </div>
      {personal ? (
        <div className="kit-row st-run">
          <Button variant="outlined" color="inherit" onClick={onConnect} disabled={connecting}>
            {connecting ? "Đang mở…" : "Kết nối tài khoản Google"}
          </Button>
          {modern ? (
            <Button
              variant="outlined"
              color="inherit"
              onClick={onPick}
              disabled={!status?.connected || picking}
              title={status?.connected ? undefined : "Kết nối tài khoản Google trước"}
            >
              {picking ? "Đang mở…" : "Chọn thư mục"}
            </Button>
          ) : null}
        </div>
      ) : null}
      <div className="st-run st-input">
        <div data-path="recordingDrive.folderId">
          <TextField
            fullWidth
            label="Mã thư mục"
            value={folderId}
            disabled={locked}
            placeholder="Phần cuối trong đường dẫn thư mục"
            onChange={(e) => set("recordingDrive.folderId", e.target.value)}
            helperText={
              locked
                ? "Tự điền khi bạn bấm Chọn thư mục."
                : "Mở thư mục trên Google Drive rồi chép phần cuối của đường dẫn."
            }
          />
        </div>
        {personal ? null : (
          <div data-path="recordingDrive.sharedDriveId">
            <TextField
              fullWidth
              label="Mã Drive dùng chung"
              value={drive.sharedDriveId ?? ""}
              onChange={(e) => set("recordingDrive.sharedDriveId", e.target.value)}
              helperText="Drive dùng chung chứa thư mục trên."
            />
          </div>
        )}
      </div>
      {personal ? (
        <div className="st-more">
          <Fold title="Cách kết nối cũ" open={drive.showAdvancedControls}>
            <div data-path="recordingDrive.showAdvancedControls">
              <SwitchRow
                label="Cho đổi cách kết nối"
                hint="Chỉ bật khi cách mới không dùng được."
                checked={drive.showAdvancedControls}
                onChange={(v) => set("recordingDrive.showAdvancedControls", v)}
              />
            </div>
            {drive.showAdvancedControls ? (
              <div data-path="recordingDrive.useModernPickerFlow">
                <SwitchRow
                  label="Chọn thư mục bằng hộp thoại Google"
                  hint="Hệ thống chỉ thấy đúng thư mục được chọn. Tắt thì phải nhập mã thư mục bằng tay và cho phép xem cả Drive, sau đó kết nối lại."
                  checked={modern}
                  onChange={(v) => set("recordingDrive.useModernPickerFlow", v)}
                />
              </div>
            ) : null}
          </Fold>
        </div>
      ) : null}
    </Section>
  );
}
