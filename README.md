# LX Snapshot Recorder

Een desktop-app voor **macOS en Windows** die een **snapshot** maakt van een sACN- of Art-Net-stream van maximaal **128 universes** en die bewaart als JSON-bestand dat je in een visualiser kunt inladen.

![Screenshot](screenshots/recorder-gui.png)

## Wat kan het

- Projecten: snapshots worden per project bewaard, met eigen instellingen.
- Kies per project **sACN (E1.31)** of **Art-Net 4**.
- Kies de **netwerkkaart** waarop geluisterd wordt.
- Tot 128 universes, in te vullen als bereik: `1-64, 101-164`.
- Live overzicht van welke universes data ontvangen en of er meerdere zenders zijn.
- **Netwerkscan:** ziet alle sACN- en Art-Net-universes op de netwerkkaart, ook buiten je selectie, en waarschuwt als gekozen universes leeg zijn.
- Eén klik (of Enter) legt het huidige frame vast als `.lxsnap.json`.
- **Bestand-menu**: project openen/opslaan als **`.lxr`**-bestand (bijv. op Google Drive of Dropbox), snapshot exporteren als JSON (Ctrl/Cmd+E) of alle snapshots in één keer (Ctrl/Cmd+Shift+E).
- Exporteren naar een plek naar keuze, of importeren vanuit een ander project.
- Live universes "ademen" zacht in groen (oranje bij meerdere zenders).
- Ingebouwde **testzender** om de app zonder lichttafel te proberen.

## Handleiding

De volledige handleiding staat in de **[wiki](https://github.com/rikschoutsen-ll/lx-snapshot-recorder/wiki)** (bron: map [`wiki/`](wiki/)).

## Het bestand

Uitleg van het bestandsformaat: **[docs/bestandsformaat.md](docs/bestandsformaat.md)**.
Machine-controleerbaar schema: [schema/lx-snapshot.schema.json](schema/lx-snapshot.schema.json).
Voorbeelden: [examples/](examples/).

## Projectbestand (`.lxr`)

Met **Bestand → Project opslaan** (Ctrl/Cmd+S) bewaar je het hele project, met instellingen en alle snapshots, als één `.lxr`-bestand. Zet dat bijvoorbeeld in je projectmap op Google Drive.

- **Project openen…** (Ctrl/Cmd+O), of dubbelklikken op een `.lxr`, haalt het project binnen. Op een andere computer wordt het project aangemaakt.
  Staat het project er al, dan worden alleen de nieuwe snapshots toegevoegd. Er wordt niets overschreven of dubbel opgeslagen.
- Onder de projectnaam zie je of er **niet opgeslagen wijzigingen** zijn. Klik erop om het bestand in de map te tonen.
- Het `.lxr`-bestand is gewone JSON. Zie [docs/bestandsformaat.md](docs/bestandsformaat.md#het-projectbestand-lxr).
- Opslaan gebeurt in één keer (eerst een tijdelijk bestand, dan vervangen), zodat Google Drive nooit een half bestand synchroniseert.

## Sneltoetsen

| Actie | Mac | Windows |
|---|---|---|
| Nieuw project | Cmd+N | Ctrl+N |
| Project openen | Cmd+O | Ctrl+O |
| Project opslaan / opslaan als | Cmd+S / Cmd+Shift+S | Ctrl+S / Ctrl+Shift+S |
| Snapshot exporteren als JSON (geselecteerde, anders de nieuwste) | Cmd+E | Ctrl+E |
| Alle snapshots exporteren | Cmd+Shift+E | Ctrl+Shift+E |
| Start/stop luisteren | Cmd+L | Ctrl+L |
| Snapshot maken | Cmd+Enter | Ctrl+Enter |

## Werkmap

De app werkt in je map **Documenten/LX Snapshots/**. Elke snapshot wordt daar meteen weggeschreven, dus er gaat niets verloren als je vergeet op te slaan:

```
LX Snapshots/
  Mijn show/
    project.json
    snapshots/
      2026-12-04 13.45.10 Opening – full stage.lxsnap.json
```

## Installeren

Download de nieuwste versie bij **Releases** (of bij de laatste run onder **Actions → Build → Artifacts**):

- **macOS:** `LX Snapshot Recorder-<versie>-universal.dmg` (Apple Silicon en Intel).
  De app is nog niet door Apple ondertekend. Open hem de eerste keer met **rechtsklik → Open**.
  Bij de eerste keer luisteren vraagt macOS toestemming voor het **lokale netwerk**: kies *Sta toe*.
- **Windows:** `LX Snapshot Recorder Setup <versie>.exe` (installer) of de losse portable `.exe`.
  Windows Firewall vraagt bij de eerste keer luisteren of de app netwerktoegang mag: sta **privé-netwerken** toe.

## Goed om te weten

- sACN luistert op UDP-poort **5568** (multicast `239.255.x.y` en unicast), Art-Net op UDP-poort **6454**.
  Draait er op dezelfde computer een ander programma dat deze poort exclusief gebruikt, dan kan de app niet luisteren.
- Bij **sACN** wint de zender met de hoogste prioriteit; bij gelijke prioriteit wordt per kanaal de hoogste waarde genomen (HTP).
  Bij **Art-Net** wordt HTP over alle zenders gedaan.
- Art-Net-universes worden opgeslagen als 15-bit Port-Address (begint bij 0). Veel tafels tonen dat als "universe 1".
- Een universe die langer dan 2,5 s (sACN) of 10 s (Art-Net) geen data stuurt, telt niet mee in de snapshot.

## Ontwikkelen

```bash
npm install
npm start          # app starten
npm test           # tests (pakketten, merge, netwerk via loopback, schema)
npm run dist:mac   # .dmg bouwen (op een Mac)
npm run dist:win   # .exe bouwen (op Windows)
```

GitHub Actions test en bouwt bij elke push. Een tag `v*` (bijv. `v0.1.0`) maakt een release met beide installers.

### Opbouw

| Map | Inhoud |
|---|---|
| `src/core/` | Protocol-code zonder Electron: `sacn.js`, `artnet.js`, `receiver.js` (luisteren, mergen, snapshot), `interfaces.js`, `testsender.js` |
| `src/main/` | Electron-hoofdproces: vensters, projectopslag (`store.js`), koppeling met de UI |
| `src/renderer/` | De interface (HTML/CSS/JS) |
| `schema/`, `docs/`, `examples/` | Het bestandsformaat |
