# Netwerk instellen

## Welke netwerkkaart kies ik?

In de keuzelijst **Netwerkkaart** staan alle IPv4-netwerkkaarten van je computer, met naam en IP-adres, bijvoorbeeld:

- macOS: `en0 – 192.168.1.23` (wifi/ingebouwd), `en7 – 2.0.0.20` (USB-ethernet)
- Windows: `Ethernet 2 – 10.0.0.20`

Kies de kaart die **op hetzelfde netwerk zit als je lichttafel of nodes**. De keuze wordt per project onthouden. Steek je later een adapter in, klik dan op **↻** om de lijst te vernieuwen.

> Tip: voor Art-Net staat je computer meestal in `2.x.x.x` of `10.x.x.x` met subnetmasker `255.0.0.0`. Voor sACN mag het elk adres zijn, zolang multicast op het netwerk werkt.

## sACN (E1.31)

- Luistert op **UDP-poort 5568**.
- De app meldt zich per universe aan voor de multicastgroep `239.255.<hoog>.<laag>` (universe 1 = `239.255.0.1`) op de gekozen netwerkkaart. Unicast sACN naar je IP-adres komt ook binnen.
- Universes **1 t/m 63999**.
- Pakketten met *preview data* en andere startcodes dan `0x00` (bijv. per-kanaal-prioriteit `0xDD`) worden genegeerd.
- Een zender die **2,5 seconden** niets stuurt of een *stream terminated*-pakket stuurt, valt weg.

**Netwerkswitch:** zorg dat multicast doorkomt. Bij managed switches met **IGMP snooping** heb je een **IGMP querier** nodig, anders stopt de data na een paar minuten.

## Art-Net 4

- Luistert op **UDP-poort 6454** (broadcast en unicast).
- Universes als **15-bit Port-Address, 0 t/m 32767**: `Net × 256 + SubNet × 16 + Universe`.
  Veel tafels tellen vanaf 1: wat de tafel "Universe 1" noemt, is hier vaak **0**. Zie [[Bestandsformaat#universenummers-sacn-vs-art-net]].
- Alleen pakketten van zenders **in hetzelfde subnet** als de gekozen netwerkkaart worden meegenomen.
- De naam van een node wordt uit een **ArtPollReply** gehaald als die langskomt.
- Een zender die **10 seconden** niets stuurt, valt weg.

## Gezien op het netwerk (netwerkscan)

Zodra je luistert, kijkt de app op de gekozen netwerkkaart naar **beide** protocollen tegelijk, ook naar universes die niet in je selectie staan. Het blok **Gezien op het netwerk** laat per groep universes zien:

- **protocol** en **universes** (bij Art-Net ook hoe veel tafels het nummeren, +1);
- de **zender** (naam en IP-adres);
- de **status**: *✓ in je selectie*, *niet in je selectie*, *alleen aangekondigd, geen data* (sACN discovery) of *ander subnet, wordt genegeerd*.

Met **Toevoegen** zet je universes van hetzelfde protocol bij je selectie. **Overschakelen naar …** zet het project op het andere protocol met precies die universes.

Wat de scan ziet:

| | |
|---|---|
| Art-Net | alle universes (broadcast en unicast op poort 6454) |
| sACN | unicast naar je IP, multicast-universes **1-256** plus alles in je selectie, en alle universes die zenders via **sACN Universe Discovery** aankondigen |

![Netwerkscan](https://raw.githubusercontent.com/rikschoutsen-ll/lx-snapshot-recorder/main/screenshots/netwerkscan.png)

## Waarschuwingen

- **Live:** krijgen gekozen universes geen data, dan verschijnt er een oranje melding met welke het zijn, en of er wél data binnenkomt buiten je selectie.
- **Bij een snapshot:** ontbreken er gekozen universes, dan zegt de app na het opslaan welke universes **niet** in de snapshot staan.

Voorbeeld uit de praktijk: de selectie was sACN 1-100, maar de tafel stuurde sACN alleen 1-50 (pixels) en de moving lights via **Art-Net** op 100-122. De app meldt dan *"50 van de 100 gekozen universes ontvangen geen data (51-100)"* en *"Er komt wél data binnen buiten je selectie: Art-Net 100-122"*.

## Meerdere zenders

Sturen meerdere apparaten dezelfde universe (bijvoorbeeld een hoofd- en een backuptafel), dan wordt de tegel **oranje** en geldt:

| Protocol | Regel |
|---|---|
| sACN | De zender met de **hoogste prioriteit** wint. Bij gelijke prioriteit: per kanaal de **hoogste waarde** (HTP). |
| Art-Net | Per kanaal de **hoogste waarde** (HTP) over alle zenders. |

In de snapshot staat bij `sourceCount` hoeveel zenders er waren, en in `source` de zender met de laatst ontvangen data.

## Poort al in gebruik?

Alleen één programma tegelijk kan meestal goed op poort 5568 of 6454 luisteren. Krijg je de melding *"Kan niet luisteren op poort …"*, sluit dan andere programma's die sACN/Art-Net ontvangen (visualisers, sACNView, DMX-Workshop, mediaservers) of draai die op een andere computer. Zie [[Problemen oplossen|Problemen-oplossen]].
