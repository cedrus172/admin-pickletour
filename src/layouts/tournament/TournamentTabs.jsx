/* eslint-disable react/prop-types */
// Thanh chuyển giữa các phần của một giải. Đặt ngay dưới DashboardNavbar ở mọi trang con của giải.
import Icon from "@mui/material/Icon";
import { Link } from "react-router-dom";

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

export default function TournamentTabs({ id, active }) {
  if (!id) return null;
  return (
    <nav className="kit-tabs" aria-label="Các phần của giải">
      {TOURNAMENT_TABS.map((t) => (
        <Link key={t.key} to={t.path(id)} aria-current={t.key === active ? "page" : undefined}>
          <Icon>{t.icon}</Icon>
          {t.label}
        </Link>
      ))}
    </nav>
  );
}
