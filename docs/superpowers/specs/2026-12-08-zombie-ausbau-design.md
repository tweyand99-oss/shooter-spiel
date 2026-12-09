# Design: Zombie-Modus Ausbau (08.12.2026)

Entstanden im Gespräch mit Timo am 08.12.2026 nach seinem Spieltest. **[T]** = Timos Vorgabe, **[C]** = Claudes Vorschlag nach Call-of-Duty-Zombies-Vorlage. Timo: „hol dir alles durch Call of Duty Vorlage was geht“, „orientier dich weitestgehend an **Black Ops 7**“. Nur Mechaniken als Vorbild – keine Namen, Texte, Klänge oder Grafiken aus CoD (AGENTS.md). **Eine Währung (Punkte), keine Werkbank, dafür Waffen-Seltenheit [T].** Alle Zahlen [C] sind Startwerte und werden beim Spieltest justiert.

## Warum

Timo hat gespielt und will den Zombie-Modus „perfekt“: Kampf soll sich wie Call of Duty anfühlen (Waffen klar unterschiedlich, Kopfschüsse lohnen), man soll Munition und Ausrüstung kaufen und Waffen aufrüsten können, Koop soll wie bei CoD funktionieren (am Boden liegen, wiederbeleben), Zombies sollen nicht monoton klingen, Hunde nicht übermächtig sein.

## Ziele / Nicht-Ziele / Anti-Ziele

- **Ziele:** die 5 Pakete unten, nacheinander gebaut, jedes einzeln spielbar und veröffentlicht.
- **Nicht-Ziele (jetzt):** Fallen, Werkbank/Bauen, Helfer, Granaten, Fahrzeug, Kampagne, echte Waffen-/Zombie-Modelle, neue Karte.
- **Anti-Ziele:** Waffen fühlen sich wieder alle gleich an; Kauf-/Zustandsanzeigen unklar; FPS auf „Auto“ unter 50; Koop läuft auseinander (Host entscheidet weiter alles außer eigener Bewegung/Blick); echte Marken-/Waffennamen oder CoD-Namen im Spiel (nur Fantasienamen).

## Randbedingungen

- Bestehender Stand: Three.js-Browserspiel, Repo `tweyand99-oss/shooter-spiel`, Logik in `src/logic` (Vitest), Engine in `src/engine`, Browser-Tests (Playwright). Host-autoritativer Koop.
- Lizenzen nur CC0, CC BY, CC BY-NC-SA [T]; jeder Inhalt in `public/assets/LIZENZEN.md`.
- Läuft auf Intel-UHD-Laptop (Vivobook) → Effekte sparsam.
- Reihenfolge der Pakete [T bestätigt durch Weiterarbeit]: 1 → 2 → 3 → 4 → 5 → 6.
- Arbeitsweise laut `AGENTS.md`: je Paket eigener Zweig `claude/<thema>`, Pull Request, Gemini-Review, automatisches Zusammenführen; `docs/UEBERGABE.md` pflegen.

## Ansätze

Für alle Pakete gibt es einen sinnvollen Weg: **auf dem bestehenden Code aufbauen** (Logik als reine Module mit Tests, Engine bindet an, Koop über die vorhandenen Ereignisse/Snapshots). Verworfen: Umbau auf eine Spiel-Engine (Godot/Unity) – widerspricht der Browser-Vorgabe und wirft funktionierenden Stand weg; Kaufstellen als reine Menüs ohne Kartenobjekt – widerspricht dem CoD-Vorbild (Kaufen an Orten).

---

## Paket 1: Fehler und Kampf

### 1.1 Fehler [T gemeldet]
- **F1 „Jede Waffe braucht in den ersten Runden 3 Kopfschüsse“.** Im Test mit eingefrorenem Zombie trifft der Kopf richtig (Pistole R1: 2, Scharfschütze: 1). Ursache im echten Spiel finden (Verdacht: die vorgestreckten Zombie-Arme fangen den Schuss vor dem Kopf ab; je Schuss zählt nur das erste getroffene Teil). Reproduktion mit laufendem, animiertem Zombie von vorn. Lösung muss erreichen: Fadenkreuz sichtbar auf dem Kopf → Kopftreffer.
- **F2 „Feuerregen kam aus dem Nichts“.** Drops müssen sichtbar sein (leuchtend, schwebend, Ton), die Aufnahme braucht eine deutliche Meldung, Feuerregen bekommt einen sichtbaren Effekt (Glut fällt vom Himmel, Zombies verbrennen) statt lautlosem Umfallen. Prüfen, ob Drops auch beim Gast sichtbar sind.
- **F3 „Schwerkraft-Kanone muss nach jedem Schuss nachladen“** (Magazin 3). Ursache finden und beheben. Allgemein: Nachladen nur wenn Magazin leer oder Taste R.
- **F4 Bunny-Hopping [T]:** Leertaste gedrückt halten → nach jeder Landung sofort wieder springen. Geschwindigkeit bleibt dabei erhalten (kein Abbremsen bei der Landung), aber kein Beschleunigen über Sprinttempo [C].

### 1.2 Trefferzonen [T]
Eigene Faktoren je Körperregion; Körper wird in Brust und Bauch geteilt:

| Zone | Faktor |
|---|---|
| Kopf | ×2,5 |
| Brust | ×1,2 |
| Bauch | ×1,0 |
| Arme | ×0,6 |
| Beine | ×0,5 |

Beine abschießen → Zombie kriecht (wie bisher). Gepanzerter: Helm schützt Kopf, Weste Brust und Bauch.

### 1.3 Waffenwerte nach CoD [T]
- Quelle für Verhältnisse (Feuerrate, Magazin, Reserve, Nachladen, Schadensverhältnis): Black Ops 1 als klassische Grundlage; neuere Mechaniken (Seltenheit, Munitionsarten, Westen, Perk-Preise) nach Black Ops 6/7 [C, Prüferfrage].
- Die Zielkurve gilt für die Hauptwaffe jeder Klasse; stärkere Vorbilder innerhalb der Klasse (z. B. Bulle .44 ≈ Python) dürfen 1–2 Schüsse besser liegen, schwächere entsprechend schlechter [C, Prüferfrage].
- Spezialwaffen (Bolzer, Kanonenrohr und die 5 Stations-Waffen) liegen auf Scharfschützen-Niveau, Wunderwaffen darüber [C, Prüferfrage].
- Jede der 22 Waffen bekommt eine CoD-Vorbildwaffe (z. B. Wachhund P8 ≈ M1911, Bulle .44 ≈ Python, Wespe ≈ MP5K, Ackermann ≈ AK-74u/M16, Pumpe ≈ Olympia/Stakeout, Langer Atem ≈ L96, Blitzspule ≈ Ray Gun …). Feuerrate, Magazin, Reserve, Nachladezeit und das Verhältnis der Schadenswerte werden vom Vorbild übernommen; die absolute Höhe richtet sich nach dieser Zielkurve [T „Mittelding zwischen CoD und weniger stark abfallen“]:

| Kopfschüsse bis Kill (normaler Zombie, nah, nicht aufgerüstet) | Runde 1 | Runde 5 | Runde 10 | Runde 15 |
|---|---|---|---|---|
| Pistolen | 1–2 | 3–4 | ~5 | ~8 |
| MPs | 2 | 3–4 | ~5 | ~7 |
| Sturm-/Halbautomatik-Gewehre | 1–2 | 2–3 | ~4 | ~6 |
| Schrot (nah, alle Kugeln) | 1 | 1 | 2 | 3 |
| MGs | 1–2 | 2 | ~3 | ~5 |
| Scharfschützen | 1 | 1 | 1 | 1–2 |
| Spezial/Wunder | 1 | 1 | 1 | 1 |

- Zombie-Leben bleibt (entspricht bereits CoD: 150 + 100 je Runde bis Runde 9, danach ×1,1).
- **Reichweite [T „realistisch“]:** voller Schaden bis R1, linear fallend bis Mindestanteil bei R2 [C]: Pistole 15 m → 35 m (60 %), MP 12 → 30 m (55 %), Gewehr 30 → 60 m (70 %), MG 30 → 60 m (75 %), Schrot 6 → 18 m (25 %), Scharfschütze/Spezial/Wunder ohne Abfall.
- Werte als Tabelle in `src/logic/weapons.ts`; ein Test prüft die Zielkurve für jede Waffe (Toleranz ±1 Schuss).
- **Standardpistole (Wachhund P8): unendliche Reserve [T]**, Anzeige „∞“, auch aufgerüstet.

### 1.4 Nahkampf [T, CoD]
- Messer immer dabei (Taste V): kurzer Ausfallschritt, 150 Schaden (tötet in Runde 1 mit einem Stich, wie CoD), Treffer-Ton, Treffermarker, 130 Punkte bei Kill (wie bisher). Auch beim Gast mit Marker/Ton.
- Kaufbares besseres Messer an der Wand („Schlachtermesser“, 3.000) [C, CoD Bowie]: 1.000 Schaden, schneller.

### 1.5 Hunde [T „zu schnell und stark“]
Tempo 6,5 → 5,5 m/s (Sprint 7 m/s entkommt knapp), Biss 25 → 15, Abstand 0,8 → 1,0 s [C].

### 1.6 Zombie-Geräusche [T „jeder Zombie eigener Sound“]
- Quelle: 5 CC0-Pakete von Timo (`G:\Eigener shooter, dateien`: artisticdude Zombies Sound Pack, Darsycho zombie moans, rubberduck 80 CC0 creature SFX #1/#2, Ogrebane Monster Sound Effects Pack), alle CC0.
- Je Art eigene Klangfamilie (Stöhnen/Idle, Angriff, Schmerz, Tod), je mind. 3 Varianten, zufällige Tonhöhe ±12 %, räumlich (Richtung/Entfernung), höchstens 6 gleichzeitige Zombie-Stimmen [C]:
  normal = Stöhnen/Gurgeln; Kreischer = Schreie; Fetter Brocken = tief, Rülpsen/Husten; Kriecher = Röcheln/Schmatzen; Gepanzerter = dumpf mit metallischem Hall; Lava = Zischen/Knistern; Hund = Bellen/Knurren; Boss = tiefes Brüllen.
- Bearbeitung (Schneiden, Tonhöhe, Hall, Verzerrung, Lautheit angleichen) offline per Skript, Ausgabe als OGG in `public/assets/sounds/`.

---

## Paket 2: HUD und Kaufen

### 2.1 HUD [T, CoD-Stil]
- Unten links: Rundenzahl (groß, rot, CoD-Stil), Punkte, darunter **Lebensleiste** und **Westenleiste** (Stufe als Symbol I/II/III, Füllstand mit Abnutzung) [T].
- Unten rechts: Waffenname (aufgerüstet in Farbe), Magazin / Reserve (∞ bei Standardpistole), Munitionsart-Symbol.
- Über der Lebensleiste: Perk-Symbole (Paket 4).
- Kauf-Hinweise in Bildschirmmitte: „E halten: Munition kaufen [Preis]“, ausgegraut wenn zu wenig Punkte.
- Mitspieler: Name, Punkte, Lebensstand am Rand; Wiederbeleben-Symbol über ihm, wenn er am Boden liegt (Paket 3).

### 2.2 Munitionskiste [T]
Fester Ort; füllt die **gehaltene** Waffe ganz auf. Preis nach Stufe [C]: Stufe 1: 250, Stufe 2: 500, Stufe 3: 1.000, aufgerüstet ×2. **Wunderwaffen [T]:** 5.000 für genau ein Magazin.

### 2.3 Wandwaffen [Design 05.12., CoD]
Kreidezeichnungen an Hauswänden (6 Stück) [C]: Feldkarabiner 500, Bulle .44 750, Wespe 1.000, Ackermann 1.200, Pumpe 1.500, Schlachtermesser 3.000. Erneut kaufen an derselben Wand = Munition für die Hälfte des Preises (aufgerüstet: 2.500) [CoD].

### 2.4 Spezialwaffen-Station [T]
Eine Station mit Auswahlmenü, 5 **neue** Waffen, etwa gleich stark, unterschiedlicher Preis nach Handhabung [T]; nicht in der Kiste [C]:

| Waffe [C] | Spielweise | Preis |
|---|---|---|
| Flammenwerfer | kurz, setzt in Brand | 3.000 |
| Nagelpistole | schnell, viele Treffer | 3.500 |
| Sprengbolzen-Armbrust | Bolzen explodiert nach 1 s | 4.000 |
| Granatwerfer | Bogenflug, Flächenschaden | 4.500 |
| Schienenkanone | durchschlägt alles in einer Linie, 0,6 s aufladen | 5.000 |

Munition an der Station für die Hälfte des Preises. Stärke: Scharfschützen-Niveau (siehe 1.3).

### 2.5 Westen [T]
3 Stufen, kaufbar an einer Wand [T]; fangen Schaden anteilig ab und nutzen sich ab [T]; „Füllung“ an derselben Wand nachkaufen [T]:

| Stufe [C] | Preis | Schutz | Haltbarkeit | Nachteil |
|---|---|---|---|---|
| Leicht | 1.500 | 40 % | 100 | – |
| Mittel | 3.000 | 55 % | 200 | – |
| Schwer | 5.000 | 70 % | 300 | −5 % Tempo |

Abgefangener Schaden zieht von der Haltbarkeit ab; bei 0 wirkt die Weste nicht mehr (bleibt aber getragen). Füllung: 10 Punkte je fehlendem Haltbarkeitspunkt [C]. Höhere Stufe kaufen ersetzt die alte.

### 2.6 Aufrüst-Maschine [T: „nur verbessern“, 3 Stufen 3.000 / 8.000 / 15.000]
- Name [C]: „Schlackepresse“ (passt zur Lava-Siedlung). Waffe hineinlegen, 5 s Vorgang, Waffe 20 s abholbar (sonst weg) [CoD].
- Wirkung je Stufe (gegenüber der Grundwaffe) [C]: Stufe 1 Schaden ×2, Magazin ×1,5, Reserve ×2, neuer Name, Leuchtfarbe; Stufe 2 Schaden ×3, Nachladen −15 %; Stufe 3 Schaden ×4, Feuerrate +15 %. Jede Stufe füllt die Munition. Wunderwaffen aufrüstbar.

### 2.7 Waffen-Werkstatt: Munitionsarten und Seltenheit [T, BO7 „Arsenal“]
Eine Station („Waffen-Werkstatt“ [C]) für die gehaltene Waffe:
- **Munitionsarten** „für hohe Kosten“ [T]: 5.000 je Kauf [C]; eine Art pro Waffe (neue ersetzt alte); Wirkung bei Treffer mit 15 % Chance, je Waffe 3 s Abklingzeit [C, BO7]: Brand (brennt 4 s), Frost (verlangsamt/friert ein), Blitz (springt auf bis zu 3 weitere Zombies) [T „überspringen“], Explosiv (kleiner Flächenschaden), Verwirrung (Zombie kämpft 8 s gegen andere Zombies) [C, BO7 „Brain Rot“].
- **Seltenheit [T „ja“]:** 5 Stufen, Schaden zusätzlich zur Aufrüstung [C]: Grau ×1,0 → Grün ×1,25 (1.000) → Blau ×1,5 (2.500) → Lila ×2,0 (5.000) → Orange ×2,5 (10.000). Stufen nur nacheinander. Farbe am Waffennamen im HUD.
- Kisten-Waffen kommen mit zufälliger Seltenheit [C, BO7]: Grau 45 %, Grün 30 %, Blau 17 %, Lila 7 %, Orange 1 %. Wandwaffen und Stations-Waffen starten Grau.

### 2.8 Waffenkiste [T]
Gezogene Waffe bleibt 20 s statt 8 s liegen [T „etwas länger“]. Im Koop kann jeder Spieler die Kiste unabhängig nutzen, auch gleichzeitig [T] (zwei Ziehungen nebeneinander sichtbar). Wunderwaffen-Chance bleibt niedrig (4 %) [T].

---

## Paket 3: Koop und Tod [T „wie bei Call of Duty“]

- **Am Boden:** Leben 0 → am Boden: langsam kriechen (30 % Tempo), nur Standardpistole und Messer, nichts kaufen; Zombies ignorieren Liegende; über dem Liegenden „Wiederbeleben“-Symbol durch Wände sichtbar, färbt sich beim Ausbluten rot. Verliert sofort alle Perks [CoD] und 10 % Punkte [C].
- **Wiederbeleben:** Mitspieler hält E 3 s in 1,5 m Nähe (mit Perk 1,5 s). Wiederbelebte behalten Waffen.
- **Ausbluten [T „wie bei CoD“]:** nach 45 s ohne Wiederbelebung tot → Zuschauer bis zur nächsten Runde; steht dann am Start auf **mit Standardpistole, Weste (mit Abnutzungsstand) und Wunderwaffe** – normale Waffen und Perks sind weg [T]. Die Wunderwaffe behält Aufrüst-Stufe, Seltenheit, Munitionsart und Munitionsstand [C, Prüferfrage].
- Alle am Boden → Spielende.
- **Allein [T, BO6/7]:** einmal pro Spiel kostenloses Selbst-Aufstehen nach 5 s; danach nur mit Perk „Wiederkehr“ (zusätzlich, bis zu 3×); ohne beides → Spielende.
- **Geld teilen [T]:** Mitspieler anschauen (≤ 3 m), Taste G: 500 Punkte übergeben [C] (frei belegbar).

## Paket 4: Perks („Serum-Automaten“) [Design 05.12., T „Perks verliert man durch Tod“, CoD-Vorlage]

Keine Obergrenze; **jeder weitere Perk wird teurer** [BO7]: Grundpreis laut Tabelle + 1.000 je bereits gekauftem Perk [C]. Namen [C]:

| Serum [C] | CoD-Vorbild | Preis | Wirkung |
|---|---|---|---|
| Stahlhaut | Juggernog | 2.500 | Leben 100 → 250 |
| Flinkhand | Speed Cola | 3.000 | Nachladen −50 % |
| Doppelschlag | Double Tap 2.0 | 2.000 | Feuerrate +33 %, Schaden ×2 |
| Wiederkehr | Quick Revive | 500 allein / 1.500 Koop | allein: Selbst-Aufstehen (3×, dann verschwindet der Automat); Koop: Wiederbeleben in 1,5 s |
| Ausdauer | Stamin-Up | 2.000 | +7 % Tempo, längeres Sprinten |
| Packesel | Mule Kick | 4.000 | dritte Waffe |
| Kopfjäger | Deadshot Daiquiri | 2.000 | Kopfschaden +25 %, Zielhilfe zum Kopf (Controller) |
| Elementarschuss | Elemental Pop | 3.000 | Treffer lösen zufällig eine Munitionsart aus (5 %) |
| Faustschlag | Melee Macchiato | 2.000 | Nahkampf ×3, schleudert Zombies weg |

Perks gehen beim Zubodengehen verloren [CoD; T „durch Tod“].

## Paket 5: Meshy-Figur [T]

- Datei `119879_png_Meshy_7.glb` (Vorlage: KI-Bild [T]); in T-Pose, ohne Skelett, 962.000 Dreiecke, Textur 2048 JPEG.
- Wie Nyxpaw: Dreiecke reduzieren (Ziel ≤ 200.000, Schärfe gegen Original prüfen), Rig mit `riggen.py`, UAL-Animationen, Brust-/Po-Federknochen [T], lange schwarze Haare über Farb-/Insel-Erkennung an Kopf/Oberkörper.
- Lizenz: Meshy-Ausgabe (Free-Plan CC BY 4.0 „Model created with Meshy“, Paid-Plan Eigentum) → Nennung in `LIZENZEN.md` [C, schadet in beiden Fällen nicht].
- In die Figurenwahl aufnehmen, Name [C]: „Meshy-Figur“ bis Timo einen Namen gibt.

## Paket 6: Gangsta-Girl mit Skimaske (geriggt geliefert) [T]

- Datei `d995989c-gangsta_girl_meshopt_webp.glb` (KI-erstellt [T]): 20.000 Dreiecke, 26 Knochen inkl. `Jiggle_Breast_L/R`, `Jiggle_Butt_L/R`, Clips Idle/Walk.
- Vorhandenes Skelett und Gewichte nutzen; UAL-Clips per `riggen.py`-Übertragung auf die vorhandenen Knochen (Namenszuordnung) [C].
- **Brust und Po müssen wackeln [T]:** die Jiggle-Knochen an `FigureAnimator`/`Spring3` anschließen (Namenserkennung erweitern).
- Pistolen aus den Händen entfernen, Nike-Logos aus der Textur retuschieren [C, Markenrecht].
- Vor Aufnahme Schärfe-Nahaufnahme prüfen [T „prüfe“]; nur aufnehmen, wenn scharf genug, sonst Timo Bescheid geben.

---

## Dem Bauenden überlassen
Platzierung aller Stationen auf der Graybox-Karte (gut erreichbar, nicht alle am Start), genaue Waffenwerte innerhalb der Zielkurve, Klangbearbeitung, Effekt-Aussehen, Platzhalter-Modelle für Stationen, HUD-Feinlayout, Koop-Nachrichten.
