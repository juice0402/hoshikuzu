// 出口（index.html＋assets/）が src/ とずれていないか（ずれたら node tools/build.mjs）・コメントと空白の取り方
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { build, strip, moduleGraph } from '../tools/build.mjs';

const root = new URL('..', import.meta.url).pathname;
const list = (d) => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? list(join(d, f)).map((x) => `${f}/${x}`) : [f]));

test('index.html と assets/ が src/ から作った物と同じ（ずれたら node tools/build.mjs）', () => {
  const { files } = build();
  for (const [p, body] of files) assert.ok(Buffer.from(body).equals(readFileSync(join(root, p))), `${p} が古い：node tools/build.mjs を走らせる`);
  const disk = list(join(root, 'assets')).map((p) => `assets/${p}`).sort();
  assert.deepEqual(disk, [...files.keys()].filter((p) => p.startsWith('assets/')).sort(), 'assets/ に今使わない物がある：node tools/build.mjs');
});

test('出口は index.html＋assets/ だけを相対で読む（src/ と ../ と / はじまりを使わない）', () => {
  const html = readFileSync(join(root, 'index.html'), 'utf8');
  assert.ok(html.includes('自動で作るファイル'));
  for (const m of html.matchAll(/(?:href|src)="([^"]+)"|url\('([^']+)'\)/g)) {
    const u = m[1] ?? m[2];
    if (/^(https?:|data:|#)/.test(u)) continue;
    assert.ok(u.startsWith('./assets/'), u);
  }
  assert.ok(!html.includes('./src/') && !html.includes('../'));
});

test('デバッグは起動で読まない（開いた時だけ）・でも assets/ には入っている', () => {
  assert.ok(!moduleGraph().some((p) => p.startsWith('debug/')));
  assert.ok(moduleGraph(undefined, { dynamic: true }).includes('debug/panel.js'));
});

test('strip：文字列・テンプレート・正規表現の中は変えない', () => {
  const src = [
    "// 行のコメント",
    "const a = 'x // y', b = \"/* z */\"; /* かたまり */",
    "const t = `いち ${ a + `に ${b}` }  //さん`;",
    "const r = /\\/\\/[a/]*/g.test(a) ? 1 : 2, d = 4 / 2 / 1;",
    "function f() {",
    "  return /a b/.source;",
    "}",
    "const n = a",
    "  - -1;",
  ].join('\n');
  const out = strip(src);
  assert.ok(!out.includes('行のコメント') && !out.includes('かたまり'));
  assert.ok(out.includes("'x // y'") && out.includes('"/* z */"') && out.includes('`いち ${a + `に ${b}`}  //さん`'));
  assert.ok(out.includes('/\\/\\/[a/]*/g') && out.includes('/a b/') && out.includes('4 / 2 / 1') && out.includes('- -1'));
  const run = (code) => new Function(`${code}; return [t, r, d, n, f()];`)();
  assert.deepEqual(run(out), run(src));
});
