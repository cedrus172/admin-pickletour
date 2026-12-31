// Hộp nhập danh sách vận động viên từ Excel, CSV: chọn tệp, chỉ cột, kiểm tra thử rồi mới nhập thật.
/* eslint-disable react/prop-types */
import { useMemo, useRef, useState } from "react";
import Icon from "@mui/material/Icon";
import * as XLSX from "xlsx";

import {
  Alert,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  TextField,
} from "dreamspos/ui";
import { SwitchRow } from "dreamspos/kit";
import { useImportRosterMutation } from "slices/tournamentsApiSlice";
import "./tournamentRegistrations.css";

const NONE = "-1";

function guessCol(headers, keywords) {
  for (let i = 0; i < headers.length; i += 1) {
    const h = String(headers[i] || "").toLowerCase();
    if (keywords.some((k) => h.includes(k))) return String(i);
  }
  return NONE;
}

// Đoán cột: name (theo thứ tự xuất hiện), phone, score
function autoMap(headers, singles) {
  const nameCols = [];
  headers.forEach((h, i) => {
    const s = String(h || "").toLowerCase();
    if (s.includes("tên") || s.includes("name") || s.includes("họ")) nameCols.push(String(i));
  });
  const phoneCols = [];
  headers.forEach((h, i) => {
    const s = String(h || "").toLowerCase();
    if (s.includes("sđt") || s.includes("sdt") || s.includes("phone") || s.includes("điện thoại"))
      phoneCols.push(String(i));
  });
  const scoreCols = [];
  headers.forEach((h, i) => {
    const s = String(h || "").toLowerCase();
    if (s.includes("điểm") || s.includes("trình") || s.includes("score")) scoreCols.push(String(i));
  });
  return {
    p1Name: nameCols[0] ?? guessCol(headers, ["tên", "name"]),
    p1Phone: phoneCols[0] ?? NONE,
    p1Score: scoreCols[0] ?? NONE,
    p2Name: singles ? NONE : nameCols[1] ?? NONE,
    p2Phone: singles ? NONE : phoneCols[1] ?? NONE,
    p2Score: singles ? NONE : scoreCols[1] ?? NONE,
  };
}

const cellAt = (row, colStr) => {
  const c = Number(colStr);
  if (!Number.isInteger(c) || c < 0) return "";
  const v = row[c];
  return v === undefined || v === null ? "" : String(v).trim();
};

export default function RosterImportDialog({ open, onClose, tournamentId, eventType, onDone }) {
  const singles = String(eventType || "").toLowerCase().startsWith("single");
  const fileRef = useRef(null);
  const [fileName, setFileName] = useState("");
  const [rows, setRows] = useState([]); // array of arrays (raw)
  const [hasHeader, setHasHeader] = useState(true);
  const [map, setMap] = useState(null);
  const [markInternal, setMarkInternal] = useState(true);
  const [preview, setPreview] = useState(null);
  const [parseErr, setParseErr] = useState("");

  const [importRoster, { isLoading }] = useImportRosterMutation();
  const [result, setResult] = useState(null);

  const headers = rows[0] || [];
  const maxCols = useMemo(
    () => rows.reduce((m, r) => Math.max(m, r.length), 0),
    [rows]
  );
  const colOptions = useMemo(() => {
    const opts = [{ v: NONE, label: "Bỏ qua" }];
    for (let i = 0; i < maxCols; i += 1) {
      const label = hasHeader ? String(headers[i] || `Cột ${i + 1}`) : `Cột ${i + 1}`;
      opts.push({ v: String(i), label: `${i + 1}. ${label}` });
    }
    return opts;
  }, [maxCols, headers, hasHeader]);

  const reset = () => {
    setRows([]);
    setFileName("");
    setMap(null);
    setPreview(null);
    setResult(null);
    setParseErr("");
    if (fileRef.current) fileRef.current.value = "";
  };

  const handleFile = async (e) => {
    setParseErr("");
    setPreview(null);
    setResult(null);
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: "array" });
      const ws = wb.Sheets[wb.SheetNames[0]];
      const aoa = XLSX.utils.sheet_to_json(ws, { header: 1, blankrows: false, defval: "" });
      const clean = aoa.filter((r) => r.some((c) => String(c).trim() !== ""));
      if (!clean.length) {
        setParseErr("Tệp này không có dòng dữ liệu nào.");
        return;
      }
      setRows(clean);
      setMap(autoMap(clean[0] || [], singles));
    } catch (err) {
      setParseErr(`Không đọc được tệp. Kiểm tra lại tệp Excel hoặc CSV rồi chọn lại. (${err?.message || err})`);
    }
  };

  const buildPairs = () => {
    const body = hasHeader ? rows.slice(1) : rows;
    return body
      .map((r) => ({
        p1: {
          name: cellAt(r, map.p1Name),
          phone: cellAt(r, map.p1Phone),
          score: cellAt(r, map.p1Score),
        },
        p2: singles
          ? { name: "", phone: "", score: "" }
          : {
              name: cellAt(r, map.p2Name),
              phone: cellAt(r, map.p2Phone),
              score: cellAt(r, map.p2Score),
            },
      }))
      .filter((p) => p.p1.name || p.p2.name);
  };

  // Đổi cách ghép cột sau khi kiểm tra thì kết quả kiểm tra cũ không còn đúng
  const change = (apply) => {
    apply();
    setPreview(null);
    setResult(null);
    setParseErr("");
  };

  const runDry = async () => {
    setResult(null);
    setParseErr("");
    try {
      const pairs = buildPairs();
      const res = await importRoster({ tourId: tournamentId, pairs, dryRun: true, markInternal }).unwrap();
      setPreview(res.summary);
    } catch (err) {
      setParseErr(err?.data?.message || err?.error || "Chưa kiểm tra được danh sách, thử lại sau.");
    }
  };

  const runImport = async () => {
    setParseErr("");
    try {
      const pairs = buildPairs();
      const res = await importRoster({ tourId: tournamentId, pairs, dryRun: false, markInternal }).unwrap();
      setResult(res.summary);
      onDone?.(res.summary);
    } catch (err) {
      setParseErr(err?.data?.message || err?.error || "Chưa nhập được danh sách, thử lại sau.");
    }
  };

  const downloadTemplate = () => {
    const header = singles
      ? ["Họ tên VĐV", "SĐT", "Điểm trình"]
      : ["Họ tên VĐV 1", "SĐT VĐV 1", "Điểm trình 1", "Họ tên VĐV 2", "SĐT VĐV 2", "Điểm trình 2"];
    const sample = singles
      ? ["Nguyễn Văn A", "0901234567", "3.5"]
      : ["Nguyễn Văn A", "0901234567", "3.5", "Trần Thị B", "", "3.0"];
    const ws = XLSX.utils.aoa_to_sheet([header, sample]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "DanhSach");
    XLSX.writeFile(wb, "mau-danh-sach-vdv.xlsx");
  };

  const colPick = (label, field) => (
    <TextField
      select
      fullWidth
      SelectProps={{ native: true }}
      label={label}
      value={map?.[field] ?? NONE}
      onChange={(e) => change(() => setMap((m) => ({ ...m, [field]: e.target.value })))}
    >
      {colOptions.map((o) => (
        <option key={o.v} value={o.v}>
          {o.label}
        </option>
      ))}
    </TextField>
  );

  const unit = singles ? "người" : "cặp";
  const bodyRows = hasHeader ? rows.slice(1) : rows;
  const previewRows = bodyRows.slice(0, 5);
  const hasRows = rows.length > 0 && Boolean(map);
  const canCheck = hasRows && map.p1Name && map.p1Name !== NONE;
  const columns = [
    [singles ? "Họ tên" : "Họ tên 1", "p1Name"],
    [singles ? "Số điện thoại" : "Số điện thoại 1", "p1Phone"],
    [singles ? "Điểm trình" : "Điểm trình 1", "p1Score"],
    ...(singles
      ? []
      : [
          ["Họ tên 2", "p2Name"],
          ["Số điện thoại 2", "p2Phone"],
          ["Điểm trình 2", "p2Score"],
        ]),
  ];

  let action = null;
  if (hasRows && !result) {
    action = preview ? (
      <Button variant="contained" onClick={runImport} disabled={isLoading || preview.validPairs === 0}>
        {isLoading ? "Đang nhập…" : `Nhập ${preview.validPairs || 0} ${unit}`}
      </Button>
    ) : (
      <Button variant="contained" onClick={runDry} disabled={isLoading || !canCheck}>
        {isLoading ? "Đang kiểm tra…" : "Kiểm tra danh sách"}
      </Button>
    );
  }

  return (
    <Dialog open={open} onClose={onClose} maxWidth="md" fullWidth>
      <DialogTitle>Nhập đăng ký từ Excel</DialogTitle>
      <DialogContent dividers>
        <div className="rg-steps">
          <p className="kit-sub" style={{ margin: 0 }}>
            Người có số điện thoại trùng với tài khoản trên PickleTour sẽ được ghép vào tài khoản đó.
            Người chưa có tài khoản sẽ được tạo tài khoản khách.
          </p>

          <section className="rg-step" data-done={hasRows || undefined}>
            <h6>
              <b>1</b>Chọn tệp danh sách
            </h6>
            <div className="kit-row">
              <Button variant="outlined" color="inherit" component="label" startIcon={<Icon>upload_file</Icon>}>
                {fileName ? "Chọn tệp khác" : "Chọn tệp Excel hoặc CSV"}
                <input ref={fileRef} type="file" hidden accept=".xlsx,.xls,.csv" onChange={handleFile} />
              </Button>
              <Button variant="text" color="inherit" startIcon={<Icon>download</Icon>} onClick={downloadTemplate}>
                Tải tệp mẫu
              </Button>
              {fileName ? <Chip label={fileName} onDelete={reset} /> : null}
            </div>
          </section>

          {hasRows ? (
            <>
              <section className="rg-step" data-done={canCheck || undefined}>
                <h6>
                  <b>2</b>Chỉ đúng cột cho từng thông tin
                </h6>
                <div className="kit-stack">
                  <div className="rg-map">
                    {colPick(singles ? "Họ tên (bắt buộc)" : "Người 1: họ tên (bắt buộc)", "p1Name")}
                    {colPick(singles ? "Số điện thoại" : "Người 1: số điện thoại", "p1Phone")}
                    {colPick(singles ? "Điểm trình" : "Người 1: điểm trình", "p1Score")}
                    {singles ? null : colPick("Người 2: họ tên (bắt buộc)", "p2Name")}
                    {singles ? null : colPick("Người 2: số điện thoại", "p2Phone")}
                    {singles ? null : colPick("Người 2: điểm trình", "p2Score")}
                  </div>
                  <div>
                    <SwitchRow
                      label="Dòng đầu tiên là tiêu đề"
                      hint="Bật thì dòng đầu không được tính là vận động viên."
                      checked={hasHeader}
                      onChange={(v) => change(() => setHasHeader(v))}
                    />
                    <SwitchRow
                      label="Giải nội bộ, không tính điểm trình"
                      hint="Nên bật cho giải cơ quan, công đoàn. Khi nhập, cả giải sẽ chuyển sang không tính điểm trình."
                      checked={markInternal}
                      onChange={(v) => change(() => setMarkInternal(v))}
                    />
                  </div>
                  <div>
                    <div className="kit-sub" style={{ marginBottom: 6 }}>
                      {bodyRows.length > 5
                        ? `Tệp có ${bodyRows.length} dòng, dưới đây là 5 dòng đầu.`
                        : `Tệp có ${bodyRows.length} dòng.`}
                    </div>
                    <div className="rg-scroll">
                      <table className="kit-table">
                        <thead>
                          <tr>
                            {columns.map(([label, key]) => (
                              <th key={key}>{label}</th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {previewRows.map((r, i) => (
                            // eslint-disable-next-line react/no-array-index-key
                            <tr key={i}>
                              {columns.map(([, key]) => (
                                <td key={key}>{cellAt(r, map[key]) || <span className="kit-sub">trống</span>}</td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              </section>

              <section className="rg-step" data-done={(preview && preview.validPairs > 0) || undefined}>
                <h6>
                  <b>3</b>Kiểm tra rồi nhập
                </h6>
                {preview ? (
                  <Alert severity={preview.invalidPairs > 0 ? "warning" : "success"}>
                    <div>
                      <b>{preview.validPairs}</b> {unit} nhập được
                      {preview.invalidPairs > 0 ? (
                        <>
                          , <b>{preview.invalidPairs}</b> {unit} bị lỗi và sẽ bỏ qua
                        </>
                      ) : null}
                      . Tạo mới <b>{preview.guestsToCreate}</b> tài khoản khách, ghép với{" "}
                      <b>{preview.reusedAccounts}</b> tài khoản có sẵn.
                    </div>
                    {preview.errors?.length ? (
                      <ul className="kit-ask-list">
                        {preview.errors.slice(0, 8).map((er) => (
                          <li key={er.row}>
                            Dòng dữ liệu thứ {er.row}: {er.reason}
                          </li>
                        ))}
                        {preview.errors.length > 8 ? <li>Và {preview.errors.length - 8} lỗi khác</li> : null}
                      </ul>
                    ) : null}
                  </Alert>
                ) : (
                  <p className="kit-sub" style={{ margin: 0 }}>
                    Bấm &quot;Kiểm tra danh sách&quot; để xem dòng nào lỗi. Bước này chưa ghi gì vào giải.
                  </p>
                )}
                {result ? (
                  <Alert severity="success" sx={{ mt: 1.5 }}>
                    Đã nhập <b>{result.registrationsCreated}</b> đăng ký, tạo <b>{result.guestsCreated}</b> tài
                    khoản khách
                    {result.skipped?.length ? `, bỏ qua ${result.skipped.length} dòng` : ""}.
                  </Alert>
                ) : null}
              </section>
            </>
          ) : null}
          {parseErr ? <Alert severity="error">{parseErr}</Alert> : null}
        </div>
      </DialogContent>
      <DialogActions>
        <Button variant="outlined" color="inherit" onClick={onClose}>
          Đóng
        </Button>
        {action}
      </DialogActions>
    </Dialog>
  );
}
