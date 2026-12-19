# Puhutut repliikit

Pelin dialogi voi soittaa repliikin puheena. Teksti näkyy aina; puhe on lisä. Repliikki, jolla ei ole
tiedostoa, näkyy vain tekstinä, joten ääninäyttelyä voi lisätä hahmo kerrallaan.

## Tunniste = tekstiavain

Jokaisella repliikillä ja sen muunnelmalla on pysyvä tekstiavain `src/i18n.ts`:ssä. Muunnelmat ovat omia
avaimiaan, esimerkiksi haavoittuneen jousineidon alkurepliikki:

| Tekstiavain | Tiedosto |
| --- | --- |
| `dialogue.archer.wounded` | `assets/voice/fi/dialogue.archer.wounded.mp3` |
| `dialogue.archer.wounded.2` | `assets/voice/fi/dialogue.archer.wounded.2.mp3` |
| `dialogue.archer.wounded.3` | `assets/voice/fi/dialogue.archer.wounded.3.mp3` |

Tiedosto on `assets/voice/<kieli>/<tekstiavain>.mp3`, kieli `fi` tai `en`. Peli löytää tiedostot itse
(`src/voice.ts`); koodiin ei tarvitse lisätä mitään. Englanninkielinen puhe menee kansioon `en`.

**Älä nimeä uudelleen tekstiavainta, jolla on puhetiedosto.** Testi `src/voice.test.ts` kaatuu, jos
tiedoston nimi ei vastaa olemassa olevaa avainta.

## Mitä luetaan ääneen

Repliikin teksti alkaa usein kertojan kuvauksella, ja puhe on »kulmalainausmerkeissä». Ääneen luetaan vain
lainausmerkkien sisältö. Kertojan osaa ei lueta.

Repliikkiä, jossa on muuttuva osa (`{name}`, `{price}` tms.), ei voi äänittää valmiiksi. Se jää tekstiksi tai
kirjoitetaan uudelleen.

## Soitto pelissä

- Puhe alkaa, kun repliikki tulee dialogipaneeliin, ja katkeaa lyhyellä häivytyksellä, kun pelaaja valitsee
  vastauksen tai dialogi sulkeutuu.
- Puhe soi puhekanavalla: äänivalikon *Puhe*-liukusäädin säätää sitä.
- Kun peli jää taustalle, puhe pysähtyy muiden äänten tavoin ja jatkuu samasta kohdasta.
- Lyhyet huudahdukset ruudun keskellä (esim. »Apua!») eivät kulje dialogipaneelin kautta, eikä niitä soiteta.

## Tiedostot ja koko

ElevenLabsin mp3 on noin 20–25 kt sekunnissa, eli 10 s:n repliikki noin 230 kt. Muutama sata repliikkiä
kahdella kielellä olisi kymmeniä megatavuja. Ennen laajaa ääninäyttelyä päätetään, otetaanko Git LFS käyttöön
ja pakataanko tiedostot pienemmiksi (puheelle riittää mono 48–64 kbit/s). Kaikki puhetiedostot eivät lataudu
peliin heti: tiedosto haetaan, kun repliikki soitetaan ensimmäisen kerran.

Lähde ja ääni kirjataan `assets/CREDITS.md`:hen (osio *Pelin omat äänet*).
