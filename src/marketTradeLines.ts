type Translation = readonly [finnish: string, english: string];
type Variants = readonly [Translation, Translation, Translation, Translation];

const LINES = {
  smith: {
    greet: [
      ["»Minun paja? Meren takana. Tänne toin rautaa. Katso.»", "“My forge? Across the sea. Here I bring iron. Look.”"],
      ["»Päivää. Sanon oikein? Hyvä. Minä seppä, tulin laivalla.»", "“Good day. I say it right? Good. I am smith, came by ship.”"],
      ["»Keihäs? Sitä kysy Kalevalan sepältä. Minä teen suojaa.»", "“A spear? Ask the smith of Kalevala. I make armour.”"],
      ["»Kotona kaksi poikaa käyttää palkeita. Minä taon. Katso työn jälkeä.»", "“At home, two sons work bellows. I hammer. See the work.”"],
    ],
    accepted: [
      ["»Hyvä. Sinun nyt.»", "“Good. Yours now.”"],
      ["»Sovittu. Joko sanotaan kaupat?»", "“Agreed. Now we say bargain, yes?”"],
      ["»Sinä ota nuo. Minulle nämä. Hyvä.»", "“You take those. These for me. Good.”"],
      ["»Tasainen vaihto. Kiitän.»", "“Fair trade. My thanks.”"],
    ],
    tooSmall: [
      ["»Vähän. Lisää tähän.»", "“Too little. More here.”"],
      ["»Työ kesti kauan. Anna enemmän.»", "“Long work. Give more.”"],
      ["»Katsos. Minun puoli kevyt vielä.»", "“See? My side still light.”"],
      ["»Tuolla saat vähemmän. Mitä jätät pois?»", "“For that, you get less. What stays here?”"],
    ],
    unwanted: [
      ["»Tuota en tarvitse. Pronssia on? Tai nahkahansikkaat?»", "“That I do not need. Have bronze? Or leather gloves?”"],
      ["»Ei. Tuolle ei käyttöä minun pajassa.»", "“No. No use for that in my forge.”"],
      ["»Tuo takaisin pussiin. Näytä muuta.»", "“That goes back in bag. Show me more.”"],
      ["»Ei käy. Vie toiseen kojuun.»", "“No good. Try next stall.”"],
    ],
    soldOut: [
      ["»Loppu. Viimeinen meni jo.»", "“Gone. Last one sold.”"],
      ["»Sen verran toin. Kaikki meni.»", "“That much I brought. All gone.”"],
      ["»Ei enää. Laivan pohjallakin tyhjää.»", "“No more. Even hold is empty.”"],
      ["»Minun paja kaukana. Lisää en saa nyt.»", "“My forge far away. Cannot get more now.”"],
    ],
    noChange: [
      ["»Pientä pronssia ei ole. Tahdot silti vaihtaa?»", "“No small bronze. Still want trade?”"],
      ["»Liikaa annat. Minulla ei vaihtoa.»", "“You give too much. I have no change.”"],
      ["»Pienet palat loppu. Katso, mitä muuta otat.»", "“Small pieces gone. See what else you want.”"],
      ["»Tasan en saa. On sinulla pienempää?»", "“Cannot make it even. Have smaller piece?”"],
    ],
    banned: [
      ["»Nyt riittää. Ensi markkinoilla taas.»", "“Enough now. Next market we talk.”"],
      ["»Vie pois. En vaihda ennen ensi markkinoita.»", "“Take it away. No trade until next market.”"],
      ["»Minä lopetan tähän. Tule ensi kerralla.»", "“I stop here. Come next time.”"],
      ["»Sinulle ei kauppaa nyt. Ensi markkinoilla ehkä.»", "“No trade for you now. Next market, maybe.”"],
    ],
    strict: [
      ["»Kaksi kertaa sanoin ei. Nyt tahdon enemmän.»", "“Twice I say no. Now I want more.”"],
      ["»Hinta nousi. Anna lisää.»", "“Price went up. Give more.”"],
      ["»Nyt täysi hinta ja vähän päälle.»", "“Full price now. And a little more.”"],
      ["»En tingi enää. Sinä lisäät nyt.»", "“No more haggling. You add now.”"],
    ],
    distrust: [
      ["»Kuulin varkaudesta. Sinulle täysi hinta.»", "“Heard of theft. For you, full price.”"],
      ["»Tavaraa meni luvatta. Nyt en tingi.»", "“Goods taken without leave. No haggling now.”"],
      ["»Sinä otit kysymättä. Nyt maksat kaiken.»", "“You took without asking. Now you pay in full.”"],
      ["»Muistan sinun kädet. Täysi vastine.»", "“I remember your hands. Full payment.”"],
    ],
    haggleRefused: [
      ["»Melkein. Hiukan lisää.»", "“Almost. A little more.”"],
      ["»Lähellä jo. Vielä jotakin?»", "“Close now. Something more?”"],
      ["»Ei aivan. Näytä, mitä jäi pussiin.»", "“Not quite. Show what is left in bag.”"],
      ["»Vähän puuttuu. Vielä en anna.»", "“A little short. Cannot give it yet.”"],
    ],
    haggleAccepted: [
      ["»Hyvä. Sinä osaat tinkiä.»", "“Good. You know how to bargain.”"],
      ["»No, olkoon. Ota.»", "“Well, so be it. Take it.”"],
      ["»Vähän häviän. Käyköön.»", "“I lose a little. Agreed.”"],
      ["»Sinä voitit. Kaupat.»", "“You win. A bargain.”"],
    ],
    haggleGoodwill: [
      ["»No, sinulle menköön tällä hintaa. Kuulin: sinä pidät matkalaisten puolta poluilla.»", "“Well, for you, this price. I hear you stand up for travellers on the paths.”"],
      ["»Nuori nainen kertoi sinusta. Ajoit rosvot, et ottanut palkkaa. Ota.»", "“A young woman told of you. You drove off raiders, took no pay. Take it.”"],
      ["»Hyvä miekka oikealla puolella. Siitä minä annan vähän periksi.»", "“Good sword on the right side. For that I give a little.”"],
      ["»Minun pojat kulkevat myös teitä. Sinä pidät tiet vapaina. Sovittu.»", "“My sons walk roads too. You keep roads free. Agreed.”"],
    ],
    helmet: [
      ["»Kolme neljännestä renkaasta. Kokeile, istuuko päähän.»", "“Three quarters of a ring. Try it on.”"],
      ["»Rautaa päälaelle. Saman verran kuin kilvestä.»", "“Iron for your head. Same price as a shield.”"],
      ["»Tämän taoin itse. Pyydän kolmen neljänneksen edestä.»", "“I forged this one myself. Three quarters of a ring’s worth.”"],
      ["»Kypärä kestää iskun, jota pääsi ei kestä. Kolme neljännestä.»", "“The helmet can take a blow your head cannot. Three quarters.”"],
    ],
    mail: [
      ["»Paidasta kaksi ehjää pronssirengasta pojilleni. Paloina kaksi ja neljännes.»", "“Two whole bronze rings for my sons for this shirt. In pieces, two and a quarter.”"],
      ["»Kaksi poikaa, kummallekin ehjä pronssirengas. Jos tuot paloja, neljännes lisää.»", "“Two sons, one whole bronze ring each. If you bring pieces, add a quarter.”"],
      ["»Kaksi ehjää pronssirengasta vien pojille. Palojakin otan, kahden ja neljänneksen verran.»", "“I’ll take home two whole bronze rings for my boys. Pieces too, enough for two and a quarter.”"],
      ["»Pojille kaksi ehjää pronssirengasta. Pienetkin palat käyvät, kunhan on kaksi ja neljännes.»", "“Two whole bronze rings for my sons. Even small pieces will do if they add up to two and a quarter.”"],
    ],
    mailPayment: [
      ["»Vielä puuttuu. Kaksi ehjää pronssirengasta tai paloina kaksi ja neljännes.»", "“Still short. Two whole bronze rings or two and a quarter in pieces.”"],
      ["»Pojille pitää jäädä kaksi ehjää pronssirengasta. Paloista pyydän neljänneksen lisää.»", "“I need two whole bronze rings left for my boys. With pieces I ask a quarter more.”"],
      ["»Ei riitä paidasta. Kaksi ehjää pronssirengasta tai kaksi ja neljännes palasina.»", "“Too little for the shirt. Two whole bronze rings or two and a quarter in pieces.”"],
      ["»Kaksi ehjää pronssirengasta. Jos yksikin on rikki, neljännes lisää sulatukseen.»", "“Two whole bronze rings. If even one is broken, another quarter for the melting pot.”"],
    ],
    mailFromPieces: [
      ["»Olkoon, voin noista tehdä kaksi ehjää rengasta pojilleni. Paita on sinun.»", "“Very well, I can make two whole rings for my boys from those. The shirt is yours.”"],
      ["»Olkoon. Noista saan kaksi ehjää rengasta, yhden kummallekin pojalle. Ota paita.»", "“Very well. I can make two whole rings from those, one for each son. Take the shirt.”"],
      ["»Olkoon, sulatan nuo. Teen pojille kaksi ehjää rengasta. Tässä paitasi.»", "“Very well, I’ll melt those down and make two whole rings for my sons. Here’s your shirt.”"],
      ["»Olkoon. Noista teen kaksi ehjää rengasta kotiin vietäväksi. Paita sinulle.»", "“Very well. I’ll make two whole rings from those to take home. The shirt is yours.”"],
    ],
    greaves: [
      ["»Säärille rautaa. Yhden pronssirenkaan arvo.»", "“Iron for shins. Worth one bronze ring.”"],
      ["»Säärisuojat, kaksi yhdessä. Renkaan verran pyydän.»", "“Greaves, two together. I ask one ring’s worth.”"],
      ["»Molemmat samaan hintaan. Yhden pronssirenkaan edestä.»", "“Both for one price. One bronze ring’s worth.”"],
      ["»Säärisuojat. Kotona näitä tilataan paljon. Renkaan arvoinen pari.»", "“Greaves. Many orders at home. Pair worth one ring.”"],
    ],
    shield: [
      ["»Kilpi. Puuta kotirannasta.»", "“Shield. Wood from home shore.”"],
      ["»Katso värejä. Nuorempi poika maalasi.»", "“See colours. Younger son painted them.”"],
      ["»Tämä sana on… kupura? Itse taoin.»", "“Word for this is… boss? I forged it myself.”"],
      ["»Kilpi tuli laivassa seinällä. Nyt sinulle?»", "“Shield came on side of ship. For you now?”"],
    ],
    arrows: [
      ["»Nuolia. Viisi aina yhdessä.»", "“Arrows. Always five together.”"],
      ["»Yksi nippu, viisi nuolta.»", "“One bundle, five arrows.”"],
      ["»Poika laski. Viisi joka nipussa.»", "“My son counted. Five in each bundle.”"],
      ["»Näet narun? Sen alla viisi nuolta.»", "“See the cord? Five arrows under it.”"],
    ],
  },
  forge: {
    greet: [
      ["»Nuolia vai kilpi? Katso rauhassa, niin sovitaan vaihdosta.»", "“Arrows or a shield? Take your time, then we’ll settle a trade.”"],
      ["»Sälli sulitti nämä aamulla. Montako nippua otat?»", "“My apprentice fletched these this morning. How many bundles?”"],
      ["»Nuolia on viisi nipussa. Mitä toit pajalle?»", "“Five arrows to a bundle. What have you brought to the forge?”"],
      ["»Katsotaanpa, montako nuolta saat noilla eväillä matkaan.»", "“Let’s see how many arrows your goods will buy.”"],
    ],
    accepted: [
      ["Seppä nyökkää. »Siinä on vastinetta. Ota omasi.»", "The smith nods. “A fair return. Take what is yours.”"],
      ["»Sovittu. Minä otan nuo, sinä saat nämä.»", "“Agreed. I take those, and these are yours.”"],
      ["Seppä vetää tavarat lähemmäs. »Kelpaa. Pidä omistasi hyvä huoli.»", "The smith draws the goods closer. “That will do. Take good care of yours.”"],
      ["»Olkoon kauppa tehty.» Seppä pyyhkäisee tilaa telineen viereen.", "“It is a bargain.” The smith clears a space beside the rack."],
    ],
    tooSmall: [
      ["»Tuosta ei vielä saa minun työtäni. Mitä muuta toit?»", "“That will not buy my work yet. What else have you brought?”"],
      ["Seppä hieraisee partaansa. »Lisää jotain, mikä kelpaa pajalle.»", "The smith rubs his beard. “Add something I can use at the forge.”"],
      ["»Hyvä alku, vaan noilla en vielä luovu omistani.»", "“A good start, but I will not part with mine for that.”"],
      ["»Kauppa jää vielä vajaaksi. Pane pöydälle jotakin lisää tai pyydä vähemmän.»", "“The bargain falls short. Put a little more on the table or ask for less.”"],
    ],
    unwanted: [
      ["»Mitäpä minä tuolla pajassa tekisin? Olisiko sinulla vaskia tai teränpala?»", "“What use would that be at the forge? Have you bronze or a piece of a blade?”"],
      ["Seppä työntää tarjouksen takaisin. »Minulla ei ole noille tarvetta.»", "The smith pushes the offer back. “I have no need of those.”"],
      ["»Tuota voisit tarjota markkinoilla. Näytä minulle jotakin muuta.»", "“Try trading that at the market. Show me something else.”"],
      ["»Pidä nuo itselläsi. Pajalle tarvitsen muuta tavaraa.»", "“Keep those. I need other goods for the forge.”"],
    ],
    soldOut: [
      ["»Siinä oli viimeinen. Paja saa pian töitä.»", "“That was the last. The forge will be busy soon.”"],
      ["Seppä vilkaisee varastoaan. »Pyytämääsi ei ole jäljellä sen vertaa.»", "The smith checks his stock. “I have not that many left.”"],
      ["»Nuolten vuoro tulee, kun saan nämä muut työt käsistäni.»", "“I’ll get to the arrows when I finish this other work.”"],
      ["»Palataan asiaan, kun sälli on saanut seuraavat niput valmiiksi.»", "“Come back when my apprentice has finished the next batch.”"],
    ],
    shield: [
      ["»Kolme neljännestä renkaasta. Laudat ovat kotimetsän puuta, kupura minun takomani.»", "“Three quarters of a ring. The boards are from our own woods, the boss is my work.”"],
      ["Seppä koputtaa kilven kupuraa. »Tämä kestää iskun jos toisenkin. Kolmen neljänneksen edestä.»", "The smith raps the shield boss. “This will take a blow or two. Three quarters’ worth.”"],
      ["»Kilpi kuluu, kantaja säästyy. Kolme neljännestä pyydän.»", "“The shield wears so its bearer does not. I ask three quarters.”"],
      ["»Vanhan kilven otan osamaksuksi, jos siinä on vielä puolet jäljellä.»", "“I’ll take an old shield in part payment, if half of it is still left.”"],
    ],
    arrows: [
      ["»Viisi nuolta nipussa. Katso, miten suorat varret.»", "“Five arrows to a bundle. See how straight the shafts are.”"],
      ["»Valitsin näihin ehjät sulat. Yhdessä nipussa niitä on viisi.»", "“I chose sound feathers for these. There are five arrows in a bundle.”"],
      ["»Tyhjällä nuoliviinellä ei metsällä pärjää. Tuossa on viisi lisää.»", "“An empty quiver is no good on a hunt. Here are five more.”"],
      ["»Viisi on nipussa. Ota metsäretkelle toinenkin, jos tarvitset.»", "“Five in a bundle. Take a second for the hunt if you need it.”"],
    ],
  },
  housewife: {
    greet: [
      ["Emäntä avaa liinan kulman. »Kalaa ja rieskaa täältä saat. Montako otat matkalle?»", "The housewife lifts the corner of the cloth. “Fish and flatbread here. How many for the road?”"],
      ["»Onko sinulla padantäytettä? Minulta löytyisi evästä siihen vaihtaa.»", "“Have you something for the pot? I have provisions to trade for it.”"],
      ["»Rieskat tein aamulla ja kalat kuivasin tuulessa. Valitse mieleisesi.»", "“I made the flatbreads this morning and dried the fish in the wind. Choose what you fancy.”"],
      ["Emäntä viittaa pöytään. »Käy katsomaan, mitä liinan alta löytyy.»", "The housewife gestures at the table. “Come and see what is under the cloth.”"],
    ],
    accepted: [
      ["»Sovittu. Käärin eväät mukaasi.»", "“Agreed. I will wrap your provisions.”"],
      ["Emäntä vetää liinan syrjään. »Ota omasi. Hyvää matkaa sinulle.»", "The housewife draws the cloth aside. “Take what is yours. Safe travels.”"],
      ["»Sepä käy. Minä otan nuo, sinä lähdet eväiden kanssa.»", "“That will do. I will take those, and you can go with your provisions.”"],
      ["»Siinä on hyvä vaihto. Nälkä on kevyempi kantaa näin päin.»", "“That is a good bargain. Hunger is easier to carry this way.”"],
    ],
    tooSmall: [
      ["»Tuolla saat vähän vähemmän. Tarvitsetko koko määrän?»", "“That will get you a little less. Do you need the full amount?”"],
      ["»Kalaa ja rieskaa riittää, kunhan tuot vaihdossa hiukan enemmän.»", "“There is fish and bread to spare if you bring a little more in exchange.”"],
      ["Emäntä vilkaisee liinan alle. »Valitse vähemmän evästä tai lisää jotakin pataan kelpaavaa.»", "The housewife looks beneath the cloth. “Choose fewer provisions or add something for the pot.”"],
      ["»Koko kääröstä tarvitsisin vähän enemmän vastinetta.»", "“I would need a little more for the whole parcel.”"],
    ],
    unwanted: [
      ["»Kysy tuosta sepältä. Minä tarvitsen mieluummin padantäytettä.»", "“Ask the smith about that. I would sooner have something for the pot.”"],
      ["»Tuollaiselle en keksi käyttöä kotona. Olisiko sinulla lihaa?»", "“I cannot think how I would use that at home. Have you any meat?”"],
      ["Emäntä pudistaa päätään. »Pidä nuo. Minulle kelpaa paremmin se, millä ruokkii väen.»", "The housewife shakes her head. “Keep those. I would rather have something to feed the household.”"],
      ["»Näytä, mitä muuta toit. Nuo jäisivät minulta pöydän alle.»", "“Show me what else you brought. Those would only sit under my table.”"],
    ],
    soldOut: [
      ["Emäntä raottaa liinaa. »Siinä oli viimeinen. Katso mitä jäi.»", "The housewife lifts the cloth. “That was the last. See what is left.”"],
      ["»Niin paljon ei pöydällä enää ole. Kauppa kävi tänään hyvin.»", "“There are not that many left on the table. Trade has been good today.”"],
      ["»Joku ehti ennen sinua. Voit valita siitä, mitä vielä löytyy.»", "“Someone came before you. You can choose from what is still here.”"],
      ["»Kun käärö on tyhjä, on lähdettävä leipomaan tai kalaan.»", "“When the bundle is empty, it is time to bake or go fishing.”"],
    ],
    noChange: [
      ["»Tuosta on eväiksi pitkäksi aikaa. Pienempää vaskia ei ole antaa.»", "“That would buy provisions for a long road. I have no small bronze to give you.”"],
      ["Emäntä tunnustelee vyöpussiaan. »Ei täällä ole sopivaa palaa. Ottaisitko lisää matkalle?»", "The housewife feels at her belt pouch. “No piece small enough in here. Would you take more for the road?”"],
      ["»Jää siinä minulle vähän liikaa. Voin panna evästä lisää, jos sitä kaipaat.»", "“That leaves me with a little too much. I can put in more provisions if you need them.”"],
      ["»Vaskipalaa en saa takaisin annettua. Voin vaihtaa niillä eväillä, jotka valitsit, jos tahdot.»", "“I cannot give you a piece of bronze back. We can trade for the provisions you chose if you wish.”"],
    ],
    banned: [
      ["Emäntä vetää liinan eväiden päälle. »Palaa ensi markkinoilla. Tänään en vaihda kanssasi.»", "The housewife draws the cloth over her provisions. “Come back at the next market. I will not trade with you today.”"],
      ["»Minun pöydälläni ei noin tehdä kauppaa. Koetetaan taas, kun seuraavan kerran tavataan täällä.»", "“That is no way to trade at my table. We can try again when we next meet here at market.”"],
      ["»Riittää jo. Anna muille tilaa. Seuraavilla markkinoilla saat tulla uudestaan.»", "“That is enough. Make room for the others. You may come back at the next market.”"],
      ["Emäntä pudistaa päätään. »Ei enempää tältä päivältä. Puhu minulle kaupoista ensi markkinoilla.»", "The housewife shakes her head. “No more today. Speak to me about trade at the next market.”"],
    ],
    strict: [
      ["»Olen kuullut tarpeeksi. Lisää jotakin pataan kelpaavaa, niin katsotaan.»", "“I have heard enough. Add something for the pot, and we will see.”"],
      ["»Eväät pysyvät pöydällä, kunnes tuot niistä täyden vastineen.»", "“The provisions stay on the table until you bring their full worth.”"],
      ["Emäntä laskee liinan kulman. »Vähemmästä en enää vaihda. Ota pienempi käärö tai tarjoa enemmän.»", "The housewife lowers the corner of the cloth. “I will take no less now. Choose a smaller parcel or offer more.”"],
      ["»Sinä olet jo pyytänyt tarpeeksi monta kertaa. Nyt on sinun vuorosi lisätä tarjoukseen.»", "“You have asked enough times. Now it is your turn to add to your offer.”"],
    ],
    distrust: [
      ["»Muistan, mitä otit luvatta. Täyden vastineen kun annat, voidaan vaihtaa.»", "“I remember what you took without leave. Give me the full return, and we can trade.”"],
      ["Emäntä pitää kättään liinan päällä. »Tällä kertaa tavara vaihtaa omistajaa vasta, kun kauppa on tasan.»", "The housewife keeps her hand on the cloth. “This time the goods change hands only when the trade is even.”"],
      ["»Evästä saat, kun tuot siitä täyden vastineen. Minä en unohda, mitä viimeksi kävi.»", "“You may have provisions for their full worth. I have not forgotten what happened last time.”"],
      ["»Et saa jättää vaihtoa vajaaksi. Ensin sovitaan tasan, sitten kädet käyvät.»", "“You may not leave this trade short. First we agree on an even bargain, then we take our goods.”"],
    ],
    haggleRefused: [
      ["»Melkein riittäisi. Haluaisitko ottaa vähän vähemmän?»", "“That is nearly enough. Would you take a little less?”"],
      ["Emäntä miettii hetken. »Pane vielä jotakin mukaan, niin voidaan vaihtaa.»", "The housewife thinks a moment. “Add something more, and we can trade.”"],
      ["»Tuon verran en vielä kääri mukaasi. Ehkä löydät hiukan lisää vastinetta.»", "“I will not wrap that much for you just yet. Perhaps you can find a little more to offer.”"],
      ["»Vähästä on kiinni. Katso vielä, mitä sinulla on antaa.»", "“There is little between us. Have another look at what you can give.”"],
    ],
    haggleAccepted: [
      ["»Siitä puuttuu vähän. Käyköön tällä kertaa. Ota evääsi.»", "“It is a little short. Let it stand this time. Take your provisions.”"],
      ["Emäntä nyökkää ja avaa liinan. »Olkoon kauppa tehty.»", "The housewife nods and opens the cloth. “Let that be a bargain.”"],
      ["»Vien nuo mielelläni kotiin. Saat mitä pyysit, vaikka hiukan jäimmekin vajaaksi.»", "“I will gladly take those home. You may have what you asked for, though the trade falls a little short.”"],
      ["»Hyvä on, käärin omasi matkaan. Tällä kertaa tuo saa riittää.»", "“Very well, I will wrap your goods for the road. That will do this time.”"],
    ],
    haggleGoodwill: [
      ["»No, sinulle menköön tällä hintaa. Olen kuullut, että pidät matkustavaisten puolta poluilla.»", "“Well, you may have it at this price. I've heard you stand up for travellers on the paths.”"],
      ["»Sinäkö se olit, joka pelasti sen nuoren parin? Siinä tapauksessa en ala vähästä kitsastella.»", "“Was it you who saved that young couple? Then I won't be stingy over so little.”"],
      ["Emäntä hymyilee. »Palkatta autoit, kuulemma. Nyt on minun vuoroni antaa hiukan.»", "The housewife smiles. “You helped and asked for nothing, they say. Now it's my turn to give a little.”"],
      ["»Omakin väkeni kulkee niitä polkuja. Ota evääsi, ja kiitos, että pidät ne turvassa.»", "“My own folk walk those paths. Take your provisions, and thank you for keeping them safe.”"],
    ],
    fish: [
      ["»Kalaa kuivatin tuulessa, jotta se kestää matkalla.»", "“I dried the fish in the wind so it keeps on the road.”"],
      ["»Ota kalaa, jos edessä on pitkä taival.»", "“Take some fish if you have a long road ahead.”"],
      ["Emäntä avaa korin. »Hyviä kaloja, kaikki samasta vedosta.»", "The housewife opens a basket. “Good fish, all from the same haul.”"],
      ["»Kalaa saat kappaleittain. Ota sen verran kuin jaksat kantaa.»", "“Take the fish one by one. Choose as many as you care to carry.”"],
    ],
    flatbread: [
      ["»Rieskaan panin ohraa omasta aitasta.»", "“The barley in this bread came from my own storehouse.”"],
      ["»Maista rieskaa sitten kun istut lepäämään. Hyvä eväs pitkälle polulle.»", "“Try the flatbread when you sit down to rest. A good provision for a long path.”"],
      ["Emäntä nostaa liinaa. »Tänään leivottua, reuna vielä rapea.»", "The housewife lifts the cloth. “Baked today, the edge still crisp.”"],
      ["»Montako rieskaa kääritään? Liina suojaa niitä kontissa.»", "“How many flatbreads shall we wrap? The cloth will keep them safe in your pack.”"],
    ],
  },
  maid: {
    greet: [
      ["»Kokeilehan nahkahansikkaita. Kontteja punoin kahta kokoa, jos kannettavaa kertyy.»", "“Try the leather gloves. I wove packs in two sizes, too, if you have much to carry.”"],
      ["»Kontti selkään ja hansikkaat käteen. Kummasta tehdään kaupat?»", "“Pack on your back, gloves on your hands. Which shall we trade for?”"],
      ["»Ompelin hansikkaat itse. Äiti opetti punomaan ensin pienen kontin, sitten ison.»", "“I sewed the gloves myself. Mother taught me to weave a small pack first, then a large one.”"],
      ["»Tarvitsetko nahkahansikkaita vai tuohikonttia? Hansikkaita on ruskeat ja mustat, saat sovittaa.»", "“Leather gloves or a birch-bark pack? I have the gloves in brown and black. Try them on.”"],
    ],
    accepted: [
      ["»Sovittu. Ota omasi, niin minä nostan nämä talteen.»", "“Agreed. Take what is yours, and I will put these away.”"],
      ["Nainen hymyilee. »Siinä on minulle vastinetta. Pidä omastasi hyvää huolta.»", "The woman smiles. “That is a fair return. Take good care of what is yours.”"],
      ["»Hyvät kaupat. Ehkäpä taas tavataan tällä rannalla.»", "“A good trade. Perhaps we will meet on this shore again.”"],
      ["»Minä otan nuo. Toivon, että minun tavaroistani on sinulle yhtä lailla iloa.»", "“I will take those. I hope my goods serve you as well as yours serve me.”"],
    ],
    tooSmall: [
      ["»Käsityö vie aikaa. Anna vielä jotakin lisäksi.»", "“Handiwork takes time. Add a little more.”"],
      ["»Vähän vielä, niin voisin luopua siitä.»", "“A little more and I could part with it.”"],
      ["»Olisiko sinulla vielä evästä vaihtoon?»", "“Have you any more provisions to trade?”"],
      ["»Tuosta on hyötyä, mutta pyydän enemmän. Mitä muuta toit?»", "“That is useful, but I ask more. What else did you bring?”"],
    ],
    unwanted: [
      ["»Tuolla en tee kotona mitään. Tarvitsisin evästä tai pienen vaskenpalan.»", "“I have no use for that at home. I could use provisions or a small piece of bronze.”"],
      ["Nainen vilkaisee asetelinettä. »Näytä tuota sepälle. Minulla on toisenlaiset tarpeet.»", "The woman glances at the rack. “Show that to the smith. I need other things.”"],
      ["»Pidä tuo itselläsi. Ottaisin jotakin, mitä voin käyttää arkena.»", "“Keep that. I would rather have something I can use at home.”"],
      ["»Olisiko sinulla jotakin muuta antaa? Tuota joutuisin kantamaan aivan suotta.»", "“Have you something else to give? I would only carry that home for nothing.”"],
    ],
    soldOut: [
      ["»Viimeinen meni jo. Enempää en ehtinyt tehdä.»", "“The last one is gone. I had no time to make more.”"],
      ["»Tuossa se oli, vaan toinen ostaja ehti ensin.»", "“It was right there, but another buyer got there first.”"],
      ["»Kaikki sen laatuiset on jo vaihdettu.»", "“I’ve already traded all I had of that kind.”"],
      ["»Voi, kun olisit tullut vähän aiemmin! Nyt on myöhäistä.»", "“If only you’d come a little sooner! Now it’s too late.”"],
    ],
    noChange: [
      ["»Antaisin jotakin lisäksi, jos minulla olisi. Sopivaa vaskenpalaa ei nyt löydy.»", "“I would put something else in if I could. I have no bronze piece of the right size.”"],
      ["Nainen katsoo vyöpussiinsa. »Ei minulla ole niin pientä vaskenkappaletta antaa.»", "The woman looks in her belt pouch. “I have no piece of bronze small enough to give you.”"],
      ["»Tuosta jää minulle ylimääräistä. Onko sinulla pienempää palaa tai tavaraa sen sijaan?»", "“That leaves me with more than I asked. Have you a smaller piece or something else instead?”"],
      ["»Vaihdetaan, jos tahdot. En vain saa tasattua vaskella.»", "“We can trade if you wish. I cannot make it even with bronze.”"],
    ],
    banned: [
      ["Nuori nainen nostaa tavarat pois kätesi ulottuvilta. »Tule ensi markkinoilla. Tänään jätän kaupanteon tähän.»", "The young woman moves her goods out of reach. “Come back at the next market. That is all the trading I will do with you today.”"],
      ["»Nyt pyydät liikoja. Puhutaan kaupasta seuraavan kerran, kun rannalla taas pidetään markkinat.»", "“Now you ask too much. Let us speak of trade when there is another market on this shore.”"],
      ["»Vie tavarasi. Ensi markkinoilla voit yrittää uudestaan.»", "“Take your goods away. You can try again at the next market.”"],
      ["Nuori nainen pudistaa päätään. »Ei kauppoja tällä kertaa. Palaa, kun kojut taas pystytetään.»", "The young woman shakes her head. “No trade between us this time. Come back when the stalls are raised again.”"],
    ],
    strict: [
      ["»En suostu enempään. Tuo lisäksi jotakin, mikä auttaa arjessa.»", "“I will yield no further. Add something I can use at home.”"],
      ["»Kauppa pysyy sovituissa ehdoissa. Jos tahdot nuo, tarjoa enemmän.»", "“My terms stand. If you want those goods, offer more.”"],
      ["Nuori nainen vetää tavarat takaisin eteensä. »Tarvitsen sen verran vastineeksi kuin pyysin.»", "The young woman draws the goods back in front of her. “I need as much in return as I asked.”"],
      ["»Näytit jo, mitä annat vähimmillään. Näytä nyt, mitä voit lisätä.»", "“You have shown me the least you would give. Now show me what you can add.”"],
    ],
    distrust: [
      ["»Muistan, mitä veit. Jos tahdot käydä kauppaa nyt, tarjoa täysi vastine.»", "“I remember what you took. If you wish to trade now, offer its full worth.”"],
      ["Nuori nainen siirtää tavarat eteensä. »Tasan voin vaihtaa, mutta vajaaksi en kauppaa jätä.»", "The young woman moves the goods in front of her. “I will trade on even terms, but I will not be left short.”"],
      ["»Viimeksi otit kysymättä. Nyt sovitaan koko vastineesta ennen kuin mitään siirretään.»", "“Last time you took without asking. Now we agree on the full return before anything changes hands.”"],
      ["»Voin tehdä kanssasi kaupat. Sen verran jäin viimeksi vaille, että nyt pyydän täyden vastineen.»", "“I can trade with you. I was left short enough last time that I ask the full return now.”"],
    ],
    haggleRefused: [
      ["»Vähän on vaille. Mitä muuta voisit antaa?»", "“It is a little short. What else could you give?”"],
      ["Nuori nainen harkitsee tarjousta. »Olisi siitä hyötyä, mutta lisää vielä jotakin.»", "The young woman considers the offer. “It would be useful, but add something more.”"],
      ["»Melkein vaihtaisin. Jotakin pitäisi vielä tulla minulle päin.»", "“I would almost trade for that. I would need a little more coming my way.”"],
      ["»Ei vielä sovi. Ehkä saat vaihdon kohdalleen pienellä lisällä.»", "“That will not do yet. A small addition might settle the bargain.”"],
    ],
    haggleAccepted: [
      ["Nuori nainen nyökkää. »Hyvä on. Tuolla vaihdetaan.»", "The young woman nods. “Very well. We will trade on those terms.”"],
      ["»Olisin pyytänyt hiukan enemmän, mutta tästä on minulle hyötyä. Ota omasi.»", "“I would have asked a little more, but these will be useful to me. Take what is yours.”"],
      ["»Käyköön. Vähästä ei kannata rikkoa kauppaa.»", "“Let it stand. It is not worth breaking a bargain over so little.”"],
      ["»Tällä kertaa suostun. Minä panen nämä talteen ja sinä viet omasi.»", "“This time I agree. I will put these away, and you can take yours.”"],
    ],
    haggleGoodwill: [
      ["»No, menköön sinulle tällä hintaa. Täällä kerrotaan, että puolustat matkalaisia poluilla.»", "“Well, let it go to you at this price. They say here that you defend travellers on the paths.”"],
      ["Nuori nainen katsoo sinua tarkemmin. »Sinä siis ajoit Pohjan miehet pois. Silloin tämä riittää minulle.»", "The young woman takes a closer look at you. “So you drove off the men of Pohjola. Then this is enough for me.”"],
      ["»Kuulin soljesta, jota et huolinut. Sellaiselle ihmiselle annan mielelläni hiukan periksi.»", "“I heard about the brooch you wouldn't take. I'll gladly give a little ground to someone like that.”"],
      ["»Sinun ansiostasi uskallan itsekin kävellä kotiin. Kaupat siis.»", "“Thanks to you, I dare walk home myself. A bargain, then.”"],
    ],
    gloves: [
      ["»Pehmitin nahan itse. Sormet jätin vapaiksi, ettei ote kahvasta lipsu.»", "“I softened the leather myself. I left the fingers free, so your grip on the hilt won’t slip.”"],
      ["»Kämmenselkään ompelin kaksinkertaisen läpän. Se säästää rystysiäsi.»", "“I stitched a double flap over the back of the hand. It will spare your knuckles.”"],
      ["»Kyynärvarren suojan nyöritin ristiin. Kiristä sen verran kuin hiha antaa myöten.»", "“I laced the forearm guard crosswise. Tighten it as far as your sleeve allows.”"],
      ["»Kämmen jää paljaaksi, niin kahva tuntuu kädessä. Ruskea nahka kestää sateen ja kurin.»", "“The palm stays bare, so you can feel the grip. The brown leather stands up to rain and mud.”"],
    ],
    glovesBlack: [
      ["»Värjäsin nämä lepänkuorella ja raudalla. Sain värin tasaiseksi kuin syysyön.»", "“I dyed these with alder bark and iron. I got the colour as even as an autumn night.”"],
      ["Nuori nainen kääntelee mustaa hansikasta. »Katso, ei yhtään laikkua. Kolmesti kastoin, ennen kuin musta tarttui.»", "The young woman turns a black glove over. “Look, not a single blotch. I dipped it three times before the black took.”"],
      ["»Mustat ovat ylpeyteni. Väri on syvä kuin syysyö, eikä se haalistu sateessa.»", "“The black pair is my pride. The colour is as deep as an autumn night, and rain won’t fade it.”"],
      ["»Musta maksaa vähän enemmän. Värjäys vei viikon, mutta katso, miten tasainen siitä tuli.»", "“The black pair costs a little more. The dyeing took a week, but see how even it came out.”"],
    ],
    largeBackpack: [
      ["»Isossa on kaksitoista lisäpaikkaa. Tuohisuikaleitakin siihen kului kahden kontin edestä.»", "“The large one gives you twelve extra slots. It took two packs’ worth of bark to weave.”"],
      ["»Tähän punoin leveät viilekkeet. Kaksitoista lisäpaikkaa, kahden pienen kontin hinta.»", "“I wove broad straps for this one. Twelve extra slots for the price of two small packs.”"],
      ["»Pitkälle matkalle ottaisin ison. Se vetää kahden pienen verran ja maksaa saman kuin ne yhteensä.»", "“For a long journey I’d take the large one. It holds as much as two small packs and costs the same as the pair.”"],
      ["»Jos kannat paljon, valitse tämä. Kaksitoista paikkaa lisää, pienessä on kuusi.»", "“If you carry a heavy load, take this one. Twelve extra slots, where the small one has six.”"],
    ],
    backpack: [
      ["»Tuohi on punottu kahteen kertaan. Sateellakin sen sisällä säilyvät eväät.»", "“The bark is woven in two layers. Your provisions will keep inside even in the rain.”"],
      ["»Kontin saa selkään, niin jäävät kädet vapaiksi.»", "“Wear it on your back, and your hands are free.”"],
      ["Nuori nainen vetää hihnasta. »Tästä kannat. Katso, miten tiukasti reunat on punottu.»", "The young woman tugs a strap. “Carry it by these. Look how tightly the edges are woven.”"],
      ["»Tähän mahtuvat eväät ja vielä muuta päälle. Tuohi itsessään painaa vähän.»", "“There is room for provisions and more beside. The bark itself weighs little.”"],
    ],
  },
  trader: {
    greet: [
      ["»Haa, tuuli kääntyy. Vielä ehdimme, eikö? Suolaa laivasta.»", "“Ah, wind turning. Still time, yes? Salt from my ship.”"],
      ["»Minun maassa sanomme… no, täällä suola. Tuoksuuko meri vielä?»", "“In my land we call it… well, here, salt. Still smells of sea?”"],
      ["»Pieni nassakka, pitkä matka. Suolaa. Maista, jos tahdot.»", "“Little pouch, long voyage. Salt. A taste, if you like.”"],
      ["»Tervetuloa, ystävä. Sinulla ehkä talja? Minulla suolaa.»", "“Welcome, friend. A hide to trade, perhaps? I have salt.”"],
    ],
    accepted: [
      ["»Haa, sovittu! Hyvä tuuli sinulle.»", "“Ah, agreed! Fair winds to you.”"],
      ["»Sinulle tuo, minulle tämä. Näin, ystävä.»", "“That for you, this for me. There, friend.”"],
      ["»Kaupat, niinhän sanotte? Kaupat!»", "“A bargain, you call it? A bargain!”"],
      ["»Hyvä vaihto. Nähdään taas rannassa.»", "“Good trade. We meet again on shore.”"],
    ],
    tooSmall: [
      ["»Matka pitkä, ystävä. Vähän lisää?»", "“Long voyage, friend. A little more?”"],
      ["»Haa, niin halvalla? Silloin soutajat jäävät ilman palkkaa.»", "“Ah, so cheap? Then my rowers go unpaid.”"],
      ["»Vähän kevyt tarjous. Onko pronssia lisäksi?»", "“A light offer. Some bronze to add?”"],
      ["»En vielä suostu. Mitä muuta veneeseen vietäväksi?»", "“I cannot agree yet. What else for my boat?”"],
    ],
    unwanted: [
      ["»Taljoja, torahampaita, pronssia, nahkahansikkaita. Niitä minä vien kotiin.»", "“Hides, tusks, bronze, leather gloves. These I take home.”"],
      ["»Ei tuota, ystävä. Ehkä villisian hammas?»", "“Not that, friend. A boar’s tusk, perhaps?”"],
      ["»Kotona tuota riittää. Olisiko taljaa?»", "“Plenty of that back home. A hide, perhaps?”"],
      ["»Haa, tuota ei. Pronssi kävisi hyvin.»", "“Ah, that will not do. Bronze would suit nicely.”"],
    ],
    soldOut: [
      ["»Haa, myöhästyit. Viimeinen meni.»", "“Ah, too late. Last one gone.”"],
      ["»Tyhjä paikka, katso. Kaikki vaihdettu.»", "“Empty space, see? All traded.”"],
      ["»Kysyt lisää? Laivassakaan ei enää.»", "“You ask for more? None left aboard.”"],
      ["»Kauppa kävi hyvin, ystävä. Minulla ei enempää.»", "“Good trade today, friend. I have no more.”"],
    ],
    noChange: [
      ["»Haa, vaihtoa… pienet palat loppuivat. Käykö silti?»", "“Ah, change… no small pieces left. Still willing?”"],
      ["»Liikaa, ystävä. En saa tasan.»", "“Too much, friend. I cannot make it even.”"],
      ["»Pienempää pronssia, onko? Minulla ei.»", "“Smaller bronze, perhaps? I have none.”"],
      ["»En saa annettua takaisin. Tahdotko silti?»", "“No change to give. Still want it?”"],
    ],
    banned: [
      ["»Nyt suljen pussin. Ensi markkinoilla ehkä.»", "“Now I close the purse. Next market, perhaps.”"],
      ["»Ei kauppaa. Palaa ensi markkinoilla.»", "“No trade. Come back next market.”"],
      ["»Haa, pilkkaat minua? Tule vasta ensi markkinoille.»", "“Ah, you mock me? Only come back next market.”"],
      ["»Puhutaan taas, kun laiva palaa ensi markkinoille.»", "“We talk again when my ship returns next market.”"],
    ],
    strict: [
      ["»Ystävä, nyt pyydän enemmän. Tinkiminen loppu.»", "“Friend, now I ask more. Haggling is over.”"],
      ["»Täysi hinta, ja vähän soutajille.»", "“Full price, and a little for my rowers.”"],
      ["»Kaksi kertaa jo kieltäydyin. Nyt kalliimpi.»", "“Twice I refused already. Dearer now.”"],
      ["»Haa, vielä tingit? Lisää päälle, sitten vaihdan.»", "“Ah, still bargaining? A little extra, then we trade.”"],
    ],
    distrust: [
      ["»Satamassa puhutaan. Kuulin varkaudesta. Täysi hinta.»", "“People talk at the landing. I heard of the theft. Full price.”"],
      ["»Luvatta otit, niinkö? Nyt en tingi.»", "“You took without leave, yes? No haggling now.”"],
      ["»Haa, sinut muistan. Täysi vastine tällä kertaa.»", "“Ah, I remember you. Full payment this time.”"],
      ["»Luottamus meni tavaran mukana. Täysi hinta, ystävä.»", "“Trust went with the goods. Full price, friend.”"],
    ],
    haggleRefused: [
      ["»Jo melkein, ystävä. Vielä vähän?»", "“Almost, friend. A little more?”"],
      ["»Haa, tekisi mieli. Mutta jotakin puuttuu.»", "“Ah, tempting. But something missing.”"],
      ["»Pieni lisä, silloin ehkä.»", "“A little extra, then perhaps.”"],
      ["»Vielä en nyökkää. Onko pussissa lisää?»", "“No nod from me yet. More in your pouch?”"],
    ],
    haggleAccepted: [
      ["»Haa, olkoon. Hyvin tingitty!»", "“Ah, very well. Good bargaining!”"],
      ["»Tuuli nousee. Suostun, ystävä.»", "“Wind rising. I agree, friend.”"],
      ["»Sinä saisit paikan laivassani. Kaupat!»", "“A place for you on my ship. A bargain!”"],
      ["»Vähän vähemmän, mutta hyvä mieli. Sovittu.»", "“A little less, but a happy heart. Agreed.”"],
    ],
    haggleGoodwill: [
      ["»Haa, sinulle tällä hinnalla! Kuulin, ystävä: sinä autat matkalaisia poluilla.»", "“Ah, for you, this price! I heard, friend: you help travellers on the paths.”"],
      ["»Hyvä maine on kuin myötätuuli. Sinulla sitä on. Kaupat!»", "“Good name is like fair wind. You have it. A bargain!”"],
      ["»Nuori pari kertoi. Kaksi henkeä, ei palkkaa! Ota, ystävä, ota.»", "“Young couple told me. Two lives, no pay! Take it, friend, take it.”"],
      ["»Turvallinen polku tuo ostajia. Siitä sinulle vähän halvemmalla.»", "“Safe path brings buyers. So for you, a little cheaper.”"],
    ],
    salt: [
      ["»Suolanassakka. Puolen pronssirenkaan arvo, ystävä.»", "“Salt pouch. Worth half a bronze ring, friend.”"],
      ["»Valkoista kuin lumi. Maista! Puolen renkaan edestä koko nassakka.»", "“White as snow. Taste! Half a ring’s worth for the whole pouch.”"],
      ["»Pidä kuivana, näin. Suolasta pyydän puolen renkaan verran.»", "“Keep dry, like so. For salt I ask half a ring’s worth.”"],
      ["»Haa, kotona tätä kaloille. Puoli pronssirengasta vastaisi nassakkaa.»", "“Ah, at home we use this for fish. Half a bronze ring would buy the pouch.”"],
    ],
  },
  traveller: {
    helmet: [
      ["»Rautakypärä. Rannassa saat halvemmalla, jos sinne asti joudat.»", "“An iron helmet. Cheaper on the shore if you have time to go that far.”"],
      ["»Kolme neljännestä rengasta ja torahammas? Siitä jää jo yli.»", "“Three quarters of a ring and a tusk? That’s more than enough.”"],
      ["»Kaksi torahammasta, toinen iso, niin saat rautakypärän.»", "“Two tusks, one of them large, and the iron helmet is yours.”"],
      ["»Kypärä painaa kontissa. Siksi pyydän hiukan enemmän kuin rantaseppä.»", "“A helmet weighs heavy in my pack. That’s why I ask a little more than the smith on the shore.”"],
    ],
    greet: [
      ["»Onko sinulla pronssia, hirvennahkaa tai torahampaita? Näytähän.»", "“Have you bronze, moose hides or tusks? Let me see.”"],
      ["»Pronssisoljet, renkaat ja renkaanpalat kelpaavat. Hirvennahka ja torahampaatkin käyvät.»", "“I take bronze brooches and rings, even pieces of a ring. Moose hides and tusks too.”"],
      ["»Torahammas kelpaa, isosta annan enemmän. Myös pronssi ja hirvennahka käyvät kaupaksi.»", "“I’ll take a tusk and give more for a large one. Bronze and moose hides sell well too.”"],
      ["»Minun kotikylässäni kysellään hirvennahkoja ja torahampaita. Pronssille löytyy ottaja kaikkialla.»", "“They ask for moose hides and tusks in my village. Bronze finds a buyer anywhere.”"],
    ],
    accepted: [
      ["»Sovittu. Jatkukoon tiesi kevein mielin.»", "“Agreed. May you go on with a light heart.”"],
      ["Kauppias nyökkää. »Kelpaa. Pane omasi talteen.»", "The merchant nods. “That will do. Stow what is yours.”"],
      ["»Nyt ovat kaupat tehdyt. Hyvää taivalta sinulle.»", "“Our bargain is made. A good road to you.”"],
      ["»Siinä saat omasi. Minä käärin omani matkaan.»", "“There is your share. I will wrap mine for the road.”"],
    ],
    tooSmall: [
      ["»Lisää vähän vaskea, niin pääsemme samoihin.»", "“A little more bronze and we shall be even.”"],
      ["»Pitkä taival on takana. Tuosta en vielä omiani anna.»", "“I have come a long way. I cannot part with my goods for that.”"],
      ["»Vielä jää vajaaksi. Näytä, jos pussissasi on toinen pala.»", "“It falls a little short. See if you have another piece in your pouch.”"],
      ["»Pyydä vähän vähemmän tai pane tarjoukseen lisää.»", "“Ask for a little less, or put more into the bargain.”"],
    ],
    unwanted: [
      ["»Tuota en ota. Tarjoa pronssia, hirvennahkaa tai torahampaita.»", "“I’ll pass on that. Offer bronze, moose hide or tusks.”"],
      ["»Pidä tuo itselläsi. Löytyisikö pronssia, vaikkapa solki? Myös hirvennahka tai torahammas kävisi.»", "“Keep that. Any bronze, perhaps a brooch? A moose hide or a tusk would do too.”"],
      ["»Tuolle en löydä ostajaa. Pronssin, hirvennahan ja torahampaat saan kyllä kaupaksi.»", "“I’d find no buyer for that. Bronze, moose hides and tusks I can sell.”"],
      ["»Yhden ihmisen selkä ei kaikkea kanna. Otan vain pronssia, hirvennahkoja ja villisian torahampaita.»", "“One back cannot carry everything. I take only bronze, moose hides and boar tusks.”"],
    ],
    soldOut: [
      ["»Nyt se viimeinenkin meni. Tyhjää kumisee konttini.»", "“There went the last of it. My pack rings hollow.”"],
      ["»Sentään keveni kantamus. Eipä ole tuota enempää antaa.»", "“My load is lighter, at least. I have no more of that.”"],
      ["»Kaikki mitä matkassa oli, on siitä nyt mennyt.»", "“All I had of that on the road is gone now.”"],
      ["Kauppias tunnustelee kantamustaan. »Eipä täältä tuota enää löydy.»", "The merchant feels his pack. “There is no more of that in here.”"],
    ],
    backpack: [
      ["»Tähän punoin koivun tuohen. Kokeile, miten kevyt se on tyhjänä.»", "“I wove this from birch bark. Feel how light it is empty.”"],
      ["»Pane eväät konttiin ja kontti selkään, niin saat kädet vapaiksi.»", "“Provisions in the pack, pack on your back. Then your hands are free.”"],
      ["»Kestävä on tuohen punos. Tuo kantoi evääni tänne asti.»", "“The bark weave holds well. That one carried my provisions this far.”"],
      ["»Tuohen laidat ovat lujat. Mikä sinne mahtuu, se kulkee mukanasi.»", "“The bark sides are stout. Whatever fits in there will go with you.”"],
    ],
    arrows: [
      ["»Viisin kappalein sidoin nuoleni. Nippu mahtuu pieneenkin viineen.»", "“I bound my arrows five at a time. A bundle fits even a small quiver.”"],
      ["»Nämä ovat kuivia ja suoria. Viisi kussakin nipussa.»", "“These are dry and straight. Five in each bundle.”"],
      ["»Ehjät sulat, sileät varret. Ota nippu metsälle.»", "“Sound feathers, smooth shafts. Take a bundle for the hunt.”"],
      ["»Jousi kaipaa nuolta. Näitä on viisi sidoksessa.»", "“A bow has need of arrows. These come five to a bundle.”"],
    ],
    flatbread: [
      ["»Ohraa vain ja kuuma kivi. Niillä syntyi näitä rieskoja.»", "“Barley and a hot stone. That is how these flatbreads came to be.”"],
      ["»Leipää on helppo kantaa. Ota rieskaa seuraavalle taipaleelle.»", "“Bread travels well. Take some flatbread for the next stretch.”"],
      ["»Liinan alle panin ohrarieskat. Siinä ovat pysyneet ehjinä.»", "“I laid the barley cakes under a cloth. They have kept whole there.”"],
      ["»Maistapa ohrarieskaa, kun seuraavan kerran istut kannolle.»", "“Try a barley cake the next time you sit down on a stump.”"],
    ],
  },
  apprentice: {
    greet: [
      ["Sälli nuuhkii ilmaa. »Emäntä toi rieskaa. Tiesin sen jo ennen kuin näin pöydän.»", "The apprentice sniffs the air. “The housewife brought flatbread. I knew it before I saw the table.”"],
      ["»Tuo laivalla tullut seppäkin myy nuolia. Pitäisiköhän minun kertoa mestarille?»", "“That smith from the ship sells arrows too. Should I tell my master?”"],
      ["»Katso laivan hirvenpäätä! Sellaisen minäkin veistän, kun opin.»", "“Look at the elk’s head on the ship! I shall carve one like it when I learn.”"],
      ["»Minun mestarini jäi pajalle. Tuo toinen seppä on meren takaa.»", "“My master stayed at the forge. That other smith comes from across the sea.”"],
    ],
  },
  urho: {
    greet: [
      ["»Sepän kilpi kääntyy kädessä kevyesti. Kysy häneltä, jos haluat kokeilla.»", "“The smith’s shield turns lightly in the hand. Ask him if you would try it.”"],
      ["Nuori urho vilkaisee laivaa. »Tulin katselemaan aseita ja jäin tuijottamaan vettä. Tuolla pääsisi kauas.»", "The young warrior glances at the ship. “I came to look at weapons and ended up staring at the water. A ship like that could take you far.”"],
      ["»Minä tarvitsisin kontin. Näitkö tuohitöitä tekevän naisen? Hänellä on sellainen mukanaan.»", "“I could use a pack. Have you seen the woman who works birch bark? She has one with her.”"],
      ["»Rengaspaitaan menisi kaksi ehjää pronssirengasta. Minulla on vasta puolikas.»", "“That mail shirt would cost me two whole bronze rings. I’ve only got half of one.”"],
    ],
  },
} as const satisfies Record<string, Readonly<Record<string, Variants>>>;

const UI = {
  "trade.open": ["Katsotaan tavaroita", "Let us look at your goods"],
  "trade.offer": ["Tarjoat", "You offer"],
  "trade.request": ["Pyydät vastineeksi", "You ask in return"],
  "trade.confirm": ["Vahvista vaihto", "Confirm exchange"],
  "trade.propose": ["Ehdota kauppaa", "Propose a trade"],
  "trade.proposeHint": ["Hyväksytty ehdotus toteuttaa vaihdon heti.", "If the seller accepts, the exchange happens at once."],
  "trade.back": ["Palaa puheille", "Return to conversation"],
  "trade.empty": ["Ei tavaroita tässä luettelossa.", "There are no goods in this list."],
  "trade.ready": ["Myyjä on valmis vaihtoon.", "The seller is ready to trade."],
  "trade.overpay": ["Annat vaihdossa enemmän kuin saat. Vahvista vain, jos haluat silti tehdä kaupat.", "You are giving more than you receive. Confirm if you still wish to trade."],
  "trade.more": ["Lisää tarjoukseen", "Add to the exchange"],
  "trade.less": ["Poista tarjouksesta", "Remove from the exchange"],
  "trade.unavailable": ["Tarjous on muuttunut. Tarkista valitut tavarat.", "The offer has changed. Check the selected goods."],
  "trade.packOwned": ["Voit kantaa vain yhtä konttia. Voit vaihtaa pienen isompaan.", "You can carry only one pack. You can upgrade a small pack to a larger one."],
  "trade.packUpgrade": ["Iso kontti korvaa pienen. Tavarat siirtyvät mukana.", "The large pack replaces the small one. Your belongings transfer with it."],
} as const satisfies Record<string, Translation>;

export type MarketTradeSpeaker = keyof typeof LINES;
export type MarketTradeSituation = {
  [Speaker in MarketTradeSpeaker]: keyof typeof LINES[Speaker];
}[MarketTradeSpeaker];

type Variant = 1 | 2 | 3 | 4;
type DialogueKey = {
  [Speaker in MarketTradeSpeaker]: `trade.${Speaker}.${keyof typeof LINES[Speaker] & string}.${Variant}`;
}[MarketTradeSpeaker];
type MarketTradeTextKey = DialogueKey | keyof typeof UI;

function lineKey(speaker: MarketTradeSpeaker, situation: MarketTradeSituation, variant: Variant): DialogueKey {
  return `trade.${speaker}.${situation}.${variant}` as DialogueKey;
}

function localizedText(languageIndex: 0 | 1): Record<MarketTradeTextKey, string> {
  const entries: [string, string][] = Object.entries(UI).map(([key, text]) => [key, text[languageIndex]]);
  const speakers: Record<MarketTradeSpeaker, Readonly<Record<string, Variants>>> = LINES;
  for (const [speaker, situations] of Object.entries(speakers)) {
    for (const [situation, variants] of Object.entries(situations)) {
      variants.forEach((text, index) => entries.push([`trade.${speaker}.${situation}.${index + 1}`, text[languageIndex]]));
    }
  }
  return Object.fromEntries(entries) as Record<MarketTradeTextKey, string>;
}

export const MARKET_TRADE_FI = localizedText(0);
export const MARKET_TRADE_EN = localizedText(1);

export function marketTradeLineKeys(speaker: MarketTradeSpeaker, situation: MarketTradeSituation): readonly DialogueKey[] {
  const available = Object.hasOwn(LINES[speaker], situation) ? situation : "greet";
  return [lineKey(speaker, available, 1), lineKey(speaker, available, 2), lineKey(speaker, available, 3), lineKey(speaker, available, 4)];
}
