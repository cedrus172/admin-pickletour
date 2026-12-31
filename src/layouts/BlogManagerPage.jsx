/* eslint-disable react/prop-types */
// src/layouts/BlogManagerPage.jsx — Bài blog viết tay và dải thông báo đầu trang chủ
import { useEffect, useMemo, useState } from "react";
import Icon from "@mui/material/Icon";
import { Button, CircularProgress, MenuItem, TextField } from "dreamspos/ui";
import ReactQuill from "react-quill";
import "react-quill/dist/quill.snow.css";
import { toast } from "react-toastify";

import {
  Empty,
  PageTop,
  Pick,
  SearchBox,
  Section,
  StatusTag,
  SwitchRow,
  Tag,
  confirmDialog,
  fmtDate,
} from "dreamspos/kit";
import DashboardLayout from "examples/LayoutContainers/DashboardLayout";
import DashboardNavbar from "examples/Navbars/DashboardNavbar";
import Footer from "examples/Footer";
import {
  useCreateBlogPostMutation,
  useDeleteBlogPostMutation,
  useGetBlogPostQuery,
  useGetBlogPostsQuery,
  useUpdateBlogPostMutation,
} from "slices/newsAdminApiSlice";
import { LoadError, LoadRows, errorText } from "./noidung/parts";
import "./noidung/blog.css";

const EMPTY_FORM = {
  title: "",
  slug: "",
  summary: "",
  contentHtml: "",
  tagsText: "",
  status: "draft",
  authorName: "PickleTour",
  heroImageUrl: "",
  publishedAt: "",
  homepageBanner: {
    enabled: false,
    text: "",
    startsAt: "",
    endsAt: "",
    priority: 0,
  },
};

function toDateTimeInput(value) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 16);
}

function fromDateTimeInput(value) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString();
}

function toTagsText(tags) {
  return Array.isArray(tags) ? tags.filter(Boolean).join(", ") : "";
}

function parseTags(value) {
  return String(value || "")
    .split(/[,\n]/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function articleToForm(article) {
  if (!article) return EMPTY_FORM;
  const banner = article.homepageBanner || {};

  return {
    title: article.title || "",
    slug: article.slug || "",
    summary: article.summary || "",
    contentHtml: article.contentHtml || "",
    tagsText: toTagsText(article.tags),
    status: article.status || "draft",
    authorName: article.authorName || "PickleTour",
    heroImageUrl: article.heroImageUrl || "",
    publishedAt: toDateTimeInput(article.publishedAt),
    homepageBanner: {
      enabled: !!banner.enabled,
      text: banner.text || "",
      startsAt: toDateTimeInput(banner.startsAt),
      endsAt: toDateTimeInput(banner.endsAt),
      priority: Number(banner.priority || 0),
    },
  };
}

function buildPayload(form) {
  return {
    title: form.title,
    slug: form.slug,
    summary: form.summary,
    contentHtml: form.contentHtml,
    tags: parseTags(form.tagsText),
    status: form.status,
    authorName: form.authorName || "PickleTour",
    heroImageUrl: form.heroImageUrl,
    publishedAt: fromDateTimeInput(form.publishedAt),
    homepageBanner: {
      enabled: !!form.homepageBanner.enabled,
      text: form.homepageBanner.text,
      startsAt: fromDateTimeInput(form.homepageBanner.startsAt),
      endsAt: fromDateTimeInput(form.homepageBanner.endsAt),
      priority: Number(form.homepageBanner.priority || 0),
    },
  };
}

const POST_STATUS = {
  draft: { label: "Bản nháp", tone: "default" },
  published: { label: "Đã đăng", tone: "good" },
  hidden: { label: "Đang ẩn", tone: "warn" },
};
const STATUS_OPTIONS = Object.entries(POST_STATUS).map(([value, s]) => ({ value, label: s.label }));

export default function BlogManagerPage() {
  const [keyword, setKeyword] = useState("");
  const [status, setStatus] = useState("");
  const [selectedId, setSelectedId] = useState("");
  const [isCreating, setIsCreating] = useState(true);
  const [form, setForm] = useState(EMPTY_FORM);
  const [dirty, setDirty] = useState(false);

  const { data, isFetching, error, refetch } = useGetBlogPostsQuery({
    keyword,
    status,
    page: 1,
    limit: 80,
  });
  const {
    data: selectedArticle,
    isFetching: isLoadingDetail,
    error: detailError,
    refetch: refetchDetail,
  } = useGetBlogPostQuery(selectedId, { skip: !selectedId });

  const [createArticle, { isLoading: isCreatingArticle }] = useCreateBlogPostMutation();
  const [updateArticle, { isLoading: isUpdatingArticle }] = useUpdateBlogPostMutation();
  const [deleteArticle, { isLoading: isDeletingArticle }] = useDeleteBlogPostMutation();
  const saving = isCreatingArticle || isUpdatingArticle;

  const items = useMemo(() => {
    if (Array.isArray(data)) return data;
    if (Array.isArray(data?.items)) return data.items;
    return [];
  }, [data]);

  useEffect(() => {
    if (!selectedArticle || isCreating) return;
    setForm(articleToForm(selectedArticle));
    setDirty(false);
  }, [isCreating, selectedArticle]);

  const updateField = (key, value) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setDirty(true);
  };
  const updateBannerField = (key, value) => {
    setForm((prev) => ({ ...prev, homepageBanner: { ...prev.homepageBanner, [key]: value } }));
    setDirty(true);
  };

  const canLeave = async () =>
    !dirty ||
    confirmDialog({
      title: "Bỏ phần chưa lưu?",
      text: `Những gì bạn vừa sửa ở "${form.title || "bài mới"}" sẽ mất.`,
      confirm: "Bỏ thay đổi",
      cancel: "Ở lại",
      danger: true,
    });

  const startNew = () => {
    setIsCreating(true);
    setSelectedId("");
    setForm(EMPTY_FORM);
    setDirty(false);
  };
  const handleNew = async () => {
    if (await canLeave()) startNew();
  };
  const handleSelect = async (article) => {
    if (article._id === selectedId || !(await canLeave())) return;
    setDirty(false);
    setIsCreating(false);
    setSelectedId(article._id);
  };

  const handleSave = async () => {
    try {
      const payload = buildPayload(form);
      const saved = isCreating
        ? await createArticle(payload).unwrap()
        : await updateArticle({ id: selectedId, ...payload }).unwrap();
      toast.success(isCreating ? "Đã tạo bài blog" : "Đã lưu bài blog");
      setIsCreating(false);
      setSelectedId(saved?._id || selectedId);
      setForm(articleToForm(saved));
      setDirty(false);
      refetch();
    } catch (err) {
      toast.error(errorText(err, "Chưa lưu được bài blog"));
    }
  };

  const handleDelete = async () => {
    if (!selectedId) return;
    const ok = await confirmDialog({
      title: "Xoá bài blog này?",
      text: `"${form.title}" sẽ bị xoá và không khôi phục được. Muốn tạm cất đi thì đổi trạng thái sang Đang ẩn.`,
      items: form.homepageBanner.enabled ? ["Dải thông báo trên trang chủ của bài cũng mất"] : undefined,
      confirm: "Xoá bài",
      danger: true,
    });
    if (!ok) return;
    try {
      await deleteArticle(selectedId).unwrap();
      toast.success("Đã xoá bài blog");
      startNew();
      refetch();
    } catch (err) {
      toast.error(errorText(err, "Chưa xoá được bài blog"));
    }
  };

  const publicSlug = form.slug || selectedArticle?.slug || "";
  const banner = form.homepageBanner;

  let list;
  if (error && !data) list = <LoadError what="danh sách bài" error={error} onRetry={refetch} />;
  else if (!data) list = <LoadRows />;
  else if (!items.length) {
    list =
      keyword || status ? (
        <Empty icon="search_off" title="Không có bài nào khớp" />
      ) : (
        <Empty icon="article" title="Chưa có bài blog nào" text="Viết bài đầu tiên ở khung bên cạnh." />
      );
  } else {
    list = (
      <ul className="bl-list" aria-busy={isFetching} style={{ opacity: isFetching ? 0.6 : 1 }}>
        {items.map((item) => (
          <li key={item._id}>
            <button
              type="button"
              aria-current={item._id === selectedId || undefined}
              onClick={() => handleSelect(item)}
            >
              <strong>{item.title}</strong>
              <span className="ct-tags">
                <StatusTag map={POST_STATUS} value={item.status} />
                {item.homepageBanner?.enabled ? <Tag tone="info">Có thông báo trang chủ</Tag> : null}
                {item.publishedAt ? (
                  <span className="kit-sub">{fmtDate(item.publishedAt)}</span>
                ) : null}
              </span>
            </button>
          </li>
        ))}
      </ul>
    );
  }

  let editor;
  if (detailError && !isCreating) {
    editor = <LoadError what="bài này" error={detailError} onRetry={refetchDetail} />;
  } else if (isLoadingDetail && !isCreating && selectedArticle?._id !== selectedId) {
    editor = (
      <div className="kit-empty">
        <CircularProgress size={26} />
      </div>
    );
  } else {
    editor = (
      <div className="kit-stack">
        <Section
          title={isCreating ? "Bài mới" : "Nội dung bài"}
          actions={
            isCreating ? null : (
              <>
                <Button
                  size="small"
                  variant="outlined"
                  color="inherit"
                  startIcon={<Icon>open_in_new</Icon>}
                  disabled={!publicSlug}
                  onClick={() => window.open(`https://pickletour.vn/blog/${publicSlug}`, "_blank", "noopener")}
                >
                  Xem bài
                </Button>
                <Button
                  size="small"
                  color="error"
                  startIcon={<Icon>delete</Icon>}
                  disabled={isDeletingArticle}
                  onClick={handleDelete}
                >
                  Xoá bài
                </Button>
              </>
            )
          }
        >
          <div className="ct-form">
            <TextField
              label="Tiêu đề"
              value={form.title}
              onChange={(e) => updateField("title", e.target.value)}
              fullWidth
              required
            />
            <TextField
              label="Tóm tắt"
              value={form.summary}
              onChange={(e) => updateField("summary", e.target.value)}
              fullWidth
              multiline
              minRows={2}
            />
            <div className="bl-quill">
              <p className="bl-label">Nội dung bài viết</p>
              <ReactQuill
                key={selectedId || "new"}
                theme="snow"
                value={form.contentHtml}
                onChange={(value, _delta, source) => {
                  setForm((prev) => ({ ...prev, contentHtml: value }));
                  if (source === "user") setDirty(true);
                }}
              />
            </div>
          </div>
        </Section>

        <Section title="Đăng bài" desc='Chỉ bài ở trạng thái "Đã đăng" mới hiện ở trang blog.'>
          <div className="ct-form">
            <TextField
              className="ct-4"
              select
              label="Trạng thái"
              value={form.status}
              onChange={(e) => updateField("status", e.target.value)}
              fullWidth
            >
              {STATUS_OPTIONS.map((o) => (
                <MenuItem key={o.value} value={o.value}>
                  {o.label}
                </MenuItem>
              ))}
            </TextField>
            <TextField
              className="ct-4"
              label="Ngày đăng"
              type="datetime-local"
              value={form.publishedAt}
              onChange={(e) => updateField("publishedAt", e.target.value)}
              fullWidth
            />
            <TextField
              className="ct-4"
              label="Tác giả hoặc đơn vị"
              value={form.authorName}
              onChange={(e) => updateField("authorName", e.target.value)}
              fullWidth
            />
            <TextField
              className="ct-6"
              label="Đường dẫn ảnh đại diện"
              value={form.heroImageUrl}
              onChange={(e) => updateField("heroImageUrl", e.target.value)}
              fullWidth
              placeholder="https://…"
            />
            <TextField
              className="ct-6"
              label="Từ khoá"
              value={form.tagsText}
              onChange={(e) => updateField("tagsText", e.target.value)}
              fullWidth
              helperText="Cách nhau bằng dấu phẩy."
            />
            <TextField
              label="Tên trên đường dẫn"
              value={form.slug}
              onChange={(e) => updateField("slug", e.target.value)}
              fullWidth
              helperText="Bài mới để trống thì hệ thống tự tạo từ tiêu đề."
            />
          </div>
        </Section>

        <Section title="Thông báo trên trang chủ">
          <SwitchRow
            label="Hiện dải thông báo dẫn tới bài này"
            hint="Dải chữ nằm đầu trang chủ, bấm vào sẽ mở bài"
            checked={banner.enabled}
            onChange={(v) => updateBannerField("enabled", v)}
          />
          {banner.enabled ? (
            <div className="ct-form" style={{ marginTop: 8 }}>
              <TextField
                label="Chữ trên dải thông báo"
                value={banner.text}
                onChange={(e) => updateBannerField("text", e.target.value)}
                placeholder="PickleTour đã tạm tắt chế độ chấm trình"
                fullWidth
              />
              <TextField
                className="ct-4"
                label="Hiện từ"
                type="datetime-local"
                value={banner.startsAt}
                onChange={(e) => updateBannerField("startsAt", e.target.value)}
                fullWidth
              />
              <TextField
                className="ct-4"
                label="Đến"
                type="datetime-local"
                value={banner.endsAt}
                onChange={(e) => updateBannerField("endsAt", e.target.value)}
                fullWidth
              />
              <TextField
                className="ct-4"
                label="Độ ưu tiên"
                type="number"
                value={banner.priority}
                onChange={(e) => updateBannerField("priority", e.target.value)}
                fullWidth
                helperText="Số lớn hơn được hiện trước."
              />
            </div>
          ) : null}
        </Section>

        <div className="ct-save">
          <span>{dirty ? "Có thay đổi chưa lưu" : ""}</span>
          <Button
            variant="contained"
            startIcon={<Icon>save</Icon>}
            onClick={handleSave}
            disabled={saving || !form.title.trim()}
          >
            {saving ? "Đang lưu…" : isCreating ? "Tạo bài" : "Lưu thay đổi"}
          </Button>
        </div>
      </div>
    );
  }

  return (
    <DashboardLayout>
      <DashboardNavbar />
      <PageTop
        desc="Viết bài cho trang blog và đặt dải thông báo ở đầu trang chủ."
        actions={
          <>
            <Button
              variant="outlined"
              color="inherit"
              startIcon={<Icon>refresh</Icon>}
              onClick={refetch}
            >
              Tải lại
            </Button>
            <Button
              variant="outlined"
              color="inherit"
              startIcon={<Icon>add</Icon>}
              onClick={handleNew}
            >
              Viết bài mới
            </Button>
          </>
        }
      />
      <div className="bl-cols">
        <Section flush className="ct-flat">
          <div className="bl-find">
            <SearchBox value={keyword} onChange={setKeyword} placeholder="Tìm bài" />
            <Pick
              label="Trạng thái"
              value={status}
              onChange={setStatus}
              options={[{ value: "", label: "Tất cả" }, ...STATUS_OPTIONS]}
            />
          </div>
          {list}
        </Section>
        {editor}
      </div>
      <Footer />
    </DashboardLayout>
  );
}
