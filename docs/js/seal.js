// 招待状と名簿の暗号化。道具（Node）と画面（ブラウザ）の両方で使う。
// 鍵はリンクの # より後ろに入れる。# より後ろはサーバーに送られないので、リンクを持つ人だけが中身を開ける。

const text = new TextEncoder();
const toBase64 = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes)));
const fromBase64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const digest = async (label, token) => new Uint8Array(await crypto.subtle.digest('SHA-256', text.encode(`${label}:${token}`)));

/** 推測できない長さのリンク用の文字列（128 ビット） */
export function newToken() {
  return toBase64(crypto.getRandomValues(new Uint8Array(16))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** 公開ファイルの中で、どの招待状かを探すための番号。ここから鍵は分からない */
export async function idOf(token) {
  return [...(await digest('id', token)).slice(0, 8)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

const keyOf = async (token, use) => crypto.subtle.importKey('raw', await digest('key', token), 'AES-GCM', false, [use]);

export async function seal(token, value) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await keyOf(token, 'encrypt'), text.encode(JSON.stringify(value)));
  return { iv: toBase64(iv), data: toBase64(data) };
}

/** 開けなければ null */
export async function unseal(token, sealed) {
  try {
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromBase64(sealed.iv) }, await keyOf(token, 'decrypt'), fromBase64(sealed.data));
    return JSON.parse(new TextDecoder().decode(plain));
  } catch {
    return null;
  }
}
