// 工房・App Store に出す形をつくる（node tools/build.mjs・Node の標準だけ）
// 元は src/（src/index.html・src/main.js・src/fonts/）。出口は index.html＋assets/（claude/code-rules.md の D）
//   ・assets/js-<印>/：起動とデバッグで読むモジュールだけを、コメントと空白を取って同じ並びで置く（import はそのまま動く）
//   ・assets/fonts/：フォントに中身の印をつけた名前で（ずっとキャッシュしてよい）・ライセンス
//   ・index.html：src/index.html から。modulepreload を書き、main.js とフォントの場所を assets/ にする
// ビルドのたびに assets/ は今使う物だけにする。index.html と assets/ は手で直さない（tests/build.test.mjs が見張る）
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';

const root = resolve(new URL('..', import.meta.url).pathname);
const SRC = join(root, 'src');
const START = '<!-- modulepreload：tools/build.mjs が書く -->', END = '<!-- /modulepreload -->';
const FONT = 'fonts/stick-hoshi.woff2', LICENSE = 'fonts/OFL-Stick.txt';

// 起動で読むモジュール（dynamic＝開いた時だけ読む import(...) もたどる。デバッグの src/debug/）
export function moduleGraph(entry = join(SRC, 'main.js'), { dynamic = false } = {}) {
  const seen = new Set();
  const walk = (file) => {
    if (seen.has(file)) return;
    seen.add(file);
    const src = readFileSync(file, 'utf8');
    for (const m of src.matchAll(/^\s*(?:import|export)\s[^;]*?\sfrom\s+'([^']+)'/gm)) walk(resolve(dirname(file), m[1]));
    for (const m of src.matchAll(/^\s*import\s+'([^']+)'/gm)) walk(resolve(dirname(file), m[1]));
    if (dynamic) for (const m of src.matchAll(/\bimport\('([^']+)'\)/g)) walk(resolve(dirname(file), m[1]));
  };
  walk(entry);
  return [...seen].map((f) => relative(SRC, f));
}

// コメントと空白を取る（文字列・テンプレート・正規表現の中はそのまま）。改行は1つ残す（ASI のため）
const WORD = /[\w$\u0080-￿]/;
const TIGHT = '{}()[];,:=<>?&|!*%^~'; // この字のとなりの空白は取ってよい（+ - / . は残す）
const REGEX_AFTER = new Set(['return', 'typeof', 'case', 'do', 'else', 'in', 'of', 'new', 'delete', 'void', 'throw', 'instanceof', 'yield', 'await']);
export function strip(code) {
  let out = '', i = 0;
  const n = code.length, tpl = [];
  let depth = 0, sig = '', word = '', pend = ''; // sig＝最後の意味のある字・word＝最後の語・pend＝まだ書いていない空白（' ' か '\n'）
  const flush = (next) => {
    if (!pend) return;
    if (pend === '\n') { if (out && !out.endsWith('\n')) out += '\n'; } else if (out && !TIGHT.includes(out[out.length - 1]) && !TIGHT.includes(next)) out += ' ';
    pend = '';
  };
  const emit = (s) => { flush(s[0]); out += s; };
  const regexOk = () => !sig || '(,=:[!&|?{};+-*%~^<>'.includes(sig) || (WORD.test(sig) && REGEX_AFTER.has(word));
  const copyQuoted = (q) => { // '…' "…" をそのまま
    let j = i + 1;
    while (j < n && code[j] !== q) { if (code[j] === '\\') j++; j++; }
    emit(code.slice(i, j + 1)); i = j + 1; sig = q; word = '';
  };
  const copyTemplate = () => { // ` から ${ か ` まで（i は ` か } の位置）
    let j = i + 1;
    while (j < n && code[j] !== '`' && !(code[j] === '$' && code[j + 1] === '{')) { if (code[j] === '\\') j++; j++; }
    if (code[j] === '`') { emit(code.slice(i, j + 1)); i = j + 1; sig = '`'; word = ''; return; }
    emit(code.slice(i, j + 2)); i = j + 2; tpl.push(depth); depth++; sig = '{'; word = '';
  };
  while (i < n) {
    const c = code[i], d = code[i + 1];
    if (c === ' ' || c === '\t' || c === '\r') { if (pend !== '\n') pend = ' '; i++; continue; }
    if (c === '\n') { pend = '\n'; i++; continue; }
    if (c === '/' && d === '/') { while (i < n && code[i] !== '\n') i++; continue; }
    if (c === '/' && d === '*') { const e = code.indexOf('*/', i + 2); const body = code.slice(i, e + 2); if (body.includes('\n')) pend = '\n'; else if (pend !== '\n') pend = ' '; i = e + 2; continue; }
    if (c === '\'' || c === '"') { copyQuoted(c); continue; }
    if (c === '`') { copyTemplate(); continue; }
    if (c === '/' && regexOk()) { // 正規表現
      let j = i + 1, cls = false;
      while (j < n && (cls || code[j] !== '/')) { if (code[j] === '\\') j++; else if (code[j] === '[') cls = true; else if (code[j] === ']') cls = false; j++; }
      j++;
      while (j < n && /[a-z]/.test(code[j])) j++;
      emit(code.slice(i, j)); i = j; sig = '/'; word = ''; continue;
    }
    if (c === '{') { depth++; emit(c); i++; sig = c; word = ''; continue; }
    if (c === '}') {
      depth--;
      if (tpl.length && tpl[tpl.length - 1] === depth) { tpl.pop(); flush('}'); copyTemplate(); continue; }
      emit(c); i++; sig = c; word = ''; continue;
    }
    if (WORD.test(c)) { let j = i; while (j < n && WORD.test(code[j])) j++; const w = code.slice(i, j); emit(w); i = j; sig = w[w.length - 1]; word = w; continue; }
    emit(c); i++; sig = c; word = '';
  }
  return out.endsWith('\n') ? out : out + '\n';
}

const hash = (parts, len = 10) => { const h = createHash('sha256'); for (const p of parts) h.update(p); return h.digest('hex').slice(0, len); };

// できあがる物ぜんぶ（書きはしない）：{ files: Map(場所 → 中身), dir, font }
export function build() {
  const mods = moduleGraph(join(SRC, 'main.js'), { dynamic: true }).sort();
  const js = mods.map((p) => [p, strip(readFileSync(join(SRC, p), 'utf8'))]);
  const dir = `assets/js-${hash(js.flatMap(([p, s]) => [p, '\0', s, '\0']))}`;
  const fontBuf = readFileSync(join(SRC, FONT));
  const font = `assets/fonts/stick-hoshi.${hash([fontBuf], 8)}.woff2`;
  const files = new Map();
  for (const [p, s] of js) files.set(`${dir}/${p}`, s);
  files.set(font, fontBuf);
  files.set(`assets/${LICENSE}`, readFileSync(join(SRC, LICENSE)));
  files.set('index.html', page(dir, font));
  return { files, dir, font };
}

function page(dir, font) {
  let html = readFileSync(join(SRC, 'index.html'), 'utf8');
  const a = html.indexOf(START), b = html.indexOf(END);
  if (a < 0 || b < a) throw new Error('src/index.html に modulepreload の目印がない');
  const pre = [START, `<link rel="preload" href="./${font}" as="font" type="font/woff2" crossorigin>`,
    ...moduleGraph().map((p) => `<link rel="modulepreload" href="./${dir}/${p}">`), END].join('\n');
  html = html.slice(0, a) + pre + html.slice(b + END.length);
  const swap = (from, to) => { if (!html.includes(from)) throw new Error(`src/index.html に ${from} がない`); html = html.split(from).join(to); };
  swap(`'./${FONT}'`, `'./${font}'`);
  swap('src="./main.js"', `src="./${dir}/main.js"`);
  return html.replace(/^<!doctype html>\n/i, (m) => `${m}<!-- 自動で作るファイル・手で直さない（元は src/index.html・node tools/build.mjs）-->\n`);
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(new URL(import.meta.url).pathname)) {
  const { files, dir } = build();
  rmSync(join(root, 'assets'), { recursive: true, force: true });
  for (const [p, body] of files) { mkdirSync(dirname(join(root, p)), { recursive: true }); writeFileSync(join(root, p), body); }
  const size = (pre) => [...files].filter(([p]) => p.startsWith(pre)).reduce((s, [, b]) => s + Buffer.byteLength(b), 0);
  const raw = moduleGraph(join(SRC, 'main.js'), { dynamic: true }).reduce((s, p) => s + readFileSync(join(SRC, p)).length, 0);
  console.log(`書いた：${dir}（${files.size - 3} モジュール・${Math.round(size(dir) / 1024)}KB ← 元 ${Math.round(raw / 1024)}KB）`);
}
