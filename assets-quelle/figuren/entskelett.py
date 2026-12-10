import bpy, sys
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=sys.argv[-2])
for o in list(bpy.data.objects):
    if o.type == 'MESH':
        for m in list(o.modifiers):
            if m.type == 'ARMATURE': o.modifiers.remove(m)
        o.vertex_groups.clear()
        mw = o.matrix_world.copy(); o.parent = None; o.matrix_world = mw
for o in list(bpy.data.objects):
    if o.type in ('ARMATURE', 'EMPTY'): bpy.data.objects.remove(o)
bpy.ops.export_scene.gltf(filepath=sys.argv[-1], export_format='GLB', export_skins=False, export_animations=False)
