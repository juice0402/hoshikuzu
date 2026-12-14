// 生き物のホログラム（12/9）：名前（src/sim/naming.js）と生態の箇条書き（src/view/creature-info.js）
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { grow } from '../src/debug/scenes.js';
import { view } from '../src/sim/world.js';
import { rootName, childName, nameText, uniqueNames } from '../src/sim/naming.js';
import { creatureInfo, INFO_KANJI } from '../src/view/creature-info.js';
import { mutateGenome } from '../src/sim/genome.js';

const v = view(grow('t-info', { gather: 300, form: 'rock', ticks: 4000 }));

test('名前はカタカナだけで、スマホの1行に入る長さ', () => {
  assert.ok(v.lineages.length > 0);
  for (const l of v.lineages) assert.match(l.name, /^[ァ-ヺー]{2,16}$/, l.name);
  const names = v.lineages.map((l) => l.name);
  assert.equal(new Set(names).size, names.length, 'いっしょに生きている系統の名前はかさならない');
});

test('同じ体なら同じ名前・分かれた子は親の名前を受けつぐ', () => {
  const L = v.lineages[0], a = rootName(L.genome, L.pops), b = rootName(L.genome, L.pops);
  assert.equal(nameText(a), nameText(b));
  const P = { name: a, genome: L.genome, pops: L.pops };
  for (let i = 0; i < 8; i++) {
    const g = mutateGenome(L.genome, `t-name-${i}`), c = childName(P, { ...g, dna: { ...g.dna, seed: `t-name-${i}` } }, L.pops);
    const same = ['kind', 'size', 'doku', 'where', 'color', 'mark', 'feat', 'stem'].filter((k) => a[k] && a[k] === c[k]);
    assert.ok(same.length >= 1, `${nameText(a)} → ${nameText(c)}`);
  }
  const list = uniqueNames([{ name: 'アオウオ' }, { name: 'アオウオ' }, { name: 'アオウオ' }]).map((x) => x.name);
  assert.equal(new Set(list).size, 3);
});

test('生態の箇条書きは3〜7行（ルール版22 から 7行まで）・数字なし・フォントにある漢字だけ', () => {
  const py = readFileSync(new URL('../tools/font_subset.py', import.meta.url), 'utf8');
  const strOf = (k) => (py.match(new RegExp(`^${k} = '([^']*)'`, 'm')) || [])[1] || '';
  assert.equal(strOf('INFO'), INFO_KANJI, 'tools/font_subset.py の INFO と同じ');
  const font = new Set(strOf('KANJI') + strOf('SHARE') + INFO_KANJI);
  for (const l of v.lineages) {
    const { name, lines } = creatureInfo(l, v);
    assert.equal(name, l.name);
    assert.ok(lines.length >= 3 && lines.length <= 7, lines.join('/'));
    for (const s of lines) {
      assert.doesNotMatch(s, /[0-9０-９]/);
      for (const ch of s.match(/[一-鿿]/g) || []) assert.ok(font.has(ch), `フォントにない漢字：${ch}（${s}）`);
    }
  }
});
