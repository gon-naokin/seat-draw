// 席割りの計算。画面には触らない。
//
// 席は「A1」〜「A14」「B15」〜「B28」のように、テーブル名＋通し番号で表す（同じ数字の席はない）。
// 奥から手前へ 2 つずつ進み、奇数が左側、偶数が右側。人数が増えたら手前に A29, A30, B31, B32… と足す。
// 計算に使う no は「そのテーブルの中で何番目か」（1 と 2 が奥の向かい合わせ）。席の名前との変換は seatId と parseSeat だけで行う。
//
// くじは「引いた時点」で決まる。引くたびに、まだ来ていない人も含めた全員の席割りを
// 条件を満たす形でランダムに作り直し、引いた人の席だけを確定する。
// すでに座った人と VIP は動かさないので、途中で欠席や当日参加が出ても偏りを抑えられる。

export const TABLES = ['A', 'B'];
export const BASE_ROWS = 7; // 片側の席数

const PER_TABLE = BASE_ROWS * 2;
const FIXED = PER_TABLE * TABLES.length;

/** テーブルと、その中で何番目か → 席の名前 */
export function seatId(table, no) {
  const t = TABLES.indexOf(table);
  if (no <= PER_TABLE) return `${table}${t * PER_TABLE + no}`;
  const extra = no - PER_TABLE - 1; // 手前に足した席。1 列ごとに A の左右、B の左右の順で番号を振る
  return `${table}${FIXED + Math.floor(extra / 2) * 4 + t * 2 + (extra % 2) + 1}`;
}

/** 席の名前 → テーブル（table）、その中で何番目か（no）、席に書く番号（label） */
export function parseSeat(id) {
  const table = id[0];
  const label = id.slice(1);
  const n = Number(label);
  const extra = n - FIXED - 1;
  const no = extra < 0 ? n - TABLES.indexOf(table) * PER_TABLE : PER_TABLE + Math.floor(extra / 4) * 2 + (extra % 2) + 1;
  return { table, no, label };
}

/** 最初からある席の名前を奥から順に */
export const BASE_SEATS = TABLES.flatMap((t) => Array.from({ length: PER_TABLE }, (_, i) => seatId(t, i + 1)));

export const rowOf = (no) => Math.floor((no - 1) / 2);
export const sideOf = (no) => (no - 1) % 2; // 0 = 左、1 = 右

const groupOf = (p) => `${p.company}/${p.dept}`;
const present = (people) => people.filter((p) => !p.absent);

function shuffle(list, rng) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** 各テーブルに何人座らせるか。席が決まっている人は動かせないので、その範囲でいちばん半々に近い形 */
export function tableSizes(people) {
  const list = present(people);
  const n = list.length;
  const locked = TABLES.map((t) => list.filter((p) => p.seat && parseSeat(p.seat).table === t).length);
  const clamp = (a) => Math.min(Math.max(a, locked[0]), n - locked[1]);
  const options = [...new Set([clamp(Math.ceil(n / 2)), clamp(Math.floor(n / 2))])];
  return options.map((a) => [a, n - a]);
}

/** 画面に並べる片側の席数 */
export function rowCount(people) {
  const n = present(people).length;
  const used = present(people).filter((p) => p.seat).map((p) => rowOf(parseSeat(p.seat).no) + 1);
  return Math.max(BASE_ROWS, Math.ceil(Math.ceil(n / 2) / 2), ...used);
}

// --- 1 段目：どちらのテーブルか（会社・所属・その組み合わせの人数をそろえる） ---

const FEATURES = [(p) => `c:${p.company}`, (p) => `d:${p.dept}`, groupOf];

/** テーブルの人数比どおりに分けた場合からのずれ（0 に近いほど均等） */
export function balanceCost(people, inA, sizeA) {
  const ratio = people.length ? sizeA / people.length : 0;
  let cost = 0;
  for (const f of FEATURES) {
    const total = new Map();
    const a = new Map();
    for (const p of people) {
      const k = f(p);
      total.set(k, (total.get(k) ?? 0) + 1);
      if (inA(p)) a.set(k, (a.get(k) ?? 0) + 1);
    }
    for (const [k, t] of total) cost += ((a.get(k) ?? 0) - t * ratio) ** 2;
  }
  return cost;
}

function splitTables(list, sizes, rng) {
  const locked = new Map(list.filter((p) => p.seat).map((p) => [p.id, parseSeat(p.seat).table]));
  const free = list.filter((p) => !p.seat);
  const needA = sizes[0] - [...locked.values()].filter((t) => t === 'A').length;
  let best = null;
  for (let trial = 0; trial < 8; trial++) {
    const order = shuffle(free, rng);
    const a = order.slice(0, needA);
    const b = order.slice(needA);
    const set = new Set(a.map((p) => p.id));
    const inA = (p) => (locked.has(p.id) ? locked.get(p.id) === 'A' : set.has(p.id));
    let cost = balanceCost(list, inA, sizes[0]);
    for (let improved = true; improved;) {
      improved = false;
      for (let i = 0; i < a.length; i++) {
        for (let j = 0; j < b.length; j++) {
          if (groupOf(a[i]) === groupOf(b[j])) continue;
          set.delete(a[i].id); set.add(b[j].id);
          const next = balanceCost(list, inA, sizes[0]);
          if (next < cost - 1e-9) {
            cost = next;
            [a[i], b[j]] = [b[j], a[i]];
            improved = true;
          } else {
            set.delete(b[j].id); set.add(a[i].id);
          }
        }
      }
    }
    if (!best || cost < best.cost - 1e-9) best = { cost, a, b };
  }
  return best;
}

// --- 2 段目：テーブルの中の並び（同じ会社・同じ所属が隣や向かいに固まらないように） ---

/** 2 つの席の近さ。隣と向かいが 1、斜め向かいが 0.5、それ以外は 0 */
export function closeness(no1, no2) {
  const dr = Math.abs(rowOf(no1) - rowOf(no2));
  const ds = Math.abs(sideOf(no1) - sideOf(no2));
  if (dr + ds === 1) return 1;
  return dr === 1 && ds === 1 ? 0.5 : 0;
}

/**
 * 隣り合わせたくない度合い。人数の少ない会社・所属ほど重くする
 * （多数派どうしは隣になるしかないので、少数派が固まらないことを優先する）
 */
function similarityIn(list) {
  const count = (key) => list.reduce((m, p) => m.set(p[key], (m.get(p[key]) ?? 0) + 1), new Map());
  const company = count('company');
  const dept = count('dept');
  return (p, q) => (p.company === q.company ? (list.length / company.get(p.company)) ** 2 : 0)
    + (p.dept === q.dept ? (list.length / dept.get(p.dept)) ** 2 : 0);
}

function arrangeTable(table, locked, free, rng) {
  const taken = new Set(locked.map((p) => parseSeat(p.seat).no));
  const open = [];
  for (let no = 1; open.length < free.length; no++) if (!taken.has(no)) open.push(no);
  const nos = [...locked.map((p) => parseSeat(p.seat).no), ...open];
  const near = nos.map((x) => nos.map((y) => (x === y ? 0 : closeness(x, y))));
  // 端の席は隣が少ない。席ごとの近さの合計で割って、端にいつも同じ所属が来るのを防ぐ
  const degree = near.map((r) => r.reduce((s, v) => s + v, 0) || 1);
  const weight = near.map((r, i) => r.map((v, j) => v / degree[i] + v / degree[j]));
  const L = locked.length;
  const similarity = similarityIn([...locked, ...free]);

  let best = null;
  for (let trial = 0; trial < 10; trial++) {
    const who = [...locked, ...shuffle(free, rng)];
    const at = (i, p, skip) => {
      let s = 0;
      for (let k = 0; k < who.length; k++) if (k !== i && k !== skip) s += weight[i][k] * similarity(p, who[k]);
      return s;
    };
    for (let improved = true; improved;) {
      improved = false;
      const pairs = [];
      for (let i = L; i < who.length; i++) for (let j = i + 1; j < who.length; j++) pairs.push([i, j]);
      for (const [i, j] of shuffle(pairs, rng)) {
        const before = at(i, who[i], j) + at(j, who[j], i);
        const after = at(i, who[j], j) + at(j, who[i], i);
        if (after < before - 1e-9) { [who[i], who[j]] = [who[j], who[i]]; improved = true; }
      }
    }
    let cost = 0;
    for (let i = 0; i < who.length; i++) cost += at(i, who[i], -1) / 2;
    if (!best || cost < best.cost - 1e-9) best = { cost, who };
  }
  return new Map(best.who.map((p, i) => [p.id, seatId(table, nos[i])]));
}

/** 出席者全員の席割りを 1 つ作る。seat が入っている人はそのまま。戻り値は id → 席 */
export function planSeats(people, rng = Math.random) {
  const list = present(people);
  let split = null;
  for (const sizes of tableSizes(people)) {
    const s = splitTables(list, sizes, rng);
    if (!split || s.cost < split.cost - 1e-9) split = s;
  }
  const lockedAt = (t) => list.filter((p) => p.seat && parseSeat(p.seat).table === t);
  return new Map([
    ...arrangeTable('A', lockedAt('A'), split.a, rng),
    ...arrangeTable('B', lockedAt('B'), split.b, rng),
  ]);
}

/** くじを引く。その人の席を返す */
export function drawSeat(people, id, rng = Math.random) {
  return planSeats(people, rng).get(id);
}

/**
 * VIP の初期位置。テーブルに分散させ、奥から 2 列目と手前から 2 列目に、対角になるように置く。
 * A と B は左右を逆にする（人数の少ないテーブルで空く右手前の席が、VIP の隣に来ないように）。
 */
export function placeVips(people) {
  const vips = people.filter((p) => p.vip);
  if (!vips.length) return new Map();
  const half = Math.ceil(vips.length / 2);
  let best = null;
  // 先頭の VIP は A に固定し、残りの分け方をすべて試す
  const search = (i, a) => {
    if (a.length > half) return;
    if (i === vips.length) {
      if (a.length < Math.floor(vips.length / 2)) return;
      const set = new Set(a);
      const cost = balanceCost(vips, (p) => set.has(p), a.length);
      if (!best || cost < best.cost - 1e-9) best = { cost, a, b: vips.filter((p) => !set.has(p)) };
      return;
    }
    search(i + 1, [...a, vips[i]]);
    search(i + 1, a);
  };
  if (vips.length <= 12) search(1, [vips[0]]);
  else best = { a: vips.slice(0, half), b: vips.slice(half) };
  const far = 1; // 奥から 2 列目
  const near = BASE_ROWS - 2; // 手前から 2 列目
  const diagonal = { A: [[far, 0], [near, 1]], B: [[far, 1], [near, 0]] };
  // どちらのテーブルも、名簿で先に出てくる所属の人を奥にする
  const depts = [...new Set(vips.map((p) => p.dept))];
  const out = new Map();
  for (const [t, list] of [['A', best.a], ['B', best.b]]) {
    const first = diagonal[t].map(([row, side]) => row * 2 + side + 1);
    const rest = Array.from({ length: PER_TABLE }, (_, i) => i + 1).filter((no) => !first.includes(no))
      .sort((x, y) => Math.abs(rowOf(x) - 3) - Math.abs(rowOf(y) - 3) || x - y);
    const nos = [...first, ...rest];
    [...list].sort((p, q) => depts.indexOf(p.dept) - depts.indexOf(q.dept)).forEach((p, i) => out.set(p.id, seatId(t, nos[i])));
  }
  return out;
}
