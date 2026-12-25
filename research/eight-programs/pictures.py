"""Draws the test: random 16-digit numbers, each with the area a person would drag over it.
pictures.py <folder> <seed>: in/<size>/<nn>.png, areas.json (shown to the reader) and answers.json (not shown to it)."""
import json, random, sys, pathlib
from PIL import Image, ImageDraw, ImageFont
HERE = pathlib.Path(__file__).resolve().parent
SIZES = {"16": 1, "32": 2}     # letters of 16 pixels on an ordinary screen, the same letters on a screen of twice the sharpness
COUNT, INK = 30, 26
def font(size): return ImageFont.truetype(str(HERE / "LiberationSans-Regular.ttf"), size, layout_engine=ImageFont.Layout.BASIC)
def spaced(n): return " ".join(n[i:i + 4] for i in range(0, 16, 4))
def draw(text, size, w, h, x, y):
    im = Image.new("L", (w, h), 255); ImageDraw.Draw(im).text((x, y), text, font=font(size), fill=INK); return im
def main(out, seed):
    out = pathlib.Path(out); r = random.Random(seed); areas, answers = {}, {}
    for name, k in SIZES.items():
        size = int(name); (out / "in" / name).mkdir(parents=True, exist_ok=True)
        for i in range(COUNT):
            number = "".join(str(r.randrange(10)) for _ in range(16)); w, h = 260 * k, 84 * k
            x, y = 40 * k + r.randrange(4 * k), 32 * k + r.randrange(4 * k)
            box = font(size).getbbox(spaced("8" * 16)); pad = lambda: r.randrange(3 * k, 8 * k)
            l, t = x + box[0] - pad(), y + box[1] - pad(); R, b = x + box[2] + pad(), y + box[3] + pad()
            draw(spaced(number), size, w, h, x, y).convert("RGB").save(out / "in" / name / f"{i:02}.png")
            # The rest of a real screenshot shows where the line of text sits to within a few pixels: the reader is told no more than that.
            areas[f"{name}/{i:02}"] = dict(area=[l, t, R - l, b - t], near=[x + r.randrange(-3, 4), y + r.randrange(-3, 4)], size=size, picture=[w, h])
            answers[f"{name}/{i:02}"] = number
    (out / "areas.json").write_text(json.dumps(areas, indent=0)); (out / "answers.json").write_text(json.dumps(answers, indent=0))
if __name__ == "__main__": main(sys.argv[1], int(sys.argv[2]))
