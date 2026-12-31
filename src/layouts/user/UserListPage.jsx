/* eslint-disable react/prop-types */
import { useEffect, useState } from "react";
import Icon from "@mui/material/Icon";
import { Link, useSearchParams } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import { toast } from "react-toastify";

import { Button } from "dreamspos/ui";
import {
  Empty,
  FilterBar,
  MoreMenu,
  PageTop,
  Pick,
  SearchBox,
  Section,
  Segments,
  StatusTag,
  Tag,
  confirmDialog,
  fmtDate,
  fmtNumber,
  fmtRating,
} from "dreamspos/kit";
import DashboardLayout from "examples/LayoutContainers/DashboardLayout";
import DashboardNavbar from "examples/Navbars/DashboardNavbar";
import Footer from "examples/Footer";
import {
  useDeleteUserMutation,
  useGetUsersQuery,
  useRestoreUserMutation,
} from "slices/adminApiSlice";
import { useResetNicknameCooldownMutation } from "slices/nicknameRequestsApiSlice";
import { setKeyword, setPage, setRole } from "slices/adminUiSlice";
import { PcoinAdjustDialog, PcoinPanel } from "layouts/pcoin/PcoinPage";
import CccdAiBackfillCard from "./CccdAiBackfillCard";
import UserDialog from "./UserDialog";
import { LoadError, Pager, Person, RowsLoading, errorText, nameOf } from "./ndShared";
import { KYC_STATUS, isSuperAdminUser, roleTags } from "./userConstants";

const ROLE_OPTIONS = [
  { value: "", label: "Tất cả" },
  { value: "user", label: "Người dùng" },
  { value: "referee", label: "Trọng tài" },
  { value: "courtOwner", label: "Chủ sân" },
  { value: "admin", label: "Quản trị viên" },
];
const KYC_OPTIONS = [
  { value: "", label: "Mọi người" },
  { value: "pending", label: "Chờ duyệt căn cước" },
  { value: "verified", label: "Đã xác minh" },
  { value: "rejected", label: "Từ chối" },
  { value: "unverified", label: "Chưa gửi" },
];
const VIEWS = [
  { value: "accounts", label: "Tài khoản", to: "?", icon: "group" },
  { value: "pcoin", label: "Số dư PCoin", to: "?tab=pcoin", icon: "toll" },
  { value: "can-cuoc", label: "Điền hồ sơ từ căn cước", to: "?tab=can-cuoc", icon: "badge" },
];

const rate = (v) => (Number(v) > 0 ? fmtRating(v) : "Chưa có");

function Row({ u, onOpen, onPcoin, onResetNickname, onRestore, onDelete }) {
  const hasPhoto = Boolean(u.cccdImages?.front);
  const needReview = hasPhoto && u.cccdStatus === "pending";
  return (
    <li className="kit-item nd-user">
      <Person
        user={u}
        onClick={() => onOpen(u, "profile")}
        sub={u.nickname && u.nickname !== u.name ? u.nickname : null}
      >
        {u.isDeleted ? <Tag tone="bad">Đã xoá</Tag> : null}
      </Person>
      <div className="nd-wide">
        <div className="nd-tags">
          <span className="kit-num">{u.phone || "Chưa có số điện thoại"}</span>
          {u.phone && !u.phoneVerified ? <Tag tone="warn">Chưa xác minh</Tag> : null}
        </div>
        {u.email ? <div className="nd-sub">{u.email}</div> : null}
      </div>
      <div className="nd-tags nd-wide">
        {roleTags(u).map((t) => (
          <Tag key={t.label} tone={t.tone}>
            {t.label}
          </Tag>
        ))}
      </div>
      <div>
        <div className="nd-lab">Điểm trình</div>
        <div className="nd-rate">
          <span>Đơn</span>
          <div>{rate(u.single)}</div>
          <span>Đôi</span>
          <div>{rate(u.double)}</div>
        </div>
      </div>
      <div>
        <div className="nd-lab">Căn cước</div>
        <StatusTag map={KYC_STATUS} value={u.cccdStatus || "unverified"} />
        {Number(u.pcoin) > 0 ? (
          <div className="nd-sub kit-num">{fmtNumber(u.pcoin)} PCoin</div>
        ) : null}
      </div>
      <div className="nd-do">
        {needReview ? (
          <Button size="small" variant="outlined" onClick={() => onOpen(u, "cccd")}>
            Duyệt căn cước
          </Button>
        ) : (
          <Button
            size="small"
            variant="outlined"
            color="inherit"
            onClick={() => onOpen(u, "profile")}
          >
            Chi tiết
          </Button>
        )}
        <MoreMenu
          label={`Thao tác khác với ${nameOf(u)}`}
          items={[
            { label: "Sửa hồ sơ", icon: "edit", onClick: () => onOpen(u, "profile") },
            {
              label: "Vai trò và quyền",
              icon: "admin_panel_settings",
              onClick: () => onOpen(u, "roles"),
            },
            { label: "Sửa điểm trình", icon: "speed", onClick: () => onOpen(u, "rating") },
            hasPhoto && {
              label: "Xem ảnh căn cước",
              icon: "badge",
              onClick: () => onOpen(u, "cccd"),
            },
            hasPhoto && {
              label: "Đọc căn cước rồi đối chiếu",
              icon: "document_scanner",
              onClick: () => onOpen(u, "cccd", true),
            },
            {
              label: "Nạp hoặc trừ PCoin",
              icon: "toll",
              hint: `Đang có ${fmtNumber(u.pcoin)}`,
              onClick: () => onPcoin(u),
            },
            {
              label: "Cho đổi biệt danh ngay",
              icon: "restart_alt",
              hint: u.nicknameChangedAt
                ? `Lần đổi gần nhất ${fmtDate(u.nicknameChangedAt)}`
                : "Chưa từng đổi, không cần",
              disabled: !u.nicknameChangedAt,
              onClick: () => onResetNickname(u),
            },
            { label: "Mật khẩu, số điện thoại", icon: "lock", onClick: () => onOpen(u, "security") },
            "-",
            u.isDeleted && {
              label: "Khôi phục tài khoản",
              icon: "restore_from_trash",
              onClick: () => onRestore(u),
            },
            {
              label: "Xoá hẳn tài khoản",
              icon: "delete",
              danger: true,
              onClick: () => onDelete(u),
            },
          ]}
        />
      </div>
    </li>
  );
}

function Accounts() {
  const dispatch = useDispatch();
  const { page, keyword, role = "" } = useSelector((s) => s.adminUi);
  const currentUser = useSelector((s) => s.auth?.userInfo || null);
  const [kycFilter, setKycFilter] = useState("");
  const [search, setSearch] = useState(keyword);
  const [open, setOpen] = useState(null); // { user, tab, autoRead }
  const [pcoinUser, setPcoinUser] = useState(null);

  const { data, isFetching, error, refetch } = useGetUsersQuery(
    { page: page + 1, keyword, role, cccdStatus: kycFilter },
    { refetchOnMountOrArgChange: true }
  );
  const [deleteUser] = useDeleteUserMutation();
  const [restoreUser] = useRestoreUserMutation();
  const [resetCooldown, { isLoading: resettingNickname }] = useResetNicknameCooldownMutation();

  useEffect(() => {
    const t = setTimeout(() => {
      const v = search.trim();
      if (v !== keyword) {
        dispatch(setKeyword(v));
        dispatch(setPage(0));
      }
    }, 400);
    return () => clearTimeout(t);
  }, [search, keyword, dispatch]);

  const patchOpen = (id, patch) =>
    setOpen((o) => (o && o.user._id === id ? { ...o, user: { ...o.user, ...patch } } : o));

  const handleRestore = async (u) => {
    const ok = await confirmDialog({
      title: "Khôi phục tài khoản này?",
      text: `${nameOf(u)} sẽ đăng nhập lại được như trước.`,
      confirm: "Khôi phục",
    });
    if (!ok) return;
    try {
      await restoreUser(u._id).unwrap();
      toast.success("Đã khôi phục tài khoản");
      patchOpen(u._id, { isDeleted: false });
      refetch();
    } catch (e) {
      toast.error(`Chưa khôi phục được. ${errorText(e)}`);
    }
  };
  const handleDelete = async (u) => {
    const ok = await confirmDialog({
      title: "Xoá hẳn tài khoản này?",
      text: `${nameOf(u)}${u.phone || u.email ? ` (${u.phone || u.email})` : ""} sẽ bị xoá khỏi hệ thống và không lấy lại được.`,
      confirm: "Xoá hẳn",
      danger: true,
    });
    if (!ok) return;
    try {
      await deleteUser(u._id).unwrap();
      toast.success("Đã xoá người dùng");
      setOpen(null);
      refetch();
    } catch (e) {
      toast.error(`Chưa xoá được. ${errorText(e)}`);
    }
  };
  const handleResetNickname = async (u) => {
    const ok = await confirmDialog({
      title: "Cho đổi biệt danh ngay?",
      text: `${nameOf(u)} sẽ đổi được biệt danh luôn, không phải chờ hết thời gian nghỉ giữa hai lần đổi.`,
      confirm: "Cho đổi ngay",
    });
    if (!ok) return;
    try {
      await resetCooldown(u._id).unwrap();
      toast.success("Người này đổi được biệt danh ngay");
      patchOpen(u._id, { nicknameChangedAt: null });
      refetch();
    } catch (err) {
      toast.error(errorText(err));
    }
  };

  const users = data?.users || [];
  const total = data?.total || 0;
  const pageSize = data?.pageSize || 10;
  const filtering = Boolean(keyword || role || kycFilter);
  const clear = () => {
    setSearch("");
    setKycFilter("");
    dispatch(setKeyword(""));
    dispatch(setRole(""));
  };

  let body;
  if (error && !isFetching) {
    body = <LoadError what="danh sách người dùng" error={error} onRetry={refetch} />;
  } else if (!data) {
    body = <RowsLoading />;
  } else if (!users.length) {
    body = (
      <Empty
        icon="person_search"
        title={filtering ? "Không tìm thấy ai" : "Chưa có người dùng"}
        text={
          filtering
            ? "Thử gõ ngắn hơn, hoặc bỏ bớt điều kiện lọc."
            : "Người đăng ký tài khoản sẽ hiện ở đây."
        }
        action={
          filtering ? (
            <Button variant="outlined" color="inherit" onClick={clear}>
              Xoá lọc
            </Button>
          ) : null
        }
      />
    );
  } else {
    body = (
      <>
        <div className="kit-item nd-user nd-head" aria-hidden="true">
          <span>Người dùng</span>
          <span>Liên hệ</span>
          <span>Vai trò, quyền</span>
          <span>Điểm trình</span>
          <span>Căn cước</span>
          <span />
        </div>
        <ul className="kit-list" aria-busy={isFetching} style={{ opacity: isFetching ? 0.6 : 1 }}>
          {users.map((u) => (
            <Row
              key={u._id}
              u={u}
              onOpen={(user, tab, autoRead) => setOpen({ user, tab, autoRead })}
              onPcoin={setPcoinUser}
              onResetNickname={handleResetNickname}
              onRestore={handleRestore}
              onDelete={handleDelete}
            />
          ))}
        </ul>
        <Pager
          page={page + 1}
          pageSize={pageSize}
          shown={users.length}
          total={total}
          unit="người"
          onChange={(v) => dispatch(setPage(v - 1))}
        />
      </>
    );
  }

  return (
    <>
      <FilterBar onClear={filtering ? clear : undefined}>
        <SearchBox
          value={search}
          onChange={setSearch}
          placeholder="Tên, số điện thoại, email, căn cước"
        />
        <Pick
          label="Vai trò"
          value={role}
          onChange={(v) => {
            dispatch(setRole(v));
            dispatch(setPage(0));
          }}
          options={ROLE_OPTIONS}
        />
        <Segments
          label="Lọc theo căn cước"
          value={kycFilter}
          onChange={(v) => {
            setKycFilter(v);
            dispatch(setPage(0));
          }}
          options={KYC_OPTIONS}
        />
      </FilterBar>
      <Section flush className="tl-card">
        {body}
      </Section>

      {open ? (
        <UserDialog
          key={open.user._id}
          user={open.user}
          tab={open.tab}
          setTab={(tab) => setOpen((o) => ({ ...o, tab }))}
          autoRead={open.autoRead}
          onClose={() => setOpen(null)}
          onPatch={(p) => patchOpen(open.user._id, p)}
          refetch={refetch}
          canManageSuperAdmin={isSuperAdminUser(currentUser)}
          isSelf={String(open.user._id) === String(currentUser?._id)}
          onPcoin={setPcoinUser}
          onResetNickname={handleResetNickname}
          resettingNickname={resettingNickname}
          onRestore={handleRestore}
          onDelete={handleDelete}
        />
      ) : null}
      {pcoinUser ? (
        <PcoinAdjustDialog
          user={pcoinUser}
          onClose={(balance) => {
            if (balance !== undefined) patchOpen(pcoinUser._id, { pcoin: balance });
            setPcoinUser(null);
          }}
        />
      ) : null}
    </>
  );
}

export default function UserManagement() {
  // Phần đang xem giữ trên địa chỉ (?tab=pcoin) để mở thẳng được
  const [searchParams] = useSearchParams();
  const asked = searchParams.get("tab");
  const view = VIEWS.some((v) => v.value === asked) ? asked : "accounts";

  return (
    <DashboardLayout>
      <DashboardNavbar />
      <PageTop desc="Tìm một người, xem vai trò, điểm trình, trạng thái căn cước rồi xử lý ngay tại đây." />
      <nav className="kit-tabs nd-tabs" aria-label="Các phần của trang người dùng">
        {VIEWS.map((v) => (
          <Link key={v.value} to={v.to} replace aria-current={v.value === view ? "page" : undefined}>
            <Icon>{v.icon}</Icon>
            {v.label}
          </Link>
        ))}
      </nav>
      <div className="kit-stack">
        {view === "accounts" ? <Accounts /> : null}
        {view === "pcoin" ? <PcoinPanel /> : null}
        {view === "can-cuoc" ? <CccdAiBackfillCard /> : null}
      </div>
      <Footer />
    </DashboardLayout>
  );
}
