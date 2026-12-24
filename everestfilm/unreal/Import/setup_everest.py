"""Builds the Everest sunset scene in Unreal Engine 5.

Tools > Execute Python Script, then choose this file. Keep the .glb files in the
same folder. Every step reports in the Output Log, and a step that fails does
not stop the ones after it.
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
ROOT = "/Game/Everest"
LEVEL = ROOT + "/Skyline"
SUN_BEARING, SUN_HEIGHT = 242.0, 3.2        # degrees from north, degrees above the horizon
FPS = 24
report = []


def step(name):
    """Run a function now, and note whether it worked."""
    def run(function):
        try:
            result = function()
            report.append((name, "ok"))
            unreal.log(f"[Everest] {name}: ok")
            return result
        except Exception as error:
            report.append((name, f"FAILED: {error}"))
            unreal.log_error(f"[Everest] {name} failed: {error}\n{traceback.format_exc()}")
    return run


def put(thing, **values):
    """Set properties one by one. Names move between versions, so a missing one is only a warning."""
    for key, value in values.items():
        try:
            thing.set_editor_property(key, value)
        except Exception as error:
            unreal.log_warning(f"[Everest] left {key} alone: {error}")


def bounds(path):
    """Lowest and highest corner of a .glb in metres: east, north, up."""
    with open(path, "rb") as f:
        size = struct.unpack("<5I", f.read(20))[3]
        a = json.loads(f.read(size))["accessors"][0]
    lo, hi = a["min"], a["max"]
    return (lo[0], -hi[2], lo[1]), (hi[0], -lo[2], hi[1])


actors = unreal.get_editor_subsystem(unreal.EditorActorSubsystem)
files = {os.path.splitext(os.path.basename(p))[0]: p for p in sorted(glob.glob(os.path.join(HERE, "*.glb")))}
if not files:
    raise RuntimeError(f"There are no .glb files beside this script, in {HERE}")
meshes, axes, sun = {}, {}, None


@step("New level")
def _():
    levels = unreal.get_editor_subsystem(unreal.LevelEditorSubsystem)
    if unreal.EditorAssetLibrary.does_asset_exist(LEVEL):
        levels.load_level(LEVEL)
        for actor in actors.get_all_level_actors():
            actors.destroy_actor(actor)
    elif not levels.new_level(LEVEL):
        raise RuntimeError("Unreal would not create the level")


with unreal.ScopedSlowTask(len(files), "Importing the mountains. This takes several minutes.") as progress:
    progress.make_dialog(False)
    for name, path in files.items():
        progress.enter_progress_frame(1, f"Importing {name}")

        @step(f"Import {name}")
        def _():
            folder = f"{ROOT}/{name}"

            def find():
                found = [unreal.EditorAssetLibrary.load_asset(p) for p in unreal.EditorAssetLibrary.list_assets(folder, True)]
                return next((a for a in found if isinstance(a, unreal.StaticMesh)), None)
            mesh = find() if unreal.EditorAssetLibrary.does_directory_exist(folder) else None
            if not mesh:
                task = unreal.AssetImportTask()
                task.filename, task.destination_path = path, folder
                task.automated, task.replace_existing, task.save = True, True, True
                unreal.AssetToolsHelpers.get_asset_tools().import_asset_tasks([task])
                mesh = find()
            if not mesh:
                raise RuntimeError(f"no mesh arrived. Drag {name}.glb into the Content Browser folder {folder}, then run this again")
            meshes[name] = mesh


@step("Nanite, so millions of triangles draw quickly")
def _():
    editor = unreal.get_editor_subsystem(unreal.StaticMeshEditorSubsystem)
    for mesh in meshes.values():
        settings = mesh.get_editor_property("nanite_settings")
        if not settings.get_editor_property("enabled"):
            settings.set_editor_property("enabled", True)
            editor.set_nanite_settings(mesh, settings, True)


@step("Work out which way is north")
def _():
    # Importers turn axes differently. Compare where a lopsided piece should be
    # with where it landed, and use that for the sun and the cameras.
    name = "AmaDablam" if "AmaDablam" in meshes else next(iter(meshes))
    lo, hi = bounds(files[name])
    want = [(a + b) / 2 for a, b in zip(lo, hi)]
    box = meshes[name].get_bounds().origin
    got = [box.x, box.y, box.z]
    best = None
    for swap in (False, True):
        for east in (1, -1):
            for north in (1, -1):
                x, y = (north * want[1], east * want[0]) if swap else (east * want[0], north * want[1])
                for scale in (100.0, 1.0):
                    miss = abs(x * scale - got[0]) + abs(y * scale - got[1]) + abs(want[2] * scale - got[2])
                    if best is None or miss < best[0]:
                        best = (miss, swap, east, north, scale)
    miss, axes["swap"], axes["east"], axes["north"], axes["scale"] = best
    if miss > 60000:
        raise RuntimeError(f"the mountains landed somewhere unexpected: wanted {want}, got {got}")
    unreal.log(f"[Everest] axes {axes}")


for key, value in dict(swap=False, east=1, north=-1, scale=100.0).items():
    axes.setdefault(key, value)
FIX = 100.0 / axes["scale"]                 # enlarges the meshes if they came in as centimetres


def place(east, north, up):
    """Metres from Everest's summit marker, and height above the sea, to Unreal centimetres."""
    x, y = axes["east"] * east, axes["north"] * north
    if axes["swap"]:
        x, y = y, x
    return unreal.Vector(x * 100.0, y * 100.0, up * 100.0)


def look(ahead):
    return unreal.MathLibrary.find_look_at_rotation(unreal.Vector(0, 0, 0), ahead)


def spawn(kind, label, at=None, turn=None):
    actor = actors.spawn_actor_from_class(kind, at or unreal.Vector(0, 0, 0), turn or unreal.Rotator(0, 0, 0))
    if not actor:
        raise RuntimeError(f"Unreal would not create {label}")
    actor.set_actor_label(label)
    return actor


@step("Place the mountains")
def _():
    for name, mesh in meshes.items():
        actor = actors.spawn_actor_from_object(mesh, unreal.Vector(0, 0, 0))
        actor.set_actor_label(name)
        actor.set_actor_scale3d(unreal.Vector(FIX, FIX, FIX))
        actor.set_folder_path("Mountains")


@step("Sun")
def _():
    a, b = math.radians(SUN_BEARING), math.radians(SUN_HEIGHT)
    toward = place(-math.sin(a) * math.cos(b), -math.cos(a) * math.cos(b), -math.sin(b))
    actor = spawn(unreal.DirectionalLight, "Sun", place(0, 0, 9500), look(toward))
    light = actor.get_component_by_class(unreal.DirectionalLightComponent)
    light.set_mobility(unreal.ComponentMobility.MOVABLE)
    put(light, intensity=14.0, atmosphere_sun_light=True, light_source_angle=.53,
        per_pixel_atmosphere_transmittance=True, cast_shadows_on_clouds=True, cast_cloud_shadows=True)


@step("Sky")
def _():
    spawn(unreal.SkyAtmosphere, "Sky")
    actor = spawn(unreal.SkyLight, "Sky light", place(0, 0, 9500))
    light = actor.get_component_by_class(unreal.SkyLightComponent)
    light.set_mobility(unreal.ComponentMobility.MOVABLE)
    put(light, real_time_capture=True, intensity=1.0)


@step("Haze in the valleys")
def _():
    actor = spawn(unreal.ExponentialHeightFog, "Valley haze", place(0, 0, 4200))
    put(actor.get_component_by_class(unreal.ExponentialHeightFogComponent), fog_density=.0004, fog_height_falloff=.0067)


@step("Clouds")
def _():
    actor = spawn(unreal.VolumetricCloud, "Cloud sea")
    cloud = actor.get_component_by_class(unreal.VolumetricCloudComponent)
    put(cloud, layer_bottom_altitude=3.4, layer_height=1.3)      # kilometres above the sea
    for path in ("/Engine/EngineSky/VolumetricClouds/m_SimpleVolumetricCloud_Inst", "/Engine/EngineSky/VolumetricClouds/m_SimpleVolumetricCloud"):
        if unreal.EditorAssetLibrary.does_asset_exist(path):
            put(cloud, material=unreal.EditorAssetLibrary.load_asset(path))
            break


@step("Picture settings")
def _():
    actor = spawn(unreal.PostProcessVolume, "Picture settings")
    look_ = actor.get_editor_property("settings")
    # Lumen has no useful picture of meshes 50 km wide, so the sky light does its job.
    put(look_, override_dynamic_global_illumination_method=True, dynamic_global_illumination_method=unreal.DynamicGlobalIlluminationMethod.NONE,
        override_auto_exposure_bias=True, auto_exposure_bias=.3, override_vignette_intensity=True, vignette_intensity=.25,
        override_motion_blur_amount=True, motion_blur_amount=.4)
    put(actor, settings=look_, unbound=True)


def shot(name, frames, path):
    """A camera and a level sequence. `path` gives position and target, in metres, at a time in seconds."""
    at, aim = path(0)
    camera = spawn(unreal.CineCameraActor, name + " camera", place(*at), unreal.Rotator(0, 0, 0))
    lens = camera.get_cine_camera_component()
    film = lens.get_editor_property("filmback")
    put(film, sensor_width=36.0, sensor_height=20.25)
    focus = lens.get_editor_property("focus_settings")
    put(focus, focus_method=unreal.CameraFocusMethod.DISABLE)
    put(lens, filmback=film, focus_settings=focus, current_focal_length=41.4)
    if unreal.EditorAssetLibrary.does_asset_exist(f"{ROOT}/{name}"):
        unreal.EditorAssetLibrary.delete_asset(f"{ROOT}/{name}")
    film_ = unreal.AssetToolsHelpers.get_asset_tools().create_asset(name, ROOT, unreal.LevelSequence, unreal.LevelSequenceFactoryNew())
    film_.set_display_rate(unreal.FrameRate(FPS, 1))
    film_.set_playback_start(0)
    film_.set_playback_end(frames)
    binding = film_.add_possessable(camera)
    section = binding.add_track(unreal.MovieScene3DTransformTrack).add_section()
    section.set_range(0, frames)
    channels = (section.get_all_channels if hasattr(section, "get_all_channels") else section.get_channels)()
    turned = None
    for frame in sorted({*range(0, frames, 4), frames}):
        at, aim = path(frame / FPS)
        here, there = place(*at), place(*aim)
        turn = look(unreal.Vector(there.x - here.x, there.y - here.y, there.z - here.z))
        yaw = turn.yaw
        if turned is not None:                                  # never spin the long way round
            yaw += 360 * round((turned - yaw) / 360)
        turned = yaw
        for channel, value in zip(channels, (here.x, here.y, here.z, 0.0, turn.pitch, yaw, 1.0, 1.0, 1.0)):
            channel.add_key(unreal.FrameNumber(frame), value)
    add = film_.add_track if hasattr(film_, "add_track") else film_.add_master_track
    cut = add(unreal.MovieSceneCameraCutTrack).add_section()
    cut.set_range(0, frames)
    if hasattr(film_, "get_binding_id"):
        cut.set_camera_binding_id(film_.get_binding_id(binding))
    else:
        cut.set_camera_binding_id(film_.make_binding_id(binding, unreal.MovieSceneObjectBindingSpace.LOCAL))


@step("Flight: 4 seconds toward Ama Dablam and Everest")
def _():
    shot("Flight", 96, lambda t: ((-13250 + 70 * t, -21300 + 190 * t, 6640 + 24 * t), (-3500 + 60 * t, -4000, 6900 + 8 * t)))


@step("Sweep: 8 seconds from Cho Oyu to Makalu")
def _():
    def path(t):
        k = min(1, t / 8)
        k = k * k * (3 - 2 * k) * .6 + k * .4
        a = math.radians(-9 + 101 * k)
        at = (-21500 + 60 * t, -1500 + 8 * t, 7250 + 6 * t)
        return at, (at[0] + 20000 * math.sin(a), at[1] + 20000 * math.cos(a), at[2] - 800)
    shot("Sweep", 192, path)


@step("Save")
def _():
    unreal.EditorLoadingAndSavingUtils.save_dirty_packages(True, True)


@step("Look through the flight camera")
def _():
    at, aim = (-13250, -21300, 6640), (-3500, -4000, 6900)
    here, there = place(*at), place(*aim)
    unreal.get_editor_subsystem(unreal.UnrealEditorSubsystem).set_level_viewport_camera_info(
        here, look(unreal.Vector(there.x - here.x, there.y - here.y, there.z - here.z)))


bad = [f"{n}: {r}" for n, r in report if r != "ok"]
text = "Everything is in place. Open Flight or Sweep in Content/Everest and press play." if not bad else "Some steps did not work:\n\n" + "\n".join(bad)
unreal.log("[Everest] " + text)
unreal.EditorDialog.show_message("Everest", text, unreal.AppMsgType.OK)
