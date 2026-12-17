// 幹事が書く 2 つのファイル（members.local.txt と event.local.txt）を読む。

import { BASE_SEATS } from '../docs/js/seating.js';

const VIP = /[(（]\s*VIP\s*([AB]\s*\d{1,2})?\s*[)）]/i;

/**
 * 「会社　所属　名前」を 1 行 1 人で書いた文字列を読む。区切りは空白・タブ・カンマ。
 * (VIP) が付いていれば固定席の人。(VIP A7) のように席を指定することもできる。
 * 「甲社　会長　山田会長」のように、名前の最後に所属と同じ役職を付けると、「様」や「さん」を付けずに表示する。
 */
export function parseRoster(text) {
  const people = [];
  const errors = [];
  text.split(/\r?\n/).forEach((raw, i) => {
    const line = raw.trim();
    if (!line) return;
    const vip = line.match(VIP);
    const cells = line.replace(VIP, ' ').split(/[\s,、，]+/u).filter(Boolean);
    if (cells.length < 3) { errors.push(`${i + 1} 行目が読めません。「会社　所属　名前」の形にしてください。`); return; }
    const [company, dept, ...name] = cells;
    people.push({ company, dept, name: name.join(' '), vip: !!vip, wish: vip?.[1]?.replace(/\s/g, '').toUpperCase() ?? null });
  });
  const keys = people.map(keyOf);
  keys.filter((k, i) => keys.indexOf(k) !== i).forEach((k) => errors.push(`同じ人が 2 回あります：${k}`));
  const wishes = people.map((p) => p.wish).filter(Boolean);
  wishes.filter((w, i) => wishes.indexOf(w) !== i).forEach((w) => errors.push(`VIP の席が重なっています：${w}`));
  wishes.filter((w) => !BASE_SEATS.includes(w)).forEach((w) => errors.push(`その席はありません：${w}（A1〜A14、B15〜B28）`));
  return { people, errors };
}

export const keyOf = (p) => `${p.company} ${p.dept} ${p.name}`;

const FIELDS = {
  会の名前: 'title', 日付: 'date', 受付: 'doors', 開始: 'start', 終了: 'end', 会場: 'venue', 住所: 'address', 地図: 'map',
  会費: 'fee', 連絡先: 'contact', くじを引ける日時: 'drawFrom', 全員の席を出す日時: 'openFrom', ご挨拶: 'message', くじの案内: 'drawNote',
};
const MULTILINE = ['message', 'drawNote'];

function isoDate(value) {
  const m = value.match(/^(\d{4})\s*[-/年.]\s*(\d{1,2})\s*[-/月.]\s*(\d{1,2})\s*日?/);
  if (!m) return null;
  const iso = `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
  const d = new Date(`${iso}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(iso) ? iso : null;
}

/** 「項目：値」の形。ご挨拶とくじの案内は、何行でも書ける。# で始まる行は読まない */
export function parseEvent(text) {
  const event = {};
  const errors = [];
  let field = null;
  for (const raw of text.split(/\r?\n/)) {
    if (raw.startsWith('#')) continue;
    const m = raw.match(/^\s*([^：:]+?)\s*[：:](.*)$/);
    if (m && FIELDS[m[1]]) {
      field = FIELDS[m[1]];
      event[field] = m[2].trim();
    } else if (MULTILINE.includes(field)) {
      event[field] += `\n${raw.trim()}`;
    } else if (raw.trim()) {
      errors.push(`読めない行があります：${raw.trim()}`);
    }
  }
  for (const k of MULTILINE) if (event[k]) event[k] = event[k].trim();
  if (!event.title) errors.push('「会の名前」が空です。');
  else { // 長い名前は「｜」で表紙の改行位置を指定できる
    const lines = event.title.split(/\s*[｜|]\s*/).filter(Boolean);
    event.title = lines.join('');
    if (lines.length > 1) event.titleLines = lines;
  }
  if (event.date) {
    const iso = isoDate(event.date);
    if (iso) event.date = iso; else errors.push(`日付が読めません：${event.date}（例：2026-12-25）`);
  }
  if (event.drawFrom === '受付') {
    // 日付と受付の時刻に合わせる。どちらかがまだ空欄なら、決まるまで引けないままにする
    const time = event.doors?.match(/^(\d{1,2})[:：](\d{2})/);
    if (event.doors && !time) errors.push(`受付の時刻が読めません：${event.doors}（例：18:00）`);
    event.drawFrom = event.date && time ? `${event.date}T${time[1].padStart(2, '0')}:${time[2]}:00+09:00` : 'doors';
  } else if (event.drawFrom) {
    const iso = isoDate(event.drawFrom);
    const time = event.drawFrom.match(/(\d{1,2})[:：](\d{2})\s*$/);
    if (iso && time) event.drawFrom = `${iso}T${time[1].padStart(2, '0')}:${time[2]}:00+09:00`;
    else errors.push(`くじを引ける日時が読めません：${event.drawFrom}（例：2026-12-25 17:30）`);
  }
  if (event.openFrom === '開始') {
    const time = event.start?.match(/^(\d{1,2})[:：](\d{2})/);
    if (event.date && time) event.openFrom = `${event.date}T${time[1].padStart(2, '0')}:${time[2]}:00+09:00`;
    else errors.push('「全員の席を出す日時」を「開始」にするには、日付と開始の時刻（例：19:00）を書いてください。');
  } else if (event.openFrom) {
    const iso = isoDate(event.openFrom);
    const time = event.openFrom.match(/(\d{1,2})[:：](\d{2})\s*$/);
    if (iso && time) event.openFrom = `${iso}T${time[1].padStart(2, '0')}:${time[2]}:00+09:00`;
    else errors.push(`全員の席を出す日時が読めません：${event.openFrom}（例：2026-12-25 19:00）`);
  }
  if (event.map && !/^https?:\/\//.test(event.map)) errors.push('地図は https:// で始まるリンクにしてください。');
  for (const k of Object.keys(event)) if (!event[k]) delete event[k];
  return { event, errors };
}
