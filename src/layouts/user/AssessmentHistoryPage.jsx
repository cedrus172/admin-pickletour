// Lịch sử chấm trình: ai chấm ai, bao nhiêu điểm, lúc nào.
/* eslint-disable react/prop-types */
import { useEffect, useMemo, useState } from "react";
import Icon from "@mui/material/Icon";
import { Button, MenuItem, TextField } from "dreamspos/ui";
import {
  Empty,
  FilterBar,
  Fold,
  PageTop,
  Pick,
  SearchBox,
  Section,
  Segments,
  Stats,
  Tag,
  fmtDateTime,
  fmtNumber,
  fmtRating,
} from "dreamspos/kit";
import DashboardLayout from "examples/LayoutContainers/DashboardLayout";
import DashboardNavbar from "examples/Navbars/DashboardNavbar";
import Footer from "examples/Footer";
import { useGetAssessmentHistoryQuery } from "slices/adminApiSlice";
import { LoadError, Pager, Person, RowsLoading } from "./ndShared";

const SOURCE = {
  admin: { label: "Quản trị viên", tone: "purple" },
  mod: { label: "Điều hành viên", tone: "info" },
  moderator: { label: "Điều hành viên", tone: "info" },
  self: { label: "Tự chấm", tone: "warn" },
  unknown: { label: "Không rõ", tone: "default" },
};
const ROLE = {
  admin: "Quản trị viên",
  mod: "Điều hành viên",
  moderator: "Điều hành viên",
  evaluator: "Người chấm trình",
  user: "Người dùng",
  referee: "Trọng tài",
  courtOwner: "Chủ sân",
};
const SOURCE_TYPES = [
  { value: "", label: "Tất cả" },
  { value: "staff", label: "Chấm chính thức" },
  { value: "self", label: "Tự chấm" },
  { value: "unknown", label: "Không rõ" },
];
const SCORE_BY = [
  { value: "", label: "Tất cả" },
  { value: "staff", label: "Ban quản trị" },
  { value: "admin", label: "Quản trị viên" },
  { value: "mod", label: "Điều hành viên (mod)" },
  { value: "moderator", label: "Điều hành viên (moderator)" },
  { value: "self", label: "Tự chấm" },
  { value: "unknown", label: "Không rõ" },
];
const SCORER_ROLES = [
  { value: "", label: "Tất cả" },
  { value: "admin", label: "Quản trị viên" },
  { value: "mod", label: "Điều hành viên (mod)" },
  { value: "moderator", label: "Điều hành viên (moderator)" },
  { value: "evaluator", label: "Người chấm trình" },
  { value: "user", label: "Người dùng" },
  { value: "referee", label: "Trọng tài" },
];
const SORTS = [
  { value: "scoredAt", label: "Ngày chấm" },
  { value: "createdAt", label: "Ngày tạo" },
  { value: "singleLevel", label: "Điểm đơn" },
  { value: "doubleLevel", label: "Điểm đôi" },
  { value: "targetName", label: "Tên vận động viên" },
  { value: "scorerName", label: "Tên người chấm" },
  { value: "province", label: "Tỉnh" },
  { value: "scoreBy", label: "Nguồn chấm" },
];
const EXTRA_FIELDS = [
  { key: "dateFrom", label: "Từ ngày", type: "date" },
  { key: "dateTo", label: "Đến ngày", type: "date" },
  { key: "province", label: "Tỉnh của vận động viên" },
  { key: "singleMin", label: "Điểm đơn từ", type: "number" },
  { key: "singleMax", label: "Điểm đơn đến", type: "number" },
  { key: "doubleMin", label: "Điểm đôi từ", type: "number" },
  { key: "doubleMax", label: "Điểm đôi đến", type: "number" },
  { key: "targetUserId", label: "Mã vận động viên" },
  { key: "scorerId", label: "Mã người chấm" },
];

const initialFilters = {
  scoreBy: "",
  sourceType: "",
  scorerRole: "",
  province: "",
  dateFrom: "",
  dateTo: "",
  singleMin: "",
  singleMax: "",
  doubleMin: "",
  doubleMax: "",
  targetUserId: "",
  scorerId: "",
  sortBy: "scoredAt",
  sortDir: "desc",
  pageSize: 25,
};
const FILTER_KEYS = Object.keys(initialFilters).filter(
  (k) => !["sortBy", "sortDir", "pageSize"].includes(k)
);

const displayName = (user = {}) =>
  user.nickname || user.name || user.phone || user.email || "Chưa có tên";

function Choice({ label, value, onChange, options }) {
  return (
    <TextField
      select
      fullWidth
      size="small"
      label={label}
      value={value}
      onChange={(e) => onChange(e.target.value)}
    >
      {options.map((o) => (
        <MenuItem key={String(o.value)} value={o.value}>
          {o.label}
        </MenuItem>
      ))}
    </TextField>
  );
}

export default function AssessmentHistoryPage() {
  const [page, setPage] = useState(1);
  const [searchInput, setSearchInput] = useState("");
  const [keyword, setKeyword] = useState("");
  const [filters, setFilters] = useState(initialFilters);

  useEffect(() => {
    const timer = setTimeout(() => {
      setKeyword(searchInput.trim());
      setPage(1);
    }, 350);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const queryArgs = useMemo(() => ({ page, keyword, ...filters }), [filters, keyword, page]);
  const { data, isFetching, isError, error, refetch } = useGetAssessmentHistoryQuery(queryArgs);
  const rows = data?.rows || [];
  const total = Number(data?.total || 0);
  const summary = data?.summary || {};

  const setFilter = (key, value) => {
    setFilters((prev) => ({ ...prev, [key]: value }));
    setPage(1);
  };
  const clearFilters = () => {
    setSearchInput("");
    setKeyword("");
    setFilters(initialFilters);
    setPage(1);
  };
  const extraCount = ["scoreBy", "scorerRole", ...EXTRA_FIELDS.map((f) => f.key)].filter(
    (k) => filters[k] !== ""
  ).length;
  const filtering = Boolean(searchInput) || FILTER_KEYS.some((k) => filters[k] !== "");

  let body;
  if (isError) {
    body = <LoadError what="lịch sử chấm trình" error={error} onRetry={refetch} />;
  } else if (!data) {
    body = <RowsLoading />;
  } else if (!rows.length) {
    body = (
      <Empty
        icon="history"
        title={filtering ? "Không có lần chấm nào khớp" : "Chưa có lần chấm nào"}
        text={filtering ? "Thử bỏ bớt điều kiện lọc." : "Mỗi lần chấm điểm trình sẽ hiện ở đây."}
        action={
          filtering ? (
            <Button variant="outlined" color="inherit" onClick={clearFilters}>
              Xoá lọc
            </Button>
          ) : null
        }
      />
    );
  } else {
    body = (
      <>
        <div style={{ overflowX: "auto" }}>
          <table className="kit-table nd-stack" style={{ opacity: isFetching ? 0.6 : 1 }}>
            <thead>
              <tr>
                <th>Vận động viên</th>
                <th>Điểm được chấm</th>
                <th>Người chấm</th>
                <th>Ghi chú</th>
                <th>Lúc chấm</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const source = SOURCE[row.sourceKey] || SOURCE.unknown;
                const user = row.user || {};
                const scorer = row.scorer || {};
                const role = ROLE[scorer.role] || (scorer.evaluatorEnabled ? ROLE.evaluator : "");
                return (
                  <tr key={row._id}>
                    <td className="nd-wide" style={{ minWidth: 190 }}>
                      <Person
                        user={user}
                        size="sm"
                        name={displayName(user)}
                        sub={user.province}
                        onClick={
                          user._id ? () => setFilter("targetUserId", String(user._id)) : undefined
                        }
                      />
                    </td>
                    <td className="kit-num" style={{ whiteSpace: "nowrap" }}>
                      Đơn {fmtRating(row.singleLevel)}
                      <br />
                      Đôi {fmtRating(row.doubleLevel)}
                    </td>
                    <td className="nd-wide" style={{ minWidth: 160 }}>
                      {scorer._id ? (
                        <button
                          type="button"
                          className="nd-name"
                          onClick={() => setFilter("scorerId", String(scorer._id))}
                        >
                          {displayName(scorer)}
                        </button>
                      ) : (
                        "Không rõ"
                      )}
                      <div className="nd-tags">
                        <Tag tone={source.tone}>{source.label}</Tag>
                        {role && role !== source.label ? <span className="nd-sub">{role}</span> : null}
                      </div>
                    </td>
                    <td className="nd-wide" style={{ minWidth: 180, overflowWrap: "anywhere" }}>{row.note || "—"}</td>
                    <td className="kit-num" title={`Ghi vào hệ thống lúc ${fmtDateTime(row.createdAt)}`}>
                      {fmtDateTime(row.scoredAt)}
                      {fmtDateTime(row.createdAt) !== fmtDateTime(row.scoredAt) ? (
                        <div className="nd-sub">Ghi lúc {fmtDateTime(row.createdAt)}</div>
                      ) : null}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <Pager
          page={page}
          pageSize={filters.pageSize}
          shown={rows.length}
          total={total}
          unit="lần chấm"
          onChange={setPage}
        />
      </>
    );
  }

  return (
    <DashboardLayout>
      <DashboardNavbar />
      <PageTop
        desc="Mọi lần chấm điểm trình của quản trị, người chấm trình và người dùng tự chấm. Bấm tên để chỉ xem người đó."
        actions={
          <Button
            variant="outlined"
            color="inherit"
            startIcon={<Icon>refresh</Icon>}
            disabled={isFetching}
            onClick={() => refetch()}
          >
            Tải lại
          </Button>
        }
      />
      <div className="kit-stack">
        <Stats
          items={[
            { label: "Lần chấm", value: data ? fmtNumber(total) : "—" },
            { label: "Chấm chính thức", value: data ? fmtNumber(summary.staff) : "—" },
            { label: "Tự chấm", value: data ? fmtNumber(summary.self) : "—" },
            {
              label: "Điểm đơn trung bình",
              value: fmtRating(summary.avgSingle),
              note: `Điểm đôi trung bình ${fmtRating(summary.avgDouble)}`,
            },
          ]}
        />
        <div>
          <FilterBar onClear={filtering ? clearFilters : undefined}>
            <SearchBox
              value={searchInput}
              onChange={setSearchInput}
              placeholder="Tên, số điện thoại, email, ghi chú"
            />
            <Segments
              label="Loại chấm"
              value={filters.sourceType}
              onChange={(v) => setFilter("sourceType", v)}
              options={SOURCE_TYPES}
            />
            <Pick
              label="Sắp theo"
              value={filters.sortBy}
              onChange={(v) => setFilter("sortBy", v)}
              options={SORTS}
            />
            <Pick
              label="Thứ tự"
              value={filters.sortDir}
              onChange={(v) => setFilter("sortDir", v)}
              options={[
                { value: "desc", label: "Lớn, mới trước" },
                { value: "asc", label: "Nhỏ, cũ trước" },
              ]}
            />
          </FilterBar>
          <div style={{ marginTop: 10 }}>
            <Fold title={extraCount ? `Lọc thêm (đang dùng ${extraCount})` : "Lọc thêm"}>
              <div className="nd-form">
                <Choice
                  label="Nguồn chấm"
                  value={filters.scoreBy}
                  onChange={(v) => setFilter("scoreBy", v)}
                  options={SCORE_BY}
                />
                <Choice
                  label="Vai trò người chấm"
                  value={filters.scorerRole}
                  onChange={(v) => setFilter("scorerRole", v)}
                  options={SCORER_ROLES}
                />
                {EXTRA_FIELDS.map((f) => (
                  <TextField
                    key={f.key}
                    fullWidth
                    size="small"
                    label={f.label}
                    type={f.type || "text"}
                    value={filters[f.key]}
                    onChange={(e) => setFilter(f.key, e.target.value)}
                  />
                ))}
                <Choice
                  label="Số dòng mỗi trang"
                  value={filters.pageSize}
                  onChange={(v) => setFilter("pageSize", Number(v))}
                  options={[10, 25, 50, 100].map((v) => ({ value: v, label: v }))}
                />
              </div>
            </Fold>
          </div>
        </div>
        <Section flush className="tl-card">
          {body}
        </Section>
      </div>
      <Footer />
    </DashboardLayout>
  );
}
