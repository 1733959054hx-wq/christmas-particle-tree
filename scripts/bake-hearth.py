"""Blender 4.5 Cycles. Six irradiance lobes per probe in the cabin's world coordinates."""
import bpy
import sys
import numpy as np
from pathlib import Path
from math import sin, cos, pi

out = Path(sys.argv[-1])
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.samples = 96
scene.cycles.max_bounces = 4
scene.cycles.diffuse_bounces = 4
scene.cycles.seed = 622
prefs = bpy.context.preferences.addons['cycles'].preferences
for mode in ('OPTIX','CUDA'):
    try:
        prefs.compute_device_type = mode
    except TypeError:
        continue
    prefs.refresh_devices()
    if any(d.type==mode for d in prefs.devices):
        for d in prefs.devices:
            d.use = d.type==mode
        scene.cycles.device='GPU'
        break
print('Cycles:',scene.cycles.device,prefs.compute_device_type,flush=True)

# Coarse transport geometry. Coordinates match cabin.ts, hearth.ts and fireplace.ts.
# Geometry and light colours are separated to allow independent gains in the shader.
def block(x,y,z,w,h,d,rho=.44):
    bpy.ops.mesh.primitive_cube_add(size=1,location=(x,y,z))
    obj=bpy.context.object
    obj.dimensions=(w,h,d)
    m=bpy.data.materials.new('Diffuse')
    m.diffuse_color=(rho,rho,rho,1)
    obj.data.materials.append(m)
block(6,-4.32,-1,27,.28,23,.48)
block(6,7.6,-1,27,.4,23,.45)
block(6,1,10,27,13,.2,.28)
for x in (-7,19):
    block(x,1,-1,.2,13,23)
block(-2.8,1,-9,8.6,13,.55)
block(12.7,1,-9,13.1,13,.55)
block(3.8,-3.5,-9,5,1.6,.55)
block(3.8,6,-9,5,3.2,.55)
for x in (1.1,6.55):
    block(x,1,-7.6,.75,9,.38,.24)
block(10.95,3.65,-8,6.15,7,1.1)
block(10.95,-1.86,-8.41,5,4.21,.4)
for x in (7.99,13.91):
    block(x,-1.82,-7.34,1.53,4.36,2.63)
block(10.95,.46,-7.07,8.17,.46,3.22)
block(10.95,-3.92,-6.66,8.11,.45,3.26)
block(16.98,-2.38,-7.48,1.9,3.5,1.35,.28)
block(8,-3.34,3.3,4.6,.26,4.6)
for x,z,w,h in [(-2.34,-.37,1.25,1.35),(-1,.27,1.41,.91),(.84,-.26,1.6,1.21),(2.06,.27,.92,.81)]:
    block(x,-4.16+h/2,z,w,h,w*.87,.41)
for j in range(6):
    bpy.ops.mesh.primitive_cone_add(vertices=18,radius1=2.52-.37*j,radius2=.04,depth=2.64,
        location=(-.6,-1.39+j*.946,-2.5),rotation=(-pi/2,0,0))
    leaf=bpy.data.materials.new('Fir')
    leaf.diffuse_color=(.15,.15,.15,1)
    bpy.context.object.data.materials.append(leaf)

sources=[[(3.82,.84,-7.18,750,1.85)],[(11.1,-2.48,-6.04,370,.81),(10,1.64,-4.22,137,.66)],[]]
for i in range(30):
    a=i*2.4
    rad=3.13-i*.078
    sources[2].append((-.6+rad*sin(a),-2.63+i*.224,-2.5+rad*cos(a),17,.39))
lights=[]
for group in sources:
    lamps=[]
    for x,y,z,power,radius in group:
        bpy.ops.object.light_add(type='POINT',location=(x,y,z))
        light=bpy.context.object.data
        light.shadow_soft_size=radius
        lamps.append((light,power))
    lights.append(lamps)

# Pack eight slices per row, four rows per direction. One texel per oriented
# receiver. Receivers don't cast shadows or scatter light between probes.
width,height=384,576
v,u=np.indices((height,width))
face=v//96
ix=u%48
iy=v%24
iz=u//48+v%96//24*8
centers=np.stack([ix*.5-5,iy*.5-4.05,iz*.5-8.6],axis=-1)
normals=np.eye(3)[face//2]*(1-2*(face%2))[:,:,None]
s=np.roll(normals,1,axis=2)
t=np.cross(normals,s)
points=[]
uvs=[]
for a,b in [(-1,-1),(1,-1),(1,1),(-1,1)]:
    points.append(centers+.003*(a*s+b*t))
    uvs.append(np.stack([(u+.5+a*.474)/width,(v+.5+b*.474)/height],axis=-1))
count=width*height
mesh=bpy.data.meshes.new('Gather')
mesh.vertices.add(4*count)
mesh.vertices.foreach_set('co',np.stack(points,axis=2).astype('f').ravel())
mesh.loops.add(4*count)
mesh.loops.foreach_set('vertex_index',np.arange(count*4,dtype='i'))
mesh.polygons.add(count)
mesh.polygons.foreach_set('loop_start',np.arange(count,dtype='i')*4)
mesh.update()
mesh.uv_layers.new(name='Atlas').data.foreach_set('uv',np.stack(uvs,axis=2).astype('f').ravel())
receiver=bpy.data.objects.new('Probes',mesh)
scene.collection.objects.link(receiver)
receiver.visible_shadow=receiver.visible_diffuse=receiver.visible_glossy=False
bpy.ops.object.select_all(action='DESELECT')
receiver.select_set(True)
bpy.context.view_layer.objects.active=receiver
mat=bpy.data.materials.new('White')
mat.use_nodes=True
mesh.materials.append(mat)
tex=mat.node_tree.nodes.new('ShaderNodeTexImage')
mat.node_tree.nodes.active=tex
image=bpy.data.images.new('Irradiance',width,height,float_buffer=True,alpha=False)
image.colorspace_settings.name='Non-Color'
tex.image=image
packed=np.ones((height,width,4),dtype='f')
for i,name in enumerate(('window','fire','tree')):
    for j,lamps in enumerate(lights):
        for lamp,power in lamps:
            lamp.energy=power if i==j else 0
    bpy.ops.object.bake(type='DIFFUSE',pass_filter={'INDIRECT'},margin=0)
    raw=np.empty(width*height*4,dtype='f')
    image.pixels.foreach_get(raw)
    values=raw.reshape((height,width,4))[:,:,0]
    print(name,'mean, p95, max',values.mean(),np.percentile(values,95),values.max(),flush=True)
    assert np.isfinite(values).all() and values.mean()>1e-5
    # Filter neighbours only within the same physical volume, never across atlas seams.
    grid=values.reshape(6,4,24,8,48).transpose(0,1,3,2,4).reshape(6,32,24,48)
    for axis in (1,2,3):
        indices=np.arange(grid.shape[axis])
        grid=.52*grid+.24*(np.take(grid,indices-1,axis,mode='clip')+np.take(grid,indices+1,axis,mode='clip'))
    values=grid.reshape(6,4,8,24,48).transpose(0,1,3,2,4).reshape(height,width)
    packed[:,:,i]=np.sqrt(np.clip(values,0,1))
image.pixels.foreach_set(packed.ravel())
scene.view_settings.view_transform='Raw'
scene.render.image_settings.file_format='PNG'
scene.render.image_settings.color_mode='RGB'
scene.render.image_settings.color_depth='8'
scene.render.dither_intensity=0
image.save_render(str(out/'cabin-light.png'),scene=scene)
