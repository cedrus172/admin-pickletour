// Clip dọc tự động: xem, duyệt, sửa rồi tải về hoặc đăng lên trang Facebook đang kết nối.
/* eslint-disable react/prop-types */
import { useState } from "react";
import { toast } from "react-toastify";

import {
  Alert,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  LinearProgress,
  Pagination,
} from "dreamspos/ui";
import {
  confirmDialog,
  Empty,
  FilterBar,
  MoreMenu,
  PageTop,
  Pick,
  promptDialog,
  Section,
  Segments,
} from "dreamspos/kit";
import DashboardLayout from "examples/LayoutContainers/DashboardLayout";
import DashboardNavbar from "examples/Navbars/DashboardNavbar";
import Footer from "examples/Footer";
import {
  useActShortClipMutation,
  useFindShortClipsMutation,
  useGetShortClipsQuery,
  useLazyGetShortClipPagesQuery,
} from "slices/shortClipAdminApiSlice";
import "./ShortClips.css";

const errMsg = (e) => e?.data?.message || e?.error || "Có lỗi xảy ra. Thử lại sau ít phút.";
const WAIT = {
  queued: "Đang chờ dựng",
  processing: "Đang dựng clip",
  failed: "Chưa dựng được",
};
const EMPTY = {
  ready: ["Không có clip nào chờ duyệt", "Giải có video xong, máy tự cắt pha hay và đưa vào đây."],
  approved: ["Chưa duyệt clip nào", "Clip đã duyệt nằm ở đây để tải về hoặc đăng."],
  queued: ["Không có clip nào đang dựng", ""],
  rejected: ["Chưa bỏ clip nào", "Clip đã bỏ được xoá tệp sau 3 ngày."],
};

function Clip({ c, busy, onAct, onPost }) {
  const editCaption = async () => {
    const v = await promptDialog({
      title: "Sửa lời đăng",
      label: "Lời đăng kèm clip",
      value: c.caption,
      multiline: true,
      required: true,
    });
    if (v !== null) onAct(c, { action: "caption", caption: v }, "Đã lưu lời đăng");
  };
  const redo = async () => {
    const v = await promptDialog({
      title: "Đổi tiêu đề và dựng lại",
      text: "Clip quay về mục Đang dựng, xong thì hiện lại ở Chờ duyệt.",
      label: "Tiêu đề trên clip",
      value: c.title,
      required: true,
      confirm: "Dựng lại",
    });
    if (v !== null) onAct(c, { action: "redo", title: v }, "Đang dựng lại");
  };
  const shift = async () => {
    const v = await promptDialog({
      title: "Dời điểm bắt đầu",
      text: "Số âm để bắt đầu sớm hơn, số dương để bỏ bớt đoạn đầu. Clip được dựng lại.",
      label: "Số giây",
      type: "number",
      value: -5,
      required: true,
      validate: (s) => (Math.abs(Number(s)) <= 30 && Number(s) !== 0 ? "" : "Nhập từ -30 đến 30."),
      confirm: "Dựng lại",
    });
    if (v !== null) onAct(c, { action: "redo", shift: Number(v) }, "Đang dựng lại");
  };
  const copy = async () => {
    await navigator.clipboard.writeText(c.caption);
    toast.success("Đã chép lời đăng");
  };
  const shown = c.url && !WAIT[c.status];

  return (
    <li className="sc-item">
      {shown ? (
        <video src={`${c.url}#t=1`} controls playsInline preload="metadata" />
      ) : (
        <div className="sc-wait">
          <strong>{WAIT[c.status] || "Tệp đã xoá"}</strong>
          {c.error ? <small>{c.error}</small> : null}
        </div>
      )}
      <div className="sc-body">
        <strong>{c.title}</strong>
        <span>{c.tournament}</span>
        <span>
          Tỉ số {c.score.join("–")}
          {c.durationSec ? `, dài ${c.durationSec} giây` : ""}
        </span>
        {c.posts.length ? <span>Đã đăng: {c.posts.map((p) => p.pageName).join(", ")}</span> : null}
      </div>
      <div className="sc-do">
        {c.status === "ready" ? (
          <>
            <Button
              size="small"
              variant="outlined"
              color="success"
              disabled={busy}
              onClick={() => onAct(c, { action: "approve" }, "Đã duyệt")}
            >
              Duyệt
            </Button>
            <Button
              size="small"
              variant="outlined"
              color="inherit"
              disabled={busy}
              onClick={() => onAct(c, { action: "reject" }, "Đã bỏ clip")}
            >
              Bỏ
            </Button>
          </>
        ) : null}
        {c.status === "approved" && c.url ? (
          <>
            <Button size="small" variant="outlined" component="a" href={`${c.url}?download=1`}>
              Tải về
            </Button>
            <Button size="small" variant="outlined" color="inherit" onClick={copy}>
              Chép lời đăng
            </Button>
          </>
        ) : null}
        {c.status === "failed" || (c.status === "rejected" && !c.url) ? (
          <Button
            size="small"
            variant="outlined"
            color="inherit"
            disabled={busy}
            onClick={() => onAct(c, { action: "redo" }, "Đang dựng lại")}
          >
            Dựng lại
          </Button>
        ) : null}
        {c.status === "rejected" && c.url ? (
          <Button
            size="small"
            variant="outlined"
            color="inherit"
            disabled={busy}
            onClick={() => onAct(c, { action: "approve" }, "Đã duyệt")}
          >
            Duyệt lại
          </Button>
        ) : null}
        <MoreMenu
          items={[
            c.status === "approved" &&
              c.url && {
                label: "Đăng lên Facebook",
                icon: "send",
                disabled: busy,
                onClick: () => onPost(c),
              },
            { label: "Sửa lời đăng", icon: "edit", disabled: busy, onClick: editCaption },
            c.status !== "processing" && {
              label: "Đổi tiêu đề",
              icon: "title",
              disabled: busy,
              onClick: redo,
            },
            c.status !== "processing" && {
              label: "Dời điểm bắt đầu",
              icon: "content_cut",
              disabled: busy,
              onClick: shift,
            },
            {
              label: "Xem cả trận",
              icon: "open_in_new",
              onClick: () => window.open(c.watch, "_blank", "noopener,noreferrer"),
            },
            c.status === "approved" && {
              label: "Bỏ clip",
              icon: "block",
              danger: true,
              disabled: busy,
              onClick: () => onAct(c, { action: "reject" }, "Đã bỏ clip"),
            },
          ]}
        />
      </div>
    </li>
  );
}

export default function ShortClipsPage() {
  const [status, setStatus] = useState("ready");
  const [page, setPage] = useState(1);
  const [posting, setPosting] = useState(null);
  const [pageId, setPageId] = useState("");
  const { data, currentData, isFetching, error, refetch } = useGetShortClipsQuery(
    { status, page },
    { refetchOnMountOrArgChange: true, pollingInterval: status === "queued" ? 15000 : 0 }
  );
  const [act, { isLoading: busy }] = useActShortClipMutation();
  const [find, { isLoading: finding }] = useFindShortClipsMutation();
  const [loadPages, { data: pages = [] }] = useLazyGetShortClipPagesQuery();
  const items = currentData?.items || [];
  const count = data?.count || {};

  const onAct = async (c, body, ok) => {
    try {
      await act({ id: c.id, ...body }).unwrap();
      toast.success(ok);
      return true;
    } catch (e) {
      toast.error(errMsg(e));
      return false;
    }
  };
  const onFind = async () => {
    const ok = await confirmDialog({
      title: "Tìm thêm pha hay?",
      text: "Máy tìm trong mọi trận đã có video, kể cả giải cũ, rồi dựng tối đa 12 clip. Việc này chạy nền, clip xong hiện ở Chờ duyệt.",
      confirm: "Tìm và dựng",
    });
    if (!ok) return;
    try {
      const { added } = await find().unwrap();
      toast.success(added ? `Đã xếp ${added} clip vào hàng dựng` : "Không còn pha nào phù hợp");
    } catch (e) {
      toast.error(errMsg(e));
    }
  };
  const openPost = (c) => {
    loadPages();
    setPageId("");
    setPosting(c);
  };

  return (
    <DashboardLayout>
      <DashboardNavbar />
      <PageTop
        desc="Máy tự cắt pha hay thành video dọc có tỉ số và logo cho TikTok, Reels, Shorts. Không clip nào được đăng nếu bạn chưa duyệt và bấm đăng."
        actions={
          <Button variant="outlined" color="inherit" disabled={finding} onClick={onFind}>
            Tìm thêm pha hay
          </Button>
        }
      />
      <div className="kit-stack">
        <FilterBar>
          <Segments
            label="Trạng thái clip"
            value={status}
            onChange={(v) => {
              setStatus(v);
              setPage(1);
            }}
            options={[
              { value: "ready", label: "Chờ duyệt", count: count.ready || 0 },
              { value: "approved", label: "Đã duyệt", count: count.approved || 0 },
              { value: "queued", label: "Đang dựng", count: count.queued || 0 },
              { value: "rejected", label: "Đã bỏ", count: count.rejected || 0 },
            ]}
          />
        </FilterBar>
        {isFetching ? <LinearProgress /> : null}
        {error ? (
          <Alert
            severity="error"
            action={
              <Button size="small" color="inherit" onClick={refetch}>
                Tải lại
              </Button>
            }
          >
            {errMsg(error)}
          </Alert>
        ) : null}
        {items.length ? (
          <ul className="sc-grid">
            {items.map((c) => (
              <Clip key={c.id} c={c} busy={busy} onAct={onAct} onPost={openPost} />
            ))}
          </ul>
        ) : null}
        {!error && currentData && !items.length ? (
          <Section>
            <Empty icon="movie" title={EMPTY[status][0]} text={EMPTY[status][1]} />
          </Section>
        ) : null}
        {currentData?.pages > 1 ? (
          <div className="sc-pages">
            <Pagination count={currentData.pages} page={page} onChange={(_, p) => setPage(p)} />
          </div>
        ) : null}
      </div>
      <Dialog open={Boolean(posting)} onClose={() => setPosting(null)} fullWidth maxWidth="sm">
        <DialogTitle>Đăng clip lên Facebook</DialogTitle>
        <DialogContent>
          <div className="sc-post">
            <Pick
              label="Trang sẽ đăng"
              value={pageId}
              onChange={setPageId}
              options={[
                { value: "", label: "Chọn trang" },
                ...pages.map((p) => ({ value: p.id, label: p.name })),
              ]}
            />
            <p>{posting?.caption}</p>
          </div>
        </DialogContent>
        <DialogActions>
          <Button color="inherit" onClick={() => setPosting(null)}>
            Huỷ
          </Button>
          <Button
            variant="contained"
            disabled={!pageId || busy}
            onClick={async () => {
              if (await onAct(posting, { action: "post", pageId }, "Facebook đã nhận clip"))
                setPosting(null);
            }}
          >
            {busy ? "Đang gửi" : "Đăng công khai"}
          </Button>
        </DialogActions>
      </Dialog>
      <Footer />
    </DashboardLayout>
  );
}
