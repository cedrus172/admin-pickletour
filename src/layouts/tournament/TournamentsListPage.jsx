// src/layouts/tournament/TournamentsListPage.jsx
/* eslint-disable react/prop-types */
import { useEffect, useState } from "react";
import Icon from "@mui/material/Icon";
import { Link, useNavigate } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import { toast } from "react-toastify";

import { Alert, Button, Pagination, Skeleton } from "dreamspos/ui";
import {
  Empty,
  FilterBar,
  MoreMenu,
  PageTop,
  SearchBox,
  Section,
  Segments,
  StatusTag,
  Tag,
  TOURNAMENT_STATUS,
  confirmDialog,
  fmtDateRange,
  fmtNumber,
} from "dreamspos/kit";
import DashboardLayout from "examples/LayoutContainers/DashboardLayout";
import DashboardNavbar from "examples/Navbars/DashboardNavbar";
import Footer from "examples/Footer";
import {
  useDeleteTournamentMutation,
  useListTournamentsQuery,
  useUpdateTournamentMutation,
} from "slices/tournamentsApiSlice";
import { setTKeyword, setTPage, setTStatus } from "slices/adminTournamentUiSlice";

const STATUS_TABS = [
  { value: "", label: "Tất cả" },
  { value: "ongoing", label: "Đang diễn ra" },
  { value: "upcoming", label: "Sắp diễn ra" },
  { value: "finished", label: "Đã kết thúc" },
];
const errorText = (e, fallback) => e?.data?.message || e?.error || fallback;

function Cover({ src }) {
  const [broken, setBroken] = useState(false);
  if (!src || broken) {
    return (
      <span className="tl-img">
        <Icon>emoji_events</Icon>
      </span>
    );
  }
  return <img className="tl-img" src={src} alt="" loading="lazy" onError={() => setBroken(true)} />;
}

function Row({ t, onDelete, onToggleTest, busy }) {
  const base = `/admin/tournaments/${t._id}`;
  const registered = Number(t.registered) || 0;
  const max = Number(t.maxPairs) || 0;
  const unit = t.eventType === "double" ? "đội" : "người";
  return (
    <li className="kit-item tl-item">
      <Cover src={t.image} />
      <div>
        <Link className="kit-item-name" to={`${base}/edit`}>
          {t.name}
        </Link>
        <div className="tl-tags">
          <StatusTag map={TOURNAMENT_STATUS} value={t.status} />
          <Tag>{t.eventType === "double" ? "Đấu đôi" : "Đấu đơn"}</Tag>
          {t.kind === "minigame" ? <Tag tone="purple">Minigame</Tag> : null}
          {t.selfCreated ? <Tag tone="info">Chủ giải tự tạo</Tag> : null}
          {t.isTest ? <Tag tone="warn">Giải thử, đang ẩn</Tag> : null}
        </div>
      </div>
      <div className="tl-when">
        <div className="kit-num">{fmtDateRange(t.startDate, t.endDate)}</div>
        {t.location ? <div className="kit-sub">{t.location}</div> : null}
      </div>
      <div className="tl-reg">
        <div className="kit-num">
          {max ? `${fmtNumber(registered)}/${fmtNumber(max)} ${unit}` : `${fmtNumber(registered)} ${unit}`}
        </div>
        {max ? (
          <div className="tl-bar" aria-hidden="true">
            <i style={{ width: `${Math.min(100, (registered / max) * 100)}%` }} />
          </div>
        ) : null}
      </div>
      <div className="tl-do">
        <Link to={`${base}/registrations`}>
          <Icon>group</Icon>Đăng ký
        </Link>
        <Link to={`${base}/blueprint`}>
          <Icon>account_tree</Icon>Sơ đồ
        </Link>
        <Link to={`${base}/brackets`}>
          <Icon>sports_tennis</Icon>Trận đấu
        </Link>
        <MoreMenu
          label={`Thao tác khác với ${t.name}`}
          items={[
            { label: "Sửa thông tin giải", icon: "edit", to: `${base}/edit` },
            { label: "Xem sơ đồ", icon: "schema", to: `${base}/bracket` },
            {
              label: "Nhập đăng ký bằng AI",
              icon: "smart_toy",
              to: `/admin/ai-registration-import?t=${encodeURIComponent(t._id)}`,
            },
            { label: "Phát trực tiếp", icon: "live_tv", to: `${base}/auto-live` },
            { label: "Câu chuyện giải đấu (AI)", icon: "auto_stories", to: `${base}/bracket-story` },
            "-",
            {
              label: t.isTest ? "Hiện giải cho mọi người" : "Ẩn, chỉ để chạy thử",
              hint: t.isTest
                ? "Đang ẩn: chỉ quản trị và ban tổ chức thấy"
                : "Chỉ quản trị và ban tổ chức còn thấy giải",
              icon: t.isTest ? "visibility" : "visibility_off",
              disabled: busy,
              onClick: () => onToggleTest(t),
            },
            { label: "Xoá giải", icon: "delete", danger: true, onClick: () => onDelete(t) },
          ]}
        />
      </div>
    </li>
  );
}

export default function TournamentsListPage() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { page, limit, keyword, status } = useSelector((s) => s.adminTournamentUi);
  const [input, setInput] = useState(keyword || "");

  useEffect(() => {
    const id = setTimeout(() => {
      const next = (input || "").trim().toLowerCase();
      if (next !== (keyword || "")) dispatch(setTKeyword(next));
    }, 300);
    return () => clearTimeout(id);
  }, [input]);

  const { data, isFetching, error, refetch } = useListTournamentsQuery({
    page: page + 1,
    limit,
    keyword,
    status,
  });
  const list = data?.list || [];
  const total = data?.total || 0;
  const totalPages = Math.max(1, Math.ceil(total / Math.max(limit || 1, 1)));

  const [del] = useDeleteTournamentMutation();
  const [updateTournament] = useUpdateTournamentMutation();
  const [busyIds, setBusyIds] = useState({});

  const handleDelete = async (t) => {
    const registered = Number(t.registered) || 0;
    const ok = await confirmDialog({
      title: "Xoá giải này?",
      text: `"${t.name}" sẽ bị xoá và không khôi phục được.`,
      items: registered ? [`Giải đang có ${fmtNumber(registered)} lượt đăng ký`] : undefined,
      confirm: "Xoá giải",
      danger: true,
    });
    if (!ok) return;
    try {
      await del(t._id).unwrap();
      toast.success("Đã xoá giải");
    } catch (err) {
      toast.error(errorText(err, "Chưa xoá được giải"));
    }
  };

  const handleToggleTest = async (t) => {
    const isTest = !t.isTest;
    setBusyIds((prev) => ({ ...prev, [t._id]: true }));
    try {
      await updateTournament({ id: t._id, body: { isTest } }).unwrap();
      toast.success(isTest ? "Đã ẩn giải, chỉ quản trị thấy" : "Giải đã hiện cho mọi người");
    } catch (err) {
      toast.error(errorText(err, "Chưa đổi được trạng thái giải"));
    } finally {
      setBusyIds((prev) => ({ ...prev, [t._id]: false }));
    }
  };

  const filtering = Boolean(keyword || status);
  const clear = () => {
    setInput("");
    dispatch(setTKeyword(""));
    dispatch(setTStatus(""));
  };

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
          Chưa tải được danh sách giải. {errorText(error, "")}
        </Alert>
      </div>
    );
  } else if (!data) {
    body = (
      <ul className="kit-list" aria-busy="true">
        {[1, 2, 3, 4, 5].map((n) => (
          <li className="kit-item tl-item" key={n}>
            <Skeleton variant="rounded" width={52} height={52} />
            <div>
              <Skeleton width="60%" height={20} />
              <Skeleton width="35%" height={18} />
            </div>
          </li>
        ))}
      </ul>
    );
  } else if (!list.length) {
    body = filtering ? (
      <Empty
        icon="search_off"
        title="Không có giải nào khớp"
        text="Thử gõ ngắn hơn hoặc bỏ bớt điều kiện lọc."
        action={
          <Button variant="outlined" onClick={clear}>
            Xoá lọc
          </Button>
        }
      />
    ) : (
      <Empty
        icon="emoji_events"
        title="Chưa có giải nào"
        text="Tạo giải đầu tiên, sau đó mở đăng ký và dựng sơ đồ."
        action={
          <Button variant="contained" onClick={() => navigate("/admin/tournaments/new")}>
            Tạo giải
          </Button>
        }
      />
    );
  } else {
    body = (
      <>
        <ul className="kit-list" aria-busy={isFetching} style={{ opacity: isFetching ? 0.6 : 1 }}>
          {list.map((t) => (
            <Row
              key={t._id}
              t={t}
              busy={Boolean(busyIds[t._id])}
              onDelete={handleDelete}
              onToggleTest={handleToggleTest}
            />
          ))}
        </ul>
        <div className="kit-pager">
          <span>
            {page * limit + 1} đến {page * limit + list.length} trong {fmtNumber(total)} giải
          </span>
          {totalPages > 1 ? (
            <Pagination
              color="primary"
              count={totalPages}
              page={page + 1}
              onChange={(_, v) => dispatch(setTPage(v - 1))}
            />
          ) : null}
        </div>
      </>
    );
  }

  return (
    <DashboardLayout>
      <DashboardNavbar />
      <PageTop
        desc="Mọi giải trên PickleTour. Bấm tên giải để sửa thông tin."
        actions={
          <Button
            variant="contained"
            startIcon={<Icon>add</Icon>}
            onClick={() => navigate("/admin/tournaments/new")}
          >
            Tạo giải
          </Button>
        }
      />
      <div className="kit-stack">
        <FilterBar onClear={filtering ? clear : undefined}>
          <SearchBox value={input} onChange={setInput} placeholder="Tìm tên giải" />
          <Segments
            label="Lọc theo trạng thái"
            value={status}
            onChange={(v) => dispatch(setTStatus(v))}
            options={STATUS_TABS}
          />
        </FilterBar>
        <Section flush className="tl-card">
          {body}
        </Section>
      </div>
      <Footer />
    </DashboardLayout>
  );
}
