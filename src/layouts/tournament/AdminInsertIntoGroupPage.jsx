// src/layouts/tournament/AdminInsertIntoGroupPage.jsx
// Thêm một đội vào bảng đã chia sẵn rồi tạo các trận còn thiếu của đội đó.
// Đường dẫn nhận sẵn ?groupId=<bảng> để mở đúng bảng.
import { useEffect, useMemo, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import Icon from "@mui/material/Icon";
import { toast } from "react-toastify";

import { Alert, Autocomplete, Button, Skeleton, TextField } from "dreamspos/ui";
import { Empty, PageTop, Section, Segments, SwitchRow } from "dreamspos/kit";
import DashboardLayout from "examples/LayoutContainers/DashboardLayout";
import DashboardNavbar from "examples/Navbars/DashboardNavbar";
import Footer from "examples/Footer";
import {
  useGenerateGroupMatchesForTeamMutation,
  useGetBracketQuery,
  useGetRegistrationsQuery,
  useGetTournamentQuery,
  useInsertRegIntoGroupSlotMutation,
} from "slices/tournamentsApiSlice";
import { idOf, teamName } from "../match/matchText";
import TournamentTabs from "./TournamentTabs";
import "../match/match.css";

const errText = (e) => e?.data?.message || "";
const listOf = (raw) => {
  if (Array.isArray(raw)) return raw;
  if (Array.isArray(raw?.docs)) return raw.docs;
  return Array.isArray(raw?.items) ? raw.items : [];
};

export default function AdminInsertIntoGroupPage() {
  const { bracketId } = useParams();
  const [params, setParams] = useSearchParams();

  const {
    data: bracket,
    error: bracketError,
    isFetching: loadingBracket,
    refetch: refetchBracket,
  } = useGetBracketQuery(bracketId, { skip: !bracketId });
  const tournamentId = idOf(bracket?.tournament);
  const {
    data: regsRaw,
    error: regsError,
    isFetching: loadingRegs,
    refetch: refetchRegs,
  } = useGetRegistrationsQuery(tournamentId, { skip: !tournamentId });
  const { data: tour } = useGetTournamentQuery(tournamentId, { skip: !tournamentId });

  const [insertSlot, { isLoading: inserting }] = useInsertRegIntoGroupSlotMutation();
  const [createMatches, { isLoading: creating }] = useGenerateGroupMatchesForTeamMutation();

  const groups = useMemo(() => bracket?.groups || [], [bracket]);
  const asked = params.get("groupId") || "";
  const group = groups.find((g) => idOf(g) === asked) || groups[0] || null;
  const groupId = idOf(group);
  const pickGroup = (id) => {
    const next = new URLSearchParams(params);
    next.set("groupId", id);
    setParams(next, { replace: true });
  };
  // Đường dẫn luôn chỉ đúng bảng đang xem để chép gửi người khác
  useEffect(() => {
    if (groupId && groupId !== asked) pickGroup(groupId);
  });

  const teams = useMemo(
    () =>
      listOf(regsRaw).map((r) => ({
        id: idOf(r),
        name: teamName({ pairA: r }, "A", tour) || "Đội chưa có tên",
        phones: [r.player1?.phone, r.player2?.phone].filter(Boolean).join(", "),
        full: [r.player1?.fullName, r.player2?.fullName].filter(Boolean).join(" & "),
      })),
    [regsRaw, tour]
  );
  const teamById = useMemo(() => new Map(teams.map((t) => [t.id, t])), [teams]);
  const placed = new Set(groups.flatMap((g) => (g.regIds || []).map(idOf)));
  const free = teams.filter((t) => !placed.has(t.id));

  const [teamId, setTeamId] = useState("");
  const [slot, setSlot] = useState(""); // trống: xếp cuối bảng
  const [autoGrow, setAutoGrow] = useState(true);
  const [autoCreate, setAutoCreate] = useState(true);
  const [failed, setFailed] = useState("");

  const members = (group?.regIds || []).map(idOf);
  const maxSlot = members.length + 1;
  const size = Number(group?.expectedSize) || 0;
  const full = size > 0 && members.length >= size;
  const slotNumber = Math.max(1, Math.min(Number(slot) || maxSlot, maxSlot));
  useEffect(() => setSlot(""), [groupId]);

  const makeMatches = async (id) => {
    const name = teamById.get(id)?.name || "đội này";
    try {
      const res = await createMatches({
        bracketId,
        groupId,
        body: { registrationId: id },
      }).unwrap();
      if (res?.created) toast.success(`Đã tạo ${res.created} trận cho ${name}`);
      else toast.info(`${name} không thiếu trận nào trong bảng`);
      refetchBracket();
      return true;
    } catch (e) {
      const text = `Chưa tạo được trận cho ${name}. ${errText(e)}`;
      setFailed(text);
      toast.error(text);
      return false;
    }
  };

  const handleInsert = async (e) => {
    e.preventDefault();
    if (!teamId || !group) return;
    setFailed("");
    try {
      await insertSlot({
        bracketId,
        groupId,
        body: {
          registrationId: teamId,
          slotIndex: slotNumber,
          autoGrowExpectedSize: autoGrow,
        },
      }).unwrap();
      toast.success(`Đã thêm ${teamById.get(teamId)?.name || "đội"} vào bảng ${group.name}`);
      if (autoCreate) await makeMatches(teamId);
      setTeamId("");
      setSlot("");
    } catch (err) {
      setFailed(`Chưa thêm được đội vào bảng. ${errText(err)}`);
    }
    refetchBracket();
    refetchRegs();
  };

  const reload = () => {
    refetchBracket();
    if (tournamentId) refetchRegs();
  };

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
  } else if (!bracket || !regsRaw) {
    body = (
      <Section>
        <div aria-busy="true">
          <Skeleton height={44} />
          <Skeleton height={44} />
          <Skeleton height={44} />
        </div>
      </Section>
    );
  } else if (!groups.length) {
    body = (
      <Section>
        <Empty
          icon="groups"
          title="Giai đoạn này không có bảng"
          text="Chỉ thêm đội được vào giai đoạn vòng bảng đã chia bảng."
          action={
            <Button
              variant="outlined"
              color="inherit"
              component={Link}
              to={`/admin/tournaments/${tournamentId}/brackets`}
            >
              Xem các giai đoạn
            </Button>
          }
        />
      </Section>
    );
  } else {
    body = (
      <>
        <div>
          <Segments
            label="Bảng"
            value={groupId}
            onChange={pickGroup}
            options={groups.map((g) => ({
              value: idOf(g),
              label: `Bảng ${g.name}`,
              count: g.regIds?.length || 0,
            }))}
          />
        </div>
        <div className="kit-cols">
          <Section
            title={`Đội trong bảng ${group.name}`}
            desc={size ? `${members.length} trên ${size} đội` : `${members.length} đội`}
            flush
          >
            {members.length ? (
              <ul className="kit-list">
                {members.map((id, i) => (
                  <li className="kit-item md-line" key={id}>
                    <span className="kit-sub">{i + 1}</span>
                    <span className="md-name">{teamById.get(id)?.name || "Đội không còn đăng ký"}</span>
                    <Button
                      size="small"
                      variant="outlined"
                      color="inherit"
                      disabled={creating}
                      onClick={() => makeMatches(id)}
                      title="Tạo các trận còn thiếu giữa đội này và các đội khác trong bảng"
                    >
                      Tạo trận còn thiếu
                    </Button>
                  </li>
                ))}
              </ul>
            ) : (
              <Empty
                icon="groups"
                title="Bảng chưa có đội"
                text="Chọn đội ở khung bên cạnh để thêm vào."
              />
            )}
          </Section>

          <Section title="Thêm đội vào bảng">
            <form className="kit-stack" onSubmit={handleInsert}>
              {failed ? <Alert severity="error">{failed}</Alert> : null}
              <Autocomplete
                options={free}
                value={free.find((t) => t.id === teamId) || null}
                onChange={(_, t) => setTeamId(t?.id || "")}
                loading={loadingRegs}
                loadingText="Đang tải đội"
                noOptionsText={free.length ? "Không có đội nào khớp" : "Mọi đội đã có bảng"}
                filterOptions={(list, s) => {
                  const q = String(s?.inputValue || "").trim().toLowerCase();
                  if (!q || q === teamById.get(teamId)?.name.toLowerCase()) return list;
                  return list.filter((t) =>
                    `${t.name} ${t.full} ${t.phones}`.toLowerCase().includes(q)
                  );
                }}
                getOptionLabel={(t) => t.name}
                isOptionEqualToValue={(a, b) => a.id === b.id}
                renderOption={(props, t) => (
                  <li {...props} key={t.id}>
                    <span>
                      {t.name}
                      <span className="kit-sub" style={{ display: "block" }}>
                        {[t.full !== t.name && t.full, t.phones].filter(Boolean).join(", ")}
                      </span>
                    </span>
                  </li>
                )}
                renderInput={(p) => (
                  <TextField
                    {...p}
                    label="Đội"
                    placeholder="Tên, biệt danh hoặc số điện thoại"
                    helperText={`${free.length} đội chưa vào bảng nào`}
                  />
                )}
              />
              <TextField
                label="Vị trí trong bảng"
                type="number"
                value={slot}
                onChange={(e) => setSlot(e.target.value)}
                placeholder={`${maxSlot} (cuối bảng)`}
                inputProps={{ min: 1, max: maxSlot }}
                helperText={
                  slotNumber < maxSlot
                    ? `Các đội từ vị trí ${slotNumber} trở đi lùi xuống một bậc`
                    : "Để trống thì đội xếp cuối bảng"
                }
                fullWidth
              />
              <SwitchRow
                label="Cho phép vượt số đội dự kiến"
                hint={
                  full
                    ? `Bảng đã đủ ${size} đội. Tắt thì không thêm được đội vào bảng này.`
                    : "Khi bảng đủ đội, thêm nữa thì số đội dự kiến tự tăng theo."
                }
                checked={autoGrow}
                onChange={setAutoGrow}
              />
              <SwitchRow
                label="Tạo trận ngay sau khi thêm"
                hint="Tạo trận giữa đội mới và các đội đang có trong bảng."
                checked={autoCreate}
                onChange={setAutoCreate}
              />
              <div>
                <Button
                  type="submit"
                  variant="contained"
                  disabled={!teamId || inserting || creating || (full && !autoGrow)}
                >
                  {inserting || creating ? "Đang thêm" : `Thêm vào bảng ${group.name}`}
                </Button>
              </div>
            </form>
          </Section>
        </div>
      </>
    );
  }

  return (
    <DashboardLayout>
      <DashboardNavbar />
      <PageTop
        desc={
          bracket
            ? [`Giai đoạn ${bracket.name}`, bracket.tournament?.name].filter(Boolean).join(", ")
            : undefined
        }
        back={
          tournamentId
            ? { to: `/admin/tournaments/${tournamentId}/brackets`, label: "Các giai đoạn" }
            : "/admin/tournaments"
        }
        actions={
          <Button
            variant="outlined"
            color="inherit"
            startIcon={<Icon>refresh</Icon>}
            onClick={reload}
            disabled={loadingBracket || loadingRegs}
          >
            Tải lại
          </Button>
        }
      />
      {tournamentId ? <TournamentTabs id={tournamentId} active="brackets" /> : null}
      <div className="kit-stack">{body}</div>
      <Footer />
    </DashboardLayout>
  );
}
