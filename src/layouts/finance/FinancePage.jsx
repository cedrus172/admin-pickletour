/* eslint-disable react/prop-types */
// src/layouts/finance/FinancePage.jsx — Thu chi giải đấu và lợi nhuận
import { useMemo, useState } from "react";
import Icon from "@mui/material/Icon";
import {
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  MenuItem,
  TextField,
} from "dreamspos/ui";
import { toast } from "react-toastify";
import {
  Empty,
  FilterBar,
  MoreMenu,
  PageTop,
  Pick,
  Section,
  Segments,
  Stats,
  Tag,
  confirmDialog,
  fmtDate,
  fmtMoney,
  fmtNumber,
} from "dreamspos/kit";
import DashboardLayout from "examples/LayoutContainers/DashboardLayout";
import DashboardNavbar from "examples/Navbars/DashboardNavbar";
import Footer from "examples/Footer";
import {
  useGetFinanceEntriesQuery,
  useGetFinanceSummaryQuery,
  useCreateFinanceEntryMutation,
  useDeleteFinanceEntryMutation,
} from "slices/financeApiSlice";
import { DatePick, LoadError, LoadRows, errorText, todayStr } from "../noidung/parts";

// Giá trị gửi lên máy chủ, đổi chữ là lệch thống kê theo hạng mục
const REVENUE_CATS = ["Vé", "Tài trợ", "Đăng ký", "Bán đồ", "Khác"];
const EXPENSE_CATS = [
  "Thuê sân",
  "Giải thưởng",
  "Nhân sự",
  "Thiết bị",
  "Marketing",
  "Ăn uống",
  "Khác",
];
const LIMIT = 100;
const NO_FILTER = { from: "", to: "", tournamentName: "", type: "" };
const signed = (it) => `${it.type === "revenue" ? "+" : "-"}${fmtMoney(it.amount)}`;

function EntryDialog({ onClose, names }) {
  const [createEntry, { isLoading }] = useCreateFinanceEntryMutation();
  const [form, setForm] = useState({
    type: "revenue",
    amount: "",
    category: "",
    tournamentName: "",
    person: "",
    occurredAt: todayStr(),
    note: "",
  });
  const [tried, setTried] = useState(false);
  const set = (k) => (e) => setForm((s) => ({ ...s, [k]: e.target.value }));
  const amount = Number(form.amount);
  const income = form.type === "revenue";

  const save = async (more) => {
    setTried(true);
    if (!(amount > 0)) return;
    try {
      await createEntry({
        type: form.type,
        amount,
        category: form.category.trim(),
        tournamentName: form.tournamentName.trim(),
        person: form.person.trim(),
        occurredAt: form.occurredAt,
        note: form.note.trim(),
      }).unwrap();
      toast.success(`Đã ghi khoản ${income ? "thu" : "chi"} ${fmtMoney(amount)}`);
      if (!more) {
        onClose();
        return;
      }
      setTried(false);
      setForm((s) => ({ ...s, amount: "", note: "", person: "" }));
    } catch (err) {
      toast.error(errorText(err, "Chưa ghi được khoản này"));
    }
  };

  return (
    <Dialog open onClose={isLoading ? undefined : onClose} maxWidth="sm" fullWidth>
      <DialogTitle>Ghi khoản thu chi</DialogTitle>
      <DialogContent dividers>
        <div className="ct-form">
          <div>
            <Segments
              label="Thu hay chi"
              value={form.type}
              onChange={(v) => setForm((s) => ({ ...s, type: v, category: "" }))}
              options={[
                { value: "revenue", label: "Khoản thu" },
                { value: "expense", label: "Khoản chi" },
              ]}
            />
          </div>
          <TextField
            className="ct-6"
            label="Số tiền (đồng)"
            required
            autoFocus
            inputProps={{ inputMode: "numeric" }}
            value={form.amount ? fmtNumber(form.amount) : ""}
            onChange={(e) =>
              setForm((s) => ({ ...s, amount: e.target.value.replace(/[^\d]/g, "") }))
            }
            error={tried && !(amount > 0)}
            helperText={tried && !(amount > 0) ? "Hãy nhập số tiền" : undefined}
            fullWidth
          />
          <TextField
            className="ct-6"
            label="Ngày"
            type="date"
            value={form.occurredAt}
            onChange={set("occurredAt")}
            fullWidth
          />
          <TextField
            className="ct-6"
            select
            label="Hạng mục"
            value={form.category}
            onChange={set("category")}
            fullWidth
          >
            <MenuItem value="">Không phân loại</MenuItem>
            {(income ? REVENUE_CATS : EXPENSE_CATS).map((c) => (
              <MenuItem key={c} value={c}>
                {c}
              </MenuItem>
            ))}
          </TextField>
          <TextField
            className="ct-6"
            label={income ? "Người thu" : "Người chi"}
            value={form.person}
            onChange={set("person")}
            fullWidth
          />
          <TextField
            label="Tên giải đấu"
            helperText="Để trống nếu là khoản chung. Ghi đúng một tên cho cùng một giải để cộng dồn đúng."
            value={form.tournamentName}
            onChange={set("tournamentName")}
            inputProps={{ list: "fi-names" }}
            fullWidth
          />
          <datalist id="fi-names">
            {names.map((n) => (
              <option key={n} value={n} />
            ))}
          </datalist>
          <TextField label="Ghi chú" value={form.note} onChange={set("note")} fullWidth />
        </div>
      </DialogContent>
      <DialogActions>
        <Button variant="outlined" color="inherit" onClick={onClose} disabled={isLoading}>
          Huỷ
        </Button>
        <Button
          variant="outlined"
          color="inherit"
          onClick={() => save(true)}
          disabled={isLoading}
        >
          Lưu và ghi tiếp
        </Button>
        <Button variant="contained" onClick={() => save(false)} disabled={isLoading}>
          {isLoading ? "Đang lưu…" : "Lưu"}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

function Breakdown({ title, query, items, render }) {
  let body;
  if (query.error && !query.data) {
    body = <LoadError what="số liệu" error={query.error} onRetry={query.refetch} />;
  } else if (!query.data) body = <LoadRows rows={3} />;
  else if (!items?.length) body = <div className="ct-pad kit-sub">Chưa có khoản nào.</div>;
  else body = <ul className="kit-list">{items.map(render)}</ul>;
  return (
    <Section flush title={title}>
      {body}
    </Section>
  );
}

export default function FinancePage() {
  const [filters, setFilters] = useState(NO_FILTER);
  const [adding, setAdding] = useState(false);
  const setFilter = (key) => (value) => setFilters((s) => ({ ...s, [key]: value }));
  const applied = useMemo(
    () => Object.fromEntries(Object.entries(filters).filter(([, v]) => v)),
    [filters]
  );
  const summaryQuery = useGetFinanceSummaryQuery(applied);
  const listQuery = useGetFinanceEntriesQuery({ ...applied, limit: LIMIT });
  const { data: everything } = useGetFinanceSummaryQuery({}); // lấy tên các giải cho ô chọn
  const [deleteEntry] = useDeleteFinanceEntryMutation();

  const names = useMemo(
    () =>
      (everything?.tournaments || []).map((t) => t.name).filter((n) => n && !n.startsWith("(")),
    [everything]
  );
  const summary = summaryQuery.data;
  const list = listQuery.data;
  const totals = summary?.totals || {};
  const items = list?.items || [];
  const filtering = Object.keys(applied).length > 0;

  const onDelete = async (it) => {
    const ok = await confirmDialog({
      title: `Xoá khoản ${it.type === "revenue" ? "thu" : "chi"} ${fmtMoney(it.amount)}?`,
      text: "Số tổng và lợi nhuận sẽ tính lại. Xoá rồi không lấy lại được.",
      items: [
        `Ngày ${fmtDate(it.occurredAt)}`,
        it.tournamentName || "Khoản chung",
        ...(it.note ? [it.note] : []),
      ],
      confirm: "Xoá khoản này",
      danger: true,
    });
    if (!ok) return;
    try {
      await deleteEntry(it._id).unwrap();
      toast.success("Đã xoá");
    } catch (err) {
      toast.error(errorText(err, "Chưa xoá được"));
    }
  };

  let body;
  if (listQuery.error && !list) {
    body = (
      <LoadError what="sổ thu chi" error={listQuery.error} onRetry={listQuery.refetch} />
    );
  } else if (!list) body = <LoadRows />;
  else if (!items.length) {
    body = (
      <Empty
        icon="account_balance_wallet"
        title={filtering ? "Không có khoản nào khớp bộ lọc" : "Sổ chưa có khoản nào"}
        text={filtering ? undefined : "Bấm Ghi thu chi ở đầu trang để thêm khoản đầu tiên."}
        action={
          filtering ? (
            <Button variant="outlined" color="inherit" onClick={() => setFilters(NO_FILTER)}>
              Xoá lọc
            </Button>
          ) : null
        }
      />
    );
  } else {
    body = (
      <>
        <ul className="kit-list" aria-busy={listQuery.isFetching}>
          {items.map((it) => (
            <li key={it._id} className="kit-item fi-row">
              <div>
                <div className="kit-item-name">{it.tournamentName || "Khoản chung"}</div>
                <div className="kit-sub">
                  {[fmtDate(it.occurredAt), it.category, it.person].filter(Boolean).join(", ")}
                </div>
                {it.note ? <div className="kit-sub">{it.note}</div> : null}
              </div>
              <div className="fi-money">
                <strong className={it.type === "revenue" ? "ct-good" : "ct-bad"}>
                  {signed(it)}
                </strong>
                <Tag tone={it.type === "revenue" ? "good" : "bad"}>
                  {it.type === "revenue" ? "Thu" : "Chi"}
                </Tag>
              </div>
              <MoreMenu
                items={[
                  { label: "Xoá", icon: "delete", danger: true, onClick: () => onDelete(it) },
                ]}
              />
            </li>
          ))}
        </ul>
        {list.total > items.length ? (
          <div className="ct-pad kit-sub">
            Đang hiện {fmtNumber(items.length)} khoản mới nhất trong {fmtNumber(list.total)} khoản.
            Lọc theo ngày hoặc theo giải để xem các khoản cũ hơn.
          </div>
        ) : null}
      </>
    );
  }

  const money = (v) => (summary ? fmtMoney(v) : undefined);
  return (
    <DashboardLayout>
      <DashboardNavbar />
      <PageTop
        desc="Sổ ghi tiền thu, tiền chi của các giải và lãi lỗ từng giải."
        actions={
          <Button
            variant="contained"
            startIcon={<Icon>add</Icon>}
            onClick={() => setAdding(true)}
          >
            Ghi thu chi
          </Button>
        }
      />
      <div className="kit-stack">
        <FilterBar onClear={filtering ? () => setFilters(NO_FILTER) : undefined}>
          <Segments
            label="Loại khoản"
            value={filters.type}
            onChange={setFilter("type")}
            options={[
              { value: "", label: "Tất cả" },
              { value: "revenue", label: "Thu" },
              { value: "expense", label: "Chi" },
            ]}
          />
          <Pick
            label="Giải"
            value={filters.tournamentName}
            onChange={setFilter("tournamentName")}
            options={[
              { value: "", label: "Tất cả" },
              ...names.map((n) => ({ value: n, label: n })),
            ]}
          />
          <DatePick
            label="Từ"
            value={filters.from}
            max={filters.to || undefined}
            onChange={setFilter("from")}
          />
          <DatePick
            label="Đến"
            value={filters.to}
            min={filters.from || undefined}
            onChange={setFilter("to")}
          />
        </FilterBar>
        <Stats
          items={[
            { label: "Tổng thu", value: money(totals.revenue) },
            { label: "Tổng chi", value: money(totals.expense) },
            {
              label: totals.profit < 0 ? "Đang lỗ" : "Lợi nhuận",
              value: money(totals.profit),
              tone: totals.profit < 0 ? "bad" : "good",
            },
          ]}
        />
        <div className="kit-split">
          <Section
            flush
            title="Các khoản đã ghi"
            desc={list ? `${fmtNumber(list.total)} khoản` : undefined}
          >
            {body}
          </Section>
          <div className="kit-stack">
            <Breakdown
              title="Lãi lỗ theo giải"
              query={summaryQuery}
              items={summary?.tournaments}
              render={(t) => (
                <li key={t.name} className="kit-item fi-two">
                  <div>
                    <div className="kit-item-name">
                      {t.name.startsWith("(") ? "Khoản chung" : t.name}
                    </div>
                    <div className="kit-sub">
                      Thu {fmtMoney(t.revenue)}, chi {fmtMoney(t.expense)}
                    </div>
                  </div>
                  <strong className={t.profit >= 0 ? "ct-good" : "ct-bad"}>
                    {fmtMoney(t.profit)}
                  </strong>
                </li>
              )}
            />
            <Breakdown
              title="Theo hạng mục"
              query={summaryQuery}
              items={summary?.categories}
              render={(c) => (
                <li key={c.name} className="kit-item fi-two">
                  <div>{c.name.replace(/^\((.*)\)$/, "$1")}</div>
                  <div className="fi-money">
                    {c.revenue ? <span className="ct-good">+{fmtMoney(c.revenue)}</span> : null}
                    {c.expense ? <span className="ct-bad">-{fmtMoney(c.expense)}</span> : null}
                  </div>
                </li>
              )}
            />
          </div>
        </div>
      </div>
      {adding ? <EntryDialog names={names} onClose={() => setAdding(false)} /> : null}
      <Footer />
    </DashboardLayout>
  );
}
