/* eslint-disable react/prop-types */
/* global process */
// src/layouts/mailbox/MailboxPage.jsx — Đọc, trả lời, gửi thư từ các hộp thư PickleTour
import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import Icon from "@mui/material/Icon";
import {
  Alert,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  TextField,
} from "dreamspos/ui";
import { toast } from "react-toastify";
import {
  Empty,
  MoreMenu,
  PageTop,
  Pick,
  SearchBox,
  Section,
  confirmDialog,
  fmtBytes,
  fmtDate,
  fmtDateTime,
  fmtNumber,
  fmtTime,
} from "dreamspos/kit";
import DashboardLayout from "examples/LayoutContainers/DashboardLayout";
import DashboardNavbar from "examples/Navbars/DashboardNavbar";
import Footer from "examples/Footer";
import {
  useGetMailboxAccountsQuery,
  useGetMailboxFoldersQuery,
  useGetMailboxMessagesQuery,
  useLazyGetMailboxMessageQuery,
  useMarkMailboxMessageMutation,
  useDeleteMailboxMessageMutation,
  useSendMailboxMessageMutation,
} from "slices/mailboxApiSlice";
import { LoadError, LoadRows, todayStr } from "../noidung/parts";
import "./mailbox.css";

const API = process.env.REACT_APP_API_URL;
const PAGE_SIZE = 25;

const FOLDER_LABEL = {
  inbox: "Thư đến",
  sent: "Đã gửi",
  drafts: "Thư nháp",
  spam: "Thư rác",
  trash: "Thùng rác",
  archive: "Lưu trữ",
};
const FOLDER_ICON = {
  inbox: "inbox",
  sent: "send",
  drafts: "edit_note",
  spam: "report",
  trash: "delete",
  archive: "archive",
};

const mailError = (e, fallback) => e?.data?.error || e?.data?.message || e?.error || fallback;
const fmtAddr = (list) =>
  (Array.isArray(list) ? list : [])
    .map((a) => (a.name ? `${a.name} <${a.address}>` : a.address))
    .join(", ");
const shortAddr = (list) =>
  (Array.isArray(list) ? list : []).map((a) => a.name || a.address).join(", ");
// Trong ngày chỉ cần giờ, khác ngày thì ghi ngày
const shortDate = (d) => {
  const day = fmtDate(d, "");
  return day === fmtDate(`${todayStr()}T12:00:00+07:00`) ? fmtTime(d, "") : day;
};
const escapeHtml = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const tokenFromStorage = () => {
  try {
    return JSON.parse(localStorage.getItem("userInfo") || "{}")?.token || "";
  } catch (_) {
    return "";
  }
};

/* ── Soạn thư ── */
function ComposeDialog({ accId, from, initial, onClose }) {
  const [form, setForm] = useState(initial);
  const [error, setError] = useState("");
  const [showCc, setShowCc] = useState(Boolean(initial.cc));
  const [sendMsg, { isLoading }] = useSendMailboxMessageMutation();
  const text = (key) => ({
    value: form[key],
    onChange: (e) => setForm((c) => ({ ...c, [key]: e.target.value })),
    disabled: isLoading,
  });
  const changed = ["to", "cc", "subject", "body"].some((k) => form[k] !== initial[k]);

  const close = async () => {
    if (isLoading) return;
    if (changed) {
      const ok = await confirmDialog({
        title: "Bỏ thư đang soạn?",
        text: "Thư này chưa gửi và không được lưu nháp.",
        confirm: "Bỏ thư",
        cancel: "Soạn tiếp",
        danger: true,
      });
      if (!ok) return;
    }
    onClose();
  };
  const send = async () => {
    setError("");
    if (!form.to.trim()) {
      setError("Hãy nhập người nhận.");
      return;
    }
    try {
      const html = (form.body || "")
        .split("\n")
        .map((l) => escapeHtml(l) || "&nbsp;")
        .join("<br/>");
      await sendMsg({
        id: accId,
        to: form.to,
        cc: form.cc || undefined,
        subject: form.subject || "(không tiêu đề)",
        text: form.body,
        html,
        inReplyTo: form.inReplyTo || undefined,
        references: form.references || undefined,
      }).unwrap();
      toast.success("Đã gửi thư");
      onClose();
    } catch (e) {
      setError(mailError(e, "Chưa gửi được thư."));
    }
  };

  return (
    <Dialog open onClose={close} maxWidth="md" fullWidth>
      <DialogTitle>{initial.title}</DialogTitle>
      <DialogContent dividers>
        <div className="ct-form">
          {error ? <Alert severity="error">{error}</Alert> : null}
          <div className="kit-sub">Gửi từ {from}</div>
          <TextField
            label="Người nhận"
            required
            placeholder="ten@example.com, ten2@example.com"
            value={form.to}
            onChange={text("to").onChange}
            disabled={isLoading}
            fullWidth
          />
          {showCc ? (
            <TextField
              label="Đồng gửi"
              value={form.cc}
              onChange={text("cc").onChange}
              disabled={isLoading}
              fullWidth
            />
          ) : (
            <div>
              <button type="button" className="kit-link" onClick={() => setShowCc(true)}>
                Thêm người đồng gửi
              </button>
            </div>
          )}
          <TextField
            label="Tiêu đề"
            value={form.subject}
            onChange={text("subject").onChange}
            disabled={isLoading}
            fullWidth
          />
          <TextField
            label="Nội dung"
            multiline
            minRows={10}
            value={form.body}
            onChange={text("body").onChange}
            disabled={isLoading}
            fullWidth
          />
        </div>
      </DialogContent>
      <DialogActions>
        <Button variant="outlined" color="inherit" onClick={close} disabled={isLoading}>
          Huỷ
        </Button>
        <Button variant="contained" onClick={send} disabled={isLoading}>
          {isLoading ? "Đang gửi…" : "Gửi thư"}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

/* ── Đọc một thư ── */
function Reader({ state, onBack, onRetry, onReply, onForward, onUnread, onDelete, onDownload }) {
  const { mail, loading, error, uid } = state;
  if (uid == null) {
    return <Empty icon="mail" title="Chọn một thư để đọc" />;
  }
  let body;
  if (loading) body = <LoadRows rows={5} />;
  else if (error || !mail) {
    body = (
      <LoadError what="thư này" error={{ error: mailError(error, "") }} onRetry={onRetry} />
    );
  } else {
    body = (
      <>
        <div className="mb-bar">
          <Button size="small" variant="outlined" color="inherit" onClick={() => onReply(false)}>
            Trả lời
          </Button>
          <Button size="small" variant="outlined" color="inherit" onClick={onForward}>
            Chuyển tiếp
          </Button>
          <MoreMenu
            items={[
              { label: "Trả lời tất cả", icon: "reply_all", onClick: () => onReply(true) },
              { label: "Đánh dấu chưa đọc", icon: "mark_email_unread", onClick: onUnread },
              "-",
              { label: "Xoá thư", icon: "delete", danger: true, onClick: onDelete },
            ]}
          />
        </div>
        <h5 className="mb-subject">{mail.subject || "Thư không có tiêu đề"}</h5>
        <dl className="mb-head">
          <dt>Từ</dt>
          <dd>{fmtAddr(mail.from)}</dd>
          <dt>Đến</dt>
          <dd>{fmtAddr(mail.to)}</dd>
          {mail.cc?.length ? (
            <>
              <dt>Đồng gửi</dt>
              <dd>{fmtAddr(mail.cc)}</dd>
            </>
          ) : null}
          <dt>Lúc</dt>
          <dd>{fmtDateTime(mail.date)}</dd>
        </dl>
        {mail.attachments?.length ? (
          <div className="mb-files">
            {mail.attachments.map((att) => (
              <Button
                key={att.index}
                size="small"
                variant="outlined"
                color="inherit"
                startIcon={<Icon>attach_file</Icon>}
                onClick={() => onDownload(att)}
              >
                {att.filename} ({fmtBytes(att.size || 0)})
              </Button>
            ))}
          </div>
        ) : null}
        {mail.html ? (
          // Thư có định dạng: mở trong khung cách ly, nền sáng như người gửi soạn
          <iframe className="mb-html" title="Nội dung thư" sandbox="" srcDoc={mail.html} />
        ) : (
          <div className="ct-text">{mail.text || "Thư không có nội dung chữ."}</div>
        )}
      </>
    );
  }
  return (
    <div className="mb-read">
      <div className="mb-back">
        <Button
          size="small"
          variant="outlined"
          color="inherit"
          startIcon={<Icon>arrow_back</Icon>}
          onClick={onBack}
        >
          Về danh sách thư
        </Button>
      </div>
      {body}
    </div>
  );
}

function Mailbox({ accounts }) {
  const [accId, setAccId] = useState(accounts[0].id);
  const [folder, setFolder] = useState("INBOX");
  const [page, setPage] = useState(1);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [openedUid, setOpenedUid] = useState(null);
  const [compose, setCompose] = useState(null);

  const foldersQuery = useGetMailboxFoldersQuery(accId);
  const folders = foldersQuery.data?.data || [];
  const {
    data: msgData,
    isFetching: loadingList,
    refetch: refetchList,
    error: listError,
  } = useGetMailboxMessagesQuery({ id: accId, folder, page, pageSize: PAGE_SIZE, search });
  const messages = msgData?.messages || [];
  const total = msgData?.total || 0;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const [fetchMessage, { data: openedData, isFetching: loadingMsg, error: msgError }] =
    useLazyGetMailboxMessageQuery();
  const opened = openedData?.data || null;
  const [markMsg] = useMarkMailboxMessageMutation();
  const [deleteMsg] = useDeleteMailboxMessageMutation();

  const acc = accounts.find((a) => a.id === accId);
  const role = folders.find((f) => f.path === folder)?.role;
  const isSent = role === "sent" || folder.toLowerCase().includes("sent");

  const refresh = () => {
    refetchList();
    foldersQuery.refetch();
  };
  const goTo = (path) => {
    setFolder(path);
    setPage(1);
    setOpenedUid(null);
    setSearch("");
    setSearchInput("");
  };
  const runSearch = (value) => {
    setSearch(value.trim());
    setPage(1);
    setOpenedUid(null);
  };
  const openMessage = async (uid) => {
    setOpenedUid(uid);
    await fetchMessage({ id: accId, folder, uid, markSeen: 1 });
    setTimeout(refresh, 400); // cập nhật số chưa đọc
  };
  const onDelete = async () => {
    const inTrash = role === "trash";
    const ok = await confirmDialog({
      title: inTrash ? "Xoá hẳn thư này?" : "Xoá thư này?",
      text: inTrash
        ? "Thư đang ở Thùng rác nên sẽ bị xoá hẳn, không lấy lại được."
        : "Thư được chuyển vào Thùng rác.",
      confirm: inTrash ? "Xoá hẳn" : "Xoá thư",
      danger: true,
    });
    if (!ok) return;
    try {
      await deleteMsg({ id: accId, folder, uid: openedUid }).unwrap();
      setOpenedUid(null);
      toast.success(inTrash ? "Đã xoá hẳn thư" : "Đã chuyển vào Thùng rác");
      refresh();
    } catch (e) {
      toast.error(mailError(e, "Chưa xoá được thư"));
    }
  };
  const onUnread = async () => {
    try {
      await markMsg({ id: accId, folder, uid: openedUid, seen: false }).unwrap();
      toast.success("Đã đánh dấu chưa đọc");
      refresh();
    } catch (e) {
      toast.error(mailError(e, "Chưa đánh dấu được"));
    }
  };

  const startCompose = () =>
    setCompose({
      title: "Soạn thư",
      to: "",
      cc: "",
      subject: "",
      body: "",
      inReplyTo: "",
      references: "",
    });
  const startReply = (all) => {
    const subject = opened.subject || "";
    setCompose({
      title: all ? "Trả lời tất cả" : "Trả lời thư",
      to: fmtAddr(opened.from),
      cc: all ? fmtAddr(opened.to) : "",
      subject: /^re:/i.test(subject) ? subject : `Re: ${subject}`,
      body: `\n\n\n----- Thư gốc từ ${fmtAddr(opened.from)} lúc ${fmtDateTime(
        opened.date
      )} -----\n${opened.text || ""}`,
      inReplyTo: opened.messageId || "",
      references: opened.messageId || "",
    });
  };
  const startForward = () => {
    const subject = opened.subject || "";
    setCompose({
      title: "Chuyển tiếp thư",
      to: "",
      cc: "",
      subject: /^fwd:/i.test(subject) ? subject : `Fwd: ${subject}`,
      body: `\n\n\n----- Thư chuyển tiếp -----\nTừ: ${fmtAddr(opened.from)}\nĐến: ${fmtAddr(
        opened.to
      )}\nNgày: ${fmtDateTime(opened.date)}\nTiêu đề: ${subject}\n\n${opened.text || ""}`,
      inReplyTo: "",
      references: "",
    });
  };
  const downloadAttachment = async (att) => {
    try {
      const url = `${API}/admin/mailbox/${accId}/attachment?folder=${encodeURIComponent(
        folder
      )}&uid=${openedUid}&index=${att.index}`;
      const resp = await fetch(url, {
        headers: { authorization: `Bearer ${tokenFromStorage()}` },
      });
      if (!resp.ok) throw new Error("download");
      const a = document.createElement("a");
      a.href = URL.createObjectURL(await resp.blob());
      a.download = att.filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 10000);
    } catch (_) {
      toast.error(`Chưa tải được tệp ${att.filename}`);
    }
  };

  let list;
  if (listError) {
    list = (
      <div className="ct-pad">
        <Alert
          severity="error"
          action={
            <Button size="small" onClick={refresh}>
              Thử lại
            </Button>
          }
        >
          Chưa kết nối được hộp thư {acc?.email}. Kiểm tra mật khẩu và máy chủ ở trang Cấu hình hộp
          thư.
        </Alert>
        {listError?.data?.error ? (
          <p className="kit-sub" style={{ marginTop: 10 }}>
            Máy chủ thư báo: {listError.data.error}
          </p>
        ) : null}
      </div>
    );
  } else if (!msgData || (loadingList && !messages.length)) list = <LoadRows rows={7} />;
  else if (!messages.length) {
    list = <Empty icon="inbox" title={search ? "Không tìm thấy thư nào" : "Chưa có thư nào"} />;
  } else {
    list = (
      <ul className="mb-list" aria-busy={loadingList}>
        {messages.map((m) => (
          <li key={m.uid}>
            <button
              type="button"
              className="mb-item"
              data-on={openedUid === m.uid || undefined}
              data-unread={!m.seen || undefined}
              onClick={() => openMessage(m.uid)}
            >
              <span className="mb-who">
                {(isSent ? shortAddr(m.to) : shortAddr(m.from)) || "Không rõ người gửi"}
              </span>
              <span className="mb-when">{shortDate(m.date)}</span>
              <span className="mb-sub">
                {m.hasAttachments ? <Icon aria-label="Có tệp đính kèm">attach_file</Icon> : null}
                {m.subject || "Thư không có tiêu đề"}
              </span>
            </button>
          </li>
        ))}
      </ul>
    );
  }

  const folderList = folders.length ? folders : [{ path: "INBOX", role: "inbox", unseen: 0 }];
  const folderName = (f) => FOLDER_LABEL[f.role] || f.name;

  return (
    <>
      <PageTop
        desc="Đọc và trả lời thư gửi tới các địa chỉ của PickleTour."
        actions={
          <>
            <Button
              variant="outlined"
              color="inherit"
              startIcon={<Icon>refresh</Icon>}
              disabled={loadingList}
              onClick={refresh}
            >
              Tải lại
            </Button>
            <Button variant="contained" startIcon={<Icon>edit</Icon>} onClick={startCompose}>
              Soạn thư
            </Button>
          </>
        }
      />
      <Section flush className="mb-card">
        <div className="mb-grid" data-reading={openedUid != null || undefined}>
          <nav className="mb-side" aria-label="Thư mục thư">
            <Pick
              label="Hộp thư"
              value={accId}
              onChange={(v) => {
                setAccId(v);
                goTo("INBOX");
              }}
              options={accounts.map((a) => ({ value: a.id, label: a.label || a.email }))}
            />
            <ul>
              {folderList.map((f) => (
                <li key={f.path}>
                  <button
                    type="button"
                    className="mb-folder"
                    aria-current={folder === f.path || undefined}
                    onClick={() => goTo(f.path)}
                  >
                    <Icon>{FOLDER_ICON[f.role] || "folder"}</Icon>
                    <span>{folderName(f)}</span>
                    {f.unseen > 0 ? <b>{fmtNumber(f.unseen)}</b> : null}
                  </button>
                </li>
              ))}
            </ul>
          </nav>
          <div className="mb-mails">
            <div className="mb-search">
              <SearchBox
                value={searchInput}
                placeholder="Tìm thư, bấm Enter"
                onChange={(v) => {
                  setSearchInput(v);
                  if (!v && search) runSearch("");
                }}
                onEnter={() => runSearch(searchInput)}
              />
            </div>
            {list}
            {messages.length && !listError ? (
              <div className="mb-pages">
                <span>
                  Trang {fmtNumber(page)}/{fmtNumber(totalPages)}, {fmtNumber(total)} thư
                </span>
                <IconButton
                  size="small"
                  aria-label="Trang trước"
                  disabled={page <= 1}
                  onClick={() => setPage((v) => v - 1)}
                >
                  <Icon>chevron_left</Icon>
                </IconButton>
                <IconButton
                  size="small"
                  aria-label="Trang sau"
                  disabled={page >= totalPages}
                  onClick={() => setPage((v) => v + 1)}
                >
                  <Icon>chevron_right</Icon>
                </IconButton>
              </div>
            ) : null}
          </div>
          <div className="mb-pane">
            <Reader
              state={{ mail: opened, loading: loadingMsg, error: msgError, uid: openedUid }}
              onBack={() => setOpenedUid(null)}
              onRetry={() => openMessage(openedUid)}
              onReply={startReply}
              onForward={startForward}
              onUnread={onUnread}
              onDelete={onDelete}
              onDownload={downloadAttachment}
            />
          </div>
        </div>
      </Section>
      {compose ? (
        <ComposeDialog
          accId={accId}
          from={acc?.email}
          initial={compose}
          onClose={() => setCompose(null)}
        />
      ) : null}
    </>
  );
}

export default function MailboxPage() {
  const navigate = useNavigate();
  const { data, error, refetch } = useGetMailboxAccountsQuery();
  const accounts = useMemo(() => (data?.data || []).filter((a) => a.enabled !== false), [data]);

  let body;
  if (accounts.length) body = <Mailbox accounts={accounts} />;
  else {
    let inner = <LoadRows />;
    if (error && !data) {
      inner = (
        <LoadError what="hộp thư" error={{ error: mailError(error, "") }} onRetry={refetch} />
      );
    } else if (data) {
      inner = (
        <Empty
          icon="mail"
          title="Chưa có hộp thư nào đang bật"
          text="Thêm một địa chỉ như support@pickletour.vn để đọc và trả lời thư ngay tại đây."
          action={
            <Button variant="contained" onClick={() => navigate("/admin/mailbox-settings")}>
              Mở cấu hình hộp thư
            </Button>
          }
        />
      );
    }
    body = (
      <>
        <PageTop desc="Đọc và trả lời thư gửi tới các địa chỉ của PickleTour." />
        <Section flush className="ct-flat">
          {inner}
        </Section>
      </>
    );
  }
  return (
    <DashboardLayout>
      <DashboardNavbar />
      {body}
      <Footer />
    </DashboardLayout>
  );
}
