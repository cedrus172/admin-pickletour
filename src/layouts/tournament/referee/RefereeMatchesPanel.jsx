import { useEffect, useMemo, useState } from "react";
import PropTypes from "prop-types";
import Icon from "@mui/material/Icon";

import { Alert, Autocomplete, Button, Pagination, Skeleton, TextField } from "dreamspos/ui";
import {
  Empty,
  MATCH_STATUS,
  Pick,
  SearchBox,
  Section,
  StatusTag,
  Tag,
  fmtDateRange,
} from "dreamspos/kit";
import {
  useGetRefereeBracketsQuery,
  useGetRefereeTournamentsQuery,
  useListRefereeMatchesByTournamentQuery,
} from "slices/tournamentsApiSlice";
import { Teams } from "./MatchParts";
import {
  STATUS_OPTIONS,
  bracketText,
  courtName,
  errorText,
  matchCode,
  poolText,
  roundText,
} from "./matchInfo";

const PAGE_SIZE = 10;

function useDebounced(value, delay = 400) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), delay);
    return () => clearTimeout(t);
  }, [value, delay]);
  return v;
}

function TournamentMatches({ tournament, open, onToggle, status, q, onPickMatch, selectedId }) {
  const [page, setPage] = useState(1);
  const [bracketId, setBracketId] = useState("all");
  useEffect(() => {
    setPage(1);
  }, [status, q, bracketId, open]);

  const { data: brData, isLoading: brLoading } = useGetRefereeBracketsQuery(
    { tournamentId: tournament._id },
    { skip: !open }
  );
  const brackets = brData?.items || [];

  const args = useMemo(() => {
    const a = { tournamentId: tournament._id, page, pageSize: PAGE_SIZE };
    if (status && status !== "all") a.status = status;
    if (q) a.q = q;
    if (bracketId !== "all") a.bracketId = bracketId;
    return a;
  }, [tournament._id, status, q, page, bracketId]);
  const { data, isFetching, isLoading, error, refetch } = useListRefereeMatchesByTournamentQuery(
    args,
    { skip: !open }
  );
  const items = data?.items || [];
  const totalPages = data?.totalPages || 1;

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
        Chưa tải được danh sách trận. {errorText(error, "")}
      </Alert>
    );
  } else if (isLoading) {
    list = (
      <div aria-busy="true">
        <Skeleton height={64} />
        <Skeleton height={64} />
      </div>
    );
  } else if (!items.length) {
    list = <p className="kit-sub">Không có trận nào khớp bộ lọc.</p>;
  } else {
    list = (
      <div className="rf-picks" aria-busy={isFetching}>
        {items.map((m) => (
          <button
            type="button"
            className="rf-pickone"
            key={m._id}
            aria-pressed={selectedId === m._id}
            onClick={() => onPickMatch?.(m._id)}
          >
            <span className="rf-tags">
              <span className="rf-code">{matchCode(m)}</span>
              <StatusTag map={MATCH_STATUS} value={m.status} />
              {courtName(m) ? <Tag tone="info">{courtName(m)}</Tag> : null}
            </span>
            <Teams match={m} />
            <span className="rf-note">
              {[bracketText(m), poolText(m), roundText(m)].filter(Boolean).join(" · ")}
            </span>
          </button>
        ))}
      </div>
    );
  }

  const waiting = Number(tournament.pendingCount) || 0;
  const when = fmtDateRange(tournament.startDate, tournament.endDate, "");
  return (
    <div className="rf-tour">
      <button type="button" aria-expanded={open} onClick={() => onToggle(!open)}>
        <span>
          <strong>{tournament.name}</strong>
          <span className="rf-note">{[when, tournament.location].filter(Boolean).join(" · ")}</span>
        </span>
        <span className="kit-row" style={{ flexWrap: "nowrap" }}>
          {waiting > 0 ? <Tag tone="warn">{waiting} trận chờ</Tag> : null}
          <Icon>expand_more</Icon>
        </span>
      </button>
      {open ? (
        <div className="rf-tour-body">
          <div className="kit-row" style={{ justifyContent: "space-between" }}>
            <Pick
              label="Giai đoạn"
              value={bracketId}
              disabled={brLoading}
              onChange={setBracketId}
              options={[
                { value: "all", label: "Tất cả" },
                ...brackets.map((b) => ({ value: b._id, label: bracketText({ bracket: b }) })),
              ]}
            />
            <button
              type="button"
              className="kit-icon"
              title="Tải lại trận của giải này"
              aria-label="Tải lại trận của giải này"
              disabled={isFetching}
              onClick={() => refetch()}
            >
              <Icon>refresh</Icon>
            </button>
          </div>
          {list}
          {totalPages > 1 ? (
            <div style={{ marginTop: 10 }}>
              <Pagination
                size="small"
                color="primary"
                count={totalPages}
                page={page}
                onChange={(_, p) => setPage(p)}
              />
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function RefereeMatchesPanel({ selectedId, onPickMatch }) {
  const [status, setStatus] = useState("all");
  const [query, setQuery] = useState("");
  const q = useDebounced(query, 400);
  const [picked, setPicked] = useState([]);
  const [openMap, setOpenMap] = useState({});

  const { data, isLoading, error, refetch } = useGetRefereeTournamentsQuery();
  const tourneys = useMemo(() => data?.items || [], [data]);
  const shown = useMemo(() => {
    if (!picked.length) return tourneys;
    const ids = new Set(picked.map((t) => t._id));
    return tourneys.filter((t) => ids.has(t._id));
  }, [tourneys, picked]);
  const filtering = status !== "all" || Boolean(query) || picked.length > 0;

  let body;
  if (error) {
    body = (
      <div className="kit-card-body">
        <Alert severity="error">Chưa tải được danh sách giải. {errorText(error, "")}</Alert>
      </div>
    );
  } else if (isLoading) {
    body = (
      <div className="kit-card-body" aria-busy="true">
        <Skeleton height={48} />
        <Skeleton height={48} />
      </div>
    );
  } else if (!tourneys.length) {
    body = (
      <Empty
        icon="sports"
        title="Bạn chưa được phân công ở giải nào"
        text="Nhờ ban tổ chức thêm bạn vào danh sách trọng tài của giải."
      />
    );
  } else {
    body = shown.map((t) => (
      <TournamentMatches
        key={t._id}
        tournament={t}
        // Chỉ có một giải thì mở sẵn cho đỡ một lần bấm
        open={openMap[t._id] ?? shown.length === 1}
        onToggle={(v) => setOpenMap((m) => ({ ...m, [t._id]: v }))}
        status={status}
        q={q}
        onPickMatch={onPickMatch}
        selectedId={selectedId}
      />
    ));
  }

  return (
    <Section
      className="rf-side"
      flush
      title="Chọn trận"
      actions={
        <button
          type="button"
          className="kit-icon"
          title="Tải lại danh sách giải"
          aria-label="Tải lại danh sách giải"
          onClick={() => refetch()}
        >
          <Icon>refresh</Icon>
        </button>
      }
    >
      {tourneys.length ? (
        <div className="kit-card-body">
          <div className="kit-stack">
            <SearchBox value={query} onChange={setQuery} placeholder="Tìm mã trận hoặc tên đội" />
            <Pick label="Trạng thái" value={status} onChange={setStatus} options={STATUS_OPTIONS} />
            {tourneys.length > 1 ? (
              <Autocomplete
                multiple
                size="small"
                options={tourneys}
                disableCloseOnSelect
                value={picked}
                onChange={(_, v) => setPicked(v)}
                getOptionLabel={(o) => o?.name || ""}
                isOptionEqualToValue={(o, v) => o._id === v._id}
                noOptionsText="Không có giải nào khớp"
                renderInput={(params) => (
                  <TextField
                    {...params}
                    placeholder={picked.length ? "" : "Chỉ xem một vài giải"}
                    inputProps={{
                      ...params.inputProps,
                      "aria-label": "Chỉ xem một vài giải",
                      "data-hotkeys-ignore": "true",
                    }}
                  />
                )}
              />
            ) : null}
            {filtering ? (
              <div>
                <button
                  type="button"
                  className="kit-link"
                  onClick={() => {
                    setStatus("all");
                    setQuery("");
                    setPicked([]);
                  }}
                >
                  Xoá lọc
                </button>
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
      {body}
    </Section>
  );
}

const idType = PropTypes.oneOfType([PropTypes.string, PropTypes.object]);

RefereeMatchesPanel.propTypes = { selectedId: idType, onPickMatch: PropTypes.func };
RefereeMatchesPanel.defaultProps = { selectedId: null, onPickMatch: undefined };

TournamentMatches.propTypes = {
  tournament: PropTypes.shape({
    _id: idType.isRequired,
    name: PropTypes.string.isRequired,
    location: PropTypes.string,
    startDate: PropTypes.oneOfType([PropTypes.string, PropTypes.instanceOf(Date)]),
    endDate: PropTypes.oneOfType([PropTypes.string, PropTypes.instanceOf(Date)]),
    pendingCount: PropTypes.number,
  }).isRequired,
  open: PropTypes.bool.isRequired,
  onToggle: PropTypes.func.isRequired,
  status: PropTypes.string.isRequired,
  q: PropTypes.string.isRequired,
  onPickMatch: PropTypes.func,
  selectedId: idType,
};
TournamentMatches.defaultProps = { onPickMatch: undefined, selectedId: null };

export default RefereeMatchesPanel;
