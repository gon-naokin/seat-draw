// 1 人ずつの招待状を作る。名簿か会の内容を直したら、もう一度実行して公開し直す。
//
//   node seat-draw/tools/make-invites.mjs            … 招待状を作る。前に配ったリンクと席はそのまま
//   node seat-draw/tools/make-invites.mjs --redraw   … VIP 以外の席をくじ引きし直す（リンクはそのまま）
//
// 読むもの：members.local.txt（名簿）、event.local.txt（会の内容）
// 公開するもの：docs/data/invites.json と docs/data/reception.json（どちらも暗号化済み）
// 公開しないもの：invites.local.html（配布用の QR 一覧）、plan.local.json（リンクと席の控え）

import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
import { drawSeat, placeVips, planSeats, rowCount } from '../docs/js/seating.js';
import { idOf, newToken, seal } from '../docs/js/seal.js';
import { groupText, isTitled } from '../docs/js/state.js';
import { keyOf, parseEvent, parseRoster } from './source.mjs';
import { sheetHtml } from './sheet.mjs';

export const BASE_URL = 'https://gon-naokin.github.io/seat-draw/';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

const fairRandom = () => crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32;

/**
 * 全員のリンクと席を決める。前回の控えがあれば、リンクと席を引き継ぐ。
 * 戻り値の changed は、すでに決まっていた席が変わった人。
 */
export function makePlan(roster, previous = null, { redraw = false, rng = fairRandom } = {}) {
  const before = new Map((previous?.people ?? []).map((p) => [keyOf(p), p]));
  const people = roster.map(({ wish, ...p }, i) => ({ id: `p${i + 1}`, ...p, token: before.get(keyOf(p))?.token ?? newToken(), seat: null }));
  const free = (seat) => seat && !people.some((p) => p.seat === seat);
  const old = (p) => before.get(keyOf(p))?.seat;

  // 指定のある VIP → 前と同じ席の人 → 初期位置の VIP → 残り全員のくじ、の順に決める
  people.forEach((p, i) => { if (roster[i].wish) p.seat = roster[i].wish; });
  for (const p of people) if (!p.seat && (p.vip || !redraw) && free(old(p))) p.seat = old(p);
  const vips = people.filter((p) => p.vip);
  for (const [id, seat] of placeVips(vips)) {
    const p = vips.find((v) => v.id === id);
    if (!p.seat) p.seat = free(seat) ? seat : drawSeat(people, id, rng);
  }
  const plan = planSeats(people, rng);
  for (const p of people) p.seat = plan.get(p.id);

  return {
    reception: previous?.reception ?? newToken(),
    people,
    changed: people.filter((p) => old(p) && old(p) !== p.seat),
  };
}

/** 公開する 2 つのファイルの中身 */
export async function sealAll({ people, reception }, event) {
  const rows = rowCount(people);
  const invites = {};
  const { drawFrom, drawNote, ...eventForVip } = event; // VIP の招待状には、くじのことを載せない
  // 全員の席を出す日時が決まっているときだけ、席 → [名前, 敬称か役職] を全員の招待状に入れる
  const seats = event.openFrom && Object.fromEntries(people
    .map((p) => [p.seat, isTitled(p) ? [p.name.slice(0, -p.dept.length), p.dept] : [p.name, 'さん']])
    .sort(([a], [b]) => (a < b ? -1 : 1)));
  for (const p of people) {
    const { name, company, dept, vip, seat } = p;
    invites[await idOf(p.token)] = await seal(p.token, { event: vip ? eventForVip : event, rows, me: { name, company, dept, vip, seat }, ...(seats && { seats }) });
  }
  // 並び順から名簿の順番が分からないように、番号順にする
  const sorted = Object.fromEntries(Object.entries(invites).sort(([a], [b]) => (a < b ? -1 : 1)));
  const list = people.map(({ name, company, dept, vip, seat }) => ({ name, company, dept, vip, seat }));
  return { invites: sorted, reception: await seal(reception, { title: event.title, people: list }) };
}

export const inviteUrl = (base, token) => `${base}#${token}`;
export const receptionUrl = (base, token) => `${base}reception.html#${token}`;

async function main() {
  const args = process.argv.slice(2);
  const option = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : null);
  const base = option('--base') ?? BASE_URL;
  const src = option('--from') ?? ROOT; // 動作確認用に、別の場所の名簿を使えるようにする
  const read = (name) => readFile(path.join(src, name), 'utf8');

  const { people: roster, errors: e1 } = parseRoster(await read('members.local.txt'));
  const { event, errors: e2 } = parseEvent(await read('event.local.txt'));
  if (e1.length || e2.length) {
    [...e1.map((e) => `members.local.txt：${e}`), ...e2.map((e) => `event.local.txt：${e}`)].forEach((e) => console.error(e));
    console.error('何も変更していません。');
    process.exit(1);
  }
  const previous = await read('plan.local.json').then(JSON.parse, (e) => { if (e.code === 'ENOENT') return null; throw e; });
  const plan = makePlan(roster, previous, { redraw: args.includes('--redraw') });
  const { invites, reception } = await sealAll(plan, event);

  const json = (v) => `${JSON.stringify(v, null, 1)}\n`;
  await writeFile(path.join(src, 'plan.local.json'), json({ reception: plan.reception, people: plan.people }));
  await writeFile(path.join(ROOT, 'docs', 'data', 'invites.json'), json(invites));
  await writeFile(path.join(ROOT, 'docs', 'data', 'reception.json'), json(reception));
  await writeFile(path.join(src, 'invites.local.html'), sheetHtml({
    event,
    reception: receptionUrl(base, plan.reception),
    people: plan.people.map((p) => ({ vip: p.vip, seat: p.vip ? p.seat : null, name: p.name, dept: p.dept, group: groupText(p), url: inviteUrl(base, p.token) })),
  }));

  console.log(`招待状を ${plan.people.length} 人分作りました（うち VIP ${plan.people.filter((p) => p.vip).length} 人）。`);
  if (plan.changed.length) console.log(`前と席が変わった人：${plan.changed.map((p) => p.name).join('、')}`);
  const empty = [['date', '日付'], ['doors', '受付'], ['start', '開始'], ['venue', '会場']].filter(([k]) => !event[k]).map(([, n]) => n);
  if (empty.length) console.log(`まだ空欄の項目：${empty.join('、')}（event.local.txt）`);
  console.log(`QR の一覧：${path.join(src, 'invites.local.html')}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((e) => { console.error(e.message); process.exit(1); });
}
