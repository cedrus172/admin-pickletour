/* eslint-disable react/prop-types */
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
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
  Empty,
  Facts,
  FilterBar,
  Fold,
  MATCH_STATUS,
  MoreMenu,
  PageTop,
  SearchBox,
  Section,
  Segments,
  Stats,
  Tag,
  confirmDialog,
  fmtDateTime,
  fmtDuration,
  fmtRelative,
  statusOf,
} from "dreamspos/kit";
import DashboardLayout from "examples/LayoutContainers/DashboardLayout";
import DashboardNavbar from "examples/Navbars/DashboardNavbar";
import Footer from "examples/Footer";
import { useSocket } from "context/SocketContext";
import {
  useGetFbPageMonitorQuery,
  useCheckOneFbTokenMutation,
  useProbeFbPageLiveStateMutation,
  useCheckAllFbTokensMutation,
  useMarkNeedsReauthMutation,
  useClearBusyFlagMutation,
  useDisableFbTokenMutation,
  useEnableFbTokenMutation,
} from "slices/fbTokensApiSlice";
import {
  fbLink,
  Health,
  LoadError,
  LoadingRows,
  OutLink,
  copyText,
  errText,
  viFb,
} from "./liveShared";

const PAGE_SIZE = 25;

// Trang đang làm gì. note: câu giải thích thay cho câu tiếng Anh máy chủ gửi kèm
const STATE = {
  LIVE: { label: "Đang phát", tone: "info", note: "Đang có máy phát trận lên trang này." },
  COOLING_DOWN: {
    label: "Đang nghỉ",
    tone: "default",
    note: "Vừa phát xong, chờ một lát rồi dùng lại được.",
  },
  BUSY: {
    label: "Bận bất thường",
    tone: "warn",
    note: "Bị đánh dấu bận nhưng không có máy nào đang phát. Bấm Hỏi Facebook, nếu trang không phát thì bỏ trạng thái bận.",
  },
  NEEDS_REAUTH: {
    label: "Cần đăng nhập lại",
    tone: "bad",
    note: "Không phát được cho tới khi thêm lại mã của tài khoản quản lý trang.",
  },
  ATTENTION: {
    label: "Cần kiểm tra",
    tone: "warn",
    note: "Lần kiểm tra gần nhất có cảnh báo về kết nối hoặc quyền.",
  },
  IDLE: { label: "Sẵn sàng", tone: "good", note: "Đang rảnh, dùng được ngay." },
  DISABLED: { label: "Đang tắt", tone: "default", note: "Hệ thống không tự chọn trang này." },
};
const FILTERS = [
  ["ALL", "Tất cả"],
  ["LIVE", "Đang phát"],
  ["COOLING_DOWN", "Đang nghỉ"],
  ["BUSY", "Bận bất thường"],
  ["NEEDS_REAUTH", "Cần đăng nhập lại"],
  ["ATTENTION", "Cần kiểm tra"],
  ["IDLE", "Sẵn sàng"],
  ["DISABLED", "Đang tắt"],
];

const targetTitle = (t) =>
  t?.participantsLabel || String(t?.label || "").replace(/^(User match|Match)\b/, "Trận");

function Target({ target }) {
  if (!target) return null;
  return (
    <>
      <div className="lv-name">{targetTitle(target) || "Trận chưa rõ tên"}</div>
      {target.competitionLabel ? <div className="kit-sub">{target.competitionLabel}</div> : null}
      <div className="kit-sub">
        {target.code ? `Trận ${target.code}` : "Chưa có mã trận"}
        {target.status ? `, ${statusOf(MATCH_STATUS, target.status).label.toLowerCase()}` : ""}
      </div>
    </>
  );
}

function Row({ row, busy, onProbe, actions }) {
  const st = STATE[row.monitorState?.code] || {
    label: row.monitorState?.label || "Chưa rõ",
    tone: "default",
    note: row.monitorState?.note,
  };
  const link = fbLink(row.localStatusCode || "UNKNOWN");
  const lease = row.latestLease;
  const target = lease?.target || row.busyTarget;
  const name = row.pageName || "Trang chưa có tên";
  return (
    <li className="kit-item lv-row4" style={row.disabled ? { opacity: 0.7 } : undefined}>
      <div>
        <a
          className="kit-item-name"
          href={`https://facebook.com/${row.pageId}`}
          target="_blank"
          rel="noopener noreferrer"
        >
          {name}
        </a>
        <div className="kit-sub">
          Kết nối: {link.label.toLowerCase()}
          {row.lastCheckedAt ? `, kiểm tra ${fmtRelative(row.lastCheckedAt)}` : ""}
        </div>
      </div>
      <div>
        <div className="lv-tags">
          <Tag tone={st.tone}>{st.label}</Tag>
          {row.activeLeaseCount > 1 ? (
            <Tag tone="warn">{row.activeLeaseCount} máy cùng giữ trang</Tag>
          ) : null}
        </div>
        <div className="kit-sub">
          {row.releasePending
            ? `Dùng lại được sau ${fmtDuration(Math.ceil((row.releasePending.remainingMs || 0) / 1000))}.`
            : st.note}
        </div>
      </div>
      <div>
        {target ? <Target target={target} /> : null}
        {lease ? (
          <div className="kit-sub">
            {target ? "" : "Chưa rõ trận. "}
            Máy phát báo tin {fmtRelative(lease.lastHeartbeatAt)}
          </div>
        ) : null}
        {row.isBusy ? (
          <div className="kit-sub">
            {target ? "" : "Không rõ trận nào. "}
            Bận từ {fmtRelative(row.busySince)}
          </div>
        ) : null}
        {!target && !lease && !row.isBusy ? <span className="kit-sub">Không phát trận nào</span> : null}
      </div>
      <div className="lv-do">
        <Button size="small" variant="outlined" color="inherit" disabled={busy} onClick={() => onProbe(row)}>
          Hỏi Facebook
        </Button>
        <MoreMenu label={`Thao tác khác với ${name}`} items={actions(row)} />
      </div>
    </li>
  );
}

const FB_LIVE_STATUS = {
  LIVE: { label: "Đang phát", tone: "info" },
  LIVE_NOW: { label: "Đang phát", tone: "info" },
  UNPUBLISHED: { label: "Chưa công khai", tone: "default" },
  SCHEDULED_UNPUBLISHED: { label: "Đã hẹn giờ", tone: "default" },
  SCHEDULED_LIVE: { label: "Đã hẹn giờ", tone: "default" },
};
function LiveList({ title, items, empty }) {
  return (
    <div>
      <div className="lv-name">
        {title} ({items.length})
      </div>
      {items.length ? (
        <ul className="lv-notes">
          {items.map((it) => {
            // Không hiện địa chỉ đẩy hình (secure_stream_url) vì trong đó có khoá phát
            return (
              <li key={it.id}>
                {it.title || "Buổi phát chưa có tiêu đề"}{" "}
                <Tag>{statusOf(FB_LIVE_STATUS, it.status).label}</Tag>{" "}
                {it.permalink_url ? (
                  <OutLink
                    href={
                      it.permalink_url.startsWith("/")
                        ? `https://www.facebook.com${it.permalink_url}`
                        : it.permalink_url
                    }
                  >
                    Mở
                  </OutLink>
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="kit-sub" style={{ margin: 0 }}>
          {empty}
        </p>
      )}
    </div>
  );
}

const CLOSED = { open: false, row: null, data: null, loading: false, error: "" };

function ProbeDialog({ dlg, onClose, onAgain, onClearBusy }) {
  const { row, data, loading, error } = dlg;
  let body;
  if (loading) {
    body = (
      <>
        <p>Đang hỏi Facebook…</p>
        <LinearProgress />
      </>
    );
  } else if (error) {
    body = <Alert severity="error">Chưa hỏi được Facebook. {viFb(error)}</Alert>;
  } else if (!data) {
    body = <Alert severity="warning">Chưa có kết quả.</Alert>;
  } else {
    body = (
      <div className="kit-stack">
        <Health
          tone={data.busy ? "info" : "good"}
          title={data.busy ? "Trang đang có buổi phát trên Facebook" : "Trang đang rảnh trên Facebook"}
          text={
            !data.busy && row?.isBusy
              ? "Hệ thống vẫn đánh dấu trang bận. Có thể bỏ trạng thái bận để dùng lại."
              : `Hỏi ${fmtRelative(data.checkedAt)}.`
          }
        />
        <LiveList title="Đang phát" items={data.liveNow || []} empty="Không có buổi phát nào." />
        <LiveList
          title="Đã tạo, chưa phát"
          items={data.prepared || []}
          empty="Không có buổi phát nào chờ sẵn."
        />
      </div>
    );
  }
  return (
    <Dialog open={dlg.open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>Facebook nói gì về {row?.pageName || row?.pageId}</DialogTitle>
      <DialogContent>{body}</DialogContent>
      <DialogActions>
        {data && !data.busy && row?.isBusy ? (
          <Button
            variant="outlined"
            color="error"
            onClick={() => {
              onClose();
              onClearBusy(row);
            }}
          >
            Bỏ trạng thái bận
          </Button>
        ) : null}
        {row ? (
          <Button variant="outlined" color="inherit" disabled={loading} onClick={() => onAgain(row)}>
            Hỏi lại
          </Button>
        ) : null}
        <Button variant="contained" onClick={onClose}>
          Đóng
        </Button>
      </DialogActions>
    </Dialog>
  );
}

function DetailDialog({ row, onClose }) {
  const lease = row?.latestLease;
  return (
    <Dialog open={Boolean(row)} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>{row?.pageName || "Trang chưa có tên"}</DialogTitle>
      <DialogContent>
        {row ? (
          <Facts
            rows={[
              ["Mã trang", row.pageId],
              ["Nhóm nội dung", row.category || "Chưa rõ"],
              ["Kiểm tra kết nối lần cuối", fmtDateTime(row.lastCheckedAt, "Chưa kiểm tra")],
              ["Lỗi gần nhất", viFb(row.lastError) || "Không có"],
              ["Bận từ", row.isBusy ? fmtDateTime(row.busySince) : "Không bận"],
              row.busyLiveVideoId ? ["Mã video đang giữ trang", row.busyLiveVideoId] : null,
              lease
                ? ["Loại trận", lease.target?.matchKind === "userMatch" ? "Trận tự do" : "Trận của giải"]
                : null,
              lease ? ["Mã máy phát", lease.clientSessionId || "Chưa rõ"] : null,
              lease ? ["Máy phát báo tin lần cuối", fmtDateTime(lease.lastHeartbeatAt)] : null,
              lease ? ["Tự thu lại trang lúc", fmtDateTime(lease.expiresAt)] : null,
              row.releasePending ? ["Dùng lại được lúc", fmtDateTime(row.releasePending.dueAt)] : null,
              ["Việc tài khoản được làm trên trang", (row.tasks || []).join(", ") || "Chưa rõ"],
            ]}
          />
        ) : null}
      </DialogContent>
      <DialogActions>
        <Button variant="outlined" color="inherit" onClick={() => copyText(row?.pageId)}>
          Chép mã trang
        </Button>
        <Button variant="contained" onClick={onClose}>
          Đóng
        </Button>
      </DialogActions>
    </Dialog>
  );
}

export default function FbPageMonitorPage() {
  const socket = useSocket();
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState("ALL");
  const [page, setPage] = useState(1);
  const [socketOn, setSocketOn] = useState(Boolean(socket?.connected));
  const [probe, setProbe] = useState(CLOSED);
  const [detail, setDetail] = useState(null);

  const { data: initialSnapshot, isFetching, isError, error, refetch } = useGetFbPageMonitorQuery();
  const [snapshot, setSnapshot] = useState(initialSnapshot);

  const [checkOne, { isLoading: checkingOne }] = useCheckOneFbTokenMutation();
  const [probeLive, { isLoading: probingLive }] = useProbeFbPageLiveStateMutation();
  const [checkAll, { isLoading: checkingAll }] = useCheckAllFbTokensMutation();
  const [markReauth, { isLoading: markingReauth }] = useMarkNeedsReauthMutation();
  const [clearBusy, { isLoading: clearingBusy }] = useClearBusyFlagMutation();
  const [disablePage, { isLoading: disabling }] = useDisableFbTokenMutation();
  const [enablePage, { isLoading: enabling }] = useEnableFbTokenMutation();

  useEffect(() => {
    if (initialSnapshot) setSnapshot(initialSnapshot);
  }, [initialSnapshot]);
  useEffect(() => setPage(1), [q, filter]);

  useEffect(() => {
    if (!socket) return undefined;

    const handleConnect = () => {
      setSocketOn(true);
      try {
        socket.emit("fb-pages:watch");
      } catch (_) {}
      void refetch();
    };
    const handleDisconnect = () => setSocketOn(false);
    const handleUpdate = (payload) => setSnapshot(payload);

    try {
      socket.on("connect", handleConnect);
      socket.on("disconnect", handleDisconnect);
      socket.on("fb-pages:update", handleUpdate);
      if (socket.connected) {
        handleConnect();
      }
    } catch (_) {}

    return () => {
      try {
        socket.emit("fb-pages:unwatch");
        socket.off("connect", handleConnect);
        socket.off("disconnect", handleDisconnect);
        socket.off("fb-pages:update", handleUpdate);
      } catch (_) {}
    };
  }, [socket, refetch]);

  const rows = snapshot?.rows || [];
  const summary = snapshot?.summary || {};
  const meta = snapshot?.meta || {};
  const busy =
    isFetching ||
    checkingOne ||
    probingLive ||
    checkingAll ||
    markingReauth ||
    clearingBusy ||
    disabling ||
    enabling;

  const run = useCallback(
    async (call, done, fail) => {
      try {
        const res = await call().unwrap();
        toast.success(typeof done === "function" ? done(res) : done);
        if (!socket?.connected) await refetch();
      } catch (e) {
        toast.error(viFb(errText(e, fail)));
      }
    },
    [refetch, socket]
  );

  const handleProbe = async (row) => {
    setProbe({ open: true, row, data: null, loading: true, error: "" });
    try {
      const data = await probeLive(row._id).unwrap();
      setProbe({ open: true, row, data, loading: false, error: "" });
    } catch (e) {
      setProbe({ open: true, row, data: null, loading: false, error: errText(e, String(e)) });
    }
  };
  const nameOf = (row) => row.pageName || row.pageId;
  const handleClearBusy = async (row) => {
    const ok = await confirmDialog({
      title: "Bỏ trạng thái bận?",
      text: `Chỉ làm khi chắc chắn "${nameOf(row)}" không còn phát. Nếu đang phát thật, trận khác có thể chen vào cùng trang.`,
      confirm: "Bỏ trạng thái bận",
      danger: true,
    });
    if (ok) run(() => clearBusy(row._id), "Trang đã rảnh trở lại", "Chưa bỏ được trạng thái bận");
  };
  const handleMark = async (row) => {
    const ok = await confirmDialog({
      title: "Đánh dấu cần đăng nhập lại?",
      text: `"${nameOf(row)}" sẽ bị coi là hỏng kết nối và không được chọn để phát cho tới khi kết nối lại.`,
      confirm: "Đánh dấu",
      danger: true,
    });
    if (ok) run(() => markReauth(row._id), "Đã đánh dấu cần đăng nhập lại", "Chưa đánh dấu được");
  };
  const handleDisable = async (row) => {
    const ok = await confirmDialog({
      title: "Tắt trang này?",
      text: `Hệ thống sẽ không tự chọn "${nameOf(row)}" để phát trận nữa. Bật lại được bất cứ lúc nào.`,
      confirm: "Tắt trang",
    });
    if (ok) run(() => disablePage(row._id), "Đã tắt trang", "Chưa tắt được trang");
  };

  const actions = (row) => [
    { label: "Xem chi tiết", icon: "info", onClick: () => setDetail(row) },
    {
      label: "Kiểm tra kết nối",
      hint: "Thử mã kết nối và quyền phát",
      icon: "refresh",
      disabled: busy,
      onClick: () =>
        run(
          () => checkOne(row._id),
          (res) => `Kết quả: ${fbLink(res?.status?.code || "UNKNOWN").label.toLowerCase()}`,
          "Chưa kiểm tra được"
        ),
    },
    {
      label: "Mở trang trên Facebook",
      icon: "open_in_new",
      onClick: () => window.open(`https://facebook.com/${row.pageId}`, "_blank", "noopener"),
    },
    "-",
    row.isBusy
      ? {
          label: "Bỏ trạng thái bận",
          hint: "Khi trang bị kẹt dù không còn phát",
          icon: "link_off",
          disabled: busy,
          onClick: () => handleClearBusy(row),
        }
      : null,
    row.disabled
      ? {
          label: "Bật trang",
          hint: "Cho hệ thống dùng trang này để phát",
          icon: "toggle_on",
          disabled: busy,
          onClick: () => run(() => enablePage(row._id), "Đã bật trang", "Chưa bật được trang"),
        }
      : {
          label: "Tắt trang",
          hint: "Hệ thống không tự chọn trang này nữa",
          icon: "toggle_off",
          disabled: busy,
          onClick: () => handleDisable(row),
        },
    {
      label: "Đánh dấu cần đăng nhập lại",
      icon: "report",
      danger: true,
      disabled: busy,
      onClick: () => handleMark(row),
    },
  ];

  const filteredRows = useMemo(() => {
    const keyword = q.trim().toLowerCase();
    return rows.filter((row) => {
      if (filter !== "ALL" && row.monitorState?.code !== filter) return false;
      if (!keyword) return true;
      const haystack = [
        row.pageName,
        row.pageId,
        row.category,
        row.localStatusCode,
        fbLink(row.localStatusCode).label,
        row.monitorState?.code,
        STATE[row.monitorState?.code]?.label,
        ...[row.busyTarget, row.latestLease?.target].flatMap((t) => [
          t?.label,
          t?.participantsLabel,
          t?.competitionLabel,
          t?.tournamentName,
          t?.bracketName,
          t?.courtLabel,
          t?.code,
        ]),
        row.busyLiveVideoId,
        row.releasePending?.reason,
        ...(row.tasks || []),
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return haystack.includes(keyword);
    });
  }, [rows, q, filter]);

  const counts = useMemo(() => {
    const c = { ALL: rows.length };
    rows.forEach((r) => {
      const k = r.monitorState?.code;
      c[k] = (c[k] || 0) + 1;
    });
    return c;
  }, [rows]);

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / PAGE_SIZE));
  const at = Math.min(page, totalPages);
  const view = filteredRows.slice((at - 1) * PAGE_SIZE, at * PAGE_SIZE);
  const filtering = Boolean(q || filter !== "ALL");
  const clear = () => {
    setQ("");
    setFilter("ALL");
  };

  let health = null;
  if (snapshot && rows.length) {
    const reauth = summary.needsReauthPages || 0;
    const odd = (counts.BUSY || 0) + (counts.ATTENTION || 0);
    const free = summary.healthyPages || 0;
    const usable = `${free} trang sẵn sàng phát ngay.`;
    if (reauth || !free) {
      health = (
        <Health
          tone="bad"
          title={
            free ? `${reauth} trang cần đăng nhập lại Facebook` : "Không còn trang nào sẵn sàng để phát"
          }
          text={
            free
              ? usable
              : `${reauth} trang cần đăng nhập lại, ${odd} trang cần kiểm tra. Bấm Kiểm tra tất cả trước, rồi xử lý từng trang.`
          }
          action={
            reauth ? (
              <Button component={Link} to="/admin/fb-boot-tokens" variant="outlined" color="inherit">
                Mở Tài khoản Facebook gốc
              </Button>
            ) : null
          }
        />
      );
    } else if (odd) {
      health = <Health tone="warn" title={`${odd} trang cần kiểm tra`} text={usable} />;
    } else {
      health = <Health tone="good" title="Các trang đều hoạt động bình thường" text={usable} />;
    }
  }

  let body;
  if (!snapshot && isError) {
    body = (
      <div className="kit-card-body">
        <LoadError error={error} what="tình trạng các trang" onRetry={refetch} />
      </div>
    );
  } else if (!snapshot) {
    body = <LoadingRows />;
  } else if (!filteredRows.length) {
    body = filtering ? (
      <Empty
        icon="search_off"
        title="Không có trang nào khớp"
        text="Thử gõ ngắn hơn hoặc chọn trạng thái khác."
        action={
          <Button variant="outlined" onClick={clear}>
            Xoá lọc
          </Button>
        }
      />
    ) : (
      <Empty
        icon="link_off"
        title="Chưa có trang Facebook nào"
        text="Thêm tài khoản quản lý trang, hệ thống sẽ tự lấy danh sách trang."
        action={
          <Button component={Link} to="/admin/fb-boot-tokens" variant="outlined">
            Thêm tài khoản Facebook
          </Button>
        }
      />
    );
  } else {
    body = (
      <>
        <ul className="kit-list">
          {view.map((row) => (
            <Row key={row._id} row={row} busy={busy} onProbe={handleProbe} actions={actions} />
          ))}
        </ul>
        <div className="kit-pager">
          <span>
            {(at - 1) * PAGE_SIZE + 1} đến {(at - 1) * PAGE_SIZE + view.length} trong{" "}
            {filteredRows.length} trang Facebook
          </span>
          {totalPages > 1 ? (
            <Pagination color="primary" count={totalPages} page={at} onChange={(_, v) => setPage(v)} />
          ) : null}
        </div>
      </>
    );
  }

  return (
    <DashboardLayout>
      <DashboardNavbar />
      <PageTop
        desc="Trang Facebook nào đang phát trận nào, trang nào rảnh, trang nào đang kẹt. Danh sách tự cập nhật."
        actions={
          <>
            <Tag tone={socketOn ? "good" : "warn"}>
              {socketOn ? "Đang cập nhật trực tiếp" : "Mất kết nối, bấm Tải lại để xem mới"}
            </Tag>
            <Button variant="outlined" color="inherit" onClick={() => refetch()} disabled={busy}>
              Tải lại
            </Button>
            <Button
              variant="contained"
              disabled={busy}
              onClick={() =>
                run(
                  () => checkAll(),
                  (res) => `Đã kiểm tra: ${res?.ok ?? 0} trang tốt, ${res?.bad ?? 0} trang có vấn đề`,
                  "Chưa kiểm tra được"
                )
              }
            >
              {checkingAll ? "Đang kiểm tra…" : "Kiểm tra tất cả"}
            </Button>
          </>
        }
      />
      <div className="kit-stack">
        {isError && snapshot ? (
          <LoadError error={error} what="số liệu mới nhất, đang hiện số liệu cũ" onRetry={refetch} />
        ) : null}
        {health}
        {snapshot ? (
          <Stats
            items={[
              {
                label: "Sẵn sàng",
                value: summary.healthyPages || 0,
                note: `Trong ${summary.totalPages || 0} trang`,
              },
              {
                label: "Đang phát",
                value: summary.activeLeasePages || 0,
                note: `${summary.activeLeases || 0} máy đang giữ trang`,
              },
              {
                label: "Đang bận",
                value: summary.busyPages || 0,
                note: `${summary.releasePendingPages || 0} trang đang nghỉ`,
              },
              {
                label: "Cần đăng nhập lại",
                value: summary.needsReauthPages || 0,
                tone: summary.needsReauthPages ? "bad" : undefined,
                note: `${summary.disabledPages || 0} trang đang tắt`,
              },
            ]}
          />
        ) : null}
        <FilterBar onClear={filtering ? clear : undefined}>
          <SearchBox value={q} onChange={setQ} placeholder="Tìm trang, đội, giải, sân" />
          <Segments
            label="Lọc theo trạng thái"
            value={filter}
            onChange={setFilter}
            options={FILTERS.map(([value, label]) => ({ value, label, count: counts[value] || 0 })).filter(
              (o) => o.count || o.value === "ALL" || o.value === filter
            )}
          />
        </FilterBar>
        <Section flush className="tl-card">
          {body}
        </Section>
        <Fold>
          <Facts
            rows={[
              ["Số liệu lúc", fmtDateTime(snapshot?.ts)],
              ["Thay đổi gần nhất", fmtDateTime(meta.lastEventAt, "Chưa có")],
              ["Lý do cập nhật", meta.lastEventReason || "bootstrap"],
              ["Gửi tới trang này lúc", fmtDateTime(meta.lastPublishAt)],
              [
                "Cách cập nhật",
                meta.lastPublishMode === "reconcile" ? "Quét định kỳ" : "Ngay khi có thay đổi",
              ],
            ]}
          />
        </Fold>
      </div>

      <DetailDialog row={detail} onClose={() => setDetail(null)} />
      <ProbeDialog
        dlg={probe}
        onClose={() => setProbe(CLOSED)}
        onAgain={handleProbe}
        onClearBusy={handleClearBusy}
      />
      <Footer />
    </DashboardLayout>
  );
}
