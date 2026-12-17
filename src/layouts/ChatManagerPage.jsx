/* eslint-disable react/prop-types */
// layouts/ChatManagerPage.jsx — Quản lý nhắn tin
// Đọc được TOÀN BỘ lịch sử: danh sách hội thoại tải tiếp khi cuộn tới cuối (có tổng
// số + tìm kiếm), mỗi hội thoại tải 200 tin/lần và có nút "Tải tin cũ hơn" tới tin đầu.
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  Avatar,
  Box,
  Button,
  Card,
  Chip,
  CircularProgress,
  FormControlLabel,
  IconButton,
  MenuItem,
  Select,
  Stack,
  Switch,
  TextField,
  Tooltip,
  Typography,
} from "dreamspos/ui";
import BlockIcon from "@mui/icons-material/Block";
import CheckCircleIcon from "@mui/icons-material/CheckCircle";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutline";

import DashboardLayout from "examples/LayoutContainers/DashboardLayout";
import DashboardNavbar from "examples/Navbars/DashboardNavbar";
import {
  useLazyAdminListConversationsQuery,
  useLazyAdminListMessagesQuery,
  useAdminPatchConversationMutation,
  useAdminDeleteMessageMutation,
} from "slices/chatAdminApiSlice";

const CONV_PAGE = 30;
const MSG_PAGE = 200;

const fmt = (iso) => (iso ? new Date(iso).toLocaleString("vi-VN") : "");
const authorName = (u) => u?.nickname || u?.name || "N/A";

const TYPE_META = {
  dm: { label: "DM", color: "default" },
  tournament: { label: "BTC", color: "warning" },
  club: { label: "CLB", color: "info" },
  venue: { label: "Sân", color: "success" },
};

function convTitle(c) {
  const people = (c.participants || []).map((p) => authorName(p)).join(" ↔ ");
  if (c.type === "tournament") return `BTC · ${c.tournament?.name || "?"}`;
  if (c.type === "club") return `CLB · ${c.club?.name || "?"}${people ? ` — ${people}` : ""}`;
  if (c.type === "venue") return `Sân · ${c.venue?.name || "?"}${people ? ` — ${people}` : ""}`;
  return people || "(không rõ)";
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
        if (req === reqRef.current) setError(e?.data?.message || "Không tải được tin nhắn.");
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

  const handleDelete = async (mid) => {
    if (!window.confirm("Xoá cứng tin nhắn này?")) return;
    await deleteMessage(mid).unwrap();
    setItems((prev) => prev.filter((m) => String(m._id) !== String(mid)));
  };

  const shown = items.slice().reverse(); // cũ → mới

  return (
    <Box ref={boxRef} sx={{ flex: 1, overflowY: "auto", p: 2 }}>
      <Box sx={{ textAlign: "center", mb: 1 }}>
        {hasMore ? (
          <Button size="small" disabled={loading} onClick={() => load(cursor)}>
            {loading ? "Đang tải…" : `Tải tin cũ hơn (đang có ${items.length} tin)`}
          </Button>
        ) : items.length ? (
          <Typography variant="caption" color="text.secondary">
            Đầu cuộc trò chuyện · {items.length} tin
          </Typography>
        ) : null}
      </Box>
      {loading && !items.length && <CircularProgress size={20} />}
      {error && (
        <Typography color="error" variant="body2">
          {error}
        </Typography>
      )}
      {shown.map((m) => (
        <Box
          key={m._id}
          sx={{
            display: "flex",
            gap: 1.5,
            alignItems: "flex-start",
            py: 1,
            borderBottom: 1,
            borderColor: "divider",
          }}
        >
          <Avatar src={m.sender?.avatar || ""} sx={{ width: 32, height: 32 }}>
            {authorName(m.sender)[0]?.toUpperCase()}
          </Avatar>
          <Box flex={1} minWidth={0}>
            <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap">
              <Typography variant="body2" fontWeight={700}>
                {authorName(m.sender)}
              </Typography>
              <Typography variant="caption" color="text.secondary">
                {fmt(m.createdAt)}
              </Typography>
              {m.deletedAt && <Chip size="small" label="Người dùng đã xoá" color="warning" />}
            </Stack>
            <Typography variant="body2" sx={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>
              {m.content || (m.attachments?.length ? "" : "(không có chữ)")}
            </Typography>
            {m.attachments?.length > 0 && (
              <Stack direction="row" spacing={1} sx={{ mt: 0.5 }} flexWrap="wrap">
                {m.attachments.map((a, i) =>
                  a.type === "image" && a.url ? (
                    <a key={i} href={a.url} target="_blank" rel="noreferrer">
                      <img
                        src={a.url}
                        alt=""
                        loading="lazy"
                        style={{ maxWidth: 160, maxHeight: 160, borderRadius: 8, display: "block" }}
                      />
                    </a>
                  ) : (
                    <Chip
                      key={i}
                      size="small"
                      label={a.type === "video" ? "🎬 Video" : "📎 Tệp"}
                      component="a"
                      clickable
                      href={a.url}
                      target="_blank"
                      rel="noreferrer"
                    />
                  )
                )}
              </Stack>
            )}
          </Box>
          <Tooltip title="Xoá cứng">
            <IconButton size="small" color="error" onClick={() => handleDelete(m._id)}>
              <DeleteOutlineIcon fontSize="small" />
            </IconButton>
          </Tooltip>
        </Box>
      ))}
      {items.length === 0 && !loading && !error && (
        <Typography color="text.secondary">Không có tin nhắn.</Typography>
      )}
    </Box>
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
        if (req === reqRef.current) setError(e?.data?.message || "Không tải được danh sách hội thoại.");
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
    await patchConv({ cid: c._id, isBlocked }).unwrap();
    setItems((prev) => prev.map((x) => (String(x._id) === String(c._id) ? { ...x, isBlocked } : x)));
    setSelected((s) => (s && String(s._id) === String(c._id) ? { ...s, isBlocked } : s));
  };

  return (
    <DashboardLayout>
      <DashboardNavbar />
      <Box sx={{ p: 3 }}>
        <Typography variant="h4" fontWeight={700} sx={{ mb: 2 }}>
          Quản lý Nhắn tin
        </Typography>
        <Stack direction="row" spacing={2} alignItems="center" flexWrap="wrap" useFlexGap sx={{ mb: 2 }}>
          <TextField
            size="small"
            placeholder="Tìm tên, biệt danh, SĐT, tên CLB/sân hoặc nội dung tin…"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            sx={{ minWidth: 320, flex: "1 1 320px", maxWidth: 520 }}
          />
          <Select
            size="small"
            displayEmpty
            value={type}
            onChange={(e) => setType(e.target.value)}
            sx={{ minWidth: 170 }}
          >
            <MenuItem value="">Tất cả loại</MenuItem>
            <MenuItem value="dm">DM (User ↔ User)</MenuItem>
            <MenuItem value="club">CLB</MenuItem>
            <MenuItem value="venue">Sân (đặt sân)</MenuItem>
            <MenuItem value="tournament">BTC giải đấu</MenuItem>
          </Select>
          <FormControlLabel
            control={
              <Switch
                checked={includeEmpty}
                onChange={(e) => setIncludeEmpty(e.target.checked)}
              />
            }
            label="Hiện cả hội thoại chưa có tin"
          />
          <Button size="small" onClick={reload} disabled={loading && !items.length}>
            Làm mới
          </Button>
          <Typography variant="body2" color="text.secondary">
            {total != null ? `${items.length}/${total} hội thoại` : ""}
          </Typography>
        </Stack>
        <Box
          sx={{
            display: "flex",
            border: 1,
            borderColor: "divider",
            borderRadius: 2,
            height: "72vh",
            overflow: "hidden",
          }}
        >
          <Box
            ref={listRef}
            onScroll={onListScroll}
            sx={{
              width: 360,
              flex: "none",
              borderRight: 1,
              borderColor: "divider",
              overflowY: "auto",
            }}
          >
            {items.map((c) => {
              const meta = TYPE_META[c.type] || TYPE_META.dm;
              const title = convTitle(c);
              return (
                <Card
                  key={c._id}
                  onClick={() => setSelected(c)}
                  sx={{
                    cursor: "pointer",
                    p: 1.5,
                    borderRadius: 0,
                    boxShadow: 0,
                    borderBottom: 1,
                    borderColor: "divider",
                    bgcolor:
                      String(selected?._id) === String(c._id)
                        ? "action.selected"
                        : "transparent",
                  }}
                >
                  <Stack direction="row" alignItems="center" spacing={1}>
                    <Typography variant="body2" fontWeight={700} sx={{ flex: 1 }} noWrap title={title}>
                      {title}
                    </Typography>
                    <Chip size="small" label={meta.label} color={meta.color} />
                    {c.isBlocked && <Chip size="small" label="Đã khoá" color="error" />}
                  </Stack>
                  <Typography
                    variant="caption"
                    color="text.secondary"
                    noWrap
                    sx={{ display: "block", mt: 0.5 }}
                  >
                    {c.lastMessage?.text || "(chưa có tin)"}
                  </Typography>
                  <Typography variant="caption" color="text.secondary" sx={{ display: "block" }}>
                    {fmt(c.lastMessageAt)}
                  </Typography>
                </Card>
              );
            })}
            {error && (
              <Typography color="error" variant="body2" sx={{ p: 2 }}>
                {error}
              </Typography>
            )}
            <Box sx={{ p: 1.5, textAlign: "center" }}>
              {loading ? (
                <CircularProgress size={20} />
              ) : hasMore ? (
                <Button size="small" onClick={() => load(cursor)}>
                  Tải thêm hội thoại
                </Button>
              ) : items.length ? (
                <Typography variant="caption" color="text.secondary">
                  Đã hiện hết {items.length} hội thoại
                </Typography>
              ) : !error ? (
                <Typography color="text.secondary">Không có hội thoại.</Typography>
              ) : null}
            </Box>
          </Box>
          <Box sx={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column" }}>
            {selected ? (
              <>
                <Box
                  sx={{
                    px: 2,
                    py: 1.5,
                    borderBottom: 1,
                    borderColor: "divider",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 1,
                  }}
                >
                  <Typography variant="body1" fontWeight={700} sx={{ minWidth: 0 }}>
                    {convTitle(selected)}
                  </Typography>
                  <Button
                    size="small"
                    color={selected.isBlocked ? "success" : "error"}
                    startIcon={selected.isBlocked ? <CheckCircleIcon /> : <BlockIcon />}
                    onClick={() => toggleBlock(selected)}
                    sx={{ flex: "none" }}
                  >
                    {selected.isBlocked ? "Mở khoá" : "Khoá hội thoại"}
                  </Button>
                </Box>
                <MessagesPanel key={selected._id} cid={selected._id} />
              </>
            ) : (
              <Box
                sx={{
                  flex: 1,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  color: "text.secondary",
                }}
              >
                Chọn 1 hội thoại để xem nội dung.
              </Box>
            )}
          </Box>
        </Box>
      </Box>
    </DashboardLayout>
  );
}
