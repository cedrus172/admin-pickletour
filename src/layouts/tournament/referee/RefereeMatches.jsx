import { useEffect, useMemo, useState } from "react";
import Icon from "@mui/material/Icon";

import { Alert, Button, Pagination } from "dreamspos/ui";
import {
  Empty,
  FilterBar,
  PageTop,
  Pick,
  SearchBox,
  Section,
  Segments,
  fmtNumber,
} from "dreamspos/kit";
import DashboardLayout from "examples/LayoutContainers/DashboardLayout";
import DashboardNavbar from "examples/Navbars/DashboardNavbar";
import Footer from "examples/Footer";
import { useListRefereeMatchesQuery } from "slices/tournamentsApiSlice";
import { useSocket } from "context/SocketContext";
import { MatchDetailDialog, MatchRow, RowsLoading } from "./MatchParts";
import { STATUS_OPTIONS, bracketText, errorText, matchCode, teamName } from "./matchInfo";

const ALL = "all";
const EMPTY = [];
const NO_FILTER = {
  status: ALL,
  tournamentId: ALL,
  bracketId: ALL,
  stage: ALL,
  round: ALL,
  matchId: ALL,
};
const LIVE_EVENTS = ["match:patched", "score:updated", "status:updated", "winner:updated"];
const byName = (a, b) => a.label.localeCompare(b.label, "vi");
const withAll = (options) => [{ value: ALL, label: "Tất cả" }, ...options];

// Bộ lọc xếp theo tầng: giải → giai đoạn → thứ tự giai đoạn → vòng → trận
const LEVELS = ["tournamentId", "bracketId", "stage", "round", "matchId"];
const valueAt = {
  tournamentId: (m) => String(m.tournament?._id || ""),
  bracketId: (m) => String(m.bracket?._id || ""),
  stage: (m) => String(m.bracket?.stage ?? ""),
  round: (m) => String(m.round ?? ""),
  matchId: (m) => String(m._id),
};
const labelAt = {
  tournamentId: (m) => m.tournament?.name || "Giải chưa đặt tên",
  bracketId: (m) => bracketText(m) || "Giai đoạn chưa đặt tên",
  stage: (m) => String(m.bracket?.stage),
  round: (m) => `Vòng ${m.round}`,
  matchId: (m) => `${matchCode(m)}: ${teamName(m, "A")} gặp ${teamName(m, "B")}`,
};
const passes = (m, filters, levels) =>
  levels.every((k) => filters[k] === ALL || valueAt[k](m) === String(filters[k]));

export default function RefereeMatches() {
  const { data, isLoading, isFetching, error, refetch } = useListRefereeMatchesQuery({
    page: 1,
    pageSize: 1000,
  });
  const myMatches = data?.items || EMPTY;
  const total = Number(data?.total) || 0;

  const socket = useSocket();
  useEffect(() => {
    if (!socket) return undefined;
    let tid = null;
    const onUpd = () => {
      clearTimeout(tid);
      tid = setTimeout(() => refetch(), 200);
    };
    LIVE_EVENTS.forEach((e) => socket.on(e, onUpd));
    return () => {
      LIVE_EVENTS.forEach((e) => socket.off(e, onUpd));
      clearTimeout(tid);
    };
  }, [socket, refetch]);

  const [q, setQ] = useState("");
  const [filters, setFilters] = useState(NO_FILTER);
  const [page, setPage] = useState(1);
  const [rpp, setRpp] = useState(10);
  const [detailId, setDetailId] = useState(null);

  // Đổi một tầng thì các tầng dưới về "Tất cả"
  const pickLevel = (key) => (value) => {
    const below = LEVELS.slice(LEVELS.indexOf(key) + 1);
    setFilters((f) => ({
      ...f,
      [key]: value,
      ...Object.fromEntries(below.map((k) => [k, ALL])),
    }));
    setPage(1);
  };
  const clear = () => {
    setQ("");
    setFilters(NO_FILTER);
    setPage(1);
  };

  const options = useMemo(() => {
    const out = {};
    LEVELS.forEach((key, i) => {
      const map = new Map();
      myMatches.forEach((m) => {
        const value = valueAt[key](m);
        if (value && passes(m, filters, LEVELS.slice(0, i))) map.set(value, labelAt[key](m));
      });
      const list = Array.from(map, ([value, label]) => ({ value, label }));
      out[key] = list.sort(
        key === "stage" || key === "round" ? (a, b) => Number(a.value) - Number(b.value) : byName
      );
    });
    return out;
  }, [myMatches, filters]);

  const filtered = useMemo(() => {
    const key = q.trim().toLowerCase();
    return myMatches
      .filter((m) => {
        if (filters.status !== ALL && m.status !== filters.status) return false;
        if (!passes(m, filters, LEVELS)) return false;
        if (!key) return true;
        return `${matchCode(m)} ${m.code || ""} ${m.tournament?.name || ""} ${bracketText(
          m
        )} ${teamName(m, "A")} ${teamName(m, "B")}`
          .toLowerCase()
          .includes(key);
      })
      .sort(
        (a, b) =>
          (a.tournament?.name || "").localeCompare(b.tournament?.name || "", "vi") ||
          (a.bracket?.stage ?? 0) - (b.bracket?.stage ?? 0) ||
          (a.round ?? 0) - (b.round ?? 0) ||
          (a.order ?? 0) - (b.order ?? 0)
      );
  }, [myMatches, q, filters]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / rpp));
  const paged = filtered.slice((page - 1) * rpp, page * rpp);
  useEffect(() => {
    if (page > totalPages) setPage(1);
  }, [totalPages, page]);

  const filtering = Boolean(q) || Object.values(filters).some((v) => v !== ALL);
  const level = (key, label) =>
    options[key].length > 1 || filters[key] !== ALL ? (
      <Pick
        label={label}
        value={filters[key]}
        onChange={pickLevel(key)}
        options={withAll(options[key])}
      />
    ) : null;

  let body;
  if (error) {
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
          Chưa tải được danh sách trận. {errorText(error, "")}
        </Alert>
      </div>
    );
  } else if (isLoading) {
    body = <RowsLoading />;
  } else if (!filtered.length) {
    body = (
      <Empty
        icon={filtering ? "search_off" : "sports"}
        title={filtering ? "Không có trận nào khớp" : "Bạn chưa được phân trận nào"}
        text={
          filtering
            ? "Thử gõ ngắn hơn hoặc bỏ bớt điều kiện lọc."
            : "Khi ban tổ chức phân trận cho bạn, trận sẽ hiện ở đây."
        }
        action={
          filtering ? (
            <Button variant="outlined" onClick={clear}>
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
          {paged.map((m) => (
            <MatchRow key={m._id} match={m} onDetail={setDetailId} />
          ))}
        </ul>
        <div className="kit-pager">
          <span>
            {filtering
              ? `${fmtNumber(filtered.length)} trận khớp trong ${fmtNumber(myMatches.length)} trận`
              : `${fmtNumber(filtered.length)} trận`}
          </span>
          <div className="kit-row">
            <Pick
              label="Mỗi trang"
              value={rpp}
              onChange={(n) => {
                setRpp(n);
                setPage(1);
              }}
              options={[10, 5, 20, 50].map((n) => ({ value: n, label: `${n} trận` }))}
            />
            {totalPages > 1 ? (
              <Pagination
                color="primary"
                count={totalPages}
                page={page}
                onChange={(_e, v) => setPage(v)}
              />
            ) : null}
          </div>
        </div>
      </>
    );
  }

  return (
    <DashboardLayout>
      <DashboardNavbar />
      <PageTop
        desc="Các trận bạn được phân làm trọng tài. Bấm Chấm điểm để vào bàn chấm."
        actions={
          <Button
            variant="outlined"
            color="inherit"
            startIcon={<Icon>refresh</Icon>}
            onClick={refetch}
          >
            Tải lại
          </Button>
        }
      />
      <div className="kit-stack">
        <div>
          <Segments
            label="Lọc theo trạng thái"
            value={filters.status}
            onChange={(status) => {
              setFilters((f) => ({ ...f, status }));
              setPage(1);
            }}
            options={STATUS_OPTIONS}
          />
        </div>
        <FilterBar onClear={filtering ? clear : undefined}>
          <SearchBox
            value={q}
            onChange={(v) => {
              setQ(v);
              setPage(1);
            }}
            placeholder="Tìm mã trận, giải, đội"
          />
          {level("tournamentId", "Giải")}
          {level("bracketId", "Giai đoạn")}
          {level("stage", "Thứ tự giai đoạn")}
          {level("round", "Vòng")}
          {level("matchId", "Trận")}
        </FilterBar>
        {total > myMatches.length ? (
          <Alert severity="info">
            Bạn có {fmtNumber(total)} trận nhưng máy chủ chỉ gửi {fmtNumber(myMatches.length)} trận
            đầu. Không thấy trận cần chấm thì mở bàn chấm điểm và tìm theo mã trận.
          </Alert>
        ) : null}
        <Section flush className="tl-card">
          {body}
        </Section>
      </div>
      <Footer />
      <MatchDetailDialog matchId={detailId} onClose={() => setDetailId(null)} />
    </DashboardLayout>
  );
}
