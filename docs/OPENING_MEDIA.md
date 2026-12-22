# Alkuvideo ja taustakuvat: mitä tiedostoja peli odottaa

Kaikki tiedostot ovat vapaaehtoisia. Kun tiedosto on oikeassa kansiossa oikealla nimellä, peli ottaa sen käyttöön ilman
koodimuutosta. Ilman videota näkyy tekstialustus, ja ilman kuvia näkyvät piirretyt tunnukset.

| Tiedosto | Mitä | Mitat |
| --- | --- | --- |
| `assets/video/intro.mp4` | Alkuvideo, suomenkielinen kertoja | 20–30 s, 1280 × 720, alle 10 Mt |
| `assets/video/intro-en.mp4` | Englanninkielinen versio, jos teet sellaisen | sama |
| `assets/backgrounds/sage.webp` | Tietäjän oppi | vaakakuva 3:2, esim. 960 × 640, alle 300 kt |
| `assets/backgrounds/warrior.webp` | Soturin oppi | sama |
| `assets/backgrounds/hunter.webp` | Metsästäjän oppi | sama |

- Video H.264 ja AAC. Noin 2 Mbit/s riittää: 30 sekuntia on silloin noin 8 Mt. Ilmainen HandBrake tekee pakkauksen
  (esiasetus Fast 720p30, bittinopeus 2000 kbit/s). Kuvat voivat olla myös `.jpg` tai `.png`.
- Kuvasta näkyy valintakortissa leveä kaistale keskeltä, joten tärkein asia kuuluu keskelle.
- Kirjaa `assets/CREDITS.md`:hen, millä palvelulla tiedosto on tehty ja salliiko palvelun ehto käytön pelissä.
- Video soi, kun tausta on valittu, ja sen jälkeen avautuu kotiranta. Sen voi ohittaa painikkeella tai Esc-näppäimellä.

## Yhteiset rajat

- **Sankarin kasvoja ei näytetä.** Pelaaja valitsee miehen tai naisen, joten sankari kuvataan takaa, huppu päässä tai
  pelkkinä käsinä.
- Varhainen rautakausi Fennoskandiassa: hirsitalo, turvekatto, tukkivene, villavaatteet, pronssisolki. Ei linnoja, ei
  haarniskoja, ei sarvikypäriä, ei savupiippuja.
- Isä näkyy vain viittansa alla. Äitiä ja siskoa ei näytetä, eikä hyökkääjistä paljasteta, keitä he ovat.

## Alkuvideon kuvat (noin 26 s)

Useimmat palvelut tekevät 5–8 sekunnin pätkiä, joten jokainen rivi on oma pätkänsä. Kehote on englanniksi, koska
palvelut ymmärtävät sitä parhaiten. Lisää jokaisen perään **tyylirivi**:

> Early Iron Age Finland, muted natural colours, low evening sun through haze, cinematic, 35mm, slow camera, no text, no
> modern objects, no faces visible

| Aika | Kehote | Kertoja |
| --- | --- | --- |
| 0–6 s | A lone figure in a dark blue wool tunic, seen from behind, rows a narrow dugout log boat across a calm forest lake, fishing nets piled at the bow, pine shore in the distance | Kolme yötä vesillä. Verkot raskaina ja tuuli myötäinen. |
| 6–12 s | View over the bow of a dugout log boat rounding a rocky headland with pines, a wide column of black smoke rises behind the trees, water birds take flight | Viimeisen niemen takaa nousi savu. Liian leveä, liian musta. |
| 12–18 s | A small log house with a turf roof by a lake shore, one half burnt and collapsed, embers and drifting ash, an empty wooden jetty in front, no people | Laiturilla ei seissyt kukaan. |
| 18–23 s | Close-up of a scorched log wall, three arrows stuck in the wood, next to them a round soot mark with three vertical strokes, smoke drifting past | Edes koira ei haukkunut. |
| 23–26 s | Hands in blue wool sleeves pull a dugout log boat onto a sandy shore, footprints lead from the water towards smoke | (hiljaisuus, veden ääni) |

Kertojan teksti on lyhennetty tekstialustuksesta (`src/homeText.ts`, `intro.p1`–`p3`). Musiikki voi olla yksi matala
kanteleen tai jouhikon ääni, joka jää soimaan viimeisen kuvan yli.

## Taustakuvat

Tyylirivi kaikkiin kolmeen, jotta ne näyttävät samalta sarjalta:

> painted illustration, earthy ochre, soot black and deep red, early Iron Age Finland, soft firelight, face hidden or turned
> away, horizontal 3:2, no text

- **Tietäjän oppi:** An old rune singer with a long white beard sits by a fire in a log cabin holding a five-string
  kantele, a young listener in the foreground is seen from behind, song drifts as faint smoke
- **Soturin oppi:** A father hands an iron sword to a young person seen from behind in a farmyard at dawn, an iron helmet and
  a round wooden shield lean against a log wall
- **Metsästäjän oppi:** A hunter seen from behind crouches in heather with a spear, soft fur shoes, an elk stands in morning
  mist between pines
