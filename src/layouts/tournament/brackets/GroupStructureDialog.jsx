// Điều chỉnh cơ cấu vòng bảng: số suất mỗi bảng, bỏ một đội khỏi bảng.
/* eslint-disable react/prop-types */
import { useState } from "react";
import { Button, Dialog, DialogActions, DialogContent, DialogTitle, TextField } from "dreamspos/ui";
import { Empty } from "dreamspos/kit";
import { useUpdateGroupStructureMutation } from "slices/tournamentsApiSlice";
import { Choice, Note } from "./fields";
import { errorText, groupTitle, idOf } from "./util";

const keyOf = (g) => (g?._id ? idOf(g._id) : String(g?.name || ""));
const inline = (g) => groupTitle(g.name).replace(/^Bảng/, "bảng");
const teamsOf = (stage, group) => {
  const keys = new Set([keyOf(group), String(group?.name || "")]);
  const planned = (stage?.slotPlan || [])
    .filter((x) => keys.has(String(x?.poolKey || "")))
    .map((x) => x?.registration || x?.regId);
  return [...new Set([...(group?.regIds || []), ...planned].filter(Boolean).map(idOf))];
};
const sizeOf = (group, teams) => Math.max(1, Number(group?.expectedSize) || teams.length || 1);

export default function GroupStructureDialog({ stage, model, say, onClose, onDone }) {
  const groups = stage.groups || [];
  const [drafts, setDrafts] = useState(() =>
    Object.fromEntries(
      groups.map((g) => [
        keyOf(g),
        { expectedSize: sizeOf(g, teamsOf(stage, g)), removeRegistrationId: "" },
      ])
    )
  );
  const [update, { isLoading }] = useUpdateGroupStructureMutation();
  const patch = (key, value) =>
    setDrafts((prev) => ({ ...prev, [key]: { ...prev[key], ...value } }));

  const save = async (group) => {
    const draft = drafts[keyOf(group)];
    try {
      await update({
        bracketId: stage._id,
        groupId: group._id || group.name,
        body: {
          expectedSize: Number(draft.expectedSize),
          ...(draft.removeRegistrationId
            ? { removeRegistrationId: draft.removeRegistrationId }
            : {}),
        },
      }).unwrap();
      say("success", `Đã lưu ${inline(group)}`);
      onClose();
      onDone();
    } catch (e) {
      say("error", errorText(e, "Chưa lưu được cơ cấu bảng"));
    }
  };

  return (
    <Dialog open onClose={() => !isLoading && onClose()} fullWidth maxWidth="md">
      <DialogTitle>Cơ cấu các bảng của {stage.name}</DialogTitle>
      <DialogContent>
        <div className="gd-form">
          <Note>
            Chỉ đổi được khi vòng bảng chưa bốc thăm và chưa có trận. Lưu từng bảng một, đội bỏ khỏi
            bảng quay về danh sách chưa phân bảng.
          </Note>
          {groups.length ? null : (
            <Empty title="Chưa có bảng nào" text="Dựng sơ đồ giải trước để có danh sách bảng." />
          )}
          {groups.map((group) => {
            const key = keyOf(group);
            const draft = drafts[key];
            const teams = teamsOf(stage, group);
            const left = teams.length - (draft.removeRegistrationId ? 1 : 0);
            const size = Number(draft.expectedSize);
            const bad = !Number.isInteger(size) || size < 1 || size < left;
            return (
              <fieldset className="gd-side" key={key}>
                <legend>{groupTitle(group.name)}</legend>
                <p className="gd-text">
                  {`${teams.length} đội đã xếp, đang để ${sizeOf(group, teams)} suất`}
                </p>
                <div className="gd-group">
                  <TextField
                    fullWidth
                    required
                    type="number"
                    label="Số suất"
                    value={draft.expectedSize}
                    inputProps={{ min: 1, step: 1 }}
                    error={bad}
                    helperText={bad ? `Tối thiểu ${Math.max(1, left)} suất` : ""}
                    onChange={(e) => patch(key, { expectedSize: e.target.value })}
                  />
                  <Choice
                    label="Bỏ đội khỏi bảng"
                    value={draft.removeRegistrationId}
                    disabled={!teams.length}
                    onChange={(removeRegistrationId) => patch(key, { removeRegistrationId })}
                    empty={teams.length ? "Không bỏ đội nào" : "Bảng chưa có đội"}
                    options={teams.map((id) => {
                      const reg = model.regIndex.get(id);
                      return [id, reg ? model.nameOf(reg) : "Đội không còn trong danh sách đăng ký"];
                    })}
                  />
                  <Button
                    variant="outlined"
                    color="inherit"
                    disabled={isLoading || bad}
                    onClick={() => save(group)}
                  >
                    {isLoading ? "Đang lưu…" : `Lưu ${inline(group)}`}
                  </Button>
                </div>
              </fieldset>
            );
          })}
        </div>
      </DialogContent>
      <DialogActions>
        <Button variant="outlined" color="inherit" onClick={onClose} disabled={isLoading}>
          Đóng
        </Button>
      </DialogActions>
    </Dialog>
  );
}
