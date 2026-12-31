/* eslint-disable react/prop-types */
// Thanh chuyển giữa các phần của một giải. Đặt ngay dưới PageTop ở mọi trang con của giải.
// `guard`: hàm (có thể async) trả về false để ở lại trang, dùng khi còn thay đổi chưa lưu.
import { useEffect, useRef } from "react";
import Icon from "@mui/material/Icon";
import { Link, useNavigate } from "react-router-dom";

export const TOURNAMENT_TABS = [
  { key: "edit", label: "Thông tin", icon: "info", path: (id) => `/admin/tournaments/${id}/edit` },
  {
    key: "registrations",
    label: "Đăng ký",
    icon: "group",
    path: (id) => `/admin/tournaments/${id}/registrations`,
  },
  {
    key: "blueprint",
    label: "Dựng sơ đồ",
    icon: "account_tree",
    path: (id) => `/admin/tournaments/${id}/blueprint`,
  },
  {
    key: "brackets",
    label: "Giai đoạn",
    icon: "layers",
    path: (id) => `/admin/tournaments/${id}/brackets`,
  },
  {
    key: "matches",
    label: "Trận đấu",
    icon: "sports_tennis",
    path: (id) => `/admin/tournaments/${id}/matches`,
  },
  {
    key: "bracket",
    label: "Xem sơ đồ",
    icon: "schema",
    path: (id) => `/admin/tournaments/${id}/bracket`,
  },
  {
    key: "auto-live",
    label: "Phát trực tiếp",
    icon: "live_tv",
    path: (id) => `/admin/tournaments/${id}/auto-live`,
  },
  {
    key: "bracket-story",
    label: "Câu chuyện AI",
    icon: "auto_stories",
    path: (id) => `/admin/tournaments/${id}/bracket-story`,
  },
];

export default function TournamentTabs({ id, active, guard }) {
  const navigate = useNavigate();
  const bar = useRef(null);
  // Màn hẹp: cuộn thanh để mục đang mở luôn nằm trong tầm nhìn
  useEffect(() => {
    const on = bar.current?.querySelector("[aria-current]");
    if (on) bar.current.scrollLeft = on.offsetLeft - bar.current.offsetLeft - 40;
  }, [active, id]);
  if (!id) return null;
  const leave = async (event, to) => {
    if (!guard || event.metaKey || event.ctrlKey || event.shiftKey || event.button) return;
    event.preventDefault();
    if ((await guard()) !== false) navigate(to);
  };
  return (
    <nav className="kit-tabs" ref={bar} aria-label="Các phần của giải">
      {TOURNAMENT_TABS.map((t) => (
        <Link
          key={t.key}
          to={t.path(id)}
          aria-current={t.key === active ? "page" : undefined}
          onClick={(e) => leave(e, t.path(id))}
        >
          <Icon>{t.icon}</Icon>
          {t.label}
        </Link>
      ))}
    </nav>
  );
}
