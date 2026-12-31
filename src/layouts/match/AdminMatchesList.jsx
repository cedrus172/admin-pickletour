// src/layouts/match/AdminMatchesList.jsx
/* eslint-disable react/prop-types */
// Trận của mọi giải: mở từng giải để xem trận theo giai đoạn, gán trọng tài, hoặc dán mã để tới thẳng một trận.
import { useEffect, useMemo, useState } from "react";
import Icon from "@mui/material/Icon";
import { toast } from "react-toastify";

import {
  Alert,
  Autocomplete,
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
  MATCH_STATUS,
  MoreMenu,
  PageTop,
  Pick,
  SearchBox,
  Section,
} from "dreamspos/kit";
import DashboardLayout from "examples/LayoutContainers/DashboardLayout";
import DashboardNavbar from "examples/Navbars/DashboardNavbar";
import Footer from "examples/Footer";
import {
  useAssignRefereeMutation,
  useGetMatchQuery,
  useListMatchesPagedQuery,
  useListMatchGroupsQuery,
} from "slices/tournamentsApiSlice";
import { useGetUsersQuery } from "slices/adminApiSlice";
import { MatchDialog, MatchRow, sharedRules } from "./MatchParts";
import { idOf, isSingles, refereeId, refereeText, sideOf, singleCoder } from "./matchText";
import "./match.css";

const errText = (e, fallback) => e?.data?.message || fallback;
const refereeName = (u) => u?.nickname || u?.nickName || u?.name || "Chưa có tên";
const PAGE_SIZES = [10, 5, 20, 50, 100].map((n) => ({ value: String(n), label: `${n} trận` }));
const namesOf = (m) => {
  const empty = isSingles(m) ? "Chưa có VĐV" : "Chưa có đội";
  return {
    A: sideOf(m, "A", { coder: singleCoder, empty }),
    B: sideOf(m, "B", { coder: singleCoder, empty }),
  };
};

/* ── Trận của một giai đoạn, máy chủ chia trang ── */
function StageMatches({ tournamentId, stage, status, highlightId, tick, onOpen, onAssign }) {
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState("10");
  const args = { tournament: tournamentId, bracket: String(stage.bracketId), page, limit: Number(limit) };
  if (status) args.status = status;
  const { data, isFetching, error, refetch } = useListMatchesPagedQuery(args);
  const total = data?.total || 0;
  const list = data?.list || [];
  const pages = Math.max(1, Math.ceil(total / Number(limit)));
  const rules = sharedRules(list);

  useEffect(() => setPage(1), [status, limit]);
  useEffect(() => {
    if (tick) refetch();
  }, [tick, refetch]);
  useEffect(() => {
    if (data && page > pages) setPage(1);
  }, [data, page, pages]);

  const found = list.some((m) => m._id === highlightId);
  useEffect(() => {
    if (found)
      document.getElementById(`match-${highlightId}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [found, highlightId]);

  let body;
  if (error) {
    body = (
      <div className="md-note">
        <Alert
          severity="error"
          action={
            <Button size="small" onClick={refetch}>
              Tải lại
            </Button>
          }
        >
          Chưa tải được trận của giai đoạn này. {errText(error, "")}
        </Alert>
      </div>
    );
  } else if (!data) {
    body = (
      <div className="md-note" aria-busy="true">
        <Skeleton height={48} />
        <Skeleton height={48} />
      </div>
    );
  } else if (!list.length) {
    body = (
      <p className="md-note">
        {status ? "Không có trận nào ở trạng thái đang lọc." : "Giai đoạn này chưa có trận nào."}
      </p>
    );
  } else {
    body = (
      <ul className="kit-list" style={isFetching ? { opacity: 0.6 } : undefined}>
        {list.map((m) => {
          const code = singleCoder.codeOf(m);
          return (
            <MatchRow
              key={m._id}
              m={m}
              code={code}
              names={namesOf(m)}
              hit={m._id === highlightId}
              hideRules={Boolean(rules)}
              onOpen={() => onOpen({ id: m._id, code })}
              actions={
                <MoreMenu
                  label={`Thao tác với trận ${code}`}
                  items={[
                    { label: "Gán trọng tài", icon: "sports", onClick: () => onAssign({ m, code, refetch }) },
                    { label: "Xem nhanh", icon: "visibility", onClick: () => onOpen({ id: m._id, code }) },
                    { label: "Mở trang chi tiết", icon: "open_in_new", to: `/admin/matches/${m._id}` },
                  ]}
                />
              }
            />
          );
        })}
      </ul>
    );
  }

  return (
    <section className="md-stage">
      <header>
        <h6>{stage.bracketName || "Chưa đặt tên"}</h6>
        <span className="kit-sub">
          {[data && `${total} trận`, rules].filter(Boolean).join(". ")}
        </span>
      </header>
      {body}
      {total > 5 ? (
        <div className="kit-pager">
          <span>
            Trận {(page - 1) * Number(limit) + 1} đến {Math.min(page * Number(limit), total)} trong{" "}
            {total}
          </span>
          <Pick label="Mỗi trang" value={limit} onChange={setLimit} options={PAGE_SIZES} />
          {pages > 1 ? (
            <Pagination count={pages} page={page} onChange={(_, v) => setPage(v)} size="small" />
          ) : null}
        </div>
      ) : null}
    </section>
  );
}

/* ── Gán trọng tài ── */
function AssignDialog({ target, onClose }) {
  const { data, isLoading, error, refetch } = useGetUsersQuery({
    page: 1,
    keyword: "",
    role: "referee",
  });
  const [assign, { isLoading: saving }] = useAssignRefereeMutation();
  const [picked, setPicked] = useState(null);
  const m = target?.m;
  useEffect(() => {
    const now = Array.isArray(m?.referee) ? m.referee[0] : m?.referee;
    setPicked(now?._id ? now : null);
  }, [m]);

  const users = data?.users || [];
  const options = picked && !users.some((u) => idOf(u) === idOf(picked)) ? [picked, ...users] : users;
  const names = m ? namesOf(m) : null;
  const many = Array.isArray(m?.referee) && m.referee.length > 1;

  const save = async () => {
    try {
      await assign({ matchId: m._id, refereeId: idOf(picked) || null }).unwrap();
      toast.success(
        picked
          ? `Đã gán ${refereeName(picked)} cho trận ${target.code}`
          : `Đã bỏ trọng tài của trận ${target.code}`
      );
      target.refetch();
      onClose();
    } catch (e) {
      toast.error(errText(e, "Chưa gán được trọng tài. Thử lại sau."));
    }
  };

  return (
    <Dialog open={Boolean(target)} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>
        Gán trọng tài cho trận {target?.code}
        {names ? (
          <div className="kit-sub">
            {names.A.text}, {names.B.text}
          </div>
        ) : null}
      </DialogTitle>
      <DialogContent>
        <div className="kit-stack" style={{ paddingTop: 8 }}>
          {error ? (
            <Alert
              severity="error"
              action={
                <Button size="small" onClick={refetch}>
                  Tải lại
                </Button>
              }
            >
              Chưa tải được danh sách trọng tài. {errText(error, "")}
            </Alert>
          ) : null}
          {many ? (
            <Alert severity="warning">
              Trận đang có {m.referee.length} trọng tài: {refereeText(m)}. Lưu ở đây sẽ thay bằng một
              người bạn chọn.
            </Alert>
          ) : null}
          <Autocomplete
            options={options}
            value={picked}
            onChange={(_, v) => setPicked(v)}
            loading={isLoading}
            getOptionLabel={refereeName}
            isOptionEqualToValue={(a, b) => idOf(a) === idOf(b)}
            noOptionsText="Không có trọng tài nào khớp"
            renderInput={(params) => (
              <TextField {...params} label="Trọng tài" placeholder="Để trống là chưa phân" />
            )}
          />
          <span className="kit-sub">
            {data && !users.length
              ? "Chưa có tài khoản nào mang vai trò trọng tài. Đặt vai trò ở trang Người dùng."
              : "Xoá ô này rồi lưu để bỏ trọng tài khỏi trận."}
            {data?.total > users.length
              ? ` Danh sách chỉ hiện ${users.length} trong ${data.total} trọng tài.`
              : ""}
          </span>
        </div>
      </DialogContent>
      <DialogActions>
        <Button variant="outlined" color="inherit" onClick={onClose}>
          Huỷ
        </Button>
        <Button
          variant="contained"
          onClick={save}
          disabled={saving || (!many && idOf(picked) === refereeId(m))}
        >
          {saving ? "Đang lưu" : "Lưu"}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

export default function AdminMatchesListGrouped() {
  const { data: groups, error, isFetching, refetch } = useListMatchGroupsQuery({});

  const [query, setQuery] = useState("");
  const [tour, setTour] = useState("");
  const [stage, setStage] = useState("");
  const [status, setStatus] = useState("");
  const [opened, setOpened] = useState({});
  const [detail, setDetail] = useState(null); // { id, code }
  const [assigning, setAssigning] = useState(null); // { m, code, refetch }
  const [highlightId, setHighlightId] = useState("");
  const [tick, setTick] = useState(0); // bấm Tải lại thì các danh sách đang mở cũng nạp lại

  // Dán mã trận hoặc cả đường dẫn trận thì tới thẳng trận đó
  const searchId = /(?:^|[^a-f\d])([a-f\d]{24})(?![a-f\d])/i.exec(query)?.[1] || "";
  const {
    currentData: found,
    isFetching: searching,
    error: searchError,
  } = useGetMatchQuery(searchId, { skip: !searchId });

  useEffect(() => {
    if (!found?._id) return;
    const tId = idOf(found.tournament || found.tournamentId);
    setTour(tId);
    setStage(idOf(found.bracket || found.bracketId));
    setStatus("");
    if (tId) setOpened({ [tId]: true });
    setHighlightId(found._id);
    setDetail({ id: found._id });
  }, [found]);

  const list = useMemo(() => groups || [], [groups]);
  const word = searchId ? "" : query.trim().toLowerCase();
  const shown = list
    .filter((g) => !tour || String(g.tournamentId) === tour)
    .filter((g) => String(g.tournamentName || "").toLowerCase().includes(word))
    .map((g) => ({
      ...g,
      brackets: (g.brackets || []).filter((b) => !stage || String(b.bracketId) === stage),
    }))
    .filter((g) => g.brackets.length);

  const chosen = list.find((g) => String(g.tournamentId) === tour);
  const stageOptions = (chosen ? [chosen] : list).flatMap((g) =>
    (g.brackets || []).map((b) => ({
      value: String(b.bracketId),
      label: chosen ? b.bracketName : `${b.bracketName}, ${g.tournamentName}`,
    }))
  );

  const pickTour = (v) => {
    setTour(v);
    setStage("");
    if (v) setOpened({ [v]: true });
  };
  const filtering = Boolean(query || tour || stage || status);
  const clear = () => {
    setQuery("");
    setTour("");
    setStage("");
    setStatus("");
    setOpened({});
    setHighlightId("");
  };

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
        Chưa tải được danh sách giải. {errText(error, "")}
      </Alert>
    );
  } else if (!groups) {
    body = (
      <Section>
        <div aria-busy="true">
          {[1, 2, 3].map((n) => (
            <Skeleton key={n} height={48} />
          ))}
        </div>
      </Section>
    );
  } else if (!shown.length) {
    body = (
      <Section>
        <Empty
          icon={filtering ? "search_off" : "sports_tennis"}
          title={filtering ? "Không có giải nào khớp" : "Chưa có trận nào"}
          text={
            filtering
              ? "Thử gõ ngắn hơn hoặc bỏ bớt điều kiện lọc."
              : "Khi một giải có trận, giải đó sẽ hiện ở đây."
          }
          action={
            filtering ? (
              <Button variant="outlined" color="inherit" onClick={clear}>
                Xoá lọc
              </Button>
            ) : null
          }
        />
      </Section>
    );
  } else {
    body = shown.map((g) => {
      const id = String(g.tournamentId);
      const open = Boolean(opened[id]);
      return (
        <Section key={id} flush className="md-flat">
          <button
            type="button"
            className="md-fold"
            aria-expanded={open}
            onClick={() => setOpened((prev) => ({ ...prev, [id]: !open }))}
          >
            <span>
              <strong>{g.tournamentName || "Giải chưa đặt tên"}</strong>
              <span className="kit-sub" style={{ display: "block" }}>
                {g.brackets.map((b) => b.bracketName).join(", ")}
              </span>
            </span>
            <Icon>expand_more</Icon>
          </button>
          {open
            ? g.brackets.map((b) => (
                <StageMatches
                  key={b.bracketId}
                  tournamentId={id}
                  stage={b}
                  status={status}
                  highlightId={highlightId}
                  tick={tick}
                  onOpen={setDetail}
                  onAssign={setAssigning}
                />
              ))
            : null}
        </Section>
      );
    });
  }

  let note = null;
  if (searchId && searching) note = "Đang tìm trận…";
  else if (searchId && searchError)
    note = "Không tìm thấy trận nào có mã này. Kiểm tra lại mã vừa dán.";
  else if (searchId && found)
    note = `Trận này thuộc ${found.tournament?.name || "giải"}, giai đoạn ${found.bracket?.name || ""}.`;

  return (
    <DashboardLayout>
      <DashboardNavbar />
      <PageTop
        desc="Trận của mọi giải. Bấm một giải để mở danh sách trận."
        actions={
          <Button
            variant="outlined"
            color="inherit"
            startIcon={<Icon>refresh</Icon>}
            onClick={() => {
              refetch();
              setTick((n) => n + 1);
            }}
            disabled={isFetching}
          >
            Tải lại
          </Button>
        }
      />
      <div className="kit-stack">
        <FilterBar onClear={filtering ? clear : undefined}>
          <SearchBox
            value={query}
            onChange={(v) => {
              setQuery(v);
              // bộ lọc giải do lần dán mã trước đặt ra thì gỡ khi tìm sang thứ khác
              if (highlightId && !v.includes(highlightId)) {
                setHighlightId("");
                pickTour("");
              }
            }}
            placeholder="Tên giải, mã hoặc đường dẫn trận"
          />
          <Pick
            label="Giải"
            value={tour}
            onChange={pickTour}
            options={[
              { value: "", label: "Tất cả" },
              ...list.map((g) => ({ value: String(g.tournamentId), label: g.tournamentName })),
            ]}
          />
          <Pick
            label="Giai đoạn"
            value={stage}
            onChange={setStage}
            options={[{ value: "", label: "Tất cả" }, ...stageOptions]}
          />
          <Pick
            label="Trạng thái"
            value={status}
            onChange={setStatus}
            options={[
              { value: "", label: "Tất cả" },
              ...Object.entries(MATCH_STATUS).map(([value, s]) => ({ value, label: s.label })),
            ]}
          />
        </FilterBar>
        {note ? (
          <Alert severity={searchError && !searching ? "warning" : "info"}>{note}</Alert>
        ) : null}
        {body}
      </div>
      <AssignDialog target={assigning} onClose={() => setAssigning(null)} />
      <MatchDialog
        id={detail?.id}
        code={detail?.code}
        coder={singleCoder}
        onClose={() => setDetail(null)}
      />
      <Footer />
    </DashboardLayout>
  );
}
