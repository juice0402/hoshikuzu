// 12/15 遊ぶ人の場所（しょーくん「デバッグは工房とアプリでは開かないように」・App Store の「かくし機能は入れない」）
// 工房（asobi-talk.com）と App Store のアプリ（ios-kobo の包み：window.APP_PLATFORM・APP_SHARE_IMAGE・kobo://）は「公開の場所」
// 公開の場所では 上の壁の5回タップで デバッグを開かない。試しのページ（claude.ai）・手元（file:・localhost）・tools/shot.mjs は いまのまま
export function isPublicPlace(loc, win) {
  const host = String((loc && loc.hostname) || '').toLowerCase();
  const proto = String((loc && loc.protocol) || '').toLowerCase();
  if (/(^|\.)asobi-talk\.com$/.test(host)) return true;
  if (proto === 'kobo:') return true;
  if (win && (win.APP_PLATFORM || typeof win.APP_SHARE_IMAGE === 'function')) return true;
  return false;
}
