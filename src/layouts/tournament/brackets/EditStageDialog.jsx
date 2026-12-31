// Hộp thoại sửa một giai đoạn, kèm việc dựng lại nhánh loại trực tiếp.
/* eslint-disable react/prop-types */
import { useState } from "react";
import { Button, Dialog, DialogActions, DialogContent, DialogTitle, TextField } from "dreamspos/ui";
import { BRACKET_TYPE, SwitchRow, confirmDialog } from "dreamspos/kit";
import {
  useRebuildKnockoutBracketMutation,
  useUpdateBracketMutation,
} from "slices/tournamentsApiSlice";
import { Choice } from "./fields";
import { ceilPow2, errorText, pow2OptionsUpTo, sizeLabel, toRounds } from "./util";

// Quy mô đang lưu của giai đoạn; own = có bật "tự chọn quy mô"
const sizeOf = (br, fallback) => {
  const rounds = Number(br.drawRounds);
  if (Number.isInteger(rounds) && rounds >= 1) return { size: 1 << rounds, own: true };
  const metaRounds = Number(br?.meta?.maxRounds) || 0;
  const saved = Number(br?.meta?.drawSize) || (metaRounds ? 1 << metaRounds : 0);
  const own =
    br.type === "knockout" && br.drawRounds === undefined && saved > 0;
  return { size: saved || fallback, own };
};

export default function EditStageDialog({ stage: br, tournamentId, model, say, onClose, onDone }) {
  const { paidCount, regsCount } = model;
  const start = sizeOf(br, ceilPow2(Math.max(2, paidCount || regsCount || 2)));
  const [name, setName] = useState(br.name || "");
  const [type, setType] = useState(br.type || "knockout");
  const [stage, setStage] = useState(br.stage ?? 1);
  const [order, setOrder] = useState(br.order ?? 0);
  const [own, setOwn] = useState(start.own);
  const [size, setSize] = useState(start.size);
  const [noRank, setNoRank] = useState(Boolean(br.noRankDelta));
  const [updateBracket, { isLoading: saving }] = useUpdateBracketMutation();
  const [rebuild, { isLoading: rebuilding }] = useRebuildKnockoutBracketMutation();
  const list = model.matchesOf(br._id);
  const played = list.filter((m) => m.status === "finished" || m.status === "live").length;

  const save = async () => {
    try {
      const body = {
        name: name.trim(),
        type,
        stage: Number(stage),
        order: Number(order),
        noRankDelta: noRank,
      };
      if (type === "knockout" && own) {
        body.drawRounds = toRounds(size);
        body.meta = {
          ...(br.meta || {}),
          drawSize: Number(size) || undefined,
          maxRounds: toRounds(size),
          expectedFirstRoundMatches: Number(size) > 0 ? Number(size) / 2 : undefined,
        };
      }
      await updateBracket({ tournamentId, bracketId: br._id, body }).unwrap();
      say("success", "Đã lưu giai đoạn");
      onClose();
      onDone();
    } catch (e) {
      say("error", errorText(e, "Chưa lưu được giai đoạn"));
    }
  };

  const doRebuild = async () => {
    const ok = await confirmDialog({
      title: `Dựng lại nhánh ${size} đội?`,
      text: `Mọi trận đang có trong "${name || br.name}" bị xoá và tạo lại từ đầu, không lấy lại được. Các giai đoạn trước giữ nguyên.`,
      items: [
        `${list.length} trận bị xoá`,
        played ? `${played} trận đã hoặc đang đấu: máy chủ sẽ từ chối và giữ nguyên mọi trận` : null,
        "Sau đó cần lấy lại đội từ giai đoạn trước",
      ].filter(Boolean),
      confirm: "Dựng lại nhánh",
      danger: true,
    });
    if (!ok) return;
    try {
      const res = await rebuild({
        tournamentId,
        bracketId: br._id,
        body: { drawSize: Number(size), preserveSeeds: false },
      }).unwrap();
      say("success", `Đã dựng lại nhánh ${res?.drawSize || size} đội, ${res?.created || 0} trận`);
      onClose();
      onDone();
    } catch (e) {
      say("error", errorText(e, "Chưa dựng lại được nhánh"));
    }
  };

  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="sm">
      <DialogTitle>Sửa giai đoạn</DialogTitle>
      <DialogContent>
        <div className="gd-form">
          <TextField
            fullWidth
            label="Tên giai đoạn"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <Choice
            label="Thể thức"
            value={type}
            onChange={setType}
            options={[
              ...["group", "roundElim", "knockout"],
              ...(["group", "roundElim", "knockout"].includes(br.type) ? [] : [br.type]),
            ]
              .filter(Boolean)
              .map((t) => [t, BRACKET_TYPE[t]?.label || t])}
          />
          <div className="gd-fields">
            <TextField
              type="number"
              fullWidth
              label="Diễn ra thứ mấy"
              value={stage}
              onChange={(e) => setStage(Number(e.target.value))}
              helperText="Giai đoạn trước có số nhỏ hơn"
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
          <div>
            <SwitchRow
              label="Không tính điểm trình"
              hint="Kết quả ở giai đoạn này không cộng, trừ điểm trình của vận động viên."
              checked={noRank}
              onChange={setNoRank}
            />
            {type === "knockout" ? (
              <SwitchRow
                label="Tự chọn quy mô nhánh"
                hint="Bật để đổi số đội, số vòng hoặc dựng lại nhánh."
                checked={own}
                onChange={setOwn}
              />
            ) : null}
          </div>
          {type === "knockout" && own ? (
            <>
              <Choice
                label="Quy mô"
                value={size}
                onChange={(v) => setSize(Number(v))}
                options={pow2OptionsUpTo(Math.max(128, size || paidCount || regsCount || 16)).map(
                  (n) => [n, sizeLabel(n)]
                )}
                hint="Lưu thay đổi chỉ đổi quy mô ghi nhận, không động tới các trận đang có."
              />
              <div className="gd-danger">
                <div>
                  <strong>Dựng lại nhánh</strong>
                  <small>
                    {`Xoá ${list.length} trận của giai đoạn này rồi tạo lại theo quy mô ${size} đội.`}
                    {played ? " Chỉ làm được khi chưa có trận nào đấu." : ""}
                  </small>
                </div>
                <Button variant="outlined" color="error" onClick={doRebuild} disabled={rebuilding}>
                  {rebuilding ? "Đang dựng lại…" : "Dựng lại nhánh"}
                </Button>
              </div>
            </>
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
