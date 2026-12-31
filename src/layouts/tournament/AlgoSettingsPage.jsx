/* eslint-disable react/prop-types */
// Tham số bốc thăm: mức chung cho mọi giải, riêng cho một giải, hoặc riêng cho một giai đoạn.
import { useEffect, useMemo, useState } from "react";
import { toast } from "react-toastify";

import { Alert, Autocomplete, Button, Skeleton, TextField } from "dreamspos/ui";
import {
  BRACKET_TYPE,
  Empty,
  Facts,
  Fold,
  PageTop,
  Section,
  Segments,
  SwitchRow,
  confirmDialog,
  fmtNumber,
  statusOf,
} from "dreamspos/kit";
import DashboardLayout from "examples/LayoutContainers/DashboardLayout";
import DashboardNavbar from "examples/Navbars/DashboardNavbar";
import Footer from "examples/Footer";
import {
  useGetDrawSettingsSchemaQuery,
  useGetGlobalDrawSettingsQuery,
  useUpdateGlobalDrawSettingsMutation,
  useGetTournamentDrawSettingsQuery,
  useUpdateTournamentDrawSettingsMutation,
  useGetBracketDrawSettingsQuery,
  useUpdateBracketDrawSettingsMutation,
  useGetEffectiveDrawSettingsQuery,
  usePreviewDrawPlanMutation,
} from "slices/drawSettingsApiSlice";
import { useGetTournamentsQuery, useListTournamentBracketsQuery } from "slices/tournamentsApiSlice";
import { GROUPS } from "./algoFields";
import { Choice } from "./liveParts";

const SCOPES = [
  { value: 0, label: "Mọi giải" },
  { value: 1, label: "Một giải" },
  { value: 2, label: "Một giai đoạn" },
];
const SCOPE_HINT = [
  "Mức chung, dùng cho mọi giải chưa có tham số riêng.",
  "Chỉ áp dụng cho giải được chọn, thay cho mức chung.",
  "Chỉ áp dụng cho giai đoạn được chọn, thay cho mức của giải.",
];
const EMPTY = {};

const getAt = (obj, path) =>
  String(path)
    .split(".")
    .reduce((acc, k) => acc?.[k], obj);
function setAt(obj, path, value) {
  const parts = String(path).split(".");
  const draft = structuredClone(obj || {});
  let cur = draft;
  for (let i = 0; i < parts.length - 1; i++) {
    const k = parts[i];
    if (typeof cur[k] !== "object" || cur[k] === null) cur[k] = {};
    cur = cur[k];
  }
  cur[parts[parts.length - 1]] = value;
  return draft;
}
const errorText = (e, fallback) => e?.data?.message || e?.error || e?.message || fallback;

// Ghép khai báo của máy chủ với tên tiếng Việt, trường chưa có tên dồn vào nhóm "Khác"
function buildGroups(schema) {
  const all = new Map(
    (schema?.sections || []).flatMap((s) => s.fields || []).map((f) => [f.path, f])
  );
  const out = GROUPS.map((g) => ({
    ...g,
    fields: Object.entries(g.fields)
      .filter(([path]) => all.has(path))
      .map(([path, [label, help, names]]) => {
        const f = { ...all.get(path), label, help, names };
        all.delete(path);
        return f;
      }),
  }));
  if (all.size) out.push({ key: "other", title: "Khác", fields: [...all.values()] });
  return out.filter((g) => g.fields.length);
}

function Field({ field, own, inherited, onChange }) {
  const { type, label, help, names, options, min, max, step } = field;
  const unset = own === undefined || own === null;
  const value = unset ? inherited : own;
  const unsetNote = inherited === undefined ? "Chưa đặt." : "Đang theo mức mặc định.";
  const hint = [help, unset ? unsetNote : ""].filter(Boolean).join(" ");
  if (type === "boolean") {
    return (
      <SwitchRow label={label} hint={hint} checked={Boolean(value)} onChange={(v) => onChange(v)} />
    );
  }
  if (type === "select" || names) {
    const values = type === "select" ? options || [] : Object.keys(names).map(Number);
    return (
      <Choice
        label={label}
        value={value ?? ""}
        onChange={onChange}
        hint={hint}
        options={values.map((v) => ({ value: v, label: names?.[v] || String(v) }))}
      />
    );
  }
  const isNumber = type === "number";
  const wrong =
    isNumber &&
    value !== "" &&
    value !== undefined &&
    ((min !== undefined && value < min) || (max !== undefined && value > max));
  return (
    <TextField
      size="small"
      fullWidth
      type={isNumber ? "number" : "text"}
      label={label}
      value={value ?? ""}
      error={wrong}
      onChange={(e) => {
        const v = e.target.value;
        onChange(isNumber && v !== "" ? Number(v) : v);
      }}
      inputProps={isNumber ? { min, max, step } : undefined}
      helperText={wrong ? `Chỉ nhận từ ${fmtNumber(min)} đến ${fmtNumber(max)}.` : hint}
    />
  );
}

function FieldGroup({ group, form, inherited, onChange }) {
  const row = (f) => (
    <Field
      key={f.path}
      field={f}
      own={getAt(form, f.path)}
      inherited={getAt(inherited, f.path)}
      onChange={(v) => onChange(f.path, v)}
    />
  );
  const switches = group.fields.filter((f) => f.type === "boolean");
  const inputs = group.fields.filter((f) => f.type !== "boolean");
  return (
    <div className="al-form">
      {inputs.length ? <div className="al-two al-wide">{inputs.map(row)}</div> : null}
      {switches.length ? <div>{switches.map(row)}</div> : null}
    </div>
  );
}

function TournamentPicker({ list, value, onChange, loading, label = "Giải" }) {
  return (
    <Autocomplete
      value={list.find((t) => (t._id || t.id) === value) || null}
      onChange={(_e, t) => onChange(t ? t._id || t.id : "")}
      options={list}
      loading={loading}
      loadingText="Đang tải"
      noOptionsText="Không có giải phù hợp"
      getOptionLabel={(t) => t?.name || t?.title || ""}
      isOptionEqualToValue={(a, b) => (a._id || a.id) === (b._id || b.id)}
      renderOption={(props, t) => (
        <li {...props} key={t._id || t.id}>
          {t.name || t.title}
        </li>
      )}
      renderInput={(params) => (
        <TextField {...params} size="small" label={label} placeholder="Nhập tên giải" />
      )}
    />
  );
}

// [4,4,3] → "2 bảng 4 đội, 1 bảng 3 đội"
function describeSizes(sizes = []) {
  const count = new Map();
  sizes.forEach((n) => count.set(n, (count.get(n) || 0) + 1));
  return [...count]
    .sort((a, b) => b[0] - a[0])
    .map(([n, c]) => `${c} bảng ${n} đội`)
    .join(", ");
}

export default function AlgoSettingsPage() {
  const [scope, setScope] = useState(0); // 0 mọi giải, 1 một giải, 2 một giai đoạn
  const [tournamentId, setTournamentId] = useState("");
  const [bracketId, setBracketId] = useState("");

  const schemaQ = useGetDrawSettingsSchemaQuery();
  const globalQ = useGetGlobalDrawSettingsQuery(undefined, { skip: scope !== 0 });
  const tourQ = useGetTournamentDrawSettingsQuery(tournamentId, {
    skip: scope !== 1 || !tournamentId,
  });
  const brQ = useGetBracketDrawSettingsQuery(bracketId, { skip: scope !== 2 || !bracketId });
  const toursQ = useGetTournamentsQuery({ sportType: undefined, groupId: undefined });
  const bracketsQ = useListTournamentBracketsQuery(tournamentId, {
    skip: scope !== 2 || !tournamentId,
  });
  const [updateGlobal, { isLoading: savingG }] = useUpdateGlobalDrawSettingsMutation();
  const [updateTournament, { isLoading: savingT }] = useUpdateTournamentDrawSettingsMutation();
  const [updateBracket, { isLoading: savingB }] = useUpdateBracketDrawSettingsMutation();
  const saving = savingG || savingT || savingB;

  const chosen = scope === 0 || (scope === 1 && tournamentId) || (scope === 2 && bracketId);
  const settingsQ = [globalQ, tourQ, brQ][scope];

  // Tham số thực tế sau khi gộp mức chung, mức của giải và mức của giai đoạn
  const effArgs = useMemo(() => {
    if (scope === 1 && tournamentId) return { tournamentId };
    if (scope === 2 && tournamentId) return { tournamentId, bracketId };
    return {};
  }, [scope, tournamentId, bracketId]);
  const effQ = useGetEffectiveDrawSettingsQuery(effArgs);
  const effective = effQ.currentData?.effective;

  const saved = (chosen && settingsQ.currentData?.drawSettings) || EMPTY;
  const [form, setForm] = useState(saved);
  useEffect(() => {
    setForm(saved);
  }, [saved]);
  const dirty = JSON.stringify(form) !== JSON.stringify(saved);

  const [previewPlan, { data: plan, isLoading: planning, error: planError, reset: resetPlan }] =
    usePreviewDrawPlanMutation();
  const [size, setSize] = useState({ groupSize: "", groupCount: "" });

  const tournaments = toursQ.data?.tournaments || [];
  const brackets = Array.isArray(bracketsQ.currentData) ? bracketsQ.currentData : [];
  const groups = useMemo(() => buildGroups(schemaQ.data?.schema), [schemaQ.data]);

  // Đổi phạm vi hoặc đổi giải thì mất phần đang sửa, nên hỏi trước
  const switchTo = async (apply) => {
    if (dirty) {
      const ok = await confirmDialog({
        title: "Bỏ các thay đổi chưa lưu?",
        text: "Các tham số đang sửa dở sẽ trở về giá trị đã lưu.",
        confirm: "Bỏ thay đổi",
        danger: true,
      });
      if (!ok) return;
    }
    apply();
    resetPlan();
  };
  const pickTournament = (id) => {
    setTournamentId(id);
    setBracketId("");
  };

  const onSave = async () => {
    try {
      if (scope === 0) await updateGlobal({ drawSettings: form }).unwrap();
      else if (scope === 1) await updateTournament({ tournamentId, drawSettings: form }).unwrap();
      else await updateBracket({ bracketId, drawSettings: form }).unwrap();
      toast.success(
        ["Đã lưu tham số chung", "Đã lưu tham số cho giải", "Đã lưu tham số cho giai đoạn"][scope]
      );
      effQ.refetch();
    } catch (e) {
      toast.error(errorText(e, "Chưa lưu được tham số"));
    }
  };

  const runPreview = async () => {
    const base = {
      override: form,
      groupSize: size.groupSize === "" ? undefined : Number(size.groupSize),
      groupCount: size.groupCount === "" ? undefined : Number(size.groupCount),
    };
    try {
      if (scope === 2 && bracketId) await previewPlan({ bracketId, ...base }).unwrap();
      else await previewPlan({ tournamentId, ...base }).unwrap();
    } catch {
      // lỗi hiện ngay dưới nút Tính thử
    }
  };

  const loadError = schemaQ.error || (chosen && settingsQ.error);
  const loading = schemaQ.isLoading || (chosen && !settingsQ.currentData);
  let body;
  if (!chosen) {
    body = (
      <Section title="Tham số">
        <Empty
          icon="tune"
          title={scope === 1 || !tournamentId ? "Chưa chọn giải" : "Chưa chọn giai đoạn"}
          text="Chọn ở phần Phạm vi áp dụng để xem và sửa tham số."
        />
      </Section>
    );
  } else if (loadError) {
    body = (
      <Alert
        severity="error"
        action={
          <Button
            size="small"
            onClick={() => {
              schemaQ.refetch();
              settingsQ.refetch();
            }}
          >
            Tải lại
          </Button>
        }
      >
        Chưa tải được tham số. {errorText(loadError, "")}
      </Alert>
    );
  } else if (loading) {
    body = (
      <Section title="Tham số">
        <div aria-busy="true">
          <Skeleton height={48} />
          <Skeleton height={48} />
          <Skeleton height={48} />
        </div>
      </Section>
    );
  } else {
    body = groups.map((g) => {
      const fields = (
        <FieldGroup
          group={g}
          form={form}
          inherited={effective}
          onChange={(path, v) => setForm((old) => setAt(old, path, v))}
        />
      );
      return g.fold ? (
        <Section key={g.key} title={g.title} desc={g.desc}>
          <Fold title={`Mở ${g.fields.length} tham số`}>{fields}</Fold>
        </Section>
      ) : (
        <Section key={g.key} title={g.title} desc={g.desc}>
          {fields}
        </Section>
      );
    });
  }

  const planTarget = scope === 2 ? bracketId || tournamentId : tournamentId;
  return (
    <DashboardLayout>
      <DashboardNavbar />
      <PageTop desc="Cách hệ thống chia bảng và ghép cặp khi bốc thăm. Đặt chung cho mọi giải, hoặc riêng cho một giải, một giai đoạn." />
      <div className="kit-stack">
        <Section title="Phạm vi áp dụng" desc={SCOPE_HINT[scope]}>
          <div className="al-form">
            <div>
              <Segments
                label="Phạm vi áp dụng"
                value={scope}
                onChange={(v) => {
                  if (v !== scope) switchTo(() => setScope(v));
                }}
                options={SCOPES}
              />
            </div>
            {scope !== 0 ? (
              <div className="al-two al-wide">
                <TournamentPicker
                  list={tournaments}
                  loading={toursQ.isLoading}
                  value={tournamentId}
                  onChange={(id) => switchTo(() => pickTournament(id))}
                />
                {scope === 2 ? (
                  <Choice
                    label="Giai đoạn"
                    value={bracketId}
                    disabled={!tournamentId || bracketsQ.isFetching}
                    onChange={(id) => switchTo(() => setBracketId(id))}
                    hint={
                      tournamentId && bracketsQ.currentData && !brackets.length
                        ? "Giải này chưa có giai đoạn nào."
                        : undefined
                    }
                    options={brackets.map((b) => ({
                      value: b._id,
                      label: `${b.name} (${statusOf(BRACKET_TYPE, b.type).label})`,
                    }))}
                  />
                ) : null}
              </div>
            ) : null}
            {toursQ.error ? (
              <Alert
                severity="error"
                action={
                  <Button size="small" onClick={toursQ.refetch}>
                    Tải lại
                  </Button>
                }
              >
                Chưa tải được danh sách giải. {errorText(toursQ.error, "")}
              </Alert>
            ) : null}
            {scope === 2 && bracketsQ.error ? (
              <Alert
                severity="error"
                action={
                  <Button size="small" onClick={bracketsQ.refetch}>
                    Tải lại
                  </Button>
                }
              >
                Chưa tải được các giai đoạn. {errorText(bracketsQ.error, "")}
              </Alert>
            ) : null}
          </div>
        </Section>

        <div className="al-algo">
          <div className="kit-stack">{body}</div>
          <Section
            className="al-sticky"
            title="Tính thử chia bảng"
            desc="Dùng số đội đã đăng ký và tham số đang sửa. Không tạo buổi bốc thăm nào."
          >
            <div className="al-form">
              {scope === 0 ? (
                <TournamentPicker
                  label="Thử với giải"
                  list={tournaments}
                  loading={toursQ.isLoading}
                  value={tournamentId}
                  onChange={(id) => {
                    pickTournament(id);
                    resetPlan();
                  }}
                />
              ) : null}
              <div className="al-two">
                <TextField
                  size="small"
                  fullWidth
                  type="number"
                  label="Thử số đội mỗi bảng"
                  placeholder="Theo tham số"
                  value={size.groupSize}
                  onChange={(e) => setSize((s) => ({ ...s, groupSize: e.target.value }))}
                />
                <TextField
                  size="small"
                  fullWidth
                  type="number"
                  label="Thử số bảng"
                  placeholder="Theo tham số"
                  value={size.groupCount}
                  onChange={(e) => setSize((s) => ({ ...s, groupCount: e.target.value }))}
                />
              </div>
              <div>
                <Button variant="outlined" onClick={runPreview} disabled={planning || !planTarget}>
                  {planning ? "Đang tính" : "Tính thử"}
                </Button>
                {!planTarget ? (
                  <p className="kit-sub" style={{ margin: "8px 0 0" }}>
                    Chọn một giải để tính thử.
                  </p>
                ) : null}
              </div>
              {planError ? (
                <Alert severity="error">Chưa tính được. {errorText(planError, "")}</Alert>
              ) : null}
              {plan?.planned && !planError ? (
                <Facts
                  rows={[
                    ["Số đội đăng ký", fmtNumber(plan.regCount)],
                    ["Số bảng", fmtNumber(plan.planned.groupSizes?.length || 0)],
                    [
                      "Cách chia",
                      describeSizes(plan.planned.groupSizes) || "Chưa có đội nào để chia",
                    ],
                    ["Suất miễn đấu", fmtNumber(plan.planned.byes || 0)],
                  ]}
                />
              ) : null}
              <Fold title="Tham số thực tế (JSON)">
                {effQ.error ? (
                  <p className="al-err">
                    Chưa lấy được tham số thực tế. {errorText(effQ.error, "")}
                  </p>
                ) : (
                  <pre className="al-json">
                    {effQ.isFetching ? "Đang tải" : JSON.stringify(effective || {}, null, 2)}
                  </pre>
                )}
              </Fold>
            </div>
          </Section>
        </div>
        {dirty ? (
          <div className="al-bulk al-savebar" role="region" aria-label="Thay đổi chưa lưu">
            <span>Có thay đổi chưa lưu</span>
            <div className="kit-row">
              <Button
                variant="outlined"
                color="inherit"
                disabled={saving}
                onClick={() => setForm(saved)}
              >
                Bỏ thay đổi
              </Button>
              <Button variant="contained" disabled={saving} onClick={onSave}>
                {saving ? "Đang lưu" : "Lưu tham số"}
              </Button>
            </div>
          </div>
        ) : null}
      </div>
      <Footer />
    </DashboardLayout>
  );
}
