// Hộp thoại thêm một giai đoạn: vòng bảng, playoff hoặc loại trực tiếp.
/* eslint-disable react/prop-types */
import { useState } from "react";
import { Button, Dialog, DialogActions, DialogContent, DialogTitle, TextField } from "dreamspos/ui";
import { SwitchRow } from "dreamspos/kit";
import {
  useBuildRoundElimSkeletonMutation,
  useCreateBracketMutation,
  useCreateMatchMutation,
} from "slices/tournamentsApiSlice";
import {
  useCommitAdvancementMutation,
  usePrefillAdvancementMutation,
  usePreviewAdvancementMutation,
} from "slices/progressionApiSlice";
import { Choice, Note, NumberField } from "./fields";
import {
  DEFAULT_RULES,
  PAIRINGS,
  SEED_METHODS,
  ceilPow2,
  errorText,
  floorPow2,
  pow2OptionsUpTo,
  sizeLabel,
  toRounds,
} from "./util";

const TYPES = [
  ["group", "Vòng bảng: chia bảng, đấu vòng tròn"],
  ["roundElim", "Playoff: đấu vài vòng để bớt đội"],
  ["knockout", "Loại trực tiếp: thua là dừng, tới chung kết"],
];

export default function CreateStageDialog({ tournament, tournamentId, model, say, onClose, onDone }) {
  const { brackets, regsCount, paidCount } = model;
  const startSize = ceilPow2(Math.max(2, paidCount || regsCount || 2));
  const [name, setName] = useState("");
  const [type, setType] = useState("knockout");
  const [stage, setStage] = useState(1);
  const [order, setOrder] = useState(
    () => Math.max(0, ...brackets.map((b) => Number(b.order) || 0)) + 1
  );
  const [customSize, setCustomSize] = useState(false);
  const [size, setSize] = useState(startSize);
  const [elimSize, setElimSize] = useState(startSize);
  const [cut, setCut] = useState(() => Math.max(1, Math.min(2, toRounds(startSize) - 1)));

  // Tạo sẵn trận vòng đầu (chỉ loại trực tiếp)
  const [auto, setAuto] = useState(false);
  const [autoMode, setAutoMode] = useState("FROM_GROUPS");
  const [fromId, setFromId] = useState("");
  const [top, setTop] = useState(2);
  const [seedMethod, setSeedMethod] = useState("rating");
  const [pairing, setPairing] = useState("standard");
  const [fillMode, setFillMode] = useState("pool");
  const [targetSize, setTargetSize] = useState("");
  const [manualSize, setManualSize] = useState(() => floorPow2(Math.max(2, regsCount)));

  const [busy, setBusy] = useState(false);
  const [createBracket] = useCreateBracketMutation();
  const [createMatch] = useCreateMatchMutation();
  const [buildSkeleton] = useBuildRoundElimSkeletonMutation();
  const [preview] = usePreviewAdvancementMutation();
  const [prefill] = usePrefillAdvancementMutation();
  const [commit] = useCommitAdvancementMutation();

  const groupSources = brackets.filter((b) => b.type === "group" && (b.stage ?? 1) < Number(stage));
  const maxCut = Math.max(1, toRounds(elimSize) - 1);
  const who = model.isSingles ? "vận động viên" : "đội";

  const createEmptyRound = async (bracketId, count) => {
    for (let i = 0; i < count; i += 1) {
      // eslint-disable-next-line no-await-in-loop
      await createMatch({
        bracketId,
        body: { round: 1, order: i, seedA: null, seedB: null, rules: DEFAULT_RULES },
      }).unwrap();
    }
    return count;
  };

  const fillFromGroups = async (targetId) => {
    if (!fromId) {
      say("warning", "Chưa chọn vòng bảng nguồn nên chưa tạo sẵn trận.");
      return;
    }
    const base = {
      fromBracket: fromId,
      mode: "GROUP_TOP",
      topPerGroup: Math.max(1, Number(top) || 1),
      limit: 0,
      seedMethod,
    };
    const toPool = () =>
      prefill({ targetId, body: { ...base, fillMode: "pool", pairing } }).unwrap();
    try {
      const seen = await preview({ targetId, body: base }).unwrap();
      const count = Number(seen?.count || (seen?.seeded?.length ?? 0) || 0);
      const slots = Math.max(
        2,
        Number(targetSize) || ceilPow2(Math.max(2, count || Number(size) || 2))
      );
      const missing = Math.max(0, slots - count);
      if (count > slots) {
        say("warning", `Nguồn có ${count} ${who}, nhiều hơn quy mô ${slots}. Phần thừa cần xử lý sau.`);
      }
      if (fillMode === "pool" || count < 2) {
        const res = await toPool();
        if (count === 0) {
          say("info", "Đã tạo khung. Vòng bảng chưa có đội đủ điều kiện đi tiếp nên chưa nạp đội nào.");
        } else {
          say("success", `Đã nạp ${res?.count ?? count} ${who} để bốc thăm. Chưa ghép cặp.`);
        }
        if (missing) say("info", `Còn thiếu ${missing} suất so với quy mô ${slots}, sẽ thành miễn đấu.`);
        return;
      }
      try {
        const res = await commit({
          targetId,
          body: { ...base, pairing, fillMode: "pairs" },
        }).unwrap();
        if (missing) say("info", `Còn thiếu ${missing} suất so với quy mô ${slots}, sẽ thành miễn đấu.`);
        say("success", `Đã tạo ${res?.matchesCreated ?? res?.created ?? 0} trận vòng đầu.`);
      } catch (err) {
        const msg = err?.data?.error || err?.data?.message || String(err);
        if (!/not enough entrants/i.test(msg)) throw err;
        const res = await toPool();
        say("info", `Chưa đủ đội để ghép cặp ngay. Đã nạp ${res?.count ?? count} ${who} để bốc thăm.`);
      }
    } catch (e) {
      say("error", errorText(e, "Chưa lấy được đội từ vòng bảng"));
    }
  };

  const fillEmpty = async (targetId) => {
    if (autoMode === "MANUAL_SCALE") {
      const n = Number(manualSize);
      const made = await createEmptyRound(targetId, n / 2);
      if (regsCount < n) {
        say("info", `Có ${regsCount} ${who} đăng ký, ít hơn quy mô ${n}: ${n - regsCount} suất sẽ miễn đấu.`);
      } else if (regsCount > n) {
        say("warning", `Có ${regsCount} ${who} đăng ký, thừa ${regsCount - n}. Cần thêm vòng loại.`);
      }
      say("success", `Đã tạo ${made} trận vòng 1 cho quy mô ${n}.`);
      return;
    }
    const main = floorPow2(Math.max(2, regsCount));
    const extra = Math.max(0, regsCount - main);
    const made = await createEmptyRound(targetId, main / 2);
    if (extra) {
      say("info", `Thừa ${extra} ${who}: cần vòng loại cho ${extra * 2} ${who} tranh ${extra} suất.`);
    }
    say("success", `Đã tạo ${made} trận vòng 1 cho nhánh chính ${main} ${who}.`);
  };

  const elimMeta = {
    drawSize: Number(elimSize) || undefined,
    maxRounds: toRounds(Number(elimSize) || 2),
    expectedFirstRoundMatches: Number(elimSize) / 2,
  };

  const create = async () => {
    if (!name.trim()) return say("error", "Nhập tên giai đoạn trước đã");
    setBusy(true);
    try {
      const body = {
        name: name.trim(),
        type,
        stage,
        order: Number(order),
        // Minigame: giai đoạn mới mặc định không tính điểm trình
        noRankDelta: !!tournament?.noRankDelta || tournament?.kind === "minigame",
      };
      if (type === "knockout" && customSize) {
        body.drawRounds = toRounds(size);
        body.meta = {
          drawSize: Number(size) || undefined,
          maxRounds: toRounds(size),
          expectedFirstRoundMatches: Number(size) > 0 ? Number(size) / 2 : undefined,
        };
      }
      if (type === "roundElim") body.meta = elimMeta;
      const created = await createBracket({ tourId: tournamentId, body }).unwrap();
      if (type === "knockout" && auto && created?._id) {
        if (autoMode === "FROM_GROUPS") await fillFromGroups(created._id);
        else await fillEmpty(created._id);
      }
      say("success", "Đã thêm giai đoạn");
      onDone();
      onClose();
    } catch (e) {
      say("error", errorText(e, "Chưa thêm được giai đoạn"));
      // Giai đoạn có thể đã được tạo trước khi lỗi: tải lại để thấy đúng thực tế
      onDone();
      setBusy(false);
    }
    return undefined;
  };

  // Playoff: tạo rồi dựng luôn các trận
  const createAndBuild = async () => {
    if (!name.trim()) return say("error", "Nhập tên giai đoạn trước đã");
    if (cut < 1 || cut >= toRounds(elimSize)) {
      return say("error", "Playoff cần ít nhất 4 đội để dựng sơ đồ");
    }
    setBusy(true);
    try {
      const created = await createBracket({
        tourId: tournamentId,
        body: {
          name: name.trim(),
          type: "roundElim",
          stage,
          order: Number(order),
          meta: elimMeta,
        },
      }).unwrap();
      if (!created?._id) throw new Error("no id");
      await buildSkeleton({
        bracketId: created._id,
        body: { drawSize: Number(elimSize), cutRounds: Number(cut), overwrite: false },
      }).unwrap();
      say("success", `Đã thêm "${created.name}" và dựng ${cut} vòng, còn lại ${elimSize >> cut} đội`);
      onDone();
      onClose();
    } catch (e) {
      say("error", errorText(e, "Chưa dựng được sơ đồ playoff"));
      onDone();
      setBusy(false);
    }
    return undefined;
  };

  const main = floorPow2(Math.max(2, regsCount));
  const extra = Math.max(0, regsCount - main);
  const sizes = pow2OptionsUpTo(Math.max(128, paidCount || regsCount || 16));

  return (
    <Dialog
      open
      onClose={(_, reason) => {
        if (reason !== "backdropClick" && !busy) onClose();
      }}
      fullWidth
      maxWidth="sm"
    >
      <DialogTitle>Thêm giai đoạn</DialogTitle>
      <DialogContent>
        <div className="gd-form">
          <TextField
            autoFocus
            fullWidth
            label="Tên giai đoạn"
            placeholder="Ví dụ: Vòng bảng"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <Choice label="Thể thức" value={type} onChange={setType} options={TYPES} />
          <div className="gd-fields">
            <TextField
              type="number"
              fullWidth
              label="Diễn ra thứ mấy"
              value={stage}
              onChange={(e) => setStage(Number(e.target.value))}
              helperText={
                brackets.length
                  ? `Đang có: ${brackets.map((b) => `${b.name} (${b.stage ?? 1})`).join(", ")}`
                  : "Giai đoạn đầu tiên của giải là 1"
              }
            />
            <TextField
              type="number"
              fullWidth
              label="Vị trí trong danh sách"
              value={order}
              onChange={(e) => setOrder(Number(e.target.value))}
              helperText="Số nhỏ hiện trước"
            />
          </div>

          {type === "knockout" ? (
            <>
              <div>
                <SwitchRow
                  label="Tự chọn quy mô nhánh"
                  hint={`Không chọn thì dựa vào số đã thanh toán, hiện có ${paidCount} ${who}.`}
                  checked={customSize}
                  onChange={setCustomSize}
                />
                {customSize ? (
                  <Choice
                    label="Quy mô"
                    value={size}
                    onChange={(v) => setSize(Number(v))}
                    options={sizes.map((n) => [n, sizeLabel(n)])}
                  />
                ) : null}
              </div>
              <div>
                <SwitchRow
                  label="Tạo sẵn trận vòng đầu"
                  hint="Không bật thì giai đoạn được tạo trống, thêm trận sau."
                  checked={auto}
                  onChange={setAuto}
                />
                {auto ? (
                  <div className="gd-form">
                    <Choice
                      label="Tạo trận theo"
                      value={autoMode}
                      onChange={setAutoMode}
                      options={[
                        ["FROM_GROUPS", "Các đội đứng đầu vòng bảng"],
                        ["MANUAL_SCALE", "Quy mô tự chọn, để trống tên đội"],
                        ["AUTO_FROM_REGS", "Số đội đã đăng ký, để trống tên đội"],
                      ]}
                    />
                    {autoMode === "FROM_GROUPS" ? (
                      <>
                        <Choice
                          label="Lấy từ vòng bảng"
                          value={fromId}
                          onChange={setFromId}
                          empty="Chưa chọn"
                          options={groupSources.map((b) => [b._id, b.name])}
                          hint={
                            groupSources.length
                              ? ""
                              : "Chưa có vòng bảng nào diễn ra trước. Kiểm tra ô \"Diễn ra thứ mấy\"."
                          }
                        />
                        <div className="gd-fields">
                          <NumberField
                            label="Số đội lấy mỗi bảng"
                            value={top}
                            min={1}
                            onChange={setTop}
                          />
                          <Choice
                            label="Xếp hạt giống"
                            value={seedMethod}
                            onChange={setSeedMethod}
                            options={SEED_METHODS}
                          />
                          <Choice
                            label="Ghép cặp"
                            value={pairing}
                            onChange={setPairing}
                            options={PAIRINGS}
                          />
                          <Choice
                            label="Sau khi lấy đội"
                            value={fillMode}
                            onChange={setFillMode}
                            options={[
                              ["pool", "Chờ bốc thăm"],
                              ["pairs", "Tạo trận luôn"],
                            ]}
                          />
                          <Choice
                            label="Quy mô mong muốn"
                            value={String(targetSize)}
                            onChange={setTargetSize}
                            empty="Tự làm tròn lên"
                            options={pow2OptionsUpTo(Math.max(64, regsCount || 16)).map((n) => [
                              String(n),
                              sizeLabel(n),
                            ])}
                          />
                        </div>
                        <Note>
                          Thiếu đội so với quy mô thì suất trống thành miễn đấu. Thừa đội thì vẫn tạo,
                          phần thừa cần xử lý sau.
                        </Note>
                      </>
                    ) : null}
                    {autoMode === "MANUAL_SCALE" ? (
                      <Choice
                        label="Quy mô"
                        value={manualSize}
                        onChange={(v) => setManualSize(Number(v))}
                        options={pow2OptionsUpTo(Math.max(64, regsCount || 16)).map((n) => [
                          n,
                          sizeLabel(n),
                        ])}
                        hint={`Hiện có ${regsCount} ${who} đăng ký`}
                      />
                    ) : null}
                    {autoMode === "MANUAL_SCALE" && customSize && Number(manualSize) !== Number(size) ? (
                      <Note tone="warning">
                        {`Nhánh đang đặt ${size} ${who} nhưng sẽ tạo trận vòng đầu cho ${manualSize} ${who}. Nên chọn hai số bằng nhau.`}
                      </Note>
                    ) : null}
                    {autoMode === "AUTO_FROM_REGS" ? (
                      <Note tone={extra ? "warning" : "info"}>
                        {`Hiện có ${regsCount} ${who} đăng ký. Nhánh chính ${main} ${who}, vòng đầu ${main / 2} trận.`}
                        {extra
                          ? ` Thừa ${extra} ${who}: cần vòng loại cho ${extra * 2} ${who} tranh ${extra} suất.`
                          : ""}
                      </Note>
                    ) : null}
                  </div>
                ) : null}
              </div>
            </>
          ) : null}

          {type === "roundElim" ? (
            <div className="gd-fields">
              <Choice
                label="Số đội tham dự"
                value={elimSize}
                onChange={(v) => {
                  const next = ceilPow2(Math.max(2, Number(v) || 2));
                  setElimSize(next);
                  setCut(Math.min(cut, Math.max(1, toRounds(next) - 1)));
                }}
                options={sizes.map((n) => [n, `${n} đội`])}
              />
              <Choice
                label="Đấu tới khi còn"
                value={cut}
                onChange={(v) => setCut(Math.max(1, Number(v) || 1))}
                options={Array.from({ length: maxCut }, (_, i) => i + 1).map((k) => [
                  k,
                  `${elimSize >> k} đội (${k} vòng)`,
                ])}
              />
            </div>
          ) : null}
        </div>
      </DialogContent>
      <DialogActions>
        <Button variant="outlined" color="inherit" onClick={onClose} disabled={busy}>
          Huỷ
        </Button>
        {type === "roundElim" ? (
          <>
            <Button variant="outlined" color="inherit" onClick={create} disabled={busy}>
              Chỉ tạo khung trống
            </Button>
            <Button variant="contained" onClick={createAndBuild} disabled={busy}>
              {busy ? "Đang tạo…" : "Tạo và dựng trận"}
            </Button>
          </>
        ) : (
          <Button variant="contained" onClick={create} disabled={busy}>
            {busy ? "Đang tạo…" : "Tạo giai đoạn"}
          </Button>
        )}
      </DialogActions>
    </Dialog>
  );
}
