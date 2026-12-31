// Trang xem trực tiếp giải đấu: giải chính, luồng thêm tay, các giải chạy song song, gửi thông báo
/* eslint-disable react/prop-types */
import { useMemo, useState } from "react";
import { toast } from "react-toastify";
import Icon from "@mui/material/Icon";

import { Alert, Button, ListSubheader, MenuItem, TextField } from "dreamspos/ui";
import {
  Empty,
  Fold,
  MoreMenu,
  Section,
  Segments,
  Stats,
  SwitchRow,
  Tag,
  confirmDialog,
  fmtNumber,
} from "dreamspos/kit";
import { useGlobalBroadcastMutation } from "slices/adminNotifyApi";
import { useGetEventLiveStatsQuery } from "slices/settingsApiSlice";
import { useGetTournamentCourtsForLiveQuery } from "slices/tournamentAutoLiveApiSlice";
import { NEW_EVENT, NEW_STREAM, slugOf } from "./eventLiveData";
import { SecretField } from "./SecretField";

const CHANNEL_HINT =
  "Mỗi kênh một dòng, dạng @tenkenh hoặc UC… Kênh phát nhiều môn thì thêm “ | pickleball” ở cuối dòng để chỉ lấy video có chữ đó trong tiêu đề.";
const REPLAY_HINT =
  "Chỉ hiện video xem lại có một trong các chữ này trong tiêu đề, ngăn bằng dấu phẩy. Để trống là hiện hết.";

function EventLiveStats() {
  const [days, setDays] = useState(30);
  const { data: s, isFetching, isError, refetch } = useGetEventLiveStatsQuery(days);
  const n = fmtNumber;
  return (
    <Section
      title="Lượt xem"
      desc={isFetching ? "Đang tải…" : `${days} ngày gần nhất.`}
      actions={
        <Segments
          label="Khoảng thời gian"
          value={days}
          onChange={setDays}
          options={[7, 30, 90].map((d) => ({ value: d, label: `${d} ngày` }))}
        />
      }
    >
      {isError ? (
        <Alert
          severity="error"
          action={
            <Button size="small" onClick={refetch}>
              Tải lại
            </Button>
          }
        >
          Chưa tải được số lượt xem.
        </Alert>
      ) : (
        <Stats
          items={[
            {
              label: "Người xem",
              value: n(s?.uniqueUsers),
              note: `${n(s?.uniqueLoggedIn)} đã đăng nhập, ${n(s?.uniqueAnonymous)} khách`,
            },
            { label: "Lượt mở", value: n(s?.totalOpens) },
            { label: "Xem trên web", value: n(s?.web?.users), note: `${n(s?.web?.opens)} lượt mở` },
            {
              label: "Xem trên app",
              value: n(s?.app?.users),
              note: `iPhone ${n(s?.byPlatform?.ios?.users)} người (${n(
                s?.byPlatform?.ios?.opens
              )} lượt), Android ${n(s?.byPlatform?.android?.users)} người (${n(
                s?.byPlatform?.android?.opens
              )} lượt)`,
            },
          ]}
        />
      )}
    </Section>
  );
}

function StreamCard({ m, index, courts, onPatch, onRemove }) {
  const labelOf = (id) => {
    const c = courts.find((x) => String(x._id) === id);
    return c ? `${c.clusterName || "Khác"} - Sân ${c.name}` : "";
  };
  const groups = [...new Set(courts.map((c) => c.clusterName || "Khác"))];
  return (
    <div className="st-box">
      <header>
        <strong>
          Luồng {index + 1}
          {m.courtLabel ? `: ${m.courtLabel}` : ""}
        </strong>
        {m.enabled !== false ? <Tag tone="good">Đang bật</Tag> : <Tag>Đang tắt</Tag>}
        <MoreMenu
          label={`Thao tác với luồng ${index + 1}`}
          items={[
            {
              label: m.enabled !== false ? "Tắt luồng này" : "Bật luồng này",
              icon: m.enabled !== false ? "visibility_off" : "visibility",
              onClick: () => onPatch({ enabled: m.enabled === false }),
            },
            { label: "Xoá luồng", icon: "delete", danger: true, onClick: onRemove },
          ]}
        />
      </header>
      <TextField
        fullWidth
        label="Địa chỉ luồng"
        placeholder="https://…/index.m3u8 hoặc https://facebook.com/…/videos/…"
        value={m.url}
        onChange={(e) => onPatch({ url: e.target.value })}
        error={!m.url.trim()}
        helperText={m.url.trim() ? undefined : "Chưa có địa chỉ thì luồng này không được lưu."}
      />
      <div className="st-run st-input">
        {courts.length ? (
          <TextField
            select
            fullWidth
            label="Sân của giải"
            value={m.courtStationId || ""}
            onChange={(e) => {
              const id = e.target.value;
              onPatch({
                courtStationId: id,
                courtLabel: id ? labelOf(id) || m.courtLabel : m.courtLabel,
              });
            }}
            helperText="Chọn sân thì tên trận và tỉ số tự hiện theo sân đó."
          >
            <MenuItem value="">Không gắn, tự gõ tên sân</MenuItem>
            {groups.flatMap((g) => [
              <ListSubheader key={`h-${g}`}>{g}</ListSubheader>,
              ...courts
                .filter((c) => (c.clusterName || "Khác") === g)
                .map((c) => (
                  <MenuItem key={c._id} value={String(c._id)}>
                    {g}, sân {c.name}
                    {c.hasMatch ? " (đang có trận)" : ""}
                  </MenuItem>
                )),
            ])}
          </TextField>
        ) : null}
        <TextField
          fullWidth
          label="Tên sân"
          placeholder="Ví dụ: Sân Grandstand"
          value={m.courtLabel}
          // Gõ tay tên sân thì bỏ gắn sân, tránh hiện nhầm tỉ số
          onChange={(e) => onPatch({ courtLabel: e.target.value, courtStationId: "" })}
        />
        <TextField
          fullWidth
          label="Góc quay"
          placeholder="Ví dụ: Toàn cảnh"
          value={m.angleLabel}
          onChange={(e) => onPatch({ angleLabel: e.target.value })}
        />
        <TextField
          select
          fullWidth
          label="Hiện ở mục"
          value={m.kind}
          onChange={(e) => onPatch({ kind: e.target.value })}
        >
          <MenuItem value="live">Trực tiếp</MenuItem>
          <MenuItem value="replay">Xem lại</MenuItem>
        </TextField>
      </div>
    </div>
  );
}

function EventCard({ x, index, onPatch, onRemove }) {
  const field = (key, label, extra = {}) => (
    <TextField
      fullWidth
      label={label}
      value={x[key] || ""}
      onChange={(e) => onPatch({ [key]: e.target.value })}
      {...extra}
    />
  );
  return (
    <div className="st-box">
      <header>
        <strong>{x.eventName || `Giải ${index + 1}`}</strong>
        {x.enabled !== false ? <Tag tone="good">Đang bật</Tag> : <Tag>Đang tắt</Tag>}
        <MoreMenu
          label={`Thao tác với giải ${index + 1}`}
          items={[
            {
              label: x.enabled !== false ? "Tắt giải này" : "Bật giải này",
              icon: x.enabled !== false ? "visibility_off" : "visibility",
              onClick: () => onPatch({ enabled: x.enabled === false }),
            },
            { label: "Xoá giải khỏi trang", icon: "delete", danger: true, onClick: onRemove },
          ]}
        />
      </header>
      <div className="st-run st-input">
        {field("eventName", "Tên giải hiển thị")}
        {field("slug", "Đường dẫn riêng", {
          placeholder: "Ví dụ: riverside",
          error: !x.slug.trim(),
          helperText: x.slug.trim()
            ? `Mở tại /live/event/${x.slug}`
            : "Bắt buộc. Để trống thì giải này không được lưu.",
        })}
        {field("startAt", "Giờ bắt đầu", { type: "datetime-local" })}
        {field("youtubeChannel", "Kênh YouTube", {
          multiline: true,
          minRows: 1,
          maxRows: 5,
          placeholder: "@kenh-cua-giai",
        })}
      </div>
      <SwitchRow
        label="Hiện ở trang chủ"
        hint="Tắt thì chỉ ai có đường dẫn mới mở được."
        checked={x.pinnedToHome !== false}
        onChange={(v) => onPatch({ pinnedToHome: v })}
      />
      <SwitchRow
        label="Tự gửi thông báo khi lên sóng"
        hint="Bật thì mọi người dùng nhận thông báo khi giải này bắt đầu phát."
        checked={x.autoNotify === true}
        onChange={(v) => onPatch({ autoNotify: v })}
      />
      <Fold title="Bộ lọc, khoá riêng, logo và ảnh nền">
        <div className="st-run st-input">
          {field("replayTitleFilter", "Lọc video xem lại", {
            placeholder: "Ví dụ: Riverside, Tân Dân Phú",
          })}
          <SecretField
            label="Khoá YouTube"
            saved={x.youtubeApiKeySet}
            placeholder="Để trống là dùng khoá chung"
            value={x.youtubeApiKey}
            onChange={(v) => onPatch({ youtubeApiKey: v })}
          />
          {field("eventLogoUrl", "Địa chỉ ảnh logo")}
          {field("bannerImageUrl", "Địa chỉ ảnh nền")}
          {field("tournamentId", "Mã giải trong hệ thống")}
        </div>
      </Fold>
    </div>
  );
}

export function EventLiveSettings({ draft, saved }) {
  const { form, set, setForm } = draft;
  const [broadcast, { isLoading: pushing }] = useGlobalBroadcastMutation();
  const tournamentId = form.tournamentId.trim();
  const { data: courtData } = useGetTournamentCourtsForLiveQuery(tournamentId, {
    skip: !tournamentId,
  });
  const courts = useMemo(() => (Array.isArray(courtData) ? courtData : []), [courtData]);

  const input = (key, label, extra = {}) => (
    <TextField
      fullWidth
      label={label}
      value={form[key]}
      onChange={(e) => set(key, e.target.value)}
      {...extra}
    />
  );
  const listOf = (key) => ({
    add: (item) => setForm((prev) => ({ ...prev, [key]: [...prev[key], { ...item }] })),
    patch: (index, patch) =>
      setForm((prev) => ({
        ...prev,
        [key]: prev[key].map((x, i) => (i === index ? { ...x, ...patch } : x)),
      })),
    remove: (index) =>
      setForm((prev) => ({ ...prev, [key]: prev[key].filter((_, i) => i !== index) })),
  });
  const streams = listOf("manualStreams");
  const events = listOf("events");

  const onPush = async () => {
    const name = form.eventName.trim() || "Giải đấu";
    const title = `🔴 ${name} đang trực tiếp!`;
    const body = "Xem trực tiếp ngay trên PickleTour! 🎾";
    const ok = await confirmDialog({
      title: "Gửi thông báo tới tất cả người dùng?",
      text: `Mọi điện thoại đã bật thông báo sẽ nhận ngay, không thu hồi được.\n\n${title}\n${body}`,
      confirm: "Gửi thông báo",
      danger: true,
    });
    if (!ok) return;
    try {
      await broadcast({ title, body, url: "https://pickletour.vn/live/event" }).unwrap();
      toast.success("Đã gửi thông báo tới tất cả người dùng");
    } catch (err) {
      toast.error(err?.data?.message || "Chưa gửi được thông báo");
    }
  };

  let startHint = "Để trống là không đếm ngược.";
  if (form.startAt) {
    startHint =
      new Date(form.startAt).getTime() > Date.now()
        ? "Web và app đếm ngược tới giờ này."
        : "Đã qua giờ bắt đầu, không còn đếm ngược.";
  }

  return (
    <>
      <Section
        title="Trang xem trực tiếp"
        desc="Gom mọi luồng đang phát và video xem lại từ kênh YouTube của giải, xếp theo sân và góc quay."
        actions={
          form.enabled ? (
            <Button
              size="small"
              variant="outlined"
              color="inherit"
              startIcon={<Icon>campaign</Icon>}
              onClick={onPush}
              disabled={pushing || !form.eventName.trim()}
              title={form.eventName.trim() ? undefined : "Điền tên giải trước"}
            >
              {pushing ? "Đang gửi…" : "Gửi thông báo đang trực tiếp"}
            </Button>
          ) : null
        }
      >
        <SwitchRow
          label="Bật trang xem trực tiếp"
          hint="Tắt thì banner ở trang chủ và trang /live/event biến mất trên cả web lẫn app."
          checked={form.enabled}
          onChange={(v) => set("enabled", v)}
        />
        <SwitchRow
          label="Hiện ở trang chủ"
          hint="Tắt thì trang vẫn mở được bằng đường dẫn, chỉ mất banner ở trang chủ."
          checked={form.pinnedToHome}
          onChange={(v) => set("pinnedToHome", v)}
        />
        <SwitchRow
          label="Tự gửi thông báo khi giải lên sóng"
          hint="Bật thì mọi người dùng nhận thông báo khi có luồng mới. Hệ thống dò 5 phút một lần."
          checked={form.autoNotify}
          disabled={!form.enabled}
          onChange={(v) => set("autoNotify", v)}
        />
        <div className="st-run st-input">
          {form.autoNotify && form.enabled
            ? input("autoNotifyCooldownMinutes", "Nghỉ giữa hai lần tự gửi", {
                type: "number",
                InputProps: { endAdornment: "phút" },
                helperText:
                  "Tránh gửi dồn khi các sân lên sóng lệch giờ. Thường 180, ít nhất 5 phút.",
              })
            : null}
          {input("eventName", "Tên giải hiển thị", {
            placeholder: "Ví dụ: Heineken Pickleball World Cup 2026",
          })}
          {input("slug", "Đường dẫn riêng", {
            placeholder: "Ví dụ: riverside",
            helperText: form.slug.trim()
              ? `Mở tại /live/event/${slugOf(form.slug)} hoặc /live/event`
              : "Để trống vẫn mở được tại /live/event.",
          })}
          {input("startAt", "Giờ bắt đầu sự kiện", {
            type: "datetime-local",
            helperText: startHint,
          })}
          {input("tournamentId", "Mã giải trong hệ thống", {
            helperText: "Điền thì luồng thêm tay gắn được theo sân của giải, tự có tên trận và tỉ số.",
          })}
        </div>
      </Section>

      <Section
        title="Nguồn YouTube"
        actions={
          saved.youtubeApiKeySet ? (
            <Tag tone="good">Đã có khoá</Tag>
          ) : (
            <Tag tone="warn">Chưa có khoá, chưa lấy được video</Tag>
          )
        }
      >
        <div className="st-run st-input">
          {input("youtubeChannel", "Kênh YouTube", {
            multiline: true,
            minRows: 2,
            maxRows: 8,
            placeholder: "@PickleballTour-y2b\nUC4LvrpNXujjbGOS4RDvr41g | pickleball",
            helperText: CHANNEL_HINT,
          })}
          {input("replayTitleFilter", "Lọc video xem lại", {
            placeholder: "Ví dụ: Riverside, Tân Dân Phú",
            helperText: REPLAY_HINT,
          })}
          <SecretField
            label="Khoá YouTube"
            saved={saved.youtubeApiKeySet}
            value={form.youtubeApiKey}
            onChange={(v) => set("youtubeApiKey", v)}
            helperText="Tạo trong Google Cloud, loại YouTube Data API v3."
          />
        </div>
        <div className="st-more">
          <Fold title="Logo và ảnh nền" open={Boolean(form.eventLogoUrl || form.bannerImageUrl)}>
            <div className="st-run st-input">
              {input("eventLogoUrl", "Địa chỉ ảnh logo")}
              {input("bannerImageUrl", "Địa chỉ ảnh nền")}
            </div>
          </Fold>
        </div>
      </Section>

      <Section
        title="Luồng thêm tay"
        desc="Cho sân không phát trên YouTube: dán đường dẫn .m3u8, mp4 hoặc video Facebook."
        actions={
          <Button
            size="small"
            variant="outlined"
            color="inherit"
            startIcon={<Icon>add</Icon>}
            onClick={() => streams.add(NEW_STREAM)}
          >
            Thêm luồng
          </Button>
        }
      >
        {form.manualStreams.length ? (
          <div className="st-boxes">
            {form.manualStreams.map((m, i) => (
              <StreamCard
                // eslint-disable-next-line react/no-array-index-key
                key={i}
                m={m}
                index={i}
                courts={courts}
                onPatch={(patch) => streams.patch(i, patch)}
                onRemove={() => streams.remove(i)}
              />
            ))}
          </div>
        ) : (
          <Empty
            icon="videocam_off"
            title="Chưa có luồng thêm tay"
            text="Không cần thêm nếu mọi sân đều phát trên YouTube."
          />
        )}
      </Section>

      <Section
        title="Giải khác chạy cùng lúc"
        desc="Mỗi giải có trang xem riêng theo đường dẫn, chạy song song với giải ở trên."
        actions={
          <Button
            size="small"
            variant="outlined"
            color="inherit"
            startIcon={<Icon>add</Icon>}
            onClick={() => events.add(NEW_EVENT)}
          >
            Thêm giải
          </Button>
        }
      >
        {form.events.length ? (
          <div className="st-boxes">
            {form.events.map((x, i) => (
              <EventCard
                // eslint-disable-next-line react/no-array-index-key
                key={i}
                x={x}
                index={i}
                onPatch={(patch) => events.patch(i, patch)}
                onRemove={() => events.remove(i)}
              />
            ))}
          </div>
        ) : (
          <Empty icon="emoji_events" title="Chỉ có một giải" text="Bấm Thêm giải khi có giải khác phát cùng ngày." />
        )}
      </Section>

      <EventLiveStats />
    </>
  );
}
