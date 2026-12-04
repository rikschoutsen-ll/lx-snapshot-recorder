# Installatie

## Downloaden

- **Vaste versies** staan onder [Releases](https://github.com/rikschoutsen-ll/lx-snapshot-recorder/releases) (zodra er een versie is uitgebracht).
- **De nieuwste build** vind je onder [Actions → Build](https://github.com/rikschoutsen-ll/lx-snapshot-recorder/actions/workflows/build.yml): open de bovenste groene run en download onderaan bij **Artifacts**:
  - `LX-Snapshot-Recorder-macOS`: een `.dmg` (werkt op Apple Silicon en Intel).
  - `LX-Snapshot-Recorder-Windows`: een installer (`Setup … .exe`) en een losse portable `.exe`.

Artifacts zijn zip-bestanden. Pak ze eerst uit.

## macOS

1. Open de `.dmg` en sleep **LX Snapshot Recorder** naar **Programma's**.
2. De app is (nog) niet door Apple ondertekend. Open hem de eerste keer met **rechtsklik → Open → Open**.
   Lukt dat niet, ga dan naar **Systeeminstellingen → Privacy en beveiliging** en klik bij de melding over LX Snapshot Recorder op **Open toch**.
3. Bij de eerste keer **Start luisteren** vraagt macOS of de app apparaten op je **lokale netwerk** mag vinden. Kies **Sta toe**.
   Heb je dat per ongeluk geweigerd: **Systeeminstellingen → Privacy en beveiliging → Lokaal netwerk** en zet LX Snapshot Recorder aan.

## Windows

1. Start `LX Snapshot Recorder Setup <versie>.exe` en volg de stappen. Of gebruik de portable `.exe` zonder installatie.
2. Windows SmartScreen kan waarschuwen omdat de app niet ondertekend is: kies **Meer informatie → Toch uitvoeren**.
3. Bij de eerste keer luisteren vraagt **Windows Defender Firewall** om toegang. Vink **Privé-netwerken** aan (en eventueel *Openbaar* als je lichtnetwerk zo is ingesteld) en klik **Toegang toestaan**.

## Bijwerken

Installeer de nieuwe versie over de oude heen. Je projecten in **Documenten/LX Snapshots** blijven staan.

## Verwijderen

- **macOS:** sleep de app uit Programma's naar de prullenmand.
- **Windows:** via **Instellingen → Apps**.

Je projecten in **Documenten/LX Snapshots** worden niet verwijderd.
