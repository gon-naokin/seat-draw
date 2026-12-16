// 乾杯の場面。四方からジョッキが集まって乾杯し、しぶきの中から席番号が現れる。
// ジョッキは押すと減っていき、空になるとまた注がれる。

import { calm, el } from './ui.js';

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const INK = '#241d53';

// 置き場所（左右・上下の端からの割合）と、傾き、袖の色
const PLACES = [
  { side: 'left', edge: 'top', y: 1, tilt: 8, sleeve: '#0088cd' },
  { side: 'right', edge: 'top', y: 6, tilt: -6, sleeve: '#f09a7e' },
  { side: 'left', edge: 'bottom', y: 5, tilt: -5, sleeve: '#f7f7f2' },
  { side: 'right', edge: 'bottom', y: 0, tilt: 9, sleeve: '#332977' },
];

// ジョッキを持つ手。腕は右へ伸びる（左側のものは左右を反転して使う）
const mugSvg = (i, sleeve) => `<svg viewBox="0 0 230 172" aria-hidden="true">
  <clipPath id="glass${i}"><path d="M27 42 L32 146 Q33 160 46 160 L94 160 Q107 160 108 146 L113 42 Z"/></clipPath>
  <g stroke="${INK}" stroke-width="6" stroke-linejoin="round" stroke-linecap="round">
    <path d="M152 74 Q186 82 240 84 L240 142 Q186 138 150 126 Z" fill="#fff"/>
    <path d="M188 76 Q214 80 240 79 L240 147 Q212 145 186 138 Z" fill="${sleeve}"/>
    <path d="M110 62 Q144 56 146 98 Q146 136 108 134" fill="none" stroke-width="22"/>
    <path d="M110 62 Q144 56 146 98 Q146 136 108 134" fill="none" stroke="#fff" stroke-width="11"/>
    <path d="M27 42 L32 146 Q33 160 46 160 L94 160 Q107 160 108 146 L113 42 Z" fill="#fff"/>
  </g>
  <g clip-path="url(#glass${i})"><g class="drink"><path d="M20 46 H120 V240 H20 Z" fill="#f6b93b"/></g></g>
  <g fill="none" stroke="${INK}" stroke-linecap="round">
    <path d="M51 78 L53 138 M70 78 V138 M89 78 L87 138" stroke-width="4" opacity=".55"/>
    <path d="M27 42 L32 146 Q33 160 46 160 L94 160 Q107 160 108 146 L113 42" stroke-width="6" stroke-linejoin="round"/>
  </g>
  <g class="drink foam"><path d="M22 52 Q8 44 18 31 Q20 16 38 19 Q48 4 66 13 Q82 2 94 15 Q114 11 118 29 Q131 38 119 50 Q110 60 99 52 Q96 70 83 68 Q73 67 73 54 Q58 64 47 53 Q33 62 22 52 Z" fill="#fff" stroke="${INK}" stroke-width="6" stroke-linejoin="round"/></g>
  <path d="M127 82 Q122 68 138 66 L154 66 Q174 70 176 98 Q175 128 154 132 L138 132 Q124 130 127 118 Q116 114 121 102 Q115 92 127 82 Z" fill="#fff" stroke="${INK}" stroke-width="6" stroke-linejoin="round"/>
  <path d="M128 82 H146 M122 101 H146 M128 118 H146" fill="none" stroke="${INK}" stroke-width="5" stroke-linecap="round"/>
</svg>`;

/** ジョッキを 4 つ並べる。戻り値の play() で乾杯する */
export function setCheers(stage) {
  const box = stage.querySelector('.mugs');
  const mugs = PLACES.map((p, i) => {
    const b = el('button', { type: 'button', className: `mug ${p.side}` });
    b.setAttribute('aria-label', 'ジョッキ');
    b.style[p.edge] = `${p.y}%`;
    b.style.setProperty('--tilt', `${p.tilt}deg`);
    b.style.setProperty('--sway', `${3.4 + i * 0.45}s`);
    b.innerHTML = mugSvg(i, p.sleeve);
    let drunk = 0;
    b.onclick = () => {
      drunk = (drunk + 1) % 4;
      b.style.setProperty('--drunk', drunk);
      b.classList.toggle('refill', drunk === 0);
      if (calm.matches) return;
      b.firstElementChild.animate([
        { transform: 'rotate(0deg)' }, { transform: `rotate(${p.side === 'left' ? -14 : 14}deg) translateY(-10px)`, offset: 0.4 }, { transform: 'rotate(0deg)' },
      ], { duration: 520, easing: 'ease-in-out' });
      if (drunk === 0) splash(b, stage, 10);
    };
    return b;
  });
  box.replaceChildren(...mugs);
  return { play: () => play(stage, mugs) };
}

function splash(from, layer, count) {
  const a = from.getBoundingClientRect();
  const b = layer.getBoundingClientRect();
  const x = a.left + a.width / 2 - b.left;
  const y = a.top + a.height / 2 - b.top;
  for (let i = 0; i < count; i++) {
    const drop = el('i', { className: 'drop' });
    const size = 8 + Math.random() * 14;
    Object.assign(drop.style, { left: `${x}px`, top: `${y}px`, width: `${size}px`, height: `${size}px`, background: i % 3 ? '#fff' : '#f6b93b' });
    layer.append(drop);
    const angle = -Math.PI * Math.random();
    const far = 60 + Math.random() * 130;
    const dx = Math.cos(angle) * far;
    const dy = Math.sin(angle) * far;
    drop.animate([
      { transform: 'translate(-50%, -50%) scale(.4)', easing: 'cubic-bezier(.1, .7, .4, 1)' },
      { transform: `translate(${dx}px, ${dy}px) scale(1)`, offset: 0.45, easing: 'ease-in' },
      { transform: `translate(${dx * 1.25}px, ${dy + 240}px) scale(.8)`, opacity: 0 },
    ], { duration: 1000 + Math.random() * 500, fill: 'forwards' });
    setTimeout(() => drop.remove(), 1600);
  }
}

async function play(stage, mugs) {
  stage.classList.remove('done');
  if (calm.matches) { stage.classList.add('done'); return; }
  const s = stage.getBoundingClientRect();
  const DURATION = 2000;
  mugs.forEach((m, i) => {
    const { side, edge } = PLACES[i];
    const left = side === 'left';
    const r = { x: m.offsetLeft, y: m.offsetTop, w: m.offsetWidth, h: m.offsetHeight };
    // 絵の中のジョッキの中心（腕を除く）を、真ん中の少し外側へ運ぶ
    const cx = r.x + r.w * (left ? 1 - 70 / 230 : 70 / 230);
    const cy = r.y + r.h * 0.55;
    const dx = s.width / 2 + (left ? -44 : 44) - cx;
    const dy = s.height / 2 + (edge === 'top' ? -52 : 52) - cy;
    const out = left ? -r.w * 1.1 : r.w * 1.1;
    const lean = left ? 10 : -10;
    const back = left ? -34 : 34;
    m.animate([
      { transform: `translate(${out}px, 0) rotate(0deg)`, easing: 'cubic-bezier(.2, .8, .3, 1)' },
      { transform: `translate(${dx + back}px, ${dy}px) rotate(${-lean}deg)`, offset: 0.34, easing: 'ease-in' },
      { transform: `translate(${dx}px, ${dy}px) rotate(${lean}deg)`, offset: 0.44, easing: 'ease-out' },
      { transform: `translate(${dx + back * 0.5}px, ${dy}px) rotate(${lean * 0.3}deg)`, offset: 0.54 },
      { transform: `translate(${dx + back * 0.5}px, ${dy}px) rotate(${lean * 0.3}deg)`, offset: 0.64, easing: 'cubic-bezier(.4, 0, .2, 1)' },
      { transform: 'translate(0, 0) rotate(0deg)' },
    ], { duration: DURATION, fill: 'backwards' });
  });
  await wait(DURATION * 0.44);
  splash(stage.querySelector('.center'), stage, 26);
  await wait(DURATION * 0.3);
  stage.classList.add('done');
  await wait(700);
}
