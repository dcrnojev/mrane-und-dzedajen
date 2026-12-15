"""Builds Sunburn Bay's environment props and exports them as one glTF file.

Run from the repo root:
    blender -b --factory-startup -P games/kaputt-karts/assets-src/sunburn_bay_props.py -- games/kaputt-karts/assets/sunburn-bay-props.glb [preview.png]

Every prop is one object, named as the game looks it up, with its origin at the centre of its base and its front
facing -Y (the game's +Z after export). Materials named "window", "lamp" and "trim" are the ones a night variant
lights up. Colour variation comes from a colour attribute, so the file needs no textures.
"""

import math
import random
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector, noise

args = sys.argv[sys.argv.index("--") + 1 :]
glb_path = args[0]
preview_path = args[1] if len(args) > 1 else None

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
random.seed(11)

# ---------------------------------------------------------------- materials


def material(name, color=(1, 1, 1), roughness=0.8, metallic=0.0, use_colors=False, emission=None):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    bsdf = nodes["Principled BSDF"]
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic

    if use_colors:
        attribute = nodes.new("ShaderNodeVertexColor")
        attribute.layer_name = "Col"
        mat.node_tree.links.new(attribute.outputs["Color"], bsdf.inputs["Base Color"])
    else:
        bsdf.inputs["Base Color"].default_value = (*color, 1)

    if emission:
        bsdf.inputs["Emission Color"].default_value = (*emission, 1)
        bsdf.inputs["Emission Strength"].default_value = 0.0

    return mat


def srgb(hex_color):
    value = int(hex_color.lstrip("#"), 16)
    channels = ((value >> 16) & 255, (value >> 8) & 255, value & 255)
    return tuple(((c / 255 + 0.055) / 1.055) ** 2.4 if c / 255 > 0.04045 else c / 255 / 12.92 for c in channels)


stone = material("stone", use_colors=True, roughness=0.9)
plaster = material("plaster", use_colors=True, roughness=0.85)
roof_tiles = material("roof", use_colors=True, roughness=0.7)
wood = material("wood", srgb("#5a3a22"), roughness=0.8)
shutter = material("shutter", use_colors=True, roughness=0.6)
window = material("window", srgb("#1d2a3a"), roughness=0.15, emission=srgb("#ffd27a"))
foliage = material("foliage", use_colors=True, roughness=0.9)
bark = material("bark", use_colors=True, roughness=1.0)
flowers = material("flowers", use_colors=True, roughness=0.7)
terracotta = material("terracotta", srgb("#b85a32"), roughness=0.8)
lighthouse_white = material("lighthouse_white", srgb("#f4efe6"), roughness=0.5)
lighthouse_red = material("lighthouse_red", srgb("#c8322b"), roughness=0.45)
iron = material("iron", srgb("#20242a"), roughness=0.4, metallic=0.7)
lamp = material("lamp", srgb("#fff4d0"), roughness=0.1, emission=srgb("#fff0b0"))
trim = material("trim", srgb("#e9dcc4"), roughness=0.7, emission=srgb("#ff4fd8"))
sign_yellow = material("sign_yellow", srgb("#ffc21a"), roughness=0.5)
sign_black = material("sign_black", srgb("#16181c"), roughness=0.5)
rock = material("rock", use_colors=True, roughness=0.95)
hull_white = material("hull_white", srgb("#f7f7f2"), roughness=0.35)
sail = material("sail", srgb("#fffaf0"), roughness=0.9)
hull_blue = material("hull_blue", srgb("#1f4f8c"), roughness=0.4)

# ---------------------------------------------------------------- mesh helpers

props = []


def new_object(name, mesh):
    obj = bpy.data.objects.new(name, mesh)
    scene.collection.objects.link(obj)
    return obj


def from_bmesh(name, bm, mat):
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    mesh.materials.append(mat)
    obj = new_object(name, mesh)
    return obj


def box(size, location=(0, 0, 0), mat=stone, bevel=0.0, rotation=(0, 0, 0)):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=Vector(size), verts=bm.verts)
    if bevel:
        bmesh.ops.bevel(bm, geom=bm.edges[:] + bm.verts[:], offset=bevel, segments=2, profile=0.5, affect="EDGES")
    rot = Matrix.Rotation(rotation[0], 4, "X") @ Matrix.Rotation(rotation[1], 4, "Y") @ Matrix.Rotation(rotation[2], 4, "Z")
    bmesh.ops.transform(bm, matrix=Matrix.Translation(Vector(location)) @ rot, verts=bm.verts)
    return from_bmesh("part", bm, mat)


def cylinder(radius, depth, location=(0, 0, 0), mat=stone, segments=12, radius_top=None, rotation=(0, 0, 0)):
    bm = bmesh.new()
    bmesh.ops.create_cone(
        bm, cap_ends=True, segments=segments, radius1=radius, radius2=radius if radius_top is None else radius_top, depth=depth
    )
    rot = Matrix.Rotation(rotation[0], 4, "X") @ Matrix.Rotation(rotation[1], 4, "Y") @ Matrix.Rotation(rotation[2], 4, "Z")
    bmesh.ops.transform(bm, matrix=Matrix.Translation(Vector(location)) @ rot, verts=bm.verts)
    return from_bmesh("part", bm, mat)


def blob(radius, location, mat, scale=(1, 1, 1), subdivisions=2, roughness=0.25, seed=0):
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=subdivisions, radius=radius)
    offset = Vector((seed * 13.1, seed * 7.7, seed * 3.3))
    for vert in bm.verts:
        bump = noise.noise(vert.co * (2.2 / radius) + offset)
        vert.co *= 1 + roughness * bump
        vert.co = Vector((vert.co.x * scale[0], vert.co.y * scale[1], vert.co.z * scale[2]))
    bmesh.ops.translate(bm, vec=Vector(location), verts=bm.verts)
    return from_bmesh("part", bm, mat)


def lathe(profile, segments, location=(0, 0, 0), mat=stone):
    """Spins a list of (radius, height) points round the Z axis."""
    bm = bmesh.new()
    rings = []
    for radius, height in profile:
        ring = []
        for step in range(segments):
            angle = 2 * math.pi * step / segments
            ring.append(bm.verts.new((radius * math.cos(angle), radius * math.sin(angle), height)))
        rings.append(ring)
    for lower, upper in zip(rings, rings[1:]):
        for step in range(segments):
            nxt = (step + 1) % segments
            bm.faces.new((lower[step], lower[nxt], upper[nxt], upper[step]))
    bm.faces.new(rings[-1])
    bm.faces.new(list(reversed(rings[0])))
    bmesh.ops.translate(bm, vec=Vector(location), verts=bm.verts)
    return from_bmesh("part", bm, mat)


def paint(obj, color, jitter=0.0, seed=0):
    """Fills the object's colour attribute with one colour, varied a little per face."""
    mesh = obj.data
    if "Col" not in mesh.color_attributes:
        mesh.color_attributes.new("Col", "FLOAT_COLOR", "CORNER")
    attribute = mesh.color_attributes["Col"]
    rng = random.Random(seed)
    base = Vector(color)
    for polygon in mesh.polygons:
        shade = 1 + (rng.random() - 0.5) * 2 * jitter
        tinted = [min(1.0, channel * shade) for channel in base]
        for loop_index in polygon.loop_indices:
            attribute.data[loop_index].color = (*tinted, 1)
    return obj


def join(name, parts, smooth=False):
    """Merges parts into one object named for the game, origin at the base centre."""
    for part in parts:
        if "Col" not in part.data.color_attributes:
            paint(part, (1, 1, 1))
    bpy.ops.object.select_all(action="DESELECT")
    for part in parts:
        part.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    bpy.ops.object.join()
    obj = bpy.context.view_layer.objects.active
    obj.name = name
    obj.data.name = name
    for polygon in obj.data.polygons:
        polygon.use_smooth = smooth
    if smooth:
        bpy.ops.object.shade_auto_smooth(angle=math.radians(40))
    props.append(obj)
    return obj


# ---------------------------------------------------------------- props


def stone_wall(length=4.0, height=1.6, depth=0.9):
    """A dry-laid retaining wall segment: rows of irregular stones and a capping course."""
    parts = []
    rng = random.Random(3)
    rows = 4
    row_height = (height - 0.22) / rows
    for row in range(rows):
        x = -length / 2 + (0.0 if row % 2 == 0 else -0.35)
        while x < length / 2:
            width = rng.uniform(0.55, 0.95)
            left = max(x, -length / 2)
            right = min(x + width, length / 2)
            if right - left > 0.15:
                stone_part = box(
                    (right - left - 0.05, depth - rng.uniform(0, 0.08), row_height - 0.04),
                    ((left + right) / 2, rng.uniform(-0.03, 0.03), row_height * (row + 0.5)),
                    stone,
                    bevel=0.05,
                )
                tone = rng.choice(("#d9c7a5", "#cdb894", "#e3d4b6", "#c2ad88", "#d6bf98"))
                paint(stone_part, srgb(tone), jitter=0.04, seed=rng.randint(0, 999))
                parts.append(stone_part)
            x += width
    cap = box((length, depth + 0.16, 0.22), (0, 0, height - 0.11), stone, bevel=0.05)
    paint(cap, srgb("#e6d9bf"), jitter=0.02)
    parts.append(cap)
    return join("stone_wall", parts)


def baluster(x):
    part = lathe(
        [(0.0, 0.0), (0.13, 0.0), (0.13, 0.06), (0.08, 0.12), (0.14, 0.32), (0.07, 0.55), (0.1, 0.6), (0.1, 0.66), (0.0, 0.66)],
        8,
        (x, 0, 0.22),
        stone,
    )
    paint(part, srgb("#ece2cf"))
    return part


def balustrade(length=4.0):
    """A seafront balustrade segment: plinth, balusters, a pillar at one end and a top rail with a trim strip."""
    parts = []
    plinth = box((length, 0.7, 0.22), (0, 0, 0.11), stone, bevel=0.03)
    paint(plinth, srgb("#d8cab0"))
    parts.append(plinth)
    for index in range(7):
        parts.append(baluster(-length / 2 + 0.85 + index * 0.4))
    pillar = box((0.62, 0.72, 1.15), (-length / 2 + 0.31, 0, 0.575), stone, bevel=0.04)
    paint(pillar, srgb("#e3d6bd"))
    parts.append(pillar)
    pillar_cap = box((0.74, 0.84, 0.14), (-length / 2 + 0.31, 0, 1.22), stone, bevel=0.03)
    paint(pillar_cap, srgb("#efe6d4"))
    parts.append(pillar_cap)
    rail = box((length - 0.62, 0.5, 0.16), (0.31, 0, 0.96), stone, bevel=0.03)
    paint(rail, srgb("#efe6d4"))
    parts.append(rail)
    parts.append(box((length - 0.62, 0.06, 0.05), (0.31, -0.26, 0.93), trim))
    return join("balustrade", parts)


def house(name, width, depth, floors, wall_hex, shutter_hex, seed):
    """A plastered village house with a hipped terracotta roof, shuttered windows and a stone plinth for slopes."""
    rng = random.Random(seed)
    parts = []
    floor_height = 3.0
    height = floors * floor_height
    plinth = box((width + 0.3, depth + 0.3, 4.0), (0, 0, -1.9), stone)
    paint(plinth, srgb("#cbb590"), jitter=0.05, seed=seed)
    parts.append(plinth)
    walls = box((width, depth, height), (0, 0, height / 2), plaster)
    paint(walls, srgb(wall_hex))
    parts.append(walls)

    # Hipped roof: a box whose top face shrinks to a ridge.
    bm = bmesh.new()
    overhang = 0.45
    roof_height = 2.1
    w = width / 2 + overhang
    d = depth / 2 + overhang
    ridge = max(0.0, w - d)
    base = [bm.verts.new(co) for co in ((-w, -d, 0), (w, -d, 0), (w, d, 0), (-w, d, 0))]
    top = [bm.verts.new((-ridge, 0, roof_height)), bm.verts.new((ridge, 0, roof_height))]
    bm.faces.new((base[0], base[1], top[1], top[0]))
    bm.faces.new((base[1], base[2], top[1]))
    bm.faces.new((base[2], base[3], top[0], top[1]))
    bm.faces.new((base[3], base[0], top[0]))
    bm.faces.new(list(reversed(base)))
    bmesh.ops.translate(bm, vec=Vector((0, 0, height)), verts=bm.verts)
    roof = from_bmesh("part", bm, roof_tiles)
    paint(roof, srgb("#c4582f"), jitter=0.06, seed=seed)
    parts.append(roof)

    for floor in range(floors):
        z = floor * floor_height + 1.6
        for side in (-1, 1):
            for column in range(max(1, int(width // 2.6))):
                count = max(1, int(width // 2.6))
                x = -width / 2 + (column + 0.5) * width / count
                if floor == 0 and side == -1 and column == count // 2:
                    door = box((1.1, 0.12, 2.2), (x, side * (depth / 2 + 0.02), 1.1), wood)
                    parts.append(door)
                    continue
                parts.append(box((0.8, 0.1, 1.2), (x, side * (depth / 2 + 0.03), z), window))
                for shutter_side in (-1, 1):
                    panel = box((0.45, 0.08, 1.3), (x + shutter_side * 0.68, side * (depth / 2 + 0.05), z), shutter)
                    paint(panel, srgb(shutter_hex))
                    parts.append(panel)
                sill = box((1.0, 0.22, 0.1), (x, side * (depth / 2 + 0.08), z - 0.66), stone)
                paint(sill, srgb("#efe6d4"))
                parts.append(sill)
        if floor > 0 and rng.random() < 0.6:
            balcony = box((2.2, 0.9, 0.12), (0, -(depth / 2 + 0.45), floor * floor_height + 0.95), stone)
            paint(balcony, srgb("#e6d9bf"))
            parts.append(balcony)
            parts.append(box((2.2, 0.05, 0.6), (0, -(depth / 2 + 0.88), floor * floor_height + 1.3), iron))
    return join(name, parts)


def lighthouse():
    parts = []
    keeper = box((5.0, 4.0, 3.2), (0, 2.2, 1.6), plaster)
    paint(keeper, srgb("#f4efe6"))
    parts.append(keeper)
    keeper_roof = box((5.4, 4.4, 0.3), (0, 2.2, 3.35), roof_tiles)
    paint(keeper_roof, srgb("#c4582f"))
    parts.append(keeper_roof)
    base = cylinder(2.4, 1.2, (0, 0, 0.6), stone, segments=20)
    paint(base, srgb("#cdb894"), jitter=0.05)
    parts.append(base)
    bands = 6
    tower_height = 13.0
    for band in range(bands):
        z0 = 1.2 + band * tower_height / bands
        r0 = 2.0 - 0.5 * band / bands
        r1 = 2.0 - 0.5 * (band + 1) / bands
        parts.append(cylinder(r0, tower_height / bands, (0, 0, z0 + tower_height / bands / 2), lighthouse_red if band % 2 else lighthouse_white, segments=24, radius_top=r1))
    top = 1.2 + tower_height
    parts.append(cylinder(2.1, 0.3, (0, 0, top + 0.15), iron, segments=24))
    for post in range(16):
        angle = 2 * math.pi * post / 16
        parts.append(box((0.06, 0.06, 0.9), (1.95 * math.cos(angle), 1.95 * math.sin(angle), top + 0.75), iron))
    parts.append(cylinder(1.95, 0.06, (0, 0, top + 1.2), iron, segments=24))
    parts.append(cylinder(1.1, 2.0, (0, 0, top + 1.3), lamp, segments=16))
    parts.append(cylinder(1.3, 1.1, (0, 0, top + 2.8), lighthouse_red, segments=16, radius_top=0.1))
    return join("lighthouse", parts)


def umbrella_pine(seed):
    rng = random.Random(seed)
    parts = []
    trunk_height = 7.5
    lean = rng.uniform(-0.4, 0.4)
    segments = 5
    for index in range(segments):
        t0 = index / segments
        t1 = (index + 1) / segments
        x0 = lean * t0 * t0 * 4
        x1 = lean * t1 * t1 * 4
        length = math.hypot(x1 - x0, trunk_height / segments)
        tilt = math.atan2(x1 - x0, trunk_height / segments)
        part = cylinder(0.42 - 0.12 * t0, length + 0.1, ((x0 + x1) / 2, 0, trunk_height * (t0 + t1) / 2), bark, segments=8, radius_top=0.42 - 0.12 * t1, rotation=(0, tilt, 0))
        paint(part, srgb("#8a5a3a"), jitter=0.08, seed=index)
        parts.append(part)
    top_x = lean * 4
    for puff in range(6):
        angle = rng.uniform(0, 2 * math.pi)
        distance = rng.uniform(0.5, 2.8)
        crown = blob(
            rng.uniform(2.0, 2.8),
            (top_x + math.cos(angle) * distance, math.sin(angle) * distance, trunk_height + rng.uniform(0.4, 1.4)),
            foliage,
            scale=(1.25, 1.25, 0.42),
            seed=seed * 10 + puff,
        )
        paint(crown, srgb(rng.choice(("#3f6b2c", "#4b7a32", "#365f27"))), jitter=0.12, seed=puff)
        parts.append(crown)
    return join(f"umbrella_pine_{seed}", parts, smooth=True)


def cypress(seed):
    rng = random.Random(seed)
    parts = []
    trunk = cylinder(0.22, 1.2, (0, 0, 0.6), bark, segments=6)
    paint(trunk, srgb("#6e4a30"))
    parts.append(trunk)
    height = rng.uniform(8.5, 10.5)
    crown = blob(1.0, (0, 0, 0), foliage, scale=(1.0, 1.0, 1.0), subdivisions=3, roughness=0.18, seed=seed)
    for vert in crown.data.vertices:
        t = (vert.co.z + 1) / 2
        width = 1.15 * max(0.0, math.sin(math.pi * min(1.0, t * 1.05))) ** 0.8 + 0.05
        vert.co.x *= width
        vert.co.y *= width
        vert.co.z = 1.0 + t * height
    paint(crown, srgb("#2c4f24"), jitter=0.15, seed=seed)
    parts.append(crown)
    return join(f"cypress_{seed}", parts, smooth=True)


def palm(seed):
    rng = random.Random(seed)
    parts = []
    height = rng.uniform(7, 9)
    bend = rng.uniform(1.2, 2.4)
    segments = 9
    top = Vector((0, 0, 0))
    for index in range(segments):
        t0 = index / segments
        t1 = (index + 1) / segments
        p0 = Vector((bend * t0 * t0, 0, height * t0))
        p1 = Vector((bend * t1 * t1, 0, height * t1))
        direction = p1 - p0
        tilt = math.atan2(direction.x, direction.z)
        ring = cylinder(0.32 - 0.08 * t0, direction.length + 0.05, (p0 + p1) / 2, bark, segments=8, radius_top=0.27 - 0.08 * t0, rotation=(0, tilt, 0))
        paint(ring, srgb("#9a7650" if index % 2 else "#86653f"), jitter=0.05, seed=index)
        parts.append(ring)
        top = p1
    for frond in range(9):
        angle = 2 * math.pi * frond / 9 + rng.uniform(-0.15, 0.15)
        droop = rng.uniform(0.35, 0.75)
        bm = bmesh.new()
        leaf_segments = 6
        length = rng.uniform(3.4, 4.2)
        previous = None
        for step in range(leaf_segments + 1):
            t = step / leaf_segments
            reach = length * t
            drop = droop * length * t * t
            half_width = 0.65 * math.sin(math.pi * min(1.0, t * 1.2 + 0.05))
            centre = Vector((reach, 0, -drop + 0.4 * t))
            row = (bm.verts.new(centre + Vector((0, -half_width, -0.12 * half_width))), bm.verts.new(centre + Vector((0, 0, 0.05))), bm.verts.new(centre + Vector((0, half_width, -0.12 * half_width))))
            if previous:
                bm.faces.new((previous[0], previous[1], row[1], row[0]))
                bm.faces.new((previous[1], previous[2], row[2], row[1]))
            previous = row
        bmesh.ops.rotate(bm, cent=Vector((0, 0, 0)), matrix=Matrix.Rotation(angle, 3, "Z"), verts=bm.verts)
        bmesh.ops.translate(bm, vec=top, verts=bm.verts)
        leaf = from_bmesh("part", bm, foliage)
        paint(leaf, srgb(rng.choice(("#4f8a2e", "#5a9634", "#467c29"))), jitter=0.08, seed=frond)
        parts.append(leaf)
    return join(f"palm_{seed}", parts)


def bougainvillea(seed, scale=1.0):
    rng = random.Random(seed)
    parts = []
    for clump in range(7):
        angle = rng.uniform(0, 2 * math.pi)
        distance = rng.uniform(0, 0.9) * scale
        is_flower = clump % 3 != 0
        part = blob(
            rng.uniform(0.55, 0.85) * scale,
            (math.cos(angle) * distance, math.sin(angle) * distance, rng.uniform(0.5, 1.2) * scale),
            flowers if is_flower else foliage,
            seed=seed * 7 + clump,
            roughness=0.35,
        )
        paint(part, srgb(rng.choice(("#e0338f", "#f04aa0", "#c92a7d")) if is_flower else "#3f7a2a"), jitter=0.15, seed=clump)
        parts.append(part)
    return join(f"bougainvillea_{seed}", parts, smooth=True)


def shrub(seed):
    """Low Mediterranean scrub: a few dark, rounded clumps hugging the ground."""
    rng = random.Random(seed)
    parts = []
    for clump in range(4):
        angle = rng.uniform(0, 2 * math.pi)
        distance = rng.uniform(0, 0.9)
        part = blob(
            rng.uniform(0.7, 1.1),
            (math.cos(angle) * distance, math.sin(angle) * distance, rng.uniform(0.35, 0.6)),
            foliage,
            scale=(1.0, 1.0, 0.7),
            seed=seed * 5 + clump,
            roughness=0.3,
        )
        paint(part, srgb(rng.choice(("#55702f", "#4a6629", "#667a35", "#5d6e33"))), jitter=0.12, seed=clump)
        parts.append(part)
    return join(f"shrub_{seed}", parts, smooth=True)


def flower_pot():
    parts = [lathe([(0.0, 0.0), (0.45, 0.0), (0.62, 0.9), (0.72, 0.95), (0.72, 1.05), (0.0, 1.05)], 14, mat=terracotta)]
    for clump in range(5):
        angle = 2 * math.pi * clump / 5
        part = blob(0.38, (0.25 * math.cos(angle), 0.25 * math.sin(angle), 1.3), flowers if clump % 2 else foliage, seed=clump, roughness=0.3)
        paint(part, srgb("#ef4a9c" if clump % 2 else "#467f2c"), jitter=0.15, seed=clump)
        parts.append(part)
    return join("flower_pot", parts)


def chevron_sign(name, pointing):
    """A corner board on two posts; `pointing` is 1 for chevrons pointing right as seen from the front, -1 for left."""
    parts = []
    for side in (-1, 1):
        parts.append(box((0.12, 0.12, 2.2), (side * 0.9, 0.1, 1.1), iron))
    parts.append(box((2.4, 0.12, 0.9), (0, 0, 1.75), sign_black, bevel=0.03))
    parts.append(box((2.25, 0.05, 0.78), (0, -0.07, 1.75), sign_yellow))
    for index in range(3):
        x = -0.55 + index * 0.55
        for flip in (-1, 1):
            tilt = flip * pointing * math.radians(42)
            parts.append(box((0.42, 0.04, 0.14), (pointing * (x + 0.12), -0.11, 1.75 + flip * 0.15), sign_black, rotation=(0, tilt, 0)))
    return join(name, parts)


def sea_stack(name, height, seed):
    parts = [blob(1.0, (0, 0, 0), rock, subdivisions=3, roughness=0.3, seed=seed)]
    stack = parts[0]
    for vert in stack.data.vertices:
        t = (vert.co.z + 1) / 2
        taper = 1.0 - 0.45 * t + 0.15 * noise.noise(vert.co * 3 + Vector((seed, 0, 0)))
        vert.co.x *= 3.2 * taper
        vert.co.y *= 2.6 * taper
        vert.co.z = t * height - 4
    paint(stack, srgb("#c9b38f"), jitter=0.12, seed=seed)
    return join(name, parts, smooth=True)


def sailboat():
    parts = []
    hull = blob(1.0, (0, 0, 0.4), hull_white, scale=(1.2, 4.0, 0.7), subdivisions=2, roughness=0.02)
    for vert in hull.data.vertices:
        if vert.co.z > 0.4:
            vert.co.z = 0.4 + (vert.co.z - 0.4) * 0.3
    parts.append(hull)
    parts.append(box((2.3, 7.6, 0.12), (0, 0, 0.12), hull_blue))
    parts.append(cylinder(0.08, 9.0, (0, -0.4, 5.0), iron, segments=6))
    bm = bmesh.new()
    corners = [bm.verts.new(co) for co in ((0, -0.3, 1.2), (0, -0.3, 9.2), (0, 3.2, 1.3))]
    bm.faces.new(corners)
    parts.append(from_bmesh("part", bm, sail))
    bm = bmesh.new()
    corners = [bm.verts.new(co) for co in ((0, -0.6, 1.2), (0, -0.6, 8.6), (0, -3.6, 1.0))]
    bm.faces.new(corners)
    parts.append(from_bmesh("part", bm, sail))
    return join("sailboat", parts, smooth=False)


stone_wall()
balustrade()
house("house_tall", 6.0, 5.5, 3, "#f3e3c3", "#2f6f8f", 1)
house("house_wide", 9.0, 6.5, 2, "#eab676", "#3f7d4a", 2)
house("house_small", 5.0, 5.0, 2, "#f2b48a", "#2f6f8f", 3)
house("house_white", 7.0, 6.0, 2, "#f7f1e6", "#8a3b2b", 4)
lighthouse()
for pine_seed in (1, 2):
    umbrella_pine(pine_seed)
for cypress_seed in (1, 2):
    cypress(cypress_seed)
for palm_seed in (1, 2):
    palm(palm_seed)
bougainvillea(1)
shrub(1)
shrub(2)
flower_pot()
chevron_sign("chevron_sign_right", 1)
chevron_sign("chevron_sign_left", -1)
sea_stack("sea_stack_tall", 22, 1)
sea_stack("sea_stack_low", 12, 2)
sailboat()

# ---------------------------------------------------------------- export

bpy.ops.object.select_all(action="DESELECT")
for obj in props:
    obj.select_set(True)
bpy.ops.export_scene.gltf(
    filepath=glb_path,
    export_format="GLB",
    use_selection=True,
    export_apply=True,
    export_yup=True,
    export_vertex_color="ACTIVE",
    export_materials="EXPORT",
)
print("EXPORTED", glb_path, len(props), "props")

# ---------------------------------------------------------------- preview contact sheet

if preview_path:
    columns = 6
    spacing = 16
    for index, obj in enumerate(props):
        obj.location = ((index % columns) * spacing, -(index // columns) * spacing * 1.2, 0)
        obj.rotation_euler = (0, 0, math.radians(-25))
    rows = math.ceil(len(props) / columns)

    bpy.ops.mesh.primitive_plane_add(size=400, location=(40, -20, 0))
    ground_plane = bpy.context.object
    ground_plane.data.materials.append(material("ground", srgb("#d8c9a8"), roughness=1))

    world = bpy.data.worlds.new("sky")
    scene.world = world
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs["Color"].default_value = (*srgb("#9fd0f5"), 1)
    world.node_tree.nodes["Background"].inputs["Strength"].default_value = 0.8

    bpy.ops.object.light_add(type="SUN", rotation=(math.radians(50), math.radians(10), math.radians(-30)))
    bpy.context.object.data.energy = 4.0
    bpy.context.object.data.color = (1.0, 0.95, 0.86)

    centre = Vector(((columns - 1) * spacing / 2, -(rows - 1) * spacing * 0.6, 4))
    bpy.ops.object.camera_add(location=centre + Vector((0, -95, 70)))
    camera = bpy.context.object
    camera.data.lens = 38
    camera.rotation_euler = (centre - camera.location).to_track_quat("-Z", "Y").to_euler()
    scene.camera = camera
    scene.render.resolution_x = 1600
    scene.render.resolution_y = 1000
    scene.view_settings.view_transform = "AgX"
    scene.view_settings.look = "AgX - Punchy"
    scene.render.engine = "BLENDER_EEVEE"
    scene.render.filepath = preview_path
    bpy.ops.render.render(write_still=True)
    print("PREVIEW", preview_path)
