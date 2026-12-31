/* eslint-disable react/prop-types */
// Ba hộp thoại của trang điều phối sân: thiết lập sân, danh sách trận theo sân, gán một trận.
// match ở đây là { id, code, status, names: { A, B }, court, raw }.
import { useEffect, useState } from "react";
import Icon from "@mui/material/Icon";
import {
  Alert,
  Autocomplete,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  TextField,
} from "dreamspos/ui";
import { MATCH_STATUS, SearchBox, Segments, StatusTag, SwitchRow, statusOf } from "dreamspos/kit";
import { buildLooseCodeRegex } from "utils/flexibleCodeSearch";

export const matchText = (m) => (m ? `${m.code}: ${m.names.A} gặp ${m.names.B}` : "");

const fold = (s) =>
  String(s || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d");
// Tìm theo mã gõ lỏng ("v1b2t3") hoặc theo tên đội, tên sân, không cần dấu
export const findMatches = (list, query) => {
  const words = fold(query).trim().split(/\s+/).filter(Boolean);
  if (!words.length) return list;
  const code = /\d/.test(query) ? buildLooseCodeRegex(query) : null;
  const byCode = code ? list.filter((m) => code.test(m.code)) : [];
  const byName = list.filter((m) => {
    const hay = fold(`${m.code} ${m.names.A} ${m.names.B} ${m.court}`);
    return !byCode.includes(m) && words.every((w) => hay.includes(w));
  });
  return [...byCode, ...byName];
};

/* ── Thiết lập sân ── */
export function CourtSetupDialog({ open, courts, saving, onClose, onSave }) {
  const [mode, setMode] = useState("count");
  const [count, setCount] = useState(10);
  const [text, setText] = useState("");
  const [autoAssign, setAutoAssign] = useState(false);

  // Mở ra là thấy đúng các sân đang có, không phải danh sách mẫu
  useEffect(() => {
    if (!open) return;
    const now = courts.map((c) => c.name).filter(Boolean);
    setMode(now.length ? "names" : "count");
    setCount(now.length || 10);
    setText(now.length ? now.join("\n") : "Sân 1\nSân 2\nSân 3");
    // chỉ nạp lúc mở hộp, trạng thái sân cập nhật liên tục không được ghi đè chữ đang gõ
  }, [open]);

  const names = text
    .split("\n")
    .map((s) => s.trim())
    .filter(Boolean);
  const total = Math.floor(Number(count) || 0);
  const wanted = mode === "names" ? names : Array.from({ length: total }, (_, i) => `Sân ${i + 1}`);
  const removed = courts.filter((c) => !wanted.includes(c.name));
  const busy = removed.filter((c) => c.currentMatch);

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>Thiết lập sân</DialogTitle>
      <DialogContent dividers>
        <form
          id="court-setup"
          className="kit-stack"
          onSubmit={(e) => {
            e.preventDefault();
            onSave(mode === "names" ? { names, autoAssign } : { count: total, autoAssign });
          }}
        >
          <div>
            <Segments
              label="Cách đặt sân"
              value={mode}
              onChange={setMode}
              options={[
                { value: "count", label: "Theo số lượng" },
                { value: "names", label: "Theo tên từng sân" },
              ]}
            />
          </div>
          {mode === "count" ? (
            <TextField
              label="Số sân"
              type="number"
              value={count}
              onChange={(e) => setCount(e.target.value)}
              inputProps={{ min: 1 }}
              helperText={total > 0 ? `Tạo từ Sân 1 đến Sân ${total}` : "Nhập ít nhất 1 sân"}
              fullWidth
            />
          ) : (
            <TextField
              label="Tên sân, mỗi dòng một sân"
              value={text}
              onChange={(e) => setText(e.target.value)}
              helperText={`${names.length} sân`}
              multiline
              minRows={6}
              fullWidth
            />
          )}
          {removed.length && wanted.length ? (
            <Alert severity="warning">
              {removed.map((c) => c.name).join(", ")} không có trong danh sách mới nên sẽ ngừng hoạt
              động.
              {busy.length ? ` ${busy.map((c) => c.name).join(", ")} đang có trận.` : ""}
            </Alert>
          ) : null}
          <SwitchRow
            label="Gán trận ngay sau khi lưu"
            hint="Xếp lại hàng chờ rồi đưa trận vào các sân đang trống."
            checked={autoAssign}
            onChange={setAutoAssign}
          />
        </form>
      </DialogContent>
      <DialogActions>
        <Button variant="outlined" color="inherit" onClick={onClose}>
          Huỷ
        </Button>
        <Button
          type="submit"
          form="court-setup"
          variant="contained"
          disabled={saving || !wanted.length}
        >
          {saving ? "Đang lưu" : "Lưu danh sách sân"}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

/* ── Danh sách trận riêng của một sân ── */
export function CourtListDialog({ court, current, initial, matches, saving, blockOf, onClose, onClear, onSave }) {
  const [ids, setIds] = useState([]);
  const [query, setQuery] = useState("");
  const courtId = court?._id;
  useEffect(() => {
    setIds(initial);
    setQuery("");
    // chỉ nạp khi đổi sân, không ghi đè lựa chọn đang làm dở
  }, [courtId]);

  const byId = new Map(matches.map((m) => [m.id, m]));
  const chosen = ids.map((id) => byId.get(id)).filter(Boolean);
  const rest = findMatches(
    matches.filter((m) => m.open && m.id !== current?.id && !ids.includes(m.id)),
    query
  );
  const move = (index, step) =>
    setIds(() => {
      const next = chosen.map((m) => m.id);
      const [picked] = next.splice(index, 1);
      next.splice(index + step, 0, picked);
      return next;
    });

  return (
    <Dialog open={Boolean(court)} onClose={onClose} maxWidth="lg" fullWidth>
      <DialogTitle>
        Danh sách trận của {court?.name}
        <div className="kit-sub">
          {current ? `Trận hiện tại ${matchText(current)}` : "Sân đang trống"}
        </div>
      </DialogTitle>
      <DialogContent dividers>
        <div className="kit-cols">
          <section>
            <h6 className="md-h">Trận có thể thêm</h6>
            <SearchBox value={query} onChange={setQuery} placeholder="Tìm mã trận hoặc tên đội" />
            <ul className="md-pickList">
              {rest.map((m) => {
                const block = blockOf(m, court);
                return (
                  <li key={m.id}>
                    <span>
                      <strong>{m.code}</strong> {m.names.A} gặp {m.names.B}
                      {block ? <span className="md-block">{block}</span> : null}
                    </span>
                    <Button
                      size="small"
                      variant="outlined"
                      color="inherit"
                      disabled={Boolean(block)}
                      onClick={() => setIds((prev) => [...prev, m.id])}
                      aria-label={`Thêm trận ${m.code}`}
                    >
                      Thêm
                    </Button>
                  </li>
                );
              })}
              {rest.length ? null : (
                <li className="kit-sub">
                  {query ? "Không có trận nào khớp." : "Không còn trận nào để thêm."}
                </li>
              )}
            </ul>
          </section>
          <section>
            <h6 className="md-h">Đấu theo thứ tự này ({chosen.length})</h6>
            <ol className="md-pickList">
              {chosen.map((m, i) => (
                <li key={m.id}>
                  <span>
                    {i + 1}. <strong>{m.code}</strong> {m.names.A} gặp {m.names.B}
                  </span>
                  <span className="md-do">
                    <button
                      type="button"
                      className="kit-icon"
                      disabled={i === 0}
                      onClick={() => move(i, -1)}
                      aria-label={`Đưa trận ${m.code} lên`}
                    >
                      <Icon>arrow_upward</Icon>
                    </button>
                    <button
                      type="button"
                      className="kit-icon"
                      disabled={i === chosen.length - 1}
                      onClick={() => move(i, 1)}
                      aria-label={`Đưa trận ${m.code} xuống`}
                    >
                      <Icon>arrow_downward</Icon>
                    </button>
                    <button
                      type="button"
                      className="kit-icon"
                      onClick={() => setIds((prev) => prev.filter((id) => id !== m.id))}
                      aria-label={`Bỏ trận ${m.code} khỏi danh sách`}
                    >
                      <Icon>close</Icon>
                    </button>
                  </span>
                </li>
              ))}
              {chosen.length ? null : (
                <li className="kit-sub">Chưa chọn trận nào. Bấm Thêm ở cột bên để đưa trận vào.</li>
              )}
            </ol>
          </section>
        </div>
      </DialogContent>
      <DialogActions>
        <Button
          color="error"
          onClick={() => onClear(court)}
          disabled={!court?.listEnabled}
          style={{ marginRight: "auto" }}
        >
          Xoá danh sách
        </Button>
        <Button variant="outlined" color="inherit" onClick={onClose}>
          Huỷ
        </Button>
        <Button variant="contained" onClick={() => onSave(ids)} disabled={saving}>
          {saving ? "Đang lưu" : "Lưu danh sách"}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

/* ── Gán một trận cụ thể ── */
export function CourtAssignDialog({ court, current, matches, saving, blockOf, onClose, onSave }) {
  const [picked, setPicked] = useState(null);
  const courtId = court?._id;
  useEffect(() => setPicked(null), [courtId]);
  return (
    <Dialog open={Boolean(court)} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>Gán trận vào {court?.name}</DialogTitle>
      <DialogContent dividers>
        <div className="kit-stack">
          {current ? (
            <Alert severity="warning">
              Sân đang có trận {matchText(current)} (
              {statusOf(MATCH_STATUS, current.status).label.toLowerCase()}). Trận bạn chọn sẽ thay
              trận này.
            </Alert>
          ) : null}
          <Autocomplete
            options={matches.filter((m) => m.open && m.id !== current?.id)}
            filterOptions={(list, state) =>
              findMatches(list, state?.inputValue === matchText(picked) ? "" : state?.inputValue)
            }
            getOptionLabel={matchText}
            getOptionDisabled={(m) => Boolean(blockOf(m, court))}
            isOptionEqualToValue={(a, b) => a.id === b.id}
            noOptionsText="Không có trận nào khớp"
            value={picked}
            onChange={(_, v) => setPicked(v)}
            renderInput={(params) => (
              <TextField {...params} label="Trận" placeholder="Gõ mã trận hoặc tên đội" />
            )}
            renderOption={(props, m) => (
              <li {...props} key={m.id}>
                <span className="md-opt">
                  <span>
                    <strong>{m.code}</strong> {m.names.A} gặp {m.names.B}
                    {blockOf(m, court) ? (
                      <span className="md-block">{blockOf(m, court)}</span>
                    ) : null}
                  </span>
                  <StatusTag map={MATCH_STATUS} value={m.status} />
                </span>
              </li>
            )}
          />
        </div>
      </DialogContent>
      <DialogActions>
        <Button variant="outlined" color="inherit" onClick={onClose}>
          Huỷ
        </Button>
        <Button variant="contained" onClick={() => onSave(picked.id)} disabled={!picked || saving}>
          {saving ? "Đang gán" : "Gán trận"}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
