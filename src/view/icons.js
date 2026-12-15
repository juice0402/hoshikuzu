// ボタンとできごとの小さなドット絵（16×16 の中にまんなか寄せ）。文字が読めなくても形で分かるように
// 1文字＝1ピクセル。'.' は透明。光は左上
const C = {
  w: [240, 244, 255], s: [196, 208, 255], y: [255, 214, 90], o: [255, 150, 60], r: [220, 84, 64],
  b: [168, 220, 255], B: [84, 144, 228], c: [128, 232, 240], g: [156, 158, 176], G: [92, 94, 112], k: [34, 38, 62],
  p: [176, 120, 255], P: [104, 60, 178], m: [244, 186, 255], n: [112, 212, 124], N: [58, 140, 82], e: [156, 112, 80],
};

export const ICONS = {
  gather: [ // 集める：まわりの粒がまんなかの光へ
    '................', '.s............s.', '..s..........s..', '...s...w....s...', '.......w........', '......wyw.......',
    '...wwwyyywww....', '......wyw.......', '.......w........', '...s...w....s...', '..s..........s..', '.s............s.',
  ],
  collector: [ // 引き寄せる：磁石と、すいよせられる粒（どこの国でも「引きつける」の形）
    '.s....s....s.', '...s.....s...', '.............', '.ww.......ww.', '.ww.......ww.', '.or.......or.',
    '.or.......or.', '.or.......or.', '.orr.....rrr.', '..orr...rrr..', '...orrrrrr...', '....rrrrr....',
  ],
  down: [ // 降りる：星へ向かう下の矢印
    '......ww......', '......ww......', '......ww......', '...wwwwwwww...', '....wwwwww....', '.....wwww.....', '......ww......',
    '..............', '.....BBBB.....', '...BBnnBBBB...', '.BBBBBnnBBBBB.', 'BBBnnBBBBBnnBB',
  ],
  back: [ // 宇宙へ：星から上の矢印
    '......ww......', '.....wwww.....', '....wwwwww....', '...wwwwwwww...', '......ww...s..', '.s....ww......', '......ww......',
    '..............', '.....BBBB.....', '...BBnnBBBB...', '.BBBBBnnBBBBB.', 'BBBnnBBBBBnnBB',
  ],
  warm: [ // 温める：太陽
    '.......y.......', '..y....y....y..', '...y.......y...', '.....ooooo.....', '....oyyyyyo....', '...oyyyyyyyo...', 'yy.oyyyyyyyo.yy',
    '...oyyyyyyyo...', '....oyyyyyo....', '.....ooooo.....', '...y.......y...', '..y....y....y..', '.......y.......',
  ],
  cool: [ // 冷やす：雪の結晶
    '......b......', '..b..bbb..b..', '...b..b..b...', '....b.b.b....', 'b....bwb....b', 'bbbbbwwwbbbbb',
    'b....bwb....b', '....b.b.b....', '...b..b..b...', '..b..bbb..b..', '......b......',
  ],
  rain: [ // 雨：雲としずく
    '....wwww......', '...wwwwwww....', '.wwwwwwwwwwww.', 'wwwwwwwwwwwwww', 'wwwwwwwwwwwwww', '.gggggggggggg.',
    '..............', '..b...b...b...', '.b...b...b....', '..............', '...b...b...b..', '..b...b...b...',
  ],
  rock: [ // 岩
    '....GGGG......', '...GgggGGG....', '..GgwggggGG...', '.GgwgggggggG..', '.GggggggggggG.',
    'GgggggggGgggGG', 'GggggggGggggGG', 'GgggggGgggggGG', '.GGGGGGGGGGGG.',
  ],
  ice: [ // 氷
    '.bbbbbbbbbbbb.', 'bwwbbbbbbbbbbB', 'bwbbbbbbbbbbbB', 'bbbbbbbbbwbbbB', 'bbbbbbbbwbbbbB',
    'bbbbbbbbbbbbbB', 'bbbwbbbbbbbbbB', 'bbwbbbbbbbbbbB', 'bbbbbbbbbbbbBB', '.BBBBBBBBBBBB.',
  ],
  mystic: [ // ふしぎな石：光る紫の石
    '......pp......', 'm....pmmP.....', '....pmmpPP....', '...pmmppPPP..m', '..pmppppPPPP..',
    '..pppppPPPPP..', '...pppPPPPP...', '....ppPPPP....', '.m...pPPP.....', '......PP......',
  ],
  // ---- 生まれかけの星のスパイス（ルール版3）----
  comet: [ // 彗星：光る頭と、右上へのびる尾
    '.............s', '...........ss.', '.........sbs..', '.......sbbs...', '.....sbbcb....', '....bbccb.....',
    '...bwwcb......', '..bwwwwb......', '..bwwwb.......', '...bbb........',
  ],
  impact: [ // 衝突：小さな星がぶつかって光がはじける
    '.gg...........', 'gGgg..........', 'gGGg.y........', '.gg.yoy.......', '....oyo.y.....', '...y.yww.y....',
    '.....wwBBBB...', '....y.BBnnBB..', '.....BBBBnnBB.', '....BBnnBBBBB.', '....BBBBBBnnB.', '.....BBBBBBB..',
  ],
  tilt: [ // かたむける：ななめの軸が通る星
    '..........w..', '.........w...', '.....BBBw....', '...BBnnwBB...', '..BBBBwBnnB..', '..BnnBwBBBB..',
    '..BBBwBBnnB..', '..BBwBBBBBB..', '...BwnnBBB...', '....wBBBB....', '...w.........', '..w..........',
  ],
  volcano: [ // 火山：山のてっぺんから火と煙
    '....gg.ggg....', '...gggg.gg....', '....gg..g.....', '......o.......', '.....oyo......', '....oyyyo.....',
    '....errre.....', '...eeerree....', '..eeeeerreee..', '.eeeeeeeeeeee.', 'eeeeeeeeeeeeee',
  ],
  // ---- できごとの知らせ ----
  planet: ['....BBBB....', '..BBnnBBBB..', '.BBBBnnBBBB.', 'wwBnnBBBBBww', '.BBBBBBnnBB.', '..BBBBBBBB..', '....BBBB....'],
  // 12/9 夜（ルール版9）：時代ごとのボタンと「空」
  nurture: [ // 育む：両手のような葉と、まわりの光の粒
    '..y.......y...', '.......n......', '.....nnnn.....', '..y..nNnn..y..', '...nnnNn......', '..nnnNNnnn....', '.nnN..N..nnn..',
    '......N.......', '...y..N...y...', '..eeeeeeeeee..', '.eeeeeeeeeeee.',
  ],
  spread: [ // 広げる：たねと胞子が右へ流れる
    '.........w....', '..n.....w.w...', '.nNn...w...s..', '..n..ww.......', '.....w....m...', '..wwww.......s',
    '.mNm..w...n...', '..m....w.nNn..', '........w.n...', '..s.....ww...m', '.............s',
  ],
  wisdom: [ // 知恵：町の上にともる小さな光
    '......yy......', '.....yyyy.....', '....ywwwwy....', '.....yyyy.....', '..s...yy...s..', '..............',
    '.....oooo.....', '....oooooo....', '...oooooooo...', '...wwwyywww...', '...wwwyywww...', '...wwwwwwww...',
  ],
  prosper: [ // 繁栄：ならんだ家の灯り
    '...o.......o...', '..ooo.....ooo..', '.ooooo...ooooo.', 'ooooooo.ooooooo', '.wyywy...wywyw.', '.wwwww...wwwww.',
    '.wyyww.o.wyyww.', '.wwwwwoooowwww.', '......wyyw.....', '......wkkw.....',
  ],
  explore: [ // 探求：町から空へのびる光の線
    '............wy', '...........wy.', '..........w...', '.........w....', '........w.....', '.......w......',
    '..s...b.......', '.....b........', '....b.........', '...oooo.......', '..oooooo......', '..wwyyww......',
  ],
  sky: [ // 空：雲と太陽としずく
    '........y.y...', '.........yyy..', '...www..yyoyy.', '..wwwwwwyyyy..', '.wwwwwwwwwy...', 'wwwwwwwwwwww..',
    '.sssssssssss..', '..............', '..b...b...b...', '.b...b...b....',
  ],
  // 12/10（ルール版12）：親のボタン。大気は sky の絵・生命は芽をのせた小さな命・文明は旗の塔と家
  life: [
    '.....n........', '....nNn.......', '.....N........', '...mmmmmm.....', '..mwmmmmmm....', '.mmmmmmkmmm...',
    '.mmmmmmmmmmm..', '.mmmmmmmmmmm..', '..mmmmmmmmm...', '...m.m..m.m...',
  ],
  civ: [
    '......oo......', '......ooo.....', '......w.......', '.....www......', '.....wyw......', '.....www......',
    '.ss..wyw..ss..', 'ssss.www.ssss.', 'sysy.wyw.sysy.', 'ssss.www.ssss.', 'gggggggggggggg',
  ],
  ret: [ // もどる（親を閉じる）：左へ帰る矢印
    '..w.........', '.ww.........', 'wwwwwwwww...', '.wwwwwwwwww.', '..w......ww.', '.........wws',
    '.........wws', '........wws.', '...wwwwwwws.', '...sssssss..',
  ],
  sprout: ['......nn..', '.nn..nnnn.', 'nnnn.nnN..', '.nNn.nN...', '...NnN....', '....N.....', '....N.....', '.eeeeeee..', 'eeeeeeeee.'],
  gone: ['...gggg...', '..gggggg..', '.ggkggkgg.', '.gggggggg.', '.gggggggg.', '.g.g..g.g.'],
  house: ['.....o.....', '....ooo....', '...ooooo...', '..ooooooo..', '.ooooooooo.', 'ooooooooooo', '.wwwwwwwww.', '.wwyywwkkw.', '.wwyywwkkw.', '.wwwwwwkkw.'],
  float: ['...wwww...', '...wkkw...', '.nnnnnnnn.', 'eeeeeeeeee', '.eeeeeeee.', '..eeeeee..', '...eeee...', '....ee....', '..........', '..s....s..'],
  ruin: ['..G.......', '.GgG...G..', '.GgG..GgG.', '.GgG..GgG.', '.GgG..GgG.', '.GgG..GgG.', 'GGGGGGGGGG'],
  bubble: ['......bb..', '.....b..b.', '.....b..b.', '......bb..', '.bbb......', 'b...b.....', 'b...b..b..', 'b...b.b.b.', '.bbb...b..'],
  // 12/9 夜（ルール版9 の2回め）：くだけた星（光るわれめ）・年表の星の回の区切り（小さな星）
  crack: ['....BBBB....', '..BBnoBBBB..', '.BBBBoyBBBB.', 'BBBBoyBoBBB.', '..o..yo..BB.', '.BBBo.yoBB..', '....B..BB...'],
  star: ['...y...', '...y...', '.yyyyy.', 'yyywyyy', '.yyyyy.', '..y.y..', '.y...y.'],
  // 横持ちのとき：縦にしてね（スマホの形）
  turn: ['.gggggggg.', 'gGGGGGGGGg', 'gGbbbbbbGg', 'gGbbbbbbGg', 'gGbbbbbbGg', 'gGbbbbbbGg', 'gGbbbbbbGg', 'gGbbbbbbGg',
    'gGbbbbbbGg', 'gGbbbbbbGg', 'gGbbbbbbGg', 'gGGGGGGGGg', 'gGGGwwGGGg', '.gggggggg.'],
};
// ゆらぎ（変異をうながす）：ねじれた2本の鎖と、ふしぎな光の粒
ICONS.mutate = [
  'm.p.....c..', '..psssssc.m', '...p...c...', '....pwc....', '.....w.....', '....cwp....',
  '...c...p...', '..csssssp..', '..c.....p..', 'm..c...p...', '....cwp..m.', '.....w.....',
];
// 写す：カメラ（シェア画像）
ICONS.camera = [
  '.....gggg.....', '.gggggwwggggg.', 'gwwwwbbbbwwwyg', 'gwwwbkkkkbwwwg', 'gwwbkcckkkbwwg',
  'gwwbkckkkkbwwg', 'gwwbkkkkkkbwwg', 'gwwwbkkkkbwwwg', 'gwwwwbbbbwwwwg', '.gggggggggggg.',
];
// 送る：右上へとぶ矢印と光の粒（シェア）
ICONS.send = [
  '.........wwww', '..........www', '.........w.ww', '........w...w', '.......w.....', '......w......',
  '.....w.......', '.s..w........', '...w.........', '..w.....s....', '.w...........', 'w.......s....',
];
ICONS.spark = ICONS.gather;
// 12/12 音：スピーカー（上の壁の左）・音を消した時・音楽（音符）・効果音（鈴）
ICONS.sound = [
  '.....w.......', '....ww...s...', '...www....s..', 'wwwwww..s..s.', 'wbbbww...s.s.',
  'wbbbww...s.s.', 'wwwwww..s..s.', '...www....s..', '....ww...s...', '.....w.......',
];
ICONS.mute = [
  '.....w.......', '....ww.......', '...www.......', 'wwwwww.g...g.', 'wbbbww..g.g..',
  'wbbbww...g...', 'wwwwww..g.g..', '...www.g...g.', '....ww.......', '.....w.......',
];
ICONS.note = [
  '....wwwwwwww', '....wwwwwwww', '....w......w', '....w......w', '....w......w',
  '....w......w', '.bbbw...bbbw', 'bbbbw..bbbbw', 'bbbbb..bbbbb', '.bbb....bbb.',
];
ICONS.bell = [
  '.....y.....', '....yyy....', '...yywyy...', '..yywyyyy..', '..ywyyyyy..',
  '..yyyyyyy..', '.yyyyyyyyy.', 'ooooooooooo', '.....o.....',
];

// canvas（16×16）に描く。dim のときは色をうすく
export const ICON_COLORS = C; // 12/15 実績のバッジ（tools/badges.mjs）も同じ色で

export function drawIcon(cv, key, dim = false) {
  const rows = ICONS[key] || ICONS.gather;
  const ctx = cv.getContext('2d');
  ctx.clearRect(0, 0, cv.width, cv.height);
  const h = rows.length, w = rows[0].length, x0 = Math.floor((cv.width - w) / 2), y0 = Math.floor((cv.height - h) / 2);
  rows.forEach((row, y) => [...row].forEach((ch, x) => {
    const c = C[ch];
    if (!c) return;
    const k = dim ? (v) => Math.round(v * 0.45 + 40) : (v) => v;
    ctx.fillStyle = `rgb(${k(c[0])},${k(c[1])},${k(c[2])})`;
    ctx.fillRect(x0 + x, y0 + y, 1, 1);
  }));
}
