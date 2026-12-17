import test from 'node:test';
import assert from 'node:assert/strict';
import { BASE_SEATS, closeness, parseSeat, planSeats, seatId } from '../docs/js/seating.js';
import * as S from '../docs/js/state.js';
import { idOf, newToken, seal, unseal } from '../docs/js/seal.js';
import { makePlan, sealAll } from '../tools/make-invites.mjs';
import { parseEvent, parseRoster } from '../tools/source.mjs';

// 実際と同じ人数構成のダミー名簿
const line = (company, dept, names) => names.map((n) => `${company}　${dept}　${n}`);
const ROSTER = [
  '甲社　総務(VIP)　甲総V', ...line('甲社', '総務', ['甲総1', '甲総2', '甲総3', '甲総4']),
  '甲社　テニス(VIP)　甲テV1', '甲社　テニス(VIP)　甲テV2', ...line('甲社', 'テニス', Array.from({ length: 14 }, (_, i) => `甲テ${i + 1}`)),
  '乙社　総務(VIP)　乙総V', ...line('乙社', '総務', ['乙総1']), ...line('乙社', 'テニス', ['乙テ1', '乙テ2', '乙テ3', '乙テ4']),
].join('\n');

function seeded(seed) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const shuffled = (list, rng) => list.map((v) => [rng(), v]).sort((a, b) => a[0] - b[0]).map(([, v]) => v);
const roster = () => parseRoster(ROSTER).people;
const plan = (seed = 1) => makePlan(roster(), null, { rng: seeded(seed) });
/** 受付の画面が持つ名簿（招待状と同じ席が入っている） */
const make = (seed = 1) => S.createPeople(plan(seed).people);
const count = (people, t, f) => people.filter((p) => p.seat && p.seat[0] === t && f(p)).length;
const uniqueSeats = (people) => {
  const seats = people.filter((p) => p.seat).map((p) => p.seat);
  assert.equal(new Set(seats).size, seats.length);
};
const gap = (people, f) => Math.abs(count(people, 'A', f) - count(people, 'B', f));

test('名簿を読む：全角空白、VIP、席の指定、読めない行', () => {
  const { people, errors } = parseRoster('甲社　総務(VIP)　山田\n\n甲社, テニス（VIP a3）, 鈴木 一郎\n乙社　佐藤');
  assert.deepEqual(people, [
    { company: '甲社', dept: '総務', name: '山田', vip: true, wish: null },
    { company: '甲社', dept: 'テニス', name: '鈴木 一郎', vip: true, wish: 'A3' },
  ]);
  assert.equal(errors.length, 1);
  assert.match(errors[0], /^4 行目/);
  assert.equal(parseRoster('甲　乙(VIP A7)　丙\n甲　乙(VIP A7)　丁\n甲　乙(VIP B14)　戊\n甲　乙　丙').errors.length, 3);
});

test('席は通し番号：A1〜A14 と B15〜B28。手前に足した席も番号が重ならない', () => {
  assert.deepEqual([BASE_SEATS.length, BASE_SEATS[0], BASE_SEATS[13], BASE_SEATS[14], BASE_SEATS[27]], [28, 'A1', 'A14', 'B15', 'B28']);
  const numbers = [];
  for (const t of ['A', 'B']) {
    for (let no = 1; no <= 20; no++) {
      const seat = parseSeat(seatId(t, no));
      assert.deepEqual([seat.table, seat.no], [t, no]);
      numbers.push(Number(seat.label));
    }
  }
  assert.deepEqual(numbers.sort((a, b) => a - b), Array.from({ length: 40 }, (_, i) => i + 1));
  assert.equal(S.describeSeat('B18'), '奥から 2 列目の右側');
});

test('役職で呼ぶ人には「様」「さん」も所属も付けない', () => {
  const [chair, member] = parseRoster('甲社　会長(VIP A3)　山田会長\n甲社　総務　佐藤').people;
  assert.deepEqual([S.call(chair, ' 様'), S.groupText(chair)], ['山田会長', '甲社']);
  assert.deepEqual([S.call(member, ' 様'), S.groupText(member)], ['佐藤 様', '甲社 総務']);
});

test('会の内容を読む：空欄は載らず、ご挨拶は複数行、読めない日付は止める', () => {
  const { event, errors } = parseEvent('# メモ\n会の名前：懇親会\n日付：2026/12/5\n会場：\nくじを引ける日時：2026-12-05 17:30\nご挨拶：\n1 行目\n\n受付で会いましょう');
  assert.deepEqual(errors, []);
  assert.deepEqual(event, { title: '懇親会', date: '2026-12-05', drawFrom: '2026-12-05T17:30:00+09:00', message: '1 行目\n\n受付で会いましょう' });
  assert.equal(parseEvent('会の名前：x\n日付：2026-02-30').errors.length, 1);
  assert.equal(parseEvent('日付：').errors.length, 1);
  const long = parseEvent('会の名前：2026年度｜慰労会').event;
  assert.deepEqual([long.title, long.titleLines], ['2026年度慰労会', ['2026年度', '慰労会']]);
});

test('くじを引ける日時が「受付」なら、日付と受付の時刻に合わせる。未定なら引けないまま', () => {
  const from = (lines) => parseEvent(`会の名前：x\nくじを引ける日時：受付\n${lines}`);
  assert.equal(from('日付：2026-12-25\n受付：18:00').event.drawFrom, '2026-12-25T18:00:00+09:00');
  assert.equal(from('日付：2026-12-25\n受付：9：30〜').event.drawFrom, '2026-12-25T09:30:00+09:00');
  assert.equal(from('日付：2026-12-25\n受付：').event.drawFrom, 'doors');
  assert.equal(from('日付：\n受付：18:00').event.drawFrom, 'doors');
  assert.equal(from('日付：2026-12-25\n受付：夕方').errors.length, 1);
});

test('招待状の席：VIP は 2 人ずつ分かれ、会社・所属の人数差は 1 人以内、総務どうし・乙社どうしはほぼ隣り合わない', () => {
  let pairs = 0;
  for (let seed = 1; seed <= 60; seed++) {
    const { people } = plan(seed);
    uniqueSeats(people);
    assert.equal(people.length, 27);
    const vips = people.filter((p) => p.vip);
    for (const t of ['A', 'B']) {
      assert.equal(count(vips, t, () => true), 2);
      assert.equal(count(vips, t, (p) => p.dept === '総務'), 1);
    }
    assert.deepEqual(vips.map((p) => p.seat).sort(), ['A12', 'A3', 'B18', 'B25']);
    for (const c of ['甲社', '乙社']) for (const d of ['総務', 'テニス']) assert.ok(gap(people, (p) => p.company === c && p.dept === d) <= 1, `${c}${d} seed ${seed}`);
    assert.ok(gap(people, () => true) <= 1);
    for (const key of [(p) => p.dept === '総務', (p) => p.company === '乙社']) {
      const list = people.filter(key).map((p) => parseSeat(p.seat));
      list.forEach((x, i) => list.slice(i + 1).forEach((y) => { if (x.table === y.table && closeness(x.no, y.no) === 1) pairs++; }));
    }
  }
  assert.ok(pairs <= 2, `${pairs} 組`);
});

test('作り直しても、前の人のリンクと席は変わらない。増えた人だけ新しく決まる', () => {
  const first = plan(1);
  const more = [...roster().filter((p) => p.name !== '甲テ3'), ...parseRoster('乙社　テニス　乙テ5\n乙社　総務　乙総2').people];
  const second = makePlan(more, first, { rng: seeded(99) });
  uniqueSeats(second.people);
  assert.equal(second.reception, first.reception);
  assert.deepEqual(second.changed, []);
  for (const p of second.people) {
    const old = first.people.find((x) => x.name === p.name);
    if (old) assert.deepEqual([p.token, p.seat], [old.token, old.seat]);
    else assert.ok(p.seat && p.token);
  }
});

test('--redraw は席だけ引き直し、リンクと VIP の席は残す', () => {
  const first = plan(1);
  const second = makePlan(roster(), first, { redraw: true, rng: seeded(42) });
  uniqueSeats(second.people);
  assert.deepEqual(second.people.map((p) => p.token), first.people.map((p) => p.token));
  assert.ok(second.changed.length > 10);
  assert.ok(second.changed.every((p) => !p.vip));
});

test('VIP の席を指定すると、そこにいた人だけが別の席に移る', () => {
  const first = plan(1);
  const sitting = first.people.find((p) => p.seat === 'A1');
  const second = makePlan(roster().map((p) => (p.name === '甲総V' ? { ...p, wish: 'A1' } : p)), first, { rng: seeded(3) });
  uniqueSeats(second.people);
  assert.equal(second.people.find((p) => p.name === '甲総V').seat, 'A1');
  assert.deepEqual(second.changed.map((p) => p.name).sort(), ['甲総V', sitting.name].sort());
});

test('全員の席を出す日時：「開始」なら日付と開始の時刻。決めたときだけ、全員の招待状に全員の席が入る', async () => {
  const at = (lines) => parseEvent(`会の名前：x\n全員の席を出す日時：${lines}`);
  assert.equal(at('開始\n日付：2026-12-25\n開始：19:00').event.openFrom, '2026-12-25T19:00:00+09:00');
  assert.equal(at('2026-12-25 9:30').event.openFrom, '2026-12-25T09:30:00+09:00');
  assert.equal(at('').event.openFrom, undefined);
  assert.equal(at('開始\n日付：2026-12-25').errors.length, 1);
  assert.equal(at('夕方').errors.length, 1);

  const p = plan(1);
  const open = async (event, person) => unseal(person.token, (await sealAll(p, event)).invites[await idOf(person.token)]);
  for (const person of [p.people.find((x) => x.vip), p.people.find((x) => !x.vip)]) {
    assert.equal((await open({ title: 'x' }, person)).seats, undefined);
    const { seats } = await open({ title: 'x', openFrom: '2026-12-25T19:00:00+09:00' }, person);
    assert.equal(Object.keys(seats).length, 27);
    for (const x of p.people) assert.equal(seats[x.seat].join(''), S.call(x, 'さん'));
  }
});

test('招待状は本人のリンクでだけ開け、公開ファイルに名前が残らない', async () => {
  const p = plan(1);
  const { invites, reception } = await sealAll(p, { title: '懇親会', drawFrom: 'doors', drawNote: 'くじ引きです' });
  assert.equal(Object.keys(invites).length, 27);
  for (const person of p.people) {
    const mine = await unseal(person.token, invites[await idOf(person.token)]);
    assert.deepEqual([mine.me.name, mine.me.seat, mine.rows, mine.event.title], [person.name, person.seat, 7, '懇親会']);
    assert.deepEqual([mine.event.drawFrom, mine.event.drawNote], person.vip ? [undefined, undefined] : ['doors', 'くじ引きです']);
  }
  const [a, b] = p.people;
  assert.equal(await unseal(a.token, invites[await idOf(b.token)]), null);
  assert.equal(await unseal(a.token, reception), null);
  assert.equal((await unseal(p.reception, reception)).people.length, 27);
  assert.ok(!/[甲乙]/.test(JSON.stringify({ invites, reception })));
  assert.equal(new Set(p.people.map((x) => x.token)).size, 27);
  assert.match(newToken(), /^[\w-]{22}$/);
  assert.deepEqual(await unseal('x', await seal('x', { v: 1 })), { v: 1 });
});

test('受付で名前を押した順番に関係なく、招待状と同じ席が出る', () => {
  const rng = seeded(4);
  const people = make(7);
  const seats = people.map((p) => p.seat);
  assert.equal(S.ballsLeft(people), 23);
  for (const p of shuffled(people, rng)) S.receive(people, p.id, rng);
  assert.deepEqual(people.map((p) => p.seat), seats);
  assert.equal(S.arrived(people).length, 27);
  assert.equal(S.ballsLeft(people), 0);
});

test('当日に欠席と追加が出ても、来た人の席は重ならず、ほかの人の席は変わらない', () => {
  for (let seed = 1; seed <= 30; seed++) {
    const rng = seeded(seed * 13);
    const people = make(seed);
    const order = shuffled(people, rng);
    const kept = order.slice(3).map((p) => [p.id, p.seat]);
    order.slice(3, 12).forEach((p) => S.receive(people, p.id, rng));
    order.slice(0, 3).forEach((p) => S.setAbsent(people, p.id, true, rng));
    for (const name of ['追加1', '追加2']) S.addPerson(people, { company: '乙社', dept: '総務', name });
    for (const p of shuffled(S.expected(people), rng)) S.receive(people, p.id, rng);
    uniqueSeats(people);
    assert.equal(S.arrived(people).length, 26);
    assert.deepEqual(kept.map(([id]) => [id, S.find(people, id).seat]), kept);
  }
});

test('28 人を超えても席が足りる', () => {
  const rng = seeded(3);
  const people = make();
  for (let i = 0; i < 4; i++) S.addPerson(people, { company: '甲社', dept: 'テニス', name: `追加${i}` });
  assert.equal(planSeats(people, rng).size, 31);
  for (const p of people) S.receive(people, p.id, rng);
  uniqueSeats(people);
});

test('取り消すと招待状の席は残り、当日追加の人の席は空く', () => {
  const rng = seeded(5);
  const people = make();
  const guest = people.find((p) => !p.vip);
  const extra = S.addPerson(people, { company: '乙社', dept: '総務', name: '追加' });
  const home = guest.seat;
  S.receive(people, guest.id, rng); S.receive(people, extra.id, rng);
  assert.ok(extra.seat);
  S.undo(people, guest.id); S.undo(people, extra.id);
  assert.deepEqual([guest.seat, extra.seat, S.arrived(people).length], [home, null, 0]);
});

test('席の移動は入れ替えになり、やり直した後も移した先が残る', () => {
  const rng = seeded(8);
  const people = make();
  const [p1, p2] = people;
  const [a, b] = [p1.seat, p2.seat];
  S.moveTo(people, p1.id, b);
  assert.deepEqual([p1.seat, p2.seat], [b, a]);
  for (const p of people) S.receive(people, p.id, rng);
  S.resetDraw(people);
  assert.deepEqual([p1.seat, p2.seat, S.arrived(people).length], [b, a, 0]);
});

test('欠席から戻ったとき、席が空いていれば元の席、渡っていれば別の席になる', () => {
  const rng = seeded(9);
  const people = make();
  const p = people.find((x) => !x.vip);
  const home = p.seat;
  S.setAbsent(people, p.id, true, rng);
  assert.equal(p.seat, null);
  S.setAbsent(people, p.id, false, rng);
  assert.equal(p.seat, home);
  S.setAbsent(people, p.id, true, rng);
  S.moveTo(people, people.find((x) => x.vip).id, home);
  S.setAbsent(people, p.id, false, rng);
  assert.ok(p.seat && p.seat !== home);
  uniqueSeats(people);
});
