/* eslint-disable react/prop-types */
// src/layouts/CmsHeroEditor.jsx — Ảnh và chữ đầu trang chủ + logo trên bảng điểm phát trực tiếp
import { useEffect, useRef, useState } from "react";
import { Button, TextField } from "dreamspos/ui";
import { toast } from "react-toastify";
import { PageTop, Section } from "dreamspos/kit";
import DashboardLayout from "examples/LayoutContainers/DashboardLayout";
import DashboardNavbar from "examples/Navbars/DashboardNavbar";
import Footer from "examples/Footer";
import { useUploadAvatarMutation } from "slices/tournamentsApiSlice";
import { useGetHeroContentQuery, useUpdateHeroContentMutation } from "slices/cmsApiSlice";
import { useUploadV2Mutation } from "slices/uploadApiSlice";
import { LoadError, LoadRows, SaveBar, Thumb, errorText } from "./noidung/parts";

const MAX_IMG_SIZE = 10 * 1024 * 1024; // 10MB
const EMPTY = {
  title: "",
  lead: "",
  imageUrl: "",
  imageAlt: "",
  overlayLogoUrl: "",
  overlayLogoAlt: "",
};
const pickFields = (data) =>
  Object.fromEntries(Object.keys(EMPTY).map((k) => [k, data?.[k] ?? ""]));

/* Ô ảnh: xem trước, chọn tệp, gỡ, hoặc dán đường dẫn */
function ImageField({ value, onChange, upload, noun, note, fit, w, h, disabled, onBusy }) {
  const inputRef = useRef(null);
  const [busy, setBusy] = useState(false);
  const handleFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast.error("Hãy chọn một tệp ảnh (PNG, JPG hoặc WebP)");
      return;
    }
    if (file.size > MAX_IMG_SIZE) {
      toast.error("Ảnh nặng quá 10 MB. Hãy chọn ảnh nhẹ hơn.");
      return;
    }
    setBusy(true);
    onBusy(true);
    try {
      const res = await upload(file);
      const url =
        res?.url || res?.path || res?.secure_url || res?.data?.url || res?.data?.path || "";
      if (!url) throw new Error("no url");
      onChange(url);
      toast.success(`Đã tải ${noun} lên. Bấm Lưu thay đổi để dùng.`);
    } catch (err) {
      toast.error(errorText(err, `Chưa tải được ${noun} lên`));
    } finally {
      setBusy(false);
      onBusy(false);
    }
  };
  return (
    <div className="he-image">
      <Thumb src={value} w={w} h={h} fit={fit} alt="" />
      <div>
        <div className="kit-row">
          <Button
            variant="outlined"
            color="inherit"
            disabled={disabled || busy}
            onClick={() => inputRef.current?.click()}
          >
            {busy ? "Đang tải lên…" : value ? "Đổi ảnh" : "Chọn ảnh"}
          </Button>
          {value ? (
            <Button variant="text" color="error" disabled={disabled} onClick={() => onChange("")}>
              Gỡ ảnh
            </Button>
          ) : null}
        </div>
        <div className="kit-sub">{note}</div>
      </div>
      <input ref={inputRef} type="file" accept="image/*" onChange={handleFile} hidden />
    </div>
  );
}

export default function CmsHeroEditor() {
  const { data, isFetching, error, refetch } = useGetHeroContentQuery();
  const [updateHero, { isLoading: saving }] = useUpdateHeroContentMutation();
  const [uploadAvatar] = useUploadAvatarMutation();
  const [uploadV2] = useUploadV2Mutation();
  const [form, setForm] = useState(EMPTY);
  const [dirty, setDirty] = useState(false);
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    if (data && !dirty) setForm(pickFields(data));
  }, [data, dirty]);

  const set = (key, value) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setDirty(true);
  };
  const text = (key) => ({ value: form[key], onChange: (e) => set(key, e.target.value) });

  const onSave = async () => {
    try {
      await updateHero({
        title: form.title.trim(),
        lead: form.lead,
        imageUrl: form.imageUrl,
        imageAlt: form.imageAlt,
        overlayLogoUrl: form.overlayLogoUrl,
        overlayLogoAlt: form.overlayLogoAlt,
      }).unwrap();
      await refetch();
      setDirty(false);
      toast.success("Đã lưu đầu trang chủ");
    } catch (err) {
      toast.error(errorText(err, "Chưa lưu được"));
    }
  };

  const disabled = saving || uploading;
  let blocked = "";
  if (!form.title.trim()) blocked = "Cần có tiêu đề mới lưu được.";
  else if (uploading) blocked = "Đang tải ảnh lên…";

  let body;
  if (error && !data) {
    body = (
      <Section flush className="ct-flat">
        <LoadError what="nội dung đầu trang" error={error} onRetry={refetch} />
      </Section>
    );
  } else if (!data) {
    body = (
      <Section flush className="ct-flat">
        <LoadRows rows={6} />
      </Section>
    );
  } else {
    body = (
      <div className="kit-split">
        <div className="kit-stack">
          <Section title="Đầu trang chủ" desc="Phần đầu tiên người xem thấy khi mở pickletour.vn.">
            <div className="ct-form">
              <TextField label="Tiêu đề" required disabled={disabled} fullWidth {...text("title")} />
              <TextField
                label="Câu giới thiệu"
                multiline
                minRows={3}
                disabled={disabled}
                fullWidth
                {...text("lead")}
              />
              <ImageField
                value={form.imageUrl}
                onChange={(v) => set("imageUrl", v)}
                upload={(file) => uploadAvatar(file).unwrap()}
                onBusy={setUploading}
                disabled={disabled}
                noun="ảnh nền"
                note="Ảnh nền ngang, PNG, JPG hoặc WebP, tối đa 10 MB."
                w={192}
                h={108}
              />
              <TextField
                className="ct-6"
                label="Hoặc dán đường dẫn ảnh"
                disabled={disabled}
                fullWidth
                {...text("imageUrl")}
              />
              <TextField
                className="ct-6"
                label="Mô tả ảnh"
                helperText="Dành cho người khiếm thị và công cụ tìm kiếm."
                disabled={disabled}
                fullWidth
                {...text("imageAlt")}
              />
            </div>
          </Section>
          <Section
            title="Logo trên bảng điểm phát trực tiếp"
            desc="Logo này hiện trong khung bảng điểm khi phát trực tiếp trận đấu, không hiện ở trang chủ."
          >
            <div className="ct-form">
              <ImageField
                value={form.overlayLogoUrl}
                onChange={(v) => set("overlayLogoUrl", v)}
                upload={(file) =>
                  uploadV2({ file, format: "webp", width: 75, height: 75, quality: 80 }).unwrap()
                }
                onBusy={setUploading}
                disabled={disabled}
                noun="logo"
                note="Nên dùng PNG nền trong suốt, hình vuông, tối đa 10 MB. Ảnh được thu về 75 x 75."
                w={108}
                h={108}
                fit="contain"
              />
              <TextField
                className="ct-6"
                label="Hoặc dán đường dẫn logo"
                disabled={disabled}
                fullWidth
                {...text("overlayLogoUrl")}
              />
              <TextField
                className="ct-6"
                label="Mô tả logo"
                disabled={disabled}
                fullWidth
                {...text("overlayLogoAlt")}
              />
            </div>
          </Section>
        </div>
        <Section title="Xem trước trang chủ">
          <div className="he-preview">
            <h4>{form.title || "Tiêu đề hiện ở đây"}</h4>
            <p>{form.lead || "Câu giới thiệu hiện ở đây"}</p>
            <Thumb src={form.imageUrl} w="100%" h="auto" alt={form.imageAlt} />
          </div>
          <p className="kit-sub" style={{ margin: "12px 0 0" }}>
            Để hình dung nội dung. Trang chủ thật có thể xếp chữ và ảnh khác đi.
          </p>
        </Section>
      </div>
    );
  }

  return (
    <DashboardLayout>
      <DashboardNavbar />
      <PageTop
        desc="Sửa tiêu đề, câu giới thiệu, ảnh nền của trang chủ và logo trên bảng điểm phát trực tiếp."
        actions={
          <Button
            variant="outlined"
            color="inherit"
            disabled={isFetching || disabled || dirty}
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
          blocked={blocked}
          onSave={onSave}
          onReset={() => setDirty(false)}
        />
      </div>
      <Footer />
    </DashboardLayout>
  );
}
