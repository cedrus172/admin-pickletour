/* eslint-disable react/prop-types */
// src/layouts/pcoin/PcoinPage.jsx
// Phần PCoin trong trang Quản lý người dùng: tổng quan, số dư từng tài khoản, nạp, trừ, lịch sử, giá tính năng.
import { useEffect, useState } from "react";
import { toast } from "react-toastify";
import Icon from "@mui/material/Icon";
import {
  Avatar,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  TextField,
} from "dreamspos/ui";
import {
  Empty,
  FilterBar,
  MoreMenu,
  Pick,
  SearchBox,
  Section,
  Segments,
  Stats,
  StatusTag,
  fmtDateTime,
  fmtNumber,
  promptDialog,
} from "dreamspos/kit";
import {
  useAdjustPcoinMutation,
  useGetPcoinSummaryQuery,
  useGetPcoinTransactionsQuery,
  useGetPcoinUsersQuery,
  useSetPcoinPricesMutation,
} from "slices/pcoinAdminApiSlice";
import { LoadError, LoadRows, Pager, errorText } from "../noidung/parts";

export const TX_TYPE = {
  topup: { label: "Nạp", color: "success", tone: "good" },
  deduct: { label: "Quản trị viên trừ", color: "warning", tone: "warn" },
  spend: { label: "Sử dụng", color: "info", tone: "info" },
  refund: { label: "Hoàn lại", color: "secondary", tone: "purple" },
};
const FEATURE = { highlightVar: "Video Highlight và VAR" };
const SIZES = [20, 50, 100];
const QUICK = [5, 10, 20, 50, 100, 500];
const USER_COLUMNS = "minmax(0, 1.6fr) minmax(0, 1.4fr) 130px 130px";
const TX_COLUMNS = "minmax(0, 1.4fr) 150px 130px minmax(0, 1.4fr)";

const nameOf = (u) => u?.name || u?.nickname || u?.phone || "Chưa có tên";
const subOf = (u) =>
  [u?.name && u.nickname !== u.name ? u.nickname : "", u?.phone].filter(Boolean).join(", ");
const digits = (v) => v.replace(/[^\d]/g, "").slice(0, 9);

function useDebounced(value, ms = 350) {
  const [late, setLate] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setLate(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return late;
}

function Person({ user, sub }) {
  return (
    <div className="bc-user">
      <Avatar src={user?.avatar || undefined} alt="">
        {nameOf(user).charAt(0).toUpperCase()}
      </Avatar>
      <div>
        <div className="kit-item-name">{user ? nameOf(user) : "Tài khoản đã xoá"}</div>
        <div className="kit-sub">{sub ?? subOf(user)}</div>
      </div>
    </div>
  );
}

/** Hộp nạp, trừ PCoin. Dùng ở phần PCoin và ở danh sách tài khoản. */
export function PcoinAdjustDialog({ user, initialMode, onClose }) {
  const [mode, setMode] = useState(initialMode || "topup");
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [adjust, { isLoading }] = useAdjustPcoinMutation();
  useEffect(() => {
    setMode(initialMode || "topup");
    setAmount("");
    setNote("");
  }, [user?._id, initialMode]);
  if (!user) return null;

  const adding = mode === "topup";
  const n = Math.trunc(Number(amount) || 0);
  const balance = Number(user.pcoin || 0);
  const short = !adding && n > balance;
  const after = adding ? balance + n : balance - n;

  const submit = async () => {
    try {
      const r = await adjust({ id: user._id, amount: adding ? n : -n, note }).unwrap();
      toast.success(
        `Đã ${adding ? "nạp" : "trừ"} ${fmtNumber(n)} PCoin. Số dư mới: ${fmtNumber(r.balance)}`
      );
      onClose(r.balance);
    } catch (e) {
      toast.error(errorText(e, "Chưa thực hiện được"));
    }
  };

  let help = "Mỗi lần nạp hoặc trừ đều được ghi vào lịch sử.";
  if (short) help = `Chỉ còn ${fmtNumber(balance)} PCoin, không đủ để trừ`;
  else if (n) help = `Số dư sẽ từ ${fmtNumber(balance)} thành ${fmtNumber(after)} PCoin`;

  return (
    <Dialog open onClose={isLoading ? undefined : () => onClose()} maxWidth="xs" fullWidth>
      <DialogTitle>{adding ? "Nạp PCoin" : "Trừ PCoin"}</DialogTitle>
      <DialogContent dividers>
        <div className="ct-form">
          <Person
            user={user}
            sub={[subOf(user), `đang có ${fmtNumber(balance)} PCoin`].filter(Boolean).join(", ")}
          />
          <div>
            <Segments
              label="Nạp hay trừ"
              value={mode}
              onChange={setMode}
              options={[
                { value: "topup", label: "Nạp thêm" },
                { value: "deduct", label: "Trừ bớt" },
              ]}
            />
          </div>
          <TextField
            label="Số PCoin"
            autoFocus
            inputProps={{ inputMode: "numeric" }}
            value={amount ? fmtNumber(amount) : ""}
            onChange={(e) => setAmount(digits(e.target.value))}
            error={short}
            helperText={help}
            fullWidth
          />
          <div className="kit-row">
            {QUICK.map((v) => (
              <Button
                key={v}
                size="small"
                variant="outlined"
                color={n === v ? "primary" : "inherit"}
                onClick={() => setAmount(String(v))}
              >
                {v}
              </Button>
            ))}
          </div>
          <TextField
            label="Ghi chú"
            placeholder="Ví dụ: chuyển khoản 50.000đ ngày 18/11"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            multiline
            minRows={2}
            inputProps={{ maxLength: 300 }}
            fullWidth
          />
        </div>
      </DialogContent>
      <DialogActions>
        <Button variant="outlined" color="inherit" onClick={() => onClose()} disabled={isLoading}>
          Huỷ
        </Button>
        <Button
          variant="contained"
          color={adding ? "primary" : "error"}
          disabled={n <= 0 || short || isLoading}
          onClick={submit}
        >
          {isLoading ? "Đang lưu…" : `${adding ? "Nạp" : "Trừ"} ${n ? fmtNumber(n) : ""} PCoin`}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

function Price({ value }) {
  const [save, { isLoading }] = useSetPcoinPricesMutation();
  const edit = async () => {
    const next = await promptDialog({
      title: "Giá tạo một video Highlight và VAR",
      text: "Người dùng bị trừ số PCoin này khi tạo video. Nhập 0 là miễn phí.",
      label: "Số PCoin",
      value: String(value ?? ""),
      type: "number",
      required: true,
      confirm: "Lưu giá",
      validate: (v) => (/^\d+$/.test(String(v).trim()) ? "" : "Nhập số nguyên từ 0 trở lên"),
    });
    if (next === null || Number(next) === value) return;
    try {
      await save({ highlightVar: Number(next) }).unwrap();
      toast.success("Đã lưu giá mới");
    } catch (e) {
      toast.error(errorText(e, "Chưa lưu được giá"));
    }
  };
  return (
    <Section
      flush
      title="Giá tạo một video Highlight và VAR"
      desc="Video lỗi hoặc huỷ trước khi phân tích sẽ tự hoàn PCoin."
      actions={
        <div className="kit-row">
          <strong className="ct-strong">
            {value === 0 ? "Miễn phí" : `${fmtNumber(value ?? 0)} PCoin`}
          </strong>
          <Button
            size="small"
            variant="outlined"
            color="inherit"
            onClick={edit}
            disabled={isLoading || value == null}
          >
            Đổi giá
          </Button>
        </div>
      }
    />
  );
}

function Users({ tabs, onAdjust, onHistory }) {
  const [text, setText] = useState("");
  const [only, setOnly] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const q = useDebounced(text);
  useEffect(() => setPage(1), [q, only]);
  const { data, error, isFetching, refetch } = useGetPcoinUsersQuery({
    q,
    onlyBalance: only,
    page,
    pageSize,
  });
  const users = data?.users || [];
  const filtering = Boolean(text || only);
  const clear = () => {
    setText("");
    setOnly("");
  };

  let body;
  if (error && !data) body = <LoadError what="số dư" error={error} onRetry={refetch} />;
  else if (!data) body = <LoadRows />;
  else if (!users.length) {
    body = (
      <Empty
        icon="search_off"
        title="Không có tài khoản nào khớp"
        action={
          filtering ? (
            <Button variant="outlined" color="inherit" onClick={clear}>
              Xoá lọc
            </Button>
          ) : null
        }
      />
    );
  } else {
    body = (
      <>
        <ul className="kit-list" aria-busy={isFetching}>
          {users.map((u) => (
            <li key={u._id} className="kit-item ct-row" style={{ "--ct": USER_COLUMNS }}>
              <Person user={u} />
              <div className="kit-sub">{u.email || "Chưa có email"}</div>
              <div className={u.pcoin > 0 ? "ct-strong kit-num" : "kit-sub"}>
                {fmtNumber(u.pcoin || 0)} PCoin
              </div>
              <div className="ct-do">
                <Button size="small" variant="outlined" onClick={() => onAdjust(u, "topup")}>
                  Nạp
                </Button>
                <MoreMenu
                  items={[
                    { label: "Xem lịch sử", icon: "history", onClick: () => onHistory(u) },
                    {
                      label: "Trừ PCoin",
                      icon: "remove_circle_outline",
                      danger: true,
                      disabled: !u.pcoin,
                      onClick: () => onAdjust(u, "deduct"),
                    },
                  ]}
                />
              </div>
            </li>
          ))}
        </ul>
        <Pager
          page={page}
          pageSize={pageSize}
          shown={users.length}
          total={data.total || 0}
          unit="tài khoản"
          sizes={SIZES}
          onPage={setPage}
          onPageSize={(v) => {
            setPageSize(Number(v));
            setPage(1);
          }}
        />
      </>
    );
  }

  return (
    <>
      <FilterBar onClear={filtering ? clear : undefined} end={<Reload {...{ refetch, isFetching }} />}>
        {tabs}
        <SearchBox
          label="Tìm tài khoản"
          placeholder="Tên, biệt danh, số điện thoại, email"
          value={text}
          onChange={setText}
        />
        <Pick
          label="Số dư"
          value={only}
          onChange={setOnly}
          options={[
            { value: "", label: "Tất cả" },
            { value: "1", label: "Đang có PCoin" },
          ]}
        />
      </FilterBar>
      <Section flush className="ct-flat">
        {body}
      </Section>
    </>
  );
}

function Reload({ refetch, isFetching }) {
  return (
    <Button
      variant="outlined"
      color="inherit"
      startIcon={<Icon>refresh</Icon>}
      onClick={refetch}
      disabled={isFetching}
    >
      Tải lại
    </Button>
  );
}

function Transactions({ tabs, user, onClearUser }) {
  const [type, setType] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  useEffect(() => setPage(1), [type, user?._id]);
  const { data, error, isFetching, refetch } = useGetPcoinTransactionsQuery({
    user: user?._id || "",
    type,
    page,
    pageSize,
  });
  const rows = data?.transactions || [];
  const filtering = Boolean(type || user);
  const clear = () => {
    setType("");
    onClearUser();
  };

  let body;
  if (error && !data) body = <LoadError what="lịch sử" error={error} onRetry={refetch} />;
  else if (!data) body = <LoadRows />;
  else if (!rows.length) {
    body = (
      <Empty
        icon="receipt_long"
        title={filtering ? "Không có giao dịch nào khớp" : "Chưa có giao dịch nào"}
      />
    );
  } else {
    body = (
      <>
        <ul className="kit-list" aria-busy={isFetching}>
          {rows.map((t) => {
            const feature = t.feature ? FEATURE[t.feature] || t.feature : "";
            const auto = t.type === "spend" || t.type === "refund";
            const by = t.by?.name || (auto ? "Hệ thống tự ghi" : "");
            return (
              <li key={t._id} className="kit-item ct-row" style={{ "--ct": TX_COLUMNS }}>
                <Person user={t.user} />
                <div>
                  <StatusTag map={TX_TYPE} value={t.type} />
                  <div className="kit-sub">{fmtDateTime(t.createdAt)}</div>
                </div>
                <div className="kit-num">
                  <strong className={t.amount > 0 ? "ct-good" : "ct-bad"}>
                    {t.amount > 0 ? "+" : "-"}
                    {fmtNumber(Math.abs(t.amount))}
                  </strong>
                  <div className="kit-sub">còn {fmtNumber(t.balanceAfter)}</div>
                </div>
                <div>
                  <div>{t.note || feature || "Không ghi chú"}</div>
                  <div className="kit-sub">
                    {[t.note ? feature : "", by].filter(Boolean).join(", ")}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
        <Pager
          page={page}
          pageSize={pageSize}
          shown={rows.length}
          total={data.total || 0}
          unit="giao dịch"
          sizes={SIZES}
          onPage={setPage}
          onPageSize={(v) => {
            setPageSize(Number(v));
            setPage(1);
          }}
        />
      </>
    );
  }

  return (
    <>
      <FilterBar onClear={filtering ? clear : undefined} end={<Reload {...{ refetch, isFetching }} />}>
        {tabs}
        <Pick
          label="Loại"
          value={type}
          onChange={setType}
          options={[
            { value: "", label: "Tất cả" },
            ...Object.entries(TX_TYPE).map(([value, { label }]) => ({ value, label })),
          ]}
        />
      </FilterBar>
      <Section
        flush
        className={user ? undefined : "ct-flat"}
        title={user ? `Giao dịch của ${nameOf(user)}` : undefined}
        actions={
          user ? (
            <Button size="small" variant="outlined" color="inherit" onClick={onClearUser}>
              Xem của mọi người
            </Button>
          ) : null
        }
      >
        {body}
      </Section>
    </>
  );
}

/** Nội dung quản lý PCoin, nhúng trong trang Quản lý người dùng. */
export function PcoinPanel() {
  const [tab, setTab] = useState("users");
  const [adjust, setAdjust] = useState(null); // { user, mode }
  const [historyUser, setHistoryUser] = useState(null);
  const { data: s, error, refetch } = useGetPcoinSummaryQuery();
  const num = (v) => (s ? fmtNumber(v || 0) : undefined);
  const tabs = (
    <Segments
      label="Xem"
      value={tab}
      onChange={setTab}
      options={[
        { value: "users", label: "Số dư" },
        { value: "history", label: "Lịch sử" },
      ]}
    />
  );

  return (
    <>
      {error && !s ? (
        <LoadError what="tổng quan PCoin" error={error} onRetry={refetch} />
      ) : (
        <Stats
          items={[
            {
              label: "PCoin người dùng đang giữ",
              value: num(s?.totalBalance),
              note: s ? `${fmtNumber(s.usersWithBalance || 0)} tài khoản` : undefined,
            },
            {
              label: "Đã nạp",
              value: num(s?.topup?.total),
              note: s ? `${fmtNumber(s.topup?.count || 0)} lần` : undefined,
            },
            {
              label: "Đã dùng",
              value: num((s?.spend?.total || 0) - (s?.refund?.total || 0)),
              note: s
                ? `${fmtNumber(s.spend?.count || 0)} video, đã hoàn ${fmtNumber(s.refund?.total || 0)}`
                : undefined,
            },
            {
              label: "Quản trị viên đã trừ",
              value: num(s?.deduct?.total),
              note: s ? `${fmtNumber(s.deduct?.count || 0)} lần` : undefined,
            },
          ]}
        />
      )}
      <Price value={s?.prices?.highlightVar} />
      {tab === "users" ? (
        <Users
          tabs={tabs}
          onAdjust={(user, mode) => setAdjust({ user, mode })}
          onHistory={(u) => {
            setHistoryUser(u);
            setTab("history");
          }}
        />
      ) : (
        <Transactions tabs={tabs} user={historyUser} onClearUser={() => setHistoryUser(null)} />
      )}
      {adjust ? (
        <PcoinAdjustDialog
          user={adjust.user}
          initialMode={adjust.mode}
          onClose={() => setAdjust(null)}
        />
      ) : null}
    </>
  );
}
