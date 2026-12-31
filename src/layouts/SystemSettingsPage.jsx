// Cài đặt hệ thống: danh sách mục bên trái, nội dung một mục bên phải, một thanh lưu chung.
// Khai báo từng cài đặt nằm ở settings/catalog.js, dữ liệu gửi lên ở settings/settingsData.js.
/* eslint-disable react/prop-types */
import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { toast } from "react-toastify";
import Icon from "@mui/material/Icon";

import { Alert, Button, Skeleton } from "dreamspos/ui";
import { Empty, PageTop, SearchBox, Section, confirmDialog } from "dreamspos/kit";
import DashboardLayout from "examples/LayoutContainers/DashboardLayout";
import DashboardNavbar from "examples/Navbars/DashboardNavbar";
import Footer from "examples/Footer";
import { useGetLiveRecordingAiCommentaryMonitorQuery } from "slices/liveApiSlice";
import {
  useGetRecordingDriveStatusQuery,
  useGetSystemSettingsQuery,
  useUpdateSystemSettingsMutation,
} from "slices/settingsApiSlice";

import { AiVoiceSettings } from "./settings/AiVoiceSettings";
import { DriveSettings } from "./settings/DriveSettings";
import { EventLiveSettings } from "./settings/EventLiveSettings";
import { OpsSettings, hydrateOps, opsPayload, opsSaved } from "./settings/OpsSettings";
import { ZaloSettings, hydrateZalo, zaloPayload, zaloSaved } from "./settings/ZaloSettings";
import { TOPICS, searchSettings, settingAt } from "./settings/catalog";
import { eventLivePayload, eventLiveSaved, hydrateEventLive } from "./settings/eventLiveData";
import { FieldList, Group } from "./settings/fields";
import {
  buildSettingsPayload,
  hydrateFormState,
  updateFormPathValue,
} from "./settings/settingsData";
import { useDraft } from "./settings/useDraft";
import "./settings/settings.css";

// Những công tắc bấm là lưu ngay
const INSTANT = {
  "maintenance.enabled": ["Đã đóng hệ thống để bảo trì", "Đã mở lại hệ thống"],
  "referee.matchControlLockEnabled": [
    "Đã bật, mỗi trận chỉ một máy được chấm",
    "Đã tắt, nhiều máy chấm chung một trận được",
  ],
  "referee.optimisticScoringEnabled": [
    "Đã bật, bấm là lên điểm ngay",
    "Đã tắt, app trọng tài chờ máy chủ trả lời",
  ],
};
const instantTexts = (path) =>
  INSTANT[path] || (path.startsWith("features.") ? ["Đã bật tính năng", "Đã tắt tính năng"] : null);
const errorText = (e, fallback) => e?.data?.message || e?.message || fallback;
const PARTS = [...new Set(TOPICS.map((t) => t.part))];

function Nav({ current, changed, onPick }) {
  return (
    <>
      <nav className="st-nav" aria-label="Các mục cài đặt">
        {PARTS.map((part) => (
          <div key={part}>
            <h6>{part}</h6>
            {TOPICS.filter((t) => t.part === part).map((t) => (
              <button
                type="button"
                key={t.id}
                aria-current={t.id === current ? "true" : undefined}
                onClick={() => onPick(t.id)}
              >
                <Icon>{t.icon}</Icon>
                <span>{t.title}</span>
                {changed[t.id] ? <b title="Thay đổi chưa lưu">{changed[t.id]}</b> : null}
              </button>
            ))}
          </div>
        ))}
      </nav>
      <label className="kit-pick st-pick" htmlFor="st-topic">
        <span>Mục</span>
        <select id="st-topic" value={current} onChange={(e) => onPick(e.target.value)}>
          {current ? null : <option value="">Đang tìm</option>}
          {PARTS.map((part) => (
            <optgroup key={part} label={part}>
              {TOPICS.filter((t) => t.part === part).map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title}
                  {changed[t.id] ? ` (${changed[t.id]} chưa lưu)` : ""}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
      </label>
    </>
  );
}

function Frame({ children }) {
  return (
    <DashboardLayout>
      <DashboardNavbar />
      <PageTop desc="Mọi công tắc và thông số của PickleTour. Chọn mục bên dưới hoặc gõ tên cài đặt cần tìm." />
      {children}
      <Footer />
    </DashboardLayout>
  );
}

export default function SystemSettingsPage() {
  const { data, isError, refetch } = useGetSystemSettingsQuery();
  const monitorQuery = useGetLiveRecordingAiCommentaryMonitorQuery();
  const driveQuery = useGetRecordingDriveStatusQuery();
  const [updateSettings, { isLoading: saving }] = useUpdateSystemSettingsMutation();

  const main = useDraft(data, hydrateFormState, buildSettingsPayload);
  const zalo = useDraft(data, hydrateZalo);
  const ops = useDraft(data, hydrateOps);
  const live = useDraft(data, hydrateEventLive);

  const [params, setParams] = useSearchParams();
  const [query, setQuery] = useState("");
  const topic = TOPICS.find((t) => t.id === params.get("muc")) || TOPICS[0];

  const changedPaths = [
    ...main.changes,
    ...zalo.changes.map((p) => `zaloZns.${p}`),
    ...ops.changes.map((p) => `opsMonitor.${p}`),
    ...live.changes.map((p) => `eventLive.${p}`),
  ];
  const count = changedPaths.length;
  const changed = {};
  changedPaths.forEach((p) => {
    const id = settingAt(p)?.topic.id;
    if (id) changed[id] = (changed[id] || 0) + 1;
  });

  useEffect(() => {
    if (!count) return undefined;
    const warn = (event) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [count]);

  const openTopic = (id) => {
    setQuery("");
    setParams({ muc: id });
    window.scrollTo({ top: 0 });
  };

  // Gửi toàn bộ phần cài đặt chung (máy chủ nhận cả khối, không nhận lẻ từng ô)
  const persist = async (source) => {
    const updated = await updateSettings(buildSettingsPayload(source)).unwrap();
    main.settle(hydrateFormState(updated));
    await Promise.all([refetch(), driveQuery.refetch(), monitorQuery.refetch()]);
  };

  const onToggle = async (path, checked) => {
    const texts = instantTexts(path);
    if (!texts) {
      main.set(path, checked);
      return;
    }
    const previous = main.form;
    const alsoSaved = main.changes.filter((p) => p !== path).length;
    const next = updateFormPathValue(previous, path, checked);
    main.setForm(next);
    try {
      await persist(next);
      toast.success(
        `${checked ? texts[0] : texts[1]}${alsoSaved ? `. Đã lưu kèm ${alsoSaved} thay đổi khác` : ""}`
      );
    } catch (error) {
      main.setForm(previous);
      toast.error(errorText(error, "Chưa đổi được, công tắc đã trở về như cũ"));
    }
  };

  const onSave = async () => {
    const jobs = [
      main.changes.length && ["Cài đặt chung", () => persist(main.form)],
      ...[
        ["Mã OTP qua Zalo", zalo, zaloPayload, zaloSaved],
        ["Giám sát và cảnh báo", ops, opsPayload, opsSaved],
        ["Xem trực tiếp giải đấu", live, eventLivePayload, eventLiveSaved],
      ].map(
        ([name, draft, payload, saved]) =>
          draft.changes.length && [
            name,
            async () => {
              await updateSettings(payload(draft.form)).unwrap();
              draft.settle(saved(draft.form));
              refetch();
            },
          ]
      ),
    ].filter(Boolean);
    const failed = [];
    // Gửi lần lượt để phần lỗi không kéo theo phần khác
    await jobs.reduce(
      (chain, [name, run]) =>
        chain.then(run).catch((error) => {
          failed.push(name);
          toast.error(`Chưa lưu được ${name}. ${errorText(error, "Thử lại sau ít phút.")}`);
        }),
      Promise.resolve()
    );
    if (!failed.length) toast.success("Đã lưu thay đổi");
  };

  const onUndo = async () => {
    const ok = await confirmDialog({
      title: "Bỏ các thay đổi chưa lưu?",
      text: "Mọi ô trở về như lần lưu gần nhất.",
      confirm: "Bỏ thay đổi",
      danger: true,
    });
    if (ok) [main, zalo, ops, live].forEach((d) => d.undo());
  };

  if (isError && !data) {
    return (
      <Frame>
        <div className="kit-stack">
          <Alert
            severity="error"
            action={
              <Button size="small" onClick={refetch}>
                Tải lại
              </Button>
            }
          >
            Chưa tải được cài đặt. Kiểm tra mạng rồi bấm Tải lại.
          </Alert>
        </div>
      </Frame>
    );
  }
  if (!main.form || !zalo.form || !ops.form || !live.form) {
    return (
      <Frame>
        <div className="st-layout" aria-busy="true">
          <div className="st-side">
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <Skeleton key={n} height={30} />
            ))}
          </div>
          <div className="st-main">
            {[1, 2, 3].map((n) => (
              <Skeleton key={n} variant="rounded" height={150} />
            ))}
          </div>
        </div>
      </Frame>
    );
  }

  const common = {
    // hiện đúng thứ sẽ gửi lên, kể cả ô máy chủ chưa có giá trị
    form: buildSettingsPayload(main.form),
    onToggle,
    onValue: main.set,
    busy: saving,
  };
  const BLOCKS = {
    zalo: <ZaloSettings draft={zalo} saved={data?.zaloZns || {}} refetch={refetch} />,
    ops: <OpsSettings draft={ops} saved={data?.opsMonitor || {}} />,
    eventLive: <EventLiveSettings draft={live} saved={data?.eventLive || {}} />,
    drive: (
      <DriveSettings main={main} persist={persist} refetch={refetch} driveQuery={driveQuery} />
    ),
    aiVoice: (
      <AiVoiceSettings
        main={main}
        monitor={monitorQuery.data}
        monitorLoading={monitorQuery.isFetching}
      />
    ),
  };

  let content;
  if (query.trim()) {
    const hits = searchSettings(query);
    const topics = TOPICS.filter((t) => hits.some((h) => h.topic === t));
    content = hits.length ? (
      <>
        <p className="kit-sub" role="status">
          {hits.length} cài đặt khớp với “{query.trim()}”.
        </p>
        {topics.map((t) => {
          const mine = hits.filter((h) => h.topic === t);
          return (
            <Section
              key={t.id}
              title={t.title}
              actions={
                <button type="button" className="kit-link" onClick={() => openTopic(t.id)}>
                  Mở mục này
                </button>
              }
            >
              <FieldList fields={mine.filter((h) => h.field).map((h) => h.field)} {...common} />
              {mine
                .filter((h) => !h.field)
                .map((h) => (
                  <div className="st-hits" key={h.label}>
                    <strong>{h.label}</strong>
                    <button type="button" className="kit-link" onClick={() => openTopic(t.id)}>
                      Mở
                    </button>
                  </div>
                ))}
            </Section>
          );
        })}
      </>
    ) : (
      <Section>
        <Empty
          icon="search_off"
          title="Không có cài đặt nào khớp"
          text="Thử một từ ngắn hơn, ví dụ: otp, ảnh, drive. Gõ không dấu cũng được."
          action={
            <Button variant="outlined" color="inherit" onClick={() => setQuery("")}>
              Xoá chữ đang tìm
            </Button>
          }
        />
      </Section>
    );
  } else {
    content = (
      <>
        <header className="st-head">
          <h5>{topic.title}</h5>
          {topic.desc ? <p>{topic.desc}</p> : null}
        </header>
        {(topic.groups || []).map((g) => (
          <Group key={g.title} group={g} {...common} />
        ))}
        {topic.block ? BLOCKS[topic.block] : null}
      </>
    );
  }

  const names = [...new Set(changedPaths.map((p) => settingAt(p)?.label || p))];
  return (
    <Frame>
      <div className="st-layout">
        <div className="st-side">
          <SearchBox value={query} onChange={setQuery} placeholder="Tìm cài đặt" />
          <Nav current={query.trim() ? "" : topic.id} changed={changed} onPick={openTopic} />
        </div>
        <div className="st-main">
          {content}
          <div className="st-save" data-dirty={count > 0 || undefined}>
            <div role="status">
              <strong>{count ? `${count} thay đổi chưa lưu` : "Không có thay đổi chưa lưu"}</strong>
              {count ? <p title={names.join(", ")}>{names.join(", ")}</p> : null}
            </div>
            <div className="kit-row">
              {count ? (
                <Button variant="outlined" color="inherit" onClick={onUndo} disabled={saving}>
                  Bỏ thay đổi
                </Button>
              ) : null}
              <Button variant="contained" onClick={onSave} disabled={!count || saving}>
                {saving ? "Đang lưu…" : "Lưu thay đổi"}
              </Button>
            </div>
          </div>
        </div>
      </div>
    </Frame>
  );
}
