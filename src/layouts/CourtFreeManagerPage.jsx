/* eslint-disable react/prop-types */
// src/layouts/CourtFreeManagerPage.jsx — Gỡ trận hoặc gỡ điện thoại đang giữ sân, theo từng giải
import { useDeferredValue, useMemo, useState } from "react";
import { toast } from "react-toastify";
import Icon from "@mui/material/Icon";
import { Button } from "dreamspos/ui";
import {
  Empty,
  FilterBar,
  PageTop,
  SearchBox,
  Section,
  Segments,
  Stats,
  StatusTag,
  Tag,
  confirmDialog,
  fmtDateTime,
  fmtNumber,
  fmtRelative,
} from "dreamspos/kit";
import DashboardLayout from "examples/LayoutContainers/DashboardLayout";
import DashboardNavbar from "examples/Navbars/DashboardNavbar";
import Footer from "examples/Footer";
import {
  useForceFreeCourtStationMutation,
  useForceReleaseCourtStationPresenceMutation,
  useGetCourtFreeManagerQuery,
} from "slices/courtFreeManagerApiSlice";
import { LoadError, LoadRows, errorText } from "./noidung/parts";

const TOURNAMENT_STATUS = {
  ongoing: { label: "Đang diễn ra", tone: "good" },
  finished: { label: "Đã kết thúc", tone: "default" },
  upcoming: { label: "Sắp diễn ra", tone: "info" },
};
const STATION_STATUS = {
  live: { label: "Đang đấu", tone: "bad" },
  assigned: { label: "Đã xếp trận", tone: "info" },
  maintenance: { label: "Bảo trì", tone: "warn" },
  idle: { label: "Rảnh", tone: "good" },
};
// Trạng thái màn hình app phát trực tiếp gửi lên
const SCREEN = {
  live: "đang phát trực tiếp",
  connecting: "đang kết nối",
  reconnecting: "đang kết nối lại",
  starting_countdown: "sắp phát",
  armed_waiting_for_court: "đang chờ sân",
  armed_waiting_for_next_match: "đang chờ trận kế",
  ending_live: "đang dừng phát",
  ending_countdown: "sắp dừng phát",
  preview: "đang xem trước hình",
  waiting_for_court: "đang chờ sân",
  waiting_for_next_match: "đang chờ trận kế",
  idle: "đang để không",
};
const COLUMNS = "minmax(0, 0.9fr) minmax(0, 1.5fr) minmax(0, 1.2fr) minmax(0, 1.2fr) 176px";

const lower = (v) => String(v || "").trim().toLowerCase();
const known = (map, v, fallback) => (map[lower(v)] ? lower(v) : fallback);
const listOf = (v) => (Array.isArray(v) ? v : []);
const isBusy = (s) => Boolean(s?.management?.canForceFree);
const isHeld = (s) => Boolean(s?.management?.hasPresenceLock);

function sid(value) {
  if (!value) return "";
  if (typeof value === "object" && value._id) return String(value._id);
  return String(value);
}

function normalizeText(value) {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .trim();
}

function teamName(match, side) {
  return (
    match?.[`team${side}Name`] ||
    match?.teams?.[side]?.name ||
    match?.[`pair${side}`]?.displayName ||
    match?.[`pair${side}`]?.name ||
    `Đội ${side}`
  );
}
const teamLine = (match) => `${teamName(match, "A")} gặp ${teamName(match, "B")}`;
const matchCode = (match) => match?.displayCode || match?.code || "";

const stationText = (tournament, cluster, station) =>
  normalizeText(
    [
      tournament?.name,
      tournament?.code,
      cluster?.name,
      cluster?.venueName,
      station?.name,
      station?.code,
      station?.currentMatch?.displayCode,
      station?.currentMatch?.code,
      teamName(station?.currentMatch, "A"),
      teamName(station?.currentMatch, "B"),
      station?.currentTournament?.name,
      station?.presence?.screenState,
    ].join(" ")
  );

function filterTournaments(items, term, show) {
  return items
    .map((tournament) => {
      const tournamentHit = term
        ? normalizeText(
            `${tournament?.name} ${tournament?.code} ${tournament?.location}`
          ).includes(term)
        : false;
      const clusters = listOf(tournament?.clusters)
        .map((cluster) => {
          const clusterHit = term
            ? normalizeText(`${cluster?.name} ${cluster?.venueName}`).includes(term)
            : false;
          const stations = listOf(cluster?.stations).filter((station) => {
            if (show === "busy" && !isBusy(station)) return false;
            if (show === "held" && !isHeld(station)) return false;
            if (!term || tournamentHit || clusterHit) return true;
            return stationText(tournament, cluster, station).includes(term);
          });
          if (!stations.length && (show || (!clusterHit && !tournamentHit))) return null;
          return { ...cluster, stations };
        })
        .filter(Boolean);
      if (!clusters.length && (show || !tournamentHit)) return null;
      return { ...tournament, clusters };
    })
    .filter(Boolean);
}

function counts(stations) {
  const busy = stations.filter(isBusy).length;
  const held = stations.filter(isHeld).length;
  return [
    `${fmtNumber(stations.length)} sân`,
    busy ? `${fmtNumber(busy)} đang bận` : "",
    held ? `${fmtNumber(held)} có điện thoại giữ` : "",
  ]
    .filter(Boolean)
    .join(", ");
}

function MatchLine({ match, empty }) {
  if (!match) return <div className="kit-sub">{empty}</div>;
  return (
    <>
      <div className="ct-strong">{matchCode(match) || "Trận chưa có mã"}</div>
      <div className="kit-sub">{teamLine(match)}</div>
    </>
  );
}

function Station({ station, onFree, onRelease, saving }) {
  const { currentMatch, nextQueuedMatch, presence } = station;
  const screen = SCREEN[lower(presence?.screenState)] || "đang mở app";
  const waiting = Number(station.queueCount || 0);
  return (
    <li className="kit-item ct-row" style={{ "--ct": COLUMNS }}>
      <div>
        <div className="kit-item-name">{station.name || station.code || "Sân chưa đặt tên"}</div>
        {station.code && station.name ? <div className="kit-sub">{station.code}</div> : null}
        <div className="ct-tags">
          <StatusTag map={STATION_STATUS} value={known(STATION_STATUS, station.status, "idle")} />
        </div>
      </div>
      <div>
        <div className="cf-label">Trận hiện tại</div>
        <MatchLine match={currentMatch} empty="Chưa xếp trận" />
        {station.currentTournament?.name ? (
          <div className="kit-sub">{station.currentTournament.name}</div>
        ) : null}
      </div>
      <div>
        <div className="cf-label">Trận kế</div>
        <MatchLine match={nextQueuedMatch} empty="Không có trận chờ" />
        {waiting > 1 ? <div className="kit-sub">{fmtNumber(waiting)} trận đang chờ</div> : null}
      </div>
      <div>
        <div className="cf-label">Điện thoại phát trực tiếp</div>
        {presence ? (
          <>
            <div>{isHeld(station) ? `Giữ sân, ${screen}` : `Có máy, ${screen}`}</div>
            {presence.lastHeartbeatAt ? (
              <div className="kit-sub" title={fmtDateTime(presence.lastHeartbeatAt)}>
                Tín hiệu {fmtRelative(presence.lastHeartbeatAt)}
              </div>
            ) : null}
            {presence.previewReleaseAt ? (
              <div className="kit-sub">
                Tự nhả sân lúc {fmtDateTime(presence.previewReleaseAt)}
              </div>
            ) : null}
          </>
        ) : (
          <div className="kit-sub">Không có máy nào giữ sân</div>
        )}
      </div>
      <div className="cf-do">
        {isBusy(station) ? (
          <Button
            size="small"
            variant="outlined"
            color="error"
            disabled={saving}
            onClick={() => onFree(station)}
          >
            Giải phóng sân
          </Button>
        ) : null}
        {station.management?.canReleasePresence ? (
          <Button
            size="small"
            variant="outlined"
            color="inherit"
            disabled={saving}
            onClick={() => onRelease(station)}
          >
            Gỡ điện thoại
          </Button>
        ) : null}
      </div>
    </li>
  );
}

function Tournament({ tournament, filtering, ...rest }) {
  const status = known(TOURNAMENT_STATUS, tournament.status, "upcoming");
  const [open, setOpen] = useState(filtering || status === "ongoing");
  const stations = tournament.clusters.flatMap((c) => c.stations);
  return (
    <details className="cf-tour" open={open} onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>
        <Icon>expand_more</Icon>
        <span>
          <strong>{tournament.name}</strong>
          <small>
            {[tournament.code, tournament.location].filter(Boolean).join(", ") ||
              "Chưa có địa điểm"}
          </small>
        </span>
        <span className="cf-side">
          <small>{counts(stations)}</small>
          <StatusTag map={TOURNAMENT_STATUS} value={status} />
        </span>
      </summary>
      {open ? (
        <>
          {tournament.clusters.map((cluster) => (
            <div key={sid(cluster._id)}>
              <div className="cf-cluster">
                <Icon>place</Icon>
                <div>
                  <strong>{cluster.name}</strong>
                  <span className="kit-sub">
                    {[cluster.venueName, counts(cluster.stations)].filter(Boolean).join(", ")}
                  </span>
                </div>
                {Number(cluster.sharedTournamentCount || 1) > 1 ? (
                  <Tag tone="info">{cluster.sharedTournamentCount} giải dùng chung</Tag>
                ) : null}
              </div>
              {cluster.stations.length ? (
                <ul className="kit-list">
                  {cluster.stations.map((station) => (
                    <Station key={sid(station._id)} station={station} {...rest} />
                  ))}
                </ul>
              ) : (
                <div className="ct-pad kit-sub">Cụm này chưa có sân nào.</div>
              )}
            </div>
          ))}
          {tournament.clusters.length ? null : (
            <div className="ct-pad kit-sub">Giải này chưa được gán cụm sân nào.</div>
          )}
        </>
      ) : null}
    </details>
  );
}

export default function CourtFreeManagerPage() {
  const [includeInactive, setIncludeInactive] = useState(false);
  const [show, setShow] = useState(""); // "", busy, held
  const [search, setSearch] = useState("");
  const term = normalizeText(useDeferredValue(search));

  const { data, error, isFetching, refetch } = useGetCourtFreeManagerQuery(
    { includeInactive },
    { pollingInterval: 15000, refetchOnFocus: true, refetchOnReconnect: true }
  );
  const [forceFree, { isLoading: freeing }] = useForceFreeCourtStationMutation();
  const [releasePresence, { isLoading: releasing }] =
    useForceReleaseCourtStationPresenceMutation();

  const totals = data?.totals || {};
  const list = useMemo(
    () => filterTournaments(listOf(data?.items), term, show),
    [data, term, show]
  );
  const filtering = Boolean(term || show);
  const clear = () => {
    setSearch("");
    setShow("");
  };

  const run = async (station, call, dialog, done) => {
    const match = station.currentMatch;
    const ok = await confirmDialog({
      ...dialog,
      items: match
        ? [`Trận hiện tại: ${[matchCode(match), teamLine(match)].filter(Boolean).join(", ")}`]
        : undefined,
      danger: true,
    });
    if (!ok) return;
    try {
      await call(sid(station._id)).unwrap();
      toast.success(done);
    } catch (e) {
      toast.error(errorText(e, "Chưa thực hiện được"));
    }
  };
  const onFree = (station) =>
    run(
      station,
      forceFree,
      {
        title: `Giải phóng ${station.name || "sân này"}?`,
        text: "Trận hiện tại bị gỡ khỏi sân và điện thoại đang giữ sân (nếu có) bị ngắt. Các trận đang chờ vẫn giữ nguyên.",
        confirm: "Giải phóng sân",
      },
      `Đã giải phóng ${station.name || "sân"}`
    );
  const onRelease = (station) =>
    run(
      station,
      releasePresence,
      {
        title: `Gỡ điện thoại khỏi ${station.name || "sân này"}?`,
        text: "Chỉ bỏ quyền giữ sân của điện thoại đang phát trực tiếp. Trận đang xếp ở sân không đổi.",
        confirm: "Gỡ điện thoại",
      },
      `Đã gỡ điện thoại khỏi ${station.name || "sân"}`
    );

  let body;
  if (error && !data) {
    body = (
      <Section flush className="ct-flat">
        <LoadError what="danh sách sân" error={error} onRetry={refetch} />
      </Section>
    );
  } else if (!data) {
    body = (
      <Section flush className="ct-flat">
        <LoadRows />
      </Section>
    );
  } else if (!list.length) {
    body = (
      <Section flush className="ct-flat">
        <Empty
          icon="sports_tennis"
          title={filtering ? "Không có sân nào khớp" : "Chưa có giải nào được gán cụm sân"}
          text={
            filtering
              ? undefined
              : "Gán cụm sân trong trang sửa giải, hoặc bật hiện cả giải đã kết thúc."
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
    body = list.map((tournament) => (
      <Tournament
        key={`${sid(tournament._id)}-${filtering}`}
        tournament={tournament}
        filtering={filtering}
        saving={freeing || releasing}
        onFree={onFree}
        onRelease={onRelease}
      />
    ));
  }

  const total = (v) => (data ? fmtNumber(v || 0) : undefined);
  return (
    <DashboardLayout>
      <DashboardNavbar />
      <PageTop
        desc="Gỡ trận kẹt trên sân hoặc điện thoại phát trực tiếp đang giữ sân. Tự cập nhật mỗi 15 giây."
        actions={
          <Button
            variant="outlined"
            color="inherit"
            startIcon={<Icon>refresh</Icon>}
            onClick={refetch}
            disabled={isFetching}
          >
            Tải lại
          </Button>
        }
      />
      <div className="kit-stack">
        <Stats
          items={[
            { label: "Giải đã gán cụm sân", value: total(totals.tournaments) },
            { label: "Tổng số sân", value: total(totals.stations) },
            { label: "Sân đang có trận", value: total(totals.busy) },
            { label: "Sân có điện thoại giữ", value: total(totals.locked) },
          ]}
        />
        <FilterBar
          onClear={filtering ? clear : undefined}
          end={
            <label className="cf-check">
              <input
                type="checkbox"
                checked={includeInactive}
                onChange={(e) => setIncludeInactive(e.target.checked)}
              />
              Hiện cả giải đã kết thúc
            </label>
          }
        >
          <SearchBox
            label="Tìm sân"
            placeholder="Tìm giải, cụm sân, sân, mã trận, đội"
            value={search}
            onChange={setSearch}
          />
          <Segments
            label="Lọc sân"
            value={show}
            onChange={setShow}
            options={[
              { value: "", label: "Tất cả" },
              { value: "busy", label: "Đang bận" },
              { value: "held", label: "Có điện thoại giữ" },
            ]}
          />
        </FilterBar>
        {body}
      </div>
      <Footer />
    </DashboardLayout>
  );
}
