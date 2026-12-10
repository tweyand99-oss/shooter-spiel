# Übergabe zwischen den KIs

Neueste Einträge oben. Jede KI trägt am Ende ihrer Sitzung hier ein, was sie getan hat.

---

## 10.12.2026 (früh) – Claude

**Erledigt (Paket 2A „HUD und Kaufen“, Teil 1):** Timos Antworten 10.12.: Paket 2 in zwei Versionen (2A/2B); Aufrüsten × Seltenheit bleibt multiplikativ wie im Design (bis ×10); Kaufstellen verteilt wie bei CoD; Kaufen mit „E kurz halten“ (0,3 s).

- Neues Logikmodul `src/logic/shop.ts` (Preise, Munitionskiste, Wandkauf, Schlachtermesser, `HoldBuy`) mit Tests.
- Karte: neue Marker `wandkauf_<gegenstand>`, `munitionskiste_*`, `station_<art>` (für 2B) in `map-markers.ts`. Graybox: Munitionskiste + Feldkarabiner/Bulle .44 an der Straße, Wespe/Pumpe im linken Haus, Ackermann/Schlachtermesser im rechten Haus.
- `src/engine/shop-view.ts`: Kreidezeichnungen (Canvas-Textur) und Munitionskiste.
- Waffenkiste: Angebot 20 s; je Spieler eigene Ziehung (Koop gleichzeitig, Modelle nebeneinander), Umzug nur, wenn der andere nicht zieht.
- HUD unten links: Runde, Punkte, Lebensleiste, Westenleiste (erscheint erst mit Westen in 2B); Mitspieler mit Punkten und Lebensbalken; Kaufhinweis grau bei zu wenig Punkten, Halte-Balken.
- `WeaponState.upgrade` (0) als Vorbereitung für die Schlackepresse.

**Gemini-Review PR #8:** berechtigt und behoben (PR „paket2a-review“): Während die Kiste dreht oder umzieht, löst E nichts dahinter aus (Tür/Barrikade); Waffenmodelle über der Kiste werden je Spieler einmal gebaut und nur umgeschaltet statt alle 0,15 s neu gebaut; Kaufziel je Bild zwischengespeichert. Unberechtigt: „Gast hält doppelt / kauft lokal“ – `update()` springt beim Gast sofort in `updateGuest()`, `updateInteraction` läuft dort nie, Käufe rechnet nur der Host; die kleinen Felder in `mates()` je Bild sind vernachlässigbar.

**Gemini-Review PR #9:** berechtigt und behoben: An der Kiste fängt die Kiste die Taste immer ab (auch bei zu wenig Punkten – vorher konnte eine Tür dahinter gekauft werden). Unberechtigt: „feste 2 Kistenmodell-Listen“ – höchstens 2 Spieler laut AGENTS.md, Liste jetzt aus `boxStates` abgeleitet; „Modelle nie freigegeben“ – das Spiel hat kein `destroy()`, die Kiste lebt so lange wie die Seite (höchstens 22 kleine Modelle je Spieler).

**Nächster Schritt:** Paket 2B (Spezialwaffen-Station, Westen, Schlackepresse, Waffen-Werkstatt mit Munitionsarten und Seltenheit; Kisten-Waffen mit zufälliger Seltenheit).

**Offen/ungetestet:** Gleichzeitige Kistenziehung im echten Koop nur über die Logik geprüft (kein Koop-Browsertest, PeerJS-Server aus der Testumgebung nicht erreichbar).

---

## 09.12.2026 (Nacht) – Claude

**Erledigt (Paket 1 „Fehler und Kampf“ aus `docs/superpowers/specs/2026-12-08-zombie-ausbau-design.md`, ohne 1.6 Geräusche):**

- F1 Kopfschüsse: Nachgestellt mit laufendem/angreifendem Zombie – ein Strahl auf die Kopfmitte trifft immer den Kopf. Ursache waren die Werte (Wespe, Hornisse, Funke brauchten rechnerisch 3–4 Kopfschüsse in Runde 1). Neue Werte + Absicherung: Trifft ein Strahl Arm und Kopf desselben Zombies, zählt der Kopf.
- Trefferzonen Kopf ×2,5 / Brust ×1,2 / Bauch ×1,0 / Arm ×0,6 / Bein ×0,5 (Rumpf nach Trefferhöhe geteilt). Weste schützt Brust und Bauch.
- Alle 22 Waffen neu nach Zielkurve (`KILL_TARGETS` in `src/logic/weapons.ts`, Test `tests/logic/weapon-curve.test.ts`); Reichweiten-Abfall je Klasse; Wachhund P8 mit unendlicher Reserve (∞, im Netz als 0xFFFF).
- F2 Drops mit Lichtsäule, lauterem Ton, großer Meldung; Feuerregen mit fallender Glut + Flammen, Zombies verbrennen in ≈ 1 s.
- F3 Schwerkraft-Kanone: Ursache 1,5 s Schusspause (40/min) → 100/min.
- F4 Bunny-Hopping: Leertaste halten springt nach jeder Landung, Schwung bleibt, nie über Sprinttempo.
- Nahkampf: Ausfallschritt, Treffer-Ereignis (Ton, Marker beim Gast). Hunde 5,5 m/s, Biss 15, alle 1,0 s.
- AGENTS.md: alte Regeln wiederhergestellt + Rückfrage-Regel (PR #5), doppelte `deploys.yml` entfernt.

**Gemini-Review PR #6:** berechtigt und behoben (PR „paket1-review“): Strahl-Zielliste nur einmal je Bild statt je Kugel, Hilfsvektor statt `clone()`, verrutschter Kommentar in `audio.ts`. Unberechtigt: „doppelter Ausfallschritt beim Host“ – der zweite Schritt steht in `updateGuest`, das nur beim Gast läuft; „Feuerregen tötet nicht mehr“ – die Zombies brennen über `zombies.burn(...)` (Browser-Test in `drops.spec.ts`).

**Halb fertig:** 1.6 Zombie-Geräusche (wartet auf Timos Sound-Ordner `G:\Eigener shooter, dateien`; Laptop + Desktop-App nötig). Schlachtermesser an der Wand kommt mit Paket 2 (Wandkäufe).

**Nächster Schritt:** Timo testet Paket 1; danach Paket 2 (HUD und Kaufen).

**Offene Fragen an Timo:** Fühlen sich die Waffen jetzt unterschiedlich genug an? Passt das Hunde-Tempo?

---

## 06.12.2026 (Mittag) – Claude

**Erledigt:** Automatischer Ablauf eingerichtet. Ab jetzt arbeiten Claude und Gemini nur noch über Pull Requests
(siehe `AGENTS.md`, Abschnitt 5 und 6): Tests + Gemini-Review + automatisches Zusammenführen und Veröffentlichen.

**Erledigt (Timo):** `GEMINI_API_KEY` ist als Repository-Secret hinterlegt.

---

## 06.12.2026 – Claude

**Erledigt:** Regeln für mehrere KIs angelegt (`AGENTS.md`, `GEMINI.md`, diese Datei).

**Stand des Spiels:** Zombie-Modus Stufe 1 + 2a fertig, 22 Waffen, Figurenwahl, Ego-/Schulteransicht (Taste T),
Nyxpaw und Ofelia geriggt mit Animationen und Brust-/Po-Federphysik.
Tests: 127 Logik-Tests, 101 Browser-Tests grün. Spielen: https://tweyand99-oss.github.io/shooter-spiel/

**Nächste Schritte (in dieser Reihenfolge):**

1. Timos Fehlerliste aus dem Gesamttest abarbeiten (Liste folgt von Timo).
2. Outfits umschalten (z. B. Bikini, Skimaske/Sturmhaube, Weste) im Figurenmenü – nur möglich, wenn die Kleidung im Modell ein eigenes Teil ist. Zuerst die GLB-Dateien prüfen.
3. Tattoo-Auswahl (Tattoos auf die Haut der Figur legen). Tattoo-Bilder brauchen eine freie Lizenz.
4. Danach: Stufe 2b/2c oder Figuren-Rest (hockende Figuren aufrichten, Skimaske, Haar-Physik).

**Halb fertig:** nichts.

**Offene Fragen an Timo:** keine.
