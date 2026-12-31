// Các cách đưa đội sang vòng hoặc giai đoạn sau:
//   NextRoundDialog  tạo vòng kế tiếp trong cùng giai đoạn từ các trận của vòng cuối
//   AdvanceDialog    lấy đội từ một giai đoạn trước, xem trước rồi tạo trận hoặc phiên bốc thăm
//   FeedDialog       điền đội vào nhánh loại trực tiếp đã dựng sẵn
/* eslint-disable react/prop-types */
import { useState } from "react";
import { Button, Dialog, DialogActions, DialogContent, DialogTitle } from "dreamspos/ui";
import { SwitchRow } from "dreamspos/kit";
import { useCreateMatchMutation } from "slices/tournamentsApiSlice";
import {
  useCommitAdvancementMutation,
  useFeedStageToNextMutation,
  useListSourcesForTargetQuery,
  usePrefillAdvancementMutation,
  usePreviewAdvancementMutation,
} from "slices/progressionApiSlice";
import { Choice, Note, NumberField } from "./fields";
import {
  DEFAULT_RULES,
  DRAW_PAIRINGS,
  PAIRINGS,
  SEED_METHODS,
  errorText,
  idOf,
  ruleText,
  typeName,
} from "./util";

/* ───────── Tạo vòng kế tiếp ───────── */
const winnerOf = (m) => {
  if (m?.status !== "finished") return null;
  if (m.winner === "A") return m.pairA || null;
  return m.winner === "B" ? m.pairB || null : null;
};

export function NextRoundDialog({ stage, model, say, onClose, onDone }) {
  const [{ round, prev, rows }] = useState(() => {
    const list = model.matchesOf(stage._id);
    const last = list.length ? Math.max(...list.map((m) => m.round || 1)) : 1;
    const from = list.filter((m) => (m.round || 1) === last);
    const pairs = [];
    for (let i = 0; i < from.length; i += 2) pairs.push([from[i], from[i + 1] || null]);
    return { round: last + 1, prev: from, rows: pairs };
  });
  const [extra, setExtra] = useState(""); // đội ghép chéo khi vòng trước lẻ trận
  const [busy, setBusy] = useState(false);
  const [createMatch] = useCreateMatchMutation();
  const canCreate = rows.some(([, right]) => right || extra);

  const create = async () => {
    setBusy(true);
    try {
      let made = 0;
      for (let i = 0; i < rows.length; i += 1) {
        const [left, right] = rows[i];
        const body = { round, order: i, previousA: left._id, rules: DEFAULT_RULES };
        if (right) body.previousB = right._id;
        else body.pairB = extra;
        if (right || extra) {
          // eslint-disable-next-line no-await-in-loop
          await createMatch({ bracketId: stage._id, body }).unwrap();
          made += 1;
        } else {
          say("warning", `Trận ${i + 1} chưa chọn đội ghép nên chưa tạo`);
        }
      }
      say("success", `Đã tạo ${made} trận ở vòng ${round}`);
      onClose();
    } catch (e) {
      say("error", errorText(e, "Chưa tạo được vòng sau"));
      setBusy(false);
    }
    onDone();
  };

  const source = (m) => {
    const reg = winnerOf(m);
    return (
      <div className="gd-from">
        <span>Thắng {model.codeOf(m)}</span>
        <strong>
          {reg ? model.nameOf(reg) : `${model.sideOf(m, "A").name} / ${model.sideOf(m, "B").name}`}
        </strong>
        {reg ? null : <small>Trận chưa có kết quả</small>}
      </div>
    );
  };

  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="sm">
      <DialogTitle>
        Tạo vòng {round} trong {stage.name}
      </DialogTitle>
      <DialogContent>
        <div className="gd-form">
          {!prev.length ? (
            <Note tone="warning">Giai đoạn này chưa có trận nào. Tạo trận vòng 1 trước.</Note>
          ) : (
            <>
              <p className="gd-text">
                {`Vòng ${round - 1} có ${prev.length} trận. Bên thắng của hai trận liền nhau gặp nhau ở vòng ${round}. Trận nào chưa xong, bên thắng tự vào khi có kết quả.`}
              </p>
              {prev.length < 2 ? (
                <Note tone="warning">Vòng trước chỉ có 1 trận, cần ít nhất 2 trận để ghép.</Note>
              ) : null}
              <ul className="gd-next">
                {rows.map(([left, right], i) => {
                  if (right) {
                    return (
                      <li key={left._id}>
                        <b>Trận {i + 1}</b>
                        {source(left)}
                        {source(right)}
                      </li>
                    );
                  }
                  const others = prev
                    .filter((m) => m._id !== left._id)
                    .flatMap((m) => [m.pairA, m.pairB])
                    .filter(Boolean);
                  return (
                    <li key={left._id}>
                      <b>Trận {i + 1}</b>
                      {source(left)}
                      <Choice
                        label="Gặp"
                        value={extra}
                        onChange={setExtra}
                        empty="Chưa chọn"
                        disabled={!others.length}
                        options={others.map((r) => [r._id, model.nameOf(r)])}
                        hint={
                          others.length
                            ? "Vòng trước lẻ trận nên cần chọn một đội ghép chéo"
                            : "Vòng trước chưa có đội khác để ghép"
                        }
                      />
                    </li>
                  );
                })}
              </ul>
              <p className="gd-text">
                Luật mặc định: {ruleText(DEFAULT_RULES).toLowerCase()}. Đổi từng trận bằng nút sửa.
              </p>
            </>
          )}
        </div>
      </DialogContent>
      <DialogActions>
        <Button variant="outlined" color="inherit" onClick={onClose}>
          Huỷ
        </Button>
        <Button variant="contained" onClick={create} disabled={!canCreate || busy}>
          {busy ? "Đang tạo…" : `Tạo vòng ${round}`}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

/* ───────── Lấy đội từ giai đoạn trước ───────── */
export function AdvanceDialog({ stage, model, say, onClose, onDone }) {
  const [sourceId, setSourceId] = useState("");
  const [mode, setMode] = useState("GROUP_TOP");
  const [top, setTop] = useState(2);
  const [round, setRound] = useState(1);
  const [limit, setLimit] = useState(0);
  const [seedMethod, setSeedMethod] = useState("rating");
  const [pairing, setPairing] = useState("standard");
  const [fillMode, setFillMode] = useState("pairs");
  const [seen, setSeen] = useState(null);

  const { data, isLoading, error, refetch } = useListSourcesForTargetQuery(stage._id);
  const [preview, { isLoading: previewing }] = usePreviewAdvancementMutation();
  const [prefill, { isLoading: prefilling }] = usePrefillAdvancementMutation();
  const [commit, { isLoading: committing }] = useCommitAdvancementMutation();
  const sources = data?.sources || [];
  const busy = previewing || prefilling || committing;

  // Đổi cách lấy đội thì danh sách xem trước không còn đúng nữa
  const change = (setter) => (v) => {
    setSeen(null);
    setter(v);
  };
  const base = () => ({
    fromBracket: sourceId,
    mode,
    ...(mode === "GROUP_TOP"
      ? { topPerGroup: Math.max(1, Number(top) || 1) }
      : { round: Math.max(1, Number(round) || 1) }),
    limit: Math.max(0, Number(limit) || 0),
    seedMethod,
  });

  const doPreview = async () => {
    try {
      const res = await preview({ targetId: stage._id, body: base() }).unwrap();
      setSeen(res?.seeded || []);
    } catch (e) {
      setSeen(null);
      say("error", errorText(e, "Chưa xem trước được"));
    }
  };
  const doPrefill = async () => {
    try {
      const res = await prefill({
        targetId: stage._id,
        body: { ...base(), fillMode, pairing },
      }).unwrap();
      say("success", `Đã tạo phiên bốc thăm cho "${stage.name}" với ${res?.count || 0} đội`);
      onClose();
    } catch (e) {
      say("error", errorText(e, "Chưa tạo được phiên bốc thăm"));
    }
  };
  const doCommit = async () => {
    try {
      const res = await commit({
        targetId: stage._id,
        body: { ...base(), pairing, validateOnly: false },
      }).unwrap();
      const made = res?.matchesCreated ?? res?.created ?? 0;
      const updated = res?.matchesUpdated || 0;
      say(
        "success",
        `Đã đưa đội vào "${stage.name}": tạo ${made} trận${updated ? `, cập nhật ${updated} trận` : ""}`
      );
      onClose();
      onDone();
    } catch (e) {
      say("error", errorText(e, "Chưa tạo được trận"));
    }
  };

  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="md">
      <DialogTitle>Lấy đội vào {stage.name}</DialogTitle>
      <DialogContent>
        <div className="gd-form">
          <Choice
            label="Lấy từ giai đoạn"
            value={sourceId}
            onChange={change(setSourceId)}
            disabled={isLoading}
            empty={isLoading ? "Đang tải…" : "Chưa chọn"}
            options={sources.map((b) => [b._id, `${b.name} (${typeName(b.type)})`])}
            hint={
              !isLoading && !error && !sources.length
                ? 'Không có giai đoạn nào đứng trước. Kiểm tra "Vị trí trong danh sách" ở phần sửa giai đoạn.'
                : "Chỉ hiện giai đoạn đứng trước trong danh sách"
            }
          />
          {error ? (
            <div className="kit-row">
              <Note tone="error">Chưa tải được danh sách giai đoạn nguồn.</Note>
              <Button size="small" onClick={refetch}>
                Tải lại
              </Button>
            </div>
          ) : null}
          <div className="gd-fields">
            <Choice
              label="Đội nào được đi tiếp"
              value={mode}
              onChange={change(setMode)}
              options={[
                ["GROUP_TOP", "Các đội đứng đầu mỗi bảng"],
                ["KO_ROUND_WINNERS", "Đội thắng của một vòng"],
              ]}
            />
            {mode === "GROUP_TOP" ? (
              <NumberField
                label="Số đội mỗi bảng"
                value={top}
                min={1}
                onChange={change(setTop)}
              />
            ) : (
              <NumberField
                label="Lấy đội thắng ở vòng"
                value={round}
                min={1}
                onChange={change(setRound)}
                hint="Tính từ vòng 1 của giai đoạn nguồn"
              />
            )}
            <NumberField
              label="Lấy tối đa"
              value={limit}
              onChange={change(setLimit)}
              hint="0 là lấy hết"
            />
            <Choice
              label="Xếp hạt giống"
              value={seedMethod}
              onChange={change(setSeedMethod)}
              options={SEED_METHODS}
            />
            <Choice label="Ghép cặp" value={pairing} onChange={setPairing} options={PAIRINGS} />
            <Choice
              label="Nếu tạo phiên bốc thăm"
              value={fillMode}
              onChange={setFillMode}
              options={[
                ["pairs", "Ghép cặp sẵn"],
                ["pool", "Chỉ nạp danh sách, bốc tay"],
              ]}
            />
          </div>
          {DRAW_PAIRINGS.includes(pairing) ? null : (
            <Note tone="warning">
              Cách ghép này chỉ dùng được khi tạo trận ngay. Phiên bốc thăm có ghép cặp sẵn chỉ nhận
              &quot;Đầu gặp cuối&quot; hoặc &quot;Rắn&quot;.
            </Note>
          )}
          {seen ? (
            <section>
              <h6 className="gd-h">{`${seen.length} đội đi tiếp theo thứ tự hạt giống`}</h6>
              {seen.length ? (
                <ol className="gd-seeds">
                  {seen.map((s) => {
                    const reg = model.regIndex.get(idOf(s.regId));
                    return (
                      <li key={idOf(s.regId)}>
                        <b>{s.seed}</b>
                        {reg ? model.nameOf(reg) : "Đội không còn trong danh sách đăng ký"}
                      </li>
                    );
                  })}
                </ol>
              ) : (
                <Note tone="warning">
                  Chưa có đội nào đủ điều kiện. Giai đoạn nguồn có thể chưa đấu xong.
                </Note>
              )}
            </section>
          ) : null}
          <p className="gd-text">
            Tạo trận ngay sẽ ghi vào vòng 1: trận chưa đấu bị thay đội, vòng 1 đã có trận đang đấu hoặc
            đã xong thì dừng lại, không đổi gì.
          </p>
        </div>
      </DialogContent>
      <DialogActions>
        <Button variant="outlined" color="inherit" onClick={onClose}>
          Đóng
        </Button>
        <Button
          variant="outlined"
          color="inherit"
          onClick={doPreview}
          disabled={!sourceId || busy}
        >
          {previewing ? "Đang xem…" : "Xem trước"}
        </Button>
        <Button
          variant="outlined"
          color="inherit"
          onClick={doPrefill}
          disabled={!sourceId || busy}
        >
          {prefilling ? "Đang tạo…" : "Tạo phiên bốc thăm"}
        </Button>
        <Button variant="contained" onClick={doCommit} disabled={!sourceId || busy}>
          {committing ? "Đang tạo…" : "Tạo trận ngay"}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

/* ───────── Điền đội vào nhánh đã dựng ───────── */
export function FeedDialog({ stage, tournamentId, model, say, onClose, onDone }) {
  const target = Number(stage.stage ?? 1);
  const [f, setF] = useState({
    sourceStage: Math.max(1, target - 1),
    targetStage: target,
    mode: "AUTO",
    koRound: 1,
    forceReset: true,
    entryOrder: "byMatch",
    dryRun: false,
  });
  const set = (patch) => setF((prev) => ({ ...prev, ...patch }));
  const [feed, { isLoading }] = useFeedStageToNextMutation();
  const byRound = f.mode === "KO_ROUND_WINNERS" || f.mode === "PO_ROUND_WINNERS";
  const named = (n) =>
    model.brackets
      .filter((b) => Number(b.stage ?? 1) === Number(n))
      .map((b) => b.name)
      .join(", ") || "không có giai đoạn nào";
  const sources = model.brackets.filter((b) => Number(b.stage ?? 1) === Number(f.sourceStage));
  // Máy chủ cần số vòng khi nguồn không phải vòng bảng, mà cách tự nhận biết thì không gửi số vòng
  const autoWillFail =
    f.mode === "AUTO" &&
    sources.length > 0 &&
    !sources.some((b) => ["group", "round_robin", "gsl"].includes(b.type));
  const played = model
    .matchesOf(stage._id)
    .filter((m) => m.status === "finished" || m.status === "live").length;

  const run = async () => {
    try {
      const body = {
        mode: f.mode,
        forceReset: f.forceReset,
        entryOrder: f.entryOrder,
        dryRun: f.dryRun,
        targetBrackets: [String(stage._id)],
      };
      if (byRound) body.koRound = Math.max(1, Number(f.koRound) || 1);
      const res = await feed({
        tournamentId,
        sourceStage: Number(f.sourceStage),
        targetStage: Number(f.targetStage),
        body,
      }).unwrap();
      if (f.dryRun) {
        say(
          "info",
          res?.foundQualifiers === undefined
            ? "Chạy thử xong, chưa ghi gì. Giai đoạn nguồn và đích hợp lệ."
            : `Chạy thử xong, chưa ghi gì. Tìm thấy ${res.foundQualifiers} đội đi tiếp.`
        );
      } else {
        say("success", `Đã điền đội vào "${stage.name}"`);
      }
      onClose();
      onDone();
    } catch (e) {
      say("error", errorText(e, "Chưa điền được đội"));
    }
  };

  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="sm">
      <DialogTitle>Điền đội vào nhánh {stage.name}</DialogTitle>
      <DialogContent>
        <div className="gd-form">
          <p className="gd-text">
            Dùng khi nhánh đấu đã dựng sẵn: đội đi tiếp từ giai đoạn trước được đặt vào đúng chỗ ở vòng
            1, các vòng sau tự nối.
          </p>
          <div className="gd-fields">
            <NumberField
              label="Lấy từ giai đoạn thứ"
              value={f.sourceStage}
              min={1}
              onChange={(sourceStage) => set({ sourceStage })}
              hint={named(f.sourceStage)}
            />
            <NumberField
              label="Đưa vào giai đoạn thứ"
              value={f.targetStage}
              min={1}
              onChange={(targetStage) => set({ targetStage })}
              hint={named(f.targetStage)}
            />
            <Choice
              label="Đội nào được đi tiếp"
              value={f.mode}
              onChange={(mode) => set({ mode })}
              options={[
                ["AUTO", "Tự nhận biết theo giai đoạn nguồn"],
                ["GROUP_TOP", "Theo bảng xếp hạng vòng bảng"],
                ["KO_ROUND_WINNERS", "Đội thắng một vòng loại trực tiếp"],
                ["PO_ROUND_WINNERS", "Đội thắng một vòng playoff"],
              ]}
            />
            {byRound ? (
              <NumberField
                label="Lấy đội thắng ở vòng"
                value={f.koRound}
                min={1}
                onChange={(koRound) => set({ koRound })}
                hint="Tính từ vòng 1 của giai đoạn nguồn"
              />
            ) : null}
            <Choice
              label="Thứ tự đặt đội"
              value={f.entryOrder}
              onChange={(entryOrder) => set({ entryOrder })}
              options={[
                ["byMatch", "Lần lượt bên A rồi bên B"],
                ["snake", "Đảo bên ở các trận chẵn"],
              ]}
            />
          </div>
          {autoWillFail ? (
            <Note tone="warning">
              Giai đoạn nguồn không phải vòng bảng: chọn &quot;Đội thắng một vòng&quot; và nhập số vòng thì
              mới điền được.
            </Note>
          ) : null}
          <div>
            <SwitchRow
              label="Xoá đội đang có trong nhánh trước khi điền"
              hint="Gỡ đội khỏi mọi trận của giai đoạn này, kể cả trận đã đấu."
              checked={f.forceReset}
              onChange={(forceReset) => set({ forceReset })}
            />
            <SwitchRow
              label="Chạy thử, chưa ghi"
              hint="Chỉ kiểm tra có bao nhiêu đội đi tiếp."
              checked={f.dryRun}
              onChange={(dryRun) => set({ dryRun })}
            />
          </div>
          {f.forceReset && !f.dryRun && played ? (
            <Note tone="error">
              {`Giai đoạn này đã có ${played} trận đang đấu hoặc đã xong. Điền lại sẽ gỡ đội khỏi các trận đó.`}
            </Note>
          ) : null}
        </div>
      </DialogContent>
      <DialogActions>
        <Button variant="outlined" color="inherit" onClick={onClose}>
          Huỷ
        </Button>
        <Button variant="contained" onClick={run} disabled={isLoading}>
          {isLoading ? "Đang chạy…" : f.dryRun ? "Chạy thử" : "Điền đội"}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

