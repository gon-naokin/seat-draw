// 招待状の座席の絵。
// setSeatMap … 自分の席。キャラクターが手前から席まで歩いていき、着いたら部屋全体が見える。
//              席を押すと場所をことばで出し、ボタンで「自分の席のまわり」と「全体」を切り替える。
//              会が始まったら names() で全員のお名前を椅子に入れる。
// setWaitingRoom … くじを待つ間の部屋。キャラクターが気ままに席を移り、席を押すと座りに来る。自分の席は分からない。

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

const AISLES = [17, W / 2, W - 17]; // 通路の位置（左の壁ぎわ、真ん中、右の壁ぎわ）
const heightOf = (rows) => TOP + rows * PITCH + 62;
const baseOf = (H) => H - 38; // 手前の通路

/** 床、テーブル、椅子。mine は目立たせる席 */
function roomSvg(rows, H, j, mine = null) {
  const table = (t) => `<path d="${roughRect(CX[t] - 30, TOP - 6, 60, rows * PITCH + 12, 8, j)}" fill="#fff" stroke="${INK}" stroke-width="3.5" stroke-linejoin="round"/>
    <text class="table-name" x="${CX[t]}" y="${TOP - 18}" text-anchor="middle">${t}テーブル</text>
    ${Array.from({ length: rows * 2 }, (_, i) => seatId(t, i + 1)).map((id) => seatSvg(id, id === mine)).join('')}`;
  return `<path d="${roughRect(9, 9, W - 18, H - 18, 10, j)}" fill="none" stroke="#fff" stroke-width="2.5" opacity=".9"/>
    <text class="end" x="${W / 2}" y="30" text-anchor="middle">奥</text>
    <text class="end" x="${W / 2}" y="${H - 17}" text-anchor="middle">手前</text>
    ${TABLES.map(table).join('')}`;
}

/** 椅子を少し大きくして、番号の下にお名前を入れる。「姓 名」のときは 2 段に分ける */
function nameChair(chair, [name, honorific]) {
  const id = chair.dataset.seat;
  const { x, y, dir } = place(id);
  const cx = x + dir * 2.5;
  const line = (text, dy, size) => {
    const node = document.createElementNS('http://www.w3.org/2000/svg', 'text');
    for (const [k, v] of Object.entries({ x: cx, y: y + dy, 'text-anchor': 'middle' })) node.setAttribute(k, v);
    node.style.fontSize = `${size.toFixed(1)}px`;
    node.textContent = text;
    return node;
  };
  chair.querySelector('path').setAttribute('d', roughRect(cx - 20.5, y - 25, 41, 50, 11, wobble(parseSeat(id).no * 977)));
  const label = parseSeat(id).label;
  const parts = name.split(' ');
  const fit = (text, size) => Math.min(size, 33 / text.length);
  chair.querySelector('text').replaceWith(...(parts.length === 2
    ? [line(label, -15, 8.5), line(parts[0], -3, fit(parts[0], 12.5)), line(parts[1], 9.5, fit(parts[1], 12.5)), line(honorific, 20, 8.5)]
    : [line(label, -13, 9.5), line(name, 4, fit(name, 15)), line(honorific, 17, 10.5)]));
  chair.classList.add('named');
}

const HOP = [{ transform: 'translateY(0)' }, { transform: 'translateY(-9px)', offset: 0.35 }, { transform: 'translateY(0)', offset: 0.7 }, { transform: 'translateY(-3px)', offset: 0.85 }, { transform: 'translateY(0)' }];
const hopUp = (node) => { if (!calm.matches) node.animate(HOP, { duration: 480, easing: 'ease-out' }); };

/** 手前の真ん中から、通路を通って席までの道 */
function route(id, H) {
  const { x, y, dir, table } = place(id);
  const aisle = dir * (table === 'A' ? 1 : -1) > 0 ? AISLES[1] : table === 'A' ? AISLES[0] : AISLES[2];
  const base = baseOf(H);
  return aisle === W / 2
    ? `M${W / 2} ${base} L${aisle} ${y + 14} Q${aisle} ${y} ${x} ${y}`
    : `M${W / 2} ${base} L${aisle + (aisle < W / 2 ? 14 : -14)} ${base} Q${aisle} ${base} ${aisle} ${base - 14} L${aisle} ${y + 12} Q${aisle} ${y} ${x} ${y}`;
}

export function setSeatMap(root, { rows, seat, name, img }) {
  const H = heightOf(rows);
  const me = place(seat);
  const j = wobble(4242);
  // 名前の札はテーブルの上に置く。長い名前は字を小さくして、隣の席番号を隠さない
  const size = Math.min(14, 62 / name.length);
  const tag = name.length * size + 10;
  const tagX = CX[me.table];

  root.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="group" aria-label="座席表。席は ${seat}、${describeSeat(seat)}">
    ${roomSvg(rows, H, j, seat)}
    <path class="steps" d="${route(seat, H)}" fill="none" stroke="#dbe84a" stroke-width="5" stroke-linecap="round" stroke-dasharray="1 11"/>
    <g class="arrived">
      <circle class="ring" cx="${me.x}" cy="${me.y}" r="30" fill="none" stroke="#dbe84a" stroke-width="5"/>
    </g>
    <g class="walker"><image href="${img}" x="-24" y="-30" width="48" height="48"/></g>
    <g class="arrived tag"><path d="${roughRect(tagX - tag / 2, me.y - 12, tag, 25, 8, j)}" fill="#dbe84a" stroke="${INK}" stroke-width="2.5"/><text x="${tagX}" y="${me.y + 6}" text-anchor="middle" style="font-size:${size.toFixed(1)}px"></text></g>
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
    /** 全員のお名前を出す。seats は 席 → [名前, 敬称か役職]。奥の席から順に跳ねる */
    names(seats) {
      svg.querySelectorAll('.chair').forEach((chair) => {
        const id = chair.dataset.seat;
        if (!seats[id]) return;
        nameChair(chair, seats[id]);
        setTimeout(() => hopUp(chair), rowOf(parseSeat(id).no) * 90);
      });
    },
    /** 席を押したとき。席の番号を渡す */
    onTap(callback) {
      svg.addEventListener('click', (e) => {
        const chair = e.target.closest('.chair');
        const id = e.target.closest('.walker, .tag') ? seat : chair?.dataset.seat;
        if (!id) return;
        hopUp(id === seat && root.classList.contains('here') ? walker.firstElementChild : chair);
        callback(id);
      });
    },
  };
}

export function setWaitingRoom(root, { rows, imgs, onTap }) {
  const H = heightOf(rows);
  const base = baseOf(H);
  root.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="group" aria-label="座席表">
    ${roomSvg(rows, H, wobble(4242))}
    ${imgs.map((src) => `<g class="walker"><image href="${src}" x="-24" y="-30" width="48" height="48"/></g>`).join('')}
  </svg>`;
  const svg = root.firstElementChild;
  const chairs = new Map([...svg.querySelectorAll('.chair')].map((c) => [c.dataset.seat, c]));
  const random = (list) => list[Math.floor(Math.random() * list.length)];
  const free = () => [...chairs.keys()].filter((id) => !guests.some((g) => g.seat === id));

  /** いまいる所から席までの道（通路だけを通る） */
  const pathTo = (from, id) => {
    const to = place(id);
    const near = (x) => AISLES.reduce((a, b) => (Math.abs(b - x) < Math.abs(a - x) ? b : a));
    const [a, b] = [near(from.x), near(to.x)];
    const onBase = Math.abs(from.y - base) < 1;
    const points = onBase ? [from, { x: b, y: base }, { x: b, y: to.y }, to]
      : a === b ? [from, { x: a, y: from.y }, { x: a, y: to.y }, to]
        : [from, { x: a, y: from.y }, { x: a, y: base }, { x: b, y: base }, { x: b, y: to.y }, to];
    const legs = points.slice(1).map((p, i) => ({ from: points[i], to: p, length: Math.hypot(p.x - points[i].x, p.y - points[i].y) }));
    return { legs, length: legs.reduce((s, l) => s + l.length, 0) };
  };
  const draw = (g, hop = 0) => g.node.setAttribute('transform', `translate(${g.x.toFixed(1)} ${(g.y - hop).toFixed(1)})`);
  const sit = (g, ms) => {
    Object.assign(g, place(g.seat), { path: null, rest: ms });
    draw(g);
    chairs.get(g.seat).classList.add('on');
  };
  const go = (g, id, speed) => {
    chairs.get(g.seat).classList.remove('on');
    Object.assign(g, { seat: id, path: pathTo(g, id), done: 0, speed });
    if (calm.matches) sit(g, 0);
  };
  const step = (g, ms) => {
    if (!g.path) {
      g.rest -= ms;
      if (g.rest <= 0) go(g, random(free()), 70 + Math.random() * 40);
      return;
    }
    g.done += (g.speed * ms) / 1000;
    if (g.done >= g.path.length) { sit(g, g.speed > 150 ? 6000 : 1500 + Math.random() * 3500); return; }
    let left = g.done;
    const leg = g.path.legs.find((l) => { if (left <= l.length) return true; left -= l.length; return false; });
    const t = leg.length ? left / leg.length : 1;
    g.x = leg.from.x + (leg.to.x - leg.from.x) * t;
    g.y = leg.from.y + (leg.to.y - leg.from.y) * t;
    draw(g, Math.abs(Math.sin(g.done / 8)) * 6);
  };

  const guests = [];
  svg.querySelectorAll('.walker').forEach((node, i) => {
    const g = { node, seat: random(free()) };
    guests.push(g);
    sit(g, 600 + i * 900);
  });

  svg.addEventListener('click', (e) => {
    const walker = e.target.closest('.walker');
    if (walker) { hopUp(walker.firstElementChild); return; }
    const id = e.target.closest('.chair')?.dataset.seat;
    if (!id) return;
    onTap(id);
    const there = guests.find((g) => g.seat === id);
    if (there) { if (!there.path) hopUp(there.node.firstElementChild); else there.speed = 260; return; }
    hopUp(chairs.get(id));
    // いちばん近くにいるキャラクターが急いで座りに来る
    go(guests.reduce((a, b) => (pathTo(b, id).length < pathTo(a, id).length ? b : a)), id, 260);
  });

  // 見えている間だけ動かす
  let frame = 0;
  let last = 0;
  const tick = (now) => {
    const ms = Math.min(now - last, 50);
    last = now;
    for (const g of guests) step(g, ms);
    frame = requestAnimationFrame(tick);
  };
  const seen = new IntersectionObserver(([e]) => {
    cancelAnimationFrame(frame);
    if (e.isIntersecting && !calm.matches) { last = performance.now(); frame = requestAnimationFrame(tick); }
  });
  seen.observe(svg);
  return { stop() { seen.disconnect(); cancelAnimationFrame(frame); root.replaceChildren(); } };
}
