/* eslint-disable react/prop-types */
// Thử tính điểm trình: nhập một trận giả định, xem mỗi người được cộng hay trừ bao nhiêu. Không lưu gì.
import { useState } from "react";
import Icon from "@mui/material/Icon";
import { useLocation, useNavigate } from "react-router-dom";
import { skipToken } from "@reduxjs/toolkit/query";

import { Alert, Autocomplete, Button, TextField } from "dreamspos/ui";
import { Empty, Facts, Fold, PageTop, Section, Segments, SwitchRow } from "dreamspos/kit";
import DashboardLayout from "examples/LayoutContainers/DashboardLayout";
import DashboardNavbar from "examples/Navbars/DashboardNavbar";
import Footer from "examples/Footer";
import {
  useGetTournamentQuery,
  useListTournamentBracketsQuery,
  useGetRegistrationsQuery,
  useGetRecentTournamentsQuery,
  usePreviewRatingDeltaMutation,
} from "slices/tournamentsApiSlice";
import { errorText } from "../tournament/liveParts";

const idOf = (x) => String(x?._id ?? x?.id ?? x ?? "");
const isSingle = (t) => ["single", "singles"].includes(String(t || "").toLowerCase());

const playerName = (p) => p?.nickName || p?.fullName || "Chưa có tên";
const regName = (reg, single) => {
  if (!reg) return "";
  if (reg.nickName) return reg.nickName;
  if (single) return playerName(reg.player1);
  return `${playerName(reg.player1)} và ${playerName(reg.player2)}`;
};

const NEW_GAMES = [{ a: "11", b: "7" }];
const score = (v) => Math.max(0, Number(v) || 0);

const num = (v) => (v === null || v === undefined ? "Không có" : String(v).replace(".", ","));
const signed = (v) => `${Number(v) > 0 ? "+" : ""}${num(v)}`;
const percent = (v) => `${Math.round(Number(v) * 100)}%`;

// Ô chọn có tìm kiếm, giá trị là cả đối tượng
function Find({ label, hint, ...rest }) {
  return (
    <Autocomplete
      noOptionsText="Không có mục phù hợp"
      loadingText="Đang tải"
      isOptionEqualToValue={(a, b) => idOf(a) === idOf(b)}
      renderInput={(params) => (
        <TextField {...params} size="small" label={label} helperText={hint} />
      )}
      {...rest}
    />
  );
}

function Result({ details, sides }) {
  const { teams = {}, expected = {}, context = {}, multipliers: k = {}, delta = {} } = details;
  const people = details.perUser || [];
  const nameOf = (uid) => {
    const p = [sides.A.reg, sides.B.reg]
      .flatMap((r) => [r?.player1, r?.player2])
      .find((x) => x && idOf(x.user) === String(uid));
    return p ? playerName(p) : "Vận động viên";
  };
  return (
    <>
      <table className="kit-table">
        <thead>
          <tr>
            <th>Vận động viên</th>
            <th className="kit-end">Trước</th>
            <th className="kit-end">Thay đổi</th>
            <th className="kit-end">Sau</th>
          </tr>
        </thead>
        <tbody>
          {people.map((u) => (
            <tr key={u.uid}>
              <td>
                <strong>{nameOf(u.uid)}</strong>
                <div className="kit-sub">Đội {u.side}</div>
              </td>
              <td className="kit-end kit-num">{num(u.before)}</td>
              <td className="kit-end kit-num">
                <strong className={Number(u.delta) < 0 ? "al-down" : "al-up"}>
                  {signed(u.delta)}
                </strong>
              </td>
              <td className="kit-end kit-num">{num(u.after)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="kit-card-body">
        <Facts
          rows={[
            [
              "Khả năng thắng dự đoán",
              `Đội A ${percent(expected.expA)}, đội B ${percent(expected.expB)}`,
            ],
            ["Điểm trình của đội", `Đội A ${num(teams.teamA)}, đội B ${num(teams.teamB)}`],
            ["Mức thay đổi của bên thắng", `${num(delta.soft)} (trần khoảng ${num(delta.cap)})`],
            ["Tổng cộng và trừ", `${num(details.zeroSumCheck)} (cân bằng khi gần 0)`],
          ]}
        />
        <Fold title="Các hệ số của công thức">
          <div className="al-form">
            <Facts
              rows={[
                ["Chênh lệch điểm hai đội sau khi tính phong độ", num(teams.diffRaw)],
                ["Khả năng thắng của đội thắng (E_win)", num(expected.E_win)],
                ["Phong độ gần đây đội A", num(context.formA)],
                ["Phong độ gần đây đội B", num(context.formB)],
                ["Điểm bù theo phong độ (contextDU)", num(context.contextDU)],
                ["Hệ số K gốc (baseK)", num(k.baseK)],
                ["Độ tin cậy trung bình của điểm", num(k.avgReliability)],
                ["Thưởng theo cách biệt tỉ số", num(k.marginBoost ?? k.marginBonus)],
                ["Hệ số theo vòng đấu (phaseMul)", num(k.phaseMul)],
                ["Thưởng khi đội yếu hơn thắng", num(k.upsetBoost)],
                ["Hệ số nhân tổng (kScale)", num(k.kScale)],
                ["Hệ số K của trận (K_match)", num(k.K_match)],
                ["Mức thay đổi trước khi áp trần", num(delta.raw)],
              ]}
            />
            <p className="kit-sub" style={{ margin: 0 }}>
              Phong độ tính từ tỉ lệ thắng trận, thắng ván, chuỗi kết quả và sức mạnh đối thủ gần
              đây.
            </p>
            {people.length ? (
              <p className="kit-sub al-code" style={{ margin: 0 }}>
                Mã người dùng: {people.map((u) => `${nameOf(u.uid)} ${u.uid}`).join(", ")}
              </p>
            ) : null}
          </div>
        </Fold>
      </div>
    </>
  );
}

export default function RatingTesterPage() {
  const navigate = useNavigate();
  const qs = new URLSearchParams(useLocation().search);

  const [tournamentId, setTournamentId] = useState(qs.get("t") || "");
  const [bracketId, setBracketId] = useState(qs.get("b") || "");
  const [pairA, setPairA] = useState("");
  const [pairB, setPairB] = useState("");
  const [winner, setWinner] = useState("A");
  const [round, setRound] = useState("1");
  const [forfeit, setForfeit] = useState(false);
  const [games, setGames] = useState(NEW_GAMES);
  const [result, setResult] = useState(null); // { key, details, sides }
  const [failed, setFailed] = useState("");

  const recent = useGetRecentTournamentsQuery({ limit: 50, sort: "-updatedAt" });
  const { currentData: tournament } = useGetTournamentQuery(tournamentId || skipToken);
  const bracketsQuery = useListTournamentBracketsQuery(tournamentId || skipToken);
  const regsQuery = useGetRegistrationsQuery(tournamentId || skipToken);
  const [preview, { isLoading: computing }] = usePreviewRatingDeltaMutation();

  const recentItems = Array.isArray(recent.data)
    ? recent.data
    : recent.data?.items || recent.data?.tournaments || [];
  // Giải mở từ đường dẫn có thể không nằm trong 50 giải gần đây
  const tournaments =
    tournament && !recentItems.some((t) => idOf(t) === idOf(tournament))
      ? [tournament, ...recentItems]
      : recentItems;
  const brackets = bracketsQuery.currentData || [];
  const regs = regsQuery.currentData || [];
  const single = isSingle(tournament?.eventType);
  const find = (list, id) => list.find((x) => idOf(x) === id) || null;
  const bracket = find(brackets, bracketId);
  const regA = find(regs, pairA);
  const regB = find(regs, pairB);
  const unit = single ? "Vận động viên" : "Đội";

  const loadError = recent.error || bracketsQuery.error || regsQuery.error;
  const reload = () => {
    if (recent.error) recent.refetch();
    if (bracketsQuery.error) bracketsQuery.refetch();
    if (regsQuery.error) regsQuery.refetch();
  };

  const pickTournament = (t) => {
    setTournamentId(t ? idOf(t) : "");
    setBracketId("");
    setPairA("");
    setPairB("");
    setWinner("A");
    setRound("1");
    setForfeit(false);
    setGames(NEW_GAMES);
    setResult(null);
    setFailed("");
  };
  const setGame = (i, side) => (e) =>
    setGames((list) => list.map((g, n) => (n === i ? { ...g, [side]: e.target.value } : g)));

  const body = {
    tournamentId,
    bracketId: bracket ? bracketId : undefined,
    round: Math.max(1, Number(round) || 1),
    pairARegId: pairA,
    pairBRegId: pairB,
    winner,
    gameScores: games.map((g) => ({ a: score(g.a), b: score(g.b) })),
    forfeit,
  };
  const key = JSON.stringify(body);
  const ready = Boolean(tournamentId && regA && regB);

  const won = (side, other) => body.gameScores.filter((g) => g[side] > g[other]).length;
  const winsA = won("a", "b");
  const winsB = won("b", "a");
  const mismatch = !forfeit && winsA !== winsB && (winsA > winsB ? "A" : "B") !== winner;

  const compute = async () => {
    setFailed("");
    setResult(null);
    try {
      const details = await preview(body).unwrap();
      setResult({ key, details, sides: { A: { reg: regA }, B: { reg: regB } } });
    } catch (e) {
      setFailed(errorText(e, "Chưa tính được, thử lại sau."));
    }
  };

  return (
    <DashboardLayout>
      <DashboardNavbar />
      <PageTop
        desc="Nhập một trận giả định để xem mỗi người được cộng hoặc trừ bao nhiêu điểm. Không lưu gì vào hệ thống."
        actions={
          <Button variant="outlined" color="inherit" onClick={() => navigate(-1)}>
            Quay lại
          </Button>
        }
      />
      <div className="kit-stack">
        {loadError ? (
          <Alert
            severity="error"
            action={
              <Button size="small" onClick={reload}>
                Tải lại
              </Button>
            }
          >
            Chưa tải đủ dữ liệu để chọn. {errorText(loadError, "")}
          </Alert>
        ) : null}
        <div className="al-rating">
          <Section title="Trận giả định">
            <form
              className="al-form"
              onSubmit={(e) => {
                e.preventDefault();
                if (ready && !computing) compute();
              }}
            >
              <div className="al-pairs">
                <Find
                  label="Giải đấu"
                  options={tournaments}
                  value={find(tournaments, tournamentId)}
                  onChange={(_e, v) => pickTournament(v)}
                  getOptionLabel={(t) => t?.name || ""}
                  getOptionKey={idOf}
                  loading={recent.isLoading}
                  hint="Danh sách gồm 50 giải cập nhật gần đây."
                />
                <Find
                  label="Giai đoạn (không bắt buộc)"
                  options={brackets}
                  value={bracket}
                  onChange={(_e, v) => setBracketId(v ? idOf(v) : "")}
                  getOptionLabel={(b) => b?.name || "Giai đoạn chưa đặt tên"}
                  getOptionKey={idOf}
                  disabled={!tournamentId}
                  loading={bracketsQuery.isFetching}
                  hint="Vòng loại trực tiếp có hệ số điểm khác vòng bảng."
                />
                <Find
                  label={`${unit} A`}
                  options={regs}
                  value={regA}
                  onChange={(_e, v) => setPairA(v ? idOf(v) : "")}
                  getOptionLabel={(r) => regName(r, single)}
                  getOptionKey={idOf}
                  getOptionDisabled={(r) => idOf(r) === pairB}
                  disabled={!tournamentId}
                  loading={regsQuery.isFetching}
                />
                <Find
                  label={`${unit} B`}
                  options={regs}
                  value={regB}
                  onChange={(_e, v) => setPairB(v ? idOf(v) : "")}
                  getOptionLabel={(r) => regName(r, single)}
                  getOptionKey={idOf}
                  getOptionDisabled={(r) => idOf(r) === pairA}
                  disabled={!tournamentId}
                  loading={regsQuery.isFetching}
                />
              </div>

              <fieldset className="al-games">
                <legend>Tỉ số từng ván</legend>
                <div className="al-game kit-sub">
                  <span />
                  <span>{unit} A</span>
                  <span>{unit} B</span>
                </div>
                {games.map((g, i) => (
                  // eslint-disable-next-line react/no-array-index-key
                  <div className="al-game" key={i}>
                    <span>Ván {i + 1}</span>
                    <TextField
                      size="small"
                      type="number"
                      value={g.a}
                      onChange={setGame(i, "a")}
                      inputProps={{ min: 0, "aria-label": `Ván ${i + 1}, điểm A` }}
                    />
                    <TextField
                      size="small"
                      type="number"
                      value={g.b}
                      onChange={setGame(i, "b")}
                      inputProps={{ min: 0, "aria-label": `Ván ${i + 1}, điểm B` }}
                    />
                    {games.length > 1 ? (
                      <Button
                        size="small"
                        color="inherit"
                        aria-label={`Xoá ván ${i + 1}`}
                        onClick={() => setGames((list) => list.filter((_g, n) => n !== i))}
                      >
                        Xoá
                      </Button>
                    ) : null}
                  </div>
                ))}
                <div>
                  <Button
                    size="small"
                    variant="outlined"
                    color="inherit"
                    startIcon={<Icon>add</Icon>}
                    onClick={() => setGames((list) => [...list, { a: "0", b: "0" }])}
                  >
                    Thêm ván
                  </Button>
                </div>
              </fieldset>

              <div className="al-pairs">
                <div>
                  <div className="al-label">Bên thắng</div>
                  <Segments
                    label="Bên thắng"
                    value={winner}
                    onChange={setWinner}
                    options={[
                      { value: "A", label: `${unit} A` },
                      { value: "B", label: `${unit} B` },
                    ]}
                  />
                </div>
                <TextField
                  size="small"
                  fullWidth
                  type="number"
                  label="Vòng đấu"
                  value={round}
                  onChange={(e) => setRound(e.target.value)}
                  inputProps={{ min: 1 }}
                  helperText="Số thứ tự vòng, có ảnh hưởng tới hệ số điểm."
                />
              </div>
              <SwitchRow
                label="Đối thủ bỏ cuộc"
                hint="Mức thay đổi nhỏ hơn trận đánh đủ, không xét cách biệt tỉ số."
                checked={forfeit}
                onChange={setForfeit}
              />
              {mismatch ? (
                <Alert severity="warning">
                  Theo tỉ số thì {unit.toLowerCase()} {winner === "A" ? "B" : "A"} thắng nhiều ván
                  hơn. Kiểm tra lại bên thắng.
                </Alert>
              ) : null}
              <div className="kit-row">
                <Button variant="contained" type="submit" disabled={!ready || computing}>
                  {computing ? "Đang tính" : "Tính thử"}
                </Button>
                {ready ? null : <span className="kit-sub">Chọn giải và hai bên để tính.</span>}
              </div>
            </form>
          </Section>

          <Section
            flush
            title="Kết quả"
            actions={
              result ? (
                <Button size="small" color="inherit" onClick={() => setResult(null)}>
                  Xoá kết quả
                </Button>
              ) : null
            }
          >
            {failed ? (
              <div className="kit-card-body">
                <Alert severity="error">{failed}</Alert>
              </div>
            ) : null}
            {result && result.key !== key ? (
              <div className="kit-card-body">
                <Alert severity="info">
                  Thông tin trận đã đổi. Bấm Tính thử để cập nhật kết quả.
                </Alert>
              </div>
            ) : null}
            {result ? <Result details={result.details} sides={result.sides} /> : null}
            {!result && !failed ? (
              <Empty
                icon="calculate"
                title={computing ? "Đang tính" : "Chưa có kết quả"}
                text="Điểm trước, thay đổi và sau trận của từng người sẽ hiện ở đây."
              />
            ) : null}
          </Section>
        </div>
      </div>
      <Footer />
    </DashboardLayout>
  );
}
