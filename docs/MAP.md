# 地図（どこに何があるか）

出口は index.html＋assets/（D）。いまは src/ をそのまま読む（工房に出す前に、まとめる形を決める）。

| 場所 | 中身 |
| --- | --- |
| index.html | 頭に modulepreload とフォントの先読み（tools/preload.mjs が書く・手で直さない）。遊ぶ人が開く画面（スマホ縦持ちが基本・横持ちは「縦にしてね」の絵だけ）。ボタンの行は画面のいちばん下（床）から上へつむ（--dock-b・3つより多くてもよい）、「写す」は上の壁の右（--corner-t・12/9 から。地上に降りたら宇宙へは戻らない＝「宇宙へ」はなし）、知らせは上の壁のまんなか（--toast-t）。#safe でノッチの余白をはかる。数字は出さない（年数・星屑の数・かかる量）。ボタンと知らせの見た目（CSS）：枠なしの1行（小さな絵＋ことば＋光の線）・左のはしをそろえた1列・右から左へすっと入る・光が線を左へ走りぬける・線は半透明でキラキラ揺らぐ・足りない間は線に光が右からたまる |
| assets/main.js | 最初の5分と観測の窓：セーブ hoshikuzu.v1（前の {dust, auto} から移しかえ）・resize で部屋の割りつけ（room.js）と動かない層をとっておく・毎こま 部屋のうしろ→窓の外（宇宙 space.js か地上 drawWindow）→窓わく・つる を低い解像度で重ねて整数倍→光の層を lighter で足す（部屋の光＋窓の中の光 fx）→影・場面ごとに出すボタン（buttons）・宇宙ではどこをさわっても集める・tick を1秒に1（生まれたての星は5倍）・放置の追いつき（開いたとき・ほかのアプリから戻ったとき resume。last は見えている間だけ進める）・材料は2つ（pick・1つめでボタンが入れかわる）・ゆらぎ（mutate・命がいる時）・写す shareNow（上の壁の右・#shot に大きく見せて長押しで保存・「送る」はアプリの window.APP_SHARE_IMAGE → Web の navigator.canShare の順・どちらもなければ出さない）・留守のあいだは job で1こま8msずつ早回し・カメラ camera（はじめて降りるまでは窓の外いっぱいに整数倍で寄る → はじめて降りると 3.4秒で引いて部屋が現れる・セーブの revealed）・こま数（静かな時30・さわった光／引く／惑星が生まれる間だけ60・シェア画像と横持ちの間は2）・デバッグ（画面のいちばん上を2秒半に5回 → openDebug・debugApi。場面へジャンプしたあとはセーブしない）・確かめ用の URL：?time= 時間帯・?season=0〜3 季節・?amp=0〜1 窓の季節の強さ・?life=sleep,herd など生き物のくらし（land/life.js の setLifeDebug）・drawWindow に lite も渡す |
| assets/fonts/ | ボタンの文字 Stick（OFL・12/9 ホログラムの漢字を足して 29KB・stick-hoshi.woff2＝かな・カナ全部＋ボタンとシェア画像の漢字・数字だけ・24KB）と OFL-Stick.txt。漢字を足したら tools/font_subset.py で作りなおす |
| src/view/share.js | シェア画像 1080×1350：窓の景色（10:9 に切る）＋惑星名・生まれてからの年・特徴（材料・めったに出ない地形かバイオーム・浮く島・町・種族の数）・歴史（大事なできごと3つ・番号は出さない）。文に漢字を足したら tools/font_subset.py |
| src/view/ui.js | makeDock（ボタンの行：場所・たまり具合・光の筋 sweep。要らないボタンは下の行から順に左の画面の外へ抜け（.out）、新しいボタンは少しあとに下から順に右から入る。出そろうまで押せない readyAt）・makeToast（できごとを絵だけで）・eventIcon |
| src/view/holo.js | 12/9：生き物のホログラム（index.html の #holo・左下の床の投影機から立ち上がる光の板）。makeHolo の show（名前と箇条書き・長い名前は字を小さく）／hide。窓の生き物のタップは main.js の tapWindow → things.js の pickCreature・14秒か ほかをタップで消える |
| src/view/creature-info.js | 12/9：ホログラムの中身 creatureInfo（名前と生態の箇条書き3〜5行・数字なし：すむ所・食べ方〈かる相手の名前〉・冬のすごし方〈冬ごもり・渡り＝land/life.js の lifeOf〉・共生・町・身の守り方〈毒・警告色・擬態・殻・トゲ・角〉・気温の好み・群れ〈しくみが social を出していれば ひとり・つがい・群れ・巣〉・速さ）。漢字はフォントにある物だけ（INFO_KANJI＝tools/font_subset.py の INFO） |
| src/view/icons.js | ボタンと知らせのドット絵 16×16（集める・磁石・降りる・宇宙へ・太陽・雪・雨・岩・氷・ふしぎな石・ゆらぎ・写す・送る・惑星・芽・家・彗星・衝突・かたむける・火山ほか） |
| src/view/forming.js | 生まれかけのスパイスの動き（見た目だけ・押してからの ms）：彗星（右上から・湯気の粒）・衝突（左上から・はじける光・地面の波・かけら）・火山（上がわのふちから煙と火の粉）・かたむける（うすい光）。drawSpiceFx（ドット）と drawSpiceGlow（光） |
| src/core/rng.js | seed つきの乱数 makeRng(...keys)・clamp |
| src/core/noise.js | なめらかな乱数 makeNoise（宇宙の惑星・地上・景色の地図で同じ物。view/planet.js からも同じ名前で使える） |
| src/art/palette.js | 色の役わり ROLE と makePalette |
| src/art/creature.js | 生き物 32×32：randomDNA・mutate・drawCreature(dna, frame)・FRAMES・motionOf・isGrounded・inspect（島・枠切れ・足もと）。体型6つ・頭の形4つ・ヒレ・角・多腕 |
| src/art/creature-plans.js | 体型ごとの描き方と4こまの動き（walk・crawl・float・sway・pulse） |
| src/art/raster.js | 大きさを選べる描く道具・inspectPixels（島・透過の穴） |
| src/art/plant.js | 植物 16×16：randomPlant(seed, env)・drawPlant(dna, frame) |
| src/art/giant.js | めったに出ない地形の大きな物 48×48：drawGiant('mushroom' 巨大キノコ｜'crystal' 結晶の木, seed, model.giant)。光る所は暗くしない |
| src/art/traces.js | 命の跡 32×32：drawTrace('mound' 塚（丸みの陰と土のすじ）｜'nest' 巣｜'reef' サンゴ｜'bones' 骨, seed, dna, 大きさ)・地層の崖 48×48 drawStrata(seed, layers, {stone, soil})（古い順の層・体型ごとの化石） |
| src/art/building.js | 建物 64×64：makeCulture（文明ごとの素材・色・くらす所・技術 tech）・randomBuilding（技術の段で建てられる物 FN_TECH と大きさ）・drawBuilding(dna, culture, add)（add＝文明の見た目を輪郭の前に足す） |
| src/art/building-civ.js | 文明の見た目（見た目だけ・12/8）：civLook（町の発明のはたらき・段・材料・エネルギー・住み方・場所・年月 → sig）・civAdd（発明の部品を わき・屋根・前・壁 にえらんで足す＝組み合わせで毎回ちがう／菌で育つ建物：菌糸・かさの光る点・棚のキノコ・小さなかさ・芽の家・垂れる光る糸。年月で4段）・civPalette（部品・畑・ガラス・胞子・菌糸・海の中の明かりの色）・CIV_GLOW（いつも光る役わり） |
| src/art/building-techparts.js | 発明の部品の絵（C_ROLE）：わき SIDE（風車・水車・水の塔／井戸・灯り・畑／温室・望遠鏡・倉／たる／タンク・炉・ガラスのかま・クレーン・気球の柱・薬草・かまど・建てたし）・屋根 ROOFS（旗／アンテナ／皿・換気・煙突・板／屋根の草・ドーム・灯台の火）・前 wall（柵・石垣・光の帯）・丸窓と潜水の鐘。段・材料・エネルギーで形が変わる |
| src/art/tent.js | 12/9：新しい町のはじめの1軒 drawTent（テント 64×64・文明の色）。land/town.js が若い町（発明なし・TENT_TICKS より若い）の1軒目に使う |
| src/art/building-under.js | 見えない所の町：drawUnder（地下＝丘の入り口と階段・たて穴とやぐら・換気の口・明かりとり・階段の小屋）・drawDeep（深い海＝海面 DEEP_WL から上に塔・浮き・浮かぶ床、下にドーム・管・明かり。泡と光の場所 fx） |
| src/sim/params.js | パラメータの辞書（02 の最小セット）・仮の係数 COEF（放置 maxAway・exactCatchUp・coarse、ゆらぎ mutagen*、生まれかけ formTicks・formHeat、軸の傾き tiltSwing・tiltCycle、ルール版5 の fuseChance・takeoverChance・plantEvo*・strataMax・eraMax）・地域 REGIONS（r0〜r2 陸・r3 浅い海・r4〜r6 岸・r7 深い海・r8 めったに出ない地形）と となり NEIGHBORS・RULE_VERSION 5。ルール版7：relRefresh・outgasWater・outgasN2・natStart・natImpact・natVolcano・natComet・starSwing・starCycle |
| src/sim/body.js | 体の部位（ルール版6）：部位のリスト dna.parts（種類 t・数 n・大きさ s・つく場所 at・左右 sym）・partsFromDna（前の DNA から同じ見た目の部位）・syncDevs（部位 → 前の器官の値＝前の絵の道具で描ける）・partTraits（脚・翼と重さ・ヒレ・腕と触手・目と触角・角とげ殻・しっぽ・えり → 働きとエネルギー）・mutateParts（大きく小さく・複製・分裂・結合・場所・左右・新しい部位・退化）・mixParts（まざる子）・partsSig |
| src/sim/tech.js | 発明（ルール版6）：はたらき FN（すみか・暖・涼・食・育てる・水・動かす・運ぶ・飛ぶ・もぐる・明かり・伝える・考える・治す・守る・たくわえる・きれいにする・調べる・金属とガラスを作る）×材料×エネルギー×作り方 の相性表・tryInvent（困りごとをまわりから・持っている発明を部品に・材料とエネルギーがあるか・相性・知識）・fuseTech（ふたつの町の技術から）・techEffects（ふえる・暑さ寒さ・考える・きれい・守る・とどく・飛ぶ・もぐる）・段 techLevelOf（終わりなし） |
| src/sim/geo.js | 星の地理（ルール版5・地形の変化はルール版6：低い解像度 TW×TH の変わった分 terraMaps・terraAt・lowElev。窓の場所とめったに出ない地形のまん中はもとのまま）・しくみと見た目で同じ物）：景色の地図5枚 lookMaps（key＝`${seed}:${惑星の名前}`）・めったに出ない地形 rollRare・地域 regionGeo（地図の1マスごとに 緯度×陸・岸＋浅い海・深い海＋めったに出ない地形 → 面積（緯度で小さく）・平均の緯度・気温と湿り気のくせ・海からの高さ。水の量 oceanFrac で海と岸の広さが変わる）・1マスの地域 regionAt |
| src/sim/world.js | シミュレーション（ルール版6：植物と個体群は、まとめて進める時も1 tick ずつ小さく積む（subSteps・関係と合いかたは k tick のあいだ同じ・かる数は刻みごとに）／空気・水・植物・栄養は r6 でこまかく丸める（r3 だと1 tick ずつの時だけ変化が消えていた）／気温も k tick ぶん追う／岩の風化／枯れた物 detritus と分解 decomp／似た系統をまとめる mergeSimilar／町の発明で出生 civBoost／町のあった土地 scar／地形 terraform（火山・隆起の帯・侵食と堆積・サンゴの島 → p.terra）／眠っていた命（ふたたびの命が地層の形に）。ルール版5：地域は地図から derive の area・geo／regionTemp（緯度・地図のくせ・山の高さ・深い海は底の熱）／regionWet・regionLight／habitatFit（岸は海から陸へのふみ台・めったに出ない地形のくせ）／移る先は 合っているか×あいているか（こみあうと広がる）／命は浅い海か、底の熱の強い星では深い海から／まざる子 fuseGenome・のっとり takeoverGenome（共生の相手がそばにいる枝分かれのうち運しだい・歴史に fusion／takeover・系統に mix）／植物の進化 plantEvolve（地域ごとに とげ thorn・毒 toxin・高い木 tall。plantReach で食べられる量・毒の草で死ぬ）／化石 bury（古い絶滅系統は分かれ目の特徴だけ strata・もっと古い物は時代 eras）と strataLayers（地層の絵の層）／前のセーブは migrate5 で地域を足して続く。ルール版4：前のセーブの系統には withGenes で遺伝子を足す・ecology.js の関係を出生と死に・光合成する系統も空気を変える・すみかが土をゆたかに・空きが多いと枝分かれしやすい＝適応放散・系統がいっぱいなら少ない系統が押し出される・関係から生まれたことを歴史に hunt／mutual／parasite／mimic／build／radiation・view に共生の相手 host と骨 fossils）：createUniverse・act（操作は次の tick に入る・log に残る。pick＝材料を2つ・mutate＝ゆらぎ・form＝すぐできる星（ラボとテスト用））・生まれかけ（ルール版3：材料のあと formTicks はどろどろで命なし・coolDown・formProgress）と4つのスパイス SPICES／spiceOpen／spice（彗星・衝突・かたむける・火山。順番で効き方が変わる・月は3つまで・傾き80度まで）・軸の傾き（極が温まる・陸の気候のうねり seasonSwing）・formPlanet（主＋まぜる物・星ごとのちがいは裏の数値）・step(s, k)（03 の 3 の 1〜8。k>1 はゆっくり変わる物だけ k 倍）・catchUpPlan／beginCatchUp／advance（長い留守はまとめて近似・およそ1日まで・log に idle）・replay・checkInvariants・view。ルール版7：まとめて進める時も刻みごとに関係（relations・pairs を使いまわし）と合いかた fitness を計算しなおす（relRefresh）・刻みのなかでいちばん少ない／多い数（totLo・totHi → 絶滅の判定と町の芽・町の少ない日）・窒素の散り方の直し・火山の息（outgasWater・outgasN2）・自然のできごと nature.js |
| src/sim/genome.js | 系統のゲノム（ルール版5：まざる子 fuseGenome（部品は半分ずつ・色は2つの間・得意な性質をもらう）・のっとり takeoverGenome（形は相手・色と性質は自分）。見た目の DNA＋耐性・呼吸・脳・協調・共生＋ルール版4の 食べ方 meat・毒 toxin・光合成 photo・共生の向き parasite・すみか作り builder）・withGenes（前のセーブに足す）・mutateGenome（ときどき大きく跳ぶ）・traits（派生値：目→見つける detect・角と殻→守り defense・しっぽ等→速さ speed・色と模様→目立つ colorful／とけこむ camo） |
| src/sim/naming.js | 12/9：生き物の名前（カタカナの和名ふう・見た目だけ）。部品＝くらし方・大きさ・毒・すむ所・色・模様・部位・体のつくり・モドキ/ダマシ。rootName（はじめの命）／childName（親の名前を受けつぎ、いちばん変わった所を1つ。まざる子は半分ずつ・のっとった子はヤドリ）／uniqueNames（同じ名前が生きている時）。world.js の newLineage で L.name・前のセーブは体から |
| src/sim/ecology.js | 生き物どうしの関係（ルール版4）relations：すみ分け（生き方が近いほど押し合う crowd）・かる／かられる（kill・prey）・毒と警告色・擬態（mimic）・共生と寄生（host・symB・symD）。系統の組×地域で計算。ルール版7：relations(…, pairs) で体どうしの相性を使いまわす（数だけ変えて計算しなおす時） |
| src/sim/civ.js | 文明（ルール版6：発明 tech.js で技術の木が育つ・失う・遺跡から再発見 rediscover・交易 trade（となりの地域・材料 imports と発明が伝わる・まざった発明）・移住 migrate・守る発明で争いに強い。ルール版5：町の場所の地域も効く＝海と深い海は水べの町・陸は体しだい・キノコの谷は菌と命の力・結晶の森は結晶・光る湖は光と結晶・浮かぶ岩の島は空の町で早く浮く・深い海は地熱。ルール版4は組み合わせ）：手段（腕・触手・共生・群れ swarm）・住み方（水べ・空・地下・陸＋さすらう nomad）・材料（重みつき）・エネルギーの道 ENERGY（火・電気・命の力・結晶・地熱・光。汚れ方がちがう）・技術の深さ・町どうし（出会い contact・道が伝わる adopt・争い war・まざる merge＝blend）・浮く町・遺跡（数が少ない日がつづくとほろびる・ほろびた系統はしばらく町を作らない・遺跡は12まで compactRuins）。ルール版7：町の芽は ctx.lo（刻みのいちばん少ない数）・町の少ない日は ctx.hi で判定 |
| src/sim/nature.js | 自然のできごと（ルール版7）：できあがって natStart tick あとから、1 tick あたりの確率で 小惑星（長い冬・大きな体ほど生きのこりにくい・陸の草が枯れる）・大きな噴火（灰で冷え・二酸化炭素・陸の土）・彗星（水と窒素）。星の明るさのうねり applyStar（lum0 にもとの明るさ・starCycle で1回り）。p.natural に回数 |
| src/sim/events.js | できごと（主なものは history に）・eventText（短い日本語） |
| src/view/pixels.js | 低い解像度の画面に置く道具（blit・hsl・present） |
| src/view/planet.js | 宇宙から見た惑星：表面の地図（色・高さ・つや・町あかり・めったに出ない地形の光 160×80）を状態が変わった時だけ作る（景色の地図5枚 look.js から1ドットずつ：高さで海か陸か → 気温×湿り気でバイオーム＝地上と同じ表 → 星ごとの色）。ドットごとに光を当てる（面の向き＋高さの傾き → 明るさ5段を網の目でまぜる → 海のつや → 雲と雲の影 → 夜の町あかり・めったに出ない地形の光 → 生まれたての溶岩 → 空気のふち）・drawBall（月など小さな球） |
| src/view/look.js | 星ごとの見た目（宇宙と地上で同じ・key は `${seed}:${惑星の名前}`。景色の地図とめったに出ない地形は src/sim/geo.js から＝しくみと同じ物）：色の組み合わせ makeColors（草の色相から海・岩・空気を回す7つの組み・材料であざやかさ・毎回ガラッと）・景色の地図5枚 lookMaps（気温・湿り気・陸か海か・平らか山か・ふしぎさ＝順位 0〜1／高さ elev と海の高さ seaLevel）・めったに出ない地形 rollRare（結晶の森・巨大キノコの谷・浮かぶ岩の島・光る湖。COEF.rareLook・スパイスと材料で少し出やすく・できあがった星だけ見せる rareShown）・窓から見る場所 spot（温帯／めったに出ない地形はふしぎさのいちばん高い所）・climateAt（地図の1か所の気温・湿り気・植物）・tintHue（色相だけ回す・明るさはそのまま） |
| src/view/space.js | 窓の外の宇宙：makeSpace（星雲を網の目で4段・星・太陽＝動かない背景と、にじむ星雲の小さな絵）・drawSpaceScene（星屑の円盤・惑星・輪・月・引き寄せの光・さわった光）・drawSpaceGlow（太陽のにじみ・光の筋・空気の輪・町あかり。惑星の面には星雲と光の筋をかけない）。輪と月は見た目だけ（惑星の seed と名前で決まる。衝突でふえた月 planet.moons をうしろに足す skyBodies(key, extra)）。軸の傾きはしくみの tilt（度）で回す（押すと main.js が少しずつ回して見せる）・衝突でできた月はかけらが集まってから大きくなる |
| src/view/room.js | コロニーの部屋：roomLayout（上の壁 約1割・窓 約6割・下の壁にボタン3行・床はのこり。ボタンの場所も）・ROOM（部屋の色）・ドット絵の層 drawRoomBack（壁・床の映りこみ・鉢植え）／drawRoomFront（窓わく・消えた光の帯・つる）・光の層 drawRoomGlow（屋内灯のにじみ）／drawRoomShade（なめらか・半分の解像度） |
| src/view/room-light.js | 部屋の明かりを窓の外と連動（12/8）：roomLight（外の光 → 屋内灯 lamp・部屋の色 dark／lite・窓のまわりのにじみ・床の日だまりと月あかり。宇宙の窓は屋内灯の夜）・tintRoom（低い解像度の画面に毎こま色を重ねる）・drawRoomLamp（点いた光の帯と床の光の柱）・drawRoomDay（なめらかな光。main.js の roomGlow が明かりの変わった時だけ描く） |
| src/view/scene.js | 窓の外の地上のまとめ役（テラリアのように決まった順に重ねる）：設計図 → 地形（横に M=7 ずつ広く）→ 光の背景（3秒ごと・くもり具合が変わった時）→ 毎こま 画面へ重ねる（12/9 から定点＝DRIFT 0。前は奥ほどずれが小さく80秒で往復）→ 空の天体・雲・浮く島 → 水面・雲の影 → ゆれる草 → 物 → 落ち葉 → 汚れ → 雨・雪 → 地平のゆらぎ → ガラスの上。光の層は drawWindowGlow。12/9 季節：窓の地域の季節の強さ（life.js の seasonOf）× 季節の時計（season.js）→ 地形の色は変わった時だけ（seasonLand）・天気の枠ごとの季節 |
| src/view/land/biome.js | バイオームの表（マイクラのように気温×湿り気）：荒れ地・溶岩の野・氷原・ツンドラ・寒い森・草原・森・湿地・サバンナ・砂漠・ジャングル・結晶の野。草の量・色・生える植物の形・地形のくせ（砂丘・小石・水たまり） |
| src/view/land/model.js | 地上の景色の設計図（04 の 7）：窓の場所の地域 where（ルール版5・regionAt）とその地域の植物の進化 flora.evo・窓から見る場所（look.js の spot）の 海からの高さ・気温・湿り気・植物 → バイオーム（近くの野＝窓の場所・遠くの丘＝極地と赤道）・海の近さ（水がふえると海が近づく）・山の高さ（平らな所ほど低い）・色は星ごとの色の組み合わせ（空は色相だけ回す）・空（酸素・二酸化炭素・うすい空気・汚れ）・もや・雪・草・水と氷・溶岩・浮く島・天気のめやす・rare（めったに出ない地形）と giant（大きな物の色）。段にまるめた key |
| src/view/land/sky.js | sunVisible（太陽がどれだけ空に見えているか＝山のうしろのにじみ・水の光の道を弱める・12/8）・時間帯（見た目だけ・12/9 から5分で1日 DAY_SEC 300・昼が約2/3 DAYLEN・何日め dayCount）・日ざし（暖色）とまわりの光（寒色）・空のグラデーション・星・太陽・月（満ち欠け）・輪の弧・雲（地面と同じ光） |
| src/view/land/terrain.js | buildLand（遠い山・近い丘・遠近法の地面・水と氷・岸。ドットごとに種類・地の色・面の向き・遠さ・季節用の cls（山・丘の草・野の草・土・浜・水…）と rank（雪のつもる順・岸からの近さ）。冬に岸から凍った水は smask（lightLand・composeLand・water.js が使う）。山の形 range・dome・spire（結晶の森は塔が多い）・valley（巨大キノコの谷）・丘の高さ hills・遠くの林は丸いかたまり）・lightLand（光を当てて段に・遠いほどかすむ・尾根のふちの光） |
| src/view/land/water.js | 水面：空と山がさかさに映る・さざ波・太陽の光の道・光る湖 |
| src/view/land/things.js | 12/9 夜：生き物は critters.js へ分けた（drawCritters に walk などの道具を h で渡す）・植物・大きな物・跡・建物の屋根の季節の形（season.js の seasonSprite をもとの絵にくっつけておく）・建物の足場と前の絵（events.js）・巣でくらす系統にも巣か塚・ほろびた種の骨は最後の1体が出ていったあと・止まっている間はふりむかない。12/9：歩ける所が窓のはしの先までつづく側は、生き物と乗り物が はしで折り返さずに外へ出ていき、2〜10秒して左右どちらか（つづく側）から入ってくる（walk の edge・edgeOf・enter）。ときどき気まぐれにふりむく。12/8：生き物と乗り物は奥行きをおぼえて行をとばない・群れは自分の足でついていく（先頭がふりむいてもとばない）・あらわれる／消える時は網の目で少しずつ（debugWalkers で確かめられる）・遺跡の草は3つの明るさ＋小さな花＋垂れるつた（上は建物の形が残る）・植物や建物や跡も出入りは網の目で（seen）・建物の場所は「町と何軒目か」で決める（ほかの町が育ってもとばない）・かる／にげるの向きは0.8秒に1回まで・行き止まりへは向かない・歩く場所はまず体の2.2倍より広い所。ルール版5：生き物は窓の場所の地域（model.where）から・光合成する系統と警告色の系統は lookDna で見た目に・すみつく系統は相手のわきに生える・地層の崖 strataSlots（drawStrata・古い絶滅系統の化石）。命の跡（すみか・最近ほろびた系統の骨・群れの町の大きな塚＝traceSlots）・生き物（ルール版4：見ている場所の系統から 多い2つ＋かる系統＋40秒ごとに入れかわる1つ・草を食べる系統は群れ・かる系統はかけより獲物はにげる・小さな共生の系統は相手の背に乗る）・建物（場所と絵は town.js・さすらう町はゆっくり動く・夜の窓はエネルギーの道の色 ENERGY_COL・深い海の町は海面から下を水の色に）・植物（バイオームの表で形・設計図ごとに場所・巨大キノコの谷はキノコと光る草が多い）・大きな物（結晶の木 7つ・巨大キノコは植物が育つとふえる＝giantSlots）・建物（建物の表：建材×手段×くらす所×技術。技術4段からは機械の建物がまじる・町が大きいほど数が多い・浮く町・遺跡は草にのまれる）・生き物（陸・水・空。walk で1体ごとに前のこまの場所をおぼえて歩く＝地形・雨・多い順が変わっても瞬間移動しない）。遠近：奥ほど小さく（役わりを見て縮める・目と窓は残す）・ゆっくり動く・空の物は地平に近い。光の色・かすみ・足もとの影・ふちの光 |
| src/view/land/town.js | 窓の町（things.js から分けた・12/8）：12/9 若い町の1軒目はテント（art/tent.js）・buildingSlots（生きている大きな町3つ＋新しい遺跡1つ・海の見える窓は沖に深い海の町を1つ。水べの町は水の上にも・まざった町は1つおきに相手の形・地下の町は入り口とたて穴など・深い海の町は海の行に）・overgrown（遺跡の草）・townFx（胞子がゆれて上る・泡が海面へ・海の中の明かりがにじむ）・nomadCamp（12/9：さすらう町の地面の家は70秒ごとに たたんで となりに建てなおす。浮く家だけ things.js でただよう） |
| src/view/land/weather.js | 天気（2分半ごと・晴れ／くもり／雨／雪／霧・12/9 季節で出やすさ：冬は雪・春は雨・夏は晴れと強い日ざし・秋は霧・常夏は雨季と乾季）とボタンの手ごたえ（雨→雨と窓の雨つぶ・冷やす→雪と窓の霜・温める→晴れて強い日ざしと地平のゆらぎ・ゆらぎ→オーロラと色の粒＝glow.js）・雨と雪（3つの奥行き・はね・水の輪）・ガラスの上 |
| src/view/land/wind.js | 風：手前の草の葉がゆれる（雪の下は出さない・春は葉のさきに花）・雲の影が流れる |
| src/view/land/life.js | 12/9：しくみの約束の名前を読むのはここだけ：lifeOf(L)＝winter（stay・sleep・migrate）・social（solo・pair・herd・colony）・group・窓に出す数 count（無い時は winter stay・草を食べて協調する系統は群れ・数は今のまま）／seasonOf(v, 地域)＝planet.regions[i].season → planet.seasonAmp → 0.35／nocturnal（目の大きい子・光る子）／setLifeDebug（?life・?amp） |
| src/view/land/season.js | 12/9：季節（見た目だけ・セーブしない）：seasonAt（1つの季節＝SEASON_DAYS 日・さいごの夜に次へ移って夜明けでなりきる・?season で止める）・seasonLook（雪・岸の氷・草木の色 tone・落葉・花・落ち葉・常夏の雨季と乾季）・seasonLand（地形の色を変わった時だけ）・seasonSprite（植物の色と落葉・屋根や葉の上の雪）・drawSeasonFx（秋の落ち葉・lite でへらす） |
| src/view/land/critters.js | 12/9：窓の生き物（things.js から分けた）：えらび方（多い2つ・かる系統・入れかわり・めったに見えない命・来たばかりの種）・冬のくらし winterPhase（冬ごもり＝巣か穴へ歩いて土にもぐる→雪に穴→春に出る／渡り＝1列でつづく側のはしへ・つづかない時は空へ・沖へ・奥へ小さく／冬も歩く＝ゆっくり・雪に足あと）・群れの形（ひとり・つがい・群れ・巣のまわりを出入り）・春の子ども kidScale・アクション（眠る・水を飲む・食べる・巣づくり・じゃれあい・かる）・新しい種ははしから（水から・空から・光の粒）・ほろびた種は最後の1体が出ていく（10体の上限より先） |
| src/view/land/acts.js | 12/9：アクションの絵：頭を下げる bowImg・体を低く squashImg・poseImg（食べる・飲む・眠る・巣づくり・もぐる）・草のゆれ・土ぼこり・光の粒・冬ごもりの穴・雪の足あと |
| src/view/land/events.js | 12/9：しくみのできごとを窓で（変わった時だけ・frameQuiet＝開いた時・星がかわった・tick がとんだ こまは演出しない）：civWatch（町の発明の数）・holdBuilding（新しい発明・テント → 家：その町の1軒に足場 SCAF 秒・外れるまで前の絵）・drawScaffold |
| src/view/land/islands.js | 空に浮く島：浮遊鉱石の星は草の島（草・岩・垂れる根・光る鉱石）、めったに出ない「浮かぶ岩の島」は大きな岩山の島（峰1つ＋小さな岩・うすいコケ・水のある星は細い滝） |
| src/view/land/glow.js | 地上のなめらかな光：地平のもや・太陽のにじみ・夕焼けの帯・光の筋・霧（朝・霧の日・雨）・花粉（春と夏に多い）・ほたる（夏の夜に多い・冬と秋はなし）・光る物・月のにじみ・ガラスのつやと夜の部屋の光の映りこみ |
| src/view/land/noise.js | 地上用のどこまでも続く2次元の乱数 |
| lab/index.html・lab.js | ドット絵ラボ（生き物100体と親子・動き・建物・植物・ならべる） |
| lab/sim.html・sim.js | シミュレーションラボ（時間倍率・推移・地域・系統と死因・文明・操作の記録） |
| tools/longrun.mjs | 長期の自動検証（開発者向け）：node tools/longrun.mjs --seeds 6 --hours 1,10,100 --mode both|exact|coarse [--json]。いくつもの星で、体・生き方・関係・陸と海の数・町・発明・星の様子・地層・セーブの大きさ・速さと、新しく出た体・生き方・発明の数を数え、通常と放置を中央値でくらべる（2倍・半分より大きい差に ⚠）。結果のまとめは docs/LONGRUN.md。長い時間は --save フォルダ（100時間ごとに途中を書く・同じコマンドでつづき）・--minutes M（M 分で止まる）・--names a,b・--seed-from K |
| tools/shot.mjs | 見た目の確かめ：場面のセーブを作ってスマホ縦で撮り、横に並べた1枚に（node tools/shot.mjs 出す.png [はば 高さ]・SHOT_SCENES=7,8 でしぼる・7〜12 は地上の時間帯つき・18〜21 は寄りと引き（revealed・tap・wait）・70〜85 は季節と生き物のくらし（season・amp・life も URL に）・playwright が要る）。index.html?time=0.6 で地上の時間帯を止められる |
| tools/motion.mjs | 動きの確かめ（12/8）：窓の場面を時計の早送りで見て、とび・ぱっと出る／消える・べた塗りの絵・ぶるぶるふりむくを数える（node tools/motion.mjs [秒] [場面]・things.js の debugThings を使う・ぱっと出る／消えるは画面の x つき＝窓の外ならはしの出入り） |
| src/debug/scenes.js | 場面のセーブ SCENES（shot.mjs とデバッグで同じ・32〜38 は生まれかけとスパイス・39〜44 はめったに出ない地形・45〜48 は生き物どうしの関係と町・65〜69 は文明の見た目＝菌で育つ町・地下の町の入り口・深い海の町・発明の部品・70〜85 は季節＝季節の強い窓と常夏の窓の春夏秋冬・かたむいた星の冬・冬ごもり・渡り・夜に眠る・巣のまわり・春の子ども・冬の足あと）・prepare（spices で順に押す）／advanceScene（少しずつ作る）・grow |
| src/debug/panel.js | デバッグの窓（開いた時だけ読む・数字を出してよいのはここだけ）：重さ（画面と描いたこま数・1こまの JS・いつも60こまにする）・裏の数値（しくみ・惑星・見た目＝星ごとの色・めったに出ない地形・窓の場所の地図の値・地域・系統・文明・できごと）・場面へジャンプ（もとのセーブにもどる＝読みなおし） |
| tools/preload.mjs | 起動で読むモジュールを調べて index.html の modulepreload を書く。import をふやした・へらしたら走らせる（tests/preload.test.mjs が見張る） |
| tests/ | node --test：season（12/9 窓：季節の時計・lifeOf と seasonOf の既定値・季節の見た目・地形の色は変わった時だけ・屋根の雪・冬のくらし・足場・ボタンに宇宙へがない）・v7（関係の使いまわし・通常の進み方・町の芽・窒素・火山の息・自然のできごと）・civ-look（文明の見た目：同じ町なら同じ絵・枠からはみ出さない・発明で部品が変わる・菌は育つ・深い海の明かりと泡）・v6（同じ法則・枯れた物・似た系統のまとめ・体の部位・発明・地形・前のセーブ）・regions（ルール版5：地図からの地域・めったに出ない地形の r8・前のセーブの移しかえ・岸から陸へ・まざる子とのっとり・植物の進化・化石の地層）・art-evo（草のとげ・毒・高さ／生き物の葉・警告色／地層の絵・前の DNA は同じ絵）・ecology（かる・毒と擬態・すみ分け・共生・跳ぶ変異・上限でも枝分かれ・町の組み合わせと出会い・命の跡の絵）・look（見た目は同じ星なら同じ・地図5枚・色がガラッと変わる・めったに出ない地形の出やすさ・4つが地上とシェアに出る・大きな物の絵）・forming（生まれかけ・順番・上限・replay・傾いた星の長い留守）・preload（modulepreload の一覧）・creature（絵）・world（建物と植物）・sim（再現・非負・寒冷化の選択・絶滅と再生・手なしの文明・浮く町・遺跡・材料を2つ・ゆらぎ・長い留守のまとめ）・walk（地上の生き物の歩き） |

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
- めったに出ない地形（見た目だけ）：1つあたり COEF.rareLook 0.025（4つで およそ10星に1つ）・スパイスと材料で最大 rareLookMax 2.5 倍
- ルール版5：fuseChance（共生の相手がそばにいる枝分かれが、まざる子になる強さ×共生）・takeoverChance・plantEvo（食べられる強さで守りがのびる）・plantEvoCost・plantToxin・strataMax・eraMax。調べ方（12/8）：同じ場面の作り方（gather 300・form・14000 tick）で 岩11・氷12 の星を数えると、町のできる星 前 15/23 → 18/23、陸と岸の町 17/143 → 45/222（氷の星はほとんど海の星なので陸の町はまだ少ない）
- 関係（ルール版4）：huntRate・symbiosisMin・photoLife・builderNutrient・radiation・nicheRoom（場所ぜんたいの広さ）・文明 civFade・civRest・maxRuins・civSwarm・civShare。町ができるかは本当に運しだい（12/8 しょーくん）
- 係数はぜんぶ src/sim/params.js の COEF。表示の色は src/view/

## 次（05 のロードマップ）
- Phase C の手ざわり：実機で最初の5分を見て時間を直す・音
- Phase D：泳ぐ動き・特殊建築 128×128・遺跡の絵（天気・季節・夜は 12/9 に窓へ）
- Phase E：設定・音量・音（シェア画像はできた）
