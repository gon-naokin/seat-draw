// 受付の状態を変える処理。画面には触らない（people の配列を直接書き換える）。

import { drawSeat, parseSeat, rowOf, sideOf } from './seating.js';

/** 名簿から参加者を作る。席は招待状と同じもの（home）が最初から入っている */
export function createPeople(list) {
  return list.map((r, i) => ({
    id: `p${i + 1}`, company: r.company, dept: r.dept, name: r.name, vip: !!r.vip,
    absent: false, seat: r.seat ?? null, home: r.seat ?? null, arrivedAt: null,
  }));
}

/** 「山田会長」のように、名前に役職（所属の欄と同じ言葉）が付いている人 */
export const isTitled = (p) => p.name.endsWith(p.dept);
/** 呼び方。役職で呼ぶ人には「様」「さん」を付けない */
export const call = (p, honorific) => (isTitled(p) ? p.name : p.name + honorific);
/** 会社と所属。役職が名前に入っている人は会社だけ */
export const groupText = (p) => (isTitled(p) ? p.company : `${p.company} ${p.dept}`);

export const find = (people, id) => people.find((p) => p.id === id);
export const at = (people, seat) => people.find((p) => p.seat === seat);
export const expected = (people) => people.filter((p) => !p.absent);
export const arrived = (people) => people.filter((p) => p.arrivedAt);
/** 受付で引けるくじの残り */
export const ballsLeft = (people) => expected(people).filter((p) => !p.vip && !p.arrivedAt).length;

/** 受付する。席が決まっていない人（当日の追加など）は、ここでくじを引く。戻り値は席 */
export function receive(people, id, rng, now = Date.now()) {
  const p = find(people, id);
  if (p.arrivedAt) return p.seat;
  p.absent = false;
  if (!p.seat) p.seat = drawSeat(people, id, rng);
  p.arrivedAt = now;
  return p.seat;
}

/** 受付を取り消す。招待状の席は残り、当日くじを引いた人の席は空く */
export function undo(people, id) {
  const p = find(people, id);
  p.arrivedAt = null;
  p.seat = p.home;
}

export function setAbsent(people, id, absent, rng) {
  const p = find(people, id);
  if (p.absent === absent) return;
  p.absent = absent;
  p.arrivedAt = null;
  p.seat = null;
  if (!absent && p.home) {
    p.seat = p.home && !at(people, p.home) ? p.home : drawSeat(people, id, rng);
    p.home = p.seat;
  }
}

/** 当日の追加。まだ席は決まっていない状態で名簿に入る */
export function addPerson(people, { company, dept, name }) {
  const no = Math.max(0, ...people.map((p) => Number(p.id.slice(1)))) + 1;
  const p = { id: `p${no}`, company, dept, name, vip: false, absent: false, seat: null, home: null, arrivedAt: null };
  people.push(p);
  return p;
}

/** 席を移す。相手がいれば入れ替える */
export function moveTo(people, id, seat) {
  const p = find(people, id);
  const other = at(people, seat);
  if (!p.seat || other === p) return;
  if (other) other.seat = p.seat;
  p.seat = seat;
  for (const x of [p, other]) if (x?.home) x.home = x.seat;
}

/** 受付を最初からやり直す。出欠と招待状の席はそのまま */
export function resetDraw(people) {
  for (const p of people) {
    p.arrivedAt = null;
    p.seat = p.absent ? null : p.home;
  }
}

/** 席の場所をことばで */
export function describeSeat(seat) {
  const { no } = parseSeat(seat);
  return `奥から ${rowOf(no) + 1} 列目の${sideOf(no) ? '右' : '左'}側`;
}

/** テーブルごとの人数の内訳（席が決まった人だけ） */
export function breakdown(people) {
  const rows = new Map();
  for (const p of expected(people)) {
    const key = `${p.company}　${p.dept}`;
    const row = rows.get(key) ?? { label: key, A: 0, B: 0, waiting: 0 };
    if (p.seat) row[parseSeat(p.seat).table]++;
    else row.waiting++;
    rows.set(key, row);
  }
  return [...rows.values()];
}

/** 貼り付け用の座席表 */
export function seatListText(people) {
  const full = (p) => `${p.name}（${groupText(p)}）`;
  const lines = [];
  for (const t of ['A', 'B']) {
    lines.push(`【${t}テーブル】`);
    expected(people).filter((p) => p.seat && parseSeat(p.seat).table === t)
      .sort((x, y) => parseSeat(x.seat).no - parseSeat(y.seat).no)
      .forEach((p) => lines.push(`${p.seat} ${full(p)}${p.arrivedAt ? '' : ' 未着'}`));
    lines.push('');
  }
  const waiting = expected(people).filter((p) => !p.seat);
  if (waiting.length) lines.push(`【席が未定】${waiting.map((p) => p.name).join('、')}`);
  const absent = people.filter((p) => p.absent);
  if (absent.length) lines.push(`【欠席】${absent.map((p) => p.name).join('、')}`);
  return lines.join('\n').trim();
}
