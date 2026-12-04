# Exporteren en visualiser

## Eén snapshot exporteren

- Klik in de lijst op een snapshot om hem te selecteren (oranje streep links).
- Kies **Bestand → Snapshot exporteren als JSON…** (Ctrl/Cmd+E), klik op **Exporteren…** in de rij, of dubbelklik op de rij.
- Zonder selectie exporteert de app de **nieuwste** snapshot.

Het bestand heet bijvoorbeeld `2026-12-04 13.45.10 Opening – full stage.lxsnap.json`. De extensie blijft `.json`, zodat elk programma het herkent.

## Alle snapshots exporteren

**Bestand → Alle snapshots exporteren als JSON…** (Ctrl/Cmd+Shift+E) of de knop *Alles exporteren…*: kies een map, en alle snapshots van het project worden erin gezet.

## Inlezen in een visualiser of script

Een snapshot is gewone JSON. Per universe staan er precies **512 waarden (0-255)** in `dmx`, waarbij `dmx[0]` **kanaal 1** is. De volledige uitleg staat in [[Bestandsformaat]].

### Python

```python
import json

snap = json.load(open("Opening.lxsnap.json", encoding="utf-8"))
dmx = {u["universe"]: u["dmx"] for u in snap["universes"]}

def kanaal(universe, kanaal):
    return dmx.get(universe, [0] * 512)[kanaal - 1]

print("U1 kanaal 10 =", kanaal(1, 10))
```

### JavaScript

```js
const snap = JSON.parse(await (await fetch('Opening.lxsnap.json')).text());
const dmx = new Map(snap.universes.map(u => [u.universe, u.dmx]));
const kanaal = (u, ch) => (dmx.get(u) ?? [])[ch - 1] ?? 0;
```

### Controleren met het schema

Het formaat is vastgelegd in [`schema/lx-snapshot.schema.json`](https://github.com/rikschoutsen-ll/lx-snapshot-recorder/blob/main/schema/lx-snapshot.schema.json) (JSON Schema 2020-12). Je visualiser of script kan daarmee een bestand controleren voordat het wordt ingelezen.

### Uit een `.lxr` lezen

Een `.lxr` bevat een lijst `snapshots` met complete snapshots in hetzelfde formaat. Code die `.lxsnap.json` leest, kan dus ook elk item uit die lijst lezen:

```python
proj = json.load(open("Demo show.lxr", encoding="utf-8"))
for s in proj["snapshots"]:
    print(s["snapshot"]["name"], len(s["universes"]), "universes")
```
