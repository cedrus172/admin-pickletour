/* eslint-disable react/prop-types, react/jsx-props-no-spreading */
// src/layouts/shop/ShopSettingsPage.jsx — Gian hàng GOATWIN: bật tắt, nguồn hàng, người quản lý,
// thông tin hiển thị, tài khoản nhận tiền. Sản phẩm và đơn hàng xử lý trong app PickleTour.
import { useEffect, useState } from "react";
import { toast } from "react-toastify";
import Icon from "@mui/material/Icon";
import { Alert, Autocomplete, Avatar, Button, IconButton, TextField } from "dreamspos/ui";
import { PageTop, Section, Tag } from "dreamspos/kit";
import DashboardLayout from "examples/LayoutContainers/DashboardLayout";
import DashboardNavbar from "examples/Navbars/DashboardNavbar";
import Footer from "examples/Footer";
import {
  useGetShopConfigQuery,
  useSaveShopConfigMutation,
  useTestShopeeMutation,
} from "slices/shopAdminApiSlice";
import { useGetUsersQuery } from "slices/adminApiSlice";
import { LoadError, LoadRows, Options, SaveBar, errorText } from "../noidung/parts";

const VISIBILITY = [
  {
    value: "all",
    label: "Mở cho mọi người",
    hint: "Ai cũng thấy thẻ GOATWIN ở trang chủ, vào cửa hàng và đặt hàng được.",
  },
  {
    value: "admin",
    label: "Chỉ quản trị viên và người quản lý gian hàng",
    hint: "Dùng khi đang chuẩn bị sản phẩm. Người dùng thường không thấy.",
  },
  {
    value: "off",
    label: "Tắt",
    hint: "Ẩn với tất cả, kể cả quản trị viên. Người quản lý vẫn xử lý được đơn cũ trong app.",
  },
];
const SOURCES = [
  {
    value: "internal",
    label: "Sản phẩm trong PickleTour",
    hint: "Khách thêm vào giỏ và đặt hàng ngay trong app. Người quản lý xử lý đơn.",
  },
  {
    value: "shopee",
    label: "Lấy từ shop Shopee",
    hint: "Bấm vào sản phẩm sẽ mở Shopee để đặt. Giỏ hàng và đơn hàng trong app được ẩn đi.",
  },
];
const personName = (u) => u.name || u.nickname || u.phone || "Chưa có tên";
const personSub = (u) => [u.name && u.nickname !== u.name ? u.nickname : "", u.phone].filter(Boolean).join(", ");

function Person({ user, children }) {
  return (
    <div className="bc-user">
      <Avatar src={user.avatar || undefined} alt="">
        {personName(user).charAt(0).toUpperCase()}
      </Avatar>
      <div>
        <div className="ct-strong">{personName(user)}</div>
        <div className="kit-sub">{personSub(user)}</div>
      </div>
      {children}
    </div>
  );
}

function Managers({ value, onChange }) {
  const [text, setText] = useState("");
  const [keyword, setKeyword] = useState("");
  useEffect(() => {
    const t = setTimeout(() => setKeyword(text.trim()), 350);
    return () => clearTimeout(t);
  }, [text]);
  const { data, isFetching } = useGetUsersQuery(
    { page: 1, keyword, pageSize: 10 },
    { skip: keyword.length < 2 }
  );
  const found = keyword.length < 2 ? [] : data?.users || data?.items || [];
  const options = found.filter((u) => !value.some((m) => String(m._id) === String(u._id)));

  return (
    <>
      <Autocomplete
        fullWidth
        options={options}
        value={null}
        inputValue={text}
        loading={isFetching}
        loadingText="Đang tìm…"
        noOptionsText={
          keyword.length < 2 ? "Gõ ít nhất hai ký tự" : "Không tìm thấy tài khoản nào khác"
        }
        filterOptions={(list) => list}
        getOptionLabel={personName}
        onInputChange={(_, v, why) => setText(why === "input" ? v : "")}
        onChange={(_, u) => {
          if (!u) return;
          const { _id, name, nickname, phone, avatar } = u;
          onChange([...value, { _id, name, nickname, phone, avatar }]);
        }}
        renderOption={(props, u) => (
          <li {...props} key={u._id}>
            <Person user={u} />
          </li>
        )}
        renderInput={(params) => (
          <TextField
            {...params}
            label="Thêm người quản lý"
            placeholder="Tên, biệt danh hoặc số điện thoại"
          />
        )}
      />
      {value.length ? (
        <ul className="kit-list sh-people">
          {value.map((m) => (
            <li key={m._id} className="kit-item em-person">
              <Person user={m}>
                <IconButton
                  aria-label={`Bỏ quyền của ${personName(m)}`}
                  title="Bỏ quyền"
                  onClick={() => onChange(value.filter((x) => x._id !== m._id))}
                >
                  <Icon>person_remove</Icon>
                </IconButton>
              </Person>
            </li>
          ))}
        </ul>
      ) : (
        <p className="kit-sub sh-none">
          Chưa có ai. Quản trị viên hệ thống luôn quản lý được gian hàng.
        </p>
      )}
    </>
  );
}

function ShopeeCheck({ dirty }) {
  const [test, { isLoading }] = useTestShopeeMutation();
  const [result, setResult] = useState(null);
  const run = async () => {
    try {
      setResult(await test().unwrap());
    } catch (e) {
      setResult({ ok: false, error: errorText(e, "Không kết nối được máy chủ") });
    }
  };
  const sample = result?.sample?.length ? `, gồm ${result.sample.join(", ")}` : "";
  return (
    <>
      <div className="kit-row">
        <Button variant="outlined" color="inherit" onClick={run} disabled={isLoading || dirty}>
          {isLoading ? "Đang lấy…" : "Thử lấy sản phẩm từ Shopee"}
        </Button>
        {dirty ? <span className="kit-sub">Lưu thay đổi trước rồi mới thử được.</span> : null}
      </div>
      {result ? (
        <Alert severity={result.ok ? "success" : "warning"}>
          {result.ok
            ? `Lấy được ${result.count} sản phẩm${sample}.`
            : result.error || "Chưa lấy được sản phẩm nào."}
        </Alert>
      ) : null}
    </>
  );
}

const snapshot = (cfg, managers) => JSON.stringify([cfg, managers.map((m) => String(m._id))]);

export default function ShopSettingsPage() {
  const { data, error, refetch } = useGetShopConfigQuery();
  const [save, { isLoading: saving }] = useSaveShopConfigMutation();
  const [saved, setSaved] = useState(null); // { cfg, managers } đang nằm trên máy chủ
  const [cfg, setCfg] = useState(null);
  const [managers, setManagers] = useState([]);

  const load = (config, people) => {
    setSaved({ cfg: config, managers: people });
    setCfg(config);
    setManagers(people);
  };
  useEffect(() => {
    if (data?.config) load(data.config, data.managers || []);
  }, [data]);

  const set = (k) => (v) => setCfg((c) => ({ ...c, [k]: v }));
  const setIn = (group, k) => (v) =>
    setCfg((c) => ({ ...c, [group]: { ...(c[group] || {}), [k]: v } }));

  const doSave = async () => {
    try {
      const r = await save({ ...cfg, managers: managers.map((m) => m._id) }).unwrap();
      load(r.config || cfg, r.managers || []);
      toast.success("Đã lưu cài đặt gian hàng");
    } catch (e) {
      toast.error(errorText(e, "Chưa lưu được"));
    }
  };

  if (!cfg) {
    return (
      <DashboardLayout>
        <DashboardNavbar />
        <Section flush className="ct-flat">
          {error ? (
            <LoadError what="cài đặt gian hàng" error={error} onRetry={refetch} />
          ) : (
            <LoadRows rows={6} />
          )}
        </Section>
        <Footer />
      </DashboardLayout>
    );
  }

  const field = (label, className, value, onChange, extra) => (
    <TextField
      className={className}
      label={label}
      value={value ?? ""}
      onChange={(e) => onChange(e.target.value)}
      fullWidth
      {...extra}
    />
  );
  const dirty = snapshot(cfg, managers) !== snapshot(saved.cfg, saved.managers);
  const shopee = cfg.shopee || {};
  const bank = cfg.bank || {};
  const hasQr = Boolean(bank.bin && bank.accountNo);

  return (
    <DashboardLayout>
      <DashboardNavbar />
      <PageTop desc="Cửa hàng GOATWIN trong app và web. Thêm sản phẩm, xử lý đơn, quét mã đơn làm trong app PickleTour: Khác, Quản lý gian hàng." />
      <div className="kit-stack">
        <div className="ct-two">
          <Section title="Ai thấy gian hàng">
            <Options
              label="Ai thấy gian hàng"
              value={cfg.visibility || "admin"}
              onChange={set("visibility")}
              options={VISIBILITY}
            />
          </Section>
          <Section
            title="Người quản lý gian hàng"
            desc="Được thêm và sửa sản phẩm, xử lý đơn, xác nhận thanh toán, quét mã đơn trong app. Nhận thông báo khi có đơn mới."
          >
            <Managers value={managers} onChange={setManagers} />
          </Section>
        </div>

        <Section title="Nguồn sản phẩm">
          <div className="kit-stack">
            <Options
              label="Nguồn sản phẩm"
              value={cfg.source || "internal"}
              onChange={set("source")}
              options={SOURCES}
            />
            {cfg.source === "shopee" ? (
              <>
                <Alert severity="info">
                  Cần khoá của chương trình Shopee Affiliate, lấy ở affiliate.shopee.vn, mục Open
                  API. Khi chưa có khoá, app hiện sản phẩm trong PickleTour và bấm vào sẽ mở trang
                  shop Shopee.
                </Alert>
                <div className="ct-form">
                  {field("Đường dẫn shop Shopee", "ct-8", shopee.shopUrl, setIn("shopee", "shopUrl"))}
                  {field("Mã shop", "ct-4", shopee.shopId, setIn("shopee", "shopId"))}
                  {field(
                    "Mã ứng dụng (AppID)",
                    "ct-4",
                    shopee.appId,
                    setIn("shopee", "appId")
                  )}
                  {field(
                    "Khoá bí mật (Secret)",
                    "ct-4",
                    shopee.secret,
                    setIn("shopee", "secret"),
                    {
                      type: "password",
                      autoComplete: "new-password",
                      helperText: shopee.hasSecret
                        ? "Đã lưu khoá. Để trống nếu giữ nguyên."
                        : "Chưa có khoá",
                    }
                  )}
                  {field(
                    "Lấy lại sau mỗi (phút)",
                    "ct-4",
                    shopee.cacheMinutes ?? 30,
                    setIn("shopee", "cacheMinutes"),
                    { inputProps: { inputMode: "numeric" } }
                  )}
                </div>
                <ShopeeCheck dirty={dirty} />
              </>
            ) : null}
          </div>
        </Section>

        <Section title="Thông tin hiển thị">
          <div className="ct-form">
            {field("Tiêu đề thẻ ở trang chủ", "ct-6", cfg.title, set("title"))}
            {field("Nhãn khuyến mãi", "ct-6", cfg.promoLabel, set("promoLabel"), {
              placeholder: "Ví dụ: Giảm đến 20%",
            })}
            {field("Mô tả ngắn", undefined, cfg.subtitle, set("subtitle"))}
            {field("Dòng giới thiệu đối tác", "ct-6", cfg.partnerText, set("partnerText"))}
            {field("Ghi chú giao hàng", "ct-6", cfg.shippingNote, set("shippingNote"))}
            {field("Số điện thoại hỗ trợ", "ct-6", cfg.hotline, set("hotline"))}
            {field("Zalo", "ct-6", cfg.zalo, set("zalo"), {
              helperText: "Số điện thoại hoặc đường dẫn",
            })}
          </div>
        </Section>

        <Section
          title="Tài khoản nhận chuyển khoản"
          desc="Điền đủ thì khách được chọn chuyển khoản bằng mã QR, có sẵn số tiền và mã đơn. Người quản lý đối chiếu rồi bấm Đã thanh toán."
          actions={
            hasQr ? (
              <Tag tone="good">Có chuyển khoản QR</Tag>
            ) : (
              <Tag>Chỉ trả tiền khi nhận hàng</Tag>
            )
          }
        >
          <div className="ct-form">
            {field("Mã ngân hàng (BIN)", "ct-4", bank.bin, setIn("bank", "bin"), {
              helperText: "Sáu chữ số, ví dụ 970436 là Vietcombank",
            })}
            {field("Số tài khoản", "ct-4", bank.accountNo, setIn("bank", "accountNo"))}
            {field("Tên chủ tài khoản", "ct-4", bank.accountName, setIn("bank", "accountName"))}
          </div>
        </Section>
        <SaveBar
          dirty={dirty}
          saving={saving}
          onSave={doSave}
          onReset={() => load(saved.cfg, saved.managers)}
        />
      </div>
      <Footer />
    </DashboardLayout>
  );
}
