"""Naissankarin nyrkit: hero_f_grip.glb (oikea, miekka) ja hero_f_grip_shield.glb (molemmat).
blender --background --factory-startup --python-exit-code 1 --python assets-src/blender/hero_f_grip.py
Muoto tulee miehen hero_grip.py:stä 91 %:n koossa naisen ranteeseen. Otekanava on pelin GRIP_CHANNEL_F (src/fighter.ts).
Verteksiväri on sama kuin miehellä; peli sävyttää kädet kasvojen ihoon (HEROINE_SKIN, src/fighter.ts).
"""
from pathlib import Path
import sys
HERE = Path(__file__).resolve().parent
text = (HERE/'hero_grip.py').read_text(encoding='utf-8')
for old, new, n in (
        ("assets/characters.glb", "assets/villagers_f.glb", 1), ("char_hero_base", "char_jousineito_base", 1),
        ("p = V((-.383, -.112, .795))", "p = V((-.385, -.058, .769))", 1), ("d = V((.31, -.95, -.06))", "d = V((.283, -.795, -.537))", 1),
        (".dot(a)*1000 for a", ".dot(a)*1000/.91 for a", 1), ("d*q[2])*.001)", "d*q[2])*.00091)", 1),
        # Naisen ranteen verkko on vino: leikkaus kyynärvarren poikki (peukalon tyven yläpuolelta) antaa puhtaan renkaan, johon nyrkki liitetään.
        ("    bmesh.ops.delete(bm,geom=[v for v in bm.verts if dist(v)<.18 and local(v.co).y<70],context='VERTS')\n",
         "    bmesh.ops.delete(bm,geom=[v for v in bm.verts if not .6 < v.co.z < 1.2],context='VERTS')\n"
         "    fore = (rig.data.bones['forearm_R'].head_local-w).normalized()\n"
         "    cut = w+fore*CUT*.001\n"
         "    near = [v for v in bm.verts if dist(v)<.2]\n"
         "    geo = near+list({e for v in near for e in v.link_edges})+list({f for v in near for f in v.link_faces})\n"
         "    bmesh.ops.bisect_plane(bm, geom=geo, dist=1e-6, plane_co=flip(cut), plane_no=flip(fore), clear_inner=False)\n"
         "    bmesh.ops.delete(bm,geom=[v for v in bm.verts if dist(v)<.2 and (flip(v.co)-cut).dot(fore)<-1e-5],context='VERTS')\n"
         "    bmesh.ops.remove_doubles(bm,verts=[v for v in bm.verts if v.is_boundary and dist(v)<.13],dist=.0032)\n", 1),
        ("assert 14 < len(ring) < 34, len(ring)", "assert 14 < len(ring) < 50, len(ring)", 1), ("<= len(chain) <= 28", "<= len(chain) <= 46", 1),
        ("'hero_grip'", "'hero_f_grip'", 3), ("'hero_grip_shield'", "'hero_f_grip_shield'", 2), ("hero_grip.blend", "hero_f_grip.blend", 1)):
    assert text.count(old) == n, (old, text.count(old))
    text = text.replace(old, new)
CUT = 8.       # leikkaus ranneluun nivelestä kyynärvarren suuntaan (mm)
exec(compile(text, 'hero_grip.py', 'exec'), {'__file__': str(HERE/'hero_grip.py'), '__name__': 'hero_f_grip', 'CUT': CUT})
