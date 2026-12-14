// 12/15 デバッグは工房とアプリでは開かない（src/core/where.js・main.js の上の壁の5回タップ）
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { isPublicPlace } from '../src/core/where.js';

const at = (href) => new URL(href);

test('工房（asobi-talk.com）は公開の場所', () => {
  assert.equal(isPublicPlace(at('https://asobi-talk.com/games-static/hoshi/'), {}), true);
  assert.equal(isPublicPlace(at('https://www.asobi-talk.com/games-static/hoshi/'), {}), true);
});

test('App Store のアプリ（ios-kobo の包み）は公開の場所', () => {
  assert.equal(isPublicPlace(at('kobo://localhost/index.html'), {}), true);
  assert.equal(isPublicPlace(at('file:///var/app/Game/index.html'), { APP_PLATFORM: 'ios' }), true);
  assert.equal(isPublicPlace(at('file:///var/app/Game/index.html'), { APP_SHARE_IMAGE() {} }), true);
});

test('試しのページ・手元・撮る道具では いまのまま開く', () => {
  assert.equal(isPublicPlace(at('https://abc123.claudeusercontent.com/index.html'), {}), false);
  assert.equal(isPublicPlace(at('http://localhost:8080/src/index.html'), {}), false);
  assert.equal(isPublicPlace(at('file:///home/me/hoshikuzu/index.html'), {}), false);
  assert.equal(isPublicPlace(at('https://not-asobi-talk.com/'), {}), false);
  assert.equal(isPublicPlace(undefined, undefined), false);
});

test('main.js の上の壁の5回タップは 公開の場所を見てから数える', () => {
  const src = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
  const line = src.split('\n').find((l) => l.includes('innerHeight * 0.1') && l.includes('isPublicPlace'));
  assert.ok(line, '上の壁のタップに isPublicPlace がない');
  assert.equal((src.match(/openDebug\(\);/g) || []).length, 1, 'デバッグを開く所は1つだけ');
});
