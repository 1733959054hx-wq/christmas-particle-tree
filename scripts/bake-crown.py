"""Bake indirect diffuse irradiance onto a fluted brass stamping, in metre units."""
import bpy
import sys
import numpy as np
from math import sin, cos, tau
from pathlib import Path

out = Path(sys.argv[-1])
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.samples = 64
scene.cycles.max_bounces = 4
scene.cycles.seed = 42
prefs = bpy.context.preferences.addons['cycles'].preferences
for mode in ('OPTIX', 'CUDA'):
    try:
        prefs.compute_device_type = mode
    except TypeError:
        continue
    prefs.refresh_devices()
    if any(d.type == mode for d in prefs.devices):
        for d in prefs.devices:
            d.use = d.type == mode
        scene.cycles.device = 'GPU'
        break
print('Cycles', scene.cycles.device, prefs.compute_device_type, flush=True)
# Profile runs from scalloped lip to the rolled, domed shoulder.
profile = [(0.194,0),(.201,.003),(.204,.01),(.201,.016),(.195,.021),
           (.191,.026),(.19,.036),(.179,.108),(.178,.116),(.183,.12),
           (.185,.13),(.181,.137),(.17,.14),(.163,.149),(.145,.156),
           (.091,.161),(.062,.164),(.056,.17),(.046,.176),(.001,.176)]
segments = 288
verts, faces = [], []
for i, (r, z) in enumerate(profile):
    for j in range(segments):
        angle = j * tau / segments
        flute = .5 + .5 * cos(angle * 24)
        rad = r + (.011 if i in (6,7) else .002) * flute
        h = z - max(0, .035-z)*.8*(.5+.5*cos(angle*12))
        verts.append((rad*cos(angle),rad*sin(angle),h))
        if i:
            a = (i-1)*segments+j
            b = (i-1)*segments+(j+1)%segments
            faces.append((a,b,b+segments,a+segments))
mesh = bpy.data.meshes.new('Fluted brass')
mesh.from_pydata(verts, [], faces)
mesh.update()
cap = bpy.data.objects.new('Crown',mesh)
scene.collection.objects.link(cap)
uv = mesh.uv_layers.new(name='Bake')
for f in mesh.polygons:
    f.use_smooth = True
    row, col = divmod(f.index, segments)
    for loop, x, y in zip(f.loop_indices,[0,1,1,0],[0,0,1,1]):
        uv.data[loop].uv = (.01+.98*(col+x)/segments, .02+.96*(row+y)/(len(profile)-1))

mat = bpy.data.materials.new('Crown')
mat.use_nodes = True
mesh.materials.append(mat)
tex = mat.node_tree.nodes.new('ShaderNodeTexImage')
mat.node_tree.nodes.active = tex
# Neutral test chamber. Only the cap is exported.
bpy.ops.mesh.primitive_cube_add(size=5)
chamber = bpy.context.object
wall = bpy.data.materials.new('Bounce')
wall.diffuse_color = (.62,.53,.45,1)
chamber.data.materials.append(wall)
bpy.ops.object.light_add(type='POINT')
lamp = bpy.context.object
lamp.data.shadow_soft_size = .4
bpy.ops.object.select_all(action='DESELECT')
cap.select_set(True)
bpy.context.view_layer.objects.active = cap
scene.view_settings.view_transform = 'Raw'
scene.render.image_settings.file_format = 'PNG'
scene.render.image_settings.color_mode = 'RGB'
scene.render.image_settings.color_depth = '16'
scene.render.dither_intensity = 0
for label, position, color in [
    ('window',(-1.6,-.5,1.8),(.30,.63,1)),
    ('fire',(1.5,-1,-1.3),(1,.25,.043)),
    ('tree',(.1,1.4,1),(1,.60,.17))
]:
    lamp.location = position
    lamp.data.color = color
    lamp.data.energy = 110
    image = bpy.data.images.new(label,512,128,float_buffer=True,alpha=False)
    image.colorspace_settings.name = 'Non-Color'
    tex.image = image
    bpy.ops.object.bake(type='DIFFUSE', pass_filter={'INDIRECT'}, margin=5)
    pixels = np.empty(512*128*4, dtype='f')
    image.pixels.foreach_get(pixels)
    rgb = pixels.reshape((-1,4))[:,:3]
    print(label, rgb.mean(axis=0), rgb.max(), flush=True)
    assert np.isfinite(rgb).all() and .0001 < rgb.mean() and rgb.max() < 4
    # Encode sqrt(L / 4). The receiving shader decodes before weighting.
    np.sqrt(rgb.clip(0,4)/4, out=rgb)
    image.pixels.foreach_set(pixels)
    image.save_render(str(out / (label+'.png')), scene=scene)
bpy.ops.export_scene.gltf(filepath=str(out/'crown.glb'), use_selection=True,
    export_format='GLB', export_materials='NONE', export_texcoords=True, export_yup=True)
