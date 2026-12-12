"""ボタンの文字のフォント（Stick・OFL）を、使う文字だけの小さな1ファイルに作りなおす。

ボタンのことばに新しい漢字を足したときに使う（かな・カナはぜんぶ入っている）。
  npm pack @fontsource/stick && tar -xzf fontsource-stick-*.tgz
  pip install fonttools brotli
  python3 tools/font_subset.py package assets/fonts/stick-hoshi.woff2 "足した漢字"
assets/main.js の ACTIONS の label の漢字は、下の KANJI に入れておく。ライセンスは assets/fonts/OFL-Stick.txt
"""
import re, sys, os
from fontTools.ttLib import TTFont
from fontTools import subset
from fontTools.merge import Merger

KANA = ''.join(chr(c) for c in range(0x3041, 0x3097)) + ''.join(chr(c) for c in range(0x30A1, 0x30FB)) + 'ー、。・「」！？'
KANJI = '集引寄降岩氷石温冷雨宇宙星屑写送彗衝突火山力生強育繁探求大気命文明'
# シェア画像（src/view/share.js）の文とバイオームの名前（src/view/land/biome.js）の漢字・数字
SHARE = '万下億冷原命地多寄寒島年待族晶械森機殻水海消湿満溶漠生町砂種空素結草荒菌跡遺酸野浮月雲前大巨谷光湖毒色絶滅広' + '0123456789. '

# 生き物のホログラム（src/view/creature-info.js の INFO_KANJI と同じ・12/9）
INFO = '寒陸暑浅海水深底空飛結晶森巨谷浮岩島光湖栄養作枯物食土生肉草町知恵毒目立色身守似殻角所好気温強群速動'

# コロニーのAI（src/view/assistant.js の TALK_KANJI と同じ・12/9 夜）
TALK = '時季節新育繁探求子'

# 音量（src/view/volume.js の ことば・12/12）
SOUND = '音楽効果'

def main(pkg, out, extra=''):
    need = {ord(c) for c in KANA + KANJI + SHARE + INFO + TALK + SOUND + extra}
    css = open(os.path.join(pkg, 'index.css'), encoding='utf-8').read()
    parts = []
    for block in re.findall(r'@font-face\s*{(.*?)}', css, re.S):
        m = re.search(r"url\(\./files/([^)]+?\.woff2)\)", block)
        u = re.search(r'unicode-range:\s*([^;]+);', block)
        if not m or not u:
            continue
        cps = set()
        for part in u.group(1).split(','):
            a, _, b = part.strip()[2:].partition('-')
            cps |= set(range(int(a, 16), int(b or a, 16) + 1))
        hit = cps & need
        if not hit:
            continue
        f = TTFont(os.path.join(pkg, 'files', m.group(1)))
        f.flavor = None
        opt = subset.Options()
        opt.layout_features = ['*']
        opt.notdef_outline = True
        opt.name_IDs = ['*']
        s = subset.Subsetter(opt)
        s.populate(unicodes=sorted(hit))
        s.subset(f)
        p = f'{out}.part{len(parts)}.ttf'
        f.save(p)
        parts.append(p)
    merged = Merger().merge(parts)
    merged.flavor = 'woff2'
    merged.save(out)
    for p in parts:
        os.remove(p)
    cmap = TTFont(out).getBestCmap()
    missing = ''.join(chr(c) for c in sorted(need) if c not in cmap)
    print(f'{out}: {os.path.getsize(out)} bytes' + (f' / フォントにない文字: {missing}' if missing else ''))

if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2], sys.argv[3] if len(sys.argv) > 3 else '')
