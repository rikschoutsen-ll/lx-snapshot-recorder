# Problemen oplossen

### Mijn lampen staan niet in de snapshot

Kijk naar het blok **Gezien op het netwerk**. Daar zie je op welk protocol en welke universes de tafel echt uitstuurt. Komen je lampen binnen op een ander protocol (bijv. Art-Net in plaats van sACN) of op andere nummers, klik dan op **Overschakelen naar …** of **Toevoegen** en maak de snapshot opnieuw. Let na het opslaan op de oranje melding: die noemt de universes die **niet** in de snapshot staan.

Ziet de scan je lampen helemaal niet, dan komen ze niet aan op deze netwerkkaart: ander netwerk, andere node, of (bij sACN boven universe 256) zet ze eerst in je selectie.

### Alle tegels blijven grijs

1. Staat het goede **protocol** ingesteld (sACN of Art-Net)?
2. Is de **netwerkkaart** juist? Kies de kaart die op het lichtnetwerk zit en klik eventueel op **↻**.
3. Kloppen de **universenummers**? Bij **Art-Net** begint de app bij **0**: "Universe 1" op de tafel is hier vaak 0. Zie [[Netwerk instellen|Netwerk-instellen#art-net-4]].
4. Werkt de app zelf? Zet de **Testzender** aan. Worden de tegels dan wel groen, dan zit het probleem in het netwerk of de instellingen van de tafel.
5. **macOS:** heb je *Lokaal netwerk* toegestaan? Zie [[Installatie#macos]].
6. **Windows:** blokkeert de firewall de app? Zie [[Installatie#windows]].
7. **Art-Net:** staat je computer in hetzelfde subnet als de zender? De app negeert Art-Net van andere subnetten.
8. **sACN:** staat de tafel op multicast of op unicast naar jouw IP? Bij managed switches: is er een **IGMP querier**?

### "Kan niet luisteren op poort 5568 / 6454"

Een ander programma gebruikt de poort exclusief. Sluit andere sACN/Art-Net-ontvangers (visualisers, sACNView, DMX-Workshop, mediaservers) en probeer opnieuw.

### Data valt na een paar minuten weg (sACN)

Klassiek IGMP-snooping-probleem: de switch stopt multicast omdat er geen **IGMP querier** is. Zet IGMP snooping uit of een querier aan op de switch.

### Een tegel is oranje

Meerdere zenders sturen dezelfde universe. Dat kan bedoeld zijn (backuptafel), maar ook een vergeten apparaat. Houd de muis boven de tegel om de zender te zien. In de snapshot staat `sourceCount`. Zie [[Netwerk instellen|Netwerk-instellen#meerdere-zenders]].

### "Er komt op dit moment geen data binnen… Er is niets opgeslagen"

Op het moment van klikken stuurde geen enkele gekozen universe data (of de laatste data was ouder dan 2,5 s bij sACN / 10 s bij Art-Net). Controleer het live-overzicht.

### De gekozen netwerkkaart is "(niet gevonden)"

De adapter is niet aangesloten of heeft een ander IP-adres gekregen, bijvoorbeeld na het openen van een `.lxr` op een andere computer. Kies hem opnieuw in de lijst.

### macOS: "LX Snapshot Recorder kan niet worden geopend"

De app is niet ondertekend. Gebruik **rechtsklik → Open**, of **Systeeminstellingen → Privacy en beveiliging → Open toch**.

### Waar staan mijn bestanden?

In **Documenten/LX Snapshots/<project>/snapshots/**. Gebruik **Bestand → Toon projectmap**.

### Nog steeds vast?

Maak een [issue](https://github.com/rikschoutsen-ll/lx-snapshot-recorder/issues) met je besturingssysteem, protocol, netwerkkaart en wat je ziet (een screenshot helpt).
