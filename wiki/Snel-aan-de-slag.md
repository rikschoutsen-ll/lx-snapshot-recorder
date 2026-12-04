# Snel aan de slag

Je eerste snapshot in vijf stappen. Geen lichttafel bij de hand? Gebruik de testzender (stap 4).

1. **Maak een project.** Typ linksonder een naam bij *Nieuw project…* en druk op Enter (of **Bestand → Nieuw project**, Ctrl/Cmd+N).
2. **Stel in wat je wilt ontvangen** (blok *Ontvangen*):
   - **Protocol:** sACN (E1.31) of Art-Net.
   - **Netwerkkaart:** de kaart die op je lichtnetwerk zit, bijvoorbeeld `en7 – 2.0.0.20`. Zie [[Netwerk instellen|Netwerk-instellen]].
   - **Universes:** als lijst of bereik, bijv. `1-64, 101-164` (maximaal 128).
   Alles wordt automatisch per project opgeslagen.
3. **Klik op Start luisteren** (Ctrl/Cmd+L). In het blok *Live* gaan tegels groen ademen zodra er data binnenkomt.
4. *(Optioneel)* Vink **Testzender aan** aan. De app stuurt dan zelf een testpatroon op de gekozen netwerkkaart.
5. **Geef de snapshot een naam** (en eventueel een notitie) en klik op **● Snapshot** of druk op Enter (Ctrl/Cmd+Enter werkt overal).

De snapshot staat nu onderaan in de lijst en is al opgeslagen in je werkmap. Klaar!

## En dan?

- Exporteer de snapshot voor je visualiser: [[Exporteren en visualiser|Exporteren-en-visualiser]].
- Bewaar het hele project bij je showbestanden: [[Projecten en .lxr-bestanden|Projecten-en-lxr-bestanden]].

## Wat zie ik in het live-overzicht?

| Tegel | Betekenis |
|---|---|
| 🟩 groen, ademend | Er komt data binnen van één zender |
| 🟧 oranje, ademend | Meerdere zenders sturen deze universe (zie [Netwerk instellen](Netwerk-instellen#meerdere-zenders)) |
| ⬛ grijs | Geen data (de universe wordt niet meegenomen in de snapshot) |

Houd de muis boven een tegel om de naam van de zender en het aantal ontvangen pakketten te zien.
