# Projecten en .lxr-bestanden

## Werkmap

De app werkt in **Documenten/LX Snapshots**. Elk project heeft daar een eigen map, en elke snapshot wordt **meteen** weggeschreven. Je raakt dus niets kwijt als je vergeet op te slaan of als de app crasht.

```
Documenten/LX Snapshots/
  Demo show/
    project.json                        instellingen van het project
    snapshots/
      2026-12-04 13.45.10 Opening – full stage.lxsnap.json
      2026-12-04 13.47.02 Pauze – zaallicht.lxsnap.json
```

Met **Bestand → Toon projectmap** open je die map in Finder of Verkenner.

## Het projectbestand `.lxr`

Wil je het project bij je showbestanden bewaren, bijvoorbeeld op **Google Drive**, Dropbox of een USB-stick, gebruik dan het Bestand-menu:

| Menu | Sneltoets | Wat het doet |
|---|---|---|
| **Project opslaan** | Ctrl/Cmd+S | Schrijft het hele project (instellingen + alle snapshots) naar één `.lxr`-bestand. De eerste keer vraagt de app waar. Daarna overschrijft hij hetzelfde bestand. |
| **Project opslaan als…** | Ctrl/Cmd+Shift+S | Kies een nieuwe plek of naam. |
| **Project openen…** | Ctrl/Cmd+O | Haalt een `.lxr` binnen. Dubbelklikken op een `.lxr` in Finder/Verkenner doet hetzelfde. |

Onder de projectnaam zie je de status:

- *Nog niet als .lxr opgeslagen*: klik erop om op te slaan.
- *Demo show.lxr · opgeslagen*: klik erop om het bestand in de map te tonen.
- *Demo show.lxr · niet opgeslagen wijzigingen*: er zijn snapshots of instellingen bijgekomen sinds de laatste keer opslaan.

### Openen op een andere computer

- **Bestaat het project nog niet**, dan wordt het aangemaakt, met alle snapshots en instellingen.
- **Bestaat het project al** (zelfde project, herkend aan een vaste code), dan worden alleen de **nieuwe snapshots toegevoegd**. Bestaande snapshots worden niet overschreven of dubbel opgeslagen. De instellingen uit het bestand worden overgenomen.
- De **netwerkkaart** heet op een andere computer meestal anders. Kies die even opnieuw.

### Veilig op Google Drive

Opslaan gaat in één keer: de app schrijft eerst een tijdelijk bestand en vervangt dan het oude. Google Drive synchroniseert zo nooit een half bestand.

Werk je met meerdere mensen of computers aan hetzelfde project, sla dan op, laat Drive synchroniseren en open het `.lxr` op de andere computer. Snapshots van beide kanten worden samengevoegd.

## Snapshots importeren

Met **Bestand → Snapshot importeren…** (of de knop *Importeren…*) voeg je een losse `.lxsnap.json` aan het huidige project toe.
