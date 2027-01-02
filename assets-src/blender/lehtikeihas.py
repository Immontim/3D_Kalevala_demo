"""Lehtikeihäs: lyhyt yhden käden keihäs, jossa on leveä lehtiterä ja perässä rautainen vastapainorengas.
blender --background --factory-startup --python-exit-code 1 --python assets-src/blender/lehtikeihas.py -- [preview]
Tulos assets/lehtikeihas.glb, solmu `lehtikeihas`. Sama kehys kuin miekalla ja vanhalla keihäällä: ote origossa, kärki -Y (peli +Z),
terän leveys X, lappeet ±Z. Origo on laskettu painopiste (tilavuudet ja tiheydet alla), joten ote on siinä, missä keihäs on tasapainossa.
Varren säde on enintään 12,6 mm, jotta se mahtuu veistettyyn nyrkkiin (13 mm, hero_grip.py). Mitat millimetreinä.
"""
from math import sin, cos, pi, tau, sqrt
from pathlib import Path
import sys
import bpy
import numpy as np
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[2]
sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
import hero_surfaces as surf

LENGTH, BLADE, SOCKET, WIDE = 1740, 262, 104, 31          # koko pituus, terä, putki, terän puolileveys
bpy.ops.wm.read_factory_settings(use_empty=True)
rgb, h, r = surf.tile_maps('wood', seed=51)
wood = surf.material('wood', (rgb*[1.0, 1.02, 1.05], h, r))
rgb, h, r = surf.tile_maps('iron', seed=52)
lum = rgb.mean(axis=-1, keepdims=True)
iron = surf.material('iron', ((lum+.3*(rgb-lum))*[1.12, 1.14, 1.18], h*.7, r*.85))
rgb, h, r = surf.tile_maps('leather', seed=53)
hide = surf.material('leather', (rgb*.72, h, r))
wood.name, iron.name, hide.name = 'L_puu', 'L_rauta', 'L_nahka'
verts, faces, slots, uvs, smooth_faces = [], [], [], [], []


def lathe(rows, slot, n=10, tile=90., weave=False):
    """rows = [(etäisyys perästä, säde)]"""
    start = len(verts)
    for j, (y, rad) in enumerate(rows):
        for i in range(n):
            a = tau*i/n
            verts.append((rad*cos(a), -y, rad*sin(a)))
        if j:
            for i in range(n):
                k = (i+1) % n
                p = start+(j-1)*n
                faces.append((p+i, p+k, p+n+k, p+n+i))
                slots.append(slot)
                y0 = rows[j-1][0]
                u0, u1 = i/n, (i+1)/n
                uvs.extend([(u0, y0/tile), (u1, y0/tile), (u1, y/tile), (u0, y/tile)])


# Laske painopiste: varsi saarnea, pää ja rengas rautaa.
RHO = {0: 680e-9, 1: 7800e-9}
shaft = [(4, 9), (30, 10.6), (300, 11.6), (760, 11.8), (1200, 11.2), (LENGTH-BLADE-20, 10.2)]
ring = [(14, 11), (15, 19), (20, 24.5), (29, 27), (43, 27), (52, 24.5), (57, 19), (58, 11)]
mass = moment = 0
for (a, ra), (b, rb) in zip(shaft, shaft[1:]):
    m = pi*((ra+rb)/2)**2*(b-a)*RHO[0]
    mass, moment = mass+m, moment+m*(a+b)/2
m = sum(pi*(((ra+rb)/2)**2-11**2)*(b-a) for (a, ra), (b, rb) in zip(ring, ring[1:]))*RHO[1]
mass, moment, ring_m = mass+m, moment+m*36, m
head_m = (WIDE*BLADE*.62*2*3.1 + pi*(13.2**2-10.3**2)*SOCKET)*RHO[1]
mass, moment = mass+head_m, moment+head_m*(LENGTH-BLADE*.72)
BALANCE = moment/mass
print('PAINO kg', round(mass, 2), 'rengas', round(ring_m, 2), 'pää', round(head_m, 2), 'painopiste perästä mm', round(BALANCE))

lathe([(0, .1), (1, 8), *shaft], 0)
lathe([(8, 10.9), (9, 12.6), (74, 12.9), (76, 11)], 1)       # peräholkki renkaan alla
lathe(ring, 1, 16, 60)
for y in (24, 48):                                           # taotut urat renkaassa
    lathe([(y-1.6, 24), (y, 27.6), (y+1.6, 24)], 1, 16, 60)
wrap = [(BALANCE-66, 11)]
for k in range(12):                                          # nahkapunos otteessa
    y = BALANCE-64+k*10.8
    wrap += [(y, 11.9), (y+2, 12.6), (y+8.6, 12.5), (y+10.4, 11.9)]
lathe([*wrap, (BALANCE+68, 11)], 2, 10, 40)
base = LENGTH-BLADE
lathe([(base-SOCKET+18, 10.4), (base-SOCKET+18.5, 13.4), (base-SOCKET+24, 14.2), (base-SOCKET+31, 13.2), (base-30, 11.6), (base+4, 9.4), (base+40, 6.2), (base+75, 3)], 1, 12)
for s in (1, -1):                                            # naula putken läpi
    i = len(verts)
    y = base-SOCKET+48
    verts += [(0, -y, s*16.2)]+[(4.2*cos(tau*k/6), -y+4.2*sin(tau*k/6), s*11.5) for k in range(6)]
    for k in range(6):
        f = (i, i+1+k, i+1+(k+1) % 6)
        faces.append(f)
        slots.append(1)
        uvs.extend([(.1, .1), (.13, .1), (.1, .13)])


def half(t):
    """Lehtiterän puolileveys: kapea kaula, levein kohta 36 %:ssa, pitkä kaareva kärki."""
    if t < .36:
        q = t/.36
        return 8.5+(WIDE-8.5)*(sin(pi*(q-.5))*.5+.5)**.85
    q = (t-.36)/.64
    return WIDE*max(0, 1-q**2.0)**.82*(1-.10*q)


T = [0, .05, .1, .15, .2, .26, .32, .38, .46, .54, .62, .7, .78, .85, .91, .96]
start = len(verts)
for t in T:
    w = half(t)
    y = base+BLADE*t
    rib = 5.2*(1-t)**.7+1.1
    edge_w = .74*w
    flat = 1.9*(1-.5*t)
    # Poikkileikkaus: harja, harjan juuri, hionnan raja, särmä ja sama toisin päin.
    sec = [(0, rib), (min(5, .3*w), flat+.5), (edge_w, flat*.8), (w, 0), (edge_w, -flat*.8), (min(5, .3*w), -flat-.5), (0, -rib),
           (-min(5, .3*w), -flat-.5), (-edge_w, -flat*.8), (-w, 0), (-edge_w, flat*.8), (-min(5, .3*w), flat+.5)]
    verts += [(x, -y, z) for x, z in sec]
for j in range(len(T)-1):
    for i in range(12):
        k = (i+1) % 12
        a = start+j*12
        q = (a+i, a+k, a+12+k, a+12+i)
        faces.append(q)
        slots.append(1)
        uvs.extend([(verts[v][0]/80+.5, verts[v][1]/80) for v in q])
verts.append((0, -LENGTH, 0))
a = start+(len(T)-1)*12
for i in range(12):
    q = (a+i, a+(i+1) % 12, len(verts)-1)
    faces.append(q)
    slots.append(1)
    uvs.extend([(verts[v][0]/80+.5, verts[v][1]/80) for v in q])
blade_from = start

me = bpy.data.meshes.new('lehtikeihas')
me.from_pydata([(x*.001, (y+BALANCE)*.001, z*.001) for x, y, z in verts], [], faces)
for m in (wood, iron, hide):
    me.materials.append(m)
uv = me.uv_layers.new(name='UVMap')
uv.data.foreach_set('uv', np.asarray(uvs, np.float32).ravel())
for p, s in zip(me.polygons, slots):
    p.material_index, p.use_smooth = s, True
import bmesh
bm = bmesh.new()
bm.from_mesh(me)
bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
bm.to_mesh(me)
bm.free()
me.set_sharp_from_angle(angle=.66)
o = bpy.data.objects.new('lehtikeihas', me)
bpy.context.collection.objects.link(o)
bpy.ops.object.select_all(action='SELECT')
out = ROOT/'assets/lehtikeihas.glb'
bpy.ops.export_scene.gltf(filepath=str(out), export_format='GLB', use_selection=True, export_image_format='WEBP', export_image_quality=86)
me.calc_loop_triangles()
y = [v.co.y for v in me.vertices]
print('LEHTIKEIHAS', len(me.loop_triangles), out.stat().st_size, 'kärki', round(-min(y), 3), 'terä alkaa', round((base-BALANCE)*.001, 3), 'perä', round(max(y), 3))

if 'preview' in sys.argv:
    s = bpy.context.scene
    s.render.engine, s.cycles.samples, s.cycles.use_denoising = 'CYCLES', 16, True
    s.world = bpy.data.worlds.new('Sky')
    s.world.color = (.25, .25, .25)
    for xyz, power in [((-.8, -1, 1.5), 50), ((1, .6, 1), 30)]:
        bpy.ops.object.light_add(type='AREA', location=xyz)
        bpy.context.object.rotation_euler = (-Vector(xyz)).to_track_quat('-Z', 'Y').to_euler()
        bpy.context.object.data.energy = power
    bpy.ops.object.camera_add()
    cam = s.camera = bpy.context.object
    cam.data.type = 'ORTHO'
    for name, at, scale, size in (('koko', (min(y)+max(y))/2, 1.8, (1500, 260)), ('tera', -(base+40-BALANCE)*.001, .5, (1100, 360)), ('pera', max(y)-.05, .25, (700, 360))):
        s.render.resolution_x, s.render.resolution_y = size
        cam.data.ortho_scale = scale
        cam.location = (.25, at, 1)
        d = (Vector((0, at, 0))-cam.location).normalized()
        up = Vector((1, 0, .25))
        right = d.cross(up).normalized()
        from mathutils import Matrix
        cam.rotation_euler = Matrix((right, right.cross(d), -d)).transposed().to_euler()
        s.render.filepath = str(ROOT/f'assets-src/cards/keihas_lehti_{name}.png')
        bpy.ops.render.render(write_still=True)
