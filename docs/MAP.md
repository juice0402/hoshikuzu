# 地図（どこに何があるか）

| 場所 | 中身 |
| --- | --- |
| index.html | 遊ぶ人が開く画面（いまは「暗い宇宙に光と集める」の芽だけ） |
| assets/main.js | index.html の動き（星屑の数・光の育ち・粒子・localStorage の hoshikuzu.v1） |
| src/core/rng.js | seed つきの乱数 makeRng(...keys)・clamp |
| src/art/palette.js | 色の役わり ROLE（輪郭・影・主・明・差し・発光・目）と makePalette |
| src/art/creature.js | 生き物の DNA（randomDNA・mutate）・32×32 の描画 drawCreature・検査 inspect |
| lab/ | Phase A ドット絵ラボ（seed から100体・親子の世代くらべ・破綻の数） |
| tests/ | node --test（同じ seed で同じ姿・400体の破綻なし・親子の面影） |

## 次（05 のロードマップ）
- Phase A の残り：64×64 の建築（BuildingDNA）・16×16 の植物・体型と器官の種類をふやす・歩く／浮く動き
- Phase B：最小のシミュレーション（02 の 4 の最小セット）・時間倍率・操作ログ
- 公開の形：src/ を assets/ にまとめるか（工房の取りこみの前に決める）
