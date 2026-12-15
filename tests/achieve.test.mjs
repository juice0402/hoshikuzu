// 12/15 Game Center の実績（src/view/achieve.js・docs/kobo/gamecenter.json・tools/badges.mjs → docs/kobo/achievements/）
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { ACH_IDS, ACH_KEY, achOfEvent, makeAchieve } from '../src/view/achieve.js';
import { drawBadge, BADGES, SCALE, ACH_DIR, GC_PATH } from '../tools/badges.mjs';
import { pngFromGrid } from '../tools/icon.mjs';

const gc = JSON.parse(readFileSync(GC_PATH, 'utf8'));
const memStore = (init = {}) => { const m = { ...init }; return { getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, m }; };
const fakeWin = () => { const sent = [], on = {}; return { sent, on, APP_ACHIEVE: (id) => sent.push(id), addEventListener: (k, f) => { on[k] = f; } }; };

test('できごと → 実績（陸へは景色の変化をのぞく・遺跡は前の星の物だけ）', () => {
  assert.equal(achOfEvent({ type: 'planet' }), 'hoshi_planet');
  assert.equal(achOfEvent({ type: 'revival' }), 'hoshi_life');
  assert.equal(achOfEvent({ type: 'land', tags: {} }), 'hoshi_land');
  assert.equal(achOfEvent({ type: 'land', tags: { kind: 'field' } }), null);
  assert.equal(achOfEvent({ type: 'rediscover', tags: { old: 0 } }), 'hoshi_memory');
  assert.equal(achOfEvent({ type: 'rediscover', tags: {} }), null);
  assert.equal(achOfEvent({ type: 'tech' }), null);
  assert.equal(achOfEvent(null), null);
});

test('取るのは1回だけ・とっておく・開いた時と app-gamecenter で もう一度送る・アプリの外では何もしない', () => {
  const st = memStore(), w = fakeWin();
  const a = makeAchieve(w, st);
  assert.deepEqual(w.sent, []);
  a.events([{ type: 'planet' }, { type: 'planet' }, { type: 'civ' }]);
  a.planet({ rare: 'glowLake', under: false });
  assert.deepEqual(w.sent, ['hoshi_planet', 'hoshi_town', 'hoshi_rare']);
  assert.deepEqual(JSON.parse(st.m[ACH_KEY]), ['hoshi_planet', 'hoshi_town', 'hoshi_rare']);
  w.on['app-gamecenter']();
  assert.equal(w.sent.length, 6);
  const w2 = fakeWin(); makeAchieve(w2, st); // 開きなおし
  assert.deepEqual(w2.sent, ['hoshi_planet', 'hoshi_town', 'hoshi_rare']);
  assert.equal(makeAchieve({}, memStore()).give('hoshi_photo'), true); // APP_ACHIEVE のない Web
  assert.equal(makeAchieve(w, st).give('nope'), false);
  const bad = { getItem() { throw new Error('x'); }, setItem() { throw new Error('x'); } };
  assert.equal(makeAchieve(fakeWin(), bad).give('hoshi_life'), true); // 保存できなくても止まらない
});

test('gamecenter.json：ID は achieve.js と同じ・点は100まで・合計1000まで・名前は短く・Apple が受けつけない字なし・ja と en-US', () => {
  const ids = gc.achievements.map((a) => a.id);
  assert.deepEqual([...ids].sort(), [...ACH_IDS].sort());
  assert.ok(!('leaderboard' in gc), 'ランキングは入れない（数字なし）');
  let total = 0;
  const bad = (s) => [...s].some((ch) => { const o = ch.codePointAt(0); return o >= 0x1f000 || (o >= 0x2600 && o <= 0x27bf) || (o >= 0x2b00 && o <= 0x2bff) || o === 0xfe0f || o === 0x200d; });
  for (const a of gc.achievements) {
    assert.match(a.id, /^hoshi_[a-z0-9_]+$/);
    assert.ok(a.points >= 1 && a.points <= 100);
    total += a.points;
    for (const loc of ['ja', 'en-US']) for (const k of ['name', 'before', 'after']) {
      const s = a[loc][k];
      assert.ok(typeof s === 'string' && s.trim() && !s.includes('\n') && !bad(s), `${a.id} ${loc}.${k}`);
    }
    assert.ok([...a.ja.name].length <= 12, `${a.id} の名前は12字まで`);
    assert.equal(a.image, `achievements/${a.id}.png`);
  }
  assert.ok(total <= 1000);
});

test('バッジ：ぜんぶ 1024×1024 の RGB・tools/badges.mjs で作りなおしたものと同じ（手で直さない）', () => {
  for (const a of gc.achievements) {
    assert.ok(BADGES[a.id], `${a.id} の絵`);
    const png = readFileSync(resolve(ACH_DIR, `${a.id}.png`));
    assert.equal(png.readUInt32BE(16), 1024);
    assert.equal(png.readUInt32BE(20), 1024);
    assert.equal(png[25], 2, 'RGB');
    assert.ok(pngFromGrid(drawBadge(a.id, a.points), SCALE).equals(png), `node tools/badges.mjs で作りなおす（${a.id}）`);
  }
});
