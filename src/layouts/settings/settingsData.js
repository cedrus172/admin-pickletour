// Dữ liệu của trang Cài đặt hệ thống: đọc từ máy chủ vào biểu mẫu và dựng lại phần gửi lên.
// Tên trường và giá trị ở đây phải khớp với máy chủ, đừng đổi khi chỉ sửa giao diện.
export const getInitialRecordingDriveMode = (value) =>
  value === "oauthUser" ? "oauthUser" : "serviceAccount";

export const hydrateFormState = (source) => ({
  ...structuredClone(source || {}),
  links: {
    guideUrl: source?.links?.guideUrl ?? "",
    liveObserverUrl: source?.links?.liveObserverUrl ?? "",
    docsApiBaseUrl: source?.links?.docsApiBaseUrl ?? "",
  },
  appShell: {
    mode: source?.appShell?.mode === "webview" ? "webview" : "native",
    webViewUrl: source?.appShell?.webViewUrl ?? "",
  },
  frontendUi: {
    version: ["v1", "v2", "v3", "v4"].includes(source?.frontendUi?.version)
      ? source.frontendUi.version
      : "v1",
  },
  pikora: {
    enabled: source?.pikora?.enabled ?? true,
  },
  ota: {
    enabled: source?.ota?.enabled ?? true,
    forceUpdateEnabled: source?.ota?.forceUpdateEnabled ?? false,
    minAppVersion: source?.ota?.minAppVersion ?? "0.0.0",
    iosMinBundleVersion: source?.ota?.iosMinBundleVersion ?? "0",
    androidMinBundleVersion: source?.ota?.androidMinBundleVersion ?? "0",
    message: source?.ota?.message ?? "",
    iosStoreUrl: source?.ota?.iosStoreUrl ?? "",
    androidStoreUrl: source?.ota?.androidStoreUrl ?? "",
  },
  captcha: {
    enabled: source?.captcha?.enabled ?? true,
  },
  search: {
    limitEnabled: source?.search?.limitEnabled ?? true,
  },
  checkpoint: {
    enabled: source?.checkpoint?.enabled ?? true,
  },
  liveCourtMonitor: {
    enabled: source?.liveCourtMonitor?.enabled ?? true,
  },
  features: {
    highlightVar: source?.features?.highlightVar ?? true,
    photoAlbum: source?.features?.photoAlbum ?? true,
    albumFaceSearch: source?.features?.albumFaceSearch ?? true,
    albumIdentify: source?.features?.albumIdentify ?? true,
    minigame: source?.features?.minigame ?? true,
    heroBanner: source?.features?.heroBanner ?? true,
    guestRegistration: source?.features?.guestRegistration ?? true,
    spcFaceLookup: source?.features?.spcFaceLookup ?? true,
    facebookLogin: source?.features?.facebookLogin ?? true,
    highlightCut: source?.features?.highlightCut ?? true,
    selfTournament: source?.features?.selfTournament ?? false,
  },
  referee: {
    matchControlLockEnabled: source?.referee?.matchControlLockEnabled ?? true,
    optimisticScoringEnabled: source?.referee?.optimisticScoringEnabled ?? true,
  },
  privacy: {
    hideUserRatings: source?.privacy?.hideUserRatings ?? false,
    hideUserRatingsSelf: source?.privacy?.hideUserRatingsSelf ?? false,
  },
  observerLogging: {
    enabled: source?.observerLogging?.enabled !== false,
    httpAccessEnabled: source?.observerLogging?.httpAccessEnabled !== false,
    smartMode: ["smart", "primary", "observer", "hybrid"].includes(
      source?.observerLogging?.smartMode
    )
      ? source.observerLogging.smartMode
      : "smart",
    primaryLogEnabled: source?.observerLogging?.primaryLogEnabled !== false,
    minLevel: ["info", "warn", "error"].includes(source?.observerLogging?.minLevel)
      ? source.observerLogging.minLevel
      : "info",
    successSampleRate: source?.observerLogging?.successSampleRate ?? 1,
    batchSize: source?.observerLogging?.batchSize ?? 100,
    flushIntervalMs: source?.observerLogging?.flushIntervalMs ?? 5000,
    maxPendingEvents: source?.observerLogging?.maxPendingEvents ?? 2000,
    timeoutMs: source?.observerLogging?.timeoutMs ?? 4000,
    primaryBatchSize: source?.observerLogging?.primaryBatchSize ?? 100,
    primaryFlushIntervalMs: source?.observerLogging?.primaryFlushIntervalMs ?? 5000,
    primaryMaxPendingEvents: source?.observerLogging?.primaryMaxPendingEvents ?? 5000,
    primaryRetentionDays: source?.observerLogging?.primaryRetentionDays ?? 14,
    primaryQueueBurstThreshold: source?.observerLogging?.primaryQueueBurstThreshold ?? 3000,
    burstReqPerMinuteThreshold: source?.observerLogging?.burstReqPerMinuteThreshold ?? 1200,
    burstP95MsThreshold: source?.observerLogging?.burstP95MsThreshold ?? 1500,
    burst5xxPerMinuteThreshold: source?.observerLogging?.burst5xxPerMinuteThreshold ?? 30,
    burstCooldownMs: source?.observerLogging?.burstCooldownMs ?? 300000,
    runtimePushEnabled: source?.observerLogging?.runtimePushEnabled !== false,
    runtimePushIntervalMs: source?.observerLogging?.runtimePushIntervalMs ?? 15000,
    nightlySyncEnabled: source?.observerLogging?.nightlySyncEnabled !== false,
    nightlySyncStartHour: source?.observerLogging?.nightlySyncStartHour ?? 1,
    nightlySyncEndHour: source?.observerLogging?.nightlySyncEndHour ?? 5,
    nightlySyncIntervalMs: source?.observerLogging?.nightlySyncIntervalMs ?? 600000,
    nightlySyncLimit: source?.observerLogging?.nightlySyncLimit ?? 500,
    nightlySyncLookbackHours: source?.observerLogging?.nightlySyncLookbackHours ?? 24,
    aiAdvisorEnabled: source?.observerLogging?.aiAdvisorEnabled !== false,
    aiAdvisorTimeoutMs: source?.observerLogging?.aiAdvisorTimeoutMs ?? 8000,
    aiAdvisorMinIntervalMs: source?.observerLogging?.aiAdvisorMinIntervalMs ?? 300000,
  },
  recordingDrive: {
    enabled: source?.recordingDrive?.enabled ?? true,
    mode: getInitialRecordingDriveMode(source?.recordingDrive?.mode),
    showAdvancedControls: source?.recordingDrive?.showAdvancedControls ?? false,
    useModernPickerFlow: source?.recordingDrive?.useModernPickerFlow ?? true,
    folderId: source?.recordingDrive?.folderId ?? "",
    sharedDriveId: source?.recordingDrive?.sharedDriveId ?? "",
  },
  liveRecording: {
    autoExportNoSegmentMinutes: source?.liveRecording?.autoExportNoSegmentMinutes ?? 15,
    aiCommentary: {
      enabled: source?.liveRecording?.aiCommentary?.enabled ?? false,
      autoGenerateAfterDriveUpload:
        source?.liveRecording?.aiCommentary?.autoGenerateAfterDriveUpload ?? true,
      defaultLanguage: source?.liveRecording?.aiCommentary?.defaultLanguage ?? "vi",
      defaultVoicePreset: source?.liveRecording?.aiCommentary?.defaultVoicePreset ?? "vi_male_pro",
      scriptBaseUrl: source?.liveRecording?.aiCommentary?.scriptBaseUrl ?? "",
      scriptModel: source?.liveRecording?.aiCommentary?.scriptModel ?? "",
      ttsBaseUrl: source?.liveRecording?.aiCommentary?.ttsBaseUrl ?? "",
      ttsModel: source?.liveRecording?.aiCommentary?.ttsModel ?? "",
      defaultTonePreset: source?.liveRecording?.aiCommentary?.defaultTonePreset ?? "professional",
      keepOriginalAudioBed: source?.liveRecording?.aiCommentary?.keepOriginalAudioBed ?? true,
      audioBedLevelDb: source?.liveRecording?.aiCommentary?.audioBedLevelDb ?? -18,
      duckAmountDb: source?.liveRecording?.aiCommentary?.duckAmountDb ?? -12,
    },
  },
});

export const buildSettingsPayload = (source) => ({
  maintenance: {
    enabled: !!source.maintenance?.enabled,
    message: source.maintenance?.message ?? "",
  },
  registration: {
    open: !!source.registration?.open,
    requireOptionalProfileFields: !!source.registration?.requireOptionalProfileFields,
  },
  captcha: {
    enabled: source?.captcha?.enabled !== false,
  },
  search: {
    limitEnabled: source?.search?.limitEnabled !== false,
  },
  checkpoint: {
    enabled: source?.checkpoint?.enabled !== false,
  },
  liveCourtMonitor: {
    enabled: source?.liveCourtMonitor?.enabled !== false,
  },
  features: {
    highlightVar: source?.features?.highlightVar !== false,
    photoAlbum: source?.features?.photoAlbum !== false,
    albumFaceSearch: source?.features?.albumFaceSearch !== false,
    albumIdentify: source?.features?.albumIdentify !== false,
    minigame: source?.features?.minigame !== false,
    heroBanner: source?.features?.heroBanner !== false,
    guestRegistration: source?.features?.guestRegistration !== false,
    spcFaceLookup: source?.features?.spcFaceLookup !== false,
    facebookLogin: source?.features?.facebookLogin !== false,
    highlightCut: source?.features?.highlightCut !== false,
    selfTournament: source?.features?.selfTournament === true,
  },
  kyc: {
    enabled: !!source.kyc?.enabled,
    autoApprove: !!source.kyc?.autoApprove,
    aiReview: !!source.kyc?.aiReview,
    disableOcr: !!source.kyc?.disableOcr,
    faceMatchThreshold: source.kyc?.faceMatchThreshold ?? 0.78,
  },
  security: {
    enforce2FAForAdmins: !!source.security?.enforce2FAForAdmins,
    sessionTTLHours: source.security?.sessionTTLHours ?? 72,
  },
  profile: {
    nicknameChangeCooldownDays:
      source.profile?.nicknameChangeCooldownDays ?? 60,
  },
  uploads: {
    maxAvatarSizeMB: source.uploads?.maxAvatarSizeMB ?? 5,
    avatarLogoEnabled: !!source.uploads?.avatarLogoEnabled,
    avatarAiModeration: source.uploads?.avatarAiModeration !== false,
    avatarMaxPeople: source.uploads?.avatarMaxPeople ?? 5,
  },
  notifications: {
    telegramEnabled: !!source.notifications?.telegramEnabled,
    telegramComplaintChatId: source.notifications?.telegramComplaintChatId ?? "",
    systemPushEnabled: !!source.notifications?.systemPushEnabled,
  },
  observerLogging: {
    enabled: source.observerLogging?.enabled !== false,
    httpAccessEnabled: source.observerLogging?.httpAccessEnabled !== false,
    smartMode: ["smart", "primary", "observer", "hybrid"].includes(
      source.observerLogging?.smartMode
    )
      ? source.observerLogging.smartMode
      : "smart",
    primaryLogEnabled: source.observerLogging?.primaryLogEnabled !== false,
    minLevel: ["info", "warn", "error"].includes(source.observerLogging?.minLevel)
      ? source.observerLogging.minLevel
      : "info",
    successSampleRate: source.observerLogging?.successSampleRate ?? 1,
    batchSize: source.observerLogging?.batchSize ?? 100,
    flushIntervalMs: source.observerLogging?.flushIntervalMs ?? 5000,
    maxPendingEvents: source.observerLogging?.maxPendingEvents ?? 2000,
    timeoutMs: source.observerLogging?.timeoutMs ?? 4000,
    primaryBatchSize: source.observerLogging?.primaryBatchSize ?? 100,
    primaryFlushIntervalMs: source.observerLogging?.primaryFlushIntervalMs ?? 5000,
    primaryMaxPendingEvents: source.observerLogging?.primaryMaxPendingEvents ?? 5000,
    primaryRetentionDays: source.observerLogging?.primaryRetentionDays ?? 14,
    primaryQueueBurstThreshold: source.observerLogging?.primaryQueueBurstThreshold ?? 3000,
    burstReqPerMinuteThreshold: source.observerLogging?.burstReqPerMinuteThreshold ?? 1200,
    burstP95MsThreshold: source.observerLogging?.burstP95MsThreshold ?? 1500,
    burst5xxPerMinuteThreshold: source.observerLogging?.burst5xxPerMinuteThreshold ?? 30,
    burstCooldownMs: source.observerLogging?.burstCooldownMs ?? 300000,
    runtimePushEnabled: source.observerLogging?.runtimePushEnabled !== false,
    runtimePushIntervalMs: source.observerLogging?.runtimePushIntervalMs ?? 15000,
    nightlySyncEnabled: source.observerLogging?.nightlySyncEnabled !== false,
    nightlySyncStartHour: source.observerLogging?.nightlySyncStartHour ?? 1,
    nightlySyncEndHour: source.observerLogging?.nightlySyncEndHour ?? 5,
    nightlySyncIntervalMs: source.observerLogging?.nightlySyncIntervalMs ?? 600000,
    nightlySyncLimit: source.observerLogging?.nightlySyncLimit ?? 500,
    nightlySyncLookbackHours: source.observerLogging?.nightlySyncLookbackHours ?? 24,
    aiAdvisorEnabled: source.observerLogging?.aiAdvisorEnabled !== false,
    aiAdvisorTimeoutMs: source.observerLogging?.aiAdvisorTimeoutMs ?? 8000,
    aiAdvisorMinIntervalMs: source.observerLogging?.aiAdvisorMinIntervalMs ?? 300000,
  },
  links: {
    guideUrl: source.links?.guideUrl ?? "",
    liveObserverUrl: source.links?.liveObserverUrl ?? "",
    docsApiBaseUrl: source.links?.docsApiBaseUrl ?? "",
  },
  appShell: {
    mode: source.appShell?.mode === "webview" ? "webview" : "native",
    webViewUrl: source.appShell?.webViewUrl ?? "",
  },
  frontendUi: {
    version: ["v1", "v2", "v3", "v4"].includes(source.frontendUi?.version)
      ? source.frontendUi.version
      : "v1",
  },
  pikora: {
    enabled: source.pikora?.enabled !== false,
  },
  ota: {
    enabled: source.ota?.enabled !== false,
    forceUpdateEnabled: !!source.ota?.forceUpdateEnabled,
    minAppVersion: source.ota?.minAppVersion ?? "0.0.0",
    iosMinBundleVersion: source.ota?.iosMinBundleVersion ?? "0",
    androidMinBundleVersion: source.ota?.androidMinBundleVersion ?? "0",
    message: source.ota?.message ?? "",
    iosStoreUrl: source.ota?.iosStoreUrl ?? "",
    androidStoreUrl: source.ota?.androidStoreUrl ?? "",
  },
  referee: {
    matchControlLockEnabled: source.referee?.matchControlLockEnabled ?? true,
    optimisticScoringEnabled: source.referee?.optimisticScoringEnabled ?? true,
  },
  privacy: {
    hideUserRatings: !!source.privacy?.hideUserRatings,
    hideUserRatingsSelf: !!source.privacy?.hideUserRatingsSelf,
  },
  recordingDrive: {
    enabled: !!source.recordingDrive?.enabled,
    mode: getInitialRecordingDriveMode(source.recordingDrive?.mode),
    showAdvancedControls: !!source.recordingDrive?.showAdvancedControls,
    useModernPickerFlow: source.recordingDrive?.useModernPickerFlow ?? true,
    folderId: source.recordingDrive?.folderId ?? "",
    sharedDriveId: source.recordingDrive?.sharedDriveId ?? "",
  },
  liveRecording: {
    autoExportNoSegmentMinutes: source.liveRecording?.autoExportNoSegmentMinutes ?? 15,
    aiCommentary: {
      enabled: !!source.liveRecording?.aiCommentary?.enabled,
      autoGenerateAfterDriveUpload:
        source.liveRecording?.aiCommentary?.autoGenerateAfterDriveUpload !== false,
      defaultLanguage: source.liveRecording?.aiCommentary?.defaultLanguage ?? "vi",
      defaultVoicePreset: source.liveRecording?.aiCommentary?.defaultVoicePreset ?? "vi_male_pro",
      scriptBaseUrl: source.liveRecording?.aiCommentary?.scriptBaseUrl ?? "",
      scriptModel: source.liveRecording?.aiCommentary?.scriptModel ?? "",
      ttsBaseUrl: source.liveRecording?.aiCommentary?.ttsBaseUrl ?? "",
      ttsModel: source.liveRecording?.aiCommentary?.ttsModel ?? "",
      defaultTonePreset: source.liveRecording?.aiCommentary?.defaultTonePreset ?? "professional",
      keepOriginalAudioBed: source.liveRecording?.aiCommentary?.keepOriginalAudioBed !== false,
      audioBedLevelDb: source.liveRecording?.aiCommentary?.audioBedLevelDb ?? -18,
      duckAmountDb: source.liveRecording?.aiCommentary?.duckAmountDb ?? -12,
    },
  },
});

export const updateFormPathValue = (source, path, value) => {
  const next = structuredClone(source || {});
  const segments = path.split(".");
  let cursor = next;

  for (let i = 0; i < segments.length - 1; i += 1) {
    if (!cursor[segments[i]]) cursor[segments[i]] = {};
    cursor = cursor[segments[i]];
  }

  cursor[segments.at(-1)] = value;
  return next;
};

const normalizeAiGatewayBaseUrl = (value = "") => {
  let next = String(value || "").trim();
  if (!next) return "";
  next = next.replace(/\/+$/, "");
  next = next.replace(/\/responses$/i, "");
  next = next.replace(/\/models$/i, "");
  next = next.replace(/\/audio\/speech$/i, "");
  return next;
};

export const buildAiGatewayModelsUrl = (value = "") => {
  const baseUrl = normalizeAiGatewayBaseUrl(value);
  return baseUrl ? `${baseUrl}/models` : "";
};

export const buildAiGatewayResponsesUrl = (value = "") => {
  const baseUrl = normalizeAiGatewayBaseUrl(value);
  return baseUrl ? `${baseUrl}/responses` : "";
};

export const buildAiGatewaySpeechUrl = (value = "") => {
  const baseUrl = normalizeAiGatewayBaseUrl(value);
  return baseUrl ? `${baseUrl}/audio/speech` : "";
};

export const buildLocalEdgeTtsBaseUrl = () => {
  if (typeof window === "undefined") return "";
  const origin = String(window.location?.origin || "").trim();
  return origin ? `${origin}/api/ai-tts/v1` : "";
};

export const AI_COMMENTARY_LANGUAGE_OPTIONS = [
  { value: "vi", label: "Tiếng Việt" },
  { value: "en", label: "Tiếng Anh" },
];

export const AI_COMMENTARY_VOICE_OPTIONS = [
  { value: "vi_male_pro", label: "Nam, tiếng Việt" },
  { value: "vi_female_pro", label: "Nữ, tiếng Việt" },
  { value: "en_male_pro", label: "Nam, tiếng Anh" },
  { value: "en_female_pro", label: "Nữ, tiếng Anh" },
];

export const AI_COMMENTARY_TONE_OPTIONS = [
  { value: "professional", label: "Chuyên nghiệp" },
  { value: "energetic", label: "Nhiệt huyết" },
  { value: "dramatic", label: "Kịch tính" },
];

export const valueAt = (source, path) =>
  path.split(".").reduce((o, k) => (o == null ? undefined : o[k]), source);

const isPlain = (v) => v !== null && typeof v === "object" && !Array.isArray(v);

// Các đường dẫn khác nhau giữa hai bản (mảng tính là một mục)
export const diffPaths = (a, b, prefix = "") => {
  if (isPlain(a) && isPlain(b)) {
    return [...new Set([...Object.keys(a), ...Object.keys(b)])].flatMap((k) =>
      diffPaths(a[k], b[k], prefix ? `${prefix}.${k}` : k)
    );
  }
  return JSON.stringify(a) === JSON.stringify(b) ? [] : [prefix];
};
