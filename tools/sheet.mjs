// 幹事用の QR 一覧（invites.local.html）。印刷して切り分けるか、案内文をコピーして送る。

import { call } from '../docs/js/state.js';
import { qrSvg } from './qr.mjs';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

export function sheetHtml({ event, reception, people }) {
  const message = (p) => `${call(p, 'さん')}\n「${event.title}」の招待状です。${p.vip ? `お席は ${p.seat} です。` : '当日、お席のくじを引けます。'}\n${p.url}`;
  const card = (p) => `<article>
  <h2>${esc(call(p, ' 様'))}</h2>
  ${qrSvg(p.url)}
  <p>${esc(event.title)}<br>読み取ると招待状が開きます</p>
  <div class="tools"><small>${esc(p.group)}</small><button data-text="${esc(message(p))}">案内文をコピー</button><a href="${esc(p.url)}" target="_blank" rel="noreferrer">開く</a></div>
</article>`;
  return `<!DOCTYPE html>
<html lang="ja">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>招待状の QR 一覧</title>
<style>
  :root { --ink: #241d53; }
  * { box-sizing: border-box; }
  body { margin: 0 auto; max-width: 1000px; padding: 24px 20px; color: #231815; background: #fff; line-height: 1.5;
    font-family: "Hiragino Maru Gothic ProN", "BIZ UDPGothic", "Yu Gothic UI", "Meiryo", sans-serif; }
  h1, h2, p { margin: 0; }
  h1 { font-size: 1.4rem; color: var(--ink); }
  header { display: grid; gap: 8px; margin-bottom: 28px; max-width: 42em; }
  .desk { display: flex; gap: 20px; align-items: center; margin-top: 12px; padding: 16px; background: #ddeef5; border-radius: 14px; }
  .desk .qr { width: 130px; flex: none; }
  .desk h2 { font-size: 1.05rem; color: var(--ink); }
  main { display: grid; grid-template-columns: repeat(auto-fill, minmax(210px, 1fr)); gap: 14px; }
  article { border: 2px solid var(--ink); border-radius: 14px; padding: 14px; text-align: center; display: grid; gap: 6px; justify-items: center; break-inside: avoid; }
  article h2 { font-size: 1.35rem; color: var(--ink); }
  article .qr { width: 130px; }
  article p { font-size: .8rem; }
  .tools { display: flex; flex-wrap: wrap; justify-content: center; gap: 4px 12px; align-items: center; font-size: .9rem; }
  .tools small { flex-basis: 100%; color: #5d5c5b; }
  button { font: inherit; font-weight: 700; color: #fff; background: #332977; border: 0; border-radius: 8px; padding: 8px 12px; min-height: 40px; cursor: pointer; }
  a { color: #00668e; }
  @page { size: A4; margin: 10mm; }
  @media print {
    body { padding: 0; max-width: none; }
    header, .tools { display: none; }
    main { grid-template-columns: repeat(3, 1fr); gap: 4mm; }
    article { border: .3mm dashed #999; border-radius: 0; height: 65mm; align-content: center; }
    article .qr { width: 32mm; }
  }
</style>
</head>
<body>
<header>
  <h1>招待状の QR 一覧（${people.length} 人）</h1>
  <p>1 人に 1 枚、その人専用です。印刷して切り分けるか、「案内文をコピー」で LINE や Teams に貼って送ってください。ほかの人の QR を渡すと、その人の席が見えてしまいます。</p>
  <div class="desk">${qrSvg(reception)}<div><h2>受付の iPad 用</h2><p>受付の端末で一度だけ読み取ると、受付の画面が開きます。参加者には渡さないでください。</p><p><a href="${esc(reception)}" target="_blank" rel="noreferrer">受付の画面を開く</a></p></div></div>
</header>
<main>
${people.map(card).join('\n')}
</main>
<script>
document.addEventListener('click', async (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  try { await navigator.clipboard.writeText(b.dataset.text); b.textContent = 'コピーしました'; } catch { prompt('コピーしてください', b.dataset.text); }
});
</script>
</body>
</html>
`;
}
