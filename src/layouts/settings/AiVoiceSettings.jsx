// Dịch vụ viết lời, giọng đọc cho bình luận viên AI và khoá tạo lớp phủ
/* eslint-disable react/prop-types */
import { useState } from "react";
import { toast } from "react-toastify";

import { Alert, Button, TextField } from "dreamspos/ui";
import { Facts, Fold, Section, Tag } from "dreamspos/kit";
import {
  useGetOverlayGeneratorKeyStatusQuery,
  useSetOverlayGeneratorKeyMutation,
} from "slices/settingsApiSlice";
import { PickField } from "./fields";
import { SecretField } from "./SecretField";
import {
  buildAiGatewayModelsUrl,
  buildAiGatewayResponsesUrl,
  buildAiGatewaySpeechUrl,
  buildLocalEdgeTtsBaseUrl,
} from "./settingsData";

const AI = "liveRecording.aiCommentary";
const asOptions = (models) => [
  { value: "", label: "Tự chọn mô hình đầu tiên" },
  ...models.map((m) => ({
    value: m,
    label: m === "edge-tts-free" ? "Edge TTS, miễn phí" : m,
  })),
];

const gatewayRow = (title, state, loading) => [
  title,
  loading ? "Đang kiểm tra…" : state?.message || "Chưa có thông tin",
];

export function AiVoiceSettings({ main, monitor, monitorLoading }) {
  const ai = main.form.liveRecording.aiCommentary;
  const health = monitor?.gatewayHealth || {};
  const models = (x) => (Array.isArray(x?.availableModels) ? x.availableModels : []);
  const setAi = (key) => (value) => main.set(`${AI}.${key}`, value);

  const fillFree = () => {
    main.setForm((prev) => ({
      ...prev,
      liveRecording: {
        ...prev.liveRecording,
        aiCommentary: {
          ...prev.liveRecording.aiCommentary,
          ttsBaseUrl:
            buildLocalEdgeTtsBaseUrl() || prev.liveRecording.aiCommentary.ttsBaseUrl || "",
          ttsModel: "edge-tts-free",
        },
      },
    }));
    toast.success("Đã điền giọng đọc miễn phí, bấm Lưu thay đổi để dùng");
  };
  const using = (x) =>
    x?.effectiveModel ? `Đang dùng ${x.effectiveModel}.` : "Chưa biết mô hình nào đang dùng.";

  return (
    <>
      <Section
        title="Dịch vụ AI cho bình luận"
        desc="Một dịch vụ viết lời, một dịch vụ đọc thành tiếng. Lưu địa chỉ trước, danh sách mô hình sẽ hiện ra sau."
        actions={
          <>
            {health.overallStatus === "online" ? (
              <Tag tone="good">Đang kết nối</Tag>
            ) : (
              <Tag tone="warn">{monitorLoading ? "Đang kiểm tra" : "Chưa kết nối đủ"}</Tag>
            )}
            <Button size="small" variant="outlined" color="inherit" onClick={fillFree}>
              Điền giọng đọc miễn phí
            </Button>
          </>
        }
      >
        <Facts
          rows={[
            gatewayRow("Viết lời", health.script, monitorLoading),
            gatewayRow("Giọng đọc", health.tts, monitorLoading),
          ]}
        />
        <div className="st-run st-input">
          <div data-path={`${AI}.scriptBaseUrl`}>
            <TextField
              fullWidth
              label="Địa chỉ dịch vụ viết lời"
              placeholder="http://localhost:8080/v1"
              value={ai.scriptBaseUrl ?? ""}
              onChange={(e) => setAi("scriptBaseUrl")(e.target.value)}
            />
          </div>
          <div data-path={`${AI}.scriptModel`}>
            <PickField
              label="Mô hình viết lời"
              value={ai.scriptModel ?? ""}
              options={asOptions(models(health.script))}
              hint={using(health.script)}
              onChange={setAi("scriptModel")}
            />
          </div>
          <div data-path={`${AI}.ttsBaseUrl`}>
            <TextField
              fullWidth
              label="Địa chỉ dịch vụ giọng đọc"
              placeholder="http://localhost:5000/api/ai-tts/v1"
              value={ai.ttsBaseUrl ?? ""}
              onChange={(e) => setAi("ttsBaseUrl")(e.target.value)}
              helperText="Giọng miễn phí Edge TTS cần máy chủ đã cài gói edge-tts của Python."
            />
          </div>
          <div data-path={`${AI}.ttsModel`}>
            <PickField
              label="Mô hình giọng đọc"
              value={ai.ttsModel ?? ""}
              options={asOptions(models(health.tts))}
              hint={using(health.tts)}
              onChange={setAi("ttsModel")}
            />
          </div>
        </div>
        <div className="st-more">
          <Fold title="Địa chỉ máy chủ sẽ gọi">
            <Facts
              rows={[
                ["Viết lời", buildAiGatewayResponsesUrl(ai.scriptBaseUrl) || "Chưa đặt"],
                ["Danh sách mô hình viết lời", buildAiGatewayModelsUrl(ai.scriptBaseUrl) || "Chưa đặt"],
                ["Đọc thành tiếng", buildAiGatewaySpeechUrl(ai.ttsBaseUrl) || "Chưa đặt"],
                ["Danh sách mô hình giọng đọc", buildAiGatewayModelsUrl(ai.ttsBaseUrl) || "Chưa đặt"],
              ]}
            />
          </Fold>
        </div>
      </Section>
      <OverlayKey />
    </>
  );
}

function OverlayKey() {
  const { data, isFetching, isError, refetch } = useGetOverlayGeneratorKeyStatusQuery();
  const [setKey, { isLoading: saving }] = useSetOverlayGeneratorKeyMutation();
  const [apiKey, setApiKey] = useState("");
  const status = data || {};
  const down = isError || Boolean(status.error);
  const ready = Boolean(status.set);

  const onSave = async () => {
    const raw = apiKey.trim();
    if (!/^sk-ant-[A-Za-z0-9_-]{20,}$/.test(raw)) {
      toast.error("Khoá chưa đúng dạng, phải bắt đầu bằng sk-ant-");
      return;
    }
    try {
      const res = await setKey({ apiKey: raw }).unwrap();
      toast.success(`Đã lưu khoá có đuôi ${res?.tail || raw.slice(-4)}`);
      setApiKey("");
    } catch (err) {
      toast.error(err?.data?.error || err?.data?.message || err?.error || "Chưa lưu được khoá");
    }
  };

  let tag = <Tag tone="warn">Chưa có khoá</Tag>;
  if (down) tag = <Tag tone="bad">Mất kết nối</Tag>;
  else if (!data) tag = <Tag>Đang kiểm tra</Tag>;
  else if (ready) tag = <Tag tone="good">Đã có khoá, đuôi {status.tail || "không rõ"}</Tag>;

  return (
    <Section
      title="Tạo lớp phủ từ poster"
      desc="Khoá Anthropic để AI đọc poster rồi dựng lớp phủ. Chưa có khoá thì nút Tạo overlay báo lỗi."
      actions={
        <>
          {tag}
          <Button
            size="small"
            variant="outlined"
            color="inherit"
            onClick={refetch}
            disabled={isFetching}
          >
            {isFetching ? "Đang kiểm tra…" : "Kiểm tra lại"}
          </Button>
        </>
      }
    >
      {down ? (
        <Alert severity="error">
          Không gọi được dịch vụ tạo lớp phủ nên chưa lưu khoá được. Nhờ kỹ thuật kiểm tra dịch vụ
          overlay-gen trên máy chủ.
          {status.error ? (
            <Fold>
              {status.error}
              {status.generatorUrl ? ` (${status.generatorUrl})` : ""}
            </Fold>
          ) : null}
        </Alert>
      ) : null}
      <div className="st-ask">
        <SecretField
          label="Khoá Anthropic"
          saved={ready}
          placeholder="sk-ant-..."
          value={apiKey}
          onChange={setApiKey}
          helperText="Khoá được thử với Anthropic trước khi lưu, và nằm trên máy chủ chứ không nằm trong cơ sở dữ liệu."
        />
        <Button
          variant="outlined"
          color="inherit"
          onClick={onSave}
          disabled={saving || !apiKey.trim() || down}
        >
          {saving ? "Đang kiểm tra…" : "Lưu và kiểm tra khoá"}
        </Button>
      </div>
    </Section>
  );
}
