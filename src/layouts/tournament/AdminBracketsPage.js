// src/layouts/tournament/AdminBracketsPage.js
// Trang vận hành của một giải: mỗi giai đoạn là một thẻ, bên trong là các trận.
// Thẻ, hộp thoại và phần ghép dữ liệu nằm trong thư mục ./brackets.
import { useMemo, useRef, useState } from "react";
import Icon from "@mui/material/Icon";
import { useNavigate, useParams } from "react-router-dom";
import { useSelector } from "react-redux";
import { toast } from "react-toastify";

import { Alert, Button, Skeleton } from "dreamspos/ui";
import {
  Empty,
  FilterBar,
  MoreMenu,
  PageTop,
  Pick,
  SearchBox,
  Section,
  Stats,
  SwitchRow,
  confirmDialog,
  fmtBytes,
  fmtDateRange,
} from "dreamspos/kit";
import DashboardLayout from "examples/LayoutContainers/DashboardLayout";
import DashboardNavbar from "examples/Navbars/DashboardNavbar";
import Footer from "examples/Footer";
import {
  useBatchDeleteMatchesMutation,
  useBuildRoundElimSkeletonMutation,
  useClearBracketMatchesMutation,
  useDeleteBracketMutation,
  useDeleteMatchMutation,
  useGetRegistrationsQuery,
  useGetTournamentQuery,
  useListAllMatchesQuery,
  useListBracketsQuery,
  useUpdateBracketMutation,
  useUpdateTournamentMutation,
} from "slices/tournamentsApiSlice";
import { useGetUsersQuery } from "slices/adminApiSlice";
import { useLazyMigratePlanQuery, useStartMigrateMutation } from "slices/clipSplitApiSlice";

import TournamentTabs from "./TournamentTabs";
import StageCard from "./brackets/StageCard";
import CreateStageDialog from "./brackets/CreateStageDialog";
import EditStageDialog from "./brackets/EditStageDialog";
import GroupStructureDialog from "./brackets/GroupStructureDialog";
import { BulkRefereeDialog, CreateMatchDialog, EditMatchDialog } from "./brackets/MatchDialogs";
import { AdvanceDialog, FeedDialog, NextRoundDialog } from "./brackets/FlowDialogs";
import { ClipDialog, useClipSplit } from "./brackets/ClipSplit";
import useStageModel from "./brackets/useStageModel";
import {
  ceilPow2,
  courtOf,
  errorText,
  fold,
  idOf,
  isSuperAdminUser,
  refereeIds,
  roundElimSize,
  toRounds,
} from "./brackets/util";
import "./brackets/brackets.css";

const NONE = "__none__";
const NO_ROWS = [];
const NO_PICK = new Set();
const say = (type, text) => toast[type](text);

// Nhóm trạng thái dùng cho hàng số liệu kiêm bộ lọc
const inStatus = {
  "": () => true,
  waiting: (m) => m.status === "scheduled",
  ready: (m) => m.status === "queued" || m.status === "assigned",
  live: (m) => m.status === "live",
  finished: (m) => m.status === "finished",
};

export default function AdminBracketsPage() {
  const { id: tournamentId } = useParams();
  const navigate = useNavigate();
  const currentUser = useSelector((s) => s.auth?.userInfo || null);

  const tour = useGetTournamentQuery(tournamentId);
  const regs = useGetRegistrationsQuery(tournamentId);
  const stagesQ = useListBracketsQuery(tournamentId);
  const matchesQ = useListAllMatchesQuery({ tournament: tournamentId });
  const refsQ = useGetUsersQuery({ page: 1, keyword: "", role: "referee", pageSize: 100 });

  const tournament = tour.data;
  const brackets = stagesQ.data || NO_ROWS;
  const matches = matchesQ.data || NO_ROWS;
  const referees = refsQ.data?.users || NO_ROWS;
  const model = useStageModel({
    tournament,
    registrations: regs.data || NO_ROWS,
    brackets,
    matches,
    referees,
  });

  const [updateTournament, { isLoading: savingRank }] = useUpdateTournamentMutation();
  const [updateBracket] = useUpdateBracketMutation();
  const [deleteBracket] = useDeleteBracketMutation();
  const [deleteMatch] = useDeleteMatchMutation();
  const [batchDelete, { isLoading: deleting }] = useBatchDeleteMatchesMutation();
  const [clearMatches, { isLoading: clearing }] = useClearBracketMatchesMutation();
  const [buildSkeleton, { isLoading: building }] = useBuildRoundElimSkeletonMutation();
  const [fetchMigratePlan] = useLazyMigratePlanQuery();
  const [startMigrate, { isLoading: migrating }] = useStartMigrateMutation();
  const clip = useClipSplit(tournamentId, say);

  const [dialog, setDialog] = useState(null); // { kind, stage, match, ids }
  const [selection, setSelection] = useState({}); // { [mã giai đoạn]: Set(mã trận) }
  const [openMap, setOpenMap] = useState({});
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [court, setCourt] = useState("");
  const [referee, setReferee] = useState("");

  const reload = () => {
    stagesQ.refetch();
    matchesQ.refetch();
  };

  /* ── Lọc trận ── */
  const known = useMemo(
    () => matches.filter((m) => model.stageById.has(idOf(m.bracket))),
    [matches, model]
  );
  const courts = useMemo(
    () =>
      [...new Set(known.map(courtOf).filter(Boolean))].sort((a, b) =>
        a.localeCompare(b, "vi", { numeric: true })
      ),
    [known]
  );
  const refOptions = useMemo(() => {
    const map = new Map();
    known.forEach((m) =>
      (Array.isArray(m.referee) ? m.referee : [m.referee])
        .filter(Boolean)
        .forEach((r) => map.set(idOf(r), model.refereeNames(r)))
    );
    return [...map].map(([value, label]) => ({ value, label }));
  }, [known, model]);
  const texts = useMemo(
    () =>
      new Map(
        known.map((m) => [
          idOf(m),
          fold(`${model.codeOf(m)} ${model.sideOf(m, "A").name} ${model.sideOf(m, "B").name}`),
        ])
      ),
    [known, model]
  );

  const needle = fold(q.trim());
  const filtering = Boolean(needle || status || court || referee);
  const filter = (m) => {
    if (!inStatus[status](m)) return false;
    if (needle && !texts.get(idOf(m))?.includes(needle)) return false;
    if (court && (court === NONE ? courtOf(m) : courtOf(m) !== court)) return false;
    if (referee) {
      const ids = refereeIds(m.referee);
      if (referee === NONE ? ids.length : !ids.includes(referee)) return false;
    }
    return true;
  };
  const clearFilter = () => {
    setQ("");
    setStatus("");
    setCourt("");
    setReferee("");
  };

  /* ── Mở, thu thẻ: giải ít trận thì mở hết, giải lớn chỉ mở giai đoạn đang đấu ── */
  const current =
    brackets.find((b) => model.matchesOf(b._id).some((m) => m.status !== "finished")) ||
    brackets[0];
  const openKey = (b) => `${filtering ? "loc" : "thuong"}:${idOf(b)}`;
  const isOpen = (b) =>
    openMap[openKey(b)] ??
    (filtering
      ? model.matchesOf(b._id).some(filter)
      : known.length <= 30 || idOf(b) === idOf(current));
  const setOpen = (list, value) =>
    setOpenMap((prev) => ({
      ...prev,
      ...Object.fromEntries(list.map((b) => [openKey(b), value])),
    }));
  const allOpen = brackets.length > 0 && brackets.every(isOpen);

  /* ── Chọn trận ── */
  const setPicked = (stage, change) =>
    setSelection((prev) => {
      const next = new Set(prev[idOf(stage)] || []);
      change(next);
      return { ...prev, [idOf(stage)]: next };
    });
  const clearSelection = (stage) => setSelection((prev) => ({ ...prev, [idOf(stage)]: new Set() }));

  /* ── Thao tác ── */
  const playedNote = (list) => {
    const n = list.filter((m) => m.status === "finished" || m.status === "live").length;
    return n ? `${n} trận đang đấu hoặc đã xong, mất cả tỉ số` : "";
  };

  const actions = {
    open: (kind, stage, more) => setDialog({ kind, stage, ...more }),
    editMatch: (stage, match) => setDialog({ kind: "editMatch", stage, match }),
    toggle: (stage, match) =>
      setPicked(stage, (set) => {
        const id = idOf(match);
        if (set.has(id)) set.delete(id);
        else set.add(id);
      }),
    selectMany: (stage, list, on) =>
      setPicked(stage, (set) => list.forEach((m) => (on ? set.add(idOf(m)) : set.delete(idOf(m))))),
    clearSelection,

    copyVideo: async (match) => {
      try {
        await navigator.clipboard.writeText(match.video);
        say("success", "Đã chép đường dẫn video");
      } catch {
        say("error", "Trình duyệt không cho chép. Mở video rồi chép từ thanh địa chỉ.");
      }
    },
    cutVideo: (match) => clip.cutOne(idOf(match)),

    refresh: async (stage) => {
      const res = await matchesQ.refetch();
      if (res?.error) say("error", errorText(res.error, "Chưa tải lại được danh sách trận"));
      else say("success", `Đã tải lại trận của "${stage.name}"`);
    },

    deleteMatch: async (stage, match) => {
      const code = model.codeOf(match);
      const ok = await confirmDialog({
        title: `Xoá trận ${code}?`,
        text: `${model.sideOf(match, "A").name} gặp ${
          model.sideOf(match, "B").name
        }. Trận bị xoá hẳn, không lấy lại được.`,
        items: [playedNote([match]) && "Trận đang đấu hoặc đã xong, mất cả tỉ số"].filter(Boolean),
        confirm: "Xoá trận",
        danger: true,
      });
      if (!ok) return;
      try {
        await deleteMatch(match._id).unwrap();
        say("success", `Đã xoá trận ${code}`);
        matchesQ.refetch();
      } catch (e) {
        say("error", errorText(e, "Chưa xoá được trận"));
      }
    },

    deleteMany: async (stage, list, hidden) => {
      const ids = list.map(idOf);
      if (!ids.length) return;
      const ok = await confirmDialog({
        title: `Xoá ${ids.length} trận đã chọn?`,
        text: `Các trận này trong "${stage.name}" bị xoá hẳn, không lấy lại được.`,
        items: [hidden ? `${hidden} trận đang bị bộ lọc ẩn đi` : "", playedNote(list)].filter(Boolean),
        confirm: `Xoá ${ids.length} trận`,
        danger: true,
      });
      if (!ok) return;
      try {
        await batchDelete({ bracketId: idOf(stage), ids }).unwrap();
        say("success", `Đã xoá ${ids.length} trận`);
        clearSelection(stage);
      } catch {
        // Máy chủ không xoá được cả loạt thì xoá từng trận
        let done = 0;
        try {
          for (const id of ids) {
            // eslint-disable-next-line no-await-in-loop
            await deleteMatch(id).unwrap();
            done += 1;
          }
          say("success", `Đã xoá ${done} trận`);
          clearSelection(stage);
        } catch (e) {
          const why = errorText(e, "Máy chủ không trả lời");
          say("error", `Đã xoá ${done}/${ids.length} trận rồi dừng. ${why}`);
        }
      }
      matchesQ.refetch();
    },

    clearMatches: async (stage) => {
      const list = model.matchesOf(stage._id);
      const ok = await confirmDialog({
        title: `Xoá mọi trận của "${stage.name}"?`,
        text: "Các trận bị xoá hẳn, không lấy lại được. Giai đoạn vẫn còn để tạo trận mới.",
        items: [`${list.length} trận bị xoá`, playedNote(list)].filter(Boolean),
        confirm: `Xoá ${list.length} trận`,
        danger: true,
      });
      if (!ok) return;
      try {
        const res = await clearMatches({ bracketId: idOf(stage), body: {} }).unwrap();
        say("success", `Đã xoá ${res?.deleted ?? 0} trận`);
        clearSelection(stage);
        matchesQ.refetch();
      } catch (e) {
        say("error", errorText(e, "Chưa xoá được các trận"));
      }
    },

    deleteStage: async (stage) => {
      const list = model.matchesOf(stage._id);
      const ok = await confirmDialog({
        title: `Xoá giai đoạn "${stage.name}"?`,
        text: "Giai đoạn và mọi trận bên trong bị xoá hẳn, không lấy lại được.",
        items: [list.length ? `${list.length} trận bị xoá theo` : "", playedNote(list)].filter(
          Boolean
        ),
        confirm: "Xoá giai đoạn",
        danger: true,
      });
      if (!ok) return;
      try {
        await deleteBracket({ tournamentId, bracketId: stage._id }).unwrap();
        say("success", "Đã xoá giai đoạn");
        reload();
      } catch (e) {
        say("error", errorText(e, "Chưa xoá được giai đoạn"));
      }
    },

    setNoRank: async (stage, value) => {
      try {
        await updateBracket({
          tournamentId,
          bracketId: stage._id,
          body: { noRankDelta: value },
        }).unwrap();
        if (value) say("success", `"${stage.name}" không tính điểm trình nữa`);
        // Cả giải đang tắt thì máy chủ giữ giai đoạn ở trạng thái tắt
        else if (tournament?.noRankDelta) {
          say("warning", `Cả giải đang tắt tính điểm trình nên "${stage.name}" vẫn không tính. Bật lại ở cuối trang trước.`);
        } else say("success", `Đã bật tính điểm trình cho "${stage.name}"`);
        stagesQ.refetch();
      } catch (e) {
        say("error", errorText(e, "Chưa đổi được cách tính điểm"));
      }
    },

    // Playoff chưa có trận: dựng vòng đầu theo quy mô đã lưu
    buildElim: async (stage) => {
      const drawSize = roundElimSize(stage);
      if (!drawSize) {
        say("warning", "Giai đoạn chưa có quy mô nên chưa dựng được. Tạo lại giai đoạn kèm số đội.");
        return;
      }
      try {
        await buildSkeleton({
          bracketId: idOf(stage),
          body: { drawSize, cutRounds: 1, overwrite: false },
        }).unwrap();
        say("success", `Đã dựng vòng 1 của "${stage.name}"`);
        matchesQ.refetch();
      } catch (e) {
        say("error", errorText(e, "Chưa dựng được trận"));
      }
    },

    appendElim: async (stage) => {
      const drawSize =
        roundElimSize(stage) || ceilPow2(Math.max(2, model.paidCount || model.regsCount || 2));
      const maxCut = Math.max(1, toRounds(drawSize) - 1);
      const last = Math.max(0, ...model.matchesOf(stage._id).map((m) => Number(m.round || 1)));
      if (last >= maxCut) {
        say("info", `Playoff ${drawSize} đội đã đủ ${maxCut} vòng, không thêm được nữa.`);
        return;
      }
      const cutRounds = Math.min(maxCut, last + 1);
      try {
        const res = await buildSkeleton({
          bracketId: idOf(stage),
          body: { drawSize, cutRounds, append: true },
        }).unwrap();
        say(
          "success",
          res?.created
            ? `Đã thêm ${res.created} trận, playoff có tới vòng ${cutRounds}`
            : "Không có trận playoff nào cần thêm"
        );
        reload();
      } catch (e) {
        say("error", errorText(e, "Chưa thêm được vòng playoff"));
      }
    },
  };
  // Giữ nguyên tham chiếu để hàng trận không phải vẽ lại mỗi khi trang vẽ lại
  const latest = useRef(actions);
  latest.current = actions;
  const act = useMemo(
    () =>
      Object.fromEntries(
        Object.keys(latest.current).map((k) => [k, (...args) => latest.current[k](...args)])
      ),
    []
  );

  const setTournamentNoRank = async (checked) => {
    try {
      await updateTournament({ id: tournamentId, body: { noRankDelta: checked } }).unwrap();
      let failed = 0;
      // Bật ở giải thì bật theo cho mọi giai đoạn
      if (checked) {
        await Promise.all(
          brackets.map((b) =>
            updateBracket({ tournamentId, bracketId: b._id, body: { noRankDelta: true } })
              .unwrap()
              .catch(() => {
                failed += 1;
              })
          )
        );
      }
      if (failed) say("warning", `Đã tắt điểm trình cho giải, còn ${failed} giai đoạn chưa đổi được`);
      else if (checked) say("success", "Cả giải và mọi giai đoạn không tính điểm trình");
      else say("success", "Đã bật lại điểm trình ở cấp giải. Bật tiếp ở từng giai đoạn cần tính.");
      stagesQ.refetch();
    } catch (e) {
      say("error", errorText(e, "Chưa đổi được cài đặt của giải"));
    }
  };

  const migrate = async () => {
    try {
      const plan = await fetchMigratePlan({ tournamentId }).unwrap();
      if (!plan?.total) {
        say("info", "Giải này không có bản ghi hình nào trên Google Drive cần chuyển.");
        return;
      }
      const ok = await confirmDialog({
        title: `Chuyển ${plan.total} bản ghi hình sang Telegram?`,
        text: `Tổng dung lượng ${fmtBytes(
          Number(plan.bytes || 0)
        )}. Bản trên Google Drive vẫn giữ lại để dự phòng.`,
        confirm: "Bắt đầu chuyển",
      });
      if (!ok) return;
      const res = await startMigrate({ tournamentId }).unwrap();
      say(res?.ok ? "success" : "info", res?.message || "Đã bắt đầu chuyển bản ghi hình");
    } catch (e) {
      say("error", errorText(e, "Chưa chuyển được bản ghi hình"));
    }
  };

  /* ── Vẽ trang ── */
  const loading = tour.isLoading || regs.isLoading || stagesQ.isLoading || matchesQ.isLoading;
  const loadError = tour.error || regs.error || stagesQ.error || matchesQ.error;
  const count = (key) => known.filter(inStatus[key]).length;
  const close = () => setDialog(null);
  const noRankOf = (stage) => Boolean(stage?.noRankDelta || tournament?.noRankDelta);
  const busy = { building, clearing, deleting, refreshing: matchesQ.isFetching };

  let body;
  if (loading) {
    body = [1, 2, 3].map((n) => (
      <Section key={n}>
        <div aria-busy="true">
          <Skeleton width="35%" height={24} />
          <Skeleton width="55%" height={18} />
        </div>
      </Section>
    ));
  } else if (loadError) {
    body = (
      <Alert
        severity="error"
        action={
          <Button
            size="small"
            onClick={() => [tour, regs, stagesQ, matchesQ].forEach((x) => x.error && x.refetch())}
          >
            Tải lại
          </Button>
        }
      >
        Chưa tải được các giai đoạn của giải. {errorText(loadError, "")}
      </Alert>
    );
  } else {
    body = (
      <>
        {known.length ? (
          <>
            <Stats
              items={[
                ["", "Tất cả trận"],
                ["waiting", "Chưa đấu"],
                ["ready", "Chờ vào sân"],
                ["live", "Đang đấu", "bad"],
                ["finished", "Đã kết thúc"],
              ].map(([key, label, tone]) => {
                const value = count(key);
                return {
                  label,
                  value,
                  tone: value ? tone : undefined,
                  active: status === key,
                  onClick: () => setStatus(key),
                };
              })}
            />
            <FilterBar
              onClear={filtering ? clearFilter : undefined}
              end={
                brackets.length > 1 ? (
                  <button
                    type="button"
                    className="kit-link"
                    onClick={() => setOpen(brackets, !allOpen)}
                  >
                    {allOpen ? "Thu gọn hết" : "Mở hết"}
                  </button>
                ) : null
              }
            >
              <SearchBox value={q} onChange={setQ} placeholder="Tìm tên đội hoặc mã trận" />
              <Pick
                label="Sân"
                value={court}
                onChange={setCourt}
                options={[
                  { value: "", label: "Tất cả" },
                  { value: NONE, label: "Chưa có sân" },
                  ...courts.map((c) => ({ value: c, label: c })),
                ]}
              />
              <Pick
                label="Trọng tài"
                value={referee}
                onChange={setReferee}
                options={[
                  { value: "", label: "Tất cả" },
                  { value: NONE, label: "Chưa có trọng tài" },
                  ...refOptions,
                ]}
              />
            </FilterBar>
          </>
        ) : null}
        {filtering && known.length && !known.some(filter) ? (
          <Section>
            <Empty
              icon="search_off"
              title="Không có trận nào khớp"
              text="Đổi từ khoá hoặc điều kiện lọc ở trên."
              action={
                <Button variant="outlined" color="inherit" onClick={clearFilter}>
                  Xoá lọc
                </Button>
              }
            />
          </Section>
        ) : null}
        {brackets.map((stage) => (
          <StageCard
            key={stage._id}
            stage={stage}
            model={model}
            filter={filter}
            filtering={filtering}
            open={isOpen(stage)}
            onToggle={() => setOpen([stage], !isOpen(stage))}
            selected={selection[idOf(stage)] || NO_PICK}
            noRank={noRankOf(stage)}
            canPreassign={isSuperAdminUser(currentUser)}
            busy={busy}
            act={act}
          />
        ))}
        {brackets.length ? null : (
          <Section>
            <Empty
              icon="layers"
              title="Giải chưa có giai đoạn nào"
              text="Cách nhanh nhất là dựng sơ đồ: chọn thể thức, hệ thống tạo sẵn các giai đoạn và trận. Cũng có thể thêm từng giai đoạn bằng tay."
              action={
                <Button
                  variant="outlined"
                  color="inherit"
                  onClick={() => navigate(`/admin/tournaments/${tournamentId}/blueprint`)}
                >
                  Dựng sơ đồ
                </Button>
              }
            />
          </Section>
        )}
        <Section title="Điểm trình của giải">
          <SwitchRow
            label="Không tính điểm trình cho cả giải"
            hint="Bật thì mọi giai đoạn cũng tắt tính điểm. Tắt lại thì các giai đoạn vẫn giữ nguyên, cần bật từng giai đoạn trong menu ba chấm."
            checked={tournament?.noRankDelta}
            disabled={savingRank}
            onChange={setTournamentNoRank}
          />
        </Section>
      </>
    );
  }

  const common = { model, say, onClose: close, onDone: reload };
  const matchCommon = {
    ...common,
    referees,
    refsLoading: refsQ.isLoading,
    onDone: () => matchesQ.refetch(),
  };
  const kind = dialog?.kind;

  return (
    <DashboardLayout>
      <DashboardNavbar />
      <PageTop
        title={tournament?.name}
        desc={
          tournament
            ? `${fmtDateRange(tournament.startDate, tournament.endDate)} · ${
                model.isSingles ? "Giải đơn" : "Giải đôi"
              }. Quản lý từng giai đoạn và các trận bên trong.`
            : undefined
        }
        actions={
          <>
            <Button
              variant="contained"
              startIcon={<Icon>add</Icon>}
              disabled={loading || Boolean(loadError)}
              onClick={() => setDialog({ kind: "createStage" })}
            >
              Thêm giai đoạn
            </Button>
            <MoreMenu
              label="Video và bản ghi hình"
              items={[
                {
                  label: "Cắt video theo từng trận",
                  hint: "Từ video YouTube dài lên Google Drive",
                  icon: "content_cut",
                  onClick: clip.openAll,
                },
                {
                  label: "Chuyển bản ghi hình sang Telegram",
                  hint: "Vẫn giữ bản trên Google Drive",
                  icon: "cloud_upload",
                  disabled: migrating,
                  onClick: migrate,
                },
              ]}
            />
          </>
        }
      />
      <TournamentTabs id={tournamentId} active="brackets" />
      <div className="kit-stack">{body}</div>

      {kind === "createStage" ? (
        <CreateStageDialog tournament={tournament} tournamentId={tournamentId} {...common} />
      ) : null}
      {kind === "editStage" ? (
        <EditStageDialog stage={dialog.stage} tournamentId={tournamentId} {...common} />
      ) : null}
      {kind === "groupStructure" ? (
        <GroupStructureDialog stage={dialog.stage} {...common} />
      ) : null}
      {kind === "createMatch" ? (
        <CreateMatchDialog stage={dialog.stage} noRank={noRankOf(dialog.stage)} {...matchCommon} />
      ) : null}
      {kind === "editMatch" ? (
        <EditMatchDialog match={dialog.match} noRank={noRankOf(dialog.stage)} {...matchCommon} />
      ) : null}
      {kind === "bulkReferee" ? <BulkRefereeDialog ids={dialog.ids} {...matchCommon} /> : null}
      {kind === "nextRound" ? <NextRoundDialog stage={dialog.stage} {...matchCommon} /> : null}
      {kind === "advance" ? <AdvanceDialog stage={dialog.stage} {...common} /> : null}
      {kind === "feed" ? (
        <FeedDialog stage={dialog.stage} tournamentId={tournamentId} {...common} />
      ) : null}
      <ClipDialog clip={clip} />
      <Footer />
    </DashboardLayout>
  );
}
