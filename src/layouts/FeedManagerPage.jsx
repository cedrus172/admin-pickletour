/* eslint-disable react/prop-types */
// layouts/FeedManagerPage.jsx — Kiểm duyệt Bảng tin: báo cáo của người dùng và mọi bài viết
import { useState } from "react";
import Icon from "@mui/material/Icon";
import { toast } from "react-toastify";
import { Button } from "dreamspos/ui";
import {
  Empty,
  FilterBar,
  MoreMenu,
  PageTop,
  Pick,
  Section,
  Segments,
  Tag,
  confirmDialog,
  fmtDateTime,
  fmtNumber,
  fmtRelative,
  promptDialog,
} from "dreamspos/kit";

import DashboardLayout from "examples/LayoutContainers/DashboardLayout";
import DashboardNavbar from "examples/Navbars/DashboardNavbar";
import Footer from "examples/Footer";
import {
  useAdminListFeedPostsQuery,
  useAdminPatchFeedPostMutation,
  useAdminDeleteFeedPostMutation,
  useAdminListFeedReportsQuery,
  useAdminResolveFeedReportMutation,
} from "slices/feedAdminApiSlice";
import { LoadError, LoadRows, Thumb, errorText } from "./noidung/parts";

const REASON_LABEL = {
  spam: "Tin rác",
  harassment: "Quấy rối",
  hate: "Ngôn từ thù ghét",
  nudity: "Khiêu dâm",
  violence: "Bạo lực",
  misinformation: "Sai sự thật",
  impersonation: "Mạo danh",
  other: "Lý do khác",
};
const POST_FILTERS = [
  { value: "all", label: "Chưa xoá" },
  { value: "reported", label: "Bị báo cáo" },
  { value: "hidden", label: "Đang ẩn" },
  { value: "deleted", label: "Đã xoá" },
];
const REPORT_FILTERS = [
  { value: "pending", label: "Chờ xử lý" },
  { value: "actioned", label: "Đã xử lý" },
  { value: "dismissed", label: "Đã bỏ qua" },
];
const authorName = (u) => u?.nickname || u?.name || "Không rõ tên";

function Media({ list }) {
  const videos = list.slice(0, 4).filter((m) => m.type !== "image").length;
  return (
    <div className="ct-tags" style={{ marginTop: 8 }}>
      {list.slice(0, 4).map((m) =>
        m.type === "image" ? (
          <a key={m.url} href={m.url} target="_blank" rel="noopener noreferrer" title="Mở ảnh lớn">
            <Thumb src={m.url} w={104} h={78} />
          </a>
        ) : null
      )}
      {videos ? <Tag>{videos} video</Tag> : null}
      {list.length > 4 ? <span className="kit-sub">và {list.length - 4} tệp nữa</span> : null}
    </div>
  );
}

/* ─────────── Bài viết ─────────── */
function PostsTab({ switcher }) {
  const [filter, setFilter] = useState("all");
  const [cursor, setCursor] = useState(null);
  const { data, isFetching, error, refetch } = useAdminListFeedPostsQuery({ filter, cursor });
  const [patchPost, { isLoading: patching }] = useAdminPatchFeedPostMutation();
  const [deletePost] = useAdminDeleteFeedPostMutation();
  const items = data?.items || [];

  const patch = async (body, done) => {
    try {
      await patchPost(body).unwrap();
      toast.success(done);
    } catch (e) {
      toast.error(errorText(e, "Chưa đổi được bài viết"));
    }
  };
  const handleHide = (post) =>
    patch(
      { id: post._id, isHidden: !post.isHidden },
      post.isHidden ? "Bài đã hiện lại trên Bảng tin" : "Đã ẩn bài khỏi Bảng tin"
    );
  const handlePin = (post) =>
    patch(
      { id: post._id, isPinned: !post.isPinned },
      post.isPinned ? "Đã bỏ ghim" : "Đã ghim bài lên đầu"
    );
  const handleDelete = async (post) => {
    const ok = await confirmDialog({
      title: "Xoá hẳn bài viết này?",
      text: `Bài của ${authorName(post.author)} sẽ mất và không khôi phục được. Muốn cất tạm thì chọn Ẩn bài.`,
      items: [
        `${fmtNumber(post.commentCount)} bình luận bị xoá theo`,
        post.reportCount ? `${fmtNumber(post.reportCount)} báo cáo về bài bị xoá theo` : null,
      ].filter(Boolean),
      confirm: "Xoá hẳn",
      danger: true,
    });
    if (!ok) return;
    try {
      await deletePost(post._id).unwrap();
      toast.success("Đã xoá bài viết");
    } catch (e) {
      toast.error(errorText(e, "Chưa xoá được bài viết"));
    }
  };

  let body;
  if (error && !data) body = <LoadError what="bài viết" error={error} onRetry={refetch} />;
  else if (!data) body = <LoadRows height={70} />;
  else if (!items.length) {
    body = <Empty icon="dynamic_feed" title="Không có bài viết nào trong mục này" />;
  } else {
    body = (
      <ul className="kit-list" aria-busy={isFetching} style={{ opacity: isFetching ? 0.6 : 1 }}>
        {items.map((p) => (
          <li
            key={p._id}
            className="kit-item ct-row"
            style={{ "--ct": "minmax(0, 1fr) auto", alignItems: "start" }}
          >
            <div>
              <div className="kit-row">
                <strong className="ct-strong">{authorName(p.author)}</strong>
                <span className="kit-sub" title={fmtDateTime(p.createdAt)}>
                  {fmtRelative(p.createdAt)}
                </span>
                {p.isPinned ? <Tag tone="info">Đang ghim</Tag> : null}
                {p.isHidden ? <Tag tone="warn">Đang ẩn</Tag> : null}
                {p.reportCount > 0 ? (
                  <Tag tone="bad">{fmtNumber(p.reportCount)} báo cáo</Tag>
                ) : null}
              </div>
              <div className="ct-text" style={{ marginTop: 6 }}>
                {p.content || <span className="kit-sub">Bài không có chữ</span>}
              </div>
              {p.media?.length ? <Media list={p.media} /> : null}
              <div className="ct-tags kit-sub">
                <span>{fmtNumber(p.reactionCount)} cảm xúc,</span>
                <span>{fmtNumber(p.commentCount)} bình luận</span>
                {p.tags?.map((t) => (
                  <span key={t}>#{t}</span>
                ))}
              </div>
            </div>
            <div className="ct-do">
              <Button
                size="small"
                variant="outlined"
                color="inherit"
                disabled={patching}
                startIcon={<Icon>{p.isHidden ? "visibility" : "visibility_off"}</Icon>}
                onClick={() => handleHide(p)}
              >
                {p.isHidden ? "Hiện lại" : "Ẩn bài"}
              </Button>
              <MoreMenu
                label={`Thao tác khác với bài của ${authorName(p.author)}`}
                items={[
                  {
                    label: p.isPinned ? "Bỏ ghim" : "Ghim lên đầu Bảng tin",
                    icon: "push_pin",
                    disabled: patching,
                    onClick: () => handlePin(p),
                  },
                  "-",
                  {
                    label: "Xoá hẳn",
                    hint: "Mất cả bình luận, không khôi phục được",
                    icon: "delete",
                    danger: true,
                    onClick: () => handleDelete(p),
                  },
                ]}
              />
            </div>
          </li>
        ))}
      </ul>
    );
  }

  return (
    <>
      <FilterBar end={<Reload onClick={refetch} />}>
        {switcher}
        <Pick
          label="Xem bài"
          value={filter}
          onChange={(v) => {
            setFilter(v);
            setCursor(null);
          }}
          options={POST_FILTERS}
        />
      </FilterBar>
      <Section flush className="ct-flat">
        {body}
        {data?.hasMore || cursor ? (
          <div className="kit-pager">
            {cursor ? (
              <Button variant="outlined" color="inherit" onClick={() => setCursor(null)}>
                Về bài mới nhất
              </Button>
            ) : (
              <span />
            )}
            {data?.hasMore ? (
              <Button
                variant="outlined"
                color="inherit"
                disabled={isFetching}
                onClick={() => setCursor(data.nextCursor)}
              >
                Xem các bài cũ hơn
              </Button>
            ) : null}
          </div>
        ) : null}
      </Section>
    </>
  );
}

function Reload({ onClick }) {
  return (
    <Button variant="outlined" color="inherit" startIcon={<Icon>refresh</Icon>} onClick={onClick}>
      Tải lại
    </Button>
  );
}

/* ─────────── Báo cáo ─────────── */
function ReportsTab({ switcher }) {
  const [status, setStatus] = useState("pending");
  const { data, isFetching, error, refetch } = useAdminListFeedReportsQuery({ status });
  const [resolve, { isLoading: resolving }] = useAdminResolveFeedReportMutation();
  const items = data?.items || [];

  const act = async (r, action) => {
    const what = r.targetType === "post" ? "bài viết" : "bình luận";
    let note = "";
    if (action !== "dismiss") {
      const typed = await promptDialog({
        title: action === "hide" ? `Ẩn ${what} bị báo cáo?` : `Xoá ${what} bị báo cáo?`,
        text:
          action === "hide"
            ? `Người dùng không còn thấy ${what} này.`
            : `${what === "bài viết" ? "Bài viết" : "Bình luận"} bị gỡ khỏi Bảng tin.`,
        label: "Ghi chú xử lý (không bắt buộc)",
        multiline: true,
        confirm: action === "hide" ? `Ẩn ${what}` : `Xoá ${what}`,
        danger: action === "delete",
      });
      if (typed === null) return;
      note = typed;
    }
    try {
      await resolve({ rid: r._id, action, note }).unwrap();
      toast.success(
        { dismiss: "Đã bỏ qua báo cáo", hide: `Đã ẩn ${what}`, delete: `Đã xoá ${what}` }[action]
      );
    } catch (e) {
      toast.error(errorText(e, "Chưa xử lý được báo cáo"));
    }
  };

  let body;
  if (error && !data) body = <LoadError what="báo cáo" error={error} onRetry={refetch} />;
  else if (!data) body = <LoadRows height={70} />;
  else if (!items.length) {
    body =
      status === "pending" ? (
        <Empty icon="task_alt" title="Không còn báo cáo nào chờ xử lý" />
      ) : (
        <Empty icon="flag" title="Chưa có báo cáo nào trong mục này" />
      );
  } else {
    body = (
      <ul className="kit-list" aria-busy={isFetching} style={{ opacity: isFetching ? 0.6 : 1 }}>
        {items.map((r) => (
          <li
            key={r._id}
            className="kit-item ct-row"
            style={{ "--ct": "minmax(0, 1fr) auto", alignItems: "start" }}
          >
            <div>
              <div className="kit-row">
                <Tag tone="bad">{REASON_LABEL[r.reason] || r.reason}</Tag>
                <Tag>{r.targetType === "post" ? "Bài viết" : "Bình luận"}</Tag>
                <span className="kit-sub" title={fmtDateTime(r.createdAt)}>
                  {authorName(r.reporter)} báo {fmtRelative(r.createdAt)}
                </span>
              </div>
              {r.note ? (
                <div className="ct-text" style={{ marginTop: 6 }}>
                  Người báo viết: {r.note}
                </div>
              ) : null}
              <div className="ct-text fd-quote">
                {r.postId?.isHidden ? <Tag tone="warn">Đang ẩn</Tag> : null}{" "}
                {r.postId?.content || (
                  <span className="kit-sub">
                    Không có chữ để hiện: nội dung đã mất hoặc báo cáo nhắm vào bình luận.
                  </span>
                )}
              </div>
            </div>
            {status === "pending" ? (
              <div className="ct-do">
                <Button
                  size="small"
                  variant="outlined"
                  color="inherit"
                  disabled={resolving}
                  onClick={() => act(r, "dismiss")}
                >
                  Bỏ qua
                </Button>
                <Button
                  size="small"
                  variant="outlined"
                  color="inherit"
                  disabled={resolving}
                  onClick={() => act(r, "hide")}
                >
                  Ẩn
                </Button>
                <Button
                  size="small"
                  variant="outlined"
                  color="error"
                  disabled={resolving}
                  onClick={() => act(r, "delete")}
                >
                  Xoá
                </Button>
              </div>
            ) : null}
          </li>
        ))}
      </ul>
    );
  }

  return (
    <>
      <FilterBar end={<Reload onClick={refetch} />}>
        {switcher}
        <Pick label="Báo cáo" value={status} onChange={setStatus} options={REPORT_FILTERS} />
      </FilterBar>
      <Section flush className="ct-flat">
        {body}
      </Section>
    </>
  );
}

export default function FeedManagerPage() {
  const [tab, setTab] = useState("posts");
  const { data: waiting } = useAdminListFeedReportsQuery({ status: "pending" });
  const n = waiting?.items?.length || 0;
  const switcher = (
    <Segments
      label="Chọn mục"
      value={tab}
      onChange={setTab}
      options={[
        { value: "posts", label: "Bài viết" },
        {
          value: "reports",
          label: "Báo cáo",
          count: waiting ? `${n}${waiting.hasMore ? "+" : ""}` : undefined,
        },
      ]}
    />
  );
  return (
    <DashboardLayout>
      <DashboardNavbar />
      <PageTop desc="Ẩn, ghim hoặc xoá bài trên Bảng tin và xử lý báo cáo người dùng gửi." />
      <div className="kit-stack">
        {tab === "posts" ? <PostsTab switcher={switcher} /> : <ReportsTab switcher={switcher} />}
      </div>
      <Footer />
    </DashboardLayout>
  );
}
