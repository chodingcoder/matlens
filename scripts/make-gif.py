# Joins the frames recorded by make-demo.mjs into one gif, with a caption under each.
# Needs Pillow:  pip install pillow
#
#   python scripts/make-gif.py docs/.demo-frames/en docs/demo.gif
#   python scripts/make-gif.py docs/.demo-frames/ko docs/demo.ko.gif
import json
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

folder, out = Path(sys.argv[1]), Path(sys.argv[2])
WIDTH = 1100          # the README column is narrower than this; wider only costs bytes
BAR = 58              # height of the caption bar
BG, FG, RULE = (11, 13, 18), (236, 238, 245), (44, 48, 62)
ACCENT = (162, 148, 255)

FONTS = [
    "C:/Windows/Fonts/malgunbd.ttf",                                  # Windows: has Hangul
    "/System/Library/Fonts/AppleSDGothicNeo.ttc",                     # macOS
    "/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc",            # Linux
    "/usr/share/fonts/truetype/noto/NotoSansCJK-Bold.ttc",
    "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",           # no Hangul, better than nothing
]


def font(size):
    for path in FONTS:
        if Path(path).exists():
            return ImageFont.truetype(path, size)
    return ImageFont.load_default()


meta = json.loads((folder / "frames.json").read_text(encoding="utf-8"))
steps = meta["frames"]
captions = list(dict.fromkeys(s["caption"] for s in steps))   # in order, each once
face = font(23)
small = font(17)

frames, durations = [], []
for s in steps:
    shot = Image.open(folder / s["file"]).convert("RGB")
    height = round(shot.height * WIDTH / shot.width)
    shot = shot.resize((WIDTH, height), Image.Resampling.LANCZOS)
    frame = Image.new("RGB", (WIDTH, height + BAR), BG)
    frame.paste(shot, (0, 0))
    draw = ImageDraw.Draw(frame)
    draw.line([(0, height), (WIDTH, height)], fill=RULE, width=1)
    n = captions.index(s["caption"]) + 1
    label = f"{n}/{len(captions)}"
    draw.text((22, height + BAR // 2), label, font=small, fill=ACCENT, anchor="lm")
    draw.text((22 + draw.textlength(label, font=small) + 14, height + BAR // 2), s["caption"], font=face, fill=FG, anchor="lm")
    frames.append(frame)
    durations.append(s["ms"])

# One palette for the whole film, taken from frames that between them show every colour the page uses.
# A palette per frame would make flat areas shimmer from one frame to the next, and would stop the
# encoder from storing only what changed.
keys = [frames[i] for i in sorted({0, len(frames) // 3, len(frames) // 2, len(frames) - 3, len(frames) - 2, len(frames) - 1})]
sheet = Image.new("RGB", (WIDTH, sum(k.height for k in keys)))
y = 0
for k in keys:
    sheet.paste(k, (0, y))
    y += k.height


def colours(image, count):
    q = image.quantize(colors=count, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)
    return q.getpalette()[: 3 * count]


# The page is mostly near-black with grey text, so a palette chosen by area alone spends itself on
# greys and turns the thin coloured lines (the axes, the camera, the marks) to mud. A quarter of the
# palette is therefore chosen from the strongly coloured pixels only.
rgb, hsv = sheet.tobytes(), sheet.convert("HSV").tobytes()
strong = b"".join(rgb[i : i + 3] for i in range(0, len(rgb), 3) if hsv[i + 1] > 95 and hsv[i + 2] > 110)
accents = colours(Image.frombytes("RGB", (len(strong) // 3, 1), strong), 64) if strong else []
base = colours(sheet, 255 - len(accents) // 3)
holder = Image.new("P", (1, 1))
holder.putpalette((base + accents + [0] * 768)[:768])
indexed = [f.quantize(palette=holder, dither=Image.Dither.NONE) for f in frames]

indexed[0].save(out, save_all=True, append_images=indexed[1:], duration=durations, loop=0, optimize=False, disposal=1)
check = Image.open(out)
print(f"{out.name}: {check.n_frames} frames, {check.width}x{check.height}, {sum(durations) / 1000:.1f} s, {out.stat().st_size // 1024} KB")
