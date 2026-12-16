// 招待状と受付の両方で使う部品：座席表、くじのボール、紙ふぶき

import { TABLES, parseSeat, seatId } from './seating.js';

export const $ = (sel) => document.querySelector(sel);
export const calm = matchMedia('(prefers-reduced-motion: reduce)');
export const FRIENDS = ['star', 'bear', 'girl-run', 'balloon', 'dog', 'blob-crown'].map((n) => `img/${n}.png`);

export function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children.filter((c) => c != null));
  return node;
}

export function ballIcon() {
  const t = document.createElement('template');
  t.innerHTML = `<svg viewBox="0 0 100 100" aria-hidden="true">
    <circle cx="50" cy="50" r="45" fill="#dbe84a" stroke="#241d53" stroke-width="6"/>
    <path d="M18 19 C40 36 40 64 18 81 M82 19 C60 36 60 64 82 81" fill="none" stroke="#241d53" stroke-width="5" stroke-linecap="round"/>
  </svg>`;
  return t.content.firstChild;
}

export const cheer = () => FRIENDS[Math.floor(Math.random() * FRIENDS.length)];

/**
 * 座席表を描く。
 * people … 席に名前を出す人（seat, name, dept, tint, waiting）、me … 目立たせる席、onSeat … 席を押したとき
 */
export function renderRoom(box, { people, rows, me = null, onSeat = null, legend = [] }) {
  const tables = TABLES.map((t) => {
    const cloth = el('div', { className: 'cloth' });
    const seats = [];
    for (let no = 1; no <= rows * 2; no++) {
      const id = seatId(t, no);
      const p = people.find((x) => x.seat === id);
      cloth.append(el('i', { className: p && !p.waiting ? '' : 'napkin' }));
      const b = el(onSeat ? 'button' : 'div', { className: 'seat' }, p ? p.name : parseSeat(id).label, p?.dept && el('small', { textContent: p.dept }));
      if (p) {
        b.classList.add('taken');
        b.classList.toggle('waiting', !!p.waiting);
        b.dataset.tint = p.tint;
      }
      b.classList.toggle('me', id === me);
      b.setAttribute('aria-label', `${id} ${p ? p.name : '空き'}`);
      if (!onSeat) b.setAttribute('role', 'img');
      b.style.gridColumn = no % 2 ? 1 : 3;
      b.style.gridRow = Math.ceil(no / 2) + 1;
      if (onSeat) b.onclick = () => onSeat(id);
      seats.push(b);
    }
    const table = el('div', { className: 'table' }, el('h3', { textContent: `${t}テーブル` }), cloth, ...seats);
    table.style.setProperty('--rows', rows);
    return table;
  });
  box.replaceChildren(...[
    el('div', { className: 'court' }, el('div', { className: 'court-in' },
      el('p', { className: 'end', textContent: '奥' }), ...tables, el('p', { className: 'end', textContent: '手前' }))),
    legend.length ? el('p', { className: 'legend' }, ...legend.map(({ label, tint, dash }) => {
      const s = el('span', { textContent: label, className: dash ? 'dash' : '' });
      if (tint != null) s.dataset.tint = tint;
      return s;
    })) : null,
  ].filter(Boolean));
}

/** くじのボールを並べる */
export function fillBalls(box, count, onPick) {
  box.replaceChildren(...Array.from({ length: count }, (_, i) => {
    const b = el('button', { type: 'button', className: 'ball', onclick: () => onPick(b) }, ballIcon());
    b.setAttribute('aria-label', `ボール ${i + 1}`);
    b.style.setProperty('--turn', `${Math.round(Math.random() * 360)}deg`);
    return b;
  }));
}

export function confetti(from, layer) {
  if (calm.matches) return;
  const r = from.getBoundingClientRect();
  const colors = ['#f09a7e', '#dbe84a', '#0088cd', '#ffffff', '#332977'];
  for (let i = 0; i < 36; i++) {
    const bit = el('i', { className: 'bit' });
    Object.assign(bit.style, { left: `${r.left + r.width / 2}px`, top: `${r.top + r.height / 2}px`, background: colors[i % colors.length] });
    layer.append(bit);
    const a = Math.random() * Math.PI * 2;
    const d = 120 + Math.random() * 220;
    const x = Math.cos(a) * d;
    const y = Math.sin(a) * d * 0.7 - 80;
    bit.animate([
      { transform: 'none', opacity: 1 },
      { transform: `translate(${x}px, ${y}px) rotate(${Math.random() * 500}deg)`, opacity: 1, offset: 0.45, easing: 'ease-in' },
      { transform: `translate(${x * 1.15}px, ${y + 320}px) rotate(${Math.random() * 900}deg)`, opacity: 0 },
    ], { duration: 1500 + Math.random() * 700, easing: 'cubic-bezier(.1, .8, .4, 1)', fill: 'forwards' });
    setTimeout(() => bit.remove(), 2400);
  }
}
