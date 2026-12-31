// Xếp nhánh loại trực tiếp để các đội đã gặp nhau (cùng bảng, playoff các vòng) gặp lại càng muộn càng tốt.
// Cùng cách làm với giải tự tạo trên app (backend/services/selfTournament/format.js, hàm spread). Hàm thuần.
const BYE = { type: "bye", ref: null, label: "BYE" };
const pow2 = (n) => (n <= 1 ? 1 : 2 ** Math.ceil(Math.log2(n)));
const stageOf = (s) => Number(s?.ref?.stageIndex ?? s?.ref?.stage ?? 0) || 0;
const roundOf = (s) => Number(s?.ref?.round || 1);
const orderOf = (s) => Number(s?.ref?.order || 0);
const groupKey = (s) =>
  `${stageOf(s) || 1}:${String(s?.__group ?? s?.ref?.groupCode ?? s?.ref?.group ?? "").trim().toUpperCase()}`;
const isGroup = (s) => s?.type === "groupRank";
const isPo = (s) => s?.type === "stageMatchWinner";

function seedOrder(size) {
  let o = [1, 2];
  while (o.length < size) {
    const s = o.length * 2 + 1;
    o = o.flatMap((x) => [x, s - x]);
  }
  return o;
}

const lcg = (seed) => {
  let x = seed >>> 0;
  return () => {
    x = (Math.imul(x, 1664525) + 1013904223) >>> 0;
    return x / 4294967296;
  };
};

/** Các bảng mà đội giành suất này có thể đến từ đó. poSeeds: cặp đấu playoff vòng 1. */
function groupsOf(seed, poSeeds) {
  if (isGroup(seed)) return groupKey(seed).endsWith(":") ? [] : [groupKey(seed)]; // suất "hạng 3 tốt nhất" không thuộc bảng nào
  if (!isPo(seed)) return [];
  const block = 2 ** (roundOf(seed) - 1);
  const from = orderOf(seed) * block;
  return poSeeds
    .filter((p) => Number(p?.pair) > from && Number(p?.pair) <= from + block)
    .flatMap((p) => [p.A, p.B])
    .filter(isGroup)
    .map(groupKey)
    .filter((k) => !k.endsWith(":"));
}

/** Hai suất này có thể là hai đội đã gặp nhau không. */
export function mayHaveMet(a, b, poSeeds = []) {
  if (isPo(a) && isPo(b) && stageOf(a) === stageOf(b) && roundOf(a) !== roundOf(b)) {
    const [x, y] = roundOf(a) < roundOf(b) ? [a, b] : [b, a];
    // người thua trận thứ i xuống trận i / 2 của vòng sau
    if (Math.floor(orderOf(x) / 2 ** (roundOf(y) - roundOf(x))) === orderOf(y)) return true;
  }
  const from = groupsOf(a, poSeeds);
  return groupsOf(b, poSeeds).some((g) => from.includes(g));
}

const tierOf = (s) => (isGroup(s) ? Number(s?.ref?.rank || 1) : 1000 + roundOf(s));

function spread(list, met, size, mix) {
  const pos = new Array(size);
  seedOrder(size).forEach((seed, i) => {
    pos[seed - 1] = i;
  });
  const near = list.map(() => []);
  met.forEach(([i, j]) => {
    near[i].push(j);
    near[j].push(i);
  });
  const last = Math.log2(size);
  const price = Array.from({ length: last + 1 }, (_, r) => 10 ** (last - r)); // gặp lại càng sớm càng đắt
  const at = list.map((_, i) => pos[i]);
  const taken = new Set(at);
  const tier = list.map(tierOf);
  // chỉ đổi chỗ trong cùng hạng, hoặc (mix) khác hạng nhưng không đổi quyền miễn trận đầu
  const may = (i, j) =>
    tier[i] === tier[j] || (mix && taken.has(at[i] ^ 1) === taken.has(at[j] ^ 1));
  const one = (i, skip) => {
    let c = 0;
    near[i].forEach((j) => {
      if (j !== skip) c += price[32 - Math.clz32(at[i] ^ at[j])];
    });
    return c;
  };
  const swap = (i, j) => {
    [at[i], at[j]] = [at[j], at[i]];
  };
  const gain = (i, j) => {
    const before = one(i, j) + one(j, i);
    swap(i, j);
    return one(i, j) + one(j, i) - before;
  };
  const settle = () => {
    for (let better = true; better; ) {
      better = false;
      for (let i = 0; i < list.length; i += 1)
        for (let j = i + 1; j < list.length; j += 1) {
          if (may(i, j)) {
            if (gain(i, j) < 0) better = true;
            else swap(i, j);
          }
        }
    }
    return at.reduce((c, _, i) => c + one(i, -1), 0) / 2;
  };
  let cost = settle();
  let best = at.slice();
  const floor = met.length; // mọi đội đã gặp chỉ gặp lại ở chung kết
  const rand = lcg(size * 131 + list.length);
  for (let run = 0; run < 6 && cost > floor; run += 1) {
    const steps = 4000 + list.length * 250;
    let temp = price[1] / 10;
    const cool = (0.5 / temp) ** (1 / steps);
    for (let k = 0; k < steps; k += 1, temp *= cool) {
      const i = Math.floor(rand() * list.length);
      const j = Math.floor(rand() * list.length);
      if (i !== j && may(i, j)) {
        const d = gain(i, j);
        if (d > 0 && rand() >= Math.exp(-d / temp)) swap(i, j);
      }
    }
    const c = settle();
    if (c < cost) {
      cost = c;
      best = at.slice();
    }
  }
  const slots = new Array(size).fill(null);
  list.forEach((x, i) => {
    slots[best[i]] = x;
  });
  return { slots, cost };
}

/**
 * entrants: các suất vào loại trực tiếp. drawSize: số suất của sơ đồ, thừa thì hạng cao được miễn trận đầu trước.
 * Trả về [{ pair, A, B }].
 */
export function lateRematchPairs(entrants, drawSize, poSeeds = []) {
  const size = Math.max(2, pow2(Number(drawSize) || 2));
  const list = (entrants || [])
    .map((s, i) => [s, i])
    .sort((a, b) => tierOf(a[0]) - tierOf(b[0]) || a[1] - b[1])
    .map(([s]) => s)
    .slice(0, size);
  const met = [];
  for (let i = 0; i < list.length; i += 1)
    for (let j = i + 1; j < list.length; j += 1)
      if (mayHaveMet(list[i], list[j], poSeeds)) met.push([i, j]);
  let out = spread(list, met, size, false);
  if (list.every(isPo) && out.cost > met.length) {
    const mixed = spread(list, met, size, true); // chỉ xáo hạng khi nhờ vậy tách được xa hơn
    if (mixed.cost < out.cost) out = mixed;
  }
  return Array.from({ length: size / 2 }, (_, i) => ({
    pair: i + 1,
    A: out.slots[2 * i] || BYE,
    B: out.slots[2 * i + 1] || BYE,
  }));
}

/** Đề xuất của AI: giữ nguyên các suất, chỉ xếp lại nhánh. Có suất gán tay (đội cụ thể) thì không đụng tới. */
export function planWithLateRematch(plan) {
  const seeds = plan?.ko?.seeds;
  if (!Array.isArray(seeds)) return plan;
  const all = seeds.flatMap((p) => [p?.A, p?.B]).filter((s) => s?.type && s.type !== "bye");
  if (all.length < 3 || !all.every((s) => isGroup(s) || isPo(s))) return plan;
  const size = Math.max(Number(plan.ko.drawSize) || 0, pow2(all.length));
  return {
    ...plan,
    ko: { ...plan.ko, seeds: lateRematchPairs(all, size, plan.po?.seeds || []) },
  };
}
