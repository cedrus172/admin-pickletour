// Nhật ký các lượt gọi vào máy chủ, lưu ở cơ sở dữ liệu chính
/* eslint-disable react/prop-types */
import { useEffect, useMemo, useState } from "react";

import { Alert, Button, Pagination, TextField } from "dreamspos/ui";
import {
  Empty,
  Facts,
  FilterBar,
  Fold,
  PageTop,
  Pick,
  SearchBox,
  Section,
  Segments,
  Tag,
  fmtNumber,
} from "dreamspos/kit";
import DashboardLayout from "examples/LayoutContainers/DashboardLayout";
import DashboardNavbar from "examples/Navbars/DashboardNavbar";
import Footer from "examples/Footer";
import { useGetPrimaryLogsQuery } from "slices/observerAdminApiSlice";
import { Lb, LoadError, Loading, errText } from "./settings/parts";

const DEFAULT_FILTERS = {
  q: "",
  level: "",
  category: "",
  method: "",
  routingMode: "",
  userId: "",
  archivedFromObserver: "all",
  since: "",
  until: "",
};
const TYPED = ["q", "category", "method", "routingMode", "userId"];

const LEVEL = {
  info: { label: "Bình thường", tone: "default" },
  warn: { label: "Cảnh báo", tone: "warn" },
  error: { label: "Lỗi", tone: "bad" },
};
const MODE = {
  primary: "Ghi máy chính",
  observer: "Chỉ ghi máy theo dõi",
  hybrid: "Ghi cả hai máy",
  observer_burst: "Quá tải, chuyển máy theo dõi",
  observer_fallback: "Máy chính tắt, chuyển máy theo dõi",
  observer_nightly_sync: "Đưa về máy chính ban đêm",
};
const REASON = {
  normal: "Tải bình thường",
  manual_primary: "Cài đặt chọn máy chính",
  manual_observer: "Cài đặt chọn máy theo dõi",
  manual_hybrid: "Cài đặt chọn cả hai máy",
  burst_cooldown: "Vừa qua đợt quá tải",
  primary_disabled: "Máy chính đang tắt ghi",
};

function statusTone(code) {
  const n = Number(code);
  if (!Number.isFinite(n)) return "default";
  if (n >= 500) return "bad";
  if (n >= 400) return "warn";
  if (n >= 300) return "info";
  return "good";
}

const timeOf = (value) => {
  const d = value ? new Date(value) : null;
  if (!d || Number.isNaN(d.getTime())) return "Chưa rõ";
  return new Intl.DateTimeFormat("vi-VN", {
    dateStyle: "short",
    timeStyle: "medium",
    timeZone: "Asia/Ho_Chi_Minh",
  }).format(d);
};

const msOf = (value) => {
  const n = Number(value);
  if (value == null || !Number.isFinite(n)) return "Chưa rõ";
  return n >= 1000
    ? `${(n / 1000).toLocaleString("vi-VN", { maximumFractionDigits: 1 })} giây`
    : `${n.toLocaleString("vi-VN")} ms`;
};

const resolveUserId = (payload) =>
  payload?.userId ||
  payload?.user?.id ||
  payload?.user?._id ||
  payload?.actor?.id ||
  payload?.actor?.userId ||
  payload?.actorId ||
  "";

function LogRow({ row }) {
  const [open, setOpen] = useState(false);
  const userId = resolveUserId(row.payload);
  const mode = row.routingMode || row.payload?.smartLogMode || "";
  const reason = row.payload?.smartLogReason || "";
  const level = LEVEL[row.level] || { label: row.level || "Chưa rõ" };
  return (
    <>
      <tr>
        <td className="ht-nowrap kit-num">{timeOf(row.occurredAt)}</td>
        <td className="ht-path">
          <span className="ht-two">
            <strong className="ht-mono">
              {row.method} {row.path || row.url || "Không có đường dẫn"}
            </strong>
            <small>{userId ? `Người dùng ${userId}` : "Khách chưa đăng nhập"}</small>
          </span>
        </td>
        <td>
          <span className="kit-row">
            <Tag tone={statusTone(row.statusCode)}>{row.statusCode ?? "Không có mã"}</Tag>
            {row.level && row.level !== "info" ? <Tag tone={level.tone}>{level.label}</Tag> : null}
          </span>
        </td>
        <td className="ht-nowrap kit-num">
          <Lb>Xử lý mất</Lb>
          {msOf(row.durationMs)}
        </td>
        <td>
          <Lb>Nơi ghi</Lb>
          {row.archivedFromObserver ? "Chuyển từ máy theo dõi" : "Máy chính"}</td>
        <td className="kit-end">
          <button
            type="button"
            className="kit-link"
            aria-expanded={open}
            onClick={() => setOpen((v) => !v)}
          >
            {open ? "Thu gọn" : "Chi tiết"}
          </button>
        </td>
      </tr>
      {open ? (
        <tr className="ht-more">
          <td colSpan={6}>
            <Facts
              rows={[
                ["Mức độ", level.label],
                ["Cách ghi", MODE[mode] || mode || "Chưa rõ"],
                ["Lý do", REASON[reason] || reason || "Không có"],
                ["Nguồn", row.source || "Không có"],
                ["Loại nhật ký", row.category || "Không có"],
                ["Địa chỉ IP", row.ip || "Không có"],
              ]}
            />
            <p className="ht-mono ht-sect">{row.url || row.path}</p>
            {row.requestId ? <p className="kit-sub">Mã yêu cầu: {row.requestId}</p> : null}
            {row.payload ? (
              <Fold title="Dữ liệu gốc">
                <pre className="ht-code">{JSON.stringify(row.payload, null, 2)}</pre>
              </Fold>
            ) : null}
          </td>
        </tr>
      ) : null}
    </>
  );
}

export default function PrimaryLogsPage() {
  const [draft, setDraft] = useState(DEFAULT_FILTERS);
  const [filters, setFilters] = useState(DEFAULT_FILTERS);
  const [page, setPage] = useState(0);
  const [limit, setLimit] = useState(100);

  // Ô gõ chữ đợi ngừng gõ rồi mới tải, ô chọn thì tải ngay
  useEffect(() => {
    const t = setTimeout(() => {
      setFilters((prev) => {
        if (Object.keys(draft).every((k) => prev[k] === draft[k])) return prev;
        setPage(0);
        return draft;
      });
    }, 350);
    return () => clearTimeout(t);
  }, [draft]);
  const change = (field, value) => {
    setDraft((prev) => ({ ...prev, [field]: value }));
    if (!TYPED.includes(field)) {
      setFilters((prev) => ({ ...prev, [field]: value }));
      setPage(0);
    }
  };

  const queryArgs = useMemo(() => ({ ...filters, page: page + 1, limit }), [filters, page, limit]);
  const { data, error, isLoading, isFetching, refetch } = useGetPrimaryLogsQuery(queryArgs);
  const rows = data?.items || [];
  const total = Number(data?.total || 0);
  const pages = Math.max(1, Math.ceil(total / limit));
  const filtering = Object.keys(DEFAULT_FILTERS).some((k) => draft[k] !== DEFAULT_FILTERS[k]);
  const deep = ["userId", "category", "method", "routingMode"].some((k) => draft[k]);

  const input = (field, label, extra) => (
    <TextField
      fullWidth
      label={label}
      value={draft[field]}
      onChange={(e) => change(field, e.target.value)}
      {...extra}
    />
  );

  return (
    <DashboardLayout>
      <DashboardNavbar />
      <PageTop
        desc="Từng lượt web và app gọi vào máy chủ, dùng để tìm nguyên nhân lỗi. Phần gửi sang máy theo dõi lúc quá tải được đưa về đây ban đêm."
        actions={
          <Button
            variant="outlined"
            color="inherit"
            onClick={() => refetch()}
            disabled={isFetching}
          >
            {isFetching ? "Đang tải…" : "Tải lại"}
          </Button>
        }
      />
      <div className="kit-stack ht">
        <Segments
          label="Mức độ"
          value={draft.level}
          onChange={(v) => change("level", v)}
          options={[
            { value: "", label: "Tất cả" },
            { value: "error", label: "Lỗi" },
            { value: "warn", label: "Cảnh báo" },
            { value: "info", label: "Bình thường" },
          ]}
        />
        <FilterBar
          onClear={
            filtering
              ? () => {
                  setDraft(DEFAULT_FILTERS);
                  setFilters(DEFAULT_FILTERS);
                  setPage(0);
                }
              : null
          }
        >
          <SearchBox
            value={draft.q}
            onChange={(v) => change("q", v)}
            placeholder="Đường dẫn, mã yêu cầu, lý do"
          />
          <Pick
            label="Nơi ghi"
            value={draft.archivedFromObserver}
            onChange={(v) => change("archivedFromObserver", v)}
            options={[
              { value: "all", label: "Tất cả" },
              { value: "false", label: "Máy chính" },
              { value: "true", label: "Chuyển từ máy theo dõi" },
            ]}
          />
          <label className="ht-when" htmlFor="pl-since">
            Từ
            <input
              id="pl-since"
              type="datetime-local"
              value={draft.since}
              onChange={(e) => change("since", e.target.value)}
            />
          </label>
          <label className="ht-when" htmlFor="pl-until">
            Đến
            <input
              id="pl-until"
              type="datetime-local"
              value={draft.until}
              onChange={(e) => change("until", e.target.value)}
            />
          </label>
        </FilterBar>
        <Section>
          <Fold title="Lọc thêm" open={deep}>
            <div className="ht-form">
              {input("userId", "Mã người dùng", { helperText: "Phải nhập đủ mã." })}
              {input("method", "Kiểu gọi", { placeholder: "GET, POST, PUT, DELETE" })}
              {input("category", "Loại nhật ký", { placeholder: "http_access" })}
              {input("routingMode", "Mã cách ghi", {
                placeholder: "primary",
                helperText: `Dùng một trong: ${Object.keys(MODE).join(", ")}.`,
              })}
            </div>
          </Fold>
        </Section>
        {error && data ? <Alert severity="error">Chưa tải được trang mới. {errText(error)}</Alert> : null}
        <Section flush>
          {isLoading ? (
            <div className="ht-bar">
              <Loading rows={8} />
            </div>
          ) : error && !data ? (
            <LoadError
              title="Chưa tải được nhật ký"
              error={error}
              onRetry={refetch}
              busy={isFetching}
            />
          ) : !rows.length ? (
            <Empty
              icon="receipt_long"
              title={filtering ? "Không có dòng nào khớp" : "Chưa có nhật ký"}
              text={
                filtering
                  ? "Nới khoảng thời gian hoặc bỏ bớt điều kiện."
                  : "Bật Ghi vào máy chính ở Cài đặt hệ thống, mục Nhật ký máy chủ."
              }
            />
          ) : (
            <table className="kit-table ht-cards" aria-busy={isFetching}>
              <thead>
                <tr>
                  <th>Thời gian</th>
                  <th>Lượt gọi</th>
                  <th>Kết quả</th>
                  <th>Xử lý mất</th>
                  <th>Nơi ghi</th>
                  <th aria-label="Thao tác" />
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <LogRow key={row.id} row={row} />
                ))}
              </tbody>
            </table>
          )}
          {total > 0 ? (
            <div className="kit-pager">
              <span>
                {fmtNumber(page * limit + 1)} đến {fmtNumber(Math.min(total, (page + 1) * limit))}{" "}
                trong {fmtNumber(total)} dòng
              </span>
              <span className="kit-row">
                <Pick
                  label="Mỗi trang"
                  value={limit}
                  onChange={(v) => {
                    setLimit(v);
                    setPage(0);
                  }}
                  options={[100, 50, 200, 300].map((n) => ({ value: n, label: `${n} dòng` }))}
                />
                <Pagination
                  count={pages}
                  page={page + 1}
                  onChange={(_, p) => setPage(p - 1)}
                  size="small"
                />
              </span>
            </div>
          ) : null}
        </Section>
      </div>
      <Footer />
    </DashboardLayout>
  );
}
