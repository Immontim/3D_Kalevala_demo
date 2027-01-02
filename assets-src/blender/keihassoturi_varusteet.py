"""Keihässoturin hansikkaat ja säärisuojat. Ajetaan keihassoturi.py:n osana samassa nimiavaruudessa (mm, vakiomies).
Hansikas on tehty tälle hahmolle uudelleen: gloves.glb:n suoja on mitoitettu lyhyelle hihalle eikä mahdu pitkän päälle.
"""
M['glove'] = material('glove', strap_maps())
SL = {s: [rig.data.bones[n+s].head_local*1000 for n in ('forearm_', 'hand_')]+[rig.data.bones['hand_'+s].tail_local*1000] for s in 'LR'}


def glove(side):
    sign = 1 if side == 'L' else -1
    elbow, wrist, tip = SL[side]
    ax = (wrist-elbow).normalized()
    hand_mesh = [parts[f'{k}_{side}'][0] for k in ('kasi', 'nyrkki')]
    trees = []
    for o in [*hand_mesh, tunic, pellava]:
        o.data.calc_loop_triangles()
        trees.append(BVHTree.FromPolygons([v.co*1000 for v in o.data.vertices], [p.vertices[:] for p in o.data.polygons]))
    skins, sleeves = trees[:2], trees[2:]
    grip_d = Vector((GRIP_D.x*-sign, GRIP_D.y, GRIP_D.z))
    grip_p = Vector((GRIP_P.x*-sign, GRIP_P.y, GRIP_P.z))
    back = (wrist-grip_p)
    L_arm = (wrist-elbow).length
    # Kämmenselän suunta: poispäin otekanavasta, kohtisuoraan käsivarteen ja kanavaan.
    hand_ax = (tip-wrist).normalized()
    dorsal = hand_ax.cross(grip_d).normalized()
    if dorsal.dot(wrist.lerp(tip, .5)-grip_p) < 0:
        dorsal = -dorsal
    across = ax.cross(dorsal).normalized()
    dorsal_arm = across.cross(ax).normalized()

    def radius(c, d, which):
        """Uloin pinta akselilta suuntaan d."""
        best = 0
        for t in which:
            o = c+d*95
            hit = t.ray_cast(o, -d, 95)[0]
            if hit:
                best = max(best, (hit-c).length)
        return best

    n, rows = 24, []
    S = [.40, .415, .47, .54, .61, .68, .75, .82, .89, .95, 1.0, 1.035]
    for s in S:
        c = elbow.lerp(wrist, s)
        ring = []
        for i in range(n):
            t = tau*i/n
            d = dorsal_arm*cos(t)+across*sin(t)
            ring.append(radius(c, d, trees))
        rows.append(ring)
    R = np.array(rows)
    R = np.maximum(R, 29)
    for _ in range(3):                                     # nahka ei seuraa hihan poimuja
        R = np.maximum(R, (np.roll(R, 1, 1)+np.roll(R, -1, 1)+2*R)/4)
    col = R.copy()
    for j in range(1, len(S)-1):
        col[j] = np.maximum(R[j], (R[j-1]+R[j+1])/2)
    R = np.minimum(col, 57)+2.5
    vs, fs, ws, cs, tx = [], [], [], [], []

    def w_at(s):
        k = smooth(.90, 1.10, s)
        return {'forearm_'+side: 1-k, 'hand_'+side: k}
    for j, s in enumerate(S):
        c = elbow.lerp(wrist, s)
        for i in range(n+1):
            t = tau*i/n
            d = dorsal_arm*cos(t)+across*sin(t)
            lip = 2.5 if j == 0 else 0
            groove = -1.2*g(s-.475, .008)
            # Kämmenen puolella pituussuuntainen sauma.
            vs.append(c+d*(R[j][i % n]+lip+groove+1.1*g(s-.70, .03)))
            cs.append((.62 if j in (0, len(S)-1) else .95)*(1-.22*g(abs(math.remainder(t-pi, tau)), .10)))
            tx.append((i/n*2, (s-.4)*1.55+.02))
            ws.append(w_at(s))
            if j and i:
                q = len(vs)-1
                f = (q-n-2, q-n-1, q, q-1)
                fs.append(f)
    # Sisäpinta suun reunaan: paksuus näkyy hihan päällä.
    for end, j in ((0, 0), (1, len(S)-1)):
        start = len(vs)
        for i in range(n+1):
            base = vs[j*(n+1)+i]
            c = elbow.lerp(wrist, S[j])
            vs.append(c+(base-c)*(1-6/max(20, (base-c).length))+ax*(3 if not end else -3))
            cs.append(.35)
            tx.append((i/n*2, .0))
            ws.append(w_at(S[j]))
            if i:
                a, b = j*(n+1)+i-1, j*(n+1)+i
                fs.append((start+i-1, start+i, b, a) if not end else (a, b, start+i, start+i-1))
    skinned('hanskat', 'varsi', vs, fs, ws, [M['glove']], uv=tx, colors=cs)

    # Kaksi hihnaa solkineen suojan ympärille.
    def on(s, t, out):
        j = float(np.interp(s, S, range(len(S))))
        j0 = min(len(S)-2, int(j))
        k = (t/tau*n) % n
        i0 = int(k)
        r0 = R[j0][i0]*(1-k+i0)+R[j0][(i0+1) % n]*(k-i0)
        r1 = R[j0+1][i0]*(1-k+i0)+R[j0+1][(i0+1) % n]*(k-i0)
        d = dorsal_arm*cos(t)+across*sin(t)
        return elbow.lerp(wrist, s)+d*(r0*(1-j+j0)+r1*(j-j0)+out), d
    for s in (.53, .86):
        path = []
        for i in range(25):
            p, d = on(s, tau*i/24, .5)
            path.append((p, ax, d))
        slab(path, 7.5, 2.6, 'hanskat', 'strap', lambda p, s=s: w_at(s), .8, tip=False)
        p, d = on(s, .75*sign, 3.6)
        u = ax.cross(d).normalized()
        box_ring(p, u, ax, d, 7, 9.5, 1.9, 3, 'hanskat', lambda p, s=s: w_at(s))

    # Kämmenselän läppä: lähimmän (avoin tai nyrkki) käden pinnan päällä, loppuu ennen rystysiä.
    hand_len = (tip-wrist).length
    vs, fs, ws, cs, tx = [], [], [], [], []
    U, W = np.linspace(-.10, .60, 9), np.linspace(-1, 1, 9)
    side_ax = hand_ax.cross(dorsal).normalized()
    hits = np.zeros((9, 9))
    for j, u in enumerate(U):
        half = np.interp(u, [-.1, .15, .42, .6], [27, 33, 35, 20])
        for i, w in enumerate(W):
            o = wrist+hand_ax*(u*hand_len)+side_ax*(w*half)+dorsal*90
            best = -40
            for t in skins:
                hit = t.ray_cast(o, -dorsal, 130)[0]
                if hit:
                    best = max(best, 90-(o-hit).length)
            hits[j, i] = best
    for j in range(9):                                     # reunan ohi mennyt säde: jatka naapurista alaspäin
        for i in (3, 2, 1, 0):
            hits[j, i] = max(hits[j, i], hits[j, i+1]-11)
        for i in (5, 6, 7, 8):
            hits[j, i] = max(hits[j, i], hits[j, i-1]-11)
    sm = hits.copy()
    for _ in range(2):
        pad = np.pad(sm, 1, mode='edge')
        sm = np.maximum(hits, (pad[:-2, 1:-1]+pad[2:, 1:-1]+pad[1:-1, :-2]+pad[1:-1, 2:])/4)
    for out, shade in ((3.6, 1), (.6, .4)):
        start = len(vs)
        for j, u in enumerate(U):
            half = np.interp(u, [-.1, .15, .42, .6], [27, 33, 35, 20])
            for i, w in enumerate(W):
                e = j == 8 or i in (0, 8)
                vs.append(wrist+hand_ax*(u*hand_len)+side_ax*(w*half)+dorsal*(sm[j, i]+out-(1.2 if e and out > 1 else 0)))
                cs.append(shade*(.68 if e else .97-.2*(i in (1, 7))))
                tx.append((u*1.2, .5+.45*w))
                k = smooth(-.12, .12, u)
                ws.append({'hand_'+side: .5+.5*k, 'forearm_'+side: .5-.5*k})
                if j and i:
                    q = start+j*9+i
                    fs.append((q-10, q-9, q, q-1) if out > 1 else (q-1, q, q-9, q-10))
    ring = [i for i in range(9)]+[j*9+8 for j in range(1, 9)]+[72+i for i in range(7, -1, -1)]+[j*9 for j in range(7, 0, -1)]
    for a, b in zip(ring, ring[1:]+ring[:1]):
        fs.append((a, b, b+81, a+81))
    skinned('hanskat', 'lappa', vs, fs, ws, [M['glove']], uv=tx, colors=cs)
    for i in (2, 4, 6):
        p = vs[6*9+i]
        rivet(p, dorsal, 3.6, 'hanskat', lambda p: {'hand_'+side: 1})


def greave(side):
    sign = 1 if side == 'L' else -1
    bvh = BVHTree.FromPolygons([v.co*1000 for v in wraps.data.vertices], [p.vertices[:] for p in wraps.data.polygons])
    knee, ankle = (rig.data.bones[n+side].head_local*1000 for n in ('shin_', 'foot_'))
    Z = np.linspace(168, 446, 12)
    A = np.linspace(-1.28, 1.28, 13)
    w = {'shin_'+side: 1}
    face_dir = .18*sign                                    # sääri osoittaa hieman ulos

    def at(z, a, out):
        c = knee.lerp(ankle, (knee.z-z)/(knee.z-ankle.z))
        c.y += 8
        d = Vector((sin(a+face_dir), -cos(a+face_dir), 0))
        hit = bvh.ray_cast(c+d*140, -d, 140)[0]
        r = (hit-c).length if hit else 60
        return c, d, r
    R = np.array([[at(z, a, 0)[2] for a in A] for z in Z])
    for _ in range(2):
        pad = np.pad(R, 1, mode='edge')
        R = np.maximum(R, (pad[:-2, 1:-1]+pad[2:, 1:-1]+pad[1:-1, :-2]+pad[1:-1, 2:])/4)
    vs, fs, ws, cs, tx = [], [], [], [], []
    for out in (7, 3.5):
        start = len(vs)
        for j, z in enumerate(Z):
            for i, a in enumerate(A):
                c, d, _ = at(z, a, 0)
                ridge = 5*g(a, .22)
                roll = 3*(j in (0, 11) or i in (0, 12))*(out > 5)
                zz = z+(16*(1-(a/1.28)**2)-6 if j == 11 else 0)-(8*(1-(a/1.28)**2) if j == 0 else 0)
                p = c+d*(R[j, i]+out+ridge+roll)
                vs.append(Vector((p.x, p.y, zz)))
                ws.append(w)
                cs.append((.72 if j in (0, 11) or i in (0, 12) else .95) if out > 5 else .3)
                tx.append((a*.5, z/180))
                if i and j:
                    q = start+j*13+i
                    fs.append((q-14, q-13, q, q-1) if out > 5 else (q-1, q, q-13, q-14))
    k = 12*13
    ring = [i for i in range(13)]+[j*13+12 for j in range(1, 12)]+[11*13+i for i in range(11, -1, -1)]+[j*13 for j in range(10, 0, -1)]
    for a, b in zip(ring, ring[1:]+ring[:1]):
        fs.append((a, b, b+k, a+k))
    skinned('saarisuojat', 'levy', vs, fs, ws, [M['iron']], uv=tx, colors=cs)
    for z in (212, 398):                                   # hihnat pohkeen ympäri
        path = []
        for a in np.linspace(1.12, tau-1.12, 15):
            c, d, r = at(z, a, 0)
            path.append((c+d*(r+(9.5 if a < 1.2 or a > tau-1.2 else 2.2)), Vector((0, 0, 1)), d))
        slab(path, 9, 3, 'saarisuojat', 'strap', lambda p: w, .8, tip=False)
        for a in (-1.08, 1.08):
            c, d, r = at(z, a, 0)
            rivet(c+d*(r+11), d, 4.5, 'saarisuojat', lambda p: w)


rgb_i, h_i, r_i = surf.tile_maps('iron', n=512, seed=77)
lum_i = rgb_i.mean(axis=-1, keepdims=True)
M['iron'] = material('iron', ((lum_i+.25*(rgb_i-lum_i))*[1.10, 1.13, 1.18], h_i*.8, r_i*.94), .88)   # vain aavistus ruostetta
for side in 'LR':
    glove(side)
    greave(side)
