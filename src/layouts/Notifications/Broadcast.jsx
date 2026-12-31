/* eslint-disable react/prop-types, react/jsx-props-no-spreading */
/* global process */
// src/layouts/Notifications/Broadcast.jsx — Gửi thông báo đẩy tới mọi người hoặc một người
import { useEffect, useRef, useState } from "react";
import { Autocomplete, Avatar, Button, MenuItem, TextField } from "dreamspos/ui";
import { toast } from "react-toastify";
import { Fold, PageTop, Section, confirmDialog, fmtNumber, fmtRating } from "dreamspos/kit";
import { useGlobalBroadcastMutation, useUserBroadcastMutation } from "slices/adminNotifyApi";
import { useLazySearchUsersQuery } from "slices/adminUsersApiSlice";
import DashboardLayout from "examples/LayoutContainers/DashboardLayout";
import DashboardNavbar from "examples/Navbars/DashboardNavbar";
import Footer from "examples/Footer";
import { Options, errorText } from "../noidung/parts";

const EMPTY = {
  title: "",
  body: "",
  url: "",
  platform: "", // '', 'ios', 'android'
  minVersion: "",
  maxVersion: "",
  badge: "",
  ttl: "",
};
const userName = (u) => u?.nickname || u?.name || u?.phone || "";

function UserPicker({ value, onChange, error }) {
  const [search, setSearch] = useState("");
  const [trigger, { data = [], isFetching }] = useLazySearchUsersQuery();
  const timer = useRef(null);
  useEffect(() => () => clearTimeout(timer.current), []);
  const handleInput = (_, text, why) => {
    setSearch(text);
    if (why !== "input") return;
    clearTimeout(timer.current);
    const q = text.trim();
    if (q) timer.current = setTimeout(() => trigger({ q, limit: 10 }), 400);
  };
  let empty = "Gõ tên, biệt danh, số điện thoại hoặc tỉnh";
  if (isFetching) empty = "Đang tìm…";
  else if (search.trim()) empty = "Không tìm thấy ai";
  return (
    <Autocomplete
      fullWidth
      options={data}
      value={value}
      inputValue={search}
      loading={isFetching}
      loadingText="Đang tìm…"
      filterOptions={(list) => list}
      onInputChange={handleInput}
      onChange={(_, next) => onChange(next)}
      getOptionLabel={userName}
      isOptionEqualToValue={(a, b) => a._id === b._id}
      noOptionsText={empty}
      renderOption={(props, u) => (
        <li {...props} key={u._id}>
          <div className="bc-user">
            <Avatar src={u.avatar} alt="">
              {userName(u).charAt(0).toUpperCase()}
            </Avatar>
            <div>
              <div>{userName(u)}</div>
              <div className="kit-sub">
                {[u.nickname ? u.name : "", u.phone, u.province].filter(Boolean).join(", ")}
              </div>
            </div>
            {u.score ? (
              <div className="kit-sub">
                Đơn {fmtRating(u.score.single ?? 0)}, đôi {fmtRating(u.score.double ?? 0)}
              </div>
            ) : null}
          </div>
        </li>
      )}
      renderInput={(params) => (
        <TextField
          {...params}
          label="Người nhận"
          required
          placeholder="Tên, biệt danh, số điện thoại hoặc tỉnh"
          error={Boolean(error)}
          helperText={error}
        />
      )}
    />
  );
}

function PhonePreview({ form }) {
  return (
    <div className="bc-phone">
      <div className="bc-note">
        <img src={`${process.env.PUBLIC_URL || ""}/favicon.png`} alt="" />
        <div>
          <div className="bc-app">
            <span>PickleTour</span>
            <span>bây giờ</span>
          </div>
          <strong>{form.title || "Tiêu đề thông báo"}</strong>
          <p>{form.body || "Nội dung thông báo hiện ở đây."}</p>
        </div>
      </div>
      <p className="bc-hint">
        {form.url ? `Bấm vào thì mở ${form.url}` : "Bấm vào thì mở ứng dụng"}
      </p>
    </div>
  );
}

export default function BroadcastPage() {
  const [target, setTarget] = useState("all");
  const [form, setForm] = useState(EMPTY);
  const [user, setUser] = useState(null);
  const [errors, setErrors] = useState({});
  const [sendAll, { isLoading: sendingAll }] = useGlobalBroadcastMutation();
  const [sendUser, { isLoading: sendingUser }] = useUserBroadcastMutation();
  const sending = sendingAll || sendingUser;
  const toAll = target === "all";

  const set = (key, value) => {
    setForm((f) => ({ ...f, [key]: value }));
    setErrors((e) => ({ ...e, [key]: undefined }));
  };
  const field = (key, hint) => ({
    value: form[key],
    onChange: (e) => set(key, e.target.value),
    error: Boolean(errors[key]),
    helperText: errors[key] || hint,
    disabled: sending,
    fullWidth: true,
  });

  const validate = () => {
    const next = {};
    if (!toAll && !user) next.user = "Hãy chọn người nhận";
    if (!form.title.trim()) next.title = "Hãy nhập tiêu đề";
    if (!form.body.trim()) next.body = "Hãy nhập nội dung";
    if (form.badge && Number.isNaN(Number(form.badge))) next.badge = "Phải là số";
    if (form.ttl && !(Number(form.ttl) >= 0)) next.ttl = "Phải là số từ 0 trở lên";
    setErrors(next);
    return !Object.values(next).some(Boolean);
  };

  const common = () => ({
    title: form.title.trim(),
    body: form.body.trim(),
    url: form.url.trim() || undefined,
    badge: form.badge ? Number(form.badge) : undefined,
    ttl: form.ttl ? Number(form.ttl) : undefined,
  });

  const submitAll = async () => {
    const device = { ios: "iPhone, iPad", android: "Android" }[form.platform] || "mọi điện thoại";
    const versions = [
      form.minVersion.trim() && `từ ${form.minVersion.trim()}`,
      form.maxVersion.trim() && `đến ${form.maxVersion.trim()}`,
    ].filter(Boolean);
    const ok = await confirmDialog({
      title: "Gửi thông báo tới toàn bộ người dùng?",
      text: "Gửi rồi thì không thu hồi được.",
      items: [
        `Tiêu đề: ${form.title.trim()}`,
        `Nội dung: ${form.body.trim()}`,
        `Mở trang: ${form.url.trim() || "ứng dụng PickleTour"}`,
        `Máy nhận: ${device}${versions.length ? `, phiên bản ${versions.join(" ")}` : ""}`,
      ],
      confirm: "Gửi cho tất cả",
      danger: true,
    });
    if (!ok) return;
    try {
      await sendAll({
        ...common(),
        platform: form.platform || undefined,
        minVersion: form.minVersion.trim() || undefined,
        maxVersion: form.maxVersion.trim() || undefined,
      }).unwrap();
      toast.success("Đã xếp hàng gửi. Theo dõi kết quả ở trang Theo dõi gửi thông báo.");
      setForm((f) => ({ ...f, title: "", body: "", url: "" })); // giữ bộ lọc máy nhận
    } catch (e) {
      toast.error(errorText(e, "Chưa gửi được thông báo"));
    }
  };

  const submitUser = async () => {
    const ok = await confirmDialog({
      title: `Gửi thông báo cho ${userName(user) || "người này"}?`,
      text: "Chỉ người này nhận được. Gửi rồi thì không thu hồi được.",
      items: [
        `Tiêu đề: ${form.title.trim()}`,
        `Nội dung: ${form.body.trim()}`,
        `Mở trang: ${form.url.trim() || "ứng dụng PickleTour"}`,
      ],
      confirm: "Gửi thông báo",
    });
    if (!ok) return;
    try {
      const res = await sendUser({ userId: user._id, ...common() }).unwrap();
      const sum = res?.summary || {};
      if (sum.tokens === 0) {
        toast.warning(`${userName(user)} chưa có máy nào nhận thông báo`);
      } else {
        const bad = sum.ticketError ? `, ${fmtNumber(sum.ticketError)} máy bị lỗi` : "";
        const count =
          sum.ticketOk == null ? "" : ` (${fmtNumber(sum.ticketOk)} máy nhận được${bad})`;
        toast.success(`Đã gửi cho ${userName(user)}${count}`);
      }
      setForm((f) => ({ ...f, title: "", body: "", url: "", badge: "", ttl: "" }));
    } catch (e) {
      toast.error(errorText(e, "Chưa gửi được thông báo"));
    }
  };

  const onSubmit = () => {
    if (!validate()) return;
    if (toAll) submitAll();
    else submitUser();
  };

  let sendLabel = toAll ? "Gửi cho tất cả" : "Gửi thông báo";
  if (sending) sendLabel = "Đang gửi…";

  return (
    <DashboardLayout>
      <DashboardNavbar />
      <PageTop desc="Soạn thông báo hiện trên điện thoại của người dùng PickleTour. Bạn được xem lại một lần trước khi gửi." />
      <div className="kit-split">
        <Section title="Soạn thông báo">
          <div className="ct-form">
            <Options
              label="Gửi cho ai"
              value={target}
              disabled={sending}
              onChange={(v) => {
                setTarget(v);
                setErrors({});
              }}
              options={[
                {
                  value: "all",
                  label: "Toàn bộ người dùng",
                  hint: "Có thể lọc theo loại điện thoại và phiên bản ứng dụng",
                },
                { value: "user", label: "Một người", hint: "Tìm theo tên hoặc số điện thoại" },
              ]}
            />
            {toAll ? null : (
              <UserPicker
                value={user}
                error={errors.user}
                onChange={(u) => {
                  setUser(u);
                  setErrors((e) => ({ ...e, user: undefined }));
                }}
              />
            )}
            <TextField
              label="Tiêu đề"
              required
              inputProps={{ maxLength: 64 }}
              {...field("title", `${form.title.length}/64 ký tự`)}
            />
            <TextField
              label="Nội dung"
              required
              multiline
              minRows={3}
              inputProps={{ maxLength: 200 }}
              {...field("body", `${form.body.length}/200 ký tự`)}
            />
            <TextField
              label="Trang mở ra khi bấm"
              placeholder="/tournament/abc123"
              {...field("url", "Để trống thì chỉ mở ứng dụng.")}
            />
            {toAll ? (
              <>
                <TextField className="ct-4" select label="Loại điện thoại" {...field("platform")}>
                  <MenuItem value="">Tất cả</MenuItem>
                  <MenuItem value="ios">iPhone, iPad</MenuItem>
                  <MenuItem value="android">Android</MenuItem>
                </TextField>
                <TextField
                  className="ct-4"
                  label="Từ phiên bản"
                  placeholder="1.0.0"
                  {...field("minVersion")}
                />
                <TextField
                  className="ct-4"
                  label="Đến phiên bản"
                  placeholder="9.9.9"
                  {...field("maxVersion")}
                />
              </>
            ) : null}
            <Fold title="Tuỳ chọn thêm" open={Boolean(errors.badge || errors.ttl)}>
              <div className="ct-form">
                <TextField
                  className="ct-6"
                  label="Số trên biểu tượng ứng dụng"
                  placeholder="1"
                  inputProps={{ inputMode: "numeric" }}
                  {...field("badge", "Chấm đỏ có số ở góc biểu tượng.")}
                />
                <TextField
                  className="ct-6"
                  label="Hết hạn sau (giây)"
                  placeholder="3600"
                  inputProps={{ inputMode: "numeric" }}
                  {...field("ttl", "Máy đang tắt quá thời gian này thì không nhận nữa.")}
                />
              </div>
            </Fold>
            <div className="ct-do">
              <Button
                variant="outlined"
                color="inherit"
                disabled={sending}
                onClick={() => {
                  setForm(EMPTY);
                  setErrors({});
                }}
              >
                Xoá nội dung
              </Button>
              <Button variant="contained" onClick={onSubmit} disabled={sending}>
                {sendLabel}
              </Button>
            </div>
          </div>
        </Section>
        <Section title="Xem trước">
          <PhonePreview form={form} />
        </Section>
      </div>
      <Footer />
    </DashboardLayout>
  );
}
