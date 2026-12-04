# Ontwikkelen

## Vereisten

- [Node.js](https://nodejs.org) 22 of nieuwer
- Git

## Starten

```bash
git clone https://github.com/rikschoutsen-ll/lx-snapshot-recorder.git
cd lx-snapshot-recorder
npm install
npm start        # start de app
npm test         # draait alle tests
```

## Opbouw

| Map / bestand | Inhoud |
|---|---|
| `src/core/sacn.js` | sACN (E1.31) pakketten lezen en maken |
| `src/core/artnet.js` | Art-Net 4 ArtDmx en ArtPollReply lezen, ArtDmx maken |
| `src/core/receiver.js` | Luisteren op een netwerkkaart, merge per universe (prioriteit/HTP), snapshot maken |
| `src/core/interfaces.js` | Netwerkkaarten opvragen, subnet- en broadcast-hulpjes |
| `src/core/testsender.js` | De ingebouwde testzender |
| `src/main/main.js` | Electron-hoofdproces: venster, IPC, dialoogvensters, .lxr openen via dubbelklik |
| `src/main/menu.js` | De menubalk (Bestand, Wijzig, Opname, Beeld) |
| `src/main/store.js` | Projecten, snapshots en `.lxr` op schijf |
| `src/main/preload.js` | Veilige brug tussen interface en hoofdproces |
| `src/renderer/` | De interface (HTML, CSS, JS) |
| `schema/` | JSON Schema van het snapshotformaat |
| `docs/` | Uitleg van het bestandsformaat |
| `examples/` | Voorbeeldsnapshots |
| `wiki/` | Bron van deze wiki (wordt automatisch gesynchroniseerd) |

`src/core` gebruikt geen Electron en kan ook los in Node.js gebruikt worden, bijvoorbeeld voor een command-line-versie.

## Tests

`npm test` draait met de ingebouwde test-runner van Node:

- pakketten maken en lezen (sACN, Art-Net)
- merge-regels: prioriteit, HTP, time-outs, pakketvolgorde, subnetfilter
- 128 universes in één snapshot
- echte UDP via loopback: testzender → ontvanger, voor beide protocollen
- projectopslag en `.lxr` opslaan/openen/samenvoegen
- alle uitvoer en voorbeelden worden gecontroleerd tegen het JSON Schema

## Installers bouwen

GitHub Actions (`.github/workflows/build.yml`) draait bij elke push de tests en bouwt:

- **macOS:** universal `.dmg`
- **Windows:** NSIS-installer en portable `.exe`

Lokaal kan het ook: `npm run dist:mac` (op een Mac) of `npm run dist:win` (op Windows).

## Een versie uitbrengen

1. Zet het versienummer in `package.json`, bijv. `0.2.0`.
2. Commit en maak een tag: `git tag v0.2.0 && git push --tags`.
3. GitHub Actions bouwt de installers en zet ze onder [Releases](https://github.com/rikschoutsen-ll/lx-snapshot-recorder/releases).

## Wiki bijwerken

De wiki staat als Markdown in de map `wiki/` van de repository. Bij een push naar `main` die iets in `wiki/` verandert, zet de workflow `wiki.yml` de pagina's automatisch in de GitHub-wiki. Pas dus `wiki/` aan, niet de wiki zelf: handmatige wijzigingen in de wiki worden bij de volgende sync overschreven.

## Ondertekenen (later)

Voor een app zonder waarschuwingen is nodig:

- **macOS:** een Apple Developer ID-certificaat en notarisatie (`CSC_LINK`, `CSC_KEY_PASSWORD`, `APPLE_ID`, `APPLE_APP_SPECIFIC_PASSWORD`, `APPLE_TEAM_ID` als GitHub-secrets).
- **Windows:** een code-signing-certificaat.
