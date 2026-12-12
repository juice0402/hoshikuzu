// seed つきの乱数（同じ seed なら、いつでも同じ並び）
// 用途ごとに系列を分ける：makeRng('creature', seed) / makeRng('sim', planetId, tick) など

export function hashString(s) {
  let h = 2166136261 >>> 0;
  // 12/9 夜：1文字ずつの文字列を作らず、文字の番号で読む（for…of と codePointAt と同じ値：上と下の組は1つの番号・組でない物はそのまま）
  const str = String(s), n = str.length;
  for (let i = 0; i < n; i++) {
    let c = str.charCodeAt(i);
    if (c >= 0xd800 && c <= 0xdbff && i + 1 < n) { const e = str.charCodeAt(i + 1); if (e >= 0xdc00 && e <= 0xdfff) { c = (c - 0xd800) * 0x400 + (e - 0xdc00) + 0x10000; i++; } }
    h ^= c;
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// 12/12 軽く：hashString(a + b) と同じ値を、a の分を とっておいて出す（FNV は前から順に まぜるので、続きから まぜればよい）
export function hashMore(h, s) {
  const str = String(s), n = str.length;
  for (let i = 0; i < n; i++) {
    let c = str.charCodeAt(i);
    if (c >= 0xd800 && c <= 0xdbff && i + 1 < n) { const e = str.charCodeAt(i + 1); if (e >= 0xdc00 && e <= 0xdfff) { c = (c - 0xd800) * 0x400 + (e - 0xdc00) + 0x10000; i++; } }
    h ^= c;
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}
// makeRng(...head, tail) と同じ並びの乱数を、頭（head）の hash を1回だけで（町ごと・町の組ごとに作る時）
export function rngHead(...head) {
  const h0 = hashString(`${head.join(':')}:`);
  return (tail) => rngOf(hashMore(h0, tail == null ? '' : tail));
}

export function makeRng(...keys) { return new Rng(hashString(keys.join(':'))); }
const rngOf = (seed) => new Rng(seed);
// 12/12 軽く：乱数の箱は class に（前は作るたびに 関数を5つ作っていた＝町ごと・毎 tick で重かった）。並びは mulberry32 と同じ
class Rng {
  constructor(seed) { this.a = seed >>> 0; }
  next() {
    this.a = (this.a + 0x6d2b79f5) >>> 0;
    let t = this.a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  int(lo, hi) { return lo + Math.floor(this.next() * (hi - lo + 1)); }
  range(lo, hi) { return lo + this.next() * (hi - lo); }
  pick(arr) { return arr[Math.floor(this.next() * arr.length)]; }
  chance(p) { return this.next() < p; }
}

export const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
