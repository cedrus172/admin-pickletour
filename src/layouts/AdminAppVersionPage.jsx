// Phiên bản app: bản mới nhất, chặn bản cũ, và ai đang dùng bản nào
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "react-toastify";

import {
  Alert,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  MenuItem,
  TextField,
} from "dreamspos/ui";
import { DataGrid } from "dreamspos/ui/DataGrid";
import {
  Empty,
  Facts,
  FilterBar,
  Fold,
  PageTop,
  Pick,
  SearchBox,
  Section,
  Segments,
  Stats,
  Tag,
  confirmDialog,
  fmtDateTime,
  fmtNumber,
  fmtRelative,
} from "dreamspos/kit";
import DashboardLayout from "examples/LayoutContainers/DashboardLayout";
import DashboardNavbar from "examples/Navbars/DashboardNavbar";
import Footer from "examples/Footer";
import { useGetAppVersionQuery, useUpsertAppVersionMutation } from "slices/versionApiSlice";
import { useGetVersionStatsQuery, useGetUsersVersionQuery } from "slices/adminVersionsApiSlice";
import { Lb, Bars, LoadError, errText } from "./settings/parts";

const PLATFORMS = [
  { value: "all", label: "Dùng chung" },
  { value: "ios", label: "iPhone, iPad" },
  { value: "android", label: "Android" },
];
const OS = { ios: "iOS", android: "Android" };
const STATUS = {
  blocked: { label: "Bản bị khoá", tone: "bad" },
  force: { label: "Bị chặn", tone: "bad" },
  soft: { label: "Bản cũ", tone: "warn" },
  ok: { label: "Mới nhất", tone: "good" },
};
const EMPTY_FORM = {
  latestVersion: "",
  latestBuild: "",
  minSupportedBuild: "",
  storeUrl: "",
  percentage: 100,
  cohortKey: "deviceId",
  blocked: "",
  changelog: "",
};

function parseBlocked(s) {
  if (!s) return [];
  return String(s)
    .split(/[,\s]+/)
    .map((x) => parseInt(x, 10))
    .filter((n) => Number.isFinite(n));
}

const digits = (s) => s.replace(/\D+/g, "");

export default function AdminAppVersionPage() {
  const [tab, setTab] = useState("all"); // all | ios | android

  const allQ = useGetAppVersionQuery(undefined);
  const iosQ = useGetAppVersionQuery("ios");
  const androidQ = useGetAppVersionQuery("android");
  const q = { all: allQ, ios: iosQ, android: androidQ }[tab];
  const [save, saveState] = useUpsertAppVersionMutation();

  /* ── Người dùng theo phiên bản ── */
  const [filterType, setFilterType] = useState("all"); // all | soft | force
  const [typing, setTyping] = useState("");
  const [searchText, setSearchText] = useState("");
  const [limit, setLimit] = useState(50);
  const [includeDevices, setIncludeDevices] = useState(true);
  useEffect(() => {
    const t = setTimeout(() => setSearchText(typing), 300);
    return () => clearTimeout(t);
  }, [typing]);

  const platform = tab === "all" ? "" : tab;
  const statsQ = useGetVersionStatsQuery({ platform });
  const usersQ = useGetUsersVersionQuery({
    platform,
    type: filterType,
    q: searchText,
    limit,
    includeDevices,
  });
  const users = usersQ.currentData?.rows ?? [];
  const running = usersQ.currentData?.config;

  /* ── Biểu mẫu ── */
  const [form, setForm] = useState(EMPTY_FORM);
  const [dirty, setDirty] = useState(false);
  const touched = useRef(false); // đã sửa phần trăm hoặc danh sách khoá
  const set = (key, value) => {
    if (["percentage", "cohortKey", "blocked"].includes(key)) touched.current = true;
    setDirty(true);
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  useEffect(() => {
    const d = q?.data;
    touched.current = false;
    setDirty(false);
    if (!d) {
      setForm(EMPTY_FORM);
      return;
    }
    setForm({
      latestVersion: d.latestVersion ?? "",
      latestBuild: String(d.latestBuild ?? ""),
      minSupportedBuild: String(d.minSupportedBuild ?? ""),
      storeUrl: d.storeUrl ?? "",
      percentage: d.rollout?.percentage ?? 100,
      cohortKey: d.rollout?.cohortKey ?? "deviceId",
      blocked: (d.blockedBuilds || []).join(", "),
      changelog: d.changelog ?? "",
    });
  }, [q?.data]);

  // Máy chủ không trả phần trăm và danh sách bản bị khoá ở /app/version, chỉ trả kèm danh sách
  // người dùng. Lấy từ đó, nếu không lần lưu sau sẽ xoá mất hai giá trị đang chạy.
  const hidden = Boolean(q?.data) && !q.data.rollout && !q.data.blockedBuilds;
  const runningKey = running ? JSON.stringify([running.rollout, running.blockedBuilds]) : "";
  useEffect(() => {
    if (!hidden || !runningKey || touched.current) return;
    const [rollout, builds] = JSON.parse(runningKey);
    setForm((prev) => ({
      ...prev,
      percentage: rollout?.percentage ?? 100,
      cohortKey: rollout?.cohortKey ?? "deviceId",
      blocked: (builds || []).join(", "),
    }));
  }, [hidden, runningKey, q?.data]);

  const latest = Number(form.latestBuild);
  const min = Number(form.minSupportedBuild);
  const minTooHigh = Number.isFinite(latest) && Number.isFinite(min) && min > latest;
  const platformName = PLATFORMS.find((p) => p.value === tab).label;

  const saveName = tab === "all" ? "dùng chung" : platformName;

  const changeTab = async (next) => {
    if (next === tab) return;
    if (
      dirty &&
      !(await confirmDialog({
        title: "Bỏ thay đổi chưa lưu?",
        text: `Cấu hình ${saveName} đang sửa dở sẽ mất.`,
        confirm: "Bỏ thay đổi",
        danger: true,
      }))
    )
      return;
    setTab(next);
  };

  const onSave = async () => {
    const body = {
      platform: tab,
      latestVersion: (form.latestVersion || "").trim(),
      latestBuild: Number(form.latestBuild),
      minSupportedBuild: Number(form.minSupportedBuild),
      storeUrl: (form.storeUrl || "").trim(),
      rollout: { percentage: Number(form.percentage), cohortKey: form.cohortKey },
      blockedBuilds: parseBlocked(form.blocked),
      changelog: form.changelog,
    };
    if (!body.latestVersion) return toast.error("Chưa nhập phiên bản mới nhất.");
    if (!Number.isFinite(body.latestBuild)) return toast.error("Số bản dựng phải là số.");
    if (!Number.isFinite(body.minSupportedBuild))
      return toast.error("Số bản dựng thấp nhất phải là số.");
    if (body.rollout.percentage < 0 || body.rollout.percentage > 100)
      return toast.error("Phần trăm áp dụng phải từ 0 đến 100.");

    const before = Number(q?.data?.minSupportedBuild) || 0;
    const newlyLocked = body.blockedBuilds.filter(
      (b) => !(running?.blockedBuilds || q?.data?.blockedBuilds || []).includes(b)
    );
    if (body.minSupportedBuild > before || newlyLocked.length) {
      const items = [];
      if (body.minSupportedBuild > before)
        items.push(`App có số bản dựng dưới ${body.minSupportedBuild} phải cập nhật mới dùng tiếp.`);
      if (newlyLocked.length) items.push(`Khoá hẳn bản dựng ${newlyLocked.join(", ")}.`);
      const yes = await confirmDialog({
        title: "Chặn thêm bản app cũ?",
        text: "Người đang dùng các bản này sẽ thấy màn hình yêu cầu cập nhật ngay. Bỏ chặn được bằng cách sửa lại và lưu.",
        items,
        confirm: "Lưu và chặn",
        danger: true,
      });
      if (!yes) return undefined;
    }

    try {
      await save(body).unwrap();
      toast.success(`Đã lưu cấu hình ${saveName}.`);
      setDirty(false);
      touched.current = false;
      q?.refetch?.();
      statsQ.refetch?.();
      usersQ.refetch?.();
    } catch (e) {
      toast.error(errText(e, "Chưa lưu được. Kiểm tra lại các ô rồi thử lại."));
    }
    return undefined;
  };

  const reload = async () => {
    if (
      dirty &&
      !(await confirmDialog({
        title: "Tải lại và bỏ thay đổi chưa lưu?",
        confirm: "Bỏ thay đổi",
        danger: true,
      }))
    )
      return;
    const d = await q.refetch();
    if (d.error && d.error.status !== 404) toast.error("Chưa tải lại được cấu hình.");
    else if (d.data) {
      touched.current = false;
      setDirty(false);
      setForm((prev) => ({
        ...prev,
        latestVersion: d.data.latestVersion ?? "",
        latestBuild: String(d.data.latestBuild ?? ""),
        minSupportedBuild: String(d.data.minSupportedBuild ?? ""),
        storeUrl: d.data.storeUrl ?? "",
        percentage: running?.rollout?.percentage ?? d.data.rollout?.percentage ?? 100,
        cohortKey: running?.rollout?.cohortKey ?? d.data.rollout?.cohortKey ?? "deviceId",
        blocked: (running?.blockedBuilds ?? d.data.blockedBuilds ?? []).join(", "),
        changelog: d.data.changelog ?? "",
      }));
      toast.info("Đã tải lại cấu hình.");
    }
  };

  const [viewing, setViewing] = useState(null);
  const columns = useMemo(
    () => [
      {
        field: "userName",
        headerName: "Người dùng",
        flex: 1.4,
        minWidth: 180,
        renderCell: ({ row }) => (
          <span className="ht-two">
            <strong>{row.userName || "Tài khoản đã xoá"}</strong>
            <small>{row.userEmail || "Không có email"}</small>
          </span>
        ),
      },
      {
        field: "status",
        headerName: "Trạng thái",
        width: 140,
        renderCell: ({ row }) => {
          const s = STATUS[row.status] || STATUS.ok;
          return (
            <Tag
              tone={s.tone}
              title={row.behindBy > 0 ? `Kém bản mới nhất ${row.behindBy} số` : undefined}
            >
              {row.status === "soft" && row.behindBy > 0 ? `Bản cũ, kém ${row.behindBy}` : s.label}
            </Tag>
          );
        },
      },
      {
        field: "newestBuild",
        headerName: "Bản đang dùng",
        width: 135,
        renderCell: ({ row }) => (
          <span className="ht-two">
            <strong className="kit-num">
              {row.newestAppVersion || "Chưa rõ"} ({row.newestBuild ?? 0})
            </strong>
            <small>{OS[row.newestPlatform] || "Chưa rõ hệ máy"}</small>
          </span>
        ),
      },
      {
        field: "newestModelName",
        headerName: "Máy",
        flex: 1.1,
        minWidth: 160,
        renderCell: ({ row }) => (
          <span className="ht-two">
            <strong>{row.newestModelName || "Chưa rõ"}</strong>
            <small>{[row.newestBrand, row.newestModelId].filter(Boolean).join(", ")}</small>
          </span>
        ),
      },
      {
        field: "deviceCount",
        headerName: "Số máy",
        width: 125,
        renderCell: ({ row }) => (
          <span className="ht-two">
            <strong className="kit-num">
              <Lb>Số máy</Lb>
              {row.deviceCount ?? 0}
            </strong>
            <small>
              {[row.iosCount && `${row.iosCount} iOS`, row.androidCount && `${row.androidCount} Android`]
                .filter(Boolean)
                .join(", ")}
            </small>
          </span>
        ),
      },
      {
        field: "hasPush",
        headerName: "Nhận thông báo",
        width: 125,
        renderCell: ({ value }) => (
          <span>
            <Lb>Nhận thông báo</Lb>
            {value ? "Có" : "Không"}
          </span>
        ),
      },
      {
        field: "lastSeenAt",
        headerName: "Mở app lần cuối",
        width: 140,
        renderCell: ({ value }) => (
          <span title={fmtDateTime(value)}>
            <Lb>Mở app</Lb>
            {fmtRelative(value)}
          </span>
        ),
      },
      {
        field: "actions",
        headerName: "",
        width: 100,
        align: "right",
        sortable: false,
        renderCell: ({ row }) => (
          <button type="button" className="kit-link" onClick={() => setViewing(row)}>
            Xem máy
          </button>
        ),
      },
    ],
    []
  );

  const sum = statsQ.data?.summary || {};
  const num = (v) => (statsQ.isLoading ? "…" : fmtNumber(v));
  const notSet = q?.error?.status === 404;
  const filtering = filterType !== "all" || typing !== "";

  return (
    <DashboardLayout>
      <DashboardNavbar />
      <PageTop
        desc="Báo người dùng có bản mới và chặn các bản quá cũ. App kiểm tra mỗi lần mở."
        actions={
          <Button
            variant="outlined"
            color="inherit"
            onClick={() => {
              statsQ.refetch();
              usersQ.refetch();
              reload();
            }}
            disabled={q.isFetching}
          >
            Tải lại
          </Button>
        }
      />
      <div className="kit-stack ht">
        <Segments label="Hệ máy" value={tab} onChange={changeTab} options={PLATFORMS} />

        <Section
          title={tab === "all" ? "Cấu hình dùng chung" : `Cấu hình ${platformName}`}
          desc={
            tab === "all"
              ? "Áp dụng cho hệ máy chưa có cấu hình riêng."
              : "Chưa lưu riêng cho hệ máy này thì các ô đang hiện số của cấu hình dùng chung."
          }
          actions={dirty ? <Tag tone="warn">Chưa lưu</Tag> : null}
        >
          {q.error && !notSet ? (
            <Alert severity="error">
              Không tải được cấu hình đang chạy. {errText(q.error)} Đừng lưu khi các ô còn trống.
            </Alert>
          ) : null}
          {notSet ? (
            <Alert severity="info">
              Chưa có cấu hình nào nên app chưa kiểm tra phiên bản. Điền các ô dưới đây rồi lưu.
            </Alert>
          ) : null}
          {minTooHigh ? (
            <Alert severity="warning">
              Bản thấp nhất được dùng đang cao hơn bản mới nhất. Lưu như vậy thì cả bản mới nhất cũng
              bị chặn.
            </Alert>
          ) : null}
          {hidden && usersQ.isError ? (
            <Alert severity="warning">
              Không đọc được phần trăm áp dụng và các bản đang bị khoá. Lưu lúc này sẽ thay bằng giá trị
              trong hai ô đó.
            </Alert>
          ) : null}
          <div className="ht-form">
            <TextField
              fullWidth
              label="Phiên bản mới nhất"
              value={form.latestVersion}
              placeholder="1.1.24"
              onChange={(e) => set("latestVersion", e.target.value)}
              helperText="Số người dùng nhìn thấy."
            />
            <TextField
              fullWidth
              label="Số bản dựng mới nhất"
              value={form.latestBuild}
              inputProps={{ inputMode: "numeric" }}
              onChange={(e) => set("latestBuild", digits(e.target.value))}
              helperText="App có số nhỏ hơn được mời cập nhật nhưng vẫn dùng được."
            />
            <TextField
              fullWidth
              label="Số bản dựng thấp nhất được dùng"
              value={form.minSupportedBuild}
              error={minTooHigh}
              inputProps={{ inputMode: "numeric" }}
              onChange={(e) => set("minSupportedBuild", digits(e.target.value))}
              helperText="App có số nhỏ hơn bị chặn, phải cập nhật mới vào được."
            />
            <TextField
              fullWidth
              label="Đường dẫn tải app"
              value={form.storeUrl}
              placeholder="https://apps.apple.com/…"
              onChange={(e) => set("storeUrl", e.target.value)}
              helperText="Nút Cập nhật trong app mở trang này."
            />
            <TextField
              fullWidth
              label="Khoá riêng các bản dựng"
              value={form.blocked}
              placeholder="101, 102, 103"
              onChange={(e) => set("blocked", e.target.value)}
              helperText="Dùng khi một bản bị lỗi nặng. Ngăn bằng dấu phẩy."
            />
            <div className="ht-form">
              <TextField
                fullWidth
                type="number"
                label="Chặn bản cũ ở"
                value={form.percentage}
                inputProps={{ min: 0, max: 100 }}
                InputProps={{ endAdornment: "%" }}
                onChange={(e) => {
                  const n = Number(e.target.value);
                  if (Number.isFinite(n)) set("percentage", n);
                }}
                helperText="Để dưới 100 để chặn dần, tránh dồn người cùng lúc."
              />
              <TextField
                select
                fullWidth
                label="Tính theo"
                value={form.cohortKey}
                onChange={(e) => set("cohortKey", e.target.value)}
              >
                <MenuItem value="deviceId">Máy</MenuItem>
                <MenuItem value="userId">Tài khoản</MenuItem>
              </TextField>
            </div>
            <div className="ht-wide">
              <TextField
                fullWidth
                multiline
                minRows={3}
                label="Có gì mới"
                value={form.changelog}
                onChange={(e) => set("changelog", e.target.value)}
                helperText="Hiện trong lời mời cập nhật."
              />
            </div>
          </div>
          <div className="kit-row ht-end">
            <Button variant="contained" onClick={onSave} disabled={saveState.isLoading}>
              {saveState.isLoading ? "Đang lưu…" : `Lưu cấu hình ${saveName}`}
            </Button>
          </div>
          <Fold title="Số bản dựng lấy ở đâu">
            <p className="kit-sub">
              iOS: <code>ios.buildNumber</code>. Android: <code>android.versionCode</code>. App gửi số này
              kèm mỗi yêu cầu (<code>X-Build</code>), máy chủ so với số thấp nhất và trả mã 426 khi chặn.
            </p>
          </Fold>
        </Section>

        {statsQ.isError ? (
          <Section title="Thống kê phiên bản">
            <LoadError title="Chưa tải được thống kê" error={statsQ.error} onRetry={statsQ.refetch} />
          </Section>
        ) : (
          <>
            <Stats
              items={[
                {
                  label: "Người dùng",
                  value: num(sum.uniqueUsersCount),
                  note: `${num(sum.totalDevices)} máy`,
                  onClick: () => setFilterType("all"),
                  active: filterType === "all",
                },
                {
                  label: "Máy dùng bản cũ",
                  value: num(sum.behind),
                  tone: sum.behind > 0 ? "warn" : undefined,
                  note: "Vẫn dùng được",
                  onClick: () => setFilterType("soft"),
                  active: filterType === "soft",
                },
                {
                  label: "Máy bị chặn",
                  value: num(sum.force),
                  tone: sum.force > 0 ? "bad" : undefined,
                  note: "Phải cập nhật",
                  onClick: () => setFilterType("force"),
                  active: filterType === "force",
                },
                {
                  label: "Theo hệ máy",
                  value: `${num(statsQ.data?.platformBreakdown?.ios)} / ${num(
                    statsQ.data?.platformBreakdown?.android
                  )}`,
                  note: "iOS / Android",
                },
              ]}
            />
            <div className="kit-cols">
              <Section title="Phiên bản đang dùng nhiều">
                <Bars
                  items={(statsQ.data?.topAppVersions ?? []).map((v) => ({
                    label: v.appVersion,
                    value: v.count,
                    text: `${fmtNumber(v.count)} máy`,
                  }))}
                />
              </Section>
              <Section title="Bản dựng đang dùng nhiều">
                <Bars
                  items={(statsQ.data?.topBuilds ?? []).map((b) => ({
                    label: `Bản dựng ${b.buildNumber}`,
                    value: b.count,
                    text: `${fmtNumber(b.count)} máy`,
                  }))}
                />
              </Section>
            </div>
          </>
        )}

        <Section title="Người dùng theo phiên bản" flush>
          <div className="ht-bar">
            <FilterBar
              onClear={
                filtering
                  ? () => {
                      setFilterType("all");
                      setTyping("");
                    }
                  : null
              }
              end={
                <label className="ht-tick" htmlFor="av-devices">
                  <input
                    id="av-devices"
                    type="checkbox"
                    checked={includeDevices}
                    onChange={(e) => setIncludeDevices(e.target.checked)}
                  />
                  Kèm danh sách máy
                </label>
              }
            >
              <SearchBox
                value={typing}
                onChange={setTyping}
                placeholder="Tên, email, máy hoặc phiên bản"
              />
              <Pick
                label="Trạng thái"
                value={filterType}
                onChange={setFilterType}
                options={[
                  { value: "all", label: "Tất cả" },
                  { value: "soft", label: "Bản cũ" },
                  { value: "force", label: "Bị chặn" },
                ]}
              />
              <Pick
                label="Lấy"
                value={limit}
                onChange={setLimit}
                options={[50, 100, 200, 500, 1000, 5000].map((n) => ({
                  value: n,
                  label: `${n.toLocaleString("vi-VN")} người`,
                }))}
              />
            </FilterBar>
          </div>
          {usersQ.isError && usersQ.error?.status === 404 ? (
            <Empty
              icon="phonelink_setup"
              title="Chưa có cấu hình phiên bản"
              text="Lưu cấu hình ở trên thì hệ thống mới so được ai đang dùng bản cũ."
            />
          ) : usersQ.isError ? (
            <LoadError
              title="Chưa tải được danh sách người dùng"
              error={usersQ.error}
              onRetry={usersQ.refetch}
              busy={usersQ.isFetching}
            />
          ) : !users.length && !usersQ.isFetching ? (
            <Empty
              title={filtering ? "Không có ai khớp bộ lọc" : "Chưa có ai mở app"}
              text={filtering ? "Đổi trạng thái hoặc xoá chữ đang tìm." : undefined}
            />
          ) : (
            <DataGrid
              className="ht-grid"
              autoHeight
              rows={users}
              getRowId={(r) => r.userId || r.userEmail || `${r.userName}-${r.lastSeenAt}`}
              columns={columns}
              loading={usersQ.isFetching}
              pageSizeOptions={[10, 25, 50, 100]}
              initialState={{
                pagination: { paginationModel: { pageSize: 25, page: 0 } },
                sorting: {
                  sortModel: [
                    { field: "status", sort: "asc" },
                    { field: "lastSeenAt", sort: "desc" },
                  ],
                },
              }}
            />
          )}
        </Section>
      </div>

      <Dialog open={Boolean(viewing)} onClose={() => setViewing(null)} maxWidth="sm" fullWidth>
        <DialogTitle>Máy của {viewing?.userName || "người dùng"}</DialogTitle>
        <DialogContent className="ht">
          {viewing?.devices?.length ? (
            <div className="ht-boxes">
              {viewing.devices.map((d) => (
                <div className="ht-box" key={`${d.deviceId}-${d.platform}`}>
                  <header>
                    <strong>{d.deviceModelName || d.deviceModel || "Máy chưa rõ tên"}</strong>
                    <Tag>{OS[d.platform] || d.platform}</Tag>
                  </header>
                  <Facts
                    rows={[
                      ["Phiên bản", `${d.appVersion || "0.0.0"} (${d.buildNumber ?? 0})`],
                      ["Hãng", d.deviceBrand || "Chưa rõ"],
                      ["Nhận thông báo", d.pushToken ? "Có" : "Không"],
                      ["Mở app lần đầu", fmtDateTime(d.firstSeenAt)],
                      ["Mở app lần cuối", fmtDateTime(d.lastSeenAt)],
                    ]}
                  />
                  <Fold title="Mã máy">
                    <p className="ht-mono">{d.deviceId || "Không có"}</p>
                    <p className="kit-sub">Mã kiểu máy: {d.deviceModelId || "không có"}</p>
                  </Fold>
                </div>
              ))}
            </div>
          ) : (
            <Empty
              icon="phonelink_off"
              title="Chưa tải danh sách máy"
              text="Đánh dấu “Kèm danh sách máy” ở thanh lọc rồi mở lại."
            />
          )}
        </DialogContent>
        <DialogActions>
          <Button variant="outlined" color="inherit" onClick={() => setViewing(null)}>
            Đóng
          </Button>
        </DialogActions>
      </Dialog>
      <Footer />
    </DashboardLayout>
  );
}
