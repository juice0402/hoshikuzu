# 地図（どこに何があるか）

出口は index.html＋assets/（D）。いまは src/ をそのまま読む（工房に出す前に、まとめる形を決める）。

| 場所 | 中身 |
| --- | --- |
| index.html | 頭に modulepreload とフォントの先読み（tools/preload.mjs が書く・手で直さない）。遊ぶ人が開く画面（スマホ縦持ちが基本・横持ちは「縦にしてね」の絵だけ）。ボタンの行は画面のいちばん下（床）から上へつむ（--dock-b・3つより多くてもよい）、「宇宙へ」は上の壁（--corner-t）、知らせは上の壁のまんなか（--toast-t）。#safe でノッチの余白をはかる。数字は出さない（年数・星屑の数・かかる量）。ボタンと知らせの見た目（CSS）：枠なしの1行（小さな絵＋ことば＋光の線）・左のはしをそろえた1列・右から左へすっと入る・光が線を左へ走りぬける・線は半透明でキラキラ揺らぐ・足りない間は線に光が右からたまる |
| assets/main.js | 最初の5分と観測の窓：セーブ hoshikuzu.v1（前の {dust, auto} から移しかえ）・resize で部屋の割りつけ（room.js）と動かない層をとっておく・毎こま 部屋のうしろ→窓の外（宇宙 space.js か地上 drawWindow）→窓わく・つる を低い解像度で重ねて整数倍→光の層を lighter で足す（部屋の光＋窓の中の光 fx）→影・場面ごとに出すボタン（buttons）・宇宙ではどこをさわっても集める・tick を1秒に1（生まれたての星は5倍）・放置の追いつき（開いたとき・ほかのアプリから戻ったとき resume。last は見えている間だけ進める）・材料は2つ（pick・1つめでボタンが入れかわる）・ゆらぎ（mutate・命がいる時）・写す shareNow（左上・#shot に大きく見せて長押しで保存・「送る」はアプリの window.APP_SHARE_IMAGE → Web の navigator.canShare の順・どちらもなければ出さない）・留守のあいだは job で1こま8msずつ早回し・カメラ camera（はじめて降りるまでは窓の外いっぱいに整数倍で寄る → はじめて降りると 3.4秒で引いて部屋が現れる・セーブの revealed）・こま数（静かな時30・さわった光／引く／惑星が生まれる間だけ60・シェア画像と横持ちの間は2）・デバッグ（画面のいちばん上を2秒半に5回 → openDebug・debugApi。場面へジャンプしたあとはセーブしない） |
| assets/fonts/ | ボタンの文字 Stick（OFL・stick-hoshi.woff2＝かな・カナ全部＋ボタンとシェア画像の漢字・数字だけ・24KB）と OFL-Stick.txt。漢字を足したら tools/font_subset.py で作りなおす |
| src/view/share.js | シェア画像 1080×1350：窓の景色（10:9 に切る）＋惑星名・生まれてからの年・特徴（材料・バイオーム・浮く島・町・種族の数）・歴史（大事なできごと3つ・番号は出さない）。文に漢字を足したら tools/font_subset.py |
| src/view/ui.js | makeDock（ボタンの行：場所・たまり具合・光の筋 sweep。要らないボタンは下の行から順に左の画面の外へ抜け（.out）、新しいボタンは少しあとに下から順に右から入る。出そろうまで押せない readyAt）・makeToast（できごとを絵だけで）・eventIcon |
| src/view/icons.js | ボタンと知らせのドット絵 16×16（集める・磁石・降りる・宇宙へ・太陽・雪・雨・岩・氷・ふしぎな石・ゆらぎ・写す・送る・惑星・芽・家・彗星・衝突・かたむける・火山ほか） |
| src/view/forming.js | 生まれかけのスパイスの動き（見た目だけ・押してからの ms）：彗星（右上から・湯気の粒）・衝突（左上から・はじける光・地面の波・かけら）・火山（上がわのふちから煙と火の粉）・かたむける（うすい光）。drawSpiceFx（ドット）と drawSpiceGlow（光） |
| src/core/rng.js | seed つきの乱数 makeRng(...keys)・clamp |
| src/art/palette.js | 色の役わり ROLE と makePalette |
| src/art/creature.js | 生き物 32×32：randomDNA・mutate・drawCreature(dna, frame)・FRAMES・motionOf・isGrounded・inspect（島・枠切れ・足もと）。体型6つ・頭の形4つ・ヒレ・角・多腕 |
| src/art/creature-plans.js | 体型ごとの描き方と4こまの動き（walk・crawl・float・sway・pulse） |
| src/art/raster.js | 大きさを選べる描く道具・inspectPixels（島・透過の穴） |
| src/art/plant.js | 植物 16×16：randomPlant(seed, env)・drawPlant(dna, frame) |
| src/art/building.js | 建物 64×64：makeCulture（文明ごとの素材・色・くらす所・技術 tech）・randomBuilding（技術の段で建てられる物 FN_TECH と大きさ）・drawBuilding |
| src/sim/params.js | パラメータの辞書（02 の最小セット）・仮の係数 COEF（放置 maxAway・exactCatchUp・coarse、ゆらぎ mutagen*、生まれかけ formTicks・formHeat、軸の傾き tiltSwing・tiltCycle）・地域4つ・RULE_VERSION 3 |
| src/sim/world.js | シミュレーション：createUniverse・act（操作は次の tick に入る・log に残る。pick＝材料を2つ・mutate＝ゆらぎ・form＝すぐできる星（ラボとテスト用））・生まれかけ（ルール版3：材料のあと formTicks はどろどろで命なし・coolDown・formProgress）と4つのスパイス SPICES／spiceOpen／spice（彗星・衝突・かたむける・火山。順番で効き方が変わる・月は3つまで・傾き80度まで）・軸の傾き（極が温まる・陸の気候のうねり seasonSwing）・formPlanet（主＋まぜる物・星ごとのちがいは裏の数値）・step(s, k)（03 の 3 の 1〜8。k>1 はゆっくり変わる物だけ k 倍）・catchUpPlan／beginCatchUp／advance（長い留守はまとめて近似・およそ1日まで・log に idle）・replay・checkInvariants・view |
| src/sim/genome.js | 系統のゲノム（見た目の DNA＋耐性・呼吸・食性・脳・協調・共生）・mutateGenome・traits（派生値） |
| src/sim/civ.js | 文明：成り立つ条件・手のかわりの手段・くらす所 habitat（体から：水べ・空・穴・陸）・浮く町の条件・技術・汚れ・遺跡 |
| src/sim/events.js | できごと（主なものは history に）・eventText（短い日本語） |
| src/view/pixels.js | 低い解像度の画面に置く道具（blit・hsl・present） |
| src/view/planet.js | 宇宙から見た惑星：表面の地図（色・高さ・つや・町あかり 160×80）を状態が変わった時だけ作り、ドットごとに光を当てる（面の向き＋高さの傾き → 明るさ5段を網の目でまぜる → 海のつや → 雲と雲の影 → 夜の町あかり → 生まれたての溶岩 → 空気のふち）・drawBall（月など小さな球） |
| src/view/space.js | 窓の外の宇宙：makeSpace（星雲を網の目で4段・星・太陽＝動かない背景と、にじむ星雲の小さな絵）・drawSpaceScene（星屑の円盤・惑星・輪・月・引き寄せの光・さわった光）・drawSpaceGlow（太陽のにじみ・光の筋・空気の輪・町あかり。惑星の面には星雲と光の筋をかけない）。輪と月は見た目だけ（惑星の seed と名前で決まる。衝突でふえた月 planet.moons をうしろに足す skyBodies(key, extra)）。軸の傾きはしくみの tilt（度）で回す（押すと main.js が少しずつ回して見せる）・衝突でできた月はかけらが集まってから大きくなる |
| src/view/room.js | コロニーの部屋：roomLayout（上の壁 約1割・窓 約6割・下の壁にボタン3行・床はのこり。ボタンの場所も）・ROOM（部屋の色）・ドット絵の層 drawRoomBack（壁・床の映りこみ・鉢植え）／drawRoomFront（窓わく・光の帯・つる）・光の層 drawRoomGlow／drawRoomShade（なめらか・半分の解像度） |
| src/view/scene.js | 窓の外の地上のまとめ役（テラリアのように決まった順に重ねる）：設計図 → 地形（横に M=7 ずつ広く）→ 光の背景（3秒ごと・くもり具合が変わった時）→ 毎こま 画面へ重ねる（奥ほどずれが小さい・80秒で往復）→ 空の天体・雲・浮く島 → 水面・雲の影 → ゆれる草 → 物 → 汚れ → 雨・雪 → 地平のゆらぎ → ガラスの上。光の層は drawWindowGlow |
| src/view/land/biome.js | バイオームの表（マイクラのように気温×湿り気）：荒れ地・溶岩の野・氷原・ツンドラ・寒い森・草原・森・湿地・サバンナ・砂漠・ジャングル・結晶の野。草の量・色・生える植物の形・地形のくせ（砂丘・小石・水たまり） |
| src/view/land/model.js | 地上の景色の設計図（04 の 7）：しくみの値 → バイオーム（近くの野＝温帯・遠くの丘＝極地と赤道）・ 空の色（酸素で青・二酸化炭素でオレンジ・うすいと黒）・もや・地形（重力で高さ・材料で形）・雪・草の量と色・水の量と氷・溶岩・浮く島・天気のめやす。段にまるめた key |
| src/view/land/sky.js | 時間帯（見た目だけ・12分で1日・昼が約2/3）・日ざし（暖色）とまわりの光（寒色）・空のグラデーション・星・太陽・月（満ち欠け）・輪の弧・雲（地面と同じ光） |
| src/view/land/terrain.js | buildLand（遠い山・近い丘・遠近法の地面・水と氷・岸。ドットごとに種類・地の色・面の向き・遠さ）・lightLand（光を当てて段に・遠いほどかすむ・尾根のふちの光） |
| src/view/land/water.js | 水面：空と山がさかさに映る・さざ波・太陽の光の道・光る湖 |
| src/view/land/things.js | 植物（バイオームの表で形・設計図ごとに場所）・建物（建物の表：建材×手段×くらす所×技術。技術4段からは機械の建物がまじる・町が大きいほど数が多い・浮く町・遺跡は草にのまれる）・生き物（陸・水・空。walk で1体ごとに前のこまの場所をおぼえて歩く＝地形・雨・多い順が変わっても瞬間移動しない）。遠近：奥ほど小さく（役わりを見て縮める・目と窓は残す）・ゆっくり動く・空の物は地平に近い。光の色・かすみ・足もとの影・ふちの光 |
| src/view/land/weather.js | 天気（2分半ごと・晴れ／くもり／雨／雪／霧）とボタンの手ごたえ（雨→雨と窓の雨つぶ・冷やす→雪と窓の霜・温める→晴れて強い日ざしと地平のゆらぎ・ゆらぎ→オーロラと色の粒＝glow.js）・雨と雪（3つの奥行き・はね・水の輪）・ガラスの上 |
| src/view/land/wind.js | 風：手前の草の葉がゆれる・雲の影が流れる |
| src/view/land/islands.js | 浮遊鉱石の星の、空に浮く島（草・岩・垂れる根・光る鉱石） |
| src/view/land/glow.js | 地上のなめらかな光：地平のもや・太陽のにじみ・夕焼けの帯・光の筋・霧（朝・霧の日・雨）・花粉・ほたる・光る物・月のにじみ・ガラスのつやと夜の部屋の光の映りこみ |
| src/view/land/noise.js | 地上用のどこまでも続く2次元の乱数 |
| lab/index.html・lab.js | ドット絵ラボ（生き物100体と親子・動き・建物・植物・ならべる） |
| lab/sim.html・sim.js | シミュレーションラボ（時間倍率・推移・地域・系統と死因・文明・操作の記録） |
| tools/shot.mjs | 見た目の確かめ：場面のセーブを作ってスマホ縦で撮り、横に並べた1枚に（node tools/shot.mjs 出す.png [はば 高さ]・SHOT_SCENES=7,8 でしぼる・7〜12 は地上の時間帯つき・18〜21 は寄りと引き（revealed・tap・wait）・playwright が要る）。index.html?time=0.6 で地上の時間帯を止められる |
| src/debug/scenes.js | 場面のセーブ SCENES（shot.mjs とデバッグで同じ・32〜38 は生まれかけとスパイス）・prepare（spices で順に押す）／advanceScene（少しずつ作る）・grow |
| src/debug/panel.js | デバッグの窓（開いた時だけ読む・数字を出してよいのはここだけ）：重さ（画面と描いたこま数・1こまの JS・いつも60こまにする）・裏の数値（しくみ・惑星・地域・系統・文明・できごと）・場面へジャンプ（もとのセーブにもどる＝読みなおし） |
| tools/preload.mjs | 起動で読むモジュールを調べて index.html の modulepreload を書く。import をふやした・へらしたら走らせる（tests/preload.test.mjs が見張る） |
| tests/ | node --test：forming（生まれかけ・順番・上限・replay・傾いた星の長い留守）・preload（modulepreload の一覧）・creature（絵）・world（建物と植物）・sim（再現・非負・寒冷化の選択・絶滅と再生・手なしの文明・浮く町・遺跡・材料を2つ・ゆらぎ・長い留守のまとめ）・walk（地上の生き物の歩き） |

## 軽さ（12/7 夜・サーバーの Chrome は絵をソフトで描くので、数字はくらべる用）
- 電池と熱：静かな時は1秒に30こま（動きのある時だけ60）・canvas は不透明。ブラウザ全体の CPU 宇宙 46→31%・町 55→36%（390×844 dpr1）。JS は軽い（いちばん重いのは水面 drawWater）。重さのほとんどは画面への重ね
- 開くまで：modulepreload とフォントの先読み。往復100ms で はじめの1こま 1.03→0.91秒（ローカルは HTTP/1.1。本番の HTTP/2 ではもっと効くはず）
- 重い端末：描いたこまの間の平均が 45ms をこえて3秒つづくと、光の筋・粒・にじみをへらす（lite）
- 実機：iPad mini（第5世代）はなめらか（12/7 しょーくん）。fps の数字は、デバッグの「重さ」で「いつも60こま」にしてはかり、ここに1行
- 実機 Android 16（120Hz・1281×2412 dpr3.25・ドット 183×345 の7倍・Claude アプリ）・地上の雨（12/8 しょーくん）：いつも60 で描いた121/秒・1こまの JS 3.0ms（いちばん重い4.6）／自動の静かな時 31/秒・6.2ms（7.8）。JS は1こま 8ms の枠に収まる。120Hz では動きのある時に120こま描いていたので、次に描く時刻を刻んで60までにした（main.js の frame・90/120/144Hz でも平均60と30）

## 係数の目安（仮・試して直す）
- 1 tick ＝ 画面の「1万年」。惑星は星屑を150集めるとえらべる（材料を2つ）。命は誕生から1分ほど、町はおよそ 1〜3万 tick（ルール版2で、何もしないと町ができる星は3つに1つくらい）
- 留守：はじめの50分ぶんは1 tick ずつ、それより長い分は12 tick ずつまとめる。およそ1日より長い分は進めない。まとめても、しくみは小さな差で行き先が変わるので「ありうる世界」になる（テストもそれを見る）
- 生まれかけ（ルール版3）：材料のあと60 tick（1 tick＝1秒なので約1分・5倍速はできあがってから）。星屑150回＋生まれかけで、惑星ができるまで約2分。スパイスの値段は10〜15。同じスパイスは1秒に1回まで（連打した数だけ飛んでくる・main.js の spiceRun と hits）
- 係数はぜんぶ src/sim/params.js の COEF。表示の色は src/view/

## 次（05 のロードマップ）
- Phase C の手ざわり：実機で最初の5分を見て時間を直す・音
- Phase D：天気・季節・夜・泳ぐ動き・特殊建築 128×128・遺跡の絵
- Phase E：設定・音量・音（シェア画像はできた）
