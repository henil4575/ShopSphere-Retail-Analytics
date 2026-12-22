"""The photo studio: camera, lights, geometry and material helpers.

Everything ShopSphere sells is photographed here rather than bought from a
stock library, so every picture shares one light, one lens and one shelf line.
Sizes are relative: the camera always steps back until the subject fits.
"""
import math

import bpy
import numpy as np
from mathutils import Vector, noise

SHELF_LINE = 0.09  # how far up the frame the products stand, as a fraction


def reset(size=900, samples=64):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = samples
    scene.cycles.use_adaptive_sampling = True
    scene.cycles.adaptive_threshold = 0.03
    scene.cycles.use_denoising = True
    scene.cycles.denoiser = "OPENIMAGEDENOISE"
    scene.cycles.max_bounces = 10
    scene.cycles.transmission_bounces = 10
    scene.cycles.transparent_max_bounces = 12
    scene.cycles.caustics_reflective = False
    scene.cycles.caustics_refractive = False
    scene.render.film_transparent = True
    scene.render.resolution_x = scene.render.resolution_y = size
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"
    scene.render.image_settings.compression = 15
    scene.view_settings.view_transform = "Khronos PBR Neutral"
    scene.render.use_persistent_data = False
    return scene


# --- geometry ---------------------------------------------------------------

def smooth_profile(points, steps=14):
    """Catmull-Rom through (radius, height) points. Repeat a point for a corner."""
    pts = [np.array(p, float) for p in points]
    out = []
    for i in range(len(pts) - 1):
        a, b = pts[i], pts[i + 1]
        if np.allclose(a, b):
            continue
        before = pts[i - 1] if i > 0 else a
        after = pts[i + 2] if i + 2 < len(pts) else b
        for s in range(steps):
            t = s / steps
            out.append(0.5 * ((2 * a) + (b - before) * t
                              + (2 * before - 5 * a + 4 * b - after) * t * t
                              + (3 * a - before - 3 * b + after) * t ** 3))
    out.append(pts[-1])
    return [(max(0.0, r), z) for r, z in out]


def lathe(profile, segments=128, shape=None, name="lathe", v_by_height=False):
    """Spin a profile around z. `shape(x, y, z, angle, t)` can push points about."""
    n = len(profile)
    lengths = [0.0]
    for (r0, z0), (r1, z1) in zip(profile, profile[1:]):
        lengths.append(lengths[-1] + math.hypot(r1 - r0, z1 - z0))
    total = lengths[-1] or 1
    zs = [z for _, z in profile]
    verts, faces, uvs = [], [], []
    for i, (r, z) in enumerate(profile):
        t = lengths[i] / total
        for s in range(segments):
            a = 2 * math.pi * s / segments
            p = (r * math.cos(a), r * math.sin(a), z)
            verts.append(shape(*p, a, t) if shape else p)
    for i in range(n - 1):
        for s in range(segments):
            s2 = (s + 1) % segments
            faces.append((i * segments + s, i * segments + s2,
                          (i + 1) * segments + s2, (i + 1) * segments + s))
            if v_by_height:
                span = (max(zs) - min(zs)) or 1
                v0, v1 = (zs[i] - min(zs)) / span, (zs[i + 1] - min(zs)) / span
            else:
                v0, v1 = lengths[i] / total, lengths[i + 1] / total
            u0, u1 = s / segments, (s + 1) / segments
            uvs += [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]
    return mesh(name, verts, faces, uvs)


def mesh(name, verts, faces, uvs=None, smooth=True):
    data = bpy.data.meshes.new(name)
    data.from_pydata([tuple(v) for v in verts], [], faces)
    if uvs:
        layer = data.uv_layers.new(name="UVMap")
        layer.data.foreach_set("uv", [c for uv in uvs for c in uv])
    data.validate()
    if smooth:
        data.polygons.foreach_set("use_smooth", [True] * len(data.polygons))
    obj = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(obj)
    return obj


def sphere(r=1.0, squash=1.0, shape=None, rings=96, segments=128, name="sphere"):
    profile = [(r * math.sin(math.pi * i / rings), -r * squash * math.cos(math.pi * i / rings))
               for i in range(rings + 1)]
    return lathe(profile, segments, shape, name)


def dome(r=1.0, squash=1.0, name="dome"):
    """Half a fruit, cut face up at z=0, skin hanging below."""
    rings = 48
    return lathe([(r * math.sin(math.pi / 2 * i / rings), -r * squash * math.cos(math.pi / 2 * i / rings))
                  for i in range(rings + 1)], 128, name=name)


def disc(r=1.0, z=0.0, bulge=0.0, name="disc"):
    """A flat face with a top-down UV map, for cut fruit and lids."""
    rings, segments = 24, 128
    verts, faces, uvs = [(0, 0, z + bulge)], [], []
    for i in range(1, rings + 1):
        rr = r * i / rings
        for s in range(segments):
            a = 2 * math.pi * s / segments
            verts.append((rr * math.cos(a), rr * math.sin(a), z + bulge * (1 - (i / rings) ** 2)))

    def uv(v):
        return (0.5 + 0.5 * verts[v][0] / r, 0.5 + 0.5 * verts[v][1] / r)

    for s in range(segments):
        faces.append((0, 1 + s, 1 + (s + 1) % segments))
    for i in range(rings - 1):
        for s in range(segments):
            a, b = 1 + i * segments + s, 1 + i * segments + (s + 1) % segments
            faces.append((a, a + segments, b + segments, b))
    for f in faces:
        uvs += [uv(v) for v in f]
    return mesh(name, verts, faces, uvs)


def box(w, d, h, bevel=0.04, name="box", segments=4):
    """Box standing on z=0. Front face (-y) gets UV 0..1, other faces sample the edge."""
    x, y = w / 2, d / 2
    verts = [(-x, -y, 0), (x, -y, 0), (x, y, 0), (-x, y, 0),
             (-x, -y, h), (x, -y, h), (x, y, h), (-x, y, h)]
    faces = [(0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7), (4, 5, 6, 7), (3, 2, 1, 0)]
    # Label sheets are laid out left to right as: front, right side, top.
    thirds = [(0, 1 / 3), (1 / 3, 2 / 3), (0, 1 / 3), (1 / 3, 2 / 3), (2 / 3, 1), (2 / 3, 1)]
    uvs = []
    for u0, u1 in thirds:
        uvs += [(u0, 0), (u1, 0), (u1, 1), (u0, 1)]
    obj = mesh(name, verts, faces, uvs, smooth=True)
    if bevel:
        mod = obj.modifiers.new("bevel", "BEVEL")
        mod.width, mod.segments = bevel, segments
        mod.harden_normals = False
    return obj


def tube(path, radius, segments=20, taper=None, name="tube"):
    """A tube along a list of 3D points, for stems, vines and pasta."""
    pts = [Vector(p) for p in path]
    verts, faces = [], []
    up = Vector((0, 0, 1))
    for i, p in enumerate(pts):
        d = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
        side = d.cross(up)
        if side.length < 1e-3:
            side = d.cross(Vector((1, 0, 0)))
        side.normalize()
        other = side.cross(d).normalized()
        r = radius * (taper(i / (len(pts) - 1)) if taper else 1)
        for s in range(segments):
            a = 2 * math.pi * s / segments
            verts.append(p + side * (r * math.cos(a)) + other * (r * math.sin(a)))
    for i in range(len(pts) - 1):
        for s in range(segments):
            s2 = (s + 1) % segments
            faces.append((i * segments + s, i * segments + s2,
                          (i + 1) * segments + s2, (i + 1) * segments + s))
    faces.append(tuple(range(segments))[::-1])
    faces.append(tuple(range((len(pts) - 1) * segments, len(pts) * segments)))
    return mesh(name, verts, faces)


def lumpy(amount=0.05, scale=1.0, seed=0, detail=3):
    """A shape function that makes things look grown rather than machined."""
    offset = Vector((seed * 7.3, seed * 3.1, seed * 5.7))

    def shape(x, y, z, angle, t):
        p = Vector((x, y, z))
        k = 1 + amount * noise.fractal(p * scale + offset, 0.8, 2.0, detail)
        return (x * k, y * k, z * k)

    return shape


def place(obj, loc=(0, 0, 0), rot=(0, 0, 0), scale=1.0):
    obj.location = loc
    obj.rotation_euler = [math.radians(a) for a in rot]
    obj.scale = (scale,) * 3 if isinstance(scale, (int, float)) else scale
    return obj


def group(objs, loc=(0, 0, 0), rot=(0, 0, 0), scale=1.0):
    parent = bpy.data.objects.new("group", None)
    bpy.context.collection.objects.link(parent)
    for o in objs:
        if o.parent is None:
            o.parent = parent
    return place(parent, loc, rot, scale)


def settle(obj, sink=0.0):
    """Drop an object (with its children) until its lowest point touches the shelf."""
    bpy.context.view_layer.update()
    low = min((o.matrix_world @ v.co).z for o in family(obj) if o.type == "MESH" for v in o.data.vertices)
    obj.location.z -= low + sink
    return obj


def family(obj):
    return [obj] + [c for child in obj.children for c in family(child)]


# --- materials --------------------------------------------------------------

def rgb(hex_code, alpha=1.0):
    h = hex_code.lstrip("#")
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in c) + (alpha,)


class Mat:
    """A thin wrapper over a Principled BSDF node tree."""

    def __init__(self, name="mat", color="#ffffff", rough=0.5, **inputs):
        self.mat = bpy.data.materials.new(name)
        self.mat.use_nodes = True
        self.tree = self.mat.node_tree
        self.bsdf = next(n for n in self.tree.nodes if n.type == "BSDF_PRINCIPLED")
        self.set("Base Color", rgb(color) if isinstance(color, str) else color)
        self.set("Roughness", rough)
        for key, value in inputs.items():
            self.set(key.replace("_", " "), value)

    def set(self, key, value):
        self.bsdf.inputs[key].default_value = value
        return self

    def node(self, kind, **props):
        n = self.tree.nodes.new(kind)
        for k, v in props.items():
            if k.startswith("in_"):
                n.inputs[k[3:].replace("_", " ")].default_value = v
            else:
                setattr(n, k, v)
        return n

    def link(self, a, b):
        self.tree.links.new(a, b)

    def coords(self, kind="Object", scale=(1, 1, 1)):
        tc = self.node("ShaderNodeTexCoord")
        mp = self.node("ShaderNodeMapping")
        mp.inputs["Scale"].default_value = scale
        self.link(tc.outputs[kind], mp.inputs["Vector"])
        return mp.outputs["Vector"]

    def noise(self, scale=5, detail=4, rough=0.55, stretch=(1, 1, 1), distortion=0.0, space="Object"):
        n = self.node("ShaderNodeTexNoise")
        n.inputs["Scale"].default_value = scale
        n.inputs["Detail"].default_value = detail
        n.inputs["Roughness"].default_value = rough
        n.inputs["Distortion"].default_value = distortion
        self.link(self.coords(space, stretch), n.inputs["Vector"])
        return n.outputs["Fac"] if "Fac" in n.outputs else n.outputs[0]

    def pores(self, scale=40, space="Object"):
        n = self.node("ShaderNodeTexVoronoi", feature="SMOOTH_F1")
        n.inputs["Scale"].default_value = scale
        self.link(self.coords(space), n.inputs["Vector"])
        return n.outputs["Distance"]

    def along(self, space="Generated", axis="Z"):
        sep = self.node("ShaderNodeSeparateXYZ")
        self.link(self.coords(space), sep.inputs[0])
        return sep.outputs[axis]

    def ramp(self, fac, stops):
        n = self.node("ShaderNodeValToRGB")
        ramp = n.color_ramp
        while len(ramp.elements) < len(stops):
            ramp.elements.new(0.5)
        for el, (pos, col) in zip(ramp.elements, stops):
            el.position = pos
            el.color = rgb(col) if isinstance(col, str) else (col, col, col, 1)
        self.link(fac, n.inputs[0])
        return n.outputs[0]

    def mix(self, fac, a, b, blend="MIX"):
        n = self.node("ShaderNodeMix", data_type="RGBA", blend_type=blend)
        for sock, val in ((n.inputs[0], fac), (n.inputs[6], a), (n.inputs[7], b)):
            if isinstance(val, str):
                sock.default_value = rgb(val)
            elif isinstance(val, (int, float)):
                sock.default_value = val
            else:
                self.link(val, sock)
        return n.outputs[2]

    def color(self, socket):
        self.link(socket, self.bsdf.inputs["Base Color"])
        return self

    def rough(self, socket):
        self.link(socket, self.bsdf.inputs["Roughness"])
        return self

    def bump(self, *layers):
        """layers: (height socket, strength, distance)"""
        normal = None
        for height, strength, distance in layers:
            n = self.node("ShaderNodeBump")
            n.inputs["Strength"].default_value = strength
            n.inputs["Distance"].default_value = distance
            self.link(height, n.inputs["Height"])
            if normal:
                self.link(normal, n.inputs["Normal"])
            normal = n.outputs["Normal"]
        self.link(normal, self.bsdf.inputs["Normal"])
        return self

    def image(self, source, space="UV", extension="EXTEND"):
        n = self.node("ShaderNodeTexImage", extension=extension, interpolation="Cubic")
        n.image = source if isinstance(source, bpy.types.Image) else bpy.data.images.load(str(source))
        self.link(self.coords(space), n.inputs["Vector"])
        return n.outputs["Color"], n.outputs["Alpha"]

    def soft(self, weight=0.15, radius=(1.0, 0.35, 0.15), scale=0.1):
        self.set("Subsurface Weight", weight).set("Subsurface Radius", radius)
        return self.set("Subsurface Scale", scale)

    def on(self, *objs):
        for o in objs:
            o.data.materials.clear()
            o.data.materials.append(self.mat)
        return objs[0] if len(objs) == 1 else objs


def glass(color="#ffffff", rough=0.0, ior=1.45):
    return Mat("glass", color, rough, Transmission_Weight=1.0, IOR=ior)


def pixels(array, name="tex"):
    """An sRGB HxWx3 float array (0..1) as a Blender image."""
    h, w = array.shape[:2]
    rgba = np.ones((h, w, 4), np.float32)
    rgba[..., :3] = array
    img = bpy.data.images.new(name, w, h, alpha=False)
    img.pixels.foreach_set(rgba[::-1].ravel())
    img.pack()
    return img


# --- lights and camera ------------------------------------------------------

def light(loc, target, size, power, color=(1, 1, 1)):
    data = bpy.data.lights.new("softbox", "AREA")
    data.shape, data.size, data.energy, data.color = "DISK", size, power, color
    obj = bpy.data.objects.new("softbox", data)
    bpy.context.collection.objects.link(obj)
    obj.location = loc
    obj.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    return obj


def shoot(path, elevation=11, fill=0.82, focal=95, turn=0, zoom=None):
    """Light the set, frame whatever is on the shelf and take the picture."""
    scene = bpy.context.scene
    bpy.context.view_layer.update()
    deps = bpy.context.evaluated_depsgraph_get()
    pts = []
    for o in scene.objects:
        if o.type == "MESH":
            ev = o.evaluated_get(deps)
            step = max(1, len(ev.data.vertices) // 1500)
            pts += [ev.matrix_world @ v.co for v in list(ev.data.vertices)[::step]]
    lo = Vector(min(p[i] for p in pts) for i in range(3))
    hi = Vector(max(p[i] for p in pts) for i in range(3))
    span = max((hi - lo).x, (hi - lo).z, 0.1)
    mid = (lo + hi) / 2

    k = span / 3.0
    light((-4.2 * k, -4.6 * k, 6.2 * k), mid, 3.6 * k, 500 * k * k, (1, 0.975, 0.94))
    light((5.2 * k, -2.6 * k, 3.4 * k), mid, 4.5 * k, 105 * k * k, (0.94, 0.97, 1))
    light((1.6 * k, 5.0 * k, 5.2 * k), mid, 2.6 * k, 300 * k * k)
    world = bpy.data.worlds.new("w")
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs[0].default_value = (1, 1, 1, 1)
    world.node_tree.nodes["Background"].inputs[1].default_value = 0.34
    scene.world = world

    floor = mesh("floor", [(-60, -60, 0), (60, -60, 0), (60, 60, 0), (-60, 60, 0)], [(0, 1, 2, 3)])
    floor.is_shadow_catcher = True
    Mat("floor", "#ffffff", 0.9).on(floor)

    cam_data = bpy.data.cameras.new("cam")
    cam_data.lens, cam_data.sensor_width = focal, 36
    cam = bpy.data.objects.new("cam", cam_data)
    bpy.context.collection.objects.link(cam)
    scene.camera = cam
    e, a = math.radians(elevation), math.radians(turn)
    direction = Vector((math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e)))
    cam.rotation_euler = (-direction).to_track_quat("-Z", "Y").to_euler()

    tan = 18 / focal
    dist = span * 4
    for _ in range(12):
        cam.location = mid + direction * dist
        bpy.context.view_layer.update()
        inv = cam.matrix_world.inverted()
        proj = [((q.x / -q.z) / tan, (q.y / -q.z) / tan) for q in (inv @ p for p in pts)]
        w = max(p[0] for p in proj) - min(p[0] for p in proj)
        h = max(p[1] for p in proj) - min(p[1] for p in proj)
        dist *= max(w, h) / 2 / fill
    cx = (max(p[0] for p in proj) + min(p[0] for p in proj)) / 2
    low = min(p[1] for p in proj)
    # Lens shift keeps verticals straight while putting the base on the shelf line.
    cam_data.shift_x = cx / 2
    cam_data.shift_y = (low + 1) / 2 - SHELF_LINE
    if zoom:
        factor, sx, sy = zoom
        cam_data.lens = focal * factor
        cam_data.shift_x = (cam_data.shift_x + sx) * factor
        cam_data.shift_y = (cam_data.shift_y + sy) * factor
    scene.render.filepath = str(path)
    bpy.ops.render.render(write_still=True)


def cutout(path, size=360):
    """One item, square on, in flat light. The hero spins these, so no baked-in shadows."""
    scene = bpy.context.scene
    scene.render.resolution_x = scene.render.resolution_y = size
    for m in bpy.data.materials:  # shine is added in the browser, where it can stay put while the fruit turns
        shader = next((n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
        if shader:
            shader.inputs["Coat Weight"].default_value = 0
            shader.inputs["Specular IOR Level"].default_value = 0
    bpy.context.view_layer.update()
    pts = [o.matrix_world @ v.co for o in scene.objects if o.type == "MESH" for v in o.data.vertices]
    lo = Vector(min(p[i] for p in pts) for i in range(3))
    hi = Vector(max(p[i] for p in pts) for i in range(3))
    mid, span = (lo + hi) / 2, max(hi.x - lo.x, hi.z - lo.z)
    world = bpy.data.worlds.new("w")
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs[0].default_value = (1, 1, 1, 1)
    world.node_tree.nodes["Background"].inputs[1].default_value = 0.8
    scene.world = world
    light(mid + Vector((0, -span * 3, 0)), mid, span * 3, 70 * span * span)
    cam_data = bpy.data.cameras.new("cam")
    cam_data.type, cam_data.ortho_scale = "ORTHO", span * 1.02
    cam = bpy.data.objects.new("cam", cam_data)
    bpy.context.collection.objects.link(cam)
    cam.location = mid + Vector((0, -span * 6, 0))
    cam.rotation_euler = (math.radians(90), 0, 0)
    scene.camera = cam
    scene.render.filepath = str(path)
    bpy.ops.render.render(write_still=True)
