/* eslint-disable react/prop-types */
// layouts/ChatManagerPage.jsx — Quản lý nhắn tin
// Đọc được TOÀN BỘ lịch sử: danh sách hội thoại tải tiếp khi cuộn tới cuối (có tổng
// số + tìm kiếm), mỗi hội thoại tải 200 tin/lần và có nút "Tải tin cũ hơn" tới tin đầu.
import { Fragment, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import Icon from "@mui/material/Icon";
import { toast } from "react-toastify";

import { Alert, Button, CircularProgress, FormControlLabel, Switch } from "dreamspos/ui";
import {
  Empty,
  FilterBar,
  PageTop,
  Pick,
  SearchBox,
  Tag,
  confirmDialog,
  fmtDate,
  fmtDateTime,
  fmtNumber,
  fmtTime,
} from "dreamspos/kit";
import DashboardLayout from "examples/LayoutContainers/DashboardLayout";
import DashboardNavbar from "examples/Navbars/DashboardNavbar";
import Footer from "examples/Footer";
import {
  useLazyAdminListConversationsQuery,
  useLazyAdminListMessagesQuery,
  useAdminPatchConversationMutation,
  useAdminDeleteMessageMutation,
} from "slices/chatAdminApiSlice";
import { Face, errorText } from "layouts/user/ndShared";

const CONV_PAGE = 30;
const MSG_PAGE = 200;

const authorName = (u) => u?.nickname || u?.name || "Không rõ tên";

const TYPE_META = {
  dm: { label: "Nhắn riêng", tone: "default" },
  tournament: { label: "Ban tổ chức", tone: "warn" },
  club: { label: "Câu lạc bộ", tone: "info" },
  venue: { label: "Sân", tone: "good" },
};
const TYPE_OPTIONS = [
  { value: "", label: "Tất cả" },
  { value: "dm", label: "Nhắn riêng" },
  { value: "club", label: "Câu lạc bộ" },
  { value: "venue", label: "Đặt sân" },
  { value: "tournament", label: "Ban tổ chức giải" },
];

function convTitle(c) {
  const people = (c.participants || []).map((p) => authorName(p)).join(" và ");
  const place = { tournament: c.tournament, club: c.club, venue: c.venue }[c.type];
  if (c.type === "tournament") return place?.name || "Giải không còn tên";
  if (c.type === "club" || c.type === "venue") {
    const name = place?.name || (c.type === "club" ? "Câu lạc bộ không còn tên" : "Sân không còn tên");
    return people ? `${name}: ${people}` : name;
  }
  return people || "Không rõ người nhắn";
}

function MessagesPanel({ cid }) {
  const [trigger] = useLazyAdminListMessagesQuery();
  const [deleteMessage] = useAdminDeleteMessageMutation();
  const [items, setItems] = useState([]); // mới → cũ (như API trả)
  const [cursor, setCursor] = useState(null);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const boxRef = useRef(null);
  const reqRef = useRef(0);
  const keepScrollRef = useRef(null); // giữ vị trí khi chèn tin cũ lên đầu
  const scrollBottomRef = useRef(false);

  const load = useCallback(
    async (next) => {
      const req = ++reqRef.current;
      setLoading(true);
      setError("");
      try {
        const res = await trigger({ cid, cursor: next || undefined, limit: MSG_PAGE }, false).unwrap();
        if (req !== reqRef.current) return;
        const box = boxRef.current;
        if (next && box) keepScrollRef.current = box.scrollHeight - box.scrollTop;
        else scrollBottomRef.current = true;
        setItems((prev) => {
          const base = next ? prev : [];
          const seen = new Set(base.map((m) => String(m._id)));
          return [...base, ...(res?.items || []).filter((m) => !seen.has(String(m._id)))];
        });
        setCursor(res?.nextCursor || null);
        setHasMore(!!res?.hasMore);
      } catch (e) {
        if (req === reqRef.current) setError(errorText(e, "Chưa tải được tin nhắn."));
      } finally {
        if (req === reqRef.current) setLoading(false);
      }
    },
    [cid, trigger]
  );

  useEffect(() => {
    setItems([]);
    setCursor(null);
    setHasMore(false);
    load(null);
  }, [cid, load]);

  useLayoutEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    if (keepScrollRef.current != null) {
      box.scrollTop = box.scrollHeight - keepScrollRef.current;
      keepScrollRef.current = null;
    } else if (scrollBottomRef.current) {
      box.scrollTop = box.scrollHeight;
      scrollBottomRef.current = false;
    }
  }, [items]);

  // Cuộn gần tới đầu thì tự tải tin cũ hơn; nút vẫn còn khi nội dung ngắn chưa cuộn được
  const onScroll = (e) => {
    if (hasMore && !loading && !error && e.currentTarget.scrollTop < 80) load(cursor);
  };

  const handleDelete = async (m) => {
    const ok = await confirmDialog({
      title: "Xoá hẳn tin nhắn này?",
      text: "Mọi người trong cuộc trò chuyện không thấy tin này nữa và không lấy lại được.",
      confirm: "Xoá tin nhắn",
      danger: true,
    });
    if (!ok) return;
    try {
      await deleteMessage(m._id).unwrap();
      setItems((prev) => prev.filter((x) => String(x._id) !== String(m._id)));
      toast.success("Đã xoá tin nhắn");
    } catch (e) {
      toast.error(errorText(e, "Chưa xoá được tin nhắn"));
    }
  };

  const shown = items.slice().reverse(); // cũ → mới

  return (
    <div ref={boxRef} className="nd-chat-body" onScroll={onScroll}>
      <div className="nd-chat-note">
        {hasMore ? (
          <Button
            size="small"
            variant="outlined"
            color="inherit"
            disabled={loading}
            onClick={() => load(cursor)}
          >
            {loading ? "Đang tải…" : `Tải tin cũ hơn (đang có ${fmtNumber(items.length)} tin)`}
          </Button>
        ) : items.length ? (
          `Đầu cuộc trò chuyện, tất cả ${fmtNumber(items.length)} tin`
        ) : loading ? (
          <CircularProgress size={20} />
        ) : null}
      </div>
      {error ? (
        <Alert
          severity="error"
          action={
            <Button size="small" onClick={() => load(items.length ? cursor : null)}>
              Tải lại
            </Button>
          }
        >
          {error}
        </Alert>
      ) : null}
      {shown.map((m, i) => {
        const day = fmtDate(m.createdAt);
        return (
          <Fragment key={m._id}>
            {i === 0 || fmtDate(shown[i - 1].createdAt) !== day ? (
              <div className="nd-chat-day">{day}</div>
            ) : null}
            <div className="nd-msg">
              <Face src={m.sender?.avatar} name={authorName(m.sender)} size="sm" />
              <div>
                <div className="nd-tags">
                  <strong>{authorName(m.sender)}</strong>
                  <span className="nd-sub" title={fmtDateTime(m.createdAt)}>
                    {fmtTime(m.createdAt)}
                  </span>
                  {m.deletedAt ? <Tag tone="warn">Người dùng đã xoá</Tag> : null}
                </div>
                {m.content ? <p className="nd-msg-text">{m.content}</p> : null}
                {!m.content && !m.attachments?.length ? (
                  <p className="nd-sub">Tin không có chữ</p>
                ) : null}
                {m.attachments?.length ? (
                  <div className="kit-row" style={{ marginTop: 6 }}>
                    {m.attachments.map((a, k) => (
                      <a key={`${a.url}-${k}`} href={a.url} target="_blank" rel="noreferrer">
                        {a.type === "image" && a.url ? (
                          <img className="nd-pic" src={a.url} alt="Ảnh đính kèm" loading="lazy" />
                        ) : (
                          <Tag tone="info">{a.type === "video" ? "Mở video" : "Mở tệp"}</Tag>
                        )}
                      </a>
                    ))}
                  </div>
                ) : null}
              </div>
              <button
                type="button"
                className="kit-icon"
                aria-label="Xoá hẳn tin nhắn này"
                title="Xoá hẳn tin nhắn này"
                onClick={() => handleDelete(m)}
              >
                <Icon>delete</Icon>
              </button>
            </div>
          </Fragment>
        );
      })}
      {items.length === 0 && !loading && !error ? (
        <Empty icon="chat_bubble_outline" title="Chưa có tin nhắn nào" />
      ) : null}
    </div>
  );
}

export default function ChatManagerPage() {
  const [type, setType] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [includeEmpty, setIncludeEmpty] = useState(false);
  const [selected, setSelected] = useState(null);

  const [items, setItems] = useState([]);
  const [cursor, setCursor] = useState(null);
  const [hasMore, setHasMore] = useState(false);
  const [total, setTotal] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const reqRef = useRef(0);
  const listRef = useRef(null);

  const [trigger] = useLazyAdminListConversationsQuery();
  const [patchConv] = useAdminPatchConversationMutation();

  useEffect(() => {
    const t = setTimeout(() => setSearch(searchInput.trim()), 400);
    return () => clearTimeout(t);
  }, [searchInput]);

  const load = useCallback(
    async (next) => {
      const req = ++reqRef.current;
      setLoading(true);
      setError("");
      try {
        const res = await trigger(
          {
            type: type || undefined,
            q: search || undefined,
            includeEmpty,
            cursor: next || undefined,
            limit: CONV_PAGE,
          },
          false
        ).unwrap();
        if (req !== reqRef.current) return;
        setItems((prev) => {
          const base = next ? prev : [];
          const seen = new Set(base.map((c) => String(c._id)));
          return [...base, ...(res?.items || []).filter((c) => !seen.has(String(c._id)))];
        });
        if (!next) setTotal(typeof res?.total === "number" ? res.total : null);
        setCursor(res?.nextCursor || null);
        setHasMore(!!res?.hasMore);
      } catch (e) {
        if (req === reqRef.current) {
          setError(errorText(e, "Chưa tải được danh sách hội thoại."));
        };
      } finally {
        if (req === reqRef.current) setLoading(false);
      }
    },
    [trigger, type, search, includeEmpty]
  );

  const reload = useCallback(() => {
    if (listRef.current) listRef.current.scrollTop = 0;
    setItems([]);
    setCursor(null);
    setHasMore(false);
    load(null);
  }, [load]);

  useEffect(() => {
    reload();
  }, [reload]);

  const onListScroll = (e) => {
    const el = e.currentTarget;
    if (hasMore && !loading && el.scrollHeight - el.scrollTop - el.clientHeight < 200) {
      load(cursor);
    }
  };

  const toggleBlock = async (c) => {
    const isBlocked = !c.isBlocked;
    if (isBlocked) {
      const ok = await confirmDialog({
        title: "Khoá cuộc trò chuyện này?",
        text: `${convTitle(c)}. Không ai nhắn thêm được cho tới khi bạn mở khoá.`,
        confirm: "Khoá lại",
        danger: true,
      });
      if (!ok) return;
    }
    try {
      await patchConv({ cid: c._id, isBlocked }).unwrap();
      setItems((prev) =>
        prev.map((x) => (String(x._id) === String(c._id) ? { ...x, isBlocked } : x))
      );
      setSelected((s) => (s && String(s._id) === String(c._id) ? { ...s, isBlocked } : s));
      toast.success(isBlocked ? "Đã khoá cuộc trò chuyện" : "Đã mở khoá cuộc trò chuyện");
    } catch (e) {
      toast.error(errorText(e));
    }
  };

  const filtering = Boolean(searchInput || type || includeEmpty);

  return (
    <DashboardLayout>
      <DashboardNavbar />
      <PageTop
        desc="Xem lại tin nhắn của người dùng, xoá tin vi phạm hoặc khoá cuộc trò chuyện."
        actions={
          <Button
            variant="outlined"
            color="inherit"
            startIcon={<Icon>refresh</Icon>}
            disabled={loading && !items.length}
            onClick={reload}
          >
            Tải lại
          </Button>
        }
      />
      <div className="kit-stack">
        <FilterBar
          onClear={
            filtering
              ? () => {
                  setSearchInput("");
                  setType("");
                  setIncludeEmpty(false);
                }
              : undefined
          }
          end={
            total != null ? (
              <span className="kit-sub kit-num">{fmtNumber(total)} cuộc trò chuyện</span>
            ) : null
          }
        >
          <SearchBox
            value={searchInput}
            onChange={setSearchInput}
            placeholder="Tên, số điện thoại, nội dung tin"
            label="Tìm theo tên, biệt danh, số điện thoại, tên câu lạc bộ, tên sân hoặc nội dung tin"
          />
          <Pick label="Loại" value={type} onChange={setType} options={TYPE_OPTIONS} />
          <FormControlLabel
            control={
              <Switch checked={includeEmpty} onChange={(e) => setIncludeEmpty(e.target.checked)} />
            }
            label="Cả cuộc chưa có tin"
          />
        </FilterBar>
        <div className="nd-chat" data-open={selected ? "" : undefined}>
          <div ref={listRef} className="nd-chat-list" onScroll={onListScroll}>
            {items.map((c) => {
              const meta = TYPE_META[c.type] || TYPE_META.dm;
              return (
                <button
                  type="button"
                  key={c._id}
                  className="nd-chat-item"
                  aria-pressed={String(selected?._id) === String(c._id)}
                  onClick={() => setSelected(c)}
                >
                  <strong>{convTitle(c)}</strong>
                  <span className="nd-chat-last">{c.lastMessage?.text || "Chưa có tin"}</span>
                  <span className="nd-chat-meta">
                    <Tag tone={meta.tone}>{meta.label}</Tag>
                    {c.isBlocked ? <Tag tone="bad">Đã khoá</Tag> : null}
                    {fmtDateTime(c.lastMessageAt, "")}
                  </span>
                </button>
              );
            })}
            {error ? (
              <div style={{ padding: 12 }}>
                <Alert
                  severity="error"
                  action={
                    <Button size="small" onClick={() => load(items.length ? cursor : null)}>
                      Tải lại
                    </Button>
                  }
                >
                  {error}
                </Alert>
              </div>
            ) : null}
            <div className="nd-chat-note">
              {loading ? (
                <CircularProgress size={20} />
              ) : hasMore ? (
                <Button size="small" onClick={() => load(cursor)}>
                  Tải thêm cuộc trò chuyện
                </Button>
              ) : items.length ? (
                `Đã hiện hết ${fmtNumber(items.length)} cuộc trò chuyện`
              ) : null}
            </div>
            {!loading && !error && !items.length ? (
              <Empty
                icon="forum"
                title="Không có cuộc trò chuyện nào"
                text={filtering ? "Thử gõ ngắn hơn hoặc bỏ bớt điều kiện lọc." : undefined}
              />
            ) : null}
          </div>
          <div className="nd-chat-view">
            {selected ? (
              <>
                <header>
                  <div className="nd-person">
                    <button
                      type="button"
                      className="kit-icon nd-chat-back"
                      aria-label="Về danh sách"
                      onClick={() => setSelected(null)}
                    >
                      <Icon>arrow_back</Icon>
                    </button>
                    <div>
                      <strong>{convTitle(selected)}</strong>{" "}
                      {selected.isBlocked ? <Tag tone="bad">Đã khoá</Tag> : null}
                    </div>
                  </div>
                  <Button
                    size="small"
                    variant="outlined"
                    color={selected.isBlocked ? "inherit" : "error"}
                    onClick={() => toggleBlock(selected)}
                    sx={{ flex: "none" }}
                  >
                    {selected.isBlocked ? "Mở khoá" : "Khoá lại"}
                  </Button>
                </header>
                <MessagesPanel key={selected._id} cid={selected._id} />
              </>
            ) : (
              <Empty
                icon="forum"
                title="Chọn một cuộc trò chuyện"
                text="Nội dung hiện ở đây. Cuộn lên để đọc các tin cũ hơn."
              />
            )}
          </div>
        </div>
      </div>
      <Footer />
    </DashboardLayout>
  );
}
