"""Väinämöinen. Ajo projektin juuresta:
blender --background --factory-startup --python-exit-code 1 --python assets-src/blender/char_vainamoinen.py -- build
Lähteet kuten runolaulajalla. Oma kopio ja materiaalit output/vaino, tiedostot assets/vainamoinen.glb
ja assets-src/vainamoinen/vainamoinen.blend. Origo maassa, istuin 38 cm, kasvot pelissä +Z.
Kiinnitä kantele nollasijaintiin mount_kantele-solmuun. Ilman soitinta vain istuu-leike.
Vaihda build -> verify tarkistaaksesi viedyn tiedoston Blenderin uudelleentuonnissa.
Valinnalla verify movie tallentuvat lisäksi normaalinopeuden MP4-leikkeet (30 fps).
"""
from pathlib import Path
import bpy, os, shutil, sys

FOLK_DIR = os.path.dirname(os.path.abspath(__file__))
ROOT_V = Path(FOLK_DIR).parents[1]
OUT_V = ROOT_V / 'output' / 'vaino'
OUT_V.mkdir(exist_ok=True, parents=True)
os.environ['KALEVALA_TEXDIR'] = str(OUT_V)
if "verify" not in sys.argv:
    for source in ["characters.blend", "textures/hh_weave_diff.png", "textures/hh_weave_nor.png"]:
        shutil.copyfile(ROOT_V / 'assets-src' / source, OUT_V / Path(source).name)
    bpy.ops.wm.open_mainfile(filepath=str(OUT_V / 'characters.blend'))
exec(open(os.path.join(FOLK_DIR, "char_runolaulaja.py"), encoding="utf-8").read())

# Runolaulajan rakentaja hakee osafunktiot tästä ajokohtaisesta nimiavaruudesta.
CHAR, RIG_R, COL_R = "char_vainamoinen", "RIG_VAINO", "VAINAMOINEN"
RUNO_SCALE.update({"chest": (.99, 1.14), "spine": (.97, 1.08), "head": (1.01, 1.01),
                   "upper_arm": (.99, 1.1), "forearm": (.99, 1.07)})
SKIN = (.61, .375, .268)
HAIR = (.64, .583, .50)
CLOTH[:] = [.285, .29, .176]
RED[:] = [.718, .508, .253]
pi, sin, cos = math.pi, math.sin, math.cos
head_w = {"head": 1.0}
bronze = (.66, .39, .142)
old_face, old_skin, old_runo = face_px, skin_parts, runo_materials
base_assemble = assemble

def runo_materials():
    old_runo()
    # Sama kankaan sidos, neutraali pohja. Viitan ja lakin sävyt vertex-väreillä.
    raw = get_px(bpy.data.images["linen_diff"])[..., :3].mean(axis=-1, keepdims=True)
    wool = np.clip(.81 + 1.45 * (raw / raw.mean() - 1), .25, 1)
    CM["villa"] = pbr("V_Villa", img_from_px(np.repeat(wool, 3, -1), "v_villa"),
                      bpy.data.images["linen_nor"], rough=.96, twosided=True)
    y,x = np.mgrid[-1:1:128j,-1:1:128j]
    r = np.hypot(x,y)
    fibers = .8 + .12*np.sin(75*np.arctan2(y,x)+4*r) + .1*np.sin(97*np.arctan2(y,x))
    iris = fibers[...,None]*np.array([.355,.412,.397]) * (1.16-y[...,None]*.63)
    iris[r<.199] = [.062,.054,.044]
    iris[r>.431] = [.147,.126,.112]
    iris[r>.488] = [.72,.685,.638]
    iris += .80*np.exp(-((x+.167)**2+(y-.123)**2)/.003)[...,None]
    CM["silma"] = pbr("V_Silma", img_from_px(iris.clip(0,1).astype(np.float32), "v_silma"), rough=.36)
    # Sään pureman kämmenselän uurteet ja ihon värivaihtelu.
    y,x=np.mgrid[0:256,0:256].astype(np.float32)/256
    r=np.random.default_rng(814)
    h=r.normal(0,.045,x.shape)
    for i in range(120):
        cx,cy=r.uniform(0,1,2)
        dx,dy=(x-cx+.5)%1-.5,(y-cy+.5)%1-.5
        breadth=r.uniform(.003,.011)
        h-=r.uniform(.12,.45)*np.exp(-((dy+r.uniform(-1,1)*dx+.009*sin(i)*np.sin(55*dx))/breadth)**2-(dx/.062)**2)
    color=(.925+.56*h)[...,None]*np.array([.92,.865,.806])
    gy,gx=np.gradient(h)
    normal=np.stack([.5-.36*gx,.5-.36*gy,np.ones_like(h)],axis=-1)
    CM["kasi"]=pbr("V_Kasi",img_from_px(color.clip(0,1).astype(np.float32),"v_kasi"),
                   img_from_px(normal.clip(0,1).astype(np.float32),"v_kasi_nor","Non-Color"),rough=.72)
    return CM

def face_px(n=512):
    col, nr = old_face(n)
    hw, z0, hz = FACE_UV
    y, x = np.mgrid[0:n, 0:n].astype(np.float32)
    a, z = np.abs((x / n * 2 - 1) * hw), z0 + y / n * hz
    def spot(cx, cz, w, h):
        return np.exp(-((a-cx)/w)**2-((z-cz)/h)**2)
    # Kulmaluiden tummat alapinnat ja ikääntyneen poskiluun alla oleva painuma.
    r = np.random.default_rng(42)
    occl = .40*spot(.031, 1.578, .026, .012) + .21*spot(.047, 1.519, .016, .02)
    occl += .19*spot(.012, 1.527, .008, .004) + .12*spot(.03, 1.561, .019, .01)
    occl += .30*spot(.009, 1.594, .002, .013)
    col *= (1 - occl + r.normal(0, .027, z.shape))[...,None]
    nr[...,:2] = .5 + (nr[...,:2] - .5) * 1.25 + r.normal(0,.026,nr[...,:2].shape)
    return col.clip(0,1), nr.clip(0,1)

def skin_parts(*args, **kwargs):
    head, hands, eyes = old_skin(*args, **kwargs)
    for c in head.co:
        a, z = abs(c.x), c.z
        if c.y > -.077:
            continue
        def spot(cx, cz, w, h):
            return math.exp(-((a-cx)/w)**2-((z-cz)/h)**2)
        nose = spot(0,1.545,.014,.025)
        brow = spot(.022,1.593,.025,.009)
        c.y += -.009*nose - .006*brow - .004*spot(.044,1.548,.020,.013) + .004*spot(.055,1.521,.015,.013)
        c.z -= .006*nose + .003*brow + .002*spot(.024,1.580,.016,.005)
        if .014<a<.053 and 1.574<z<1.587:
            c.z -= .0002*spot(.031,1.577,.021,.005)
            c.y -= .0006
    def eye_uv(v):
        return ((v.x - math.copysign(.0329,v.x))/.024+.5, (v.z-1.5726)/.024+.5)
    eyes.faces = [(idx, "silma", [eye_uv(eyes.co[i]) for i in idx], (.93,.93,.93), True)
                  for idx,*_ in eyes.faces]
    def hand_uv(c):
        return ((abs(c.x)-.65*c.z)/.131,(c.y+.29*c.z)/.131)
    hands.faces=[(idx,"kasi",[hand_uv(hands.co[i]) for i in idx],SKIN,sm) for idx,m,uv,col,sm in hands.faces]
    return [head, hands, eyes]

def wool_cap():
    p = Part()
    charcoal, red = (.045,.034,.033), (.51,.095,.045)
    # Ovenkaarimainen otsareuna kaartuu niskaan päin alas.
    profile = [(.888,-.001),(.994,-.004),(1.02,0),(1.023,.005),(1.023,.008),
               (1.02,.026),(1.018,.029),(1.01,.035),(.964,.038),(.934,.055),
               (.84,.072),(.69,.088),(.46,.101),(.24,.107),(.001,.109)]
    def at(a, r, h):
        return V((.102*r*sin(a),-.029-.123*r*cos(a),1.597+h+.025*r*cos(a)))
    n = 64
    rows = [[p.v(at(i*2*pi/n, r,h),head_w) for i in range(n)] for r,h in profile]
    for j in range(len(rows)-1):
        for i in range(n):
            l=(i+1)%n
            p.f([rows[j][i],rows[j][l],rows[j+1][l],rows[j+1][i]], "villa",
                [(u*3/n,profile[v][1]*6) for u,v in [(i,j),(i+1,j),(i+1,j+1),(i,j+1)]],
                red if j in (3,5) else charcoal)
    # Nostetut vinoneliöt ja pisteet kirjotun reunan keskellä.
    for i in range(20):
        def stitch(u,v):
            return at((i+u)*2*pi/20,1.026,.017+v*.0085)
        for t in (1,-1):
            path = [stitch(0,0),stitch(.5,t),stitch(1,0)]
            p.extend(tube_part(path,[.00115]*3,4,"villa",head_w,red,cap=False))
        p.extend(tube_part([stitch(.44,0),stitch(.56,0)],[.0019]*2,4,"villa",head_w,red))
    return p

def runo_hair(C, head):
    p, rng = Part(), random.Random(58)
    tree = BVHTree.FromPolygons(head.co, [x[0] for x in head.faces])
    # Kulmien sisäpäät alhaalla. Liitos silmäkuopan taitteeseen mitataan pinnasta.
    for s in (-1,1):
        for i in range(20):
            start = .010 + i*.0021
            path = []
            offset = rng.uniform(-.003, .003)
            for k in range(5):
                x = start + .004*k
                z = 1.5806 + .015*sin((x-.009)*34) + offset + .0013*sin(k*.95)
                c = tree.ray_cast(V((s*x,-.4,z)),V((0,1,0)))[0]
                path.append(c+V((0,-.0015-.001*sin(k*.72),0)))
            lock(p,path,rng.uniform(.0018,.004),tint(rng,(.38,.323,.26),rng.random()*.55),
                 lambda c:head_w,flat=.54,sides=2,outfn=lambda c:V((0,-1,.16)))
    def hw(c):
        k = smoothstep(1.35,1.52,c.z)
        return {"head":.18+.82*k,"chest":.82*(1-k)}
    # Hopeiset pitkät suortuvat laskeutuvat korvien edestä hartian molemmin puolin.
    for layer,count in enumerate((42,33,44,37)):
        for i in range(count):
            a = (i/(count-1)-.5)*4.45 + rng.uniform(-.024,.024)
            ph = rng.uniform(0,2*pi)
            z0 = 1.622-.023*cos(a)
            back=smoothstep(1.81,1.21,abs(a))
            zend = 1.24 + .125*back + rng.uniform(-.020,.074)
            path=[]
            for j in range(17):
                t = j/16
                flare = smoothstep(.08,.95,t)
                ripple = smoothstep(0,.35,t)*((.004+.005*t)*sin(t*9+ph) + .006*layer)
                wave=sin(10*t+3*a+ph*.33)
                radius = .083 + ripple + (.092-.067*back)*flare
                x = sin(a)*radius + .015*t*wave
                y = -.026 + cos(a)*(.097+(.076-.066*back)*flare+ripple)
                if abs(a)>1.65:
                    y -= (abs(a)-1.65)*.129*t+.013*t*wave
                path.append(V((x,y,z0+(zend-z0)*t)))
            lock(p,path,rng.uniform(.011,.016) if layer<2 else rng.uniform(.0007,.0056),
                 tint(rng,HAIR,layer*.12),hw,flat=.22,sides=2 if layer<2 else 1,
                 outfn=lambda c: V((c.x,c.y+.026,0)),blunt=.72)
    return [wool_cap(),p]

def beard_w(c):
    k=smoothstep(1.246,1.461,c.z)
    return {"head":k,"chest":1-k}

def beard_surface(u,s):
    a=abs(u)
    top=V((.078*sin(u*1.45),-.148+.111*a**2.1,1.488+.067*a**1.9))
    bot=V((.021*u,-.18+.023*a*a,1.192+.132*a**1.8))
    c=top.lerp(bot,s)
    c.y -= (.037-.016*a)*sin(pi*min(1.0,s*1.42))
    c.x *= 1+.17*sin(pi*s)
    c.x += .008*sin(11*s)*s + .005*sin(u*6+s*10)*min(1,s*3)
    return c

def wide_beard(C):
    p=Part()
    rng=random.Random(67)
    # Parran sisus, jolle vain kapea, suortuviin sekoittuva tumma reuna.
    rings=[]
    n=26
    for row in range(14):
        ring=[]
        t=.92*row/13
        for i in range(n):
            a=2*pi*i/n
            c=beard_surface(sin(a),t)
            c.y+=.004+(.022-.009*t)*(1-cos(a))
            ring.append(p.v(c,beard_w(c)))
        rings.append(ring)
    for j in range(len(rings)-1):
        for i in range(n):
            q=[(j,i),(j+1,i),(j+1,i+1),(j,i+1)]
            p.f([rings[l][k%n] for l,k in q],"hius",[(k*.26,l*.2) for l,k in q],(.315,.272,.22))
    # Viikset jakautuvat nenän alla. Suortuvat kaartuvat suupielistä partaan.
    for sign in (-1,1):
        for i in range(39):
            start = rng.uniform(-.003,.009)
            height=rng.uniform(-.01,.002)
            depth=rng.uniform(.000,.009)
            end=rng.uniform(.78,1.10)
            spread=rng.uniform(.026,.055)
            path = []
            for j in range(12):
                t = j/11*end
                x=start+spread*t + .005*sin(t*pi) - .006*t*(i%3)
                y=-.152-depth-.003*sin(t*pi*2)+.005*t*t
                path.append(V((sign*x,y,1.523+height-.025*t-.039*t*t+.002*sin(t*pi*2+i))))
            lock(p,path,rng.uniform(.0012,.0038),tint(rng,HAIR,.13),lambda c:head_w,
                 flat=.24,sides=2 if i<17 else 1,outfn=lambda c: V((c.x,-.12,0)),shade=.49,blunt=.53)
    for i in range(176):
        u=2*(i%44)/43-1+rng.uniform(-.017,.017)
        ph=rng.uniform(0,6.28)
        start=rng.uniform(-.032,.04) if i<88 else rng.uniform(-.052,.23)
        end=rng.uniform(.82,1.06) if i<88 else rng.uniform(.53,1.12)
        path=[]
        for j in range(17):
            t=j/16
            c=beard_surface(u,start+(end-start)*t)
            c.x += (.002+.004*t)*sin(11*t+ph)+.005*t*sin(6*t+ph)
            c.y -= .004*(i//44)+.004*sin(10*t+ph)
            path.append(c)
        shade=rng.uniform(.72,1.12)
        lock(p,path,rng.uniform(.0045,.008) if i<88 else rng.uniform(.0006,.0032),
             tint(rng,tuple(c*shade for c in HAIR),.20),beard_w,flat=.23,sides=2 if i<88 else 1,
             outfn=lambda c: V((c.x*.58,-.12,0)),shade=.38)
    return p




def cloak():
    # Omat olkalaskokset. Avoin edestä, kyynärpäiden takana vapaa reuna.
    p, w = Part(), {"chest":1}
    madder = (.237,.039,.024)
    sections = [
        (1.411,.085,.089,.0,.395), (1.429,.103,.108,.0,.409),
        (1.446,.149,.125,.0,.39), (1.425,.209,.154,.0,.44),
        (1.393,.262,.173,.0,.485), (1.348,.291,.187,.0,.574),
        (1.317,.319,.211,.0,.72), (1.269,.344,.215,.009,1.345),
        (1.153,.336,.21,.023,1.68),(.995,.330,.222,.019,1.68),
        (.826,.345,.237,.035,1.67),(.66,.375,.264,.04,1.65),
        (.571,.414,.277,.051,1.65),(.556,.414,.277,.051,1.65)]
    # Pehmeä, jatkuva olkalinja. Nurkat pyöristyvät ennen laskosten lisäämistä.
    sections = [np.array([*section,i]) for i,section in enumerate(sections)]
    for _ in range(2):
        sections = [sections[0]] + [a*(1-k)+b*k for a,b in zip(sections,sections[1:]) for k in (.25,.75)] + [sections[-1]]
    grid, n = [], 66
    for z,rx,ry,cy,limit,j in sections:
        row=[]
        for i in range(n+1):
            t=i/n
            a=limit+(2*pi-2*limit)*t
            fold=(sin(t*10*2*pi+j*.23)+.36*sin(t*17*2*pi-j*.19))*(.002+.00118*j)
            x=(rx+fold)*sin(a)
            y=cy-(ry+fold)*cos(a)
            edge = abs(2*t-1)
            h=z + fold*.42 - .052*edge**4 + (.02*cos(a*3.1) if j>=10 else 0)
            h += .004*sin(.67*i+j*1.72)*smoothstep(8.,5.,j)
            row.append(p.v((x,y,h), _zw(z) if z>1.05 else {"hips":1}))
        grid.append(row)
    for j in range(len(grid)-1):
        for i in range(n):
            ids=[(j,i),(j+1,i),(j+1,i+1),(j,i+1)]
            border = (i in (0,n-1) or j<3 or j>=len(grid)-4)
            p.f([grid[u][v] for u,v in ids],"villa",[(v*9/n,sections[u][0]*5) for u,v in ids],
                (.144,.022,.012) if border else madder)
    # Pronssinen aurinkosolki ja rinnuksen ketju.
    center=V((.137,-.154,1.335))
    d=V((.29,-1,.16)).normalized()
    u=V((1,.29,0)).normalized()
    v=d.cross(u)
    at=lambda r,a,h: center+d*h+r*(u*cos(a)+v*sin(a))
    p.extend(tube_part([center-d*.017,center,center+d*.006,center+d*.009],
                       [.021,.034,.033,.027],32,"metal",w,bronze))
    for r in (.009,.029):
        p.extend(tube_part([at(r,k*pi/16,.009) for k in range(33)],[.0016]*33,5,"metal",w,
                           (.91,.65,.29),cap=False))
    for k in range(16):
        a=k*pi/8
        p.extend(tube_part([at(.009,a,.009),at(.018,a+.067,.010),at(.026,a,.009)],
                           [.0008,.0023,.001],5,"metal",w,(.9,.63,.26),cap=False))
    def chain(t):
        return V((.13-.26*t,-.154-.019*sin(pi*t),1.313-.063*sin(pi*t)))
    for i in range(21):
        c=chain(i/20)
        axis=(chain((i+.5)/20)-chain((i-.5)/20)).normalized()
        cross=axis.cross(V((0,-1,.9 if i%2 else -.35))).normalized()
        path=[c+axis*(.0095*cos(k*pi/5))+cross*(.0047*sin(k*pi/5)) for k in range(11)]
        p.extend(tube_part(path,[.00165]*11,4,"metal",w,bronze,cap=False))
    return p

def blade():
    # Huotra suuntautuu istuimen vierestä taakse, erillään kanteleen tapeista.
    p=Part()
    w={"hips":1}
    leather=(.38,.26,.185)
    def sword(origin,axis,length,width,grip):
        d=V(axis).normalized()
        def point(t):
            return V(origin)+d*t
        def piece(profile,mat,col,sides=10):
            part=tube_part([point(t) for t,_ in profile],[r for _,r in profile],sides,mat,w,col)
            p.extend(part)
        piece([(0,width),(.04,width),(length*.86,width*.78),(length,.004)],"leather",leather)
        piece([(.006,width+.002),(.016,width+.002)],"metal",bronze)
        piece([(length*.92,width*.51),(length+.003,.004)],"metal",bronze)
        piece([(-grip,.014),(-.012,.013)],"leather",(.53,.381,.269))
        piece([(-grip-.023,.007),(-grip-.011,.022),(-grip,.022)],"metal",bronze)
        piece([(-.016,width*1.35),(-.007,width*1.5),(-.005,width*1.3)],"metal",bronze)
        for t in (.027,.091):
            p.extend(tube_part([V((.143,-.052,1.006)),point(t)],[.012,.009],7,"leather",w,leather))
    sword((.266,-.117,.931),(.45,.235,-.88),.646,.024,.135)
    sword((.223,-.135,.94),(.34,.19,-.88),.17,.014,.081)
    return p

face_motion = {}

def assemble(name,parts,**kwargs):
    if name==CHAR:
        # Tallenna kasvojen alueet ennen mittasuhteiden muunnosta.
        index=0
        for p in parts:
            if any(m in ("kasvo","hius") for _,m,*_ in p.faces):
                for i,c in enumerate(p.co):
                    a,z=abs(c.x),c.z
                    if c.y<-.120 and a<.048 and 1.559<z<1.587 and a>.017:
                        if 1.5734<z<1.586:
                            face_motion[index+i]=("luomet", V((0,-.002,1.570-z))*smoothstep(1.586,1.577,z))
                        elif z<1.573:
                            face_motion[index+i]=("luomet",V((0,-.0012,.0014))*smoothstep(1.56,1.57,z))
                    if c.y<-.115 and 1.16<z<1.498 and a<.069:
                        k=smoothstep(.068,.022,a)*smoothstep(1.498,1.494,z)*smoothstep(1.17,1.449,z)
                        face_motion[index+i]=("leuka",V((0,-.002,-.008))*k)
            index+=len(p.co)
            # Jätä tunnusomaiset koristenauhat helmaan ja hihansuihin.
            for i,(idx,m,uv,col,sm) in enumerate(p.faces):
                if m=="kirj" and all(1.11 < p.co[v].z < 1.35 and abs(p.co[v].x)<.17 for v in idx):
                    p.faces[i]=(idx,"nuttu",[(p.co[v].x/.12,p.co[v].z/.12) for v in idx],col,sm)
        parts=parts+[cloak(),blade()]
    elif name=="kantele":
        # Vaalea kansi, polttokaiverrettu kyljen salmiakkijono.
        p=Part()
        for i in range(19):
            x=-.219+.027*i
            def pos(dx,h):
                a=x+dx
                return V((a,float(np.interp(a,*zip(*K_FAR)))-.0007,h))
            path=[pos(-.012,.017),pos(0,.026),pos(.012,.017),pos(0,.008),pos(-.012,.017)]
            p.extend(tube_part(path,[.00145]*5,4,"plain",{},(.135,.057,.022),cap=False))
        parts=parts+[p]
    return base_assemble(name,parts,**kwargs)

if 'probe' in sys.argv:
    runo_materials()
    print(build_runo()["tris"])
    shot([CHAR],str(OUT_V/"probe.png"),(0,-.106,1.411),.765,.11,.015,w=640,h=690,lens=62)
    shot([CHAR],str(OUT_V/"body.png"),(0,0,.79),3.12,.03,.045,w=530,h=760,lens=60)

base_drape = drape_sit
def drape_sit(*args):
    cloth=base_drape(*args)
    # Istuvan asennon polvilinja: y = -433 mm, yläreuna 533 mm (kovin kohta).
    knee=[(.296,.598),(.322,.585),(.348,.575),(.375,.567),(.402,.555),(.428,.538),
          (.445,.516),(.456,.49),(.462,.460),(.464,.43),(.462,.397),(.461,.369),(.462,.347)]
    for i,c in enumerate(cloth):
        row,col=divmod(i,SK_N)
        # Takahelman istuimelle painettu osa ei saa työntyä pohkeiden tai
        # etukirjonnan läpi. Tiivistä ylimääräinen pituus reisien alle.
        if c.y < -.144:
            c.y += (-.144-c.y)*.52*smoothstep(14,7,min(col,SK_N-col))
        if row<16:
            continue
        f=(col-36)/16
        k=smoothstep(15,21,row)*smoothstep(1.47,1.02,abs(f))
        y,z=knee[row-16]
        fold=.007*sin(19*f+row*.16)+.006*sin(32*f)
        mid=math.exp(-(f/.34)**2)
        # Etulieve laskeutuu keskilinjalla takahelman tasaisen, istuimelle jäävän reunan yli.
        target=V((.275*f,-y+fold+.026*mid+.039*smoothstep(.86,1.2,abs(f)),
                  z-.033*mid-.024*f*f+.006*sin(13*f+.17*row)-.034*smoothstep(23,28,row)))
        cloth[i]=c.lerp(target,k)
    return cloth


def awakes(t):
    p=listen_spec(t)
    h=smoothstep(.04,.63,t)
    p["pitch"].update({"neck":.155*(1-h), "head":(.218-.295*h-.05*sin(pi*h), .087*(1-h),.025*sin(pi*h))})
    return p

def talk(t):
    p=listen_spec(t)
    p["pitch"]["head"]=(-.076+.037*sin(4*pi*t)+.019*sin(10*pi*t),.049*sin(2*pi*t),.019*sin(4*pi*t))
    return p

def teach(t):
    p=talk(t)
    k=smoothstep(.05,.4,t)*smoothstep(.93,.73,t)
    h=p["hand_R"]
    def move(field, value):
        h[field]=V(h[field]).lerp(V(value),k)
    move("tip",(-.34+.076*sin(t*6*pi),-.427,1.04+.061*cos(6*pi*t)))
    move("fingers",(-.09,-.61,.80))
    move("palm",(.65,-.69,-.38))
    move("elbow",(-.85,.3,-.56))
    h["open"]=tuple(a+k*(b-a) for a,b in zip(h["open"],(.92,.9,.80)))
    return p

clips_v = {"istuu": lambda t:sit_spec(breath=sin(2*pi*t)), "soitto":play_spec, "kuuntelee":listen_spec,
           "havahtuu":awakes, "puhuu":talk, "opettaa":teach}

def expressions(name,t):
    opening=0
    if name in ("puhuu","opettaa","soitto"):
        speed=9 if name=="soitto" else 14
        opening=max(0, .48+.38*sin(speed*2*pi*t)+.2*sin(34*pi*t))*(sin(2*pi*t)**2*.7+.3)
        opening*=smoothstep(0,.09,t)*smoothstep(1,.92,t)
    blink=max(0,1-abs(t-.71667)*49)
    if name=="havahtuu":
        blink=1-smoothstep(.105,.18,t)
    return (1,blink,opening)

def make_clips(ob,rig):
    for key in ("luomet","leuka"):
        ob.shape_key_add(name=key,from_mix=False)
    keys=ob.data.shape_keys
    for i,(name,offset) in face_motion.items():
        keys.key_blocks[name].data[i].co+=offset
    for name,spec in clips_v.items():
        act=bpy.data.actions.new(name)
        act.use_fake_user=True
        rig.animation_data_create().action=act
        prev={}
        for frame in range(0,121,4):
            apply_pose(rig,spec(frame/120))
            for pb in rig.pose.bones:
                q=pb.rotation_quaternion.copy()
                if pb.name in prev and prev[pb.name].dot(q)<0:
                    q.negate()
                    pb.rotation_quaternion=q
                prev[pb.name]=q
                pb.keyframe_insert("rotation_quaternion", frame=frame)
            rig.pose.bones["hips"].keyframe_insert("location",frame=frame)
        keys.animation_data_create().action=act
        for frame in range(121):
            for target,k in zip(list(keys.key_blocks)[1:],expressions(name,frame/120)):
                target.value=k
                target.keyframe_insert("value",frame=frame)
    bpy.context.scene.render.fps=30

def animate_faces(path):
    # Blender 5.4 saattaa viedä vain yhden leikkeen avaimet, siksi oma näytteenotto.
    raw=path.read_bytes()
    start=20+struct.unpack_from("<I",raw,12)[0]
    meta=json.loads(raw[20:start])
    binary=bytearray(raw[start+8:])
    def samples(values):
        n=len(values)
        target=len(binary)
        binary.extend(struct.pack(f"<{n}f",*values))
        meta["bufferViews"].append({"buffer":0,"byteOffset":target,"byteLength":4*n})
        meta["accessors"].append({"bufferView":len(meta["bufferViews"])-1,"componentType":5126,"count":n,
                                  "type":"SCALAR","min":[min(values)],"max":[max(values)]})
        return len(meta["accessors"])-1
    mesh=next(i for i,m in enumerate(meta["meshes"]) if "weights" in m)
    meta["meshes"][mesh]["weights"]=[0.,0.,0.]
    target=next(i for i,n in enumerate(meta["nodes"]) if n.get("mesh")==mesh)
    times=samples([i/30 for i in range(121)])
    assert set(a["name"] for a in meta["animations"]) == set(clips_v)
    for a in meta["animations"]:
        a["channels"]=[c for c in a["channels"] if c["target"]["path"]!="weights"]
        data=samples([k for i in range(121) for k in expressions(a["name"],i/120)])
        a["channels"].append({"sampler":len(a["samplers"]),"target":{"node":target,"path":"weights"}})
        a["samplers"].append({"input":times,"output":data,"interpolation":"LINEAR"})
    travel={"np":np}
    exec((Path(FOLK_DIR)/"travel_export.py").read_text(encoding="utf-8"),travel)
    binary=travel["compact"](meta,binary)
    meta["buffers"][0]["byteLength"]=len(binary)
    desc=json.dumps(meta,separators=(",",":")).encode()
    desc+=b" "*(-len(desc)%4)
    path.write_bytes(raw[:8]+struct.pack("<II",28+len(desc)+len(binary),len(desc))+b"JSON"+desc+
                     struct.pack("<I",len(binary))+b"BIN\0"+binary)

def build_v():
    data=build_all_runo()
    data.pop("T")
    ob,rig=bpy.data.objects[CHAR],bpy.data.objects[RIG_R]
    print("Mitat",data,flush=True)
    clear_clip(ob,rig)
    bpy.data.objects["kantele"].matrix_world=Matrix.Identity(4)
    for act in list(bpy.data.actions):
        if act.name not in clips_v:
            bpy.data.actions.remove(act)
    bpy.data.objects["RIG"].name="RIG_ORIG"
    rig.name="RIG"
    use_clip(ob,rig,"kuuntelee")
    for item in bpy.context.view_layer.objects:
        item.select_set(False)
    for name in ("RIG",CHAR,"kantele","mount_kantele"):
        item=bpy.data.objects[name]
        item.hide_set(False)
        item.select_set(True)
    bpy.context.view_layer.objects.active=rig
    path=OUT_V/"vainamoinen.glb"
    bpy.ops.export_scene.gltf(
        filepath=str(path), export_format="GLB", use_selection=True, export_image_format="WEBP",
        export_image_quality=90, export_vertex_color="NAME", export_vertex_color_name="Col",
        export_all_vertex_colors=False, export_apply=False, export_skins=True, export_yup=True,
        export_cameras=False, export_lights=False, export_animations=True, export_animation_mode="ACTIONS",
        export_force_sampling=True, export_frame_step=2, export_optimize_animation_size=True,
        export_reset_pose_bones=True, export_morph=True, export_morph_normal=True,
        export_morph_animation=False, export_try_sparse_sk=True)
    animate_faces(path)
    print("Viety",path.stat().st_size,flush=True)
    shutil.copyfile(path,ROOT_V/"assets"/path.name)
    print("Kontaktit",contact_checks(ob,rig),flush=True)
    clear_clip(ob,rig)
    bpy.context.preferences.filepaths.save_version=0
    save_blend(str(ROOT_V/"assets-src"/"vainamoinen"/"vainamoinen.blend"))

if "build" in sys.argv:
    build_v()


def verify_v():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc=bpy.context.scene
    sc.render.fps=30
    sc.world=bpy.data.worlds.new("Sky")
    bpy.ops.import_scene.gltf(filepath=str(ROOT_V/"assets"/"vainamoinen.glb"))
    rig=next(o for o in bpy.data.objects if o.type=="ARMATURE")
    print("Objects",[(o.name,o.type) for o in bpy.data.objects],flush=True)
    ob=next(o for o in bpy.data.objects if o.type=="MESH" and o.data.shape_keys)
    kan=bpy.data.objects["kantele"]
    mount=bpy.data.objects["mount_kantele"]
    kan.parent=mount
    kan.matrix_basis=Matrix.Identity(4)
    for o in (ob,kan):
        print("Mesh",o.name,len(o.data.polygons),"tris",[(m.name,[list(k.image.size) for k in m.node_tree.nodes if k.type=="TEX_IMAGE" and k.image]) for m in o.data.materials])
    print("Skeleton",len(rig.pose.bones),"No weights",sum(not v.groups for v in ob.data.vertices))
    tracks={}
    for owner in [rig,ob.data.shape_keys]:
        tracks[owner]={t.name.split(".")[0]:(t.strips[0].action,t.strips[0].action_slot) for t in owner.animation_data.nla_tracks}
        print(owner.name,list(tracks[owner]),flush=True)
        owner.animation_data_clear()
    def pose(name,fr):
        for obj,tr in tracks.items():
            action,slot=tr[name]
            ad=obj.animation_data_create()
            ad.action=action
            ad.action_slot=slot
        sc.frame_set(fr)
        bpy.context.view_layer.update()
    for key in ob.data.shape_keys.key_blocks[1:]:
        key.value=0.
    for b in rig.pose.bones:
        b.matrix_basis=Matrix.Identity(4)
    bpy.context.view_layer.update()
    shot([ob.name],str(OUT_V/"body.png"),(0,0,.79),3.12,.03,.045,w=530,h=760,lens=60)
    pose("kuuntelee",0)
    co=skinned(ob)
    eye_ids={i for pl in ob.data.polygons if ob.data.materials[pl.material_index].name.startswith("V_Silma") for i in pl.vertices}
    eye=sum((co[i] for i in eye_ids),V())/len(eye_ids)
    print("Eyes",eye,"Height",max(c.z for c in co),"Kantele",kan.matrix_world.translation,flush=True)
    names=[ob.name,kan.name]
    shot(names,str(OUT_V/"close.png"),eye+V((0,.024,-.028)),.74,.26,.02,w=680,h=720,lens=69)
    shot(names,str(OUT_V/"helma.png"),(0,-.335,.396),1.96,.179,.397,w=720,h=446,lens=90)
    for name,yaw in (("front",0),("rear",pi),("side",pi/2),("angle",.68)):
        shot(names,str(OUT_V/(name+".png")),(0,-.076,.61),2.98,yaw,.135,w=580,h=758,lens=62)
    for clip in ("havahtuu","soitto","opettaa","puhuu"):
        for fr in (0,12,24,36,48,60,72,84,96,108,120):
            pose(clip,fr)
            shot(names,str(OUT_V/f"{clip}-{fr:03d}.png"),(0,-.162,.913),1.685,-.34,.235,w=474,h=504,lens=62)
            if clip in ("opettaa","soitto"):
                shot(names,str(OUT_V/f"kantele-{clip}-{fr:03d}.png"),(0,-.31,.665),1.13,.77,.39,w=760,h=452,lens=57)
    if "movie" in sys.argv:
        # Samat kuvauskohde ja suunta kuin kuvasarjassa.
        bpy.ops.object.camera_add()
        cam=sc.camera=bpy.context.object
        cam.data.lens=62
        target=V((0,-.162,.913))
        cam.location=target+V((sin(-.34)*cos(.235),-cos(-.34)*cos(.235),sin(.235)))*1.685
        cam.rotation_euler=(target-cam.location).to_track_quat("-Z","Y").to_euler()
        for item in bpy.data.objects:
            item.hide_render=item.name not in names and item.type not in ("LIGHT","CAMERA")
        sc.render.image_settings.media_type="VIDEO"
        sc.render.image_settings.file_format="FFMPEG"
        sc.render.ffmpeg.format="MPEG4"
        sc.render.ffmpeg.codec="H264"
        sc.frame_start,sc.frame_end=0,119
        for clip in ("havahtuu","soitto","opettaa","puhuu"):
            pose(clip,0)
            sc.render.filepath=str(OUT_V/(clip+".mp4"))
            bpy.ops.render.render(animation=True)

if "verify" in sys.argv:
    verify_v()
