// 受付の画面。受付用のリンクで名簿を開き、来た人の名前を押していく。

import { parseSeat, rowCount } from './seating.js';
import * as S from './state.js';
import { unseal } from './seal.js';
import { $, calm, cheer, confetti, el, fillBalls, renderRoom } from './ui.js';
import { serve } from './cheers.js';

const STORE = 'seat-draw:v3';
const OLD_STORE = 'seat-draw:v2'; // B テーブルが B1〜B14 だったころの記録。席は使わず、受付の鍵だけ引き継ぐ

let state = load(); // { token, rev, people }
let moving = null;  // 席を移している人の id
let current = null; // くじを引いている人の id
let idle = 0;

// ---- 保存 ----

function load(key = STORE) {
  try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
}
function save() {
  try { localStorage.setItem(STORE, JSON.stringify(state)); } catch { toast('この端末に保存できません。画面を閉じないでください'); }
}
function commit() {
  save();
  render();
}

// ---- 部品 ----

function toast(text) {
  const t = $('#toast');
  t.textContent = text;
  t.hidden = false;
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => { t.hidden = true; }, 3500);
}
const companies = () => [...new Set(state.people.map((p) => p.company))];
const tintOf = (p) => companies().indexOf(p.company) % 4;

function groups() {
  const map = new Map();
  for (const p of state.people) {
    const key = `${p.company}　${p.dept}`;
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(p);
  }
  return [...map].sort(([, a], [, b]) => companies().indexOf(a[0].company) - companies().indexOf(b[0].company));
}

/** 当日の追加で選べる所属。役職で呼ぶ人だけの組は出さない */
const joinable = () => groups().filter(([, members]) => !members.every(S.isTitled));

// ---- 描画 ----

function render() {
  const { people } = state;
  const all = S.expected(people).length;
  const now = S.arrived(people).length;
  $('#count-now').textContent = now;
  $('#count-all').textContent = all;
  $('#all-here').hidden = !(all && now === all);
  $('#names-title').hidden = !$('#all-here').hidden;
  renderNames($('#names'), people.filter((p) => !p.absent), startDraw);
  renderNames($('#staff-names'), people, openSheet, true);
  const staff = document.body.dataset.view === 'staff';
  drawRoom($('#room'), { all: staff, me: moving, onSeat: staff ? seatTapped : null });
  $('#room').classList.toggle('picking', !!moving);
  renderBreakdown();
  $('#moving').hidden = !moving;
  if (moving) $('#moving p').textContent = `${S.call(S.find(people, moving), 'さん')}の移動先を押してください`;

  const select = $('#add-group');
  const chosen = select.value;
  select.replaceChildren(...joinable().map(([label], i) => el('option', { value: String(i), textContent: label })));
  if (chosen) select.value = chosen;
}

function renderNames(box, people, onTap, staff = false) {
  box.replaceChildren(...groups().map(([label, members]) => {
    const list = members.filter((p) => people.includes(p));
    if (!list.length) return null;
    const tiles = el('div', { className: 'tiles' }, ...list.map((p) => {
      const status = p.absent ? '欠席' : p.arrivedAt ? p.seat : staff && p.seat ? `${p.vip ? 'VIP ' : ''}${p.seat}` : null;
      const b = el('button', {
        className: `tile${p.arrivedAt ? ' done' : ''}${p.absent ? ' off' : ''}`,
        onclick: () => onTap(p.id),
      }, p.name, status && el('small', { textContent: status }));
      b.dataset.tint = tintOf(p);
      return b;
    }));
    return el('div', { className: 'group' }, el('h3', { textContent: label }), tiles);
  }).filter(Boolean));
}

/** 座席表。受付の画面では、まだ来ていない人の席は VIP だけ見せる（all なら全員） */
function drawRoom(box, { all = false, me = null, onSeat = null } = {}) {
  const { people } = state;
  const shown = people.filter((p) => p.seat && (all || p.vip || p.arrivedAt));
  renderRoom(box, {
    people: shown.map((p) => ({ seat: p.seat, name: p.name, dept: S.isTitled(p) ? '' : p.dept, tint: tintOf(p), waiting: !p.arrivedAt })),
    rows: rowCount(people),
    me: me && S.find(people, me).seat,
    onSeat,
    legend: [
      ...companies().map((label, i) => ({ label, tint: i % 4 })),
      ...(shown.some((p) => !p.arrivedAt) ? [{ label: 'これから来る方', dash: true }] : []),
    ],
  });
}

function renderBreakdown() {
  const rows = S.breakdown(state.people);
  const tr = (r) => el('tr', {}, el('th', { scope: 'row', textContent: r.label }), ...[r.A, r.B, r.waiting].map((n) => el('td', { textContent: n })));
  const sum = (k) => rows.reduce((s, r) => s + r[k], 0);
  $('#breakdown').replaceChildren(
    el('thead', {}, el('tr', {}, el('th'), ...['A', 'B', 'これから'].map((t) => el('th', { scope: 'col', textContent: t })))),
    el('tbody', {}, ...rows.map(tr)),
    el('tfoot', {}, tr({ label: '合計', A: sum('A'), B: sum('B'), waiting: sum('waiting') })),
  );
}

function go(view) {
  document.body.dataset.view = view;
  document.querySelectorAll('[data-go]').forEach((b) => {
    if (b.dataset.go === view) b.setAttribute('aria-current', 'page');
    else b.removeAttribute('aria-current');
  });
  moving = null;
  render();
  scrollTo(0, 0);
}

// ---- くじ ----

const draw = $('#draw');

function stage(name) {
  draw.dataset.stage = name;
  draw.classList.remove('opening');
  if (!draw.open) draw.showModal();
  draw.scrollTop = 0;
}

function startDraw(id) {
  keepAwake();
  current = id;
  const p = S.find(state.people, id);
  if (p.arrivedAt) { showResult(false); return; }
  if (p.vip) {
    $('#vip-name').textContent = S.call(p, 'さん');
    stage('vip');
    return;
  }
  $('#draw-name').textContent = S.call(p, 'さん');
  $('#has-invite').hidden = !p.seat; // 当日の追加で来た人には招待状がない
  fillBalls($('#balls'), S.ballsLeft(state.people), pick);
  stage('pick');
}

function receive() {
  S.receive(state.people, current);
  save();
}

async function pick(ball) {
  if (draw.classList.contains('opening')) return;
  draw.classList.add('opening');
  receive(); // 演出の途中で画面が閉じても結果が残るよう、先に保存する
  await serve(ball, { layer: draw, cover: () => showResult(true), target: () => $('#result-seat') });
}

function showResult(fresh) {
  const p = S.find(state.people, current);
  $('#result-name').textContent = S.call(p, 'さん');
  $('#result-seat').textContent = p.seat;
  $('#result-where').textContent = `${parseSeat(p.seat).table}テーブル　${S.describeSeat(p.seat)}`;
  $('#result-img').src = cheer();
  drawRoom($('#result-room'), { me: p.id });
  stage('result');
  render();
  if (fresh) confetti($('#result-seat'), draw);
  clearTimeout(idle);
  idle = setTimeout(() => draw.close(), 40000); // 次の方が使えるように、放っておいても受付に戻す
}

draw.addEventListener('cancel', (e) => { if (draw.classList.contains('opening')) e.preventDefault(); });
draw.addEventListener('close', () => { clearTimeout(idle); current = null; render(); });

// ---- 幹事 ----

function sheet(title, text, actions) {
  const d = $('#sheet');
  $('#sheet-title').textContent = title;
  $('#sheet-text').textContent = text;
  $('#sheet-actions').replaceChildren(
    ...actions.map(([label, run, kind]) => el('button', { textContent: label, className: kind ?? '', onclick: () => { d.close(); run(); } })),
    el('button', { textContent: 'やめる', onclick: () => d.close() }),
  );
  d.showModal();
}

function openSheet(id) {
  const { people } = state;
  const p = S.find(people, id);
  const actions = [];
  if (p.seat) actions.push(['席を移す・入れ替える', () => startMove(id)]);
  if (p.arrivedAt) actions.push(['受付を取り消す', () => { S.undo(people, id); commit(); }]);
  if (p.absent) actions.push(['出席に戻す', () => { S.setAbsent(people, id, false); commit(); }]);
  else if (!p.arrivedAt) actions.push(['欠席にする', () => { S.setAbsent(people, id, true); commit(); }]);
  const status = p.absent ? '欠席' : `${p.arrivedAt ? '受付済み' : 'まだ来ていません'}${p.seat ? `　${p.seat}` : ''}`;
  sheet(S.call(p, 'さん'), `${S.groupText(p)}${p.vip ? '（VIP）' : ''}　${status}`, actions);
}

function startMove(id) {
  moving = id;
  render();
  $('#panel-room').scrollIntoView({ behavior: calm.matches ? 'auto' : 'smooth', block: 'start' });
}

function seatTapped(seat) {
  if (moving) {
    S.moveTo(state.people, moving, seat);
    moving = null;
    commit();
    return;
  }
  const p = S.at(state.people, seat);
  if (p) openSheet(p.id);
}

$('#moving button').onclick = () => { moving = null; render(); };
document.querySelectorAll('[data-go]').forEach((b) => { b.onclick = () => go(b.dataset.go); });
document.querySelectorAll('[data-close]').forEach((b) => { b.onclick = () => b.closest('dialog').close(); });
$('#vip-go').onclick = $('#has-invite').onclick = () => { receive(); showResult(true); };

$('#add-form').onsubmit = (e) => {
  e.preventDefault();
  const name = $('#add-name').value.trim();
  if (!name) return;
  const [, [{ company, dept }]] = joinable()[Number($('#add-group').value)];
  S.addPerson(state.people, { company, dept, name });
  $('#add-name').value = '';
  commit();
  toast(`${name}さんを追加しました。受付からくじを引けます`);
};

$('#copy').onclick = async () => {
  try {
    await navigator.clipboard.writeText(S.seatListText(state.people));
    toast('座席表をコピーしました');
  } catch {
    toast('コピーできませんでした');
  }
};
$('#reset').onclick = () => sheet(
  '受付を最初からやり直す',
  `受付済みの ${S.arrived(state.people).length} 人を、まだ来ていない状態に戻します。出欠と招待状の席は残ります。`,
  // 読み直すと、招待状が作り直されていた場合に新しい席が入る
  [['やり直す', () => { S.resetDraw(state.people); save(); location.reload(); }, 'danger']],
);
$('#forget').onclick = () => sheet(
  'この端末から名簿を消す',
  '名簿と受付の記録が、この端末からすべて消えます。もう一度使うには、受付用の QR コードが必要です。',
  [['すべて消す', () => { localStorage.removeItem(STORE); localStorage.removeItem(OLD_STORE); location.reload(); }, 'danger']],
);
// ---- はじまり ----

function enter() {
  $('#gate').hidden = true;
  $('#app').hidden = false;
  go('reception');
}

async function keepAwake() {
  try {
    if (!keepAwake.lock || keepAwake.lock.released) keepAwake.lock = await navigator.wakeLock.request('screen');
  } catch { /* 対応していない端末では、端末側の自動ロックの設定に任せる */ }
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && state) keepAwake(); });
// 同じ端末の別タブで受付が進んだら合わせる
addEventListener('storage', (e) => {
  if (e.key !== STORE) return;
  state = load();
  if (state) render(); else location.reload();
});

/** 公開されている名簿を開く。届かなければ null */
async function fetchRoster(token) {
  try {
    const res = await fetch('data/reception.json', { cache: 'no-cache' });
    if (!res.ok) return null;
    const sealed = await res.json();
    return { rev: sealed.iv, roster: await unseal(token, sealed) };
  } catch {
    return null;
  }
}

async function start() {
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
  const token = location.hash.slice(1) || state?.token || load(OLD_STORE)?.token;
  // 受付が始まっていれば、招待状が作り直されていても途中経過を優先する
  if (state && state.token === token && S.arrived(state.people).length) { enter(); return; }
  const latest = token ? await fetchRoster(token) : null;
  if (latest?.roster) {
    if (state?.token !== token || state.rev !== latest.rev) {
      state = { token, rev: latest.rev, people: S.createPeople(latest.roster.people) };
      save();
    }
    enter();
  } else if (state && state.token === token) {
    enter(); // 電波がないときは、前に読んだ名簿で始める
  } else {
    $('#gate p').textContent = token && !latest
      ? '読み込めませんでした。電波のよいところで、もう一度開いてください。'
      : '受付用の QR コードから開いてください。';
    $('#gate').hidden = false;
  }
}

start();
