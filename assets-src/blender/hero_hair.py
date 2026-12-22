"""Hero 2.0. Otsatukka ja kupu omassa materiaalissa kypärää varten. Aja hero_face.py:n kautta."""
import math
import random

import bpy
import numpy as np
from mathutils import Vector as V
from mathutils.bvhtree import BVHTree


def hair_material():
    """Neljä tupsua. Pitkät kuidut yhtenäisinä, kärjissä vaihteleva tiheys."""
    rng = np.random.default_rng(1168)
    tiles = []
    for tile in range(4):
        t, x = np.indices((512, 128), dtype=float)
        t = 1 - t/511
        curl = [1, 2, 4, 1][tile]
        x += curl*np.sin(t*8 + x*.04) + curl*.48*np.cos(17*t + x*.1)
        x += .4*np.sin(t*28 + x*.13)
        def noise(n):
            return np.interp(x, np.linspace(0,127,n), rng.normal(size=n))
        fine = noise(125)
        bundle = noise(18)
        strand = fine*.17 + bundle*.119 + noise(52)*.1
        length = np.clip(.94 - .25*(abs(x-63)/63)**2 + .165*noise(95), .5, 1)
        edge = np.abs(x-63)/63
        alpha = (edge < .88-.31*t**3 + .15*fine) & (t < length)
        alpha &= (t>.11+.14*noise(99)) & (x > 3) & (x < 124)
        if tile == 2:
            alpha &= (noise(125) > -.55 + edge*.6)
        if tile == 3:
            alpha &= (noise(127) > .29 + edge*.45)
        lum = np.clip(1+strand+np.sin(8*t + x*.09)*.054 + .05*rng.normal(size=x.shape),.42,1.52)
        lum *= (1-.24*edge**3) * (.66+.34*np.minimum(1,t*5))
        rgb = np.clip([133,90,54]*lum[...,None] + np.maximum(0,fine[...,None])*[0,6,9],0,255)
        tiles.append(np.dstack([rgb/255,alpha]))
    im = bpy.data.images.new("Hero_hair_fibres",512,512,alpha=True)
    im.colorspace_settings.name = "sRGB"
    im.pixels.foreach_set(np.concatenate(tiles,axis=1).astype(np.float32).ravel())
    im.update()
    im.pack()
    m = bpy.data.materials.new("Hero_locks")
    m.use_nodes = True
    m.use_backface_culling = False
    nt = m.node_tree
    bs = nt.nodes.get("Principled BSDF")
    bs.inputs["Roughness"].default_value = .91
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = im
    tex.location = (-750,0)
    mask = nt.nodes.new("ShaderNodeMath")
    mask.operation = "GREATER_THAN"
    mask.location = (-430,-330)
    mask.inputs[1].default_value = .39
    nt.links.new(tex.outputs["Alpha"], mask.inputs[0])
    nt.links.new(mask.outputs[0], bs.inputs["Alpha"])
    nt.links.new(tex.outputs["Color"], bs.inputs["Base Color"])
    return m


def build_hair(rig,face):
    rng = random.Random(1682)
    rand = rng.uniform
    sin,cos,pi = math.sin,math.cos,math.pi
    verts,colors,uv,faces,slots,weights = [],[],[],[],[],[]
    bvh = BVHTree.FromPolygons([v.co*1000 for v in face.data.vertices],
                               [p.vertices[:] for p in face.data.polygons])

    def skin(x,z,fallback=-140):
        hit = bvh.ray_cast(V((x,-300,z)),V((0,1,0)))[0]
        return hit.y if hit else fallback

    def lock(points,width,normal=(0,-1,0),n=6,density=1,cap=False,shade=1,
             tile=None,long=False,bend=.13,taper=.24):
        pts = list(map(V,points))
        steps = len(pts)-1
        if tile is None:
            tile = rng.randrange(2)
        start = len(verts)
        for j in range(n+1):
            t = j/n
            k = min(steps-1,int(t*steps))
            f = t*steps-k
            a,b,c,d = [pts[min(steps,max(0,k+i))] for i in (-1,0,1,2)]
            u,v,w = (c-a)*.5,(2*a-5*b+4*c-d)*.5,(3*b-a-3*c+d)*.5
            p = b + f*(u+f*(v+f*w))
            axis = (u+f*(2*v+3*f*w)).normalized()
            direction = normal(p,t) if callable(normal) else V(normal)
            side = axis.cross(direction).normalized()
            out = side.cross(axis)
            rad = width*.5*(1-(1-taper)*t**3)
            for i in range(density+1):
                r = 2*i/density-1
                co = p + side*(r*rad) - out*(r*r*width*bend if density>1 else 0)
                # Parta ei saa kulkea korvalehden etupuolelta sen läpi.
                if not cap and not long and abs(co.x)>54 and co.z>1480:
                    co.y = min(co.y,-69+max(0,1512-co.z)*.42)
                # Kypärän reunan alla suortuvat painuvat takaraivoa vasten.
                if long:
                    tuck = .16*max(0, min(1, (co.z-1490)/60)) if not cap else 0
                    co.x *= 1-tuck
                    co.y -= (co.y+35)*tuck
                verts.append(co*.001)
                s = min(1,shade*(1-.18*r*r if density>1 else 1))
                colors.append((s,s,s,1))
                weights.append(min(.84,max(0,(1540-p.z)/190)) if long else 0)
                uv.append(((tile+.03+.94*i/density)/4,1-t))
                if i and j:
                    e = len(verts)-1
                    faces.append((e-density-2,e-density-1,e,e-1))
                    slots.append(int(cap or (long and p.z > 1555)))

    # Kupu säteittäin päälaelta. Etuhiukset päättyvät juuri kulmien yläpuolelle.
    for layer,count in enumerate((38,34)):
        for i in range(count):
            a = (i+layer*.52)*2*pi/count
            h = rand(1,5) + layer*7
            side = sin(a)
            front = cos(a)
            end = 1603 - 83*min(1,max(0,(.72-front)*1.8)) + rand(-4,4)
            end += 61*math.exp(-((front-.035)/.25)**2)
            pts = []
            for t in (0,.25,.5,.75,1):
                ang = a + .055*sin(t*4+a)
                phi = t*math.acos((end-1570)/126)
                rx = (85+h)*sin(phi)
                ry = (111+h)*sin(phi)
                z = 1570+(126+h)*cos(phi) - 5*sin(pi*t*.5)**8*front
                pts.append((rx*sin(ang)+5*(1-t),-36-ry*cos(ang),z))
            lock(pts,rand(46,57) if not layer else rand(19,30),
                 lambda p,t:V((side,-front,1.7*(1-t))),n=8,density=2,cap=True,
                 shade=rand(.63,.99) if layer else .53,taper=.88,bend=.065)

    # Pitkät kerrokset päälaelta niskaan ja olkapäille.
    for layer,count in enumerate((29,33)):
        for i in range(count):
            a = 1.79 + 2.71*i/(count-1)+rand(-.04,.04)
            x,y = sin(a),-cos(a)
            phase = rand(0,6)
            zend = 1360 + 51*abs(x) + rand(-20,17)
            pts = []
            for j in range(10):
                t = j/9
                z = 1610+(zend-1610)*t
                r = 78+layer*9+27*t+5*sin(phase+9*t)-18*(1-t)**4
                pts.append((r*x+4*sin(phase+9*t),-34+(r+16)*y+17*t+4*cos(8*t+phase),z))
            lock(pts,rand(48,54) if not layer else rand(26,35),(x,y,.05),n=13,density=2,
                 shade=rand(.6,.95) if layer else .45,long=True,taper=.42,bend=.07)

    # Pitkä päällimmäinen kerros peittää niskan jakolinjan.
    for i in range(32):
        a = 1.68 + 2.92*i/31
        x,y = sin(a),-cos(a)
        phase = rand(0,6)
        pts = []
        zend = 1340+38*abs(x)+rand(-15,25)
        for j in range(17):
            t = j/16
            z = 1674 + (zend-1674)*t
            r = 89+22*t-45*math.exp(-t*8)+5*sin(phase+12*t)
            pts.append((r*x+8*sin(phase+15*t),-35+(r+19)*y+16*t+5*cos(10*t+phase),z))
        lock(pts, rand(21,38),(x,y,.15),n=17,density=2,shade=rand(.54,.91),
             long=True,cap=True,taper=.61,tile=2 if i%2 else 1,bend=.045)

    for s in (-1,1):
        # Ohimoiden suortuvat korvan ylitse.
        for j in range(11):
            d = j*1.59
            lock([(s*34,-86+d,1662+d),(s*63,-104+d,1626+d),
                  (s*(80+d*.5),-79,1594+d),(s*(85+d*.45),-42,1580+d),
                  (s*86,-7,1567+d)],rand(14,24),(s,-.5,.1),n=7,density=2,
                 cap=True,shade=rand(.46,.93),tile=2)
        # Kulmakarvat.
        for j in range(7):
            pts = []
            for x,z in [(7,1578),(14,1579),(25,1583),(38,1587),(49,1586),(58,1581)]:
                z += rand(-1.6,1.6)+j*.82-3.8
                pts.append((s*x,skin(s*x,z)-1.4-j*.22,z))
            lock(pts,rand(5,9),n=6,density=2,shade=rand(.24,.62),bend=.09,tile=3 if j>1 else 2,taper=.34)
        # Parta seuraa alaleukaa. Lyhyet karvat muodostavat poskelle häipyvän reunan.
        for layer in range(4):
            for i in range(17):
                f = (i+rand(-.4,.4))/16
                x = 70*f
                z = 1489-9*sin(pi*f)+20*f**3+23*f**9+rand(-3,4)
                pts = []
                for t in (0,.26,.56,.82,1):
                    xx = x*(1-.17*t*t)+sin(7*t+i)*3
                    zz = z-(49+9*cos(f*pi)+rand(-3,4))*t
                    yy = skin(s*xx,max(zz,1468),-85)
                    yy = min(yy,-145+60*f**2+11*t*t)
                    yy += 33*t**4-9*sin(pi*t)-layer*2.7
                    pts.append((s*xx,yy,zz))
                lock(pts,rand(12,21),(s*f,-1,-.18),n=6,density=2,
                     shade=rand(.42,.85) if layer else .33,tile=layer,taper=.64,bend=.06)
        for i in range(16):
            f = i/15
            x = s*(29+37*f)
            z = 1511+12*f+37*f**4 + rand(-3,8)
            pts = []
            for t in (0,.35,.7,1):
                xx = x+s*(6*sin(t*pi)-6*t)
                zz = z-50*t
                yy = min(skin(xx,zz,-76),-145+60*(abs(xx)/70)**2)
                pts.append((xx,yy-3-7*sin(pi*t),zz))
            lock(pts,rand(17,25),(s*.9,-1,0),n=6,density=2,
                 shade=rand(.39,.73),tile=2,taper=.52)
        # Leuan alta nouseva tukikerros ja poskiparta.
        for j in range(18):
            r = j/17
            xx = (10+59*r)
            yy = -136 + 62*r*r
            lock([(s*xx,yy,1490+55*r**2),(s*xx,yy-3,1469+45*r**2),
                  (s*xx*.90,yy-6,1445+37*r**2),(s*xx*.7,yy+22,1421+34*r**2)],
                 23,(s,-.5,0),shade=rand(.31,.6),tile=2)
        for j in range(24):
            r = j/23
            yy = -125+56*r
            xx = 56+15*r
            lock([(s*xx,yy,1510+57*r),(s*(xx+6),yy,1503+45*r),
                  (s*xx,yy,1477+25*r),(s*xx*.72,yy-10,1442+10*r)],
                 24,(s,-.2,0),shade=rand(.38,.57),tile=2 if j%2 else 1)
        for j in range(12):
            dx = rand(-2,2)
            d = j*2.7
            lock([(s*(66+dx),-103+d,1507),(s*(63+dx),-101+d,1482),
                  (s*58,-91+d,1469),(s*42,-88+d,1449)],
                 20,(s,-.2,0),shade=rand(.38,.57),tile=1)
        # Viikset jakautuvat keskeltä.
        for j in range(9):
            h = j*.53
            lock([(-s*5,-150-h,1512-h+.11*j),(s*10,-153-h,1512-h+.11*j),
                  (s*23,-148-h,1507-h),(s*35,-141-h,1496-h),
                  (s*48,-136-h,1494-h+rand(-5,5))],rand(15,21),
                 (s*.15,-1,0),n=7,density=2,shade=rand(.39,.8),bend=.09,tile=2 if j else 1)

        # Lyhyitä, alas viistäviä kuituja viiksiin ja poskille.
        for j in range(13):
            d = j*1.65
            lock([(s*(d-.9),-151+d*.16,1519-d*.2),
                  (s*(d+2),-160+d*.19,1510-d*.15),
                  (s*(d*1.45+5),-156+d*.32,1501-d*.22)],
                 9,(0,-1,0),n=4,shade=rand(.47,.8),tile=3,taper=.62)
        for j in range(14):
            d = j*2
            lock([(s*(42+d),-121+d*1.25,1519+d*.86),
                  (s*(47+d*.88),-134+d*1.54,1497+d*.91),
                  (s*(49+d*.65),-134+d*1.31,1472+d*.68)],
                 13,(s,-1,0),n=5,shade=rand(.42,.71),tile=2,taper=.65)
        # Ohimoiden pehmeät suortuvat kiertyvät korvan ylitse.
        for j in range(12):
            h = j*1.45
            lock([(s*55,-116+h,1647+h),(s*74,-98+h,1606+h),
                  (s*86,-67,1588+h),(s*92,-29,1580+h),(s*96,2,1549+h)],
                  19,(s,-.2,.3),n=9,density=2,cap=True,tile=3,shade=rand(.5,.91))
        for j in range(10):
            h = j*4
            lock([(s*81,-16+h,1555),(s*(95+j*.4),-25+h,1502),
                  (s*(93+j*.9),-47+h,1453),(s*111,-59+h,1414),(s*(100+j*3),-75+h,1388+rand(-9,8))],
                 22,(s,-1,0),n=11,shade=rand(.63,.99),tile=2 if j%3 else 3,long=True)
    mesh = bpy.data.meshes.new("hero_hair")
    mesh.from_pydata(verts,[],faces)
    mesh.update()
    obj = bpy.data.objects.new(mesh.name,mesh)
    bpy.context.collection.objects.link(obj)
    mat = hair_material()
    mesh.materials.append(mat)
    cap = mat.copy()
    cap.name = "Hero_scalp"
    mesh.materials.append(cap)
    layer = mesh.uv_layers.new()
    for p,slot in zip(mesh.polygons,slots):
        p.use_smooth = True
        p.material_index = slot
        for i in p.loop_indices:
            layer.data[i].uv = uv[mesh.loops[i].vertex_index]
    attr = mesh.color_attributes.new(name="COLOR_0",type="BYTE_COLOR",domain="POINT")
    attr.data.foreach_set("color",np.array(colors,dtype=np.float32).ravel())
    head = obj.vertex_groups.new(name="head")
    neck = obj.vertex_groups.new(name="neck")
    for i,w in enumerate(weights):
        head.add([i],1-w,'REPLACE')
        if w:
            neck.add([i],w,'REPLACE')
    obj.parent = rig
    obj.modifiers.new("Skin","ARMATURE").object = rig
    print("Hair triangles",len(mesh.loop_triangles))
    return obj
