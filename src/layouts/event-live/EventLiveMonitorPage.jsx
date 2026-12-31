/* eslint-disable react/prop-types */
// Bình luận và người xem của buổi phát sự kiện, cập nhật trực tiếp
import { useEffect, useState } from "react";
import Icon from "@mui/material/Icon";
import { toast } from "react-toastify";
import { Avatar, LinearProgress, Pagination } from "dreamspos/ui";
import {
  Empty,
  PageTop,
  Section,
  Segments,
  Stats,
  Tag,
  confirmDialog,
  fmtDateTime,
  fmtDuration,
  fmtNumber,
} from "dreamspos/kit";
import DashboardLayout from "examples/LayoutContainers/DashboardLayout";
import DashboardNavbar from "examples/Navbars/DashboardNavbar";
import Footer from "examples/Footer";
import {
  useGetEventLiveCommentsQuery,
  useDeleteEventLiveCommentMutation,
  useGetEventLiveCommentStatsQuery,
  useGetEventLiveViewerHistoryQuery,
} from "slices/eventLiveAdminApiSlice";
import { useSocket } from "context/SocketContext";
import { LoadError, LoadingRows, errText } from "../liveShared";

const PLATFORM = { web: "Trình duyệt", ios: "iPhone, iPad", android: "Android" };
const platformOf = (p) => PLATFORM[p] || "Chưa rõ thiết bị";
const nameOf = (u) => u?.nickName || u?.nickname || u?.fullName || u?.name || "Ẩn danh";

function Face({ user, size = 36 }) {
  return (
    <Avatar src={user?.avatar} alt="" sx={{ width: size, height: size, fontSize: size * 0.42 }}>
      {nameOf(user)[0].toUpperCase()}
    </Avatar>
  );
}

function Comments() {
  const socket = useSocket();
  const { data: stats } = useGetEventLiveCommentStatsQuery(7);
  const { data: initial, error, refetch } = useGetEventLiveCommentsQuery({ limit: 100 });
  const [deleteComment] = useDeleteEventLiveCommentMutation();
  const [comments, setComments] = useState([]);

  useEffect(() => {
    if (initial?.comments) setComments(initial.comments);
  }, [initial]);

  useEffect(() => {
    if (!socket) return undefined;
    socket.emit("event-live:chat:subscribe");
    const onNew = (c) => {
      setComments((prev) => {
        if (prev.some((x) => x._id === c._id)) return prev;
        return [...prev, c].slice(-200); // giữ 200 bình luận gần nhất
      });
    };
    const onDeleted = ({ _id }) => setComments((prev) => prev.filter((c) => c._id !== _id));
    socket.on("event-live:comment:new", onNew);
    socket.on("event-live:comment:deleted", onDeleted);
    return () => {
      socket.emit("event-live:chat:unsubscribe");
      socket.off("event-live:comment:new", onNew);
      socket.off("event-live:comment:deleted", onDeleted);
    };
  }, [socket]);

  const handleDelete = async (c) => {
    const ok = await confirmDialog({
      title: "Xoá bình luận này?",
      text: `"${c.content}" của ${nameOf(c.user)} sẽ biến mất khỏi buổi phát với mọi người xem.`,
      confirm: "Xoá bình luận",
      danger: true,
    });
    if (!ok) return;
    try {
      await deleteComment(c._id).unwrap();
      toast.success("Đã xoá bình luận");
    } catch (e) {
      toast.error(errText(e, "Chưa xoá được bình luận"));
    }
  };

  let body;
  if (error && !initial) {
    body = (
      <div className="kit-card-body">
        <LoadError error={error} what="bình luận" onRetry={refetch} />
      </div>
    );
  } else if (!initial) {
    body = <LoadingRows />;
  } else if (!comments.length) {
    body = (
      <Empty
        icon="chat"
        title="Chưa có bình luận nào"
        text="Bình luận của người xem sẽ tự hiện ở đây khi có buổi phát."
      />
    );
  } else {
    body = (
      <ul className="kit-list lv-scroll">
        {[...comments].reverse().map((c) => (
          <li className="kit-item lv-chat" key={c._id}>
            <Face user={c.user} />
            <div>
              <span className="kit-item-name">{nameOf(c.user)}</span>{" "}
              <span className="kit-sub">
                {fmtDateTime(c.createdAt)}
                {PLATFORM[c.platform] ? `, ${PLATFORM[c.platform]}` : ""}
              </span>
              <p>{c.content}</p>
            </div>
            <button
              type="button"
              className="kit-icon"
              title="Xoá bình luận"
              aria-label={`Xoá bình luận của ${nameOf(c.user)}`}
              onClick={() => handleDelete(c)}
            >
              <Icon>delete_outline</Icon>
            </button>
          </li>
        ))}
      </ul>
    );
  }

  return (
    <>
      {stats ? (
        <Stats
          items={[
            { label: "Bình luận 7 ngày qua", value: fmtNumber(stats.total) },
            { label: "Đang hiện", value: fmtNumber(stats.active) },
            { label: "Đã xoá", value: fmtNumber(stats.deleted) },
          ]}
        />
      ) : null}
      <Section title="Bình luận mới nhất" desc="Bình luận mới tự hiện lên đầu danh sách." flush>
        {body}
      </Section>
    </>
  );
}

function Viewers() {
  const socket = useSocket();
  const [viewers, setViewers] = useState({ total: 0, viewers: [], peakToday: 0 });
  const [page, setPage] = useState(1);
  const { data, isFetching, error, refetch } = useGetEventLiveViewerHistoryQuery({
    days: 7,
    page,
    limit: 30,
  });

  useEffect(() => {
    if (!socket) return undefined;
    socket.emit("event-live:viewers:watch");
    const onUpdate = (d) => setViewers(d);
    socket.on("event-live:viewers:update", onUpdate);
    return () => {
      socket.emit("event-live:viewers:unwatch");
      socket.off("event-live:viewers:update", onUpdate);
    };
  }, [socket]);

  const analytics = data?.analytics || {};
  const sessions = data?.sessions || [];

  let body;
  if (error && !data) {
    body = (
      <div className="kit-card-body">
        <LoadError error={error} what="lịch sử xem" onRetry={refetch} />
      </div>
    );
  } else if (!data) {
    body = <LoadingRows />;
  } else if (!sessions.length) {
    body = (
      <Empty icon="visibility" title="7 ngày qua chưa có lượt xem" text="Mỗi lần mở buổi phát tính là một lượt." />
    );
  } else {
    body = (
      <>
        {isFetching ? <LinearProgress /> : null}
        <table className="kit-table">
          <thead>
            <tr>
              <th>Người xem</th>
              <th>Thiết bị</th>
              <th>Vào lúc</th>
              <th>Rời lúc</th>
              <th className="kit-end">Đã xem</th>
            </tr>
          </thead>
          <tbody>
            {sessions.map((s) => (
              <tr key={s._id}>
                <td>
                  <div className="kit-row" style={{ flexWrap: "nowrap" }}>
                    <Face user={s.user} size={28} />
                    <span className="lv-name">{nameOf(s.user)}</span>
                  </div>
                </td>
                <td>{platformOf(s.platform)}</td>
                <td className="kit-num" style={{ whiteSpace: "nowrap" }}>
                  {fmtDateTime(s.joinedAt)}
                </td>
                <td className="kit-num" style={{ whiteSpace: "nowrap" }}>
                  {s.leftAt ? fmtDateTime(s.leftAt) : <Tag tone="good">Đang xem</Tag>}
                </td>
                <td className="kit-end kit-num" style={{ whiteSpace: "nowrap" }}>
                  {s.durationSec > 0 ? fmtDuration(s.durationSec) : "—"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {(data?.totalPages || 0) > 1 ? (
          <div className="kit-pager">
            <span>
              Trang {page} trong {data.totalPages}
            </span>
            <Pagination
              color="primary"
              count={data.totalPages}
              page={page}
              onChange={(_, p) => setPage(p)}
            />
          </div>
        ) : null}
      </>
    );
  }

  return (
    <>
      <Stats
        items={[
          { label: "Đang xem", value: fmtNumber(viewers.total), tone: viewers.total ? "good" : undefined },
          { label: "Đông nhất hôm nay", value: fmtNumber(viewers.peakToday) },
          { label: "Lượt xem 7 ngày qua", value: fmtNumber(analytics.totalSessions) },
          { label: "Số người xem", value: fmtNumber(analytics.uniqueUsers), note: "Mỗi người tính một lần" },
          {
            label: "Xem trung bình",
            value: analytics.avgDurationSec > 0 ? fmtDuration(analytics.avgDurationSec) : "—",
          },
        ]}
      />
      {viewers.total > 0 ? (
        <Section title="Đang xem ngay lúc này">
          <div className="lv-people">
            {viewers.viewers?.map((u) => (
              <span key={u._id}>
                <Face user={u} size={24} />
                {nameOf(u)}
              </span>
            ))}
          </div>
        </Section>
      ) : null}
      <Section title="Lượt xem 7 ngày qua" flush>
        {body}
      </Section>
    </>
  );
}

export default function EventLiveMonitorPage() {
  const [tab, setTab] = useState("comments");
  return (
    <DashboardLayout>
      <DashboardNavbar />
      <PageTop desc="Người xem đang nói gì và có bao nhiêu người xem buổi phát sự kiện trên PickleTour. Số liệu tự cập nhật." />
      <div className="kit-stack">
        <div>
          <Segments
            label="Chọn phần cần xem"
            value={tab}
            onChange={setTab}
            options={[
              { value: "comments", label: "Bình luận" },
              { value: "viewers", label: "Người xem" },
            ]}
          />
        </div>
        {tab === "comments" ? <Comments /> : <Viewers />}
      </div>
      <Footer />
    </DashboardLayout>
  );
}
