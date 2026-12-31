/* eslint-disable react/prop-types */
import { useEffect, useMemo, useState } from "react";
import Icon from "@mui/material/Icon";
import { Link } from "react-router-dom";
import { toast } from "react-toastify";
import {
  Alert,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  TextField,
} from "dreamspos/ui";
import {
  Empty,
  FilterBar,
  MoreMenu,
  PageTop,
  Pick,
  Section,
  Tag,
  confirmDialog,
  fmtDateTime,
  fmtDuration,
  statusOf,
} from "dreamspos/kit";
import DashboardLayout from "examples/LayoutContainers/DashboardLayout";
import DashboardNavbar from "examples/Navbars/DashboardNavbar";
import Footer from "examples/Footer";
import {
  useFbytPagesQuery,
  useFbytLivesQuery,
  useFbytJobsQuery,
  useFbytUploadMutation,
  useFbytRetryMutation,
  useFbytUpdateMetaMutation,
  useFbytDeleteMutation,
} from "slices/fbYoutubeApiSlice";
import { LoadError, LoadingRows, OutLink, errText, viFb } from "./liveShared";

const STATUS = {
  pending: { label: "Chờ đến lượt", tone: "warn" },
  downloading: { label: "Đang tải từ Facebook", tone: "info" },
  uploading: { label: "Đang đưa lên YouTube", tone: "info" },
  done: { label: "Đã lên YouTube", tone: "good" },
  failed: { label: "Lỗi", tone: "bad" },
  canceled: { label: "Đã huỷ", tone: "default" },
};
const RUNNING = ["pending", "downloading", "uploading"];
const canRedo = (status) => ["failed", "canceled"].includes(status);
const PRIVACY = [
  { value: "public", label: "Công khai" },
  { value: "unlisted", label: "Ai có đường dẫn mới xem" },
  { value: "private", label: "Riêng tư" },
];

function Thumb({ src }) {
  const [broken, setBroken] = useState(false);
  if (!src || broken) {
    return (
      <span className="lv-thumb">
        <Icon>movie</Icon>
      </span>
    );
  }
  return <img className="lv-thumb" src={src} alt="" loading="lazy" onError={() => setBroken(true)} />;
}

function MetaFields({ title, description, onTitle, onDescription, placeholder }) {
  return (
    <>
      <TextField
        label="Tiêu đề trên YouTube"
        fullWidth
        value={title}
        onChange={(e) => onTitle(e.target.value)}
        inputProps={{ maxLength: 100 }}
        helperText={`${title.length}/100 ký tự`}
      />
      <TextField
        label="Mô tả trên YouTube"
        fullWidth
        multiline
        minRows={2}
        maxRows={6}
        value={description}
        onChange={(e) => onDescription(e.target.value)}
        placeholder={placeholder}
      />
    </>
  );
}

export default function FbToYoutubePage() {
  const {
    data: pagesData,
    isFetching: pagesLoading,
    error: pagesError,
    refetch: refetchPages,
  } = useFbytPagesQuery();
  const pages = useMemo(() => pagesData || [], [pagesData]);
  const [pageId, setPageId] = useState("");
  const [privacy, setPrivacy] = useState("public");
  const [selected, setSelected] = useState({});
  // Tiêu đề, mô tả sửa trước khi đưa lên: { [fbVideoId]: { title, description } }
  const [edits, setEdits] = useState({});
  const setEdit = (id, patch) => setEdits((e) => ({ ...e, [id]: { ...(e[id] || {}), ...patch } }));

  useEffect(() => {
    if (!pageId && pages.length) setPageId(pages[0].pageId);
  }, [pages, pageId]);

  const {
    currentData: livesData,
    isFetching: livesLoading,
    refetch: refetchLives,
    error: livesError,
  } = useFbytLivesQuery({ pageId }, { skip: !pageId });
  const lives = useMemo(() => livesData?.items || [], [livesData]);

  const {
    data: jobs = [],
    refetch: refetchJobs,
    error: jobsError,
  } = useFbytJobsQuery({ pageId }, { skip: !pageId, pollingInterval: 5000 });
  const hasRunning = jobs.some((j) => RUNNING.includes(j.status));
  useEffect(() => {
    if (!hasRunning) return undefined;
    const t = setInterval(() => refetchLives(), 7000);
    return () => clearInterval(t);
  }, [hasRunning, refetchLives]);

  const [doUpload, { isLoading: uploading }] = useFbytUploadMutation();
  const [doRetry] = useFbytRetryMutation();
  const [doUpdateMeta, { isLoading: savingMeta }] = useFbytUpdateMetaMutation();
  const [doDelete] = useFbytDeleteMutation();

  // Sửa tiêu đề, mô tả của video đã lên YouTube
  const [editJob, setEditJob] = useState(null);
  const [editVals, setEditVals] = useState({ title: "", description: "" });

  const handleDelete = async (j) => {
    const onYt = j.status === "done" && j.ytVideoId;
    const ok = await confirmDialog({
      title: onYt ? "Xoá video này khỏi YouTube?" : "Xoá dòng này?",
      text: onYt
        ? "Video trên YouTube sẽ bị xoá và không lấy lại được, kèm lượt xem và bình luận. Bản gốc trên Facebook vẫn còn nên có thể đưa lên lại."
        : "Chỉ xoá dòng trong danh sách ở đây. Video trên Facebook không bị ảnh hưởng.",
      confirm: onYt ? "Xoá video" : "Xoá dòng",
      danger: true,
    });
    if (!ok) return;
    try {
      await doDelete(j._id).unwrap();
      toast.success(onYt ? "Đã xoá video khỏi YouTube" : "Đã xoá dòng");
      refetchJobs();
      refetchLives();
    } catch (e) {
      toast.error(errText(e, "Chưa xoá được"));
    }
  };
  const handleRetry = async (j) => {
    try {
      await doRetry(j._id).unwrap();
      toast.success("Đã xếp hàng chạy lại");
    } catch (e) {
      toast.error(errText(e, "Chưa chạy lại được"));
    }
  };
  const saveMeta = async () => {
    try {
      await doUpdateMeta({
        id: editJob._id,
        title: editVals.title,
        description: editVals.description,
      }).unwrap();
      toast.success("Đã sửa tiêu đề và mô tả trên YouTube");
      setEditJob(null);
      refetchJobs();
    } catch (e) {
      toast.error(errText(e, "Chưa sửa được"));
    }
  };

  const selectable = useMemo(
    () => lives.filter((v) => !v.upload || canRedo(v.upload.status)),
    [lives]
  );
  const selectedCount = Object.values(selected).filter(Boolean).length;
  const allSelected = selectable.length > 0 && selectable.every((v) => selected[v.fbVideoId]);
  const selectAll = () => setSelected(Object.fromEntries(selectable.map((v) => [v.fbVideoId, true])));

  const handleUpload = async () => {
    const videos = lives
      .filter((v) => selected[v.fbVideoId])
      .map((v) => {
        const ed = edits[v.fbVideoId] || {};
        const title = (ed.title ?? v.title ?? "").trim();
        return {
          fbVideoId: v.fbVideoId,
          // Để trống tiêu đề thì máy chủ dùng tên trên Facebook
          title: title || v.title || "",
          description: ed.description ?? v.description ?? "",
          permalink: v.permalink,
          createdTime: v.createdTime,
          durationSec: v.durationSec,
          thumbnail: v.thumbnail,
        };
      });
    if (!videos.length) {
      toast.info("Chưa chọn video nào");
      return;
    }
    try {
      const r = await doUpload({ pageId, videos, privacy }).unwrap();
      toast.success(`Đã xếp hàng ${r.created?.length || videos.length} video để đưa lên YouTube`);
      setSelected({});
      refetchJobs();
    } catch (e) {
      toast.error(errText(e, "Chưa xếp hàng được"));
    }
  };

  const page = pages.find((p) => p.pageId === pageId);

  let livesBody;
  if (pagesError && !pagesData) {
    livesBody = (
      <div className="kit-card-body">
        <LoadError error={pagesError} what="danh sách trang Facebook" onRetry={refetchPages} />
      </div>
    );
  } else if (pagesData && !pages.length) {
    livesBody = (
      <Empty
        icon="link_off"
        title="Chưa có trang Facebook nào"
        text="Thêm tài khoản quản lý trang trước, rồi quay lại đây."
        action={
          <Button component={Link} to="/admin/fb-boot-tokens" variant="outlined">
            Thêm tài khoản Facebook
          </Button>
        }
      />
    );
  } else if (livesError) {
    livesBody = (
      <div className="kit-card-body">
        <Alert
          severity="error"
          action={
            <Button size="small" variant="outlined" color="inherit" onClick={() => refetchLives()}>
              Tải lại
            </Button>
          }
        >
          Chưa lấy được video của trang này từ Facebook. {viFb(errText(livesError))}{" "}
          <Link className="lv-link" to="/admin/fb-tokens">
            Kiểm tra kết nối của trang
          </Link>
        </Alert>
      </div>
    );
  } else if (!livesData) {
    livesBody = <LoadingRows rows={3} />;
  } else if (!lives.length) {
    livesBody = (
      <Empty
        icon="videocam_off"
        title="Trang này chưa có buổi phát nào đã kết thúc"
        text="Buổi phát xong khoảng vài phút sau Facebook mới cho tải lại. Thử chọn trang khác hoặc tải lại sau."
      />
    );
  } else {
    livesBody = (
      <ul className="kit-list" style={{ opacity: livesLoading ? 0.75 : 1 }}>
        {lives.map((v) => {
          const up = v.upload;
          const locked = Boolean(up) && !canRedo(up.status);
          const on = Boolean(selected[v.fbVideoId]);
          const ed = edits[v.fbVideoId] || {};
          const st = up ? statusOf(STATUS, up.status) : null;
          const title = v.title || "Video chưa có tiêu đề";
          return (
            <li className="kit-item lv-video" key={v.fbVideoId}>
              <input
                type="checkbox"
                aria-label={`Chọn ${title}`}
                checked={on}
                disabled={locked}
                onChange={(e) => setSelected((s) => ({ ...s, [v.fbVideoId]: e.target.checked }))}
              />
              <Thumb src={v.thumbnail} />
              <div>
                <div className="lv-name">{title}</div>
                <div className="kit-sub">
                  {fmtDateTime(v.createdTime)}, dài {fmtDuration(v.durationSec)}
                </div>
                <OutLink href={v.permalink}>Xem trên Facebook</OutLink>
              </div>
              <div className="lv-side">
                {st ? <Tag tone={st.tone}>{st.label}</Tag> : <Tag>Chưa đưa lên</Tag>}
                <OutLink href={up?.ytUrl}>Xem trên YouTube</OutLink>
              </div>
              {on && !locked ? (
                <div className="lv-form">
                  <MetaFields
                    title={ed.title ?? v.title ?? ""}
                    description={ed.description ?? v.description ?? ""}
                    onTitle={(t) => setEdit(v.fbVideoId, { title: t })}
                    onDescription={(d) => setEdit(v.fbVideoId, { description: d })}
                    placeholder="Để trống thì hệ thống tự ghi đường dẫn gốc trên Facebook"
                  />
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>
    );
  }

  let jobsBody;
  if (jobsError && !jobs.length) {
    jobsBody = (
      <div className="kit-card-body">
        <LoadError error={jobsError} what="danh sách video đã xếp hàng" onRetry={refetchJobs} />
      </div>
    );
  } else if (!jobs.length) {
    jobsBody = (
      <Empty
        icon="cloud_upload"
        title="Chưa đưa video nào lên YouTube"
        text="Chọn video ở trên rồi bấm nút đưa lên YouTube, tiến độ sẽ hiện ở đây."
      />
    );
  } else {
    jobsBody = (
      <ul className="kit-list">
        {jobs.map((j) => {
          const st = statusOf(STATUS, j.status);
          const title = j.ytTitle || j.fbTitle || "Video chưa có tiêu đề";
          const moving = ["downloading", "uploading"].includes(j.status);
          return (
            <li className="kit-item lv-row3" key={j._id}>
              <div>
                <div className="lv-name">{title}</div>
                <div className="kit-sub">Cập nhật {fmtDateTime(j.updatedAt)}</div>
                {j.error ? <div className="lv-err">{viFb(j.error)}</div> : null}
              </div>
              <div className="lv-tags">
                <Tag tone={st.tone}>
                  {st.label}
                  {moving ? ` ${j.progress || 0}%` : ""}
                </Tag>
                <OutLink href={j.ytUrl}>Xem trên YouTube</OutLink>
              </div>
              <div className="lv-do">
                {canRedo(j.status) ? (
                  <Button size="small" variant="outlined" color="inherit" onClick={() => handleRetry(j)}>
                    Chạy lại
                  </Button>
                ) : null}
                <MoreMenu
                  label={`Thao tác khác với ${title}`}
                  items={[
                    j.status === "done" && j.ytVideoId
                      ? {
                          label: "Sửa tiêu đề, mô tả",
                          icon: "edit",
                          onClick: () => {
                            setEditVals({
                              title: j.ytTitle || j.fbTitle || "",
                              description: j.fbDescription || "",
                            });
                            setEditJob(j);
                          },
                        }
                      : null,
                    RUNNING.includes(j.status)
                      ? null
                      : {
                          label:
                            j.status === "done" && j.ytVideoId ? "Xoá video khỏi YouTube" : "Xoá dòng này",
                          icon: "delete",
                          danger: true,
                          onClick: () => handleDelete(j),
                        },
                  ]}
                />
              </div>
            </li>
          );
        })}
      </ul>
    );
  }

  return (
    <DashboardLayout>
      <DashboardNavbar />
      <PageTop
        desc="Chép video các buổi phát đã kết thúc trên Facebook sang kênh YouTube. Hệ thống tự tải về và đưa lên."
        actions={
          <Button
            variant="contained"
            startIcon={<Icon>cloud_upload</Icon>}
            disabled={uploading || !selectedCount}
            onClick={handleUpload}
          >
            {uploading ? "Đang xếp hàng…" : `Đưa ${selectedCount || ""} video lên YouTube`.replace("  ", " ")}
          </Button>
        }
      />
      <div className="kit-stack">
        <FilterBar>
          {pages.length ? (
            <Pick
              label="Trang Facebook"
              value={pageId || pages[0].pageId}
              disabled={pagesLoading}
              onChange={(v) => {
                setPageId(v);
                setSelected({});
              }}
              options={pages.map((p) => ({
                value: p.pageId,
                label: p.needsReauth ? `${p.pageName} (cần đăng nhập lại)` : p.pageName,
              }))}
            />
          ) : null}
          <Pick label="Ai xem được trên YouTube" value={privacy} onChange={setPrivacy} options={PRIVACY} />
        </FilterBar>
        {page?.needsReauth ? (
          <Alert severity="warning">
            Trang này cần đăng nhập lại Facebook nên có thể không tải được video.{" "}
            <Link className="lv-link" to="/admin/fb-boot-tokens">
              Mở Tài khoản Facebook gốc
            </Link>
          </Alert>
        ) : null}
        <Section
          flush
          title={`Buổi phát đã kết thúc${lives.length ? ` (${lives.length})` : ""}`}
          desc="Mỗi video chỉ đưa lên một lần. YouTube thường giới hạn khoảng 6 video mỗi ngày."
          actions={
            <>
              {selectable.length && !allSelected ? (
                <button type="button" className="kit-link" onClick={selectAll}>
                  Chọn tất cả
                </button>
              ) : null}
              {selectedCount ? (
                <button type="button" className="kit-link" onClick={() => setSelected({})}>
                  Bỏ chọn
                </button>
              ) : null}
              <Button
                size="small"
                variant="outlined"
                color="inherit"
                onClick={() => refetchLives()}
                disabled={livesLoading || !pageId}
              >
                {livesLoading ? "Đang tải…" : "Tải lại"}
              </Button>
            </>
          }
        >
          {livesBody}
        </Section>
        <Section
          flush
          title="Tiến độ đưa lên YouTube"
          desc={hasRunning ? "Tự cập nhật, có thể đóng trang này trong lúc chờ." : undefined}
        >
          {jobsBody}
        </Section>
      </div>

      <Dialog open={Boolean(editJob)} onClose={() => setEditJob(null)} fullWidth maxWidth="sm">
        <DialogTitle>Sửa tiêu đề và mô tả trên YouTube</DialogTitle>
        <DialogContent>
          <div className="lv-form">
            <MetaFields
              title={editVals.title}
              description={editVals.description}
              onTitle={(title) => setEditVals((s) => ({ ...s, title }))}
              onDescription={(description) => setEditVals((s) => ({ ...s, description }))}
            />
          </div>
        </DialogContent>
        <DialogActions>
          <Button variant="outlined" color="inherit" onClick={() => setEditJob(null)}>
            Huỷ
          </Button>
          <Button variant="contained" disabled={savingMeta || !editVals.title.trim()} onClick={saveMeta}>
            {savingMeta ? "Đang lưu…" : "Lưu lên YouTube"}
          </Button>
        </DialogActions>
      </Dialog>
      <Footer />
    </DashboardLayout>
  );
}
