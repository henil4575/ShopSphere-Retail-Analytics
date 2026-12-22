"""Cans, jars, bottles, cartons and wraps, all wearing ShopSphere own-brand labels.

Labels are drawn by labels.mjs into LABELS/<slug>.png before these run.
"""
import math
import random
from pathlib import Path

from studio import Mat, box, group, lathe, place, settle, smooth_profile, sphere, tube

LABELS = Path("/tmp/shopsphere-labels")

STEEL = dict(color="#c9ccd1", rough=0.24, Metallic=1.0)


def paper(slug, rough=0.55, coat=0.0):
    m = Mat("label", "#ffffff", rough, Coat_Weight=coat, Coat_Roughness=0.12)
    return m.color(m.image(LABELS / f"{slug}.png")[0])


def sleeve(slug, r, z0, z1, rough=0.55, coat=0.0, r_top=None):
    """A label wrapped all the way round, its middle facing the camera."""
    o = lathe([(r, z0), (r if r_top is None else r_top, z1)], 160, name="label", v_by_height=True)
    return place(paper(slug, rough, coat).on(o), rot=(0, 0, 90))


def can(slug, r=0.78, h=2.15):
    steel = Mat("steel", **STEEL)
    ridge = [(0, 0.05), (r * 0.9, 0.05), (r * 0.93, 0.0), (r * 1.02, 0.0), (r * 1.03, 0.05), (r * 0.99, 0.1), (r * 0.99, h - 0.1),
             (r * 1.03, h - 0.05), (r * 1.02, h), (r * 0.94, h), (r * 0.92, h - 0.07), (r * 0.7, h - 0.07), (r * 0.68, h - 0.055),
             (r * 0.5, h - 0.055), (r * 0.48, h - 0.07), (0, h - 0.07)]
    return group([steel.on(lathe(ridge, 160)), sleeve(slug, r, 0.12, h - 0.12, 0.42)])


def drink_can(slug, r=0.62, h=2.75):
    steel = Mat("steel", **STEEL)
    body = smooth_profile([(0, 0.08), (0.4, 0.06), (0.46, 0.0), (0.5, 0.02), (r, 0.22), (r, 0.22)], 8)
    top = smooth_profile([(r, h - 0.36), (r, h - 0.36), (r * 0.97, h - 0.24), (r * 0.85, h - 0.06), (r * 0.86, h - 0.02), (r * 0.84, h),
                          (r * 0.8, h - 0.02), (r * 0.78, h - 0.1), (r * 0.78, h - 0.1), (0, h - 0.1)], 6)
    ring = steel.on(lathe([(0.02, 0), (0.13, 0), (0.13, 0.03), (0.02, 0.03)], 32))
    place(ring, (0, -0.12, h - 0.095), scale=(1, 1.5, 1))
    m = Mat("print", "#ffffff", 0.24, Metallic=0.35, Coat_Weight=0.4, Coat_Roughness=0.1)
    m.color(m.image(LABELS / f"{slug}.png")[0])
    print_ = place(m.on(lathe([(r, 0.2), (r, h - 0.34)], 160, v_by_height=True)), rot=(0, 0, 90))
    return group([steel.on(lathe(body, 160)), steel.on(lathe(top, 160)), ring, print_])


def filled(color, deep=None, rough=0.05):
    """A full jar: we only need the shine of the glass and the colour behind it."""
    m = Mat("filled", color, rough, Coat_Weight=1.0, Coat_Roughness=0.02, Specular_IOR_Level=0.5)
    if deep:
        m.color(m.mix(m.ramp(m.noise(2.2, 4), [(0.35, 0.0), (0.7, 1.0)]), color, deep))
    return m


def jar(slug, fill, lid="#4b0f23", r=0.86, h=1.75, z0=0.3, z1=1.18):
    body = smooth_profile([(0, 0.05), (r * 0.8, 0.0), (r * 0.8, 0.0), (r * 0.97, 0.06), (r, 0.2), (r, 0.2), (r, h - 0.42), (r, h - 0.42),
                           (r * 0.95, h - 0.25), (r * 0.84, h - 0.17), (r * 0.84, h)], 8)
    clear = Mat("clear", "#e9f0ee", 0.03, Coat_Weight=1.0, Coat_Roughness=0.02)
    neck = clear.on(lathe([(r * 0.845, h - 0.18), (r * 0.845, h)], 128))
    lid_m = Mat("lid", lid, 0.3, Metallic=0.2, Coat_Weight=0.4)
    lr = r * 0.93
    top = lid_m.on(lathe(smooth_profile([(lr * 0.98, h - 0.12), (lr, h - 0.09), (lr, h - 0.09), (lr, h + 0.16), (lr * 0.96, h + 0.22),
                                         (lr * 0.86, h + 0.215), (lr * 0.84, h + 0.2), (0, h + 0.2)], 6), 160))
    return group([fill.on(lathe(body, 160)), neck, top, sleeve(slug, r * 1.004, z0, z1, 0.6)])


def bottle(slug, glass, cap="#4b0f23", r=0.62, h=3.5, shoulder=2.0, neck=0.2, z0=0.45, z1=1.75, cap_h=0.42):
    body = smooth_profile([(0, 0.06), (r * 0.8, 0.0), (r * 0.8, 0.0), (r * 0.97, 0.06), (r, 0.2), (r, 0.2), (r, shoulder), (r, shoulder),
                           (r * 0.9, shoulder + 0.3), (neck * 1.35, shoulder + 0.85), (neck, shoulder + 1.15), (neck, h - 0.3), (neck, h - 0.3),
                           (neck, h)], 10)
    cap_m = Mat("cap", cap, 0.35, Coat_Weight=0.3)
    cr = neck * 1.16
    top = cap_m.on(lathe(smooth_profile([(cr * 0.98, h - cap_h), (cr, h - cap_h + 0.02), (cr, h - cap_h + 0.02), (cr, h + 0.02), (cr * 0.9, h + 0.07),
                                         (0, h + 0.07)], 6), 96))
    return group([glass.on(lathe(body, 160)), top, sleeve(slug, r * 1.004, z0, z1, 0.55)])


def tub(slug, lid="#ffffff", r0=0.72, r1=0.95, h=1.75):
    white = Mat("lid", lid, 0.38, Coat_Weight=0.2)
    top = white.on(lathe(smooth_profile([(r1 * 1.0, h - 0.06), (r1 * 1.06, h - 0.05), (r1 * 1.07, h + 0.03), (r1 * 1.03, h + 0.07), (r1 * 0.95, h + 0.07),
                                         (r1 * 0.93, h + 0.02), (0, h + 0.02)], 6), 160))
    base = white.on(lathe([(0, 0.0), (r0 * 0.96, 0.0), (r0, 0.05)], 128))
    return group([base, top, sleeve(slug, r0, 0.05, h - 0.04, 0.35, 0.2, r1)])


def drum(slug, lid="#4b0f23", r=0.92, h=2.45):
    lid_m = Mat("lid", lid, 0.4, Coat_Weight=0.15)
    top = lid_m.on(lathe(smooth_profile([(r * 1.02, h - 0.22), (r * 1.025, h - 0.2), (r * 1.025, h - 0.2), (r * 1.025, h + 0.02), (r * 1.0, h + 0.05),
                                         (r * 0.94, h + 0.045), (r * 0.92, h + 0.0), (0, h + 0.0)], 6), 160))
    foot = Mat("foot", **STEEL).on(lathe([(0, 0.02), (r * 0.98, 0.0), (r * 1.01, 0.02), (r * 1.01, 0.07), (r, 0.08)], 160))
    return group([foot, top, sleeve(slug, r, 0.07, h - 0.2, 0.5)])


def carton(slug, w, d, h, rough=0.5, bevel=0.03):
    return paper(slug, rough, 0.08).on(box(w, d, h, bevel))


# --- the range --------------------------------------------------------------

def chopped_tomatoes():
    a, b = can("chopped-tomatoes"), can("chopped-tomatoes")
    place(a, (-0.5, 0.6, 0), (0, 0, 24))
    return [a, place(b, (0.55, -0.55, 0), (0, 0, -8))]


def chickpeas():
    a, b = can("chickpeas"), can("chickpeas")
    place(a, (0.62, 0.62, 0), (0, 0, -30))
    return [a, place(b, (-0.45, -0.5, 0), (0, 0, 10))]


def olive_oil():
    g = Mat("glass", "#2f3d14", 0.06, Coat_Weight=1.0, Coat_Roughness=0.02)
    return [place(bottle("olive-oil", g, "#1f2a10", 0.6, 3.6, 2.05), rot=(0, 0, 8))]


def honey():
    return [place(jar("honey", filled("#e08a10", "#c96a04"), "#ffd83d"), rot=(0, 0, -8))]


def strawberry_jam():
    return [place(jar("strawberry-jam", filled("#a8101c", "#6f0713"), "#ffffff"), rot=(0, 0, 9))]


def peanut_butter():
    return [place(jar("peanut-butter", filled("#b97a3a", "#a5682c", 0.25), "#2a4fb0", 0.9, 1.85, 0.32, 1.28), rot=(0, 0, -9))]


def spaghetti():
    rng = random.Random(2)
    m = Mat("pasta", "#efc262", 0.42)
    m.color(m.mix(m.noise(3), "#f2ca70", "#e6b24c"))
    strand = m.on(tube([(0, 0, 0), (0, 0, 2.3), (0, 0, 4.6)], 0.026, 8))
    sticks = [strand]
    radius, rings = 0.62, 12
    for ring in range(1, rings + 1):
        r = radius * ring / rings
        for k in range(int(math.tau * r / 0.05)):
            s = strand.copy()
            strand.users_collection[0].objects.link(s)
            a = 0.05 * k / r + ring
            flare = 1 + 0.05 * rng.random()
            s.location = (r * math.cos(a) * flare, r * math.sin(a) * flare, rng.uniform(0, 0.12))
            s.rotation_euler = (rng.uniform(-0.012, 0.012), rng.uniform(-0.012, 0.012), 0)
            sticks.append(s)
    return [place(group([*sticks, sleeve("spaghetti", 0.73, 1.35, 3.0, 0.6)]), rot=(0, 0, -6))]


def rolled_oats():
    return [place(drum("rolled-oats", "#ffffff"), rot=(0, 0, 7))]


def basmati_rice():
    return [place(carton("basmati-rice", 1.7, 0.75, 2.6), rot=(0, 0, 24))]


def sea_salt():
    return [place(drum("sea-salt", "#ffffff", 0.78, 1.5), rot=(0, 0, -10))]


def ground_coffee():
    return [place(drum("ground-coffee", "#26120f", 0.9, 2.0), rot=(0, 0, 9))]


def breakfast_tea():
    return [place(carton("breakfast-tea", 1.75, 1.0, 1.9), rot=(0, 0, 24))]


def orange_juice():
    return [place(bottle("orange-juice", filled("#fb9a12", "#f58a06"), "#2f7d46", 0.68, 3.1, 1.85, 0.32, 0.4, 1.7, 0.3), rot=(0, 0, 6))]


def ginger_beer():
    g = Mat("glass", "#5a2a0c", 0.06, Coat_Weight=1.0, Coat_Roughness=0.02)
    g.color(g.mix(g.ramp(g.along("Object"), [(0.0, 0.0), (1.0, 1.0)]), "#7a3d10", "#4a210a"))
    a = bottle("ginger-beer", g, "#ffd83d", 0.56, 3.1, 1.6, 0.18, 0.35, 1.42, 0.16)
    b = bottle("ginger-beer", g, "#ffd83d", 0.56, 3.1, 1.6, 0.18, 0.35, 1.42, 0.16)
    return [place(a, (-0.45, 0.45, 0), (0, 0, 26)), place(b, (0.5, -0.4, 0), (0, 0, -10))]


def sparkling_lime():
    a, b = drink_can("sparkling-lime"), drink_can("sparkling-lime")
    return [place(a, (0.5, 0.5, 0), (0, 0, -26)), place(b, (-0.45, -0.35, 0), (0, 0, 10))]


def cold_brew():
    a, b = drink_can("cold-brew"), drink_can("cold-brew")
    return [place(a, (-0.5, 0.5, 0), (0, 0, 24)), place(b, (0.45, -0.35, 0), (0, 0, -10))]


def whole_milk():
    milk = Mat("milk", "#f7f5ee", 0.05, Coat_Weight=1.0, Coat_Roughness=0.02).soft(0.3, (1, 0.9, 0.8), 0.1)
    b = bottle("whole-milk", milk, "#2a4fb0", 0.78, 3.15, 1.7, 0.42, 0.35, 1.6, 0.24)
    return [place(b, rot=(0, 0, 7))]


def greek_yogurt():
    return [place(tub("greek-yogurt"), rot=(0, 0, -8))]


def salted_butter():
    block = place(carton("salted-butter", 2.5, 1.25, 1.1, 0.42, 0.06), (-0.1, 0.35, 0), (0, 0, 20))
    pat = Mat("butter", "#f6dc83", 0.35, Coat_Weight=0.15)
    pat.color(pat.mix(pat.noise(2, 3), "#f8e08c", "#f1d272")).soft(0.3, (1, 0.8, 0.4), 0.1)
    slices = []
    for i, (x, y, r) in enumerate([(0.95, -1.0, 12), (1.12, -0.92, 24)]):
        s = pat.on(box(0.95, 0.95, 0.16, 0.03))
        slices.append(place(s, (x, y, 0.16 * i), (0, 0, r)))
    return [block, *slices]


def dark_chocolate():
    bar = place(carton("dark-chocolate", 1.75, 0.2, 3.1, 0.38, 0.03), (-0.35, 0.5, 0), (-9, 0, 9))
    settle(bar)
    choc = Mat("choc", "#3a1c12", 0.3, Coat_Weight=0.25, Coat_Roughness=0.2)
    pieces = []
    rng = random.Random(1)
    for i, (x, y, z, rot) in enumerate([(0.75, -0.8, 0, (0, 0, 14)), (1.3, -0.35, 0, (0, 0, 48)), (0.98, -0.62, 0.17, (0, 6, 70)), (0.1, -1.0, 0, (0, 0, -20))]):
        base = choc.on(box(0.62, 0.48, 0.09, 0.02))
        top = choc.on(box(0.5, 0.36, 0.16, 0.06))
        pieces.append(place(group([base, top]), (x, y, z), rot))
    return [bar, *pieces]


def roasted_almonds():
    j = place(jar("roasted-almonds", filled("#8f5426", "#6e3b17", 0.3), "#2f7d46", 0.86, 1.9, 0.3, 1.3), (-0.35, 0.4, 0), (0, 0, 8))
    m = Mat("almond", "#a2612d", 0.6)
    m.color(m.mix(m.noise(7, 5, 0.65, (3, 3, 0.4)), "#b06c35", "#7d4620"))
    m.bump((m.noise(8, 5, 0.65, (3, 3, 0.4)), 0.5, 0.02))
    rng = random.Random(7)
    nuts = []
    for i, (x, y) in enumerate([(0.75, -0.75), (1.15, -0.45), (0.35, -0.95), (1.2, -1.0), (0.8, -1.2), (-0.1, -1.15), (1.55, -0.75)]):
        n = m.on(sphere(0.19, 1.65, lambda px, py, pz, a, t: (px * (0.75 + 0.45 * t), py * 0.62 * (0.75 + 0.45 * t), pz), 28, 36))
        nuts.append(settle(place(n, (x, y, 1), (90, rng.uniform(-10, 10), rng.uniform(0, 360)), rng.uniform(0.9, 1.1))))
    return [j, *nuts]
