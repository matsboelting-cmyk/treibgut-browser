# TREIBGUT (Browser)

![Der Heimathafen](bilder/11-hafen.jpg)

Ein Inselspiel im Browser für 1 bis 4 Leute: Sturm überstehen, Treibgut sammeln, ein Boot bauen und zur nächsten Insel fahren.

**[▶ Jetzt im Browser spielen](https://matsboelting-cmyk.github.io/treibgut-browser/)** (am PC mit Maus und Tastatur)

**Herunterladen:** Oben auf "Code" und dann "Download ZIP" klicken, die ZIP ganz entpacken und `index.html` doppelklicken.

| Zu zweit auf dem Floß | Sturm |
| --- | --- |
| ![Zu zweit](bilder/9-zu-zweit.jpg) | ![Sturm](bilder/8-sturm.jpg) |

Steuerung: W A S D laufen, Maus umsehen, Umschalt rennen, Leertaste springen/paddeln, E aufheben/bauen/angeln/graben (zum Ablegen gedrückt halten), Q ablegen, H Hut wechseln, R Emote-Rad (Mausrad wählt, Klick oder R macht es, Rechtsklick oder Q schließt; 8 Emotes), M große Karte, 1 bis 4 rufen, Mausrad Abstand, Esc oder P Pause. Auf See: A und D steuern, W Motor.

## Ablauf
- Start im Heimathafen (Lobby): Laden, Tafel zum Freunde einladen, Glocke, Schiff am Steg. Ablegen, Sturm, Insel, Boot bauen, Überfahrt, nächste Insel oder zurück in den Hafen.
- Drei Inseln, einmal außen herum gehen dauert je gut 5 Minuten. Auf jeder Insel Geheimräume mit Rätseln (Feuerschalen, Säulen, singende Kristalle) und Schatz. Sie werden von Insel zu Insel schwerer (Tabelle `LEVEL` in `js/hoehle.js`). Eine Anleitungskarte erklärt die Regeln, ein Tipp kostet 10 Münzen.
- Auf der ersten Insel hilft Piet beim Bootsbau und erklärt alles Schritt für Schritt (`GUIDE` in `js/extra.js`).
- Gerettete Helfer suchen Teile, bringen sie zum Boot und bauen. Nachts schlafen sie am Feuer.
- Hunger und Durst: Beeren, Kokosnüsse, gegrillter Fisch, Quelle. Wer hungert, wird langsam, stirbt aber nicht.

## Zusammen spielen
"Zusammen spielen" → einer macht einen Raum auf und sagt den anderen den Code (5 Zeichen). Alle brauchen dieselbe Version. Höchstens 4 Leute.
- Die Verbindung läuft direkt zwischen den Spielern (WebRTC). Zum Finden dient der freie Dienst `0.peerjs.com`, dazu öffentliche STUN-Server. Es gibt keinen Umweg-Server (TURN), manche Internetanschlüsse gehen deshalb nicht.
- Der Gastgeber rechnet die Welt. Gäste behalten Münzen, Hüte und Upgrades, ihre eigene Insel bleibt unverändert.

## Dateien
- `js/baum.js` Bäume, Palmen, Büsche, Farne · `js/world.js` Himmel, Meer, Inseln, Wetterlicht · `js/models.js` Figur, Hüte, Treibgut · `js/boot.js` Floß, Katamaran, Segelschiff · `js/hoehle.js` Höhlen und Rätsel · `js/hafen.js` Heimathafen · `js/post.js` Bildnachbearbeitung, Regen · `js/audio.js` Töne · `js/net.js` Mehrspieler · `js/extra.js` Sturm, Gestrandete, Krebse, Muscheln, Überfahrt, Vorspann · `js/game.js` Ablauf, Steuerung, Laden, Anzeige
- Alles ist im Code gebaut, keine heruntergeladenen Modelle. `vendor/three.min.js` ist three.js r147 (MIT).
- Spielstand: `localStorage`, Schlüssel `treibgutBrowser1`. Mit `?test` wird nichts gespeichert.
- Münzen gibt es nur im Spiel, kein echtes Geld.

## Tests (`serve.ps1` starten, Port 8185)
- `/?test` öffnen, `tools/bot.js` laden, `await bot.all()`: Hafen und drei Inseln mit Höhlen, Hunger, Emotes und Überfahrt (213 Prüfungen, etwa 60 s).
- `/tools/duo.html`: `await meet(); await duo.test(); await duo.bye()` spielt zu zweit alles durch (52 Prüfungen). `?netz` nimmt den echten Dienst, `?echt` den normalen Modus mit Speichern.
- `tools/helfer.js`: `await helfer(insel, [Namen], Sekunden)` misst, wie lange Helfer untätig stehen (Soll: 1 bis 2 s).
- `tools/verschicken.py`: baut die ZIP für Freunde auf dem Desktop neu. Darin ist nur eine Datei, "TREIBGUT - Spielen.html", mit dem ganzen Spiel. So startet es auch per Doppelklick direkt in der ZIP.
- `tools/start.js`: `await los(insel)` stellt für Fotos sofort eine Insel ein. `tools/sicht.js`: Kamerahilfe (`sicht.boat`, `sicht.sea`, `sicht.inn`). `tools/bild.js`, `tools/boote.html`: Fotos. `tools/icon.html`: Bild für `icon.ico`.
