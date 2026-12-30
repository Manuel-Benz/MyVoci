# CLAUDE.md

Vokabeltrainer für den Unterricht, clientseitig wie MyMemory: **eine**
`index.html` (React 18 + Tailwind + Babel standalone per CDN, kein
Build-Schritt), dazu Spiele in `spiele/*.jsx` und das Drucken in `drucken.jsx`, die erst bei Bedarf laden,
`localStorage` als einziger Speicher, Teilen über das `#`-Fragment. GitHub
Pages ab `main`, Ordner `/`. Roadmap: PLAN.md.
Sprache im Code, in Kommentaren und in Commits: **Deutsch**.

**Eingebettet in MyPath** (seit 2026-12-07): MyPath öffnet MyVoci mit QR-Karte in einem Fenster in der Seite. Als fremde Seite hätte MyVoci darin nur einen abgetrennten Browser-Speicher, den Safari beim Neuladen verliert. Deshalb liegt der Speicher dann bei MyPath, pro Karte auf dem Server: `design/js/my-einbettung.js` (Kopie aus `~/MySuite`, `./sync.sh`, Kommentar am Dateianfang) lädt als erstes Skript und stellt in MyPath `window.mySpeicher` bereit (gleiche Aufrufe wie `localStorage`). Jeder Zugriff auf den Speicher läuft über `window.mySpeicher || localStorage` — nie direkt `localStorage`, sonst fehlt der Wert in MyPath. Auch die MyScript-Schlüssel liegen dort pro Karte (seit 2026-12-09, vorher mit `data-lokal` im Browser: Der Speicher im Fenster ist von jenem der App getrennt, die Erkennung war in MyPath deshalb ausgegraut; alte Schlüssel aus dem Fenster nimmt MyVoci einmal hinüber). Ohne MyPath ändert sich nichts. Schliesst das Kind das Fenster, hält MyPath die Seite im Hintergrund und meldet `pause`, beim Zeigen `weiter` (Abschnitt «Pause aus MyPath»); ist die Seite ganz weg, hilft «Runde fortsetzen» (eigener Abschnitt unten).

**Schrift** (seit 2026-12-08): CMU Bright aus `design/fonts/` über `--schrift` (Kopie aus MySuite). Es gibt nur Roman und SemiBold: Gewichte bis 650 (auch `font-semibold`) zeigen Roman, erst ab 651 SemiBold.

```bash
python3 -m http.server   # lokal testen, dann http://localhost:8000
node tools/test-ordner.js   # Ordner-Weg headless (nach jedem sync.sh voci; braucht Playwright, PLAYWRIGHT=<Pfad>)
node tools/test-runde.js    # «Runde fortsetzen» und Pause aus MyPath headless (nach Änderungen an den Runden)
node tools/test-uebung.js   # Handschrift, Zuordnen, Sicherung, Schlüssel, zwei Tabs headless (iink nachgestellt)
node tools/test-druck.js    # jede Blattart als PDF (nach Änderungen an drucken.jsx; PDF=<Ordner> behält sie)
```
Die Tests holen sich über `tools/server.js` einen freien Port: Mit festen Ports
antwortete der Server eines gleichzeitig laufenden Tests aus MyMemory oder
MyTafelfussball, geprüft wurde dann die fremde App. Höchstens zwei Tests
gleichzeitig: Mit vieren lieferte unpkg React und Babel nicht mehr («Babel is
not defined», CORS-Fehler), das ist kein Fehler der App.
Datei direkt im Browser öffnen geht nicht (Clipboard, `fetch`).

## Aufbau der index.html

Ein einziges App-Skript `<script type="text/plain" id="app">` (JSX), gegliedert durch
`// ---------- Abschnitt ----------`-Kommentare; der kleine Lader direkt
darunter (`runJsx`, lädt auch die Spiele und das Drucken) übersetzt es bei `DOMContentLoaded`
mit `Babel.transform` (nur das React-Preset, keine Plugins, keine Sourcemap,
`retainLines`) und hängt es als Skript an. React, ReactDOM und Babel laden mit `defer`. Reihenfolge grob: Speicher →
Sprache/I18N → Beispiel-Sets → KI-Prompt → Parser/Export → Ordner → Lernstand →
Direktlinks → Routing → **Korrektur** → Vorlesen/Spracherkennung/Vollbild →
Bausteine (Modal, Icons, QR, Scanner, Anleitung, Einstellungen) → Seiten
(darin der Spiele-Lader vor `Summary`).
Die Wortformen (`formSet`) stehen gleich nach den Listen, vor dem Parser.

**Performance (gemessen 13.10.2026, Playwright/Chrome, CPU 4× ≈ älteres iPad):**
- **Babel nur für JSX** ist der grösste Hebel: als `text/babel` nahm Babel auch
  `env` dazu und baute bei jedem Start 300 KB JSX in 1.35 MB ES5 um
  (regenerator, `var`, Inline-Sourcemap) — erstes Bild 1.2 s statt 0.37 s am
  Mac, 5.8 s statt 1.6 s gedrosselt. Die Standard-Plugins von Babel
  standalone und die Inline-Sourcemap (815 KB) sparte erst der eigene Lader.
  Folgen: das Skript beginnt mit `'use strict'` (das gab früher `env` dazu),
  braucht Safari/iPadOS 14 (Optional Chaining; Tailwind 3.4 verlangt das
  ohnehin) und ein Zugriff vor der Zeile wirft (TDZ). Dagegen steht ein
  Hinweis statt einer weissen Seite: `Crash` (Error Boundary um `App`, zeigt `OpenError`) für
  Fehler beim Zeichnen, ein `error`-Listener im `<head>` für alles davor
  (Skriptfehler, CDN weg). ESLint `no-use-before-define` mit `variables: false`
  sieht nur denselben Gültigkeitsbereich, keine Closures, die beim Zeichnen
  laufen. Vorübersetzen (0.04 s) und Tailwind vorab bauen (0.01 s) brächten
  noch mehr, wären aber ein Build-Schritt.
- **CDN-Adressen mit fester Version** (`react@18.3.1`, `cdn.tailwindcss.com/3.4.17`):
  `react@18` leitet per 302 weiter und das ist nur 60 s gecacht.
- **Listen memoisiert:** `SetRow` (Übersicht), `WordCard` (Editor) und
  `WordList` (Set-Seite) laufen über `memoLang` — `React.memo`, das die
  Sprache als Prop mitgibt, sonst zeichnete ein Sprachwechsel die Texte nicht
  neu (`t()` liest `currentLang`). Neue memo-Komponenten immer darüber.
  Handlungen kommen als stabile Objekte (`acts`-Ref bzw. `ops` aus
  `useState`, nur Setter/Updater); die Wortkarten tragen einen festen
  Schlüssel `_k` (nur im Editor). Der Kasten «Voci-Set erstellen» ist eine
  eigene Komponente (`CreateBox`) mit eigenem Zustand fürs Einfügefeld.
  Vorher zeichnete jedes Zeichen die ganze Liste bzw. alle Wortkarten neu
  (bei 200 Sets/400 Wörtern 30- bis 170-mal mehr Elemente).
- **`content-visibility: auto`** auf `.liste-zeile`, `.wortkarte`, `.wortliste > li`:
  nach den Memos war Paint der Rest (6× Ordner klappen: 612 → 17 ms Paint).
  Die Ersatzhöhe (`contain-intrinsic-block-size`) zählt ohne Polster und
  Rand, gemessen für Computer und Handy (leere Wortkarte 510/680 px; kommt
  ein Feld dazu, neu messen). Was über den Rand ragt, schneidet
  die Regel ab — Texte darin brechen um (`break-words`).
- **`findWord` (`splitSentence`)** baut pro Wort nur die Alternation ohne
  `\p{L}`; Wortgrenze (`letterBefore`) und Endung prüfen zwei feste Ausdrücke,
  Zeichen ausserhalb der Grundebene zählen zwei Stellen (sonst lief die Suche
  hinter einem Emoji endlos). Ein Ausdruck mit `\p{L}` pro Satz neu gebaut
  kostete die Set-Seite eines Sets mit 400 Wörtern über eine Sekunde.
  `gapFor` merkt sein Ergebnis pro Wort (`WeakMap`, Wörter werden nur
  ersetzt): der Lückentext fragt bei jedem Tastendruck in «von/bis» alle gewählten Wörter.
  `NO_PROGRESS` (statt `|| {}`) hält `prog` stabil, wenn der Trainer neu zeichnet.
- **Rückfragen über `useAsk`** (wie `useToast`, auf jeder Seite): sie stehen
  an, statt sich zu überschreiben — beim Import mehrerer Dateien kam sonst
  nur das letzte «ersetzen?», die anderen Dateien still gar nicht.

Die Übersicht ist gebaut wie in MyMemory (dort schon nach dem Designsystem):
Markenzug statt Kopfleiste, die Abschnitte auf Karten mit kleinem Kopf
(`kopf`), darin die **kompakte Liste** (`liste-zeile`/`liste-name`/
`liste-zahl`/`liste-ordner` in `SetRow`/`folderBox`): Titel in fester Spalte mit
der Wortzahl dahinter in einer Flucht, rechts Symbolknöpfe (`RowTool` fängt
seinen Klick selbst ab — die ganze Zeile öffnet das Set bzw. klappt den
Ordner), Ordnerinhalt an einer Linie eingerückt.

**Ein Weg zum neuen Set:** Das `+` bei «Meine Voci» und an jedem Ordner öffnet
den Kasten «Voci-Set erstellen» (`create(dir)`) mit dem Ordner vorgewählt
(`target`). Dort stehen alle Wege nebeneinander: KI-Prompt, Datei, Text
einfügen, «von Hand» (`onNew(into)` → Editor). Das `+` führte früher direkt
in den Editor, der Kasten kannte nur die Hauptebene — je nach Einstieg fehlte
die Hälfte. Text und Datei teilen sich **ein Feld** (die Textarea nimmt den Drop,
eigenes `onDrop` in `CreateBox`, sonst fiele die Datei zum Fenster-Listener
durch). Eine einzelne Datei, aufs Fenster oder ein Ordner-Feld gezogen, kommt
über `dropFiles` → `create(dir)` + `takeFile` (Ref, setzt `CreateBox`) ebenfalls
in den Kasten; mehrere gehen über `importFiles` direkt in die Sammlung. Die Titelzeile des Kastens heisst Hauptebene (setzt `target` zurück);
Umbenennen/Verschieben nimmt die Wahl mit (`followMove`), ein Import klappt
seinen Ordner auf (`openTo`), und `FolderSelect` teilt sich die Ordnerliste
mit dem Editor.
**Einfügen mit Vorschau** (ABLAGE.md): ein Feld für die ganze KI-Antwort, kein
Titelfeld. Sobald Wörter erkannt sind, zeigt `CreateBox` die Vorschau: Titel aus
`# Titel` (folgt dem Text, bis man ihn selbst ändert: `title` ist `null`, solange
er automatisch ist), Ordner (`into` oder `placeFor`), die Wörter und bis zu drei
Zeilen, die `knownLine` nicht kennt (`MyAblage.strayLines`). «In die Sammlung»
geht über `addSet` (dort «ersetzen?»); ohne Titel bekommt das Feld den Fokus statt
eines Sets «Voci». Eine einzelne Datei über den Kasten landet im Feld (sichtbar,
änderbar, ihr Name als Ersatztitel), mehrere gehen direkt in die Sammlung.

Seiten-Komponenten: `Selection` (Übersicht) · `SetEditor` · `SetPage`
(Rundeneinstellungen + Lernstand + Drucken + Teilen) · `Practice` (alle Modi ausser
Zuordnen) · `MatchRound` (Zuordnen) · `TableRound` (Tabelle) · `LoadedPart`
(lädt ein Spiel aus `spiele/`, dort `DefenseRound`, oder `PrintPage` aus `drucken.jsx`) · `Summary` · `Trainer`
(Set-Seite → Runde → Ende bzw. Drucken) · `Open` (Set aus der Route laden) · `App`.

## Datenmodell

Ein Set: `{ id, title, dir, langs: ['de','fr'], lang, subject, words: [{ a, b, s: [], h, ha, hb, all, img }] }`
— `a`/`b` die zwei Seiten, `s` Anwendungssätze, `h` Hinweis (immer sichtbar),
`ha`/`hb` Hinweis zu einer Seite (Datei `HF:`/`HA:`: bei der gefragten Seite
sofort, bei der gesuchten erst mit der Lösung), `lang` die Oberflächensprache
beim Üben, `subject` das Fach bei Fachbegriffen (s. unten). Gespeichert wird `{ sets, folders }` unter `myvoci`; Ordner sind
Pfad-Strings wie in MyKahoot/MyMemory. Jedes Wort entsteht über `cleanWord`
(feste Schlüssel-Reihenfolge, leere Felder fallen weg) — Datei, Link und
Editor liefern so dasselbe Objekt, und `keepLink` erkennt das eigene Set.

**Listen** (beide Seiten): Punkte mit `1.`/`2)`/`-`/`•` vorne stehen in `a`
bzw. `b` zeilenweise, mit `\n` und samt Zeichen (`listEntries`, `joinAnswer`)
— Anzeige mit `whitespace-pre-line` oder einzeilig über `inline`. Eine
einzelne Zeile ist nie eine Liste («1. August» bleibt stehen). `variants`
behandelt jeden Punkt wie eine Alternative, ein Punkt genügt also. `all`
(Datei `W: alle`, nur an Listen) verlangt alle Punkte der gesuchten Seite:
`task.need` in `Practice`, gewertet mit `checkAll` beim Schreiben (ein Feld pro
Punkt, die Felder als Zeilen von `input`) und bei der Handschrift (eine
Schriftzeile pro Punkt), bei Karteikarten nur als Vermerk. Im Direktlink
stehen `ha`, `hb`, `all` hinten im Wort-Array, leere Enden fallen weg — alte
Links bleiben gültig.

**Fachbegriffe** (Biologie, Geografie …): ein Set mit `langs` zweimal
derselben Sprache (`de → de`) und `Fach: Biologie` (`subject`, Datei
`Fach:`/`Subject:`, im Link als viertes Element hinten). **`F:` ist die
Erklärung, `A:` der Begriff** — der Lückentext sucht die B-Seite im Satz
(`gapFor`) und «Schreiben» in Richtung `ab` tippt so den Begriff statt einer
Definition (die Toleranz von `checkAnswer` reicht für keine ganze Definition).
`termSet` erkennt solche Sets am Fach (mit gleichen oder ohne Sprachen;
Biologie `de → la` behält die Sprachnamen, `formSet` streicht das Fach); `sideName` und der Editor sagen dann
«Erklärung»/«Begriff» statt zweimal «Deutsch», das Badge zeigt die Sprache
einmal. Eigener KI-Prompt (`KI_TERMS_DE`/`_EN`, zweiter Knopf im Kasten
«Voci-Set erstellen», `kiPrompt(terms)`); im Editor das Feld «Fach».

**Latein: Konjugation** (`conjOf`/`sideHint`, Abschnitt «Latein: Konjugation»): bei
Lateinverben steht die Konjugationsklasse automatisch bei der Lateinseite, wie
ein `HF:`/`HA:`-Hinweis (Frage sofort, Lösung erst mit ihr, Wortliste der
Set-Seite, Verteidigen über `promptHint(item, set)`). Nichts in der Datei:
`laConj` liest den Infinitiv (auch aus Stammformen mit Kommas), -āre/-ēre/-īre,
-ere konsonantisch bzw. gemischt (erste Person auf -iō oder `LA_MIXED`),
Deponentien, `LA_IRREGULAR` (esse, īre, ferre … samt Komposita). Ohne Längen
ist -ere zweideutig: nur wenn das Set sonst Längen setzt (`usesMacrons`) oder
die erste Person dasteht. Ein Artikel auf der anderen Seite (das Meer — mare)
oder ein Hinweis mit der Klasse («a-Konj.», nicht «ut + Konj.») schaltet es
ab. Nicht bei Wortformen. Alles, was eine Seite an Hinweisen zeigt, läuft über
`sideHint`; das Ergebnis ist pro Set und Wort gemerkt (`conjCache`), die
Beschriftung kommt aus `I18N` (`conj_a` …).

**Bilder** (`img` am Wort, Abschnitt «Bilder»): nur eine **Adresse**
(Datei `![](https://…)` als eigene Zeile im Wort, im Link hinten im
Wort-Array), keine Datei — so geht das Bild in Link und QR-Code mit und der
Browser-Speicher bleibt klein. Eigene Bilddateien (Stufe 2) bräuchten
IndexedDB, eine ZIP-Sicherung und Änderungen an `my-ablage.js` in MySuite,
und ein Link trüge sie trotzdem nicht. Nur https (`cleanImg`, sonst fällt
das Bild still weg; der Editor warnt). Gelesen bis zur **letzten** Klammer
(Wikimedia-Namen tragen welche). Den Ordner des Fachs sucht
`resolveFolderPath` aus dem Modul, wie beim Anlegen. Eine Dateiseite von Commons/Wikipedia
(`/wiki/File:…`, `Datei:`) macht `imgSrc` zur Bildadresse
(`Special:FilePath/…?width=800`) — die Seite zu kopieren genügt.
`WordImage` zeigt das Bild auf weissem Grund (Zeichnungen sind oft
durchsichtig), lädt es nicht, steht beim Üben nichts da, im Editor
«Bild lädt nicht» (`note`). Gezeigt über der Frage in `Practice` (alle Modi
dort, beide Richtungen), das nächste lädt vor; klein in der Wortliste der
Set-Seite und neben dem Feld im Editor. Nicht in Zuordnen, Verteidigen, beim Drucken und
Wortformen. Der KI-Prompt für Fachbegriffe verlangt Bilder nur auf Wunsch,
nur nachgeschlagene Commons-Seiten — erfundene Adressen sind die Gefahr.
Ein Bild ohne brauchbare Adresse meldet die Vorschau als unverstanden
(`knownLine`), sonst fiele es still weg. Bewusst offen: ein Link lässt das
Gerät Bilder von beliebigen https-Servern laden (die Lehrperson teilt ihre
eigenen Sets; eine Liste erlaubter Server schlösse andere Quellen aus).
`WordImage` trägt `key={url}` am `<img>`: ein wiederverwendetes Element
zeigte beim Weiterschalten das alte Bild, bis das neue geladen war.
Vorschaubilder fragen Commons nur klein an (`imgSrc(url, width)`), das
Vorladen geht über `preloadImg` (dieselbe Adresse wie die Karte). Im Editor
erscheint die Vorschau erst nach Einfügen oder Verlassen des Felds — beim
Tippen fragte sonst jede halbe Adresse einen Server an.

**Formen** (`f` am Wort, Abschnitt «Formen»): eine Tabelle mit höchstens
zwei Achsen, `{ r, c, t }` = Zeilen-, Spaltenbeschriftungen, Zellen. Datei:
`Zeilen:`/`Spalten:` (vor einem `F:` für alle folgenden, danach nur für
dieses Wort) und `T: amo | amavi` pro Zeile, `–` = gibt es nicht. Die Tabelle
gehört zu der Seite, mit deren Grundform die Formen anfangen (`formSide`:
amare/amo, der Hund/des Hundes — so stimmt auch `fr → de`), erst ohne Befund
zur Fremdsprache. Geübt wird über `formSet`: jede Zelle
wird ein eigenes Wort («manger · nous · présent» → «mangeons», `src` = Index
des Worts), beide Sprachen sind die Fremdsprache. Darum laufen **alle Modi**
auf Formen, ohne dass `Practice` davon weiss — die Set-Seite rechnet mit
`pool`, der Trainer mit `roundSet`, `opts.forms` (Link `&forms=1`) schaltet
um. Die Wahl «Wörter · Wortformen» steht bei jedem Set; ohne Tabellen ist
«Wortformen (0)» ausgegraut, darunter steht, wie man Tabellen ergänzt
(`formsNone`, bei Beispielen ohne Editor `formsNoneDemo`) — sonst fand
niemand die Funktion. Ein Tipp auf «Wörter» merkt dort nichts, sonst
verlöre das nächste Set mit Tabellen die Wahl «Wortformen». Bei Formen
prüft `checkAnswer` mit `forms`: keine Tippfehler- und keine
Artikel-Toleranz («amat»/«amant», «dem»/«des» sind Grammatik, kein
Vertipper). In der Oberfläche heisst es **«Wortformen»** («Formen» allein
klang nach Formular). Zwei Modi gibt es nur dort (`FORM_MODES`, Kacheln
sonst ausgeblendet): **Bestimmen** (`parse`, in `Practice`: Form gegeben,
Zeile/Spalte wählen, jede Lesart zählt, `selectWords` fragt jede Form nur
einmal) und **Tabelle** (`table`, eigene Komponente `TableRound`: die
gewählten Formen sind leer, die übrigen stehen da). Dafür tragen die
Form-Wörter `tab` (Tabelle mit fertigen Beschriftungen) und `ri`/`ci`.
Im Editor ist die Tabelle ein Textfeld in Dateischreibweise
(`formText`/`parseTable`), `formIssues` meldet live, was nicht passt. Die
Schlüsselwörter stehen an **einer** Stelle (`TABLE_KEY`/`TABLE_WORD`, gelesen über
`readTableLine` in `parseFA`, `parseTable` und `formIssues`, geschrieben über
`tableWord`) — vorher lasen Editor und Warnung verschieden, und eine
eingefügte `F:`-Zeile verwarf beim Speichern still die ganze Tabelle.
«Dieselbe Form» (einmal fragen, Lesarten finden) ist `formKey`. Ob die
Richtung feststeht, entscheidet `fixedDir` (richtungslose Modi und alle
Wortformen) für Runde und Set-Seite. **Ein Link trägt `forms` immer, auch
als 0** — sonst lief eine Wörter-Übung beim
Empfänger als Wortformen, wenn der dort zuletzt Wortformen gewählt hatte.
Hören zeigt bei Wortformen die Frage (`task.prompt`): mange/manges/mangent
klingen gleich.

**Dateiformat** bleibt kompatibel zu MyMemory/MyTafelfussball (`F:`/`A:`/`---`);
`S:`, `H:`, `HF:`, `HA:`, `W:`, `Zeilen:`/`Spalten:`/`T:`, `![](…)`, `Sprachen: de → fr` und `Fach:` sind Zusätze, die die
anderen Apps überlesen. Eine Liste schreibt `toFile` auf **eine** Zeile, Punkte
mit ` | ` getrennt (`A: 1. petere | 2. appetere`): MyMemory liest nur die erste
`A:`-Zeile und sähe sonst nur den ersten Punkt; für `F:` ginge es ohnehin nicht
anders, ein neues `F:` beginnt ein neues Wort. Gelesen werden auch mehrere
`A:`-Zeilen mit Zeichen. `|` trennt nur, wenn Listenzeichen drinstehen.
`Sprache:` (Einzahl) ist wie dort die Oberflächensprache — nicht verwechseln.

**Gemeinsamer Code** (seit 2026-10-21): Namen (`plainName`, `safeName`,
`safeDir`), Ordnerpfade, Ort (`setPlace`/`samePlace`, ohne Gross/Klein),
`sameSlot`, `readDir`/`mirrorDir`/`fromDisk`, ZIP, Download und die
Link-Kodierung (`packLink`/`unpackLink`) kommen aus `design/js/my-ablage.js`,
Regeln in `design/ABLAGE.md` — beides aus `~/MySuite` (`sync.sh voci`), nie hier
ändern. Hier steht nur das Set-Format dafür (`ablage = MyAblage.sammlung({ items:
'words', … })`) und was React braucht (`mirrored`, `enqueue`, `commit`). Auch aus dem
Modul: Ordner-Aktionen samt Wächtern (`newFolderPath`, `renameFolderTarget`,
`moveFolderTarget`: Vorgabe unverändert tut nichts, belegtes Ziel = `false`),
`prepareSave` (neue id, Datei zieht beim Umbenennen mit), `resolveSlots` beim Laden
welche Sets `mirrorDir` geschrieben hat (`fromDisk(…, handle)`, `forget` beim Trennen),
`lateChanges` und das Einlesen der Sicherung (`restoreBackup`: ergänzt nur, der
Lernstand zieht über `idMap` mit; die App lässt vorher nur brauchbare Wörter durch). Die
Begründungen unten gelten weiter, der Code dazu steht jetzt dort.

**Ordner auf der Platte** (wie `quizzes/` in MyKahoot, Abschnitt «Ordner auf
der Platte»): In Chrome/Edge am Computer öffnet die File System Access API
einen Ordner; die Sets liegen dort als `.txt`, Unterordner = Ordner. Der
Handle steckt in IndexedDB (`myvoci` → `kv` → `dir`), localStorage bleibt
Zwischenspeicher. `readDir` liest alles, `fromDisk` hängt die ids per
Ordner+Titel um (daran hängt der Lernstand) und liefert `onDisk` mit,
`mirrorDir` schreibt nur die Differenz (Diff über die id, Vergleich von Pfad
und Dateiinhalt). Beim Verbinden (`keepLocal`) bleiben Sets, die nur im
Browser liegen, und wandern in den Ordner; beim Start und beim Fenster-Fokus
gilt der Ordner allein. Ausnahme: Was im Browser geändert wurde, bevor der Ordner
freigegeben war oder nachdem das Schreiben scheiterte, trägt `takeDisk` zuerst nach
(`lateChanges`, darum steht `mirrored` schon ab dem Start). Hat sich die Datei
inzwischen auch geändert, gilt der Ordner. `file` am Set merkt den echten Dateinamen, damit eine
von Hand angelegte `Fremd.txt` nach einer Umbenennung nicht als Waise
liegen bleibt. Safari/iPad: kein Ordner, dort bleibt die Sicherung als Datei.

**Lernstand** getrennt davon unter `myvoci_progress`:
`{ <setKey>: { <wordKey>: { ok, bad, box, last, lastOk } } }`. `setKey` ist die
id (eigene Sets) oder `demo:<id>` (Beispiele). `wordKey` ist `ab`.
Steckt **nie** im Link. `box` ist die **Stufe** 1–5 (in der Oberfläche nie
«Fach»): nicht gewusst · unsicher · kommt langsam · fast sicher · sitzt, davor
«neu». Richtig = eine höher, ein neues Wort gleich auf 2 (sonst hiesse «nicht
gewusst» nichts); falsch = zwei zurück, mindestens 1 (auf «sitzt» ist ein
Fehler meist ein Ausrutscher). **Keine Tage**: niemand übt regelmässig, an
einem Abend darf alles auf «sitzt» kommen; wer lange weg war, setzt zurück.
Auswahl beim Üben: `sel` = alle · `stage` (bis `upTo` 1–4, «neu» immer
dabei, `stageOf`) · `wrong` (zuletzt falsch), dazu unabhängig der Schalter
`range` (von/bis, leer = Anfang/Ende) — so geht auch «1–20, bis kommt
langsam». Kein Schieber: vier Werte, auf dem Handy nicht beschriftbar. Die
Zahlen daneben zählt `selectWords` selbst, sonst wichen sie beim Lückentext
und beim Bestimmen vom Startknopf ab. `normSel` (über `normOpts`, das auch das Tempo prüft) übersetzt alte Wahlen
(`sel=due` → bis «fast sicher», `sel=range` → Schalter), gespeichert wie im
Link. **Ein Übungs-Link legt die ganze Übung fest** (`startOpts`: trägt er
`sel`, baut er auf `DEFAULT_OPTS` statt auf der gespeicherten Wahl auf) —
sonst schnitt der gespeicherte Bereich des Empfängers eine geteilte Übung
still zu, auch bei alten Links, die `range` nicht kennen. `upgradeRec` hebt alte
Einträge nie falsch beantworteter Wörter eine Stufe an (früher Stufe k nach
k richtigen, heute k + 1); neue Einträge treffen die Bedingung nie.

**Geteilte Links bleiben** (`keepLink` in `App`): ein `#v=`-Link (Direktlink
und QR-Code sind dieselbe Adresse) wird beim Öffnen übernommen wie ein Import
und als eigenes Set unter `#local=<id>` geöffnet, die Optionen des Links
(`&mode=…&go=1`) bleiben dran. Gleicher Ort (Wurzel + Titel) = dasselbe Set,
ein korrigierter Link ersetzt es also; liegt das Set unverändert schon
irgendwo (die Lehrperson öffnet den eigenen Link), wird das geöffnet, ohne
Zweitkopie. Ein alter Lernstand unter `link:<titel>` wandert auf die id.

## Korrektur (`checkAnswer`) — kein Modell, nur Regeln

Abgestuft: normalisieren (Apostrophe, ß/ss, Satzzeichen) → Alternativen mit `/`
→ Klammern `(la) maison` optional → Gross/klein → Akzente → Artikel
(`ARTICLES` pro Sprache) → ein Tippfehler (Levenshtein ≤ 1 ab vier Zeichen).
Drei Stufen: `strict` / `normal` / `loose`. Ergebnis
`{ status: right|almost|wrong, solution, note }`; `almost` gilt als gewusst.
`charDiff` zeigt die Abweichung buchstabenweise.

Die reine Logik lässt sich ohne Browser testen: Abschnitte aus der Datei
schneiden und mit `node` prüfen (so entstanden die 26 Fälle in Phase 2).

## Handschrift-Erkennung (MyScript, optional)

Mit zwei Schlüsseln aus developer.myscript.com (`myvoci_myscript` im
localStorage, in MyPath pro Karte dort, Eingabe in den Einstellungen jeder Seite, von der aus geübt wird —
`MyScriptKeys`; «Auf ein anderes Gerät bringen» zeigt einen QR-Code/Link
`#k=…`, der nur die Schlüssel trägt: `takeKeysFromHash` speichert sie beim
Laden und streicht den Teil sofort aus der Adresse, `keysArrived` löst die
einmalige Meldung in der Übersicht aus — Familien-Geräte, nie der Set-Link)
erkennt die Eingabe «Handschrift, automatisch geprüft» (Modus `ink`) das
Geschriebene: `InkPad` lädt
`iink-ts` erst bei Bedarf per CDN (`loadScript`), Variante `INK_V2`, Sprache aus
`IINK_LANG`. Erkannt wird **nur auf Verlangen** (`exportContent: 'DEMAND'`):
«Prüfen» holt per `export()` den Text und wertet ihn wie eine Eingabe
(`checkInk` → `settle`). Ohne Schlüssel oder bei einer Sprache ohne Paket
ist `ink` in der Moduswahl ausgegraut (`modeOff`, `canInk`); ein gemerktes
oder verlinktes `ink` fällt dann auf `pen` zurück. Scheitert Laden/Anmelden
mitten in der Runde (`inkFail`), bleibt die Fläche ohne Erkennung
(`Sketch`). `pen` («selbst bewerten») erkennt nie, auch mit Schlüsseln —
kostet also kein Kontingent. Beide Wege teilen **einen** Zweig in `Practice`:
«Aufdecken» mit Selbstbewertung gibt es immer, «Prüfen» kommt nur dazu — sonst
käme niemand an einem Wort vorbei, das er nicht weiss, und ein falsch gelesenes
Wort liesse sich nicht richtigstellen.

Stift/Radierer (`padTool` in `Practice`, Werte wie bei iink `write`/`erase`,
über `clearPad` bei jedem Wort und beim Leeren zurück auf Stift) gilt für
beide Flächen: `Sketch` radiert mit `destination-out` (die Grundlinie ist
CSS-Hintergrund und bleibt), `InkPad` schaltet das Werkzeug von iink um
(`pad.tool`, nimmt ganze Striche weg) — auch nach dem Laden, falls vorher
umgeschaltet wurde.

**Breit** (Knopf ↔ in der Kopfzeile von `PracticeFrame`, für alle Runden):
die Spalte nimmt die Fensterbreite (bis 110rem) statt `COLUMN`, und die
Schreibfläche wächst auf `max(14rem, 42vh)` — über `.breit .pad` im
`<style type="text/tailwindcss">`: zwei Klassen wiegen mehr als das einfache
`h-56` von `PAD_FRAME`. Gemerkt pro Gerät (`myvoci_breit`, über
`readLocal`/`writeLocal`), nie im Link. Beim Umschalten braucht es nichts
weiter: `Sketch` und iink beobachten ihre Fläche selbst (`ResizeObserver`,
iink mit 150 ms Verzögerung) und ziehen nach — ein künstliches
`window`-`resize` bringt nichts, iink hört nicht darauf. (Beim Testen im
Automations-Browser ist der Tab «hidden»: dort feuert kein
`ResizeObserver`, die Fläche bleibt scheinbar stehen — ein Bild erzwingen.)
Ab 1360 px hält die Kopfzeile rechts Platz fürs fest angedockte
Einstellungs-Kästchen. Daneben bleibt «Vollbild» (Browser-Leisten weg; auf dem
iPhone nicht verfügbar).

## Anleitung (`Help`, `?`-Knopf oben)

Die langen Erklärtexte stehen **an einer Stelle**: ein Modal mit sieben
Abschnitten (`HELP_SECTIONS`: iPad · Handschrift-Erkennung einrichten · Ordner
auf dem Computer · Sets benennen und ablegen · Wortformen · Sets auf ein
anderes Gerät bringen · Codes scannen), Titel und Schritte je über eine Tabelle auf
I18N-Schlüssel (`HELP_TITLE`/`HELP_STEPS`). Vorher lagen sie verstreut in den
Einstellungen (`myscriptHint`, `dirHint` — beide zu `…Short` gekürzt) und im
Kasten «Üben auf dem iPad» zuunterst in der Übersicht, den es nicht mehr gibt.
In den Einstellungen bleiben die Bedienelemente plus eine Zeile mit `HelpLink`
in den passenden Abschnitt (`only`).

`only` ist kein Luxus: die Schlüsselfelder (`MyScriptKeys`) stehen auf **jeder**
Seite, von der aus geübt wird — wer über einen geteilten Link kommt, sieht die
Übersicht mit dem `?`-Knopf nie. Darum hält `MyScriptKeys` seinen eigenen
`Help only="ink"`.

`Modal` nimmt neu `wide` und begrenzt für alle die Höhe (`max-h-[85vh]`,
scrollend) — die Anleitung ist länger als ein iPhone hoch, und der Scanner
passte dort auch schon knapp nicht.

## QR-Code in der App scannen (`Scanner`)

Der Knopf trägt einen **Sucher-Rahmen** (`ScanIcon`), keine Kamera: er nimmt
einen Code auf — gescannt *oder* eingefügt, und eine Kamera verspräche ein Foto.
`QrIcon` bleibt fürs Zeigen eines Codes.

Ein mit der Kamera-App gescannter Code öffnet auf dem iPad **immer Safari**;
die Home-Screen-Webapp hat einen eigenen Speicher und bekäme so weder Set noch
Schlüssel. Darum liest die App den Code selbst: Kamera-Knopf in der Übersicht
(immer da), `getUserMedia` mit Rückkamera und Wunschgrösse 1280×720 (sonst
liefert das iPad 640×480), Bild für Bild nur das mittlere Quadrat, das die
Vorschau zeigt (`object-cover`), auf höchstens 1024 px — hochkant wie quer
gleich viel Arbeit; braucht ein Bild länger, wartet der nächste Blick doppelt
so lang — durch **jsQR** (jsdelivr, bei Bedarf über `loadScript`; die cdnjs-URL gibt es nicht).
`scanned` deutet den Text: nur das Fragment zählt (die Adresse davor darf
localhost oder Pages sein), zerlegt wird es mit `hashParts`, das dafür auch
einen fremden Hash annimmt. Zurück kommen `keyPart` (`k=`) und die Route samt
Optionen — geprüft gegen `ROUTE_KEYS`/`isRoutePart`, dieselbe Stelle, aus der
`getRoute` liest. Unter dem Kamerabild nimmt ein Feld denselben Link auch
**eingefügt** an (Handoff: am Mac kopiert, auf dem iPad in der Zwischenablage)
— die Home-Screen-Webapp hat keine Adresszeile, sonst käme dort kein Link
hinein. `onCode` in `Selection`: Schlüssel über `takeKeys`
speichern, Set über `location.hash` öffnen — danach läuft alles wie bei einem
geöffneten Link (`keepLink`). Bibliothek und Kamera melden getrennt
(`scanNoLib` / `scanNoCam`). Die Kamera-Freigabe in der Home-Screen-App wurde
noch nicht auf dem iPad geprüft.

Stolpersteine hier: **Der Knopf hängt nicht an `scanSupported`.** Ohne
Kamera-API (jeder unsichere Origin, also auch `http://192.168.x.x:8000` beim
Testen im LAN) verschwand sonst mit dem Kamerabild auch das Einfügen — das
einzige, was dort noch ginge. **`scanned` prüft die Route gegen `ROUTE_KEYS`**,
sonst gilt jeder Anker-Link (`#section`) als MyVoci-Code und der Scanner tut
danach still gar nichts. **Nach dem Nachladen wird `stop` geprüft**, bevor die
Kamera gefragt wird: 257 KB dauern, und wer in der Zeit schliesst, bekäme sonst
den Berechtigungsdialog für ein Fenster, das nicht mehr da ist. **Schlüssel und
Route werden unabhängig behandelt** — ein kaputter Schlüsselteil verwarf sonst
das mitgelieferte Set; wird navigiert, trägt `keysArrived` die Meldung nach.

## Spiele (`spiele/`, erst bei Bedarf geladen)

Spiele stehen nicht in `index.html`, sondern je in einer eigenen Datei
(`PART`: Modus → Pfad und Version, dort steht auch das Drucken). `loadPart` holt sie über `loadOnce` (wie
`loadScript`: einmal, Ergebnis geprüft, Abbruch nach `LOAD_TIMEOUT` — WebKit
wartet sonst ewig) mit `fetch` (`no-cache`) und gibt sie an `runJsx` (unten im
Lader, dieselben Babel-Optionen wie für das App-Skript).
Das Spiel läuft **in einer eigenen Funktion** (IIFE): es sieht alles, was im
App-Skript auf oberster Ebene steht (`checkAnswer`, `buildQueue`,
`PracticeFrame`, `t` …), seine eigenen Namen bleiben drinnen — keine
Kollisionen und ein halb ausgeführtes Skript blockiert keinen zweiten
Versuch (oberste `const` blieben sonst belegt). Hinaus geht nur
`GAMES.defense = DefenseRound`; Texte hängt es an `I18N` an. **`PART.defense.api`**
(index.html) und `DefenseRound.api` müssen gleich sein: steigen, wenn sich
ändert, was ein Spiel von der App braucht (`X.api = 2;` am Zeilenanfang, `loadPart` liest es vor dem Ausführen aus dem Text). `no-cache` holt immer das neuste
Spiel, die laufende App kann älter sein (Pages cacht index.html 10 min, die
Home-Bildschirm-App lebt Tage) — bei Abweichung steht «neu laden» statt eines
Absturzes. Was die Set-Seite vor dem Laden zeigt (Kachel, `MODE_LABEL`, Zeile
«Tempo» für `PACE_MODES` mit `opts.pace`, geprüft in `normOpts`), steht in
index.html. Die Set-Seite lädt das Spiel vor, sobald es gewählt ist; der
Trainer zeigt es über `LoadedPart` (Laden in der Kopfzeile einer Runde, also
mit «Beenden»). Ein Spiel bekommt dieselben Props wie `MatchRound`, dazu
`prog`, und gibt bei `onDone` zusätzlich `game: { text, stars, of }` (die
Zeile in `Summary`) und `retry` zurück: die ganze Liste für «nochmals üben»,
auch Wörter, die erst nach der ersten Antwort schiefgingen. Der Trainer
reicht das Ergebnis einer Runde ganz an `Summary` durch.

**Verteidigen** (`spiele/verteidigen.jsx`, Tower Defense): Wörter laufen als
Gegner zur Burg, **jedes Wort ist ein Schild** (Schleim 1, Ritter 2,
Hauptmann 3, Boss bis 5; `dfPack`: Welle 1 nur 1 und 2, ab Welle 2 mit
mindestens sechs Wörtern als dritter Gegner ein Hauptmann — ein festes Muster,
die Stufe gibt nur das Tempo: ein Wort ab «kommt langsam» ist ein schneller
Pfeil). Eine getippte Übersetzung bricht den Schild, zu dem sie passt (das
Ziel zuerst, «richtig» vor «fast richtig»); ein Fehler zählt beim
**festgehaltenen** Ziel (`pin`: angetippt oder beim ersten Zeichen gemerkt) —
das Ziel jedes Bild neu zu bestimmen liess die Antwort beim Überholen eines
Pfeils ein fremdes Wort treffen. Bricht das festgehaltene Wort durch, bleibt
der Text bei ihm (durchgestrichen). Am Wellenende wird das Feld geleert.
**Kein Wort fällt ohne Antwort**: ohne Schild ist ein Gegner «entlarvt» (nimmt
dann keine Tipps mehr an — sein Trefferkreis schluckte sonst den Tipp auf
einen Gegner dahinter), erst dann schiessen Gewehr und Rakete; Überladung und
Orbitalschlag machen geschützte Gegner nur mürbe (`hurt` mit `soft`: nie unter
`DF_ANSWER_DMG`, die letzte Antwort wirft sie dann sicher um). Die **Burg**
(`DF_CASTLE`) schadet im letzten Fünftel des Wegs nach zurückgelegtem Weg,
nicht nach Zeit, und schiesst sichtbar nur, wenn sie trifft (je `shot`
Schaden ein Schuss): ein Ritter, der davor entlarvt ist, fällt so auf beiden
Karten und in jedem Tempo, Hauptmann und Boss brauchen Türme — mit Reichweite
und Schaden pro Sekunde kam der Ritter bei «schnell» trotz lauter richtiger
Antworten durch, hochkant fiel sogar der Boss. Jedes Wort wird genau einmal
gefragt — die alte Kanone (nahm einen Panzer) und der Ritter in der
Gegenrichtung fielen weg. **Bricht ein Gegner durch**, gilt nur das angezeigte
Wort als nicht gewusst; die Wörter unter den übrigen Schilden standen nie da
und kommen bloss wieder (gebucht verloren sie zwei Stufen, ohne je gefragt zu
sein). **Wiederkehr** (`comeBack`): ein falsches oder unbeantwortetes Wort
läuft `DF_RETURN_AFTER` Gegner später nochmals, immer als Schleim und ohne
Lösung (einmal pro Welle, sonst in die nächste; Zähler «↺» oben).
**Abschreiben**: `g.seen` merkt pro Wort, wann seine Lösung zuletzt zu sehen
war (Fehler, zu spät). Solange sie als eben gesehen gilt (`seenRecently`,
Lösungsdauer plus Abstand), steht sie in der Leiste, eine richtige Antwort
darauf bringt weder Münzen noch Energie noch Abschussgeld (`bounty`) und die
Wiederkehr wartet — bei kurzer Warteschlange lief sie sonst sofort los,
während die Lösung noch dastand. **Energie** (+1 pro richtige Antwort, nicht
vom Wecker — der belohnte Warten; gezeigt als Akku `DfCell`, **nie als
Blitz**: zwei Blitze nebeneinander erinnern an die SS-Runen) zündet
Frostwelle (mit Frost-Turm), Überladung (mit Rakete) und einmal pro Welle
(`perWave`) den Orbitalschlag; was jede Kraft braucht und tut, steht in
`POWERS` (`can`/`run`), `ready` prüft dazu das Gemeinsame (Spiel läuft,
Energie, Turm, Gegner da) — ohne das verschwendete ein Doppeltipp auf die
Frostwelle Energie. **Knöpfe im Spiel sperrt nur `aria-disabled`, nie
`disabled`** (Stil in index.html neben `.knopf:disabled`): an einem gesperrten
Knopf kommt kein `mousedown` an, der Tipp nahm dem Feld den Fokus und hielt das
Spiel an; `tap` holt den Fokus ausserdem zurück. Türme: Gewehr, Rakete, Frost,
Leuchtturm (`dfHintShape` — Stufe 1: erster Buchstabe, ab drei Buchstaben;
Stufe 2: jedes Wort mit seinem ersten Buchstaben, sonst «·», dazu der letzte,
wenn das letzte Wort mindestens vier hat — `m····n`, `p···· d· t···e` —, nie
mehr als die Hälfte: «to go» zeigte sonst «go» ganz); in der Pause ein Tipp
auf einen Turm: ausbauen, umbauen, verkaufen, alles über `trade` (Preis aus
`priceOf`: Bauen und Umbauen rechnen die Rücknahme `DF_SELL` ein). Was jede
Welle frisch beginnt, steht in `dfWaveState`. Am Ende ein Boss aus den
letzten Fehlern (Fehler neu einreihen: `Map.set` behielte die Stelle des
ersten); bricht er durch, heisst es «Der Boss entkam.» mit höchstens einem
Stern (`bossOut`). Die Pause zeigt die kommenden Wörter samt Lösung, eine
falsche Antwort die ganze Lösung über dem Eingabefeld. Gewertet mit
`checkAnswer` (`otherSolutions`, Toleranz wie beim Schreiben), für den
Lernstand zählt die erste Antwort pro Wort. Tempo `ruhig` hält an, solange
getippt wird — nur mit geschützten Gegnern auf dem Feld, sonst käme nie
einer. **Gespielt wird nur, solange das Eingabefeld den Fokus hat**
(`document.hasFocus()` und `activeElement`): Rückfrage, Einstellungen,
Anleitung, geschlossene Tastatur oder ein anderes Fenster halten das Spiel
an, ein Hinweis sagt «tippe ins Feld». Münzen und Energie gelten nur in der
Partie, Eingabe nur getippt.

**Effekte** (`DF_CSS`, vom Spiel selbst als `<style id="df-css">` gesetzt):
nur CSS-Keyframes auf `transform`/`opacity`. Ein Effekt ist ein Eintrag in
`g.fx` mit eigener id; die Dauer steht an einer Stelle (`DF_FX`, für CSS und
Ablauf, die Klassen dazu in `DF_FX_ANIM`) und läuft in **Spielzeit**
`g.time`, die mit `.df-halt` stillsteht — nach Wanduhr verschwanden Effekte
nach einer Pause, während das Spiel noch nachholte. Gezeichnet in einer
eigenen Ebene (`DfFx`) ohne Zeiger-Ereignisse: ein Schuss alle 0.35 s
zeichnet so nur sie neu statt aller Gegner. Ausserdem schluckte das Banner
«Welle geschafft» sonst die Tipps auf die Plätze. Das Beben des Orbitalschlags ist
ein gewöhnlicher Effekt, seine Klasse sitzt an einem `<g>` um den Inhalt. Die
Frost-Restzeit kommt aus dem Spielstand (`g.frozen`), nicht aus einem Effekt.
Einblendungen am Gegner (entlarvt, Eis, Lösung, Fehler-Ruckeln über
`key={e.misses}`) laufen beim Einhängen einmal ab und **ohne `both`**: eine
gefüllte Animation auf einer wandernden Gruppe liess Chrome in jedem Bild neu
malen. Endlos laufen nur Überladung, Frost-Aura und Leuchtturm-Kegel, die
beiden grossen in Stufen (`steps`), sonst malte WebKit dafür 60-mal pro
Sekunde neu. Mit `prefers-reduced-motion` blenden die Effekte nur aus
(Flächen sanfter, `df-soft`), Einblendungen und Beben fallen weg.

Technik: Spielstand in einer Ref; die Schleife ruft immer den `step` des
letzten Renderns (`stepRef`). Runde, Feld und Effekte zeichnen über
`useDfRedraw` nur neu, wenn sich ihre Signatur geändert hat (`act.hud`, `look`,
Effekt-ids) — `step` vergleicht in jedem Bild, keine Merker, die eine Stelle
vergessen kann. Was beim Laufen wandert — Lage der Gegner, Lebensbalken,
Einrücken der Beschriftungen am Rand, Frost-Restzeit —, setzt `act.frame`
direkt (`put`, nur bei Änderung): gemessen zwei Drittel weniger Rechenzeit, und
am Kartenrand zeichnete React sonst in jedem Bild das ganze Feld neu.
Gezeichnet wird in fester Reihenfolge, der älteste Gegner zuoberst: nach dem
Weg sortiert verschob React beim Überholen den Knoten und alle Animationen
darin starteten neu. Die Turmliste entsteht einmal pro Rendern (`towerList`),
der Leuchtturm-Hinweis einmal pro Gegner, Schild und Stufe. Weg, Burg und
Plätze sind memoisiert. Gegner laufen auf einem Anteil 0…1 des Wegs, Türme auf
Platznummern — so wechselt die Karte (`DF_MAPS`: quer, hochkant unter 640 px,
je eine Schlange mit sieben Plätzen, die gleich nummeriert sind) beim Drehen
mitten im Spiel. Der Weg beginnt innerhalb der Karte und Beschriftungen
rücken am Rand ein, waagrecht (`inside`) wie senkrecht (`rows`: passen die
Zeilen unter dem Gegner nicht mehr in die Karte, stapeln sie sich über dem
Wort; oben rückt der Block herein) — die Schildringe (`dfRing`) schoben sonst
das Wort des Bosses auf der obersten Bahn ganz hinaus und Lösung samt
Leuchtturm unter die Karte. Die Feldhöhe ist Fensterhöhe (`visualViewport`
mal `scale`) minus gemessene Anzeige und Eingabekarte (die Kopfzeile darf beim
Tippen wegscrollen); Schrift nie unter `DF_MIN_PX`. **Fokus**: Feld und Knöpfe
verhindern `mousedown`, «Los» zeichnet per `flushSync` und fokussiert noch im
Tipp — iOS öffnet die Tastatur nur dann und ein Knopf nahm dem Feld sonst nach
jedem Schuss die Tastatur. Zeitpunkte statt Zähler (`revealUntil`, `cds`,
`hits`), nur `g.next` zählt herunter, weil es bei Frost und «ruhig»
stillsteht. Zeitgeber über `later` (beim Verlassen gelöscht wie in MatchRound).

## Drucken (`drucken.jsx`, seit 2026-12-30)

Knopf «Blatt einrichten» auf der Set-Seite → `PrintPage` (Stufe `print` im
Trainer), geladen wie ein Spiel über `LoadedPart` (`PART.print.api` und
`PrintPage.api` müssen gleich sein). Gedruckt wird die Auswahl der Set-Seite ohne
die Eigenheiten des Modus (`pickWords`; `selectWords` liesse bei Lückentext und
Bestimmen Wörter weg).
Vier Blattarten: **Spickzettel** (1–3 Paare nebeneinander) · **Üben** (2/4/6
Spalten; vorgegeben Seite A, B oder gemischt; «Lösungen zum Umklappen» nur mit
2 Spalten, dann auch ohne Schreiblinien; sonst Lösungsblatt und Testkopf) ·
**Lückentext** (`gapFor`) · **Kärtchen** (2–4 pro Reihe, beidseitig). Bei
Wortformen drucken Spickzettel und Üben ganze Tabellen (`PrTable`, leer sind nur
die gewählten Formen). Die Wahl liegt unter `myvoci_druck`.

- **Link `print=1`** (Druckknopf pro Set in MyPath): Der Trainer beginnt mit der
  Druckseite, `print` geht `go` vor, «Zum Set» führt auf die Set-Seite. Ohne `sel`
  im Link gilt das ganze Set (`WHOLE_SET` in `startOpts`), nicht die gemerkte Auswahl;
  ein Übungs-Link druckt seine. Ist nichts gewählt, steht die Set-Seite da.
- **Die Seiten teilt MyVoci selbst ein** (`PrFlow`: Blöcke unsichtbar messen,
  `prPages` verteilt sie, das letzte Blatt ausgeglichen), nicht der Browser:
  Die Vorschau zeigt so genau das Ergebnis, der Falz läuft übers ganze Blatt.
  Nach dem Laden der Schriften wird einmal neu gemessen (`usePrFonts`), während des
  Druckens nie: Die Messkopie ist dann `display: none`, alles fiele auf ein Blatt.
- **Nie auf `document.fonts.ready` warten und neu zeichnen:** In Safari bis etwa
  26.1 bleibt es erfüllt, während wieder eine Schrift lädt, das dreht sich endlos
  und die Seite steht still. `document.fonts.load()` pro Schnitt (`PR_FONTS`, ein
  neuer Schnitt auf den Blättern gehört dort hinein).
- **Wiederkehrende Linien sind Pseudo-Elemente** ohne Platz im Layout: Ein Rahmen
  von `.2mm` misst bei 2× 0.5 px und druckt 1 px, der Druck rutschte bis 11 mm.
- **Mischung** (`prMix`): aus den Wörtern und einer Nummer pro Set (`seeds`), nicht
  zufällig: Ein später gedrucktes Lösungsblatt passt noch (gleiche Auswahl).
- **Formentabellen:** `prTabFit` wählt Spalten und Schrift so, dass kein Wort in der
  Form umbricht, über `PR_ROWS` Zeilen kommen sie in Stücken mit Kopf.
- Mit Testkopf sind die Hinweise aus (eigener Wert `headHints`), «Alle N Punkte
  nötig» steht immer.
- **Verborgen geladen** (Fenster in MyPath zu): Beobachter statt `resize`, `shown`
  misst beim Zeigen neu.
- Klassen nie `pr-1`, `pr-2` … nennen: So heissen in Tailwind Abstände rechts, die
  Messkopie verlor damit pro Spalte Breite. Darum `pr-size1`, `pr-cards2`.
- Zeilen tragen wie eine Runde `{ word, dir }` (`promptOf`, `promptHint` …). Die
  Blätter hängen an einem `useMemo` (`paper`): Einstellungs-Kästchen und
  Fenstergrösse zeichnen sie nicht neu.
- Ein Blatt ist A4 samt Rand, 1 mm kürzer (sonst folgt gerundet ein leeres);
  `@page` hat Rand 0. Das CSS steht als `<style>` in der Seite, nicht im
  `<head>`: So gilt `@page` nur dort.
- **Rückseite der Kärtchen:** jede Reihe rückwärts, leere Plätze zählen mit
  (Wenden an der langen Kante). Schnittlinien nur vorn, hinten fielen kleine
  Verschiebungen des Druckers auf.
- Zahl der Schreiblinien aus der Länge der Lösung (`prLines`, `PR_SIZE`), höchstens
  sechs pro Antwort und nie mehr, als auf ein Blatt passen.
- **Safari vor 18.2** kennt die Ränder in `@page` nicht, es gelten jene des
  Druckers: Ist der untere viel grösser, läuft jedes Blatt über. Bewusst offen,
  `100vh` als Höhe schnitte neuere Safari-Versionen ab.
- **Home-Bildschirm-App:** `window.print` tat unter iPadOS 27.0 nichts (WebKit
  327504). Kommt kein `beforeprint`, steht ein Hinweis da (`prStuck`).
- In der **MyPath-App** (iOS) druckt `window.print` die Seite von MyPath statt
  den Rahmen (Brücke `mypathPrint`): dort ist der Knopf «Drucken» gesperrt (`noApp`).

## Modi

`MODES` = write, pen, ink, cards, choice, match, gap, listen, speak, scramble, defense, parse, table
(die letzten zwei nur mit Wortformen, s. Datenmodell).
`write`/`pen`/`ink` sind die drei Eingaben von «Schreiben» (`WRITE_INPUTS`:
Tastatur · Handschrift, selbst bewerten / automatisch geprüft): intern eigene Modi, damit Link
(`&mode=`), `modeOff` und die Listen unten nichts Neues lernen müssen; die
Set-Seite zeigt eine Kachel «Schreiben» und darunter die Zeile «Eingabe».

**Die Set-Seite** (Übungsmenü): oben die neun Modi als Kacheln (Linien-Icon
aus `MODE_ICON`, eine Zeile `…Short`; geht ein Modus nicht, steht dort der
Grund — ein Tooltip käme auf dem iPad nie an). Den Grund liefert `modeOff`
selbst (I18N-Schlüssel oder `null`), damit Sperre und Begründung nicht an zwei
Stellen entschieden werden. Fehlen dem Set die Sprachen, sagt es das
(`modeNoLangs`) statt «keine Spracherkennung» — sonst sucht man den Fehler im
Browser statt im Editor. Fehlt nur die Sprache (Latein: keine Stimme, keine
Erkennung, kein MyScript-Paket), steht «nicht für diese Sprache»
(`modeLangOff`); die Sprache wird vor den MyScript-Schlüsseln geprüft,
sonst richtete jemand MyScript ein und erführe erst danach, dass es Latein
nicht kann. Die ausgegraute Eingabe sagt den Grund statt «automatisch
geprüft» (`INPUT_OFF`), mit «Erkennung» darin — sonst stünde zweimal
«Handschrift» da und der graue Knopf läse sich, als ginge Handschrift gar
nicht. Für Latein eine deutsche oder italienische Stimme einzusetzen wurde
angehört und verworfen. Darunter eine Liste ohne Trennlinien: `OptRow` (Beschriftung
links, auf dem Handy darüber), `Seg` für kleine Wahlen, `Switch` für Ja/Nein,
kurze Erklärung nur zur aktuellen Wahl (`NOTE`). Die Eingabe trägt pro Feld
eine zweite Zeile, wer prüft (`INPUT_CHECK`) — auch die Tastatur
prüft, «mit/ohne Kontrolle» klang, als täte sie es nicht. `Choice` bleibt für die
Knopfreihen der Runde (Stift/Radierer).
`MODE_GROUP` sagt, welche Modi keinen eigenen Knopf haben (Beschriftung
`INPUT_LABEL`), `HAND_MODES` = pen, ink (Schreibfläche). Zurück zu «Schreiben» holt die
zuletzt gewählte Eingabe (`opts.input`). Alte Links mit `mode=pen` hatten mit
Schlüsseln die Erkennung und laufen jetzt ohne — bewusst so gelassen.
Daneben stehen die Listen, die entscheiden, was ein Modus kann:
`TYPED_MODES` (Eingabefeld, Toleranz, Abschreiben) · `AUTO_MODES` (der Rechner
kann selber werten — Voraussetzung für Blitzrunde und Prüfung) ·
`DIRECTIONLESS` (Lückentext, Zuordnen; dort steht die Richtung fest).
Ob ein Modus bei diesem Set geht, entscheidet **eine** Stelle (`modeOff` in
`SetPage`) — sonst laufen ausgegrauter Knopf und Rückfall auf «Schreiben»
auseinander.

Alle Modi ausser Zuordnen teilen sich `Practice`. **Was ein Modus zeigt und
verlangt, steckt in `task`** (ein `useMemo`) — dort ansetzen, nicht in `body`
verzweigen, wenn es um Inhalte geht.

## Runde fortsetzen (`myvoci_runde`, seit 2026-12-08)

Eine unterbrochene Runde (neu geladen, Fenster in MyPath geschlossen, «Beenden»)
lässt sich genau dort fortsetzen. Code im Abschnitt «Runde fortsetzen» vor «Üben»,
Test `tools/test-runde.js`.

- **Speicher:** ein Wert unter `myvoci_runde` über `readLocal`/`writeLocal`, also
  in MyPath auf dem Server (Schlüssel dort nur `/^[a-z0-9_]+$/`, höchstens 40
  Zeichen, mit `myvoci_` vorn — nie umbenennen). Eine Runde aufs Mal, die neuere
  ersetzt die alte. Weg kommt sie mit `dropLocal` (`removeItem`), nicht als `null`.
- **Wert:** `{ v: 1, at, set, print, opts, words, secs, … }` — `at` Zeit des
  letzten Schreibens, `set` der `setKey` (id bzw. `demo:<id>`), `print` der
  Fingerabdruck (`roundPrint`: Anzahl und FNV-Hash über Sprachen und Wörter),
  `opts` die Einstellungen der Runde, `words` ihre Auswahl, `secs` die Zeit bisher.
  Wörter stehen überall als Nummern (Stelle in `set.words`, bei Wortformen in
  `formSet(set).words`). Dazu je Rundenart (`roundKind`, `ROUND_CODEC`):
  `Practice` `q` (`[Wort, 1 = ba, 1 = Wiederholung]`), `pos` (erste offene Stelle),
  `log` (1/0 pro erstem Versuch; in der Prüfung `[ok, Eingabe, Lösung]`, dazu
  `leaves`/`watched`) · `MatchRound` `groups`, `g`, `right`, `matched`, `errored`,
  `log` (`[Wort, ok]`) · `TableRound` `tabs` (Reihenfolge der `src`), `g`, `log`.
  400 Wörter samt Wiederholungen sind knapp 10 kB; über `ROUND_MAX` wird nichts
  gemerkt. Getippte Antworten gehen nur in der Prüfung mit (die Tabelle am Ende
  braucht sie).
- **Geschrieben wird nur, wenn sich der Stand ändert:** beim Start und nach jeder
  Antwort (Zuordnen: jedes Paar und jeder Fehlgriff, Tabelle: jedes «Prüfen»), nie
  pro Tastendruck oder Sekunde — eingebettet geht jedes Schreiben an den Server.
  Die Runde bekommt dafür `keep(state)` vom Trainer (`packRound` → `saveRound`).
- **Gemerkt ist immer schon die nächste Stelle.** Wer unterbricht, solange die
  Rückmeldung steht, bekäme das gewertete Wort sonst nochmals, und der Lernstand
  (pro Antwort schon gespeichert) zählte doppelt. Das Wort, das gerade gefragt war,
  kommt von vorn. Zuordnen mischt und merkt die nächste Gruppe darum schon beim
  letzten Paar, nicht erst nach der halben Sekunde.
- **Gelesen** wird beim Wechsel auf die Set-Seite (`saved` im Trainer,
  `unpackRound`). Überlesen, nie gelöscht: unbekannte Fassung, älter als 14 Tage,
  anderes Set, anderer Fingerabdruck, Inhalt passt nicht zusammen. Die Runde eines
  anderen Sets bleibt liegen, bis eine neue beginnt.
- **Set-Seite:** Karte «Angefangene Runde» zuoberst mit Modus und Stelle («Schreiben
  · Frage 7 von 20»), «Runde fortsetzen» als Hauptknopf, daneben «Neue Runde» (startet
  mit der Wahl darunter, wie der Startknopf unten, der so lange sekundär ist). Nie von
  selbst: auch `go=1` zeigt zuerst das Angebot (`autoStart` in `SetPage`). Angeboten
  nur, wenn der Modus auf diesem Gerät geht (`modeOff` mit den Einstellungen der
  Runde: Stimme, Mikrofon, MyScript-Schlüssel — sie kann von einem anderen Gerät
  stammen).
- **Ende:** mit dem Ergebnis (`endRound` im Trainer) ist sie weg. War alles
  beantwortet und nur das Ergebnis fehlte, führt «fortsetzen» direkt dorthin.
- **Prüfung:** fortsetzbar, der Unterbruch zählt als einmal «Bildschirm verlassen»
  und wird beim Fortsetzen gleich gemerkt (sonst ginge ein zweiter vor der nächsten
  Antwort verloren). Sonst schreibt das Fortsetzen nichts.
- **Späte Antworten:** Kommt die Erkennung von Handschrift oder Sprache erst nach
  «Beenden» zurück, zählt sie nicht (`gone` in `Practice`) — sonst buchte sie den
  Lernstand und überschriebe die gemerkte (oder schon eine neue) Runde.
- Scheitert das Schreiben (Speicher voll), fällt die gemerkte Runde weg, statt dass
  eine ältere mit schon gezählten Wörtern stehen bleibt.
- **Nicht fortsetzbar: Verteidigen** (Echtzeit). `startRound` räumt dort die
  gemerkte Runde weg, sonst stünde sie nach dem Spiel wieder als «angefangen» da.
- Ein neuer Modus mit eigener Komponente braucht einen Eintrag in `ROUND_CODEC`
  (oder `roundKind` → `null` und damit kein Fortsetzen). Ändert sich der Wert:
  `ROUND_V` anheben, alte Runden werden dann überlesen.

## Pause aus MyPath (`paused`, `onPause`, seit 2026-12-08)

MyPath schickt `{ mypath: 1, art: 'pause' }`, solange das Fenster der App versteckt
ist, und `'weiter'` beim Zeigen. Gehört wird nur eingebettet (`window.mySpeicher`)
und nur vom Fenster darüber (`e.source === window.parent`). Dann ruht: die Zeit der
Runde (`useClock`, auch in Verteidigen), der Wecker der Blitzrunde (läuft mit der
Restzeit weiter, der Balken über `animation-play-state`), Verteidigen (`g.away`),
Vorlesen (abgebrochen, in der Pause stumm, kein Nachholen) und das Mikrofon
(`stopRec`, danach «nichts verstanden»). Nicht angefasst: eine laufende
MyScript-Anfrage (ein einzelner Abruf, keine Sitzung), die kurzen Übergänge in
Zuordnen und Verteidigen (unter 2.5 s), Toasts, der QR-Scanner (MyPath gibt dem
Rahmen keine Kamera). `PART.defense.api` ist dafür 2: das Spiel braucht `paused` und
`useClock`.

## Stolpersteine (teuer erkauft)

- **`task` hängt am Wort (`[item]`), nicht an der Warteschlange.** Die wächst
  bei jedem Fehler; sonst mischt Multiple Choice nach dem Antippen neu.
- **`finish` gibt den neuen Stand zurück.** Karteikarten, Handschrift und
  Prüfung bewerten und schalten im selben Schritt weiter — mit dem alten
  Zustand fehlte das letzte Wort in der Bilanz und die Wiederholung fiel weg.
- **Der Blitzrunden-Wecker liest aus `latest` (Ref).** Eine Closure hätte den
  Stand vom Moment des Stellens.
- **`go=1` zündet nur beim ersten Aufbau** (`goRef` im Trainer), sonst startet
  jede beendete Runde von selbst die nächste.
- **Vollbild-Aufrufe fangen das abgelehnte Promise** — das iPhone kann kein
  Element-Vollbild, und ohne echte Geste lehnt der Browser ab.
- **Spracherkennung braucht eine Zeitgrenze** (10 s): ein offener
  Mikrofon-Dialog meldet weder Ergebnis noch Fehler, der Knopf bliebe grau.
- **Der Hash trägt Route, Sprache und Optionen nebeneinander.** `OPT_KEYS` hält
  auseinander, was Route ist und was Einstellung — sonst wird `&mode=write` zur
  Route.
- **Der Lückentext braucht die Form im Satz.** `splitSentence` sucht per
  Wortstamm; wo das nicht reicht, markiert die Datei sie: `Je *vais* à l'école.`
  Gesucht wird in einer Fassung mit geraden Apostrophen (`straightQuotes`,
  zeichengleich, damit die Fundstelle auf das Original passt) und **ohne
  Lookbehind** — `(?<!…)` kennt Safari erst ab 16.4 und wirft sonst mitten im
  Aufbau der Set-Seite, ohne Error Boundary also weisse Seite.
- **Nur `/` (und die Punkte einer Liste) trennen Alternativen.** Komma und Semikolon gehören zur Wendung;
  wer daran trennt, lässt «comment ça va» als Antwort auf «Bonjour, comment ça
  va ?» durchgehen.
- **`checkAll` ordnet erst die exakten Treffer zu, dann die Tippfehler, dann
  den Rest nach Ähnlichkeit (engstes Paar zuerst).** Sonst schnappt sich
  «apetere» als Tippfehler den Punkt «petere», und das danach getippte,
  richtige «petere» geht leer aus.
- **Die Felder von «alle Punkte» leben als Zeilen in `input`, nicht in einem
  Array.** `[...xs]` macht aus einer Lücke (Feld 1 übersprungen) ein echtes
  `undefined`, und `checkAll` stürzte beim `.trim()` ab — «Prüfen» tat nichts.
- **Gewertet wird an einer Stelle (`grade`)**: Knopf, Handschrift, Bestimmen
  und Wecker. Der Wecker hatte zuvor eine eigene Kopie ohne `others`.
- **Enter zählt nur aus der Karte** (`onKeyDown` an der Karte in `Practice`, in `TableRound`
  nur aus einem Tabellenfeld). Hing der Listener an der ganzen Seite, kam
  Enter in den Schlüsselfeldern der Einstellungen oder in der Rückfrage
  «Beenden?» bubbelte hierher, prüfte die Antwort bzw. die ganze Tabelle und
  nahm dem Knopf dort seine Taste. Beim Bestimmen wählt Enter auf einem
  ungewählten Knopf diesen, geprüft wird erst mit vollständiger Wahl.
- **`checkAnswer` bekommt die übrigen Lösungen der Runde** (`others`): wer exakt
  ein anderes Wort des Sets tippt (vous/nous), hat verwechselt, nicht sich
  vertippt — sonst zählt die Ein-Zeichen-Toleranz das als gewusst.
- **Richtungslose Modi bekommen in `buildQueue` fest `dir: 'ab'`.** Sonst
  schlägt im Lückentext eine alte Richtungswahl durch, die dort gar nicht
  angeboten wird: falsche Stimme, falsche Artikel-Toleranz.
- **Der Rückfall eines Modus wird berechnet, nicht per Effekt gesetzt.**
  `SetPage` bekommt die Wahl als `wanted` vom Trainer (dort, damit sie nach Runde
  und Drucken nicht auf jene des Links zurückfällt); `opts` ist daraus abgeleitet, mit
  `MODE_FALLBACK` (`ink` → `pen`, sonst `write`), wo `modeOff` greift. Mit dem
  alten Effekt sah «Direkt starten» (`go=1`) beim ersten Aufbau noch den
  ungültigen Modus und startete nie; so kehrt auch `ink` von selbst zurück,
  sobald Schlüssel eingetragen sind. Direkt gestartet wird nur mit
  gleichwertigem Ersatz — «Schreiben» statt Lückentext wäre eine andere Übung.
- **`set_` merkt nur die eigene Wahl**, aufgesetzt auf den gespeicherten Stand.
  Merkte es das ganze Objekt, würden Prüfungsmodus und Timer eines geteilten
  Links zum Standard des fremden Geräts.
- **Der Datei-Listener am Fenster hängt nur einmal** und hielte sonst die Liste
  vom ersten Rendern fest — die Rückfrage «gibt es schon» liest deshalb aus
  einer Ref, nicht aus der Closure.
- **Prüfung meldet nur, was sie wirklich gesehen hat.** Ohne aktives Vollbild
  überwacht niemand; dann steht das auch so da, statt eines grünen «nie
  verlassen».
- **`mirrored` (Ref) ist der Stand, den der Ordner zuletzt gesehen hat.** Was
  `takeDisk` vom Ordner liest, wird darauf gesetzt statt zurückgeschrieben —
  sonst bügelte die App jede von Hand geschriebene Datei in ihr eigenes
  Format. Alle Ordner-Zugriffe laufen über **eine** Promise-Kette
  (`enqueue`): ein Nachlesen beim Fokus darf nicht in ein halb geschriebenes
  Set hineinlesen.
- **Das Sprach-Badge zeigt `DE↔FR`, nicht `DE→FR`** (`langBadge`): geübt wird
  in beide Richtungen, die Wahl trifft die Runde. Die Reihenfolge bleibt
  trotzdem sichtbar — an ihr hängt, welche Seite `a` ist. In der Datei
  (`Sprachen: de → fr`) und in der Richtungswahl der Runde (`dirAB`) steht
  weiterhin der einfache Pfeil, dort ist er eine echte Festlegung.
- **Der Ordner wird unter der Liste angeboten, nicht nur in den
  Einstellungen** (`dirOffer`, nur bei `status === 'none'`): ein einmaliger
  Einrichtungsschritt, den hinter dem Zahnrad niemand findet. Wo es nicht geht
  (iPad, Safari → `unsupported`), steht nichts.
- **Texte, die den Speicherort nennen, hängen am Ordner-Status.** Mit
  verbundenem Ordner liegen die Sets als Dateien und nur der Lernstand im
  Browser (`storedHint` / `storedHintDir` unter der Liste) — «gespeichert in
  diesem Browser» wäre dort schlicht falsch.
- **Der Titel ist nur im Ordner eindeutig, nicht in der App.** Zwei Kinder
  haben dieselben Set-Titel — das ist die Ablage-Konvention. «Dasselbe Set»
  steht deshalb an **einer** Stelle (`setPlace`/`samePlace`, Ordner + Titel);
  Editor-Prüfung, Import-Rückfrage, `importSet`, Sicherung und `fromDisk`
  fragen dort nach. Global geprüft liess sich ein Set gar nicht mehr
  speichern, und ein Import überschrieb das gleichnamige Set des anderen
  Kindes.
  Auch das Ziehen eines Sets in einen Ordner prüft das (`moveSet` gibt
  `false` zurück, die Übersicht meldet `errTitleTaken`), und Ordnernamen
  gelten ohne Gross/klein als gleich (`folderTaken`/`sameFolder`, `self` =
  der umziehende Ordner, damit «Verben» → «verben» geht) — sonst teilten
  zwei Sets eine Datei, und `mirrorDir` überschriebe die eine.
- **`disk: true` heisst «lag schon einmal im Ordner».** Daran hängt, was beim
  Nachlesen verschwindet: ein Set mit dem Merkmal, das dort fehlt, wurde im
  Finder gelöscht; eines ohne wurde bloss noch nie geschrieben und bleibt.
  Ohne diese Unterscheidung machte die Freigabe nach einem Neustart jede
  Löschung im Finder wieder rückgängig. Nur das ausdrückliche Verbinden nimmt
  mit `keepAll` alles mit (Ordnerwechsel).
- **In `fromDisk` zählt der Ort, der Titel nur als zweite Chance.** Erst
  Ordner+Titel, dann «verschoben» — und das nur für Sets, die schon einmal im
  Ordner lagen und deren Titel auf beiden Seiten genau einmal vorkommt. Sonst
  erbte die Datei des einen Kindes den Lernstand des gleichnamigen Sets des
  anderen, das damit aus der Liste fiel.
- **Beim Verbinden werden Wörter vereint, nicht ersetzt** (`mergeWords`, nur
  bei `keepAll`): sonst verschluckte eine ältere Datei die im Browser
  ergänzten Wörter. `onDisk` trägt dabei den **rohen** Dateiinhalt, sonst
  schriebe mirrorDir die Ergänzung nie in die Datei.
- **Ein Schreibweg für den Store: `commit`** (speichern, `storeRef` nachziehen,
  rendern). `updateStore` und das Nachlesen aus dem Ordner gehen beide
  darüber; sonst rechnet ein Ordner-Auftrag auf einem veralteten Stand oder
  ein Updater setzt nebenbei `mirrored` — Updater dürfen mehrfach laufen oder
  verworfen werden.
- **`wanted` (Ref) hält fest, welcher Ordner gerade gelten soll.** Ein
  Auftrag, der erst nach dem Trennen fertig wird, erkennt sich daran als
  überholt: er lässt Store und Status in Ruhe, und `enqueue` schweigt mit
  seiner Fehlermeldung, statt einen Streifen ohne Ordnernamen zu zeigen.
- **Scheitert das erste Lesen nach dem Verbinden, bleibt `joining` stehen:** Auch
  «Neu laden» liest dann mit `keepAll`, sonst fielen Sets mit `disk` aus einem
  früheren Ordner aus der Liste.
- **Ein zweiter Tab** meldet sich über `storage`: Store und Lernstand werden
  übernommen, sonst überschriebe die nächste Antwort den Lernstand des anderen. In
  den Ordner schreibt nur der Tab, der geändert hat.
- **Antworten aus dem Netz können zu spät kommen** (Handschrift, Sprache): `late()`
  in `Practice` vergleicht die Stelle beim Abschicken mit der heutigen. Sonst
  stand die Lösung schon beim nächsten Wort, das damit übersprungen war.
- **`Sketch` hört nur auf einen Zeiger** (`active`), der Stift darf ihn der Hand
  abnehmen. Sonst zieht die aufgelegte Hand Linien quer über die Fläche.
- **Der Fokus liest nach, ändert aber nichts, wenn nichts anders ist.**
  `takeDisk` vergleicht das Ergebnis mit dem Stand und ruft `commit` nur bei
  Unterschied; `setDir` behält sein Objekt. Sonst rendert jeder
  Fenster-Wechsel die Liste neu und stösst einen `mirrorDir`-Lauf an, der
  jede Datei zweimal serialisiert, um Gleichheit festzustellen.
- **`file` steht nur bei abweichendem Dateinamen am Set.** Heisst die Datei wie
  der Titel, bleibt es leer — sonst klebte der Dateiname nach dem ersten
  Einlesen fest, und ein Umbenennen in der App liesse Titel und Datei
  auseinanderlaufen. Von Hand benannte Dateien (`Fremd.txt` mit `# Von Hand`)
  behalten so trotzdem ihren Namen, statt eine zweite Datei zu bekommen.
- **Was ins Einstellungs-Panel geht, muss vor `useSettings` deklariert sein.**
  Das Panel ist ein Argument, sein JSX wird also vorher ausgewertet: eine
  später deklarierte Variable wirft dort (TDZ, weisse Seite). Als Babel noch
  nach ES5 übersetzte, war sie still `undefined` (der Haken «Beispiele
  anzeigen» blieb leer, obwohl die Beispiele standen). Gilt auch für `help` —
  der Ordner-Kasten im Panel verweist in die Anleitung.
- **Handschrift auf dem iPad: `.sketch` (`user-select: none`) auf der ganzen
  Karte, `touchstart` nativ mit `preventDefault`.** Safari deutet einen kurz
  gehaltenen Strich neben Text als Auswahl-Geste — das Wort oben wurde
  markiert, der Strich riss ab. `touch-action: none` stoppt nur das Scrollen,
  und Reacts Touch-Listener sind passiv, dort greift `preventDefault` nicht.
  Beide Flächen brauchen das, `InkPad` so gut wie `Sketch`. Scribble
  (Textfeld) bleibt davon unberührt: das ist der Modus «Schreiben».
- **Erkannt wird auf Verlangen, nicht nach jeder Pause.** `QUIET_PERIOD`
  schickt 400 ms nach jedem Absetzen des Stifts eine abrechenbare Anfrage; ein
  Wort kostete so drei bis sieben statt einer, und die 2 000 Gratis-Anfragen im
  Monat waren nach zwei Wochen weg. Mit `DEMAND` fliegt genau eine pro
  «Prüfen» — und die Vorschau «Erkannt: …» entfällt, samt dem Wettlauf
  zwischen laufender Erkennung und Knopfdruck.
- **`scored` (Ref) lässt jede Stelle der Warteschlange nur einmal zählen.**
  Die Handschrift wertet über das Netz: der Knopf bleibt währenddessen
  anklickbar, und fällt die Erkennung mitten in der Rückmeldung aus, stehen
  auf einmal die Selbstbewertungs-Knöpfe unter einem gewerteten Wort. Beides
  rief `finish` ein zweites Mal und buchte den Lernstand doppelt.
- **Gesperrt wird mit einer Ref (`inkAsking`), nicht mit einem Zustand.** Zwei
  Tipper kurz nacheinander lesen beide noch das alte `false` und schicken zwei
  kostenpflichtige Anfragen los — im Test blieb die Wertung dank `scored`
  einfach, die Anfragen wurden trotzdem verdreifacht.
- **Alle Zugriffe auf die iink-Fläche laufen über eine Kette (`inkQueue`)**,
  wie beim Ordner: `Canvas.load` ist statisch und zerstört die Vorgängerin
  selbst. Ein nebenher laufendes `destroy()` traf sonst die eben aufgebaute
  Fläche — bei Richtung «gemischt» wechselt die Sprache pro Wort, übrig blieb
  eine Fläche, die zeichnet, aber nichts mehr erkennt.
- **`loadScript` prüft, ob das Global wirklich da ist.** Ein Captive Portal
  liefert HTTP 200 mit einer Fehlerseite, `onload` feuert, und die gemerkte
  Promise stand für die ganze Sitzung auf `undefined` — kein späterer Versuch
  lud je nach. Dazu bricht `loadOnce` (darunter, auch für Spiele) nach
  `LOAD_TIMEOUT` ab: ein hängendes Netz meldet sich in WebKit nie, iink fiel
  sonst nie auf die Fläche ohne Erkennung zurück.
- **Wer nach Toleranz gewertet wird, muss sie einstellen können** (`LEVEL_MODES`):
  `checkInk` misst mit `opts.level`, die Wahl stand aber nur bei `TYPED_MODES`.
  Still galt, was zuletzt in «Schreiben» gewählt war.
- **iink bekommt ein absolut eingepasstes Wurzelelement in einem Rahmen
  fester Höhe.** Es setzt seiner Wurzel `height: 100%` und wuchs mit dem
  eigenen SVG bei jedem Rendern weiter (1 500 px und mehr).
- **Der Radierer von iink darf nicht selber zu Ende radieren.**
  `EraseManager.end` ruft `removeStrokes`, und das schickt die übrigen
  Striche an den Server — eine abrechenbare Anfrage pro Radierstrich, am
  `DEMAND` vorbei; davor steht `Iterator.toArray` (Safari erst ab 18.4).
  `InkPad` ersetzt darum `eraser.end` an der Instanz (vor dem ersten
  Umschalten, `attach` bindet es) und nimmt die Striche nur aus Modell und
  Bild. Hängt an Interna von iink-ts 4.1.0 — beim Versionswechsel prüfen;
  fehlt eine davon, lässt `InkPad` den Radierer unberührt und `onNoErase`
  blendet den Knopf aus (`noErase` in `Practice`).
  Im Browser gemessen: Schreiben und Radieren 0 Anfragen.
- **`writeLocal` meldet Fehlschläge** (`storageBroken` → Warnstreifen): ein
  stilles `catch {}` liess die App «gespeichert» sagen, während nichts ankam.

## Speicher auf dem iPad (`persistStorage`, `StorageState`)

Auf dem iPad gingen in der Home-Bildschirm-App immer mal wieder die Sets
verloren: ohne `navigator.storage.persist()` darf iOS den Speicher einer
Webapp räumen. Die App fragt darum beim Start danach (`App`) —
nur im installierten Zustand (`standalone`), weil Firefox am Computer sonst
ein Berechtigungsfenster zeigt. Unter «Sicherung» steht, wo man ist
(Home-Bildschirm-App oder Browser — getrennte Speicher), wie viele eigene Sets
dort liegen und ob der Speicher dauerhaft ist; so lässt sich ein «Verlust»
vom falschen Speicher unterscheiden. Mit verbundenem Ordner sagt die Zeile
stattdessen «Sets im Ordner …, Lernstand in diesem Browser» (s. «Texte, die
den Speicherort nennen»). Chrome auf dem iPad hilft nicht: gleiche
Engine (WebKit), gleiche Regeln. Verwaltete Schul-iPads können trotzdem
zurücksetzen — dagegen hilft nur die Sicherung.

## Design (My-Designsystem)

- Quelle ist **`~/MySuite`**; `design/` ist eine Kopie (`design/HERKUNFT.txt`)
  und wird **nie** hier geändert. Neu holen: `~/MySuite/sync.sh voci`. Regeln
  in `design/DESIGN.md`. Nächste Verwandte und Vorlage für Bausteine ist
  **MyMemory** (gleicher Aufbau, gleiche Klassennamen).
- Standard: Schema **Moonrise Kingdom**, Ton 7 **Navy** (#1E4F7A / #418ED7),
  Listenform kompakt, Icon Papagei.
- `tailwind.config` kennt **nur** Token-Farben: `text-text`/`-2`/`-3`,
  `bg-karte`, `bg-hover`, `border-linie`, `bg-akzent`/`-weich`,
  `text-akzent-text`, Signalfarben `rot`/`gruen`/`orange` je als Schrift
  (`text-rot`), getönte Fläche (`bg-rot-weich`), Rand (`border-rot-linie`),
  deckend (`bg-rot-voll`), dazu `fach-0…5` für die Lernstufen. Eine alte
  Klasse wie `text-gray-500` oder `bg-red-100` erzeugt **gar nichts**.
  `white`/`black` gibt es nur für das, was so bleiben muss: Schreibflächen
  (`PAD_FRAME`, die Tinte von iink ist dunkel), Knopf im `Switch`, Kamerabild,
  Grund der Wortbilder (`WordImage`).
- Bausteine im `<style type="text/tailwindcss">` (sonst gewinnt Tailwinds
  Preflight): `knopf-1/-2/-n` (über `BTN_PRIMARY`/`BTN_SECONDARY`/
  `BTN_NEUTRAL`, Polster am Aufruf), `kachel` (`CARD`), `kopf` (`LABEL`),
  `feld` (`INPUT`), `symbol` (`IconButton`/`RowTool`), `umschalter`,
  `kuerzel` (Sprach-Badge), `liste-*`, `ablage`. Gesperrte Knöpfe dimmt
  `.knopf:disabled` — das Attribut `disabled` genügt, keine Klassen-Weiche
  (im Spiel `aria-disabled`, dieselbe Regel, s. Verteidigen; eine ältere
  App mit neuem Spiel dimmt dort nur nicht). `Seg` wählt mit
  `akzent-weich`, `Choice` mit sekundär/neutral — kein Verlauf mehr, das
  System ist flach.
- Eigene Variablen heissen **nie** wie Tokens (`--akzent`, `--karte` …), sonst
  überschreiben sie das Schema still. Abgeleitete Flächen per
  `color-mix(…, var(--karte))` (`--rot-weich`, `--fach-3` …), mit Ersatz in
  `@supports not (color: color-mix…)` — auch für `--akzent-weich`/`--akzent-text`
  aus `my-tokens.css`, die ebenfalls per `color-mix` entstehen.
- Schema/Ton (`myvoci_look`) und Hell/Dunkel/System (`myvoci_modus`) setzt
  **nur** das Skript im `<head>` vor dem ersten Zeichnen als
  `data-schema`/`data-ton`/`data-modus` am `<html>`; die Einstellungen rufen
  `myLook`/`setLook`/`myModus`/`setModus`. Eine alte Wahl aus
  `myvoci_theme` (Sonne/Nacht) wird einmal übernommen. **Die
  Home-Screen-Webapp auf iOS liest nicht `theme-color`**, sondern
  `apple-mobile-web-app-status-bar-style` beim Start — das Skript setzt
  beide (`bar`), auch beim Wechsel des Geräts. Safari vor 14 kennt am
  `matchMedia`-Objekt nur `addListener`.
- Bekannte Grenze aus `my-schemen.css` (wie MyMemory): der Schema-Akzent folgt
  dem **OS**-Modus, nicht `data-modus` — «Hell» auf einem dunklen Mac zeigt
  den hellen Grund mit dem Dunkel-Akzent (Navy wird #418ED7).
- QR-Code immer schwarz auf weiss — qrcode-generator zeichnet den weissen Grund
  selbst in den SVG-Code, auch im Dunkelmodus. `margin` zählt dort in
  Einheiten von `cellSize`: `cellSize: 1, margin: QR_QUIET` gibt die vier weissen
  Module rundum, die die Norm verlangt (mit 4/4 war es eines und gleich
  daneben lag die dunkle Karte). Fehlerkorrektur **L** und mindestens
  `QR_PX` (5 px) pro Modul, soweit Platz ist, aber nie unter 14rem
  (`QrModal`, über `QR_NARROW` `wide`): ein Set mit 30 Wörtern gibt über
  100 Module, auf 14rem gezeichnet las das iPad das nicht mehr vom
  Bildschirm.
- **Grosse Sets kommen als Code-Folge** (`qrParts`, über `QR_SINGLE` = 1000
  Zeichen, also mehr als Version 22 mit 105 Modulen): gleich lange Teile
  `MYVOCI:i/n/id:…` (`QR_TAG`, Version 15), die alle `QR_FRAME_MS` wechseln;
  der `Scanner` sammelt sie in beliebiger Reihenfolge (`readPart`, ein anderes
  `id` fängt neu an) und gibt erst den ganzen Link an `onCode`. Ein einzelner
  Code mit 150 Modulen (Datei von 4 KB) las das iPad nicht, ab ~3000 Zeichen
  passt gar nichts mehr hinein. Bis 1000 Zeichen bleibt es ein Code, den auch
  die Kamera-App liest (mit 700 wurden schon Sets mit 36 Wörtern zur Folge).
  `QrModal` zeichnet alle Teile in der Version des längsten (`makeQr`, sonst
  sprang der Code samt `wide` im Takt) und erst, wenn sie dran sind.
  `qrFailed` heisst nur noch «Bibliothek fehlt».
- Schatten (`--schatten`) nur über die Klasse `schatten`: `shadow-[var(--schatten)]`
  liest Tailwind als Schattenfarbe und setzt gar keinen Schatten.
- Sichtprüfung im Browser: `python3 -m http.server` liefert ohne
  Cache-Header — nach einer Änderung **neu laden** (`location.reload()`),
  ein blosses Navigieren zeigte noch die alte Seite.

### Abweichungen

- **Keine Kopfleiste** (wie MyMemory/MyKahoot): Die Übersicht trägt den
  Markenzug, «MyVoci» mit dem Papagei ohne Kachel als Maske in
  `currentColor` (`.logo`, `logo-papagei.svg` aus `tools/make-logo.py` — nach
  neuem Icon neu laufen lassen, es schreibt auch `aspect-ratio` und Version). Die
  anderen Seiten behalten ihre Kopfzeile (zurück · Titel · Einstellungen).
- **Einstellungen** (`useSettings`, Regel «Einstellungen ohne Leiste»): ein
  Kästchen oben rechts, das über den Inhalt klappt (zu per Knopf, Klick
  daneben, Esc — Esc nicht, solange ein `Modal` mit `data-modal` offen ist).
  Ab **1360 px** sitzt es fest am Fensterrand (`SETTINGS_DOCK`) und die Spalte
  wird schmaler (`COLUMN`, so bleibt sie bei 1360 px noch 640 px breit — die
  Übungskarte braucht das; MyMemory dockt schon ab 1200 px). Gibt Knopf samt
  Kästchen als einen Knoten zurück. Ein Fenster (Anleitung, QR-Code) zählt für
  «Klick daneben» als drinnen (`[data-modal]`), auch wenn die Seite es ausserhalb
  des Kästchens zeichnet. Darin: Sprache, Darstellung, Farbschema, Ton, dann was die Seite mitgibt
  (Schlüssel, Beispiele, Ordner, Sicherung) als Abschnitte ohne eigenen Rahmen.
- **Rand oben, auf Übersicht und Set-Seite** (`useRand`, `PAGE` mit Platz oben): Hell =
  **Gefieder** (drei Reihen Federn, aus denen sich nach unten einzelne lösen),
  Dunkel = **Buchstaben** aus Latein/Griechisch/Kyrillisch und mit Akzenten
  als Sternbild — MyVoci übt Wörter. `hintergrund/*.svg` aus
  `tools/make-hintergrund.py`, je Farbschicht eine Maske, gefüllt mit
  Schema-Tokens (`RAND_SCHICHTEN`); das Skript schreibt Version und Masse
  selbst zwischen die Marken «rand-daten». Federn aus **Strichen** (Kiel +
  Äste), nicht gefüllt — gefüllt las man sie als Blätter; der Kiel endet vor
  der Spitze, sonst stand unten ein nackter Stiel heraus. Buchstaben nur in
  Schriften, die jedes Gerät hat (Maske = Bild, keine Webfonts). Keine
  SVG-Filter (bremsen). Beim Üben und im Editor kein Rand: er lenkte neben
  der Karte ab. Die Set-Seite eines Links mit `go=1` schaltet ihn nur ein,
  wenn die Runde nicht startet (`useRand(!autoStart)`, dieselbe Bedingung
  wie der Start, beim ersten Anzeigen festgehalten — `go` gilt nur beim ersten
  Zeichnen). `useRand(false)` nimmt ihn weg — die Fehlerseite einer
  Route (`OpenError`) braucht das, der `<head>` hat ihn dort schon gesetzt.
  `Open` findet eigene Sets und Beispiele ohne Ladeschritt: dazwischen nahm
  die Übersicht beim Gehen den Rand weg und die Set-Seite setzte ihn erst
  einen Schritt später wieder (Blinken).
  Frei stehender Text darauf trägt `.frei`, Knöpfe `.auf-rand`.
  **Geladen wird er vor React:** das Markup steht fest im `<body>` (Marken
  «rand-html»), die Masken des aktuellen Modus lädt das Skript im `<head>`
  per Preload vor (Marken «rand-preload», mit `crossOrigin`, sonst lädt die
  Maske ein zweites Mal) — beides schreibt `make-hintergrund.py`. Vorher hing
  der Rand an React und kam erst nach Babel (~2.5 s); die CDN-Skripte im
  `<head>` blockieren den Parser, darum reicht statisches Markup allein nicht.
  Sichtbar nur mit `data-rand` am `<html>`: der `<head>` setzt es, wenn der
  Hash weder `edit`/`new` (`NO_RAND`) noch `go=1` oder `print=1` trägt, danach `useRand`
  in `Selection`, `SetPage` und `OpenError`.
- **Stufen** `fach-0…5`: neu = `--text-3` (mit `--linie` verschwand es im
  leeren Balken), dann von `--rot` über
  `--orange` nach `--gruen` gemischt — die Schemen haben keine eigene Skala.

## Icon

Quelle ist `design/icons/voci.svg` (Papagei auf Kachel #1E4F7A, aus MySuite),
im Tab direkt verwendet. Die **PNGs sind randlos**: iOS und Android legen
ihre eigene Maske darüber, eingebackene Ecken würden ein zweites Mal
beschnitten. Neu rendern (Kachel-Pfad durch ein volles Quadrat ersetzt):

```bash
# randlos.svg = voci.svg mit <rect width="1024" height="1024" fill="#1E4F7A"/> statt des Kachel-Pfads
qlmanage -t -s 1024 -o /tmp randlos.svg
magick /tmp/randlos.svg.png -resize 512x512 icon-512.png
magick /tmp/randlos.svg.png -resize 180x180 apple-touch-icon.png
```

Für den leeren Zustand der Liste steht die Creme-Variante
(`design/icons/creme/voci.svg`). Ändert sich ein Icon, wandert `?v=N` in
`index.html` **und** `manifest.webmanifest` eins hoch: Dateinamen bleiben
gleich, und Browser wie Home-Bildschirm halten Icons zäh fest.

## Was nicht ins Repo gehört

Die **MyScript-Schlüssel** liegen im localStorage, nicht im Code — und zwar
pro Browser **und** pro Adresse: Pages, `localhost:8000`, die LAN-Adresse und
die Home-Screen-Webapp haben je einen eigenen, leeren Speicher (Chrome-Sync
nimmt ihn nicht mit). Fehlen sie, ist «Handschrift, automatisch geprüft»
ausgegraut, mit Verweis in die Anleitung. Nachschlagen: developer.myscript.com, Konto-Symbol →
Cloud recognition (cloud.myscript.com) → MyFirstApp → Open → Reiter Keys
(Reiter Filters leer, also keine Einschränkung auf Adressen); oder per «Auf ein anderes Gerät bringen» von einem Gerät, das sie hat. Eine
lokale Kopie gehört nach `keys/` (steht in `.gitignore`, wird **nie**
committet — wie `voci/` auch nicht proaktiv zum Committen anbieten).

Im Code stehen nur die zwei eingebauten Beispiele. Die **echten Sets liegen in
`voci/`** — wie `quizzes/` in MyKahoot lebendes Material, das die App direkt von
der Platte liest (kein Code hängt an einer bestimmten Datei). Der Ordner steht in
`.gitignore` und wird **nie** committet; Änderungen dort nie proaktiv zum
Committen anbieten, auch nicht bei `/git`.

## Benennung und Ablage (steht in der App, nicht anderswo)

Die Konvention lebt dort, wo sie wirkt — wer die App weitergibt, braucht keine
weitere Datei. Quelle ist **der KI-Prompt** (Block «TITEL») und der Abschnitt
«Sets benennen und ablegen» der Anleitung (`helpNamesSteps`); beide nachführen,
wenn sich etwas ändert. Kurz:

- **Titel** wie im Buch (`Lektion 12`, `Unité 3 – La maison`), ohne Buch das
  Thema; Zusatz nur für andere Set-Arten (`– Sätze`, `– Verben (présent)`).
  Nicht in den Titel: Sprache, Klasse, Datum, «Vocabulary». Kein eigenes
  Eingabefeld dafür — die KI liest Einheit und Thema aus dem Material.
- **Ordner** `<Sprache>/[Klasse N]`, bei Fachbegriffen `<Fach>/[Klasse N]`
  (das Fach geht der Sprache vor, Ordner ohne Gross/Klein und Umlaut gesucht;
  «dieselbe Fassung» vergleicht dann das Fach statt der Sprache, `homeOf`),
  automatisch beim Import (`placeFor` → `autoDir`): ohne gewählten Ordner (Kasten auf «automatisch», aufs Fenster
  oder auf die Liste gezogen, Link/QR) kommt ein Set in den Ordner seiner
  Fremdsprache (`foreignLang`: die Seite, die nicht `de` ist). Ein vorhandener
  Ordner der Sprache wird genommen, wie er auch heisst (`NAME_TO_CODE`,
  `plainName`-Vergleich). Darin der **höchste Klassenordner** (`CLASS_DIR`,
  `Klasse`/`Class`, natürlich sortiert: `Klasse 10` nach `Klasse 2`) — eine
  feste Regel statt «zuletzt benutzt»: gleich auf jedem Gerät, nichts zu
  merken, Bearbeiten oder Umbenennen verstellt nichts. Liegt schon genau ein
  Set mit gleichem Titel und gleicher Fremdsprache irgendwo (auch zuoberst,
  aus der Zeit vor der Ablage nach Sprache), ist es eine neue Fassung und
  gehört dorthin (Import fragt «ersetzen?», ein korrigierter Link ersetzt).
  `keepLink` muss denselben Ort nehmen wie `importSet` — sonst behält
  importSet die alte id und die Route zeigt auf eine neue, die es nicht gibt
  («nicht gespeichert»). Kein Lehrmittel-Ordner: pro Fach meist nur eines.
  Von Hand im Editor angelegte Sets kommen in den dort gewählten Ordner.
- **Datei- und neue Ordnernamen ohne Sonderzeichen** (`plainName`): Umlaute
  ausgeschrieben, Akzente weg, Leerzeichen bleiben (lesbarer als `_` für
  Leute, die nicht programmieren), `–` wird `-`: `Unite 3 - La maison.txt`.
  Ein Titel ganz ohne lateinische Buchstaben (griechisch) behält seine Zeichen
  (`safeName`), sonst hiessen alle solchen Sets `Voci.txt`. Weil verschiedene
  Titel so dieselbe Datei ergeben können («Unité 3»/«Unite 3», Gross/Klein),
  gilt ein Platz als besetzt, wenn Titel **oder Datei** gleich sind
  (`samePath`/`sameSlot`: Editor-Prüfung, Import-Rückfrage, `importSet`) —
  zwei Sets in einer Datei überschrieben sich, und beim Nachlesen fiele eines
  weg. Bestehende Ordner laufen weiter über `safeDir` — sonst schriebe
  `mirrorDir` neben `Französisch/` einen zweiten Ordner `Franzoesisch/`;
  ein Ordner-Umbenennen mit unveränderter Vorgabe tut nichts. Alte, von der
  App mit Umlaut/«–» benannte Dateien tragen seither `file`; beim Umbenennen
  in der App fällt `file` weg (`saveSet`, nur wenn es der alte Automatikname
  `safeName(titel).txt` war), damit der Name nicht festklebt.
