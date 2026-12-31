// Dữ liệu và chữ của trang Kết nối AI. Tên trường giữ nguyên như máy chủ nhận.
export const SCOPES = [
  {
    key: "cccd",
    label: "Đọc CCCD và duyệt danh tính",
    desc: "Đọc ảnh căn cước và tự duyệt hồ sơ xác minh.",
  },
  { key: "poster", label: "Đọc poster giải", desc: "Đọc poster và ảnh trong phần đăng ký giải." },
  {
    key: "default",
    label: "Các việc AI khác",
    desc: "Mọi tính năng AI không có trong danh sách này.",
  },
  { key: "pikora", label: "Trợ lý Pikora", desc: "Trả lời người dùng trên web và app.", explicit: true },
  { key: "seoImage", label: "Ảnh bìa tin tức", desc: "Vẽ ảnh bìa cho bài tin tức.", explicit: true },
  {
    key: "gemini",
    label: "Tìm và viết tin tức",
    desc: "Thay Google Gemini. Máy chủ AI phải tìm được web (Responses API kèm web_search), ví dụ api.openai.com.",
    explicit: true,
  },
];

const emptyScope = { enabled: true, endpointIds: [], model: "", fallbackToEnv: true };

export const normalizeConfig = (config = {}) => ({
  enabled: config.enabled !== false,
  strategy: config.strategy === "roundRobin" ? "roundRobin" : "failover",
  timeoutMs: config.timeoutMs ?? 45000,
  modelsRefreshTtlMs: config.modelsRefreshTtlMs ?? 900000,
  failureCooldownMs: config.failureCooldownMs ?? 60000,
  endpoints: Array.isArray(config.endpoints) ? config.endpoints : [],
  scopes: Object.fromEntries(
    SCOPES.map(({ key }) => [key, { ...emptyScope, ...(config.scopes?.[key] || {}) }])
  ),
});

export const newEndpoint = () => ({
  id: `ai-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
  label: "Máy chủ AI mới",
  baseUrl: "",
  apiKey: "",
  enabled: true,
  priority: 100,
  timeoutMs: 45000,
  defaultModel: "",
  notes: "",
  modelCache: { models: [], updatedAt: null, error: "" },
  health: {
    status: "unknown",
    lastCheckedAt: null,
    lastOkAt: null,
    lastError: "",
    latencyMs: 0,
    selectedModel: "",
  },
});

export const pickSuggestedModel = (models = []) => {
  const list = models.filter(Boolean);
  for (const pattern of [/^gpt-5/i, /^gpt-4\.1/i, /^gpt-4o/i, /vision/i, /flash/i]) {
    const found = list.find((model) => pattern.test(model));
    if (found) return found;
  }
  return list[0] || "";
};

// Phần do máy chủ tự ghi (kết quả kiểm tra, danh sách mô hình), không tính là thay đổi của người dùng
const editable = (ep) => ({ ...ep, modelCache: null, health: null, apiKeySet: null });
export const editableOf = (form) =>
  JSON.stringify({ ...form, endpoints: form.endpoints.map(editable) });

/** Đang sửa dở mà máy chủ trả dữ liệu mới: giữ chỗ đang sửa, chỉ nhận kết quả kiểm tra mới */
export const mergeServerState = (form, next) => ({
  ...form,
  endpoints: form.endpoints.map((ep) => {
    const fresh = next.endpoints.find((x) => x.id === ep.id);
    return fresh
      ? { ...ep, modelCache: fresh.modelCache, health: fresh.health, apiKeySet: fresh.apiKeySet }
      : ep;
  }),
});

export function countChanges(base, form) {
  const diff = (a, b) => JSON.stringify(a) !== JSON.stringify(b);
  let n = 0;
  ["enabled", "strategy", "timeoutMs", "modelsRefreshTtlMs", "failureCooldownMs"].forEach((k) => {
    if (base[k] !== form[k]) n += 1;
  });
  const ids = new Set([...base.endpoints, ...form.endpoints].map((x) => x.id));
  ids.forEach((id) => {
    const a = base.endpoints.find((x) => x.id === id);
    const b = form.endpoints.find((x) => x.id === id);
    if (!a || !b || diff(editable(a), editable(b))) n += 1;
  });
  SCOPES.forEach(({ key }) => {
    if (diff(base.scopes[key], form.scopes[key])) n += 1;
  });
  return n;
}
