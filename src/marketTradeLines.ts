type Translation = readonly [finnish: string, english: string];
type Variants = readonly [Translation, Translation, Translation, Translation];

const LINES = {
  smith: {
    greet: [
      ["»Katso telineestä, mikä istuu käteesi. Sitten katsomme, mitä toit.»", "“Find what suits your hand on the rack. Then let us see what you brought.”"],
      ["Seppä pyyhkii kätensä. »Minulla on aseita ja nuolia. Mitä kaipaat matkallesi?»", "The smith wipes his hands. “I have weapons and arrows. What do you need for the road?”"],
      ["»Onko pussissasi vaskia tai vanhaa terää? Näytä, niin katsotaan, mitä niillä saa.»", "“Have you bronze or an old blade in your pouch? Let us see what they will fetch.”"],
      ["»Taonnat ovat tuossa. Valitse ensin, niin katsotaan, mitä vaihtoon kelpaa.»", "“My work is laid out there. Choose first, then we will see what will do in exchange.”"],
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
      ["»Tuo voisi kelvata toiseen kojuun. Näytä minulle jotakin muuta.»", "“Another stall might want that. Show me something else.”"],
      ["»Pidä nuo itselläsi. Pajalle tarvitsen muuta tavaraa.»", "“Keep those. I need other goods for the forge.”"],
    ],
    soldOut: [
      ["»Siinä oli viimeinen. Paja saa pian töitä.»", "“That was the last. The forge will be busy soon.”"],
      ["Seppä vilkaisee varastoaan. »Pyytämääsi ei ole jäljellä sen vertaa.»", "The smith checks his stock. “I have not that many left.”"],
      ["»Sen verran toin, sen verran meni. Katso mitä on jäljellä.»", "“What I brought has gone. See what still remains.”"],
      ["»Siitä on jo tehty kaupat. Valitse, mitä tästä vielä löytyy.»", "“That has been traded. Choose from what is left here.”"],
    ],
    noChange: [
      ["»Vaski riittää. Minulla vain ei ole pienempää palaa antaa takaisin.»", "“The bronze is plenty. I have no smaller piece to put in.”"],
      ["Seppä katsoo pussiinsa. »Vaihtoon ei riitä pienempää vaskia. Katso, kelpaisiko jokin muu.»", "The smith looks in his pouch. “I am short of small bronze pieces. See if something else will do.”"],
      ["»En saa vaihtoa sillä palalla tasan. Voit pyytää muuta tavaraa lisäksi.»", "“I cannot even the trade with that piece. You may ask for other goods with it.”"],
      ["»Kaupat kyllä syntyvät, jos tahdot. Pienempää vaskenkappaletta minulta vain puuttuu.»", "“We can make the bargain if you wish. I am short of smaller pieces of bronze.”"],
    ],
    spear: [
      ["»Ota varresta. Käsi löytää tasapainon heti.»", "“Take it by the shaft. Your hand will find the balance at once.”"],
      ["»Keihään varsi on suora ja kärki istuu lujassa.»", "“A straight shaft, and the spearhead sits firm.”"],
      ["»Katso kärjen suuta. Takoin sen istumaan tiiviisti varteen.»", "“Look at the socket. I forged it to fit snugly on the shaft.”"],
      ["Seppä taputtaa keihään vartta. »Tällä pitää vastuksen askeleen kauempana.»", "The smith pats the shaft. “This will keep trouble a step farther away.”"],
    ],
    shield: [
      ["»Koeta otetta. Kilpi kääntyy vikkelästi, kun ote sopii.»", "“Try the grip. The shield turns quickly when the grip fits.”"],
      ["»Sileä lauta, luja kädensija. Niistä hyvä kilpi alkaa.»", "“Smooth boards and a stout grip. That is where a good shield begins.”"],
      ["Seppä kopauttaa kupuraa. »Tuohon saa isku osua.»", "The smith taps the boss. “Let the blow land there.”"],
      ["»Tämä kulkee kevyesti selällä. Hätiin sen saa käteen yhdellä vedolla.»", "“Light on the back, and you can draw it to hand in a single pull.”"],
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
      ["Nuori nainen nostaa kontin esiin. »Itse punoin. Olisiko sinulla sille vastinetta?»", "The young woman lifts the pack. “I wove this myself. Have you something to trade for it?”"],
      ["»Onko kädet täynnä tavaraa? Tähän konttiin mahtuu lisää.»", "“Are your hands full? This pack has room for more.”"],
      ["»Ruukkuja poltan kotona. Tänne toin myös tuohikontin, katsohan.»", "“I fire pots at home. I brought a birch-bark pack here too. Have a look.”"],
      ["Nainen kääntää kontin kantohihnat näkyviin. »Kokeile, kävisikö se sinulle.»", "The woman turns the pack to show its straps. “See if it would suit you.”"],
    ],
    accepted: [
      ["»Sovittu. Ota omasi, niin minä nostan nämä talteen.»", "“Agreed. Take what is yours, and I will put these away.”"],
      ["Nainen hymyilee. »Siinä on minulle vastinetta. Pidä omastasi hyvää huolta.»", "The woman smiles. “That is a fair return. Take good care of what is yours.”"],
      ["»Hyvät kaupat. Ehkäpä taas tavataan tällä rannalla.»", "“A good trade. Perhaps we will meet on this shore again.”"],
      ["»Minä otan nuo. Toivon, että minun tavaroistani on sinulle yhtä lailla iloa.»", "“I will take those. I hope my goods serve you as well as yours serve me.”"],
    ],
    tooSmall: [
      ["»Punoin konttia monta iltaa. Jotakin tarvitsisin vielä lisäksi.»", "“I wove the pack over many evenings. I would need something more besides.”"],
      ["Nuori nainen silittää tuohen reunaa. »Vähän vielä, niin voisin luopua siitä.»", "The young woman passes a hand over the edge of the bark. “A little more, and I could part with it.”"],
      ["»Olisiko sinulla vielä evästä vaihtoon? Nyt kontti jää minulle.»", "“Have you any more provisions to trade? For now I shall keep the pack.”"],
      ["»Tuosta on hyötyä, mutta kontista pyydän enemmän. Mitä muuta toit?»", "“That is useful, but I ask more for the pack. What else did you bring?”"],
    ],
    unwanted: [
      ["»Tuolla en tee kotona mitään. Tarvitsisin evästä tai pienen vaskenpalan.»", "“I have no use for that at home. I could use provisions or a small piece of bronze.”"],
      ["Nainen vilkaisee asetelinettä. »Näytä tuota sepälle. Minulla on toisenlaiset tarpeet.»", "The woman glances at the rack. “Show that to the smith. I need other things.”"],
      ["»Pidä tuo itselläsi. Minun kontistani käy paremmin jokin, mitä voin käyttää arkena.»", "“Keep that. I would rather trade the pack for something I can use at home.”"],
      ["»Olisiko sinulla jotakin muuta antaa? Tuota joutuisin kantamaan aivan suotta.»", "“Have you something else to give? I would only carry that home for nothing.”"],
    ],
    soldOut: [
      ["»Ainoa konttini lähti jo matkaan toisen olalla.»", "“My only pack has already gone on someone else’s shoulders.”"],
      ["Nuori nainen osoittaa tyhjää kohtaa. »Punoin tänne yhden. Se meni jo.»", "The young woman points to an empty spot. “I wove one for the market. It has gone.”"],
      ["»En ehtinyt punoa tänne toista. Tästä ei nyt saa enempää.»", "“I had no time to weave a second one. There are no more to be had here today.”"],
      ["»Siitä tehtiin jo kaupat. Seuraava on vielä tuohina kotona.»", "“That has been traded. The next one is still strips of bark at home.”"],
    ],
    noChange: [
      ["»Antaisin jotakin lisäksi, jos minulla olisi. Sopivaa vaskenpalaa ei nyt löydy.»", "“I would put something else in if I could. I have no bronze piece of the right size.”"],
      ["Nainen katsoo vyöpussiinsa. »Ei minulla ole niin pientä vaskenkappaletta antaa.»", "The woman looks in her belt pouch. “I have no piece of bronze small enough to give you.”"],
      ["»Tuosta jää minulle ylimääräistä. Onko sinulla pienempää palaa tai tavaraa sen sijaan?»", "“That leaves me with more than I asked. Have you a smaller piece or something else instead?”"],
      ["»Kontti käy vaihtoon, jos tahdot. En vain saa tasattua vaskella.»", "“The pack is yours to trade for if you wish. I cannot make it even with bronze.”"],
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
      ["»Lounaistuuli toi laivani tälle rannalle. Tulin katsomaan, mitä täällä väki tekee ja kantaa.»", "“The south-west wind brought my ship to this shore. I came to see what the folk here make and carry.”"],
      ["»Kotirannassani hyvät turkikset ovat arvossaan. Siksi pidän kulkiessa silmäni auki.»", "“Good furs are prized on my home shore. That is why I keep an eye out on my travels.”"],
      ["Kauppamies osoittaa lahtea. »Keula kääntyy kotiin, kun tuuli taas nousee. Sitä ennen ehdin jutella.»", "The merchant points across the bay. “The prow turns home when the wind rises again. There is time to talk before then.”"],
      ["»Jos kaipaat matkaevästä, kysy emännältä. Hänen pöytänsä löytää tuoksusta.»", "“If you need provisions, ask the housewife. You will find her table by the smell.”"],
    ],
  },
  apprentice: {
    greet: [
      ["Sälli nuuhkii ilmaa. »Emäntä toi rieskaa. Tiesin sen jo ennen kuin näin pöydän.»", "The apprentice sniffs the air. “The housewife brought flatbread. I knew it before I saw the table.”"],
      ["»Seppä toi nuolia nipuittain. Niiden kanssa ei tarvitse odottaa, että pajan tuli syttyy.»", "“The smith brought bundles of arrows. For those you need not wait for the forge fire.”"],
      ["»Katso laivan hirvenpäätä! Sellaisen minäkin veistän, kun opin.»", "“Look at the elk’s head on the ship! I shall carve one like it when I learn.”"],
      ["»Jos etsit seppää, katso asetelineen luo. Minä tulin tänään vain katselemaan.»", "“If you seek the smith, look by the weapon rack. I came only to look around today.”"],
    ],
  },
  urho: {
    greet: [
      ["»Sepän kilpi kääntyy kädessä kevyesti. Kysy häneltä, jos haluat kokeilla.»", "“The smith’s shield turns lightly in the hand. Ask him if you would try it.”"],
      ["Nuori urho vilkaisee laivaa. »Tulin katselemaan aseita ja jäin tuijottamaan vettä. Tuolla pääsisi kauas.»", "The young warrior glances at the ship. “I came to look at weapons and ended up staring at the water. A ship like that could take you far.”"],
      ["»Minä tarvitsisin kontin. Näitkö tuohitöitä tekevän naisen? Hänellä on sellainen mukanaan.»", "“I could use a pack. Have you seen the woman who works birch bark? She has one with her.”"],
      ["»Keihäs näyttää suoralta tuostakin. Olisipa minulla jotain antaa siitä vaihdossa.»", "“The spear looks straight even from here. If only I had something to trade for it.”"],
    ],
  },
} as const satisfies Record<string, Readonly<Record<string, Variants>>>;

const UI = {
  "trade.open": ["Katsotaan tavaroita", "Let us look at your goods"],
  "trade.offer": ["Tarjoat", "You offer"],
  "trade.request": ["Pyydät vastineeksi", "You ask in return"],
  "trade.confirm": ["Vahvista vaihto", "Confirm exchange"],
  "trade.back": ["Palaa puheille", "Return to conversation"],
  "trade.empty": ["Ei tavaroita tässä luettelossa.", "There are no goods in this list."],
  "trade.ready": ["Myyjä on valmis vaihtoon.", "The seller is ready to trade."],
  "trade.overpay": ["Annat vaihdossa enemmän kuin saat. Vahvista vain, jos haluat silti tehdä kaupat.", "You are giving more than you receive. Confirm if you still wish to trade."],
  "trade.more": ["Lisää tarjoukseen", "Add to the exchange"],
  "trade.less": ["Poista tarjouksesta", "Remove from the exchange"],
  "trade.unavailable": ["Tarjous on muuttunut. Tarkista valitut tavarat.", "The offer has changed. Check the selected goods."],
  "trade.packOwned": ["Sinulla on jo tuohikontti.", "You already have a birch-bark pack."],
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
