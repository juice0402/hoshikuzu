# 地図（どこに何があるか）

出口は index.html＋assets/（D）。いまは src/ をそのまま読む（工房に出す前に、まとめる形を決める）。

| 場所 | 中身 |
| --- | --- |
| index.html | 遊ぶ人が開く画面（スマホ縦持ちが基本・横持ちは「縦にしてね」の絵だけ）。ボタンの行は画面のいちばん下（床）から上へつむ（--dock-b・3つより多くてもよい）、「宇宙へ」は上の壁（--corner-t）、知らせは上の壁のまんなか（--toast-t）。#safe でノッチの余白をはかる。数字は出さない（年数・星屑の数・かかる量）。ボタンと知らせの見た目（CSS）：枠なしの1行（小さな絵＋ことば＋光の線）・左のはしをそろえた1列・右から左へすっと入る・光が線を左へ走りぬける・線は半透明でキラキラ揺らぐ・足りない間は線に光が右からたまる |
| assets/main.js | 最初の5分と観測の窓：セーブ hoshikuzu.v1（前の {dust, auto} から移しかえ）・resize で部屋の割りつけ（room.js）と動かない層をとっておく・毎こま 部屋のうしろ→窓の外（宇宙 space.js か地上 drawWindow）→窓わく・つる を低い解像度で重ねて整数倍→光の層を lighter で足す（部屋の光＋窓の中の光 fx）→影・場面ごとに出すボタン（buttons）・宇宙ではどこをさわっても集める・tick を1秒に1（生まれたての星は5倍）・放置の追いつき（開いたとき・ほかのアプリから戻ったとき resume。last は見えている間だけ進める）・カメラ camera（はじめて降りるまでは窓の外いっぱいに整数倍で寄る → はじめて降りると 3.4秒で引いて部屋が現れる・セーブの revealed） |
| assets/fonts/ | ボタンの文字 Stick（OFL・stick-hoshi.woff2＝かな・カナ全部＋使う漢字だけ・17KB）と OFL-Stick.txt。漢字を足したら tools/font_subset.py で作りなおす |
| src/view/ui.js | makeDock（ボタンの行：場所・たまり具合・入る／帰る・光の筋 sweep）・makeToast（できごとを絵だけで）・eventIcon |
| src/view/icons.js | ボタンと知らせのドット絵 16×16（集める・磁石・降りる・宇宙へ・太陽・雪・雨・岩・氷・ふしぎな石・惑星・芽・家ほか） |
| src/core/rng.js | seed つきの乱数 makeRng(...keys)・clamp |
| src/art/palette.js | 色の役わり ROLE と makePalette |
| src/art/creature.js | 生き物 32×32：randomDNA・mutate・drawCreature(dna, frame)・FRAMES・motionOf・isGrounded・inspect（島・枠切れ・足もと）。体型6つ・頭の形4つ・ヒレ・角・多腕 |
| src/art/creature-plans.js | 体型ごとの描き方と4こまの動き（walk・crawl・float・sway・pulse） |
| src/art/raster.js | 大きさを選べる描く道具・inspectPixels（島・透過の穴） |
| src/art/plant.js | 植物 16×16：randomPlant(seed, env)・drawPlant(dna, frame) |
| src/art/building.js | 建物 64×64：makeCulture（文明ごとの素材・色）・randomBuilding・drawBuilding |
| src/sim/params.js | パラメータの辞書（02 の最小セット）・仮の係数 COEF・地域4つ |
| src/sim/world.js | シミュレーション：createUniverse・act（操作は次の tick に入る・log に残る）・step（03 の 3 の 1〜8）・runFor・catchUp・replay・checkInvariants・view |
| src/sim/genome.js | 系統のゲノム（見た目の DNA＋耐性・呼吸・食性・脳・協調・共生）・mutateGenome・traits（派生値） |
| src/sim/civ.js | 文明：成り立つ条件・手のかわりの手段・浮く町の条件・技術・汚れ・遺跡 |
| src/sim/events.js | できごと（主なものは history に）・eventText（短い日本語） |
| src/view/pixels.js | 低い解像度の画面に置く道具（blit・hsl・present） |
| src/view/planet.js | 宇宙から見た惑星：表面の地図（色・高さ・つや・町あかり 160×80）を状態が変わった時だけ作り、ドットごとに光を当てる（面の向き＋高さの傾き → 明るさ5段を網の目でまぜる → 海のつや → 雲と雲の影 → 夜の町あかり → 生まれたての溶岩 → 空気のふち）・drawBall（月など小さな球） |
| src/view/space.js | 窓の外の宇宙：makeSpace（星雲を網の目で4段・星・太陽＝動かない背景と、にじむ星雲の小さな絵）・drawSpaceScene（星屑の円盤・惑星・輪・月・引き寄せの光・さわった光）・drawSpaceGlow（太陽のにじみ・光の筋・空気の輪・町あかり。惑星の面には星雲と光の筋をかけない）。輪と月は見た目だけ（惑星の seed と名前で決まる） |
| src/view/room.js | コロニーの部屋：roomLayout（上の壁 約1割・窓 約6割・下の壁にボタン3行・床はのこり。ボタンの場所も）・ROOM（部屋の色）・ドット絵の層 drawRoomBack（壁・床の映りこみ・鉢植え）／drawRoomFront（窓わく・光の帯・つる）・光の層 drawRoomGlow／drawRoomShade（なめらか・半分の解像度） |
| src/view/scene.js | 窓の外の地上のまとめ役（テラリアのように決まった順に重ねる）：設計図 → 地形（横に M=7 ずつ広く）→ 光の背景（3秒ごと・くもり具合が変わった時）→ 毎こま 画面へ重ねる（奥ほどずれが小さい・80秒で往復）→ 空の天体・雲・浮く島 → 水面・雲の影 → ゆれる草 → 物 → 汚れ → 雨・雪 → 地平のゆらぎ → ガラスの上。光の層は drawWindowGlow |
| src/view/land/biome.js | バイオームの表（マイクラのように気温×湿り気）：荒れ地・溶岩の野・氷原・ツンドラ・寒い森・草原・森・湿地・サバンナ・砂漠・ジャングル・結晶の野。草の量・色・生える植物の形・地形のくせ（砂丘・小石・水たまり） |
| src/view/land/model.js | 地上の景色の設計図（04 の 7）：しくみの値 → バイオーム（近くの野＝温帯・遠くの丘＝極地と赤道）・ 空の色（酸素で青・二酸化炭素でオレンジ・うすいと黒）・もや・地形（重力で高さ・材料で形）・雪・草の量と色・水の量と氷・溶岩・浮く島・天気のめやす。段にまるめた key |
| src/view/land/sky.js | 時間帯（見た目だけ・12分で1日・昼が約2/3）・日ざし（暖色）とまわりの光（寒色）・空のグラデーション・星・太陽・月（満ち欠け）・輪の弧・雲（地面と同じ光） |
| src/view/land/terrain.js | buildLand（遠い山・近い丘・遠近法の地面・水と氷・岸。ドットごとに種類・地の色・面の向き・遠さ）・lightLand（光を当てて段に・遠いほどかすむ・尾根のふちの光） |
| src/view/land/water.js | 水面：空と山がさかさに映る・さざ波・太陽の光の道・光る湖 |
| src/view/land/things.js | 植物（バイオームの表で形・設計図ごとに場所）・建物（文明ごと・町が大きいほど数が多い・浮く町・遺跡は草にのまれる）・生き物（陸・水・空）。遠近：奥ほど小さく（役わりを見て縮める・目と窓は残す）・ゆっくり動く・空の物は地平に近い。光の色・かすみ・足もとの影・ふちの光 |
| src/view/land/weather.js | 天気（2分半ごと・晴れ／くもり／雨／雪／霧）とボタンの手ごたえ（雨→雨と窓の雨つぶ・冷やす→雪と窓の霜・温める→晴れて強い日ざしと地平のゆらぎ）・雨と雪（3つの奥行き・はね・水の輪）・ガラスの上 |
| src/view/land/wind.js | 風：手前の草の葉がゆれる・雲の影が流れる |
| src/view/land/islands.js | 浮遊鉱石の星の、空に浮く島（草・岩・垂れる根・光る鉱石） |
| src/view/land/glow.js | 地上のなめらかな光：地平のもや・太陽のにじみ・夕焼けの帯・光の筋・霧（朝・霧の日・雨）・花粉・ほたる・光る物・月のにじみ・ガラスのつやと夜の部屋の光の映りこみ |
| src/view/land/noise.js | 地上用のどこまでも続く2次元の乱数 |
| lab/index.html・lab.js | ドット絵ラボ（生き物100体と親子・動き・建物・植物・ならべる） |
| lab/sim.html・sim.js | シミュレーションラボ（時間倍率・推移・地域・系統と死因・文明・操作の記録） |
| tools/shot.mjs | 見た目の確かめ：場面のセーブを作ってスマホ縦で撮り、横に並べた1枚に（node tools/shot.mjs 出す.png [はば 高さ]・SHOT_SCENES=7,8 でしぼる・7〜12 は地上の時間帯つき・18〜21 は寄りと引き（revealed・tap・wait）・playwright が要る）。index.html?time=0.6 で地上の時間帯を止められる |
| tests/ | node --test：creature（絵）・world（建物と植物）・sim（再現・非負・寒冷化の選択・絶滅と再生・手なしの文明・浮く町・遺跡） |

## 軽さ（12/7・tools なしの手はかり。サーバーの Chrome は絵をソフトで描くので実機より重い）
- 390×844：CPU 4倍おそい・dpr 1 で 宇宙 24fps・地上 24fps／dpr 3 で 宇宙 18fps・地上 21fps。読みこみ 0.3〜1秒。JS は軽く（いちばん重いのは水面 7%）、残りは画面への重ね。こまの平均が 34ms をこえて3秒つづくと、光の筋・粒・にじみをへらす（lite）。実機（iPhone・iPad）ではかりなおす

## 係数の目安（仮・試して直す）
- 1 tick ＝ 画面の「1万年」。惑星は星屑を150集めるとえらべる。命は誕生から1分ほど、町はおよそ 1〜3万 tick
- 係数はぜんぶ src/sim/params.js の COEF。表示の色は src/view/

## 次（05 のロードマップ）
- Phase C の手ざわり：実機で最初の5分を見て時間を直す・音
- Phase D：天気・季節・夜・泳ぐ動き・特殊建築 128×128・遺跡の絵
- Phase E：シェア画像（惑星名・景色・経過時間・特徴・歴史の短文）・設定・音量
