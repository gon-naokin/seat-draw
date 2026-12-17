// 招待状。リンクの # より後ろにある鍵で自分の招待状だけを開き、くじを引くと席が出る。

import { parseSeat } from './seating.js';
import { call, describeSeat } from './state.js';
import { idOf, unseal } from './seal.js';
import { $, FRIENDS, calm, cheer, el, fillBalls } from './ui.js';
import { serve, setCheers } from './cheers.js';
import { setSeatMap, setWaitingRoom } from './seatmap.js';

const BALLS = 12;
const token = location.hash.slice(1);
let store = null; // この招待状でくじを引いたかどうかの記録先
let invite = null;
let opening = 0;  // くじが開く時刻を待つタイマー
let ticking = 0;  // カウントダウンの表示
let waiting = null; // 待っている間の座席表

const drawn = () => { try { return localStorage.getItem(store) === '1'; } catch { return false; } };
const setDrawn = () => { try { localStorage.setItem(store, '1'); } catch { /* 覚えられなくても、もう一度引けば同じ席が出る */ } };

function closed(title, text) {
  $('#closed-title').textContent = title;
  $('#closed-text').textContent = text;
  $('#closed').hidden = false;
}

const dayText = (iso) => new Intl.DateTimeFormat('ja-JP', { year: 'numeric', month: 'long', day: 'numeric', weekday: 'short', timeZone: 'UTC' })
  .format(new Date(`${iso}T00:00:00Z`));

function daysUntil(iso) {
  const now = new Date();
  return Math.round((Date.parse(`${iso}T00:00:00Z`) - Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())) / 86400000);
}

function showCard() {
  const { event, me } = invite;
  document.title = `${event.title}　招待状`;
  $('#to').textContent = call(me, ' 様');
  $('#title').textContent = (event.titleLines ?? [event.title]).join('\n');
  if (event.date) {
    $('#day').textContent = dayText(event.date);
    const n = daysUntil(event.date);
    $('#until').textContent = n > 0 ? `あと ${n} 日` : n === 0 ? '本日です' : '';
  }
  $('#message').textContent = event.message ?? '';
  $('#draw-note').textContent = event.drawNote ?? '';
  $('#greeting').hidden = !(event.message || event.drawNote);

  const facts = [
    ['日付', event.date && dayText(event.date)],
    ['受付', event.doors],
    ['開始', event.start],
    ['終了', event.end],
    ['会場', event.venue],
    ['住所', event.address],
    ['お席', me.vip && `${me.seat}（${parseSeat(me.seat).table}テーブル）\n${describeSeat(me.seat)}`], // 席が決まっている人だけ、はじめから載せる
    ['会費', event.fee],
    ['連絡先', event.contact],
  ].filter(([, v]) => v);
  $('#facts').replaceChildren(...facts.flatMap(([k, v]) => [el('dt', { textContent: k }), el('dd', { textContent: v })]));
  const place = [event.venue, event.address].filter(Boolean).join(' ');
  $('#map').hidden = !(event.map || place);
  $('#map').href = event.map ?? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(place)}`;
  $('#info').hidden = !facts.length;

  $('#card').hidden = false;
  showLottery();
  fadeIn();
}

/** くじが開くまでの残り時間。1 日以上あれば分まで。最後の 10 秒は数字だけを大きく出す */
function countdown(until) {
  const show = () => {
    const s = Math.max(0, Math.ceil((until - Date.now()) / 1000));
    const last = s <= 10;
    const parts = [[Math.floor(s / 86400), '日'], [Math.floor(s / 3600) % 24, '時間'], [Math.floor(s / 60) % 60, '分'], [s % 60, '秒']];
    const from = last ? 3 : parts.findIndex(([n], i) => n > 0 || i === 3);
    $('#countdown').classList.toggle('last', last);
    $('#countdown').replaceChildren(...(last ? [] : [el('span', { textContent: 'あと' })]),
      ...parts.slice(from, from ? 4 : 3).flatMap(([n, unit]) => [el('b', { textContent: n }), ...(last ? [] : [el('span', { textContent: unit })])]));
  };
  show();
  ticking = setInterval(show, 1000);
}

/** まだ引けない間の画面 */
function showWaiting(text, until = null) {
  $('#early-text').textContent = text;
  $('#countdown').hidden = !until;
  if (until) countdown(until);
  if (waiting) return;
  $('#waiting-tip').textContent = 'あなたのお席は、このどこか。\n席を押すと、キャラクターが座りに行きます';
  waiting = setWaitingRoom($('#waiting'), {
    rows: invite.rows,
    imgs: FRIENDS.slice(0, 5),
    onTap: (seat) => { $('#waiting-tip').textContent = `${seat}\n${whereIs(seat)}`; },
  });
}

/** 席の場所をことばで */
const whereIs = (seat) => `${parseSeat(seat).table}テーブル　${describeSeat(seat)}`;

function showLottery() {
  const { event, me } = invite;
  const part = (id) => {
    ['pick', 'early', 'seat'].forEach((k) => { $(`#${k}`).hidden = k !== id; });
    if (id !== 'early') { waiting?.stop(); waiting = null; }
  };
  clearInterval(ticking);
  if (me.vip || drawn()) { part('seat'); showSeat(); return; } // VIP は席が決まっているので、くじは出さない

  clearTimeout(opening);
  if (event.drawFrom === 'doors') { // 日付か受付の時刻がまだ決まっていない
    showWaiting('当日の受付から引けます');
    part('early');
    return;
  }
  const wait = event.drawFrom ? Date.parse(event.drawFrom) - Date.now() : 0;
  if (wait > 0) {
    const from = new Intl.DateTimeFormat('ja-JP', { month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Tokyo' })
      .format(new Date(event.drawFrom));
    showWaiting(`${from} から引けます`, Date.parse(event.drawFrom));
    part('early');
    opening = setTimeout(refresh, Math.min(wait + 500, 2 ** 31 - 1));
    return;
  }
  fillBalls($('#balls'), BALLS, pick);
  part('pick');
}

async function pick(ball) {
  const box = $('#lottery');
  if (box.classList.contains('opening')) return;
  box.classList.add('opening');
  setDrawn();
  await serve(ball, { layer: document.body, cover: reveal, target: () => $('#seat-no') });
}

function reveal() {
  $('#lottery').classList.remove('opening');
  $('#pick').hidden = true;
  $('#seat').hidden = false;
  $('#lottery').scrollIntoView({ block: 'start', behavior: 'instant' });
  showSeat(true);
}

/** 画面に入ってきたときに 1 回だけ呼ぶ */
function whenSeen(node, threshold, run) {
  const io = new IntersectionObserver((entries) => {
    if (!entries.some((e) => e.isIntersecting)) return;
    io.disconnect();
    run();
  }, { threshold });
  io.observe(node);
}

/** 読み進めると、次の段落や線が浮かび上がる */
function fadeIn() {
  document.querySelectorAll('.greeting p, .info h2, .info dl, .info .map, .wave').forEach((node) => {
    node.classList.add('rise');
    whenSeen(node, 0.15, () => node.classList.add('seen'));
  });
}

/** 全員の席を出してよい時刻になったら 1 回だけ呼ぶ。それまでは、いつ出るかを書いておく */
function whenOpen(run) {
  const { event, seats } = invite;
  if (!seats) return;
  const at = Date.parse(event.openFrom);
  const time = new Intl.DateTimeFormat('ja-JP', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Tokyo' }).format(at);
  $('#seat-open').textContent = `${time} から、みなさんのお名前も出ます`;
  let timer = 0;
  let open = false;
  const check = () => {
    if (open) return;
    clearTimeout(timer);
    const wait = at - Date.now();
    if (wait > 0) { timer = setTimeout(check, Math.min(wait + 200, 2 ** 31 - 1)); return; }
    open = true;
    run(seats);
  };
  check();
  // 画面を閉じている間はタイマーが止まることがあるので、戻ってきたときにも確かめる
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') check(); });
}

let seatShown = false;
/** served は、くじを引いた直後かどうか */
function showSeat(served = false) {
  if (seatShown) return;
  seatShown = true;
  const { me, rows } = invite;
  $('#seat-name').textContent = `${call(me, ' 様')}のお席`;
  $('#seat-no').textContent = me.seat;
  $('#seat-where').textContent = whereIs(me.seat);

  const cheers = setCheers($('#cheers'));
  if (served) cheers.arrive(); else whenSeen($('#cheers'), 0.5, cheers.play);

  const map = setSeatMap($('#seat-map'), { rows, seat: me.seat, name: call(me, 'さん').replace(' ', ''), img: cheer() });
  let named = null; // 全員の席を出したあとの、席 → [名前, 敬称か役職]
  const who = (seat) => (seat === me.seat ? 'あなたの席' : named?.[seat]?.join('') ?? '');
  const tip = (seat) => { $('#seat-tip').textContent = `${[seat, who(seat)].filter(Boolean).join('　')}\n${whereIs(seat)}`; };
  const label = (zoomed) => { $('#seat-zoom').textContent = zoomed ? '全体を見る' : '席のまわりを見る'; };
  tip(me.seat);
  map.onTap(tip);
  $('#seat-zoom').onclick = () => label(map.toggle());
  whenSeen($('#seat-map'), 0.45, map.play);
  whenOpen((seats) => {
    named = seats;
    map.names(seats);
    $('#seat-open').textContent = '席を押すと、お名前と場所が出ます';
  });

  $('#myseat b').textContent = me.seat;
  // 席の画面が見えていないときだけ、下に「あなたの席」を出す
  new IntersectionObserver(([e]) => { $('#myseat').hidden = e.isIntersecting; }).observe($('#seat'));
}

// # は招待状の鍵に使っているので、リンクで書き換えずにスクロールだけする
$('#myseat').onclick = (e) => {
  e.preventDefault();
  $('#lottery').scrollIntoView({ behavior: calm.matches ? 'auto' : 'smooth' });
};
// 表紙のキャラクターは、押すと跳ねる
document.querySelectorAll('.cover img').forEach((img) => img.addEventListener('click', () => {
  if (calm.matches) return;
  img.animate([{ translate: '0 0' }, { translate: '0 -26px', rotate: '-8deg', offset: 0.3 }, { translate: '0 0', rotate: '6deg', offset: 0.6 }, { translate: '0 -8px', offset: 0.8 }, { translate: '0 0' }], { duration: 650, easing: 'ease-out' });
}));
addEventListener('hashchange', () => location.reload());

/** 自分の招待状を読む。届かなければ undefined、この鍵の招待状がなければ null */
async function fetchInvite() {
  try {
    const res = await fetch('data/invites.json', { cache: 'no-cache' });
    if (!res.ok) return undefined;
    const all = await res.json();
    const id = await idOf(token);
    return all[id] ? await unseal(token, all[id]) : null;
  } catch {
    return undefined;
  }
}

/** 開いたままにしていた招待状を、くじを引く前に最新にする（直前の欠席で席が変わることがある） */
async function refresh() {
  if (!invite || invite.me.vip || drawn() || $('#lottery').classList.contains('opening')) return;
  const latest = await fetchInvite();
  if (drawn() || $('#lottery').classList.contains('opening')) return; // 読んでいる間に引いた
  if (latest) invite = latest;
  showCard();
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') refresh(); });

async function start() {
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
  if (!token) { closed('招待状', 'お手元の QR コードか、届いたリンクから開いてください。'); return; }
  invite = await fetchInvite();
  if (invite === undefined) {
    closed('読み込めませんでした', '電波のよいところで、もう一度開いてください。');
    return;
  }
  if (!invite) { closed('招待状が見つかりません', 'リンクが途中で切れているかもしれません。QR コードをもう一度読み取るか、幹事にご連絡ください。'); return; }
  store = `seat-draw:drawn:${await idOf(token)}`;
  showCard();
}

start();
