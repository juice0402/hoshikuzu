import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeRng } from '../src/core/rng.js';
import { ROLE } from '../src/art/palette.js';
import { inspectPixels } from '../src/art/raster.js';
import { randomDNA, mutate, drawCreature, inspect, isGrounded, FRAMES, GROUND, BODY_PLANS, C_ROLE, LEAF_MIN, WARN_MIN } from '../src/art/creature.js';
import { randomPlant, drawPlant, P_SIZE, P_ROLE, PLANT_FORMS, EVO_MIN } from '../src/art/plant.js';
import { drawStrata, S_SIZE, S_ROLE } from '../src/art/traces.js';

// 進化の見た目（植物の守り・生き物の光合成と警告色・地層と化石）
const fnv = (s) => { let h = 2166136261 >>> 0; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h.toString(16); };
const img = (o) => o.pixels.map((r) => r.join(',')).join('/') + '|' + JSON.stringify(o.palette);
const count = (px, roles) => px.flat().filter((v) => roles.includes(v)).length;
const ENVS = [{}, { hue: 120, water: 0.8 }, { temp: -0.8, alien: 0.9 }, { light: 0.2, hue: 300 }, { form: 'sapling' }, { form: 'shrub', temp: 0.5 }];

test('新しいキーのない DNA は前と同じ絵（足す前に取った指紋と同じ）', () => {
  let cs = '';
  for (let i = 0; i < 300; i++) { let d = randomDNA(`g${i}`); if (i % 3 === 0) d = mutate(d, 'k', 1); for (let f = 0; f < FRAMES; f++) cs += img(drawCreature(d, f)); }
  assert.equal(fnv(cs), '239b1368', '生き物の絵が変わった');
  let pd = '', pp = '';
  for (let i = 0; i < 300; i++) { const d = randomPlant(`p${i}`, ENVS[i % ENVS.length]); pd += JSON.stringify(d); for (const f of [0, 1]) pp += img(drawPlant(d, f)); }
  assert.equal(fnv(pd), 'a17cca71', 'evo なしの植物の DNA が変わった');
  assert.equal(fnv(pp), '91eb185e', '植物の絵が変わった');
});

test('見えはじめる値より小さいキーは、ないのと同じ絵', () => {
  for (let i = 0; i < 80; i++) {
    const d = randomDNA(`low${i}`), low = { ...d, leaf: LEAF_MIN - 0.01, warn: WARN_MIN - 0.01 };
    for (let f = 0; f < FRAMES; f++) assert.deepEqual(drawCreature(low, f), drawCreature(d, f));
    const p = randomPlant(`low${i}`, ENVS[i % ENVS.length]), pl = { ...p, thorn: EVO_MIN.thorn - 0.01, toxin: EVO_MIN.toxin - 0.01, tall: EVO_MIN.tall - 0.01 };
    for (const f of [0, 1]) assert.deepEqual(drawPlant(pl, f), drawPlant(p, f));
  }
});

test('植物の DNA：evo があるときだけ thorn・toxin・tall がつく（ほかは evo なしと同じ）・背の高さで高い形がふえる', () => {
  for (let i = 0; i < 60; i++) {
    const env = ENVS[i % ENVS.length], a = randomPlant(`e${i}`, env), b = randomPlant(`e${i}`, { ...env, evo: { thorn: 0.6, toxin: 0.4, tall: 0 } });
    assert.ok(!('thorn' in a) && !('toxin' in a) && !('tall' in a));
    const { thorn, toxin, tall, ...rest } = b;
    assert.deepEqual(rest, a);
    for (const v of [thorn, toxin, tall]) { assert.ok(v >= 0 && v <= 1); assert.equal(Math.round(v * 100) / 100, v); }
    assert.ok(Math.abs(thorn - 0.6) <= 0.081 && Math.abs(toxin - 0.4) <= 0.081 && tall <= 0.081, '種ごとのずれは小さい');
    assert.deepEqual(randomPlant(`e${i}`, { evo: { thorn: 1 } }), randomPlant(`e${i}`, { evo: { thorn: 1 } }));
  }
  const tallForms = (t) => { let n = 0; for (let i = 0; i < 400; i++) if (['sapling', 'kelp'].includes(randomPlant(`t${i}`, { water: 0.3, evo: { tall: t } }).form)) n++; return n; };
  assert.ok(tallForms(1) > tallForms(0) * 1.4, `高い形がふえない ${tallForms(0)} → ${tallForms(1)}`);
});

test('植物の守り：400本×2こま 破綻なし・根元は y=15・とげ／毒の色／高い幹が見える', () => {
  let thornSeen = 0, thornN = 0, toxSeen = 0, toxN = 0, taller = 0, tallN = 0;
  for (let i = 0; i < 400; i++) {
    const r = makeRng('evo-test', i), form = PLANT_FORMS[i % PLANT_FORMS.length];
    const evo = { thorn: r.next(), toxin: r.next(), tall: r.next() };
    const d = randomPlant(`v${i}`, { form, hue: r.int(0, 359), evo }), plain = randomPlant(`v${i}`, { form, hue: d.hue });
    const tag = `seed v${i} ${d.form} ${JSON.stringify(evo)}`;
    const frames = [0, 1].map((f) => drawPlant(d, f));
    frames.forEach(({ pixels, palette }, f) => {
      const c = inspectPixels(pixels);
      assert.ok(c.ok, `${tag} こま${f} islands=${c.islands} holes=${c.holes}`);
      assert.equal(c.edge, 0, `${tag} はみ出し`);
      assert.equal(c.bottom, P_SIZE - 1, `${tag} 接地していない`);
      for (const row of pixels) for (const v of row) if (v) assert.ok(palette[v], `${tag} 色のない役わり ${v}`);
    });
    assert.deepEqual(frames[0].pixels.slice(14), frames[1].pixels.slice(14), `${tag} 根元が動いた`);
    const px = frames[0].pixels;
    if (d.toxin >= EVO_MIN.toxin) { toxN++; if (count(px, [P_ROLE.TOXIC]) > 0) toxSeen++; } else assert.equal(count(px, [P_ROLE.TOXIC]), 0);
    if (d.thorn >= EVO_MIN.thorn && d.form !== 'mushroom') { thornN++; if (count(px, [P_ROLE.PALE]) > count(drawPlant({ ...d, thorn: 0 }, 0).pixels, [P_ROLE.PALE])) thornSeen++; }
    if (d.tall >= EVO_MIN.tall) { tallN++; const top = (p) => p.findIndex((row) => row.some(Boolean)); if (top(px) < top(drawPlant({ ...plain, form: d.form }, 0).pixels)) taller++; }
  }
  assert.ok(toxSeen >= toxN * 0.95, `毒の色が見えない ${toxSeen}/${toxN}`);
  assert.ok(thornSeen >= thornN * 0.8, `とげが見えない ${thornSeen}/${thornN}`);
  assert.ok(taller >= tallN * 0.6, `背が高くならない ${taller}/${tallN}`);
});

test('生き物の光合成と警告色：300体×4こま 破綻なし・接地・目の場所は同じ・葉はどのこまにも', () => {
  for (let i = 0; i < 300; i++) {
    const r = makeRng('evo-cr', i), base = randomDNA(`w${i}`);
    const d = { ...base, bodyPlan: BODY_PLANS[i % BODY_PLANS.length], leaf: r.next(), warn: r.next() };
    if (!['biped', 'quad'].includes(d.bodyPlan)) d.legDev = 0; else d.legDev = Math.max(0.3, d.legDev);
    const plain = { ...d }; delete plain.leaf; delete plain.warn;
    const tag = `w${i} ${d.bodyPlan} leaf=${d.leaf.toFixed(2)} warn=${d.warn.toFixed(2)}`;
    const leafN = [];
    for (let f = 0; f < FRAMES; f++) {
      const a = drawCreature(d, f), b = drawCreature(plain, f), c = inspect(a.pixels);
      assert.equal(a.pixels.length, 32);
      assert.ok(c.ok, `${tag} こま${f} islands=${c.islands} clipped=${c.clipped}`);
      if (isGrounded(d)) assert.equal(c.feet, GROUND, `${tag} こま${f} の足もと ${c.feet}`);
      const eyes = (p) => p.flatMap((row, y) => row.map((v, x) => (v === ROLE.EYE ? `${x},${y}` : null)).filter(Boolean)).join(' ');
      assert.equal(eyes(a.pixels), eyes(b.pixels), `${tag} こま${f} 目の場所が変わった`);
      for (const row of a.pixels) for (const v of row) if (v) assert.ok(a.palette[v], `${tag} 色のない役わり ${v}`);
      leafN.push(count(a.pixels, [C_ROLE.LEAF, C_ROLE.LEAF_L]));
    }
    if (d.leaf >= LEAF_MIN) {
      assert.ok(Math.min(...leafN) > 0, `${tag} 葉が見えないこまがある ${leafN}`);
      assert.ok(Math.max(...leafN) <= Math.min(...leafN) * 2 + 4, `${tag} こまで葉の大きさが変わる ${leafN}`); // 葉の長さは同じ。体がつぶれる・のびると見えている所が少し変わる
    } else assert.equal(Math.max(...leafN), 0);
  }
});

test('警告色：あざやかで、模様が none でも出る・強いほど目立つ', () => {
  const sat = ([r, g, b]) => { const mx = Math.max(r, g, b) / 255, mn = Math.min(r, g, b) / 255, l = (mx + mn) / 2; return mx === mn ? 0 : (mx - mn) / (1 - Math.abs(2 * l - 1)); };
  const luma = ([r, g, b]) => 0.299 * r + 0.587 * g + 0.114 * b;
  for (let i = 0; i < 60; i++) {
    const d = { ...randomDNA(`warn${i}`), pattern: 'none' };
    const weak = drawCreature({ ...d, warn: 0.4 }), strong = drawCreature({ ...d, warn: 1 });
    assert.ok(sat(strong.palette[ROLE.MAIN]) >= 0.85, `warn${i} 体があざやかでない`);
    assert.ok(count(strong.pixels, [ROLE.ACCENT]) > count(drawCreature(d).pixels, [ROLE.ACCENT]), `warn${i} 模様が出ない`);
    const contrast = (p) => Math.abs(luma(p.palette[ROLE.MAIN]) - luma(p.palette[ROLE.ACCENT]));
    assert.ok(contrast(strong) >= 60, `warn${i} 体と差し色の明暗の差が小さい ${contrast(strong)}`);
    assert.ok(contrast(strong) >= contrast(weak) - 1 && count(strong.pixels, [ROLE.ACCENT]) >= count(weak.pixels, [ROLE.ACCENT]), `warn${i} 強いほうが目立たない`);
  }
});

test('光合成が強いと体に光る膜（GLOW）・葉の色は緑寄り', () => {
  let glow = 0;
  for (let i = 0; i < 60; i++) {
    const d = { ...randomDNA(`lf${i}`), bodyPlan: 'blob', legDev: 0 };
    const a = drawCreature({ ...d, leaf: 1 }), b = drawCreature(d);
    if (count(a.pixels, [ROLE.GLOW]) > count(b.pixels, [ROLE.GLOW])) glow++;
    const [r, g, bl] = a.palette[C_ROLE.LEAF];
    assert.ok(g >= r * 0.8 && g >= bl, `lf${i} 葉が緑寄りでない ${a.palette[C_ROLE.LEAF]}`);
  }
  assert.ok(glow >= 50, `光る膜が見えない ${glow}/60`);
});

test('地層：同じ seed なら同じ絵・1つのかたまりで穴なし・地面に立つ・層の数で高さが変わる・化石は層の中', () => {
  const PL = ['biped', 'quad', 'blob', 'floater', 'plantoid', 'crystal'];
  const cols = { stone: [130, 122, 112], soil: [118, 88, 62] };
  const heights = {};
  for (let n = 2; n <= 6; n++) for (let k = 0; k < 30; k++) {
    const layers = Array.from({ length: n }, (_, i) => ({ plan: PL[(i + k) % 6], hue: (i * 70 + k * 13) % 360, size: ((i + k) % 5) / 4, n: (i + k) % 4 }));
    const a = drawStrata(`st${k}`, layers, cols), tag = `${n}層 st${k}`;
    assert.deepEqual(a, drawStrata(`st${k}`, layers, cols), `${tag} 同じにならない`);
    const px = a.pixels, c = inspectPixels(px);
    assert.equal(px.length, S_SIZE); assert.equal(px[0].length, S_SIZE);
    assert.ok(c.islands === 1 && c.holes === 0, `${tag} islands=${c.islands} holes=${c.holes}`);
    for (let y = 0; y < S_SIZE; y++) for (const x of [0, S_SIZE - 1]) assert.ok(!px[y][x] || px[y][x] === ROLE.OUTLINE, `${tag} 左右ではみ出し`);
    assert.ok(px[0].every((v) => !v), `${tag} 上ではみ出し`);
    const bottom = px[S_SIZE - 1].filter((v) => v && v !== ROLE.OUTLINE).length;
    assert.ok(bottom >= 38 && bottom <= 46, `${tag} 下の行のはば ${bottom}`);
    for (const row of px) for (const v of row) if (v) assert.ok(a.palette[v], `${tag} 色のない役わり ${v}`);
    const rockTop = px.findIndex((row) => row.some((v) => v >= S_ROLE.LAYER));
    (heights[n] ??= []).push(S_SIZE - rockTop);
    // 化石は岩の中（まわり4つが岩か化石）
    const fossil = [S_ROLE.FOSSIL, S_ROLE.FOSSIL_D];
    let fn = 0;
    for (let y = 1; y < S_SIZE - 1; y++) for (let x = 1; x < S_SIZE - 1; x++) if (fossil.includes(px[y][x])) {
      fn++;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) assert.ok(px[y + dy][x + dx] >= S_ROLE.FOSSIL, `${tag} 化石が岩からはみ出し`);
    }
    if (layers.some((l) => l.n > 0)) assert.ok(fn > 0, `${tag} 化石がない`);
    else assert.equal(fn, 0);
  }
  const avg = (n) => heights[n].reduce((s, v) => s + v, 0) / heights[n].length;
  for (let n = 2; n <= 6; n++) assert.ok(Math.min(...heights[n]) >= 25 && Math.max(...heights[n]) <= 41, `${n}層の高さ ${heights[n]}`);
  assert.ok(avg(6) > avg(2) + 10, '層が多いほど高い');
});

test('地層：化石の形は体型ごとにちがう・層の数が範囲の外でも描ける', () => {
  const cols = { stone: [120, 120, 120], soil: [100, 80, 60] }, seen = new Set();
  for (const plan of ['biped', 'quad', 'blob', 'floater', 'plantoid', 'crystal']) {
    const { pixels } = drawStrata('form', [{ plan: 'blob', hue: 0, size: 0, n: 0 }, { plan, hue: 100, size: 0.8, n: 1 }], cols);
    seen.add(pixels.map((r) => r.map((v) => (v === S_ROLE.FOSSIL || v === S_ROLE.FOSSIL_D ? v : 0)).join('')).join('/'));
  }
  assert.ok(seen.size >= 5, `化石の形が体型で変わらない（${seen.size} 種類）`);
  for (const layers of [[], [{ plan: 'quad', hue: 10, size: 1, n: 3 }], Array.from({ length: 9 }, () => ({ plan: 'blob', hue: 200, size: 0.5, n: 3 }))]) {
    const c = inspectPixels(drawStrata('edge', layers, cols).pixels);
    assert.ok(c.islands === 1 && c.holes === 0, `層 ${layers.length} 個で破綻`);
  }
});
