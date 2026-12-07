// Phase A ドット絵ラボ（05 の 2）：seed から100体・親子の世代くらべ
import { randomDNA, mutate, drawCreature, inspect, SIZE } from '../src/art/creature.js';

const $ = (id) => document.getElementById(id);

function canvasFor(dna) {
  const { pixels, palette } = drawCreature(dna);
  const c = document.createElement('canvas');
  c.width = SIZE; c.height = SIZE;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(SIZE, SIZE);
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
    const col = palette[pixels[y][x]];
    if (!col) continue;
    const i = (y * SIZE + x) * 4;
    img.data[i] = col[0]; img.data[i + 1] = col[1]; img.data[i + 2] = col[2]; img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const s = Number($('scale').value) * SIZE;
  c.style.width = c.style.height = `${s}px`;
  return { canvas: c, check: inspect(pixels) };
}

function cell(dna, onClick) {
  const d = document.createElement('div');
  d.className = 'cell';
  const { canvas, check } = canvasFor(dna);
  if (!check.ok) d.classList.add('bad');
  const s = document.createElement('small');
  s.textContent = `${dna.bodyPlan} ${dna.seed}`;
  d.append(canvas, s);
  if (onClick) d.onclick = () => onClick(dna);
  return { el: d, ok: check.ok };
}

function family(root) {
  const box = $('family');
  box.textContent = '';
  let gen = [root];
  for (let g = 0; g < 3; g++) {
    const row = document.createElement('div');
    row.className = 'row';
    gen.forEach((d) => row.append(cell(d).el));
    box.append(row);
    gen = gen.flatMap((d) => [1, 2, 3].map((k) => mutate(d, k))).slice(0, 9);
  }
}

function run() {
  const base = $('seed').value || 'hoshi';
  const grid = $('grid');
  grid.textContent = '';
  let bad = 0;
  for (let i = 0; i < 100; i++) {
    const { el, ok } = cell(randomDNA(`${base}-${i}`), family);
    if (!ok) bad++;
    grid.append(el);
  }
  $('stat').textContent = `破綻 ${bad} / 100`;
  family(randomDNA(`${base}-0`));
}

$('go').onclick = run;
$('scale').onchange = run;
run();
