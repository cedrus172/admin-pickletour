// Đổi cấu hình thành các cột trận để vẽ (xem BracketCanvas).
import { BLANK, BYE, maxPoRounds, poMatches, readSeat, roundName } from "./model";

const later = (text) => ({ text });

export function knockoutSections(koPlan, { baseRound, thirdPlace }) {
  const columns = [];
  let matches = Math.max(1, koPlan.drawSize / 2);
  for (let r = 0; matches >= 1; r += 1, matches /= 2) {
    const round = baseRound + r;
    columns.push({
      title: roundName(matches),
      sub: `${matches} trận`,
      matches: Array.from({ length: matches }, (_, i) => ({
        code: `V${round}-T${i + 1}`,
        final: matches === 1,
        ...(r === 0
          ? {
              pair: i + 1,
              seats: ["A", "B"].map((slot) => ({
                seed: readSeat(koPlan.seeds, i + 1, slot) || BLANK,
              })),
            }
          : { seats: [1, 2].map((k) => later(`Thắng V${round - 1}-T${i * 2 + k}`)) }),
      })),
    });
  }
  const semi = baseRound + columns.length - 2;
  return [
    {
      key: "ko",
      columns,
      extra:
        thirdPlace && columns.length > 1
          ? {
              title: "Tranh hạng ba",
              match: {
                code: "Hạng ba",
                seats: [later(`Thua V${semi}-T1`), later(`Thua V${semi}-T2`)],
              },
            }
          : null,
    },
  ];
}

export function playoffSections(poPlan) {
  const n = Math.max(0, Number(poPlan.drawSize) || 0);
  const rounds = Math.max(1, Math.min(maxPoRounds(n), Number(poPlan.maxRounds) || 1));
  let teams = n;
  const columns = Array.from({ length: rounds }, (_, r) => {
    const count = poMatches(n, r + 1);
    const pool = teams;
    teams = Math.floor(teams / 2);
    return {
      title: `Playoff vòng ${r + 1}`,
      sub: r ? "Đội thua vòng trước gặp nhau" : `${count} trận, thắng là đi tiếp`,
      dashed: true,
      matches: Array.from({ length: count }, (__, i) => ({
        code: `V${r + 1} · trận ${i + 1}`,
        note: "thắng đi tiếp",
        ...(r === 0
          ? {
              pair: i + 1,
              seats: ["A", "B"].map((slot, k) => {
                const no = i * 2 + k + 1;
                const own = readSeat(poPlan.seeds, i + 1, slot);
                if (own?.type) return { seed: own };
                return {
                  seed: no <= n ? { type: "registration", ref: {}, label: `Đội ${no}` } : BYE,
                };
              }),
            }
          : {
              seats: [1, 2].map((k) =>
                later(
                  i * 2 + k <= pool ? `Thua V${r} · trận ${i * 2 + k}` : "Miễn đấu"
                )
              ),
            }),
      })),
    };
  });
  return [{ key: "po", columns }];
}

const human = (name) =>
  String(name || "")
    .replace(/^W-/, "Thắng ")
    .replace(/^L-/, "Thua ")
    .replace("-NT-", "-NT-");

/** preview: kết quả của buildDoubleElimPreviewFromPlan. */
export function doubleElimSections(preview) {
  const col = (round) => {
    const [code, name] = String(round.title || "").split(" • ");
    return {
      title: name || code,
      sub: `${round.seeds.length} trận`,
      matches: round.seeds.map((m) => ({
        code: m.id,
        pair: m.pairIndex,
        seats: m.teams.map((t) => (t.__seed ? { seed: t.__seed } : later(human(t.name)))),
      })),
    };
  };
  const final = col(preview.grandFinal[0]);
  final.matches[0].final = true;
  return [
    { key: "wb", name: "Nhánh thắng", columns: preview.winnersBracket.map(col) },
    { key: "lb", name: "Nhánh thua", columns: preview.losersBracket.map(col) },
    { key: "gf", join: true, columns: [final] },
  ];
}
