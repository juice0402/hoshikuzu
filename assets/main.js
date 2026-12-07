// 最初の10秒の芽（01 の 5・05 の Phase C の入口）：暗い宇宙に小さな光と「集める」
// いまは土台だけ。説明は出さず、押すと粒子が光に集まり、光が少し大きくなる
import { makeRng } from '../src/core/rng.js';

const cv = document.getElementById('sky');
const ctx = cv.getContext('2d');
const dustEl = document.getElementById('dust');
const SAVE_KEY = 'hoshikuzu.v1';

let state = { dust: 0, auto: 0, last: Date.now() };
try { state = { ...state, ...JSON.parse(localStorage.getItem(SAVE_KEY) || '{}') }; } catch {}

const rng = makeRng('sky', 'stars');
const stars = Array.from({ length: 120 }, () => ({ x: rng.next(), y: rng.next(), a: rng.range(0.2, 0.8) }));
let parts = [];

function resize() { cv.width = innerWidth * devicePixelRatio; cv.height = innerHeight * devicePixelRatio; }
addEventListener('resize', resize); resize();

document.getElementById('gather').onclick = () => {
  state.dust += 1;
  if (state.dust >= 10 && state.auto === 0) state.auto = 0.2; // 光が育つと自分で引き寄せはじめる
  const r = makeRng('burst', state.dust);
  for (let i = 0; i < 12; i++) parts.push({ a: r.range(0, Math.PI * 2), d: r.range(0.35, 0.6), t: 0 });
  save();
};

function save() { state.last = Date.now(); try { localStorage.setItem(SAVE_KEY, JSON.stringify(state)); } catch {} }

let prev = performance.now();
function frame(now) {
  const dt = Math.min(0.1, (now - prev) / 1000); prev = now;
  state.dust += state.auto * dt;
  const W = cv.width, H = cv.height, cx = W / 2, cy = H * 0.42, m = Math.min(W, H);
  ctx.fillStyle = '#04050b'; ctx.fillRect(0, 0, W, H);
  for (const s of stars) { ctx.fillStyle = `rgba(200,210,255,${s.a})`; ctx.fillRect(Math.round(s.x * W), Math.round(s.y * H), devicePixelRatio, devicePixelRatio); }
  const size = m * (0.01 + Math.min(0.08, Math.sqrt(state.dust) * 0.006));
  const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, size * 3);
  g.addColorStop(0, 'rgba(255,240,210,1)'); g.addColorStop(0.3, 'rgba(255,200,150,.6)'); g.addColorStop(1, 'rgba(120,120,255,0)');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, size * 3, 0, Math.PI * 2); ctx.fill();
  parts = parts.filter((p) => (p.t += dt * 1.6) < 1);
  for (const p of parts) {
    const d = p.d * m * (1 - p.t);
    ctx.fillStyle = `rgba(220,230,255,${1 - p.t})`;
    ctx.fillRect(cx + Math.cos(p.a) * d, cy + Math.sin(p.a) * d, 2 * devicePixelRatio, 2 * devicePixelRatio);
  }
  dustEl.textContent = Math.floor(state.dust).toLocaleString('ja-JP');
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
setInterval(save, 5000);
