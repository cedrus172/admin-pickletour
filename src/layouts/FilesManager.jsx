// Tệp công khai để người dùng tải về, và tệp dữ liệu VĐV SportConnect
/* eslint-disable react/prop-types */
import { useEffect, useMemo, useState } from "react";
import { toast } from "react-toastify";

import { Alert, Button, LinearProgress, TextField } from "dreamspos/ui";
import { DataGrid } from "dreamspos/ui/DataGrid";
import {
  Empty,
  Facts,
  FilterBar,
  Fold,
  MoreMenu,
  PageTop,
  Pick,
  SearchBox,
  Section,
  Segments,
  Tag,
  confirmDialog,
  fmtBytes,
  fmtDate,
  fmtDateTime,
  fmtDuration,
  fmtNumber,
} from "dreamspos/kit";
import DashboardLayout from "examples/LayoutContainers/DashboardLayout";
import DashboardNavbar from "examples/Navbars/DashboardNavbar";
import Footer from "examples/Footer";
import {
  useListFilesQuery,
  useDeleteFileMutation,
  useDeleteFilesMutation,
} from "slices/filesApiSlice";
import { useGetSpcMetaQuery, useGetSpcSampleQuery, useUploadSpcMutation } from "slices/spcApiSlice";
import DropZone from "./settings/DropZone";
import useChunkUpload from "./settings/useChunkUpload";
import { Lb, LoadError, Loading, errText } from "./settings/parts";

const CATEGORY = {
  app: "Bản cài ứng dụng",
  doc: "Tài liệu",
  image: "Hình ảnh",
  general: "Chung",
};
const catLabel = (c) => CATEGORY[c] || c || "Chưa xếp nhóm";
const typeLabel = (f) => {
  const ext = /\.([a-z0-9]{1,6})$/i.exec(f.originalName || "")?.[1];
  return (ext || f.mime?.split("/")?.[1] || f.mime || "").toUpperCase();
};
const cryptoId = () => Math.random().toString(36).slice(2) + Date.now().toString(36);

async function copyLink(url) {
  try {
    await navigator.clipboard.writeText(url);
    toast.success("Đã chép liên kết.");
  } catch {
    toast.error("Trình duyệt không cho chép. Mở tệp rồi chép địa chỉ ở thanh trình duyệt.");
  }
}

/* ── Tải tệp lên ── */
function UploadCard({ onDone }) {
  const upload = useChunkUpload();
  const [picked, setPicked] = useState([]);
  const [category, setCategory] = useState("app");
  const [tasks, setTasks] = useState([]); // [{ id, name, size, pct, bps, eta, status, error }]
  const busy = tasks.some((t) => t.status === "uploading");
  const patch = (id, next) =>
    setTasks((arr) => arr.map((t) => (t.id === id ? { ...t, ...next } : t)));

  const run = async () => {
    let good = 0;
    const failed = [];
    for (const file of picked) {
      const id = cryptoId();
      setTasks((arr) => [
        { id, name: file.name, size: file.size, pct: 0, bps: 0, eta: Infinity, status: "uploading" },
        ...arr,
      ]);
      try {
        await upload(file, { category, onProgress: (p) => patch(id, p) });
        patch(id, { pct: 100, status: "done" });
        good += 1;
        await onDone();
      } catch (e) {
        failed.push(file);
        patch(id, { status: "error", error: errText(e, "Không tải lên được") });
      }
    }
    // Tệp lỗi được giữ lại để bấm tải lại, không phải chọn từ đầu
    setPicked(failed);
    if (good) toast.success(`Đã tải lên ${good} tệp.`);
    if (failed.length) toast.error(`${failed.length} tệp chưa tải lên được.`);
    setTimeout(() => setTasks((arr) => arr.filter((t) => t.status !== "done")), 2500);
  };

  return (
    <Section
      title="Tải tệp lên"
      desc="Tải xong mỗi tệp có một liên kết riêng. Ai có liên kết đều tải được, không cần đăng nhập."
    >
      <div className="ht-form">
        <DropZone
          multiple
          accept="*/*"
          disabled={busy}
          onFiles={(files) => {
            setPicked(files);
            setTasks((arr) => arr.filter((t) => t.status === "uploading"));
          }}
          title="Chọn hoặc kéo tệp vào đây"
          hint="Chọn được nhiều tệp, mỗi tệp tối đa 2 GB"
        />
        <div>
          <TextField
            label="Nhóm"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            fullWidth
            disabled={busy}
            inputProps={{ list: "fm-nhom" }}
            helperText="Để lọc trong danh sách bên dưới. Ví dụ: app, doc, image."
          />
          <datalist id="fm-nhom">
            {Object.entries(CATEGORY).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </datalist>
          <div className="kit-row ht-gap">
            <Button variant="contained" onClick={run} disabled={!picked.length || busy}>
              {busy ? "Đang tải lên…" : picked.length ? `Tải lên ${picked.length} tệp` : "Tải lên"}
            </Button>
            {picked.length && !busy ? (
              <Button variant="outlined" color="inherit" onClick={() => setPicked([])}>
                Bỏ chọn
              </Button>
            ) : null}
          </div>
        </div>
      </div>
      {picked.length && !busy ? (
        <ul className="ht-files">
          {picked.map((f) => (
            <li key={f.name + f.size}>
              <span>{f.name}</span>
              <small>{fmtBytes(f.size)}</small>
            </li>
          ))}
        </ul>
      ) : null}
      {tasks.length ? (
        <ul className="ht-files" aria-live="polite">
          {tasks.map((t) => (
            <li key={t.id}>
              <span>{t.name}</span>
              <small>
                {t.status === "uploading"
                  ? [
                      `${t.pct}%`,
                      t.bps ? `${fmtBytes(t.bps)}/giây` : "",
                      Number.isFinite(t.eta) && t.eta > 0 ? `còn ${fmtDuration(t.eta)}` : "",
                    ]
                      .filter(Boolean)
                      .join(", ")
                  : t.status === "done"
                    ? "Đã xong"
                    : t.error}
              </small>
              <LinearProgress
                variant="determinate"
                value={t.pct}
                color={t.status === "error" ? "error" : "primary"}
              />
            </li>
          ))}
        </ul>
      ) : null}
    </Section>
  );
}

function PublicFiles() {
  const [text, setText] = useState("");
  const [q, setQ] = useState("");
  const [category, setCategory] = useState("");
  const [paging, setPaging] = useState({ page: 0, pageSize: 20 });
  useEffect(() => {
    const t = setTimeout(() => {
      setQ(text.trim());
      setPaging((m) => (m.page ? { ...m, page: 0 } : m));
    }, 300);
    return () => clearTimeout(t);
  }, [text]);

  const { data, error, isLoading, isFetching, refetch } = useListFilesQuery({
    q,
    category,
    page: paging.page + 1,
    limit: paging.pageSize,
  });
  const [deleteFile, { isLoading: deleting }] = useDeleteFileMutation();
  const [deleteFiles, { isLoading: bulkDeleting }] = useDeleteFilesMutation();

  // items phải giữ nguyên tham chiếu khi chưa có dữ liệu, nếu không effect bên dưới lặp vô hạn
  const items = useMemo(() => data?.items || [], [data]);
  const [selected, setSelected] = useState([]);
  useEffect(() => {
    const ids = new Set(items.map((x) => x._id));
    setSelected((prev) => {
      const next = prev.filter((id) => ids.has(id));
      return next.length === prev.length ? prev : next;
    });
  }, [items]);

  const [seen, setSeen] = useState(["app", "doc", "image"]);
  useEffect(() => {
    setSeen((prev) => {
      const more = [...new Set(items.map((x) => x.category))].filter((c) => c && !prev.includes(c));
      return more.length ? [...prev, ...more] : prev;
    });
  }, [items]);

  const removeOne = async (file) => {
    const yes = await confirmDialog({
      title: "Xoá tệp?",
      text: `${file.originalName} sẽ bị xoá khỏi máy chủ, liên kết đã gửi đi không tải được nữa. Không lấy lại được.`,
      confirm: "Xoá tệp",
      danger: true,
    });
    if (!yes) return;
    try {
      await deleteFile(file._id).unwrap();
      setSelected((prev) => prev.filter((id) => id !== file._id));
      toast.success(`Đã xoá ${file.originalName}.`);
      await refetch();
    } catch (e) {
      toast.error(`Chưa xoá được tệp. ${errText(e)}`);
    }
  };

  const removeSelected = async () => {
    const names = items.filter((x) => selected.includes(x._id)).map((x) => x.originalName);
    const yes = await confirmDialog({
      title: `Xoá ${selected.length} tệp?`,
      text: "Các liên kết đã gửi đi không tải được nữa. Không lấy lại được.",
      items: names,
      confirm: `Xoá ${selected.length} tệp`,
      danger: true,
    });
    if (!yes) return;
    try {
      const result = await deleteFiles(selected).unwrap();
      const missing = Array.isArray(result?.missingIds) ? result.missingIds.length : 0;
      setSelected([]);
      toast.success(
        `Đã xoá ${Number(result?.deletedCount || 0)} tệp.${
          missing ? ` ${missing} tệp đã bị xoá từ trước.` : ""
        }`
      );
      await refetch();
    } catch (e) {
      toast.error(`Chưa xoá được các tệp đã chọn. ${errText(e)}`);
    }
  };

  const columns = [
    {
      field: "originalName",
      headerName: "Tên tệp",
      flex: 1.6,
      minWidth: 220,
      sortable: false,
      renderCell: ({ row }) => (
        <span className="ht-two">
          <strong>{row.originalName}</strong>
          <small>
            {[typeLabel(row), fmtBytes(row.size)].filter(Boolean).join(", ")}
          </small>
        </span>
      ),
    },
    {
      field: "category",
      headerName: "Nhóm",
      width: 160,
      sortable: false,
      renderCell: ({ value }) => <Tag title={value}>{catLabel(value)}</Tag>,
    },
    {
      field: "createdAt",
      headerName: "Tải lên lúc",
      width: 150,
      sortable: false,
      renderCell: ({ value }) => (
        <span className="kit-num">
          <Lb>Tải lên</Lb>
          {fmtDateTime(value)}
        </span>
      ),
    },
    {
      field: "actions",
      headerName: "",
      width: 160,
      align: "right",
      sortable: false,
      renderCell: ({ row }) => (
        <span className="kit-row ht-end0">
          <button type="button" className="kit-link" onClick={() => copyLink(row.publicUrl)}>
            Chép liên kết
          </button>
          <MoreMenu
            items={[
              {
                label: "Mở liên kết",
                icon: "open_in_new",
                hint: row.publicUrl,
                onClick: () => window.open(row.publicUrl, "_blank", "noopener,noreferrer"),
              },
              "-",
              { label: "Xoá tệp", icon: "delete", danger: true, onClick: () => removeOne(row) },
            ]}
          />
        </span>
      ),
    },
  ];
  const filtering = Boolean(text) || Boolean(category);

  return (
    <>
      <UploadCard onDone={refetch} />
      <FilterBar
        onClear={
          filtering
            ? () => {
                setText("");
                setCategory("");
              }
            : null
        }
        end={
          selected.length ? (
            <>
              <span className="kit-sub">Đã chọn {selected.length} tệp</span>
              <Button variant="outlined" color="inherit" onClick={() => setSelected([])}>
                Bỏ chọn
              </Button>
              <Button
                variant="outlined"
                color="error"
                onClick={removeSelected}
                disabled={deleting || bulkDeleting}
              >
                {bulkDeleting ? "Đang xoá…" : "Xoá tệp đã chọn"}
              </Button>
            </>
          ) : (
            <Button variant="outlined" color="inherit" onClick={refetch} disabled={isFetching}>
              {isFetching ? "Đang tải…" : "Tải lại"}
            </Button>
          )
        }
      >
        <SearchBox value={text} onChange={setText} placeholder="Tên tệp" />
        <Pick
          label="Nhóm"
          value={category}
          onChange={(v) => {
            setCategory(v);
            setPaging((m) => ({ ...m, page: 0 }));
          }}
          options={[
            { value: "", label: "Tất cả" },
            ...seen.map((c) => ({ value: c, label: catLabel(c) })),
          ]}
        />
      </FilterBar>
      <Section flush className="ht-flush">
        {isLoading ? (
          <div className="ht-bar">
            <Loading rows={5} />
          </div>
        ) : error ? (
          <LoadError
            title="Chưa tải được danh sách tệp"
            error={error}
            onRetry={refetch}
            busy={isFetching}
          />
        ) : !items.length && !paging.page ? (
          <Empty
            icon="folder_open"
            title={filtering ? "Không có tệp nào khớp" : "Chưa có tệp nào"}
            text={filtering ? "Đổi từ tìm hoặc nhóm." : "Tệp tải lên ở trên sẽ hiện tại đây."}
          />
        ) : (
          <DataGrid
            className="ht-grid"
            autoHeight
            rows={items}
            getRowId={(row) => row._id}
            columns={columns}
            checkboxSelection
            rowCount={data?.total || 0}
            paginationMode="server"
            paginationModel={paging}
            onPaginationModelChange={setPaging}
            rowSelectionModel={selected}
            onRowSelectionModelChange={(next) => setSelected(Array.isArray(next) ? next : [])}
            pageSizeOptions={[10, 20, 50, 100]}
            loading={isFetching || deleting || bulkDeleting}
          />
        )}
      </Section>
    </>
  );
}

/* ── Dữ liệu SportConnect ── */
const SPC_COLUMNS = [
  {
    field: "HoVaTen",
    headerName: "VĐV",
    flex: 1.3,
    minWidth: 200,
    renderCell: ({ row }) => (
      <span className="ht-two">
        <strong>{row.HoVaTen}</strong>
        <small>Mã {row.ID}</small>
      </span>
    ),
  },
  { field: "Phone", headerName: "Số điện thoại", width: 140 },
  { field: "TinhThanh", headerName: "Tỉnh, thành", width: 160 },
  {
    field: "DiemDon",
    headerName: "Trình đơn",
    width: 105,
    align: "right",
    headerAlign: "right",
    valueGetter: ({ row }) => row?.DiemDon ?? "Chưa có",
  },
  {
    field: "DiemDoi",
    headerName: "Trình đôi",
    width: 105,
    align: "right",
    headerAlign: "right",
    valueGetter: ({ row }) => row?.DiemDoi ?? "Chưa có",
  },
  {
    field: "ThoiGianThamGia",
    headerName: "Tham gia",
    width: 130,
    renderCell: ({ value }) => fmtDate(value, "Chưa rõ"),
  },
];

function SpcData() {
  const [file, setFile] = useState(null);
  const metaQ = useGetSpcMetaQuery();
  const sampleQ = useGetSpcSampleQuery(20);
  const [uploadSpc, { isLoading: uploading }] = useUploadSpcMutation();
  const meta = metaQ.data;
  const reload = () => {
    metaQ.refetch();
    sampleQ.refetch();
  };

  const pick = ([f]) => {
    const okExt = /\.txt$/i.test(f.name);
    const okMime = /text\/plain|application\/json/.test(f.type || "");
    if (!okExt && !okMime) {
      toast.error("Chỉ nhận tệp .txt chứa danh sách VĐV dạng JSON.");
      setFile(null);
      return;
    }
    setFile(f);
  };

  const send = async () => {
    const yes = await confirmDialog({
      title: "Thay dữ liệu SportConnect?",
      text: `${file.name} sẽ thay toàn bộ ${fmtNumber(meta?.count)} VĐV đang dùng để tra cứu điểm trình.`,
      confirm: "Thay dữ liệu",
    });
    if (!yes) return;
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await uploadSpc(fd).unwrap();
      toast.success(`Đã cập nhật ${fmtNumber(res?.meta?.count)} VĐV.`);
      setFile(null);
      reload();
    } catch (e) {
      toast.error(`Chưa cập nhật được. ${errText(e)}`);
    }
  };

  return (
    <>
      <Section
        title="Dữ liệu đang dùng"
        desc="Danh sách VĐV của SportConnect, dùng để tra cứu điểm trình."
        actions={
          <>
            <Button
              variant="outlined"
              color="inherit"
              onClick={reload}
              disabled={metaQ.isFetching || sampleQ.isFetching}
            >
              Tải lại
            </Button>
            <Button
              variant="outlined"
              color="inherit"
              component="a"
              href="/api/admin/spc/sample?limit=50"
              target="_blank"
              rel="noopener noreferrer"
            >
              Mở mẫu 50 dòng
            </Button>
          </>
        }
      >
        {metaQ.isLoading ? (
          <Loading rows={1} />
        ) : metaQ.error ? (
          <Alert severity="error">Chưa đọc được thông tin dữ liệu. {errText(metaQ.error)}</Alert>
        ) : (
          <>
            <Facts
              rows={[
                ["Số VĐV", fmtNumber(meta?.count)],
                ["Dung lượng", fmtBytes(meta?.size || 0)],
                ["Cập nhật lúc", fmtDateTime(meta?.updatedAt, "Chưa cập nhật lần nào")],
              ]}
            />
            {meta?.sha256 ? (
              <div className="ht-sect">
                <Fold title="Mã kiểm tra tệp">
                  <p className="ht-mono">{meta.sha256}</p>
                </Fold>
              </div>
            ) : null}
          </>
        )}
      </Section>
      <Section title="Thay bằng tệp mới" desc="Tệp mới thay toàn bộ dữ liệu cũ, không cộng thêm.">
        <DropZone
          accept=".txt,text/plain,application/json"
          onFiles={pick}
          disabled={uploading}
          title={file ? file.name : "Chọn hoặc kéo tệp .txt vào đây"}
          hint={
            file
              ? `${fmtBytes(file.size)}. Bấm để chọn tệp khác.`
              : "Bên trong là danh sách VĐV dạng JSON, các cột giống bảng bên dưới"
          }
        />
        {uploading ? <LinearProgress className="ht-gap" /> : null}
        <div className="kit-row ht-gap">
          <Button variant="contained" onClick={send} disabled={!file || uploading}>
            {uploading ? "Đang cập nhật…" : "Cập nhật dữ liệu"}
          </Button>
          {file && !uploading ? (
            <Button variant="outlined" color="inherit" onClick={() => setFile(null)}>
              Bỏ chọn
            </Button>
          ) : null}
        </div>
      </Section>
      <Section title="20 dòng đầu" flush>
        {sampleQ.isLoading ? (
          <div className="ht-bar">
            <Loading rows={5} />
          </div>
        ) : sampleQ.error ? (
          <LoadError
            title="Chưa đọc được dữ liệu mẫu"
            error={sampleQ.error}
            onRetry={sampleQ.refetch}
            busy={sampleQ.isFetching}
          />
        ) : !sampleQ.data?.items?.length ? (
          <Empty title="Chưa có dữ liệu SportConnect" text="Tải tệp .txt ở trên để bắt đầu." />
        ) : (
          <DataGrid
            autoHeight
            rows={sampleQ.data.items}
            getRowId={(r) => r.ID}
            columns={SPC_COLUMNS}
            loading={sampleQ.isFetching}
            hideFooter
          />
        )}
      </Section>
    </>
  );
}

export default function FilesManager() {
  const [tab, setTab] = useState("files");
  return (
    <DashboardLayout>
      <DashboardNavbar />
      <PageTop desc="Tệp cho người dùng tải về qua liên kết, và tệp dữ liệu VĐV SportConnect." />
      <div className="kit-stack ht">
        <Segments
          label="Loại tệp"
          value={tab}
          onChange={setTab}
          options={[
            { value: "files", label: "Tệp công khai" },
            { value: "spc", label: "Dữ liệu SportConnect" },
          ]}
        />
        {/* Giữ cả hai phần để đang tải tệp mà chuyển thẻ thì không bị ngắt */}
        <div className="kit-stack ht" hidden={tab !== "files"}>
          <PublicFiles />
        </div>
        <div className="kit-stack ht" hidden={tab !== "spc"}>
          <SpcData />
        </div>
      </div>
      <Footer />
    </DashboardLayout>
  );
}
