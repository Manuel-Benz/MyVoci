// MyVoci — Drucken (Spickzettel, Übungsblatt, Lückentext, Kärtchen)
//
// Wird erst geladen, wenn jemand auf der Set-Seite «Blatt einrichten» wählt
// (`loadPart` in index.html), und läuft wie ein Spiel in einer eigenen
// Funktion: es sieht alles, was im App-Skript auf oberster Ebene steht,
// hinaus geht nur `GAMES.print`.
//
// **Die Seiten teilt MyVoci selbst ein** (`PrFlow`: Blöcke unsichtbar messen,
// auf Spalten und Blätter verteilen), nicht der Browser: so zeigt die
// Vorschau genau, was herauskommt, die Falzlinie läuft über das ganze Blatt
// und die Rückseiten der Kärtchen liegen sicher hinter den Vorderseiten.
// Ein Blatt ist immer A4 samt eigenem Rand, `@page` hat keinen.
'use strict';

Object.assign(I18N.de, {
  prKind: { sheet: 'Spickzettel', practice: 'Üben', gap: 'Lückentext', cards: 'Kärtchen' },
  prKindShort: { sheet: 'beide Seiten nebeneinander', practice: 'eine Seite vorgegeben, die andere schreiben', gap: 'Beispielsätze mit Lücke', cards: 'zum Ausschneiden, beidseitig' },
  prGapOff: 'keine passenden Beispielsätze',
  prGapForms: 'nicht bei Wortformen',
  prGo: 'Drucken / PDF',
  prSize: 'Grösse',
  prSheetSize: { 1: 'normal', 2: 'klein', 3: 'mini' },
  prPracticeSize: { 1: '2 Spalten', 2: '4 Spalten', 3: '6 Spalten' },
  prCardSize: 'Pro Reihe',
  prCardHint: (n) => `${n} Kärtchen pro Blatt. Beidseitig drucken, an der langen Kante wenden, Grösse 100 %. Ohne beidseitigen Druck: zuerst die ungeraden Seiten drucken, den Stapel wenden, dann die geraden.`,
  prGive: 'Vorgegeben',
  prSheetRow: 'Blatt',
  prFold: 'Lösungen zum Umklappen',
  prFoldHint: 'rechte Hälfte nach hinten falten, üben, aufklappen, vergleichen',
  prFoldOff: 'Umklappen geht nur mit 2 Spalten.',
  prFoldHere: 'hier falten',
  prWrite: 'Platz zum Schreiben',
  prShuffle: 'Zufällige Reihenfolge',
  prAgain: 'neu mischen',
  prKey: 'Lösungsblatt am Schluss',
  prKeyHint: 'einseitig drucken, sonst stehen die Lösungen womöglich auf der Rückseite',
  prHead: 'Testkopf (Name, Datum, Punkte)',
  prSentences: 'Beispielsätze',
  prTip: 'Übersetzung dazu',
  prTipTerm: 'Erklärung dazu',
  prGapCount: (n, all) => `${n} von ${all} Wörtern haben einen passenden Satz.`,
  prName: 'Name', prDate: 'Datum', prPoints: 'Punkte',
  prSolutions: 'Lösungen',
  prPick: (n) => `${n} aus der Auswahl auf der Set-Seite.`,
  prPdf: 'Als PDF sichern: im Druckfenster statt des Druckers wählen.',
  prNoApp: 'In der MyPath-App geht das Drucken nicht. Öffne dafür MyPath im Browser und melde dich mit deiner Karte an.',
  prNoImg: 'Bilder werden nicht gedruckt.',
  prStuck: 'Öffnet sich kein Druckfenster? Aktualisiere iPadOS oder öffne MyVoci in Safari (das Set kommt per Link oder QR-Code mit).',
});
Object.assign(I18N.en, {
  prKind: { sheet: 'Cheat sheet', practice: 'Practice', gap: 'Gap fill', cards: 'Cards' },
  prKindShort: { sheet: 'both sides next to each other', practice: 'one side given, write the other', gap: 'example sentences with a gap', cards: 'to cut out, double-sided' },
  prGapOff: 'no matching example sentences',
  prGapForms: 'not with word forms',
  prGo: 'Print / PDF',
  prSize: 'Size',
  prSheetSize: { 1: 'normal', 2: 'small', 3: 'mini' },
  prPracticeSize: { 1: '2 columns', 2: '4 columns', 3: '6 columns' },
  prCardSize: 'Per row',
  prCardHint: (n) => `${n} cards per sheet. Print double-sided, flip on the long edge, scale 100%. Without double-sided printing: print the odd pages first, turn the stack over, then print the even ones.`,
  prGive: 'Given',
  prSheetRow: 'Sheet',
  prFold: 'Solutions to fold away',
  prFoldHint: 'fold the right half back, practise, unfold, compare',
  prFoldOff: 'Folding only works with 2 columns.',
  prFoldHere: 'fold here',
  prWrite: 'Space for writing',
  prShuffle: 'Random order',
  prAgain: 'shuffle again',
  prKey: 'Solutions on a separate sheet',
  prKeyHint: 'print single-sided, otherwise the solutions may end up on the back',
  prHead: 'Test header (name, date, points)',
  prSentences: 'Example sentences',
  prTip: 'Include the translation',
  prTipTerm: 'Include the explanation',
  prGapCount: (n, all) => `${n} of ${all} words have a matching sentence.`,
  prName: 'Name', prDate: 'Date', prPoints: 'Points',
  prSolutions: 'Solutions',
  prPick: (n) => `${n} from your selection on the set page.`,
  prPdf: 'To save a PDF, choose it instead of a printer in the print window.',
  prNoApp: 'Printing does not work in the MyPath app. Open MyPath in your browser instead and sign in with your card.',
  prNoImg: 'Pictures are not printed.',
  prStuck: 'No print window? Update iPadOS or open MyVoci in Safari (take the set along by link or QR code).',
});

// Masse in mm. Das Blatt ist 1 mm kürzer als A4: gerundet auf Pixel käme
// sonst nach jedem Blatt ein leeres.
const PR_W = 210, PR_H = 296, PR_PAD = 10, PR_TOP = 10, PR_TEST = 13, PR_GAP = 8;
const PR_HEAD = 6; // Spaltentitel
const PR_CELL = 2; // Abstand rechts in einer Zelle
const PR_FOLD = 5; // so weit rechts vom Falz beginnt die Lösung
const PR_IN = PR_W - 2 * PR_PAD;
const PR_MM = 96 / 25.4; // px pro mm
const prColWidth = (cols) => (PR_IN - (cols - 1) * PR_GAP) / cols;
// Je Spaltenzahl: Schrift (pt), Nummer, Höhe einer Schreiblinie, so breit
// schreibt man darauf etwa einen Buchstaben
const PR_SIZE = { 1: { pt: 12, nr: 8, line: 10, char: 2.6 }, 2: { pt: 9.5, nr: 6, line: 8.5, char: 2.2 }, 3: { pt: 7.5, nr: 5, line: 7.5, char: 1.8 } };
const PR_ROWS = 30; // so viele Tabellenzeilen passen sicher auf ein Blatt
// Kärtchen: Reihen pro Blatt je nach Anzahl nebeneinander
const PR_CARD_ROWS = { 2: 5, 3: 7, 4: 9 };

// Klassen nie `pr-1`, `pr-2` …: So heissen in Tailwind Abstände rechts.
// Wiederkehrende Linien (Zeilen, Tabellen) sind Pseudo-Elemente und brauchen
// keinen Platz: Ein Rahmen von .2mm misst auf einem scharfen Bildschirm 0.5 px,
// gedruckt 1 px, über ein Blatt summierte sich das auf 6 mm.
const PR_CSS = `
  .pr-list { line-height: 1.3; }
  .pr-wrap { margin: 0 auto 16px; width: calc(${PR_W}mm * var(--pr-s)); height: calc(${PR_H}mm * var(--pr-s)); }
  .pr-sheet { position: relative; width: ${PR_W}mm; height: ${PR_H}mm; padding: ${PR_PAD}mm; overflow: hidden; background: #fff; color: #000;
    transform: scale(var(--pr-s)); transform-origin: 0 0; }
  .pr-hide { height: 0; overflow: hidden; visibility: hidden; }
  ${[1, 2, 3].map((n) => `.pr-size${n} { font-size: ${PR_SIZE[n].pt}pt; }`).join(' ')}
  .pr-top { display: flex; align-items: baseline; gap: 6mm; height: ${PR_TOP}mm; font-size: 9pt; white-space: nowrap; }
  .pr-top b { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; font-size: 12pt; }
  .pr-top span { color: #555; }
  .pr-test { display: flex; gap: 6mm; height: ${PR_TEST}mm; font-size: 11pt; }
  .pr-test span { display: flex; align-items: baseline; gap: 2mm; height: 7mm; }
  .pr-test i { flex: 1; border-bottom: .25mm solid #777; }
  .pr-cols { display: flex; gap: ${PR_GAP}mm; }
  .pr-cols > div { flex: 1 1 0; min-width: 0; }
  .pr-head, .pr-row { display: grid; grid-template-columns: var(--pr-g); }
  .pr-head { height: ${PR_HEAD}mm; color: #555; font-size: 8pt; border-bottom: .3mm solid #000; }
  .pr-head > span, .pr-row > span { min-width: 0; overflow-wrap: break-word; }
  .pr-head > :last-child, .pr-row > :last-child { grid-column: -2 / -1; }
  .pr-row { align-items: baseline; }
  .pr-row > span { padding: .28em ${PR_CELL}mm .28em 0; }
  .pr-line { position: relative; }
  .pr-line::after { content: ""; position: absolute; left: 0; right: 0; bottom: 0; border-bottom: .2mm solid #ccc; }
  .pr-text { white-space: pre-line; }
  .pr-note { color: #555; font-size: .82em; }
  .pr-ex { display: block; color: #555; font-size: .82em; font-style: italic; }
  .pr-row > .pr-nr { color: #555; font-size: .82em; padding-right: 1mm; white-space: nowrap; }
  .pr-row > .pr-write { padding: 0 ${PR_CELL}mm 0 0; align-self: start; }
  .pr-write i { display: block; height: var(--pr-l); border-bottom: .25mm solid #777; }
  .pr-ask > :not(.pr-nr):not(.pr-write) { padding-top: calc(var(--pr-l) - 1.75em); padding-bottom: .1em; }
  .pr-fold { position: absolute; left: 50%; top: 0; bottom: 0; border-left: .25mm dashed #999; }
  .pr-fold span { position: absolute; bottom: 4mm; left: 1.5mm; color: #777; font-size: 7pt; white-space: nowrap; }
  .pr-gap { line-height: 2.1; padding: .1em 0 .1em 8mm; position: relative; }
  .pr-gap > .pr-nr { position: absolute; left: 0; color: #555; }
  .pr-gap i { display: inline-block; max-width: 100%; border-bottom: .25mm solid #555; height: 1em; }
  .pr-tab { padding-bottom: 1.4em; }
  .pr-tab table { position: relative; width: 100%; border-collapse: collapse; table-layout: fixed; margin-top: .3em; }
  .pr-tab table::before, .pr-tab th::after, .pr-tab td::after { content: ""; position: absolute; top: 0; right: 0; bottom: 0; left: 0; border: solid #aaa; border-width: 0 .2mm .2mm 0; }
  .pr-tab table::before { border-width: .2mm 0 0 .2mm; }
  .pr-tab th, .pr-tab td { position: relative; padding: .2em .4em; text-align: left; font-weight: 400; overflow-wrap: break-word; }
  .pr-tab th { color: #555; font-size: .85em; }
  .pr-cards { display: grid; height: 100%; }
  .pr-card { display: flex; align-items: center; justify-content: center; overflow: hidden; padding: 3mm; text-align: center; }
  .pr-cut { outline: .2mm dashed #aaa; outline-offset: -.1mm; }
  .pr-card > div { max-width: 100%; }
  .pr-cards2 { font-size: 20pt; } .pr-cards3 { font-size: 15pt; } .pr-cards4 { font-size: 11.5pt; }
  .pr-card .pr-note, .pr-card .pr-ex { display: block; font-size: .6em; margin-top: .4em; }
  @page { size: A4 portrait; margin: 0; }
  /* Rollbalken immer da: sonst wechselte er mit der Höhe der Blätter und diese mit ihm */
  @media screen { html { overflow-y: scroll; } }
  @media print {
    html, body { background: #fff !important; }
    .pr-no, .pr-hide { display: none !important; }
    .pr-page, .pr-page > div { min-height: 0 !important; max-width: none !important; margin: 0 !important; padding: 0 !important; }
    .pr-wrap { width: ${PR_W}mm; height: ${PR_H}mm; margin: 0; box-shadow: none; break-after: page; break-inside: avoid; }
    .pr-wrap:last-child { break-after: auto; }
    .pr-sheet { transform: none; }
  }
`;

const PR_KEY = 'myvoci_druck';
// Was es gibt, für die Knöpfe und zum Prüfen des Gespeicherten
const PR_OK = { kind: ['sheet', 'practice', 'gap', 'cards'], sheet: [1, 2, 3], practice: [1, 2, 3], cards: [2, 3, 4], dir: ['ab', 'ba', 'mix'] };
const PR_ICON = {
  sheet: <><rect x="4" y="3" width="16" height="18" rx="2" /><path d="M7.5 8h3M13.5 8h3M7.5 12h3M13.5 12h3M7.5 16h3M13.5 16h3" /></>,
  practice: MODE_ICON.write, gap: MODE_ICON.gap, cards: MODE_ICON.cards,
};
const PR_DEFAULT = {
  kind: 'sheet', sheet: 2, practice: 1, cards: 3, dir: 'ab', fold: false, write: true,
  shuffle: false, key: false, head: false, hints: true, sentences: false, tip: true,
  headHints: false, // Hinweise auf einem Blatt mit Testkopf: wie in der Prüfung aus, bis man sie will
  seeds: {}, // set.id → Nummer der Mischung (s. prMix)
};
const prLoad = () => {
  const o = { ...PR_DEFAULT, ...(readLocal(PR_KEY, {}) || {}) };
  for (const k in PR_OK) if (!PR_OK[k].includes(o[k])) o[k] = PR_DEFAULT[k];
  return o;
};

// ---------- Seiten einteilen ----------
// Füllt ab Block `from` Spalte um Spalte. Ein Block, der höher ist als die
// Spalte, bekommt eine für sich — sonst käme die Einteilung nie weiter.
const prFill = (hs, from, cols, cap) => {
  let i = from;
  const out = Array.from({ length: cols }, () => {
    const col = [];
    for (let sum = 0; i < hs.length && (!col.length || sum + hs[i] <= cap); i++) { sum += hs[i]; col.push(i); }
    return col;
  });
  return { out, next: i };
};
// Das letzte Blatt wird ausgeglichen: gleich hohe Spalten statt einer vollen
// neben einer leeren.
const prPages = (hs, cols, first, rest) => {
  const pages = [];
  for (let i = 0; i < hs.length;) {
    let cap = pages.length ? rest : first;
    let r = prFill(hs, i, cols, cap);
    if (r.next === hs.length) {
      for (let lo = 0; cap - lo > 1;) {
        const mid = (lo + cap) / 2, x = prFill(hs, i, cols, mid);
        if (x.next === hs.length) { cap = mid; r = x; } else lo = mid;
      }
    }
    pages.push(r.out);
    i = r.next;
  }
  return pages;
};

// Eine nachgeladene Schrift (kursiv braucht sonst nichts in der App) ändert die
// Höhen: alle Schnitte der Blätter einmal holen, dann einmal neu messen. Nicht
// über `document.fonts.ready`: In Safari bis etwa 26.1 bleibt es erfüllt, auch
// wenn wieder eine Schrift lädt. Wer darauf wartet und neu zeichnet, dreht sich
// endlos und die Seite steht still.
const PR_FONTS = ['400', '700', 'italic 400'].map((f) => `${f} 12px "CMU Bright"`);
const usePrFonts = () => {
  const [, again] = useState(0);
  useEffect(() => {
    let gone = false;
    Promise.all(PR_FONTS.map((f) => document.fonts.load(f).catch(() => {}))).then(() => { if (!gone) again((n) => n + 1); });
    return () => { gone = true; };
  }, []);
};

// ---------- Mischung ----------
// Reihenfolge und Richtung («gemischt») folgen aus den Wörtern und einer
// gespeicherten Nummer pro Set, nicht aus dem Zufall: Ein Lösungsblatt, das erst
// später gedruckt wird, passt so noch zu den verteilten Blättern (gleiche
// Auswahl vorausgesetzt).
const prMix = (words, seed) => {
  const ranks = (salt) => {
    const key = words.map((w) => {
      let h = parseInt(hashText(`${salt}${seed}\u0001${wordKey(w)}`), 36);
      // Nachmischen: ähnliche Wörter lägen sonst nebeneinander
      h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
      h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
      return (h ^ (h >>> 16)) >>> 0;
    });
    return words.map((_, i) => i).sort((a, b) => key[a] - key[b]);
  };
  const dir = [];
  ranks('dir').forEach((i, k) => { dir[i] = k % 2 ? 'ba' : 'ab'; }); // genau halb und halb
  return { order: ranks('order'), dir };
};

const PrSheet = ({ children }) => <div className="pr-wrap schatten"><div className="pr-sheet">{children}</div></div>;

// `blocks`: fertige Zeilen, `cols`: wie oft nebeneinander, `head`: Spaltentitel,
// `font`: Schriftgrösse, sonst je mehr Spalten, desto kleiner
const PrFlow = ({ title, meta, blocks, cols, font = cols, style, head, points, fold }) => {
  const box = useRef(null);
  const [hs, setHs] = useState([]);
  React.useLayoutEffect(() => {
    // Beim Drucken ist die Messkopie weg: gemessen wäre alles 0 hoch und fiele auf ein Blatt
    if (!box.current.offsetHeight) return;
    const next = [...box.current.children].map((el) => el.getBoundingClientRect().height);
    if (next.length !== hs.length || next.some((h, i) => Math.abs(h - hs[i]) > 0.05)) setHs(next);
  });
  usePrFonts();
  const full = (PR_H - 2 * PR_PAD - PR_TOP - (head ? PR_HEAD : 0) - 2) * PR_MM; // 2 mm Luft: der Druck rundet anders
  const pages = hs.length === blocks.length ? prPages(hs, cols, full - (points ? PR_TEST * PR_MM : 0), full) : [];
  const cls = `pr-size${font}`;
  return (
    <>
      <div className="pr-hide"><div ref={box} className={cls} style={{ ...style, width: `${prColWidth(cols)}mm` }}>{blocks}</div></div>
      {pages.map((page, p) => (
        <PrSheet key={p}>
          {fold && <div className="pr-fold"><span>{t('prFoldHere')}</span></div>}
          <div className="pr-top"><b>{title}</b><span>{meta}{pages.length > 1 && ` · ${p + 1}/${pages.length}`}</span></div>
          {points > 0 && p === 0 && (
            <div className="pr-test">
              <span style={{ flex: 3 }}>{t('prName')}<i /></span>
              <span style={{ flex: 2 }}>{t('prDate')}<i /></span>
              <span style={{ flex: 1.6 }}>{t('prPoints')}<i />/ {points}</span>
            </div>
          )}
          <div className={`pr-cols ${cls}`} style={style}>
            {page.map((col, c) => <div key={c}>{col.length > 0 && head}{col.map((i) => blocks[i])}</div>)}
          </div>
        </PrSheet>
      ))}
    </>
  );
};

// ---------- Bausteine ----------
// So viele Linien, wie die Lösung von Hand etwa braucht (`chars` Buchstaben
// pro Linie): eine Definition passt nicht auf eine. Verlangt das Wort alle
// Punkte einer Liste, bekommt jeder seine Linie. Alternativen trennt hier nur
// « / »: «m/s» in einer Definition ist keine. Höchstens sechs Linien pro Antwort
// und `most` pro Zeile des Blatts, sonst ragte sie darüber hinaus.
const prLines = (word, solution, chars, most) => {
  const items = listItems(solution);
  const list = word.all && isList(solution) ? items
    : [(items[0] || '').replace(/[()]/g, '').split(/\s+\/\s+/).reduce((a, b) => (b.length > a.length ? b : a))];
  const cap = Math.max(1, Math.min(6, Math.floor(most / list.length)));
  return list.reduce((n, x) => n + Math.min(cap, Math.max(1, Math.ceil(x.length / chars))), 0);
};

// Wie viele Tabellen nebeneinander, in welcher Schrift? Alle Spalten einer
// Tabelle sind gleich breit, das längste Wort muss hineinpassen: Sonst bräche
// «laudabam» mitten in der Form um. Erst weniger Tabellen nebeneinander, dann
// kleinere Schrift. 0.56 em pro Buchstabe ist knapp aufgerundet.
const prTabFit = (tabs, size) => {
  const em = (texts) => Math.max(0, ...texts.flatMap((x) => x.split(/[\s-]+/)).map((x) => x.length)) * 0.56 + 0.8;
  const need = Math.max(...tabs.map((tab) => Math.max(em(tab.t.flat()), 0.85 * em([...tab.rows, ...tab.cols, tab.one])) * (tab.t[0].length + 1)));
  const fits = (cols, font) => need * PR_SIZE[font].pt * 25.4 / 72 <= prColWidth(cols);
  for (let cols = size; cols > 0; cols--) if (fits(cols, size)) return { cols, font: size };
  let font = size;
  while (font < 3 && !fits(1, font)) font++;
  return { cols: 1, font };
};

// Formentabelle, die Zeilen `from` bis vor `to`. `asked`: die gefragten Formen,
// beim Üben leer. Viele Zeilen werden niedriger, damit sie auf ein Blatt passen.
const PrTable = ({ tab, from, to, asked, line, hints }) => (
  <div className="pr-tab">
    <b>{tab.lemma}</b> — {tab.meaning}{hints && tab.h && <span className="pr-note"> ({tab.h})</span>}
    <table>
      <tbody>
        {(tab.cols.length > 0 || tab.one) && <tr><th />{(tab.cols.length ? tab.cols : [tab.one]).map((c, j) => <th key={j}>{c}</th>)}</tr>}
        {tab.t.map((row, i) => i >= from && i < to && (
          <tr key={i} style={asked && { height: `${Math.min(line, 225 / (to - from))}mm` }}>
            <th>{tab.rows[i]}</th>
            {row.map((x, j) => <td key={j}>{x ? (asked && asked.some((w) => w.ri === i && w.ci === j) ? '' : x) : '–'}</td>)}
          </tr>
        ))}
      </tbody>
    </table>
  </div>
);

const PrCards = ({ words, cols, face }) => {
  const box = useRef(null);
  // Schrift so weit verkleinern, bis der Text aufs Kärtchen passt. Immer erst
  // alle messen, dann alle setzen: abwechselnd rechnete der Browser das Layout
  // für jedes Kärtchen neu. Die Grösse setzt nur diese Stelle, React kennt sie
  // nicht (kein `style`).
  React.useLayoutEffect(() => {
    if (!box.current.offsetHeight) return; // verborgen: alles 0, die Schrift würde winzig
    let big = [...box.current.querySelectorAll('.pr-card > div')];
    big.forEach((el) => { el.style.fontSize = ''; });
    const card = big[0].parentElement, cs = getComputedStyle(card); // alle sind gleich gross
    const h = card.clientHeight - parseFloat(cs.paddingTop) * 2, w = card.clientWidth - parseFloat(cs.paddingLeft) * 2;
    for (let px = parseFloat(cs.fontSize) * 0.93; px > 4 && big.length; px *= 0.93) {
      big = big.filter((el) => el.offsetHeight > h || el.scrollWidth > w + 1);
      big.forEach((el) => { el.style.fontSize = `${px}px`; });
    }
  });
  usePrFonts();
  const rows = PR_CARD_ROWS[cols], per = cols * rows;
  const grid = { gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, gridTemplateRows: `repeat(${rows}, minmax(0, 1fr))` };
  return (
    <div ref={box}>
      {groupsOf(words, per, 0).flatMap((group, p) => ['a', 'b'].map((side) => (
        <PrSheet key={p + side}>
          <div className={`pr-cards pr-cards${cols}`} style={grid}>
            {Array.from({ length: per }, (_, k) => {
              // An der langen Kante gewendet liegt links hinter rechts: jede Reihe
              // der Rückseite läuft rückwärts. Leere Plätze zählen mit.
              const w = group[side === 'a' ? k : k + cols - 1 - 2 * (k % cols)];
              return <div key={k} className={`pr-card ${w && side === 'a' ? 'pr-cut' : ''}`}>{w && <div>{face(w, side)}</div>}</div>;
            })}
          </div>
        </PrSheet>
      )))}
    </div>
  );
};

// ---------- Seite ----------
const PrintPage = ({ set, opts, words, onBack }) => {
  const settingsButton = useSettings();
  const [o, setO] = useState(prLoad);
  const set_ = (patch) => { const next = { ...o, ...patch }; setO(next); writeLocal(PR_KEY, next); };
  const seed = (o.seeds || {})[set.id] || 1;
  const list = useRef(null);
  const [scale, setScale] = useState(1);
  // Schliesst jemand in MyPath das Fenster, während diese Datei lädt, ist alles
  // 0 breit und nichts messbar. Beim Zeigen kommt kein `resize`, der Beobachter
  // merkt es: `shown` zeichnet und misst die Blätter dann neu.
  const [shown, setShown] = useState(true);
  React.useLayoutEffect(() => {
    window.scrollTo(0, 0); // sonst bliebe der Stand der Set-Seite
    const fit = () => { const w = list.current.clientWidth; setShown(w > 0); if (w) setScale(Math.min(1, w / (PR_W * PR_MM))); };
    fit();
    const watch = new ResizeObserver(fit);
    watch.observe(list.current);
    return () => watch.disconnect();
  }, []);

  const { forms } = opts; // Wortformen: ganze Tabellen statt Zeilen
  const gapN = useMemo(() => words.filter(gapFor).length, [words]);
  const kind = o.kind === 'gap' && !gapN ? 'sheet' : o.kind;
  const noApp = !!(window.mySpeicher && window.webkit?.messageHandlers?.mypathPrint); // druckte dort die Seite von MyPath
  const size = kind === 'gap' ? 1 : o[kind];
  const canShuffle = kind !== 'sheet';
  const listed = kind === 'practice' && !forms; // Zeilen mit Wort und Schreiblinie
  const fold = listed && size === 1 && o.fold;
  const write = !fold || o.write;
  const test = (kind === 'practice' || kind === 'gap') && !fold; // Testkopf und Lösungsblatt
  const hintKey = test && o.head ? 'headHints' : 'hints', hints = o[hintKey];

  // In der Home-Bildschirm-App tut `print` unter iPadOS 27.0 nichts, ohne Fehler
  // (WebKit-Bug 327504). Gesperrt wird der Knopf nicht, vorher und nachher geht
  // es: Bleibt das Druckfenster aus, steht ein Hinweis da.
  const [stuck, setStuck] = useState(false);
  const print = () => {
    if (navigator.standalone) {
      const timer = setTimeout(() => setStuck(true), 1500);
      window.addEventListener('beforeprint', () => { clearTimeout(timer); setStuck(false); }, { once: true });
    }
    window.print();
  };

  // Name der PDF-Datei und des Druckauftrags
  useEffect(() => {
    const before = document.title;
    document.title = `${set.title} – ${t('prKind')[kind]}`;
    return () => { document.title = before; };
  }, [set, kind, currentLang]);

  const names = [sideName(set, 0), sideName(set, 1)];

  const sheets = () => {
    // Wie in einer Runde: `dir` ab = Seite A gefragt, B gesucht
    const mix = prMix(words, seed);
    const items = words.map((_, i) => (canShuffle && o.shuffle ? mix.order[i] : i))
      .map((i) => ({ word: words[i], dir: !listed ? 'ab' : o.dir === 'mix' ? mix.dir[i] : o.dir }))
      .filter(({ word }) => kind !== 'gap' || gapFor(word));
    const cell = (text, notes, ex) => (
      <>
        <span className="pr-text">{text}</span>{notes.some(Boolean) && <span className="pr-note"> ({notes.filter(Boolean).join(' · ')})</span>}
        {o.sentences && (ex || []).map((s, i) => <span key={i} className="pr-ex">{s.replace(/\*/g, '')}</span>)}
      </>
    );
    // «Alle 3 Punkte nötig» steht wie in der App bei der Frage, auch ohne Hinweise.
    // Kärtchen fragt man von beiden Seiten.
    const all = (x, text) => kind !== 'sheet' && x.word.all && isList(text) && t('needAll', listEntries(text).length);
    const solHint = (x) => hints && sideHint(set, x.word, x.dir === 'ab' ? 'b' : 'a');
    const asked = (x) => cell(promptOf(x), [hints && promptHint(x, set), all(x, solutionOf(x))]);
    const wanted = (x, ex) => cell(solutionOf(x), [solHint(x), kind === 'cards' && all(x, promptOf(x))], ex);
    if (kind === 'cards') {
      return <PrCards words={items} cols={size} face={(x, side) => (side === 'a' ? asked(x) : wanted(x, x.word.s))} />;
    }

    const date = new Intl.DateTimeFormat(currentLang === 'en' ? 'en-GB' : 'de-CH', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date());
    const meta = [termSet(set) ? set.subject : set.langs && [...new Set(set.langs)].map(langName).join(' – '), date].filter(Boolean).join(' · ');
    const { nr, line, char } = PR_SIZE[size];
    const head = (a, b, numbered) => <div className="pr-head">{numbered && <span />}<span>{a}</span><span>{b}</span></div>;
    // Eine lange Tabelle kommt in gleich langen Stücken, jedes mit Kopf: Ein
    // Block, der höher ist als das Blatt, verlöre unten Zeilen
    const tables = (empty) => {
      const list = tablesOf(items.map((x) => x.word));
      return { ...prTabFit(list.map((x) => x.tab), size), blocks: list.flatMap(({ src, tab, cells }) => {
        const rows = tab.t.length, step = Math.ceil(rows / Math.ceil(rows / PR_ROWS));
        return Array.from({ length: Math.ceil(rows / step) }, (_, k) => (
          <PrTable key={`${src}-${k}`} tab={tab} from={k * step} to={Math.min(rows, (k + 1) * step)} asked={empty ? cells : null} line={line} hints={hints} />
        ));
      }) };
    };
    // `key`: Lösung und Frage einer Zeile auf dem Lösungsblatt
    let main, key = (x) => [inline(solutionOf(x)), inline(promptOf(x), ' / ')];
    if (forms) {
      main = tables(kind === 'practice');
    } else if (kind === 'sheet') {
      // Fachbegriffe: die Erklärung braucht mehr Platz als der Begriff
      main = { style: { '--pr-g': `minmax(0, ${termSet(set) ? 1.9 : 1}fr) minmax(0, 1fr)` }, head: head(...names),
        blocks: items.map((x, i) => <div key={i} className="pr-row pr-line"><span>{asked(x)}</span><span>{wanted(x, x.word.s)}</span></div>) };
    } else if (kind === 'gap') {
      main = { blocks: items.map((x, i) => {
        const g = gapFor(x.word), tip = [o.tip && inline(x.word.a, ' / '), hints && promptHint(x, set)].filter(Boolean).join(' · ');
        return <div key={i} className="pr-gap"><span className="pr-nr">{i + 1}.</span>{g.before}<i style={{ width: `${Math.max(22, g.form.length * 3.6)}mm` }} />{g.after}{tip && <span className="pr-note"> ({tip})</span>}</div>;
      }) };
      key = ({ word }) => [gapFor(word).form, inline(word.b, ' / ')];
    } else {
      // Anteil der Schreiblinie: bei Fachbegriffen bekommt die Erklärung mehr
      const part = termSet(set) && o.dir !== 'mix' ? (o.dir === 'ab' ? 0.38 : 0.62) : size === 3 ? 0.56 : 0.5;
      const left = (fold ? PR_IN / 2 : prColWidth(size)) - nr, room = write ? left * part : 0;
      main = {
        style: { '--pr-l': `${line}mm`, '--pr-g': [nr, left - room, room, fold && PR_FOLD, fold && PR_IN / 2 - PR_FOLD].filter(Boolean).map((mm) => `${mm}mm`).join(' ') },
        head: o.dir !== 'mix' && head(...(o.dir === 'ab' ? names : [names[1], names[0]]), true),
        blocks: items.map((x, i) => (
          <div key={i} className={`pr-row ${write ? 'pr-ask' : 'pr-line'}`}>
            <span className="pr-nr">{i + 1}.</span>
            <span>{asked(x)}</span>
            {write && <span className="pr-write">{Array.from({ length: prLines(x.word, solutionOf(x), (room - PR_CELL) / char, Math.floor(235 / line)) }, (_, k) => <i key={k} />)}</span>}
            {fold && <span>{wanted(x)}</span>}
          </div>
        )),
      };
    }
    return (
      <>
        <PrFlow title={set.title} meta={meta} cols={size} fold={fold} points={test && o.head ? items.length : 0} {...main} />
        {test && o.key && <PrFlow title={`${t('prSolutions')}: ${set.title}`} meta={meta}
          {...(forms ? tables(false) : { cols: 2, style: { '--pr-g': '6mm minmax(0, 1fr)' }, blocks: items.map((x, i) => {
            const [sol, q] = key(x), note = solHint(x);
            return <div key={i} className="pr-row pr-line"><span className="pr-nr">{i + 1}.</span><span>{sol}{note && <span className="pr-note"> ({note})</span>}{q !== sol && <span className="pr-note"> — {q}</span>}</span></div>;
          }) })} />}
      </>
    );
  };
  // Einstellungs-Kästchen und Fenstergrösse zeichnen die Blätter nicht neu
  const paper = useMemo(sheets, [set, words, o, shown, currentLang]);

  const toggle = (key, label, hint) => <Switch checked={o[key]} onChange={(v) => set_({ [key]: v })} hint={hint && t(hint)}>{t(label)}</Switch>;
  const sizes = PR_OK[kind]; // der Lückentext hat keine
  return (
    <div className={`${SCREEN} p-4 sm:p-8 pr-page`}>
      <style>{PR_CSS}</style>
      <div className={COLUMN}>
        <div className="flex items-center gap-2 mb-6 pr-no">
          <button onClick={onBack} className={`shrink-0 px-4 py-2 ${BTN_NEUTRAL}`}>← {t('toSet')}</button>
          <h1 className="flex-1 min-w-0 text-xl sm:text-3xl font-bold text-center text-text break-words">{set.title}</h1>
          {settingsButton}
        </div>
        <div className={`${CARD} p-5 sm:p-6 mb-6 pr-no`}>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {PR_OK.kind.map((k) => {
              const off = k === 'gap' && !gapN;
              return <Tile key={k} icon={PR_ICON[k]} label={t('prKind')[k]} note={off ? t(forms ? 'prGapForms' : 'prGapOff') : t('prKindShort')[k]} on={kind === k} off={off} onClick={() => set_({ kind: k })} />;
            })}
          </div>
          <div className="space-y-4 mt-6">
            {sizes && (
              <OptRow label={t(kind === 'cards' ? 'prCardSize' : 'prSize')}>
                <Seg value={size} onChange={(n) => set_({ [kind]: n })} options={sizes.map((n) => [n, kind === 'cards' ? n : t(listed ? 'prPracticeSize' : 'prSheetSize')[n]])} />
                {kind === 'cards' && <p className={NOTE}>{t('prCardHint', size * PR_CARD_ROWS[size])}</p>}
              </OptRow>
            )}
            {listed && (
              <OptRow label={t('prGive')}>
                <Seg value={o.dir} onChange={(dir) => set_({ dir })} options={[['ab', names[0]], ['ba', names[1]], ['mix', t('dirMix')]]} />
              </OptRow>
            )}
            <OptRow label={t('prSheetRow')}>
              <div className="space-y-3 sm:pt-1.5">
                {listed && size === 1 && toggle('fold', 'prFold', 'prFoldHint')}
                {fold && toggle('write', 'prWrite')}
                {canShuffle && (
                  <div className="flex items-center gap-3">
                    {toggle('shuffle', 'prShuffle')}
                    {(o.shuffle || (listed && o.dir === 'mix')) && <button onClick={() => set_({ seeds: { ...o.seeds, [set.id]: seed + 1 } })} className="text-sm underline text-akzent-text">{t('prAgain')}</button>}
                  </div>
                )}
                {test && toggle('key', 'prKey', 'prKeyHint')}
                {test && toggle('head', 'prHead')}
                {kind === 'gap' && toggle('tip', termSet(set) ? 'prTipTerm' : 'prTip')}
                {toggle(hintKey, 'showHints')}
                {(kind === 'sheet' || kind === 'cards') && !forms && toggle('sentences', 'prSentences')}
              </div>
              {listed && size > 1 && <p className={NOTE}>{t('prFoldOff')}</p>}
              {kind === 'gap' && <p className={NOTE}>{t('prGapCount', gapN, words.length)}</p>}
            </OptRow>
          </div>
          <button onClick={print} disabled={noApp} className={`w-full mt-6 px-6 py-3 text-lg ${BTN_PRIMARY}`}>{t('prGo')}</button>
          <p className={NOTE}>{noApp ? t('prNoApp') : `${t('prPick', t(forms ? 'nForms' : 'nWords', words.length))} ${t('prPdf')}`}</p>
          {!forms && words.some((w) => w.img) && <p className="text-xs text-orange mt-1.5">{t('prNoImg')}</p>}
          {stuck && <p className="text-xs text-orange mt-1.5">{t('prStuck')}</p>}
        </div>
        <div ref={list} className="pr-list" style={{ '--pr-s': scale }}>{paper}</div>
      </div>
    </div>
  );
};

PrintPage.api = 1; // = PART.print.api in index.html
GAMES.print = PrintPage;
