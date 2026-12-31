// Bản quyền Studio: ai được dùng Pickletour Studio (máy tính + iPhone/iPad), và chia sẻ quyền phát
// trên trang Facebook giữa các tài khoản.
import React from "react";
import PropTypes from "prop-types";
import Icon from "@mui/material/Icon";
import { toast } from "react-toastify";
import {
  Alert,
  Avatar,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  TextField,
} from "dreamspos/ui";
import {
  Empty,
  FilterBar,
  MoreMenu,
  PageTop,
  SearchBox,
  Section,
  Segments,
  SwitchRow,
  Tag,
  confirmDialog,
  fmtDateTime,
  fmtNumber,
} from "dreamspos/kit";
import DashboardLayout from "examples/LayoutContainers/DashboardLayout";
import DashboardNavbar from "examples/Navbars/DashboardNavbar";
import Footer from "examples/Footer";
import {
  useAddStudioPageShareMutation,
  useGetStudioPageStatsMutation,
  useDeleteStudioLicenseMutation,
  useGetStudioLicensesQuery,
  useGetStudioPagesQuery,
  useGetStudioRtspSourcesQuery,
  useLazySearchStudioUsersQuery,
  useRemoveStudioPageShareMutation,
  useUpdateStudioSettingsMutation,
  useUpsertStudioLicenseMutation,
} from "slices/studioAdminApiSlice";
import { LoadError, LoadingRows, OutLink, errText } from "../liveShared";

const DAY = 86400000;
const dateInputValue = (d) => {
  if (!d) return "";
  const x = new Date(d);
  if (Number.isNaN(x.getTime())) return "";
  const p = (n) => String(n).padStart(2, "0");
  return `${x.getFullYear()}-${p(x.getMonth() + 1)}-${p(x.getDate())}`;
};
const fmtDay = (d) => dateInputValue(d).split("-").reverse().join("/");
const userLabel = (u) => u?.nickname || u?.name || "Tài khoản chưa có tên";
const userContact = (u) => [u?.phone, u?.email].filter(Boolean).join(", ");
const PLATFORM = { darwin: "Mac", win32: "Windows", linux: "Linux", ios: "iPhone, iPad", android: "Android" };

/** Tình trạng một bản quyền: nhãn, màu, có cần để ý không. */
function licenseState(row) {
  if (!row.active) {
    return row.reason === "expired"
      ? { key: "off", label: "Hết hạn", tone: "bad" }
      : { key: "off", label: "Đang khoá", tone: "default" };
  }
  const left = row.expiresAt ? new Date(row.expiresAt).getTime() - Date.now() : null;
  if (left !== null && left < 7 * DAY) return { key: "on", label: "Sắp hết hạn", tone: "warn" };
  return { key: "on", label: "Đang dùng được", tone: "good" };
}

function UserCell({ user, children }) {
  return (
    <div className="lv-user">
      <Avatar src={user?.avatar || undefined} alt="" sx={{ width: 36, height: 36 }}>
        {userLabel(user).slice(0, 1).toUpperCase()}
      </Avatar>
      <div>
        <div className="lv-name">{userLabel(user)}</div>
        <div className="kit-sub lv-wrapany">
          {[user?.name && user?.nickname && user.name !== user.nickname ? user.name : "", userContact(user)]
            .filter(Boolean)
            .join(", ") || "Chưa có liên hệ"}
        </div>
        {children}
      </div>
    </div>
  );
}
UserCell.propTypes = { user: PropTypes.object, children: PropTypes.node };

/** Ô tìm tài khoản (tên, biệt danh, số điện thoại, email); chọn một tài khoản thì gọi onPick. */
function UserSearch({ label, actionLabel, onPick, disabledIds, busy }) {
  const [keyword, setKeyword] = React.useState("");
  const [search, { data, isFetching, error }] = useLazySearchStudioUsersQuery();
  const ready = keyword.trim().length >= 2;
  React.useEffect(() => {
    const k = keyword.trim();
    if (k.length < 2) return undefined;
    const t = setTimeout(() => search(k), 300);
    return () => clearTimeout(t);
  }, [keyword, search]);
  const items = ready && !error ? data?.items || [] : [];
  let note = "";
  if (!ready) note = "Gõ ít nhất 2 ký tự để tìm.";
  else if (error) note = errText(error, "Chưa tìm được, thử gõ lại.");
  else if (isFetching && !items.length) note = "Đang tìm…";
  else if (!items.length) note = "Không tìm thấy tài khoản nào.";
  return (
    <div className="lv-form">
      <TextField
        fullWidth
        autoFocus
        label={label}
        placeholder="Tên, biệt danh, số điện thoại hoặc email"
        value={keyword}
        onChange={(e) => setKeyword(e.target.value)}
        helperText={note}
      />
      {items.length ? (
        <ul className="kit-list" style={{ maxHeight: 320, overflowY: "auto" }}>
          {items.map((u) => {
            const taken = disabledIds?.includes(u._id);
            return (
              <li key={u._id} className="kit-item" style={{ gridTemplateColumns: "minmax(0, 1fr) auto" }}>
                <UserCell user={u} />
                {taken ? (
                  <Tag>Đã có</Tag>
                ) : (
                  <Button size="small" variant="outlined" disabled={busy} onClick={() => onPick(u)}>
                    {actionLabel}
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}
UserSearch.propTypes = {
  label: PropTypes.string.isRequired,
  actionLabel: PropTypes.string.isRequired,
  onPick: PropTypes.func.isRequired,
  disabledIds: PropTypes.arrayOf(PropTypes.string),
  busy: PropTypes.bool,
};

/** Chọn camera máy chủ (không chọn gì = mọi camera đang bật). */
function SourcePicker({ picked, onChange }) {
  const { data, isLoading, error, refetch } = useGetStudioRtspSourcesQuery();
  const [keyword, setKeyword] = React.useState("");
  const sources = data?.items || [];
  const needle = keyword.trim().toLowerCase();
  const shown = needle
    ? sources.filter((s) => `${s.label} ${s.host}`.toLowerCase().includes(needle))
    : sources;
  const toggle = (id) =>
    onChange(picked.includes(id) ? picked.filter((x) => x !== id) : [...picked, id]);
  if (isLoading) return <LoadingRows rows={2} />;
  if (error) return <LoadError error={error} what="danh sách camera" onRetry={refetch} />;
  return (
    <div className="kit-stack" style={{ gap: 8 }}>
      <span className="kit-sub">
        {picked.length
          ? `Chỉ được dùng ${picked.length} camera đã chọn. `
          : "Chưa chọn camera nào, nên được dùng mọi camera đang bật. "}
        {picked.length ? (
          <button type="button" className="kit-link" onClick={() => onChange([])}>
            Bỏ chọn hết
          </button>
        ) : null}
      </span>
      {sources.length > 8 ? (
        <SearchBox value={keyword} onChange={setKeyword} placeholder="Tìm camera" />
      ) : null}
      {shown.length ? (
        <div className="lv-pick" style={{ maxHeight: 220 }}>
          {shown.map((s) => (
            <label key={s.id}>
              <input type="checkbox" checked={picked.includes(s.id)} onChange={() => toggle(s.id)} />
              <span>
                {s.label}{" "}
                <span className="kit-sub">
                  {[s.host, s.tailnet ? "mạng Tailscale" : "", s.disabled ? "đang tắt" : ""]
                    .filter(Boolean)
                    .join(", ")}
                </span>
              </span>
            </label>
          ))}
        </div>
      ) : (
        <span className="kit-sub">Không có camera nào{needle ? " khớp" : ""}.</span>
      )}
    </div>
  );
}
SourcePicker.propTypes = { picked: PropTypes.array.isRequired, onChange: PropTypes.func.isRequired };

function LicenseDialog({ row, onClose }) {
  const [upsert, { isLoading }] = useUpsertStudioLicenseMutation();
  const [f, setF] = React.useState(() => ({
    enabled: !!row.enabled,
    noWatermark: !!row.noWatermark,
    var: !!row.var,
    rtsp: !!row.rtsp,
    rtspSources: row.rtspSources || [],
    expires: dateInputValue(row.expiresAt),
    note: row.note || "",
  }));
  const set = (patch) => setF((x) => ({ ...x, ...patch }));
  const save = async () => {
    const body = {
      enabled: f.enabled,
      noWatermark: f.noWatermark,
      var: f.var,
      rtsp: f.rtsp,
      rtspSources: f.rtspSources,
      note: f.note,
    };
    // Không đổi ngày thì không gửi, để giữ nguyên giờ hết hạn cũ
    if (f.expires !== dateInputValue(row.expiresAt))
      body.expiresAt = f.expires ? `${f.expires}T23:59:59` : null;
    try {
      await upsert({ userId: row.user._id, ...body }).unwrap();
      toast.success("Đã lưu bản quyền");
      onClose();
    } catch (e) {
      toast.error(errText(e, "Không lưu được"));
    }
  };
  return (
    <Dialog open onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>Bản quyền của {userLabel(row.user)}</DialogTitle>
      <DialogContent>
        <SwitchRow
          label="Được dùng Studio"
          hint="Tắt để tạm khoá mà vẫn giữ các lựa chọn bên dưới."
          checked={f.enabled}
          onChange={(v) => set({ enabled: v })}
        />
        <SwitchRow
          label="Bỏ logo PickleTour"
          hint="Hình phát ra không có logo."
          checked={f.noWatermark}
          onChange={(v) => set({ noWatermark: v })}
        />
        <SwitchRow
          label="Soi VAR"
          hint="Được dùng máy phân tích để soi bóng trong hay ngoài sân."
          checked={f.var}
          onChange={(v) => set({ var: v })}
        />
        <SwitchRow
          label="Camera máy chủ"
          hint="Được lấy hình từ camera ở các sân."
          checked={f.rtsp}
          onChange={(v) => set({ rtsp: v })}
        />
        {f.rtsp ? (
          <SourcePicker picked={f.rtspSources} onChange={(ids) => set({ rtspSources: ids })} />
        ) : null}
        <div className="lv-two" style={{ marginTop: 16 }}>
          <TextField
            fullWidth
            type="date"
            label="Hết hạn"
            value={f.expires}
            onChange={(e) => set({ expires: e.target.value })}
            helperText="Để trống là không hết hạn. Dùng được tới hết ngày này."
          />
          <TextField
            fullWidth
            label="Ghi chú"
            value={f.note}
            onChange={(e) => set({ note: e.target.value })}
          />
        </div>
      </DialogContent>
      <DialogActions>
        <Button variant="outlined" color="inherit" onClick={onClose}>
          Huỷ
        </Button>
        <Button variant="contained" disabled={isLoading} onClick={save}>
          {isLoading ? "Đang lưu…" : "Lưu"}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
LicenseDialog.propTypes = { row: PropTypes.object.isRequired, onClose: PropTypes.func.isRequired };

function LicenseRow({ row, onEdit }) {
  const [upsert, { isLoading }] = useUpsertStudioLicenseMutation();
  const [remove] = useDeleteStudioLicenseMutation();
  const st = licenseState(row);
  const name = userLabel(row.user);
  const toggle = async () => {
    try {
      await upsert({ userId: row.user._id, enabled: !row.enabled }).unwrap();
      toast.success(row.enabled ? `Đã tạm khoá ${name}` : `Đã mở lại cho ${name}`);
    } catch (e) {
      toast.error(errText(e, "Không lưu được"));
    }
  };
  const revoke = async () => {
    const ok = await confirmDialog({
      title: `Thu hồi bản quyền của ${name}?`,
      text: "Trong vòng 10 phút tài khoản này không mở được Pickletour Studio nữa, buổi đang phát không bị cắt. Các lựa chọn đã đặt sẽ mất. Muốn giữ lại thì dùng Tạm khoá.",
      confirm: "Thu hồi",
      danger: true,
    });
    if (!ok) return;
    try {
      await remove(row.user._id).unwrap();
      toast.success("Đã thu hồi bản quyền");
    } catch (e) {
      toast.error(errText(e, "Không thu hồi được"));
    }
  };
  const extras = [
    row.noWatermark ? "Bỏ logo" : "",
    row.var ? "Soi VAR" : "",
    row.rtsp ? (row.rtspSources?.length ? `${row.rtspSources.length} camera máy chủ` : "Mọi camera máy chủ") : "",
  ].filter(Boolean);
  return (
    <li className="kit-item lv-lic">
      <UserCell user={row.user}>
        {row.note ? <div className="kit-sub">Ghi chú: {row.note}</div> : null}
      </UserCell>
      <div>
        <div className="lv-tags" style={{ justifyContent: "flex-start" }}>
          <Tag tone={st.tone}>{st.label}</Tag>
          {extras.map((x) => (
            <Tag key={x}>{x}</Tag>
          ))}
        </div>
      </div>
      <div className="kit-sub">
        <div>{row.expiresAt ? `Hết hạn ${fmtDay(row.expiresAt)}` : "Không hết hạn"}</div>
        <div>
          {row.lastSeenAt
            ? `Mở ${fmtDateTime(row.lastSeenAt)}, ${[
                PLATFORM[row.lastPlatform] || row.lastPlatform,
                row.lastVersion ? `bản ${row.lastVersion}` : "",
              ]
                .filter(Boolean)
                .join(" ")}`
            : "Chưa mở Studio lần nào"}
        </div>
      </div>
      <div className="lv-do">
        <Button size="small" variant="outlined" color="inherit" onClick={() => onEdit(row)}>
          Sửa quyền
        </Button>
        <MoreMenu
          label={`Thao tác khác với ${name}`}
          items={[
            {
              label: row.enabled ? "Tạm khoá" : "Mở lại",
              icon: row.enabled ? "lock" : "lock_open",
              disabled: isLoading,
              onClick: toggle,
            },
            "-",
            { label: "Thu hồi bản quyền", icon: "delete", danger: true, onClick: revoke },
          ]}
        />
      </div>
    </li>
  );
}
LicenseRow.propTypes = { row: PropTypes.object.isRequired, onEdit: PropTypes.func.isRequired };

function LicensesTab({ granting, onCloseGrant, onOpenGrant }) {
  const { data, isError, error, refetch } = useGetStudioLicensesQuery();
  const [upsert, { isLoading: saving }] = useUpsertStudioLicenseMutation();
  const [updateSettings, { isLoading: savingSettings }] = useUpdateStudioSettingsMutation();
  const [editId, setEditId] = React.useState(null);
  const [keyword, setKeyword] = React.useState("");
  const [view, setView] = React.useState("all");
  const items = data?.items || [];
  const editRow = items.find((r) => r.user._id === editId);
  const off = items.filter((r) => licenseState(r).key === "off").length;
  const needle = keyword.trim().toLowerCase();
  const shown = items.filter((r) => {
    if (view !== "all" && licenseState(r).key !== view) return false;
    return `${r.user.name || ""} ${r.user.nickname || ""} ${userContact(r.user)} ${r.note || ""}`
      .toLowerCase()
      .includes(needle);
  });

  const grant = async (user) => {
    try {
      await upsert({ userId: user._id, enabled: true }).unwrap();
      toast.success(`Đã cấp quyền dùng Studio cho ${userLabel(user)}`);
      onCloseGrant();
      setEditId(user._id);
    } catch (e) {
      toast.error(errText(e, "Không cấp được quyền"));
    }
  };
  const setEnforce = async (enforce) => {
    const ok = await confirmDialog(
      enforce
        ? {
            title: "Chặn cả các bản Studio cũ?",
            text: "Tài khoản chưa có bản quyền sẽ không tạo được buổi phát Facebook và không soi VAR được từ mọi bản Studio. Chỉ nên bật khi đội phát đã cập nhật bản mới và đã được cấp quyền.",
            confirm: "Bật chặn",
          }
        : {
            title: "Thôi chặn các bản Studio cũ?",
            text: "Người dùng bản Studio cũ hơn 0.12 sẽ phát và soi VAR được dù chưa có bản quyền.",
            confirm: "Thôi chặn",
          }
    );
    if (!ok) return;
    try {
      await updateSettings({ enforce }).unwrap();
      toast.success("Đã lưu");
    } catch (e) {
      toast.error(errText(e, "Không lưu được"));
    }
  };

  let body;
  if (isError && !data) {
    body = (
      <div className="kit-card-body">
        <LoadError error={error} what="danh sách bản quyền" onRetry={refetch} />
      </div>
    );
  } else if (!data) body = <LoadingRows />;
  else if (!shown.length) {
    body = (
      <Empty
        icon={items.length ? "search_off" : "verified_user"}
        title={items.length ? "Không có tài khoản nào khớp" : "Chưa cấp bản quyền cho ai"}
        text={
          items.length
            ? "Thử gõ ngắn hơn hoặc chọn Tất cả."
            : "Tài khoản quản trị luôn dùng được Studio. Người khác phải được cấp ở đây."
        }
        action={
          items.length ? null : (
            <Button variant="outlined" onClick={onOpenGrant}>
              Cấp quyền cho tài khoản đầu tiên
            </Button>
          )
        }
      />
    );
  } else {
    body = (
      <ul className="kit-list">
        {shown.map((row) => (
          <LicenseRow key={row.user._id} row={row} onEdit={(r) => setEditId(r.user._id)} />
        ))}
      </ul>
    );
  }

  return (
    <>
      {data && !data.networkConfigured ? (
        <Alert severity="warning">
          Máy chủ chưa nối mạng Tailscale, nên quyền Camera máy chủ chỉ dùng được trên máy đã tự cài
          Tailscale.
        </Alert>
      ) : null}
      {items.length ? (
        <FilterBar
          onClear={
            needle || view !== "all"
              ? () => {
                  setKeyword("");
                  setView("all");
                }
              : undefined
          }
        >
          <SearchBox value={keyword} onChange={setKeyword} placeholder="Tìm tên, số điện thoại, email" />
          <Segments
            label="Lọc theo tình trạng"
            value={view}
            onChange={setView}
            options={[
              { value: "all", label: "Tất cả", count: items.length },
              { value: "on", label: "Dùng được", count: items.length - off },
              { value: "off", label: "Khoá hoặc hết hạn", count: off },
            ]}
          />
        </FilterBar>
      ) : null}
      <Section flush className="tl-card">
        {body}
      </Section>
      <Section title="Chặn các bản Studio cũ">
        <SwitchRow
          label="Chặn cả ở máy chủ"
          hint="Studio từ bản 0.12 tự khoá khi tài khoản chưa có bản quyền. Bản cũ hơn không tự khoá được, bật mục này thì máy chủ từ chối thay."
          checked={!!data?.enforce}
          disabled={savingSettings || !data}
          onChange={setEnforce}
        />
      </Section>

      {editRow ? (
        <LicenseDialog key={editRow.user._id} row={editRow} onClose={() => setEditId(null)} />
      ) : null}
      <Dialog open={granting} onClose={onCloseGrant} maxWidth="sm" fullWidth>
        <DialogTitle>Cấp quyền dùng Studio</DialogTitle>
        <DialogContent>
          <UserSearch
            label="Tìm tài khoản"
            actionLabel="Cấp quyền"
            onPick={grant}
            busy={saving}
            disabledIds={items.map((r) => r.user._id)}
          />
        </DialogContent>
        <DialogActions>
          <Button variant="outlined" color="inherit" onClick={onCloseGrant}>
            Đóng
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
}
LicensesTab.propTypes = {
  granting: PropTypes.bool,
  onCloseGrant: PropTypes.func.isRequired,
  onOpenGrant: PropTypes.func.isRequired,
};

function PageRow({ page, onShare, stats }) {
  const pageUrl =
    stats?.pageUrl || page.pageUrl || (page.pageId ? `https://www.facebook.com/${page.pageId}` : "");
  const fans = stats ? stats.fanCount : page.fanCount;
  const followers = stats ? stats.followersCount : page.followersCount;
  const [remove, { isLoading }] = useRemoveStudioPageShareMutation();
  const expired = page.expireAt && new Date(page.expireAt).getTime() < Date.now();
  const unshare = async (user) => {
    const ok = await confirmDialog({
      title: `Thu quyền của ${userLabel(user)}?`,
      text: `${userLabel(user)} sẽ không phát được lên trang ${page.pageName} nữa.`,
      confirm: "Thu quyền",
      danger: true,
    });
    if (!ok) return;
    try {
      await remove({ connectionId: page.id, userId: user._id }).unwrap();
      toast.success(`Đã thu quyền của ${userLabel(user)} trên ${page.pageName}`);
    } catch (e) {
      toast.error(errText(e, "Không thu được quyền"));
    }
  };
  const counts = [
    Number.isFinite(fans) ? `${fmtNumber(fans)} lượt thích` : "",
    Number.isFinite(followers) && followers !== fans ? `${fmtNumber(followers)} người theo dõi` : "",
  ].filter(Boolean);
  return (
    <li className="kit-item lv-row3">
      <div className="lv-user" style={{ alignItems: "flex-start" }}>
        <Avatar src={page.pagePicture || undefined} alt="" sx={{ width: 44, height: 44 }}>
          {String(page.pageName || "?").slice(0, 1)}
        </Avatar>
        <div>
          <div className="lv-name">{page.pageName}</div>
          <div className="kit-sub">
            {[
              `Kết nối bởi ${userLabel(page.owner)}`,
              userContact(page.owner),
              ...counts,
            ]
              .filter(Boolean)
              .join(", ")}
          </div>
          {!counts.length && stats !== undefined ? (
            <div className="kit-sub">
              Chưa lấy được số lượt thích, có thể kết nối Facebook đã hết hạn.
            </div>
          ) : null}
          <div className="kit-row" style={{ gap: 6, marginTop: 6 }}>
            <span className="kit-sub">
              {page.shares.length ? "Cũng được phát:" : "Chỉ người kết nối được phát"}
            </span>
            {page.shares.map((s) => (
              <span className="lv-share" key={s.user._id} title={s.user.phone || undefined}>
                {userLabel(s.user)}
                <button
                  type="button"
                  disabled={isLoading}
                  aria-label={`Thu quyền của ${userLabel(s.user)}`}
                  title="Thu quyền"
                  onClick={() => unshare(s.user)}
                >
                  <Icon>close</Icon>
                </button>
              </span>
            ))}
          </div>
        </div>
      </div>
      <div className="lv-tags">
        {expired ? <Tag tone="bad">Kết nối hết hạn</Tag> : null}
        <OutLink href={pageUrl}>Mở trang</OutLink>
      </div>
      <div className="lv-do">
        <Button size="small" variant="outlined" color="inherit" onClick={() => onShare(page)}>
          Chia sẻ
        </Button>
      </div>
    </li>
  );
}
PageRow.propTypes = {
  page: PropTypes.object.isRequired,
  onShare: PropTypes.func.isRequired,
  stats: PropTypes.object,
};

function PagesTab() {
  const [keyword, setKeyword] = React.useState("");
  const [applied, setApplied] = React.useState("");
  React.useEffect(() => {
    const t = setTimeout(() => setApplied(keyword.trim()), 350);
    return () => clearTimeout(t);
  }, [keyword]);
  const { data, isFetching, error, refetch } = useGetStudioPagesQuery(applied);
  const [addShare, { isLoading: adding }] = useAddStudioPageShareMutation();
  const [sharePageId, setSharePageId] = React.useState(null);
  const items = data?.items || [];
  const sharePage = items.find((p) => p.id === sharePageId) || null;
  // Số lượt thích: hỏi riêng sau khi có danh sách (Graph API chậm hơn danh sách).
  const [loadStats] = useGetStudioPageStatsMutation();
  const [statsMap, setStatsMap] = React.useState({});
  const idsKey = items.map((p) => p.id).join(",");
  React.useEffect(() => {
    if (!idsKey) return undefined;
    let alive = true;
    loadStats(idsKey.split(","))
      .unwrap()
      .then((r) => {
        if (alive) setStatsMap((m) => ({ ...m, ...(r?.stats || {}) }));
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [idsKey, loadStats]);

  const share = async (user) => {
    try {
      await addShare({ connectionId: sharePage.id, userId: user._id }).unwrap();
      toast.success(`${userLabel(user)} đã được phát trên ${sharePage.pageName}`);
    } catch (e) {
      toast.error(errText(e, "Không chia sẻ được"));
    }
  };

  let body;
  if (error && !data) {
    body = (
      <div className="kit-card-body">
        <LoadError error={error} what="danh sách trang" onRetry={refetch} />
      </div>
    );
  } else if (!data) body = <LoadingRows />;
  else if (!items.length) {
    body = (
      <Empty
        icon={applied ? "search_off" : "link_off"}
        title={applied ? "Không có trang nào khớp" : "Chưa ai kết nối trang Facebook"}
        text={
          applied
            ? "Thử gõ ngắn hơn."
            : "Trang hiện ở đây sau khi người dùng kết nối Facebook trên PickleTour hoặc trong Studio."
        }
      />
    );
  } else {
    body = (
      <ul className="kit-list" style={{ opacity: isFetching ? 0.6 : 1 }}>
        {items.map((p) => (
          <PageRow key={p.id} page={p} stats={statsMap[p.id]} onShare={(x) => setSharePageId(x.id)} />
        ))}
      </ul>
    );
  }

  return (
    <>
      <span className="kit-sub">
        Người được chia sẻ thấy trang đó trong Studio và tự phát được, không cần đăng nhập Facebook của người
        kết nối. Họ không gỡ được kết nối và không thấy mã của trang.
      </span>
      <FilterBar>
        <SearchBox value={keyword} onChange={setKeyword} placeholder="Tìm tên trang hoặc người kết nối" />
      </FilterBar>
      <Section flush className="tl-card">
        {body}
      </Section>
      <Dialog open={!!sharePage} onClose={() => setSharePageId(null)} maxWidth="sm" fullWidth>
        <DialogTitle>Chia sẻ trang {sharePage?.pageName}</DialogTitle>
        <DialogContent>
          {sharePage ? (
            <UserSearch
              label="Ai được phát trên trang này"
              actionLabel="Chia sẻ"
              onPick={share}
              busy={adding}
              disabledIds={[sharePage.owner?._id, ...sharePage.shares.map((s) => s.user._id)].filter(Boolean)}
            />
          ) : null}
        </DialogContent>
        <DialogActions>
          <Button variant="outlined" color="inherit" onClick={() => setSharePageId(null)}>
            Xong
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
}

export default function StudioLicensesPage() {
  const [tab, setTab] = React.useState("licenses");
  const [granting, setGranting] = React.useState(false);
  return (
    <DashboardLayout>
      <DashboardNavbar />
      <PageTop
        desc="Ai được dùng Pickletour Studio, và ai được phát lên trang Facebook của người khác."
        actions={
          tab === "licenses" ? (
            <Button variant="contained" startIcon={<Icon>person_add</Icon>} onClick={() => setGranting(true)}>
              Cấp quyền
            </Button>
          ) : null
        }
      />
      <div className="kit-stack">
        <div>
          <Segments
            label="Chọn phần cần xem"
            value={tab}
            onChange={setTab}
            options={[
              { value: "licenses", label: "Quyền dùng Studio" },
              { value: "pages", label: "Chia sẻ trang Facebook" },
            ]}
          />
        </div>
        {tab === "licenses" ? (
          <LicensesTab
            granting={granting}
            onCloseGrant={() => setGranting(false)}
            onOpenGrant={() => setGranting(true)}
          />
        ) : (
          <PagesTab />
        )}
      </div>
      <Footer />
    </DashboardLayout>
  );
}
