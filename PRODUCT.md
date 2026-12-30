# Product

<!-- impeccable:product-schema 1 -->

Bron: het gesprek met Emile op 30 december 2026. Punten met *(aanname)* zijn door Claude ingevuld en nog niet bevestigd.

## Platform

web

## Stack

Door de gebruiker gekozen: frontend met Vite, React en TypeScript; backend met Python, FastAPI, Pydantic, SQLModel, uv en ty. De [full-stack-fastapi-template](https://github.com/fastapi/full-stack-fastapi-template) dient als voorbeeld.

## Users

Vrienden die samen op café zitten, met hun gsm in de hand. *(aanname: Nederlandstalig, België)*

## Product Purpose

Split the Glass is een spel naar het voorbeeld van "split the G" bij Guinness, maar dan voor elk bierglas. Je neemt één slok en probeert zo dicht mogelijk bij een vooraf getrokken lijn uit te komen. Een foto bepaalt je score, en die telt mee in het klassement van je groep.

## Positioning

Elk glas kan meedoen: de groep trekt zelf de lijn. De camera meet het resultaat op het toestel zelf, zonder externe dienst.

## Operating Context

Op café: vaak weinig licht, één hand vrij, rumoerig, vrienden kijken mee. Eén beurt duurt kort en gebeurt aan tafel.

## Capabilities and Constraints

- Account met e-mailadres en wachtwoord. Daarna blijft iemand lang ingelogd via een cookie.
- Vrienden toevoegen met een ID of via een link.
- Met vrienden een groep maken. Later kunnen er nog vrienden bij.
- Elke groep heeft een inventaris van glazen. Elk glas heeft een foto, een biermerk en een split-lijn.
- Een beurt start met het plusje in de groep: foto nemen, glas kiezen, score zien.
- De camera kijkt live mee. Een rode rand betekent slecht gericht, een groene rand goed gericht.
- Beeldherkenning gebeurt in de frontend of backend, nooit via een externe dienst, en zonder AI-model: enkel op basis van wat de camera ziet.
- Een foto komt altijd uit de eigen camera van de app. Een bestand kiezen kan niet.
- Die camera staat los van de camera-app van de telefoon. Die ziet of er een glas staat en of het goed staat.
- De bewegingssensor controleert of de gsm recht gehouden wordt. Naar beneden kijken mag tot 30 graden, want de lens zit hoger dan het midden van een glas op tafel. Opzij hangen mag tot 10 graden. De app draait en zet de foto daarvoor recht, zodat de score blijft kloppen.
- Een glas noemt de app pas scheef als het beeld dat een volle seconde duidelijk toont. Liever een scheef glas te veel doorlaten dan zeuren over een recht glas. Een glas dat naar de camera toe helt, ziet de app niet.
- Rand, bodem en bier meet de app op de voorkant van het glas, waar ze even ver van de camera liggen. Zo klopt de verhouding ook als je van boven kijkt.
- De app kan zich vergissen, vooral bij een logo over de bierlijn, een hoekig glas, een bierkaartje onder het glas of licht bier zonder schuim voor een donkere achtergrond. Daarom ziet de speler altijd de strepen en kan die ze verslepen.
- Een categorie is een biermerk, bijvoorbeeld Stella, Jupiler of Guinness.
- Het klassement toont de beste score per categorie en in totaal.
- In je profiel staat een persoonlijk klassement: je eigen beste splits uit alle groepen waar je nu in zit.
- Een speler kan een profielfoto instellen. *(aanname)* Ook die komt uit de camera in de app, langs de voorkant. Vrienden, groepsleden en wie je ID heeft zien ze. Zonder foto staan je initialen er.
- Mobiel eerst, en installeerbaar op de gsm via een webmanifest.
- *(aanname)* Score van 0 tot 100, met 100 precies op de lijn.
- *(aanname)* Zo vaak proberen als je wilt, tot de daglimiet; je beste score telt.
- *(aanname)* Het totaal is de som van je beste score per merk.
- *(aanname)* Is de meting fout, dan mag de speler het niveau verslepen. De groep ziet dat de score is aangepast.
- *(aanname)* Bij bier met schuim telt de grens tussen bier en schuim, zoals bij split the G.
- *(aanname)* Een speler mag 100 foto's nemen per 24 uur. Dat aantal is een instelling.
- De app kan niet zien of het echt één slok was.
- Draait in Docker op de eigen Ubuntu-server van de gebruiker, achter een Cloudflare-tunnel.
- Een speler kan zijn ID vervangen. Wie het oude heeft, kan hem dan niet meer toevoegen. Hij kan ook uitloggen op al zijn toestellen.
- Een speler kan zijn eigen splits, glazen, profielfoto en account wissen. *(aanname)* Wie een glas toevoegde, kan het wissen. Scores van anderen op dat glas blijven staan. Een account wissen vraagt het wachtwoord, en neemt ook de splits mee in groepen die je verlaten hebt.
- *(aanname)* Een groep verdwijnt met alles erin als het laatste lid vertrekt.
- Nog open: wachtwoord vergeten. Wie het kwijt is, kan ook zijn account niet zelf wissen.

## Brand Commitments

Naam: Split the Glass.

Visuele wens van de gebruiker (30 december 2026, na een eerste versie die "veel te AI" was): "Maak gewoon een clean app-like iets die niet zo AI eruit ziet. Met een normale color base, witte achtergrond. Mooie cards, zoals het in React zou moeten zijn."

Later diezelfde dag: "Gebruik ook een ander lettertype, iets die minder vaak gebruikt wordt, maar nog steeds fancy eruit ziet."

Over Sansita, de eerste poging: "Dit font is toch niet goed. Het mag een strak, maar fancy font zijn, maar niet zo Comic Sans-achtig."

## Evidence on Hand

Er zijn nog geen echte foto's, spelers of scores. Alle demogegevens zijn verzonnen en moeten als demo herkenbaar zijn.

## Product Principles

- Een beurt moet met één hand en in weinig stappen lukken.
- De meting is altijd zichtbaar op de foto, zodat vrienden erover kunnen discussiëren.
- Een mislukte foto mag nooit een beurt verpesten.
- Iedereen in de groep speelt op dezelfde lijn.

## Accessibility & Inclusion

Rood en groen zijn nooit het enige signaal: er staat altijd tekst en een icoon bij.
