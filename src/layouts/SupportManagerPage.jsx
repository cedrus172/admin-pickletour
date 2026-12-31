// Hỗ trợ người dùng: đọc yêu cầu, trả lời, ghi chú nội bộ, nhận việc và đóng.
/* eslint-disable react/prop-types */
import { useEffect, useState } from "react";
import { skipToken } from "@reduxjs/toolkit/query";
import Icon from "@mui/material/Icon";
import { toast } from "react-toastify";
import { Alert, Button, Chip, MenuItem, Pagination, TextField } from "dreamspos/ui";
import {
  Empty,
  FilterBar,
  PageTop,
  Pick,
  SearchBox,
  Section,
  Segments,
  Stats,
  Tag,
  fmtDateTime,
  fmtNumber,
  promptDialog,
} from "dreamspos/kit";
import DashboardLayout from "examples/LayoutContainers/DashboardLayout";
import DashboardNavbar from "examples/Navbars/DashboardNavbar";
import Footer from "examples/Footer";
import { LoadError, Person, RowsLoading, errorText } from "layouts/user/ndShared";
import {
  useGetAdminSupportTicketDetailQuery,
  useGetAdminSupportTicketsQuery,
  useReplyAdminSupportTicketMutation,
  useUpdateAdminSupportTicketStatusMutation,
  useUploadAdminSupportImageMutation,
} from "slices/supportAdminApiSlice";

const STATUS = {
  open: { label: "Đang chờ trả lời", tone: "warn" },
  pending: { label: "Đã trả lời", tone: "info" },
  closed: { label: "Đã đóng", tone: "good" },
};
const statusOfTicket = (s) => STATUS[s] || STATUS.open;

const CATEGORY_OPTIONS = [
  { value: "", label: "Tất cả" },
  { value: "account", label: "Tài khoản" },
  { value: "tournament", label: "Giải đấu" },
  { value: "payment", label: "Thanh toán" },
  { value: "technical", label: "Kỹ thuật" },
  { value: "report", label: "Báo lỗi" },
  { value: "other", label: "Khác" },
];
const PRIORITY_OPTIONS = [
  { value: "", label: "Tất cả" },
  { value: "low", label: "Thấp" },
  { value: "normal", label: "Bình thường" },
  { value: "high", label: "Cao" },
  { value: "urgent", label: "Khẩn cấp" },
];
const URGENT = {
  high: { label: "Ưu tiên cao", tone: "warn" },
  urgent: { label: "Khẩn cấp", tone: "bad" },
};
const categoryLabel = (v) => CATEGORY_OPTIONS.find((o) => o.value && o.value === v)?.label || "Khác";

const userLabel = (u) => u?.nickname || u?.name || u?.email || u?.phone || "Không rõ người gửi";

const isUnread = (t) => {
  if (!t?.lastMessageAt) return false;
  if (!t?.staffLastReadAt) return true;
  return new Date(t.lastMessageAt).getTime() > new Date(t.staffLastReadAt).getTime();
};

const attachmentPayload = (uploadResult, file) => {
  const body = uploadResult || {};
  return {
    url: body.url,
    mime: body.mime || file.type || "image/jpeg",
    name: body.filename || file.name || "attachment",
    size: body.size || file.size || 0,
  };
};

function Message({ message: m }) {
  const internal = m?.visibility === "internal";
  const staff = m?.senderRole === "staff";
  const sender = internal ? "Ghi chú nội bộ" : staff ? "Ban hỗ trợ" : userLabel(m?.senderUser);
  const files = Array.isArray(m?.attachments) ? m.attachments : [];
  return (
    <div data-side={internal ? "note" : staff ? "staff" : "user"}>
      <div className="nd-sub">
        {sender}, {fmtDateTime(m?.createdAt)}
      </div>
      <div className="nd-bubble">
        {m?.text || (files.length ? "Gửi kèm tệp" : "Không có nội dung")}
        {files.length ? (
          <div className="kit-row" style={{ marginTop: 8 }}>
            {files.map((a, i) => (
              <a
                className="kit-link"
                key={`${a.url}-${i}`}
                href={a.url}
                target="_blank"
                rel="noopener noreferrer"
              >
                {a.name || `Tệp ${i + 1}`}
              </a>
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );
}

const EMPTY_FILTERS = {
  page: 1,
  limit: 30,
  status: "",
  category: "",
  priority: "",
  assigned: "",
  unread: "",
  keyword: "",
};

export default function SupportManagerPage() {
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [selectedId, setSelectedId] = useState("");
  const [mode, setMode] = useState("reply"); // reply | note
  const [replyText, setReplyText] = useState("");
  const [replyFiles, setReplyFiles] = useState([]);
  const [internalNote, setInternalNote] = useState("");

  const ticketsQuery = useGetAdminSupportTicketsQuery(filters, { refetchOnMountOrArgChange: true });
  const tickets = ticketsQuery.data?.items || [];
  const stats = ticketsQuery.data?.stats || {};
  const total = Number(ticketsQuery.data?.total || 0);
  const pages = Math.max(Math.ceil(total / filters.limit), 1);

  const detailQuery = useGetAdminSupportTicketDetailQuery(selectedId || skipToken);
  const detail = detailQuery.currentData;
  const ticket = detail?.ticket || null;
  const messages = Array.isArray(detail?.messages) ? detail.messages : [];

  const [replyTicket, { isLoading: replying }] = useReplyAdminSupportTicketMutation();
  const [updateTicket, { isLoading: updating }] = useUpdateAdminSupportTicketStatusMutation();
  const [uploadImage, { isLoading: uploading }] = useUploadAdminSupportImageMutation();
  const busy = replying || updating || uploading;

  // Luôn mở sẵn yêu cầu đầu tiên trong danh sách đang lọc
  useEffect(() => {
    if (!tickets.length) {
      setSelectedId("");
      return;
    }
    if (selectedId && tickets.some((t) => String(t._id) === String(selectedId))) return;
    setSelectedId(tickets[0]._id);
  }, [selectedId, tickets]);

  // Chuyển sang yêu cầu khác thì không mang theo nội dung đang gõ dở cho người trước
  useEffect(() => {
    setReplyText("");
    setReplyFiles([]);
    setInternalNote("");
  }, [selectedId]);

  const setFilter = (key) => (value) =>
    setFilters((f) => ({ ...f, [key]: value, page: key === "page" ? value : 1 }));
  const filtering = ["status", "category", "priority", "assigned", "unread", "keyword"].some(
    (k) => filters[k]
  );
  const clear = () => setFilters(EMPTY_FILTERS);

  const uploadFiles = async (files) => {
    const attachments = [];
    for (const file of files) {
      const result = await uploadImage({
        file,
        options: {
          format: "webp",
          width: 1280,
          height: 1280,
          quality: 82,
        },
      }).unwrap();
      attachments.push(attachmentPayload(result, file));
    }
    return attachments;
  };

  const onPickFiles = (event) => {
    const files = Array.from(event.target.files || []).slice(0, 5);
    setReplyFiles((current) => [...current, ...files].slice(0, 5));
    event.target.value = "";
  };

  const removeReplyFile = (file) => {
    setReplyFiles((current) => current.filter((item) => item !== file));
  };

  const patchTicket = async (body, message) => {
    if (!selectedId) return false;
    try {
      await updateTicket({ id: selectedId, ...body }).unwrap();
      toast.success(message);
      return true;
    } catch (e) {
      toast.error(errorText(e, "Chưa cập nhật được yêu cầu"));
      return false;
    }
  };

  const sendReply = async () => {
    const text = replyText.trim();
    if (!selectedId || (!text && !replyFiles.length)) return;
    try {
      const attachments = await uploadFiles(replyFiles);
      await replyTicket({ id: selectedId, text, attachments }).unwrap();
      setReplyText("");
      setReplyFiles([]);
      toast.success("Đã gửi trả lời");
    } catch (e) {
      toast.error(errorText(e, "Chưa gửi được trả lời"));
    }
  };
  const saveNote = async () => {
    const text = internalNote.trim();
    if (!text) return;
    if (await patchTicket({ internalNote: text }, "Đã lưu ghi chú nội bộ")) setInternalNote("");
  };

  const changeStatus = async (status) => {
    if (!ticket || ticket.status === status) return;
    let closeReason = "";
    if (status === "closed") {
      const reason = await promptDialog({
        title: "Đóng yêu cầu này?",
        text: "Mở lại được bất cứ lúc nào.",
        label: "Lý do đóng (không bắt buộc)",
        placeholder: "Đã xử lý xong, người dùng đã xác nhận",
        multiline: true,
        confirm: "Đóng yêu cầu",
      });
      if (reason === null) return;
      closeReason = reason.trim();
    }
    await patchTicket(
      { status, closeReason },
      status === "closed" ? "Đã đóng yêu cầu" : "Đã đổi trạng thái"
    );
  };

  let list;
  if (ticketsQuery.isError) {
    list = (
      <LoadError what="danh sách" error={ticketsQuery.error} onRetry={ticketsQuery.refetch} />
    );
  } else if (!ticketsQuery.data) {
    list = <RowsLoading />;
  } else if (!tickets.length) {
    list = (
      <Empty
        icon="inbox"
        title={filtering ? "Không có yêu cầu nào khớp" : "Chưa có yêu cầu nào"}
        text={
          filtering
            ? "Thử bỏ bớt điều kiện lọc."
            : "Người dùng gửi yêu cầu hỗ trợ từ ứng dụng thì hiện ở đây."
        }
      />
    );
  } else {
    list = (
      <>
        <div className="nd-picks">
          {tickets.map((t) => {
            const st = statusOfTicket(t.status);
            const urgent = URGENT[t.priority];
            return (
              <button
                type="button"
                className="nd-pick"
                key={t._id}
                aria-pressed={String(t._id) === String(selectedId)}
                onClick={() => setSelectedId(t._id)}
              >
                <span style={{ minWidth: 0, flex: 1 }}>
                  <strong>{t.title || "Yêu cầu hỗ trợ"}</strong>
                  <span className="nd-chat-last">
                    {userLabel(t.user)}: {t.lastMessagePreview || "chưa có nội dung"}
                  </span>
                  <span className="nd-chat-meta">
                    {isUnread(t) ? <Tag tone="bad">Chưa đọc</Tag> : null}
                    {urgent ? <Tag tone={urgent.tone}>{urgent.label}</Tag> : null}
                    <Tag tone={st.tone}>{st.label}</Tag>
                    <span>{categoryLabel(t.category)}</span>
                    <span>{fmtDateTime(t.lastMessageAt || t.updatedAt)}</span>
                    {t.assignedTo ? <span>{userLabel(t.assignedTo)} đang xử lý</span> : null}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
        {pages > 1 ? (
          <div className="kit-pager" style={{ justifyContent: "center" }}>
            <Pagination
              page={filters.page}
              count={pages}
              color="primary"
              onChange={(_, v) => setFilter("page")(v)}
            />
          </div>
        ) : null}
      </>
    );
  }

  let view;
  if (!selectedId) {
    view = (
      <Section flush>
        <Empty
          icon="support_agent"
          title="Chưa chọn yêu cầu nào"
          text="Chọn một yêu cầu trong danh sách để đọc và trả lời."
        />
      </Section>
    );
  } else if (detailQuery.isError) {
    view = (
      <Section flush>
        <LoadError what="yêu cầu này" error={detailQuery.error} onRetry={detailQuery.refetch} />
      </Section>
    );
  } else if (!ticket) {
    view = (
      <Section flush>
        <RowsLoading rows={4} />
      </Section>
    );
  } else {
    const st = statusOfTicket(ticket.status);
    view = (
      <Section
        flush
        title={
          <span className="nd-tags">
            {ticket.title || "Yêu cầu hỗ trợ"}
            <Tag tone={st.tone}>{st.label}</Tag>
          </span>
        }
        actions={
          ticket.status === "closed" ? (
            <Button
              size="small"
              variant="outlined"
              color="inherit"
              disabled={busy}
              onClick={() => changeStatus("open")}
            >
              Mở lại
            </Button>
          ) : (
            <>
              <Button
                size="small"
                variant="outlined"
                color="inherit"
                disabled={busy}
                onClick={() => changeStatus(ticket.status === "pending" ? "open" : "pending")}
              >
                {ticket.status === "pending" ? "Chuyển về chờ trả lời" : "Đánh dấu đã trả lời"}
              </Button>
              <Button
                size="small"
                variant="outlined"
                color="inherit"
                disabled={busy}
                onClick={() => changeStatus("closed")}
              >
                Đóng yêu cầu
              </Button>
            </>
          )
        }
      >
        <div className="kit-card-body">
          <div className="kit-stack">
            <div className="nd-who" style={{ marginBottom: 0 }}>
              <Person
                user={ticket.user}
                name={userLabel(ticket.user)}
                sub={[ticket.user?.phone, ticket.user?.email].filter(Boolean).join(" · ")}
              />
              <div className="kit-row">
                <span className="kit-sub">
                  {ticket.assignedTo ? `${userLabel(ticket.assignedTo)} đang xử lý` : "Chưa ai nhận"}
                </span>
                <Button
                  size="small"
                  variant="outlined"
                  color="inherit"
                  disabled={busy}
                  onClick={() => patchTicket({ assignToMe: true }, "Bạn đã nhận yêu cầu này")}
                >
                  Tôi nhận xử lý
                </Button>
                {ticket.assignedTo ? (
                  <Button
                    size="small"
                    color="inherit"
                    disabled={busy}
                    onClick={() => patchTicket({ assignedTo: null }, "Đã bỏ người xử lý")}
                  >
                    Bỏ nhận
                  </Button>
                ) : null}
              </div>
            </div>
            <div className="nd-form">
              <TextField
                select
                fullWidth
                size="small"
                label="Loại"
                value={ticket.category || "other"}
                disabled={busy}
                onChange={(e) => patchTicket({ category: e.target.value }, "Đã đổi loại yêu cầu")}
              >
                {CATEGORY_OPTIONS.filter((o) => o.value).map((o) => (
                  <MenuItem key={o.value} value={o.value}>
                    {o.label}
                  </MenuItem>
                ))}
              </TextField>
              <TextField
                select
                fullWidth
                size="small"
                label="Mức ưu tiên"
                value={ticket.priority || "normal"}
                disabled={busy}
                onChange={(e) => patchTicket({ priority: e.target.value }, "Đã đổi mức ưu tiên")}
              >
                {PRIORITY_OPTIONS.filter((o) => o.value).map((o) => (
                  <MenuItem key={o.value} value={o.value}>
                    {o.label}
                  </MenuItem>
                ))}
              </TextField>
            </div>
            {ticket.status === "closed" && ticket.closeReason ? (
              <p className="kit-sub">Lý do đóng: {ticket.closeReason}</p>
            ) : null}
            {ticket.ratingScore ? (
              <Alert severity="success">
                Người dùng chấm {ticket.ratingScore} trên 5
                {ticket.ratingComment ? `: ${ticket.ratingComment}` : "."}
              </Alert>
            ) : null}
          </div>
        </div>
        <div className="nd-talk">
          {messages.length ? (
            messages.map((m) => <Message key={m._id} message={m} />)
          ) : (
            <p className="kit-sub">Chưa có tin nhắn nào.</p>
          )}
        </div>
        <div className="nd-reply">
          <div>
            <Segments
              label="Kiểu nội dung"
              value={mode}
              onChange={setMode}
              options={[
                { value: "reply", label: "Trả lời người dùng" },
                { value: "note", label: "Ghi chú nội bộ" },
              ]}
            />
          </div>
          {mode === "reply" ? (
            <>
              <TextField
                fullWidth
                multiline
                minRows={3}
                maxRows={8}
                label="Nội dung trả lời"
                value={replyText}
                disabled={busy}
                onChange={(e) => setReplyText(e.target.value)}
              />
              {replyFiles.length ? (
                <div className="kit-row">
                  {replyFiles.map((file) => (
                    <Chip
                      key={`${file.name}-${file.size}-${file.lastModified}`}
                      size="small"
                      label={file.name}
                      onDelete={() => removeReplyFile(file)}
                    />
                  ))}
                </div>
              ) : null}
              <div className="nd-reply-do">
                <Button
                  component="label"
                  variant="outlined"
                  color="inherit"
                  startIcon={<Icon>image</Icon>}
                  disabled={busy || replyFiles.length >= 5}
                >
                  Thêm ảnh (tối đa 5)
                  <input hidden type="file" accept="image/*" multiple onChange={onPickFiles} />
                </Button>
                <Button
                  variant="contained"
                  onClick={sendReply}
                  disabled={busy || (!replyText.trim() && !replyFiles.length)}
                >
                  {replying || uploading ? "Đang gửi…" : "Gửi trả lời"}
                </Button>
              </div>
            </>
          ) : (
            <>
              <TextField
                fullWidth
                multiline
                minRows={3}
                maxRows={8}
                label="Ghi chú, người dùng không thấy"
                value={internalNote}
                disabled={busy}
                onChange={(e) => setInternalNote(e.target.value)}
              />
              <div className="nd-reply-do" style={{ justifyContent: "flex-end" }}>
                <Button
                  variant="contained"
                  onClick={saveNote}
                  disabled={busy || !internalNote.trim()}
                >
                  Lưu ghi chú
                </Button>
              </div>
            </>
          )}
        </div>
      </Section>
    );
  }

  const quick = (patch) => () => setFilters({ ...EMPTY_FILTERS, ...patch });
  return (
    <DashboardLayout>
      <DashboardNavbar />
      <PageTop
        desc="Đọc yêu cầu của người dùng, trả lời và đóng khi xong."
        actions={
          <Button
            variant="outlined"
            color="inherit"
            startIcon={<Icon>refresh</Icon>}
            disabled={ticketsQuery.isFetching || detailQuery.isFetching}
            onClick={() => {
              ticketsQuery.refetch();
              if (selectedId) detailQuery.refetch();
            }}
          >
            Tải lại
          </Button>
        }
      />
      <div className="kit-stack">
        <Stats
          items={[
            {
              label: "Chưa đọc",
              value: fmtNumber(stats.unread),
              tone: stats.unread ? "bad" : undefined,
              active: filters.unread === "1",
              onClick: quick({ unread: "1" }),
            },
            ...Object.entries(STATUS).map(([value, s]) => ({
              label: s.label,
              value: fmtNumber(stats[value]),
              active: filters.status === value,
              onClick: quick({ status: value }),
            })),
          ]}
        />
        <FilterBar onClear={filtering ? clear : undefined}>
          <SearchBox
            value={filters.keyword}
            onChange={setFilter("keyword")}
            placeholder="Tiêu đề, nội dung, email, số điện thoại"
          />
          <Pick
            label="Trạng thái"
            value={filters.status}
            onChange={setFilter("status")}
            options={[
              { value: "", label: "Tất cả" },
              ...Object.entries(STATUS).map(([value, s]) => ({ value, label: s.label })),
            ]}
          />
          <Pick
            label="Đọc"
            value={filters.unread}
            onChange={setFilter("unread")}
            options={[
              { value: "", label: "Tất cả" },
              { value: "1", label: "Chỉ chưa đọc" },
            ]}
          />
          <Pick
            label="Loại"
            value={filters.category}
            onChange={setFilter("category")}
            options={CATEGORY_OPTIONS}
          />
          <Pick
            label="Ưu tiên"
            value={filters.priority}
            onChange={setFilter("priority")}
            options={PRIORITY_OPTIONS}
          />
          <Pick
            label="Người xử lý"
            value={filters.assigned}
            onChange={setFilter("assigned")}
            options={[
              { value: "", label: "Tất cả" },
              { value: "unassigned", label: "Chưa ai nhận" },
            ]}
          />
        </FilterBar>
        <div className="nd-two nd-two-wide">
          <Section flush title={`${fmtNumber(total)} yêu cầu`}>
            {list}
          </Section>
          <div>{view}</div>
        </div>
      </div>
      <Footer />
    </DashboardLayout>
  );
}
