/* eslint-disable react/prop-types, react/jsx-props-no-spreading */
// src/layouts/email-campaigns/EmailCampaignsPage.jsx — Các đợt gửi email + trình soạn
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import Icon from "@mui/material/Icon";
import {
  Autocomplete,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  LinearProgress,
  MenuItem,
  TextField,
} from "dreamspos/ui";
import { toast } from "react-toastify";
import {
  Empty,
  MoreMenu,
  PageTop,
  Section,
  Segments,
  StatusTag,
  confirmDialog,
  fmtDateTime,
  fmtNumber,
} from "dreamspos/kit";
import DashboardLayout from "examples/LayoutContainers/DashboardLayout";
import DashboardNavbar from "examples/Navbars/DashboardNavbar";
import Footer from "examples/Footer";
import {
  useGetEmailCampaignsQuery,
  useEstimateEmailAudienceMutation,
  useCreateEmailCampaignMutation,
  useUpdateEmailCampaignMutation,
  useSendTestEmailMutation,
  useSendEmailCampaignMutation,
  useCancelEmailCampaignMutation,
  useDeleteEmailCampaignMutation,
  useGetContactListsQuery,
  useGetCampaignRecipientsQuery,
} from "slices/emailCampaignApiSlice";
import { useGetTournamentsQuery } from "slices/tournamentsApiSlice";
import { LoadError, LoadRows, Options, Pager, errorText } from "../noidung/parts";

const STATUS = {
  draft: { label: "Bản nháp", tone: "default" },
  queued: { label: "Đang chờ gửi", tone: "info" },
  running: { label: "Đang gửi", tone: "warn" },
  completed: { label: "Đã gửi xong", tone: "good" },
  failed: { label: "Gửi lỗi", tone: "bad" },
  canceled: { label: "Đã dừng", tone: "default" },
};
const RECIPIENT = {
  sent: { label: "Đã gửi", tone: "good" },
  failed: { label: "Lỗi", tone: "bad" },
};
const EDITABLE = ["draft", "failed", "canceled"]; // máy chủ chỉ cho sửa ba trạng thái này
const PAGE = 20;
const splitEmails = (text) =>
  text
    .split(/[\s,;]+/)
    .map((s) => s.trim())
    .filter(Boolean);

const EMPTY = {
  id: null,
  name: "",
  subject: "",
  previewText: "",
  heading: "",
  bodyHtml: "",
  ctaText: "",
  ctaUrl: "",
  scope: "all",
  tournament: null,
  contactList: "",
  emailsText: "",
};
const buildAudience = (form) => ({
  scope: form.scope,
  tournament: form.scope === "tournament" ? form.tournament?.id || null : null,
  contactList: form.scope === "contactList" ? form.contactList || null : null,
  emails: form.scope === "list" ? splitEmails(form.emailsText) : [],
});
const buildPayload = (form) => ({
  name: form.name,
  subject: form.subject,
  previewText: form.previewText,
  heading: form.heading,
  bodyHtml: form.bodyHtml,
  ctaText: form.ctaText,
  ctaUrl: form.ctaUrl,
  audience: buildAudience(form),
});
const toForm = (c, keepId) => ({
  ...EMPTY,
  id: keepId ? c._id : null,
  name: c.name || "",
  subject: c.subject || "",
  previewText: c.previewText || "",
  heading: c.heading || "",
  bodyHtml: c.bodyHtml || "",
  ctaText: c.ctaText || "",
  ctaUrl: c.ctaUrl || "",
  scope: c.audience?.scope || "all",
  tournament: c.audience?.tournament ? { id: c.audience.tournament, name: "" } : null,
  contactList: c.audience?.contactList || "",
  emailsText: (c.audience?.emails || []).join("\n"),
});

/* ── Ai đã nhận ── */
function RecipientsDialog({ campaign, onClose }) {
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const { data, isFetching, error, refetch } = useGetCampaignRecipientsQuery({
    id: campaign._id,
    status,
    page,
    limit: 50,
  });
  const items = data?.items || [];
  const totals = data?.totals || {};
  let body;
  if (error && !data) body = <LoadError what="người nhận" error={error} onRetry={refetch} />;
  else if (!data) body = <LoadRows />;
  else if (!items.length) body = <Empty icon="group" title="Chưa có ai trong mục này" />;
  else {
    body = (
      <>
        <ul className="kit-list" aria-busy={isFetching}>
          {items.map((r) => (
            <li key={r._id} className="kit-item fi-two">
              <div>
                <div className="kit-item-name">{r.name || r.email}</div>
                {r.name ? <div className="kit-sub">{r.email}</div> : null}
              </div>
              <StatusTag
                map={{ ...RECIPIENT, [r.status]: RECIPIENT[r.status] || { label: "Bỏ qua" } }}
                value={r.status}
              />
            </li>
          ))}
        </ul>
        <Pager
          page={page}
          pageSize={50}
          shown={items.length}
          total={data.total || 0}
          unit="người"
          onPage={setPage}
        />
      </>
    );
  }
  return (
    <Dialog open onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>Người nhận của &quot;{campaign.name || campaign.subject}&quot;</DialogTitle>
      <DialogContent dividers className="em-people">
        <Segments
          label="Kết quả gửi"
          value={status}
          onChange={(v) => {
            setStatus(v);
            setPage(1);
          }}
          options={[
            { value: "", label: "Tất cả" },
            { value: "sent", label: "Đã gửi", count: totals.sent },
            { value: "failed", label: "Lỗi", count: totals.failed },
          ]}
        />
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

/* ── Danh sách các đợt gửi ── */
function CampaignList({ onEdit, onNew }) {
  const [page, setPage] = useState(1);
  const [viewing, setViewing] = useState(null);
  const { data, error, refetch } = useGetEmailCampaignsQuery(
    { page, limit: PAGE },
    { pollingInterval: 5000 }
  );
  const [cancelCampaign] = useCancelEmailCampaignMutation();
  const [deleteCampaign] = useDeleteEmailCampaignMutation();
  const items = data?.items || [];

  const run = async (options, call, done, fallback) => {
    if (!(await confirmDialog(options))) return;
    try {
      await call().unwrap();
      toast.success(done);
    } catch (e) {
      toast.error(errorText(e, fallback));
    }
  };
  const stop = (c) =>
    run(
      {
        title: "Dừng gửi email này?",
        text: `Đã gửi cho ${fmtNumber(
          c.progress?.sent
        )} người. Những người còn lại sẽ không nhận được.`,
        confirm: "Dừng gửi",
        cancel: "Để gửi tiếp",
        danger: true,
      },
      () => cancelCampaign(c._id),
      "Đã dừng gửi",
      "Chưa dừng được"
    );
  const remove = (c) =>
    run(
      {
        title: `Xoá "${c.name || c.subject}"?`,
        text: "Xoá nội dung email và kết quả gửi khỏi danh sách, không lấy lại được.",
        confirm: "Xoá email",
        danger: true,
      },
      () => deleteCampaign(c._id),
      "Đã xoá",
      "Chưa xoá được"
    );

  let body;
  if (error && !data) body = <LoadError what="các email" error={error} onRetry={refetch} />;
  else if (!data) body = <LoadRows height={64} />;
  else if (!items.length) {
    body = (
      <Empty
        icon="mail"
        title="Chưa gửi email nào"
        text="Soạn email đầu tiên, gửi thử cho chính mình rồi mới gửi cho mọi người."
        action={
          <Button variant="outlined" onClick={onNew}>
            Soạn email
          </Button>
        }
      />
    );
  } else {
    body = (
      <>
        <ul className="kit-list">
          {items.map((c) => {
            const total = c.progress?.total || c.audience?.estimatedCount || 0;
            const sent = c.progress?.sent || 0;
            const running = ["queued", "running"].includes(c.status);
            const editable = EDITABLE.includes(c.status);
            const scope = {
              all: "Mọi người dùng",
              tournament: "Người chơi của một giải",
              contactList: "Một danh sách khách hàng",
            }[c.audience?.scope];
            return (
              <li
                key={c._id}
                className="kit-item ct-row"
                style={{ "--ct": "minmax(0, 1fr) 210px 136px", alignItems: "center" }}
              >
                <div>
                  <div className="kit-item-name">{c.name || c.subject}</div>
                  {c.name ? <div className="kit-sub">{c.subject}</div> : null}
                  <div className="kit-sub">
                    {scope || "Danh sách email nhập tay"}, {fmtNumber(total)} người
                    {c.createdAt ? `, tạo ${fmtDateTime(c.createdAt)}` : ""}
                  </div>
                </div>
                <div>
                  <StatusTag map={STATUS} value={c.status || "draft"} />
                  {(running || c.status === "completed") && total ? (
                    <div className="em-progress">
                      <LinearProgress
                        variant="determinate"
                        value={Math.min(100, Math.round((sent / total) * 100))}
                      />
                      <span className="kit-sub">
                        Đã gửi {fmtNumber(sent)}/{fmtNumber(total)}
                        {c.progress?.failed ? `, lỗi ${fmtNumber(c.progress.failed)}` : ""}
                      </span>
                    </div>
                  ) : null}
                </div>
                <div className="ct-do">
                  {c.status === "draft" ? (
                    <Button
                      size="small"
                      variant="outlined"
                      color="inherit"
                      onClick={() => onEdit(toForm(c, true))}
                    >
                      Soạn tiếp
                    </Button>
                  ) : null}
                  {running ? (
                    <Button size="small" variant="outlined" color="error" onClick={() => stop(c)}>
                      Dừng gửi
                    </Button>
                  ) : null}
                  <MoreMenu
                    items={[
                      ["running", "completed", "canceled", "failed"].includes(c.status) && {
                        label: "Xem người nhận",
                        icon: "group",
                        onClick: () => setViewing(c),
                      },
                      editable && {
                        label: "Sửa email",
                        icon: "edit",
                        onClick: () => onEdit(toForm(c, true)),
                      },
                      {
                        label: "Soạn email mới từ bản này",
                        icon: "content_copy",
                        onClick: () => onEdit(toForm(c, false)),
                      },
                      ...(running
                        ? []
                        : [
                            "-",
                            {
                              label: "Xoá",
                              icon: "delete",
                              danger: true,
                              onClick: () => remove(c),
                            },
                          ]),
                    ].filter(Boolean)}
                  />
                </div>
              </li>
            );
          })}
        </ul>
        <Pager
          page={page}
          pageSize={PAGE}
          shown={items.length}
          total={data.total || items.length}
          unit="email"
          onPage={setPage}
        />
      </>
    );
  }
  return (
    <div>
      <Section flush className="ct-flat">
        {body}
      </Section>
      {viewing ? <RecipientsDialog campaign={viewing} onClose={() => setViewing(null)} /> : null}
    </div>
  );
}

/* Khung email luôn nền sáng vì người nhận thấy đúng như vậy */
function EmailPreview({ form }) {
  return (
    <div className="em-mail">
      <div>
        <span className="em-brand">PickleTour</span>
        <h5>{form.heading || form.subject || "Tiêu đề email"}</h5>
        {form.bodyHtml ? (
          <div className="em-html" dangerouslySetInnerHTML={{ __html: form.bodyHtml }} />
        ) : (
          <p className="em-hint">Nội dung email hiện ở đây.</p>
        )}
        {form.ctaText ? <span className="em-cta">{form.ctaText}</span> : null}
      </div>
    </div>
  );
}

/* ── Trình soạn ── */
function Composer({ initial, onDirty, onDone }) {
  const [form, setForm] = useState(initial);
  const [count, setCount] = useState(null);
  const [testEmails, setTestEmails] = useState("");
  const [tried, setTried] = useState(false);
  const { data: contactListsData } = useGetContactListsQuery();
  const contactLists = contactListsData?.items || [];
  const { data: tourData } = useGetTournamentsQuery({});
  const tournaments = useMemo(() => {
    const raw = Array.isArray(tourData) ? tourData : tourData?.items || tourData?.tournaments || [];
    return raw.map((t) => ({ id: t._id || t.id, name: t.name || t.title || "Giải chưa có tên" }));
  }, [tourData]);
  // Giải đọc từ bản nháp chỉ có mã: điền tên khi danh sách giải tải xong
  const tournament = form.tournament
    ? tournaments.find((t) => t.id === form.tournament.id) || {
        ...form.tournament,
        name: form.tournament.name || "Giải đã chọn",
      }
    : null;

  const [estimateAudience, { isLoading: counting }] = useEstimateEmailAudienceMutation();
  const [createCampaign, { isLoading: creating }] = useCreateEmailCampaignMutation();
  const [updateCampaign, { isLoading: updating }] = useUpdateEmailCampaignMutation();
  const [sendTest, { isLoading: testing }] = useSendTestEmailMutation();
  const [sendCampaign, { isLoading: sending }] = useSendEmailCampaignMutation();
  const busy = creating || updating || sending;

  const patch = (values) => {
    setForm((f) => ({ ...f, ...values }));
    onDirty(true);
  };
  const patchAudience = (values) => {
    patch(values);
    setCount(null);
  };
  const text = (key) => ({
    value: form[key],
    onChange: (e) => patch({ [key]: e.target.value }),
    fullWidth: true,
  });

  // Lưu, trả về mã email; ném lỗi nếu máy chủ từ chối
  const persist = async () => {
    if (form.id) {
      await updateCampaign({ id: form.id, ...buildPayload(form) }).unwrap();
      onDirty(false);
      return form.id;
    }
    const c = await createCampaign(buildPayload(form)).unwrap();
    setForm((f) => ({ ...f, id: c._id }));
    onDirty(false);
    return c._id;
  };

  const saveDraft = async () => {
    setTried(true);
    if (!form.subject.trim()) {
      toast.error("Hãy nhập tiêu đề email");
      return;
    }
    try {
      await persist();
      toast.success("Đã lưu bản nháp");
    } catch (e) {
      toast.error(errorText(e, "Chưa lưu được"));
    }
  };
  const countPeople = async () => {
    try {
      const r = await estimateAudience({ audience: buildAudience(form) }).unwrap();
      setCount(r.count);
    } catch (e) {
      toast.error(errorText(e, "Chưa đếm được số người nhận"));
    }
  };
  const doTest = async () => {
    try {
      const r = await sendTest({ ...buildPayload(form), emails: splitEmails(testEmails) }).unwrap();
      if (r.ok) toast.success("Đã gửi thử, hãy mở hộp thư để xem");
      else toast.warning("Có địa chỉ chưa gửi được");
    } catch (e) {
      toast.error(errorText(e, "Chưa gửi thử được"));
    }
  };
  const send = async () => {
    setTried(true);
    if (!form.subject.trim() || !form.bodyHtml.trim()) {
      toast.error("Email cần có tiêu đề và nội dung mới gửi được");
      return;
    }
    let id;
    try {
      id = await persist(); // máy chủ gửi theo bản đã lưu
    } catch (e) {
      toast.error(errorText(e, "Chưa lưu được nên chưa gửi"));
      return;
    }
    const r = await estimateAudience({ audience: buildAudience(form) })
      .unwrap()
      .catch(() => null);
    const people = r?.count ?? count;
    if (people === 0) {
      setCount(0);
      toast.error("Không có ai khớp nhóm người nhận đã chọn");
      return;
    }
    const ok = await confirmDialog({
      title:
        people == null
          ? "Gửi email này?"
          : `Gửi email tới ${fmtNumber(people)} người?`,
      text: "Đã bắt đầu gửi thì không thu hồi được những thư đã đi.",
      items: [`Tiêu đề: ${form.subject}`],
      confirm: "Gửi ngay",
      danger: true,
    });
    if (!ok) return;
    try {
      await sendCampaign(id).unwrap();
      toast.success("Đã bắt đầu gửi, theo dõi tiến độ trong danh sách");
      onDone();
    } catch (e) {
      toast.error(errorText(e, "Chưa gửi được"));
    }
  };

  return (
    <div className="kit-split">
      <div className="kit-stack">
        <Section title="Nội dung">
          <div className="ct-form">
            <TextField
              label="Tiêu đề email"
              required
              error={tried && !form.subject.trim()}
              helperText={tried && !form.subject.trim() ? "Hãy nhập tiêu đề" : undefined}
              {...text("subject")}
            />
            <TextField
              label="Dòng giới thiệu"
              helperText="Dòng chữ nhỏ hiện cạnh tiêu đề trong hộp thư, trước khi mở thư."
              {...text("previewText")}
            />
            <TextField
              label="Tiêu đề lớn trong thư"
              helperText="Để trống thì dùng tiêu đề email."
              {...text("heading")}
            />
            <TextField
              label="Nội dung thư"
              required
              multiline
              minRows={8}
              error={tried && !form.bodyHtml.trim()}
              helperText="Viết bằng HTML: <p> cho đoạn văn, <b> cho chữ đậm, <a href> cho liên kết. Khung PickleTour được thêm tự động."
              {...text("bodyHtml")}
            />
            <TextField
              className="ct-6"
              label="Chữ trên nút"
              placeholder="Đăng ký ngay"
              {...text("ctaText")}
            />
            <TextField
              className="ct-6"
              label="Nút mở trang"
              placeholder="https://pickletour.vn/…"
              {...text("ctaUrl")}
            />
          </div>
        </Section>

        <Section title="Người nhận">
          <div className="ct-form">
            <Options
              label="Nhóm người nhận"
              value={form.scope}
              onChange={(v) => patchAudience({ scope: v })}
              options={[
                { value: "all", label: "Mọi người dùng PickleTour" },
                { value: "tournament", label: "Người chơi của một giải" },
                {
                  value: "contactList",
                  label: "Một danh sách khách hàng",
                  hint: "Danh sách nhập từ tệp, không cần có tài khoản",
                },
                { value: "list", label: "Nhập địa chỉ email" },
              ]}
            />
            {form.scope === "tournament" ? (
              <Autocomplete
                options={tournaments}
                getOptionLabel={(o) => o?.name || ""}
                isOptionEqualToValue={(o, v) => o.id === v.id}
                value={tournament}
                noOptionsText="Không tìm thấy giải"
                onChange={(_, v) => patchAudience({ tournament: v })}
                renderOption={(props, o) => (
                  <li {...props} key={o.id}>
                    {o.name}
                  </li>
                )}
                renderInput={(p) => <TextField {...p} label="Giải đấu" placeholder="Gõ tên giải" />}
              />
            ) : null}
            {form.scope === "contactList" && !contactLists.length ? (
              <div className="kit-sub">
                Chưa có danh sách nào.{" "}
                <Link className="ct-link" to="/admin/email-contacts">
                  Nhập danh sách khách hàng
                </Link>
              </div>
            ) : null}
            {form.scope === "contactList" && contactLists.length ? (
              <TextField
                select
                label="Danh sách khách hàng"
                value={form.contactList}
                onChange={(e) => patchAudience({ contactList: e.target.value })}
                fullWidth
              >
                <MenuItem value="">Chọn danh sách</MenuItem>
                {contactLists.map((l) => (
                  <MenuItem key={l._id} value={l._id}>
                    {l.name} ({fmtNumber(l.contactCount)} người)
                  </MenuItem>
                ))}
              </TextField>
            ) : null}
            {form.scope === "list" ? (
              <TextField
                label="Địa chỉ email"
                helperText="Mỗi dòng một địa chỉ, hoặc cách nhau bằng dấu phẩy."
                multiline
                minRows={4}
                value={form.emailsText}
                onChange={(e) => patchAudience({ emailsText: e.target.value })}
                fullWidth
              />
            ) : null}
            <div className="kit-row">
              <Button variant="outlined" color="inherit" onClick={countPeople} disabled={counting}>
                {counting ? "Đang đếm…" : "Đếm số người nhận"}
              </Button>
              {count != null ? <strong>{fmtNumber(count)} người sẽ nhận</strong> : null}
            </div>
          </div>
        </Section>

        <Section title="Lưu trong danh sách với tên">
          <TextField
            label="Tên gợi nhớ"
            helperText="Chỉ quản trị viên thấy. Để trống thì dùng tiêu đề email."
            {...text("name")}
          />
        </Section>
        <div className="ct-save">
          <span>{form.id ? "Đang sửa bản đã lưu." : "Chưa lưu lần nào."}</span>
          <Button variant="outlined" color="inherit" onClick={saveDraft} disabled={busy}>
            {creating || updating ? "Đang lưu…" : "Lưu nháp"}
          </Button>
          <Button variant="contained" onClick={send} disabled={busy}>
            {sending ? "Đang gửi…" : "Gửi email"}
          </Button>
        </div>
      </div>

      <div className="kit-stack">
        <Section title="Xem trước">
          <EmailPreview form={form} />
        </Section>
        <Section
          title="Gửi thử cho mình"
          desc="Xem email thật trong hộp thư trước khi gửi cho mọi người."
        >
          <div className="ct-form">
            <TextField
              label="Email nhận thử"
              placeholder="ban@pickletour.vn"
              value={testEmails}
              onChange={(e) => setTestEmails(e.target.value)}
              fullWidth
            />
            <div className="ct-do">
              <Button
                variant="outlined"
                color="inherit"
                onClick={doTest}
                disabled={testing || !splitEmails(testEmails).length}
              >
                {testing ? "Đang gửi…" : "Gửi thử"}
              </Button>
            </div>
          </div>
        </Section>
      </div>
    </div>
  );
}

export default function EmailCampaignsPage() {
  const [editing, setEditing] = useState(null); // biểu mẫu mở trong trình soạn, null = xem danh sách
  const [dirty, setDirty] = useState(false);
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [editing]);

  const open = (form) => {
    setDirty(false);
    setEditing(form);
  };
  const back = async () => {
    if (dirty) {
      const ok = await confirmDialog({
        title: "Rời khỏi mà không lưu?",
        text: "Những phần vừa sửa sẽ mất.",
        confirm: "Bỏ thay đổi",
        cancel: "Ở lại",
        danger: true,
      });
      if (!ok) return;
    }
    open(null);
  };

  return (
    <DashboardLayout>
      <DashboardNavbar />
      <PageTop
        desc={
          editing
            ? "Soạn nội dung, chọn người nhận, gửi thử rồi gửi."
            : "Gửi email của PickleTour tới người dùng hoặc khách hàng. Tiến độ gửi tự cập nhật."
        }
        actions={
          editing ? (
            <Button
              variant="outlined"
              color="inherit"
              startIcon={<Icon>arrow_back</Icon>}
              onClick={back}
            >
              Về danh sách
            </Button>
          ) : (
            <Button
              variant="contained"
              startIcon={<Icon>edit</Icon>}
              onClick={() => open(EMPTY)}
            >
              Soạn email
            </Button>
          )
        }
      />
      {editing ? (
        <Composer initial={editing} onDirty={setDirty} onDone={() => open(null)} />
      ) : (
        <CampaignList onEdit={open} onNew={() => open(EMPTY)} />
      )}
      <Footer />
    </DashboardLayout>
  );
}
