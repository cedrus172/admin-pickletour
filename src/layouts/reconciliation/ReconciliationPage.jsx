// src/layouts/reconciliation/ReconciliationPage.jsx — Đối soát hoa hồng: thu bao nhiêu, giữ bao nhiêu, trả chủ sân bao nhiêu
import { useState } from "react";
import Icon from "@mui/material/Icon";
import {
  Button,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
} from "dreamspos/ui";
import { toast } from "react-toastify";
import { Empty, FilterBar, PageTop, Section, Stats, fmtMoney, promptDialog } from "dreamspos/kit";
import DashboardLayout from "examples/LayoutContainers/DashboardLayout";
import DashboardNavbar from "examples/Navbars/DashboardNavbar";
import Footer from "examples/Footer";
import {
  useGetReconciliationQuery,
  useSetVenueCommissionMutation,
} from "slices/reconciliationApiSlice";
import { DatePick, LoadError, LoadRows, addDays, errorText, todayStr } from "../noidung/parts";

const checkPercent = (text) => {
  const n = Number(String(text).replace(",", "."));
  return Number.isFinite(n) && n >= 0 && n <= 100 ? "" : "Nhập số từ 0 đến 100";
};

export default function ReconciliationPage() {
  const today = todayStr();
  const [from, setFrom] = useState(addDays(today, -29));
  const [to, setTo] = useState(today);
  const { data, isFetching, error, refetch } = useGetReconciliationQuery({ from, to });
  const [setCommission] = useSetVenueCommissionMutation();

  const rows = data?.rows || [];
  const totals = data?.totals || {};
  const isDefault = from === addDays(today, -29) && to === today;

  const editCommission = async (r) => {
    const value = await promptDialog({
      title: "Đổi tỉ lệ hoa hồng",
      text: `Phần PickleTour giữ lại trên doanh thu của ${r.venueName}.`,
      label: "Hoa hồng (%)",
      value: String(r.commissionPercent || 0),
      required: true,
      validate: checkPercent,
      confirm: "Lưu tỉ lệ",
    });
    if (value === null) return;
    const commissionPercent = Math.max(
      0,
      Math.min(100, Number(String(value).replace(",", ".")) || 0)
    );
    try {
      await setCommission({ id: r.venueId, commissionPercent }).unwrap();
      toast.success(`Đã đổi hoa hồng của ${r.venueName} thành ${commissionPercent}%`);
    } catch (e) {
      toast.error(errorText(e, "Chưa đổi được tỉ lệ hoa hồng"));
    }
  };

  let body;
  if (error && !data) body = <LoadError what="bảng đối soát" error={error} onRetry={refetch} />;
  else if (!data) body = <LoadRows />;
  else if (!rows.length) {
    body = (
      <Empty
        icon="receipt_long"
        title="Không có khoản thu nào trong những ngày này"
        text="Chọn khoảng ngày rộng hơn để xem thêm."
      />
    );
  } else {
    body = (
      <div className="ct-scroll">
        <Table size="small" className="ct-table" aria-busy={isFetching}>
          <TableHead>
            <TableRow>
              <TableCell>Cụm sân</TableCell>
              <TableCell align="right">Tiền sân</TableCell>
              <TableCell align="right">Bán hàng</TableCell>
              <TableCell align="right">Tổng thu</TableCell>
              <TableCell align="right">Hoa hồng</TableCell>
              <TableCell align="right">Trả chủ sân</TableCell>
              <TableCell>Tài khoản nhận</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {rows.map((r) => {
              const owner = r.owner?.name || r.owner?.nickname;
              return (
                <TableRow key={r.venueId}>
                  <TableCell>
                    <div className="ct-strong ct-name">{r.venueName}</div>
                    <div className="kit-sub">{[owner, r.province].filter(Boolean).join(", ")}</div>
                  </TableCell>
                  <TableCell align="right">{fmtMoney(r.bookingsPaid)}</TableCell>
                  <TableCell align="right">{fmtMoney(r.salesRevenue)}</TableCell>
                  <TableCell align="right">{fmtMoney(r.grossRevenue)}</TableCell>
                  <TableCell align="right" className="ct-nowrap">
                    <div>{fmtMoney(r.commission)}</div>
                    <button
                      type="button"
                      className="kit-link"
                      title="Đổi tỉ lệ hoa hồng"
                      onClick={() => editCommission(r)}
                    >
                      {r.commissionPercent || 0}% <Icon className="ct-pen">edit</Icon>
                    </button>
                  </TableCell>
                  <TableCell align="right" className="ct-strong">
                    {fmtMoney(r.netPayout)}
                  </TableCell>
                  <TableCell>
                    {r.bank?.bankAccountNumber ? (
                      <>
                        <div>
                          {[r.bank.bankShortName, r.bank.bankAccountNumber]
                            .filter(Boolean)
                            .join(" ")}
                        </div>
                        <div className="kit-sub">{r.bank.bankAccountName}</div>
                      </>
                    ) : (
                      <span className="kit-sub">Chủ sân chưa khai báo</span>
                    )}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
    );
  }

  const money = (v) => (data ? fmtMoney(v) : undefined);
  return (
    <DashboardLayout>
      <DashboardNavbar />
      <PageTop
        desc="Tiền đã thu của từng cụm sân, phần hoa hồng PickleTour giữ lại và số phải trả chủ sân."
        actions={
          <Button
            variant="outlined"
            color="inherit"
            startIcon={<Icon>refresh</Icon>}
            disabled={isFetching}
            onClick={refetch}
          >
            Tải lại
          </Button>
        }
      />
      <div className="kit-stack">
        <FilterBar
          onClear={
            isDefault
              ? undefined
              : () => {
                  setFrom(addDays(today, -29));
                  setTo(today);
                }
          }
        >
          <DatePick label="Từ" value={from} max={to} onChange={(v) => v && setFrom(v)} />
          <DatePick label="Đến" value={to} min={from} onChange={(v) => v && setTo(v)} />
        </FilterBar>
        <Stats
          items={[
            { label: "Tổng thu", value: money(totals.gross), note: "tiền sân và bán hàng" },
            { label: "Hoa hồng PickleTour", value: money(totals.commission) },
            { label: "Phải trả chủ sân", value: money(totals.net) },
          ]}
        />
        <Section flush className="ct-flat">
          {body}
        </Section>
      </div>
      <Footer />
    </DashboardLayout>
  );
}
