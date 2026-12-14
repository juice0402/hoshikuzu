// パラメータの辞書（02 の 4 の最小セット）と仮の係数（03 の 4）。係数は試作で直す前提の「おすすめ」
// 凡例：F 固有値・S 変動状態・G 遺伝・D 派生・T 閾値。scope は保存の単位（planet / region / lineage / civ / universe）
export const RULE_VERSION = 23; // 23（12/15 しょーくん「押したごほうびは 星らしさの差」・art-irai#849 B2）：しめった家が出なかったのを直す（world.js townWet＝陸は 1.6 倍する前の湿り気・海の町は 空気の湿り気）・繁栄のしるしの間は 建物が多い大きな町（civ.js・prosperBuild）。町の早さは同じ・ 22（12/14 しょーくん「A と B を徹底的に」）：名前に体つき・部品・もよう（アシナガ・タレミミ・ブチ…）・大きく変わった子は新しい名前（naming.js・creature-look.js）。しくみは21と同じ（名前だけ）・ 21（12/14 しょーくん「生命の多様性」の③）：新しい体型（クラゲ・カタツムリ・多足・ヒトデ・タコ・カメ・ヤドカリ＝見た目だけ・進化でだけ）と星ごとの体型のくせ（src/sim/forms.js）。しくみは20と同じ
// 20 → 20（12/14 しょーくん「生命の多様性」の②）：体の部品（耳・触角・目の数・口・しっぽの先・もよう・毛＝見た目だけ・すむ所に少し合う）と星ごとの部品のくせ（src/sim/body-parts.js）。前のセーブの系統は前の見た目のまま
// 19（12/14 しょーくん「生命の多様性」の①）：体のつり合い（脚・首の長さ・手足の太さ・胴のかたち・頭の高さ＝見た目だけ）と星ごとの顔ぶれのくせ（src/sim/shape.js）。前のセーブの系統は前の見た目のまま
// 18（12/14 しょーくん「1〜3をバランスよく」）：町のけむりで星があたたまる・すすの土地で暗い色の子がまぎれる・くだける前に保管庫が家畜と草の種を守る・前の星の遺跡が窓に
// 17（12/13 しょーくん「町が星を変える→次の命・命が景色を変える」）：町の手入れ（畑・ため池・石の道・木を切る）が土地に残り、ゆっくりもどる・その土地に合う命がふえる・町の家畜が町のあとで野生にもどる（ノラ）・森が雨をよぶ・草食の群れが草原に・水べのすみか作りがため池を作る。16 16（12/12 しょーくん「バランスの残り」）：浮く体はただではない（重いほど浮きにくく・浮き袋のエネルギー＝浮遊ばかりにならない）・温めても冬はきびしいまま（winterKeep）・育むの出生はたし算・はたらかない首・くちばしは受けつがない・ボタンの向きが体感でわかる（雨で緑・町の前の知恵で かしこい命・探求で遠くへ行く発明・広げるを強く）。15（12/10 しょーくん「町を長持ちに」）：町が弱っても1季節は待つ civFade 300・うつるのは10分つづいた時だけ civMoveHold・生きている町は10まで civFoundMax・家族がうけついだ町は AI が言わない。14（12/10 しょーくん「生き物をふやす」）：体型 その2（虫・恐竜の二足・はねる子・もぐる子・コウモリ・けだま＝体の条件がそろうと進化で出る）・背中の板（暑さ）・光る器官（暗さ）・首が2つで頭が2つ。13（12/10）：新しい体型 ヘビ・鳥・魚・首・くちばし。前の版：12（12/10）親の階層・町の前の知恵
// 8：季節・渡り・群れ（地域ごとの季節の強さ・冬のすごし方 ねむる／渡る・群れと巣・時間のすみ分け）・地上に降りたあとは星屑が自然にたまる
// 9：時代ごとの操作（育む・広げる・知恵・繁栄・探求）・連打で弱くなる・あとから来る効き目（しるしと cause）・星の一生（町ができてからの危機・食い止める・崩壊・生まれ変わり・保管庫と遺跡）・コロニーの場所
// 3：材料のあとの「生まれかけ」（約1分）と4つのスパイス（彗星・衝突・かたむける・火山。回数と順番が効く）・軸の傾きと気候のうねり
// 4：生き物どうしの関係（すみ分け・かる／かられる・毒と警告色・擬態・共生と寄生・光合成する系統・すみか作り・大きな絶滅のあとの枝分かれ）。目・角・しっぽ・色・模様に働き
// 6：まとめて進める時も1 tick ずつ小さく積む（通常と放置で同じ法則）・枯れた物と分解する命・町の交易と移住・上限で似た系統をまとめる
// 5：地域を景色の地図から（極地・温帯・赤道×陸・岸＋浅い海・深い海＋めったに出ない地形）・まざる子（共生の相手とまざる・すみつく命ののっとり）・植物の進化（とげ・毒・高い木）・化石の地層
export const SCHEMA_VERSION = 1;

export const PARAMS = [
  { id: 'A01', key: 'mass', name: '質量', kind: 'F', scope: 'planet', min: 0.3, max: 3 },
  { id: 'A02', key: 'radius', name: '半径', kind: 'F', scope: 'planet', min: 0.4, max: 2 },
  { id: 'A03', key: 'gravity', name: '重力', kind: 'D', scope: 'planet', min: 0.1, max: 4 },
  { id: 'C08', key: 'light', name: '地表光量', kind: 'D', scope: 'planet', min: 0, max: 2 },
  { id: 'C01', key: 'temperature', name: '平均気温', kind: 'S', scope: 'planet', min: -150, max: 250 },
  { id: 'B02', key: 'oxygen', name: '酸素量', kind: 'S', scope: 'planet', min: 0, max: 5 },
  { id: 'B04', key: 'carbonDioxide', name: '二酸化炭素量', kind: 'S', scope: 'planet', min: 0, max: 5 },
  { id: 'B01', key: 'atmosMass', name: '大気総量', kind: 'D', scope: 'planet', min: 0, max: 10 },
  { id: 'E04', key: 'water', name: '水資源', kind: 'S', scope: 'planet', min: 0, max: 2 },
  { id: 'D01', key: 'liquidCover', name: '液体被覆率', kind: 'D', scope: 'planet', min: 0, max: 0.95 },
  { id: 'E09', key: 'nutrient', name: '栄養塩', kind: 'S', scope: 'region', min: 0, max: 1 },
  { id: 'F01', key: 'plantBiomass', name: '植物量', kind: 'S', scope: 'region', min: 0, max: 1 },
  { id: 'E06', key: 'floatMineral', name: '浮遊鉱石', kind: 'S', scope: 'planet', min: 0, max: 1 },
  { id: 'H01', key: 'population', name: '個体群数', kind: 'S', scope: 'lineage', min: 0, max: 1e7 },
  { id: 'H02', key: 'birthRate', name: '繁殖速度', kind: 'G', scope: 'lineage', min: 0.02, max: 0.3 },
  { id: 'H16', key: 'fitness', name: '適応度', kind: 'D', scope: 'lineage', min: 0, max: 1 },
  { id: 'H17', key: 'mutationRate', name: '変異率', kind: 'G', scope: 'lineage', min: 0.01, max: 0.3 },
  { id: 'G01', key: 'bodyPlan', name: '基本体型', kind: 'G', scope: 'lineage' },
  { id: 'G07', key: 'armDevelopment', name: '腕発達度', kind: 'G', scope: 'lineage', min: 0, max: 1 },
  { id: 'G09', key: 'legDevelopment', name: '脚発達度', kind: 'G', scope: 'lineage', min: 0, max: 1 },
  { id: 'G05', key: 'brainPotential', name: '脳発達度', kind: 'G', scope: 'lineage', min: 0, max: 1 },
  { id: 'G19', key: 'respiration', name: '呼吸方式', kind: 'G', scope: 'lineage', values: ['oxygen', 'chemo'] },
  { id: 'H04', key: 'diet', name: '食性', kind: 'G', scope: 'lineage', values: ['plant', 'omni'] },
  { id: 'I05', key: 'cooperation', name: '協調', kind: 'G', scope: 'lineage', min: 0, max: 1 },
  { id: 'I14', key: 'knowledge', name: '知識蓄積', kind: 'S', scope: 'civ', min: 0, max: 1e9 },
  { id: 'J03', key: 'techLevel', name: '技術蓄積', kind: 'S', scope: 'civ', min: 0, max: 6 },
  { id: 'J07', key: 'material', name: '建材傾向', kind: 'G', scope: 'civ' },
  { id: 'J18', key: 'pollution', name: '汚染量', kind: 'S', scope: 'planet', min: 0, max: 5 },
  { id: 'E20', key: 'creationEnergy', name: '創造エネルギー（星屑）', kind: 'S', scope: 'universe', min: 0, max: 1e12 },
  // 閉じた最小モデルのために足したもの
  { id: 'H11', key: 'tempCenter', name: '快適な気温（耐寒・耐熱）', kind: 'G', scope: 'lineage', min: -80, max: 150 },
  { id: 'H10', key: 'tempWidth', name: '耐えられる気温の幅', kind: 'G', scope: 'lineage', min: 8, max: 60 },
  { id: 'F18', key: 'symbiosis', name: '共生能力', kind: 'G', scope: 'lineage', min: 0, max: 1 },
  { id: 'A12', key: 'internalHeat', name: '内部熱', kind: 'S', scope: 'planet', min: 0, max: 1 },
  { id: 'I15', key: 'sapience', name: '知性成立度', kind: 'D', scope: 'lineage', min: 0, max: 1 },
  { id: 'G27', key: 'manipulation', name: '物体操作能力', kind: 'D', scope: 'lineage', min: 0, max: 1 },
];

// 仮の係数（おすすめ）。1 tick ＝ ゲームの中の「1期」
export const COEF = {
  tempBase: -80, tempLight: 85, tempGreenhouse: 30, tempInternal: 8, tempFollow: 0.04,
  heatBiasMax: 45, heatBiasDecay: 0.004, actionHeat: 7, actionRain: 0.06, actionEnrich: 0.15,
  photosynthesis: 0.004, respiration: 0.0000025, volcanism: 0.0006, atmosLoss: 0.0012,
  plantGrowth: 0.09, plantDeath: 0.012, plantAdapt: 0.01, plantWidth: 38,
  baseDeath: 0.03, misfitDeath: 0.15, shockDeath: 0.06, migrate: 0.02,
  capBase: 120, capPlants: 1400, organCost: 0.035,
  generation: 12, speciationChance: 0.18, maxLineages: 24, extinctGrace: 6,
  lifeChance: 0.03, civSapience: 0.5, civPopulation: 150, civTicks: 30,
  pollutionRate: 0.00035, maxCatchUp: 6000,
  // 放置（03 の 8）：留守は最大およそ1日ぶん。はじめの分は coarse tick ずつまとめ、最後の exactCatchUp は1 tick ずつ
  maxAway: 86400, exactCatchUp: 600, coarse: 12, // ルール版12（12/10 しょーくん「留守中の結果なんて誰もわからないから早くするのを優先」）：最後の1歩ずつは50分→10分（PC で 8時間の留守 約5〜7秒→約3.5秒・1時間 約1.5〜2.5秒→約0.5秒）
  // 「変異をうながす」：ふしぎな雨（mutagen 0〜1）が枝分かれと変異を強め、ゆっくり消える
  mutagenBoost: 2, mutagenAdd: 0.5, mutagenDecay: 0.004, mutagenRoom: 8,
  costs: { warm: 25, cool: 25, rain: 30, enrich: 30, mutate: 35, collector: 20, comet: 10, impact: 15, tilt: 10, volcano: 10, nurture: 30, spread: 25, wisdom: 40, prosper: 35, explore: 35 }, // ルール版9：育む・広げる（命の時代）・知恵・繁栄・探求（文明の時代）
  // 材料をえらべるまでの星屑（12/14 しょーくん「最初の集めるが長すぎる」：150 → 60 回）。星の重さのおまけは 150 集めたのと同じにする（formMassAt・結果は前と同じ）
  formAt: 60, formMassAt: 150,
  // 生まれかけ（ルール版3）：材料のあと formTicks（1 tick＝1秒で約1分・12/8 しょーくん）はどろどろで、命はまだ。熱は formHeat から冷えていく
  formTicks: 60, formHeat: 230, spiceWater: 0.14,
  // 軸の傾き（度）：極が夏に照らされて温まり、陸の気温が tiltCycle tick ごとにうねる（幅は傾き×tiltSwing）
  tiltSwing: 0.12, tiltCycle: 160,
  // 生き物どうしの関係（ルール版4・ecology.js）：かる速さ・共生する遺伝子のしきい・光合成する系統の空気への効き・すみかの土への効き・空きで枝分かれしやすくなる強さ
  // 文明：数が少ない日が civFade tick つづくとほろびる（ルール版15：30 → 300＝冬ひとつぶん。数がへった30秒で村や遺跡にならない）・ほろびた系統は civRest tick 町を作らない・遺跡は maxRuins までのこす（古い物は知識にまとめる）
  civFade: 300, civRest: 400, maxRuins: 12,
  civSwarm: 0.6, civShare: 0.002, // 群れで考えるしきい（協調×数）・出会った町の知識が伝わる速さ
  nicheRoom: 2.5,   huntRate: 0.05, symbiosisMin: 0.5, photoLife: 0.0000003, builderNutrient: 0.0000015, radiation: 2.5,
  // めったに出ない地形1つあたりの出やすさ（4つで およそ10星に1つ）と、スパイスで上がる上限（倍）。ルール版5からは地域 r8 としてしくみにも入る（src/sim/geo.js）
  rareLook: 0.025, rareLookMax: 2.5,
  // ルール版5：まざる子（共生の相手がそばにいる時の枝分かれのうち、まざる割合の強さ・すみつく命が相手の体をのっとる強さ）
  fuseChance: 0.35, takeoverChance: 0.22,
  // 植物の進化（地域ごと・世代ごと）：食べられるほど とげ・毒・高い木 がのびる（plantEvo）・食べられないとゆっくりもどる（plantEvoCost）
  plantEvo: 0.02, plantEvoCost: 0.01, plantToxin: 0.012,
  // 化石：絶滅した系統は strataMax まで「分かれ目の特徴」だけ残し、もっと古い物は地層の時代 eraMax にまとめる
  strataMax: 120, eraMax: 10,
  // ルール版6：まとめて進める時の小さな刻みの数（coarse 12 tick を3 tick ずつ・スマホの留守の早回しの重さと合わせて）・枯れた物のくさる速さ・分解する命の食べる速さ・死んだ命1つぶんの枯れた物
  weathering: 0.0005, // 岩の風化で二酸化炭素がへる速さ（あたたかく・しめった陸ほど）
  // ルール版7：relRefresh＝まとめて進める時も、刻みごとに関係（かる・押し合う・共生）と合いかたを計算しなおす（放置の方があたたかくなるくせを直した）
  // ルール版7：火山の息（底の熱1あたり・1 tick に地上へもどる水と窒素。底の熱がいちばん弱い 0.15 の時、重い星では水 0.4・窒素 0.5 くらいでつりあう）
  outgasWater: 0.0000043, outgasN2: 0.000004,
  // ルール版7：自然のできごと（できあがって natStart tick あとから・1 tick あたりの確率＝およそ 小惑星30時間・大きな噴火20時間・彗星12時間に1度）と、星の明るさのうねり（±starSwing・starCycle tick で1回り＝およそ50時間）
  natStart: 3600, natImpact: 0.0000093, natVolcano: 0.000014, natComet: 0.000023, starSwing: 0.035, starCycle: 180000,
  subSteps: 4, relRefresh: true, rot: 0.02, decompRate: 0.05, corpse: 0.00004,
  mergeDist: 0.45, // 系統がいっぱいの時に1つにまとめる「似ている」のしきい（生き方・体・気温の差の合計）
  civTrade: 0.001, // となりの地域の町どうしの交易で、知識が伝わる速さ
  // 地形（ルール版6）：何 tick ごとに変わるか・火山・隆起の帯の速さと動く周期・侵食と堆積・サンゴの島
  terraEvery: 600, terraVolcano: 0.004, terraUplift: 0.0015, terraCycle: 40000, terraErode: 0.02, terraReef: 0.004,
  maxTechs: 40, ruinTechs: 12, // 1つの町が持つ発明の数（処理の上限。古い物は記録へ）・遺跡に残す発明の数（再発見のたね）
  // ---- ルール版8：季節・渡り・群れ（src/sim/nature.js）----
  // 季節の形（nature.js の seasonCurve）：傾き seasonTilt 度で極がいちばん強く・軌道のゆがみ seasonEcc で星ぜんたいが強く（傾きもゆがみもない星は季節なし）。緯度の重みは seasonCurve の中（0.1＋0.9×緯度^1.2）・場所の強さ seasonKind（陸・岸・浅い海・深い海）
  seasonEcc: 0.2, seasonTilt: 23, // 12/9：地球くらいの傾き（23度）で温帯にはっきりした四季
  tiltFlat: 0.2, tiltBig: 0.08, // 自然の軸の傾き（nature.js の tiltOf）：ほぼ0（季節なし）の星の割合・40〜70度の大きく傾いた星の割合（ほかは 10〜35度）
  seasonKind: { land: 1, rare: 1, coast: 0.8, sea: 0.45, deep: 0.04 },
  // 冬の寒さ：その地域の気温が winterWarm 度より低いほど寒い（winterSpan 度でいちばん）・冬は季節の強さ×winterDrop 度ぶん冷える
  winterWarm: 28, winterSpan: 40, winterDrop: 30,
  // ルール版16（しょーくん「季節は残す」）：温めた分（heatBias のプラス）の winterKeep の割合は、冬の寒さに入れない＝温める連打は平均を上げるが、冬はきびしいまま（冷やすと冬はきびしくなる）
  winterKeep: 1,
  // ルール版16（しょーくん「押した時は体感で方向が変わって欲しい」）：雨 → 陸の草がすぐ rainPlant ふえ、しるしの間 rainGrow 倍まで よく育つ／町の前の知恵 → かしこい命の脳 wisdomBrain・協力 wisdomCoop（効き目は連打で弱い）／
  //   探求 → 発明が exploreInvent 倍まで出やすく・遠くへ行く発明に exploreNeed の重み／広げる → spreadMove・spreadRate（下の行）
  rainPlant: 0.05, rainGrow: 1, wisdomBrain: 0.06, wisdomCoop: 0.03, exploreInvent: 1, exploreNeed: 2,
  floatUpkeep: 1.2, // ルール版16：浮く体（浮遊）の浮き袋のエネルギー（体の大きさ0.5で翼1対の大きさ0.5くらい・body.js の partTraits）
  // 軌道のゆがみ（nature.js の orbitOf）：大きくゆがむ星の割合・いちばん大きいゆがみ（ほかの星は 0〜0.05 の小さいゆがみ・半分は 0.003 より小さい）
  eccRare: 0.08, eccMax: 0.35,
  // 冬のきびしさの形：季節の強さ・寒い時期の長さ・寒さの深さ の重み（そのあと地域の冬の寒さをかける）
  winterAmp: 0.4, winterLen: 0.8, winterHarsh: 1,
  // 乾季のきびしさ＝かわく時期の長さ×雨の動きの強さ×dryK・乾季に草を食べる命が減る（乾季のきびしさ1あたり・1 tick）
  dryK: 1.5, dryFood: 0.025,
  // 白夜と極夜（その長さ1あたり）：光合成する命が減る・目の大きい命は少しふえやすい
  polarPhoto: 0.02, polarEye: 0.08,
  // 冬に減る（冬のきびしさ1あたり・1 tick）：冬にそのまま（stay）の命・草を食べる命の食べ物不足
  winterDeath: 0.08, winterFood: 0.02,
  winterAvoid: 3, // 移る先をえらぶ時、冬と乾季に減る割合1あたり、その地域を避ける強さ（強すぎると海の命が陸へ上がりにくい）
  // ねむる：冬と乾季に減りにくい割合・出生が少ない（動ける季節が短い）・その間は隠れてかられにくい
  sleepSave: 0.8, sleepBirth: 0.15, sleepHide: 0.5,
  // 渡る：おだやかなとなりがあれば冬に減りにくい割合・旅のコスト・となりへ流れる速さ
  migrateSave: 0.8, migrateCost: 0.006, migrateFlow: 0.03,
  // 冬がなくても、ねむる・渡る体は少し重い（季節のない星では、ゆっくり消えていく）
  wayIdle: 0.25,
  // 冬のすごし方の分かれ目（ねむる・渡るの傾きがこれより上）・渡れる体（速さ・翼・ヒレ）のしきい
  wayMin: 0.4, wayMove: 0.35,
  // 群れ：かられにくい強さ・自分どうしで混みやすい強さ（巣を作る体は少しまし）・協力と合わさった町の芽
  herdGuard: 0.45, herdCrowd: 0.6, herdCiv: 0.2,
  // 時間のすみ分け：冬のすごし方がちがうと、季節の強さ（気温か雨の動きの大きい方）1あたり押し合いがこれだけ弱い
  wayNiche: 0.35,
  // ---- ルール版9：時代ごとの操作・あとから来る効き目・星の一生（world.js・events.js・nature.js・civ.js）----
  // 連打：1回押すごとに疲れが fatigueAdd ふえ、1 tick に fatigueRecover の割合でもどる。効き目＝（1−疲れ）^fatigueCurve
  // 12/9 夜（ルール版10）：もどりを 0.0015 → 0.006（半分もどるまで約2分）。星屑のたまる速さ（30を約75秒）で押しつづけても3割くらいは効く（前は ほぼ0で、星屑だけへった）
  fatigueAdd: 0.3, fatigueRecover: 0.006, fatigueCurve: 1.5,
  // しるし：押した操作が効いている長さ（tick）
  markTicks: { nurture: 1200, spread: 600, wisdom: 1800, prosper: 1500, explore: 1500, warm: 900, cool: 900, rain: 900, mutate: 900 },
  // 育む（すぐに土と草・しるしの間は出生・草の育ち・陸へ上がりやすさ）・広げる（すぐに となりへ運ぶ割合・しるしの間は移る速さ）
  nurtureSoil: 0.06, nurturePlant: 0.03, nurtureBirth: 0.25, nurtureGrow: 0.5, nurtureLand: 0.3, spreadMove: 0.2, spreadRate: 4,
  // 知恵（発明のこころみ・知識・危機の守り）・繁栄（町の系統の出生・町の芽のしきい・汚れ）・探求（出会い・交易・伝わる・遺跡を見つける・危機の守り）
  // ルール版12：かしこい命（知性 wiseSap 以上か、群れで考える強さが町のしきいの wiseSwarm 倍・一度なったら wiseHold 倍まで そのまま）→ 町の前の知恵。1回で lore を loreAdd（上限1）・町ができた時に 知識 loreKnow×lore と 伝える・考える・調べる の困りごと loreNeed×lore
  wiseSap: 0.4, wiseSwarm: 0.8, wiseHold: 0.75, loreAdd: 0.25, loreKnow: 6, loreNeed: 1.5,
  wisdomInvent: 1.5, wisdomKnow: 0.5, wisdomDefend: 1.5, prosperBirth: 0.3, prosperSeed: 0.35, prosperBuild: 0.25, /* ルール版23（B2）：繁栄のしるしの間は 同じ数でも建物が多い＝大きな町（町のしきい・出生は そのまま＝早さは足さない） */ prosperDirt: 0.02, exploreMeet: 2, exploreRuin: 3, exploreDefend: 0.6,
  // 星の危機（町ができてから）：1 tick あたりの起きやすさ・時間で上がる長さ・予兆と山場の長さ（tick）・守りの速さ・前と同じ方法の効きにくさ
  crisisGrace: 7200, // 前のセーブ（町のある星）をルール版9へ移しかえてから、危機が始まらない長さ（tick＝遊ぶ時間で2時間）
  crisisRate: 0.000005, crisisRamp: 100000, omenMin: 2400, omenMax: 6000, peakMin: 900, peakMax: 1800, defendRate: 0.0000045, crisisMemory: 0.8,
  // 崩壊：くだける長さ（tick）・前の星のかけら（星屑と集めた数に足す量と1 tick の速さ）・生きのびる系統と保管庫の上限・保管庫がもどるまで（tick）・古い遺跡の数
  shatterTicks: 40, shardDust: 100, shardRate: 0.5, arkMax: 6, vaultMax: 6, vaultDelay: 600, oldRuinsMax: 4,
  // コロニーの場所：陸がこれより少ない星は海の底・生まれ変わりで海に降りる割合
  //   12/9 夜（ルール版10）：seaLanding 0.25 → 0.05。陸のほとんどない水の星だけで約2割あるので、合わせて生まれ変わりの約4回に1回（前は約4割）
  underLand: 0.12, seaLanding: 0.05,
  // ---- ルール版10（12/9 ゲームのデバッグ）----
  // 町の移住：いちばん多い地域の数が、今の町の地域の数のこの倍をこえた時だけ動く（ほぼ同じ数の地域を行ったり来たりしない）
  civMoveGap: 1.5, civMoveHold: 600, civFoundMax: 10, // ルール版15（12/10 しょーくん「町を長持ちに」）：ほかの地域が多いのが civMoveHold tick（約10分）つづいた時だけ うつる（渡る命の季節の行き来で 引っ越さない）・生きている町が civFoundMax より多い時は 新しい町は待つ
  // ---- ルール版11（12/10 しょーくん「最長でも10分くらいで、あ、変わったかもってわかる変化がほしい」）----
  // 見える変化の脈（src/sim/pulse.js）：窓の景色（窓の地域の多い系統とその見た目・窓に出る町・草木・気温の段）が変わらないまま pulseStart tick たつと、
  //   そのあとは 1 tick あたり pulseRate×（たった時間）の確率で、今の星の様子から えらばれた変化が起きる（10分で約95％）
  pulseStart: 240, pulseRate: 4.6e-5,
  // 見た目が環境に合っていく（どの系統にも）：世代ごとに adaptChance×（いちばん強い合わなさ）の確率で、すむ所に合う向きに少し変わる
  adaptChance: 0.004, adaptTemp: 0, // adaptTemp：気温の好みも寄せる量（0＝見た目と部位だけ・寄せると冬ごもりや渡りが少しへる）
  // 気候に合わせた家（町の地域の気温と湿り気・climHold tick つづいたら建てかえ）
  climHot: 26, climCold: 4, climWet: 0.72, climDry: 0.28, climGap: 2, climHold: 240,
  // 町の行く先（数が少ない日がつづいた時・消える前に）：うつる＝ほかの地域に civMovePop より多く、町の地域の2倍より多い／もぐる＝気温が合わない／しずかな村＝系統がまだ dormantPop より多い
  civMovePop: 12, dormantPop: 15, dormantMax: 1500, revivePop: 70, reviveHold: 60,
  civMax: 10, // 生きている町（しずかな村をふくむ）がこれより多い時は、しずかな村をつくらず、多すぎる分は しずかな村から遺跡に（セーブと計算が ふくらまない）
  // 酸素のできごと：一度 o2Rearm より少なくなってから、また 0.12 をこえた時だけ（しきいのまわりのゆれで何度も歴史に出ない）
  o2Rearm: 0.06,
  // ルール版17：景色を作る命と町（地域ごとの土地 g.field 畑・g.pond ため池・g.road 石の道・g.cut 木を切ったあと・g.meadow 草原。どれも 0〜1）
  //   町：育てる・食の発明→畑／水→ため池／動かす・運ぶ→石の道／木の材料・火→木を切る（landUp×町の大きさ・陸と岸だけ）。町がなくても、ゆっくりもどる（landBack＝畑・木・ため池／roadBack＝石の道はもっとゆっくり）
  //   命：森（草木の量）が湿り気を上げる forestWet・ため池 pondWet・木を切ると かわく cutDry・切った分だけ草木の育ちがへる cutGrow
  //   草原：群れて草を食べる命の食べる量（÷広さ）が meadowHerd をこえると meadowSpan で草原の目あてが 1 に・meadowRate で近づく・高い木がへる／水べのすみか作り（すみかを作る×半分水の体）の量が pondDig で pondLife の速さでため池を作る
  //   その土地に合う命（landFit・births に足す）：畑→草を食べる小さめの子・ため池→水の体・石の道→小さい子・草原→群れて草を食べる子
  //   家畜（tame）：育てる・食の町は、そのそばの草を食べる命を1つ家畜にする（町の地域で tameBirth ふえる）。町が遺跡になるか遠くへうつると、家畜は野生にもどって新しい系統（ノラ）に
  landUp: 0.0005, landBack: 0.00012, roadBack: 0.00003, forestWet: 0.03, pondWet: 0.12, cutDry: 0.15, cutGrow: 0.45,
  meadowHerd: 0.06, meadowSpan: 0.12, meadowRate: 0.0006, pondLife: 0.0001, pondDig: 0.015, landFit: 0.35, tameBirth: 0.3, tamePop: 20, noraPop: 8, noraShare: 0.6,
  // ルール版18：町が星を変える（けむりとすす）・次の星に前の星が残る（保管庫の家畜と草の種・前の星の遺跡）
  //   けむり p.smoke：町の汚れ（emit）×汚れ方 を smokeUp でためる（火 1.4・電気 1 → 光 0.1 はほぼ 0）。smokeBack でぬけ、草木が smokeSink×草木の量で吸う。
  //   気温の目あてに smokeHeat×けむり 度（上限 smokeMax）・きれいにする発明で cleanSmoke×clean へる・暑すぎの危機の重み smokeCrisis
  //   すす g.soot（陸と岸）：町の手入れする土地に sootUp×けむり（となりの陸は半分）・雨で sootBack×(0.5＋湿り気) 流れる。
  //   すすの土地では、かられる数が 1＋sootSeen×すす×(明るさ×2−1) 倍（明るい子は見つかりやすく、暗い子はまぎれる）
  smokeUp: 1, smokeBack: 0.0002, smokeSink: 0.0006, smokeHeat: 1.5, smokeMax: 18, cleanSmoke: 60, smokeCrisis: 0.15, smokeShow: 3, // smokeShow：AI が「けむりで星があたたまってきた」と言う度
  sootUp: 0.3, sootBack: 0.0004, sootSeen: 0.8, sootAdapt: 0.012, sootLand: 0.25, sootClear: 0.06, // sootAdapt：すすの土地で すすの色になる速さ（世代ごと・pulse.js の sootLook）
  //   保管庫（くだける前）：町の家畜とノラの子を stockMax まで（保管庫と いっしょに もどる）・草の種は 保管庫をあけた時に コロニーのまわりの陸に seedPlant×量
  stockMax: 2, seedPlant: 0.06,
  // ルール版19：体のつり合い（見た目だけ・shape.js）。星のくせ：はっきりした向きは まん中から strong・ほかは soft まで／子は くせへ pull ずつよる・noise のゆれ・jump の割合で大きく跳ぶ・はじめの命は くせ±start
  //   12/14 しょーくん「B はっきり」（ひと目で その星らしい・星の中は にた顔ぶれ）。A ほどほど は { strong: [0.2, 0.32], soft: 0.1, pull: 0.06, noise: 0.12, jump: 0.05, start: 0.18 }
  shape: { strong: [0.38, 0.5], soft: 0.14, pull: 0.34, noise: 0.05, jump: 0.03, start: 0.06 },
  // ルール版20：体の部品（見た目だけ・body-parts.js）。星のくせ：目じるしの部品（2こ、three の割合で3こ）は strong の大きさ・ほかは soft まで／子は くせへ pull ずつよる・noise・jump／stray：目じるしでない しっぽの先・もようが はじめの命に出る割合／env：すむ所で めざす大きさが ずれる量・envF：目じるしでない部品が すむ所に合う形になる割合（どちらも少しだけ）
  //   12/14 しょーくん「B めだつ」（部品は差し色で大きめ＝creature-parts3.js の LOOK20.bold 1・目じるしは 2〜3こ）。A なじむ は bold 0・three 0.2
  parts: { strong: [0.72, 0.92], soft: 0.3, three: 0.6, pull: 0.34, noise: 0.05, jump: 0.03, start: 0.06, stray: 0.15, env: 0.3, envF: 0.1 },
  // ルール版21：新しい体型（見た目だけ・forms.js）。星の目じるしの体型（2こ、three の割合で3こ）は fav・ほかは rare（ゆらぎで ふえる）×（fit0＋体の合う度合い）・合計 max まで／子は keep の割合で親の体型を受けつぐ
  //   12/14 しょーくん「タコもカメもヤドカリもたくさん！」→ 7つ・はっきり（目じるしの体型は その星で ひと目で わかるほど）
  form: { fav: 0.35, rare: 0.03, fit0: 0.3, max: 0.6, keep: 0.85, three: 0.5 },
};

// 地域（ルール版5）：面積・気温・湿り気は景色の地図から（src/sim/geo.js）。kind：land 陸・coast 岸（水と陸のあいだ）・sea 浅い海・deep 深い海・rare めったに出ない地形
// id は前の版と同じ物を残す（r0〜r3 は前のセーブの数をそのまま使う）。r8 はめったに出ない地形のある星だけ
export const REGIONS = [
  { id: 'r0', name: '極地', band: 'p', kind: 'land', offset: -32, ocean: false },
  { id: 'r1', name: '温帯', band: 't', kind: 'land', offset: 0, ocean: false },
  { id: 'r2', name: '赤道', band: 'e', kind: 'land', offset: 14, ocean: false },
  { id: 'r3', name: '浅い海', band: 't', kind: 'sea', offset: -3, ocean: true },
  { id: 'r4', name: '極地の岸', band: 'p', kind: 'coast', offset: -26, ocean: false },
  { id: 'r5', name: '温帯の岸', band: 't', kind: 'coast', offset: 0, ocean: false },
  { id: 'r6', name: '赤道の岸', band: 'e', kind: 'coast', offset: 11, ocean: false },
  { id: 'r7', name: '深い海', band: 't', kind: 'deep', offset: -6, ocean: true },
  { id: 'r8', name: 'ふしぎな地', band: 't', kind: 'rare', offset: 0, ocean: false },
];
// となりの地域（移る・植物が広がる）。陸の命は岸をとおって海から上がる。r8 は星ごとに、その地形のある緯度の陸と岸につながる（world.js の nbrs）
export const NEIGHBORS = {
  r0: ['r1', 'r4'], r1: ['r0', 'r2', 'r5'], r2: ['r1', 'r6'], r3: ['r4', 'r5', 'r6', 'r7'],
  r4: ['r0', 'r5', 'r3'], r5: ['r1', 'r4', 'r6', 'r3'], r6: ['r2', 'r5', 'r3'], r7: ['r3'],
};
