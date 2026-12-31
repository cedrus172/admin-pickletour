// Phần xử lý của trang Nhập đăng ký bằng AI: đọc tệp, gửi máy chủ đọc danh sách, xuất tài khoản mới tạo.
import * as XLSX from "xlsx";

const API_BASE_URL = String(process.env.REACT_APP_API_URL || "/api").replace(/\/$/, "");

const CREDENTIAL_FIELD_PRIORITY = [
  "rowId",
  "rowNumber",
  "userId",
  "name",
  "nickname",
  "phone",
  "email",
  "password",
];

export const CREDENTIAL_LABELS = {
  rowId: "Mã dòng",
  rowNumber: "Dòng",
  userId: "Mã tài khoản",
  name: "Họ tên",
  nickname: "Tên hiển thị",
  phone: "Số điện thoại",
  email: "Email",
  password: "Mật khẩu",
};

function serializeExportValue(value) {
  if (value === null || value === undefined) return "";
  if (Array.isArray(value) || typeof value === "object") {
    try {
      return JSON.stringify(value);
    } catch (error) {
      console.log("Cannot serialize export value", error);
      return String(value);
    }
  }
  return String(value);
}

export function prettifyFieldLabel(field) {
  if (!field) return "-";
  return String(field)
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^./, (char) => char.toUpperCase());
}

export function buildCredentialExportModel(rows) {
  const list = Array.isArray(rows) ? rows : [];
  const seen = new Set();
  const columns = [];
  const pushColumn = (field) => {
    if (!field || seen.has(field)) return;
    seen.add(field);
    columns.push(field);
  };

  CREDENTIAL_FIELD_PRIORITY.forEach((field) => {
    if (list.some((row) => Object.prototype.hasOwnProperty.call(row || {}, field))) {
      pushColumn(field);
    }
  });

  list.forEach((row) => {
    Object.keys(row || {}).forEach(pushColumn);
  });

  return {
    columns,
    rows: list.map((row) =>
      columns.reduce((acc, field) => {
        acc[field] = serializeExportValue(row?.[field]);
        return acc;
      }, {})
    ),
  };
}

export function toCsvFromTable(columns, rows) {
  if (!columns?.length) return "";
  const esc = (value) => {
    if (value === null || value === undefined) return "";
    const s = String(value);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [
    columns.join(","),
    ...rows.map((row) => columns.map((col) => esc(row[col])).join(",")),
  ].join("\n");
}

export function buildExportFilename(prefix, extension) {
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  return `${prefix}-${stamp}.${extension}`;
}

export function downloadTextFile(
  filename,
  content,
  mimeType = "text/plain;charset=utf-8",
  withBom = false
) {
  const normalized = String(content || "");
  const blob = new Blob([withBom ? `\uFEFF${normalized}` : normalized], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function downloadCsv(filename, csv) {
  downloadTextFile(filename, csv, "text/csv;charset=utf-8", true);
}

export function downloadXlsx(filename, rows) {
  const exportModel = buildCredentialExportModel(rows);
  const worksheet = XLSX.utils.json_to_sheet(exportModel.rows, { header: exportModel.columns });
  worksheet["!cols"] = exportModel.columns.map((field) => ({
    wch: Math.max((CREDENTIAL_LABELS[field] || prettifyFieldLabel(field)).length + 4, 16),
  }));
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, "Users");
  XLSX.writeFile(workbook, filename, { compression: true });
}

export function downloadPreviewExport(item) {
  const filename = item?.filename || "ai-import.txt";
  const content = item?.content || "";
  const mimeType = item?.mimeType || "text/plain;charset=utf-8";

  if (
    item?.key === "analysis_csv" ||
    /\.csv$/i.test(filename) ||
    String(mimeType).toLowerCase().includes("csv")
  ) {
    downloadCsv(filename, content);
    return;
  }

  downloadTextFile(filename, content, mimeType);
}

export function brandAiCopy(value) {
  return String(value || "")
    .replace(/Pikora Gateway/gi, "Pikora")
    .replace(/CatGPT-Gateway/gi, "Pikora")
    .replace(/ChatGPT/gi, "Pikora")
    .replace(/\bGateway đang\b/gi, "Pikora đang")
    .replace(/\bGateway status\b/gi, "Trạng thái Pikora");
}

function buildApiUrl(path) {
  return `${API_BASE_URL}${path}`;
}

export async function buildImportFileSnapshot(file) {
  if (!file) return "";

  const name = String(file.name || "").toLowerCase();
  const isSpreadsheet = /\.(xlsx|xls)$/i.test(name);

  if (isSpreadsheet) {
    const buffer = await file.arrayBuffer();
    const workbook = XLSX.read(buffer, { type: "array" });
    const firstSheetName = workbook.SheetNames.find((sheetName) => {
      const sheet = workbook.Sheets[sheetName];
      if (!sheet) return false;
      const csv = XLSX.utils.sheet_to_csv(sheet, { blankrows: false }).trim();
      return Boolean(csv);
    });

    if (!firstSheetName) return "";
    return XLSX.utils.sheet_to_csv(workbook.Sheets[firstSheetName], { blankrows: false }).trim();
  }

  return (await file.text()).replace(/^\uFEFF/, "").trim();
}

export async function parseQuickJsonTeamsFile(file) {
  if (!file) {
    throw new Error("Hãy chọn tệp JSON trước.");
  }

  if (!/\.json$/i.test(String(file.name || ""))) {
    throw new Error("Chức năng này chỉ nhận tệp có đuôi .json.");
  }

  const raw = (await file.text()).replace(/^\uFEFF/, "").trim();
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error("Tệp JSON bị sai cú pháp nên không đọc được.");
  }
  const teams = Array.isArray(parsed) ? parsed : parsed?.teams;

  if (!Array.isArray(teams) || !teams.length) {
    throw new Error(
      "Tệp này không có danh sách đội nào. Tệp phải là một mảng, mỗi phần tử là một đội."
    );
  }

  return teams.map((item, index) => ({
    rowId: String(item?.rowId || `quick-json-${index + 1}`),
    rowNumber: Number(item?.rowNumber) || index + 1,
    fullName1: String(item?.fullName1 || item?.name1 || item?.player1 || "").trim(),
    fullName2: String(item?.fullName2 || item?.name2 || item?.player2 || "").trim(),
  }));
}

function buildPreviewRequestHeaders(token, options = {}) {
  const { isFormData = false } = options;
  const headers = {
    accept: "text/event-stream",
  };

  if (!isFormData) headers["content-type"] = "application/json";

  if (token) headers.authorization = `Bearer ${token}`;

  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (tz) headers["X-Timezone"] = tz;

    const offsetMinutes = new Date().getTimezoneOffset();
    headers["X-Timezone-Offset"] = String(offsetMinutes);

    const absTotalMinutes = Math.abs(offsetMinutes);
    const absHours = Math.floor(absTotalMinutes / 60);
    const absMinutes = absTotalMinutes % 60;
    const pad = (n) => String(n).padStart(2, "0");
    const sign = offsetMinutes <= 0 ? "+" : "-";
    headers["X-Timezone-Gmt"] = `GMT${sign}${pad(absHours)}:${pad(absMinutes)}`;
  } catch (error) {
    console.log("Cannot resolve timezone for preview stream", error);
  }

  return headers;
}

async function parsePreviewError(response) {
  const contentType = response.headers.get("content-type") || "";
  if (contentType.includes("application/json")) {
    const data = await response.json().catch(() => null);
    return data?.message || `Không đọc được danh sách (mã ${response.status})`;
  }

  const text = await response.text().catch(() => "");
  return text || `Không đọc được danh sách (mã ${response.status})`;
}

async function readSseStream(response, onEvent) {
  const reader = response.body?.getReader();
  if (!reader) {
    throw new Error(
      "Trình duyệt này không nhận được kết quả. Hãy dùng Chrome hoặc Safari bản mới."
    );
  }

  const decoder = new TextDecoder("utf-8");
  let buffer = "";

  const flushBuffer = () => {
    buffer = buffer.replace(/\r\n/g, "\n");
    let boundary = buffer.indexOf("\n\n");
    while (boundary >= 0) {
      const rawEvent = buffer.slice(0, boundary);
      buffer = buffer.slice(boundary + 2);

      const lines = rawEvent.split("\n");
      let eventName = "message";
      const dataLines = [];

      lines.forEach((line) => {
        if (line.startsWith("event:")) {
          eventName = line.slice(6).trim();
        } else if (line.startsWith("data:")) {
          dataLines.push(line.slice(5).trimStart());
        }
      });

      if (dataLines.length) {
        const rawData = dataLines.join("\n");
        let payload = rawData;
        try {
          payload = JSON.parse(rawData);
        } catch {
          // keep raw string
        }
        onEvent(eventName, payload);
      }

      boundary = buffer.indexOf("\n\n");
    }
  };

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    flushBuffer();
  }

  buffer += decoder.decode();
  flushBuffer();
}

export async function streamPreviewImport({ tourId, body, token, onEvent }) {
  const isFormData = typeof FormData !== "undefined" && body instanceof FormData;
  const response = await fetch(
    buildApiUrl(`/admin/tournaments/${tourId}/registrations/ai-import/preview-stream`),
    {
      method: "POST",
      credentials: "include",
      headers: buildPreviewRequestHeaders(token, { isFormData }),
      body: isFormData ? body : JSON.stringify(body),
    }
  );

  if (!response.ok) {
    throw new Error(await parsePreviewError(response));
  }

  const contentType = response.headers.get("content-type") || "";
  if (contentType.includes("application/json")) {
    return response.json();
  }

  await readSseStream(response, onEvent);
  return null;
}
