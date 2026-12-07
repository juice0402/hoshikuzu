// 開くまでを速く：index.html に、起動で読むモジュールぜんぶの modulepreload を書く（node tools/preload.mjs）
// ふつうは main.js → その import → そのまた import…と、1段ずつしか取りに行けない（遅いネットだと往復の回数ぶん待つ）。
// 先に全部を並べておくと、いっぺんに取りに行ける。import をふやした・へらしたら、これを走らせる（tests/preload.test.mjs が見張る）
// 動的 import（デバッグの src/debug/）は入れない（開いた時だけ読む）
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';

const root = resolve(new URL('..', import.meta.url).pathname);
const START = '<!-- modulepreload：tools/preload.mjs が書く -->', END = '<!-- /modulepreload -->';

export function moduleGraph(entry = join(root, 'assets/main.js')) {
  const seen = new Set();
  const walk = (file) => {
    if (seen.has(file)) return;
    seen.add(file);
    const src = readFileSync(file, 'utf8');
    for (const m of src.matchAll(/^\s*(?:import|export)\s[^;]*?\sfrom\s+'([^']+)'/gm)) walk(resolve(dirname(file), m[1]));
    for (const m of src.matchAll(/^\s*import\s+'([^']+)'/gm)) walk(resolve(dirname(file), m[1]));
  };
  walk(entry);
  return [...seen].map((f) => `./${relative(root, f)}`);
}
export function preloadBlock(list = moduleGraph()) {
  const font = '<link rel="preload" href="./assets/fonts/stick-hoshi.woff2" as="font" type="font/woff2" crossorigin>';
  return [START, font, ...list.map((p) => `<link rel="modulepreload" href="${p}">`), END].join('\n');
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(new URL(import.meta.url).pathname)) {
  const p = join(root, 'index.html');
  const html = readFileSync(p, 'utf8');
  const a = html.indexOf(START), b = html.indexOf(END);
  const block = preloadBlock();
  const next = a >= 0 && b > a ? html.slice(0, a) + block + html.slice(b + END.length) : html.replace('</title>\n', `</title>\n${block}\n`);
  writeFileSync(p, next);
  console.log('書いた:', moduleGraph().length, 'モジュール');
}
