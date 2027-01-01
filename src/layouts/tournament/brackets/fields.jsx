// Ô nhập dùng chung cho các hộp thoại của trang Giai đoạn.
/* eslint-disable react/prop-types, react/jsx-props-no-spreading */
import { useState } from "react";
import { Alert, Autocomplete, Checkbox, MenuItem, TextField } from "dreamspos/ui";
import { gamesLabel, idOf, refName } from "./util";

/* Ô chọn. options: [[giá trị, chữ hiện]] */
export function Choice({ label, value, onChange, options, hint, empty, ...rest }) {
  return (
    <TextField
      select
      fullWidth
      label={label}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      helperText={hint}
      {...rest}
    >
      {empty ? <MenuItem value="">{empty}</MenuItem> : null}
      {options.map(([v, text]) => (
        <MenuItem key={String(v)} value={v}>
          {text}
        </MenuItem>
      ))}
    </TextField>
  );
}

/* Ô số. min: số nhỏ nhất được nhận. Đang gõ thì giữ nguyên chữ người dùng gõ, rời ô mới chỉnh lại */
export function NumberField({ label, value, onChange, min = 0, hint, ...rest }) {
  const [typing, setTyping] = useState(null);
  return (
    <TextField
      type="number"
      fullWidth
      label={label}
      value={typing ?? value}
      onChange={(e) => {
        setTyping(e.target.value);
        onChange(Math.max(min, Number(e.target.value) || min));
      }}
      onBlur={() => setTyping(null)}
      inputProps={{ min, step: 1 }}
      helperText={hint}
      {...rest}
    />
  );
}

export function RefereePicker({ referees, loading, value, onChange, hint }) {
  return (
    <Autocomplete
      multiple
      disableCloseOnSelect
      options={referees}
      loading={loading}
      loadingText="Đang tải danh sách trọng tài"
      noOptionsText="Không có trọng tài nào khớp"
      value={referees.filter((u) => value.includes(idOf(u)))}
      onChange={(_, list) => onChange(list.map(idOf))}
      getOptionLabel={refName}
      isOptionEqualToValue={(a, b) => idOf(a) === idOf(b)}
      renderOption={(props, option, { selected }) => (
        <li {...props} key={idOf(option)}>
          <Checkbox style={{ marginRight: 8 }} checked={selected} />
          {refName(option)}
        </li>
      )}
      renderInput={(params) => (
        <TextField
          {...params}
          label="Trọng tài"
          placeholder="Tìm tên trọng tài"
          helperText={hint || "Có thể chọn nhiều người. Để trống nếu chưa phân công."}
        />
      )}
    />
  );
}

/* Luật đấu của một trận: số ván, điểm, cách 2, điểm chạm */
export function RulesFields({ rules, onChange }) {
  const set = (patch) => onChange({ ...rules, ...patch });
  const cap = rules.cap || { mode: "none", points: null };
  const mode = cap.mode ?? "none";
  return (
    <div className="gd-fields">
      <Choice
        label="Số ván"
        value={rules.bestOf}
        onChange={(v) => set({ bestOf: Number(v) })}
        options={[1, 3, 5].map((n) => [n, gamesLabel(n)])}
      />
      <Choice
        label="Điểm để thắng một ván"
        value={rules.pointsToWin}
        onChange={(v) => set({ pointsToWin: Number(v) })}
        options={[11, 15, 18, 21].map((n) => [n, `${n} điểm`])}
      />
      <Choice
        label="Phải hơn 2 điểm"
        value={rules.winByTwo ? "yes" : "no"}
        onChange={(v) => set({ winByTwo: v === "yes" })}
        options={[
          ["yes", "Có"],
          ["no", "Không"],
        ]}
      />
      <Choice
        label="Điểm chạm"
        value={mode}
        onChange={(v) => set({ cap: { ...cap, mode: v, points: cap.points ?? null } })}
        options={[
          ["none", "Không dùng"],
          ["hard", "Ai chạm trước là thắng"],
          ["soft", "Từ điểm chạm chỉ cần hơn 1"],
        ]}
        hint="Để ván đấu không kéo quá dài"
      />
      {mode !== "none" ? (
        <TextField
          type="number"
          fullWidth
          label="Chạm ở điểm thứ"
          value={cap.points ?? ""}
          onChange={(e) =>
            set({
              cap: {
                ...cap,
                points: e.target.value === "" ? "" : Math.max(1, Number(e.target.value) || 1),
              },
            })
          }
          inputProps={{ min: 1, step: 1 }}
          helperText="Ví dụ 15 hoặc 17"
        />
      ) : null}
    </div>
  );
}

/* Một bên của trận lấy đội từ đâu. value: { type, registration, matchId } */
export function SideSource({ title, model, value, onChange, stageId, round, currentId }) {
  const who = model.isSingles ? "vận động viên" : "đội";
  const fromMatch = value.type === "stageMatchWinner" || value.type === "stageMatchLoser";
  const sources = fromMatch ? model.seedSources(stageId, round, currentId) : [];
  return (
    <fieldset className="gd-side">
      <legend>{title}</legend>
      <div className="gd-fields">
        <Choice
          label={`Lấy ${who} từ đâu`}
          value={value.type}
          onChange={(type) => {
            const stillMatch = type === "stageMatchWinner" || type === "stageMatchLoser";
            onChange({
              type,
              registration: type === "registration" ? value.registration : "",
              matchId: stillMatch ? value.matchId : "",
            });
          }}
          options={[
            ["registration", `Chọn thẳng một ${who}`],
            ["stageMatchWinner", "Bên thắng của một trận"],
            ["stageMatchLoser", "Bên thua của một trận"],
            ["bye", "Miễn đấu, đối thủ đi tiếp luôn"],
            ["empty", "Để trống, điền sau"],
          ]}
        />
        {value.type === "registration" ? (
          <Choice
            label={model.isSingles ? "Vận động viên" : "Đội"}
            value={value.registration}
            onChange={(registration) => onChange({ ...value, registration })}
            empty="Chưa chọn"
            options={model.registrations.map((r) => [r._id, model.nameOf(r)])}
          />
        ) : null}
        {fromMatch ? (
          <Choice
            label="Trận nguồn"
            value={value.matchId}
            onChange={(matchId) => onChange({ ...value, matchId })}
            empty="Chưa chọn"
            options={sources.map((m) => [m._id, model.sourceLabel(m)])}
            hint={sources.length ? "" : "Chưa có trận nào đấu trước trận này"}
          />
        ) : null}
      </div>
    </fieldset>
  );
}

export const Note = ({ children, tone = "info" }) => <Alert severity={tone}>{children}</Alert>;
