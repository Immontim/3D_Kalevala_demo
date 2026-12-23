# Alkuvideo ja taustakuvat: mitä tiedostoja peli odottaa

Kaikki tiedostot ovat vapaaehtoisia. Kun tiedosto on oikeassa kansiossa oikealla nimellä, peli ottaa sen käyttöön ilman
koodimuutosta. Ilman videota näkyy tekstialustus, ja ilman kuvia näkyvät piirretyt tunnukset.

| Tiedosto | Mitä | Mitat |
| --- | --- | --- |
| `assets/video/intro-fi.mp4` | Suomenkielinen alkuvideo | 25 s, 1280 × 720, 8,89 Mt |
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

## Suomenkielinen alkuvideo

Peli valitsee ensin kielen mukaisen videon ja sitten kaikille kielille yhteisen `intro.mp4`-tiedoston.
Englanniksi näkyy tekstialustus, kunnes englanninkielinen tai yhteinen video lisätään.

[Alkuvideon](../assets/video/intro-fi.mp4) puhe vastaa tiedoston `src/homeText.ts` kokonaisia
suomenkielisiä kappaleita. Paluu ja Savu kestävät kumpikin 8,5 s ja Kotiranta 8 s. Kertojan aloitukset ovat
0,35 s, 10,40 s ja 17,40 s. Melonnan ensimmäiset 12 sekuntia on venytetty 17 sekuntiin kuvan mukana.
Viimeisen lauseen jälkeen jää 1,6 s veden ääntä. Alla oleva lyhyt kerronta kuuluu alkuperäiseen kuvaussuunnitelmaan.

## Alkuvideon kolme avainkuvaa

Käytä kunkin otoksen lähtökuvana linkitettyä PNG-tiedostoa. Ajoitus on ehdotus. Pidä iltavalo vasemmalla ja
savun suunta oikealle. Viimeisestä kuvasta siirrytään suoraan peliin. Rantautumista ei kuvata ja kaikki
vihjeet jäävät pelaajan löydettäviksi. Lisää jokaiseen liikekehotteeseen yhteinen tyylirivi.

> Early Iron Age Finland, muted natural colours, low evening sun through haze, cinematic, 35mm, slow camera, no text, no
> modern objects, no faces visible

| Avainkuva ja aika | Liike | Kertoja |
| --- | --- | --- |
| [Paluu](../assets-src/intro/01-paluu.png) 0–6 s | Follow the dugout from behind as the hooded paddler takes a slow stroke with a single paddle and glides toward the leaning pine. No smoke yet. | Kolme yötä vesillä. Verkot raskaina ja tuuli myötäinen. |
| [Savu](../assets-src/intro/02-savu.png) 6–12 s | From inside the boat, glide past the rocky point on the right. Birds fly left, dark smoke billows above the trees. Keep its source hidden. | Viimeisen niemen takaa nousi savu. Liian leveä, liian musta. |
| [Kotiranta](../assets-src/intro/03-kotiranta.png) 12–20 s | Drift slowly toward the empty jetty, stopping offshore. Smoke drifts right from the collapsed left half of the house. No people or animals. | Laiturilla ei seissyt kukaan. Edes koira ei haukkunut. (Lopuksi vain veden ääni.) |

Kertojan teksti on lyhennetty tekstialustuksesta (`src/homeText.ts`, `intro.p1`–`p3`). Musiikki voi olla yksi matala
kanteleen tai jouhikon ääni, joka vaimenee ennen viimeistä lausetta.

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
