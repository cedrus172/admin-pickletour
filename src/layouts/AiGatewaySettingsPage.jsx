// Kết nối AI: khai báo máy chủ AI, chọn việc nào dùng máy chủ nào, xem các lượt gọi
/* eslint-disable react/prop-types */
import { useEffect, useMemo, useState } from "react";
import { toast } from "react-toastify";

import { Alert, Button, MenuItem, TextField } from "dreamspos/ui";
import {
  Empty,
  Facts,
  Fold,
  MoreMenu,
  PageTop,
  Pick,
  Section,
  Segments,
  SwitchRow,
  Tag,
  confirmDialog,
  fmtDateTime,
} from "dreamspos/kit";
import DashboardLayout from "examples/LayoutContainers/DashboardLayout";
import DashboardNavbar from "examples/Navbars/DashboardNavbar";
import Footer from "examples/Footer";
import {
  useGetAiGatewayConfigQuery,
  useGetAiGatewayLogsQuery,
  useListAiGatewayModelsMutation,
  useRefreshAiGatewayEndpointsMutation,
  useTestAiGatewayEndpointMutation,
  useUpdateAiGatewayConfigMutation,
} from "slices/aiGatewayApiSlice";
import {
  SCOPES,
  countChanges,
  editableOf,
  mergeServerState,
  newEndpoint,
  normalizeConfig,
  pickSuggestedModel,
} from "./settings/aiGateway";
import { LoadError, Loading, errText } from "./settings/parts";

const nameOf = (ep) => ep.label || ep.baseUrl || "Chưa đặt tên";

/* Ô nhập giây, lưu bằng mili giây như máy chủ nhận */
function SecondsField({ label, value, onChange, min, max, hint }) {
  return (
    <TextField
      label={label}
      type="number"
      fullWidth
      value={value === "" || value == null ? "" : Number(value) / 1000}
      inputProps={{ min, max, step: "any" }}
      onChange={(e) => onChange(Math.round(Number(e.target.value) * 1000))}
      helperText={hint}
    />
  );
}

/* ── Một máy chủ AI ── */
const HEALTH = {
  ok: { label: "Hoạt động", tone: "good" },
  error: { label: "Đang lỗi", tone: "bad" },
};
function EndpointBox({ ep, models, open, onToggle, onChange, onRemove, onModels, onTest, busy }) {
  const health = HEALTH[ep.health?.status] || { label: "Chưa kiểm tra", tone: "default" };
  const off = ep.enabled === false;
  const list = ep.defaultModel && !models.includes(ep.defaultModel) ? [ep.defaultModel, ...models] : models;
  return (
    <div className="ht-box">
      <header>
        <strong>{nameOf(ep)}</strong>
        <Tag tone={off ? "default" : health.tone}>{off ? "Đang tắt" : health.label}</Tag>
        <button type="button" className="kit-link" aria-expanded={open} onClick={onToggle}>
          {open ? "Thu gọn" : "Sửa"}
        </button>
        <MoreMenu
          items={[
            {
              label: "Kiểm tra kết nối",
              icon: "network_check",
              disabled: !ep.baseUrl || busy,
              onClick: onTest,
            },
            {
              label: "Tải danh sách mô hình",
              icon: "download",
              disabled: !ep.baseUrl || busy,
              onClick: onModels,
            },
            "-",
            { label: "Xoá máy chủ AI", icon: "delete", danger: true, onClick: onRemove },
          ]}
        />
      </header>
      <Facts
        rows={[
          ["Địa chỉ", ep.baseUrl || "Chưa nhập"],
          ["Mô hình", ep.defaultModel || ep.health?.selectedModel || "Tự chọn"],
          ["Thứ tự dùng", String(ep.priority ?? 100)],
          ep.health?.lastCheckedAt && [
            "Kiểm tra gần nhất",
            `${fmtDateTime(ep.health.lastCheckedAt)}${
              ep.health.latencyMs ? `, trả lời sau ${ep.health.latencyMs} ms` : ""
            }`,
          ],
        ]}
      />
      {ep.health?.lastError && !off ? (
        <Alert severity="warning" className="ht-gap">
          Lỗi gần nhất: {ep.health.lastError}
        </Alert>
      ) : null}
      {open ? (
        <>
          <div className="ht-form ht-gap">
            <TextField
              label="Tên"
              value={ep.label || ""}
              onChange={(e) => onChange({ label: e.target.value })}
              fullWidth
            />
            <TextField
              label="Địa chỉ máy chủ"
              value={ep.baseUrl || ""}
              onChange={(e) => onChange({ baseUrl: e.target.value })}
              placeholder="http://127.0.0.1:8317/v1"
              error={!String(ep.baseUrl || "").trim()}
              helperText={
                String(ep.baseUrl || "").trim()
                  ? "Loại tương thích OpenAI, thường kết thúc bằng /v1."
                  : "Phải có địa chỉ mới lưu được."
              }
              fullWidth
            />
            <TextField
              label="Khoá API"
              type="password"
              autoComplete="new-password"
              value={ep.apiKey || ""}
              onChange={(e) => onChange({ apiKey: e.target.value })}
              helperText={
                ep.apiKeySet
                  ? "Đã lưu khoá. Để trống thì giữ khoá cũ."
                  : "Để trống nếu máy chủ này không cần khoá."
              }
              fullWidth
            />
            <TextField
              select
              label="Mô hình mặc định"
              value={ep.defaultModel || ""}
              onChange={(e) => onChange({ defaultModel: e.target.value })}
              helperText={
                list.length
                  ? "Dùng khi việc AI không chọn mô hình riêng."
                  : "Chưa có danh sách. Bấm Tải danh sách mô hình."
              }
              fullWidth
            >
              <MenuItem value="">Tự chọn theo từng việc</MenuItem>
              {list.map((model) => (
                <MenuItem key={model} value={model}>
                  {model}
                </MenuItem>
              ))}
            </TextField>
            <TextField
              label="Thứ tự dùng"
              type="number"
              value={ep.priority ?? 100}
              inputProps={{ min: 1, max: 10000 }}
              onChange={(e) => onChange({ priority: Number(e.target.value) })}
              helperText="Số nhỏ được gọi trước."
              fullWidth
            />
            <SecondsField
              label="Chờ trả lời tối đa (giây)"
              value={ep.timeoutMs ?? 45000}
              min={1}
              max={300}
              onChange={(v) => onChange({ timeoutMs: v })}
              hint="Quá thời gian này thì coi là lỗi."
            />
          </div>
          <SwitchRow
            label="Cho dùng máy chủ này"
            hint="Tắt thì mọi việc AI bỏ qua máy chủ này, thông tin vẫn được giữ."
            checked={!off}
            onChange={(on) => onChange({ enabled: on })}
          />
          <div className="kit-row ht-gap">
            <Button
              variant="outlined"
              color="inherit"
              onClick={onModels}
              disabled={!ep.baseUrl || busy}
            >
              Tải danh sách mô hình
            </Button>
            <Button
              variant="outlined"
              color="inherit"
              onClick={onTest}
              disabled={!ep.baseUrl || busy}
            >
              Kiểm tra kết nối
            </Button>
            <span className="kit-sub">
              {ep.modelCache?.models?.length
                ? `Có ${ep.modelCache.models.length} mô hình, tải lúc ${fmtDateTime(ep.modelCache.updatedAt)}`
                : "Chưa tải danh sách mô hình"}
            </span>
          </div>
        </>
      ) : null}
    </div>
  );
}

/* ── Một việc dùng AI ── */
function ScopeBox({ meta, scope, endpoints, models, env, cooling, gatewayOn, onChange }) {
  const ids = scope.endpointIds || [];
  const usable = endpoints.filter(
    (ep) => ep.enabled !== false && (ids.length ? ids.includes(ep.id) : !meta.explicit)
  );
  const viaServer = gatewayOn && scope.enabled !== false && usable.length > 0;
  return (
    <div className="ht-box">
      <header>
        <strong>{meta.label}</strong>
        <Tag tone={viaServer ? "good" : "default"}>
          {viaServer ? "Dùng máy chủ AI" : "Dùng cấu hình sẵn"}
        </Tag>
      </header>
      <p className="kit-sub">{meta.desc}</p>
      <SwitchRow
        label="Dùng máy chủ AI đã khai báo"
        hint={
          scope.enabled === false
            ? "Đang tắt: việc này chỉ chạy bằng cấu hình sẵn trên máy chủ."
            : viaServer
              ? `Đang dùng: ${usable.map(nameOf).join(", ")}.`
              : "Chưa có máy chủ AI nào dùng được cho việc này."
        }
        checked={scope.enabled !== false}
        onChange={(on) => onChange({ enabled: on })}
      />
      {scope.enabled !== false ? (
        <>
          {endpoints.length ? (
            <fieldset className="ht-picks">
              <legend>
                {ids.length
                  ? "Chỉ dùng các máy chủ đã chọn"
                  : meta.explicit
                    ? "Chọn máy chủ AI, chưa chọn thì dùng cấu hình sẵn"
                    : "Không chọn thì dùng mọi máy chủ đang bật"}
              </legend>
              {endpoints.map((ep) => (
                <label className="ht-tick" key={ep.id}>
                  <input
                    type="checkbox"
                    checked={ids.includes(ep.id)}
                    onChange={(e) =>
                      onChange({
                        endpointIds: e.target.checked
                          ? [...ids, ep.id]
                          : ids.filter((id) => id !== ep.id),
                      })
                    }
                  />
                  {nameOf(ep)}
                  {ep.enabled === false ? " (đang tắt)" : ""}
                </label>
              ))}
            </fieldset>
          ) : null}
          <TextField
            select
            label="Mô hình"
            value={scope.model || ""}
            onChange={(e) => onChange({ model: e.target.value })}
            helperText="Máy chủ không có mô hình đã chọn thì tự dùng mô hình phù hợp khác."
            fullWidth
          >
            <MenuItem value="">Theo mô hình mặc định của máy chủ</MenuItem>
            {models.map((model) => (
              <MenuItem key={model} value={model}>
                {model}
              </MenuItem>
            ))}
          </TextField>
          <SwitchRow
            label="Lỗi thì quay về cấu hình sẵn"
            hint="Tắt thì khi mọi máy chủ AI đã chọn đều lỗi, việc này dừng luôn."
            checked={scope.fallbackToEnv !== false}
            onChange={(on) => onChange({ fallbackToEnv: on })}
          />
        </>
      ) : null}
      {cooling.map((x) => (
        <Alert key={x.key} severity="warning" className="ht-gap">
          {x.name} đang tạm nghỉ sau lỗi. {x.lastError}
        </Alert>
      ))}
      <Fold title={env.apiKeySet ? "Cấu hình sẵn trên máy chủ" : "Cấu hình sẵn: chưa có khoá"}>
        <Facts
          rows={[
            ["Mô hình", env.model || "Chưa đặt"],
            ["Địa chỉ", env.baseUrl || "Chưa đặt"],
            ["Khoá API", env.apiKeySet ? "Đã có" : "Chưa có"],
          ]}
        />
      </Fold>
    </div>
  );
}

/* ── Các lượt gọi AI ── */
const LOG = {
  start: { label: "Bắt đầu" },
  attempt: { label: "Chọn máy chủ", tone: "info" },
  sending: { label: "Đang gửi", tone: "info" },
  ok: { label: "Thành công", tone: "good" },
  error: { label: "Lỗi", tone: "bad" },
  failed_all: { label: "Mọi máy chủ đều lỗi", tone: "bad" },
  cache: { label: "Dùng danh sách đã lưu", tone: "good" },
};
const clock = (v) => {
  const d = v ? new Date(v) : null;
  return d && !Number.isNaN(d.getTime()) ? d.toLocaleTimeString("vi-VN", { hour12: false }) : "";
};
function Logs() {
  const { data, error, isLoading, isFetching, refetch } = useGetAiGatewayLogsQuery(
    { limit: 120 },
    { pollingInterval: 2000 }
  );
  const [show, setShow] = useState("all");
  const all = data?.logs || [];
  const logs = all.filter(
    (x) =>
      show === "all" ||
      (show === "bad" ? ["error", "failed_all"].includes(x.status) : x.status === "ok")
  );
  return (
    <Section
      title="Các lượt gọi AI gần đây"
      desc="120 dòng mới nhất, tự cập nhật 2 giây một lần. Máy chủ khởi động lại thì danh sách trống."
      actions={
        <>
          <Pick
            label="Kết quả"
            value={show}
            onChange={setShow}
            options={[
              { value: "all", label: "Tất cả" },
              { value: "bad", label: "Lỗi" },
              { value: "ok", label: "Thành công" },
            ]}
          />
          <Button variant="outlined" color="inherit" onClick={refetch} disabled={isFetching}>
            Tải lại
          </Button>
        </>
      }
      flush
    >
      {isLoading ? (
        <div className="ht-bar">
          <Loading rows={5} />
        </div>
      ) : error && !data ? (
        <LoadError title="Chưa tải được nhật ký" error={error} onRetry={refetch} busy={isFetching} />
      ) : !logs.length ? (
        <Empty
          icon="receipt_long"
          title={all.length ? "Không có lượt nào khớp" : "Chưa có lượt gọi AI nào"}
          text={
            all.length
              ? "Chọn Tất cả để xem lại toàn bộ."
              : "Khi có việc dùng AI chạy, từng bước sẽ hiện ở đây."
          }
        />
      ) : (
        <table className="kit-table ht-cards">
          <thead>
            <tr>
              <th>Lúc</th>
              <th>Kết quả</th>
              <th>Việc</th>
              <th>Máy chủ, mô hình</th>
              <th>Chi tiết</th>
            </tr>
          </thead>
          <tbody>
            {logs.map((x) => {
              const s = LOG[x.status] || { label: x.status || "Không rõ" };
              return (
                <tr key={x.id}>
                  <td className="ht-nowrap kit-num">{clock(x.timestamp)}</td>
                  <td>
                    <Tag tone={s.tone}>{s.label}</Tag>
                  </td>
                  <td>{SCOPES.find((m) => m.key === x.scope)?.label || x.scope}</td>
                  <td>
                    <span className="ht-two">
                      <span title={x.baseUrl}>{x.endpointLabel || x.endpointId}</span>
                      <small>{x.model}</small>
                    </span>
                  </td>
                  <td>
                    <span className="ht-two">
                      <span>
                        {[
                          x.error,
                          x.message,
                          Number.isFinite(Number(x.latencyMs)) && x.latencyMs !== null
                            ? `${x.latencyMs} ms`
                            : "",
                          Number.isFinite(Number(x.modelCount)) && x.modelCount !== null
                            ? `${x.modelCount} mô hình`
                            : "",
                        ]
                          .filter(Boolean)
                          .join(", ")}
                      </span>
                      <small className="ht-mono">
                        {[x.operation, x.requestId ? `#${x.requestId}` : ""]
                          .filter(Boolean)
                          .join(" ")}
                      </small>
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </Section>
  );
}

export default function AiGatewaySettingsPage() {
  const { data, isError, error, isFetching, refetch } = useGetAiGatewayConfigQuery();
  const [updateConfig, { isLoading: isSaving }] = useUpdateAiGatewayConfigMutation();
  const [listModels, { isLoading: isLoadingModels }] = useListAiGatewayModelsMutation();
  const [testEndpoint, { isLoading: isTesting }] = useTestAiGatewayEndpointMutation();
  const [refreshEndpoints, { isLoading: isChecking }] = useRefreshAiGatewayEndpointsMutation();
  const [{ base, form }, setState] = useState({ base: null, form: null });
  const [modelOptions, setModelOptions] = useState({});
  const [tab, setTab] = useState("servers");
  const [openId, setOpenId] = useState("");
  const setForm = (fn) => setState((prev) => ({ ...prev, form: fn(prev.form) }));

  useEffect(() => {
    if (!data?.config) return;
    const next = normalizeConfig(data.config);
    setState((prev) => ({
      base: next,
      form:
        prev.form && editableOf(prev.form) !== editableOf(prev.base)
          ? mergeServerState(prev.form, next)
          : next,
    }));
    setModelOptions((prev) => ({
      ...prev,
      ...Object.fromEntries(
        next.endpoints.map((ep) => {
          const cached = Array.isArray(ep.modelCache?.models) ? ep.modelCache.models : [];
          return [ep.id, [...new Set([ep.defaultModel, ...cached].filter(Boolean))]];
        })
      ),
    }));
  }, [data]);

  const changes = useMemo(() => (form ? countChanges(base, form) : 0), [base, form]);

  const updateRoot = (key, value) => setForm((prev) => ({ ...prev, [key]: value }));
  const updateEndpoint = (id, patch) =>
    setForm((prev) => ({
      ...prev,
      endpoints: prev.endpoints.map((ep) => (ep.id === id ? { ...ep, ...patch } : ep)),
    }));
  const updateScope = (key, patch) =>
    setForm((prev) => ({
      ...prev,
      scopes: { ...prev.scopes, [key]: { ...prev.scopes[key], ...patch } },
    }));

  const addEndpoint = () => {
    const ep = newEndpoint();
    setForm((prev) => ({ ...prev, endpoints: [...prev.endpoints, ep] }));
    setOpenId(ep.id);
    setTab("servers");
  };
  const removeEndpoint = async (ep) => {
    const used = SCOPES.filter((s) => form.scopes[s.key].endpointIds?.includes(ep.id));
    const yes = await confirmDialog({
      title: `Xoá ${nameOf(ep)}?`,
      text: used.length
        ? "Các việc sau đang chọn máy chủ này và sẽ bỏ chọn. Chỉ xoá thật khi bấm Lưu thay đổi."
        : "Khoá API đã lưu của máy chủ này cũng mất. Chỉ xoá thật khi bấm Lưu thay đổi.",
      items: used.map((s) => s.label),
      confirm: "Xoá máy chủ AI",
      danger: true,
    });
    if (!yes) return;
    setForm((prev) => ({
      ...prev,
      endpoints: prev.endpoints.filter((x) => x.id !== ep.id),
      scopes: Object.fromEntries(
        Object.entries(prev.scopes).map(([key, scope]) => [
          key,
          { ...scope, endpointIds: (scope.endpointIds || []).filter((id) => id !== ep.id) },
        ])
      ),
    }));
  };

  const args = (ep) => ({
    endpointId: ep.id,
    baseUrl: ep.baseUrl,
    apiKey: ep.apiKey,
    timeoutMs: ep.timeoutMs,
  });
  const fetchModels = async (ep) => {
    try {
      const result = await listModels(args(ep)).unwrap();
      const models = result.models || [];
      setModelOptions((prev) => ({ ...prev, [ep.id]: models }));
      if (!ep.defaultModel && (result.selectedModel || models.length)) {
        updateEndpoint(ep.id, { defaultModel: result.selectedModel || pickSuggestedModel(models) });
      }
      toast.success(`${nameOf(ep)} có ${models.length} mô hình.`);
    } catch (e) {
      toast.error(`Chưa tải được danh sách mô hình. ${errText(e)}`);
    }
  };
  const test = async (ep) => {
    try {
      const result = await testEndpoint(args(ep)).unwrap();
      toast.success(
        `${nameOf(ep)} hoạt động tốt: ${result.modelCount || 0} mô hình, trả lời sau ${result.latencyMs} ms.`
      );
    } catch (e) {
      toast.error(`${nameOf(ep)} đang lỗi. ${errText(e)}`);
    }
  };
  const checkAll = async () => {
    try {
      const result = await refreshEndpoints().unwrap();
      const good = (result.results || []).filter((x) => x.ok).length;
      const total = result.total || 0;
      if (good < total) toast.warning(`${good} trong ${total} máy chủ AI hoạt động.`);
      else toast.success(`Cả ${total} máy chủ AI đều hoạt động.`);
      refetch();
    } catch (e) {
      toast.error(`Chưa kiểm tra được các máy chủ AI. ${errText(e)}`);
    }
  };

  const save = async () => {
    const blank = form.endpoints.find((ep) => !String(ep.baseUrl || "").trim());
    if (blank) {
      setTab("servers");
      setOpenId(blank.id);
      toast.error(`${nameOf(blank)} chưa có địa chỉ. Nhập địa chỉ hoặc xoá máy chủ này.`);
      return;
    }
    try {
      await updateConfig({ aiGateway: form }).unwrap();
      // Lấy bản đang có làm gốc để dữ liệu mới từ máy chủ thay được cả ô khoá vừa nhập
      setState((prev) => ({ base: prev.form, form: prev.form }));
      toast.success("Đã lưu kết nối AI.");
      refetch();
    } catch (e) {
      toast.error(`Chưa lưu được. ${errText(e)}`);
    }
  };

  const modelsFor = (scope) => {
    const ids = scope.endpointIds?.length ? scope.endpointIds : form.endpoints.map((ep) => ep.id);
    const models = ids.flatMap((id) => modelOptions[id] || []);
    return [...new Set([scope.model, ...models].filter(Boolean))];
  };
  const coolingFor = (key) =>
    (Array.isArray(data?.health) ? data.health : [])
      .filter((x) => x.cooling && String(x.key).startsWith(`${key}:`))
      .map((x) => {
        const id = String(x.key).split(":")[1];
        const ep = form.endpoints.find((e) => e.id === id);
        return { ...x, name: ep ? nameOf(ep) : "Cấu hình sẵn" };
      });
  const busy = isLoadingModels || isTesting;

  return (
    <DashboardLayout>
      <DashboardNavbar />
      <PageTop
        desc="Khai báo máy chủ AI và chọn việc nào dùng máy chủ nào. Một máy lỗi thì tự chuyển sang máy khác."
        actions={
          <>
            <Button variant="outlined" color="inherit" onClick={refetch} disabled={isFetching}>
              {isFetching ? "Đang tải…" : "Tải lại"}
            </Button>
            <Button
              variant="outlined"
              color="inherit"
              onClick={checkAll}
              disabled={isChecking || !base?.endpoints.length}
            >
              {isChecking ? "Đang kiểm tra…" : "Kiểm tra tất cả"}
            </Button>
          </>
        }
      />
      <div className="kit-stack ht">
        {!form ? (
          <Section>
            {isError ? (
              <LoadError
                title="Chưa tải được kết nối AI"
                error={error}
                onRetry={refetch}
                busy={isFetching}
              />
            ) : (
              <Loading rows={6} />
            )}
          </Section>
        ) : (
          <>
            {isError ? (
              <Alert severity="error">Chưa đọc được bản mới nhất. {errText(error)}</Alert>
            ) : null}
            <Segments
              label="Phần cài đặt"
              value={tab}
              onChange={setTab}
              options={[
                { value: "servers", label: "Máy chủ AI", count: form.endpoints.length },
                { value: "scopes", label: "Việc dùng AI" },
                { value: "logs", label: "Nhật ký" },
              ]}
            />
            {tab === "servers" ? (
              <>
                <Section
                  title="Máy chủ AI"
                  desc="Nơi xử lý các yêu cầu AI. Nhập địa chỉ, tải danh sách mô hình rồi chọn mô hình mặc định."
                  actions={
                    <Button variant="outlined" color="inherit" onClick={addEndpoint}>
                      Thêm máy chủ AI
                    </Button>
                  }
                >
                  {form.endpoints.length ? (
                    <div className="ht-boxes">
                      {form.endpoints.map((ep) => (
                        <EndpointBox
                          key={ep.id}
                          ep={ep}
                          models={modelOptions[ep.id] || []}
                          open={openId === ep.id}
                          onToggle={() => setOpenId((id) => (id === ep.id ? "" : ep.id))}
                          onChange={(patch) => updateEndpoint(ep.id, patch)}
                          onRemove={() => removeEndpoint(ep)}
                          onModels={() => fetchModels(ep)}
                          onTest={() => test(ep)}
                          busy={busy}
                        />
                      ))}
                    </div>
                  ) : (
                    <Empty
                      icon="hub"
                      title="Chưa khai báo máy chủ AI nào"
                      text="Mọi việc AI đang chạy bằng cấu hình sẵn trên máy chủ."
                    />
                  )}
                </Section>
                <Section title="Cách dùng chung">
                  <SwitchRow
                    label="Dùng các máy chủ AI khai báo ở đây"
                    hint="Tắt thì mọi việc AI quay về cấu hình sẵn trên máy chủ, danh sách trên vẫn được giữ."
                    checked={form.enabled !== false}
                    onChange={(on) => updateRoot("enabled", on)}
                  />
                  <div className="ht-form ht-gap">
                    <TextField
                      select
                      label="Cách chọn máy chủ"
                      value={form.strategy}
                      onChange={(e) => updateRoot("strategy", e.target.value)}
                      helperText={
                        form.strategy === "roundRobin"
                          ? "Chia đều lượt gọi cho các máy chủ."
                          : "Luôn gọi máy có thứ tự nhỏ nhất, lỗi mới sang máy kế tiếp."
                      }
                      fullWidth
                    >
                      <MenuItem value="failover">Theo thứ tự, lỗi thì đổi máy</MenuItem>
                      <MenuItem value="roundRobin">Xoay vòng</MenuItem>
                    </TextField>
                    <SecondsField
                      label="Chờ trả lời tối đa (giây)"
                      value={form.timeoutMs}
                      min={1}
                      max={300}
                      onChange={(v) => updateRoot("timeoutMs", v)}
                      hint="Cho cấu hình sẵn và máy chủ chưa đặt riêng."
                    />
                    <SecondsField
                      label="Nghỉ sau khi lỗi (giây)"
                      value={form.failureCooldownMs}
                      min={1}
                      max={600}
                      onChange={(v) => updateRoot("failureCooldownMs", v)}
                      hint="Máy vừa lỗi không được gọi trong thời gian này. Lỗi liên tiếp thì nghỉ lâu hơn."
                    />
                    <SecondsField
                      label="Tải lại danh sách mô hình sau (giây)"
                      value={form.modelsRefreshTtlMs}
                      min={60}
                      max={86400}
                      onChange={(v) => updateRoot("modelsRefreshTtlMs", v)}
                      hint="Từ 60 giây đến 1 ngày."
                    />
                  </div>
                </Section>
              </>
            ) : null}
            {tab === "scopes" ? (
              <>
                {form.enabled === false ? (
                  <Alert severity="warning">
                    Đang tắt dùng máy chủ AI ở thẻ Máy chủ AI, nên mọi việc dưới đây chạy bằng cấu
                    hình sẵn.
                  </Alert>
                ) : null}
                <div className="ht-vm">
                  {SCOPES.map((meta) => (
                    <ScopeBox
                      key={meta.key}
                      meta={meta}
                      scope={form.scopes[meta.key]}
                      endpoints={form.endpoints}
                      models={modelsFor(form.scopes[meta.key])}
                      env={data?.envFallbacks?.[meta.key] || {}}
                      cooling={coolingFor(meta.key)}
                      gatewayOn={form.enabled !== false}
                      onChange={(patch) => updateScope(meta.key, patch)}
                    />
                  ))}
                </div>
              </>
            ) : null}
            {tab === "logs" ? <Logs /> : null}
            {changes ? (
              <div className="ht-save" role="status">
                <span>{changes} mục chưa lưu</span>
                <div className="kit-row">
                  <Button
                    variant="outlined"
                    color="inherit"
                    disabled={isSaving}
                    onClick={() => setState((prev) => ({ ...prev, form: prev.base }))}
                  >
                    Bỏ thay đổi
                  </Button>
                  <Button variant="contained" onClick={save} disabled={isSaving}>
                    {isSaving ? "Đang lưu…" : "Lưu thay đổi"}
                  </Button>
                </div>
              </div>
            ) : null}
          </>
        )}
      </div>
      <Footer />
    </DashboardLayout>
  );
}
