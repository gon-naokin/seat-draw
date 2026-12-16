// 招待状。リンクの # より後ろにある鍵で自分の招待状だけを開き、くじを引くと席が出る。

import { parseSeat } from './seating.js';
import { describeSeat } from './state.js';
import { idOf, unseal } from './seal.js';
import { $, calm, cheer, confetti, el, fillBalls, openBall, renderRoom } from './ui.js';

const BALLS = 12;
const token = location.hash.slice(1);
let store = null; // この招待状でくじを引いたかどうかの記録先
let invite = null;
let opening = 0;  // くじが開く時刻を待つタイマー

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
  $('#to').textContent = `${me.name} 様`;
  $('#title').textContent = (event.titleLines ?? [event.title]).join('\n');
  if (event.date) {
    $('#day').textContent = dayText(event.date);
    const n = daysUntil(event.date);
    $('#until').textContent = n > 0 ? `あと ${n} 日` : n === 0 ? '本日です' : '';
  }
  $('#message').textContent = event.message ?? '';
  $('#greeting').hidden = !event.message;

  const facts = [
    ['日付', event.date && dayText(event.date)],
    ['受付', event.doors],
    ['開始', event.start],
    ['終了', event.end],
    ['会場', event.venue],
    ['住所', event.address],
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
}

function showLottery() {
  const { event, me } = invite;
  const part = (id) => ['pick', 'vip', 'early', 'seat'].forEach((k) => { $(`#${k}`).hidden = k !== id; });
  if (drawn()) { part('seat'); showSeat(); return; }

  clearTimeout(opening);
  if (event.drawFrom === 'doors') { // 日付か受付の時刻がまだ決まっていない
    $('#early-text').textContent = '当日の受付から引けます';
    part('early');
    return;
  }
  const wait = event.drawFrom ? Date.parse(event.drawFrom) - Date.now() : 0;
  if (wait > 0) {
    const from = new Intl.DateTimeFormat('ja-JP', { month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Tokyo' })
      .format(new Date(event.drawFrom));
    $('#early-text').textContent = `${from} から引けます`;
    part('early');
    opening = setTimeout(refresh, Math.min(wait + 500, 2 ** 31 - 1));
    return;
  }
  if (me.vip) { part('vip'); return; }
  fillBalls($('#balls'), BALLS, pick);
  part('pick');
}

async function pick(ball) {
  const box = $('#lottery');
  if (box.classList.contains('opening')) return;
  box.classList.add('opening');
  setDrawn();
  await openBall(ball, document.body);
  box.classList.remove('opening');
  reveal();
}

function reveal() {
  $('#pick').hidden = $('#vip').hidden = true;
  $('#seat').hidden = false;
  showSeat();
  $('#lottery').scrollIntoView({ block: 'start' });
  confetti($('#seat-no'), document.body);
}

function showSeat() {
  const { me, rows } = invite;
  $('#seat-img').src = cheer();
  $('#seat-name').textContent = `${me.name} 様のお席`;
  $('#seat-no').textContent = me.seat;
  $('#seat-where').textContent = `${parseSeat(me.seat).table}テーブル　${describeSeat(me.seat)}`;
  renderRoom($('#seat-room'), { people: [{ ...me, tint: 0 }], rows, me: me.seat });
  $('#myseat b').textContent = me.seat;
  // 席の画面が見えていないときだけ、下に「あなたの席」を出す
  new IntersectionObserver(([e]) => { $('#myseat').hidden = e.isIntersecting; }).observe($('#seat'));
}

$('#vip-go').onclick = () => { setDrawn(); reveal(); };
// # は招待状の鍵に使っているので、リンクで書き換えずにスクロールだけする
$('#myseat').onclick = (e) => {
  e.preventDefault();
  $('#lottery').scrollIntoView({ behavior: calm.matches ? 'auto' : 'smooth' });
};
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
  if (!invite || drawn() || $('#lottery').classList.contains('opening')) return;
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
