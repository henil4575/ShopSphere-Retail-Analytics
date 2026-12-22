"""Fruit, vegetables, bread, cheese and eggs, modelled from scratch."""
import math
import random

import numpy as np
from mathutils import Vector, noise

from studio import (Mat, box, disc, dome, group, lathe, lumpy, mesh, pixels, place, rgb, settle,
                    smooth_profile, sphere, tube)

TAU = 2 * math.pi


# --- cut faces, painted with numpy ------------------------------------------

def polar(size=900):
    y, x = np.mgrid[-1:1:size * 1j, -1:1:size * 1j]
    return np.hypot(x, y), np.arctan2(y, x)


def fuzz(size, cells, seed):
    """Cheap smooth value noise, 0..1."""
    rng = np.random.default_rng(seed)
    grid = rng.random((cells + 3, cells + 3))
    t = np.linspace(0, cells, size)
    i = t.astype(int)
    f = t - i
    f = f * f * (3 - 2 * f)
    a = grid[i][:, i] * (1 - f)[None, :] + grid[i][:, i + 1] * f[None, :]
    b = grid[i + 1][:, i] * (1 - f)[None, :] + grid[i + 1][:, i + 1] * f[None, :]
    return a * (1 - f)[:, None] + b * f[:, None]


def srgb(h):
    h = h.lstrip("#")
    return np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)])


def blend(a, b, k):
    k = np.clip(k, 0, 1)[..., None]
    return a * (1 - k) + b * k


def citrus_face(rind, pith, flesh, deep, segments=10, seed=1, size=900):
    r, a = polar(size)
    rng = np.random.default_rng(seed)
    edges = np.sort((np.arange(segments) + rng.uniform(-0.13, 0.13, segments)) / segments) * TAU - math.pi
    gap = np.min(np.abs((a[..., None] - edges + math.pi) % TAU - math.pi), axis=-1) * r
    streak = fuzz(size, 9, seed + 5)
    # Juice sacs run from the core outwards, so stretch the noise along the radius.
    ang = ((a + math.pi) / TAU * 300 + streak * 9)
    sacs = 0.5 + 0.5 * np.sin(ang * 2.1) * np.sin(ang * 0.77 + r * 13)
    img = np.ones((size, size, 3)) * srgb(flesh)
    img = blend(img, srgb(deep), 0.55 * sacs * np.clip(r * 1.4, 0, 1) + 0.25 * streak)
    img = blend(img, srgb(pith), 1 - np.clip((gap - 0.007) / 0.016, 0, 1))
    img = blend(img, srgb(pith), np.clip((r - 0.865) / 0.02, 0, 1))
    img = blend(img, srgb(pith), 1 - np.clip((r - 0.05) / 0.03, 0, 1))
    return blend(img, srgb(rind), np.clip((r - 0.955) / 0.02, 0, 1))


def melon_face(size=900):
    r, a = polar(size)
    img = np.ones((size, size, 3)) * srgb("#e8313f")
    img = blend(img, srgb("#f3606a"), fuzz(size, 14, 3) * 0.7)
    img = blend(img, srgb("#f7a9a4"), np.clip((r - 0.80) / 0.07, 0, 1))
    img = blend(img, srgb("#f1f3d6"), np.clip((r - 0.865) / 0.03, 0, 1))
    img = blend(img, srgb("#a9cf82"), np.clip((r - 0.92) / 0.03, 0, 1))
    img = blend(img, srgb("#2f6b34"), np.clip((r - 0.965) / 0.012, 0, 1))
    rng = np.random.default_rng(8)
    y, x = np.mgrid[-1:1:size * 1j, -1:1:size * 1j]
    for ring, count in ((0.42, 9), (0.62, 14)):
        for i in range(count):
            b = TAU * (i + rng.uniform(-0.25, 0.25)) / count
            rr = ring + rng.uniform(-0.05, 0.05)
            dx, dy = x - rr * math.cos(b), y - rr * math.sin(b)
            u, v = dx * math.cos(b) + dy * math.sin(b), -dx * math.sin(b) + dy * math.cos(b)
            img = blend(img, srgb("#2a1412"), (1 - np.hypot(u / 0.036, v / 0.019)) * 7)
    return img


def avocado_face(size=700):
    r, _ = polar(size)
    n = fuzz(size, 7, 2) * 0.05
    img = np.ones((size, size, 3)) * srgb("#f0e48f")
    img = blend(img, srgb("#dfdf85"), (r + n - 0.5) / 0.25)
    img = blend(img, srgb("#a9c552"), (r + n - 0.76) / 0.14)
    img = blend(img, srgb("#6f9a35"), (r + n - 0.92) / 0.06)
    return blend(img, srgb("#2c3320"), (r - 0.975) / 0.012)


# --- skins ------------------------------------------------------------------

def citrus_skin(base, deep, pores=15, bump=0.55):
    m = Mat("citrus", base, 0.36, Coat_Weight=0.12, Coat_Roughness=0.3)
    m.color(m.mix(m.noise(2.2, 3), base, deep))
    m.bump((m.pores(pores), bump, 0.035), (m.noise(3, 2), 0.12, 0.05))
    return m.soft(0.12, (1, 0.45, 0.1), 0.08)


def stem(height=0.35, r=0.035, color="#5a4326", lean=0.12, z=0.0):
    path = [(lean * (i / 8) ** 2, 0.02 * math.sin(i), z + height * i / 8) for i in range(9)]
    m = Mat("stem", color, 0.75)
    m.bump((m.noise(30, 3), 0.5, 0.02))
    return m.on(tube(path, r, taper=lambda t: 1.0 - 0.25 * t + 0.6 * max(0, t - 0.85) / 0.15))


def button(r=0.09, z=1.0, color="#6d8a3c"):
    """The little star left where a citrus stalk was."""
    prof = smooth_profile([(0, 0.02), (0.6 * r, 0.035), (r, 0.0), (0.7 * r, -0.03)], 6)

    def star(x, y, zz, a, t):
        k = 1 + 0.18 * math.cos(5 * a)
        return x * k, y * k, zz + z

    return Mat("button", color, 0.7).on(lathe(prof, 60, star))


def citrus(skin, r=1.0, squash=0.96, seed=0, nipple=0.0, green="#6d8a3c"):
    def shape(x, y, z, a, t):
        k = 1 + 0.018 * noise.fractal(Vector((x, y, z)) * 1.3 + Vector((seed * 9.1, 0, 0)), 1, 2, 2)
        top = math.exp(-((1 - t) / 0.045) ** 2)
        point = nipple * (math.exp(-((1 - t) / 0.09) ** 2) + 0.7 * math.exp(-(t / 0.08) ** 2) * -1)
        return x * k, y * k, z * k - 0.05 * r * top * (0 if nipple else 1) + point * r

    body = skin.on(sphere(r, squash, shape))
    return group([body, button(0.085 * r, (squash - 0.045 + nipple) * r, green)])


def cut(skin, face, r=1.0, squash=0.96):
    top = Mat("face", "#ffffff", 0.28, Coat_Weight=0.35, Coat_Roughness=0.15)
    col, _ = top.image(pixels(face))
    top.color(col)
    top.bump((top.noise(28, 3), 0.18, 0.02))
    top.soft(0.2, (1, 0.4, 0.15), 0.08)
    return group([skin.on(dome(r, squash)), top.on(disc(r * 0.999, 0, 0.012))])


def pile_citrus(skin_args, face_args, seed=0, squash=0.96, nipple=0.0, stretch=1.0, green="#6d8a3c"):
    skin = citrus_skin(*skin_args)
    whole = [citrus(skin, 1, squash * stretch, seed + i, nipple, green) for i in range(3)]
    lie = 78 if stretch > 1.05 else 20
    settle(place(whole[0], (-1.02, 0.55, 1), (lie, 0, 38 if stretch > 1.05 else -20)))
    settle(place(whole[1], (1.0, 0.7, 1), (lie if stretch > 1.05 else 36, 14, -52)))
    settle(place(whole[2], (0.0, 0.62, 3), (lie, 0, 80)))
    whole[2].location.z += 1.36 if stretch < 1.05 else 1.42
    half = cut(skin, citrus_face(*face_args), 0.98, squash)
    settle(place(half, (0.12, -1.05, 1), (74, 0, 8)))
    return whole + [half]


def navel_oranges():
    return pile_citrus(("#ff8a12", "#f36a00"), ("#f98a1c", "#fff0d2", "#ff9d2a", "#f47a08", 10), 1)


def lemons():
    return pile_citrus(("#ffd71f", "#f6bf08", 13, 0.6), ("#f8d32a", "#fffbe6", "#fbe788", "#f0cf4a", 9, 4), 3,
                       0.98, 0.17, 1.2, "#8a8a3a")


def limes():
    return pile_citrus(("#5f9527", "#2f6a1a", 16, 0.45), ("#5b9a2b", "#f3f9d9", "#c6e08a", "#98c455", 9, 7), 5,
                       0.97, 0.07, 1.07, "#8a9a4a")


def grapefruit():
    return pile_citrus(("#f7a53f", "#ee7f45", 17, 0.4), ("#f3a94d", "#ffeede", "#ef5b52", "#d93a40", 11, 9), 7,
                       0.9)


# --- tomatoes, apples, pears and friends ------------------------------------

def calyx(points=5, length=0.62, z=0.0, color="#3f7a2a", seed=0):
    rng = random.Random(seed)
    leaves = []
    m = Mat("calyx", color, 0.6)
    m.color(m.mix(m.noise(6), color, "#6ca043"))
    for i in range(points):
        a = TAU * i / points + rng.uniform(-0.15, 0.15)
        n, verts, faces = 12, [], []
        wob = rng.uniform(-0.25, 0.25)
        for j in range(n + 1):
            t = j / n
            w = 0.105 * math.sin(math.pi * min(1, 0.18 + t * 0.82)) * (1 - 0.35 * t) + 0.004
            rr = 0.03 + length * t
            lift = 0.09 * math.sin(t * 2.4) - 0.16 * t * t + 0.12 * t ** 4
            for side in (-1, 0, 1):
                aa = a + wob * t * 0.5
                verts.append((rr * math.cos(aa) - side * w * math.sin(aa),
                              rr * math.sin(aa) + side * w * math.cos(aa),
                              z + lift + (0.028 if side else 0)))
        for j in range(n):
            for k in range(2):
                p = j * 3 + k
                faces.append((p, p + 1, p + 4, p + 3))
        leaf = mesh("leaf", verts, faces)
        leaf.modifiers.new("thick", "SOLIDIFY").thickness = 0.018
        sub = leaf.modifiers.new("sub", "SUBSURF")
        sub.render_levels = sub.levels = 2
        leaves.append(m.on(leaf))
    return leaves


def tomato(skin, r=1.0, seed=0):
    def shape(x, y, z, a, t):
        lobe = 1 + 0.022 * math.cos(5 * a + seed) * math.sin(math.pi * t) ** 0.7
        dip = 0.17 * math.exp(-((1 - t) / 0.13) ** 2)
        k = lobe + 0.02 * noise.noise(Vector((x, y, z)) + Vector((seed * 5, 0, 0)))
        return x * k, y * k, z * k - dip

    body = skin.on(sphere(r, 0.86, shape))
    top = calyx(5, 0.6, 0.715 * r, seed=seed)
    stalk = stem(0.32, 0.04, "#4e7f35", 0.08, 0.7)
    return group([body, *top, stalk])


def vine_tomatoes():
    m = Mat("tomato", "#e02a14", 0.16, Coat_Weight=0.5, Coat_Roughness=0.06)
    m.color(m.mix(m.ramp(m.along("Object"), [(0.35, 0.0), (0.95, 1.0)]), "#dc2113", "#ee4a1b"))
    m.soft(0.14, (1, 0.18, 0.08), 0.12)
    spots = [((-1.0, 0.55), (14, -10, 0), 1.0), ((1.02, 0.5), (12, 16, 60), 0.97),
             ((0.02, -0.75), (24, 4, 130), 0.98)]
    out = []
    for i, ((x, y), rot, s) in enumerate(spots):
        t = tomato(m, 1, i * 3 + 1)
        settle(place(t, (x, y, 1), rot, s))
        out.append(t)
    top = tomato(m, 1, 11)
    settle(place(top, (0.03, 0.42, 1), (20, -6, 20), 0.94))
    top.location.z += 1.24
    return out + [top]


def apple(skin, seed=0):
    prof = smooth_profile([(0.0, -0.66), (0.16, -0.75), (0.42, -0.84), (0.78, -0.58), (1.0, 0.05), (0.93, 0.5),
                           (0.62, 0.84), (0.3, 0.86), (0.1, 0.66), (0.0, 0.52)], 12)

    def shape(x, y, z, a, t):
        k = 1 + 0.03 * math.cos(5 * a + seed) * (1 - t) ** 1.2 + 0.03 * noise.noise(Vector((x, y, z)) * 0.8
                                                                                  + Vector((seed * 4, 0, 0)))
        return x * k, y * k, z * (1 + 0.03 * math.sin(a + seed))

    body = skin.on(lathe(prof, 128, shape))
    return group([body, stem(0.62, 0.032, "#5b3b1e", 0.16, 0.5)])


def apple_skin(base, blush, streak, amount):
    m = Mat("apple", base, 0.22, Coat_Weight=0.3, Coat_Roughness=0.12)
    streaks = m.noise(7, 5, 0.65, (1.6, 1.6, 0.16))
    patch = m.noise(0.9, 2, 0.5)
    skin = m.mix(m.ramp(patch, [(0.36, 0.0), (0.62, amount)]), base, blush)
    skin = m.mix(m.ramp(streaks, [(0.46, 0.0), (0.66, 0.75 * amount)]), skin, streak)
    dots = m.ramp(m.pores(9), [(0.045, 0.6), (0.075, 0.0)])
    m.color(m.mix(dots, skin, "#f6e6b0"))
    return m.soft(0.08, (1, 0.5, 0.2), 0.06)


def pile_apples(skin):
    out = []
    for i, (x, y, rot) in enumerate([(-1.0, 0.5, (8, -9, 30)), (1.02, 0.55, (10, 12, 200)), (0.0, -0.85, (26, 6, 95))]):
        a = apple(skin, i + 1)
        settle(place(a, (x, y, 1), rot))
        out.append(a)
    top = apple(skin, 6)
    settle(place(top, (0.02, 0.4, 1), (20, -14, 310), 0.96))
    top.location.z += 1.25
    return out + [top]


def gala_apples():
    return pile_apples(apple_skin("#e9b84a", "#d8342a", "#a81722", 1.0))


def granny_smith():
    return pile_apples(apple_skin("#8cc63a", "#a5d24c", "#74b32c", 0.7))


def pears():
    prof = smooth_profile([(0, -0.93), (0.2, -1.0), (0.55, -0.96), (0.92, -0.55), (0.96, -0.1), (0.72, 0.42),
                           (0.46, 0.86), (0.4, 1.2), (0.26, 1.42), (0.08, 1.42), (0, 1.36)], 12)
    m = Mat("pear", "#c7c24a", 0.4, Coat_Weight=0.1)
    speck = m.ramp(m.noise(34, 3, 0.7), [(0.56, 0.0), (0.66, 0.65)])
    m.color(m.mix(speck, m.mix(m.noise(1.1, 2), "#d2cd52", "#a9b03a"), "#8d6a2e"))
    m.bump((m.noise(8, 4), 0.1, 0.04)).soft(0.08, (1, 0.6, 0.2), 0.06)
    out = []
    for i, (x, y, rot) in enumerate([(-1.05, 0.25, (4, -5, 0)), (0.95, 0.5, (0, 5, 140)), (0.1, -1.0, (80, 0, 62))]):
        lean = 0.1 + 0.05 * i

        def shape(px, py, pz, a, t, lean=lean, i=i):
            k = 1 + 0.04 * noise.noise(Vector((px, py, pz)) * 0.9 + Vector((i * 6.0, 0, 0)))
            return px * k + lean * max(0, pz) ** 2, py * k, pz

        body = m.on(lathe(prof, 128, shape))
        p = group([body, place(stem(0.5, 0.04, "#4d3520", 0.14, 1.36), (lean * 1.9, 0, 0))])
        out.append(settle(place(p, (x, y, 1), rot)))
    return out


def plums():
    m = Mat("plum", "#4a1836", 0.3, Coat_Weight=0.2, Coat_Roughness=0.2)
    skin = m.mix(m.noise(1.3, 2), "#3a1233", "#7a2140")
    bloom = m.ramp(m.noise(2.4, 5, 0.6), [(0.4, 0.02), (0.85, 0.42)])
    m.color(m.mix(bloom, skin, "#8f8bb5"))
    m.rough(m.ramp(m.noise(2.4, 5, 0.6), [(0.46, 0.22), (0.72, 0.6)]))

    def shape(x, y, z, a, t):
        crease = math.exp(-((((a - 1.2 + math.pi) % TAU) - math.pi) / 0.13) ** 2) * math.sin(math.pi * t)
        k = 1 - 0.06 * crease
        return x * k, y * k, z - 0.1 * math.exp(-((1 - t) / 0.07) ** 2)

    out = []
    spots = [((-1.35, 0.4, 0), (14, 10, 100)), ((0.05, 0.7, 0), (22, 0, 10)), ((1.4, 0.35, 0), (18, -14, 150)),
             ((-0.65, -0.85, 0), (38, 10, 230)), ((0.8, -0.95, 0), (30, -8, 330)), ((-0.35, 0.05, 1.42), (24, 6, 60))]
    for (x, y, up), rot in spots:
        p = group([m.on(sphere(0.85, 1.08, shape)), stem(0.3, 0.03, "#6a4a2a", 0.05, 0.8)])
        settle(place(p, (x, y, 1), rot))
        p.location.z += up
        out.append(p)
    return out


def scatter(count, r, radius, seed, layers=4, squeeze=0.93):
    """Loose heap positions for small round fruit: relaxed so nothing overlaps much."""
    rng = random.Random(seed)
    pts = [Vector((rng.uniform(-radius, radius), rng.uniform(-radius * 0.75, radius * 0.75),
                   r + rng.uniform(0, layers * r))) for _ in range(count)]
    for step in range(260):
        for i in range(count):
            for j in range(i + 1, count):
                d = pts[i] - pts[j]
                gap = 2 * r * squeeze - d.length
                if gap > 0:
                    push = d.normalized() * gap * 0.5 if d.length > 1e-4 else Vector((0, 0, r))
                    pts[i] += push
                    pts[j] -= push
        for p in pts:
            p.z -= 0.03 * r
            pull = 0.012 * r
            p.x -= pull * (1 if p.x > 0 else -1) * min(1, abs(p.x) / radius)
            p.y -= pull * (1 if p.y > 0 else -1) * min(1, abs(p.y) / radius)
            p.z = max(p.z, r)
    return pts


def blueberries():
    m = Mat("blueberry", "#2c3566", 0.5)
    skin = m.mix(m.noise(1.6, 3), "#1f2450", "#4a5a94")
    m.color(m.mix(m.ramp(m.noise(3.5, 5, 0.65), [(0.42, 0.0), (0.7, 0.7)]), skin, "#8d9cc7"))
    crown = Mat("crown", "#1b1c3a", 0.8)
    rng = random.Random(4)
    out = []
    for p in scatter(52, 0.3, 1.55, 3, 5):
        def shape(x, y, z, a, t):
            return x, y, z - 0.055 * math.exp(-((1 - t) / 0.1) ** 2)

        berry = m.on(sphere(0.3, 0.9, shape, 28, 40))
        prof = [(0.05, 0.215), (0.085, 0.235), (0.115, 0.29), (0.125, 0.285), (0.095, 0.22)]

        def star(x, y, z, a, t):
            return x, y, z + (0.022 * math.cos(5 * a) if z > 0.25 else 0)

        ring = crown.on(lathe(prof, 40, star))
        out.append(place(group([berry, ring]), p, (rng.uniform(-70, 75), rng.uniform(-60, 60), rng.uniform(0, 360)),
                         rng.uniform(0.88, 1.08)))
    return out


def red_grapes():
    m = Mat("grape", "#7a1c34", 0.2, Coat_Weight=0.3, Coat_Roughness=0.1, Transmission_Weight=0.25, IOR=1.36)
    m.color(m.mix(m.ramp(m.noise(1.0, 4, 0.6), [(0.35, 0.0), (0.7, 1.0)]), "#5e1230", "#a83a4c"))
    m.rough(m.ramp(m.noise(3, 4), [(0.4, 0.14), (0.7, 0.42)])).soft(0.25, (1, 0.25, 0.2), 0.12)
    rng = random.Random(12)
    pts = []
    tries = 0
    while len(pts) < 96 and tries < 9000:
        tries += 1
        t = rng.random()
        width = 1.25 * math.sin(math.pi * (0.14 + 0.72 * t)) ** 0.7 * (0.55 + 0.5 * t)
        a = rng.uniform(0, TAU)
        p = Vector((-1.9 + 3.6 * t, math.cos(a) * width * 0.85, 0.75 + math.sin(a) * width * 0.62))
        if p.z > 0.3 and all((p - q).length > 0.56 for q in pts):
            pts.append(p)
    out = [place(m.on(sphere(0.36, 1.14, None, 32, 44)), p,
                 (rng.uniform(-50, 50), rng.uniform(50, 120), rng.uniform(-30, 30)), rng.uniform(0.92, 1.05)) for p in pts]
    vine = Mat("vine", "#7c8a45", 0.7)
    vine.color(vine.mix(vine.noise(5), "#88964c", "#6b5a30"))
    out.append(vine.on(tube([(1.35 + 0.13 * i, 0.02 * i, 0.95 + 0.05 * i + 0.012 * i * i) for i in range(8)], 0.055)))
    out.append(vine.on(tube([(2.22, -0.3 + 0.08 * i, 1.72 + 0.05 * math.sin(i)) for i in range(9)], 0.05)))
    return out


# --- vegetables -------------------------------------------------------------

def red_onions():
    prof = smooth_profile([(0, -0.8), (0.12, -0.84), (0.3, -0.8), (0.82, -0.45), (1.0, 0.0), (0.84, 0.42), (0.4, 0.78),
                           (0.17, 1.02), (0.13, 1.25), (0.16, 1.42), (0.06, 1.45)], 12)
    m = Mat("onion", "#8a2350", 0.24, Coat_Weight=0.35, Coat_Roughness=0.15)
    lines = m.noise(9, 4, 0.6, (1.5, 1.5, 0.06))
    skin = m.mix(m.ramp(lines, [(0.4, 0.0), (0.62, 1.0)]), "#6d1743", "#b04a74")
    top = m.ramp(m.along("Object"), [(0.55, 0.0), (0.98, 0.85)])
    m.color(m.mix(top, skin, "#c99a74"))
    m.bump((lines, 0.18, 0.03))
    out = []
    spots = [((-1.02, 0.4), (4, -8, 0)), ((1.05, 0.45), (10, 10, 120)), ((0.05, -0.95), (62, 8, 28))]
    for i, ((x, y), rot) in enumerate(spots):
        def shape(px, py, pz, a, t, i=i):
            k = 1 + 0.035 * noise.noise(Vector((px, py, pz * 0.6)) * 1.1 + Vector((i * 5.0, 0, 0)))
            twist = 0.12 * max(0, pz - 0.7) * math.sin(3 * a + i)
            return px * (k + twist), py * (k - twist), pz

        root = Mat("root", "#b89a74", 0.95).on(lathe(smooth_profile([(0, -0.9), (0.1, -0.88), (0.14, -0.8)], 4), 24))
        out.append(settle(place(group([m.on(lathe(prof, 128, shape)), root]), (x, y, 1), rot)))
    return out


def garlic():
    m = Mat("garlic", "#efe6da", 0.5)
    lines = m.noise(7, 4, 0.6, (1.6, 1.6, 0.08))
    m.color(m.mix(m.ramp(lines, [(0.5, 0.0), (0.75, 0.55)]), "#f1e9de", "#b893a4"))
    m.bump((lines, 0.15, 0.03)).soft(0.12, (1, 0.8, 0.6), 0.08)
    prof = smooth_profile([(0, -0.62), (0.2, -0.68), (0.62, -0.62), (1.0, -0.18), (0.92, 0.2), (0.5, 0.6), (0.2, 0.92),
                           (0.13, 1.35), (0.15, 1.7), (0.0, 1.72)], 12)
    out = []
    for i, (x, y, rot, s) in enumerate([(-0.95, 0.3, (3, -6, 0), 1.0), (1.0, 0.1, (68, 0, 40), 0.95)]):
        def shape(px, py, pz, a, t, i=i):
            low = max(0.0, min(1.0, (0.85 - pz) / 0.7))
            lobes = 1 - 0.13 * low * (1 - abs(math.sin(4.5 * a + i))) ** 1.6
            return px * lobes + 0.06 * max(0, pz - 0.9) ** 2, py * lobes, pz

        out.append(settle(place(m.on(lathe(prof, 160, shape)), (x, y, 1), rot, s)))
    for x, y, r in ((-0.15, -1.15, 20), (0.6, -1.25, 115)):
        clove = lathe(smooth_profile([(0, -0.5), (0.25, -0.45), (0.33, -0.1), (0.2, 0.3), (0.04, 0.62), (0, 0.64)], 8), 48,
                      lambda px, py, pz, a, t: (px * (1 if px > 0 else 0.45) + 0.12 * pz * pz, py, pz))
        out.append(settle(place(m.on(clove), (x, y, 1), (90, 0, r))))
    return out


def carrots():
    prof = smooth_profile([(0, 0.0), (0.05, 0.03), (0.1, 0.4), (0.2, 1.4), (0.31, 2.8), (0.4, 3.9), (0.38, 4.15), (0.2, 4.24),
                           (0.0, 4.2)], 24)
    m = Mat("carrot", "#f07818", 0.42)
    rings = m.noise(5, 3, 0.6, (0.35, 0.35, 4.5))
    m.color(m.mix(m.ramp(rings, [(0.35, 0.0), (0.7, 1.0)]), "#f58222", "#d95f0c"))
    m.bump((rings, 0.35, 0.03)).soft(0.12, (1, 0.4, 0.1), 0.06)
    leaf = Mat("top", "#6f9a3c", 0.6)
    out = []
    rng = random.Random(5)
    for i, (x, y, z, turn, s) in enumerate([(-1.75, 0.5, 0, 81, 1.0), (-1.95, 0.0, 0, 90, 0.95), (-1.65, -0.55, 0, 98, 0.98),
                                            (-1.6, 0.28, 0.55, 84, 0.9), (-1.75, -0.28, 0.55, 95, 0.92)]):
        def shape(px, py, pz, a, t, i=i):
            k = 1 + 0.07 * noise.noise(Vector((px * 0.4, py * 0.4, pz * 2.6 + i * 9)))
            return px * k + 0.05 * math.sin(pz * 0.9 + i), py * k + 0.04 * math.sin(pz * 1.3 + i), pz

        parts = [m.on(lathe(prof, 64, shape))]
        for j in range(7):
            a = rng.uniform(0, TAU)
            parts.append(leaf.on(tube([(0.12 * math.cos(a) * (1 + 0.5 * k), 0.12 * math.sin(a) * (1 + 0.5 * k), 4.15 + 0.1 * k)
                                       for k in range(rng.randint(3, 6))], 0.035, 8)))
        c = group(parts)
        settle(place(c, (x, y, 1), (90, 0, turn), s))
        c.location.z += z
        out.append(c)
    return out


def potatoes():
    m = Mat("potato", "#c9a062", 0.68)
    skin = m.mix(m.ramp(m.noise(2.2, 6, 0.7), [(0.35, 0.0), (0.68, 1.0)]), "#d8b373", "#b3854a")
    eyes = m.ramp(m.noise(4.2, 1, 0.3), [(0.70, 0.0), (0.77, 0.7)])
    m.color(m.mix(eyes, skin, "#6e4a26"))
    m.bump((m.noise(14, 6, 0.7), 0.28, 0.02), (m.ramp(m.noise(4.2, 1, 0.3), [(0.62, 1.0), (0.78, 0.0)]), 0.35, 0.06))
    out = []
    spots = [(-1.2, 0.5, 0, (90, 0, 12), 1.0), (1.15, 0.55, 0, (90, 0, 95), 0.95), (0.05, 0.75, 0, (90, 0, 50), 0.9),
             (-0.75, -0.85, 0, (90, 0, 100), 0.92), (0.85, -0.85, 0, (90, 0, 72), 0.98), (0.1, 0.1, 1.2, (90, 0, 85), 0.9)]
    for i, (x, y, z, rot, s) in enumerate(spots):
        p = m.on(sphere(0.78, 1.32 + 0.12 * math.sin(i * 2), lumpy(0.16, 0.8, i + 1, 2)))
        settle(place(p, (x, y, 1), rot, s))
        p.location.z += z
        out.append(p)
    return out


def eggplant():
    prof = smooth_profile([(0, 0.0), (0.25, 0.02), (0.72, 0.3), (0.88, 0.95), (0.76, 1.8), (0.52, 2.6), (0.36, 3.05), (0.2, 3.2),
                           (0.0, 3.2)], 14)
    m = Mat("eggplant", "#24102c", 0.12, Coat_Weight=0.6, Coat_Roughness=0.04)
    m.color(m.mix(m.noise(0.8, 2), "#1c0b24", "#3d1743"))
    cap = Mat("cap", "#6f8a48", 0.65)
    cap.color(cap.mix(cap.noise(4), "#789650", "#56703a"))

    def make(seed):
        def bend(px, py, pz, a, t):
            return px + 0.055 * pz * pz * (1 if seed else -1), py, pz

        def frill(px, py, pz, a, t):
            q = bend(px, py, pz, a, t)
            return q[0], q[1], q[2] - (0.24 * math.cos(5 * a + seed) if t < 0.12 else 0.0)

        hat = lathe(smooth_profile([(0.62, 2.48), (0.5, 2.82), (0.38, 3.12), (0.2, 3.3), (0.13, 3.5), (0.13, 3.95), (0.0, 3.98)], 8),
                    80, frill)
        return group([m.on(lathe(prof, 128, bend)), cap.on(hat)])

    a, b = make(0), make(1)
    settle(place(a, (-1.9, 0.45, 1), (90, 0, 76)))
    settle(place(b, (1.75, -0.7, 1), (90, 0, -66), 0.95))
    return [a, b]


def avocados():
    prof = smooth_profile([(0, -1.0), (0.3, -0.97), (0.72, -0.7), (0.88, -0.2), (0.74, 0.35), (0.46, 0.85), (0.3, 1.12), (0.12, 1.22),
                           (0, 1.22)], 14)
    m = Mat("avocado", "#2f3a22", 0.45, Coat_Weight=0.12)
    m.color(m.mix(m.ramp(m.noise(5, 5, 0.65), [(0.42, 0.0), (0.68, 1.0)]), "#232a1c", "#55662f"))
    m.bump((m.pores(9), 0.6, 0.06), (m.noise(20, 3), 0.3, 0.02))
    whole = []
    for x, y, rot in ((-1.05, 0.55, (76, 0, 28)), (0.95, 0.75, (80, 0, -40))):
        whole.append(settle(place(m.on(lathe(prof, 128, lumpy(0.02, 1.4, int(x)))), (x, y, 1), rot)))

    # The cut half: keep the back of the lathe, cap it with a face following the same outline.
    segs, n = 128, len(prof)
    half = lathe(prof, segs, lambda x, y, z, a, t: (x, max(0.0, y), z))
    m.on(half)
    verts, faces, uvs = [], [], []
    rows = 28
    zmid = 0.0
    for i in range(rows + 1):
        s = i / rows
        for r, z in prof:
            verts.append((r * s, -0.004 - 0.015 * (1 - s), zmid + (z - zmid) * s))
        for r, z in reversed(prof):
            verts.append((-r * s, -0.004 - 0.015 * (1 - s), zmid + (z - zmid) * s))
    ring = 2 * n
    for i in range(rows):
        for j in range(ring):
            f = (i * ring + j, i * ring + (j + 1) % ring, (i + 1) * ring + (j + 1) % ring, (i + 1) * ring + j)
            faces.append(f)
            for idx in f:
                s, j2 = (idx // ring) / rows, (idx % ring) / ring * TAU
                uvs.append((0.5 + 0.5 * s * math.cos(j2), 0.5 + 0.5 * s * math.sin(j2)))
    flesh = Mat("flesh", "#dfe08a", 0.34, Coat_Weight=0.2, Coat_Roughness=0.2)
    col, _ = flesh.image(pixels(avocado_face()))
    flesh.color(col).soft(0.2, (0.8, 0.9, 0.3), 0.06)
    face = flesh.on(mesh("face", verts, faces, uvs))
    stone = Mat("stone", "#7a4522", 0.3, Coat_Weight=0.3)
    stone.color(stone.mix(stone.noise(2.5, 5, 0.6, (1, 1, 0.4)), "#8a5028", "#5e3217"))
    pit = stone.on(sphere(0.42, 1.06))
    place(pit, (0, -0.02, -0.28), (0, 0, 0), (1, 0.8, 1))
    h = group([half, face, pit])
    settle(place(h, (0.1, -1.0, 1), (-24, 10, 6)))
    return whole + [h]


def watermelon():
    m = Mat("melon", "#3f7f3c", 0.3, Coat_Weight=0.2, Coat_Roughness=0.2)
    wave = m.node("ShaderNodeTexWave", wave_type="BANDS", bands_direction="X")
    # Stripes run pole to pole, so drive them by angle through the UV map.
    wave.inputs["Scale"].default_value = 3.5
    wave.inputs["Distortion"].default_value = 3.2
    wave.inputs["Detail"].default_value = 4
    wave.inputs["Detail Scale"].default_value = 2.4
    m.link(m.coords("UV", (1, 0.12, 1)), wave.inputs["Vector"])
    m.color(m.mix(m.ramp(wave.outputs["Fac"], [(0.35, 0.0), (0.62, 1.0)]), "#1f4d2a", "#8fbd63"))
    whole = group([m.on(sphere(1.5, 0.97)), stem(0.4, 0.06, "#7a7a3c", 0.2, 1.42)])
    settle(place(whole, (-0.75, 0.9, 1), (20, -18, 0)))
    half = cut(m, melon_face(), 1.3, 0.97)
    settle(place(half, (1.0, -0.9, 1), (72, 0, 16)))
    return [whole, half]


def mushrooms():
    cap_m = Mat("cap", "#a8764c", 0.45)
    cap_m.color(cap_m.mix(cap_m.ramp(cap_m.noise(1.6, 4, 0.55), [(0.3, 0.0), (0.75, 1.0)]), "#a9713f", "#7d4a28"))
    cap_m.bump((cap_m.noise(16, 5), 0.08, 0.02)).soft(0.08, (1, 0.6, 0.4), 0.05)
    stem_m = Mat("stalk", "#f1e6d3", 0.75)
    stem_m.bump((stem_m.noise(9, 4, 0.6, (1, 1, 0.2)), 0.25, 0.03)).soft(0.1, (1, 0.8, 0.6), 0.05)
    size = 700
    r, a = polar(size)
    ribs = 0.5 + 0.5 * np.sin(a * 95 + fuzz(size, 8, 3) * 3)
    under = blend(np.ones((size, size, 3)) * srgb("#8a5b43"), srgb("#4f2f24"), ribs * np.clip(r * 1.6, 0, 1))
    gill_m = Mat("gills", "#8a5b43", 0.8)
    gill_m.color(gill_m.image(pixels(under))[0])
    cap = smooth_profile([(0.8, 0.44), (0.93, 0.48), (1.0, 0.66), (0.9, 1.0), (0.52, 1.24), (0, 1.3)], 14)
    foot = smooth_profile([(0, 0.0), (0.27, 0.0), (0.36, 0.08), (0.31, 0.35), (0.36, 0.62), (0, 0.62)], 8)
    out = []
    for i, (x, y, rot, s) in enumerate([(-1.15, 0.45, (0, -5, 0), 1.05), (0.75, 0.75, (0, 5, 60), 1.1), (-0.2, 1.2, (4, 0, 20), 1.0),
                                        (-0.35, -0.75, (0, 0, 0), 0.92), (1.35, -0.6, (-66, 0, -24), 1.0)]):
        g = group([cap_m.on(lathe(cap, 96, lumpy(0.03, 0.8, i + 2, 2))), gill_m.on(disc(0.84, 0.47, 0.05)),
                   stem_m.on(lathe(foot, 64, lumpy(0.05, 1.3, i, 2)))])
        out.append(settle(place(g, (x, y, 1), rot, s)))
    return out


# --- bakery -----------------------------------------------------------------

def crust(light="#d79a55", dark="#8a4a1c", flour=0.5):
    m = Mat("crust", light, 0.62)
    tone = m.ramp(m.noise(1.7, 5, 0.6), [(0.32, 0.0), (0.66, 1.0)])
    base = m.mix(tone, light, dark)
    dust = m.ramp(m.noise(2.4, 9, 0.82), [(0.44, 0.0), (0.7, flour)])
    m.color(m.mix(dust, base, "#f3e4cb"))
    m.bump((m.noise(9, 7, 0.72), 0.35, 0.04), (m.pores(16), 0.15, 0.02))
    return m.soft(0.06, (1, 0.6, 0.3), 0.04)


def sourdough():
    m = crust("#c07a38", "#6b3312", 0.55)
    crumb = Mat("ear", "#e9c48e", 0.75)
    crumb.color(crumb.mix(crumb.ramp(crumb.noise(6, 6, 0.7), [(0.4, 0.0), (0.65, 1.0)]), "#f0d3a2", "#c98d4c"))
    crumb.bump((crumb.noise(8, 6, 0.7), 0.7, 0.05))

    def shape(x, y, z, a, t):
        p = Vector((x, y, z))
        k = 1 + 0.05 * noise.fractal(p * 1.1, 0.8, 2, 4)
        # One long slash across the top, with the lip lifted on the far side.
        cutline = y - 0.22 * math.sin(x * 1.3)
        if z > 0 and abs(x) < 1.35:
            depth = math.exp(-(cutline / 0.24) ** 2) * (1 - (x / 1.4) ** 2)
            lip = math.exp(-((cutline - 0.36) / 0.13) ** 2) * (1 - (x / 1.4) ** 2)
            z = z - 0.2 * depth + 0.2 * lip
        return x * k, y * k, max(-0.5, z * k)

    loaf = sphere(1.6, 0.64, shape, 200, 260)
    m.on(loaf)
    loaf.data.materials.append(crumb.mat)
    for poly in loaf.data.polygons:
        c = poly.center
        line = c.y - 0.22 * math.sin(c.x * 1.3)
        if c.z > 0.3 and abs(line - 0.02) < 0.27 * max(0, 1 - (c.x / 1.35) ** 2) ** 0.5 and abs(c.x) < 1.3:
            poly.material_index = 1
    return [settle(place(loaf, (0, 0, 1), (30, 0, 14)))]


def seeds(spot, count, color="#f2dfb4", size=0.06, seed=0):
    """spot(rng) returns a point and the direction the surface faces."""
    rng = random.Random(seed)
    m = Mat("seed", color, 0.5)
    base = m.on(sphere(size, 1.7, lambda x, y, z, a, t: (x * (0.6 + 0.5 * t), y * 0.5, z), 12, 14))
    out = []
    for i in range(count):
        p, n = spot(rng)
        s = base if i == 0 else base.copy()
        if i:
            base.users_collection[0].objects.link(s)
        q = n.to_track_quat("Y", "Z")
        q = q @ __import__("mathutils").Quaternion((0, 1, 0), rng.uniform(0, TAU))
        s.rotation_euler = q.to_euler()
        s.location = p
        out.append(s)
    return out


def brioche_buns():
    m = Mat("bun", "#b8631f", 0.2, Coat_Weight=0.5, Coat_Roughness=0.12)
    side = m.ramp(m.along("Object"), [(0.12, 0.0), (0.55, 1.0)])
    top = m.mix(m.noise(2.0, 4), "#c06a22", "#8f4313")
    m.color(m.mix(side, "#eec07c", top))
    m.bump((m.noise(6, 5), 0.08, 0.04)).soft(0.1, (1, 0.6, 0.3), 0.05)

    def dome_r(z):
        return math.sqrt(max(0, 1 - ((z - 0.32) / 0.78) ** 2)) * 1.08

    prof = smooth_profile([(0, 0), (0.75, 0.0), (1.0, 0.12), (1.09, 0.36), (0.98, 0.7), (0.66, 0.98), (0.3, 1.09), (0, 1.11)], 12)
    out = []
    for i, (x, y, z, rot) in enumerate([(-1.12, 0.2, 0, (0, 0, 0)), (1.12, 0.3, 0, (0, 0, 80)), (0.0, -0.1, 1.0, (14, -4, 20))]):
        def spot(rng):
            while True:
                r = math.sqrt(rng.random()) * 0.82
                a = rng.uniform(0, TAU)
                z0 = np.interp(r, [p[0] for p in prof[60:]][::-1], [p[1] for p in prof[60:]][::-1])
                n = Vector((r * math.cos(a) * 1.0, r * math.sin(a) * 1.0, 0.95 * math.sqrt(max(0.05, 1 - (r / 1.1) ** 2)))).normalized()
                return Vector((r * math.cos(a), r * math.sin(a), z0 + 0.012)), n

        bun = group([m.on(lathe(prof, 128, lumpy(0.025, 0.9, i + 1, 2))), *seeds(spot, 70, seed=i)])
        settle(place(bun, (x, y, 1), rot))
        bun.location.z += z
        out.append(bun)
    return out


def torus(R, r, squash=1.0, shape=None):
    segs, rings = 160, 64
    verts, faces, uvs = [], [], []
    for i in range(segs):
        a = TAU * i / segs
        for j in range(rings):
            b = TAU * j / rings
            p = ((R + r * math.cos(b)) * math.cos(a), (R + r * math.cos(b)) * math.sin(a), r * squash * math.sin(b))
            verts.append(shape(*p) if shape else p)
    for i in range(segs):
        for j in range(rings):
            i2, j2 = (i + 1) % segs, (j + 1) % rings
            faces.append((i * rings + j, i2 * rings + j, i2 * rings + j2, i * rings + j2))
    return mesh("torus", verts, faces)


def bagels():
    m = Mat("bagel", "#c07a34", 0.34, Coat_Weight=0.25, Coat_Roughness=0.25)
    tone = m.mix(m.ramp(m.noise(1.8, 5, 0.6), [(0.35, 0.0), (0.66, 1.0)]), "#cf8c43", "#99541d")
    m.color(tone).bump((m.noise(10, 6, 0.7), 0.16, 0.03)).soft(0.08, (1, 0.6, 0.3), 0.05)
    out = []

    def make(i, poppy):
        lump = lumpy(0.05, 0.9, i + 3, 2)
        body = m.on(torus(0.82, 0.5, 0.86, lambda x, y, z: lump(x, y, z, 0, 0)))

        def spot(rng):
            a, b = rng.uniform(0, TAU), rng.gauss(math.pi / 2, 0.55)
            n = Vector((math.cos(b) * math.cos(a), math.cos(b) * math.sin(a), math.sin(b)))
            p = Vector(((0.82 + 0.5 * math.cos(b)) * math.cos(a), (0.82 + 0.5 * math.cos(b)) * math.sin(a), 0.43 * math.sin(b)))
            k = lump(p.x, p.y, p.z, 0, 0)
            return Vector(k) + n * 0.006, n

        extra = seeds(spot, 190, "#22242c" if poppy else "#f0dcae", 0.028 if poppy else 0.045, i)
        return group([body, *extra])

    a, b, c = make(0, False), make(1, True), make(2, False)
    settle(place(a, (-0.75, 0.35, 1), (0, 0, 0)))
    settle(place(b, (-0.62, 0.3, 1), (4, -3, 40)))
    b.location.z += 0.82
    settle(place(c, (1.05, -0.35, 1), (68, 0, 24)))
    return [a, b, c]


def cookies():
    m = Mat("cookie", "#c98f4e", 0.8)
    m.color(m.mix(m.ramp(m.noise(3.2, 6, 0.65), [(0.35, 0.0), (0.68, 1.0)]), "#d9a462", "#a9692f"))
    m.bump((m.noise(5, 7, 0.75), 0.75, 0.08))
    choc = Mat("choc", "#2d160e", 0.28, Coat_Weight=0.2)
    prof = smooth_profile([(0, 0), (0.9, 0.0), (1.16, 0.06), (1.22, 0.17), (1.08, 0.28), (0.6, 0.33), (0, 0.35)], 10)
    out = []

    def make(seed):
        rng = random.Random(seed)
        parts = [m.on(lathe(prof, 120, lumpy(0.07, 1.6, seed, 4)))]
        for _ in range(15):
            r, a = math.sqrt(rng.random()) * 0.98, rng.uniform(0, TAU)
            chip = choc.on(sphere(rng.uniform(0.1, 0.17), 0.7, lumpy(0.35, 5, rng.randint(0, 99), 2), 16, 20))
            place(chip, (r * math.cos(a), r * math.sin(a), 0.31 - 0.05 * r), (rng.uniform(0, 40), rng.uniform(0, 40), rng.uniform(0, 360)))
            parts.append(chip)
        return group(parts)

    z = 0
    for i in range(4):
        c = make(i + 2)
        settle(place(c, (-0.75 + 0.09 * math.sin(i * 2.3), 0.3 + 0.08 * math.cos(i * 1.7), 1), (0, 0, i * 77)))
        c.location.z += z
        z += 0.33
        out.append(c)
    lean = make(9)
    settle(place(lean, (0.95, -0.45, 1), (64, 0, 22)))
    return out + [lean]


# --- eggs and cheese --------------------------------------------------------

def eggs():
    pulp = Mat("pulp", "#a9a59a", 0.95)
    pulp.color(pulp.mix(pulp.noise(20, 4), "#b3afa4", "#98948a")).bump((pulp.noise(26, 5), 0.3, 0.02))
    pitch, cup_h = 1.08, 0.62
    out = []
    # The tray is a height field: a soft bowl under every egg, with peaks between.
    nx, ny = 150, 104
    w, d = pitch * 3 + 0.12, pitch * 2 + 0.12
    verts, faces = [], []
    for j in range(ny + 1):
        for i in range(nx + 1):
            x, y = w * (i / nx - 0.5), d * (j / ny - 0.5)
            cx = (round(x / pitch) if abs(x) < pitch * 1.5 else math.copysign(1, x)) * pitch
            cy = math.copysign(0.5, y) * pitch
            r = math.hypot(x - cx, y - cy) / (pitch * 0.5)
            z = 0.1 + cup_h * min(1, max(0, (r - 0.45) / 0.6)) ** 0.8
            verts.append((x, y, min(z, cup_h)))
    for j in range(ny):
        for i in range(nx):
            p = j * (nx + 1) + i
            faces.append((p, p + 1, p + nx + 2, p + nx + 1))
    tray = pulp.on(mesh("tray", verts, faces))
    tray.modifiers.new("t", "SOLIDIFY").thickness = 0.05
    # Outside wall with a ribbed skirt, like a real pulp carton.
    skirt_v, skirt_f, steps = [], [], 400
    for k in range(steps):
        t = k / steps * 4
        side, f = int(t), t - int(t)
        px, py = [(-w / 2 + w * f, -d / 2), (w / 2, -d / 2 + d * f), (w / 2 - w * f, d / 2), (-w / 2, d / 2 - d * f)][side]
        rib = 0.05 * abs(math.sin((px if side % 2 == 0 else py) / pitch * math.pi + (math.pi / 2 if side % 2 == 0 else 0)))
        out_n = [(0, -1), (1, 0), (0, 1), (-1, 0)][side]
        skirt_v += [(px * 0.93 + out_n[0] * rib, py * 0.93 + out_n[1] * rib, 0), (px, py, cup_h), (px * 1.035, py * 1.05, cup_h + 0.03),
                    (px * 1.04, py * 1.055, cup_h - 0.08)]
    for k in range(steps):
        k2 = (k + 1) % steps
        for r in range(3):
            skirt_f.append((k * 4 + r, k2 * 4 + r, k2 * 4 + r + 1, k * 4 + r + 1))
    skirt = pulp.on(mesh("skirt", skirt_v, skirt_f))
    out += [tray, skirt]
    shades = ["#c98a5e", "#dba67c", "#b97850", "#e3bb98", "#cf9468", "#c08058"]
    for i in range(6):
        m = Mat("egg", shades[i], 0.42)
        speck = m.ramp(m.noise(22, 5, 0.75), [(0.6, 0.0), (0.7, 0.5)])
        m.color(m.mix(speck, m.mix(m.noise(1.2, 2), shades[i], shades[(i + 1) % 6]), "#8f5a38"))
        m.bump((m.noise(60, 2), 0.05, 0.01)).soft(0.15, (1, 0.6, 0.45), 0.08)
        e = sphere(0.475, 1.0, lambda x, y, z, a, t: (x * (1.03 - 0.09 * (t - 0.5) * 2), y * (1.03 - 0.09 * (t - 0.5) * 2),
                                                     z * (1.36 if z > 0 else 1.1)))
        rng = random.Random(i)
        out.append(place(m.on(e), ((i % 3 - 1) * pitch, (0.5 if i > 2 else -0.5) * pitch, 0.66),
                         (rng.uniform(-6, 6), rng.uniform(-6, 6), rng.uniform(0, 360))))
    return [group(out, rot=(0, 0, 16))]


def cheddar():
    paste = Mat("cheddar", "#eda83c", 0.45)
    paste.color(paste.mix(paste.noise(1.6, 5, 0.6), "#f2b24a", "#e39a2e"))
    paste.bump((paste.noise(7, 6, 0.7), 0.22, 0.05)).soft(0.25, (1, 0.6, 0.2), 0.12)
    wax = Mat("wax", "#4b0f23", 0.3, Coat_Weight=0.3)
    wax.bump((wax.noise(6, 4), 0.2, 0.04))

    def wedge(r, h, angle, seed):
        n, rad = 48, 16
        verts, faces, mats = [], [], []
        for z in (0, h):
            verts.append((0, 0, z))
            for i in range(n + 1):
                a = math.radians(angle) * (i / n - 0.5) - math.pi / 2
                verts.append((r * math.cos(a), r * math.sin(a), z))
        off = n + 2
        for i in range(n):
            faces += [(0, 2 + i, 1 + i), (off, off + 1 + i, off + 2 + i), (1 + i, 2 + i, off + 2 + i, off + 1 + i)]
            mats += [0, 0, 1]
        faces += [(0, 1, off + 1, off), (n + 1, 0, off, off + n + 1)]
        mats += [0, 0]
        o = mesh("wedge", verts, faces, smooth=False)
        o.data.materials.append(paste.mat)
        o.data.materials.append(wax.mat)
        for p, k in zip(o.data.polygons, mats):
            p.material_index = k
        b = o.modifiers.new("b", "BEVEL")
        b.width, b.segments = 0.035, 3
        return o

    big = place(wedge(2.6, 1.25, 38, 1), (-0.2, 1.0, 0), (0, 0, 62))
    slab = wedge(1.5, 0.28, 38, 2)
    settle(place(slab, (1.5, -0.1, 1), (0, 0, -52)))
    crumbs = []
    rng = random.Random(3)
    for i in range(7):
        c = paste.on(sphere(rng.uniform(0.05, 0.12), 0.8, lumpy(0.5, 6, i, 2), 12, 14))
        crumbs.append(settle(place(c, (rng.uniform(-0.9, 1.6), rng.uniform(-1.35, -0.9), 1))))
    return [big, slab, *crumbs]


def camembert():
    rind = Mat("rind", "#f3ede0", 0.85)
    rind.color(rind.mix(rind.ramp(rind.noise(3.4, 6, 0.7), [(0.52, 0.0), (0.72, 0.8)]), "#f6f1e6", "#d3b88a"))
    rind.bump((rind.noise(12, 6, 0.7), 0.35, 0.03))
    paste = Mat("paste", "#f4e0a4", 0.32, Coat_Weight=0.15)
    paste.color(paste.mix(paste.noise(3, 3), "#f7e6b2", "#eed58e")).soft(0.3, (1, 0.8, 0.4), 0.12)

    def wheel(r, h, start, end):
        n = 140
        ring = smooth_profile([(0, 0), (r * 0.9, 0.0), (r, 0.1), (r * 1.01, h / 2), (r, h - 0.1), (r * 0.9, h), (0, h)], 8)
        verts, faces, mats = [], [], []
        for i in range(n + 1):
            a = math.radians(start + (end - start) * i / n)
            for q, z in ring:
                verts.append((q * math.cos(a), q * math.sin(a), z))
        m = len(ring)
        for i in range(n):
            for j in range(m - 1):
                faces.append((i * m + j, (i + 1) * m + j, (i + 1) * m + j + 1, i * m + j + 1))
                mats.append(0)
        faces += [tuple(range(m)), tuple(n * m + j for j in range(m))[::-1]]
        mats += [1, 1]
        o = mesh("wheel", verts, faces)
        o.data.materials.append(rind.mat)
        o.data.materials.append(paste.mat)
        for p, k in zip(o.data.polygons, mats):
            p.material_index = k
            p.use_smooth = k == 0
        return o

    main = wheel(1.6, 0.82, -52, 262)
    piece = place(wheel(1.6, 0.82, 262, 308), (0.42, -0.72, 0), (0, 0, 8))
    return [main, piece]
