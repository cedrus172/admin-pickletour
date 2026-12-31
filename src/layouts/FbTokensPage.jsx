/* eslint-disable react/prop-types */
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "react-toastify";
import {
  Alert,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  LinearProgress,
  Pagination,
} from "dreamspos/ui";
import {
  Empty,
  Facts,
  FilterBar,
  MoreMenu,
  PageTop,
  Pick,
  SearchBox,
  Section,
  Stats,
  Tag,
  confirmDialog,
  fmtDateTime,
  fmtRelative,
} from "dreamspos/kit";
import {
  useListFbTokensQuery,
  useCheckOneFbTokenMutation,
  useCheckAllFbTokensMutation,
  useMarkNeedsReauthMutation,
  useClearBusyFlagMutation,
  useDisableFbTokenMutation,
  useEnableFbTokenMutation,
} from "slices/fbTokensApiSlice";
import DashboardLayout from "examples/LayoutContainers/DashboardLayout";
import DashboardNavbar from "examples/Navbars/DashboardNavbar";
import Footer from "examples/Footer";
import {
  FB_LINK_STATUS,
  fbLink,
  Health,
  LoadError,
  LoadingRows,
  copyText,
  errText,
  viFb,
} from "./liveShared";

const PAGE_SIZE = 25;
const NONE = { busy: "", status: "", enabled: "" };
const codeOf = (row) => row?.computed?.code || "UNKNOWN";
const isNever = (row) => Boolean(row?.computed?.hasNever ?? row?.pageTokenIsNever);
const isBroken = (row) => ["bad", "warn"].includes(fbLink(codeOf(row)).tone);
// Trang hỏng lên trước, trang đang tắt xuống cuối
const rank = (row) => {
  if (row.disabled) return 3;
  const { tone } = fbLink(codeOf(row));
  return { bad: 0, warn: 1 }[tone] ?? 2;
};

function expireText(row) {
  if (isNever(row)) return "Không hết hạn";
  const at = row.pageTokenExpiresAt;
  if (!at) return "Chưa rõ hạn";
  return new Date(at) < new Date() ? `Hết hạn ${fmtRelative(at)}` : `Hết hạn ${fmtDateTime(at)}`;
}

function Row({ row, busy, onCheck, actions }) {
  const code = codeOf(row);
  const st = fbLink(code);
  const name = row.pageName || "Trang chưa có tên";
  return (
    <li className="kit-item lv-row4" style={row.disabled ? { opacity: 0.7 } : undefined}>
      <div>
        <a
          className="kit-item-name"
          href={`https://facebook.com/${row.pageId}`}
          target="_blank"
          rel="noopener noreferrer"
        >
          {name}
        </a>
        {row.category ? <div className="kit-sub">{row.category}</div> : null}
      </div>
      <div>
        <div className="lv-tags">
          <Tag tone={st.tone}>{st.label}</Tag>
          {row.disabled && code !== "DISABLED" ? <Tag>Đang tắt</Tag> : null}
          {row.isBusy ? <Tag tone="info">Đang bận phát</Tag> : null}
        </div>
        {row.lastError ? <div className="lv-err">{viFb(row.lastError)}</div> : null}
        {st.fix ? <div className="kit-sub">{st.fix}</div> : null}
      </div>
      <div className="kit-sub">
        <div>{expireText(row)}</div>
        <div>
          {row.lastCheckedAt ? `Kiểm tra ${fmtRelative(row.lastCheckedAt)}` : "Chưa kiểm tra lần nào"}
        </div>
      </div>
      <div className="lv-do">
        <Button
          size="small"
          variant="outlined"
          color="inherit"
          disabled={busy}
          onClick={() => onCheck(row)}
        >
          Kiểm tra
        </Button>
        <MoreMenu label={`Thao tác khác với ${name}`} items={actions(row)} />
      </div>
    </li>
  );
}

function CheckResult({ dlg, onClose, onAgain }) {
  const { row, res, loading } = dlg;
  const st = fbLink(res?.status?.code || "UNKNOWN");
  const problems = res?.status?.problems || [];
  const hints = res?.status?.hints || [];
  const can = (r) => (r?.ok ? <Tag tone="good">Được</Tag> : <Tag tone="bad">Không được</Tag>);
  let body;
  if (loading) {
    body = (
      <>
        <p>Đang hỏi Facebook…</p>
        <LinearProgress />
      </>
    );
  } else if (!res) {
    body = <Alert severity="warning">Chưa có kết quả.</Alert>;
  } else if (res.error) {
    body = <Alert severity="error">Chưa kiểm tra được. {viFb(res.error)}</Alert>;
  } else {
    body = (
      <div className="kit-stack">
        <Health
          tone={st.tone === "default" ? "info" : st.tone}
          title={st.label}
          text={st.fix || (res.ok ? "Trang sẵn sàng phát trực tiếp." : "")}
        />
        <Facts
          rows={[
            ["Đọc thông tin trang", can(res.canRead)],
            ["Phát trực tiếp", can(res.canLive)],
            res.dbgPage
              ? ["Mã kết nối", res.dbgPage.is_valid ? "Còn dùng được" : "Không còn dùng được"]
              : null,
            res.dbgPage
              ? [
                  "Hết hạn",
                  res.dbgPage.expires_at
                    ? fmtDateTime(res.dbgPage.expires_at * 1000)
                    : "Không hết hạn hoặc chưa rõ",
                ]
              : null,
          ]}
        />
        {problems.length || hints.length ? (
          <ul className="lv-notes">
            {[...new Set([...problems, ...hints].map(viFb))].map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
        ) : null}
      </div>
    );
  }
  return (
    <Dialog open={dlg.open} onClose={onClose} fullWidth maxWidth="sm">
      <DialogTitle>Kiểm tra kết nối: {row?.pageName || row?.pageId}</DialogTitle>
      <DialogContent>{body}</DialogContent>
      <DialogActions>
        {row?._id ? (
          <Button variant="outlined" color="inherit" disabled={loading} onClick={() => onAgain(row)}>
            Kiểm tra lại
          </Button>
        ) : null}
        <Button variant="contained" onClick={onClose}>
          Đóng
        </Button>
      </DialogActions>
    </Dialog>
  );
}

function PageDetail({ row, onClose }) {
  return (
    <Dialog open={Boolean(row)} onClose={onClose} fullWidth maxWidth="sm">
      <DialogTitle>{row?.pageName || "Trang chưa có tên"}</DialogTitle>
      <DialogContent>
        {row ? (
          <Facts
            rows={[
              ["Mã trang", row.pageId],
              ["Mã trạng thái", codeOf(row)],
              ["Nhóm nội dung", row.category || "Chưa rõ"],
              ["Mã kết nối của trang", expireText(row)],
              ["Tài khoản quản lý hết hạn", fmtDateTime(row.longUserExpiresAt, "Chưa rõ")],
              ["Kiểm tra lần cuối", fmtDateTime(row.lastCheckedAt, "Chưa kiểm tra")],
              ["Lỗi gần nhất", viFb(row.lastError) || "Không có"],
              ["Việc tài khoản được làm trên trang", (row.tasks || []).join(", ") || "Chưa rõ"],
            ]}
          />
        ) : null}
      </DialogContent>
      <DialogActions>
        <Button variant="outlined" color="inherit" onClick={() => copyText(row?.pageId)}>
          Chép mã trang
        </Button>
        <Button variant="contained" onClick={onClose}>
          Đóng
        </Button>
      </DialogActions>
    </Dialog>
  );
}

const CLOSED = { open: false, row: null, res: null, loading: false };

export default function FbTokensPage() {
  const [input, setInput] = useState("");
  const [q, setQ] = useState("");
  const [filters, setFilters] = useState(NONE);
  const [onlyBroken, setOnlyBroken] = useState(false);
  const [page, setPage] = useState(1);
  const [dlg, setDlg] = useState(CLOSED);
  const [detail, setDetail] = useState(null);

  useEffect(() => {
    const id = setTimeout(() => setQ(input.trim()), 300);
    return () => clearTimeout(id);
  }, [input]);
  useEffect(() => setPage(1), [q, filters, onlyBroken]);

  const { data, isFetching, error, refetch } = useListFbTokensQuery({ q, ...filters });
  const [checkOne, { isLoading: checkingOne }] = useCheckOneFbTokenMutation();
  const [checkAll, { isLoading: checkingAll }] = useCheckAllFbTokensMutation();
  const [markReauth] = useMarkNeedsReauthMutation();
  const [clearBusy] = useClearBusyFlagMutation();
  const [disablePage, { isLoading: disabling }] = useDisableFbTokenMutation();
  const [enablePage, { isLoading: enabling }] = useEnableFbTokenMutation();

  const rows = data?.rows || [];
  const busy = checkingOne || checkingAll || disabling || enabling;
  const filtering = Boolean(input || onlyBroken || filters.busy || filters.status || filters.enabled);
  const broken = rows.filter((r) => !r.disabled && isBroken(r));
  const shown = [...(onlyBroken ? broken : rows)].sort((a, b) => rank(a) - rank(b));
  const totalPages = Math.max(1, Math.ceil(shown.length / PAGE_SIZE));
  const at = Math.min(page, totalPages);
  const view = shown.slice((at - 1) * PAGE_SIZE, at * PAGE_SIZE);
  const clear = () => {
    setInput("");
    setFilters(NONE);
    setOnlyBroken(false);
  };

  const run = async (call, done, fail) => {
    try {
      await call().unwrap();
      toast.success(done);
      refetch();
    } catch (e) {
      toast.error(viFb(errText(e, fail)));
    }
  };

  const handleCheck = async (row) => {
    setDlg({ open: true, row, res: null, loading: true });
    try {
      const res = await checkOne(row._id).unwrap();
      setDlg((s) => ({ ...s, res, loading: false }));
      refetch();
    } catch (e) {
      setDlg((s) => ({ ...s, res: { ok: false, error: errText(e, String(e)) }, loading: false }));
    }
  };

  const handleCheckAll = async () => {
    try {
      const res = await checkAll().unwrap();
      const bad = Number(res?.bad) || 0;
      const say = `Đã kiểm tra ${res?.resultsCount ?? 0} trang: ${res?.ok ?? 0} trang tốt, ${bad} trang có vấn đề`;
      if (bad) toast.warning(say);
      else toast.success(say);
      refetch();
    } catch (e) {
      toast.error(errText(e, "Chưa kiểm tra được"));
    }
  };

  const handleDisable = async (row) => {
    const ok = await confirmDialog({
      title: "Tắt trang này?",
      text: `Hệ thống sẽ không tự chọn "${row.pageName || row.pageId}" để phát trận nữa. Bật lại được bất cứ lúc nào.`,
      confirm: "Tắt trang",
    });
    if (ok) run(() => disablePage(row._id), "Đã tắt trang", "Chưa tắt được trang");
  };
  const handleMark = async (row) => {
    const ok = await confirmDialog({
      title: "Đánh dấu cần đăng nhập lại?",
      text: `"${row.pageName || row.pageId}" sẽ bị coi là hỏng kết nối và không được chọn để phát cho tới khi kết nối lại.`,
      confirm: "Đánh dấu",
      danger: true,
    });
    if (ok) run(() => markReauth(row._id), "Đã đánh dấu cần đăng nhập lại", "Chưa đánh dấu được");
  };
  const handleClearBusy = async (row) => {
    const ok = await confirmDialog({
      title: "Bỏ trạng thái bận?",
      text: "Chỉ làm khi chắc chắn trang không còn phát. Nếu đang phát thật, trận khác có thể chen vào cùng trang.",
      confirm: "Bỏ trạng thái bận",
      danger: true,
    });
    if (ok) run(() => clearBusy(row._id), "Trang đã rảnh trở lại", "Chưa bỏ được trạng thái bận");
  };

  const actions = (row) => [
    { label: "Xem chi tiết", icon: "info", onClick: () => setDetail(row) },
    {
      label: "Mở trang trên Facebook",
      icon: "open_in_new",
      onClick: () => window.open(`https://facebook.com/${row.pageId}`, "_blank", "noopener"),
    },
    { label: "Chép mã trang", icon: "tag", onClick: () => copyText(row.pageId) },
    { label: "Chép tên trang", icon: "content_copy", onClick: () => copyText(row.pageName || "") },
    "-",
    row.isBusy
      ? {
          label: "Bỏ trạng thái bận",
          hint: "Khi trang bị kẹt dù không còn phát",
          icon: "link_off",
          onClick: () => handleClearBusy(row),
        }
      : null,
    row.disabled
      ? {
          label: "Bật trang",
          hint: "Cho hệ thống dùng trang này để phát",
          icon: "toggle_on",
          disabled: busy,
          onClick: () => run(() => enablePage(row._id), "Đã bật trang", "Chưa bật được trang"),
        }
      : {
          label: "Tắt trang",
          hint: "Hệ thống không tự chọn trang này nữa",
          icon: "toggle_off",
          disabled: busy,
          onClick: () => handleDisable(row),
        },
    {
      label: "Đánh dấu cần đăng nhập lại",
      icon: "report",
      danger: true,
      onClick: () => handleMark(row),
    },
  ];

  let health = null;
  if (data && !error && !input && !filters.busy && !filters.status && !filters.enabled) {
    const unchecked = rows.filter((r) => codeOf(r) === "UNKNOWN").length;
    if (broken.length) {
      health = (
        <Health
          tone="bad"
          title={`${broken.length} trang không phát được hoặc sắp hỏng`}
          text="Phần lớn sửa bằng cách thêm lại mã của tài khoản quản lý trang."
          action={
            <Button component={Link} to="/admin/fb-boot-tokens" variant="outlined" color="inherit">
              Mở Tài khoản Facebook gốc
            </Button>
          }
        />
      );
    } else if (unchecked) {
      health = (
        <Health
          tone="warn"
          title={`${unchecked} trang chưa được kiểm tra`}
          text="Bấm Kiểm tra tất cả để biết trang nào còn phát được."
        />
      );
    } else if (rows.length) {
      health = <Health tone="good" title="Mọi trang đang bật đều kết nối tốt" />;
    }
  }

  let body;
  if (error) {
    body = (
      <div className="kit-card-body">
        <LoadError error={error} what="danh sách trang Facebook" onRetry={refetch} />
      </div>
    );
  } else if (!data) {
    body = <LoadingRows />;
  } else if (!shown.length) {
    body = filtering ? (
      <Empty
        icon="search_off"
        title="Không có trang nào khớp"
        text="Thử gõ ngắn hơn hoặc bỏ bớt điều kiện lọc."
        action={
          <Button variant="outlined" onClick={clear}>
            Xoá lọc
          </Button>
        }
      />
    ) : (
      <Empty
        icon="link_off"
        title="Chưa có trang Facebook nào"
        text="Thêm tài khoản quản lý trang, hệ thống sẽ tự lấy danh sách trang."
        action={
          <Button component={Link} to="/admin/fb-boot-tokens" variant="outlined">
            Thêm tài khoản Facebook
          </Button>
        }
      />
    );
  } else {
    body = (
      <>
        <ul className="kit-list" aria-busy={isFetching} style={{ opacity: isFetching ? 0.6 : 1 }}>
          {view.map((row) => (
            <Row key={row._id} row={row} busy={busy} onCheck={handleCheck} actions={actions} />
          ))}
        </ul>
        <div className="kit-pager">
          <span>
            {(at - 1) * PAGE_SIZE + 1} đến {(at - 1) * PAGE_SIZE + view.length} trong {shown.length} trang
            Facebook
          </span>
          {totalPages > 1 ? (
            <Pagination color="primary" count={totalPages} page={at} onChange={(_, v) => setPage(v)} />
          ) : null}
        </div>
      </>
    );
  }

  return (
    <DashboardLayout>
      <DashboardNavbar />
      <PageTop
        desc="Trang Facebook nào còn phát trực tiếp được, trang nào cần kết nối lại."
        actions={
          <>
            <Button variant="outlined" color="inherit" onClick={() => refetch()} disabled={isFetching}>
              Tải lại
            </Button>
            <Button variant="contained" onClick={handleCheckAll} disabled={busy}>
              {checkingAll ? "Đang kiểm tra…" : "Kiểm tra tất cả"}
            </Button>
          </>
        }
      />
      <div className="kit-stack">
        {health}
        {data && rows.length ? (
          <Stats
            items={[
              {
                label: "Tất cả trang",
                value: rows.length,
                active: !onlyBroken,
                onClick: () => setOnlyBroken(false),
              },
              {
                label: "Cần xử lý",
                value: broken.length,
                tone: broken.length ? "bad" : undefined,
                active: onlyBroken,
                onClick: () => setOnlyBroken((v) => !v),
              },
              { label: "Đang bận phát", value: rows.filter((r) => r.isBusy).length },
              { label: "Đang tắt", value: rows.filter((r) => r.disabled).length },
            ]}
          />
        ) : null}
        <FilterBar onClear={filtering ? clear : undefined}>
          <SearchBox value={input} onChange={setInput} placeholder="Tìm tên hoặc mã trang" />
          <Pick
            label="Kết nối"
            value={filters.status}
            onChange={(status) => setFilters((s) => ({ ...s, status }))}
            options={[
              { value: "", label: "Tất cả" },
              ...Object.entries(FB_LINK_STATUS)
                .filter(([k]) => k !== "DISABLED")
                .map(([value, { label }]) => ({ value, label })),
            ]}
          />
          <Pick
            label="Đang phát"
            value={filters.busy}
            onChange={(v) => setFilters((s) => ({ ...s, busy: v }))}
            options={[
              { value: "", label: "Tất cả" },
              { value: "1", label: "Đang bận" },
              { value: "0", label: "Đang rảnh" },
            ]}
          />
          <Pick
            label="Bật tắt"
            value={filters.enabled}
            onChange={(enabled) => setFilters((s) => ({ ...s, enabled }))}
            options={[
              { value: "", label: "Tất cả" },
              { value: "1", label: "Đang bật" },
              { value: "0", label: "Đang tắt" },
            ]}
          />
        </FilterBar>
        <Section flush className="tl-card">
          {body}
        </Section>
      </div>
      <PageDetail row={detail} onClose={() => setDetail(null)} />
      <CheckResult dlg={dlg} onClose={() => setDlg(CLOSED)} onAgain={handleCheck} />
      <Footer />
    </DashboardLayout>
  );
}
