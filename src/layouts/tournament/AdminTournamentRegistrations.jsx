// src/layouts/tournament/AdminTournamentRegistrations.jsx
/* eslint-disable react/prop-types */
import { useEffect, useMemo, useState } from "react";
import Autocomplete from "@mui/material/Autocomplete";
import Icon from "@mui/material/Icon";
import { useParams } from "react-router-dom";
import { toast } from "react-toastify";

import {
  Alert,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Pagination,
  Skeleton,
  TextField,
} from "dreamspos/ui";
import {
  Empty,
  FilterBar,
  Fold,
  MoreMenu,
  PageTop,
  Pick,
  SearchBox,
  Section,
  Stats,
  StatusTag,
  Tag,
  confirmDialog,
  fmtDateRange,
  fmtDateTime,
  fmtNumber,
  fmtRating,
} from "dreamspos/kit";
import DashboardLayout from "examples/LayoutContainers/DashboardLayout";
import DashboardNavbar from "examples/Navbars/DashboardNavbar";
import Footer from "examples/Footer";
import {
  useAddTournamentManagerMutation,
  useAdminCreateRegistrationMutation,
  useAdminUpdateRegistrationMutation,
  useDeleteRegistrationMutation,
  useGetRegistrationHistoryQuery,
  useGetRegistrationsQuery,
  useGetTournamentQuery,
  useListTournamentManagersQuery,
  useRemoveTournamentManagerMutation,
  useUpdatePaymentMutation,
} from "slices/tournamentsApiSlice";
import { useGetUsersQuery } from "slices/adminApiSlice";
import { getTournamentNameDisplayMode, getTournamentPlayerName } from "utils/tournamentName";
import ABPairDrawDialog from "./ABPairDrawDialog";
import RosterImportDialog from "./RosterImportDialog";
import TournamentTabs from "./TournamentTabs";
import {
  ACTIONS,
  PAYMENT_STATUS,
  REGISTRATION_STATUS,
  actorName,
  fieldLabel,
  fieldValue,
  readableNote,
} from "./registrationHistory";
import "./tournamentRegistrations.css";

const PER_PAGE = 20;
const errorText = (e, fallback) => e?.data?.message || e?.error || fallback;
const plain = (s) =>
  String(s ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/gi, "d")
    .toLowerCase();
const statusOfReg = (reg) => reg.status || "approved"; // bản ghi cũ không có trạng thái: đã chính thức
const isPaid = (reg) => reg.payment?.status === "Paid";

function normType(eventType) {
  const s = String(eventType || "")
    .trim()
    .toLowerCase();
  if (s === "single" || s === "singles") return "single";
  if (s === "double" || s === "doubles") return "double";
  return s || "double";
}

function toUserOption(userLike) {
  if (!userLike) return null;
  const id = userLike.id || userLike._id || userLike.user;
  if (!id) return null;
  const nickname = userLike.nickname || userLike.nickName || "";
  const name = userLike.name || userLike.fullName || "";
  const phone = userLike.phone || "";
  return {
    id,
    label: [nickname || name || "Người dùng chưa đặt tên", phone].filter(Boolean).join(", "),
    name,
    nickname,
    phone,
    email: userLike.email || "",
    avatar: userLike.avatar || "",
  };
}

/* ── Ô tìm một người dùng ── */
function UserPicker({ label, value, onChange, enabled = true, helperText }) {
  const [text, setText] = useState("");
  const [keyword, setKeyword] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => setKeyword(text), 250);
    return () => clearTimeout(timer);
  }, [text]);
  const { data, isFetching } = useGetUsersQuery(
    { page: 1, keyword, role: "" },
    { skip: !enabled || keyword.trim().length < 1 }
  );
  return (
    <Autocomplete
      fullWidth
      value={value}
      onChange={(_, next) => onChange(next)}
      onInputChange={(_, next) => setText(next)}
      options={keyword.trim() ? (data?.users || []).map(toUserOption).filter(Boolean) : []}
      filterOptions={(x) => x}
      loading={isFetching || text !== keyword}
      loadingText="Đang tìm…"
      noOptionsText={keyword.trim() ? "Không tìm thấy người nào" : "Gõ tên, số điện thoại hoặc email"}
      isOptionEqualToValue={(option, v) => option.id === v.id}
      renderOption={(props, o) => (
        <li {...props} key={o.id}>
          <span>
            <b>{o.nickname || o.name || "Chưa đặt tên"}</b>
            <br />
            <span className="kit-sub">
              {[o.nickname && o.name, o.phone, o.email].filter(Boolean).join(", ")}
            </span>
          </span>
        </li>
      )}
      renderInput={(params) => (
        <TextField
          {...params}
          fullWidth
          label={label}
          placeholder="Tên, số điện thoại hoặc email"
          helperText={helperText}
        />
      )}
    />
  );
}

function Face({ src, name }) {
  const [broken, setBroken] = useState("");
  if (!src || broken === src) return <i aria-hidden="true">{String(name || "?").trim().charAt(0)}</i>;
  return <img src={src} alt="" loading="lazy" onError={() => setBroken(src)} />;
}

function Player({ player, displayMode }) {
  if (!player) {
    return (
      <div className="rg-player">
        <i aria-hidden="true">?</i>
        <div className="kit-sub">Chưa có người thứ hai</div>
      </div>
    );
  }
  const name = getTournamentPlayerName(player, displayMode);
  return (
    <div className="rg-player">
      <Face src={player.avatar} name={name} />
      <div>
        <strong>{name}</strong>
        <div className="kit-sub kit-num">
          {[
            player.phone || "Chưa có số điện thoại",
            Number(player.score) ? `điểm ${fmtRating(player.score)}` : "",
          ]
            .filter(Boolean)
            .join(", ")}
        </div>
      </div>
    </div>
  );
}

/* ── Một dòng đăng ký ── */
function Row({ reg, no, single, free, displayMode, selected, onSelect, onEdit, onHistory, onPay, onDelete }) {
  const paid = isPaid(reg);
  const status = statusOfReg(reg);
  return (
    <li
      className="kit-item rg-item"
      data-single={single || undefined}
      data-fee={!free || undefined}
      data-on={selected || undefined}
    >
      <input
        type="checkbox"
        className="rg-check"
        checked={selected}
        aria-label={`Chọn đăng ký số ${no}`}
        onChange={(e) => onSelect(reg._id, e.target.checked)}
      />
      <span className="kit-sub kit-num rg-no">{no}</span>
      <div className="rg-players">
        <Player player={reg.player1} displayMode={displayMode} />
        {single ? null : <Player player={reg.player2} displayMode={displayMode} />}
        {reg.message ? <div className="rg-note">Ghi chú: {reg.message}</div> : null}
      </div>
      <div className="rg-state">
        {free || status !== "approved" ? <StatusTag map={REGISTRATION_STATUS} value={status} /> : null}
        {reg.lookingForPartner ? <Tag tone="info">Đang tìm đồng đội</Tag> : null}
        {reg.teamFactionName ? <Tag>{reg.teamFactionName}</Tag> : null}
        {free ? null : (
          <>
            <StatusTag map={PAYMENT_STATUS} value={paid ? "Paid" : "Unpaid"} />
            {reg.payment?.paidAt ? (
              <span className="kit-sub kit-num">{fmtDateTime(reg.payment.paidAt)}</span>
            ) : null}
          </>
        )}
      </div>
      <div className="rg-when">
        <div className="kit-num">{fmtDateTime(reg.createdAt)}</div>
        <div className="kit-sub kit-num">Mã {reg.code || "chưa có"}</div>
      </div>
      <div className="rg-do">
        {!free && !paid ? (
          <span className="rg-pay">
            <Button size="small" variant="outlined" color="inherit" onClick={() => onPay(reg)}>
              Đã thu tiền
            </Button>
          </span>
        ) : null}
        <MoreMenu
          label={`Thao tác với đăng ký số ${no}`}
          items={[
            { label: "Sửa đăng ký", icon: "edit", onClick: () => onEdit(reg) },
            { label: "Lịch sử thay đổi", icon: "history", onClick: () => onHistory(reg) },
            free
              ? null
              : {
                  label: paid ? "Đánh dấu chưa thanh toán" : "Xác nhận đã thanh toán",
                  icon: paid ? "money_off" : "paid",
                  onClick: () => onPay(reg),
                },
            "-",
            { label: "Xoá đăng ký", icon: "delete", danger: true, onClick: () => onDelete(reg) },
          ]}
        />
      </div>
    </li>
  );
}

/* ── Hộp thêm, sửa một đăng ký ── */
function EditorDialog({ reg, tournamentId, single, free, onClose, onSaved }) {
  const isNew = !reg?._id;
  const [form, setForm] = useState(() => ({
    player1: toUserOption(reg?.player1),
    player2: toUserOption(reg?.player2),
    message: reg?.message || "",
    paymentStatus: free ? "Paid" : reg?.payment?.status || "Unpaid",
  }));
  const [problem, setProblem] = useState("");
  const [createRegistration, { isLoading: creating }] = useAdminCreateRegistrationMutation();
  const [updateRegistration, { isLoading: updating }] = useAdminUpdateRegistrationMutation();
  const busy = creating || updating;
  const set = (next) => {
    setProblem("");
    setForm((prev) => ({ ...prev, ...next }));
  };

  const save = async (e) => {
    e.preventDefault();
    if (!form.player1?.id) {
      setProblem(single ? "Chọn vận động viên trước khi lưu." : "Chọn vận động viên 1 trước khi lưu.");
      return;
    }
    if (!single && !form.player2?.id) {
      setProblem("Giải đôi cần đủ hai vận động viên.");
      return;
    }
    const body = {
      player1Id: form.player1.id,
      player2Id: single ? null : form.player2?.id || null,
      message: form.message || "",
      paymentStatus: free ? "Paid" : form.paymentStatus || "Unpaid",
    };
    try {
      if (isNew) await createRegistration({ tourId: tournamentId, body }).unwrap();
      else await updateRegistration({ regId: reg._id, body }).unwrap();
      toast.success(isNew ? "Đã thêm đăng ký" : "Đã lưu đăng ký");
      onSaved();
    } catch (err) {
      setProblem(errorText(err, "Chưa lưu được đăng ký. Kiểm tra kết nối rồi thử lại."));
    }
  };

  return (
    <Dialog open onClose={onClose} maxWidth="sm" fullWidth>
      <form onSubmit={save} className="kit-ask">
        <DialogTitle>
          {isNew ? "Thêm đăng ký" : `Sửa đăng ký${reg.code ? ` mã ${reg.code}` : ""}`}
        </DialogTitle>
        <DialogContent>
          <div className="kit-stack">
            <UserPicker
              label={single ? "Vận động viên" : "Vận động viên 1"}
              value={form.player1}
              onChange={(player1) => set({ player1 })}
            />
            {single ? null : (
              <UserPicker
                label="Vận động viên 2"
                value={form.player2}
                onChange={(player2) => set({ player2 })}
              />
            )}
            <TextField
              fullWidth
              label="Ghi chú"
              value={form.message}
              onChange={(e) => set({ message: e.target.value })}
              multiline
              minRows={2}
            />
            {free ? (
              <Alert severity="info">Giải miễn phí nên đăng ký được đánh dấu đã thanh toán.</Alert>
            ) : (
              <TextField
                select
                fullWidth
                label="Thanh toán"
                SelectProps={{ native: true }}
                value={form.paymentStatus}
                onChange={(e) => set({ paymentStatus: e.target.value })}
              >
                <option value="Unpaid">Chưa thanh toán</option>
                <option value="Paid">Đã thanh toán</option>
              </TextField>
            )}
            {problem ? <Alert severity="error">{problem}</Alert> : null}
          </div>
        </DialogContent>
        <DialogActions>
          <Button variant="outlined" color="inherit" onClick={onClose}>
            Huỷ
          </Button>
          <Button type="submit" variant="contained" disabled={busy}>
            {busy ? "Đang lưu…" : isNew ? "Thêm đăng ký" : "Lưu thay đổi"}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}

/* ── Lịch sử thay đổi của một đăng ký ── */
function HistoryDialog({ reg, onClose }) {
  const [page, setPage] = useState(1);
  const { data, isFetching, error, refetch } = useGetRegistrationHistoryQuery({
    regId: reg._id,
    page,
    limit: 10,
  });
  const items = data?.items || [];
  const pages = Math.max(1, data?.pages || 1);
  let body;
  if (error) {
    body = (
      <Alert
        severity="error"
        action={
          <Button size="small" onClick={refetch}>
            Tải lại
          </Button>
        }
      >
        Chưa tải được lịch sử. {errorText(error, "")}
      </Alert>
    );
  } else if (isFetching) {
    body = [1, 2, 3].map((n) => <Skeleton key={n} height={48} />);
  } else if (!items.length) {
    body = <Empty icon="history" title="Chưa có thay đổi nào" text="Đăng ký này chưa bị sửa lần nào." />;
  } else {
    body = items.map((item) => {
      const changes = item.changes || [];
      const known = changes.filter(
        (c) => fieldLabel(c.field) && fieldValue(c.field, c.from) !== fieldValue(c.field, c.to)
      );
      const technical = changes.filter((c) => !fieldLabel(c.field));
      const note = readableNote(item.note);
      return (
        <div className="rg-log" key={item._id}>
          <div className="kit-row" style={{ justifyContent: "space-between" }}>
            <span className="kit-row">
              <StatusTag map={ACTIONS} value={item.action} />
              <strong>{actorName(item)}</strong>
            </span>
            <span className="kit-sub kit-num">{fmtDateTime(item.createdAt)}</span>
          </div>
          {note ? <div className="kit-sub">{note}</div> : null}
          {known.length ? (
            <ul>
              {known.map((c) => (
                <li key={c.field}>
                  <span>{fieldLabel(c.field)}:</span>{" "}
                  {item.action === "CREATE" ? null : fieldValue(c.field, c.from)}
                  {["CREATE", "DELETE"].includes(item.action) ? null : <span> thành </span>}
                  {item.action === "DELETE" ? null : <b>{fieldValue(c.field, c.to)}</b>}
                </li>
              ))}
            </ul>
          ) : null}
          {technical.length || (item.note && !note) ? (
            <Fold title="Chi tiết kỹ thuật">
              <div className="rg-log" style={{ border: 0, padding: 0 }}>
                {item.note && !note ? <div className="kit-sub">{item.note}</div> : null}
                <ul>
                  {technical.map((c) => (
                    <li key={c.field}>
                      <span>{c.field}:</span> {fieldValue(c.field, c.from)} <span>thành</span>{" "}
                      {fieldValue(c.field, c.to)}
                    </li>
                  ))}
                </ul>
              </div>
            </Fold>
          ) : null}
        </div>
      );
    });
  }
  return (
    <Dialog open onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>Lịch sử đăng ký{reg.code ? ` mã ${reg.code}` : ""}</DialogTitle>
      <DialogContent>{body}</DialogContent>
      <DialogActions sx={{ justifyContent: "space-between" }}>
        {pages > 1 ? (
          <Pagination count={pages} page={page} onChange={(_, v) => setPage(v)} size="small" />
        ) : (
          <span />
        )}
        <Button variant="outlined" color="inherit" onClick={onClose}>
          Đóng
        </Button>
      </DialogActions>
    </Dialog>
  );
}

/* ── Người được giao quản lý đăng ký ── */
function Managers({ tournamentId }) {
  const { data = [], isLoading, error, refetch } = useListTournamentManagersQuery(tournamentId);
  const [addManager, { isLoading: adding }] = useAddTournamentManagerMutation();
  const [removeManager] = useRemoveTournamentManagerMutation();
  const [picked, setPicked] = useState(null);

  const add = async () => {
    if (!picked?.id) return;
    try {
      await addManager({ tournamentId, userId: picked.id }).unwrap();
      toast.success("Đã thêm người quản lý");
      setPicked(null);
      refetch();
    } catch (err) {
      toast.error(errorText(err, "Chưa thêm được người quản lý"));
    }
  };
  const remove = async (user, name) => {
    const ok = await confirmDialog({
      title: "Bỏ người quản lý này?",
      text: `${name} sẽ không còn quyền xác nhận thanh toán, sửa và xoá đăng ký của giải. Bạn có thể thêm lại bất cứ lúc nào.`,
      confirm: "Bỏ quyền quản lý",
      danger: true,
    });
    if (!ok) return;
    try {
      await removeManager({ tournamentId, userId: user?._id }).unwrap();
      toast.success("Đã bỏ người quản lý");
      refetch();
    } catch (err) {
      toast.error(errorText(err, "Chưa bỏ được người quản lý"));
    }
  };

  let list;
  if (error) {
    list = (
      <Alert
        severity="error"
        action={
          <Button size="small" onClick={refetch}>
            Tải lại
          </Button>
        }
      >
        Chưa tải được danh sách người quản lý. {errorText(error, "")}
      </Alert>
    );
  } else if (isLoading) list = <Skeleton height={48} />;
  else if (!data.length) list = <p className="kit-sub">Chưa giao cho ai. Hiện chỉ chủ giải và quản trị viên xử lý đăng ký.</p>;
  else {
    list = (
      <ul className="kit-list">
        {data.map((m) => {
          const user = m.user || {};
          const name = user.nickname || user.name || user.phone || "Người dùng chưa đặt tên";
          return (
            <li className="kit-item rg-manager" key={user._id || m._id} style={{ paddingLeft: 0, paddingRight: 0 }}>
              <div className="rg-player">
                <Face src={user.avatar} name={name} />
                <div>
                  <strong>{name}</strong>
                  {user.nickname && user.name ? <div className="kit-sub">{user.name}</div> : null}
                </div>
              </div>
              <div className="kit-sub">
                {[user.phone, user.email].filter(Boolean).join(", ") || "Chưa có liên hệ"}
              </div>
              <MoreMenu
                label={`Thao tác với ${name}`}
                items={[
                  {
                    label: "Chép mã người dùng",
                    icon: "content_copy",
                    onClick: () =>
                      navigator.clipboard
                        .writeText(String(user._id || ""))
                        .then(() => toast.success("Đã chép mã người dùng"))
                        .catch(() => toast.error("Trình duyệt không cho chép")),
                  },
                  "-",
                  {
                    label: "Bỏ quyền quản lý",
                    icon: "person_remove",
                    danger: true,
                    onClick: () => remove(user, name),
                  },
                ]}
              />
            </li>
          );
        })}
      </ul>
    );
  }

  return (
    <Section
      title="Người quản lý đăng ký"
      desc="Những người này được xác nhận thanh toán, sửa và xoá đăng ký của giải."
    >
      <div className="kit-stack">
        {list}
        <div className="rg-add">
          <UserPicker label="Thêm người" value={picked} onChange={setPicked} />
          <Button variant="outlined" color="inherit" onClick={add} disabled={!picked || adding}>
            Thêm quản lý
          </Button>
        </div>
      </div>
    </Section>
  );
}

const NO_FILTER = { q: "", pay: "", status: "" };

export default function AdminTournamentRegistrations() {
  const { id } = useParams();
  const { data: tournament, error: tournamentError } = useGetTournamentQuery(id);
  const {
    data: registrations = [],
    isLoading,
    error: registrationsError,
    refetch,
  } = useGetRegistrationsQuery(id);
  const [updatePayment] = useUpdatePaymentMutation();
  const [deleteRegistration] = useDeleteRegistrationMutation();

  const eventType = normType(tournament?.eventType);
  const single = eventType === "single";
  const free = tournament?.isFreeRegistration === true;
  const displayMode = getTournamentNameDisplayMode(tournament);
  const unit = single ? "người" : "cặp";

  const [importOpen, setImportOpen] = useState(false);
  const [abOpen, setAbOpen] = useState(false);
  const [editing, setEditing] = useState(null); // {} là thêm mới, bản ghi là sửa
  const [historyReg, setHistoryReg] = useState(null);
  const [selected, setSelected] = useState(() => new Set());
  const [working, setWorking] = useState(false);
  const [page, setPage] = useState(1);
  const [filter, setFilter] = useState(NO_FILTER);
  const patchFilter = (next) => {
    setFilter((f) => ({ ...f, ...next }));
    setPage(1);
  };

  /* ── Đếm và lọc ── */
  const count = useMemo(() => {
    const by = (fn) => registrations.filter(fn).length;
    return {
      approved: by((r) => statusOfReg(r) === "approved"),
      waiting: by((r) => statusOfReg(r) === "waitlisted"),
      paid: by(isPaid),
      unpaid: by((r) => !isPaid(r)),
      other: by((r) => ["rejected", "withdrawn"].includes(statusOfReg(r))),
    };
  }, [registrations]);
  const filtered = useMemo(() => {
    const words = plain(filter.q).split(/\s+/).filter(Boolean);
    return registrations.filter((r) => {
      if (filter.pay && (filter.pay === "Paid") !== isPaid(r)) return false;
      if (filter.status && statusOfReg(r) !== filter.status) return false;
      if (!words.length) return true;
      const hay = plain(
        [r.code, r.message, r.player1, r.player2]
          .flatMap((x) => (x && typeof x === "object" ? [x.fullName, x.nickName, x.phone] : [x]))
          .join(" ")
      );
      return words.every((w) => hay.includes(w));
    });
  }, [registrations, filter]);
  const filtering = Boolean(filter.q || filter.pay || filter.status);
  const totalPages = Math.max(1, Math.ceil(filtered.length / PER_PAGE));
  const paged = filtered.slice((page - 1) * PER_PAGE, page * PER_PAGE);

  useEffect(() => {
    if (page > totalPages) setPage(totalPages);
  }, [page, totalPages]);
  // Bỏ chọn những đăng ký không còn trong danh sách (vừa bị xoá)
  useEffect(() => {
    const alive = new Set(registrations.map((r) => r._id));
    setSelected((prev) => {
      const next = [...prev].filter((x) => alive.has(x));
      return next.length === prev.size ? prev : new Set(next);
    });
  }, [registrations]);

  /* ── Chọn nhiều ── */
  const pageIds = paged.map((r) => r._id);
  const onPage = pageIds.filter((x) => selected.has(x)).length;
  const hiddenPicked = selected.size - onPage;
  const select = (ids, on) =>
    setSelected((prev) => {
      const next = new Set(prev);
      ids.forEach((x) => (on ? next.add(x) : next.delete(x)));
      return next;
    });

  /* ── Thao tác ── */
  const nameOf = (reg) =>
    [reg.player1, single ? null : reg.player2]
      .filter(Boolean)
      .map((p) => getTournamentPlayerName(p, displayMode))
      .join(" và ");

  const togglePayment = async (reg) => {
    if (free) return;
    const status = isPaid(reg) ? "Unpaid" : "Paid";
    try {
      await updatePayment({ regId: reg._id, status }).unwrap();
      toast.success(status === "Paid" ? "Đã xác nhận thanh toán" : "Đã đánh dấu chưa thanh toán");
      refetch();
    } catch (err) {
      toast.error(errorText(err, "Chưa đổi được trạng thái thanh toán"));
    }
  };

  const removeOne = async (reg) => {
    const ok = await confirmDialog({
      title: "Xoá đăng ký này?",
      text: `Đăng ký của ${nameOf(reg)} sẽ bị xoá và không khôi phục được.`,
      items: [
        !free && isPaid(reg) ? "Đăng ký này đã thanh toán, nhớ hoàn tiền nếu cần." : "",
        count.waiting && statusOfReg(reg) === "approved"
          ? `Đăng ký đang chờ lâu nhất có thể được đưa lên thay vào chỗ trống.`
          : "",
      ].filter(Boolean),
      confirm: "Xoá đăng ký",
      danger: true,
    });
    if (!ok) return;
    try {
      await deleteRegistration(reg._id).unwrap();
      toast.success("Đã xoá đăng ký");
      refetch();
    } catch (err) {
      toast.error(errorText(err, "Chưa xoá được đăng ký"));
    }
  };

  // Làm cùng một việc cho mọi đăng ký đã chọn; cái nào lỗi thì giữ lại trong phần đang chọn
  const runBulk = async (run, done, failed) => {
    const ids = [...selected];
    if (!ids.length) return;
    setWorking(true);
    const results = await Promise.allSettled(ids.map((regId) => run(regId).unwrap()));
    const bad = ids.filter((_, i) => results[i].status === "rejected");
    setWorking(false);
    setSelected(new Set(bad));
    refetch();
    if (bad.length < ids.length) toast.success(`${done} ${fmtNumber(ids.length - bad.length)} đăng ký`);
    if (bad.length) {
      const why = results.find((r) => r.status === "rejected")?.reason;
      toast.error(`${failed} ${fmtNumber(bad.length)} đăng ký. ${errorText(why, "Thử lại sau.")}`);
    }
  };
  const bulkPayment = (status) =>
    runBulk(
      (regId) => updatePayment({ regId, status }),
      status === "Paid" ? "Đã xác nhận thanh toán" : "Đã đánh dấu chưa thanh toán",
      "Chưa đổi được thanh toán của"
    );
  const bulkDelete = async () => {
    const picked = registrations.filter((r) => selected.has(r._id));
    const paid = free ? 0 : picked.filter(isPaid).length;
    const ok = await confirmDialog({
      title: `Xoá ${fmtNumber(selected.size)} đăng ký đã chọn?`,
      text: "Các đăng ký này sẽ bị xoá và không khôi phục được.",
      items: [
        paid ? `${fmtNumber(paid)} đăng ký đã thanh toán, nhớ hoàn tiền nếu cần.` : "",
        hiddenPicked ? `${fmtNumber(hiddenPicked)} đăng ký không nằm trên trang đang xem.` : "",
      ].filter(Boolean),
      confirm: "Xoá đăng ký",
      danger: true,
    });
    if (ok) await runBulk((regId) => deleteRegistration(regId), "Đã xoá", "Chưa xoá được");
  };

  /* ── Vẽ ── */
  const max = Number(tournament?.maxPairs) || 0;
  const togglePick = (key, value) => patchFilter({ [key]: filter[key] === value ? "" : value });
  const addButton = (
    <Button variant="contained" startIcon={<Icon>add</Icon>} onClick={() => setEditing({})}>
      Thêm đăng ký
    </Button>
  );

  let body;
  if (registrationsError) {
    body = (
      <div className="kit-card-body">
        <Alert
          severity="error"
          action={
            <Button size="small" onClick={refetch}>
              Tải lại
            </Button>
          }
        >
          Chưa tải được danh sách đăng ký. {errorText(registrationsError, "")}
        </Alert>
      </div>
    );
  } else if (isLoading) {
    body = (
      <div className="kit-card-body" aria-busy="true">
        {[1, 2, 3, 4, 5].map((n) => (
          <Skeleton key={n} height={56} />
        ))}
      </div>
    );
  } else if (!registrations.length) {
    body = (
      <Empty
        icon="group_add"
        title="Chưa có đăng ký nào"
        text="Vận động viên tự đăng ký ở trang giải. Bạn cũng có thể thêm từng đăng ký hoặc nhập cả danh sách từ Excel."
        action={
          <Button variant="outlined" color="inherit" onClick={() => setImportOpen(true)}>
            Nhập từ Excel
          </Button>
        }
      />
    );
  } else if (!filtered.length) {
    body = (
      <Empty
        icon="search_off"
        title="Không có đăng ký nào khớp"
        text="Thử gõ ngắn hơn hoặc bỏ bớt điều kiện lọc."
        action={
          <Button variant="outlined" color="inherit" onClick={() => patchFilter(NO_FILTER)}>
            Xoá lọc
          </Button>
        }
      />
    );
  } else {
    const allPicked = onPage === pageIds.length;
    body = (
      <>
        <div className="rg-head">
          <label>
            <input
              type="checkbox"
              className="rg-check"
              checked={allPicked}
              ref={(el) => {
                if (el) el.indeterminate = onPage > 0 && !allPicked;
              }}
              onChange={(e) => select(pageIds, e.target.checked)}
            />
            Chọn cả trang này
          </label>
        </div>
        <ul className="kit-list">
          {paged.map((reg, i) => (
            <Row
              key={reg._id}
              reg={reg}
              no={(page - 1) * PER_PAGE + i + 1}
              single={single}
              free={free}
              displayMode={displayMode}
              selected={selected.has(reg._id)}
              onSelect={(regId, on) => select([regId], on)}
              onEdit={setEditing}
              onHistory={setHistoryReg}
              onPay={togglePayment}
              onDelete={removeOne}
            />
          ))}
        </ul>
        <div className="kit-pager">
          <span>
            {(page - 1) * PER_PAGE + 1} đến {(page - 1) * PER_PAGE + paged.length} trong{" "}
            {fmtNumber(filtered.length)} đăng ký
          </span>
          {totalPages > 1 ? (
            <Pagination color="primary" count={totalPages} page={page} onChange={(_, v) => setPage(v)} />
          ) : null}
        </div>
      </>
    );
  }

  return (
    <DashboardLayout>
      <DashboardNavbar />
      <PageTop
        title={tournament?.name}
        desc={
          tournament
            ? `Danh sách đăng ký, ${single ? "giải đơn" : "giải đôi"}, thi đấu ${fmtDateRange(
                tournament.startDate,
                tournament.endDate
              )}.`
            : "Danh sách đăng ký của giải."
        }
        actions={
          <>
            <MoreMenu
              label="Cách nhập khác"
              items={[
                {
                  label: "Nhập đăng ký bằng AI",
                  hint: "Từ bảng tính, danh sách dán tay hoặc Google Sheets",
                  icon: "smart_toy",
                  to: `/admin/ai-registration-import?t=${encodeURIComponent(id)}`,
                },
                single
                  ? null
                  : {
                      label: "Bốc thăm ghép cặp A và B",
                      hint: "Nhập hai danh sách theo trình rồi bốc thăm",
                      icon: "casino",
                      onClick: () => setAbOpen(true),
                    },
              ]}
            />
            <Button
              variant="outlined"
              color="inherit"
              startIcon={<Icon>upload_file</Icon>}
              onClick={() => setImportOpen(true)}
            >
              Nhập từ Excel
            </Button>
            {addButton}
          </>
        }
      />
      <TournamentTabs id={id} active="registrations" />
      <div className="kit-stack">
        {tournamentError ? (
          <Alert severity="error">Chưa tải được thông tin giải. {errorText(tournamentError, "")}</Alert>
        ) : null}
        {registrationsError || isLoading ? null : (
          <Stats
            items={[
              {
                label: "Đăng ký chính thức",
                value: max ? `${fmtNumber(count.approved)}/${fmtNumber(max)}` : fmtNumber(count.approved),
                note: max
                  ? count.approved >= max
                    ? "Đã đủ chỗ"
                    : `Còn ${fmtNumber(max - count.approved)} chỗ`
                  : `Tính theo ${unit}, không giới hạn`,
                tone: max && count.approved >= max ? "good" : undefined,
                active: filter.status === "approved",
                onClick: () => togglePick("status", "approved"),
              },
              {
                label: "Chờ chỗ trống",
                value: fmtNumber(count.waiting),
                note: "Đăng ký sau khi đã đủ chỗ",
                tone: count.waiting ? "warn" : undefined,
                active: filter.status === "waitlisted",
                onClick: () => togglePick("status", "waitlisted"),
              },
              free
                ? { label: "Lệ phí", value: "Miễn phí", note: "Không cần xác nhận thanh toán" }
                : {
                    label: "Chưa thanh toán",
                    value: fmtNumber(count.unpaid),
                    note: count.unpaid ? "Cần thu hoặc xác nhận" : "Đã thu đủ",
                    tone: count.unpaid ? "warn" : undefined,
                    active: filter.pay === "Unpaid",
                    onClick: () => togglePick("pay", "Unpaid"),
                  },
              free
                ? null
                : {
                    label: "Đã thanh toán",
                    value: fmtNumber(count.paid),
                    active: filter.pay === "Paid",
                    onClick: () => togglePick("pay", "Paid"),
                  },
            ]}
          />
        )}
        <FilterBar onClear={filtering ? () => patchFilter(NO_FILTER) : undefined}>
          <SearchBox
            value={filter.q}
            onChange={(q) => patchFilter({ q })}
            placeholder="Tìm tên, số điện thoại, mã đăng ký"
          />
          {free ? null : (
            <Pick
              label="Thanh toán"
              value={filter.pay}
              onChange={(pay) => patchFilter({ pay })}
              options={[
                { value: "", label: "Tất cả" },
                { value: "Unpaid", label: "Chưa thanh toán" },
                { value: "Paid", label: "Đã thanh toán" },
              ]}
            />
          )}
          {count.waiting || count.other || filter.status ? (
            <Pick
              label="Trạng thái"
              value={filter.status}
              onChange={(status) => patchFilter({ status })}
              options={[
                { value: "", label: "Tất cả" },
                ...Object.entries(REGISTRATION_STATUS).map(([value, s]) => ({ value, label: s.label })),
              ]}
            />
          ) : null}
        </FilterBar>
        <Section flush className="rg-card">
          {body}
        </Section>
        {selected.size ? (
          <div className="rg-bulk" role="region" aria-label="Thao tác với đăng ký đã chọn">
            <span>
              Đã chọn <b>{fmtNumber(selected.size)}</b> đăng ký
              {hiddenPicked ? `, ${fmtNumber(hiddenPicked)} không nằm trên trang này` : ""}
            </span>
            <div className="kit-row">
              <Button variant="text" color="inherit" disabled={working} onClick={() => setSelected(new Set())}>
                Bỏ chọn
              </Button>
              <Button variant="outlined" color="error" disabled={working} onClick={bulkDelete}>
                Xoá đăng ký
              </Button>
              {free ? null : (
                <>
                  <Button
                    variant="outlined"
                    color="inherit"
                    disabled={working}
                    onClick={() => bulkPayment("Unpaid")}
                  >
                    Đánh dấu chưa thanh toán
                  </Button>
                  <Button
                    variant="outlined"
                    color="inherit"
                    startIcon={<Icon>paid</Icon>}
                    disabled={working}
                    onClick={() => bulkPayment("Paid")}
                  >
                    Xác nhận đã thanh toán
                  </Button>
                </>
              )}
            </div>
          </div>
        ) : null}
        <Managers tournamentId={id} />
      </div>
      <Footer />

      {editing ? (
        <EditorDialog
          key={editing._id || "moi"}
          reg={editing}
          tournamentId={id}
          single={single}
          free={free}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            refetch();
          }}
        />
      ) : null}
      {historyReg ? (
        <HistoryDialog key={historyReg._id} reg={historyReg} onClose={() => setHistoryReg(null)} />
      ) : null}
      <RosterImportDialog
        open={importOpen}
        onClose={() => setImportOpen(false)}
        tournamentId={id}
        eventType={eventType}
        onDone={() => refetch()}
      />
      <ABPairDrawDialog
        open={abOpen}
        onClose={() => setAbOpen(false)}
        tournamentId={id}
        onDone={() => refetch()}
      />
    </DashboardLayout>
  );
}
