/* eslint-disable react/prop-types */
// Ghép cặp ngẫu nhiên giữa hai danh sách trình A và trình B (10 người A + 10 người B thành 10 cặp).
// Hai bên lệch số thì người dư ở lại chờ. Tạo cặp dùng chung đường nhập danh sách đăng ký:
// tạo vận động viên khách, trùng số điện thoại thì dùng lại tài khoản đã có.
import { useMemo, useRef, useState } from "react";
import { toast } from "react-toastify";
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
import { SwitchRow } from "dreamspos/kit";
import CasinoIcon from "@mui/icons-material/Casino";
import { useImportRosterMutation } from "slices/tournamentsApiSlice";
import { useLazySearchUsersQuery } from "slices/adminUsersApiSlice";
import "./brackets/brackets.css";

const lineFrom = (p) =>
  [p?.name, p?.phone, p?.score].filter((x) => String(x || "").trim()).join(", ");

function AccountSearchAdd({ label, onAdd }) {
  const [input, setInput] = useState("");
  const [options, setOptions] = useState([]);
  const [trigger, { isFetching }] = useLazySearchUsersQuery();
  const timer = useRef(null);
  const onType = (v) => {
    setInput(v);
    clearTimeout(timer.current);
    if (!v || !v.trim()) {
      setOptions([]);
      return;
    }
    timer.current = setTimeout(async () => {
      try {
        const r = await trigger({ q: v.trim(), limit: 10 }).unwrap();
        setOptions(Array.isArray(r) ? r : r?.items || []);
      } catch {
        setOptions([]);
      }
    }, 300);
  };
  return (
    <Autocomplete
      size="small"
      options={options}
      loading={isFetching}
      inputValue={input}
      onInputChange={(e, v, reason) => {
        if (reason !== "reset") onType(v);
      }}
      getOptionLabel={(o) =>
        o?.nickName || o?.nickname || o?.name
          ? `${o.nickName || o.nickname || o.name}${o.phone ? `, ${o.phone}` : ""}`
          : ""
      }
      filterOptions={(x) => x}
      isOptionEqualToValue={(o, v) => o?._id === v?._id}
      onChange={(e, val) => {
        if (!val) return;
        onAdd({
          name: val.nickName || val.nickname || val.name || "",
          phone: val.phone || "",
          score: val.double ?? val.single ?? "",
        });
        setInput("");
        setOptions([]);
      }}
      noOptionsText={input.trim() ? "Không tìm thấy tài khoản nào" : "Gõ tên hoặc số điện thoại"}
      loadingText="Đang tìm…"
      renderInput={(params) => (
        <TextField {...params} label={label} placeholder="Tìm tên hoặc số điện thoại" />
      )}
    />
  );
}

// Mỗi dòng một người: "Tên, số điện thoại, điểm", ngăn bằng dấu phẩy hoặc tab. Chỉ cần tên.
function parseList(text) {
  return String(text || "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const parts = line.split(/[\t,;]+/).map((s) => s.trim());
      return { name: parts[0] || "", phone: parts[1] || "", score: parts[2] || "" };
    })
    .filter((p) => p.name);
}

function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const addLine = (text, p) => (text ? `${text.replace(/\s*$/, "")}\n` : "") + lineFrom(p);

/* Một bên: tìm tài khoản có sẵn hoặc gõ thẳng danh sách */
function SideList({ side, text, count, onChange, placeholder }) {
  return (
    <div className="gd-form">
      <AccountSearchAdd
        label={`Thêm tài khoản vào trình ${side}`}
        onAdd={(p) => onChange((t) => addLine(t, p))}
      />
      <TextField
        label={`Danh sách trình ${side}`}
        value={text}
        onChange={(e) => onChange(e.target.value)}
        multiline
        minRows={8}
        fullWidth
        placeholder={placeholder}
        helperText={`${count} người`}
      />
    </div>
  );
}

const Person = ({ p }) => (
  <span className="gd-person">
    {p.name}
    {p.phone ? <small>{p.phone}</small> : null}
  </span>
);

export default function ABPairDrawDialog({ open, onClose, tournamentId, onDone }) {
  const [aText, setAText] = useState("");
  const [bText, setBText] = useState("");
  const [pairs, setPairs] = useState([]); // [{a, b}]
  const [leftover, setLeftover] = useState([]); // người dư khi hai bên lệch số
  const [markInternal, setMarkInternal] = useState(true);
  const [result, setResult] = useState(null); // { ok, text }
  const [importRoster, { isLoading }] = useImportRosterMutation();

  const aList = useMemo(() => parseList(aText), [aText]);
  const bList = useMemo(() => parseList(bText), [bText]);

  const doDraw = () => {
    setResult(null);
    const A = shuffle(aList);
    const B = shuffle(bList);
    const n = Math.min(A.length, B.length);
    setPairs(A.slice(0, n).map((a, i) => ({ a, b: B[i] })));
    setLeftover([
      ...A.slice(n).map((p) => ({ ...p, side: "A" })),
      ...B.slice(n).map((p) => ({ ...p, side: "B" })),
    ]);
  };

  const commit = async () => {
    setResult(null);
    try {
      const body = pairs.map((p) => ({
        p1: { name: p.a.name, phone: p.a.phone, score: p.a.score },
        p2: { name: p.b.name, phone: p.b.phone, score: p.b.score },
      }));
      const res = await importRoster({
        tourId: tournamentId,
        pairs: body,
        dryRun: false,
        markInternal,
      }).unwrap();
      const s = res?.summary || {};
      const text = [
        `Đã tạo ${s.registrationsToCreate ?? body.length} cặp`,
        s.guestsToCreate ? `${s.guestsToCreate} vận động viên khách mới` : "",
        s.reusedAccounts ? `${s.reusedAccounts} người dùng lại tài khoản cũ` : "",
      ]
        .filter(Boolean)
        .join(", ");
      setResult({ ok: true, text });
      toast.success(text);
      onDone?.();
    } catch (e) {
      setResult({ ok: false, text: e?.data?.message || e?.message || "Chưa tạo được cặp nào" });
    }
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="md" fullWidth>
      <DialogTitle>Bốc thăm ghép cặp trình A và B</DialogTitle>
      <DialogContent>
        <div className="gd-form">
          <p className="gd-text">
            Mỗi dòng một người: tên, số điện thoại, điểm. Chỉ bắt buộc tên. Có số điện thoại thì dùng
            lại tài khoản đã có. Mỗi cặp gồm một người trình A và một người trình B.
          </p>
          <div className="gd-fields">
            <SideList
              side="A"
              text={aText}
              count={aList.length}
              onChange={setAText}
              placeholder={"Nguyễn Văn A, 0901234567, 3.5\nTrần B"}
            />
            <SideList
              side="B"
              text={bText}
              count={bList.length}
              onChange={setBText}
              placeholder={"Lê Văn C\nPhạm D, 0987654321"}
            />
          </div>
          <SwitchRow
            label="Giải nội bộ"
            hint="Kết quả không cộng vào bảng xếp hạng."
            checked={markInternal}
            onChange={setMarkInternal}
          />
          <div>
            <Button
              variant="outlined"
              color="inherit"
              startIcon={<CasinoIcon />}
              onClick={doDraw}
              disabled={!aList.length || !bList.length}
            >
              {pairs.length ? "Bốc lại" : "Bốc thăm"}
            </Button>
          </div>
          {leftover.length ? (
            <Alert severity="warning">
              {`Hai bên lệch số, còn ${leftover.length} người chưa ghép: `}
              {leftover.map((p) => `${p.name} (trình ${p.side})`).join(", ")}
            </Alert>
          ) : null}
          {pairs.length ? (
            <div className="table-responsive">
              <table className="table gd-pairs">
                <thead>
                  <tr>
                    <th>Cặp</th>
                    <th>Trình A</th>
                    <th>Trình B</th>
                  </tr>
                </thead>
                <tbody>
                  {pairs.map((p, i) => (
                    <tr key={`${i}-${p.a.name}-${p.b.name}`}>
                      <td>{i + 1}</td>
                      <td>
                        <Person p={p.a} />
                      </td>
                      <td>
                        <Person p={p.b} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
          {result ? <Alert severity={result.ok ? "success" : "error"}>{result.text}</Alert> : null}
        </div>
      </DialogContent>
      <DialogActions>
        <Button variant="outlined" color="inherit" onClick={onClose}>
          Đóng
        </Button>
        <Button variant="contained" onClick={commit} disabled={isLoading || !pairs.length}>
          {isLoading ? "Đang tạo…" : pairs.length ? `Tạo ${pairs.length} cặp` : "Tạo cặp"}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
