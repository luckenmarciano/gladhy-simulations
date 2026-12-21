# Ekspor versi web ringan scene J-sweep untuk gladhy-simulations (three.js, satu HTML mandiri).
# Jalankan:  blender -b scene_jsweep\scene_jsweep.blend --python export_web_jsweep.py -- <out.glb>
# Hasil: satu .glb berisi node Tug, Tug2, OilBoom_J, TowLine, TowLine2, Slick_JSweep, Skimmer_JSweep
# (tanpa bidang laut: laut digambar three.js). Mesh berat di-decimate, tekstur WebP 1024.
import bpy, sys, math

out = sys.argv[sys.argv.index("--") + 1]
sc = bpy.data.scenes["OPRC_JSweep"]
if bpy.context.window: bpy.context.window.scene = sc
vl = sc.view_layers[0]
KEEP = ["Tug", "Tug2", "OilBoom_J", "TowLine", "TowLine2", "Slick_JSweep", "Skimmer_JSweep"]
DECIMATE = {"OilBoom_J": 0.14, "Skimmer_JSweep": 0.5}

dg = bpy.context.evaluated_depsgraph_get()
stats = {}
for n in KEEP:
    o = sc.objects[n]
    if n in DECIMATE:
        o.data = o.data.copy()
        m = o.modifiers.new("dec", 'DECIMATE'); m.ratio = DECIMATE[n]; m.use_collapse_triangulate = True
    if n == "Slick_JSweep":
        # tumpahan cukup bidang datar 3 cm di atas air: ketebalan tak terlihat, tekstur yang bekerja
        o.data = o.data.copy()
        m = o.modifiers.new("dec", 'DECIMATE'); m.decimate_type = 'DISSOLVE'; m.angle_limit = math.radians(3)
for img in bpy.data.images:
    if img.name.startswith("oil_slick") and img.size[0] > 1024:
        img.scale(1024, int(img.size[1] * 1024 / img.size[0]))

for ob in sc.objects: ob.select_set(ob.name in KEEP, view_layer=vl)
vl.objects.active = sc.objects["Tug"]
bpy.context.view_layer.update()
for n in KEEP:
    o = sc.objects[n].evaluated_get(bpy.context.evaluated_depsgraph_get())
    stats[n] = sum(len(p.vertices) - 2 for p in o.data.polygons)
with bpy.context.temp_override(scene=sc, view_layer=vl):
  bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', use_selection=True, use_active_scene=True,
                          export_apply=True, export_yup=True, export_image_format='WEBP',
                          export_extras=False, export_cameras=False, export_lights=False)
print("WEBSTATS", stats)
