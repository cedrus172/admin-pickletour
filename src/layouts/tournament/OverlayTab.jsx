/* eslint-disable react/prop-types */
// Bảng điểm chồng lên hình phát trực tiếp: mỗi giải một kiểu, sửa đến đâu thấy ngay đến đó.
import { useEffect, useMemo, useState } from "react";
import { skipToken } from "@reduxjs/toolkit/query";
import { toast } from "react-toastify";

import { Alert, Autocomplete, Box, Button, Skeleton, TextField } from "dreamspos/ui";
import {
  Empty,
  Fold,
  MoreMenu,
  PageTop,
  Pick,
  Section,
  SwitchRow,
  Tag,
  confirmDialog,
} from "dreamspos/kit";
import DashboardLayout from "examples/LayoutContainers/DashboardLayout";
import DashboardNavbar from "examples/Navbars/DashboardNavbar";
import Footer from "examples/Footer";
import {
  useGetRecentTournamentsQuery,
  useSearchTournamentsQuery,
  useGetTournamentByIdQuery,
  useUpdateTournamentOverlayMutation,
} from "slices/tournamentsApiSlice";
import { Choice } from "./liveParts";

const WEB = "https://pickletour.vn"; // trang bảng điểm nằm ở web chính, không nằm ở trang quản trị

/* Giá trị mặc định, khớp với ScoreOverlay của web */
const DEFAULT_OVERLAY = {
  theme: "dark",
  size: "md",
  accentA: "#25C2A0",
  accentB: "#4F46E5",
  corner: "tl",
  rounded: 18,
  shadow: true,
  showSets: true,
  fontFamily: 'Inter, system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial',
  nameScale: 1,
  scoreScale: 1,
  customCss: "",
  logoUrl: "",
  webLogoUrl: "", // logo web, góc trên bên phải
  sponsors: [], // danh sách ảnh nhà tài trợ, góc dưới bên phải
};

const CORNERS = [
  { value: "tl", label: "Trên, bên trái" },
  { value: "tr", label: "Trên, bên phải" },
  { value: "bl", label: "Dưới, bên trái" },
  { value: "br", label: "Dưới, bên phải" },
];
const STAGES = [
  { value: "group", label: "Vòng bảng" },
  { value: "po", label: "Playoff" },
  { value: "ko", label: "Loại trực tiếp" },
  { value: "single", label: "Loại trực tiếp một lần thua" },
  { value: "double", label: "Loại kép (hai lần thua)" },
];
const ROUNDS = ["R64", "R32", "R16", "R8", "R4", "R2"];

const listOf = (res) => {
  const arr = Array.isArray(res) ? res : res?.items || res?.tournaments || [];
  return Array.isArray(arr) ? arr : [];
};
const idOf = (t) => t?._id || t?.id;
const errorText = (e, fallback) => e?.data?.message || e?.error || fallback;

/* ── Trễ một nhịp khi đang gõ ── */
function useDebouncedValue(value, delay = 250) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(t);
  }, [value, delay]);
  return debounced;
}

/* ── Kiểm CSS ngay khi gõ ── */
function useCssValidity(
  css,
  { requireScope = true, scopeSelector = "[data-ovl]", maxLen = 20000 } = {}
) {
  const debounced = useDebouncedValue(css ?? "", 200);
  const [state, setState] = useState({ ok: true, reason: "" });

  useEffect(() => {
    const text = (debounced || "").trim();
    if (!text) {
      setState({ ok: true, reason: "" });
      return;
    }
    if (text.length > maxLen) {
      setState({
        ok: false,
        reason: `CSS quá dài: ${text.length}/${maxLen} ký tự.`,
      });
      return;
    }
    if (
      requireScope &&
      !new RegExp(scopeSelector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).test(text)
    ) {
      setState({ ok: false, reason: `Mỗi quy tắc CSS phải bắt đầu bằng ${scopeSelector}.` });
      return;
    }

    let ok = true,
      reason = "";
    try {
      if (
        typeof CSSStyleSheet !== "undefined" &&
        CSSStyleSheet.prototype &&
        "replaceSync" in CSSStyleSheet.prototype
      ) {
        const sheet = new CSSStyleSheet();
        sheet.replaceSync(text);
      } else {
        const el = document.createElement("style");
        el.setAttribute("data-test", "css-validate");
        el.textContent = text;
        document.head.appendChild(el);
        try {
          // eslint-disable-next-line no-unused-expressions
          el.sheet && el.sheet.cssRules;
        } catch (e) {
          ok = false;
          reason = "Sai cú pháp CSS.";
        }
        document.head.removeChild(el);
      }
    } catch {
      ok = false;
      reason = "Sai cú pháp CSS.";
    }
    setState({ ok, reason });
  }, [debounced, requireScope, scopeSelector, maxLen]);

  return state; // { ok: boolean, reason: string }
}

/* ── Nhãn vòng đấu trên bảng điểm (khớp ScoreOverlay của web) ── */
const parseRoundSize = (roundCode) => {
  if (!roundCode) return null;
  const m = String(roundCode)
    .toUpperCase()
    .match(/^R(\d+)$/);
  return m ? +m[1] : null;
};
const labelForRoundSize = (size) => {
  if (!size) return "";
  if (size >= 16) return `Vòng ${size} đội`;
  if (size === 8) return "Tứ kết";
  if (size === 4) return "Bán kết";
  if (size === 2) return "Chung kết";
  return `Vòng ${size}`;
};
const phaseLabelFromPreview = (bracketType, roundCode) => {
  const bt = (bracketType || "").toLowerCase();
  const size = parseRoundSize(roundCode);

  if (bt === "group") return "Vòng bảng";

  if (bt === "po" || bt === "playoff" || bt === "play-offs")
    return size ? `Vòng ${size}` : "Vòng Playoff";

  if (
    bt === "ko" ||
    bt === "knockout" ||
    bt === "single" ||
    bt === "singleelimination" ||
    bt === "double" ||
    bt === "doubleelimination"
  ) {
    return size ? `${labelForRoundSize(size)}` : "Vòng loại trực tiếp";
  }

  return size ? labelForRoundSize(size) : "";
};

/* ── Bảng điểm xem thử: tên lớp phải giữ nguyên để CSS tuỳ chỉnh chạy đúng ── */
function OverlayPreview({ form, previewCtx, title, cssOK }) {
  const {
    theme,
    size = "md",
    accentA,
    accentB,
    rounded,
    shadow,
    nameScale,
    scoreScale,
    fontFamily,
    showSets,
    customCss,
    logoUrl,
    corner,
  } = { ...DEFAULT_OVERLAY, ...(form || {}) };

  // Map kích thước theo ScoreOverlay
  const baseName = size === "lg" ? 18 : size === "sm" ? 14 : 16;
  const baseScore = size === "lg" ? 28 : size === "sm" ? 20 : 24;
  const baseMeta = size === "lg" ? 12 : size === "sm" ? 10 : 11;
  const baseBadge = size === "lg" ? 10 : size === "sm" ? 9 : 10;
  const baseTable = size === "lg" ? 12 : size === "sm" ? 10 : 11;
  const baseCell = size === "lg" ? 26 : size === "sm" ? 20 : 22;

  const cssVars = {
    "--bg": theme === "light" ? "#ffffffcc" : "#0b0f14cc",
    "--fg": theme === "light" ? "#0b0f14" : "#E6EDF3",
    "--muted": theme === "light" ? "#5c6773" : "#9AA4AF",
    "--accent-a": accentA,
    "--accent-b": accentB,
    "--radius": `${rounded}px`,
    "--shadow": shadow ? "0 8px 24px rgba(0,0,0,.25)" : "none",
    "--name": `${Math.round(baseName * (nameScale || 1))}px`,
    "--score": `${Math.round(baseScore * (scoreScale || 1))}px`,
    "--meta": `${baseMeta}px`,
    "--badge": `${baseBadge}px`,
    "--table": `${baseTable}px`,
    "--table-cell": `${baseCell}px`,
    "--font": fontFamily || DEFAULT_OVERLAY.fontFamily,
  };

  const card = {
    display: "inline-flex",
    flexDirection: "column",
    gap: 6,
    background: "var(--bg)",
    color: "var(--fg)",
    backdropFilter: "blur(8px)",
    borderRadius: "var(--radius)",
    boxShadow: "var(--shadow)",
    padding: size === "lg" ? "14px 16px" : size === "sm" ? "8px 10px" : "12px 14px",
    minWidth: size === "lg" ? 380 : size === "sm" ? 260 : 320,
    fontFamily: "var(--font)",
  };

  const meta = {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    fontSize: "var(--meta)",
    color: "var(--muted)",
    paddingTop: 2,
    gap: 8,
  };

  const row = {
    display: "grid",
    gridTemplateColumns: "1fr auto",
    alignItems: "center",
    gap: 12,
  };

  const team = { display: "flex", alignItems: "center", gap: 10, minWidth: 0 };
  const pill = { width: 10, height: 10, borderRadius: 999 };
  const nameStyle = {
    fontWeight: 600,
    letterSpacing: 0.2,
    fontSize: "var(--name)",
    whiteSpace: "nowrap",
    overflow: "hidden",
    textOverflow: "ellipsis",
    maxWidth: 180,
  };
  const score = { fontWeight: 800, lineHeight: 1, fontSize: "var(--score)" };

  const tableWrap = {
    display: "grid",
    gap: 4,
    fontSize: "var(--table)",
    marginTop: 4,
  };
  const td = {
    padding: "4px 6px",
    borderRadius: 6,
    border: "1px solid #cbd5e1",
    textAlign: "center",
    minWidth: 24,
  };
  const badgePhase = {
    fontWeight: 700,
    fontSize: "var(--badge)",
    padding: "2px 6px",
    borderRadius: 999,
    background: "#334155",
    color: "#fff",
  };

  const phaseText = phaseLabelFromPreview(previewCtx?.bracketType, previewCtx?.roundCode);

  return (
    <div className="al-stage" data-corner={corner}>
      <Box
        id="ovl-preview"
        className={`ovl ovl--${theme} ovl--${size}`}
        data-ovl
        data-theme={theme}
        data-size={size}
        data-bracket-type={previewCtx?.bracketType || ""}
        data-round-code={previewCtx?.roundCode || ""}
        sx={{ ...cssVars }}
      >
        {/* Chỉ áp dụng CSS tuỳ chỉnh khi hợp lệ */}
        {cssOK.ok && !!(customCss || "").trim() ? <style>{customCss}</style> : null}

        <div className="ovl-card" style={card} data-theme={theme}>
          {/* meta */}
          <div className="ovl-meta" style={meta}>
            <span
              className="ovl-meta-left ovl-brand"
              style={{
                minWidth: 0,
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
                display: "inline-flex",
                alignItems: "center",
                gap: 8,
              }}
            >
              {logoUrl ? (
                <img
                  className="ovl-logo"
                  src={logoUrl}
                  alt="logo"
                  style={{ height: 18, width: "auto", display: "block", borderRadius: 4 }}
                />
              ) : null}
              <span
                className="ovl-tournament"
                style={{ overflow: "hidden", textOverflow: "ellipsis" }}
              >
                {title}
              </span>
            </span>

            <span
              className="ovl-meta-right"
              style={{ display: "inline-flex", alignItems: "center", gap: 8 }}
            >
              {phaseText ? (
                <span className="ovl-phase chip" style={badgePhase}>
                  {phaseText}
                </span>
              ) : null}
            </span>
          </div>

          {/* row A */}
          <div className="ovl-row ovl-row--a" style={row} data-team="A">
            <div className="ovl-team ovl-team--a" style={team} data-team="A">
              <span
                className="ovl-pill ovl-pill--a"
                style={{ ...pill, background: "var(--accent-a)" }}
              />
              <span className="ovl-name" style={nameStyle} title="Tuấn Anh & Bảo Vũ">
                Tuấn Anh & Bảo Vũ
              </span>
            </div>
            <div className="ovl-score ovl-score--a" style={score}>
              10
            </div>
          </div>

          {/* row B */}
          <div className="ovl-row ovl-row--b" style={row} data-team="B">
            <div className="ovl-team ovl-team--b" style={team} data-team="B">
              <span
                className="ovl-pill ovl-pill--b"
                style={{ ...pill, background: "var(--accent-b)" }}
              />
              <span className="ovl-name" style={nameStyle} title="Long Đỗ & Huy Bùi">
                Long Đỗ & Huy Bùi
              </span>
            </div>
            <div className="ovl-score ovl-score--b" style={score}>
              11
            </div>
          </div>

          {/* sets */}
          {showSets && (
            <div className="ovl-sets" style={tableWrap}>
              <div
                className="ovl-sets-head"
                style={{ display: "grid", gridTemplateColumns: "24px repeat(3, 1fr)", gap: 4 }}
              >
                <div className="ovl-sets-head-gap" style={{ visibility: "hidden" }}>
                  .
                </div>
                <div className="ovl-th">S1</div>
                <div className="ovl-th">S2</div>
                <div className="ovl-th">S3</div>
              </div>

              <div
                className="ovl-sets-row ovl-sets-row--a"
                style={{ display: "grid", gridTemplateColumns: "24px repeat(3, 1fr)", gap: 4 }}
                data-team="A"
              >
                <div
                  className="ovl-sets-label ovl-sets-label--a"
                  style={{ textAlign: "center", color: "var(--muted)" }}
                >
                  A
                </div>
                <div
                  className="ovl-td ovl-td--win ovl-td--a"
                  style={{
                    ...td,
                    background: "var(--accent-a)",
                    color: "#fff",
                    borderColor: "transparent",
                  }}
                >
                  11
                </div>
                <div className="ovl-td" style={{ ...td, borderColor: "#94a3b8" }}>
                  9
                </div>
                <div className="ovl-td" style={{ ...td, borderColor: "#94a3b8" }}>
                  –
                </div>
              </div>

              <div
                className="ovl-sets-row ovl-sets-row--b"
                style={{ display: "grid", gridTemplateColumns: "24px repeat(3, 1fr)", gap: 4 }}
                data-team="B"
              >
                <div
                  className="ovl-sets-label ovl-sets-label--b"
                  style={{ textAlign: "center", color: "var(--muted)" }}
                >
                  B
                </div>
                <div className="ovl-td" style={{ ...td, borderColor: "#94a3b8" }}>
                  9
                </div>
                <div
                  className="ovl-td ovl-td--win ovl-td--b"
                  style={{
                    ...td,
                    background: "var(--accent-b)",
                    color: "#fff",
                    borderColor: "transparent",
                  }}
                >
                  11
                </div>
                <div className="ovl-td" style={{ ...td, borderColor: "#94a3b8" }}>
                  –
                </div>
              </div>
            </div>
          )}
        </div>
      </Box>
    </div>
  );
}

function ColorField({ label, value, onChange }) {
  return (
    <TextField
      size="small"
      fullWidth
      type="color"
      label={label}
      value={value}
      onChange={onChange}
      helperText={String(value || "").toUpperCase()}
    />
  );
}

export default function AdminOverlayPage() {
  /* Chọn giải */
  const {
    data: recentData,
    isFetching: listLoading,
    error: listError,
    refetch: refetchRecent,
  } = useGetRecentTournamentsQuery({ limit: 50, sort: "-updatedAt" });
  const recentList = useMemo(() => listOf(recentData), [recentData]);
  const [selected, setSelected] = useState(null);
  const [input, setInput] = useState("");
  const typed = input !== (selected?.name || "") ? input : "";
  const keyword = useDebouncedValue(typed, 300);
  const { data: searchData, isFetching: searching } = useSearchTournamentsQuery(
    keyword ? { keyword, limit: 20 } : skipToken
  );
  const searchList = useMemo(() => listOf(searchData), [searchData]);
  const selId = idOf(selected);

  /* Kiểu bảng điểm của giải đang chọn. currentData để không lấy nhầm của giải vừa xem trước đó */
  const {
    currentData: detail,
    error: detailError,
    refetch: refetchDetail,
  } = useGetTournamentByIdQuery(selId ?? skipToken);
  const saved = useMemo(() => ({ ...DEFAULT_OVERLAY, ...(detail?.overlay || {}) }), [detail]);
  const [form, setForm] = useState(DEFAULT_OVERLAY);
  useEffect(() => {
    setForm(saved);
  }, [saved]);
  const dirty = Boolean(detail) && JSON.stringify(form) !== JSON.stringify(saved);

  const setF = (k) => (value) => setForm((p) => ({ ...p, [k]: value }));
  const onField = (k) => (e) => setF(k)(e.target.value);
  const cssCheck = useCssValidity(form.customCss);
  const [previewCtx, setPreviewCtx] = useState({ bracketType: "group", roundCode: "R16" });
  const [updateOverlay, { isLoading: saving }] = useUpdateTournamentOverlayMutation();

  const pickTournament = async (t) => {
    if (dirty) {
      const ok = await confirmDialog({
        title: "Bỏ các thay đổi chưa lưu?",
        text: `Kiểu bảng điểm của "${selected?.name}" đang sửa dở sẽ mất.`,
        confirm: "Bỏ thay đổi",
        danger: true,
      });
      if (!ok) {
        setInput(selected?.name || "");
        return;
      }
    }
    setSelected(t);
    setInput(t?.name || "");
  };

  const save = async () => {
    try {
      await updateOverlay({ id: selId, body: form }).unwrap();
      toast.success("Đã lưu kiểu bảng điểm");
    } catch (e) {
      toast.error(errorText(e, "Chưa lưu được kiểu bảng điểm"));
    }
  };

  const copyObsUrl = async () => {
    const q = new URLSearchParams({
      matchId: "MA_TRAN",
      theme: form.theme,
      size: form.size || "md",
      accentA: form.accentA,
      accentB: form.accentB,
      corner: form.corner,
      rounded: String(form.rounded ?? 18),
      shadow: String(!!form.shadow),
      showSets: String(!!form.showSets),
      font: form.fontFamily || "",
      nameScale: String(form.nameScale ?? 1),
      scoreScale: String(form.scoreScale ?? 1),
      logo: form.logoUrl || "",
    });
    try {
      await navigator.clipboard.writeText(`${WEB}/overlay/score?${q.toString()}`);
      toast.success("Đã chép đường dẫn. Thay MA_TRAN bằng mã nội bộ của trận rồi dán vào OBS.");
    } catch {
      toast.error("Trình duyệt không cho chép đường dẫn");
    }
  };

  let body;
  if (!selId) {
    body = (
      <Section title="Kiểu bảng điểm">
        <Empty
          icon="scoreboard"
          title="Chưa chọn giải"
          text="Chọn một giải ở trên để xem và sửa bảng điểm hiện khi phát trực tiếp."
        />
      </Section>
    );
  } else if (detailError) {
    body = (
      <Alert
        severity="error"
        action={
          <Button size="small" onClick={refetchDetail}>
            Tải lại
          </Button>
        }
      >
        Chưa tải được kiểu bảng điểm của giải. {errorText(detailError, "")}
      </Alert>
    );
  } else if (!detail) {
    body = (
      <Section title="Kiểu bảng điểm">
        <div aria-busy="true">
          <Skeleton height={48} />
          <Skeleton height={48} />
          <Skeleton height={48} />
        </div>
      </Section>
    );
  } else {
    body = (
      <div className="al-editor">
        <Section
          className="al-sticky"
          title="Xem thử"
          actions={dirty ? <Tag tone="warn">Chưa lưu</Tag> : <Tag tone="good">Đã lưu</Tag>}
        >
          <div className="al-form">
            <OverlayPreview
              form={form}
              previewCtx={previewCtx}
              title={selected?.name}
              cssOK={cssCheck}
            />
            <p className="kit-sub" style={{ margin: 0 }}>
              Tên đội và điểm là mẫu. Trên hình thật bảng điểm nhỏ hơn so với khung.
            </p>
            <div className="kit-row">
              <Pick
                label="Thử ở"
                value={previewCtx.bracketType}
                onChange={(bracketType) => setPreviewCtx((p) => ({ ...p, bracketType }))}
                options={STAGES}
              />
              {previewCtx.bracketType !== "group" ? (
                <Pick
                  label="Vòng"
                  value={previewCtx.roundCode}
                  onChange={(roundCode) => setPreviewCtx((p) => ({ ...p, roundCode }))}
                  options={ROUNDS.map((r) => ({
                    value: r,
                    label: phaseLabelFromPreview(previewCtx.bracketType, r),
                  }))}
                />
              ) : null}
            </div>
            <div className="kit-row">
              <Button variant="contained" onClick={save} disabled={!dirty || saving}>
                {saving ? "Đang lưu" : "Lưu kiểu bảng điểm"}
              </Button>
              <Button variant="outlined" color="inherit" onClick={copyObsUrl}>
                Chép đường dẫn cho OBS
              </Button>
              <MoreMenu
                items={[
                  {
                    label: "Bỏ thay đổi",
                    icon: "undo",
                    disabled: !dirty,
                    onClick: () => setForm(saved),
                  },
                  {
                    label: "Đưa về mặc định",
                    icon: "restart_alt",
                    hint: "Bấm Lưu mới có hiệu lực",
                    onClick: () => setForm(DEFAULT_OVERLAY),
                  },
                ]}
              />
            </div>
          </div>
        </Section>

        <div className="kit-stack">
          <Section title="Vị trí và màu">
            <div className="al-form">
              <div className="al-two">
                <Choice
                  label="Vị trí trên hình"
                  value={form.corner}
                  onChange={setF("corner")}
                  options={CORNERS}
                />
                <Choice
                  label="Nền"
                  value={form.theme}
                  onChange={setF("theme")}
                  options={[
                    { value: "dark", label: "Tối" },
                    { value: "light", label: "Sáng" },
                  ]}
                />
                <ColorField label="Màu đội A" value={form.accentA} onChange={onField("accentA")} />
                <ColorField label="Màu đội B" value={form.accentB} onChange={onField("accentB")} />
              </div>
              <div>
                <SwitchRow
                  label="Hiện điểm từng ván"
                  hint="Bảng nhỏ bên dưới tỉ số, ghi điểm các ván đã đấu."
                  checked={!!form.showSets}
                  onChange={setF("showSets")}
                />
                <SwitchRow
                  label="Đổ bóng"
                  hint="Giúp bảng điểm nổi hơn trên hình sáng."
                  checked={!!form.shadow}
                  onChange={setF("shadow")}
                />
              </div>
            </div>
          </Section>

          <Section title="Cỡ chữ và logo">
            <div className="al-form">
              <div className="al-two">
                <Choice
                  label="Cỡ bảng điểm"
                  value={form.size}
                  onChange={setF("size")}
                  options={[
                    { value: "sm", label: "Nhỏ" },
                    { value: "md", label: "Vừa" },
                    { value: "lg", label: "Lớn" },
                  ]}
                />
                <TextField
                  size="small"
                  fullWidth
                  type="number"
                  label="Độ bo góc"
                  inputProps={{ min: 0, max: 40, step: 1 }}
                  value={form.rounded}
                  onChange={onField("rounded")}
                  helperText="Từ 0 (vuông) đến 40"
                />
                <TextField
                  size="small"
                  fullWidth
                  type="number"
                  label="Phóng tên đội"
                  inputProps={{ step: 0.05, min: 0.5, max: 3 }}
                  value={form.nameScale}
                  onChange={onField("nameScale")}
                  helperText="1 là cỡ gốc, 1,5 là to gấp rưỡi"
                />
                <TextField
                  size="small"
                  fullWidth
                  type="number"
                  label="Phóng tỉ số"
                  inputProps={{ step: 0.05, min: 0.5, max: 3 }}
                  value={form.scoreScale}
                  onChange={onField("scoreScale")}
                  helperText="Từ 0,5 đến 3"
                />
              </div>
              <TextField
                size="small"
                fullWidth
                label="Đường dẫn ảnh logo"
                placeholder="https://…"
                value={form.logoUrl}
                onChange={onField("logoUrl")}
                helperText="Hiện cạnh tên giải trên bảng điểm. Để trống thì không hiện."
              />
              <Fold title="Phông chữ và CSS tuỳ chỉnh">
                <div className="al-form">
                  <TextField
                    size="small"
                    fullWidth
                    label="Phông chữ"
                    value={form.fontFamily}
                    onChange={onField("fontFamily")}
                    helperText="Danh sách phông theo thứ tự ưu tiên, máy phát có phông nào thì dùng phông đó."
                  />
                  <TextField
                    size="small"
                    fullWidth
                    multiline
                    minRows={6}
                    label="CSS tuỳ chỉnh"
                    value={form.customCss}
                    onChange={onField("customCss")}
                    placeholder={
                      "[data-ovl] .ovl-name { text-transform: uppercase; }\n[data-ovl] .ovl-card { border: 2px solid #fff3; }"
                    }
                    error={!cssCheck.ok && !!form.customCss}
                    helperText={
                      form.customCss && !cssCheck.ok
                        ? `${cssCheck.reason} Bản xem thử chưa áp dụng đoạn này.`
                        : "Mỗi quy tắc bắt đầu bằng [data-ovl]. Viết đúng sẽ hiện ngay ở bản xem thử."
                    }
                  />
                </div>
              </Fold>
            </div>
          </Section>
        </div>
      </div>
    );
  }

  return (
    <DashboardLayout>
      <DashboardNavbar />
      <PageTop desc="Màu, vị trí và cỡ của bảng điểm chồng lên hình khi phát trực tiếp. Mỗi giải một kiểu." />
      <div className="kit-stack">
        <Section title="Giải đấu">
          {listError ? (
            <Alert
              severity="error"
              sx={{ mb: 1.5 }}
              action={
                <Button size="small" onClick={refetchRecent}>
                  Tải lại
                </Button>
              }
            >
              Chưa tải được danh sách giải. {errorText(listError, "")}
            </Alert>
          ) : null}
          <Autocomplete
            disableClearable
            value={selected}
            onChange={(_e, v) => pickTournament(v)}
            inputValue={input}
            onInputChange={(_e, v, reason) => {
              if (reason !== "reset") setInput(v);
            }}
            onOpen={() => {
              if (!listLoading) refetchRecent();
            }}
            onClose={(_e, reason) => {
              if (reason !== "selectOption") setInput(selected?.name || "");
            }}
            options={typed ? searchList : recentList}
            loading={searching || listLoading}
            loadingText="Đang tìm"
            noOptionsText="Không có giải phù hợp"
            groupBy={typed ? undefined : () => "Cập nhật gần đây"}
            getOptionLabel={(o) => o?.name || ""}
            isOptionEqualToValue={(a, b) => idOf(a) === idOf(b)}
            filterOptions={(x) => x}
            renderOption={(props, o) => (
              <li {...props} key={idOf(o)}>
                {o.name}
              </li>
            )}
            renderInput={(params) => (
              <TextField
                {...params}
                size="small"
                label="Chọn giải"
                placeholder="Bấm để xem giải gần đây, hoặc nhập tên để tìm"
              />
            )}
          />
        </Section>
        {body}
      </div>
      <Footer />
    </DashboardLayout>
  );
}
