/* eslint-disable react/prop-types */
// Phát trực tiếp theo sân của một giải: mỗi sân có tối đa một buổi phát, máy chủ lấy hình từ camera,
// chồng bảng điểm rồi đẩy lên Facebook, YouTube hoặc kênh RTMP.
import { useEffect, useMemo, useState } from "react";
import { useParams } from "react-router-dom";
import { toast } from "react-toastify";
import Icon from "@mui/material/Icon";

import { Alert, Button, Skeleton } from "dreamspos/ui";
import {
  Empty,
  Fold,
  PageTop,
  Section,
  Stats,
  StatusTag,
  Tag,
  confirmDialog,
  fmtDateTime,
  fmtDuration,
  fmtNumber,
  fmtRelative,
} from "dreamspos/kit";
import DashboardLayout from "examples/LayoutContainers/DashboardLayout";
import DashboardNavbar from "examples/Navbars/DashboardNavbar";
import Footer from "examples/Footer";
import {
  useGetAutoLiveStatsQuery,
  useListAutoLiveClipsQuery,
  useListAutoLiveSessionsQuery,
  useListTournamentCourtsForAutoLiveQuery,
  useSetOverlayDelayMutation,
  useStopAutoLiveMutation,
} from "slices/tournamentAutoLiveApiSlice";
import TournamentTabs from "./TournamentTabs";
import AutoLiveStartDialog, { DEST_LABEL } from "./AutoLiveStartDialog";
import { maskUrl } from "./liveParts";

const T = (label, tone = "default") => ({ label, tone });
const SESSION_STATUS = {
  live: T("Đang phát", "bad"),
  starting: T("Đang khởi động", "info"),
  reconnecting: T("Đang nối lại", "warn"),
  paused: T("Tạm dừng", "warn"),
  stopped: T("Đã dừng"),
  error: T("Lỗi", "bad"),
};
const CLIP_STATUS = {
  pending: T("Chờ đủ đoạn ghi", "warn"),
  cutting: T("Đang cắt", "info"),
  uploading: T("Đang tải lên Drive", "info"),
  done: T("Xong", "good"),
  failed: T("Lỗi", "bad"),
  skipped: T("Bỏ qua"),
};
const RUNNING = ["live", "starting", "reconnecting", "paused"];
const errorText = (e, fallback) => e?.data?.message || e?.error || fallback;

// Bảng điểm chậm lại bao nhiêu giây cho khớp độ trễ của camera. Trống là dùng mức chung.
function OverlayDelayField({ session }) {
  const [setOverlayDelay, { isLoading }] = useSetOverlayDelayMutation();
  const serverSec =
    session?.overlayDelayMs === null || session?.overlayDelayMs === undefined
      ? ""
      : String(Math.round(Number(session.overlayDelayMs) / 1000));
  const [val, setVal] = useState(serverSec);
  useEffect(() => {
    setVal(serverSec);
  }, [serverSec]);
  const apply = async () => {
    const s = String(val).trim();
    if (s === serverSec) return;
    const ms = s === "" ? null : Math.max(0, Math.min(60, Number(s) || 0)) * 1000;
    try {
      await setOverlayDelay({ id: session._id, ms }).unwrap();
      toast.success(
        ms === null ? "Bảng điểm dùng độ trễ chung" : `Bảng điểm chậm ${ms / 1000} giây`
      );
    } catch (e) {
      setVal(serverSec);
      toast.error(errorText(e, "Chưa đổi được độ trễ bảng điểm"));
    }
  };
  return (
    <label
      className="al-delay"
      title="Tăng số giây khi bảng điểm nhảy trước hình. Để trống thì dùng mức chung."
    >
      Bảng điểm chậm
      <input
        type="number"
        min={0}
        max={60}
        step={1}
        value={val}
        placeholder="chung"
        disabled={isLoading}
        onChange={(e) => setVal(e.target.value)}
        onBlur={apply}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            e.currentTarget.blur();
          }
        }}
      />
      giây
    </label>
  );
}

function CourtRow({ court, running, lastError, onStart, onStop }) {
  const name = court.label || court.name;
  return (
    <li className="kit-item al-court">
      <div>
        <span className="kit-item-name">{name}</span>
        <div className="kit-sub">{[court.clusterName, court.code].filter(Boolean).join(" · ")}</div>
      </div>
      <div>
        {running ? (
          <>
            <div className="kit-row">
              <StatusTag map={SESSION_STATUS} value={running.status} />
              <span>{running.currentMatchLabel || "Đang chờ trận"}</span>
            </div>
            <div className="al-dest">
              {(running.destinations || []).map((d, i) => {
                const text = `${DEST_LABEL[d.type] || d.type}${
                  d.pageName ? `: ${d.pageName}` : ""
                }`;
                return d.watchUrl ? (
                  // eslint-disable-next-line react/no-array-index-key
                  <a key={i} href={d.watchUrl} target="_blank" rel="noopener noreferrer">
                    {text}
                    <Icon fontSize="inherit">open_in_new</Icon>
                  </a>
                ) : (
                  // eslint-disable-next-line react/no-array-index-key
                  <span key={i}>{text}</span>
                );
              })}
            </div>
            <div className="kit-sub" style={{ marginTop: 6 }}>
              {[
                running.startedAt
                  ? `Đã phát ${fmtDuration(
                      Math.max(0, Math.floor((Date.now() - new Date(running.startedAt)) / 60000)) *
                        60
                    )}`
                  : "",
                `bộ xử lý ${running.cpuPct || 0}%`,
                `bộ nhớ ${fmtNumber(running.memMB)} MB`,
              ]
                .filter(Boolean)
                .join(" · ")}
            </div>
          </>
        ) : null}
        {!running && lastError ? (
          <>
            <div className="kit-row">
              <Tag tone="bad">Lần phát gần nhất bị lỗi</Tag>
              <span className="kit-sub">
                {fmtRelative(lastError.updatedAt || lastError.startedAt, "")}
              </span>
            </div>
            <div className="al-err">
              {maskUrl(lastError.lastError) || "Máy phát dừng đột ngột, không rõ lý do."}
            </div>
          </>
        ) : null}
        {!running && !lastError ? <Tag>Chưa phát</Tag> : null}
      </div>
      <div className="kit-row">
        {running ? (
          <>
            <OverlayDelayField session={running} />
            <Button
              size="small"
              variant="outlined"
              color="error"
              startIcon={<Icon>stop</Icon>}
              onClick={() => onStop(running, name)}
            >
              Dừng phát
            </Button>
          </>
        ) : (
          <Button
            size="small"
            variant="outlined"
            startIcon={<Icon>play_arrow</Icon>}
            onClick={() => onStart(court)}
          >
            Bắt đầu phát
          </Button>
        )}
      </div>
    </li>
  );
}

// Video từng trận được cắt từ bản ghi của buổi phát liên tục rồi tải lên Google Drive
function ClipsCard({ tournamentId }) {
  const {
    data: clips = [],
    refetch,
    isFetching,
  } = useListAutoLiveClipsQuery({ tournamentId }, { pollingInterval: 30000 });
  if (!clips.length) return null;
  return (
    <Section
      flush
      title="Video từng trận"
      desc="Máy chủ cắt bản ghi của buổi phát liên tục thành từng trận, tải lên Google Drive rồi gắn vào trận."
      actions={
        <Button variant="outlined" color="inherit" onClick={refetch} disabled={isFetching}>
          Tải lại
        </Button>
      }
    >
      <table className="kit-table">
        <thead>
          <tr>
            <th>Trận</th>
            <th>Trạng thái</th>
            <th>Độ dài</th>
            <th>Tạo lúc</th>
            <th aria-label="Mở video" />
          </tr>
        </thead>
        <tbody>
          {clips.map((c) => (
            <tr key={c._id}>
              <td style={{ minWidth: 200 }}>
                <strong>{c.matchCode || "Chưa rõ trận"}</strong>
                {c.title ? <div className="kit-sub">{c.title}</div> : null}
              </td>
              <td>
                <StatusTag map={CLIP_STATUS} value={c.status} />
                {c.status === "failed" && c.lastError ? (
                  <div className="al-err" style={{ minWidth: 200 }}>
                    {maskUrl(c.lastError)}
                  </div>
                ) : null}
              </td>
              <td>{fmtDuration(Math.max(0, c.clipDurationSec || 0))}</td>
              <td className="kit-num">{fmtDateTime(c.createdAt)}</td>
              <td className="kit-end">
                {c.driveUrl ? (
                  <Button
                    size="small"
                    variant="outlined"
                    color="inherit"
                    component="a"
                    href={c.driveUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Mở trên Drive
                  </Button>
                ) : null}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </Section>
  );
}

export default function AutoLivePage() {
  const { id: tournamentId } = useParams();
  const {
    data: sessions = [],
    refetch,
    isFetching,
    error: sessionsError,
  } = useListAutoLiveSessionsQuery({ tournamentId }, { pollingInterval: 10_000 });
  const {
    data: courtsRes,
    isLoading: courtsLoading,
    error: courtsError,
    refetch: refetchCourts,
  } = useListTournamentCourtsForAutoLiveQuery(tournamentId);
  const { data: stats } = useGetAutoLiveStatsQuery(undefined, { pollingInterval: 10_000 });
  const [startOpen, setStartOpen] = useState(null);
  const [stopAutoLive] = useStopAutoLiveMutation();

  const courts = courtsRes?.items || (Array.isArray(courtsRes) ? courtsRes : []);
  const { runningByCourt, errorByCourt } = useMemo(() => {
    const running = new Map();
    const errors = new Map();
    sessions.forEach((s) => {
      const cid = String(s.court?._id || s.court);
      if (RUNNING.includes(s.status)) running.set(cid, s);
      else if (s.status === "error" && !errors.has(cid)) errors.set(cid, s);
    });
    return { runningByCourt: running, errorByCourt: errors };
  }, [sessions]);

  const doStop = async (session, name) => {
    const ok = await confirmDialog({
      title: `Dừng phát ${name}?`,
      text: "Buổi phát kết thúc ngay trên mọi kênh, người đang xem sẽ mất hình. Muốn phát lại phải mở buổi mới.",
      confirm: "Dừng phát",
      danger: true,
    });
    if (!ok) return;
    try {
      await stopAutoLive(session._id).unwrap();
      toast.success(`Đã dừng phát ${name}`);
    } catch (e) {
      toast.error(errorText(e, "Chưa dừng được buổi phát"));
    }
    refetch();
  };

  const reload = () => {
    refetch();
    refetchCourts();
  };

  let body;
  if (courtsError || sessionsError) {
    body = (
      <div className="kit-card-body">
        <Alert
          severity="error"
          action={
            <Button size="small" onClick={reload}>
              Tải lại
            </Button>
          }
        >
          {courtsError ? "Chưa tải được danh sách sân." : "Chưa tải được tình trạng các buổi phát."}{" "}
          {errorText(courtsError || sessionsError, "")}
        </Alert>
      </div>
    );
  } else if (courtsLoading) {
    body = (
      <div className="kit-card-body" aria-busy="true">
        <Skeleton height={56} />
        <Skeleton height={56} />
      </div>
    );
  } else if (!courts.length) {
    body = (
      <Empty
        icon="live_tv"
        title="Giải chưa có sân"
        text="Mở phần Thông tin của giải và chọn cụm sân, sau đó quay lại đây để phát."
      />
    );
  } else {
    body = (
      <ul className="kit-list">
        {courts.map((c) => (
          <CourtRow
            key={c._id}
            court={c}
            running={runningByCourt.get(String(c._id))}
            lastError={errorByCourt.get(String(c._id))}
            onStart={setStartOpen}
            onStop={doStop}
          />
        ))}
      </ul>
    );
  }

  const gb = (mb) => Math.round(mb / 1024);
  return (
    <DashboardLayout>
      <DashboardNavbar />
      <PageTop
        desc="Máy chủ lấy hình từ camera của sân, chồng bảng điểm rồi phát lên Facebook, YouTube. Sân đổi trận thì bảng điểm tự đổi theo."
        actions={
          <Button
            variant="outlined"
            color="inherit"
            startIcon={<Icon>refresh</Icon>}
            onClick={reload}
            disabled={isFetching}
          >
            Tải lại
          </Button>
        }
      />
      <TournamentTabs id={tournamentId} active="auto-live" />
      <div className="kit-stack">
        {stats ? (
          <Stats
            items={[
              { label: "Đang phát", value: `${fmtNumber(stats.liveCount)} sân` },
              {
                label: "Máy chủ chịu được",
                value: `khoảng ${fmtNumber(stats.maxConcurrent)} sân`,
                note: `Giới hạn do ${stats.limitedBy === "cpu" ? "bộ xử lý" : "bộ nhớ"}`,
                tone:
                  stats.maxConcurrent && stats.liveCount >= stats.maxConcurrent ? "bad" : undefined,
              },
              {
                label: "Bộ xử lý",
                value: `${fmtNumber(stats.cores)} lõi`,
                note: `Mức tải ${stats.load1}, mỗi sân cần khoảng ${
                  stats.avgCorePerStream || "?"
                } lõi`,
              },
              {
                label: "Bộ nhớ đang dùng",
                value: `${gb(stats.totalMemMB - stats.freeMemMB)}/${gb(stats.totalMemMB)} GB`,
                note: `Mỗi sân cần khoảng ${stats.avgMemPerStreamMB || "?"} MB`,
              },
            ]}
          />
        ) : null}
        <Section title="Các sân của giải" flush>
          {body}
        </Section>
        <ClipsCard tournamentId={tournamentId} />
        <Section title="Hình bị giật hoặc chậm">
          <p style={{ margin: "0 0 8px" }}>
            Hình mượt hay không phụ thuộc vào nguồn. Thử lần lượt các cách sau:
          </p>
          <ol className="al-tips">
            <li>Dùng đường dẫn RTSP của camera cùng mạng với máy chủ. Cách này mượt nhất.</li>
            <li>Với camera Imou: chọn hình nhẹ, tắt tiếng từ camera và bật tự bắt kịp hình mới.</li>
            <li>Chạy phần mềm phát trực tiếp trên máy tính có card đồ hoạ đặt tại sân.</li>
          </ol>
          <Fold title="Vì sao camera Imou hay chậm">
            <p className="kit-sub">
              Hình đi vòng qua máy chủ của Imou, nơi giới hạn tốc độ ở khoảng 0,85 lần thời gian
              thực, nên phát càng lâu càng trễ.
            </p>
          </Fold>
        </Section>
      </div>
      <Footer />
      {startOpen ? (
        <AutoLiveStartDialog
          tournamentId={tournamentId}
          court={startOpen}
          onClose={() => {
            setStartOpen(null);
            refetch();
          }}
        />
      ) : null}
    </DashboardLayout>
  );
}
