/* eslint-disable react/prop-types */
// src/layouts/email-campaigns/EmailContactListsPage.jsx — Các danh sách khách hàng để gửi email
import { useEffect, useRef, useState } from "react";
import Icon from "@mui/material/Icon";
import {
  Alert,
  Avatar,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  LinearProgress,
  TextField,
} from "dreamspos/ui";
import { toast } from "react-toastify";
import {
  Empty,
  MoreMenu,
  PageTop,
  SearchBox,
  Section,
  Tag,
  confirmDialog,
  fmtDate,
  fmtNumber,
} from "dreamspos/kit";
import DashboardLayout from "examples/LayoutContainers/DashboardLayout";
import DashboardNavbar from "examples/Navbars/DashboardNavbar";
import Footer from "examples/Footer";
import {
  useGetContactListsQuery,
  useCreateContactListMutation,
  useDeleteContactListMutation,
  useAddContactsMutation,
  useGetContactsQuery,
  useDeleteContactMutation,
} from "slices/emailCampaignApiSlice";
import { parseContacts } from "utils/parseContacts";
import { LoadError, LoadRows, Pager, errorText } from "../noidung/parts";

const UPLOAD_BATCH = 3000;
const PAGE = 20;

function Person({ c, children }) {
  return (
    <li className="kit-item em-person">
      <Avatar src={c.avatar} alt="">
        {(c.name || c.email || "?").charAt(0).toUpperCase()}
      </Avatar>
      <div>
        <div className="kit-item-name">{c.name || "Chưa có tên"}</div>
        <div className="kit-sub">{[c.email, c.phone].filter(Boolean).join(", ")}</div>
      </div>
      {children}
    </li>
  );
}

function ImportDialog({ onClose }) {
  const fileRef = useRef(null);
  const [name, setName] = useState("");
  const [fileName, setFileName] = useState("");
  const [parsed, setParsed] = useState(null); // {contacts, format}
  const [err, setErr] = useState("");
  const [progress, setProgress] = useState(null); // {done,total}
  const [result, setResult] = useState(null);
  const [createList] = useCreateContactListMutation();
  const [addContacts] = useAddContactsMutation();
  const busy = Boolean(progress) && !result && !err;

  const handleFile = async (e) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    setErr("");
    setParsed(null);
    setFileName(f.name);
    if (!name) setName(f.name.replace(/\.[^.]+$/, ""));
    try {
      const p = parseContacts(await f.text());
      if (p.contacts.length) setParsed(p);
      else setErr("Không thấy địa chỉ email nào trong tệp này. Hãy chọn tệp khác.");
    } catch (_) {
      setErr("Không đọc được tệp này. Hãy thử lưu lại dạng CSV rồi chọn lại.");
    }
  };

  const doImport = async () => {
    setErr("");
    try {
      const list = await createList({ name: name.trim(), source: fileName }).unwrap();
      const { contacts } = parsed;
      let added = 0;
      let updated = 0;
      setProgress({ done: 0, total: contacts.length });
      for (let i = 0; i < contacts.length; i += UPLOAD_BATCH) {
        // eslint-disable-next-line no-await-in-loop
        const r = await addContacts({
          id: list._id,
          contacts: contacts.slice(i, i + UPLOAD_BATCH),
        }).unwrap();
        added += r.added || 0;
        updated += r.updated || 0;
        setProgress({ done: Math.min(i + UPLOAD_BATCH, contacts.length), total: contacts.length });
      }
      setResult({ added, updated });
    } catch (e) {
      setErr(errorText(e, "Chưa nhập được danh sách"));
    }
  };

  const total = parsed?.contacts?.length || 0;
  return (
    <Dialog open onClose={busy ? undefined : onClose} maxWidth="sm" fullWidth>
      <DialogTitle>Nhập danh sách khách hàng</DialogTitle>
      <DialogContent dividers>
        {result ? (
          <Alert severity="success">
            Đã tạo danh sách &quot;{name.trim()}&quot;: thêm mới {fmtNumber(result.added)} người,
            cập nhật {fmtNumber(result.updated)} người.
          </Alert>
        ) : (
          <div className="kit-stack">
            <div>
              <div className="kit-row">
                <Button
                  variant="outlined"
                  color="inherit"
                  startIcon={<Icon>upload_file</Icon>}
                  disabled={busy}
                  onClick={() => fileRef.current?.click()}
                >
                  {fileName ? "Chọn tệp khác" : "Chọn tệp"}
                </Button>
                {fileName ? <span>{fileName}</span> : null}
              </div>
              <div className="kit-sub" style={{ marginTop: 6 }}>
                Nhận tệp CSV, TSV, JSON hoặc văn bản. Hệ thống tự tìm tên, email, số điện thoại;
                email trùng được gộp lại.
              </div>
              <input
                ref={fileRef}
                type="file"
                hidden
                accept=".json,.csv,.tsv,.txt"
                onChange={handleFile}
              />
            </div>
            <TextField
              label="Tên danh sách"
              required
              placeholder="Ví dụ: Khách hàng PickVN"
              value={name}
              onChange={(e) => setName(e.target.value)}
              disabled={busy}
              fullWidth
            />
            {err ? <Alert severity="error">{err}</Alert> : null}
            {total ? (
              <div>
                <div>
                  Tìm thấy <strong>{fmtNumber(total)}</strong> người có email hợp lệ.
                  {total > 5 ? " Vài người đầu tiên:" : ""}
                </div>
                <ul className="kit-list">
                  {parsed.contacts.slice(0, 5).map((c) => (
                    <Person key={c.email} c={c} />
                  ))}
                </ul>
              </div>
            ) : null}
            {progress ? (
              <div>
                <LinearProgress
                  variant="determinate"
                  value={Math.round((progress.done / progress.total) * 100)}
                />
                <div className="kit-sub">
                  Đã tải lên {fmtNumber(progress.done)} trong {fmtNumber(progress.total)} người
                </div>
              </div>
            ) : null}
          </div>
        )}
      </DialogContent>
      <DialogActions>
        <Button variant="outlined" color="inherit" onClick={onClose} disabled={busy}>
          {result ? "Đóng" : "Huỷ"}
        </Button>
        {result ? null : (
          <Button
            variant="contained"
            onClick={doImport}
            disabled={!total || !name.trim() || Boolean(progress)}
          >
            {busy ? "Đang nhập…" : "Tạo danh sách"}
          </Button>
        )}
      </DialogActions>
    </Dialog>
  );
}

function ContactsDialog({ list, onClose }) {
  const [page, setPage] = useState(1);
  const [text, setText] = useState("");
  const [q, setQ] = useState("");
  useEffect(() => {
    const id = setTimeout(() => {
      setQ(text.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(id);
  }, [text]);
  const { data, isFetching, error, refetch } = useGetContactsQuery({
    id: list._id,
    page,
    limit: PAGE,
    q,
  });
  const [delContact] = useDeleteContactMutation();
  const items = data?.items || [];

  const remove = async (c) => {
    const ok = await confirmDialog({
      title: `Xoá ${c.name || c.email} khỏi danh sách?`,
      text: "Người này không nhận email gửi theo danh sách này nữa. Tài khoản PickleTour không bị ảnh hưởng.",
      confirm: "Xoá khỏi danh sách",
      danger: true,
    });
    if (!ok) return;
    try {
      await delContact({ id: list._id, contactId: c._id }).unwrap();
      toast.success("Đã xoá khỏi danh sách");
    } catch (e) {
      toast.error(errorText(e, "Chưa xoá được"));
    }
  };

  let body;
  if (error && !data) body = <LoadError what="danh sách" error={error} onRetry={refetch} />;
  else if (!data) body = <LoadRows />;
  else if (!items.length) {
    body = <Empty icon="group" title={q ? "Không tìm thấy ai" : "Danh sách chưa có ai"} />;
  } else {
    body = (
      <>
        <ul className="kit-list" aria-busy={isFetching}>
          {items.map((c) => (
            <Person key={c._id} c={c}>
              {c.optOut ? <Tag tone="warn">Không nhận email</Tag> : null}
              <IconButton
                size="small"
                aria-label={`Xoá ${c.name || c.email}`}
                onClick={() => remove(c)}
              >
                <Icon>delete</Icon>
              </IconButton>
            </Person>
          ))}
        </ul>
        <Pager
          page={page}
          pageSize={PAGE}
          shown={items.length}
          total={data.total || 0}
          unit="người"
          onPage={setPage}
        />
      </>
    );
  }
  return (
    <Dialog open onClose={onClose} maxWidth="md" fullWidth>
      <DialogTitle>{list.name}</DialogTitle>
      <DialogContent dividers className="em-people">
        <SearchBox value={text} onChange={setText} placeholder="Tìm tên, email, số điện thoại" />
        {body}
      </DialogContent>
      <DialogActions>
        <Button variant="outlined" color="inherit" onClick={onClose}>
          Đóng
        </Button>
      </DialogActions>
    </Dialog>
  );
}

export default function EmailContactListsPage() {
  const [importing, setImporting] = useState(false);
  const [viewing, setViewing] = useState(null);
  const { data, error, refetch } = useGetContactListsQuery();
  const [deleteList] = useDeleteContactListMutation();
  const lists = data?.items || [];

  const remove = async (l) => {
    const ok = await confirmDialog({
      title: `Xoá danh sách "${l.name}"?`,
      text: `Xoá luôn ${fmtNumber(l.contactCount)} người trong danh sách, không lấy lại được.`,
      confirm: "Xoá danh sách",
      danger: true,
    });
    if (!ok) return;
    try {
      await deleteList(l._id).unwrap();
      toast.success("Đã xoá danh sách");
    } catch (e) {
      toast.error(errorText(e, "Chưa xoá được danh sách"));
    }
  };

  let body;
  if (error && !data) body = <LoadError what="các danh sách" error={error} onRetry={refetch} />;
  else if (!data) body = <LoadRows />;
  else if (!lists.length) {
    body = (
      <Empty
        icon="group_add"
        title="Chưa có danh sách nào"
        text="Nhập tệp khách hàng để gửi email cho đúng nhóm người, không cần họ có tài khoản PickleTour."
        action={
          <Button variant="outlined" onClick={() => setImporting(true)}>
            Nhập danh sách
          </Button>
        }
      />
    );
  } else {
    body = (
      <ul className="kit-list">
        {lists.map((l) => (
          <li
            key={l._id}
            className="kit-item ct-row"
            style={{ "--ct": "minmax(0, 1fr) 160px 130px auto", alignItems: "center" }}
          >
            <div>
              <button type="button" className="kit-item-name" onClick={() => setViewing(l)}>
                {l.name}
              </button>
              {l.source && l.source !== "default" ? (
                <div className="kit-sub">Nhập từ {l.source}</div>
              ) : null}
            </div>
            <div className="kit-num">{fmtNumber(l.contactCount)} người</div>
            <div className="kit-sub kit-num">Tạo {fmtDate(l.createdAt)}</div>
            <div className="ct-do">
              <Button
                size="small"
                variant="outlined"
                color="inherit"
                onClick={() => setViewing(l)}
              >
                Xem người nhận
              </Button>
              <MoreMenu
                items={[
                  {
                    label: "Xoá danh sách",
                    icon: "delete",
                    danger: true,
                    onClick: () => remove(l),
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
    <DashboardLayout>
      <DashboardNavbar />
      <PageTop
        desc="Các nhóm người nhận dùng khi gửi email. Mỗi danh sách nhập từ một tệp."
        actions={
          <Button
            variant="contained"
            startIcon={<Icon>upload_file</Icon>}
            onClick={() => setImporting(true)}
          >
            Nhập danh sách
          </Button>
        }
      />
      <div>
        <Section flush className="ct-flat">
          {body}
        </Section>
      </div>
      {importing ? <ImportDialog onClose={() => setImporting(false)} /> : null}
      {viewing ? <ContactsDialog list={viewing} onClose={() => setViewing(null)} /> : null}
      <Footer />
    </DashboardLayout>
  );
}
