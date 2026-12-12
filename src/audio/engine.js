// 音の土台（WebAudio・12/12）。音はぜんぶコードでその場で作る（mp3 などのファイルはない＝game-art-rule.md の C）
// ・音楽（BGM）と効果音（SE）は別の音量。音量は 0〜1 を2乗で（つまみの手ごたえが耳に合う）
// ・iPhone の消音モードでは鳴らさない（audioSession を ambient に＝ほかのアプリの音楽ともいっしょに流せる）
// ・はじめて画面をさわった時に作る（ブラウザの決まり）。見えない間は止める（電池）
// ・ここの乱数は Math.random（しくみの乱数とは別＝音で星の結果は変わらない）

export const R = (a, b) => a + Math.random() * (b - a);
export const pickOne = (a) => a[Math.floor(Math.random() * a.length)];
export const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

// 返すのは E（音の道具）。AudioContext がない所（node のテスト）では null
export function makeEngine(vol) {
  const AC = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
  if (!AC) return null;
  try { if (navigator.audioSession) navigator.audioSession.type = 'ambient'; } catch { /* ない端末 */ }
  let ctx;
  try { ctx = new AC({ latencyHint: 'playback' }); } catch { try { ctx = new AC(); } catch { return null; } }
  const sr = ctx.sampleRate;
  const gn = (v, to) => { const n = ctx.createGain(); n.gain.value = v; if (to) n.connect(to); return n; };
  const filt = (type, f, q = 0.7) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b; };
  const panner = (v) => { if (!ctx.createStereoPanner) return null; const p = ctx.createStereoPanner(); p.pan.value = v; return p; };
  // 残響：やわらかいノイズが消えていく形（はじめ 25ms はあける＝音がにごらない）
  const makeIR = (sec, dec) => {
    const len = Math.floor(sr * sec), b = ctx.createBuffer(2, len, sr), pre = Math.floor(sr * 0.025);
    for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); let l = 0; for (let i = pre; i < len; i++) { l = l * 0.55 + (Math.random() * 2 - 1) * 0.45; d[i] = l * Math.pow(1 - (i - pre) / (len - pre), dec); } }
    return b;
  };
  const noise = ctx.createBuffer(1, sr * 2, sr);
  { const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }

  // つなぎ方：音楽 → mus → 低音を通すフィルター lp（海の底でこもる）→ mv（音楽の音量）┐
  //           環境音（風・雨・海）→ env → mv                                            ├→ out → まとめて大きさをそろえる → スピーカー
  //           効果音 → se → sv（効果音の音量）                                          ┘
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -16; comp.ratio.value = 3; comp.attack.value = 0.01; comp.release.value = 0.4; comp.connect(ctx.destination);
  const out = gn(0.9, comp);
  const mv = gn(0, gn(2, out)), sv = gn(vol.se * vol.se, gn(2.8, out));
  const lp = filt('lowpass', 14000, 0.5); lp.connect(mv);
  const mus = gn(1, lp);
  const revM = ctx.createConvolver(); revM.buffer = makeIR(4.5, 2.4); revM.connect(lp);
  const revMIn = gn(1, revM);
  const env = gn(1, mv);
  const se = gn(1, sv);
  const revS = ctx.createConvolver(); revS.buffer = makeIR(2.4, 2.2); revS.connect(sv);
  const revSIn = gn(1, revS);

  const E = { ctx, gn, filt, panner, noise, mus, env, se, lp, mv, sv, revMIn, revSIn, bells: gn(1, mus) };
  E.bells.connect(gn(0.85, revMIn));
  E.now = () => ctx.currentTime;
  E.tg = (p, v, tc = 1.2) => p.setTargetAtTime(v, ctx.currentTime, tc);
  E.loopNoise = () => { const s = ctx.createBufferSource(); s.buffer = noise; s.loop = true; s.start(0, R(0, 1.9)); return s; };
  // 音の行き先：bus 'm' 音楽（鈴）・'env' 環境音・ほかは効果音。send＝残響へ送る量・pan＝左右
  E.route = (node, o) => {
    const ex = []; let o2 = node;
    if (o.pan != null) { const p = panner(o.pan); if (p) { node.connect(p); o2 = p; ex.push(p); } }
    const m = o.bus === 'm';
    o2.connect(m ? E.bells : o.bus === 'env' ? env : se);
    if (o.send) { const s = gn(o.send, m ? revMIn : revSIn); o2.connect(s); ex.push(s); }
    return ex;
  };
  // 1つの音（サイン波など）：f から f2 へすべる・a で立ち上がり d で消える
  E.tone = (o) => {
    const t = o.t, os = ctx.createOscillator(), a = ctx.createGain();
    os.type = o.type || 'sine'; os.frequency.setValueAtTime(o.f, t);
    if (o.f2) os.frequency.exponentialRampToValueAtTime(o.f2, t + (o.glide || o.d));
    a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(o.amp, t + (o.a || 0.005)); a.gain.exponentialRampToValueAtTime(0.0001, t + o.d);
    os.connect(a); const ex = E.route(a, o);
    os.start(t); os.stop(t + o.d + 0.05); os.onended = () => { [os, a, ...ex].forEach((n) => n.disconnect()); };
  };
  // ノイズの音（風・しぶき・ゴロゴロ）
  E.nz = (o) => {
    const t = o.t, s = ctx.createBufferSource(); s.buffer = noise; s.loop = true;
    const fl = filt(o.type || 'bandpass', o.f, o.q || 1); fl.frequency.setValueAtTime(o.f, t);
    if (o.f2) fl.frequency.exponentialRampToValueAtTime(o.f2, t + o.d);
    const a = ctx.createGain(); a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(o.amp, t + (o.a || 0.005)); a.gain.exponentialRampToValueAtTime(0.0001, t + o.d);
    s.connect(fl); fl.connect(a); const ex = E.route(a, o);
    s.start(t, Math.random() * 1.5); s.stop(t + o.d + 0.05); s.onended = () => { [s, fl, a, ...ex].forEach((n) => n.disconnect()); };
  };
  // 鈴（FM：はじめは金属のきらめき・すぐ丸い音に）。ratio で鈴・ガラス・木の音
  E.bell = (m, t, vel, o = {}) => {
    const f = mtof(m), dec = o.dec || 4, ratio = o.ratio || 3.01, idx = Math.max(0.05, o.idx == null ? 1.2 : o.idx);
    const c = ctx.createOscillator(), md = ctx.createOscillator(), mg = ctx.createGain(), a = ctx.createGain();
    c.frequency.value = f; md.frequency.value = f * ratio;
    mg.gain.setValueAtTime(f * idx * vel, t); mg.gain.exponentialRampToValueAtTime(f * 0.01 + 0.01, t + dec * 0.6);
    a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(0.2 * vel, t + 0.006); a.gain.exponentialRampToValueAtTime(0.0001, t + dec);
    md.connect(mg); mg.connect(c.frequency); c.connect(a);
    const ex = E.route(a, { bus: o.bus || 'm', send: o.send, pan: o.pan == null ? R(-0.6, 0.6) : o.pan });
    c.start(t); md.start(t); c.stop(t + dec + 0.05); md.stop(t + dec + 0.05);
    c.onended = () => { [c, md, mg, a, ...ex].forEach((n) => n.disconnect()); };
  };
  // ふくらむ和音の1音（効果音の光の和音）
  E.swell = (m, t, at, rel, amp, o = {}) => {
    const f = mtof(m), v = ctx.createGain();
    v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(amp, t + at); v.gain.exponentialRampToValueAtTime(0.0001, t + at + rel);
    const o1 = ctx.createOscillator(), o2 = ctx.createOscillator(); o1.frequency.value = f; o2.type = 'triangle'; o2.frequency.value = f * 1.003;
    const g2 = gn(0.35, v); o1.connect(v); o2.connect(g2);
    const ex = E.route(v, { bus: o.bus || 's', send: o.send == null ? 0.5 : o.send, pan: o.pan == null ? R(-0.4, 0.4) : o.pan });
    [o1, o2].forEach((x) => { x.start(t); x.stop(t + at + rel + 0.05); });
    o1.onended = () => { [o1, o2, g2, v, ...ex].forEach((n) => n.disconnect()); };
  };
  E.setMusic = (v, tc = 0.05) => E.tg(mv.gain, v * v, tc);
  E.setSe = (v) => E.tg(sv.gain, v * v, 0.05);
  E.running = () => ctx.state === 'running';
  // ブラウザの決まり：さわった時に、から音を1回鳴らして動かす
  E.kick = () => {
    try { const b = ctx.createBuffer(1, 1, 22050), s = ctx.createBufferSource(); s.buffer = b; s.connect(ctx.destination); s.start(0); } catch { /* 動かない時は次にさわった時 */ }
    if (ctx.state !== 'running') ctx.resume().catch(() => {});
  };
  return E;
}
