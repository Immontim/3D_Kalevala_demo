# Blender-työohje — 3D Kalevala

Miten malleja tehdään ja tarkistetaan. Koskee Claudea, Codexia ja muita agentteja. Mallien nykytila, mitat ja viat ovat
`docs/BLENDER_HANDOFF.md`:ssä, säännöt `AGENTS.md`:ssä. Pidä tämä alle noin 200 rivin / 15 kt:n: lisää vain oppi, joka
koskee useampaa kuin yhtä mallia, ja poista vanhentunut.

## Ennen aloitusta

1. Lue `BLENDER_HANDOFF.md` ja lähimmän vastaavan mallin skripti. Skriptin alkukommentti kertoo mitat ja ajotavan.
2. Katso omistajan viitekuva heti ja suurenna se. Viite ohjaa tyyliä; sitä ei jäljennetä eikä käytetä tekstuurina.
3. Selvitä, missä asennossa ja miltä etäisyydeltä malli pelissä nähdään. Istuva tai esinettä pitelevä hahmo vaikuttaa
   topologiaan ja painoihin alusta asti.
4. Uusi skripti tiedostoon `assets-src/blender/`. Älä muuta jaettuja osafunktioita uuden mallin takia: muutos näkyy
   vanhoissa hahmoissa, kun ne seuraavan kerran viedään.

## Ajotavat

- **Tausta-ajo on oletus.** Se on toistettava eikä koske omistajan avoimeen Blenderiin. Blender on kotikoneella
  `C:\Program Files (x86)\Blender 5.4.0\blender.exe`.
- **Uusi hahmo:** aja `assets-src/characters.blend`in **kopiolla**. Siinä ovat valmiina vartalo, luuranko ja materiaalit.

  ```python
  # ajo.py:  blender --background kopio.blend --python ajo.py
  import os
  os.environ["KALEVALA_TEXDIR"] = r"<oma kansio>"      # kopioi sinne hh_weave_diff.png ja hh_weave_nor.png
  FOLK_DIR = r"<työpuu>\assets-src\blender"
  exec(open(FOLK_DIR + r"\char_runolaulaja.py", encoding="utf-8").read())
  print(run_runo(out_dir=r"<kohde>", blend=None))      # tulosta myös virheet: tausta-ajo ei kaadu näkyvästi
  ```

- **Rakennelmat ja esineet:** tyhjä tiedosto, `blender --background --factory-startup --python`. `household.py` lukee ensin
  `homestead.py`:n, joka tarvitsee metsäputken tekstuurin `assets-src/textures/birch_bark_diff.png`.
- **Vanhat taistelijat ja kyläläiset** rakennetaan avoimessa `characters.blend`issä Blender MCP:n kautta (kokoelmat GAME, SRC,
  WORK, FOLK, FOLK_F). `run_folk(only='f')` vie vain naisten tiedoston, `only='m'` vain miesten.
  - `run_chars()` ja `make_char_materials()` luovat materiaalit uudelleen ja tyhjentävät kyläläisten materiaalipaikat. Aja
    sen jälkeen aina `run_folk()`; `out_dir` vain, jos kyläläistiedostot halutaan viedä.
  - MCP-kutsut eivät säilytä Python-tilaa: jokainen kutsu lukee skriptin uudelleen. MCP:n oma taustatyökalu ei toimi,
    koska `BLENDER_PATH` puuttuu.
- **Toisesta työpuusta:** aseta `FOLK_DIR` ja vie `export_characters(out)`illa tai `KALEVALA_ASSETS_OUT`illa. `char_all.py`:n
  `_B` sekä ladatut lähteet (`assets-src/_downloads/`) osoittavat aina pääkansioon.
- Lähteet hakevat `tools/fetch-*.ps1` (kotikoneella estetty, haettu käsin). Lähteet ja `.blend`-tiedostot eivät ole Gitissä.

## Uusi hahmo vaihe vaiheelta

Malliesimerkit: `char_runolaulaja.py` (istuva, yksi kappale) ja `char_travel.py` (kävelevä, irrotettavat osat ja asut).

1. **Kokoa vakiomiehen mitoissa** (`BODY`, `RIG`, 1,70 m), koska osafunktioiden korkeusrajat on kirjoitettu niihin.
   `Ctx()` antaa vartalon ja painot, `shell()` tekee vaatteen vartalon pinnasta ja `assemble()` yhdistää osat.
2. **Muunna mittasuhteet lopuksi** `reshape()`llä (luukohtainen pituus ja paksuus). Luiden nimet ja kierrot säilyvät, joten
   pelin koodi toimii. Lepoasento muuttuu, joten hahmo tarvitsee **oman GLB:n**, jossa luuranko on nimellä `RIG`.
3. **Esineet omiksi solmuikseen** ja niille tyhjä `mount_*` oikean luun lapseksi: esine nollasijaintiin ja -kiertoon = paikallaan.
4. **Karsi piiloon jäävä pinta** (iho parran, tukan ja nutun alla, silmämunan takaosa).

Suunta: Blenderissä Z ylös, kasvot −Y (pelissä +Z), hahmon vasen +X, origo maassa.

### Vaatteet

- Kuvio, jonka reunan pitää olla suora, **leikataan verkkoon** (`bmesh.ops.bisect_plane`) ja saa oman materiaalin.
  Erillinen kangaskerros millien päässä puhkeaa läpi asennoissa. Helmassa nauhat ovat omia rivejään.
- Väljä hihansuu seuraa vain kyynärvartta, ei kättä eikä sormia. Väljyys kämmenselän puolelle, jottei hiha uppoa syliin.
- Vyö, nutun vyötärö ja helman ylärivi tarvitsevat **samat painot**, muuten ne eroavat toisistaan istuessa.
- Tekstuurisauma taakse: se voi näkyä valaistuksen rajana.
- Kengän varpaat saa umpeen täyttämällä kärjen kuperaksi, sulattamalla vokseliverkoksi ja silottamalla.

**Päällysvaate (liivi, viitta) vaatii oikean aukon kädelle.** Jos hiha vain kulkee pinnan läpi, lepoasento näyttää
hyvältä mutta taisteluasento hajoaa. Leikkaa kädentie, sido vaate lähes kokonaan rintaluuhun ja kuvaa kädet edessä, ylhäällä
ja sivulla ennen hyväksyntää (`isanta_preview.py`). Paksu vaate voi vaatia peliin omat käsien paikat (`ELDER_HOLD`).

**Hartiaviitta:** aloita alla olevan mekon painoista ja sovita vasta sitten asentoihin; vapaa sovitus repesi ylälyönnissä. Värjää
alusvaate viitan alta viitan sävyyn, jolloin pieni läpimeno ei näy. Housujen yläosa tarvitsee helman painot. Kun pelin asentoja viedään
sovitukseen, siirrä myös hahmon juurta, muuten askellus puuttuu.

**Panssari valmiin vaatteen päälle** (`hero_mail.py`): jätä vaatteesta vain näkyvät reunat, jolloin mikään ei puhkea läpi, ja anna
materiaalit pelistä. Mittaa alempi helma ilman hihoja (ne roikkuvat lepoasennossa säteiden tiellä) ja hae hihansuun painot vain
saman käden hihasta, ei lähimmästä pinnasta. Rengaskudokseen ei apuluita: ne venyttävät kainalon renkaat sileäksi levyksi.

### Istuva helma

Painot eivät yksin riitä: helma venyy reisien välissä. Toimiva tapa (`drape_sit`, `store_key`):

1. Aseta luuranko istumaan ja aloita kangassimulaatio painojen antamasta muodosta. Lepomitat tulevat seisovasta helmasta
   muotoavaimella (`rest_shape_key`), jonka **arvon pitää olla 0**, tai kangas palaa seisovaan muotoon.
2. Törmäyspinnaksi vartalo **ja oikeat housut**. Kiinnitä vyötärö ja istuimen alle jäävä takahelma.
3. Paina vatsan eteen kasautuva kangas sylin tasolle, muuten vyön viereen jää aukko.
4. Tallenna tulos muotoavaimeksi käänteisen painotuksen kautta. Seisova muoto säilyy perusmuotona.

### Kävelevä helma

Painot reisiin eivät riitä: kangas venyy jalkojen välissä. Toimiva tapa (`travel_anim.py`):

1. Simuloi helma viiden kävelysyklin ajan luurangon mukana ja tallenna viimeisistä sykleistä 12 vaihetta muotoavaimiksi
   käänteisen painotuksen kautta. Leike vaihtaa avaimia lineaarisesti. Päällyskerrokset lasketaan helman pinnasta.
2. Aloita simulointi **seisovasta asennosta** (30 ruudun liuku), muuten kangas jää jalkojen väliin. Törmäyspinnaksi yksi
   yhtenäinen jalka: kahden sisäkkäisen pinnan väliin kangas tarttuu.
3. Puske jokainen avain lopuksi jalkojen ulkopuolelle (`push_grid`, `cover_legs`) ja mittaa läpimenot **joka ruudusta**.
4. Vyöllä riippuvat esineet ja kantolaite omiin luihinsa. Niiden ja käsien ulospäin kallistus ratkaistaan ruuduittain
   mittaamalla (`fit_gear`, `fit_arms`), ei silmämäärin.

### Pitkä helma ilman kangassimulaatiota

Reisiin painotettu helma halkeaa askeleessa lahkeiksi. Halpa korvike (`louhi_clips.py`): lantiosta neljä helmaluuta, helma
niihin kulman mukaan, ja luu kääntyy ulos sen mukaan, kuinka pitkälle kengän ääripiste ja polvi työntyvät. Esiliina saa
samat painot. Kangas pysyy kellona, rypyt puuttuvat.

### Vaihdettavat värit ja osat

- Neutraali tekstuuri ja valkoiset verteksivärit, sävy vain perusväriin (`baseColorFactor`): peli vaihtaa asun värin yhdellä
  rivillä. Koristenauhat yhteen atlakseen, josta tekstuurin siirto valitsee rivin.
- Jokainen irrotettava osa omaksi solmukseen samaan luurankoon. Osan alle tarvitaan ehjä pinta (paljaat jalat kengän alle).
- **Varuste valmiiden hahmojen päälle** (`gloves.py`): mittaa hahmo-GLB:istä, vie omaan tiedostoonsa; peli sitoo sen vartalon
  luurankoon luun nimellä (`fighter.ts`: `attachGloves`). Vartalotiedostoja ei viedä uudelleen.
  Vaatekerroksen päälle tuleva osa saa painot lähimmän pinnan kulmista interpoloituna (`shoes.py`: `weight_source`);
  k-lähimmät verteksit tai jäykkä paino tuottivat läpimenoja. Läpimeno mitataan säteillä luun kehyksessä (sisällä = osuu
  joka suuntaan), ei lähimmän pinnan normaalista: ohuessa, avoimessa kuoressa normaali antaa vääriä osumia.

### Kädet ja leikkeet

- Anna käsille **kohde** (sormenpäiden paikka, sormien suunta, kämmenen suunta) ja ratkaise käsivarsi IK:lla **joka
  avainruudussa**. Silloin sormet pysyvät kielillä, vaikka rinta hengittää.
- Jaa ranteen kierto osin kyynärvarrelle. Laske lepäävä käsi pinnalle mittaamalla, ei silmämäärin.
- Mieti, mihin esine jää, kun hahmo puhuu: usein tarvitaan oma asento, jossa esine on mukana mutta kädet lepäävät.
- Monelle hahmolle yhteinen leike tehdään suoraan `RIG`/`RIG_F`:ään ja viedään pelkkä luuranko (`folk_clips.py`). Vertaa
  GLB:istä, että luiden lepo-TRS on sama kuin hahmotiedostoissa. Kohteesta toiseen siirtyvä ranne kulkee suoraan vartalon
  läpi: lisää kaari ulospäin. Leveä hihansuu kiertyy, jos ranne kiertyy: anna kierrosta suurin osa kyynärvarrelle.

## Eläimet

- Ladatun eläimen puuttuva leike tehdään samaan luurankoon (`animal_clips.py`): tassun kohde maassa tasaisesti taaksepäin, kahden luun
  IK joka ruutuun, varpaat vaakaan tukivaiheessa. Etujalka on lähes suora, joten lavan pitää kiertyä askeleen suuntaan; tarkista
  IK:n jäännösvirhe, koska väärä suunta ei näy heti kuvasta. Vertaa lopuksi, että vanhat leikkeet pysyivät samoina.
- Älä liimaa raajan yläpäätä erillisenä putkena rungon kylkeen: liitos näkyy paneelina, ja normaalien taivuttaminen
  rungon suuntaan tummentaa putken yläpinnan. Tee lihasmassa (reisi, pakara) rungon poikkileikkaukseen ja painota se
  raajan luuhun. Näkyvä raajaputki alkaa massan alta (malli `moose.py`: `HAM_D`, `ham_bump`).
- Mittaa turkin väri three.js-sivulla pelin valoilla (`world.ts`: ACES 1,05, hemi ja aurinko). Blenderin Standard-kuva
  näyttää tumman turkin moninkertaisesti vaaleampana.

## Kasvit

Malliesimerkit `trees.py` ja `bushes.py`: oikeat varret, lehvästö oksakorteista, kortin kuva renderöity mallinnetusta oksasta.

- Kortin leveä puoli ulospäin kuin kattopaanu; vain pieni osa törröttää siluetiksi. Kevyt taivutus, ettei kortti katoa
  syrjittäin. Muutama tumma kortti sisällä tekee pensaasta umpinaisen halvemmalla kuin lisää pintaa.
- Anna joka versolle oma sävy, muuten neulaset ja lehdet sulautuvat kaukaa levyksi.
- Peli valaisee kortin molemmat puolet samalla normaalilla, Blender ei: esikatselussa `one_normal()`.
- Lehvästömateriaalin nimeen `Foliage` (peli tekee siitä alfaleikatun). `FoliageLOD` saa lisäksi puiden tummennuksen.

## Vienti

- Budjetti: hahmo noin 28 000–32 000 kolmiota ja 2–2,5 Mt, tekstuurit 512 (1024 vain tarkalle kuviolle), WebP.
  Jokainen materiaali on oma piirtokutsunsa.
- Boolean-leikkuri voi lisätä tyhjän materiaalipaikan. Muodosta paikat uudelleen ennen pintaindeksien jakoa.
  Tarkista GLB:n uudelleentuonnissa myös kunkin materiaalin kartat (esimerkki `hero_check.py`).
- Vientiin vain omat objektit. Jos tiedostossa on muita luurankoja, ne voivat tulla mukaan tyhjinä juurisolmuina
  (`RIG_F`, `RIG__tmp`); ne ovat harmittomia.
- Blender 5.4 kirjoitti muotoavaimen kanavan **vain yhteen leikkeeseen** kolmesta ja jätti avaimen oletusarvoksi 1.
  `share_morph_track()` korjaa molemmat GLB:hen. Tarkista `weights`-kanava jokaisesta leikkeestä.

- Usean leikkeen muotoavaimet on varminta kirjoittaa GLB:hen itse (`finish_glb`). Samalla painot ja värit tavuiksi
  (`compact`): noin viidennes pois tiedostosta.
- Rinnakkaisilla ajoilla pitää olla omat `KALEVALA_TEXDIR`-kansiot, muuten välitekstuurit menevät ristiin.
- Blender 5.4: `Mesh.set_sharp_from_angle`. Tuodun hahmomateriaalin verteksiväri on attribuutti `Color` (muuten musta).

- Koodissa luodun kuvan väriavaruus (`colorspace_settings`) asetetaan **ennen** pikseleitä: vaihto tyhjentää puskurin.
- Verteksiväreillä pientä kuviota (pilkut) ei saa pintojen väreistä: tulee ruutuja tai möhkäleitä. Matala pieni
  pyramidi pinnalla antaa terävän pisaran muutamalla kolmiolla (`birds.py`, rastaan rinta).

## Tarkistus

Katso kuvat itse jokaisen muutoksen jälkeen ja korjaa ennen seuraavaa vaihetta.

1. **Kuvat:** edestä, sivulta, takaa ja viistosta sekä läheltä kasvot, kuviot, helma, hihansuut ja kädet. `shot()` tekee
   perspektiivikuvan, `sheet()` rinnakkaiset ortokuvat. Mukaan istuin ja maa sekä vanha hahmo vertailuksi.
2. **Mittaukset:** `contact_checks()` (sormet ja esine, läpimenot) tai `layer_margin()` (vaatekerrokset) koko leikkeen ajalta.
3. **GLB uudelleen tyhjään Blenderiin:** luut, painottomat verteksit, materiaalit, tekstuurikoot, muotoavaimet, leikkeet.
4. **Pintojen suunta.** Blender näyttää nurin olevan pinnan oikein, three.js ei: kaksipuolinen kangas varjostaa itsensä ja
   harmaantuu auringossa (`normalBias` siirtää varjopisteen sisäpuolelle), ja yksipuolinen materiaali, kuten `C_Metal`,
   jää ulkoa kokonaan piirtämättä. `face_out()` kääntää osan.
5. **three.js.** Blenderin kuva ei riitä: nurin ollut helma ja vyön aukko löytyivät vasta täältä.

### Pintojen suunta GLB:stä

`blender --background --factory-startup --python suunta.py -- malli.glb`. Jälkimmäisen luvun pitää olla
lähellä nollaa. Mittaus on lepoasennosta, ja sisäkkäiset kerrokset voivat antaa muutaman väärän osuman.

```python
import bpy, sys
from mathutils.bvhtree import BVHTree
for o in list(bpy.data.objects):
    bpy.data.objects.remove(o, do_unlink=True)
bpy.ops.import_scene.gltf(filepath=sys.argv[-1])
for o in [o for o in bpy.data.objects if o.type == 'MESH' and o.data.materials]:
    me = o.data
    t = BVHTree.FromPolygons([v.co for v in me.vertices], [tuple(p.vertices) for p in me.polygons])
    free = lambda p, n: t.ray_cast(p.center + n * 1e-4, n)[0] is None
    for i, m in enumerate(me.materials):
        ps = [p for p in me.polygons if p.material_index == i]
        ps = [(free(p, p.normal), free(p, -p.normal)) for p in ps[::max(1, len(ps) // 600)]]
        print("SUUNTA", o.name, m.name, "ulos", sum(a and not b for a, b in ps), "sisään", sum(b and not a for a, b in ps))
```

### Kun säde ei osu mihinkään

`ray_cast` palauttaa hiljaa `None`, jos verkko on tyhjä tai väärin rajattu. Keihässoturin tukka jäi siksi päälaen alle kahden
kierroksen ajan. Tarkista kohdeverkon koko `assert`illa äläkä korvaa puuttuvaa osumaa vakiolla.

### three.js-testisivu

Tallenna väliaikaisesti projektin juureen nimellä `_glb_check.html`, avaa dev-palvelimelta
`/_glb_check.html?f=/assets/runolaulaja.glb&clip=soitto&prop=kantele` ja **poista ennen committia**. Konsolista
`shot(aika, [kamera], [kohde])`, esim. `shot(1.3, [0.4, 1.3, 1.6], [0, 0.7, 0.2])`. Jos toinen agentti pitää Viten
lukkoa, odota: älä sulje sen palvelinta. Sivu tarvitsee palvelimen, paikallisena tiedostona se ei toimi.

```html
<!doctype html><body style="margin:0"><script type="module">
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
const q = new URLSearchParams(location.search);
const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
r.setSize(innerWidth, innerHeight); r.shadowMap.enabled = true; r.toneMapping = THREE.ACESFilmicToneMapping;
document.body.append(r.domElement);
const s = new THREE.Scene(); s.background = new THREE.Color(0x8a97a3);
s.add(new THREE.HemisphereLight(0xcfe0ff, 0x55503c, 1.6));
const sun = new THREE.DirectionalLight(0xfff0d8, 2.6); sun.position.set(2, 4, 4); sun.castShadow = true;
sun.shadow.normalBias = 0.02; s.add(sun);
const g = await new GLTFLoader().loadAsync(q.get("f")); s.add(g.scene);
const only = q.get("only");                                  // esim. only=char_tietaja, jos tiedostossa on monta hahmoa
g.scene.traverse((o) => {
  if (o.isMesh) { o.castShadow = o.receiveShadow = true; o.frustumCulled = false; }
  if (only && o.name.startsWith("char_") && !o.name.startsWith(only)) o.visible = false;
});
const prop = q.get("prop") && g.scene.getObjectByName(q.get("prop"));
if (prop) { g.scene.getObjectByName("mount_" + q.get("prop")).add(prop); prop.position.set(0, 0, 0); prop.quaternion.identity(); }
const mx = new THREE.AnimationMixer(g.scene), clip = g.animations.find((a) => a.name === q.get("clip"));
if (clip) mx.clipAction(clip).play();
const cam = new THREE.PerspectiveCamera(30, innerWidth / innerHeight, 0.05, 50);
window.shot = (t, p, at) => { if (clip) mx.setTime(t); cam.position.set(...p); cam.lookAt(...at); r.render(s, cam); return r.info.render; };
console.log("leikkeet", g.animations.map((a) => a.name), shot(0, [0.8, 1.2, 4.2], [0, 0.75, 0]));
</script></body>
```

## Viimeistely

- `BLENDER_HANDOFF.md`: tiedosto, solmut, mitat, kiinnityspisteet, leikkeet, mitä tarkistettiin ja mitä ei, riskit.
- `assets/CREDITS.md`: ulkopuoliset lähteet lisensseineen ja se, mikä on itse tehty.
- Skriptin alkukommenttiin tulos, mitat ja ajotapa. Skriptin pitää tuottaa sama malli alusta asti uudelleen.
- Pelkkä asset ei nosta versionumeroa. Omistajalle kuvat ja selitys: mitä syntyi, omat valinnat, puutteet.
