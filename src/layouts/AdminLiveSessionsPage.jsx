/* eslint-disable react/prop-types */
// Trận đang phát trực tiếp: trận nào, của giải nào, đang phát lên kênh nào, ai phát.
import { useEffect, useState } from "react";
import Icon from "@mui/material/Icon";
import { toast } from "react-toastify";

import { Alert, Button, Pagination, Skeleton } from "dreamspos/ui";
import {
  BRACKET_TYPE,
  Empty,
  FilterBar,
  MATCH_STATUS,
  PageTop,
  Pick,
  SearchBox,
  Section,
  StatusTag,
  fmtDateTime,
  fmtDuration,
  fmtNumber,
  statusOf,
} from "dreamspos/kit";
import DashboardLayout from "examples/LayoutContainers/DashboardLayout";
import DashboardNavbar from "examples/Navbars/DashboardNavbar";
import Footer from "examples/Footer";
import { useAdminListLiveSessionsQuery } from "slices/liveApiSlice";
import { errorText } from "./tournament/liveParts";

const PAGE_SIZE = 20;
const PLATFORM = {
  facebook: "Facebook",
  youtube: "YouTube",
  tiktok: "TikTok",
  rtmp: "Máy chủ RTMP",
  other: "Kênh khác",
};
const platformOf = (value) => {
  const s = String(value || "other").toLowerCase();
  return ["facebook", "youtube", "tiktok", "rtmp"].find((k) => s.includes(k.slice(0, 4))) || s;
};
const platformName = (key) => PLATFORM[key] || key;

const playerName = (p) => p?.user?.nickname || p?.user?.name || p?.nickName || p?.fullName;
const pairName = (pair) =>
  [playerName(pair?.player1), playerName(pair?.player2)].filter(Boolean).join(" và ") ||
  "Chưa xác định đội";

const codeOf = (m) =>
  m?.displayCode ||
  m?.codeResolved ||
  m?.globalCode ||
  m?.code ||
  m?.shortCode ||
  (m?._id ? String(m._id).slice(-6) : "Chưa có mã");

const stageText = (b) => {
  if (!b) return "";
  const name = b.name || (b.type ? statusOf(BRACKET_TYPE, b.type).label : "");
  return [name, b.stage ? `giai đoạn ${b.stage}` : "", b.round ? `vòng ${b.round}` : ""]
    .filter(Boolean)
    .join(", ");
};

const runningFor = (startedAt) => {
  const seconds = (Date.now() - new Date(startedAt).getTime()) / 1000;
  // Bỏ số giây khi đã qua một phút, danh sách chỉ cập nhật mỗi 10 giây
  return seconds >= 60 ? fmtDuration(Math.floor(seconds / 60) * 60) : "dưới 1 phút";
};

async function copy(url) {
  try {
    await navigator.clipboard.writeText(url);
    toast.success("Đã chép đường dẫn");
  } catch {
    toast.error("Trình duyệt không cho chép");
  }
}

function Output({ output }) {
  const target =
    output.targetName ||
    output.pageName ||
    output.channelName ||
    output.account ||
    output.pageId ||
    "";
  const url = output.publicUrl || output.viewUrl || output.url || "";
  const name = platformName(platformOf(output.platform || output.provider));
  return (
    <li>
      <span>
        <strong>{name}</strong>
        {target && target !== name ? <span className="kit-sub"> {target}</span> : null}
      </span>
      {url ? (
        <span className="kit-row">
          {/^https?:/i.test(url) ? (
            <Button
              size="small"
              variant="outlined"
              color="inherit"
              component="a"
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`Mở ${name}`}
            >
              Mở
            </Button>
          ) : null}
          <Button
            size="small"
            variant="outlined"
            color="inherit"
            aria-label={`Chép đường dẫn ${name}`}
            onClick={() => copy(url)}
          >
            Chép
          </Button>
        </span>
      ) : (
        <span className="kit-sub">Chưa có đường dẫn xem</span>
      )}
    </li>
  );
}

function SessionRow({ session }) {
  const match = session?.match || {};
  const stage = stageText(match.bracket || session?.bracket);
  const tournament = match.tournament || session?.tournament;
  const by = session?.startedBy?.name || session?.user?.name || session?.owner?.name;
  const startedAt = session?.startedAt || session?.createdAt;
  const outputs = session?.outputs || [];
  return (
    <li className="kit-item al-live">
      <div>
        <div className="kit-row">
          <strong>{codeOf(match)}</strong>
          <StatusTag map={MATCH_STATUS} value={String(session?.status || "live").toLowerCase()} />
          {startedAt ? (
            <span className="kit-sub" title={`Bắt đầu ${fmtDateTime(startedAt)}`}>
              {runningFor(startedAt)}
            </span>
          ) : null}
        </div>
        <div className="al-live-teams">
          {pairName(match.pairA)} <span className="kit-sub">gặp</span> {pairName(match.pairB)}
        </div>
        <div className="kit-sub">
          {[tournament?.name || "Chưa rõ giải", stage].filter(Boolean).join(" · ")}
        </div>
        <div className="kit-sub">{by ? `Người phát: ${by}` : "Chưa rõ người phát"}</div>
      </div>
      {outputs.length ? (
        <ul className="al-outputs">
          {outputs.map((o, i) => (
            <Output key={`${o.platform}-${o.url || i}`} output={o} />
          ))}
        </ul>
      ) : (
        <span className="kit-sub">Chưa có kênh phát</span>
      )}
    </li>
  );
}

export default function AdminLiveSessionsPage() {
  const [text, setText] = useState("");
  const [q, setQ] = useState("");
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [platforms, setPlatforms] = useState([]);
  const [tournament, setTournament] = useState(null); // { _id, name }
  const [page, setPage] = useState(1);

  useEffect(() => {
    const t = setTimeout(() => {
      setQ(text.trim());
      setPage(1);
    }, 350);
    return () => clearTimeout(t);
  }, [text]);

  const { data, isLoading, isFetching, error, refetch } = useAdminListLiveSessionsQuery(
    {
      status: "live",
      q,
      platform: platforms.join(","),
      tournamentId: tournament?._id || "",
      page,
      limit: PAGE_SIZE,
    },
    { pollingInterval: autoRefresh ? 10000 : 0, refetchOnMountOrArgChange: true }
  );

  const sessions = data?.items || [];
  const total = Number(data?.count || 0);
  const pages = Math.max(1, Number(data?.pages || 1));
  const filtering = Boolean(q || platforms.length || tournament);

  // Giải và kênh đang chọn luôn còn trong danh sách, kể cả khi không còn trận nào đang phát
  const tournaments = [...(data?.tournaments || [])];
  if (tournament && !tournaments.some((t) => t._id === tournament._id))
    tournaments.push(tournament);
  const platformKeys = [
    ...new Set([...(data?.platforms || []).map((p) => platformOf(p?.key)), ...platforms]),
  ];

  const togglePlatform = (key) => {
    setPlatforms((list) => (list.includes(key) ? list.filter((k) => k !== key) : [...list, key]));
    setPage(1);
  };
  const clear = () => {
    setText("");
    setQ("");
    setPlatforms([]);
    setTournament(null);
    setPage(1);
  };

  let body = null;
  if (isLoading) {
    body = (
      <div className="kit-card-body" aria-busy="true">
        <Skeleton height={72} />
        <Skeleton height={72} />
      </div>
    );
  } else if (sessions.length) {
    body = (
      <ul className="kit-list">
        {sessions.map((s) => (
          <SessionRow key={s.id || s._id} session={s} />
        ))}
      </ul>
    );
  } else if (!error) {
    body = filtering ? (
      <Empty icon="search_off" title="Không có trận phù hợp" text="Thử từ khoá hoặc bộ lọc khác." />
    ) : (
      <Empty
        icon="live_tv"
        title="Chưa có trận nào đang phát"
        text="Trận đang thi đấu và có đường dẫn phát trực tiếp sẽ tự hiện ở đây."
      />
    );
  }

  return (
    <DashboardLayout>
      <DashboardNavbar />
      <PageTop
        desc={
          autoRefresh
            ? "Danh sách tự cập nhật mỗi 10 giây."
            : "Đang tạm dừng tự cập nhật danh sách."
        }
        actions={
          <>
            <Button
              variant="outlined"
              color="inherit"
              startIcon={<Icon>{autoRefresh ? "pause" : "play_arrow"}</Icon>}
              onClick={() => setAutoRefresh((v) => !v)}
            >
              {autoRefresh ? "Tạm dừng cập nhật" : "Bật tự cập nhật"}
            </Button>
            <Button
              variant="outlined"
              color="inherit"
              startIcon={<Icon>refresh</Icon>}
              onClick={() => refetch()}
              disabled={isFetching}
            >
              Tải lại
            </Button>
          </>
        }
      />
      <div className="kit-stack">
        <FilterBar onClear={text || filtering ? clear : undefined}>
          <SearchBox
            value={text}
            onChange={setText}
            placeholder="Tìm mã trận, vận động viên, giải, kênh"
          />
          <Pick
            label="Giải"
            value={tournament?._id || ""}
            onChange={(id) => {
              setTournament(tournaments.find((t) => t._id === id) || null);
              setPage(1);
            }}
            options={[
              { value: "", label: "Tất cả" },
              ...tournaments.map((t) => ({ value: t._id, label: t.name })),
            ]}
          />
          {platformKeys.length ? (
            <div className="al-chips" role="group" aria-label="Lọc theo kênh phát">
              {platformKeys.map((key) => (
                <button
                  type="button"
                  key={key}
                  aria-pressed={platforms.includes(key)}
                  onClick={() => togglePlatform(key)}
                >
                  {platformName(key)}
                </button>
              ))}
            </div>
          ) : null}
        </FilterBar>
        {error ? (
          <Alert
            severity="error"
            action={
              <Button size="small" onClick={() => refetch()}>
                Tải lại
              </Button>
            }
          >
            Chưa tải được danh sách trận đang phát. {errorText(error, "")}
          </Alert>
        ) : null}
        {body ? (
          <Section flush title={total ? `${fmtNumber(total)} trận đang phát` : "Trận đang phát"}>
            {body}
            {pages > 1 ? (
              <div className="kit-pager">
                <span>
                  Trang {page} trên {pages}
                </span>
                <Pagination page={page} count={pages} onChange={(_e, v) => setPage(v)} />
              </div>
            ) : null}
          </Section>
        ) : null}
      </div>
      <Footer />
    </DashboardLayout>
  );
}
