// Nhập đăng ký bằng AI: chọn giải, đưa danh sách vào, xem AI đọc ra gì, rồi mới tạo đăng ký.
/* eslint-disable react/prop-types */
import { useEffect, useMemo, useRef, useState } from "react";
import { useSelector } from "react-redux";
import { useSearchParams } from "react-router-dom";
import { skipToken } from "@reduxjs/toolkit/query";
import Icon from "@mui/material/Icon";
import { toast } from "react-toastify";

import {
  Alert,
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  LinearProgress,
  Pagination,
  TextField,
} from "dreamspos/ui";
import {
  confirmDialog,
  Empty,
  Facts,
  fmtNumber,
  fmtRating,
  Fold,
  MoreMenu,
  PageTop,
  Section,
  Segments,
  Stats,
  StatusTag,
  Tag,
} from "dreamspos/kit";
import DashboardLayout from "examples/LayoutContainers/DashboardLayout";
import DashboardNavbar from "examples/Navbars/DashboardNavbar";
import Footer from "examples/Footer";
import TournamentPicker from "layouts/tournament/TournamentPicker";
import {
  useCommitAiRegistrationImportMutation,
  useGetTournamentQuery,
  useQuickImportAiRegistrationJsonMutation,
} from "slices/tournamentsApiSlice";
import {
  brandAiCopy,
  buildCredentialExportModel,
  buildExportFilename,
  buildImportFileSnapshot,
  CREDENTIAL_LABELS,
  downloadCsv,
  downloadPreviewExport,
  downloadTextFile,
  downloadXlsx,
  parseQuickJsonTeamsFile,
  prettifyFieldLabel,
  streamPreviewImport,
  toCsvFromTable,
} from "./aiImportTools";

const PAGE_SIZE = 25;
const FILE_TYPES = ".xlsx,.xls,.csv,.txt,.json";

const ROW_STATUS = {
  ready: { label: "Nhập được", tone: "good" },
  needs_review: { label: "Cần xem lại", tone: "warn" },
  skip: { label: "Bỏ qua", tone: "default" },
};
const LAYOUTS = {
  tabular: "bảng có cột rõ ràng",
  sectioned: "nhiều vùng dữ liệu",
  free_text: "ghi chú tự do",
  mixed: "trộn nhiều kiểu",
};
const STYLES = {
  one_row_one_registration: "mỗi dòng là một đăng ký",
  one_row_contains_pair: "một dòng chứa cả cặp",
  grouped_rows: "một đăng ký nằm trên nhiều dòng",
  mixed: "cách ghi không cố định",
};
const STEPS = {
  connected: "Đã kết nối",
  init: "Đang tải thông tin giải",
  source_loading: "Đang lấy danh sách",
  source_parsed: "Đã lấy xong danh sách",
  source_materialized: "Đang chuẩn bị gửi cho AI",
  gateway_uploading: "Đang gửi cho AI",
  gateway_analyzing: "AI đang đọc danh sách",
  gateway_parsing: "Đang nhận kết quả từ AI",
  document_analysis: "AI đang tìm hiểu cách trình bày",
  row_grouping: "AI đang gom các dòng thành từng đăng ký",
  row_extraction: "AI đang tách tên, số điện thoại",
  preview_building: "Đang đối chiếu với tài khoản có sẵn",
  complete: "Đã đọc xong danh sách",
  error: "Không đọc được danh sách",
};
const EXPORTS = {
  analysis_csv: "Bảng AI đọc được (CSV)",
  analysis_txt: "Ghi chú của AI",
  analysis_json: "Dữ liệu AI trả về (JSON)",
  gateway_raw_text: "Câu trả lời gốc của AI",
};
const NO_PROGRESS = { progress: 0, step: "", message: "", logs: [] };

const errorText = (err, fallback) =>
  brandAiCopy(err?.data?.message || err?.message || err?.error || fallback);

// Máy chủ dùng tên biến trong vài câu nhắc, đổi sang chữ thường ngày
const readableIssue = (text) =>
  String(text || "")
    .replace("Điểm từng VĐV vượt singleCap", "Có người vượt điểm tối đa")
    .replace("Tổng điểm đôi vượt scoreCap", "Tổng điểm đôi vượt mức tối đa")
    .replace("Chênh lệch điểm đôi vượt scoreGap", "Hai người chênh điểm quá mức cho phép")
    .replace("AI confidence thấp", "AI không chắc đã đọc đúng dòng này")
    .replace("trong chính file import", "trong danh sách này");

const MATCHED_BY = { phone: "số điện thoại", email: "email" };

function Player({ player, title }) {
  if (!player)
    return (
      <div>
        <strong>{title}</strong>
        <span className="kit-sub">Không có trong danh sách</span>
      </div>
    );
  const phone = player.sourcePhone || player.matchedUser?.phone || player.tempDraft?.phone;
  const other = player.matchedUser?.name;
  return (
    <div>
      <strong>{player.fullName || "Chưa có tên"}</strong>
      <span className="kit-sub">
        {[phone || "Chưa có số điện thoại", player.score ? `điểm ${fmtRating(player.score)}` : ""]
          .filter(Boolean)
          .join(" · ")}
      </span>
      <span className="kit-sub">
        {player.action === "match_existing"
          ? `Có tài khoản${other && other !== player.fullName ? ` “${other}”` : ""}, khớp theo ${
              MATCHED_BY[player.matchedBy] || player.matchedBy
            }`
          : player.action === "create_temp"
          ? `Sẽ tạo tài khoản mới${player.tempDraft?.email ? `: ${player.tempDraft.email}` : ""}`
          : "Thiếu thông tin"}
      </span>
    </div>
  );
}

function Row({ row, single, selected, onSelect, imported }) {
  const ready = row.status === "ready" && !imported;
  const issues = (row.issues || []).filter(Boolean);
  const names = [row.primary?.fullName, row.secondary?.fullName].filter(Boolean).join(", ");
  const merged = (row.sourceRowNumbers || []).length;
  return (
    <li
      className="kit-item rt-row"
      data-single={single || undefined}
      data-on={(ready && selected) || undefined}
    >
      <input
        type="checkbox"
        checked={ready && selected}
        disabled={!ready}
        onChange={() => onSelect(row.rowId)}
        aria-label={`Chọn ${names || `dòng ${row.sourceRowNumber}`}`}
      />
      <Player player={row.primary} title="Người 1" />
      {single ? null : <Player player={row.secondary} title="Người 2" />}
      <div className="rt-state">
        {imported ? (
          <Tag tone="good">Đã nhập</Tag>
        ) : (
          <StatusTag map={ROW_STATUS} value={row.status} />
        )}
        <span className="kit-sub">
          {`Dòng ${row.sourceRowNumber}${merged > 1 ? `, gộp ${merged} dòng` : ""}`}
        </span>
        <span className="kit-sub">
          {`Lệ phí: ${String(row.paymentStatus || "chưa rõ").toLowerCase()} · AI chắc ${Math.round(
            (Number(row.confidence) || 0) * 100
          )}%`}
        </span>
      </div>
      <div className="rt-more">
        {issues.length ? (
          <ul>
            {issues.map((t) => (
              <li key={t}>{readableIssue(t)}</li>
            ))}
          </ul>
        ) : null}
        <Fold title="Dữ liệu gốc">
          <div className="rt-raw">{row.sourcePreview || "Không có dữ liệu gốc."}</div>
          {row.notes ? <div className="rt-raw">Ghi chú: {brandAiCopy(row.notes)}</div> : null}
          {row.reasons?.length ? (
            <div className="rt-raw">Lý do của AI: {brandAiCopy(row.reasons.join("; "))}</div>
          ) : null}
        </Fold>
      </div>
    </li>
  );
}

// Danh sách đánh dấu ai đã đóng lệ phí, dùng cho cả nhập qua AI và nhập thẳng JSON
function PaidList({ rows, paid, onChange }) {
  const box = useRef(null);
  const all = rows.length > 0 && rows.every((r) => paid.has(r.id));
  useEffect(() => {
    if (box.current) box.current.indeterminate = paid.size > 0 && !all;
  }, [paid, all]);
  const toggle = (id) => {
    const next = new Set(paid);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    onChange(next);
  };
  return (
    <>
      <label className="rt-dialog-all" htmlFor="rt-paid-all">
        <input
          id="rt-paid-all"
          ref={box}
          type="checkbox"
          checked={all}
          onChange={(e) => onChange(new Set(e.target.checked ? rows.map((r) => r.id) : []))}
        />
        {`Đã thanh toán ${fmtNumber(paid.size)}/${fmtNumber(rows.length)}`}
      </label>
      <ul className="rt-pays">
        {rows.map((r) => (
          <li key={r.id}>
            <label className="rt-pay" htmlFor={`rt-paid-${r.id}`}>
              <input
                id={`rt-paid-${r.id}`}
                type="checkbox"
                checked={paid.has(r.id)}
                onChange={() => toggle(r.id)}
              />
              <span>
                <strong>{r.name}</strong>
                <span className="kit-sub">{r.note}</span>
              </span>
              <Tag tone={paid.has(r.id) ? "good" : "warn"}>
                {paid.has(r.id) ? "Đã thanh toán" : "Chưa thanh toán"}
              </Tag>
            </label>
          </li>
        ))}
      </ul>
    </>
  );
}

function CommitDialog({ rows, single, busy, onClose, onSubmit }) {
  const [mode, setMode] = useState("list"); // list: theo danh sách gốc | manual: tự đánh dấu
  const [paid, setPaid] = useState(() => new Set());
  const paidInList = rows.filter((r) => r.paymentStatusKey === "paid").length;
  const items = rows.map((r) => ({
    id: r.rowId,
    name: [r.primary?.fullName, single ? "" : r.secondary?.fullName].filter(Boolean).join(" / "),
    note: `Dòng ${r.sourceRowNumber} · danh sách ghi: ${String(
      r.paymentStatus || "chưa rõ"
    ).toLowerCase()}`,
  }));
  return (
    <Dialog open onClose={() => !busy && onClose()} fullWidth maxWidth="sm">
      <DialogTitle>{`Nhập ${fmtNumber(rows.length)} đăng ký`}</DialogTitle>
      <DialogContent dividers>
        <span className="rt-label">Trạng thái thanh toán lấy từ đâu?</span>
        <Segments
          label="Trạng thái thanh toán"
          value={mode}
          onChange={setMode}
          options={[
            { value: "list", label: "Theo danh sách gốc" },
            { value: "manual", label: "Tự đánh dấu" },
          ]}
        />
        {mode === "list" ? (
          <p className="kit-sub rt-gap">
            {`Danh sách ghi ${fmtNumber(paidInList)} đăng ký đã thanh toán. ${fmtNumber(
              rows.length - paidInList
            )} đăng ký còn lại, kể cả chỗ AI không rõ, được lưu là chưa thanh toán.`}
          </p>
        ) : (
          <PaidList rows={items} paid={paid} onChange={setPaid} />
        )}
      </DialogContent>
      <DialogActions>
        <Button variant="outlined" color="inherit" disabled={busy} onClick={onClose}>
          Huỷ
        </Button>
        <Button
          variant="contained"
          disabled={busy}
          startIcon={busy ? <CircularProgress size={16} color="inherit" /> : undefined}
          onClick={() =>
            onSubmit(
              mode === "manual"
                ? { paidRowIds: items.map((i) => i.id).filter((i) => paid.has(i)) }
                : {}
            )
          }
        >
          {busy ? "Đang nhập…" : `Nhập ${fmtNumber(rows.length)} đăng ký`}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

function QuickJsonDialog({ teams, busy, onClose, onSubmit }) {
  const [paid, setPaid] = useState(() => new Set());
  const items = teams.map((t) => ({
    id: t.rowId,
    name: `${t.fullName1 || "Chưa có tên"} / ${t.fullName2 || "Chưa có tên"}`,
    note: `Đội thứ ${t.rowNumber} trong tệp`,
  }));
  return (
    <Dialog open onClose={() => !busy && onClose()} fullWidth maxWidth="sm">
      <DialogTitle>{`Nhập ${fmtNumber(teams.length)} cặp từ tệp JSON`}</DialogTitle>
      <DialogContent dividers>
        <p className="kit-sub" style={{ margin: 0 }}>
          Hệ thống tạo tài khoản cho từng người rồi đăng ký vào giải. Đánh dấu những cặp đã đóng lệ
          phí.
        </p>
        <PaidList rows={items} paid={paid} onChange={setPaid} />
      </DialogContent>
      <DialogActions>
        <Button variant="outlined" color="inherit" disabled={busy} onClick={onClose}>
          Huỷ
        </Button>
        <Button
          variant="contained"
          disabled={busy || !teams.length}
          startIcon={busy ? <CircularProgress size={16} color="inherit" /> : undefined}
          onClick={() => onSubmit(paid)}
        >
          {busy ? "Đang nhập…" : `Nhập ${fmtNumber(teams.length)} cặp`}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

function Diagnostics({ info }) {
  if (!info?.hasErrors && !info?.hasWarnings) return null;
  const env = info.environment || {};
  const stages = (info.stages || [])
    .filter((s) => (info.hasErrors ? !s.ok : s.attempts?.length > 0))
    .slice(0, 4);
  const gateway =
    env.gatewayReachable === false
      ? "Không kết nối được"
      : env.gatewayLoggedIn === false
      ? "Chưa đăng nhập"
      : env.gatewayHealthy === false
      ? "Không ổn định"
      : env.gatewayStatusChecked
      ? "Đang phản hồi"
      : "Chưa kiểm tra";
  return (
    <Alert severity={info.hasErrors ? "error" : "warning"}>
      <strong>
        {info.hasErrors ? "AI gặp lỗi khi đọc danh sách" : "AI đọc được nhưng có cảnh báo"}
      </strong>
      {info.summary ? <div>{brandAiCopy(info.summary)}</div> : null}
      <Fold>
        <Facts
          rows={[
            ["Dịch vụ AI", env.provider === "catgpt" ? "Pikora" : "Dịch vụ cũ"],
            ["Mô hình", env.configuredModel || "Chưa đặt"],
            ["Địa chỉ dịch vụ", env.configuredBaseUrl || "Gọi thẳng, không qua trung gian"],
            ["Mô hình dự phòng", env.directFallbackEnabled ? env.directFallbackModel : "Không có"],
            env.gatewayStatusUrl
              ? [
                  "Tình trạng Pikora",
                  [gateway, env.gatewayStatusUrl, brandAiCopy(env.gatewayStatusSummary)]
                    .filter(Boolean)
                    .join(" · "),
                ]
              : null,
            info.fileType ? ["Loại tệp", info.fileType] : null,
            info.responseMode ? ["Kiểu kết quả", info.responseMode] : null,
            info.artifactSource ? ["Nguồn kết quả", info.artifactSource] : null,
            typeof info.artifactManifestAvailable === "boolean"
              ? ["Có danh mục tệp kết quả", info.artifactManifestAvailable ? "Có" : "Không"]
              : null,
            info.completionId ? ["Mã lượt gọi", info.completionId] : null,
            info.availableModels?.length
              ? ["Mô hình dùng được", info.availableModels.join(", ")]
              : null,
            ...stages.map((s) => [
              `Bước: ${STEPS[s.stage] || s.stage || "chưa rõ"}`,
              brandAiCopy(s.message || "Lỗi"),
            ]),
          ]}
        />
      </Fold>
    </Alert>
  );
}

function Result({ result, onDownloaded }) {
  const [showPass, setShowPass] = useState(false);
  const [page, setPage] = useState(1);
  const credentials = result.credentials || [];
  const failed = (result.results || []).filter((r) => r.status === "failed");
  const model = useMemo(() => buildCredentialExportModel(credentials), [credentials]);
  const columns = model.columns.filter((c) => !["rowId", "userId"].includes(c));
  const pages = Math.ceil(model.rows.length / 10);
  const save = (type) => {
    const name = buildExportFilename("tai-khoan-vua-tao", type);
    if (type === "xlsx") downloadXlsx(name, credentials);
    if (type === "csv") downloadCsv(name, toCsvFromTable(model.columns, model.rows));
    if (type === "json")
      downloadTextFile(
        name,
        JSON.stringify(credentials, null, 2),
        "application/json;charset=utf-8",
        true
      );
    onDownloaded();
  };
  return (
    <Section
      title="Kết quả nhập"
      desc={`Đã xử lý ${fmtNumber((result.results || []).length)} dòng.`}
      actions={
        credentials.length ? (
          <>
            <Button size="small" variant="outlined" color="inherit" onClick={() => save("xlsx")}>
              Tải tài khoản mới (Excel)
            </Button>
            <MoreMenu
              label="Kiểu tệp khác"
              items={[
                { label: "Tải tệp CSV", icon: "download", onClick: () => save("csv") },
                { label: "Tải tệp JSON", icon: "data_object", onClick: () => save("json") },
              ]}
            />
          </>
        ) : null
      }
    >
      <div className="kit-stack">
        <Stats
          items={[
            {
              label: "Đăng ký đã tạo",
              value: fmtNumber(result.createdRegistrations),
              tone: "good",
            },
            { label: "Tài khoản mới", value: fmtNumber(result.createdUsers) },
            {
              label: "Không nhập được",
              value: fmtNumber(failed.length),
              tone: failed.length ? "bad" : undefined,
            },
          ]}
        />
        {failed.length ? (
          <Alert severity="error">
            <strong>{`${fmtNumber(failed.length)} dòng chưa được nhập`}</strong>
            <ul style={{ margin: "4px 0 0", paddingLeft: 18 }}>
              {failed.map((r) => (
                <li key={r.rowId}>{`Dòng ${r.rowNumber}: ${
                  readableIssue(r.error) || "không rõ lý do"
                }`}</li>
              ))}
            </ul>
          </Alert>
        ) : null}
        {credentials.length ? (
          <>
            <Alert
              severity="warning"
              action={
                <Button size="small" color="inherit" onClick={() => setShowPass((v) => !v)}>
                  {showPass ? "Che mật khẩu" : "Hiện mật khẩu"}
                </Button>
              }
            >
              Tải danh sách tài khoản về trước khi rời trang. Trang quản trị chưa có chỗ xem lại mật
              khẩu này.
            </Alert>
            <div className="rt-scroll">
              <table className="kit-table">
                <thead>
                  <tr>
                    {columns.map((c) => (
                      <th key={c}>
                        {c === "slot" ? "Người thứ" : CREDENTIAL_LABELS[c] || prettifyFieldLabel(c)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {model.rows.slice((page - 1) * 10, page * 10).map((r, i) => (
                    <tr key={`${r.userId || r.rowId}-${i + 1}`}>
                      {columns.map((c) => (
                        <td key={c}>{c === "password" && r[c] && !showPass ? "••••••••" : r[c]}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {pages > 1 ? (
              <Pagination count={pages} page={page} onChange={(_, v) => setPage(v)} size="small" />
            ) : null}
          </>
        ) : result.createdRegistrations ? (
          <span className="kit-sub">
            Mọi người trong danh sách đều đã có tài khoản, không phải tạo thêm.
          </span>
        ) : null}
      </div>
    </Section>
  );
}

export default function AiRegistrationImportPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const tournamentId = searchParams.get("t") || "";
  const authToken = useSelector((state) => state.auth.userInfo?.token || "");

  const [inputMode, setInputMode] = useState("sheet");
  const [sheetUrl, setSheetUrl] = useState("");
  const [rawText, setRawText] = useState("");
  const [importFile, setImportFile] = useState(null);
  const [importFileSnapshot, setImportFileSnapshot] = useState("");
  const [adminPrompt, setAdminPrompt] = useState("");

  const [previewData, setPreviewData] = useState(null);
  const [errorDiagnostics, setErrorDiagnostics] = useState(null);
  const [previewing, setPreviewing] = useState(false);
  const [progress, setProgress] = useState(NO_PROGRESS);

  const [selected, setSelected] = useState(() => new Set());
  const [imported, setImported] = useState(() => new Set());
  const [filter, setFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [committingOpen, setCommittingOpen] = useState(false);
  const [quickTeams, setQuickTeams] = useState(null);
  const [commitResult, setCommitResult] = useState(null);
  const [downloaded, setDownloaded] = useState(false);

  const fileInput = useRef(null);
  const jsonInput = useRef(null);
  const checkRef = useRef(null);
  const resultRef = useRef(null);
  const allBox = useRef(null);

  const tour = useGetTournamentQuery(tournamentId || skipToken, {
    refetchOnMountOrArgChange: true,
  });
  const [commitImport, { isLoading: committing }] = useCommitAiRegistrationImportMutation();
  const [quickImportJson, { isLoading: quickImporting }] =
    useQuickImportAiRegistrationJsonMutation();

  const tournament = tour.currentData;
  const single = String(tournament?.eventType || "double") === "single";
  const rows = previewData?.rows || [];
  const readyRows = rows.filter((r) => r.status === "ready" && !imported.has(r.rowId));
  const selectedRows = readyRows.filter((r) => selected.has(r.rowId));
  const shown = filter === "all" ? rows : rows.filter((r) => r.status === filter);
  const pages = Math.max(1, Math.ceil(shown.length / PAGE_SIZE));
  const allSelected = readyRows.length > 0 && selectedRows.length === readyRows.length;
  const busy = previewing || committing || quickImporting;
  const unsavedAccounts = Boolean(commitResult?.credentials?.length) && !downloaded;

  useEffect(() => {
    if (allBox.current) allBox.current.indeterminate = selectedRows.length > 0 && !allSelected;
  }, [selectedRows.length, allSelected]);
  useEffect(() => {
    if (commitResult) resultRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [commitResult]);
  useEffect(() => {
    if (!unsavedAccounts) return undefined;
    const warn = (e) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [unsavedAccounts]);

  const clearPreview = () => {
    setPreviewData(null);
    setErrorDiagnostics(null);
    setProgress(NO_PROGRESS);
    setSelected(new Set());
    setImported(new Set());
    setFilter("all");
    setPage(1);
  };

  const changeTournament = async (id) => {
    if (
      !id &&
      previewData &&
      !(await confirmDialog({
        title: "Chọn giải khác?",
        text: "Kết quả AI vừa đọc được đối chiếu theo giải này nên sẽ bị bỏ. Danh sách bạn đưa vào vẫn còn.",
        confirm: "Chọn giải khác",
      }))
    )
      return;
    clearPreview();
    setSearchParams(id ? { t: id } : {});
  };

  const pushProgress = (payload = {}) => {
    const next = {
      step: payload.step || "working",
      progress: Math.max(0, Math.min(100, Number(payload.progress) || 0)),
      message: payload.message || "Hệ thống đang xử lý dữ liệu...",
    };
    setProgress((prev) => ({
      ...next,
      logs: [
        ...prev.logs,
        { id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, ...next },
      ].slice(-8),
    }));
  };

  const pickFile = async (event) => {
    const file = event.target.files?.[0] || null;
    event.target.value = "";
    if (!file) return;
    try {
      const snapshot = await buildImportFileSnapshot(file);
      setImportFile(file);
      setImportFileSnapshot(snapshot);
    } catch (error) {
      setImportFile(null);
      setImportFileSnapshot("");
      toast.error(errorText(error, "Không đọc được tệp này."));
    }
  };

  const pickJson = async (event) => {
    const file = event.target.files?.[0] || null;
    event.target.value = "";
    if (!file) return;
    try {
      const snapshot = await buildImportFileSnapshot(file);
      const teams = await parseQuickJsonTeamsFile(file);
      setInputMode("file");
      setImportFile(file);
      setImportFileSnapshot(snapshot);
      setQuickTeams(teams);
    } catch (error) {
      toast.error(errorText(error, "Không đọc được tệp JSON này."));
    }
  };

  const canPreview = Boolean(
    tournament &&
      (inputMode === "sheet" ? sheetUrl.trim() : inputMode === "file" ? importFile : rawText.trim())
  );

  const readList = async () => {
    clearPreview();
    setPreviewing(true);
    if (!unsavedAccounts) setCommitResult(null);
    setProgress({ ...NO_PROGRESS, progress: 1, step: "init", message: "Đang bắt đầu đọc." });
    setTimeout(() => checkRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
    try {
      let body;
      if (inputMode === "sheet") {
        body = { sheetUrl: sheetUrl.trim(), adminPrompt: adminPrompt.trim() };
      } else if (inputMode === "file") {
        body = new FormData();
        body.append("file", importFile);
        body.append("rawText", importFileSnapshot || "");
        body.append("adminPrompt", adminPrompt.trim());
      } else {
        body = { rawText: rawText.trim(), adminPrompt: adminPrompt.trim() };
      }
      let streamed = null;
      let failure = null;
      const res = await streamPreviewImport({
        tourId: tournamentId,
        body,
        token: authToken,
        onEvent: (name, payload) => {
          if (name === "progress") pushProgress(payload);
          if (name === "complete") streamed = payload;
          if (name === "error") {
            failure = new Error(payload?.message || "Không đọc được danh sách này.");
            failure.aiDiagnostics = payload?.aiDiagnostics || null;
          }
        },
      });
      if (failure) throw failure;
      const result = res || streamed;
      if (!result)
        throw new Error("Máy chủ ngắt kết nối trước khi trả kết quả. Bấm đọc lại danh sách.");
      pushProgress({ step: "complete", progress: 100, message: "Đã đọc xong danh sách." });
      setPreviewData(result);
      setSelected(
        new Set((result.rows || []).filter((r) => r.status === "ready").map((r) => r.rowId))
      );
    } catch (error) {
      pushProgress({
        step: "error",
        progress: 100,
        message: errorText(error, "Không đọc được danh sách này."),
      });
      setErrorDiagnostics(error?.aiDiagnostics || null);
    } finally {
      setPreviewing(false);
    }
  };

  // Còn mật khẩu chưa tải về thì cộng dồn kết quả, không để lần nhập sau xoá mất
  const keepResult = (res) => {
    setCommitResult((prev) => {
      if (!prev || !unsavedAccounts) return res;
      const again = new Set((res.results || []).map((r) => r.rowId));
      return {
        ...res,
        createdRegistrations: prev.createdRegistrations + res.createdRegistrations,
        createdUsers: prev.createdUsers + res.createdUsers,
        credentials: [...prev.credentials, ...(res.credentials || [])],
        results: [
          ...(prev.results || []).filter((r) => r.status !== "failed" || !again.has(r.rowId)),
          ...(res.results || []),
        ],
      };
    });
    setDownloaded(false);
  };

  const commit = async (options) => {
    try {
      const res = await commitImport({
        tourId: tournamentId,
        body: { rows: selectedRows, ...options },
      }).unwrap();
      const done = (res.results || []).filter((r) => r.status === "created").map((r) => r.rowId);
      setImported((prev) => new Set([...prev, ...done]));
      keepResult(res);
      setCommittingOpen(false);
      if (res.createdRegistrations)
        toast.success(`Đã tạo ${fmtNumber(res.createdRegistrations)} đăng ký.`);
      else toast.error("Chưa tạo được đăng ký nào. Xem lý do ở phần kết quả.");
    } catch (error) {
      toast.error(errorText(error, "Không nhập được danh sách này."));
    }
  };

  const commitJson = async (paid) => {
    try {
      const res = await quickImportJson({
        tourId: tournamentId,
        body: { teams: quickTeams.map((t) => ({ ...t, paid: paid.has(t.rowId) })) },
      }).unwrap();
      keepResult(res);
      setQuickTeams(null);
      if (res.createdRegistrations)
        toast.success(`Đã tạo ${fmtNumber(res.createdRegistrations)} đăng ký.`);
      else toast.error("Chưa tạo được đăng ký nào. Xem lý do ở phần kết quả.");
    } catch (error) {
      toast.error(errorText(error, "Không nhập được tệp JSON này."));
    }
  };

  const toggle = (rowId) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(rowId)) next.delete(rowId);
      else next.add(rowId);
      return next;
    });

  const summary = previewData?.summary;
  const analysis = previewData?.analysis;
  const failed = progress.step === "error";
  const countOf = (status) => rows.filter((r) => r.status === status).length;
  const chooseFilter = (value) => {
    setFilter(value);
    setPage(1);
  };

  return (
    <DashboardLayout>
      <DashboardNavbar />
      <PageTop
        desc="Đưa vào một danh sách đăng ký bất kỳ, AI tách thành từng cặp để bạn kiểm tra trước khi lưu."
        actions={
          <MoreMenu
            items={[
              {
                label: "Nhập thẳng tệp JSON đội đôi",
                icon: "data_object",
                hint: !tournament
                  ? "Chọn giải trước."
                  : single
                  ? "Chỉ dùng cho giải đánh đôi."
                  : "Không qua AI, tạo tài khoản mới cho từng người.",
                disabled: !tournament || single || busy,
                onClick: () => jsonInput.current?.click(),
              },
            ]}
          />
        }
      />
      <input ref={jsonInput} hidden type="file" accept=".json" onChange={pickJson} />
      <div className="kit-stack">
        <Section title="1. Chọn giải">
          <TournamentPicker
            id={tournamentId}
            tournament={tournament}
            loading={tour.isFetching}
            error={tour.error}
            onRetry={tour.refetch}
            onChange={changeTournament}
            disabled={busy}
          />
        </Section>

        <Section title="2. Đưa danh sách vào">
          <Segments
            label="Cách đưa danh sách vào"
            value={inputMode}
            onChange={setInputMode}
            options={[
              { value: "sheet", label: "Google Sheet" },
              { value: "file", label: "Tệp trên máy" },
              { value: "paste", label: "Dán nội dung" },
            ]}
          />
          <div className="rt-fields rt-gap">
            {inputMode === "sheet" ? (
              <div className="rt-wide">
                <TextField
                  fullWidth
                  label="Đường dẫn Google Sheet"
                  value={sheetUrl}
                  onChange={(e) => setSheetUrl(e.target.value)}
                  placeholder="https://docs.google.com/spreadsheets/d/…"
                  helperText="Bảng tính phải để chế độ ai có đường dẫn cũng xem được."
                />
              </div>
            ) : null}
            {inputMode === "file" ? (
              <div className="rt-wide">
                <div className="rt-actions">
                  <Button
                    variant="outlined"
                    color="inherit"
                    startIcon={<Icon>upload_file</Icon>}
                    onClick={() => fileInput.current?.click()}
                  >
                    {importFile ? "Chọn tệp khác" : "Chọn tệp"}
                  </Button>
                  <span className="kit-sub">
                    {importFile
                      ? `Đã chọn ${importFile.name}`
                      : "Nhận tệp Excel, CSV, TXT hoặc JSON."}
                  </span>
                </div>
                <input ref={fileInput} hidden type="file" accept={FILE_TYPES} onChange={pickFile} />
              </div>
            ) : null}
            {inputMode === "paste" ? (
              <div className="rt-wide">
                <TextField
                  fullWidth
                  multiline
                  minRows={7}
                  label="Danh sách đăng ký"
                  value={rawText}
                  onChange={(e) => setRawText(e.target.value)}
                  placeholder="Chép từ Google Sheet, Excel, Zalo rồi dán vào đây"
                />
              </div>
            ) : null}
            <div className="rt-wide">
              <TextField
                fullWidth
                multiline
                minRows={2}
                label="Dặn thêm cho AI (không bắt buộc)"
                value={adminPrompt}
                onChange={(e) => setAdminPrompt(e.target.value)}
                placeholder="Ví dụ: dòng có ghi HUỶ thì bỏ qua"
                helperText="AI không thấy màu ô. Muốn bỏ dòng tô đỏ thì phải có chữ đánh dấu trong danh sách."
              />
            </div>
          </div>
          <div className="rt-actions rt-gap">
            <Button
              variant={previewData ? "outlined" : "contained"}
              color={previewData ? "inherit" : "primary"}
              disabled={!canPreview || busy}
              startIcon={previewing ? <CircularProgress size={16} color="inherit" /> : undefined}
              onClick={readList}
            >
              {previewing ? "Đang đọc…" : previewData ? "Đọc lại danh sách" : "Đọc danh sách"}
            </Button>
            <span className="kit-sub">
              {!tournament
                ? "Chọn giải ở bước 1 trước."
                : "Bước này chưa lưu gì. Người thiếu số điện thoại hoặc email vẫn nhập được, hệ thống tạo tài khoản tạm cho họ."}
            </span>
          </div>
        </Section>

        <div ref={checkRef} className="rt-anchor">
          <Section
            title="3. Kiểm tra và nhập"
            flush={Boolean(previewData)}
            className="rt-check"
            actions={
              previewData?.exports?.length ? (
                <MoreMenu
                  label="Tải kết quả AI đọc được"
                  icon="download"
                  items={previewData.exports.map((item) => ({
                    label: EXPORTS[item.key] || item.label || "Tải tệp",
                    icon: "download",
                    onClick: () => downloadPreviewExport(item),
                  }))}
                />
              ) : null
            }
          >
            {previewing || failed ? (
              <div className="rt-progress">
                {failed ? (
                  <Alert
                    severity="error"
                    action={
                      <Button
                        size="small"
                        color="inherit"
                        disabled={!canPreview}
                        onClick={readList}
                      >
                        Đọc lại
                      </Button>
                    }
                  >
                    {brandAiCopy(progress.message)}
                  </Alert>
                ) : (
                  <>
                    <div className="rt-step">
                      <span>{STEPS[progress.step] || "Đang xử lý"}</span>
                      <span>{Math.round(progress.progress)}%</span>
                    </div>
                    <LinearProgress
                      variant={progress.progress > 0 ? "determinate" : "indeterminate"}
                      value={progress.progress}
                    />
                    <span className="kit-sub">
                      Danh sách dài có thể mất vài phút. Đừng đóng trang này.
                    </span>
                  </>
                )}
                {failed ? <Diagnostics info={errorDiagnostics} /> : null}
                {progress.logs.length ? (
                  <Fold title="Nhật ký xử lý">
                    {progress.logs.slice(-5).map((l) => (
                      <div key={l.id}>
                        {brandAiCopy(
                          `${Math.round(l.progress)}%, ${STEPS[l.step] || l.step}: ${l.message}`
                        )}
                      </div>
                    ))}
                  </Fold>
                ) : null}
              </div>
            ) : null}

            {!previewing && !failed && !previewData ? (
              <Empty
                icon="fact_check"
                title="Chưa có danh sách để kiểm tra"
                text="Sau khi AI đọc xong, từng cặp hiện ở đây để bạn xem lại và chọn nhập."
              />
            ) : null}

            {previewData ? (
              <>
                <div className="kit-stack rt-pad">
                  <Stats
                    items={[
                      {
                        label: "Nhập được",
                        value: fmtNumber(summary?.readyRows),
                        tone: "good",
                        active: filter === "ready",
                        onClick: () => chooseFilter(filter === "ready" ? "all" : "ready"),
                      },
                      {
                        label: "Cần xem lại",
                        value: fmtNumber(summary?.reviewRows),
                        tone: summary?.reviewRows ? "warn" : undefined,
                        active: filter === "needs_review",
                        onClick: () =>
                          chooseFilter(filter === "needs_review" ? "all" : "needs_review"),
                      },
                      { label: "Người đã có tài khoản", value: fmtNumber(summary?.matchedPlayers) },
                      { label: "Tài khoản sẽ tạo mới", value: fmtNumber(summary?.tempPlayers) },
                    ]}
                  />
                  {analysis ? (
                    <Alert severity={analysis.confidence >= 0.65 ? "info" : "warning"}>
                      {`AI hiểu đây là danh sách kiểu ${
                        LAYOUTS[analysis.layoutType] || "chưa rõ"
                      }, ${
                        STYLES[analysis.registrationStyle] || "chưa rõ cách ghi đăng ký"
                      }. Nếu không đúng, dặn thêm cho AI rồi đọc lại.`}
                      {analysis.notes ? <div>{brandAiCopy(analysis.notes)}</div> : null}
                    </Alert>
                  ) : null}
                  <Diagnostics info={previewData.aiDiagnostics} />
                  <div className="rt-actions">
                    <Segments
                      label="Lọc theo tình trạng"
                      value={filter}
                      onChange={chooseFilter}
                      options={[
                        { value: "all", label: "Tất cả", count: rows.length },
                        { value: "ready", label: "Nhập được", count: countOf("ready") },
                        {
                          value: "needs_review",
                          label: "Cần xem lại",
                          count: countOf("needs_review"),
                        },
                        { value: "skip", label: "Bỏ qua", count: countOf("skip") },
                      ]}
                    />
                    <span className="kit-sub">
                      {`Danh sách gốc có ${fmtNumber(
                        summary?.sourceRows
                      )} dòng, AI gom thành ${fmtNumber(
                        summary?.candidateGroups || rows.length
                      )} hồ sơ${
                        summary?.truncated ? `, chỉ hiện ${fmtNumber(rows.length)} dòng đầu` : ""
                      }.`}
                    </span>
                  </div>
                </div>
                {readyRows.length ? (
                  <label className="rt-all" htmlFor="rt-all">
                    <input
                      id="rt-all"
                      ref={allBox}
                      type="checkbox"
                      checked={allSelected}
                      onChange={(e) =>
                        setSelected(new Set(e.target.checked ? readyRows.map((r) => r.rowId) : []))
                      }
                    />
                    {`Chọn tất cả ${fmtNumber(readyRows.length)} đăng ký nhập được`}
                  </label>
                ) : null}
                {shown.length ? (
                  <ul className="kit-list">
                    {shown.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).map((r) => (
                      <Row
                        key={r.rowId}
                        row={r}
                        single={single}
                        selected={selected.has(r.rowId)}
                        imported={imported.has(r.rowId)}
                        onSelect={toggle}
                      />
                    ))}
                  </ul>
                ) : (
                  <Empty
                    icon="filter_alt_off"
                    title={
                      rows.length ? "Không có dòng nào ở nhóm này" : "AI không tìm thấy đăng ký nào"
                    }
                    text={
                      rows.length ? "" : "Kiểm tra lại danh sách, hoặc dặn thêm cho AI rồi đọc lại."
                    }
                  />
                )}
                {pages > 1 ? (
                  <div className="kit-pager">
                    <span>{`${fmtNumber(shown.length)} dòng`}</span>
                    <Pagination
                      color="primary"
                      count={pages}
                      page={page}
                      onChange={(_, v) => setPage(v)}
                    />
                  </div>
                ) : null}
              </>
            ) : null}
          </Section>
        </div>

        {commitResult ? (
          <div ref={resultRef} className="rt-anchor">
            <Result result={commitResult} onDownloaded={() => setDownloaded(true)} />
          </div>
        ) : null}

        {readyRows.length ? (
          <div className="rt-bar">
            <div>
              <strong>{`Đang chọn ${fmtNumber(selectedRows.length)}/${fmtNumber(
                readyRows.length
              )} đăng ký nhập được`}</strong>
              <span className="kit-sub">Bước sau hỏi về lệ phí rồi mới lưu vào giải.</span>
            </div>
            <Button
              variant="contained"
              disabled={!selectedRows.length || busy}
              onClick={() => setCommittingOpen(true)}
            >
              {`Nhập ${fmtNumber(selectedRows.length)} đăng ký`}
            </Button>
          </div>
        ) : null}
      </div>
      <Footer />

      {committingOpen ? (
        <CommitDialog
          rows={selectedRows}
          single={single}
          busy={committing}
          onClose={() => setCommittingOpen(false)}
          onSubmit={commit}
        />
      ) : null}
      {quickTeams ? (
        <QuickJsonDialog
          teams={quickTeams}
          busy={quickImporting}
          onClose={() => setQuickTeams(null)}
          onSubmit={commitJson}
        />
      ) : null}
    </DashboardLayout>
  );
}
