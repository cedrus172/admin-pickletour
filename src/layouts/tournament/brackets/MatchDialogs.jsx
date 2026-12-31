// Hộp thoại tạo trận, sửa trận và gán trọng tài cho nhiều trận.
/* eslint-disable react/prop-types */
import { useState } from "react";
import { Button, Dialog, DialogActions, DialogContent, DialogTitle, TextField } from "dreamspos/ui";
import { MATCH_STATUS, SwitchRow, fmtDateTime } from "dreamspos/kit";
import {
  useBatchAssignRefereeMutation,
  useCreateMatchMutation,
  useResetMatchChainMutation,
  useResetMatchScoresMutation,
  useUpdateMatchMutation,
} from "slices/tournamentsApiSlice";
import { Choice, Note, NumberField, RefereePicker, RulesFields, SideSource } from "./fields";
import { DEFAULT_RULES, errorText, idOf, refereeIds, sanitizeVideo } from "./util";

const EMPTY_SIDE = { type: "registration", registration: "", matchId: "" };
const sideReady = (s) =>
  s.type === "empty" || s.type === "bye" || Boolean(s.type === "registration" ? s.registration : s.matchId);
const sameTeam = (a, b) =>
  a.type === "registration" && b.type === "registration" && a.registration === b.registration;
const sidesProblem = (a, b) => {
  if (sameTeam(a, b) && a.registration) return "Hai bên phải là hai đội khác nhau";
  if (!sideReady(a) || !sideReady(b)) return "Chọn xong nguồn đội cho cả hai bên rồi lưu";
  return "";
};
const capPoints = (v) => (v === "" || v === null || v === undefined ? null : Number(v));

const DELTA_HINT = "Để 0 thì hệ thống tự tính. Chỉ áp dụng khi trận kết thúc và có bên thắng.";
const DELTA_OFF = "Giai đoạn hoặc giải đang tắt tính điểm trình nên ô này không có tác dụng.";

function Position({ round, order, onRound, onOrder }) {
  return (
    <div className="gd-fields">
      <NumberField label="Vòng" value={round} min={1} onChange={onRound} />
      <NumberField
        label="Trận thứ mấy trong vòng"
        value={order + 1}
        min={1}
        onChange={(v) => onOrder(v - 1)}
      />
    </div>
  );
}

export function CreateMatchDialog({ stage, model, noRank, referees, refsLoading, say, onClose, onDone }) {
  const [round, setRound] = useState(1);
  const [order, setOrder] = useState(0);
  const [a, setA] = useState(EMPTY_SIDE);
  const [b, setB] = useState(EMPTY_SIDE);
  const [rules, setRules] = useState({ ...DEFAULT_RULES, cap: { mode: "none", points: null } });
  const [refs, setRefs] = useState([]);
  const [delta, setDelta] = useState(0);
  const [video, setVideo] = useState("");
  const [createMatch, { isLoading }] = useCreateMatchMutation();
  const side = model.isSingles ? "Bên" : "Đội";

  const create = async () => {
    const problem = sidesProblem(a, b);
    if (problem) return say("error", problem);
    const mode = rules.cap?.mode ?? "none";
    try {
      await createMatch({
        bracketId: stage._id,
        body: {
          round,
          order,
          seedA: model.buildSeed(a),
          seedB: model.buildSeed(b),
          rules: {
            bestOf: Number(rules.bestOf),
            pointsToWin: Number(rules.pointsToWin),
            winByTwo: !!rules.winByTwo,
            cap: { mode, points: mode === "none" ? null : Number(rules.cap?.points) || null },
          },
          referee: refs,
          ratingDelta: Math.max(0, Number(delta) || 0),
          video: sanitizeVideo(video) || undefined,
        },
      }).unwrap();
      say("success", "Đã tạo trận");
      onClose();
      onDone();
    } catch (e) {
      say("error", errorText(e, "Chưa tạo được trận"));
    }
    return undefined;
  };

  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="sm">
      <DialogTitle>Tạo trận trong {stage.name}</DialogTitle>
      <DialogContent>
        <div className="gd-form">
          <Position round={round} order={order} onRound={setRound} onOrder={setOrder} />
          <SideSource
            title={`${side} A`}
            model={model}
            value={a}
            onChange={setA}
            stageId={stage._id}
            round={round}
          />
          <SideSource
            title={`${side} B`}
            model={model}
            value={b}
            onChange={setB}
            stageId={stage._id}
            round={round}
          />
          <h6 className="gd-h">Luật đấu</h6>
          <RulesFields rules={rules} onChange={setRules} />
          <h6 className="gd-h">Trọng tài, video, điểm trình</h6>
          <RefereePicker referees={referees} loading={refsLoading} value={refs} onChange={setRefs} />
          <TextField
            fullWidth
            label="Đường dẫn video"
            value={video}
            onChange={(e) => setVideo(e.target.value)}
            placeholder="https://…"
            helperText="YouTube, Facebook hoặc đường dẫn phát trực tiếp"
          />
          <NumberField
            label="Điểm cộng, trừ của trận"
            value={delta}
            onChange={setDelta}
            hint={noRank ? DELTA_OFF : DELTA_HINT}
            disabled={noRank}
          />
        </div>
      </DialogContent>
      <DialogActions>
        <Button variant="outlined" color="inherit" onClick={onClose}>
          Huỷ
        </Button>
        <Button variant="contained" onClick={create} disabled={isLoading}>
          {isLoading ? "Đang tạo…" : "Tạo trận"}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

const rulesOf = (mt) => ({
  bestOf: mt.rules?.bestOf ?? 3,
  pointsToWin: mt.rules?.pointsToWin ?? 11,
  winByTwo: typeof mt.rules?.winByTwo === "boolean" ? mt.rules.winByTwo : true,
  cap: { mode: mt.rules?.cap?.mode ?? "none", points: capPoints(mt.rules?.cap?.points) },
});

export function EditMatchDialog({ match, model, noRank, referees, refsLoading, say, onClose, onDone }) {
  // Giá trị lúc mở hộp, dùng để biết đã đổi những gì
  const [start] = useState(() => ({
    round: match.round ?? 1,
    order: match.order ?? 0,
    a: model.seedStateOf(match, "A"),
    b: model.seedStateOf(match, "B"),
    rules: rulesOf(match),
    status: match.status || "scheduled",
    winner: match.winner || "",
    refs: refereeIds(match.referee),
    delta: match.ratingDelta ?? 0,
    video: match.video || "",
  }));
  const [f, setF] = useState(start);
  const set = (patch) => setF((prev) => ({ ...prev, ...patch }));
  const [cascade, setCascade] = useState(false);
  const [clearScore, setClearScore] = useState(false);
  const [saving, setSaving] = useState(false);
  const [updateMatch] = useUpdateMatchMutation();
  const [resetScores] = useResetMatchScoresMutation();
  const [resetChain] = useResetMatchChainMutation();

  const stageId = idOf(match.bracket);
  const side = model.isSingles ? "Bên" : "Đội";
  const names = ["A", "B"].map((s) => model.sideOf(match, s));
  const reopened = start.status === "finished" && f.status !== "finished";
  const winnerChanged = f.status === "finished" && f.winner && f.winner !== start.winner;

  const save = async () => {
    // Chỉ đổi điểm chạm thì cho lưu cả khi trận chưa đủ hai đội
    const plain = (x) =>
      JSON.stringify({
        ...x,
        rules: { ...x.rules, cap: null },
        refs: [...x.refs].sort(),
        video: sanitizeVideo(x.video),
        delta: Math.max(0, Number(x.delta) || 0),
      });
    const capChanged =
      f.rules.cap.mode !== start.rules.cap.mode ||
      capPoints(f.rules.cap.points) !== capPoints(start.rules.cap.points);
    const capOnly = capChanged && plain(f) === plain(start);
    const problem = sidesProblem(f.a, f.b);
    if (problem && !capOnly) {
      say("error", problem);
      return;
    }
    setSaving(true);
    try {
      const { mode } = f.rules.cap;
      const body = {
        round: Number(f.round),
        order: Number(f.order),
        rules: {
          bestOf: Number(f.rules.bestOf),
          pointsToWin: Number(f.rules.pointsToWin),
          winByTwo: !!f.rules.winByTwo,
          cap: { mode, points: mode === "none" ? null : capPoints(f.rules.cap.points) },
        },
        status: f.status,
        winner: f.status === "finished" ? f.winner : "",
        referee: f.refs,
        ratingDelta: Math.max(0, Number(f.delta) || 0),
        video: sanitizeVideo(f.video) || "",
      };
      if (!problem) {
        body.seedA = model.buildSeed(f.a);
        body.seedB = model.buildSeed(f.b);
      }
      await updateMatch({ matchId: match._id, body }).unwrap();
      const done = ["Đã lưu trận"];
      if (clearScore) {
        try {
          await resetScores({ matchId: match._id }).unwrap();
          done.push("đã xoá tỉ số");
        } catch (e) {
          say("warning", errorText(e, "Đã lưu trận nhưng chưa xoá được tỉ số"));
        }
      }
      if (cascade) {
        await resetChain({ matchId: match._id }).unwrap();
        done.push("đã làm lại các trận sau");
      }
      say("success", done.join(", "));
      onClose();
      onDone();
    } catch (e) {
      say("error", errorText(e, "Chưa lưu được trận"));
      setSaving(false);
    }
  };

  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="sm">
      <DialogTitle>Sửa trận {model.codeOf(match)}</DialogTitle>
      <DialogContent>
        <div className="gd-form">
          <h6 className="gd-h">Kết quả</h6>
          <div className="gd-fields">
            <Choice
              label="Trạng thái"
              value={f.status}
              onChange={(status) => set({ status })}
              options={["scheduled", "queued", "assigned", "live", "finished"].map((s) => [
                s,
                MATCH_STATUS[s].label,
              ])}
            />
            <Choice
              label="Bên thắng"
              value={f.winner}
              onChange={(winner) => set({ winner })}
              disabled={f.status !== "finished"}
              hint={f.status !== "finished" ? "Chọn được khi trận đã kết thúc" : ""}
              empty="Chưa có"
              options={[
                ["A", `A: ${names[0].name}`],
                ["B", `B: ${names[1].name}`],
              ]}
            />
          </div>
          {reopened || winnerChanged ? (
            <Note tone="warning">
              {reopened
                ? "Trận này đã kết thúc và bạn đang mở lại."
                : "Bạn đang đổi bên thắng của trận."}{" "}
              Đội thua có thể đã được đưa vào trận sau: bật &quot;Làm lại các trận sau&quot; để nhánh đấu
              khớp lại.
            </Note>
          ) : null}
          <div>
            <SwitchRow
              label="Làm lại các trận sau"
              hint="Xoá đội đi tiếp và kết quả của những trận phụ thuộc vào trận này."
              checked={cascade}
              onChange={setCascade}
            />
            <SwitchRow
              label="Xoá tỉ số trận này"
              hint="Đưa về 0-0 và xoá các ván. Điểm trình đã cộng trước đó không được hoàn lại."
              checked={clearScore}
              onChange={setClearScore}
            />
          </div>

          <h6 className="gd-h">Hai bên</h6>
          <SideSource
            title={`${side} A`}
            model={model}
            value={f.a}
            onChange={(a) => set({ a })}
            stageId={stageId}
            round={f.round}
            currentId={match._id}
          />
          <SideSource
            title={`${side} B`}
            model={model}
            value={f.b}
            onChange={(b) => set({ b })}
            stageId={stageId}
            round={f.round}
            currentId={match._id}
          />
          <Position
            round={f.round}
            order={f.order}
            onRound={(round) => set({ round })}
            onOrder={(order) => set({ order })}
          />

          <h6 className="gd-h">Luật đấu</h6>
          <RulesFields rules={f.rules} onChange={(rules) => set({ rules })} />

          <h6 className="gd-h">Trọng tài, video, điểm trình</h6>
          <RefereePicker
            referees={referees}
            loading={refsLoading}
            value={f.refs}
            onChange={(refs) => set({ refs })}
          />
          <TextField
            fullWidth
            label="Đường dẫn video"
            value={f.video}
            onChange={(e) => set({ video: e.target.value })}
            placeholder="https://…"
            helperText="Xoá trống rồi lưu để gỡ video khỏi trận"
          />
          <NumberField
            label="Điểm cộng, trừ của trận"
            value={f.delta}
            onChange={(delta) => set({ delta })}
            hint={noRank ? DELTA_OFF : DELTA_HINT}
            disabled={noRank}
          />
          {match.ratingApplied ? (
            <Note>
              {`Điểm trình của trận đã được tính${
                match.ratingAppliedAt ? ` lúc ${fmtDateTime(match.ratingAppliedAt)}` : ""
              }. Sửa ô trên không làm đổi lịch sử điểm đã ghi.`}
            </Note>
          ) : null}
        </div>
      </DialogContent>
      <DialogActions>
        <Button variant="outlined" color="inherit" onClick={onClose}>
          Huỷ
        </Button>
        <Button variant="contained" onClick={save} disabled={saving}>
          {saving ? "Đang lưu…" : "Lưu thay đổi"}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

export function BulkRefereeDialog({ ids, referees, refsLoading, say, onClose, onDone }) {
  const [refs, setRefs] = useState([]);
  const [assign, { isLoading }] = useBatchAssignRefereeMutation();
  const save = async () => {
    try {
      await assign({ ids, referees: refs }).unwrap();
      say(
        "success",
        refs.length ? `Đã gán trọng tài cho ${ids.length} trận` : `Đã gỡ trọng tài khỏi ${ids.length} trận`
      );
      onClose();
      onDone();
    } catch (e) {
      say("error", errorText(e, "Chưa gán được trọng tài"));
    }
  };
  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="xs">
      <DialogTitle>Gán trọng tài cho {ids.length} trận</DialogTitle>
      <DialogContent>
        <div className="gd-form">
          <RefereePicker
            referees={referees}
            loading={refsLoading}
            value={refs}
            onChange={setRefs}
            hint="Danh sách này thay cho trọng tài đang có của các trận đã chọn."
          />
          {refs.length ? null : (
            <Note tone="warning">Chưa chọn ai: bấm nút dưới sẽ gỡ hết trọng tài khỏi các trận này.</Note>
          )}
        </div>
      </DialogContent>
      <DialogActions>
        <Button variant="outlined" color="inherit" onClick={onClose}>
          Huỷ
        </Button>
        <Button
          variant="contained"
          color={refs.length ? "primary" : "error"}
          onClick={save}
          disabled={isLoading}
        >
          {isLoading ? "Đang lưu…" : refs.length ? "Gán trọng tài" : "Gỡ trọng tài"}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
