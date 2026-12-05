# SDD ledger — plan: docs/superpowers/plans/2026-12-05-stufe2a-gegner.md
Pre-flight: Task 1→6 (pickKind/ZOMBIE_STATS), 2→6/7/8 (RoundManager.type/hurry/onBossDue), 3→9 (DropManager/Wallet.multiplier), 4→6/8 (applyArmorHit/HazardField), 5→6/7/8 (ZombieRenderer). Keine Konflikte gefunden.
Ruling: Plan freigegeben durch Timo („Gegner hast du freie Hand“, 05.12.2026).
Task 1: Ruling: pickKind bei alive=0 ohne Obergrenze (erster Zombie darf Sonderart sein); Feld fixedSpeed für Kriecher/Hund/Boss ergänzt.
Task 1: complete (commit 0a7c7d8, tests: zombie-types 5/5)
Task 2: Ruling: RoundManager.addExtra() ergänzt – der Boss zählt zur Runde (Runde endet erst nach Boss-Tod); Plan nannte keinen Weg dafür.
Task 2: Ruling: Alte Tests (Logik + Koop-e2e) nutzten Runde 5 als normale Runde → auf Runde 4 umgestellt, weil Runde 5 laut Plan Hunderunde ist.
Task 2: complete (commit 6765f16, tests: vitest 90/90)
Task 3: Ruling: Wallet.bonus(n) ergänzt (Boss +500, Feuerregen +400, Bretter-Blitz +200 mit Multiplikator); DropManager.remove(id) und spawn(…, id?) für Koop.
Task 3: complete (commit 4ff0227, tests: vitest 98/98)
Task 4: Ruling: HazardKind ohne 'schockwelle' – laut Plan rechnet der Boss die Schockwelle als Sofortschaden (Task 8), eine Fläche dafür wäre toter Code.
Task 4: complete (commit 6adba02, tests: vitest 105/105)
