// ラケットの場面。
// serve … くじで選んだボールをラケットで打つ。ボールが画面いっぱいに飛んできて、その中から席番号が現れる。
// setCheers … 席番号のまわりの 4 本のラケット。くじを引かずに席を見る人には、真ん中で「こつん」と合わせる乾杯から始める。
//             ラケットを押すと、向かい側のラケットとラリーが続く。

import { ballIcon, calm, el } from './ui.js';

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const INK = '#241d53';

// 置き場所（左右・上下の端からの割合）と、傾き（どれも真ん中を向く）、フレームと袖の色
const PLACES = [
  { side: 'left', edge: 'top', y: 4, tilt: 14, frame: '#dbe84a', sleeve: '#0088cd' },
  { side: 'right', edge: 'top', y: 7, tilt: -17, frame: '#0088cd', sleeve: '#f09a7e' },
  { side: 'left', edge: 'bottom', y: 7, tilt: -18, frame: '#f09a7e', sleeve: '#f7f7f2' },
  { side: 'right', edge: 'bottom', y: 4, tilt: 15, frame: '#dbe84a', sleeve: '#332977' },
];

const lines = (from, to, step, draw) => Array.from({ length: Math.floor((to - from) / step) + 1 }, (_, i) => draw(from + i * step)).join(' ');

// ラケットを持つ手。腕は右へ伸びる（左側のものは左右を反転して使う）。reach は袖の長さ
const racketSvg = (i, { frame, sleeve }, reach = 244) => `<svg viewBox="0 0 230 172" aria-hidden="true">
  <clipPath id="face${i}"><ellipse cx="60" cy="86" rx="50" ry="41"/></clipPath>
  <g stroke="${INK}" stroke-width="6" stroke-linejoin="round" stroke-linecap="round">
    <path d="M172 66 Q200 70 216 70 L216 108 Q200 108 172 106 Z" fill="#fff"/>
    <path d="M200 60 Q222 62 ${reach} 61 L${reach} 116 Q222 116 200 113 Z" fill="${sleeve}"/>
    <ellipse cx="60" cy="86" rx="50" ry="41" fill="#fff"/>
  </g>
  <path clip-path="url(#face${i})" d="${lines(18, 104, 12, (x) => `M${x} 40 V132`)} ${lines(50, 122, 12, (y) => `M4 ${y} H116`)}" fill="none" stroke="${INK}" stroke-width="2.6"/>
  <g fill="none" stroke-linecap="round">
    <path d="M101 60 Q116 79 134 82 M101 112 Q116 93 134 90" stroke="${INK}" stroke-width="17"/>
    <ellipse class="head" cx="60" cy="86" rx="50" ry="41" stroke="${INK}" stroke-width="17"/>
    <path d="M101 60 Q116 79 134 82 M101 112 Q116 93 134 90" stroke="${frame}" stroke-width="7"/>
    <ellipse cx="60" cy="86" rx="50" ry="41" stroke="${frame}" stroke-width="7"/>
  </g>
  <g stroke="${INK}" stroke-width="5" stroke-linejoin="round" stroke-linecap="round">
    <path d="M126 77 H176 V95 H126 Z" fill="#332977"/>
    <path d="M146 104 Q146 116 160 116 L176 114 Q188 111 187 96 L186 72 Q184 60 172 60 L160 61 Z" fill="#fff"/>
    ${[139, 152, 165].map((x, k) => `<rect x="${x}" y="${64 - k}" width="15" height="${43 + k}" rx="7.5" fill="#fff"/>`).join('')}
    <path d="M141 108 Q132 103 137 96 Q141 91 150 94 L166 99 Q173 103 169 110 Q164 116 154 113 Z" fill="#fff"/>
  </g>
</svg>`;

/** ラケットを 4 本並べる。戻り値の play() で乾杯する */
export function setCheers(stage) {
  const rackets = PLACES.map((p, i) => {
    const b = el('button', { type: 'button', className: `racket ${p.side}` });
    b.setAttribute('aria-label', 'ラケット');
    b.style[p.edge] = `${p.y}%`;
    b.style.setProperty('--tilt', `${p.tilt}deg`);
    b.style.setProperty('--sway', `${3.4 + i * 0.45}s`);
    b.innerHTML = racketSvg(i, p);
    b.onclick = () => rally(stage, rackets, i);
    return b;
  });
  stage.querySelector('.rackets').replaceChildren(...rackets);
  return { play: () => play(stage, rackets), arrive: () => arrive(stage, rackets) };
}

/** 面の真ん中。stage の左上からの位置 */
function faceOf(racket, stage) {
  const a = racket.querySelector('.head').getBoundingClientRect();
  const b = stage.getBoundingClientRect();
  return { x: a.left + a.width / 2 - b.left, y: a.top + a.height / 2 - b.top };
}

function addBall(stage, { x, y }, size) {
  const ball = el('i', { className: 'shot' }, ballIcon());
  Object.assign(ball.style, { left: `${x - size / 2}px`, top: `${y - size / 2}px`, width: `${size}px`, height: `${size}px` });
  stage.append(ball);
  return ball;
}

function swing(i, racket) {
  const turn = PLACES[i].side === 'left' ? -1 : 1;
  racket.firstElementChild.animate([
    { transform: 'rotate(0deg)' }, { transform: `rotate(${turn * 16}deg)`, offset: 0.3 }, { transform: `rotate(${turn * -15}deg)`, offset: 0.55 }, { transform: 'rotate(0deg)' },
  ], { duration: 460, easing: 'ease-in-out' });
}

/** 押したラケットから打ち始め、左右で何回か打ち合って、最後は画面の上へ抜ける */
async function rally(stage, rackets, first) {
  if (calm.matches) return;
  swing(first, rackets[first]);
  if (stage.classList.contains('rally') || !stage.classList.contains('done')) return;
  stage.classList.add('rally');
  let at = first;
  let from = faceOf(rackets[at], stage);
  const ball = addBall(stage, from, 34);
  const start = from;
  const shift = (p, s = 1) => `translate(${p.x - start.x}px, ${p.y - start.y}px) scale(${s})`;
  await wait(190);
  for (let n = 0; n < 5; n++) {
    const last = n === 4;
    const next = PLACES.map((_, i) => i).filter((i) => PLACES[i].side !== PLACES[at].side)[Math.floor(Math.random() * 2)];
    const to = last ? { x: stage.offsetWidth / 2 + (Math.random() - 0.5) * 160, y: -60 } : faceOf(rackets[next], stage);
    const top = { x: (from.x + to.x) / 2, y: Math.min(from.y, to.y) - 50 };
    if (!last) setTimeout(() => swing(next, rackets[next]), 290);
    await ball.animate(last
      ? [{ transform: shift(from), easing: 'ease-out' }, { transform: shift(to, 1.5) }]
      : [{ transform: shift(from), easing: 'cubic-bezier(.3, .5, .6, 1)' }, { transform: shift(top, 1.25), easing: 'cubic-bezier(.4, 0, .7, .5)' }, { transform: shift(to) }],
    { duration: 480, fill: 'forwards' }).finished.catch(() => {});
    at = next;
    from = to;
  }
  ball.remove();
  stage.classList.remove('rally');
}

/** 当たった瞬間に広がる線 */
function addSpark(stage, { x, y }) {
  const spark = el('div', { className: 'spark' });
  Object.assign(spark.style, { left: `${x}px`, top: `${y}px` });
  spark.innerHTML = `<svg viewBox="-100 -100 200 200" aria-hidden="true">${Array.from({ length: 12 }, (_, i) => `<path d="M0 -${i % 2 ? 66 : 58} V-${i % 2 ? 84 : 96}" transform="rotate(${i * 30})" stroke="${i % 2 ? '#fff' : INK}" stroke-width="6" stroke-linecap="round"/>`).join('')}</svg>`;
  stage.append(spark);
  spark.animate([{ transform: 'translate(-50%, -50%) scale(.5)', opacity: 1 }, { transform: 'translate(-50%, -50%) scale(1.25)', opacity: 1, offset: 0.6 }, { transform: 'translate(-50%, -50%) scale(1.4)', opacity: 0 }], { duration: 520, easing: 'ease-out', fill: 'forwards' });
  setTimeout(() => spark.remove(), 600);
}

/** ボールが真ん中からはじけて飛び散る */
function burst(stage) {
  const c = { x: stage.offsetWidth / 2, y: stage.offsetHeight / 2 };
  const COUNT = 12;
  for (let i = 0; i < COUNT; i++) {
    const ball = addBall(stage, c, 20 + Math.random() * 20);
    const angle = -Math.PI * ((i + 0.5 + (Math.random() - 0.5) * 0.6) / COUNT);
    const far = 110 + Math.random() * 120;
    const dx = Math.cos(angle) * far;
    const dy = Math.sin(angle) * far * 1.15;
    ball.animate([
      { transform: 'scale(.4) rotate(0deg)', easing: 'cubic-bezier(.1, .7, .4, 1)' },
      { transform: `translate(${dx}px, ${dy}px) rotate(${dx * 2}deg)`, offset: 0.4, easing: 'cubic-bezier(.5, 0, .9, .6)' },
      { transform: `translate(${dx * 1.6}px, ${stage.offsetHeight / 2 + 60}px) rotate(${dx * 4}deg)` },
    ], { duration: 1300 + Math.random() * 500, fill: 'forwards' });
    setTimeout(() => ball.remove(), 1900);
  }
}

async function play(stage, rackets) {
  stage.classList.remove('done');
  if (calm.matches) { stage.classList.add('done'); return; }
  const DURATION = 2000;
  rackets.forEach((r, i) => {
    const { side, edge } = PLACES[i];
    const sign = side === 'left' ? -1 : 1;
    const face = faceOf(r, stage);
    // 面の中心を軸に回すと、どの傾きでも 4 つの面がちょうど真ん中で触れ合う
    r.style.transformOrigin = `${face.x - r.offsetLeft}px ${face.y - r.offsetTop}px`;
    const w = r.offsetWidth;
    const dx = stage.offsetWidth / 2 + sign * w * 0.235 - face.x;
    const dy = stage.offsetHeight / 2 + (edge === 'top' ? -1 : 1) * w * 0.185 - face.y;
    const back = sign * 46;
    r.animate([
      { transform: `translate(${sign * w * 1.15}px, 0) rotate(0deg)`, easing: 'cubic-bezier(.2, .8, .3, 1)' },
      { transform: `translate(${dx + back}px, ${dy}px) rotate(${sign * 12}deg)`, offset: 0.34, easing: 'ease-in' },
      { transform: `translate(${dx}px, ${dy}px) rotate(${sign * -4}deg)`, offset: 0.44, easing: 'ease-out' },
      { transform: `translate(${dx + back * 0.4}px, ${dy}px) rotate(${sign * 3}deg)`, offset: 0.54 },
      { transform: `translate(${dx + back * 0.4}px, ${dy}px) rotate(${sign * 3}deg)`, offset: 0.64, easing: 'cubic-bezier(.4, 0, .2, 1)' },
      { transform: 'translate(0, 0) rotate(0deg)' },
    ], { duration: DURATION, fill: 'backwards' });
  });
  await wait(DURATION * 0.44);
  addSpark(stage, { x: stage.offsetWidth / 2, y: stage.offsetHeight / 2 });
  burst(stage);
  await wait(DURATION * 0.3);
  stage.classList.add('done');
}

/** 打ったボールから席番号が出てくるとき。ラケットは左右から入ってきて、そのまま持ち場につく */
async function arrive(stage, rackets) {
  stage.classList.remove('done');
  if (calm.matches) { stage.classList.add('done'); return; }
  rackets.forEach((r, i) => {
    const out = (PLACES[i].side === 'left' ? -1 : 1) * r.offsetWidth * 1.15;
    r.animate([{ transform: `translate(${out}px, 0)` }, { transform: 'translate(0, 0)' }],
      { duration: 700, delay: 250 + i * 90, easing: 'cubic-bezier(.2, .9, .3, 1.15)', fill: 'backwards' });
  });
  await wait(330); // 打ったボールの色が、真ん中に吸い込まれるころ
  burst(stage);
  stage.classList.add('done');
}

/**
 * 選んだボールをトスして、ラケットで打つ。ボールは手前に飛んできて画面を覆う。
 * 覆っている間に cover() で画面を切り替え、覆いは target() の場所へ縮んで消える。
 */
export async function serve(ball, { layer, cover, target }) {
  if (calm.matches) { cover(); return; }
  const W = innerWidth;
  const H = innerHeight;
  const SIZE = 92;
  const MS = 1560;
  const r = ball.getBoundingClientRect();
  const from = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  const hit = { x: W / 2, y: H * 0.46 };

  const scene = el('div', { className: 'serve' });
  const shot = addBall(scene, from, SIZE);
  const racket = el('div', { className: 'smash' });
  const w = Math.min(W * 0.92, 460);
  // 面の中心が、打つ場所に来るように置く。腕は画面の右端まで伸ばす
  Object.assign(racket.style, { width: `${w}px`, left: `${hit.x - (w * 60) / 230}px`, top: `${hit.y - (w * 86) / 230}px` });
  racket.innerHTML = racketSvg('serve', { frame: '#0088cd', sleeve: '#f09a7e' }, 1400);
  const flash = el('div', { className: 'flash' });
  scene.append(racket, flash);
  layer.append(scene);
  ball.style.visibility = 'hidden';

  const at = (x, y, scale, turn) => ({ transform: `translate(${x - from.x}px, ${y - from.y}px) scale(${scale}) rotate(${turn}deg)` });
  const full = Math.hypot(W, H) / 2 + 40;
  const circle = (size, x, y) => ({ clipPath: `circle(${size}px at ${x}px ${y}px)` });
  shot.animate([
    { ...at(from.x, from.y, ball.offsetWidth / SIZE, 0), easing: 'cubic-bezier(.3, .7, .4, 1)' },
    { ...at(hit.x, hit.y + 90, 1, 300), offset: 0.32, easing: 'cubic-bezier(.2, .6, .5, 1)' },
    { ...at(hit.x, hit.y - 110, 1, 420), offset: 0.54, easing: 'cubic-bezier(.5, 0, .9, .6)' },
    { ...at(hit.x, hit.y, 1, 460), offset: 0.67 },
    { ...at(hit.x, hit.y, 0.92, 460), offset: 0.72, easing: 'cubic-bezier(.6, 0, 1, .7)' },
    { ...at(W / 2, H / 2, 8, 560) },
  ], { duration: MS, fill: 'forwards' });
  racket.animate([
    { transform: `translate(${W}px, 60px) rotate(30deg)` },
    { transform: `translate(${W}px, 60px) rotate(30deg)`, offset: 0.14, easing: 'cubic-bezier(.2, .8, .3, 1)' },
    { transform: 'translate(70px, 0) rotate(34deg)', offset: 0.46, easing: 'ease-in-out' },
    { transform: 'translate(84px, 0) rotate(42deg)', offset: 0.57, easing: 'cubic-bezier(.6, 0, .9, .5)' },
    { transform: 'translate(0, 0) rotate(0deg)', offset: 0.67 },
    { transform: 'translate(0, 0) rotate(-2deg)', offset: 0.72, easing: 'cubic-bezier(.2, .5, .4, 1)' },
    { transform: 'translate(-30px, 30px) rotate(-34deg)', offset: 0.88 },
    { transform: 'translate(-30px, 30px) rotate(-38deg)' },
  ], { duration: MS, fill: 'forwards' });
  const grow = flash.animate([
    { ...circle(0, hit.x, hit.y) }, { ...circle(0, hit.x, hit.y), offset: 0.78, easing: 'cubic-bezier(.6, 0, 1, .8)' }, circle(full, W / 2, H / 2),
  ], { duration: MS, fill: 'forwards' });
  setTimeout(() => addSpark(scene, hit), MS * 0.67);
  await Promise.race([grow.finished.catch(() => {}), wait(MS + 300)]);

  shot.remove();
  racket.remove();
  cover();
  const t = target().getBoundingClientRect();
  const shrink = flash.animate([circle(full, W / 2, H / 2), circle(0, t.left + t.width / 2, t.top + t.height / 2)],
    { duration: 520, easing: 'cubic-bezier(.5, 0, .3, 1)', fill: 'forwards' });
  await Promise.race([shrink.finished.catch(() => {}), wait(800)]);
  scene.remove();
}
