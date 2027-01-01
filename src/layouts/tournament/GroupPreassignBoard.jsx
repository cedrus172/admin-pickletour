// src/layouts/tournament/GroupPreassignBoard.jsx
// Xếp sẵn đội trước khi bốc thăm: vòng bảng xếp vào từng vị trí, loại trực tiếp xếp vào từng cặp.
import { useEffect, useMemo, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import Icon from "@mui/material/Icon";
import PropTypes from "prop-types";
import { toast } from "react-toastify";

import {
  Alert,
  Autocomplete,
  Avatar,
  Button,
  Checkbox,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  Skeleton,
  TextField,
  Tooltip,
} from "dreamspos/ui";
import { Empty, PageTop, Section, SwitchRow, Tag, confirmDialog, fmtRating } from "dreamspos/kit";
import DashboardLayout from "examples/LayoutContainers/DashboardLayout";
import DashboardNavbar from "examples/Navbars/DashboardNavbar";
import Footer from "examples/Footer";
import {
  useBulkAssignPoPlanMutation,
  useBulkAssignSlotPlanMutation,
  useGetDrawStatusQuery,
  useGetOnlyBracketQuery,
  useStartGroupDrawMutation,
} from "slices/bracketsApiSlice";
import { useGetRegistrationsQuery, useGetTournamentQuery } from "slices/tournamentsApiSlice";
import { idOf, teamName } from "../match/matchText";
import TournamentTabs from "./TournamentTabs";
import "../match/match.css";

const errText = (e) => e?.data?.message || "";
const slotKey = (poolKey, slotIndex) => `${poolKey}:${slotIndex}`;

function toTeam(reg, tour) {
  const players = [reg?.player1, reg?.player2].filter(Boolean);
  const scores = players.map((p) => p.score).filter((n) => typeof n === "number");
  return {
    id: idOf(reg),
    label: teamName({ pairA: reg }, "A", tour) || "Đội chưa có tên",
    full: players.map((p) => p.fullName).filter(Boolean).join(" & "),
    rating: scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : null,
    avatars: players.map((p) => p.avatar || ""),
  };
}

const kindOf = (br = {}) => {
  const t = String(br.type || "").toLowerCase();
  if (["group", "round_robin", "gsl", "swiss"].includes(t)) return "group";
  if (["knockout", "roundelim", "double_elim"].includes(t)) return "po";
  if (br.groups?.length || br.slotPlan?.length) return "group";
  if (br.prefill?.seeds?.length || br.config?.roundElim) return "po";
  return Number(br.meta?.expectedFirstRoundMatches) > 0 ? "po" : "group";
};

const planFrom = (bracket) =>
  new Map(
    (bracket?.slotPlan || []).map((a) => [
      slotKey(a.poolKey, a.slotIndex),
      {
        poolKey: a.poolKey,
        slotIndex: a.slotIndex,
        regId: idOf(a.registration),
        locked: a.locked !== false,
      },
    ])
  );
const planText = (plan) =>
  JSON.stringify(
    [...plan.entries()].map(([k, v]) => [k, v.regId, v.locked]).sort((a, b) => (a[0] < b[0] ? -1 : 1))
  );

// Số cặp lấy từ sơ đồ đã lưu, rồi mới tới số trận dự kiến. Kết quả bốc thăm chỉ thêm tên, không thêm cặp.
function pairsFrom(bracket, drawStatus) {
  const fixed = bracket?.poPreplan?.fixed || [];
  const pools = bracket?.poPreplan?.pools || [];
  const at = (x) => {
    const n = Number(x.pairIndex);
    return Number.isFinite(n) && n >= 1 ? n : Number(x.pair) || 0;
  };
  const count =
    Math.max(0, ...[...fixed, ...pools].map(at), bracket?.prefill?.seeds?.length || 0) ||
    Number(bracket?.meta?.expectedFirstRoundMatches) ||
    8;
  const drawn = [
    drawStatus?.mode === "po" ? drawStatus.reveals : null,
    (drawStatus?.session || drawStatus?.draw)?.board?.pairs,
  ].filter(Array.isArray);

  return Array.from({ length: count }, (_, i) => {
    const pairIndex = i + 1;
    const side = (s) => {
      const here = (x) => x.side === s && (x.pairIndex === pairIndex || x.pair === pairIndex);
      const one = fixed.find(here);
      const many = pools.find(here);
      let ids = one?.reg ? [idOf(one.reg)] : [];
      if (Array.isArray(many?.candidates)) ids = many.candidates.map(idOf);
      const revealed = drawn.map((list) => list[i]?.[`${s}Name`]).find(Boolean);
      return { ids, name: one?.label || revealed || "" };
    };
    return { pairIndex, A: side("A"), B: side("B") };
  });
}
const pairsText = (pairs) => JSON.stringify(pairs.map((p) => [p.A.ids, p.B.ids]));

function Faces({ team }) {
  return (
    <span className="md-faces" aria-hidden="true">
      {team.avatars.map((src, i) => (
        <Avatar key={i} src={src || undefined} sx={{ width: 26, height: 26 }} />
      ))}
    </span>
  );
}
Faces.propTypes = { team: PropTypes.object.isRequired };

const matchTeam = (list, s) => {
  const q = String(s?.inputValue || "").trim().toLowerCase();
  return q ? list.filter((t) => `${t.label} ${t.full}`.toLowerCase().includes(q)) : list;
};
const teamNote = (t, where) =>
  [
    t.full !== t.label && t.full,
    t.rating !== null && `trình ${fmtRating(t.rating)}`,
    where,
  ]
    .filter(Boolean)
    .join(", ");

export default function GroupPreassignBoard({ bid: bidProp }) {
  const { bracketId } = useParams();
  const [search] = useSearchParams();
  const bid = bidProp ?? bracketId;

  const {
    data: bracket,
    error: bracketError,
    refetch: refetchBracket,
  } = useGetOnlyBracketQuery(bid, { skip: !bid });
  // Giải lấy từ chính giai đoạn, đường dẫn cũ có ?t= vẫn dùng được
  const tid = idOf(bracket?.tournament) || search.get("t") || "";
  const {
    data: drawStatus,
    isLoading: loadingDraw,
    refetch: refetchDraw,
  } = useGetDrawStatusQuery(bid, { skip: !bid });
  const {
    data: regs,
    error: regsError,
    refetch: refetchRegs,
  } = useGetRegistrationsQuery(tid, { skip: !tid });
  const { data: tour } = useGetTournamentQuery(tid, { skip: !tid });

  const [saveGroup, { isLoading: savingGroup }] = useBulkAssignSlotPlanMutation();
  const [savePairs, { isLoading: savingPairs }] = useBulkAssignPoPlanMutation();
  const [startDraw, { isLoading: starting }] = useStartGroupDrawMutation();

  const teams = useMemo(
    () => (Array.isArray(regs) ? regs : []).map((r) => toTeam(r, tour)),
    [regs, tour]
  );
  const teamById = useMemo(() => new Map(teams.map((t) => [t.id, t])), [teams]);
  const nameOf = (id) => teamById.get(id)?.label || "Đội không còn đăng ký";

  const isGroup = kindOf(bracket) === "group";
  const savedPlan = useMemo(() => planFrom(bracket), [bracket]);
  const savedPairs = useMemo(() => pairsFrom(bracket, drawStatus), [bracket, drawStatus]);
  const [plan, setPlan] = useState(savedPlan);
  const [pairs, setPairs] = useState(savedPairs);
  useEffect(() => setPlan(savedPlan), [savedPlan]);
  useEffect(() => setPairs(savedPairs), [savedPairs]);

  const [lockNew, setLockNew] = useState(true);
  const [dlg, setDlg] = useState(null); // { poolKey, slotIndex }
  const [picked, setPicked] = useState(null);

  const dirty = isGroup
    ? planText(plan) !== planText(savedPlan)
    : pairsText(pairs) !== pairsText(savedPairs);
  // Máy chủ chỉ ghi đè vị trí được gửi lên, vị trí bỏ trống không được xoá
  const stuck = [...savedPlan.entries()].filter(([k]) => !plan.has(k)).map(([, v]) => v);
  const drawn = ["drawn", "in_progress", "done"].includes(bracket?.drawStatus);

  const slotOf = (regId) => [...plan.values()].find((v) => v.regId === regId) || null;
  const putSlot = (next, poolKey, slotIndex, regId, locked) =>
    next.set(slotKey(poolKey, slotIndex), { poolKey, slotIndex, regId, locked });

  const openSlot = (poolKey, slotIndex) => {
    setPicked(teamById.get(plan.get(slotKey(poolKey, slotIndex))?.regId) || null);
    setDlg({ poolKey, slotIndex });
  };
  const applySlot = () => {
    const { poolKey, slotIndex } = dlg;
    const here = plan.get(slotKey(poolKey, slotIndex));
    const from = slotOf(picked.id);
    const next = new Map(plan);
    if (from && (from.poolKey !== poolKey || from.slotIndex !== slotIndex)) {
      if (here) putSlot(next, from.poolKey, from.slotIndex, here.regId, from.locked);
      else next.delete(slotKey(from.poolKey, from.slotIndex));
    }
    putSlot(next, poolKey, slotIndex, picked.id, here?.locked ?? lockNew);
    setPlan(next);
    setDlg(null);
  };
  const changeSlot = (key, patch) => {
    const next = new Map(plan);
    if (patch) next.set(key, { ...next.get(key), ...patch });
    else next.delete(key);
    setPlan(next);
  };
  const setSide = (pairIndex, side, ids) =>
    setPairs((list) =>
      list.map((p) => (p.pairIndex === pairIndex ? { ...p, [side]: { ...p[side], ids } } : p))
    );

  const handleSaveGroup = async () => {
    const assignments = [...plan.values()].map((v) => ({
      poolKey: v.poolKey,
      slotIndex: v.slotIndex,
      regId: v.regId,
      locked: !!v.locked,
    }));
    if (new Set(assignments.map((a) => a.regId)).size !== assignments.length) {
      toast.error("Có đội đang nằm ở nhiều vị trí. Bỏ bớt rồi lưu lại.");
      return;
    }
    try {
      await saveGroup({ bid, body: { assignments, conflictPolicy: "replace", full: true } }).unwrap();
      toast.success("Đã lưu cách xếp đội vào bảng");
      refetchBracket();
      refetchRegs();
    } catch (e) {
      toast.error(`Chưa lưu được. ${errText(e)}`);
    }
  };

  const handleSavePairs = async () => {
    const fixed = [];
    const pools = [];
    pairs.forEach((p) =>
      ["A", "B"].forEach((side) => {
        const { ids } = p[side];
        if (ids.length === 1) fixed.push({ pairIndex: p.pairIndex, side, reg: ids[0] });
        else if (ids.length > 1) pools.push({ pairIndex: p.pairIndex, side, candidates: ids });
      })
    );
    try {
      await savePairs({ bid, body: { fixed, pools, avoidPairs: [], mustPairs: [] } }).unwrap();
      toast.success("Đã lưu cách xếp đội vào cặp");
      refetchBracket();
      refetchDraw();
    } catch (e) {
      toast.error(`Chưa lưu được. ${errText(e)}`);
    }
  };

  const handleStart = async () => {
    const yes = await confirmDialog({
      title: "Bắt đầu bốc thăm vòng bảng?",
      text: "Đội đã khoá vào đúng vị trí của mình, các đội còn lại được bốc ngẫu nhiên.",
      items: [
        `${[...savedPlan.values()].filter((v) => v.locked).length} vị trí đã lưu và khoá`,
        dirty && "Thay đổi chưa lưu sẽ không được dùng",
      ].filter(Boolean),
      confirm: "Bắt đầu bốc thăm",
    });
    if (!yes) return;
    try {
      await startDraw({ bid, body: {} }).unwrap();
      toast.success("Đã bắt đầu bốc thăm vòng bảng");
      refetchDraw();
    } catch (e) {
      toast.error(`Chưa bắt đầu được. ${errText(e)}`);
    }
  };

  const reload = () => {
    refetchBracket();
    refetchDraw();
    if (tid) refetchRegs();
  };

  const toStages = tid ? `/admin/tournaments/${tid}/brackets` : "/admin/tournaments";
  const ready = bracket && regs && !loadingDraw;
  const groups = bracket?.groups || [];

  let body;
  if (bracketError || regsError) {
    body = (
      <Alert
        severity="error"
        action={
          <Button size="small" onClick={reload}>
            Tải lại
          </Button>
        }
      >
        {bracketError?.status === 404
          ? "Không tìm thấy giai đoạn này, có thể đã bị xoá."
          : `Chưa tải được ${bracketError ? "giai đoạn" : "danh sách đội"}. ${errText(bracketError || regsError)}`}
      </Alert>
    );
  } else if (bracket && !tid) {
    body = (
      <Section>
        <Empty
          icon="emoji_events"
          title="Giai đoạn này chưa gắn với giải nào"
          text="Mở lại trang từ danh sách giai đoạn của giải."
          action={
            <Button variant="outlined" color="inherit" component={Link} to="/admin/tournaments">
              Về danh sách giải
            </Button>
          }
        />
      </Section>
    );
  } else if (!ready) {
    body = (
      <Section>
        <div aria-busy="true">
          <Skeleton height={44} />
          <Skeleton height={44} />
          <Skeleton height={44} />
        </div>
      </Section>
    );
  } else if (isGroup && !groups.length) {
    body = (
      <Section>
        <Empty
          icon="groups"
          title="Giai đoạn chưa chia bảng"
          text="Dựng bảng cho giai đoạn trước, rồi quay lại xếp đội."
          action={
            <Button variant="outlined" color="inherit" component={Link} to={toStages}>
              Xem các giai đoạn
            </Button>
          }
        />
      </Section>
    );
  } else if (isGroup) {
    body = (
      <>
        {drawn ? (
          <Alert severity="info">Giai đoạn đã bốc thăm nên không lưu thêm cách xếp được nữa.</Alert>
        ) : null}
        {stuck.length ? (
          <Alert
            severity="warning"
            action={
              <Button size="small" onClick={() => setPlan(savedPlan)}>
                Hoàn lại
              </Button>
            }
          >
            Hệ thống chưa hỗ trợ bỏ trống vị trí đã lưu:{" "}
            {stuck.map((v) => `bảng ${v.poolKey} vị trí ${v.slotIndex}`).join(", ")}. Hãy xếp đội
            khác vào hoặc bấm Hoàn lại.
          </Alert>
        ) : null}
        <Section>
          <SwitchRow
            label="Khoá đội mới xếp"
            hint="Đội đã khoá chắc chắn vào đúng vị trí khi bốc thăm. Đội không khoá vẫn được bốc ngẫu nhiên."
            checked={lockNew}
            onChange={setLockNew}
          />
        </Section>
        <div className="md-pools">
          {groups.map((g, gi) => {
            const poolKey = g.key || g.name || String.fromCharCode(65 + gi);
            const size = Number(g.size ?? g.expectedSize ?? g.regIds?.length) || 0;
            const slots = Array.from({ length: size }, (_, i) => i + 1);
            const used = slots.filter((i) => plan.has(slotKey(poolKey, i))).length;
            return (
              <Section
                key={poolKey}
                title={`Bảng ${poolKey}`}
                desc={size ? `Đã xếp ${used} trên ${size} vị trí` : "Bảng chưa có vị trí nào"}
                flush
              >
                <ul className="kit-list">
                  {slots.map((i) => {
                    const key = slotKey(poolKey, i);
                    const cur = plan.get(key);
                    const team = teamById.get(cur?.regId);
                    const place = `vị trí ${i} bảng ${poolKey}`;
                    return (
                      <li className="kit-item md-slot" key={key}>
                        <span className="kit-sub">{i}</span>
                        <button
                          type="button"
                          className="md-put"
                          onClick={() => openSlot(poolKey, i)}
                          aria-label={cur ? `Đổi đội ở ${place}` : `Xếp đội vào ${place}`}
                        >
                          {team ? <Faces team={team} /> : null}
                          <span className={cur ? "md-name" : "kit-sub"}>
                            {cur ? nameOf(cur.regId) : "Chọn đội"}
                          </span>
                        </button>
                        {cur ? (
                          <span className="md-slotDo">
                            <Tooltip title={cur.locked ? "Đang khoá, bấm để mở" : "Đang mở, bấm để khoá"}>
                              <IconButton
                                size="small"
                                aria-label={`${cur.locked ? "Mở khoá" : "Khoá"} ${place}`}
                                onClick={() => changeSlot(key, { locked: !cur.locked })}
                              >
                                <Icon>{cur.locked ? "lock" : "lock_open"}</Icon>
                              </IconButton>
                            </Tooltip>
                            <Tooltip title="Bỏ đội khỏi vị trí">
                              <IconButton
                                size="small"
                                aria-label={`Bỏ đội khỏi ${place}`}
                                onClick={() => changeSlot(key, null)}
                              >
                                <Icon>close</Icon>
                              </IconButton>
                            </Tooltip>
                          </span>
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
              </Section>
            );
          })}
        </div>
      </>
    );
  } else {
    body = (
      <>
        <p className="kit-sub" style={{ margin: 0 }}>
          Chọn một đội để xếp cố định. Chọn nhiều đội thì khi bốc thăm, hệ thống lấy ngẫu nhiên một
          đội trong số đó.
        </p>
        <div className="md-pools">
          {pairs.map((p) => (
            <Section key={p.pairIndex} title={`Cặp ${p.pairIndex}`}>
              <div className="kit-stack">
                {["A", "B"].map((side) => {
                  const { ids, name } = p[side];
                  return (
                    <div key={side}>
                      <Autocomplete
                        multiple
                        disableCloseOnSelect
                        options={teams}
                        value={ids.map((id) => teamById.get(id)).filter(Boolean)}
                        onChange={(_, list) => setSide(p.pairIndex, side, list.map((t) => t.id))}
                        filterOptions={matchTeam}
                        noOptionsText="Không có đội nào khớp"
                        getOptionLabel={(t) => t.label}
                        isOptionEqualToValue={(a, b) => a.id === b.id}
                        renderOption={(props, t, { selected }) => (
                          <li {...props} key={t.id}>
                            <Checkbox checked={selected} tabIndex={-1} />
                            <span>
                              {t.label}
                              <span className="md-under">{teamNote(t)}</span>
                            </span>
                          </li>
                        )}
                        renderInput={(props) => (
                          <TextField
                            {...props}
                            label={side === "A" ? "Đội thứ nhất" : "Đội thứ hai"}
                            placeholder={ids.length ? "" : "Để trống thì bốc ngẫu nhiên"}
                          />
                        )}
                      />
                      <div className="md-sideNote">
                        {ids.length > 1 ? <Tag tone="info">Bốc trong {ids.length} đội</Tag> : null}
                        {ids.length === 1 ? <Tag tone="good">Xếp cố định</Tag> : null}
                        {name ? <span className="kit-sub">Đã ghi nhận: {name}</span> : null}
                      </div>
                    </div>
                  );
                })}
              </div>
            </Section>
          ))}
        </div>
      </>
    );
  }

  const usedIds = new Set([...plan.values()].map((v) => v.regId));
  const current = dlg ? plan.get(slotKey(dlg.poolKey, dlg.slotIndex)) : null;
  const elsewhere = dlg && picked ? slotOf(picked.id) : null;
  const moving =
    elsewhere && (elsewhere.poolKey !== dlg.poolKey || elsewhere.slotIndex !== dlg.slotIndex);
  const canSave =
    ready && tid && dirty && (!isGroup || ((plan.size > 0 || bracket?.slotPlan?.length > 0) && !stuck.length && !drawn && groups.length));

  return (
    <DashboardLayout>
      <DashboardNavbar />
      <PageTop
        title={bracket && !isGroup ? "Xếp đội vào cặp" : undefined}
        desc={
          ready
            ? [
                `Giai đoạn ${bracket.name || "chưa có tên"}`,
                isGroup
                  ? `đã xếp ${usedIds.size} trên ${teams.length} đội`
                  : `${pairs.length} cặp, ${teams.length} đội`,
                dirty && "có thay đổi chưa lưu",
              ]
                .filter(Boolean)
                .join(", ")
            : undefined
        }
        back={{ to: toStages, label: tid ? "Các giai đoạn" : "Danh sách giải" }}
        actions={
          <>
            {isGroup ? (
              <Button
                variant="outlined"
                color="inherit"
                onClick={handleStart}
                disabled={!ready || !groups.length || starting}
              >
                Bắt đầu bốc thăm
              </Button>
            ) : null}
            <Button
              variant="contained"
              onClick={isGroup ? handleSaveGroup : handleSavePairs}
              disabled={!canSave || savingGroup || savingPairs}
            >
              {savingGroup || savingPairs ? "Đang lưu" : "Lưu cách xếp"}
            </Button>
          </>
        }
      />
      {tid ? <TournamentTabs id={tid} active="brackets" /> : null}
      <div className="kit-stack">{body}</div>

      <Dialog open={!!dlg} onClose={() => setDlg(null)} fullWidth maxWidth="sm">
        <DialogTitle>{dlg ? `Bảng ${dlg.poolKey}, vị trí ${dlg.slotIndex}` : ""}</DialogTitle>
        <DialogContent dividers>
          <div className="kit-stack">
            <Autocomplete
              options={teams}
              value={picked}
              onChange={(_, t) => setPicked(t)}
              filterOptions={(list, s) =>
                picked && s?.inputValue === picked.label ? list : matchTeam(list, s)
              }
              noOptionsText="Không có đội nào khớp"
              getOptionLabel={(t) => t.label}
              isOptionEqualToValue={(a, b) => a.id === b.id}
              renderOption={(props, t) => {
                const at = slotOf(t.id);
                return (
                  <li {...props} key={t.id}>
                    <span>
                      {t.label}
                      <span className="md-under">
                        {teamNote(t, at && `đang ở bảng ${at.poolKey} vị trí ${at.slotIndex}`)}
                      </span>
                    </span>
                  </li>
                );
              }}
              renderInput={(props) => (
                <TextField
                  {...props}
                  label="Đội"
                  placeholder="Tìm theo tên hoặc biệt danh"
                  helperText={current ? `Đang xếp: ${nameOf(current.regId)}` : "Vị trí đang trống"}
                  autoFocus
                />
              )}
            />
            {moving ? (
              <Alert severity="warning">
                {current
                  ? `Hai đội đổi chỗ: ${nameOf(current.regId)} sang bảng ${elsewhere.poolKey} vị trí ${elsewhere.slotIndex}.`
                  : `Đội này rời bảng ${elsewhere.poolKey} vị trí ${elsewhere.slotIndex}, vị trí đó thành trống.`}
              </Alert>
            ) : null}
          </div>
        </DialogContent>
        <DialogActions>
          <Button variant="outlined" color="inherit" onClick={() => setDlg(null)}>
            Huỷ
          </Button>
          <Button variant="outlined" onClick={applySlot} disabled={!picked}>
            {moving && current ? "Đổi chỗ" : "Xếp vào đây"}
          </Button>
        </DialogActions>
      </Dialog>
      <Footer />
    </DashboardLayout>
  );
}

GroupPreassignBoard.propTypes = { bid: PropTypes.string };
