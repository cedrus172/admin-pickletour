// src/examples/Sidenav/index.jsx
/* eslint-disable react/prop-types */
import { useEffect, useState } from "react";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import PropTypes from "prop-types";

import { useMaterialUIController, setMiniSidenav } from "context";

import { useDispatch, useSelector } from "react-redux";
import { logout as clearAuth } from "slices/authSlice";
import { useLogoutMutation } from "slices/authApiSlice";
import { apiSlice } from "slices/apiSlice";
import { getUserRoles, isStrictSuperAdminUser, normalizeRole } from "utils/authz";
import Feather from "dreamspos/Feather";
import { GROUP_ORDER, KEY_GROUP } from "dreamspos/menuGroups";

function clearAllCookies() {
  document.cookie.split(";").forEach((cookie) => {
    const name = cookie.split("=")[0].trim();
    document.cookie = `${name}=;expires=Thu, 01 Jan 1970 00:00:00 GMT;path=/`;
  });
}

const FOLD_KEY = "pt-admin-menu-folded";
const readFolded = () => {
  try {
    return JSON.parse(localStorage.getItem(FOLD_KEY)) || {};
  } catch (_) {
    return {};
  }
};
// so chữ không dấu: gõ "dat san" vẫn ra "Đặt sân"
const plain = (t) =>
  String(t || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/gi, "d")
    .toLowerCase();

const canView = (route, user) => {
  // non-private route -> visible unless show=false
  if (!route.private) return route.show !== false;
  // private route -> must be logged in
  if (!user) return false;
  if (route.requireAdminAndSuperAdmin || route.requireAdminAndSuperUser) {
    return isStrictSuperAdminUser(user);
  }
  // if roles are defined -> user needs at least one matching role
  if (route.roles && route.roles.length > 0) {
    const roles = getUserRoles(user);
    const allowed = route.roles.map(normalizeRole).filter(Boolean);
    return roles.some((r) => allowed.includes(r));
  }
  return true;
};

/* ───────────────── component ───────────────── */
function Sidenav({ routes }) {
  const [controller, dispatchCtrl] = useMaterialUIController();
  const { miniSidenav } = controller;
  const location = useLocation();
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const [logoutApi] = useLogoutMutation();
  const { userInfo } = useSelector((s) => s.auth || {});

  // Màn 992–1199px: tự thu gọn thanh bên (bản rút gọn của DreamsPOS). Dưới 992px thanh bên trượt ra/vào.
  useEffect(() => {
    function handleResize() {
      setMiniSidenav(dispatchCtrl, window.innerWidth < 1200);
    }
    window.addEventListener("resize", handleResize);
    handleResize();
    return () => window.removeEventListener("resize", handleResize);
  }, [dispatchCtrl]);

  // DreamsPOS điều khiển bố cục thu gọn bằng lớp trên <body>
  useEffect(() => {
    document.body.classList.toggle("mini-sidebar", Boolean(miniSidenav));
    return () => document.body.classList.remove("mini-sidebar");
  }, [miniSidenav]);

  // Đổi trang → đóng thanh bên dạng trượt (điện thoại)
  useEffect(() => {
    document.querySelector(".main-wrapper")?.classList.remove("slide-nav");
    document.querySelector(".sidebar-overlay")?.classList.remove("opened");
    document.documentElement.classList.remove("menu-opened");
  }, [location.pathname]);

  // Chỉ bung tạm khi thanh bên đang thu gọn — ở trạng thái mở sẵn thì không cần lớp expand-menu
  const expandMenuOpen = () => {
    if (document.body.classList.contains("mini-sidebar"))
      document.body.classList.add("expand-menu");
  };
  const expandMenu = () => document.body.classList.remove("expand-menu");

  const handleLogout = async () => {
    try {
      await logoutApi().unwrap();
    } catch (_) {
      // bỏ qua lỗi đăng xuất phía máy chủ
    }
    clearAllCookies();
    localStorage.removeItem("userInfo");
    dispatch(clearAuth());
    dispatch(apiSlice.util.resetApiState());
    navigate("/authentication/sign-in", { replace: true });
  };

  const [find, setFind] = useState("");
  const [folded, setFolded] = useState(readFolded);
  const toggleGroup = (group, isOpen) =>
    setFolded((old) => {
      const next = { ...old, [group]: isOpen };
      try {
        localStorage.setItem(FOLD_KEY, JSON.stringify(next));
      } catch (_) {
        // trình duyệt chặn lưu thì chỉ nhớ trong phiên này
      }
      return next;
    });

  // Gom các mục hiển thị được vào nhóm rồi xếp theo GROUP_ORDER
  const visible = routes.filter(
    (r) => r.type === "collapse" && r.show !== false && canView(r, userInfo)
  );
  const buckets = new Map();
  visible.forEach((r) => {
    const g = KEY_GROUP[r.key] || "Khác";
    if (!buckets.has(g)) buckets.set(g, []);
    buckets.get(g).push(r);
  });
  const orderedGroups = [
    ...GROUP_ORDER.filter((g) => buckets.has(g)),
    ...[...buckets.keys()].filter((g) => !GROUP_ORDER.includes(g)),
  ];

  // Trang con không có trên menu (ví dụ sơ đồ của một giải) thì sáng mục cha của nó. Khi hai mục cùng
  // khớp (/admin/matches và /admin/matches/…) chỉ lấy mục khớp dài nhất.
  const activeRoute = visible
    .map((r) => r.route)
    .filter((p) => p && (location.pathname === p || location.pathname.startsWith(`${p}/`)))
    .sort((a, b) => b.length - a.length)[0];

  const renderItem = ({ name, icon, key, href, route }) => {
    const active = Boolean(route) && route === activeRoute;
    return (
      <li key={key} className={active ? "active" : ""}>
        {href ? (
          <a href={href} target="_blank" rel="noreferrer" aria-label={`Mở ${name} trong tab mới`}>
            {icon}
            <span>{name}</span>
          </a>
        ) : (
          <NavLink to={route} className={active ? "active" : ""} aria-label={`Đi tới ${name}`}>
            {icon}
            <span>{name}</span>
          </NavLink>
        )}
      </li>
    );
  };

  return (
    <div className="sidebar" id="sidebar">
      <div className="sidebar-inner slimscroll">
        <div
          id="sidebar-menu"
          className="sidebar-menu"
          onMouseOver={expandMenuOpen}
          onFocus={expandMenuOpen}
          onMouseLeave={expandMenu}
          onBlur={expandMenu}
        >
          <div className="dp-menu-find">
            <Feather icon="search" size={15} />
            <input
              type="search"
              value={find}
              onChange={(e) => setFind(e.target.value)}
              placeholder="Tìm trang"
              aria-label="Tìm trang trong menu"
              data-no-command="true"
            />
          </div>
          <ul>
            {orderedGroups.map((group) => {
              const all = buckets.get(group);
              const items = find
                ? all.filter((r) => plain(r.name).includes(plain(find.trim())))
                : all;
              if (!items.length) return null;
              const hasActive = all.some((r) => r.route && r.route === activeRoute);
              const open = Boolean(find) || (folded[group] ?? hasActive) || miniSidenav;
              return (
                <li className="submenu-open" key={`grp-${group}`} data-open={open || undefined}>
                  <h6 className="submenu-hdr">
                    <button
                      type="button"
                      data-no-command="true"
                      aria-expanded={open}
                      onClick={() => toggleGroup(group, !open)}
                    >
                      <span>{group}</span>
                      <Feather icon="chevron-down" size={16} />
                    </button>
                  </h6>
                  {open ? <ul>{items.map(renderItem)}</ul> : null}
                </li>
              );
            })}
            {find && !orderedGroups.some((g) => buckets.get(g).some((r) => plain(r.name).includes(plain(find.trim())))) ? (
              <li className="dp-menu-none">Không có trang nào tên như vậy.</li>
            ) : null}
            <li className="submenu-open">
              <ul>
                <li>
                  <a
                    href="#dang-xuat"
                    onClick={(e) => {
                      e.preventDefault();
                      handleLogout();
                    }}
                    data-no-command="true"
                    aria-label="Đăng xuất"
                  >
                    <Feather icon="log-out" />
                    <span>Đăng xuất</span>
                  </a>
                </li>
              </ul>
            </li>
          </ul>
        </div>
      </div>
    </div>
  );
}

Sidenav.propTypes = {
  routes: PropTypes.arrayOf(PropTypes.object).isRequired,
};

export default Sidenav;
