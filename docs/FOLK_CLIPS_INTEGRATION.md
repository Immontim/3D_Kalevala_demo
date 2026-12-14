# Kyläläisten yhteiset leikkeet: toteutusohje pelikoodille

Claude, 2026-12-12 (pohja main `d05a4e9`). Blenderissä tehdyt puhe-, seisoskelu-, tervehdys-, istumis- ja syömisleikkeet
kyläläisille. Pelin nykytila: `AGENT_HANDOFF.md`. Leikkeiden teko ja ajotapa: `assets-src/blender/folk_clips.py`
alkukommentti. Peli ei vielä käytä näitä.

## Tiedostot ja hahmot

| Tiedosto | Koko | Kenelle |
| --- | --- | --- |
| `assets/folk_clips_m.glb` | 0,36 Mt | miehet: `villagers.glb` (tietäjä), `smithfolk.glb` (seppä, sälli), `marketfolk.glb` (kauppias, markkinaseppä, markkinasälli) |
| `assets/folk_clips_f.glb` | 0,37 Mt | naiset: `villagers_f.glb` (emäntä, jousineito), `marketfolk_f.glb` (markkinaemäntä, arkinainen) |

Tiedostossa on vain luuranko ja leikkeet, ei verkkoa. Luiden lepoasento on **bitilleen sama** kuin yllä luetelluissa
tiedostoissa (tarkistettu GLB:istä), joten leike soitetaan suoraan hahmon omaan luurankoon luiden nimillä. Jokaisessa
leikkeessä on 23 luun kierto ja `hips`-luun paikka (painonsiirto ja istuminen). Juuri pysyy paikallaan.

**Ei sellaisenaan:** runolaulaja, Pohjan soturit ja matkaväki on muotoiltu omiin mittoihinsa, ja Louhella on omat leikkeensä ja helmaluut (`louhi_clips.py`).
Niille leike pitää ensin tarkistaa. Lapsella (`smithfolk_child.glb`) on oma luuranko.

## Leikkeet

30 fps. s = silmukka, k = kertaliike, joka alkaa ja päättyy `seisoo`-leikkeen ensimmäiseen ruutuun.

| Nimi | Kesto | Laji | Mitä tekee |
| --- | --- | --- | --- |
| `seisoo` | 8 s | s | paino siirtyy jalalta toiselle, hengitys, katse liikkuu; mies kädet sivuilla, nainen kädet edessä |
| `puhe_a` | 4 s | s | selittää oikealla kädellä kämmen ylöspäin, nyökkäilee; nainen pitää vasenta kättä vyötäröllä |
| `puhe_b` | 4 s | s | levittää kädet ja kohauttaa, sitten "pallo" käsien välissä ja kaksi painotusta |
| `puuskassa` | 6 s | s | kädet puuskassa, paino toisella jalalla: kuuntelee |
| `kumarrus` | 2,4 s | k | tervehdys: kumartaa, oikea käsi rinnalla |
| `nauru` | 2,6 s | k | nauraa pää takana, sitten käsi vatsalla |
| `istuutuu` | 2,0 s | k | seisovasta penkille pöydän ääreen; jalat siirtyvät lopuksi pöydän alle |
| `istuu_poyta` | 6 s | s | istuu kyynärvarret pöydällä, katselee ympärilleen |
| `syo` | 6 s | s | ottaa ruokaa pöydältä oikealla kädellä, vie suuhun ja pureskelee |
| `nousee` | 1,8 s | k | jalat alle, nojaa eteen ja nousee kädet pöydällä; päättyy `seisoo`-ruutuun 0 |

`istuutuu` alkaa samasta asennosta kuin `seisoo` ruudulla 0, ja `istuu_poyta`, `syo` ja `istuutuu`n loppu ovat samaa
istuma-asentoa. Häivytys 0,3 s riittää näiden välillä. Kertaliikkeet kannattaa soittaa `LoopOnce` ja
`clampWhenFinished`, ja niiden jälkeen pitää palata seisovaan leikkeeseen tai koodin seisomiseen.

## Miten soitetaan nykyisen koodin kanssa

`folk.ts` asettaa kyläläisen luut koodilla (käsien lepoasento `armL`/`armR`, pään katse, kävelyn jalat IK:lla,
työasennot). AnimationMixer ei kirjoita luuta uudelleen, jos leikkeen arvo ei muutu, joten samaan luurankoon ajettuna
koodin ja leikkeen asennot jäisivät toistensa päälle. Toimiva malli on jo olemassa: `folkSeat.ts` ajaa runolaulajan
leikkeet **näkymättömällä kaksoisluurangolla** ja kopioi asennon oikeisiin luihin painolla. Suositus:

1. Lataa `folk_clips_m.glb` tai `_f.glb` kerran ja jaa leikkeet kaikille saman sukupuolen hahmoille.
2. Seisova hahmo, joka ei kävele eikä tee koodin työliikettä: kaksoisluuranko soittaa leikettä, ja sen asento
   kopioidaan oikeisiin luihin (`slerp` painolla 0→1 noin 0,3 s:ssa, kun leike alkaa).
3. Pään katse pelaajaan lisätään **leikkeen päälle** samalla tavalla kuin nyt (kierto `head`-luun leikkeen asennon perään).
   Leikkeen omat päänliikkeet ovat pieniä, joten katse peittää ne.
4. Kävelyyn lähtiessä paino liukuu takaisin koodin asentoon. Kävely, kääntyminen ja kädet esineisiin (silitys, hakkuu,
   tavaroiden näyttäminen) jäävät koodille.

Ehdotus ensimmäiseksi kokeeksi (omistaja: markkinoiden keskustelu ja liike ovat nyt puisevia):

- **Puhuteltu kyläläinen:** dialogin ajan vuorotellen `puhe_a` ja `puhe_b`, väliin `seisoo`. `kumarrus` kerran, kun
  dialogi alkaa ensimmäisen kerran käynnillä. `nauru` sopii repliikkeihin, joissa on vitsi.
- **Markkinamyyjä kojullaan:** `seisoo` ja `puuskassa` vuorotellen (8–20 s), `puhe_a`, kun ostaja on näyttämässä tavaraa.
- **Ostajat:** `puhe_b` kojulla tinkiessä nykyisen `present`-eleen vaihtoehtona tai sen jälkeen.

## Pöytään istuminen

Pöytä ja penkki ovat `household.glb`:n `pukkipoyta` (levyn pinta 0,76 m) ja `penkki` (istuinpinta 0,44 m). Leikkeissä
juuri on kohdassa, jossa hahmo seisoo **selkä penkkiin päin ja kasvot pöytään**:

- pöydän reuna on 0,17 m juuren edessä
- penkin keskilinjan pitää olla 0,37–0,42 m pöydän reunasta (rauhallisen pihan pöydällä penkit ovat 0,42 m:n päässä
  reunasta, `world.ts` `fromLocal(tb, 0, ±0.8)`); lantio laskeutuu penkin etuosaan
- `syo`: oikea käsi ottaa ruoan pisteestä, joka on juuren kehyksessä (pelin akselit) noin x +0,10 (hahmon vasemmalla),
  y 0,83, z +0,47 (0,30 m pöydän reunan takana). Siihen voi laittaa kulhon tai lautasen. Ruokapalan voi halutessaan kiinnittää
  `hand_R`-luuhun leikkeen vaiheessa 0,2–0,9 (s 1,2–5,4); ilman sitä käsi vie tyhjän otteen suuhun.

Kulku: hahmo kävelee juureen (penkin ja pöydän väliin, kasvot pöytään), `istuutuu` → `istuu_poyta` tai `syo` →
`nousee` → kävely. Penkin ja pöydän väli on kapea: kävele sinne penkin päädystä sivuttain tai hyväksy, että hahmo
kävelee hetken penkin läpi. Istuessa törmäysympyrä pysyy juuressa.

## Mittaukset ja rajoitukset

- Katsottu three.js:ssä pelin valoilla kaikilla yllä luetelluilla hahmoilla: kuusi miestä ja neljä naista, kaikki
  leikkeet, pöytä ja penkki mukana. Pelissä ei ole vielä kokeiltu.
- Skripti mittaa käsivarsien verteksit vartalon sisällä joka kolmannesta ruudusta (`CHECK`-rivit) tietäjällä, urholla,
  emännällä ja jousineidolla. Jäljelle jäävät osumat ovat kainalossa olkavarren ja kyljen välissä (painotuksen
  puristuma, näkyy jo lepoasennossa) ja tietäjän leveän kaavun alla. Käden siirtymät kulkevat vartalon edestä kaarella.
- **Helmat ovat jäykkiä** (vain luupainot). Istuessa naisen pitkä helma laskeutuu suoraan maahan ja menee osin penkin
  läpi; pöytä peittää suurimman osan. Kunnollinen korjaus olisi sama istumamuotoavain kuin runolaulajalla (kangassimulaatio
  hahmoa kohti, Blender-työ).
- Naisten leveä hihansuu kiertyy hieman, kun kämmen käännetään ylös (`puhe_a`, `puhe_b`). Kierrosta 85 % on siksi
  kyynärvarrella; pieni kaistale voi jäädä roikkumaan hihan alle.
- Kumarruksessa käsi on muutaman sentin päässä rinnasta, ei kiinni.
- Tietäjän vasen käsi on seisoessa viitan alla. Pelissä hänellä on sauva oikeassa kädessä, joten leikkeen oikea käsi
  pitää ohittaa tai sauva laskea pois.
