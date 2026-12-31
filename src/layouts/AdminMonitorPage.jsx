// Ai đang mở web, app ngay lúc này. Số liệu cập nhật qua socket presence:watch.
/* eslint-disable react/prop-types */
import { useEffect, useState } from "react";

import {
  Alert,
  Avatar,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
} from "dreamspos/ui";
import {
  Empty,
  Facts,
  FilterBar,
  Fold,
  PageTop,
  SearchBox,
  Section,
  Stats,
  Tag,
  fmtDateTime,
  fmtNumber,
  fmtRelative,
} from "dreamspos/kit";
import {
  useGetPresenceSummaryQuery,
  useListPresenceUsersQuery,
  useLazySearchPresenceUsersQuery,
  useLazyGetPresenceOfUserQuery,
} from "slices/adminStatsApiSlice";
import { useSocket } from "context/SocketContext";
import DashboardLayout from "examples/LayoutContainers/DashboardLayout";
import DashboardNavbar from "examples/Navbars/DashboardNavbar";
import Footer from "examples/Footer";
import { LoadError, Loading, errText } from "./settings/parts";

const CLIENTS = [
  ["web", "Website"],
  ["app", "App điện thoại"],
  ["referee", "Trọng tài"],
  ["admin", "Trang quản trị"],
];
const nameOf = (u) => u.nickname || u.name || u.fullName || u.email || "Chưa có tên";
const placesOf = (byClient = {}) => CLIENTS.filter(([k]) => byClient?.[k]).map(([, label]) => label);
const pad = (n) => String(n).padStart(2, "0");
const clock = (v) => {
  const d = v ? new Date(v) : null;
  return d && !Number.isNaN(d.getTime())
    ? `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
    : "";
};

export default function AdminMonitorPage() {
  const socket = useSocket();
  const { data: initial, isFetching, error, refetch } = useGetPresenceSummaryQuery();
  const [summary, setSummary] = useState(initial);
  const listQ = useListPresenceUsersQuery();
  const refetchList = listQ.refetch;

  const [q, setQ] = useState("");
  const [triggerSearch, searchQ] = useLazySearchPresenceUsersQuery();

  const [selectedUser, setSelectedUser] = useState(null);
  const [fetchUserPresence, presenceQ] = useLazyGetPresenceOfUserQuery();
  const [socketOn, setSocketOn] = useState(!!socket?.connected);

  useEffect(() => {
    if (initial) setSummary(initial);
  }, [initial]);

  useEffect(() => {
    if (!socket) return undefined;
    const handleConnect = () => setSocketOn(true);
    const handleDisconnect = () => setSocketOn(false);
    const handleUpdate = (payload) => {
      setSummary(payload);
      refetchList();
      if (selectedUser?._id) fetchUserPresence(selectedUser._id);
    };
    try {
      socket.on("connect", handleConnect);
      socket.on("disconnect", handleDisconnect);
      socket.on("presence:update", handleUpdate);
      socket.emit("presence:watch");
    } catch (_) {
      // socket chưa sẵn sàng, số liệu vẫn lấy được bằng nút Tải lại
    }
    return () => {
      try {
        socket.off("connect", handleConnect);
        socket.off("disconnect", handleDisconnect);
        socket.off("presence:update", handleUpdate);
      } catch (_) {
        // bỏ qua
      }
    };
  }, [socket, selectedUser, fetchUserPresence, refetchList]);

  const term = q.trim();
  const searching = term.length >= 2;
  useEffect(() => {
    const t = setTimeout(() => {
      if (term.length >= 2) triggerSearch(term);
    }, 300);
    return () => clearTimeout(t);
  }, [term, triggerSearch]);

  const byClient = summary?.byClient ?? {};
  const from = searching ? searchQ : listQ;
  const users = from.data?.items || [];
  const waiting = searching
    ? searchQ.isFetching || searchQ.originalArgs !== term
    : listQ.isLoading;
  const reload = () => {
    refetch();
    refetchList();
  };
  const openUser = (u) => {
    setSelectedUser(u);
    fetchUserPresence(u._id);
  };

  const presence =
    presenceQ.originalArgs === selectedUser?._id && !presenceQ.isError ? presenceQ.data : null;

  return (
    <DashboardLayout>
      <DashboardNavbar />
      <PageTop
        desc="Số người đang mở web và app ngay lúc này. Bấm vào một người để xem họ đang ở đâu."
        actions={
          <>
            <Tag tone={socketOn ? "good" : "warn"}>
              {socketOn ? "Đang cập nhật trực tiếp" : "Mất cập nhật trực tiếp"}
            </Tag>
            <Button
              variant="outlined"
              color="inherit"
              onClick={reload}
              disabled={isFetching || listQ.isFetching}
            >
              Tải lại
            </Button>
          </>
        }
      />
      <div className="kit-stack ht">
        {error ? (
          <Alert severity="error">
            Chưa tải được số người đang trực tuyến. {errText(error)} Bấm Tải lại để thử lần nữa.
          </Alert>
        ) : null}
        <Stats
          items={[
            {
              label: "Đang trực tuyến",
              value: summary ? fmtNumber(summary.total) : "…",
              note: summary?.ts ? `Lúc ${clock(summary.ts)}` : undefined,
            },
            ...CLIENTS.map(([k, label]) => ({
              label,
              value: summary ? fmtNumber(byClient[k]) : "…",
            })),
          ]}
        />
        <Section
          title={searching ? "Kết quả tìm" : "Đang trực tuyến"}
          desc={
            searching
              ? "Gồm cả người không trực tuyến."
              : "Một người mở cùng lúc nhiều nơi được đếm ở mỗi nơi, nhưng chỉ tính một trong tổng số."
          }
          flush
        >
          <div className="ht-bar">
            <FilterBar>
              <SearchBox
                value={q}
                onChange={setQ}
                placeholder="Tên, email, số điện thoại, biệt danh"
              />
              {q && !searching ? <span className="kit-sub">Nhập ít nhất 2 ký tự.</span> : null}
            </FilterBar>
          </div>
          {waiting ? (
            <div className="ht-bar">
              <Loading rows={5} />
            </div>
          ) : from.isError ? (
            <LoadError
              title="Chưa tải được danh sách"
              error={from.error}
              onRetry={() => (searching ? triggerSearch(term) : refetchList())}
              busy={from.isFetching}
            />
          ) : !users.length ? (
            <Empty
              icon="group"
              title={searching ? "Không tìm thấy ai" : "Chưa có ai trực tuyến"}
              text={
                searching
                  ? "Thử tên khác hoặc số điện thoại."
                  : "Người dùng đăng nhập và mở web hoặc app sẽ hiện ở đây."
              }
            />
          ) : (
            <div className="kit-list">
              {users.map((u) => (
                <button
                  type="button"
                  className="kit-item ht-person"
                  key={u._id}
                  onClick={() => openUser(u)}
                >
                  <Avatar src={u.avatar} sx={{ width: 36, height: 36 }}>
                    {nameOf(u).slice(0, 1).toUpperCase()}
                  </Avatar>
                  <span className="ht-two">
                    <strong>{nameOf(u)}</strong>
                    <small>
                      {u.online
                        ? placesOf(u.byClient).join(", ") || "Đang mở"
                        : `Lần cuối ${fmtRelative(u.lastSeen, "chưa rõ")}`}
                    </small>
                  </span>
                  <Tag tone={u.online ? "good" : "default"}>
                    {u.online ? "Trực tuyến" : "Đã thoát"}
                  </Tag>
                </button>
              ))}
            </div>
          )}
        </Section>
      </div>
      <PersonDialog
        user={selectedUser}
        presence={presence}
        loading={presenceQ.isFetching && !presence}
        failed={presenceQ.isError}
        onClose={() => setSelectedUser(null)}
      />
      <Footer />
    </DashboardLayout>
  );
}

function PersonDialog({ user, presence, loading, failed, onClose }) {
  const places = placesOf(presence?.byClient);
  return (
    <Dialog open={Boolean(user)} onClose={onClose} maxWidth="xs" fullWidth>
      <DialogTitle>{user ? nameOf(user) : ""}</DialogTitle>
      <DialogContent className="ht">
        {user ? (
          <>
            {failed ? (
              <Alert severity="error">Chưa đọc được trạng thái của người này. Thử lại sau.</Alert>
            ) : loading ? (
              <Loading rows={2} />
            ) : (
              <Facts
                rows={[
                  [
                    "Trạng thái",
                    <Tag key="s" tone={presence?.online ? "good" : "default"}>
                      {presence?.online ? "Trực tuyến" : "Đã thoát"}
                    </Tag>,
                  ],
                  ["Đang mở", places.length ? places.join(", ") : "Không mở ở đâu"],
                  ["Hoạt động lần cuối", fmtDateTime(presence?.lastSeen, "Chưa rõ")],
                  ["Liên hệ", user.email || user.phone || "Chưa có"],
                ]}
              />
            )}
            <div className="ht-sect">
              <Fold title="Mã người dùng">
                <p className="ht-mono">{user._id}</p>
              </Fold>
            </div>
          </>
        ) : null}
      </DialogContent>
      <DialogActions>
        <Button variant="outlined" color="inherit" onClick={onClose}>
          Đóng
        </Button>
      </DialogActions>
    </Dialog>
  );
}
