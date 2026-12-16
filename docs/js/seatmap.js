// 招待状の座席の絵。キャラクターが手前から席まで歩いていき、着いたら部屋全体が見える。
// 席を押すと場所をことばで出し、ボタンで「自分の席のまわり」と「全体」を切り替える。

import { TABLES, parseSeat, rowOf, seatId, sideOf } from './seating.js';
import { describeSeat } from './state.js';
import { calm } from './ui.js';

const W = 384;
const TOP = 70;
const PITCH = 56;
const CX = { A: 104, B: 280 }; // テーブルの中心
const CHAIR = 50;              // テーブルの中心から椅子の中心まで
const INK = '#241d53';

// 毎回同じ形になる、手描きふうのゆらぎ
function wobble(seed) {
  let a = seed;
  return (amount) => {
    a = (a * 16807) % 2147483647;
    return ((a / 2147483647) * 2 - 1) * amount;
  };
}

/** 少しゆがんだ角丸の四角 */
function roughRect(x, y, w, h, r, j) {
  const n = (v) => (v + j(1.3)).toFixed(1);
  return `M${n(x + r)} ${n(y)} Q${n(x + w / 2)} ${n(y + j(1))} ${n(x + w - r)} ${n(y)} Q${n(x + w)} ${n(y)} ${n(x + w)} ${n(y + r)}
    Q${n(x + w + j(1))} ${n(y + h / 2)} ${n(x + w)} ${n(y + h - r)} Q${n(x + w)} ${n(y + h)} ${n(x + w - r)} ${n(y + h)}
    Q${n(x + w / 2)} ${n(y + h + j(1))} ${n(x + r)} ${n(y + h)} Q${n(x)} ${n(y + h)} ${n(x)} ${n(y + h - r)}
    Q${n(x + j(1))} ${n(y + h / 2)} ${n(x)} ${n(y + r)} Q${n(x)} ${n(y)} ${n(x + r)} ${n(y)} Z`;
}

const place = (id) => {
  const { table, no } = parseSeat(id);
  const dir = sideOf(no) ? 1 : -1;
  return { x: CX[table] + dir * CHAIR, y: TOP + rowOf(no) * PITCH + PITCH / 2, dir, table };
};

function seatSvg(id, mine) {
  const { x, y, dir } = place(id);
  const j = wobble(id.charCodeAt(0) * 131 + parseSeat(id).no * 977);
  const t = x - dir * (CHAIR - 16); // テーブルの上の皿
  return `<g class="chair${mine ? ' mine' : ''}" data-seat="${id}">
    <path d="${roughRect(x - 18, y - 21, 36, 42, 11, j)}" fill="${mine ? '#dbe84a' : '#fff'}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>
    <text x="${x}" y="${y + 5}" text-anchor="middle">${parseSeat(id).label}</text>
    <circle cx="${t.toFixed(1)}" cy="${y + 4}" r="9" fill="#fff" stroke="${INK}" stroke-width="2"/>
    <circle cx="${t.toFixed(1)}" cy="${y + 4}" r="4.5" fill="none" stroke="#aad4e5" stroke-width="1.6"/>
    <g transform="translate(${(t + dir * 1).toFixed(1)} ${y - 17})"><rect x="-4.5" y="0" width="9" height="10" rx="1.5" fill="#f6b93b" stroke="${INK}" stroke-width="1.8"/><path d="M-5.5 1 Q-4 -3.5 0 -2.5 Q4 -4 5.5 1 Z" fill="#fff" stroke="${INK}" stroke-width="1.6" stroke-linejoin="round"/></g>
  </g>`;
}

/** 手前の真ん中から、通路を通って席までの道 */
function route(id, H) {
  const { x, y, dir, table } = place(id);
  const aisle = dir * (table === 'A' ? 1 : -1) > 0 ? W / 2 : table === 'A' ? 17 : W - 17;
  const base = H - 38;
  return aisle === W / 2
    ? `M${W / 2} ${base} L${aisle} ${y + 14} Q${aisle} ${y} ${x} ${y}`
    : `M${W / 2} ${base} L${aisle + (aisle < W / 2 ? 14 : -14)} ${base} Q${aisle} ${base} ${aisle} ${base - 14} L${aisle} ${y + 12} Q${aisle} ${y} ${x} ${y}`;
}

export function setSeatMap(root, { rows, seat, name, img }) {
  const H = TOP + rows * PITCH + 62;
  const me = place(seat);
  const j = wobble(4242);
  const cloth = (t) => `<path d="${roughRect(CX[t] - 30, TOP - 6, 60, rows * PITCH + 12, 8, j)}" fill="#fff" stroke="${INK}" stroke-width="3.5" stroke-linejoin="round"/>
    <text class="table-name" x="${CX[t]}" y="${TOP - 18}" text-anchor="middle">${t}テーブル</text>`;
  const tag = Math.max(44, name.length * 14 + 10); // 名前の札はテーブルの上に置く（隣の席番号を隠さない）
  const tagX = CX[me.table];

  root.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="group" aria-label="座席表。席は ${seat}、${describeSeat(seat)}">
    <path d="${roughRect(9, 9, W - 18, H - 18, 10, j)}" fill="none" stroke="#fff" stroke-width="2.5" opacity=".9"/>
    <text class="end" x="${W / 2}" y="30" text-anchor="middle">奥</text>
    <text class="end" x="${W / 2}" y="${H - 17}" text-anchor="middle">手前</text>
    ${TABLES.map((t) => cloth(t) + Array.from({ length: rows * 2 }, (_, i) => seatSvg(seatId(t, i + 1), seatId(t, i + 1) === seat)).join('')).join('')}
    <path class="steps" d="${route(seat, H)}" fill="none" stroke="#dbe84a" stroke-width="5" stroke-linecap="round" stroke-dasharray="1 11"/>
    <g class="arrived">
      <circle class="ring" cx="${me.x}" cy="${me.y}" r="30" fill="none" stroke="#dbe84a" stroke-width="5"/>
    </g>
    <g class="walker"><image href="${img}" x="-24" y="-30" width="48" height="48"/></g>
    <g class="arrived tag"><path d="${roughRect(tagX - tag / 2, me.y - 12, tag, 25, 8, j)}" fill="#dbe84a" stroke="${INK}" stroke-width="2.5"/><text x="${tagX}" y="${me.y + 6}" text-anchor="middle"></text></g>
  </svg>`;
  root.querySelector('.tag text').textContent = name;

  const svg = root.firstElementChild;
  const path = svg.querySelector('.steps');
  const walker = svg.querySelector('.walker');
  const length = path.getTotalLength();
  // 歩いた分だけ足あとを見せるための覆い
  const mask = document.createElementNS('http://www.w3.org/2000/svg', 'mask');
  mask.id = 'walked';
  // 範囲を決めておかないと、拡大したときに足あとが途中で切れる
  for (const [k, v] of Object.entries({ maskUnits: 'userSpaceOnUse', x: 0, y: 0, width: W, height: H })) mask.setAttribute(k, v);
  mask.innerHTML = `<path d="${path.getAttribute('d')}" fill="none" stroke="#fff" stroke-width="14" stroke-dasharray="${length}"/>`;
  svg.prepend(mask);
  path.setAttribute('mask', 'url(#walked)');

  const whole = { x: 0, y: 0, w: W };
  const around = (x, y, zoom = 0.52) => {
    const w = W * zoom;
    const h = H * zoom;
    return { x: Math.min(Math.max(x - w / 2, 0), W - w), y: Math.min(Math.max(y - h / 2, 0), H - h), w };
  };
  let view = whole;
  const look = (v) => {
    view = v;
    svg.setAttribute('viewBox', `${v.x.toFixed(2)} ${v.y.toFixed(2)} ${v.w.toFixed(2)} ${((v.w * H) / W).toFixed(2)}`);
  };
  const stand = (t, hop = 0) => {
    const p = path.getPointAtLength(length * t);
    walker.setAttribute('transform', `translate(${p.x.toFixed(1)} ${(p.y - hop).toFixed(1)})`);
    mask.firstElementChild.setAttribute('stroke-dashoffset', (length * (1 - t)).toFixed(1));
    return p;
  };

  let run = 0;
  /** ms かけて step(0〜1) を呼び続ける。次の動きが始まったら途中でやめる */
  const animate = (ms, step) => new Promise((resolve) => {
    const mine = ++run;
    const from = performance.now();
    const tick = (now) => {
      if (mine !== run) { resolve(false); return; }
      const t = Math.min(Math.max((now - from) / ms, 0), 1);
      step(t);
      if (t < 1) requestAnimationFrame(tick); else resolve(true);
    };
    requestAnimationFrame(tick);
  });
  const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2);
  const glide = (to, ms = 700) => {
    if (calm.matches) { look(to); return Promise.resolve(true); }
    const from = view;
    return animate(ms, (t) => {
      const k = ease(t);
      look({ x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k, w: from.w + (to.w - from.w) * k });
    });
  };
  const arrive = () => { stand(1); root.classList.add('here'); };

  stand(0);

  return {
    /** 手前から席まで歩く */
    async play() {
      root.classList.remove('here');
      if (calm.matches) { look(whole); arrive(); return; }
      const ms = 1500 + length * 3;
      const start = path.getPointAtLength(0);
      look(around(start.x, start.y));
      const done = await animate(ms, (t) => {
        const k = ease(t);
        const p = stand(k, Math.abs(Math.sin(t * ms / 110)) * 6);
        look(around(p.x, p.y));
      });
      arrive();
      if (done && await animate(700, () => {})) await glide(whole, 900);
    },
    /** 席のまわり ⇔ 全体。戻り値は、拡大した状態かどうか */
    toggle() {
      const zoomed = view.w < W * 0.9;
      arrive();
      glide(zoomed ? whole : around(me.x, me.y));
      return !zoomed;
    },
    /** 席を押したとき。席の番号を渡す */
    onTap(callback) {
      svg.addEventListener('click', (e) => {
        const chair = e.target.closest('.chair');
        const id = e.target.closest('.walker, .tag') ? seat : chair?.dataset.seat;
        if (!id) return;
        const hop = id === seat && root.classList.contains('here') ? walker.firstElementChild : chair;
        if (!calm.matches) {
          hop.animate([{ transform: 'translateY(0)' }, { transform: 'translateY(-9px)', offset: 0.35 }, { transform: 'translateY(0)', offset: 0.7 }, { transform: 'translateY(-3px)', offset: 0.85 }, { transform: 'translateY(0)' }], { duration: 480, easing: 'ease-out' });
        }
        callback(id);
      });
    },
  };
}
