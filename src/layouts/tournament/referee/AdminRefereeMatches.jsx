/* eslint-disable react/prop-types */
import { useEffect, useMemo, useState } from "react";
import Icon from "@mui/material/Icon";

import { Alert, Autocomplete, Button, Pagination, TextField } from "dreamspos/ui";
import {
  Empty,
  FilterBar,
  Fold,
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
import {
  useGetMatchQuery,
  useListMatchGroupsQuery,
  useListMatchesPagedQuery,
} from "slices/tournamentsApiSlice";
import { useGetUsersQuery } from "slices/adminApiSlice";
import { useSocket } from "context/SocketContext";
import { MatchDetailDialog, MatchRow, RowsLoading } from "./MatchParts";
import { STATUS_OPTIONS, errorText } from "./matchInfo";

const isHex24 = (s) => /^[0-9a-fA-F]{24}$/.test(String(s || "").trim());
const NO_FILTER = {
  q: "",
  matchId: "",
  status: "all",
  tournamentId: "",
  bracketId: "",
  refereeId: "",
};
const LIVE_EVENTS = ["match:patched", "score:updated", "status:updated", "winner:updated"];

// Số vòng cộng dồn qua các giai đoạn của cùng một giải: vòng bảng tính 1 vòng, giai đoạn loại trực
// tiếp lấy số vòng lớn nhất đang thấy trong danh sách, không có thì lấy cấu hình, cuối cùng là 1.
function buildBaseRoundStartMap(groups, matches) {
  const observed = new Map();
  (matches || []).forEach((m) => {
    const bid = String(m?.bracket?._id || m?.bracketId || "");
    if (!bid) return;
    observed.set(bid, Math.max(observed.get(bid) || 0, Number(m?.round || 1)));
  });
  const roundsOf = (b) => {
    const bid = String(b?.bracketId || b?._id || "");
    if (!bid || String(b?.type || "").toLowerCase() === "group") return 1;
    const seen = observed.get(bid);
    if (Number.isFinite(seen) && seen > 0) return seen;
    return Number(b?.rounds) || Number(b?.maxRounds) || Number(b?.drawRounds) || 1;
  };
  const base = new Map();
  (groups || []).forEach((g) => {
    let acc = 0;
    (g?.brackets || [])
      .slice()
      .sort((a, b) => Number(a?.stage || 0) - Number(b?.stage || 0))
      .forEach((b) => {
        const bid = String(b?.bracketId || "");
        if (!bid) return;
        base.set(bid, acc + 1);
        acc += roundsOf(b);
      });
  });
  return base;
}

export default function AdminRefereeMatches() {
  const socket = useSocket();
  const { data: groups = [], isLoading: groupsLoading } = useListMatchGroupsQuery({});

  const [filters, setFilters] = useState(NO_FILTER);
  const [page, setPage] = useState(1);
  const [rpp, setRpp] = useState(10);
  const [detailId, setDetailId] = useState(null);
  const setF = (patch) => setFilters((f) => ({ ...f, ...patch }));
  const hasIdQuery = isHex24(filters.matchId);
  // Đợi người dùng gõ xong mới hỏi máy chủ
  const [q, setQ] = useState("");
  useEffect(() => {
    const t = setTimeout(() => setQ(filters.q.trim()), 350);
    return () => clearTimeout(t);
  }, [filters.q]);

  useEffect(() => {
    setPage(1);
  }, [filters]);

  const brackets = useMemo(
    () => groups.find((g) => g.tournamentId === filters.tournamentId)?.brackets || [],
    [groups, filters.tournamentId]
  );

  const [refKeyword, setRefKeyword] = useState("");
  const [selectedRef, setSelectedRef] = useState(null);
  const { data: users, isFetching: fetchingRefs } = useGetUsersQuery({
    page: 1,
    keyword: refKeyword,
    role: "referee",
  });

  const {
    data: idMatch,
    isLoading: idLoading,
    error: idError,
    refetch: refetchId,
  } = useGetMatchQuery(filters.matchId, { skip: !hasIdQuery });

  const listParams = useMemo(
    () => ({
      page,
      limit: rpp,
      q: q || undefined,
      status: filters.status !== "all" ? filters.status : undefined,
      tournament: filters.tournamentId || undefined,
      bracket: filters.bracketId || undefined,
      referee: filters.refereeId || undefined,
      hasReferee: true,
      assigned: 1,
    }),
    [page, rpp, filters, q]
  );
  const {
    data: resp = { list: [], total: 0, totalPages: 1 },
    isLoading,
    isFetching,
    error,
    refetch,
  } = useListMatchesPagedQuery(listParams, { skip: hasIdQuery });

  let loaded = resp.list || resp.items || [];
  if (hasIdQuery) loaded = idMatch ? [idMatch] : [];
  const total = hasIdQuery ? loaded.length : resp.total || 0;
  const totalPages = hasIdQuery ? 1 : resp.totalPages || Math.max(1, Math.ceil(total / rpp));
  const loading = hasIdQuery ? idLoading : isLoading;
  const loadError = hasIdQuery ? idError : error;


  const baseMap = useMemo(() => buildBaseRoundStartMap(groups, loaded), [groups, loaded]);
  const roundOf = (m) =>
    (baseMap.get(String(m?.bracket?._id || m?.bracketId || "")) || 1) + Number(m?.round || 1) - 1;

  useEffect(() => {
    if (!socket) return undefined;
    let tid = null;
    const onUpd = () => {
      clearTimeout(tid);
      tid = setTimeout(() => (hasIdQuery ? refetchId() : refetch()), 250);
    };
    LIVE_EVENTS.forEach((e) => socket.on(e, onUpd));
    return () => {
      LIVE_EVENTS.forEach((e) => socket.off(e, onUpd));
      clearTimeout(tid);
    };
  }, [socket, hasIdQuery, refetch, refetchId]);

  const doRefresh = () => (hasIdQuery ? refetchId() : refetch());
  const filtering = Object.keys(NO_FILTER).some((k) => filters[k] !== NO_FILTER[k]);
  const clear = () => {
    setFilters(NO_FILTER);
    setSelectedRef(null);
    setRefKeyword("");
  };
  const badId = Boolean(filters.matchId) && !hasIdQuery;

  let body;
  if (loadError) {
    body = (
      <div className="kit-card-body">
        <Alert
          severity="error"
          action={
            <Button size="small" onClick={doRefresh}>
              Tải lại
            </Button>
          }
        >
          Chưa tải được danh sách trận. {errorText(loadError, "")}
        </Alert>
      </div>
    );
  } else if (loading) {
    body = <RowsLoading />;
  } else if (!loaded.length) {
    body = (
      <Empty
        icon={filtering ? "search_off" : "sports_tennis"}
        title={filtering ? "Không có trận nào khớp" : "Chưa có trận nào"}
        text={
          filtering
            ? "Thử đổi chữ tìm hoặc bớt điều kiện lọc."
            : "Trận xuất hiện ở đây sau khi được gán trọng tài."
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
      <ul className="kit-list" aria-busy={isFetching}>
        {loaded.map((m) => (
          <MatchRow key={m._id} match={m} round={roundOf(m)} onDetail={setDetailId} showReferee />
        ))}
      </ul>
    );
  }

  return (
    <DashboardLayout>
      <DashboardNavbar />
      <PageTop
        desc="Xem trận nào do ai cầm còi và mở bàn chấm điểm khi cần chấm thay."
        actions={
          <Button
            variant="outlined"
            color="inherit"
            startIcon={<Icon>refresh</Icon>}
            onClick={doRefresh}
          >
            Tải lại
          </Button>
        }
      />
      <div className="kit-stack">
        <FilterBar onClear={filtering ? clear : undefined}>
          <SearchBox
            value={filters.q}
            onChange={(q) => setF({ q })}
            placeholder="Tìm mã trận, giải, đội"
          />
          <Pick
            label="Giải"
            value={filters.tournamentId}
            disabled={groupsLoading}
            onChange={(tournamentId) => setF({ tournamentId, bracketId: "" })}
            options={[
              { value: "", label: "Tất cả" },
              ...groups.map((g) => ({ value: g.tournamentId, label: g.tournamentName })),
            ]}
          />
          {filters.tournamentId ? (
            <Pick
              label="Giai đoạn"
              value={filters.bracketId}
              onChange={(bracketId) => setF({ bracketId })}
              options={[
                { value: "", label: "Tất cả" },
                ...brackets.map((b) => ({ value: b.bracketId, label: b.bracketName })),
              ]}
            />
          ) : null}
          <div style={{ width: 240, maxWidth: "100%" }}>
            <Autocomplete
              size="small"
              options={users?.users || []}
              loading={fetchingRefs}
              value={selectedRef}
              getOptionLabel={(o) => o?.nickname || o?.name || o?.email || ""}
              onChange={(_e, val) => {
                setSelectedRef(val);
                setF({ refereeId: val?._id || "" });
              }}
              inputValue={refKeyword}
              onInputChange={(_e, val) => setRefKeyword(val)}
              clearOnBlur={false}
              isOptionEqualToValue={(o, v) => o._id === v._id}
              noOptionsText="Không có trọng tài nào khớp"
              loadingText="Đang tìm trọng tài"
              renderInput={(params) => (
                <TextField
                  {...params}
                  placeholder="Trọng tài: gõ tên hoặc email"
                  inputProps={{ ...params.inputProps, "aria-label": "Lọc theo trọng tài" }}
                />
              )}
            />
          </div>
        </FilterBar>
        <div>
          <Segments
            label="Lọc theo trạng thái"
            value={filters.status}
            onChange={(status) => setF({ status })}
            options={STATUS_OPTIONS}
          />
        </div>
        <Section flush className="tl-card">
          {body}
          {!hasIdQuery && !loadError && total ? (
            <div className="kit-pager">
              <span>
                Trang {page} trên {totalPages}, tổng {fmtNumber(total)} trận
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
          ) : null}
        </Section>
        <Fold title="Tìm bằng mã nội bộ của trận" open={Boolean(filters.matchId)}>
          <div style={{ maxWidth: 360 }}>
            <TextField
              size="small"
              fullWidth
              label="Mã nội bộ (24 ký tự)"
              value={filters.matchId}
              error={badId}
              helperText={
                badId
                  ? "Mã phải đủ 24 ký tự, gồm chữ số và chữ từ a đến f."
                  : "Bộ phận kỹ thuật gửi mã này khi cần tra đúng một trận."
              }
              onChange={(e) => setF({ matchId: e.target.value.trim() })}
            />
          </div>
        </Fold>
      </div>
      <Footer />
      <MatchDetailDialog matchId={detailId} roundOf={roundOf} onClose={() => setDetailId(null)} />
    </DashboardLayout>
  );
}
