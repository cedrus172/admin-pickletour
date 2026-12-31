// Biến cấu hình của máy chủ: xem, thêm, sửa, xoá, xuất và nhập tệp
/* eslint-disable react/prop-types */
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "react-toastify";

import {
  Alert,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  LinearProgress,
  TextField,
} from "dreamspos/ui";
import { DataGrid } from "dreamspos/ui/DataGrid";
import {
  Empty,
  FilterBar,
  MoreMenu,
  PageTop,
  Pick,
  SearchBox,
  Section,
  SwitchRow,
  Tag,
  confirmDialog,
  fmtDateTime,
} from "dreamspos/kit";
import {
  useGetConfigsQuery,
  useGetConfigQuery,
  useLazyGetConfigQuery,
  useUpsertConfigMutation,
  useTriggerFbResyncMutation,
  useDeleteConfigMutation,
} from "slices/configApiSlice";
import DashboardLayout from "examples/LayoutContainers/DashboardLayout";
import DashboardNavbar from "examples/Navbars/DashboardNavbar";
import Footer from "examples/Footer";
import { KEY_ABOUT, RESERVED_ENV_ONLY } from "./settings/configKeys";
import { Lb, LoadError, Loading, errText } from "./settings/parts";

const RESERVED_TEXT = "Chỉ đổi được trong biến môi trường của máy chủ, đổi xong phải khởi động lại.";

function parseImport(json) {
  let items = [];
  if (Array.isArray(json)) items = json;
  else if (json && Array.isArray(json.items)) items = json.items;
  else {
    // dạng { TÊN: giá trị } hoặc { TÊN: { value, isSecret } }
    items = Object.entries(json || {}).map(([k, v]) => ({
      key: k,
      value: typeof v === "object" && v !== null && "value" in v ? v.value : v,
      isSecret: typeof v === "object" && v !== null && "isSecret" in v ? !!v.isSecret : false,
    }));
  }
  return items
    .map((x) => ({
      key: String(x.key || "").trim(),
      value: String(x.value ?? ""),
      isSecret: !!x.isSecret,
      status: "pending",
      note: "",
      skipped: RESERVED_ENV_ONLY.has(String(x.key || "").trim()),
    }))
    .filter((x) => !!x.key);
}

export default function ConfigManager() {
  const { data, isLoading, isFetching, refetch, error } = useGetConfigsQuery(undefined, {
    refetchOnMountOrArgChange: true,
  });
  const [preview, setPreview] = useState(null); // { key, value }
  const [edit, setEdit] = useState(null); // { key, isNew?, isSecret? }
  const [text, setText] = useState("");
  const [kind, setKind] = useState("all"); // all | secret | plain
  const [exporting, setExporting] = useState(false);

  const [triggerResync, { isLoading: resyncing }] = useTriggerFbResyncMutation();
  const [doDelete] = useDeleteConfigMutation();
  const [getOne] = useLazyGetConfigQuery();
  const [saveCfg] = useUpsertConfigMutation();

  const fileInputRef = useRef(null);
  const [importing, setImporting] = useState(null); // { name, items, progress, running, done }

  const items = data?.items || [];
  const rows = useMemo(() => {
    const words = text.toLowerCase().split(" ").filter(Boolean);
    return (data?.items || [])
      .filter((r) => kind === "all" || Boolean(r.isSecret) === (kind === "secret"))
      .filter((r) => {
        const hay = `${r.key} ${r.isSecret ? "" : r.value} ${KEY_ABOUT[r.key] || ""}`.toLowerCase();
        return words.every((w) => hay.includes(w));
      })
      .map((r) => ({ id: r.key, ...r }));
  }, [data, text, kind]);

  const showSecret = async (key) => {
    try {
      const full = await getOne(key, false).unwrap();
      setPreview({ key, value: String(full?.value ?? "") });
    } catch (e) {
      toast.error(`Chưa đọc được ${key}. ${errText(e)}`);
    }
  };

  const removeKey = async (key) => {
    const yes = await confirmDialog({
      title: "Xoá biến cấu hình?",
      text: `${key} sẽ mất hẳn, không lấy lại được. Tính năng đang dùng biến này có thể ngừng chạy.`,
      confirm: "Xoá biến",
      danger: true,
    });
    if (!yes) return;
    try {
      await doDelete(key).unwrap();
      toast.success(`Đã xoá ${key}.`);
      refetch();
    } catch (e) {
      toast.error(`Chưa xoá được ${key}. ${errText(e)}`);
    }
  };

  const handleResyncNow = async () => {
    const yes = await confirmDialog({
      title: "Đồng bộ lại trang Facebook ngay?",
      text: "Hệ thống đọc lại danh sách trang từ các tài khoản Facebook đã nối. Trang không còn quyền sẽ bị gỡ khỏi danh sách phát.",
      confirm: "Đồng bộ ngay",
    });
    if (!yes) return;
    try {
      const r = await triggerResync("now").unwrap();
      toast.success(
        r?.resync?.mode === "now"
          ? "Đã đồng bộ lại các trang Facebook."
          : "Đã xếp lịch đồng bộ các trang Facebook."
      );
      refetch();
    } catch (e) {
      toast.error(`Chưa đồng bộ được Facebook. ${errText(e)}`);
    }
  };

  const handleExport = async () => {
    if (!items.length) {
      toast.error("Chưa có biến nào để xuất.");
      return;
    }
    const yes = await confirmDialog({
      title: `Xuất ${items.length} biến ra tệp?`,
      text: "Tệp chứa cả khoá bí mật ở dạng đọc được. Cất tệp ở nơi an toàn, không gửi qua chat.",
      confirm: "Xuất tệp",
    });
    if (!yes) return;
    setExporting(true);
    try {
      const out = [];
      let failed = 0;
      for (const it of items) {
        try {
          const full = await getOne(it.key, false).unwrap();
          out.push({
            key: it.key,
            value: full?.value ?? "",
            isSecret: !!it.isSecret,
            updatedAt: it.updatedAt || null,
          });
        } catch (e) {
          failed += 1;
          out.push({ key: it.key, value: "", isSecret: !!it.isSecret, error: errText(e) });
        }
      }
      const blob = new Blob(
        [JSON.stringify({ exportedAt: new Date().toISOString(), items: out }, null, 2)],
        { type: "application/json;charset=utf-8" }
      );
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `config-export-${new Date().toISOString().replace(/[:.]/g, "-")}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      if (failed) toast.warning(`Đã xuất tệp, ${failed} biến không đọc được nên để trống.`);
      else toast.success(`Đã xuất ${out.length} biến.`);
    } catch (e) {
      toast.error(`Chưa xuất được tệp. ${errText(e)}`);
    } finally {
      setExporting(false);
    }
  };

  const onPickFile = async (e) => {
    const input = e.target;
    const file = input.files?.[0];
    if (!file) return;
    try {
      const raw = await file.text();
      let json = null;
      try {
        json = JSON.parse(raw);
      } catch {
        throw new Error("Tệp này không đúng định dạng JSON.");
      }
      const list = parseImport(json);
      if (!list.length) throw new Error("Trong tệp không có biến nào dùng được.");
      setImporting({ name: file.name, items: list, progress: 0, running: false, done: false });
    } catch (er) {
      toast.error(er?.message || "Chưa đọc được tệp.");
    } finally {
      input.value = "";
    }
  };

  const runImport = async () => {
    const next = importing.items.map((x) => ({ ...x }));
    const show = (extra) => setImporting((prev) => ({ ...prev, items: [...next], ...extra }));
    show({ running: true, done: false });
    for (let i = 0; i < next.length; i += 1) {
      const item = next[i];
      if (item.skipped) item.status = "skipped";
      else {
        try {
          await saveCfg({ key: item.key, value: item.value, isSecret: item.isSecret }).unwrap();
          item.status = "ok";
          item.note = "";
        } catch (e) {
          item.status = "error";
          item.note = errText(e, "Không lưu được");
        }
      }
      show({ progress: Math.round(((i + 1) / next.length) * 100) });
    }
    show({ running: false, done: true });
    refetch();
  };

  const columns = useMemo(
    () => [
      {
        field: "key",
        headerName: "Tên biến",
        flex: 1.2,
        minWidth: 260,
        renderCell: ({ value }) => (
          <span className="ht-two">
            <strong className="ht-mono">{value}</strong>
            {KEY_ABOUT[value] ? <small>{KEY_ABOUT[value]}</small> : null}
          </span>
        ),
      },
      {
        field: "value",
        headerName: "Giá trị",
        flex: 1.3,
        minWidth: 240,
        sortable: false,
        renderCell: ({ row }) => {
          if (row.isSecret)
            return (
              <span className="kit-row">
                <Tag tone="warn">Bí mật</Tag>
                <button type="button" className="kit-link" onClick={() => showSecret(row.key)}>
                  Xem giá trị
                </button>
              </span>
            );
          return row.value ? (
            <span className="ht-mono ht-clamp" title={row.value}>
              {row.value}
            </span>
          ) : (
            <span className="kit-sub">Để trống</span>
          );
        },
      },
      {
        field: "updatedAt",
        headerName: "Sửa lần cuối",
        width: 190,
        renderCell: ({ row }) => (
          <span className="ht-two">
            <span className="kit-num">
              <Lb>Sửa lần cuối</Lb>
              {fmtDateTime(row.updatedAt)}
            </span>
            <small>{row.updatedBy}</small>
          </span>
        ),
      },
      {
        field: "actions",
        headerName: "",
        width: 120,
        align: "right",
        sortable: false,
        renderCell: ({ row }) =>
          RESERVED_ENV_ONLY.has(row.key) ? (
            <span className="kit-sub" title={RESERVED_TEXT}>
              Khoá trên máy chủ
            </span>
          ) : (
            <span className="kit-row ht-end0">
              <button
                type="button"
                className="kit-link"
                onClick={() => setEdit({ key: row.key, isSecret: row.isSecret })}
              >
                Sửa
              </button>
              <MoreMenu
                items={[
                  row.isSecret && {
                    label: "Xem giá trị",
                    icon: "visibility",
                    onClick: () => showSecret(row.key),
                  },
                  {
                    label: "Xoá biến",
                    icon: "delete",
                    danger: true,
                    onClick: () => removeKey(row.key),
                  },
                ]}
              />
            </span>
          ),
      },
    ],
    []
  );

  const filtering = Boolean(text) || kind !== "all";

  return (
    <DashboardLayout>
      <DashboardNavbar />
      <PageTop
        desc="Khoá kết nối và thông số máy chủ đọc khi chạy. Sửa sai có thể làm ngừng Facebook, YouTube hoặc phát trực tiếp."
        actions={
          <>
            <Button variant="contained" onClick={() => setEdit({ key: "", isNew: true })}>
              Thêm biến
            </Button>
            <MoreMenu
              items={[
                {
                  label: exporting ? "Đang xuất…" : "Xuất ra tệp",
                  icon: "download",
                  hint: "Gồm cả khoá bí mật",
                  disabled: isFetching || exporting,
                  onClick: handleExport,
                },
                {
                  label: "Nhập từ tệp",
                  icon: "upload",
                  hint: "Ghi đè biến trùng tên",
                  onClick: () => fileInputRef.current?.click(),
                },
                {
                  label: resyncing ? "Đang đồng bộ…" : "Đồng bộ lại trang Facebook",
                  icon: "sync",
                  disabled: resyncing,
                  onClick: handleResyncNow,
                },
              ]}
            />
          </>
        }
      />
      <input
        ref={fileInputRef}
        type="file"
        accept="application/json"
        hidden
        onChange={onPickFile}
      />
      <div className="kit-stack ht">
        <FilterBar
          onClear={
            filtering
              ? () => {
                  setText("");
                  setKind("all");
                }
              : null
          }
          end={
            <Button variant="outlined" color="inherit" onClick={refetch} disabled={isFetching}>
              {isFetching ? "Đang tải…" : "Tải lại"}
            </Button>
          }
        >
          <SearchBox value={text} onChange={setText} placeholder="Tên biến, công dụng, giá trị" />
          <Pick
            label="Loại"
            value={kind}
            onChange={setKind}
            options={[
              { value: "all", label: "Tất cả" },
              { value: "secret", label: "Bí mật" },
              { value: "plain", label: "Thường" },
            ]}
          />
        </FilterBar>
        <Section flush className="ht-flush">
          {isLoading ? (
            <div className="ht-bar">
              <Loading rows={6} />
            </div>
          ) : error ? (
            <LoadError
              title="Chưa tải được biến cấu hình"
              error={error}
              onRetry={refetch}
              busy={isFetching}
            />
          ) : !rows.length ? (
            <Empty
              icon="tune"
              title={filtering ? "Không có biến nào khớp" : "Chưa có biến nào"}
              text={
                filtering
                  ? "Đổi từ tìm hoặc loại biến."
                  : "Máy chủ đang chạy bằng giá trị trong biến môi trường. Bấm Thêm biến để đặt giá trị riêng."
              }
            />
          ) : (
            <DataGrid
              className="ht-grid"
              rows={rows}
              columns={columns}
              loading={isFetching}
              autoHeight
              pageSizeOptions={[10, 25, 50, 100]}
              initialState={{ pagination: { paginationModel: { pageSize: 25, page: 0 } } }}
            />
          )}
        </Section>
      </div>

      {edit ? (
        <EditDialog
          onClose={() => setEdit(null)}
          isNew={!!edit.isNew}
          keyName={edit.key}
          wasSecret={!!edit.isSecret}
          taken={items.map((x) => x.key)}
          onSaved={refetch}
        />
      ) : null}
      {importing ? (
        <ImportDialog
          {...importing}
          existing={items.map((x) => x.key)}
          onClose={() => setImporting(null)}
          onImport={runImport}
        />
      ) : null}
      <Dialog open={Boolean(preview)} onClose={() => setPreview(null)} maxWidth="sm" fullWidth>
        <DialogTitle>{preview?.key}</DialogTitle>
        <DialogContent className="ht">
          <p className="ht-code">{preview?.value || "Để trống"}</p>
        </DialogContent>
        <DialogActions>
          <Button
            variant="outlined"
            color="inherit"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(preview.value);
                toast.success("Đã chép giá trị.");
              } catch {
                toast.error("Trình duyệt không cho chép. Bôi đen rồi chép tay.");
              }
            }}
          >
            Chép
          </Button>
          <Button variant="outlined" color="inherit" onClick={() => setPreview(null)}>
            Đóng
          </Button>
        </DialogActions>
      </Dialog>
      <Footer />
    </DashboardLayout>
  );
}

/* ── Thêm, sửa một biến ── */
function EditDialog({ onClose, isNew, keyName, wasSecret, taken, onSaved }) {
  const [form, setForm] = useState({ key: keyName || "", value: "", isSecret: wasSecret });
  const [show, setShow] = useState(false);
  const { data, isFetching, error, refetch } = useGetConfigQuery(keyName, {
    skip: isNew || !keyName,
  });
  const [save, { isLoading: saving }] = useUpsertConfigMutation();
  const name = (form.key || "").trim();
  const isReserved = RESERVED_ENV_ONLY.has(name);
  const overwrite = isNew && taken.includes(name);

  useEffect(() => {
    if (isNew || !keyName || !data) return;
    setForm((f) => ({ ...f, key: keyName, value: String(data.value ?? "") }));
  }, [isNew, keyName, data]);

  const handleSave = async () => {
    if (!name) {
      toast.error("Chưa nhập tên biến.");
      return;
    }
    try {
      await save({ key: name, value: form.value ?? "", isSecret: !!form.isSecret }).unwrap();
      toast.success(`Đã lưu ${name}.`);
      onSaved();
      onClose();
    } catch (e) {
      toast.error(`Chưa lưu được ${name}. ${errText(e)}`);
    }
  };

  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="sm">
      <DialogTitle>{isNew ? "Thêm biến cấu hình" : `Sửa ${keyName}`}</DialogTitle>
      {isFetching ? <LinearProgress /> : null}
      <DialogContent className="ht">
        {error ? (
          <Alert severity="error">
            Chưa đọc được giá trị đang dùng. {errText(error)}{" "}
            <button type="button" className="kit-link" onClick={refetch}>
              Tải lại
            </button>
          </Alert>
        ) : null}
        <div className="ht-form">
          {isNew ? (
            <div className="ht-wide">
              <TextField
                label="Tên biến"
                fullWidth
                value={form.key}
                placeholder="VI_DU_TEN_BIEN"
                onChange={(e) => setForm((f) => ({ ...f, key: e.target.value }))}
                error={isReserved}
                helperText={
                  isReserved
                    ? RESERVED_TEXT
                    : overwrite
                      ? "Biến này đã có, lưu sẽ thay giá trị cũ."
                      : KEY_ABOUT[name] || "Phải viết đúng tên máy chủ đọc, phân biệt hoa thường."
                }
              />
            </div>
          ) : null}
          <div className="ht-wide">
            <TextField
              label="Giá trị"
              fullWidth
              multiline
              minRows={3}
              value={form.value}
              disabled={isFetching || Boolean(error)}
              inputProps={{
                spellCheck: false,
                className: form.isSecret && !show ? "ht-mono ht-hide" : "ht-mono",
              }}
              onChange={(e) => setForm((f) => ({ ...f, value: e.target.value }))}
              helperText={KEY_ABOUT[keyName] || undefined}
            />
            {form.isSecret ? (
              <button type="button" className="kit-link" onClick={() => setShow((v) => !v)}>
                {show ? "Che giá trị" : "Hiện giá trị"}
              </button>
            ) : null}
          </div>
        </div>
        <SwitchRow
          label="Giữ bí mật"
          hint="Bật thì máy chủ mã hoá khi lưu và che trong danh sách. Tắt thì ai vào trang này cũng đọc được."
          checked={form.isSecret}
          onChange={(on) => setForm((f) => ({ ...f, isSecret: on }))}
        />
      </DialogContent>
      <DialogActions>
        <Button variant="outlined" color="inherit" onClick={onClose}>
          Huỷ
        </Button>
        <Button
          onClick={handleSave}
          disabled={saving || isReserved || isFetching || Boolean(error)}
          variant="contained"
        >
          {saving ? "Đang lưu…" : "Lưu biến"}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

/* ── Nhập từ tệp: xem trước rồi mới ghi ── */
const IMPORT_STATUS = {
  ok: { label: "Đã lưu", tone: "good" },
  error: { label: "Lỗi", tone: "bad" },
  skipped: { label: "Bỏ qua" },
};
function ImportDialog({ name, items, existing, progress, running, done, onClose, onImport }) {
  const count = (s) => items.filter((x) => x.status === s).length;
  const skip = items.filter((x) => x.skipped).length;
  const replace = items.filter((x) => !x.skipped && existing.includes(x.key)).length;
  return (
    <Dialog open onClose={running ? undefined : onClose} fullWidth maxWidth="sm">
      <DialogTitle>Nhập biến từ tệp</DialogTitle>
      <DialogContent className="ht">
        <p className="ht-lead">
          {done
            ? `Đã lưu ${count("ok")} biến${count("skipped") ? `, bỏ qua ${count("skipped")}` : ""}${
                count("error") ? `, ${count("error")} biến lỗi` : ""
              }.`
            : `${name}: ${items.length} biến${replace ? `, ${replace} biến ghi đè giá trị đang dùng` : ""}${
                skip ? `, ${skip} biến bỏ qua vì chỉ đổi được trên máy chủ` : ""
              }.`}
        </p>
        {running ? <LinearProgress variant="determinate" value={progress} /> : null}
        <div className="ht-scroll">
          <table className="kit-table">
            <tbody>
              {items.slice(0, 200).map((x, i) => {
                const s = IMPORT_STATUS[x.skipped ? "skipped" : x.status];
                return (
                  // eslint-disable-next-line react/no-array-index-key
                  <tr key={`${x.key}-${i}`}>
                    <td>
                      <span className="ht-two">
                        <strong className="ht-mono">{x.key}</strong>
                        {x.note ? <small>{x.note}</small> : null}
                      </span>
                    </td>
                    <td className="kit-end">
                      <span className="kit-row ht-end0">
                        {x.isSecret ? <Tag tone="warn">Bí mật</Tag> : null}
                        {s ? <Tag tone={s.tone}>{s.label}</Tag> : null}
                        {!s && existing.includes(x.key) ? <Tag>Ghi đè</Tag> : null}
                        {!s && !existing.includes(x.key) ? <Tag tone="info">Mới</Tag> : null}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {items.length > 200 ? (
          <p className="kit-sub">Còn {items.length - 200} biến nữa không hiện ở đây.</p>
        ) : null}
      </DialogContent>
      <DialogActions>
        <Button variant="outlined" color="inherit" onClick={onClose} disabled={running}>
          {done ? "Đóng" : "Huỷ"}
        </Button>
        {done ? null : (
          <Button onClick={onImport} variant="contained" disabled={running}>
            {running ? `Đang lưu ${progress}%` : `Lưu ${items.length - skip} biến`}
          </Button>
        )}
      </DialogActions>
    </Dialog>
  );
}
