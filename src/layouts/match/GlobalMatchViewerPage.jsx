// src/layouts/match/GlobalMatchViewerPage.jsx
// Mở nhanh một trận: chọn giải, chọn trận, sang trang chi tiết.
// Đường dẫn nhận sẵn ?tid=<giải>, ?mid=<trận>, hoặc ?id=<trận> để nhảy thẳng.
import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import Icon from "@mui/material/Icon";

import { Alert, Autocomplete, Button, TextField } from "dreamspos/ui";
import {
  Fold,
  MATCH_STATUS,
  PageTop,
  Section,
  StatusTag,
  TOURNAMENT_STATUS,
  statusOf,
} from "dreamspos/kit";
import DashboardLayout from "examples/LayoutContainers/DashboardLayout";
import DashboardNavbar from "examples/Navbars/DashboardNavbar";
import Footer from "examples/Footer";
import {
  useGetAdminTournamentsQuery,
  useGetMatchesByTournamentQuery,
} from "../../slices/matchesApiSlice";
import { gamesOf, isSingles, sideOf, singleCoder } from "./matchText";
import "./match.css";

const listOf = (raw) => {
  if (Array.isArray(raw)) return raw;
  if (Array.isArray(raw?.list)) return raw.list;
  return Array.isArray(raw?.items) ? raw.items : [];
};
const errText = (e) => e?.data?.message || "";

// Các cách ghi trạng thái giải của dữ liệu cũ, đưa về ba trạng thái đang dùng
const TOUR_ALIAS = {
  planned: "upcoming",
  scheduled: "upcoming",
  pending: "upcoming",
  not_started: "upcoming",
  future: "upcoming",
  registration_open: "upcoming",
  live: "ongoing",
  in_progress: "ongoing",
  running: "ongoing",
  completed: "finished",
  done: "finished",
  closed: "finished",
  ended: "finished",
  canceled: "cancelled",
};
const TOUR_STATUS = {
  ...TOURNAMENT_STATUS,
  draft: { label: "Nháp" },
  paused: { label: "Tạm dừng", tone: "warn" },
  cancelled: { label: "Đã huỷ" },
};
const tourStatus = (raw) => {
  const s = String(raw || "").trim().toLowerCase();
  return TOUR_ALIAS[s] || s;
};

// Trận đang đấu lên đầu, trận đã xong xuống cuối
const ORDER = ["live", "assigned", "queued", "scheduled", "finished"];
const rank = (m) => {
  const i = ORDER.indexOf(m?.status);
  return i < 0 ? ORDER.length : i;
};
const namesOf = (m) => {
  const empty = isSingles(m) ? "Chưa có VĐV" : "Chưa có đội";
  return [
    sideOf(m, "A", { coder: singleCoder, empty }).text,
    sideOf(m, "B", { coder: singleCoder, empty }).text,
  ];
};
const matchLabel = (m) => (m ? `${singleCoder.codeOf(m)}: ${namesOf(m).join(" gặp ")}` : "");

export default function GlobalMatchViewerPage() {
  const [searchParams] = useSearchParams();
  const nav = useNavigate();
  const [tour, setTour] = useState(null);
  const [match, setMatch] = useState(null);

  const {
    data: tournamentsRaw,
    isFetching: loadingTours,
    error: toursError,
    refetch: refetchTours,
  } = useGetAdminTournamentsQuery();
  const tournaments = useMemo(() => listOf(tournamentsRaw), [tournamentsRaw]);

  const tourId = tour?._id || null;
  const {
    currentData: matchesRaw,
    isFetching: loadingMatches,
    error: matchesError,
    refetch: refetchMatches,
  } = useGetMatchesByTournamentQuery(tourId, { skip: !tourId });
  const matches = useMemo(
    () => [...listOf(matchesRaw)].sort(
        (a, b) =>
          rank(a) - rank(b) ||
          singleCoder.codeOf(a).localeCompare(singleCoder.codeOf(b), "vi", { numeric: true })
      ),
    [matchesRaw]
  );

  useEffect(() => {
    const tid = searchParams.get("tid");
    const found = tid && tournaments.find((t) => t._id === tid);
    if (found) setTour(found);
  }, [searchParams, tournaments]);

  useEffect(() => {
    const mid = searchParams.get("mid");
    const found = mid && matches.find((m) => m._id === mid);
    if (found) setMatch(found);
  }, [searchParams, matches]);

  useEffect(() => {
    const qid = searchParams.get("id");
    if (qid && /^[a-f\d]{24}$/i.test(qid)) nav(`/admin/matches/${qid}`, { replace: true });
  }, [searchParams, nav]);

  const error = toursError || matchesError;
  const reload = () => {
    refetchTours();
    if (tourId) refetchMatches();
  };

  return (
    <DashboardLayout>
      <DashboardNavbar />
      <PageTop
        desc="Chọn giải rồi chọn trận để sang trang chi tiết của trận đó."
        actions={
          <>
            <Button variant="outlined" color="inherit" component={Link} to="/admin/matches">
              Xem mọi trận
            </Button>
            <Button
              variant="outlined"
              color="inherit"
              startIcon={<Icon>refresh</Icon>}
              onClick={reload}
              disabled={loadingTours || loadingMatches}
            >
              Tải lại
            </Button>
          </>
        }
      />
      <Section>
        <form
          className="kit-stack md-pick"
          onSubmit={(e) => {
            e.preventDefault();
            if (match?._id) nav(`/admin/matches/${match._id}`);
          }}
        >
          {error ? (
            <Alert
              severity="error"
              action={
                <Button size="small" onClick={reload}>
                  Tải lại
                </Button>
              }
            >
              Chưa tải được {toursError ? "danh sách giải" : "danh sách trận"}. {errText(error)}
            </Alert>
          ) : null}
          <Autocomplete
            fullWidth
            options={tournaments}
            loading={loadingTours}
            loadingText="Đang tải giải"
            noOptionsText="Không có giải nào khớp"
            value={tour}
            onChange={(_, v) => {
              setTour(v);
              setMatch(null);
            }}
            getOptionLabel={(t) => t?.name || ""}
            isOptionEqualToValue={(o, v) => o?._id === v?._id}
            renderInput={(params) => <TextField {...params} label="Giải" placeholder="Gõ tên giải" />}
            renderOption={(props, t) => (
              <li {...props} key={t._id}>
                <span className="md-opt">
                  <span>{t.name}</span>
                  {t.status ? <StatusTag map={TOUR_STATUS} value={tourStatus(t.status)} /> : null}
                </span>
              </li>
            )}
          />
          <Autocomplete
            fullWidth
            options={matches}
            loading={loadingMatches && Boolean(tourId)}
            loadingText="Đang tải trận"
            noOptionsText={
              matches.length ? "Không có trận nào khớp" : "Giải này chưa có trận nào"
            }
            value={match}
            onChange={(_, v) => setMatch(v)}
            getOptionLabel={matchLabel}
            isOptionEqualToValue={(o, v) => o?._id === v?._id}
            groupBy={(m) => statusOf(MATCH_STATUS, m?.status).label}
            disabled={!tourId}
            renderInput={(params) => (
              <TextField
                {...params}
                label="Trận"
                placeholder={tourId ? "Gõ mã trận hoặc tên đội" : "Chọn giải trước"}
              />
            )}
            renderOption={(props, m) => (
              <li {...props} key={m._id}>
                <span className="md-opt">
                  <span>
                    <strong>{singleCoder.codeOf(m)}</strong> {namesOf(m).join(" gặp ")}
                    <span className="kit-sub" style={{ display: "block" }}>
                      {[
                        m.bracket?.name,
                        gamesOf(m)
                          .map((g) => `${g.a ?? "–"}-${g.b ?? "–"}`)
                          .join(", "),
                        (m.winner === "A" || m.winner === "B") &&
                          `${namesOf(m)[m.winner === "A" ? 0 : 1]} thắng`,
                      ]
                        .filter(Boolean)
                        .join(". ")}
                    </span>
                  </span>
                </span>
              </li>
            )}
          />
          <div>
            <Button type="submit" variant="contained" disabled={!match?._id}>
              Mở trận
            </Button>
          </div>
          <Fold title="Tạo đường dẫn mở sẵn">
            <p className="kit-sub">
              Thêm <code>?tid=</code> kèm mã giải để chọn sẵn giải, thêm tiếp <code>&amp;mid=</code>{" "}
              kèm mã trận để chọn sẵn trận. Dùng <code>?id=</code> kèm mã trận để vào thẳng trang chi
              tiết.
            </p>
          </Fold>
        </form>
      </Section>
      <Footer />
    </DashboardLayout>
  );
}
