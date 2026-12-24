"""Brings the Everest Climb stages and climber into Unreal Engine 5.

Start from the Third Person template, then Tools > Execute Python Script and
choose this file. Keep the .glb files beside it. Makes one walkable level a
stage. The game's own rules (stamina, oxygen, rescues) are JavaScript and are
not part of this.
"""
import glob
import json
import math
import os
import struct
import sys
import traceback

import unreal

try:
    HERE = os.path.dirname(os.path.abspath(__file__))
except NameError:
    HERE = os.path.dirname(os.path.abspath(sys.argv[0]))
ROOT = "/Game/EverestClimb"
report = []
assets = unreal.EditorAssetLibrary
actors = unreal.get_editor_subsystem(unreal.EditorActorSubsystem)
levels = unreal.get_editor_subsystem(unreal.LevelEditorSubsystem)


def attempt(name, function):
    """A step that fails is reported and does not stop the rest."""
    try:
        result = function()
        report.append((name, "ok"))
        return result
    except Exception as error:
        report.append((name, f"FAILED: {error}"))
        unreal.log_error(f"[Everest Climb] {name} failed: {error}\n{traceback.format_exc()}")


def put(thing, **values):
    for key, value in values.items():
        try:
            thing.set_editor_property(key, value)
        except Exception as error:
            unreal.log_warning(f"[Everest Climb] left {key} alone: {error}")


def header(path):
    with open(path, "rb") as f:
        size = struct.unpack("<5I", f.read(20))[3]
        return json.loads(f.read(size))


def load(folder, kind):
    if not assets.does_directory_exist(folder):
        return []
    return [a for a in (assets.load_asset(p) for p in assets.list_assets(folder, True)) if isinstance(a, kind)]


def bring(path, folder, kind):
    found = load(folder, kind)
    if not found:
        task = unreal.AssetImportTask()
        task.filename, task.destination_path = path, folder
        task.automated, task.replace_existing, task.save = True, True, True
        unreal.AssetToolsHelpers.get_asset_tools().import_asset_tasks([task])
        found = load(folder, kind)
    if not found:
        raise RuntimeError(f"nothing arrived. Drag {os.path.basename(path)} into {folder} in the Content Browser, then run this again")
    return found


def axes(path, meshes):
    """How this version of Unreal turned glTF's axes: a function from glTF metres to Unreal centimetres."""
    data = header(path)
    boxes = {}
    for mesh in data["meshes"]:
        lo, hi = [math.inf] * 3, [-math.inf] * 3
        for part in mesh["primitives"]:
            a = data["accessors"][part["attributes"]["POSITION"]]
            lo, hi = [min(x, y) for x, y in zip(lo, a["min"])], [max(x, y) for x, y in zip(hi, a["max"])]
        boxes[mesh["name"]] = [(a + b) / 2 for a, b in zip(lo, hi)]
    best = None
    for swap in (False, True):
        for sx in (1, -1):
            for sz in (1, -1):
                def turn(p, swap=swap, sx=sx, sz=sz):
                    a, b = sx * p[0] * 100, sz * p[2] * 100
                    return unreal.Vector(b, a, p[1] * 100) if swap else unreal.Vector(a, b, p[1] * 100)
                miss = 0
                for mesh in meshes:
                    want = next((v for k, v in boxes.items() if mesh.get_name().startswith(k)), None)
                    if want and "Himalaya" not in mesh.get_name():
                        w, g = turn(want), mesh.get_bounds().origin
                        miss += abs(w.x - g.x) + abs(w.y - g.y)
                if best is None or miss < best[0]:
                    best = (miss, turn)
    return best[1]


def sunlight():
    def add(kind, label, component, **values):
        actor = actors.spawn_actor_from_class(kind, unreal.Vector(0, 0, 5000), unreal.Rotator(0, 0, 0))
        actor.set_actor_label(label)
        part = actor.get_component_by_class(component)
        if hasattr(part, "set_mobility"):
            part.set_mobility(unreal.ComponentMobility.MOVABLE)
        put(part, **values)
        return actor
    sun = add(unreal.DirectionalLight, "Sun", unreal.DirectionalLightComponent, intensity=9.0, atmosphere_sun_light=True)
    sun.set_actor_rotation(unreal.Rotator(0, -28, 40), False)
    # The stages sit near height zero, so tell the sky they are high up and the air is thin.
    add(unreal.SkyAtmosphere, "Sky", unreal.SkyAtmosphereComponent, rayleigh_scattering_scale=.018, mie_scattering_scale=.0015)
    add(unreal.SkyLight, "Sky light", unreal.SkyLightComponent, real_time_capture=True)
    add(unreal.ExponentialHeightFog, "Haze", unreal.ExponentialHeightFogComponent, fog_density=.0012, fog_height_falloff=.02)


climber = {}


def import_climber():
    path = os.path.join(HERE, "Climber.glb")
    climber["mesh"] = bring(path, ROOT + "/Climber", unreal.SkeletalMesh)[0]
    climber["clips"] = load(ROOT + "/Climber", unreal.AnimSequence)
    unreal.log(f"[Everest Climb] animations: {[c.get_name() for c in climber['clips']]}")


def build(path):
    name = os.path.splitext(os.path.basename(path))[0]
    about = header(path)["asset"]["extras"]
    meshes = bring(path, f"{ROOT}/{name}", unreal.StaticMesh)
    editor = unreal.get_editor_subsystem(unreal.StaticMeshEditorSubsystem)
    for mesh in meshes:
        body = mesh.get_editor_property("body_setup")
        if body and "Himalaya" not in mesh.get_name():
            # Walk on the real triangles, not on a box around them.
            put(body, collision_trace_flag=unreal.CollisionTraceFlag.CTF_USE_COMPLEX_AS_SIMPLE)
        settings = mesh.get_editor_property("nanite_settings")
        if not settings.get_editor_property("enabled"):
            # Collision comes from Nanite's stand-in mesh, so keep all of it.
            put(settings, enabled=True, fallback_percent_triangles=1.0, fallback_relative_error=0.0)
            editor.set_nanite_settings(mesh, settings, True)
        assets.save_loaded_asset(mesh)
    level = f"{ROOT}/{name}_Level"
    if assets.does_asset_exist(level):
        levels.load_level(level)
        for actor in actors.get_all_level_actors():
            actors.destroy_actor(actor)
    elif not levels.new_level(level):
        raise RuntimeError("Unreal would not create the level")
    for mesh in meshes:
        actor = actors.spawn_actor_from_object(mesh, unreal.Vector(0, 0, 0))
        actor.set_actor_label(mesh.get_name())
        if "Himalaya" in mesh.get_name():
            actor.set_actor_enable_collision(False)
    sunlight()
    turn = axes(path, meshes)
    at, ahead = turn(about["start"]), turn(about["ahead"])
    yaw = math.degrees(math.atan2(ahead.y, ahead.x))
    start = actors.spawn_actor_from_class(unreal.PlayerStart, unreal.Vector(at.x, at.y, at.z + 140), unreal.Rotator(0, 0, yaw))
    start.set_actor_label("Start")
    mode = "/Game/ThirdPerson/Blueprints/BP_ThirdPersonGameMode"
    if assets.does_asset_exist(mode):
        world = unreal.get_editor_subsystem(unreal.UnrealEditorSubsystem).get_editor_world()
        put(world.get_world_settings(), default_game_mode=unreal.load_class(None, mode + ".BP_ThirdPersonGameMode_C"))
    if climber.get("mesh"):
        along = unreal.Vector(at.x + math.cos(math.radians(yaw)) * 300, at.y + math.sin(math.radians(yaw)) * 300, at.z)
        actor = actors.spawn_actor_from_object(climber["mesh"], along)
        actor.set_actor_label("Climber")
        clip = next((c for c in climber["clips"] if "Idle" in c.get_name()), None)
        if clip:
            part = actor.get_component_by_class(unreal.SkeletalMeshComponent)
            part.set_animation_mode(unreal.AnimationMode.ANIMATION_SINGLE_NODE)
            part.override_animation_data(clip, True, True, 0.0, 1.0)
    levels.save_current_level()


stages = sorted(glob.glob(os.path.join(HERE, "Stage*.glb")))
with unreal.ScopedSlowTask(len(stages) + 1, "Bringing in Everest Climb. This takes several minutes.") as progress:
    progress.make_dialog(False)
    progress.enter_progress_frame(1, "Climber")
    attempt("Climber", import_climber)
    for path in stages:
        progress.enter_progress_frame(1, os.path.basename(path))
        attempt(os.path.basename(path), lambda: build(path))
attempt("Save", lambda: unreal.EditorLoadingAndSavingUtils.save_dirty_packages(True, True))
if stages and assets.does_asset_exist(f"{ROOT}/Stage1_Level"):
    levels.load_level(f"{ROOT}/Stage1_Level")
bad = [f"{n}: {r}" for n, r in report if r != "ok"]
text = "All done. Press Play to walk Stage 1. The other levels are in Content/EverestClimb." if not bad else "Some steps did not work:\n\n" + "\n".join(bad)
if not assets.does_asset_exist("/Game/ThirdPerson/Blueprints/BP_ThirdPersonGameMode"):
    text += "\n\nThis project has no Third Person template, so Play gives a flying camera instead of a character."
unreal.log("[Everest Climb] " + text)
unreal.EditorDialog.show_message("Everest Climb", text, unreal.AppMsgType.OK)
