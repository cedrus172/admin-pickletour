// Dữ liệu của mục Xem trực tiếp giải đấu: đọc từ máy chủ và dựng phần gửi lên (giữ nguyên tên trường)
const p2 = (n) => String(n).padStart(2, "0");
// Máy chủ lưu ISO, ô nhập datetime-local dùng giờ của máy
const isoToLocalInput = (iso) => {
  const d = iso ? new Date(iso) : null;
  if (!d || Number.isNaN(d.getTime())) return "";
  return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}T${p2(d.getHours())}:${p2(
    d.getMinutes()
  )}`;
};
const localInputToIso = (v) => {
  if (!v) return "";
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? "" : d.toISOString();
};
const trim = (v) => (v || "").trim();

export const NEW_STREAM = {
  url: "",
  title: "",
  courtLabel: "",
  courtStationId: "",
  angleLabel: "Toàn cảnh",
  kind: "live",
  thumbnail: "",
  enabled: true,
};
export const NEW_EVENT = {
  enabled: true,
  slug: "",
  pinnedToHome: true,
  eventName: "",
  youtubeChannel: "",
  eventLogoUrl: "",
  bannerImageUrl: "",
  tournamentId: "",
  replayTitleFilter: "",
  startAt: "",
  autoNotify: false,
  autoNotifyCooldownMinutes: 180,
  youtubeApiKey: "",
  youtubeApiKeySet: false,
  manualStreams: [],
};

export const hydrateEventLive = (data) => {
  const src = data.eventLive || {};
  return {
    enabled: src.enabled === true,
    eventName: src.eventName || "",
    youtubeChannel: src.youtubeChannel || "",
    eventLogoUrl: src.eventLogoUrl || "",
    bannerImageUrl: src.bannerImageUrl || "",
    tournamentId: src.tournamentId || "",
    autoNotify: src.autoNotify === true,
    autoNotifyCooldownMinutes: Number(src.autoNotifyCooldownMinutes) || 180,
    replayTitleFilter: src.replayTitleFilter || "",
    startAt: isoToLocalInput(src.startAt),
    slug: src.slug || "",
    pinnedToHome: src.pinnedToHome !== false,
    youtubeApiKey: "",
    manualStreams: (Array.isArray(src.manualStreams) ? src.manualStreams : []).map((m) => ({
      url: m.url || "",
      title: m.title || "",
      courtLabel: m.courtLabel || "",
      courtStationId: m.courtStationId || "",
      angleLabel: m.angleLabel || "",
      kind: m.kind === "replay" ? "replay" : "live",
      thumbnail: m.thumbnail || "",
      enabled: m.enabled !== false,
    })),
    events: (Array.isArray(src.events) ? src.events : []).map((x) => ({
      enabled: x.enabled !== false,
      slug: x.slug || "",
      pinnedToHome: x.pinnedToHome !== false,
      eventName: x.eventName || "",
      youtubeChannel: x.youtubeChannel || "",
      eventLogoUrl: x.eventLogoUrl || "",
      bannerImageUrl: x.bannerImageUrl || "",
      tournamentId: x.tournamentId || "",
      replayTitleFilter: x.replayTitleFilter || "",
      startAt: isoToLocalInput(x.startAt),
      autoNotify: x.autoNotify === true,
      autoNotifyCooldownMinutes: Number(x.autoNotifyCooldownMinutes) || 180,
      youtubeApiKey: "", // máy chủ đã che, để trống là giữ khoá cũ
      youtubeApiKeySet: x.youtubeApiKeySet === true,
      // Luồng thêm tay của giải phụ không sửa ở đây, giữ lại để gửi trả nguyên vẹn
      manualStreams: Array.isArray(x.manualStreams) ? x.manualStreams : [],
    })),
  };
};

export const eventLivePayload = (f) => {
  const eventLive = {
    enabled: f.enabled,
    slug: f.slug.trim(),
    pinnedToHome: f.pinnedToHome,
    eventName: f.eventName.trim(),
    youtubeChannel: f.youtubeChannel.trim(),
    eventLogoUrl: f.eventLogoUrl.trim(),
    bannerImageUrl: f.bannerImageUrl.trim(),
    tournamentId: f.tournamentId.trim(),
    autoNotify: f.autoNotify,
    autoNotifyCooldownMinutes: Math.max(5, Number(f.autoNotifyCooldownMinutes) || 180),
    replayTitleFilter: f.replayTitleFilter.trim(),
    startAt: localInputToIso(f.startAt),
    manualStreams: f.manualStreams
      .map((m) => ({
        url: trim(m.url),
        title: trim(m.title),
        courtLabel: trim(m.courtLabel),
        courtStationId: trim(m.courtStationId),
        angleLabel: trim(m.angleLabel),
        kind: m.kind === "replay" ? "replay" : "live",
        thumbnail: trim(m.thumbnail),
        enabled: m.enabled !== false,
      }))
      .filter((m) => m.url),
    // Chỉ lưu giải có đường dẫn riêng (bắt buộc để mở /live/event/<đường dẫn>)
    events: f.events
      .map((x) => ({
        enabled: x.enabled !== false,
        slug: trim(x.slug),
        pinnedToHome: x.pinnedToHome !== false,
        eventName: trim(x.eventName),
        youtubeChannel: trim(x.youtubeChannel),
        eventLogoUrl: trim(x.eventLogoUrl),
        bannerImageUrl: trim(x.bannerImageUrl),
        tournamentId: trim(x.tournamentId),
        replayTitleFilter: trim(x.replayTitleFilter),
        startAt: localInputToIso(x.startAt),
        autoNotify: x.autoNotify === true,
        autoNotifyCooldownMinutes: Math.max(5, Number(x.autoNotifyCooldownMinutes) || 180),
        manualStreams: Array.isArray(x.manualStreams) ? x.manualStreams : [],
        youtubeApiKey: trim(x.youtubeApiKey),
      }))
      .filter((x) => x.slug),
  };
  if (f.youtubeApiKey.trim()) eventLive.youtubeApiKey = f.youtubeApiKey.trim();
  return { eventLive };
};
export const eventLiveSaved = (f) => ({
  ...f,
  youtubeApiKey: "",
  events: f.events.map((x) => ({
    ...x,
    youtubeApiKey: "",
    youtubeApiKeySet: x.youtubeApiKeySet || Boolean(trim(x.youtubeApiKey)),
  })),
});

export const slugOf = (v) =>
  trim(v)
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
