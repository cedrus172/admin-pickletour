// src/layouts/CmsContactEditor.jsx — Thông tin liên hệ, mạng xã hội, liên kết tải ứng dụng
import { useEffect, useState } from "react";
import { Button, TextField } from "dreamspos/ui";
import { toast } from "react-toastify";
import { PageTop, Section } from "dreamspos/kit";
import DashboardLayout from "examples/LayoutContainers/DashboardLayout";
import DashboardNavbar from "examples/Navbars/DashboardNavbar";
import Footer from "examples/Footer";
import { useGetContactContentQuery, useUpdateContactContentMutation } from "slices/cmsApiSlice";
import { LoadError, LoadRows, SaveBar, errorText } from "./noidung/parts";

const EMPTY = {
  address: "",
  phone: "",
  email: "",
  support: {
    generalEmail: "",
    generalPhone: "",
    scoringEmail: "",
    scoringPhone: "",
    salesEmail: "",
  },
  socials: { facebook: "", youtube: "", zalo: "" },
  apps: {
    appStore: "",
    playStore: "",
    apkPickleTour: "",
    apkReferee: "",
    liveAppIos: "",
    liveAppApk: "",
  },
};
const mergeContact = (src = {}) => ({
  ...EMPTY,
  ...src,
  support: { ...EMPTY.support, ...(src.support || {}) },
  socials: { ...EMPTY.socials, ...(src.socials || {}) },
  apps: { ...EMPTY.apps, ...(src.apps || {}) },
});

const APK_HINT = "Dán đường dẫn tải lấy ở trang Tệp tải công khai.";
const APK_SAMPLE = "https://pickletour.vn/dl/file/…";
// [nhóm, trường, nhãn, độ rộng, thuộc tính thêm]
const SECTIONS = [
  {
    title: "Liên hệ chính",
    fields: [
      ["", "address", "Địa chỉ", ""],
      ["", "phone", "Điện thoại", "ct-6"],
      ["", "email", "Email", "ct-6"],
    ],
  },
  {
    title: "Đầu mối hỗ trợ",
    desc: "Khách gặp việc nào thì liên hệ đúng nơi đó.",
    fields: [
      ["support", "generalEmail", "Email hỗ trợ chung", "ct-6"],
      ["support", "generalPhone", "Điện thoại hỗ trợ chung", "ct-6"],
      ["support", "scoringEmail", "Email hỏi về điểm trình", "ct-6"],
      ["support", "scoringPhone", "Điện thoại hỏi về điểm trình", "ct-6"],
      ["support", "salesEmail", "Email hợp tác, bán hàng", "ct-6"],
    ],
  },
  {
    title: "Mạng xã hội",
    fields: [
      ["socials", "facebook", "Trang Facebook", "ct-4", { placeholder: "https://facebook.com/…" }],
      ["socials", "youtube", "Kênh YouTube", "ct-4", { placeholder: "https://youtube.com/…" }],
      ["socials", "zalo", "Zalo", "ct-4", { placeholder: "https://zalo.me/…" }],
    ],
  },
  {
    title: "Liên kết tải ứng dụng",
    desc: "Nút tải ứng dụng trên trang chủ và trang liên hệ dùng các đường dẫn này. Ô để trống thì nút đó không hiện.",
    fields: [
      [
        "apps",
        "appStore",
        "PickleTour cho iPhone",
        "ct-6",
        { placeholder: "https://apps.apple.com/app/…" },
      ],
      [
        "apps",
        "playStore",
        "PickleTour cho Android (Google Play)",
        "ct-6",
        { placeholder: "https://play.google.com/store/apps/…" },
      ],
      [
        "apps",
        "apkPickleTour",
        "PickleTour cho Android (tệp APK)",
        "ct-6",
        { placeholder: APK_SAMPLE, helperText: APK_HINT },
      ],
      [
        "apps",
        "apkReferee",
        "Ứng dụng trọng tài cho Android (tệp APK)",
        "ct-6",
        { placeholder: APK_SAMPLE, helperText: APK_HINT },
      ],
      [
        "apps",
        "liveAppIos",
        "PickleTour Live cho iPhone",
        "ct-6",
        { placeholder: "https://apps.apple.com/app/…" },
      ],
      [
        "apps",
        "liveAppApk",
        "PickleTour Live cho Android (tệp APK)",
        "ct-6",
        { placeholder: APK_SAMPLE, helperText: APK_HINT },
      ],
    ],
  },
];

export default function CmsContactEditor() {
  const { data, isFetching, error, refetch } = useGetContactContentQuery();
  const [updateContact, { isLoading: saving }] = useUpdateContactContentMutation();
  const [form, setForm] = useState(EMPTY);
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    if (data && !dirty) setForm(mergeContact(data));
  }, [data, dirty]);

  const set = (group, key) => (e) => {
    const { value } = e.target;
    setForm((f) =>
      group ? { ...f, [group]: { ...f[group], [key]: value } } : { ...f, [key]: value }
    );
    setDirty(true);
  };

  const onSave = async () => {
    try {
      await updateContact(form).unwrap(); // máy chủ nhận cả khối
      await refetch();
      setDirty(false);
      toast.success("Đã lưu thông tin liên hệ");
    } catch (err) {
      toast.error(errorText(err, "Chưa lưu được"));
    }
  };

  let body;
  if (error && !data) {
    body = (
      <Section flush className="ct-flat">
        <LoadError what="thông tin liên hệ" error={error} onRetry={refetch} />
      </Section>
    );
  } else if (!data) {
    body = (
      <Section flush className="ct-flat">
        <LoadRows rows={8} />
      </Section>
    );
  } else {
    body = SECTIONS.map((s) => (
      <Section key={s.title} title={s.title} desc={s.desc}>
        <div className="ct-form">
          {s.fields.map(([group, key, label, width, extra]) => (
            <TextField
              key={key}
              className={width}
              label={label}
              value={(group ? form[group][key] : form[key]) ?? ""}
              onChange={set(group, key)}
              disabled={saving}
              fullWidth
              placeholder={extra?.placeholder}
              helperText={extra?.helperText}
            />
          ))}
        </div>
      </Section>
    ));
  }

  return (
    <DashboardLayout>
      <DashboardNavbar />
      <PageTop
        desc="Địa chỉ, số điện thoại, mạng xã hội và nút tải ứng dụng hiện ở trang chủ và trang liên hệ."
        actions={
          <Button
            variant="outlined"
            color="inherit"
            disabled={isFetching || saving || dirty}
            onClick={refetch}
          >
            Tải lại
          </Button>
        }
      />
      <div className="kit-stack">
        {body}
        <SaveBar
          dirty={dirty}
          saving={saving}
          onSave={onSave}
          onReset={() => setDirty(false)}
        />
      </div>
      <Footer />
    </DashboardLayout>
  );
}
