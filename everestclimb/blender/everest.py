"""Renders a scene saved by the game's Blender export page with Cycles.

    blender -b -P everest.py -- everest-summit.glb
    blender -b -P everest.py -- everest-summit.glb --samples 64 --scale 50
    blender -b -P everest.py -- everest-summit.glb --seconds 4 --no-render

Writes a PNG and a .blend beside the .glb. Open the .blend to change the light,
camera or materials by hand. With --seconds it makes a moving shot: numbered
frames in a folder, and a second scene called "Make MP4" that joins them. Needs Blender 4.2 or later.
"""
import argparse
import json
import math
import struct
import sys
import time
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector

parser = argparse.ArgumentParser(prog="everest.py")
parser.add_argument("scene", type=Path, help=".glb file from the export page")
parser.add_argument("--output", type=Path, help="PNG to write")
parser.add_argument("--samples", type=int, default=256)
parser.add_argument("--scale", type=int, default=100, help="percent of 1080 x 1920")
parser.add_argument("--device", default="auto", choices=["auto", "OPTIX", "CUDA", "METAL", "HIP", "ONEAPI", "CPU"])
parser.add_argument("--exposure", type=float, default=0, help="stops brighter or darker")
parser.add_argument("--fstop", type=float, default=2.8, help="lower blurs the background more")
parser.add_argument("--sun", type=float, help="sun height in degrees, instead of the game's")
parser.add_argument("--seconds", type=float, default=0, help="make a moving shot this long, at 24 fps")
parser.add_argument("--no-render", action="store_true", help="only write the .blend")
args = parser.parse_args(sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else sys.argv[1:])
if bpy.app.version < (4, 2):
    sys.exit("This script needs Blender 4.2 or later.")
if not args.scene.is_file():
    sys.exit(f"There is no file at {args.scene}")
args.scene = args.scene.resolve()
output = (args.output or args.scene.with_name(args.scene.stem + ("-shot" if args.seconds else "") + ".png")).resolve()


# ---- Reading the file ----
# The file is read here rather than with Blender's importer, which would drop
# the extra textures and per-vertex data the materials below rely on.
raw = args.scene.read_bytes()
magic, _, _, size, _ = struct.unpack_from("<5I", raw)
if magic != 0x46546C67:
    sys.exit("That is not a .glb file.")
gltf = json.loads(raw[20:20 + size])
info = gltf.get("extras", {})
if info.get("everest") != 1:
    sys.exit("That file was not saved by the Everest export page.")
start = 28 + size
WIDTH = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4}


def read(index):
    a = gltf["accessors"][index]
    n = WIDTH[a["type"]]
    data = np.frombuffer(raw, "<u4" if a["componentType"] == 5125 else "<f4",
                         a["count"] * n, start + gltf["bufferViews"][a["bufferView"]]["byteOffset"])
    return data.reshape(-1, n) if n > 1 else data


def zup(v):
    """glTF is y up, Blender is z up."""
    v = np.asarray(v, "f4")
    return np.stack([v[..., 0], -v[..., 2], v[..., 1]], -1)


bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
images = {}
folder = args.scene.with_name(args.scene.stem + "-textures")
folder.mkdir(exist_ok=True)
for entry in gltf["images"]:
    v = gltf["bufferViews"][entry["bufferView"]]
    path = folder / (entry["name"] + "." + entry["mimeType"].split("/")[1])
    path.write_bytes(raw[start + v["byteOffset"]:start + v["byteOffset"] + v["byteLength"]])
    images[entry["name"]] = bpy.data.images.load(str(path))
    if entry["name"] != "satellite":
        images[entry["name"]].colorspace_settings.name = "Non-Color"


# ---- Shader nodes ----
class Nodes:
    """Builds a node tree from nested calls instead of wires."""

    def __init__(self, tree):
        self.tree = tree
        tree.nodes.clear()

    def put(self, socket, value):
        if isinstance(value, bpy.types.NodeSocket):
            self.tree.links.new(value, socket)
        elif value is not None:
            if socket.type == "RGBA" and len(value) == 3:
                value = (*value, 1)
            socket.default_value = value

    def node(self, kind, out=0, settings=None, **inputs):
        n = self.tree.nodes.new("ShaderNode" + kind)
        for k, v in (settings or {}).items():
            setattr(n, k, v)
        for k, v in inputs.items():
            k = k.replace("_", " ")
            self.put(n.inputs[int(k[1:])] if k[0] == "i" and k[1:].isdigit() else n.inputs[k], v)
        return n.outputs[out]

    def math(self, op, a, b=None, c=None, clamp=False):
        n = self.tree.nodes.new("ShaderNodeMath")
        n.operation, n.use_clamp = op, clamp
        for i, v in enumerate((a, b, c)):
            if v is not None:
                self.put(n.inputs[i], v)
        return n.outputs[0]

    def add(self, *v):
        out = v[0]
        for x in v[1:]:
            out = self.math("ADD", out, x)
        return out

    def mul(self, *v):
        out = v[0]
        for x in v[1:]:
            out = self.math("MULTIPLY", out, x)
        return out

    def sub(self, a, b):
        return self.math("SUBTRACT", a, b)

    def step(self, lo, hi, x, a=0.0, b=1.0):
        return self.node("MapRange", settings={"interpolation_type": "SMOOTHSTEP"},
                         Value=x, From_Min=lo, From_Max=hi, To_Min=a, To_Max=b)

    def vec(self, x, y, z=0.0):
        return self.node("CombineXYZ", X=x, Y=y, Z=z)

    def split(self, v, color=False):
        n = self.tree.nodes.new("ShaderNodeSeparateColor" if color else "ShaderNodeSeparateXYZ")
        self.put(n.inputs[0], v)
        return n.outputs

    def scale(self, v, s):
        n = self.tree.nodes.new("ShaderNodeVectorMath")
        n.operation = "SCALE"
        self.put(n.inputs[0], v)
        self.put(n.inputs["Scale"], s)
        return n.outputs[0]

    def mix(self, t, a, b, blend="MIX"):
        n = self.tree.nodes.new("ShaderNodeMix")
        n.data_type, n.blend_type = "RGBA", blend
        color = [s for s in n.inputs if s.type == "RGBA"]
        self.put(n.inputs[0], t)
        self.put(color[0], a)
        self.put(color[1], b)
        return next(s for s in n.outputs if s.type == "RGBA")

    def lerp(self, t, a, b):
        return self.add(self.mul(a, self.sub(1.0, t)), self.mul(b, t))

    def noise(self, v, scale, detail=4.0, rough=.55):
        return self.node("TexNoise", Vector=v, Scale=scale, Detail=detail, Roughness=rough)

    def image(self, name, v, box=False):
        return self.node("TexImage", settings={"image": images[name], "projection": "BOX" if box else "FLAT",
                                               **({"projection_blend": .3} if box else {})}, Vector=v)

    def bump(self, height, distance, strength=1.0, normal=None):
        return self.node("Bump", Height=height, Distance=distance, Strength=strength, Normal=normal)

    def attribute(self, name, out=2):
        return self.node("Attribute", out, {"attribute_name": name})


def material(name, build):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    n = Nodes(m.node_tree)
    n.put(n.tree.nodes.new("ShaderNodeOutputMaterial").inputs[0], build(n))
    return m


AIR = (.30, .46, .74)


def haze(n, shader, amount=1.0):
    """Air between the camera and the surface. Thicker down in the valleys."""
    camera = n.tree.nodes.new("ShaderNodeCameraData").outputs["View Distance"]
    drop = n.sub(info["camera"]["position"][1], n.split(n.node("NewGeometry"))[2])
    thick = n.add(.00003, n.mul(n.step(150.0, 2600.0, drop), .00011))
    veil = n.sub(1.0, n.math("EXPONENT", n.mul(camera, thick, -amount)))
    glow = n.node("Emission", Color=AIR, Strength=.4)
    return n.node("MixShader", i0=veil, i1=shader, i2=glow)


def ground(icy):
    """Snow, bare rock and glacier ice, chosen by slope as the game does."""
    def build(n):
        p = n.node("NewGeometry")
        x, y, z = n.split(p)
        up = n.split(n.node("NewGeometry", "Normal"))[2]
        flat = n.vec(n.mul(n.add(x, n.mul(z, .23)), .21), n.mul(n.add(y, n.mul(z, .39)), .21))
        turned = n.node("Mapping", Vector=flat, Rotation=(0, 0, .65), Scale=(4.7, 4.7, 4.7))
        patch = n.noise(p, .13, 3.0)
        crust = n.split(n.image("relief", flat), True)[0]
        grain = n.split(n.image("relief", turned), True)[0]
        tone = n.split(n.image("snow", flat), True)[2]
        stone_at, ice_at = n.scale(p, .155), n.scale(p, .112)
        stone = n.split(n.image("rock", stone_at, True), True)[2]
        stone_h = n.split(n.image("relief", stone_at, True), True)[1]
        ice_h = n.split(n.image("relief", ice_at, True), True)[2]
        cover = n.step(.42, .72, n.add(up, n.mul(n.sub(patch, .5), .35), n.mul(n.sub(stone, .5), .25)))

        # Light travels a few centimetres through snow before it comes out.
        # That softens every edge and leaves the shadows blue.
        shade = n.lerp(.35, 1.0, n.math("MULTIPLY", tone, 1.15, clamp=True))
        fine = n.bump(n.noise(p, 420.0, 2.0), .0012, .55)
        fine = n.bump(grain, .003, .7, fine)
        fine = n.bump(crust, .011, .8, fine)
        powder = n.node("BsdfPrincipled", Base_Color=n.mix(shade, (.74, .80, .88), (.93, .95, .97)), Roughness=.62,
                        IOR=1.31, Specular_IOR_Level=.35, Subsurface_Weight=.75, Subsurface_Radius=(1.0, 1.25, 1.6),
                        Subsurface_Scale=.018, Normal=fine)
        # Loose crystals: a few tiny mirrors, each facing its own way.
        cells = n.node("TexVoronoi", 1, Vector=p, Scale=520.0)
        near = n.step(1.0, 9.0, n.tree.nodes.new("ShaderNodeCameraData").outputs["View Distance"], 1.0, 0.0)
        facing = n.tree.nodes.new("ShaderNodeVectorMath")
        facing.operation = "MULTIPLY_ADD"
        n.put(facing.inputs[0], cells)
        facing.inputs[1].default_value, facing.inputs[2].default_value = (1.6, 1.6, .4), (-.8, -.8, .6)
        spark = n.node("BsdfAnisotropic", Color=(1, 1, 1), Roughness=.12,
                       Normal=n.node("VectorMath", settings={"operation": "NORMALIZE"}, i0=facing.outputs[0]))
        powder = n.node("MixShader", i0=n.mul(near, n.step(.80, .90, n.split(cells, True)[0]), .10), i1=powder, i2=spark)

        rock_bump = n.bump(stone_h, .09, 1.0, n.bump(n.noise(p, 38.0, 8.0, .65), .012, .6))
        strata = n.noise(n.node("Mapping", Vector=p, Scale=(.25, .25, 2.6)), 1.1, 5.0)
        rock_color = n.mix(n.step(.25, .8, stone), (.035, .034, .036), (.20, .175, .15))
        rock_color = n.mix(n.step(.42, .6, strata), rock_color, (.24, .19, .125), "MIX") if not icy else rock_color
        rock = n.node("BsdfPrincipled", Base_Color=rock_color, Roughness=.86, Normal=rock_bump)
        body = rock
        if icy:
            # Dense glacier ice absorbs red first, so thick ice glows blue.
            rime = n.step(.46, .86, n.add(n.noise(p, 1.7, 6.0), n.mul(n.sub(ice_h, .5), .5)))
            body = n.node("BsdfPrincipled", Base_Color=n.mix(rime, (.20, .52, .70), (.74, .85, .92)),
                          Roughness=n.lerp(rime, .16, .55), IOR=1.31, Subsurface_Weight=1.0,
                          Subsurface_Radius=(.12, .45, .80), Subsurface_Scale=.45,
                          Normal=n.bump(ice_h, .10, 1.0, n.bump(n.noise(p, 14.0, 7.0, .6), .02, .6)))
        return haze(n, n.node("MixShader", i0=cover, i1=body, i2=powder))
    return build


def ridges(n):
    """Peaks kilometres away, with snow and rock read from satellite photos."""
    p = n.node("NewGeometry")
    photo = n.image("satellite", n.attribute("uv", 1))
    light = n.split(photo, True)[2]
    folds = n.noise(p, .012, 9.0, .62)
    # Avalanche runnels and rock ribs both follow the fall line.
    gully = n.noise(n.node("Mapping", Vector=p, Scale=(1, 1, .10)), .045, 6.0, .55)
    broad = n.noise(n.node("Mapping", Vector=p, Scale=(1, 1, .16)), .016, 3.0, .45)
    up = n.split(n.node("NewGeometry", "Normal"))[2]
    cover = n.step(.60, .74, n.add(up, n.mul(n.sub(light, .5), .4), n.mul(n.sub(gully, .5), .9), n.mul(n.sub(folds, .5), .8)))
    # Snow lies smooth over what the rock beneath leaves broken.
    snow = n.node("BsdfPrincipled", Base_Color=(.86, .89, .93), Roughness=.7, Specular_IOR_Level=.2,
                  Normal=n.bump(broad, 22.0, .7))
    ledges = n.noise(n.node("Mapping", Vector=p, Scale=(.3, .3, 1.6)), .09, 8.0, .65)
    rock = n.node("BsdfPrincipled", Base_Color=n.mix(n.step(.3, .7, ledges), (.040, .038, .042), (.19, .165, .145)),
                  Roughness=.9, Specular_IOR_Level=.2, Normal=n.bump(ledges, 3.0, .9, n.bump(folds, 30.0, .9)))
    shader = n.node("MixShader", i0=cover, i1=rock, i2=snow)
    return haze(n, shader)


def cloth(color, seams=False, crease=1.0):
    """Woven nylon. `color` gets the vertex colour and may return another."""
    def build(n):
        rest = n.attribute("_REST", 1)
        dye = color(n, n.attribute("Color", 0))
        weave = n.split(n.image("weave", n.scale(rest, 3.2), True), True)[0]
        wrinkle = n.noise(rest, 26.0, 5.0, .6)
        normal = n.bump(weave, .0006, .35)
        normal = n.bump(wrinkle, .007 * crease, .8, normal)
        if seams:
            seam = n.math("ABSOLUTE", n.math("SINE", n.mul(n.split(n.attribute("uv", 1))[0], math.pi)))
            pucker = n.noise(n.node("Mapping", Vector=rest, Scale=(1, .22, 1)), 95.0, 3.0)
            stitch = n.step(0.0, .16, seam)
            normal = n.bump(n.add(n.mul(pucker, n.step(.1, .85, seam, 1.0, 0.0)), stitch), .004, .8, normal)
            dye = n.mix(stitch, n.mix(.45, dye, (0, 0, 0)), dye)
        # A little snow dust where the cloth faces up.
        up = n.split(n.node("NewGeometry", "Normal"))[2]
        dust = n.mul(n.step(.55, 1.0, n.add(up, n.mul(n.sub(n.noise(rest, 55.0, 6.0, .7), .5), 1.1))), .6)
        return n.node("BsdfPrincipled", Base_Color=n.mix(dust, dye, (.86, .90, .94)), Roughness=n.lerp(dust, .52, .8),
                      Sheen_Weight=.15, Specular_IOR_Level=.4, Normal=normal)
    return build


def panels(a, b):
    """Panel edges are cut sharp instead of fading between two vertices."""
    axis = Vector(b) - Vector(a)

    def pick(n, c):
        r, g, bl = n.split(c, True)[:3]
        t = n.mul(n.add(*(n.mul(n.sub(v, a[i]), axis[i]) for i, v in enumerate((r, g, bl)))), 1 / axis.length_squared)
        return n.mix(n.math("GREATER_THAN", t, .5), a, b)
    return pick


def plain(rough, metal=0.0, grit=0.0, coat=0.0, **more):
    def build(n):
        rest = n.attribute("_REST", 1)
        worn = n.noise(rest, 85.0, 6.0, .65)
        return n.node("BsdfPrincipled", Base_Color=n.mix(n.mul(worn, .35), n.attribute("Color", 0), (0, 0, 0)), Metallic=metal,
                      Roughness=n.add(rough, n.mul(n.sub(worn, .5), .25)) if grit else rough, Coat_Weight=coat,
                      Normal=n.bump(worn, .0015 * grit, .6) if grit else None, **more)
    return build


def lens_mirror(n):
    return n.node("BsdfPrincipled", Base_Color=(.95, .36, .06), Metallic=1.0, Roughness=.045, Coat_Weight=1.0, Coat_Roughness=.02)


def dyed(entry):
    """Tents, ropes, poles and flags."""
    look = entry["pbrMetallicRoughness"]
    color, flag = look["baseColorFactor"][:3], entry["name"].endswith("flag") and "stamp" in images

    def build(n):
        p = n.node("NewGeometry")
        worn = n.noise(p, 22.0, 6.0, .65)
        shade = n.mix(n.mul(worn, .4), color, tuple(c * .35 for c in color))
        if flag:
            ink = n.step(.35, .75, n.split(n.image("stamp", n.attribute("uv", 1)), True)[0])
            shade = n.mix(ink, n.mix(.6, shade, (.02, .02, .025)), shade)
        normal = n.bump(n.noise(p, 160.0, 4.0), .002, .5)
        shader = n.node("BsdfPrincipled", Base_Color=shade, Metallic=float(look["metallicFactor"]),
                        Roughness=look["roughnessFactor"], Normal=normal)
        if flag:  # Sunlight shows through thin cotton.
            shader = n.node("MixShader", i0=.4, i1=shader, i2=n.node("BsdfTranslucent", Color=shade, Normal=normal))
        return shader
    return build


own = lambda n, c: c
looks = {
    "snow": ground(False), "ice": ground(True), "crevasse": ground(True), "range": ridges,
    "climber skin": plain(.5, Subsurface_Weight=.2, Subsurface_Scale=.004),
    "climber shell": cloth(panels((.0137, .0194, .0273), (.6867, .0648, .0103)), seams=True),
    "climber trousers": cloth(panels((.0070, .0091, .0123), (.0242, .0343, .0513))),
    "climber rubber": plain(.6, grit=1.0), "climber metal": plain(.34, 1.0, .5), "climber goggles": lens_mirror,
    "climber webbing": cloth(own, crease=.2), "climber helmet": plain(.28, grit=.2, coat=.5),
    "climber wool": cloth(own, crease=.4), "climber lamp": plain(.15, coat=1.0), "climber pack": cloth(own),
}
materials = [material(m["name"], looks[m["name"]] if m["name"] in looks else dyed(m)) for m in gltf["materials"]]


# ---- Meshes ----
flags = []
for entry in gltf["meshes"]:
    part = entry["primitives"][0]
    data = {k: read(v) for k, v in part["attributes"].items()}
    # The rock scans hold a few triangles that use one vertex twice. Blender
    # crashes on those when it stores the normals.
    faces = read(part["indices"]).reshape(-1, 3)
    faces = faces[(faces != np.roll(faces, 1, 1)).all(1)].ravel()
    mesh = bpy.data.meshes.new(entry["name"])
    mesh.vertices.add(len(data["POSITION"]))
    mesh.vertices.foreach_set("co", zup(data["POSITION"]).ravel())
    mesh.loops.add(len(faces))
    mesh.loops.foreach_set("vertex_index", faces.astype("i4"))
    mesh.polygons.add(len(faces) // 3)
    mesh.polygons.foreach_set("loop_start", np.arange(0, len(faces), 3, dtype="i4"))
    mesh.update(calc_edges=True)
    mesh.shade_smooth()
    for key, value in data.items():
        if key == "TEXCOORD_0":
            value = np.column_stack([value, np.zeros(len(value), "f4")])
            mesh.attributes.new("uv", "FLOAT_VECTOR", "POINT").data.foreach_set("vector", value.ravel())
        elif key == "COLOR_0":
            mesh.attributes.new("Color", "FLOAT_COLOR", "POINT").data.foreach_set("color", value.ravel())
        elif key == "_REST":
            mesh.attributes.new(key, "FLOAT_VECTOR", "POINT").data.foreach_set("vector", value.ravel())
        elif key.startswith("_"):
            mesh.attributes.new(key, "FLOAT", "POINT").data.foreach_set("value", value)
    if "NORMAL" in data and not (args.seconds and entry["name"] == "prayer flag"):
        mesh.normals_split_custom_set_from_vertices(zup(data["NORMAL"]))
    mesh.materials.append(materials[part["material"]])
    thing = bpy.data.objects.new(entry["name"], mesh)
    scene.collection.objects.link(thing)
    if entry["name"] == "prayer flag":
        flags.append((thing, data["TEXCOORD_0"]))


# ---- Camera ----
shot = info["camera"]
eye, ahead, climber = (Vector(zup(v).tolist()) for v in (shot["position"], shot["forward"], info["climber"]))
camera = bpy.data.cameras.new("camera")
camera.sensor_fit, camera.sensor_height = "VERTICAL", 36
camera.lens = 18 / math.tan(shot["fov"] / 2)
camera.clip_start, camera.clip_end = .05, 100000
camera.dof.use_dof = True
camera.dof.focus_distance = (climber + Vector((0, 0, .6)) - eye).dot(ahead) - .12
camera.dof.aperture_fstop = args.fstop
scene.camera = bpy.data.objects.new("camera", camera)
scene.camera.location = eye
scene.camera.rotation_euler = ahead.to_track_quat("-Z", "Y").to_euler()
scene.collection.objects.link(scene.camera)

rng = np.random.default_rng(8)
SHAPE = np.array([[1, 0, 0], [0, 1, 0], [-1, 0, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]], "f4")
SIDES = np.array([[0, 1, 4], [1, 2, 4], [2, 3, 4], [3, 0, 4], [1, 0, 5], [2, 1, 5], [3, 2, 5], [0, 3, 5]])
flake = material("flake", lambda n: n.node("MixShader", i0=.5, i1=n.node("BsdfDiffuse", Color=(.95, .97, 1)),
                                           i2=n.node("BsdfTranslucent", Color=(.95, .97, 1))))


def blown_snow(centre, size=1.0):
    """One mesh of tiny crystals around the given points."""
    count = len(centre)
    corners = centre[:, None] + SHAPE * (size * rng.uniform(.0006, .0021, (count, 1, 1)) * rng.uniform(.5, 1, (count, 6, 1)))
    mesh = bpy.data.meshes.new("blown snow")
    mesh.from_pydata(corners.reshape(-1, 3).tolist(), [], (np.arange(count)[:, None, None] * 6 + SIDES).reshape(-1, 3).tolist())
    mesh.materials.append(flake)
    thing = bpy.data.objects.new("blown snow", mesh)
    scene.collection.objects.link(thing)
    return thing


side = ahead.cross(Vector((0, 0, 1))).normalized()
if not args.seconds:
    # Fill just the view between the lens and the climber.
    count = 2600
    reach = rng.uniform(.5, 9, count)
    spread = math.tan(shot["fov"] / 2) * reach * 1.1
    over = side.cross(ahead)
    blown_snow(np.array(eye) + np.outer(reach, ahead) + np.outer(spread * rng.uniform(-.6, .6, count), side)
               + np.outer(spread * rng.uniform(-1, 1, count), over))


# ---- Movement ----
FPS = 24
last = max(2, round(args.seconds * FPS))


def move():
    """The camera drifts round the climber while wind works the flags and snow.

    Every frame gets its own key, one extra at each end for motion blur, so
    the file needs no drivers or simulation.
    """
    bpy.context.preferences.edit.keyframe_new_interpolation_type = "LINEAR"
    scene.frame_start, scene.frame_end = 1, last
    scene.render.fps = FPS
    rig, chest = scene.camera, climber + Vector((0, 0, .6))
    aim = eye + ahead * (chest - eye).dot(ahead)
    arm = eye - climber
    rig.rotation_mode = "QUATERNION"

    # A wave that runs down each flag is two still shapes, a quarter turn
    # apart, traded against each other. A second one adds the flicking hem.
    for k, (thing, uv) in enumerate(flags):
        mesh = thing.data
        rest = np.empty(len(mesh.vertices) * 3, "f4")
        mesh.vertices.foreach_get("co", rest)
        rest = rest.reshape(-1, 3)
        thing.shape_key_add(name="rest")
        u, v = uv[:, 0], uv[:, 1]
        thing["speeds"] = [rng.uniform(5.5, 7.5), rng.uniform(11, 15)]
        thing["starts"] = [k * .7, k * 1.9]
        for j, (size, across, along) in enumerate(((.060, 2.2, 3.6), (.020, 6.0, 8.0))):
            for name, wave in (("sin", np.sin), ("cos", np.cos)):
                swing = size * v ** 1.3 * wave(across * u + along * v)
                key = thing.shape_key_add(name=f"{name} {j}")
                key.slider_min, key.slider_max = -1, 1
                key.data.foreach_set("co", (rest + np.outer(swing, (.15, 1, .35))).astype("f4").ravel())

    # Snow comes in three sheets at different speeds. Each starts far enough
    # upwind to keep the view full until the end.
    wind = (side + Vector((0, 0, -.10)) + ahead * .25).normalized()
    sheets = []
    for speed in (.9, 1.6, 2.6):
        run = speed * args.seconds
        count = round(900 * (9 + run))
        along, depth, up = rng.uniform(-4.5 - run, 4.5, count), .6 + 9 * rng.random(count) ** 1.7, rng.uniform(-2.5, 4, count)
        level = Vector((ahead.x, ahead.y, 0)).normalized()
        sheets.append((speed, blown_snow(np.array(eye) + np.outer(along, wind) + np.outer(depth, level) + np.outer(up, (0, 0, 1)), 2.4)))

    for frame in range(0, last + 2):
        t, part = (frame - 1) / FPS, (frame - 1) / (last - 1)
        angle = math.radians(11) * (part - .7)
        turned = Vector((arm.x * math.cos(angle) - arm.y * math.sin(angle), arm.x * math.sin(angle) + arm.y * math.cos(angle), arm.z))
        # Closer by a tenth, with the slight sway of a held camera.
        sway = Vector((math.sin(1.9 * t) + .5 * math.sin(4.3 * t + 1), math.sin(2.3 * t + 2), math.sin(2.7 * t + .5) + .4 * math.sin(5.1 * t)))
        rig.location = climber + turned * (1.04 - .10 * part) + sway * .005
        look = aim + sway.zxy * .006 - rig.location
        rig.rotation_quaternion = look.to_track_quat("-Z", "Y")
        camera.dof.focus_distance = (chest - rig.location).dot(look.normalized()) - .12
        rig.keyframe_insert("location", frame=frame)
        rig.keyframe_insert("rotation_quaternion", frame=frame)
        camera.dof.keyframe_insert("focus_distance", frame=frame)
        for thing, _ in flags:
            keys = thing.data.shape_keys.key_blocks
            gust = .85 + .25 * math.sin(1.3 * t + thing["starts"][0] * .3)
            for j in (0, 1):
                turn = thing["speeds"][j] * t + thing["starts"][j]
                keys[f"sin {j}"].value, keys[f"cos {j}"].value = gust * math.cos(turn) * .9, -gust * math.sin(turn) * .9
                keys[f"sin {j}"].keyframe_insert("value", frame=frame)
                keys[f"cos {j}"].keyframe_insert("value", frame=frame)
        for k, (speed, thing) in enumerate(sheets):
            thing.location = wind * speed * t + Vector((0, 0, .05 * math.sin(2.1 * t + 2 * k)))
            thing.keyframe_insert("location", frame=frame)
    scene.frame_set(1)


if args.seconds:
    move()


# ---- Light ----
# A physical sky at the climber's real altitude, with the sun where the game
# has it. Thin air up here means a dark sky and a hard sun. The lamp stands in
# for the sky model's own sun disc, whose strength and colour were measured at
# this altitude. LEVEL brings daylight down to a normal exposure.
LEVEL = .05
sun = Vector(zup(info["sun"]).tolist())
height = math.radians(args.sun) if args.sun is not None else math.asin(max(-1, min(1, sun.z)))
bearing = math.atan2(sun.x, sun.y)
world = scene.world = bpy.data.worlds.new("sky")
world.use_nodes = True
n = Nodes(world.node_tree)
x, y, z = n.split(n.node("TexCoord", "Generated"))
sky = n.tree.nodes.new("ShaderNodeTexSky")
kinds = [k.identifier for k in sky.bl_rna.properties["sky_type"].enum_items]
sky.sky_type = next(k for k in ("MULTIPLE_SCATTERING", "NISHITA") if k in kinds)
sky.sun_elevation, sky.sun_rotation = height, bearing
sky.sun_disc, sky.altitude = False, info["altitude"]
n.put(sky.inputs[0], n.vec(x, y, n.math("MAXIMUM", z, .004)))
# High cirrus, stretched by the wind and brighter toward the sun.
plane = n.math("DIVIDE", 1.0, n.math("MAXIMUM", n.add(z, .12), .05))
drift = n.vec(n.mul(x, plane, .55), n.mul(y, plane, 1.7))
wisps = n.noise(drift, 1.3, 9.0, .62)
veil = n.mul(n.step(.50, .78, wisps), n.step(.02, .22, z), .55)
color = n.mix(veil, sky.outputs[0], (9.0, 9.4, 10.0))
n.put(n.tree.nodes.new("ShaderNodeOutputWorld").inputs[0], n.node("Background", Color=color, Strength=LEVEL))
lamp = bpy.data.lights.new("sun", "SUN")
lamp.angle = math.radians(.53)
lamp.energy = 160 * LEVEL
lamp.color = (1, .89, .78)
light = bpy.data.objects.new("sun", lamp)
light.rotation_euler = Vector((math.sin(bearing) * math.cos(height), math.cos(bearing) * math.cos(height),
                               math.sin(height))).to_track_quat("Z", "Y").to_euler()
scene.collection.objects.link(light)


# ---- Render settings ----
def pick_device():
    scene.cycles.device = "CPU"
    if args.device == "CPU":
        return "CPU"
    prefs = bpy.context.preferences.addons["cycles"].preferences
    for kind in ["OPTIX", "METAL", "CUDA", "HIP", "ONEAPI"] if args.device == "auto" else [args.device]:
        try:
            prefs.compute_device_type = kind
        except TypeError:
            continue
        prefs.refresh_devices()
        found = [d for d in prefs.devices if d.type == kind]
        if found:
            for d in prefs.devices:
                d.use = d.type == kind
            scene.cycles.device = "GPU"
            return kind + " · " + ", ".join(d.name for d in found)
    if args.device != "auto":
        sys.exit(f"Blender found no {args.device} device. Update the graphics driver or leave out --device.")
    return "CPU"


scene.render.engine = "CYCLES"
print("Rendering on", pick_device(), flush=True)
cycles = scene.cycles
cycles.samples, cycles.use_adaptive_sampling, cycles.adaptive_threshold = args.samples, True, .01
cycles.use_denoising, cycles.denoiser = True, "OPENIMAGEDENOISE"
cycles.max_bounces, cycles.diffuse_bounces, cycles.glossy_bounces = 10, 5, 4
cycles.sample_clamp_indirect = 8
cycles.caustics_reflective = cycles.caustics_refractive = False
scene.render.resolution_x, scene.render.resolution_y = shot["width"], shot["height"]
scene.render.resolution_percentage = args.scale
scene.view_settings.view_transform = "AgX"
scene.view_settings.look = "AgX - Medium High Contrast"
scene.view_settings.exposure = args.exposure
scene.render.image_settings.file_format = "PNG"
scene.render.filepath = str(output)
if args.seconds:
    frames = output.stem + "-frames"
    scene.render.filepath = f"//{frames}/"
    scene.render.use_motion_blur, scene.render.motion_blur_shutter = True, .25
    scene.render.use_persistent_data = True       # keep the mountain loaded between frames
    scene.render.use_overwrite = False            # a stopped render picks up where it left off
    cycles.use_animated_seed = True

    # A second scene joins the finished frames into a video.
    movie = bpy.data.scenes.new("Make MP4")
    movie.frame_start, movie.frame_end, movie.render.fps = 1, last, FPS
    # Video needs an even number of pixels each way.
    movie.render.resolution_x, movie.render.resolution_y = (int(shot[k] * args.scale / 200) * 2 for k in ("width", "height"))
    movie.view_settings.view_transform = "Standard"
    if hasattr(movie.render.image_settings, "media_type"):
        movie.render.image_settings.media_type = "VIDEO"
    movie.render.image_settings.file_format = "FFMPEG"
    movie.render.ffmpeg.format, movie.render.ffmpeg.codec = "MPEG4", "H264"
    movie.render.ffmpeg.constant_rate_factor = "HIGH"
    movie.render.filepath = f"//{output.stem}.mp4"
    movie.render.use_file_extension = False
    editor = movie.sequence_editor_create()
    strips = editor.strips if hasattr(editor, "strips") else editor.sequences
    strip = strips.new_image("frames", f"//{frames}/0001.png", 1, 1)
    for frame in range(2, last + 1):
        strip.elements.append(f"{frame:04d}.png")
output.parent.mkdir(parents=True, exist_ok=True)
bpy.ops.file.pack_all()
bpy.ops.wm.save_as_mainfile(filepath=str(output.with_suffix(".blend")), compress=True)
if not args.no_render:
    began = time.time()
    bpy.ops.render.render(animation=bool(args.seconds), write_still=not args.seconds)
    if args.seconds:
        bpy.ops.render.render(animation=True, scene="Make MP4")
        output = output.with_suffix(".mp4")
    print(f"Saved {output} in {time.time() - began:.0f} seconds")
