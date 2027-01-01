// src/layouts/tournament/AdminTournamentMatches.jsx
// Mọi trận của một giải, chia theo giai đoạn. Bấm một trận để xem nhanh.
import { useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import Icon from "@mui/material/Icon";

import { Alert, Button, Skeleton } from "dreamspos/ui";
import {
  BRACKET_TYPE,
  Empty,
  FilterBar,
  PageTop,
  Pick,
  SearchBox,
  Section,
  Stats,
  StatusTag,
} from "dreamspos/kit";
import DashboardLayout from "examples/LayoutContainers/DashboardLayout";
import DashboardNavbar from "examples/Navbars/DashboardNavbar";
import Footer from "examples/Footer";
import {
  useGetTournamentQuery,
  useListAllMatchesQuery,
  useListBracketsQuery,
} from "slices/tournamentsApiSlice";
import { MatchDialog, MatchRow, sharedRules } from "../match/MatchParts";
import { idOf, isSingles, makeCoder, poolNameOf, refereeText, sideOf } from "../match/matchText";
import TournamentTabs from "./TournamentTabs";

const last = (v) => (Number.isFinite(Number(v ?? NaN)) ? Number(v) : 9999);
const isWaiting = (m) => m.status !== "live" && m.status !== "finished";

export default function AdminTournamentMatches() {
  const { id: tournamentId } = useParams();
  const { data: tour, error: tourError, refetch: refetchTour } = useGetTournamentQuery(tournamentId);
  const { data: brackets } = useListBracketsQuery(tournamentId);
  const {
    data: allMatches,
    error: matchesError,
    isFetching,
    refetch: refetchMatches,
  } = useListAllMatchesQuery({ tournament: tournamentId });

  const [status, setStatus] = useState("");
  const [stage, setStage] = useState("");
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(null); // { id, code }

  const matches = useMemo(
    () =>
      (allMatches || [])
        .filter((m) => idOf(m?.tournament) === idOf(tournamentId))
        .sort(
          (a, b) =>
            last(a?.bracket?.stage) - last(b?.bracket?.stage) ||
            last(a?.bracket?.order) - last(b?.bracket?.order) ||
            Number(a?.round || 1) - Number(b?.round || 1) ||
            Number(a?.order || 0) - Number(b?.order || 0)
        ),
    [allMatches, tournamentId]
  );
  const coder = useMemo(() => makeCoder(brackets, matches), [brackets, matches]);

  const rows = useMemo(
    () =>
      matches.map((m) => {
        const empty = isSingles(tour) ? "Chưa có VĐV" : "Chưa có đội";
        const names = {
          A: sideOf(m, "A", { coder, tour, empty }),
          B: sideOf(m, "B", { coder, tour, empty }),
        };
        const code = coder.codeOf(m);
        const hay = [code, names.A.text, names.B.text, refereeText(m), poolNameOf(m)];
        return { m, names, code, hay: hay.join(" ").toLowerCase() };
      }),
    [matches, coder, tour]
  );

  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const inScope = rows.filter(
    (r) => (!stage || idOf(r.m.bracket) === stage) && words.every((w) => r.hay.includes(w))
  );
  const shown = inScope.filter((r) => {
    if (!status) return true;
    return status === "waiting" ? isWaiting(r.m) : r.m.status === status;
  });
  const groups = [];
  shown.forEach((r) => {
    const id = idOf(r.m.bracket);
    let g = groups.find((x) => x.id === id);
    if (!g) {
      g = { id, bracket: r.m.bracket, rows: [] };
      groups.push(g);
    }
    g.rows.push(r);
  });
  groups.forEach((g) => {
    g.rules = sharedRules(g.rows.map((r) => r.m));
  });
  const stages = [];
  matches.forEach((m) => {
    if (!stages.some((s) => s.value === idOf(m.bracket)))
      stages.push({ value: idOf(m.bracket), label: m.bracket?.name || "Chưa đặt tên" });
  });

  const count = (test) => inScope.filter((r) => test(r.m)).length;
  const stat = (value, label, number, tone) => ({
    label,
    value: number,
    tone: number ? tone : undefined,
    active: status === value,
    onClick: () => setStatus(status === value ? "" : value),
  });
  const filtering = Boolean(status || stage || query);
  const clear = () => {
    setStatus("");
    setStage("");
    setQuery("");
  };
  const reload = () => {
    refetchMatches();
    if (tourError) refetchTour();
  };
  const error = matchesError || tourError;

  let body;
  if (error) {
    body = (
      <Alert
        severity="error"
        action={
          <Button size="small" onClick={reload}>
            Tải lại
          </Button>
        }
      >
        Chưa tải được {matchesError ? "danh sách trận" : "thông tin giải"}.{" "}
        {error?.data?.message || ""}
      </Alert>
    );
  } else if (!allMatches || !tour) {
    body = (
      <Section>
        <div aria-busy="true">
          {[1, 2, 3, 4].map((n) => (
            <Skeleton key={n} height={56} />
          ))}
        </div>
      </Section>
    );
  } else if (!matches.length) {
    body = (
      <Section>
        <Empty
          icon="sports_tennis"
          title="Giải chưa có trận nào"
          text="Trận được tạo khi bạn dựng sơ đồ và bốc thăm cho từng giai đoạn."
          action={
            <Button
              variant="outlined"
              color="inherit"
              component={Link}
              to={`/admin/tournaments/${tournamentId}/brackets`}
            >
              Mở các giai đoạn
            </Button>
          }
        />
      </Section>
    );
  } else {
    body = (
      <>
        <Stats
          items={[
            stat("", "Tất cả trận", inScope.length),
            stat("live", "Đang đấu", count((m) => m.status === "live"), "bad"),
            stat("waiting", "Chưa đấu", count(isWaiting)),
            stat("finished", "Đã kết thúc", count((m) => m.status === "finished"), "good"),
          ]}
        />
        <FilterBar onClear={filtering ? clear : undefined}>
          <SearchBox
            value={query}
            onChange={setQuery}
            placeholder="Tìm tên đội, mã trận, trọng tài"
          />
          {stages.length > 1 ? (
            <Pick
              label="Giai đoạn"
              value={stage}
              onChange={setStage}
              options={[{ value: "", label: "Tất cả" }, ...stages]}
            />
          ) : null}
        </FilterBar>
        {groups.length ? (
          groups.map((g) => (
            <Section
              key={g.id}
              flush
              title={
                <>
                  {g.bracket?.name || "Chưa đặt tên"}{" "}
                  <StatusTag map={BRACKET_TYPE} value={g.bracket?.type} />
                </>
              }
              desc={g.rules}
              actions={<span className="kit-sub">{g.rows.length} trận</span>}
            >
              <ul className="kit-list">
                {g.rows.map(({ m, code, names }) => (
                  <MatchRow
                    key={m._id}
                    m={m}
                    code={code}
                    names={names}
                    hideRules={Boolean(g.rules)}
                    onOpen={() => setOpen({ id: m._id, code })}
                    actions={
                      <Link
                        className="kit-icon"
                        to={`/admin/matches/${m._id}`}
                        aria-label={`Mở trang chi tiết trận ${code}`}
                        title="Mở trang chi tiết"
                      >
                        <Icon>chevron_right</Icon>
                      </Link>
                    }
                  />
                ))}
              </ul>
            </Section>
          ))
        ) : (
          <Section>
            <Empty
              icon="search_off"
              title="Không có trận nào khớp"
              text="Thử gõ ngắn hơn hoặc bỏ bớt điều kiện lọc."
              action={
                <Button variant="outlined" color="inherit" onClick={clear}>
                  Xoá lọc
                </Button>
              }
            />
          </Section>
        )}
      </>
    );
  }

  return (
    <DashboardLayout>
      <DashboardNavbar />
      <PageTop
        title={tour?.name}
        desc="Các trận của giải, chia theo giai đoạn. Bấm một trận để xem nhanh điểm, trọng tài và sân."
        actions={
          <>
            <Button
              variant="outlined"
              color="inherit"
              startIcon={<Icon>smart_toy</Icon>}
              component={Link}
              to={`/admin/ai-registration-import?t=${encodeURIComponent(tournamentId)}`}
            >
              Nhập đăng ký bằng AI
            </Button>
            <Button
              variant="outlined"
              color="inherit"
              startIcon={<Icon>refresh</Icon>}
              onClick={reload}
              disabled={isFetching}
            >
              Tải lại
            </Button>
          </>
        }
      />
      <TournamentTabs id={tournamentId} active="matches" />
      <div className="kit-stack">{body}</div>
      <MatchDialog
        id={open?.id}
        code={open?.code}
        coder={coder}
        onClose={() => setOpen(null)}
      />
      <Footer />
    </DashboardLayout>
  );
}
