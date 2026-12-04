# Bestandsformaat

> Deze pagina is een kopie van [`docs/bestandsformaat.md`](https://github.com/rikschoutsen-ll/lx-snapshot-recorder/blob/main/docs/bestandsformaat.md) in de repository.

## Het LX Snapshot-bestand (`.lxsnap.json`)

Dit document legt uit hoe een snapshot-bestand van **LX Snapshot Recorder** in elkaar zit. Het bestand is gewone JSON, dus je kunt het openen in elke teksteditor en inlezen in een visualiser of eigen script.

Het officiële, machine-controleerbare formaat staat in [`schema/lx-snapshot.schema.json`](https://github.com/rikschoutsen-ll/lx-snapshot-recorder/blob/main/schema/lx-snapshot.schema.json). Voorbeelden staan in [`examples/`](https://github.com/rikschoutsen-ll/lx-snapshot-recorder/tree/main/examples).

## In één oogopslag

Een snapshot is **één moment** van alle universes waarop de app luisterde. Per universe staan de 512 kanaalwaarden erin, plus van wie en wanneer die data kwam.

```json
{
  "format": "lx-snapshot",
  "formatVersion": "1.0",
  "project":  { "id": "…", "name": "Voorbeeldshow" },
  "snapshot": { "id": "…", "name": "Opening – full stage", "note": "Look na cue 12",
                "capturedAt": "2026-12-04T13:45:10.250+01:00", "kind": "frame" },
  "capture":  { "protocol": "sacn",
                "interface": { "name": "en0", "address": "10.0.0.20" },
                "requestedUniverses": [1, 2, 3, 4],
                "application": { "name": "LX Snapshot Recorder", "version": "0.1.0" } },
  "universes": [
    { "universe": 1,
      "receivedAt": "2026-12-04T13:45:10.231+01:00",
      "source": { "address": "10.0.0.5", "name": "Lichttafel FOH",
                  "cid": "…", "priority": 100, "sequence": 17 },
      "sourceCount": 1,
      "slotCount": 512,
      "dmx": [255, 128, 64, 0, 0, …  (512 waarden) ] }
  ]
}
```

## De onderdelen

### `format` en `formatVersion`
- `format` is altijd `"lx-snapshot"`. Daarmee herkent een programma het bestand.
- `formatVersion` is nu `"1.0"`. Kleine uitbreidingen worden `1.1`, `1.2` enzovoort en blijven leesbaar voor oude lezers. **Regel voor lezers:** accepteer elke `1.x` en negeer velden die je niet kent.

### `project`
Bij welk project de snapshot hoort. In de app sla je snapshots per project op.

| Veld | Betekenis |
|---|---|
| `id` | Vaste unieke code (UUID) van het project. Blijft gelijk als je het project hernoemt. |
| `name` | Naam van het project zoals in de app. |

### `snapshot`
Over deze snapshot zelf.

| Veld | Betekenis |
|---|---|
| `id` | Unieke code (UUID) van deze snapshot. |
| `name` | Naam die je in de app gaf. |
| `note` | Optioneel: vrije notitie. |
| `capturedAt` | Moment van vastleggen, ISO 8601 met tijdzone. |
| `kind` | `"frame"` = één moment. `"recording"` is gereserveerd voor korte opnames in een latere versie. |

### `capture`
Hoe er is opgenomen.

| Veld | Betekenis |
|---|---|
| `protocol` | `"sacn"` of `"artnet"`. Eén protocol per snapshot. |
| `interface.name` | De netwerkkaart die je in de app koos, bijv. `en0` (Mac) of `Ethernet 2` (Windows). |
| `interface.address` | IP-adres van die netwerkkaart. |
| `requestedUniverses` | Optioneel: de universes waarop werd geluisterd (max. 128). Staat een universe hier wel in maar niet onder `universes`, dan kwam er geen data binnen. |
| `application` | Naam en versie van de app die het bestand maakte. |

### `universes`
Een lijst van maximaal 128 universes, oplopend gesorteerd op nummer. Alleen universes waarvoor daadwerkelijk data binnenkwam staan erin.

| Veld | Betekenis |
|---|---|
| `universe` | Universenummer **zoals het protocol het noemt** (zie hieronder). |
| `artnet` | Alleen bij Art-Net: hetzelfde nummer uitgesplitst in `net`, `subNet` en `universe`. |
| `receivedAt` | Wanneer het laatste pakket voor deze universe binnenkwam vóór het vastleggen. |
| `source.address` | IP-adres van de zender (lichttafel, node, mediaserver). |
| `source.name` | sACN: de *Source Name*. Art-Net: de *Short Name* van het apparaat, als bekend. |
| `source.cid` | Alleen sACN: de unieke *CID* van de zender. |
| `source.priority` | Alleen sACN: prioriteit 0–200 (standaard 100). |
| `source.sequence` | Volgnummer (0–255) van het pakket. Handig om te zien of data vers was. |
| `sourceCount` | Hoeveel zenders deze universe tegelijk stuurden. Bij meer dan 1 staat in `source` de winnaar. |
| `slotCount` | Hoeveel kanalen de zender echt meestuurde. Ontbrekende kanalen zijn met `0` aangevuld. |
| `dmx` | **De kanaalwaarden**: precies 512 getallen van 0 t/m 255. Let op: `dmx[0]` is **kanaal 1**, `dmx[511]` is kanaal 512. |

## Universenummers: sACN vs. Art-Net

| | sACN (E1.31) | Art-Net 4 |
|---|---|---|
| Bereik | 1 t/m 63999 | 0 t/m 32767 (15-bit Port-Address) |
| Eerste universe | 1 | 0 (= Net 0, SubNet 0, Universe 0) |

Het bestand slaat het nummer op **zoals het protocol het noemt**, zonder omrekenen. Art-Net universe `16` is dus Net 0, SubNet 1, Universe 0. De formule is:

```
universe = net × 256 + subNet × 16 + universe-binnen-subnet
```

Veel lichttafels tonen Art-Net-universes "+1" (dus universe 0 heet daar "1"). Kijk bij twijfel naar het `artnet`-blok.

## Als meerdere zenders dezelfde universe sturen

- **sACN:** de zender met de hoogste `priority` wint. Bij gelijke prioriteit wordt per kanaal de hoogste waarde genomen (HTP), zoals de meeste ontvangers doen. `source` toont dan de zender met de laatst ontvangen data.
- **Art-Net:** per kanaal de hoogste waarde (HTP) van maximaal twee zenders, zoals Art-Net 4 voorschrijft.

`sourceCount` laat zien of dit gebeurde, zodat een visualiser kan waarschuwen.

## Inlezen in een visualiser of script

Een paar regels Python zijn genoeg om een kanaal op te zoeken:

```python
import json
snap = json.load(open("Opening.lxsnap.json"))
u = {x["universe"]: x["dmx"] for x in snap["universes"]}
print("Universe 1, kanaal 10 =", u[1][10 - 1])   # let op: kanaal 10 is index 9
```

## Bestandsnaam

De app bewaart standaard als `<project>/<snapshot-naam>.lxsnap.json`. De extensie `.json` blijft, zodat elk programma het als JSON herkent.

## Het projectbestand (`.lxr`)

Via **Bestand → Project opslaan** maakt de app een `.lxr`-bestand: het hele project in één bestand, handig om bij je show op Google Drive te bewaren. Het is ook gewone JSON:

```json
{
  "format": "lx-recorder-project",
  "formatVersion": "1.0",
  "savedAt": "2026-12-04T12:56:10.512Z",
  "project": {
    "id": "6f1c2b9e-…",
    "name": "Demo show",
    "createdAt": "2026-12-04T12:50:00.000Z",
    "settings": {
      "protocol": "sacn",
      "interfaceName": "en0",
      "interfaceAddress": "10.0.0.20",
      "universes": [1, 2, 3, 101]
    }
  },
  "snapshots": [ { "format": "lx-snapshot", … }, { "format": "lx-snapshot", … } ]
}
```

- `snapshots` bevat **complete snapshots** precies zoals hierboven beschreven, oudste eerst. Een visualiser die `.lxsnap.json` leest, kan dus ook elk item uit deze lijst lezen.
- `settings.interfaceName`/`interfaceAddress` is de laatst gekozen netwerkkaart. Op een andere computer kies je die gewoon opnieuw.
- Bij openen worden snapshots herkend aan `snapshot.id`: wat er al is, wordt niet dubbel toegevoegd.

## Later: korte opnames

Voor opnames komt `kind: "recording"` met een lijst `frames`, waarbij elk frame een tijd in milliseconden en dezelfde `universes`-structuur heeft. Bestaande `frame`-snapshots blijven ongewijzigd geldig.
