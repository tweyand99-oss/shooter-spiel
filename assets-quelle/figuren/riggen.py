"""Figur riggen und Animationen übertragen (Blender 5.3 als Python-Modul).

Aufruf:  python3 riggen.py <figur.glb> <landmarken.json> <ual.gltf> <aus.glb>

1. Skelett mit den Knochennamen der Universal Animation Library (UAL, Quaternius, CC0) an die
   Gelenkpunkte aus der Landmarken-Datei setzen (+ Brust-/Po-Knochen für die Federphysik).
2. Gewichte: Blender „Automatic Weights“; Punkte ohne Gewicht bekommen den nächsten Knochen.
   Brust/Po: weiche Kugel um die Landmarke (Radius aus der JSON).
3. UAL-Clips übertragen: Für jeden Knochen die Weltdrehung gegenüber der Ruhepose der Quelle,
   vorher die Ruhe-Richtung der Figur auf die der Quelle gedreht (dadurch egal ob T- oder A-Pose).
   Hüfte bewegt sich mit, skaliert auf die Beinlänge der Figur.
4. Export als GLB, je Clip eine Animation (NLA-Spur).
Koordinaten in der JSON: Blender-Welt nach dem glTF-Import (Z oben, Blick nach −Y, .L = +X).
"""
import json
import sys

import bpy
from mathutils import Matrix, Vector

CLIPS = ['Idle_Loop', 'Walk_Loop', 'Jog_Fwd_Loop', 'Sprint_Loop', 'Crouch_Idle_Loop', 'Crouch_Fwd_Loop',
         'Jump_Start', 'Jump_Loop', 'Jump_Land', 'Pistol_Idle_Loop', 'Pistol_Aim_Neutral', 'Pistol_Shoot',
         'Pistol_Reload', 'Death01']

# Knochen: Name, Eltern, Kopf-Landmarke, Schwanz-Landmarke
BONES = [
    ('DEF-hips', None, 'hips', 'hips_oben'),
    ('DEF-spine.001', 'DEF-hips', 'spine1', 'spine2'),
    ('DEF-spine.002', 'DEF-spine.001', 'spine2', 'spine3'),
    ('DEF-spine.003', 'DEF-spine.002', 'spine3', 'hals'),
    ('DEF-neck', 'DEF-spine.003', 'hals', 'kopf'),
    ('DEF-head', 'DEF-neck', 'kopf', 'kopf_oben'),
]
for s in ('L', 'R'):
    BONES += [
        (f'DEF-shoulder.{s}', 'DEF-spine.003', f'schluessel.{s}', f'schulter.{s}'),
        (f'DEF-upper_arm.{s}', f'DEF-shoulder.{s}', f'schulter.{s}', f'ellbogen.{s}'),
        (f'DEF-forearm.{s}', f'DEF-upper_arm.{s}', f'ellbogen.{s}', f'handgelenk.{s}'),
        (f'DEF-hand.{s}', f'DEF-forearm.{s}', f'handgelenk.{s}', f'hand.{s}'),
        (f'DEF-thigh.{s}', 'DEF-hips', f'huefte.{s}', f'knie.{s}'),
        (f'DEF-shin.{s}', f'DEF-thigh.{s}', f'knie.{s}', f'knoechel.{s}'),
        (f'DEF-foot.{s}', f'DEF-shin.{s}', f'knoechel.{s}', f'ballen.{s}'),
        (f'DEF-toe.{s}', f'DEF-foot.{s}', f'ballen.{s}', f'zehe.{s}'),
        (f'DEF-brust.{s}', 'DEF-spine.003', f'brust.{s}', f'brust_vorn.{s}'),
        (f'DEF-po.{s}', 'DEF-hips', f'po.{s}', f'po_hinten.{s}'),
    ]
SPRING = {f'DEF-{k}.{s}': (k, s) for k in ('brust', 'po') for s in ('L', 'R')}


def log(*a):
    print('[riggen]', *a, flush=True)


def main(fig_path, lm_path, ual_path, out_path):
    lm = json.load(open(lm_path))
    P = {k: Vector(v) for k, v in lm['punkte'].items()}
    bpy.ops.wm.read_factory_settings(use_empty=True)

    # --- Figur laden, Transformationen anwenden ---
    bpy.ops.import_scene.gltf(filepath=fig_path)
    meshes = [o for o in bpy.context.scene.objects if o.type == 'MESH']
    for o in meshes:
        mw = o.matrix_world.copy()
        o.parent = None
        o.matrix_world = mw
    bpy.ops.object.select_all(action='DESELECT')
    for o in meshes:
        o.select_set(True)
    bpy.context.view_layer.objects.active = meshes[0]
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    for o in [o for o in bpy.context.scene.objects if o.type == 'EMPTY']:
        bpy.data.objects.remove(o)
    for name in lm.get('teile_entfernen', []):
        o = bpy.data.objects.get(name)
        if o:
            bpy.data.objects.remove(o)
            meshes = [m for m in meshes if m.name != name]

    # --- Skelett bauen ---
    arm_data = bpy.data.armatures.new('Rig')
    arm = bpy.data.objects.new('Rig', arm_data)
    bpy.context.scene.collection.objects.link(arm)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode='EDIT')
    for name, parent, h, t in BONES:
        eb = arm_data.edit_bones.new(name)
        eb.head, eb.tail = P[h], P[t]
        eb.roll = 0
        if parent:
            eb.parent = arm_data.edit_bones[parent]
    bpy.ops.object.mode_set(mode='OBJECT')
    for name in SPRING:  # Federknochen sollen beim Auto-Gewichten nichts abbekommen
        arm_data.bones[name].use_deform = False

    # --- Gewichte ---
    # Wärmeverteilung scheitert an offenen KI-Netzen → geschlossene Hilfshülle (Voxel) gewichten
    bpy.ops.object.select_all(action='DESELECT')
    copies = []
    for o in meshes:
        c = o.copy(); c.data = o.data.copy(); c.modifiers.clear()
        bpy.context.scene.collection.objects.link(c)
        copies.append(c)
    for c in copies:
        c.select_set(True)
    bpy.context.view_layer.objects.active = copies[0]
    if len(copies) > 1:
        bpy.ops.object.join()
    proxy = bpy.context.view_layer.objects.active
    proxy.name = 'Huelle'
    proxy.data.remesh_voxel_size = lm.get('voxel', 0.008)
    bpy.ops.object.voxel_remesh()
    dec = proxy.modifiers.new('dec', 'DECIMATE'); dec.ratio = min(1.0, 60000 / max(1, len(proxy.data.polygons)))
    bpy.ops.object.modifier_apply(modifier='dec')
    log('Hülle:', len(proxy.data.vertices), 'Punkte')
    bpy.ops.object.select_all(action='DESELECT')
    proxy.select_set(True); arm.select_set(True)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.parent_set(type='ARMATURE_AUTO')
    nz = sum(1 for v in proxy.data.vertices if sum(g.weight for g in v.groups) > 1e-4)
    log('Hülle gewichtet:', nz, 'von', len(proxy.data.vertices))
    # Gewichte auf der zusammenhängenden Hülle glätten → Stoff und Haut darunter gehen gleich mit
    bpy.context.view_layer.objects.active = proxy
    bpy.ops.object.mode_set(mode='WEIGHT_PAINT')
    bpy.ops.object.vertex_group_smooth(group_select_mode='ALL', factor=0.5, repeat=lm.get('glaetten', 8))
    # Im Spiel zählen nur 4 Einflüsse je Punkt: schon hier begrenzen, damit Stoff und Haut dieselben 4 haben
    bpy.ops.object.vertex_group_limit_total(group_select_mode='ALL', limit=4)
    bpy.ops.object.vertex_group_normalize_all(group_select_mode='ALL', lock_active=False)
    bpy.ops.object.mode_set(mode='OBJECT')
    for o in meshes:
        for b in arm_data.bones:
            if b.name not in SPRING:
                o.vertex_groups.new(name=b.name)
        dt = o.modifiers.new('dt', 'DATA_TRANSFER')
        dt.object = proxy
        dt.use_vert_data = True
        dt.data_types_verts = {'VGROUP_WEIGHTS'}
        dt.vert_mapping = 'NEAREST'  # gleiche Quelle → gleiche 4 Knochen für Haut und Stoff darüber
        dt.layers_vgroup_select_src = 'ALL'
        dt.layers_vgroup_select_dst = 'NAME'
        bpy.context.view_layer.objects.active = o
        bpy.ops.object.modifier_apply(modifier='dt')
        o.parent = arm
        m = o.modifiers.new('Armature', 'ARMATURE'); m.object = arm
    bpy.data.objects.remove(proxy)
    for name in SPRING:
        arm_data.bones[name].use_deform = True
    deform = [b for b in arm_data.bones if b.name not in SPRING]
    segs = {b.name: (arm.matrix_world @ b.head_local, arm.matrix_world @ b.tail_local) for b in deform}

    def seg_dist(p, a, b):
        ab = b - a
        t = max(0.0, min(1.0, (p - a).dot(ab) / max(ab.length_squared, 1e-9)))
        return (a + ab * t - p).length

    for o in meshes:
        groups = {g.name: g for g in o.vertex_groups}
        for name in SPRING:
            if name not in groups:
                groups[name] = o.vertex_groups.new(name=name)
        idx2name = {g.index: g.name for g in o.vertex_groups}
        leer = 0
        for v in o.data.vertices:
            total = sum(g.weight for g in v.groups if idx2name[g.group] not in SPRING)
            if total < 1e-4:  # Wärmeverteilung hat diesen Punkt nicht erreicht → nächster Knochen
                leer += 1
                best = min(segs, key=lambda n: seg_dist(v.co, *segs[n]))
                groups[best].add([v.index], 1.0, 'REPLACE')
        log(o.name, 'Punkte ohne Gewicht (nachgetragen):', leer, 'von', len(o.data.vertices))
        # Plausibilität: Hauptknochen viel weiter weg als der nächste Knochen → Ausreißer (lose Kleinteile)
        import numpy as np
        co = np.array([v.co[:] for v in o.data.vertices])
        bnames = list(segs)
        D = np.empty((len(co), len(bnames)))
        for j, n in enumerate(bnames):
            a = np.array(segs[n][0][:]); b = np.array(segs[n][1][:]); ab = b - a
            t = np.clip(((co - a) @ ab) / max(ab @ ab, 1e-9), 0, 1)
            D[:, j] = np.linalg.norm(a + t[:, None] * ab - co, axis=1)
        col = {n: j for j, n in enumerate(bnames)}
        fixed = 0
        for v in o.data.vertices:
            gs = [(idx2name[g.group], g.weight) for g in v.groups if idx2name[g.group] in col]
            if not gs:
                continue
            main_b = max(gs, key=lambda x: x[1])[0]
            dmin = D[v.index].min()
            if D[v.index, col[main_b]] > max(0.06, 2.5 * dmin):
                for g in list(v.groups):
                    if idx2name[g.group] in col:
                        g.weight = 0.0
                groups[bnames[int(D[v.index].argmin())]].add([v.index], 1.0, 'REPLACE')
                fixed += 1
        log(o.name, 'Ausreißer korrigiert:', fixed)
        haar = lm.get('haar')
        if haar:  # lange Haare an der Farbe erkennen → Kopf/Oberkörper statt Arme
            import colorsys
            img = [n.image for n in o.data.materials[0].node_tree.nodes if n.type == 'TEX_IMAGE'][0]
            W, H = img.size
            px = np.empty(W * H * 4, dtype=np.float32); img.pixels.foreach_get(px); px = px.reshape(H, W, 4)
            uv = np.empty(len(o.data.loops) * 2, dtype=np.float32); o.data.uv_layers.active.data.foreach_get('uv', uv)
            vi = np.empty(len(o.data.loops), dtype=np.int32); o.data.loops.foreach_get('vertex_index', vi)
            vuv = np.zeros((len(o.data.vertices), 2)); vuv[vi] = uv.reshape(-1, 2)
            rgb = px[(np.clip(vuv[:, 1], 0, 1) * (H - 1)).astype(int), (np.clip(vuv[:, 0], 0, 1) * (W - 1)).astype(int), :3]
            z_low, z_top = P['spine3'].z, P['kopf'].z
            # Netz-Inseln (zusammenhängende Teile) bestimmen: eine Insel ist ganz Haar oder gar nicht
            import bmesh
            bm = bmesh.new(); bm.from_mesh(o.data); bm.verts.ensure_lookup_table()
            island = np.full(len(o.data.vertices), -1)
            k = 0
            for v0 in bm.verts:
                if island[v0.index] >= 0:
                    continue
                st = [v0]; island[v0.index] = k
                while st:
                    x = st.pop()
                    for e in x.link_edges:
                        w = e.other_vert(x)
                        if island[w.index] < 0:
                            island[w.index] = k; st.append(w)
                k += 1
            bm.free()
            is_hair = np.zeros(len(o.data.vertices), dtype=bool)
            for v in o.data.vertices:
                z = v.co.z
                if not (haar['z'][0] <= z <= z_top) or abs(v.co.x) > haar.get('x_max', 0.3):
                    continue
                vm = haar.get('vorn_mitte')  # Haut vorne in der Mitte (Dekolleté) nie als Haar werten
                if vm and abs(v.co.x) < vm['x'] and v.co.y < vm['y'] and z < vm['z']:
                    continue
                h, sat, _ = colorsys.rgb_to_hsv(*rgb[v.index])
                if not (haar['h'][0] <= h * 360 <= haar['h'][1] and haar['s'][0] <= sat <= haar['s'][1]):
                    continue
                is_hair[v.index] = True
            votes = np.bincount(island, weights=is_hair.astype(float), minlength=k)
            sizes = np.bincount(island, minlength=k)
            hair_island = votes / np.maximum(sizes, 1) >= haar.get('anteil', 0.5)
            n_h = 0
            for v in o.data.vertices:
                if not hair_island[island[v.index]] or v.co.z > z_top:
                    continue
                t = max(0.0, min(1.0, (v.co.z - z_low) / max(z_top - z_low, 1e-3)))
                # oben am Kopf, unten anteilig mit dem Körper darunter (sonst sticht Stoff durch)
                for g in list(v.groups):
                    if idx2name[g.group] in col:
                        g.weight *= (1 - t)
                groups['DEF-head'].add([v.index], t, 'ADD')
                n_h += 1
            log(o.name, 'Haar-Punkte an Kopf/Oberkörper:', n_h, 'Inseln:', int(hair_island.sum()), 'von', k)
        # Brust/Po: weiche Kugel, nur auf der zugewandten Seite
        for name, (kind, s) in SPRING.items():
            c = P[f'{kind}.{s}']
            front = (P[f'{kind}_vorn.{s}'] if kind == 'brust' else P[f'{kind}_hinten.{s}']) - c
            r = lm['radien'][kind]
            n = front.normalized()
            for v in o.data.vertices:
                d = (v.co - c)
                if d.length > r or d.dot(n) < 0:
                    continue
                w = (1 - d.length / r) ** 2 * lm.get('feder_anteil', 0.85)
                for g in v.groups:
                    gn = idx2name[g.group]
                    if gn not in SPRING:
                        g.weight *= (1 - w)
                groups[name].add([v.index], w, 'REPLACE')
        bpy.context.view_layer.objects.active = o
        bpy.ops.object.mode_set(mode='WEIGHT_PAINT')
        bpy.ops.object.vertex_group_limit_total(group_select_mode='ALL', limit=4)
        bpy.ops.object.vertex_group_normalize_all(group_select_mode='ALL', lock_active=False)
        bpy.ops.object.mode_set(mode='OBJECT')

    # --- Quelle (UAL) laden ---
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=ual_path)
    new = [o for o in bpy.data.objects if o not in before]
    src = [o for o in new if o.type == 'ARMATURE'][0]
    for o in new:
        if o.type == 'MESH':
            bpy.data.objects.remove(o)
    src_actions = {a.name: a for a in bpy.data.actions}

    order = [b[0] for b in BONES]
    tb = arm_data.bones
    sb = src.data.bones
    Rt = {n: tb[n].matrix_local.copy() for n in order}
    Rs = {n: sb[n].matrix_local.copy() for n in order if n in sb}
    align = {}
    for n in Rs:
        dt = (tb[n].tail_local - tb[n].head_local).normalized()
        ds = (sb[n].tail_local - sb[n].head_local).normalized()
        align[n] = dt.rotation_difference(ds)  # dreht Ruhe-Richtung der Figur auf die der Quelle
    k_hips = (P['hips'].z - min(P['zehe.L'].z, P['zehe.R'].z)) / (sb['DEF-hips'].head_local.z - sb['DEF-toe.L'].tail_local.z)
    log('Hüft-Skalierung', round(k_hips, 3))

    arm.animation_data_create()
    src.animation_data_create()
    for pb in arm.pose.bones:
        pb.rotation_mode = 'QUATERNION'
    scene = bpy.context.scene
    for clip in CLIPS:
        act_src = src_actions[clip]
        src.animation_data.action = act_src
        if hasattr(src.animation_data, 'action_slot') and len(act_src.slots):
            src.animation_data.action_slot = act_src.slots[0]
        f0, f1 = (int(round(x)) for x in act_src.frame_range)
        act = bpy.data.actions.new(clip)
        arm.animation_data.action = act
        for f in range(f0, f1 + 1):
            scene.frame_set(f)
            Pt = {}
            for name, parent, *_ in BONES:
                if name in Rs:
                    Ps = src.pose.bones[name].matrix
                    q = Ps.to_quaternion() @ Rs[name].to_quaternion().inverted() @ align[name] @ Rt[name].to_quaternion()
                else:  # Federknochen: wie in Ruhe zum Elternknochen
                    q = (Pt[parent] @ Rt[parent].inverted() @ Rt[name]).to_quaternion()
                if parent is None:
                    pos = Rt[name].translation + (Ps.translation - Rs[name].translation) * k_hips
                else:
                    pos = (Pt[parent] @ Rt[parent].inverted() @ Rt[name]).translation
                Pt[name] = Matrix.Translation(pos) @ q.to_matrix().to_4x4()
                rel = Rt[name] if parent is None else Rt[parent].inverted() @ Rt[name]
                basis = rel.inverted() @ (Pt[name] if parent is None else Pt[parent].inverted() @ Pt[name])
                pb = arm.pose.bones[name]
                pb.rotation_quaternion = basis.to_quaternion()
                pb.keyframe_insert('rotation_quaternion', frame=f - f0)
                if parent is None:
                    pb.location = basis.translation
                    pb.keyframe_insert('location', frame=f - f0)
        track = arm.animation_data.nla_tracks.new()
        track.name = clip
        track.strips.new(clip, 0, act)
        arm.animation_data.action = None
        log('Clip übertragen:', clip, f1 - f0 + 1, 'Bilder')

    bpy.data.objects.remove(src)
    for pb in arm.pose.bones:
        pb.rotation_quaternion = (1, 0, 0, 0)
        pb.location = (0, 0, 0)
    bpy.ops.object.select_all(action='DESELECT')
    for o in meshes + [arm]:
        o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=out_path, export_format='GLB', use_selection=True,
                              export_animation_mode='NLA_TRACKS', export_skins=True, export_yup=True,
                              export_image_format='WEBP', export_apply=False)
    log('fertig:', out_path)


if __name__ == '__main__':
    main(*sys.argv[1:5])
