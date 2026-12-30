---
name: Split the Glass
description: Een gewone, witte telefoonapp voor een caféspel onder vrienden
colors:
  bg: "#ffffff"
  fill: "#f3f3f5"
  fill-press: "#e6e6ea"
  border: "#e4e4e8"
  text: "#18181b"
  muted: "#61616b"
  accent: "#ffb91d"
  accent-press: "#f0a800"
  on-accent: "#1f1600"
  good: "#15803d"
  bad: "#d92626"
typography:
  headline:
    fontFamily: "Funnel Display Variable, system-ui, sans-serif"
    fontSize: "1.75rem"
    fontWeight: 700
    lineHeight: 1.2
  title:
    fontFamily: "Funnel Display Variable, system-ui, sans-serif"
    fontSize: "1.0625rem"
    fontWeight: 700
    lineHeight: 1.2
  body:
    fontFamily: "Funnel Display Variable, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.4
  detail:
    fontFamily: "Funnel Display Variable, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.4
rounded:
  small: "8px"
  control: "12px"
  card: "16px"
spacing:
  tight: "0.5rem"
  item: "0.75rem"
  page: "1rem"
  section: "1.25rem"
components:
  button-primary:
    backgroundColor: "{colors.accent}"
    textColor: "{colors.on-accent}"
    rounded: "{rounded.control}"
    padding: "0.625rem 1.125rem"
  button-primary-hover:
    backgroundColor: "{colors.accent-press}"
  button-secondary:
    backgroundColor: "{colors.fill}"
    textColor: "{colors.text}"
    rounded: "{rounded.control}"
  card:
    backgroundColor: "{colors.bg}"
    rounded: "{rounded.card}"
    padding: "1rem"
---

# Design System: Split the Glass

De waarden staan in `frontend/src/styles/tokens.css`. Wijkt dit document af, dan geldt de code.

## Overview

Een gewone, goed gemaakte telefoonapp. De gebruiker vroeg letterlijk om "een clean app-like iets die niet zo AI eruit ziet", met "een normale color base, witte achtergrond" en "mooie cards". Een eerste versie in de stijl van een bierbak is afgekeurd. De vormgeving hoort dus niet op te vallen: de foto's van de glazen en de scores doen het werk.

## Colors

Wit, bijna zwart en koele grijzen, met één accent.

- **Amber** (`accent`): alleen voor de hoofdactie van een scherm en voor de split-lijn op een foto.
- **Bijna zwart** (`text`): tekst, een gekozen optie, de sluiterknop.
- **Grijs** (`fill`, `border`, `muted`): tweede knoppen, randen en bijzaken.
- **Rood en groen** (`bad`, `good`): alleen voor de camerarand en voor fouten. Er staat altijd tekst of een icoon bij.

## Typography

Funnel Display, voor alles. De gebruiker vroeg eerst om "iets die minder vaak gebruikt wordt, maar nog steeds fancy eruit ziet". Sansita viel daarna af: "Het mag een strak, maar fancy font zijn, maar niet zo Comic Sans-achtig." Funnel Display is een strakke schreefloze letter met kleine eigen bochten in de j, l en a. We leveren hem zelf mee via `@fontsource-variable/funnel-display`, niet via Google. Gewichten 400 tot 700. Scores en rangnummers staan in tabelcijfers (`tabular-nums`), zodat ze onder elkaar uitlijnen. Vanaf een onderliggend scherm is de paginatitel 1.25rem in plaats van 1.75rem.

## Layout

Eén kolom van hoogstens 32rem, met 1rem marge. Onderaan staat een vaste tabbalk met drie onderdelen. In een groep staat daar de knop "Nieuwe split" vast boven. Alles werkt vanaf 320px breed. Wat je aantikt is minstens 2.75rem hoog.

## Elevation & Depth

Vlak. Kaarten hebben een rand van 1px en een nauwelijks zichtbare schaduw (`0 1px 2px rgb(24 24 27 / 0.05)`). Balken onderaan hebben alleen een lijn erboven.

## Shapes

Kaarten en foto's 16px, knoppen en velden 12px, kleine foto's 8px. Profielfoto's en initialen staan in een cirkel. De zoeker van de camera heeft 24px.

## Components

- **Knoppen:** amber voor de hoofdactie, grijs voor de tweede, zonder vlak voor bijzaken. Rood alleen om iets definitiefs te bevestigen.
- **Kaart** (`components/Card.tsx`): kop met titel, eventueel een foto van het glas, daaronder rijen met een dunne lijn ertussen.
- **Rij** (`.row`): profielfoto, initialen of glas links, naam met een grijze regel eronder, score rechts. Een pijltje als je kunt doortikken.
- **Bevestiging in een rij** (`.confirm`): de vraag met de naam bovenaan, de knoppen eronder.
- **Vraag vooraf** (`components/Confirm.tsx`): een stille knop opent een kaart met de vraag, wat er verdwijnt, en twee knoppen. Links blijft alles staan, rechts staat de rode knop. De kaart schuift vanzelf in beeld.
- **Segmentknop** (`.segments`): wisselt tussen de vier onderdelen van een groep.
- **Foto met lijnen** (`components/PhotoLines.tsx`): amber is de split-lijn, wit is het bier, gestreept zijn rand en bodem. Amber en wit hebben een dun donker randje (`--line-edge`), anders vallen ze weg op bier en schuim. Alleen de greep sleept, zodat je over de foto kunt scrollen.
- **Camera** (`camera/Camera.tsx`): de rand is rood of groen, met altijd een korte aanwijzing erbij. Hangt de gsm meer dan 10 graden opzij, of kijk je meer dan 30 graden naar beneden, dan kan je geen foto nemen. Eenmaal groen mag het glas wat meer bewegen, zodat de rand niet flikkert. Vraagt de telefoon toestemming voor de sensor, dan komt eerst de knop "Waterpas aanzetten". Pas daarna kan je een foto nemen. Wie weigert, speelt verder op het beeld alleen.
- **Profielfoto** (`screens/ProfilePhoto.tsx`): een ronde zoeker, gespiegeld zoals een spiegel. Daarna zie je de foto zoals anderen ze zien, en kies je "Bewaren" of "Opnieuw".
- **Nieuwe score:** eerst zakt het bierniveau, dan verschijnt de lijn, dan de score. Dit is de enige animatie met een verhaal. Ze vervalt als het toestel om minder beweging vraagt.

## Do's and Don'ts

- Doe: toon de echte foto van een glas waar het merk genoemd wordt.
- Doe: gebruik per scherm één amberkleurige knop.
- Niet: een kleur per biermerk, verlopen, versiering of een tweede lettertype.
- Niet: de split-lijn tonen vóór de speler de score vraagt.
