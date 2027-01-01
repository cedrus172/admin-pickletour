// src/layouts/tournament/TournamentBracketView.jsx
/* eslint-disable react/prop-types */
import { useMemo } from "react";
import { Link, useParams } from "react-router-dom";
import Icon from "@mui/material/Icon";

import { Alert, Button, Skeleton } from "dreamspos/ui";
import {
  BRACKET_TYPE,
  Empty,
  Fold,
  PageTop,
  Section,
  StatusTag,
} from "dreamspos/kit";
import DashboardLayout from "examples/LayoutContainers/DashboardLayout";
import DashboardNavbar from "examples/Navbars/DashboardNavbar";
import Footer from "examples/Footer";
import {
  useGetTournamentQuery,
  useListAllMatchesQuery,
  useListBracketsQuery,
} from "slices/tournamentsApiSlice";
import { MatchRow } from "../match/MatchParts";
import {
  idOf,
  isSingles,
  koDrawSize,
  koRoundName,
  makeCoder,
  poolNameOf,
  sideOf,
  teamName,
} from "../match/matchText";
import BracketTree from "./BracketTree";
import TournamentTabs from "./TournamentTabs";

const roundOf = (m) => Number(m.round) || 1;
const orderOf = (m) => Number(m.order) || 0;
const byPlace = (a, b) => roundOf(a) - roundOf(b) || orderOf(a) - orderOf(b);
const byName = (a, b) => a.localeCompare(b, "vi", { numeric: true, sensitivity: "base" });
const ceilPow2 = (n) => 2 ** Math.ceil(Math.log2(Math.max(1, n || 1)));

/* ── Dựng các vòng từ trận thật ── */
const slotsOf = (list) => Math.max(0, list.length, ...list.map((m) => orderOf(m) + 1));

// Xếp trận vào đúng ô theo thứ tự; ô chưa có trận để trống
function fill(list, size, key, cellOf) {
  const cells = Array.from({ length: size }, (_, i) => ({ id: `${key}-${i}` }));
  const rest = [];
  list.forEach((m) => {
    const i = orderOf(m);
    if (i < size && !cells[i].m) cells[i] = cellOf(m);
    else rest.push(m);
  });
  rest.forEach((m) => {
    const i = cells.findIndex((c) => !c.m);
    if (i >= 0) cells[i] = cellOf(m);
    else cells.push(cellOf(m));
  });
  return cells;
}

function knockoutRounds(bracket, matches, cellOf) {
  const list = matches.filter((m) => !m.isThirdPlace);
  const last = Math.max(1, ...list.map(roundOf));
  const size = koDrawSize(bracket, matches);
  const at = (r) => list.filter((m) => roundOf(m) === r);
  const counts = {};
  for (let r = last; r >= 1; r -= 1) {
    counts[r] = size
      ? Math.max(1, size / 2 ** r)
      : Math.max(slotsOf(at(r)), r === last ? 1 : counts[r + 1] * 2);
  }
  // Giải chỉ nhập từ giữa chừng (vòng đầu không có trận) thì bỏ các cột trống phía trước
  const first = Math.min(...list.map(roundOf), last);
  return Object.keys(counts)
    .map(Number)
    .filter((r) => r >= first)
    .map((r) => ({
      title: koRoundName(counts[r]),
      cells: fill(at(r), counts[r], `r${r}`, cellOf),
    }));
}

// Playoff: các suất vé, không phải tứ kết hay bán kết của giải nên chỉ gọi theo số vòng
function playoffRounds(matches, cellOf) {
  const rounds = [...new Set(matches.map(roundOf))].sort((a, b) => a - b);
  return rounds.map((r) => {
    const list = matches.filter((m) => roundOf(m) === r);
    const losers = list.some((m) => [m.seedA, m.seedB].some((s) => s?.type === "stageMatchLoser"));
    return {
      title: `Vòng ${r}${losers ? " (đội thua vòng trước)" : ""}`,
      loose: losers,
      cells: fill(list, slotsOf(list), `r${r}`, cellOf),
    };
  });
}

// Nhánh thắng, nhánh thua: số vòng có thể nhảy cóc nên đánh lại từ 1
function branchRounds(matches, cellOf, titleOf) {
  const rounds = [...new Set(matches.map(roundOf))].sort((a, b) => a - b);
  return rounds.map((r, i) => {
    const list = matches.filter((m) => roundOf(m) === r);
    const cells = fill(list, slotsOf(list), `r${r}`, cellOf);
    return { title: titleOf(i, rounds.length, cells.length), cells };
  });
}
const branchOf = (m) => {
  const branch = String(m?.branch || "").trim().toLowerCase();
  const phase = String(m?.phase || "").trim().toLowerCase();
  if (branch === "gf" || phase === "grand_final") return "gf";
  if (branch === "lb" || phase === "losers") return "lb";
  return "wb";
};

/* ── Khung dự kiến khi vòng loại trực tiếp chưa có trận: nhất, nhì mỗi bảng ── */
function plannedRounds(groupMatches, emptyLabel) {
  const pools = [...new Set(groupMatches.map(poolNameOf))].filter(Boolean).sort(byName);
  const labels = ["Nhất", "Nhì"].flatMap((rank) => pools.map((p) => `${rank} bảng ${p}`));
  if (labels.length < 2) return [];
  const size = ceilPow2(labels.length);
  const side = (i) => ({ text: labels[i] || emptyLabel, known: false });
  const rounds = [];
  for (let count = size / 2, r = 1; count >= 1; count /= 2, r += 1) {
    rounds.push({
      title: koRoundName(count),
      cells: Array.from({ length: count }, (_, i) => ({
        id: `p${r}-${i}`,
        names: r === 1 ? { A: side(i), B: side(size - 1 - i) } : undefined,
      })),
    });
  }
  return rounds;
}

/* ── Vòng bảng ── */
function standingsOf(matches, tour) {
  const rows = new Map();
  matches.forEach((m) => {
    if (!m.pairA?._id || !m.pairB?._id) return;
    ["A", "B"].forEach((side) => {
      const id = m[`pair${side}`]._id;
      if (!rows.has(id)) rows.set(id, { id, name: teamName(m, side, tour), win: 0, loss: 0 });
      if (m.winner === side) rows.get(id).win += 1;
      else if (m.winner === "A" || m.winner === "B") rows.get(id).loss += 1;
    });
  });
  return [...rows.values()].sort(
    (x, y) => y.win - x.win || x.loss - y.loss || byName(x.name, y.name)
  );
}

function Pool({ name, matches, tour, cellOf, single }) {
  const rows = standingsOf(matches, tour);
  const done = matches.filter((m) => m.status === "finished").length;
  return (
    <Section
      title={name ? `Bảng ${name}` : "Chưa phân bảng"}
      flush
      actions={
        <span className="kit-sub">
          Đã đấu {done}/{matches.length} trận
        </span>
      }
    >
      {rows.length ? (
        <table className="kit-table">
          <thead>
            <tr>
              <th>Hạng</th>
              <th>{single ? "VĐV" : "Đội"}</th>
              <th className="kit-end">Thắng</th>
              <th className="kit-end">Thua</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={r.id}>
                <td className="kit-num">{i + 1}</td>
                <td>{r.name || "Chưa có tên"}</td>
                <td className="kit-end kit-num">{r.win}</td>
                <td className="kit-end kit-num">{r.loss}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="md-note">Các trận trong bảng chưa có đội.</p>
      )}
      <div style={{ padding: "0 20px" }}>
        <Fold title={`Các trận trong bảng (${matches.length})`}>
          <ul className="kit-list" style={{ margin: "0 -20px" }}>
            {matches.map((m) => {
              const { code, names } = cellOf(m);
              return <MatchRow key={m._id} m={m} code={code} names={names} compact hideRules />;
            })}
          </ul>
        </Fold>
      </div>
    </Section>
  );
}

const Champion = ({ name }) =>
  name ? (
    <div className="md-champ">
      <Icon>emoji_events</Icon>
      <span>
        Vô địch: <strong>{name}</strong>
      </span>
    </div>
  ) : null;
const winnerName = (m, tour) =>
  m?.status === "finished" && (m.winner === "A" || m.winner === "B")
    ? teamName(m, m.winner, tour)
    : "";

function Stage({ bracket: b, matches, tour, brackets, all, cellOf, single, emptyLabel }) {
  const head = (
    <>
      {b.name || "Chưa đặt tên"} <StatusTag map={BRACKET_TYPE} value={b.type} />
    </>
  );
  if (b.type === "group") {
    const pools = [...new Set(matches.map(poolNameOf))].sort(byName);
    return (
      <>
        <Section title={head} desc="Xếp hạng tạm theo số trận thắng, chưa xét hiệu số điểm.">
          {matches.length ? null : (
            <Empty
              icon="groups"
              title="Vòng bảng chưa có trận nào"
              text="Xếp đội vào bảng rồi tạo trận thì bảng xếp hạng sẽ hiện ở đây."
            />
          )}
        </Section>
        {pools.length ? (
          <div className="kit-cols">
            {pools.map((p) => (
              <Pool
                key={p || "chua-phan"}
                name={p}
                matches={matches.filter((m) => poolNameOf(m) === p)}
                tour={tour}
                cellOf={cellOf}
                single={single}
              />
            ))}
          </div>
        ) : null}
      </>
    );
  }

  if (b.type === "double_elim" && matches.length) {
    const branch = (key) => matches.filter((m) => branchOf(m) === key);
    const final = branch("gf").slice().sort(byPlace).pop();
    const parts = [
      [
        "Nhánh thắng",
        branchRounds(branch("wb"), cellOf, (i, n, count) =>
          count === 1 && i === n - 1 ? "Chung kết nhánh thắng" : `Vòng ${i + 1}`
        ),
      ],
      [
        "Nhánh thua",
        branchRounds(branch("lb"), cellOf, (i, n) =>
          i === n - 1 ? "Chung kết nhánh thua" : `Vòng ${i + 1}`
        ),
      ],
      [
        "Chung kết tổng",
        branchRounds(branch("gf"), cellOf, (i) => (i ? `Trận quyết định ${i + 1}` : "Chung kết")),
      ],
    ];
    return (
      <Section title={head} flush>
        <Champion name={winnerName(final, tour)} />
        {parts.map(([title, rounds]) =>
          rounds.length ? (
            <div className="md-stage" key={title}>
              <header>
                <h6>{title}</h6>
              </header>
              <BracketTree rounds={rounds} />
            </div>
          ) : null
        )}
      </Section>
    );
  }

  if (!matches.length) {
    // Có vòng playoff đứng trước thì chưa đoán được đội từ vòng bảng
    const hasPlayoff = brackets.some((x) => x.type === "roundElim" && Number(x.stage) < Number(b.stage));
    const prefill = b.config?.prefillFrom || b.meta?.prefillFrom;
    const canPlan = b.type === "knockout" && !hasPlayoff && (!prefill || prefill === "group");
    const groups = brackets.filter((x) => x.type === "group");
    const source = canPlan
      ? groups
          .filter((x) => Number(x.stage) < Number(b.stage))
          .sort((x, y) => Number(y.stage) - Number(x.stage))[0] || groups[0]
      : null;
    const rounds = source
      ? plannedRounds(all.filter((m) => idOf(m.bracket) === idOf(source)), emptyLabel)
      : [];
    return rounds.length ? (
      <Section
        title={head}
        flush
        desc={`Khung dự kiến, chưa chốt: lấy nhất và nhì mỗi bảng của ${source.name || "vòng bảng"}. Tên đội thật hiện ra khi giai đoạn này có trận.`}
      >
        <BracketTree rounds={rounds} />
      </Section>
    ) : (
      <Section title={head}>
        <Empty
          icon="account_tree"
          title="Giai đoạn này chưa có trận nào"
          text="Sơ đồ hiện ra sau khi bạn tạo trận cho giai đoạn."
        />
      </Section>
    );
  }

  if (b.type === "roundElim") {
    return (
      <Section title={head} flush desc="Đội thắng đi tiếp vào giai đoạn sau.">
        <BracketTree rounds={playoffRounds(matches, cellOf)} />
      </Section>
    );
  }
  const third = matches.find((m) => m.isThirdPlace);
  const rounds = knockoutRounds(b, matches, cellOf);
  const lastRound = rounds[rounds.length - 1];
  const final = lastRound.cells.length === 1 ? lastRound.cells[0].m : null;
  return (
    <Section title={head} flush>
      <Champion name={winnerName(final, tour)} />
      <BracketTree rounds={rounds} third={third && cellOf(third)} />
    </Section>
  );
}

const DRAWN = ["group", "knockout", "roundElim", "double_elim"];

export default function TournamentBracketView() {
  const { id: tourId } = useParams();
  const tourQ = useGetTournamentQuery(tourId);
  const bracketsQ = useListBracketsQuery(tourId);
  const matchesQ = useListAllMatchesQuery({ tournament: tourId });
  const tour = tourQ.data;
  const error = tourQ.error || bracketsQ.error || matchesQ.error;
  const loading = !tour || !bracketsQ.data || !matchesQ.data;
  const reload = () => [tourQ, bracketsQ, matchesQ].forEach((q) => q.refetch());

  const single = isSingles(tour);
  const emptyLabel = single ? "Chưa có VĐV" : "Chưa có đội";
  const matches = useMemo(
    () =>
      (matchesQ.data || []).filter((m) => idOf(m.tournament) === String(tourId)).sort(byPlace),
    [matchesQ.data, tourId]
  );
  const coder = useMemo(() => makeCoder(bracketsQ.data, matches), [bracketsQ.data, matches]);
  // vòng bảng trước, các vòng loại sau
  const brackets = useMemo(() => {
    const list = (bracketsQ.data || []).filter((b) => DRAWN.includes(b.type));
    return [...list.filter((b) => b.type === "group"), ...list.filter((b) => b.type !== "group")];
  }, [bracketsQ.data]);
  const cellOf = (m) => ({
    id: m._id,
    m,
    code: coder.codeOf(m),
    names: {
      A: sideOf(m, "A", { coder, tour, empty: emptyLabel }),
      B: sideOf(m, "B", { coder, tour, empty: emptyLabel }),
    },
  });

  let body;
  if (error) {
    body = (
      <Alert
        severity="error"
        action={
          <Button size="small" onClick={reload}>
            Tải lại
          </Button>
        }
      >
        Chưa tải được sơ đồ. {error?.data?.message || ""}
      </Alert>
    );
  } else if (loading) {
    body = (
      <Section>
        <div aria-busy="true">
          <Skeleton width="30%" height={28} />
          <Skeleton height={260} />
        </div>
      </Section>
    );
  } else if (!brackets.length) {
    body = (
      <Section>
        <Empty
          icon="account_tree"
          title="Giải chưa có giai đoạn nào"
          text="Dựng sơ đồ trước, rồi quay lại đây để xem."
          action={
            <Button
              variant="outlined"
              color="inherit"
              component={Link}
              to={`/admin/tournaments/${tourId}/blueprint`}
            >
              Dựng sơ đồ
            </Button>
          }
        />
      </Section>
    );
  } else {
    body = brackets.map((b) => (
      <Stage
        key={b._id}
        bracket={b}
        matches={matches.filter((m) => idOf(m.bracket) === idOf(b))}
        all={matches}
        brackets={brackets}
        tour={tour}
        cellOf={cellOf}
        single={single}
        emptyLabel={emptyLabel}
      />
    ));
  }

  return (
    <DashboardLayout>
      <DashboardNavbar />
      <PageTop
        title={tour?.name}
        desc="Sơ đồ từng giai đoạn. Đội thắng in đậm kèm dấu tích. Bấm một ô để mở trận."
        actions={
          <Button
            variant="outlined"
            color="inherit"
            startIcon={<Icon>refresh</Icon>}
            onClick={reload}
          >
            Tải lại
          </Button>
        }
      />
      <TournamentTabs id={tourId} active="bracket" />
      <div className="kit-stack">{body}</div>
      <Footer />
    </DashboardLayout>
  );
}
