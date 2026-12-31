// Hộp chọn thư mục của Google Drive (Google Picker).
let googlePickerLoaderPromise = null;

export const loadGooglePickerSdk = () => {
  if (window.google?.picker) {
    return Promise.resolve(window.google.picker);
  }
  if (googlePickerLoaderPromise) {
    return googlePickerLoaderPromise;
  }

  googlePickerLoaderPromise = new Promise((resolve, reject) => {
    const finishLoad = () => {
      if (!window.gapi?.load) {
        reject(new Error("Hộp chọn thư mục Google chưa sẵn sàng, thử lại sau ít giây."));
        return;
      }
      window.gapi.load("picker", {
        callback: () => {
          if (window.google?.picker) {
            resolve(window.google.picker);
            return;
          }
          reject(new Error("Không mở được hộp chọn thư mục Google."));
        },
        onerror: () => reject(new Error("Không tải được hộp chọn thư mục Google.")),
        timeout: 10000,
        ontimeout: () => reject(new Error("Google phản hồi quá lâu, thử lại sau.")),
      });
    };

    const existing = document.getElementById("google-picker-sdk");
    if (existing) {
      if (window.gapi?.load) {
        finishLoad();
        return;
      }
      existing.addEventListener("load", finishLoad, { once: true });
      existing.addEventListener(
        "error",
        () => reject(new Error("Không tải được hộp chọn thư mục Google.")),
        { once: true }
      );
      return;
    }

    const script = document.createElement("script");
    script.id = "google-picker-sdk";
    script.src = "https://apis.google.com/js/api.js";
    script.async = true;
    script.defer = true;
    script.onload = finishLoad;
    script.onerror = () =>
      reject(new Error("Không tải được hộp chọn thư mục Google."));
    document.body.appendChild(script);
  }).catch((error) => {
    googlePickerLoaderPromise = null;
    throw error;
  });

  return googlePickerLoaderPromise;
};

export const openRecordingDriveFolderPicker = ({
  accessToken,
  developerKey,
  appId,
}) =>
  new Promise((resolve, reject) => {
    const pickerApi = window.google?.picker;
    if (!pickerApi) {
      reject(new Error("Hộp chọn thư mục Google chưa sẵn sàng, thử lại sau ít giây."));
      return;
    }

    const view = new pickerApi.DocsView(pickerApi.ViewId.FOLDERS)
      .setIncludeFolders(true)
      .setSelectFolderEnabled(true)
      .setMimeTypes("application/vnd.google-apps.folder");

    let builder = new pickerApi.PickerBuilder()
      .setTitle("Chọn thư mục lưu bản ghi")
      .setOAuthToken(accessToken)
      .setDeveloperKey(developerKey)
      .addView(view)
      .enableFeature(pickerApi.Feature.SUPPORT_DRIVES)
      .setLocale("vi")
      .setCallback((data) => {
        if (data.action === pickerApi.Action.PICKED) {
          const picked = data.docs?.[0] || {};
          const folderId = String(picked.id || "").trim();
          if (!folderId) {
            reject(new Error("Google không trả về mã thư mục, hãy chọn lại."));
            return;
          }
          resolve({
            id: folderId,
            name: String(picked.name || "").trim(),
          });
          return;
        }
        if (data.action === pickerApi.Action.CANCEL) {
          const error = new Error("Đã huỷ chọn thư mục.");
          error.cancelled = true;
          reject(error);
        }
      });

    if (appId) {
      builder = builder.setAppId(appId);
    }

    builder.build().setVisible(true);
  });
