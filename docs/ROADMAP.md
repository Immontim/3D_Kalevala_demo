# 3D Kalevala – suunta ja päätökset

**[Ideapankki ja avoimet työt](BACKLOG.md)** kokoaa jatkoehdotukset. Päivitä tätä
tiekarttaa, kun omistaja vahvistaa uuden suunnan. Pelattava kokonaisuus on
etusijalla. [Nykytila ja seuraava tehtävä](AGENT_HANDOFF.md) sekä
[mallien tilanne](BLENDER_HANDOFF.md) pidetään omissa tiedostoissaan.

## Tarinan suunta

Pääjuonen suuri kaari (omistajan suunnittelema, ei muutu ilman häntä): Pohjan
akka on lähettänyt vainolaisia Kalevalan väen kiusaksi, juuri kun sankarit ovat
hakemassa taivaasta pudonnutta rautaa (omistajan taustamyytti, Saarenmaan
meteoriitti; historiallista paikkansapitävyyttä ei ole tarkistettu, pelille
riittää myytti).

Ensimmäisen pelattavan kaaren tavoite oli 30–45 minuuttia yhdellä tallennuksella.
Alkuperäinen V1–V7-kaari valmistui v04.06.00. Nykyisessä [tehtäväpolussa](QUEST_JOURNAL.md)
sankari etsii perhettään, karkottaa Louhen laululla ja vapauttaa siskon Kourasen
leiristä. Muorin luona selviää, että äiti vietiin Pohjolaan.
Alkuperäisen suunnitelman ja myöhempien toteutusten vaiheet löytyvät [versiohistoriasta](VERSION.md).

## Hero 2.0

[Hahmotyön handoff](HERO_2_HANDOFF.md) kokoaa vertailut ja jatkokriteerit.
[Pelinsisäisen studion hyväksymiskoe](BACKLOG.md#studio) on ideapankissa.

## Pysyvät päätökset

- **3D-kohtaukset eivät kuluta maailma-aikaa.** Aika kertyy 2D-kartan liikkeestä;
  kohtauksessa vietetty aika voi edistää maailmaa vain nimetyllä efektillä.
- Jokainen uusi matka saa siemenestä generoidun 30 × 30 -saarikartan. Generaattorin
  pitää tuottaa rosoinen saari (lahtia, sisävesiä), vaihtelevat ja rajoiltaan
  sekoittuvat maastot, eteläinen aloitus, suuri ulkomeri ja riittävästi kelvollisia
  paikkoja nykyisille sekä tuleville 3D-kohtauksille; riippumaton validaattori hylkää
  ehdot rikkovat kartat. Omistajan täsmennykset 2026-12-05: pienet saavuttamattomat
  luodot meressä ja järvissä ovat sallittuja, mutta niille ei sijoiteta 3D-paikkoja;
  markkina on ison ulkomeren äärellä; passiiviset karttaerikoisuudet pysyvät 10 %:n
  harvinaisuutena eikä niitä käytetä tavallisena maastona.
- Louhen karkottamiseen tarvitaan tietäjän opettama Pohjolan uni. Pääleirissä ei hiivitä.
- Tallennus pysyy selaimessa (`localStorage`) siihen asti, kunnes jokin
  konkreettinen tarve (laitteiden välinen tallennus, jaettu maailma) ilmaantuu.
  Tietokantaa tai ulkoista palvelua ei hankita ennakolta.
- Tapahtumat ja juonen säännöt ovat tyypitettyä dataa (ei omaa skriptikieltä,
  ei `eval`ia). Omistaja ei kirjoita eikä lue niitä: hän kertoo toiveen,
  agentit kirjoittavat säännöt ja moottori tulostaa ne proosana hyväksyttäväksi.
- Jokaiselle pakolliselle juonikäänteelle on oltava toinen reitti tai se ei saa
  voida menettää pysyvästi. Validaattori tarkistaa tämän.
- Satunnaisuudelle varataan erilliset satunnaisvirrat (sijoitus, alijuonet,
  tapahtumien arvonta), ja arvonnan tulos tallennetaan tilaan eikä sitä arvota
  uudelleen latauksessa.
