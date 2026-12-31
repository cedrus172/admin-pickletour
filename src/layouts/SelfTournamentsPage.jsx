// Giải tự tạo: duyệt giải người dùng tự lập lên danh sách công khai, bật tính điểm trình, chỉnh lượt AI.
/* eslint-disable react/prop-types */
import { useEffect, useState } from "react";
import { toast } from "react-toastify";

import { Alert, Button, LinearProgress } from "dreamspos/ui";
import {
  confirmDialog,
  Empty,
  FilterBar,
  fmtMoney,
  fmtNumber,
  MoreMenu,
  PageTop,
  promptDialog,
  SearchBox,
  Section,
  Segments,
  StatusTag,
  Tag,
} from "dreamspos/kit";
import DashboardLayout from "examples/LayoutContainers/DashboardLayout";
import DashboardNavbar from "examples/Navbars/DashboardNavbar";
import Footer from "examples/Footer";
import {
  useActSelfTournamentMutation,
  useGetSelfTournamentsQuery,
} from "slices/selfTournamentAdminApiSlice";
import "./SelfTournaments.css";

const WEB = "https://pickletour.vn";
const STEP = {
  draft: { label: "Bản nháp", tone: "default" },
  created: { label: "Đang nhận đăng ký", tone: "info" },
  drawing: { label: "Đang bốc thăm", tone: "warn" },
  published: { label: "Đã công bố bảng", tone: "good" },
};
const PUBLIC = {
  none: { label: "Chỉ người có đường dẫn", tone: "default" },
  pending: { label: "Xin đăng công khai", tone: "warn" },
  approved: { label: "Đang công khai", tone: "good" },
  rejected: { label: "Không được duyệt", tone: "bad" },
};
const day = (s) => (s ? s.split("-").reverse().join("/") : "chưa có ngày");
const errMsg = (e) => e?.data?.message || e?.error || "Có lỗi xảy ra. Thử lại sau ít phút.";

function Face({ src, name }) {
  const [bad, setBad] = useState("");
  return src && bad !== src ? (
    <img className="st-face" src={src} alt="" onError={() => setBad(src)} />
  ) : (
    <i className="st-face">{(name || "?").slice(0, 1).toUpperCase()}</i>
  );
}

function Item({ x, busy, onAct }) {
  const t = x.tournament;
  const name = x.name || "Giải chưa đặt tên";
  const owner = x.user?.nickname || x.user?.name || "Tài khoản đã xoá";

  const askReason = async (action, options, ok) => {
    const note = await promptDialog({
      label: "Lý do gửi cho chủ giải",
      placeholder: "Ví dụ: Tên giải chưa rõ, vui lòng ghi thêm tên CLB tổ chức",
      multiline: true,
      required: true,
      danger: true,
      ...options,
    });
    if (note !== null) onAct(x, { action, note: note.trim() }, ok);
  };
  const changeLimit = async () => {
    const v = await promptDialog({
      title: "Đổi số lượt AI",
      text: `Tổng số lượt AI giải “${name}” được dùng. Đã dùng ${fmtNumber(x.aiUsed)} lượt.`,
      label: "Tổng số lượt",
      type: "number",
      value: x.aiLimit,
      required: true,
      validate: (s) => (Number(s) >= 1 && Number(s) <= 500 ? "" : "Nhập số từ 1 đến 500."),
    });
    if (v !== null) onAct(x, { action: "aiLimit", aiLimit: Number(v) }, "Đã đổi số lượt AI");
  };
  const toggleRated = async () => {
    if (t.rated) {
      onAct(x, { action: "unrate" }, "Đã tắt tính điểm trình");
      return;
    }
    const ok = await confirmDialog({
      title: "Bật tính điểm trình?",
      text: `Các trận của “${name}” kết thúc từ lúc này sẽ cộng, trừ điểm trình của vận động viên. Trận đã xong không được tính lại. Chỉ bật cho ban tổ chức bạn tin tưởng.`,
      confirm: "Bật tính điểm",
    });
    if (ok) onAct(x, { action: "rate", note: "" }, "Đã bật tính điểm trình");
  };

  return (
    <li className="kit-item st-item">
      <Face src={t?.image} name={x.name} />
      <div className="st-body">
        <div className="st-line">
          {t ? (
            <a
              className="kit-item-name"
              href={`${WEB}/tournament/${t._id}`}
              target="_blank"
              rel="noopener noreferrer"
            >
              {name}
            </a>
          ) : (
            <span className="kit-item-name">{name}</span>
          )}
          <StatusTag map={PUBLIC} value={x.publicStatus || "none"} />
          <StatusTag map={STEP} value={x.status || "draft"} />
          {t?.rated ? <Tag tone="purple">Tính điểm trình</Tag> : null}
        </div>
        <span>
          {[x.event, `${x.startTime || ""} ${day(x.date)}`.trim(), x.location]
            .filter(Boolean)
            .join(" · ")}
        </span>
        <span className="kit-sub">
          {[
            t
              ? `${fmtNumber(t.registered)}/${fmtNumber(x.pairs)} đăng ký`
              : `Dự kiến ${x.pairs ? fmtNumber(x.pairs) : "chưa rõ số"} đăng ký`,
            x.fee ? `Lệ phí ${fmtMoney(x.fee)}` : "Miễn phí",
            `Đã dùng ${fmtNumber(x.aiUsed)}/${fmtNumber(x.aiLimit)} lượt AI`,
          ].join(" · ")}
        </span>
        {x.description ? <p className="st-desc">{x.description}</p> : null}
        <div className="st-line">
          <span>
            Chủ giải: <strong>{owner}</strong>
            {x.user?.name && x.user?.nickname ? ` (${x.user.name})` : ""}
          </span>
          {x.user?.phone ? <a href={`tel:${x.user.phone}`}>{x.user.phone}</a> : null}
          <Tag tone={x.user?.verified ? "good" : "bad"}>
            {x.user?.verified ? "Đã xác minh danh tính" : "Chưa xác minh danh tính"}
          </Tag>
        </div>
        {x.publicNote ? <p className="st-reason">Lý do đã gửi chủ giải: {x.publicNote}</p> : null}
      </div>
      <div className="st-do">
        {t && x.publicStatus !== "approved" ? (
          <Button
            size="small"
            variant="outlined"
            color={x.publicStatus === "pending" ? "success" : "inherit"}
            disabled={busy}
            onClick={async () => {
              const ok = await confirmDialog({
                title: "Đăng giải công khai?",
                text: `“${name}” sẽ hiện trong danh sách Giải đấu cho mọi người.`,
                confirm: "Duyệt công khai",
              });
              if (ok) onAct(x, { action: "approve" }, "Đã đăng công khai");
            }}
          >
            Duyệt công khai
          </Button>
        ) : null}
        <MoreMenu
          items={[
            x.publicStatus === "pending" && {
              label: "Từ chối đăng công khai",
              icon: "block",
              danger: true,
              disabled: busy,
              onClick: () =>
                askReason(
                  "reject",
                  {
                    title: "Từ chối đăng công khai?",
                    text: `Người có đường dẫn vẫn vào được “${name}”.`,
                    confirm: "Từ chối",
                  },
                  "Đã từ chối"
                ),
            },
            x.publicStatus === "approved" && {
              label: "Gỡ khỏi danh sách giải",
              icon: "visibility_off",
              danger: true,
              disabled: busy,
              onClick: () =>
                askReason(
                  "hide",
                  {
                    title: "Gỡ khỏi danh sách giải?",
                    text: `“${name}” không còn hiện trong danh sách Giải đấu. Người có đường dẫn vẫn vào được.`,
                    confirm: "Gỡ giải",
                  },
                  "Đã gỡ khỏi danh sách"
                ),
            },
            t && {
              label: "Mở trang giải",
              icon: "open_in_new",
              onClick: () =>
                window.open(`${WEB}/tournament/${t._id}`, "_blank", "noopener,noreferrer"),
            },
            t && {
              label: t.rated ? "Tắt tính điểm trình" : "Bật tính điểm trình",
              icon: "leaderboard",
              disabled: busy,
              onClick: toggleRated,
            },
            { label: "Đổi số lượt AI", icon: "auto_awesome", disabled: busy, onClick: changeLimit },
          ]}
        />
      </div>
    </li>
  );
}

export default function SelfTournamentsPage() {
  const [tab, setTab] = useState("pending");
  const [typed, setTyped] = useState("");
  const [q, setQ] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => setQ(typed.trim()), 350);
    return () => clearTimeout(timer);
  }, [typed]);

  const { data, currentData, isFetching, error, refetch } = useGetSelfTournamentsQuery(
    { tab, q },
    { refetchOnMountOrArgChange: true }
  );
  const [act, { isLoading: busy }] = useActSelfTournamentMutation();
  const items = currentData?.items || [];

  const onAct = async (x, body, ok) => {
    try {
      await act({ id: x._id, ...body }).unwrap();
      toast.success(`${ok}: ${x.name || "giải chưa đặt tên"}`);
    } catch (e) {
      toast.error(errMsg(e));
    }
  };

  return (
    <DashboardLayout>
      <DashboardNavbar />
      <PageTop
        desc="Giải do người dùng tự lập trên ứng dụng. Có đường dẫn là vào được ngay, còn muốn hiện trong danh sách Giải đấu thì phải được duyệt ở đây."
        actions={
          <Button variant="outlined" color="inherit" disabled={isFetching} onClick={refetch}>
            Tải lại
          </Button>
        }
      />
      <div className="kit-stack">
        <FilterBar onClear={typed ? () => setTyped("") : undefined}>
          <Segments
            label="Nhóm giải"
            value={tab}
            onChange={setTab}
            options={[
              { value: "pending", label: "Chờ duyệt", count: data?.pending || 0 },
              { value: "all", label: "Tất cả" },
            ]}
          />
          <SearchBox
            value={typed}
            onChange={setTyped}
            placeholder="Tìm theo tên giải"
            onEnter={() => setQ(typed.trim())}
          />
        </FilterBar>

        {error ? (
          <Alert
            severity="error"
            action={
              <Button size="small" color="inherit" onClick={refetch}>
                Tải lại
              </Button>
            }
          >
            {errMsg(error)}
          </Alert>
        ) : (
          <Section flush className="st-card">
            {isFetching ? <LinearProgress /> : null}
            {items.length ? (
              <ul className="kit-list">
                {items.map((x) => (
                  <Item key={x._id} x={x} busy={busy} onAct={onAct} />
                ))}
              </ul>
            ) : null}
            {currentData && !items.length ? (
              <Empty
                icon={q ? "search_off" : "emoji_events"}
                title={
                  q
                    ? `Không có giải nào khớp “${q}”`
                    : tab === "pending"
                    ? "Không có giải nào chờ duyệt"
                    : "Chưa có ai tự lập giải"
                }
                text={
                  tab === "pending"
                    ? "Giải chưa xin đăng công khai nằm ở mục Tất cả."
                    : q
                    ? "Thử gõ ngắn hơn."
                    : ""
                }
                action={
                  tab === "pending" ? (
                    <Button variant="outlined" color="inherit" onClick={() => setTab("all")}>
                      Xem tất cả giải tự tạo
                    </Button>
                  ) : null
                }
              />
            ) : null}
          </Section>
        )}
      </div>
      <Footer />
    </DashboardLayout>
  );
}
