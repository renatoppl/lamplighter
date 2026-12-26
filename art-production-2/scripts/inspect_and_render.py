"""Import a GLB into Blender, dump mesh/material stats, and render turnaround + face close-up views."""
import json
import math
import sys
from pathlib import Path
import bpy
from mathutils import Vector

argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
if len(argv) < 2:
    raise SystemExit("Usage: blender --background --factory-startup --python inspect_and_render.py -- <glb_path> <out_dir>")

glb_path = Path(argv[0]).resolve()
out_dir = Path(argv[1]).resolve()
renders_dir = out_dir / "renders"
renders_dir.mkdir(parents=True, exist_ok=True)

# Clean default scene
bpy.ops.wm.read_factory_settings(use_empty=True)

# Import GLB
bpy.ops.import_scene.gltf(filepath=str(glb_path))

meshes = [obj for obj in bpy.context.scene.objects if obj.type == "MESH"]
if not meshes:
    raise SystemExit("No mesh objects imported from GLB")

# Compute world-space bounding box and mesh stats
min_co = Vector((float("inf"), float("inf"), float("inf")))
max_co = Vector((float("-inf"), float("-inf"), float("-inf")))
total_verts = 0
total_faces = 0
total_tris = 0
materials = set()
textures = []

depsgraph = bpy.context.evaluated_depsgraph_get()
for obj in meshes:
    eval_obj = obj.evaluated_get(depsgraph)
    mesh = eval_obj.to_mesh()
    mesh.calc_loop_triangles()
    total_verts += len(mesh.vertices)
    total_faces += len(mesh.polygons)
    total_tris += len(mesh.loop_triangles)
    for corner in obj.bound_box:
        wc = obj.matrix_world @ Vector(corner)
        min_co.x = min(min_co.x, wc.x)
        min_co.y = min(min_co.y, wc.y)
        min_co.z = min(min_co.z, wc.z)
        max_co.x = max(max_co.x, wc.x)
        max_co.y = max(max_co.y, wc.y)
        max_co.z = max(max_co.z, wc.z)
    for slot in obj.material_slots:
        if slot.material:
            materials.add(slot.material.name)
    eval_obj.to_mesh_clear()

for img in bpy.data.images:
    if img.size[0] > 0:
        textures.append({"name": img.name, "width": img.size[0], "height": img.size[1]})

size = max_co - min_co
center = (min_co + max_co) * 0.5
stats = {
    "glb": str(glb_path),
    "glb_bytes": glb_path.stat().st_size,
    "mesh_objects": len(meshes),
    "vertices": total_verts,
    "faces": total_faces,
    "triangles": total_tris,
    "materials": sorted(materials),
    "textures": textures,
    "bounds_min": [round(min_co.x, 4), round(min_co.y, 4), round(min_co.z, 4)],
    "bounds_max": [round(max_co.x, 4), round(max_co.y, 4), round(max_co.z, 4)],
    "size": [round(size.x, 4), round(size.y, 4), round(size.z, 4)],
}
(out_dir / "stats.json").write_text(json.dumps(stats, indent=2))
print("STATS:", json.dumps(stats))

# Scene & Cycles CPU setup (fast, clean neutral studio)
scene = bpy.context.scene
scene.render.engine = "CYCLES"
scene.cycles.device = "CPU"
scene.cycles.samples = 24
scene.cycles.use_denoising = True
scene.render.resolution_x = 800
scene.render.resolution_y = 900
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = "PNG"
scene.view_settings.view_transform = "AgX"
scene.view_settings.look = "None"

# Neutral soft studio world
world = bpy.data.worlds.new("StudioWorld")
scene.world = world
world.use_nodes = True
bg = world.node_tree.nodes.get("Background")
bg.inputs["Color"].default_value = (0.14, 0.15, 0.14, 1.0)
bg.inputs["Strength"].default_value = 0.85

def add_area_light(name, loc, target, energy, size_xy, color=(1.0, 1.0, 1.0)):
    light_data = bpy.data.lights.new(name=name, type="AREA")
    light_data.energy = energy
    light_data.color = color
    light_data.shape = "RECTANGLE"
    light_data.size = size_xy[0]
    light_data.size_y = size_xy[1]
    light_obj = bpy.data.objects.new(name=name, object_data=light_data)
    scene.collection.objects.link(light_obj)
    light_obj.location = Vector(loc)
    direction = Vector(target) - light_obj.location
    light_obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    return light_obj

h = max(size.z, 0.5)
cx, cy, cz = center.x, center.y, center.z
add_area_light("Key", (cx + h * 1.3, cy - h * 2.0, cz + h * 1.1), center, energy=260 * (h / 1.9) ** 2, size_xy=(h * 1.2, h * 1.2), color=(1.0, 0.97, 0.92))
add_area_light("Fill", (cx - h * 1.7, cy - h * 1.5, cz + h * 0.2), center, energy=110 * (h / 1.9) ** 2, size_xy=(h * 1.5, h * 1.5), color=(0.88, 0.94, 1.0))
add_area_light("Rim", (cx - h * 0.6, cy + h * 2.2, cz + h * 0.9), center, energy=160 * (h / 1.9) ** 2, size_xy=(h * 1.2, h * 1.2), color=(1.0, 0.95, 0.88))
# Soft under-brim fill so face under hat reads clearly
add_area_light("FaceBounce", (cx, cy - h * 1.6, min_co.z + h * 0.35), (cx, cy, min_co.z + h * 0.72), energy=45 * (h / 1.9) ** 2, size_xy=(h * 1.0, h * 0.6), color=(1.0, 0.98, 0.95))

# Subtle studio ground plane
bpy.ops.mesh.primitive_plane_add(size=h * 8, location=(cx, cy, min_co.z))
plane = bpy.context.active_object
pmat = bpy.data.materials.new("Ground")
pmat.use_nodes = True
pbsdf = pmat.node_tree.nodes["Principled BSDF"]
pbsdf.inputs["Base Color"].default_value = (0.16, 0.17, 0.16, 1.0)
pbsdf.inputs["Roughness"].default_value = 0.88
plane.data.materials.append(pmat)

# Camera (orthographic for clean turnaround comparison)
cam_data = bpy.data.cameras.new("Camera")
cam_data.type = "ORTHO"
cam_obj = bpy.data.objects.new("Camera", cam_data)
scene.collection.objects.link(cam_obj)
scene.camera = cam_obj

dist = h * 3.0
full_scale = h * 1.18
# Face center is roughly around 75% up the height (character head under tall hat)
face_z = min_co.z + h * 0.72
face_target = Vector((cx - size.x * 0.06, cy, face_z))

views = {
    "front": (Vector((cx, cy - dist, cz)), center, full_scale),
    "three-quarter": (Vector((cx + dist * 0.55, cy - dist * 0.85, cz + h * 0.08)), center, full_scale),
    "side": (Vector((cx - dist, cy, cz)), center, full_scale),
    "back": (Vector((cx, cy + dist, cz)), center, full_scale),
    "face": (Vector((face_target.x, cy - dist, face_z)), face_target, h * 0.42),
}

for name, (loc, target, ortho_scale) in views.items():
    cam_obj.location = loc
    cam_obj.rotation_euler = (target - loc).to_track_quat("-Z", "Y").to_euler()
    cam_data.ortho_scale = ortho_scale
    scene.render.filepath = str(renders_dir / f"{name}.png")
    bpy.ops.render.render(write_still=True)

print("DONE_RENDERS")
