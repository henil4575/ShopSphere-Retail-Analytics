"""Takes every ShopSphere product photo.

    pip install bpy==5.3.1 pillow        # Blender as a Python module, Python 3.13
    node tools/photos/labels.mjs         # own-brand labels first
    python tools/photos/render.py        # everything, or name the slugs you want

    --set main|above|hero   the shelf shot, the from-above shot, or hero cut-outs
"""
import argparse
import tempfile
import time
from pathlib import Path

from PIL import Image

import packs
import produce
import studio
from produce import (apple, apple_skin, citrus, citrus_face, citrus_skin, cut, melon_face, red_onions, tomato)
from studio import Mat, group, place

OUT = Path(__file__).resolve().parents[2] / "client" / "public" / "products"

FRESH = """navel-oranges lemons limes grapefruit vine-tomatoes gala-apples granny-smith pears plums blueberries red-grapes
avocados red-onions garlic carrots potatoes eggplant watermelon mushrooms sourdough brioche-buns bagels cookies eggs
cheddar camembert""".split()
PACKED = """whole-milk greek-yogurt salted-butter chopped-tomatoes chickpeas olive-oil honey strawberry-jam peanut-butter
spaghetti rolled-oats basmati-rice sea-salt orange-juice sparkling-lime cold-brew ginger-beer ground-coffee breakfast-tea
dark-chocolate roasted-almonds""".split()


def builder(slug):
    name = slug.replace("-", "_")
    return getattr(packs if slug in PACKED else produce, name)


def tomato_skin():
    m = Mat("tomato", "#e02a14", 0.2, Coat_Weight=0.4)
    return m.color(m.mix(m.noise(1.2, 2), "#dc2113", "#ee4a1b")).soft(0.14, (1, 0.18, 0.08), 0.12)


def melon():
    whole, half = produce.watermelon()
    for o in studio.family(whole):
        o.hide_render = True
        if o.type == "MESH":
            o.data.clear_geometry()
    place(half, rot=(90, 0, 0))


def one_onion():
    for extra in red_onions()[1:]:
        for o in studio.family(extra):
            if o.type == "MESH":
                o.data.clear_geometry()


ORANGE = (("#ff8a12", "#f36a00"), ("#f98a1c", "#fff0d2", "#ff9d2a", "#f47a08", 10))
LEMON = (("#ffd71f", "#f6bf08", 13, 0.6), ("#f8d32a", "#fffbe6", "#fbe788", "#f0cf4a", 9, 4))
LIME = (("#5f9527", "#2f6a1a", 16, 0.45), ("#5b9a2b", "#f3f9d9", "#c6e08a", "#98c455", 9, 7))
RUBY = (("#f7a53f", "#ee7f45", 17, 0.4), ("#f3a94d", "#ffeede", "#ef5b52", "#d93a40", 11, 9))

HERO = {
    "orange": lambda: place(citrus(citrus_skin(*ORANGE[0]), 1, 0.96, 3), rot=(42, 0, 12)),
    "orange-half": lambda: place(cut(citrus_skin(*ORANGE[0]), citrus_face(*ORANGE[1])), rot=(90, 0, 0)),
    "grapefruit-half": lambda: place(cut(citrus_skin(*RUBY[0]), citrus_face(*RUBY[1])), rot=(90, 0, 0)),
    "lemon": lambda: place(citrus(citrus_skin(*LEMON[0]), 1, 1.18, 2, 0.17, "#8a8a3a"), rot=(8, 0, 0)),
    "lime": lambda: place(citrus(citrus_skin(*LIME[0]), 1, 1.03, 5, 0.07, "#8a9a4a"), rot=(8, 0, 0)),
    "lime-half": lambda: place(cut(citrus_skin(*LIME[0]), citrus_face(*LIME[1])), rot=(90, 0, 0)),
    "tomato": lambda: place(tomato(tomato_skin(), 1, 4), rot=(58, 0, 0)),
    "gala": lambda: place(apple(apple_skin("#e9b84a", "#d8342a", "#a81722", 1.0), 2), rot=(16, 0, 0)),
    "granny": lambda: place(apple(apple_skin("#8cc63a", "#a5d24c", "#74b32c", 0.7), 4), rot=(12, 0, 0)),
    "onion": one_onion,
    "melon-half": melon,
}


def main():
    args = argparse.ArgumentParser()
    args.add_argument("slugs", nargs="*")
    args.add_argument("--set", default="main", choices=["main", "above", "hero"])
    args.add_argument("--size", type=int, default=800)
    args.add_argument("--samples", type=int, default=48)
    args.add_argument("--out", type=Path, default=OUT)
    opt = args.parse_args()
    folder = opt.out / {"main": "", "above": "above", "hero": "hero"}[opt.set]
    folder.mkdir(parents=True, exist_ok=True)
    for slug in opt.slugs or (HERO if opt.set == "hero" else FRESH + PACKED):
        started = time.time()
        studio.reset(opt.size, opt.samples)
        raw = Path(tempfile.gettempdir()) / f"shopsphere-{opt.set}-{slug}.png"
        if opt.set == "hero":
            HERO[slug]()
            studio.cutout(raw)
        else:
            builder(slug)()
            studio.shoot(raw, **({"elevation": 40, "turn": 16, "fill": 0.8} if opt.set == "above" else {}))
        Image.open(raw).save(folder / f"{slug}.webp", quality=86, alpha_quality=90, method=6)
        print(f"{slug} {time.time() - started:.0f}s", flush=True)


if __name__ == "__main__":
    main()
