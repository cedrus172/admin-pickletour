/* eslint-disable react/prop-types */
// Xem thay đổi trước khi đưa sơ đồ vào giải thật.
import { useState } from "react";
import { Button, Dialog, DialogActions, DialogContent, DialogTitle } from "dreamspos/ui";

const WHAT = {
  unchanged: ["Giữ nguyên", ""],
  create: ["Tạo mới", "good"],
  rebuild: ["Dựng lại từ đầu", "warn"],
  update_rules: ["Chỉ đổi luật trận", "info"],
  delete: ["Xoá khỏi giải", "bad"],
  locked_conflict: ["Không đổi được, đã khoá", "bad"],
};
const NAME = { groups: "Vòng bảng", po: "Playoff", ko: "Loại trực tiếp" };

// lý do khoá do máy chủ trả về còn vài từ kỹ thuật
export const plainReason = (text) =>
  String(text || "")
    .replace(/Đã có (\d+)\/(\d+) trận mang dấu hiệu vận hành thật/, "$1 trên $2 trận đã gán đội hoặc đã đấu")
    .replace(/Đã commit bốc thăm (?:PO|KO) \(\d+ phiên\)/, "Đã bốc thăm vòng này");

export default function ApplyDialog({
  open,
  onClose,
  impact,
  impactError,
  loading,
  busy,
  issues,
  summary,
  onRefresh,
  onApply,
  onReplaceAll,
}) {
  const [sure, setSure] = useState(false);
  const errors = issues.filter((x) => x.level === "error");
  const stages = impact?.stages || [];
  const changed = stages.some((s) => s.type !== "unchanged");
  const close = () => {
    setSure(false);
    onClose();
  };
  return (
    <Dialog open={open} onClose={busy ? undefined : close} fullWidth maxWidth="sm">
      <DialogTitle>{sure ? "Thay toàn bộ sơ đồ?" : "Áp dụng sơ đồ vào giải"}</DialogTitle>
      <DialogContent>
        {sure ? (
          <p className="bp-confirm">
            Toàn bộ vòng đấu, trận đấu và tỉ số đang có của sơ đồ cũ sẽ bị xoá rồi dựng lại. Không
            hoàn tác được.
          </p>
        ) : (
          <div className="bp-apply">
            <p className="bp-apply-sum">{summary}</p>
            {errors.length ? (
              <div className="bp-note" data-tone="bad">
                <strong>Sơ đồ còn {errors.length} chỗ chưa ổn</strong>
                <ul>
                  {errors.map((e) => (
                    <li key={e.text}>{e.text}</li>
                  ))}
                </ul>
              </div>
            ) : null}
            {impactError ? (
              <div className="bp-note" data-tone="bad">
                {impactError}{" "}
                <button type="button" className="bp-link" onClick={onRefresh}>
                  Kiểm tra lại
                </button>
              </div>
            ) : null}
            {loading && !stages.length ? <p className="bp-hint">Đang so với sơ đồ hiện có…</p> : null}
            <ul className="bp-impact" aria-busy={loading || undefined}>
              {stages.map((s) => {
                const [text, tone] = WHAT[s.type] || [s.type, ""];
                return (
                  <li key={s.key}>
                    <strong>{NAME[s.key] || s.key}</strong>
                    <em className="bp-tag" data-tone={tone}>
                      {text}
                    </em>
                    {s.reason ? <span>{plainReason(s.reason)}</span> : null}
                    {(s.runtime?.lockReasons || []).map((r) => (
                      <span key={r}>{r}</span>
                    ))}
                  </li>
                );
              })}
            </ul>
            {impact?.hasConflicts ? (
              <div className="bp-note" data-tone="warn">
                Có thay đổi ở vòng đã khoá. Bạn vẫn lưu nháp được, nhưng phải trả vòng đó về như cũ
                thì mới áp dụng được.
              </div>
            ) : null}
          </div>
        )}
      </DialogContent>
      <DialogActions>
        {sure ? (
          <>
            <Button variant="outlined" disabled={busy} onClick={() => setSure(false)}>
              Quay lại
            </Button>
            <Button variant="contained" color="error" disabled={busy} onClick={onReplaceAll}>
              {busy ? "Đang thay…" : "Xoá và thay toàn bộ"}
            </Button>
          </>
        ) : (
          <>
            {impact?.canReplaceAll && stages.some((s) => s.publishedExists) ? (
              <Button
                variant="text"
                color="error"
                disabled={busy || loading}
                onClick={() => setSure(true)}
                sx={{ mr: "auto" }}
              >
                Thay toàn bộ…
              </Button>
            ) : null}
            <Button variant="outlined" disabled={busy} onClick={close}>
              Để sau
            </Button>
            <Button
              variant="contained"
              disabled={busy || loading || !impact || impact.hasConflicts || !changed}
              onClick={onApply}
            >
              {busy ? "Đang áp dụng…" : changed || !impact ? "Áp dụng" : "Không có gì thay đổi"}
            </Button>
          </>
        )}
      </DialogActions>
    </Dialog>
  );
}
