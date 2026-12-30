// Headless-Prüfung des Druckens (drucken.jsx): jede Blattart als PDF, Zahl und
// Format der Seiten, Rückseiten der Kärtchen, Lösungen, Mischung, Auswahl.
// Nach Änderungen an drucken.jsx laufen lassen:
//   node tools/test-druck.js            (PDF=<Ordner> legt die PDFs dort ab)
// Braucht Playwright samt Chromium (PLAYWRIGHT=<Pfad zum Paket>, falls nicht
// installiert) und Internet (React, Babel, Tailwind kommen vom CDN).
const fs = require('fs');
const path = require('path');
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const results = [];
const check = (ok, msg) => { results.push(!!ok); console.log(`${ok ? '✅' : '❌'} ${msg}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const BASE = [['das Haus', 'la maison', "J'habite dans une grande maison."], ['gehen', 'aller / marcher', "Je *vais* à l'école à pied."],
  ['der Hund', 'le chien', 'Le chien dort dans le jardin.'], ['die Katze', 'le chat', 'Le chat est sur la table.'],
  ['heute', "aujourd'hui", "Aujourd'hui, il fait beau."], ['die Schule', "l'école", null]];
const STORE = {
  sets: [
    { id: 's1', title: 'Unité 3 – La maison', dir: '', langs: ['de', 'fr'], words: Array.from({ length: 45 }, (_, i) => {
      const [a, b, s] = BASE[i % 6];
      return { a: `${a} ${i + 1}`, b: `${b}${i < 6 ? '' : ` ${i + 1}`}`, ...(s && i < 6 ? { s: [s] } : {}), ...(i % 3 ? {} : { h: 'f.' }) };
    }) },
    { id: 's2', title: 'Verben', dir: '', langs: ['de', 'la'], words: [['lieben', 'amare', 'am'], ['loben', 'laudare', 'laud'], ['rufen', 'vocare', 'voc']].map(([a, b, x]) => (
      { a, b, f: { r: ['1. Sg.', '2. Sg.', '3. Sg.', '1. Pl.', '2. Pl.', '3. Pl.'], c: ['Präsens', 'Perfekt'], t: [['o', 'avi'], ['as', 'avisti'], ['at', 'avit'], ['amus', 'avimus'], ['atis', 'avistis'], ['ant', 'averunt']].map((r) => r.map((e) => x + e)) } })) },
    { id: 's3', title: 'Zelle', dir: '', langs: ['de', 'de'], subject: 'Biologie', words: [
      { a: 'Kraftwerk der Zelle: stellt aus Zucker und Sauerstoff Energie bereit, die für alle anderen Vorgänge in der Zelle gebraucht wird, und hat eine doppelte Membran', b: 'Mitochondrium', s: ['Das Mitochondrium hat eine doppelte Membran.'] },
      { a: 'Ort der Fotosynthese', b: 'Chloroplast' },
      { a: '1. lesen\n2. sammeln\n3. auswählen', b: 'legere', all: true },
      { a: 'langes Wort', b: 'Desoxyribonukleinsäurepolymerase' },
    ] },
    // Grenzfälle: lange Lücke, viele verlangte Punkte, sehr langer Text, lange Tabelle
    { id: 's4', title: 'Grenzen', dir: '', langs: ['de', 'fr'], words: [
      { a: 'es ist wichtig, dass', b: "il est extrêmement important que tout le monde vienne à l'heure", s: ["Pour moi, *il est extrêmement important que tout le monde vienne à l'heure* demain."] },
      { a: 'viel', b: Array.from({ length: 11 }, (_, i) => `${i + 1}. Punkt ${i + 1}`).join('\n'), all: true },
      { a: 'Ein sehr langer Satz, der als ganze Wendung gelernt werden muss. '.repeat(10), b: 'x' },
    ] },
    { id: 's5', title: 'Lange Tabelle', dir: '', langs: ['de', 'la'], words: [
      { a: 'gut', b: 'bonus', f: { r: Array.from({ length: 30 }, (_, i) => `Zeile ${i + 1}`), c: ['m', 'f', 'n'], t: Array.from({ length: 30 }, (_, i) => ['us', 'a', 'um'].map((e) => `bon${e}${i + 1}`)) } },
    ] },
    // Dreistellige Nummern, Hinweise auf beiden Seiten, Bild, «/» in einer Definition
    { id: 's6', title: 'Viele', dir: '', langs: ['de', 'fr'], words: Array.from({ length: 120 }, (_, i) => ({ a: `Wort ${i + 1}`, b: `mot ${i + 1}`,
      ...(i ? {} : { hb: 'von der Lösung', img: 'https://example.org/bild.png' }), ...(i === 1 ? { b: 'zurückgelegter Weg pro Zeit, gemessen in m/s oder km/h, bei gleichförmiger Bewegung immer gleich gross' } : {}) })) },
    { id: 's7', title: 'Zeiten', dir: '', langs: ['de', 'la'], words: [
      { a: 'loben', b: 'laudare', f: { r: ['1. Sg.', '2. Sg.', '3. Sg.', '1. Pl.', '2. Pl.', '3. Pl.'], c: ['Präsens', 'Imperfekt', 'Futur I', 'Perfekt', 'Plusquamperfekt', 'Futur II'],
        t: ['laudo laudabam laudabo laudavi laudaveram laudavero', 'laudas laudabas laudabis laudavisti laudaveras laudaveris', 'laudat laudabat laudabit laudavit laudaverat laudaverit', 'laudamus laudabamus laudabimus laudavimus laudaveramus laudaverimus', 'laudatis laudabatis laudabitis laudavistis laudaveratis laudaveritis', 'laudant laudabant laudabunt laudaverunt laudaverant laudaverint'].map((x) => x.split(' ')) } },
      { a: 'viel', b: 'multus', f: { r: Array.from({ length: 50 }, (_, i) => `Z ${i + 1}`), c: [], t: Array.from({ length: 50 }, (_, i) => [`form${i + 1}`]) } },
    ] },
  ],
  folders: [],
};

(async () => {
  const base = await require('./server.js')();
  const browser = await chromium.launch();
  const errors = [];
  const dir = process.env.PDF;
  if (dir) fs.mkdirSync(dir, { recursive: true });
  const page = await (await browser.newContext({ colorScheme: 'dark' })).newPage();
  page.setDefaultTimeout(15000);
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.addInitScript((store) => localStorage.setItem('myvoci', JSON.stringify(store)), STORE);
  await page.goto(base);
  await page.getByText('Meine Voci').first().waitFor();

  // Ein Abschnitt, der hängen bleibt, ist ein Fehler, hält die übrigen aber nicht auf
  const part = async (name, fn) => { try { await fn(); } catch (e) { check(false, `${name}: ${e.message.split('\n')[0]}`); } };
  const button = (name) => page.getByRole('button', { name });
  // Adresse mit diesen Einstellungen öffnen, ohne die App neu zu laden
  const go = async (hash, druck = {}, opts = {}) => {
    await page.evaluate(([druck, opts]) => {
      localStorage.setItem('myvoci_druck', JSON.stringify(druck));
      localStorage.setItem('myvoci_practice', JSON.stringify(opts));
      location.hash = '';
    }, [druck, opts]);
    await page.getByText('Meine Voci').first().waitFor();
    await page.evaluate((hash) => { location.hash = hash; }, hash);
  };
  const setPage = async (id, druck, opts) => {
    await go(`#local=${id}`, druck, opts);
    await button(/Blatt einrichten/).waitFor();
  };
  const open = async (id, druck, opts) => {
    await setPage(id, druck, opts);
    await button(/Blatt einrichten/).click();
    await page.locator('.pr-sheet').first().waitFor();
    await page.evaluate(() => document.fonts.ready);
    await wait(50);
  };
  // PDF schreiben: Seitenzahl und Format stehen im Klartext darin
  const pdf = async (name) => {
    const buf = await page.pdf({ preferCSSPageSize: true, ...(dir ? { path: path.join(dir, `${name}.pdf`) } : {}) });
    const text = buf.toString('latin1');
    const boxes = [...text.matchAll(/\/MediaBox\s*\[\s*0 0 ([\d.]+) ([\d.]+)/g)];
    return { pages: (text.match(/\/Type\s*\/Page\b(?!s)/g) || []).length, a4: boxes.length > 0 && boxes.every((m) => Math.abs(m[1] - 595) < 2 && Math.abs(m[2] - 842) < 2) };
  };
  const sheets = () => page.locator('.pr-sheet').count();
  // Nichts darf über das Blatt oder aus dem Kärtchen ragen
  const over = () => page.evaluate(() => [...document.querySelectorAll('.pr-sheet')].filter((s) => {
    const r = s.getBoundingClientRect(), k = r.width / s.offsetWidth, pad = 9.5 * 96 / 25.4 * k;
    return [...s.querySelectorAll('.pr-row, .pr-tab, .pr-gap, .pr-gap i')].some((x) => { const b = x.getBoundingClientRect(); return b.bottom > r.bottom - pad || b.right > r.right - pad + 1; })
      || [...s.querySelectorAll('.pr-card > div')].some((x) => { const b = x.getBoundingClientRect(), c = x.parentElement.getBoundingClientRect(); return b.top < c.top || b.bottom > c.bottom || x.scrollWidth > x.parentElement.clientWidth; });
  }).length);
  const fine = async (name, more = true, note = '') => {
    const n = await sheets(), out = await pdf(name), bad = await over();
    check(n > 0 && out.pages === n && out.a4 && !bad && more, `${name}: ${out.pages} Seiten für ${n} Blätter, A4 ${out.a4}, übergelaufen ${bad}${note && `, ${note}`}`);
  };
  const rows = () => page.evaluate(() => [...document.querySelectorAll('.pr-sheet .pr-row, .pr-sheet .pr-gap')].map((r) => r.innerText.replace(/\s+/g, ' ').trim()));

  await part('Spickzettel', async () => {
    for (const n of [1, 2, 3]) {
      await open('s1', { kind: 'sheet', sheet: n, sentences: n === 1 });
      const all = await rows();
      await fine(`spick-${n}`, all.length === 45, `${all.length} Zeilen`);
    }
  });
  await part('Üben', async () => {
    for (const n of [1, 2, 3]) {
      await open('s1', { kind: 'practice', practice: n, head: true, key: true, dir: n === 2 ? 'mix' : 'ba', shuffle: n === 3 });
      const all = await rows();
      await fine(`ueben-${n}`, all.length === 90 && (await page.locator('.pr-test').count()) === 1, `${all.length / 2} Aufgaben samt Lösungen`);
      // Frage k und Lösung k: gleiche Nummer, gleiches Wort
      check(all.slice(0, 45).every((q, k) => {
        const [, nr, word] = q.match(/^(\d+\.) (.*?)(?: \(f\.\))?$/);
        return all[45 + k].startsWith(`${nr} `) && all[45 + k].endsWith(` — ${word}`);
      }), `ueben-${n}: Lösungen gleich nummeriert`);
      // Nummer und Wort auf einer Grundlinie, Zeile so breit wie der Kopf
      const { off, right } = await page.evaluate(() => {
        const s = document.querySelector('.pr-sheet'), mm = s.getBoundingClientRect().width / 210, row = s.querySelector('.pr-row');
        const base = (el) => { const x = document.createElement('span'); x.style.cssText = 'display:inline-block'; el.prepend(x); const y = x.getBoundingClientRect().bottom; x.remove(); return y; };
        const last = [...s.querySelectorAll('.pr-cols > div')].pop().querySelector('.pr-row');
        return { off: Math.abs(base(row.children[0]) - base(row.children[1])) / mm, right: Math.abs(last.getBoundingClientRect().right - s.querySelector('.pr-top').getBoundingClientRect().right) / mm };
      });
      check(!all.slice(0, 45).some((x) => x.includes('(f.)')), `ueben-${n}: mit Testkopf keine Hinweise`);
      check(off < 0.1 && right < 0.2, `ueben-${n}: Nummer auf der Grundlinie (${off.toFixed(2)} mm), Zeile bis zum Rand (${right.toFixed(2)} mm)`);
    }
  });
  await part('Umklappen', async () => {
    for (const write of [true, false]) {
      await open('s1', { kind: 'practice', practice: 1, fold: true, write, key: true, head: true });
      const mid = await page.evaluate(() => {
        const s = document.querySelector('.pr-sheet').getBoundingClientRect(), cells = [...document.querySelector('.pr-sheet .pr-row').children].map((x) => x.getBoundingClientRect()), half = s.left + s.width / 2;
        return cells.pop().left > half && cells.pop().right <= half + 0.5;
      });
      await fine(`falten-${write ? 'schreiben' : 'lesen'}`, (await rows()).length === 45 && (await page.locator('.pr-fold').count()) === (await sheets()) && mid, 'Lösung rechts vom Falz');
    }
  });
  await part('Lückentext', async () => {
    await open('s1', { kind: 'gap', key: true });
    const all = await rows();
    await fine('luecken', all.length === 10 && !all[1].includes('vais') && all[6].includes('vais'), 'Lücke zeigt die Form nicht, Lösung schon');
  });
  await part('Kärtchen', async () => {
    for (const n of [2, 3, 4]) {
      await open('s1', { kind: 'cards', cards: n, sentences: true });
      // Rückseite gespiegelt: Platz (Reihe, Spalte) vorn = (Reihe, letzte − Spalte) hinten
      const ok = await page.evaluate((n) => {
        const all = [...document.querySelectorAll('.pr-sheet')].map((s) => [...s.querySelectorAll('.pr-card')].map((c) => c.innerText));
        let seen = 0;
        for (let p = 0; p < all.length; p += 2) for (let i = 0; i < all[p].length; i++) {
          const front = all[p][i], back = all[p + 1][i - (i % n) + (n - 1 - (i % n))];
          if (!front !== !back) return false;
          if (front) { seen++; const k = +front.match(/\d+/)[0], w = JSON.parse(localStorage.getItem('myvoci')).sets[0].words[k - 1]; if (!back.startsWith(w.b)) return false; }
        }
        return seen;
      }, n);
      await fine(`karten-${n}`, ok === 45, `${ok} Kärtchen mit passender Rückseite`);
    }
  });
  await part('Wortformen', async () => {
    await open('s2', { kind: 'sheet', sheet: 2 }, { forms: true });
    await fine('formen-spick', (await page.locator('.pr-cols .pr-tab').count()) === 3);
    await button(/^Üben/).click();
    await wait(50);
    const cells = await page.locator('.pr-cols td').allInnerTexts();
    check(cells.length === 36 && cells.every((x) => !x), 'Wortformen üben: Zellen leer');
    await page.getByText('Lösungsblatt am Schluss').click();
    await fine('formen-ueben', (await page.locator('.pr-cols .pr-tab').count()) === 6);
  });
  await part('Fachbegriffe', async () => {
    for (const [name, druck] of Object.entries({ 'fach-spick': { kind: 'sheet', sheet: 3 }, 'fach-ueben': { kind: 'practice', practice: 1, dir: 'ba', key: true }, 'fach-falten': { kind: 'practice', practice: 1, fold: true }, 'fach-karten': { kind: 'cards', cards: 4 } })) {
      await open('s3', druck);
      await fine(name);
    }
  });
  await part('Grenzfälle', async () => {
    await open('s4', { kind: 'gap' });
    await fine('lange-luecke');
    await open('s4', { kind: 'practice', practice: 1 });
    const lines = await page.locator('.pr-cols .pr-row').nth(1).locator('.pr-write i').count();
    await fine('viele-punkte', lines === 11, `${lines} Linien für 11 Punkte`);
    await open('s4', { kind: 'cards', cards: 4 });
    await fine('voller-karten');
    await open('s5', { kind: 'practice', practice: 1, head: true }, { forms: true });
    await fine('lange-tabelle');
    // Neu gezeichnet, während die Druckregeln gelten: die Blätter bleiben
    await open('s1', { kind: 'sheet', sheet: 1 });
    const n = await sheets();
    await page.emulateMedia({ media: 'print' });
    try {
      // Der Schalter ist dann verborgen, darum über das DOM. Erst er zeichnet die Blätter neu
      await page.evaluate(() => [...document.querySelectorAll('.pr-page label')].find((l) => /Hinweise/.test(l.textContent)).click());
      await wait(100);
      check(n > 1 && !(await rows()).some((x) => x.includes('(f.)')) && (await sheets()) === n, 'beim Drucken neu gezeichnet: gleich viele Blätter');
    } finally { await page.emulateMedia({ media: null }); } // nicht «screen»: so druckte auch `pdf` danach
  });
  await part('Nummern, Linien, breite Tabellen', async () => {
    await open('s6', { kind: 'practice', practice: 2, key: true });
    const { broken, lines } = await page.evaluate(() => ({
      broken: [...document.querySelectorAll('.pr-sheet .pr-nr')].filter((x) => { const r = document.createRange(); r.selectNodeContents(x); return new Set([...r.getClientRects()].map((b) => Math.round(b.top))).size > 1; }).length,
      lines: document.querySelectorAll('.pr-sheet .pr-row')[1].querySelectorAll('.pr-write i').length,
    }));
    await fine('viele', !broken && lines > 2 && (await rows()).some((x) => x.startsWith('1. mot 1 (von der Lösung)')), `${broken} Nummern umgebrochen, ${lines} Linien trotz «m/s», Hinweis zur Lösung`);
    check(await page.getByText('Bilder werden nicht gedruckt').count() === 1, 'Bilder: es steht da, dass sie fehlen');
    for (const n of [1, 2, 3]) {
      await open('s7', { kind: 'sheet', sheet: n }, { forms: true });
      const { split, rowsN } = await page.evaluate(() => {
        let split = 0;
        for (const c of document.querySelectorAll('.pr-cols th, .pr-cols td')) {
          const node = c.firstChild;
          if (node) for (const m of node.data.matchAll(/\S+/g)) { const r = document.createRange(); r.setStart(node, m.index); r.setEnd(node, m.index + m[0].length); if (r.getClientRects().length > 1) split++; }
        }
        return { split, rowsN: document.querySelectorAll('.pr-cols td').length };
      });
      await fine(`zeiten-${n}`, !split && rowsN === 36 + 50, `${split} Wörter getrennt, ${rowsN} von 86 Formen`);
    }
  });
  await part('Seite', async () => {
    // Auswahl der Set-Seite, Einstellungen, zurück
    await open('s1', { kind: 'unsinn', sheet: 9 }, { range: true, from: 3, to: 7, mode: 'gap' });
    check((await rows()).length === 5, 'gedruckt wird der gewählte Bereich, auch bei Modus Lückentext');
    await button(/^Üben/).click();
    await open('s1', { kind: 'practice', hints: false });
    const plain = await rows();
    await page.getByText('Zufällige Reihenfolge').click();
    const before = await rows();
    check(JSON.stringify(before) !== JSON.stringify(plain) && JSON.stringify([...before].map((x) => x.replace(/^\d+/, '')).sort()) === JSON.stringify(plain.map((x) => x.replace(/^\d+/, '')).sort()), 'gemischt: andere Reihenfolge, gleiche Wörter');
    await page.getByText('Testkopf (Name').click();
    check(JSON.stringify(await rows()) === JSON.stringify(before), 'Mischung bleibt, wenn man etwas anderes umstellt');
    await page.evaluate(() => scrollTo(0, 500));
    await button(/Zum Set/).click();
    await page.evaluate(() => scrollTo(0, 500));
    await page.evaluate(() => [...document.querySelectorAll('button')].find((x) => /Blatt einrichten/.test(x.textContent)).click());
    await page.locator('.pr-sheet').first().waitFor();
    check(JSON.stringify(await rows()) === JSON.stringify(before), 'Mischung bleibt nach dem Verlassen der Seite');
    check(await page.evaluate(() => scrollY === 0), 'zweites Öffnen: oben, nicht mitten in der Vorschau');
    await button('neu mischen').click();
    check(JSON.stringify(await rows()) !== JSON.stringify(before), 'neu mischen: andere Reihenfolge');
    check((await page.title()).includes('Üben'), 'Name der PDF-Datei');
    await page.evaluate(() => { window.print = () => { window.__druck = 1; }; });
    await button('Drucken / PDF').click();
    check(await page.evaluate(() => window.__druck === 1), 'Knopf öffnet den Druckdialog');
    if (dir) await page.screenshot({ path: path.join(dir, 'seite.png') });
    await page.setViewportSize({ width: 390, height: 800 });
    await wait(50);
    check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'Handy: nichts ragt über den Rand');
    if (dir) await page.screenshot({ path: path.join(dir, 'handy.png'), fullPage: true });
    await button(/Zum Set/).click();
    await button(/Üben starten/).waitFor();
    check((await page.title()) === 'MyVoci' && !(await page.evaluate(() => [...document.querySelectorAll('style')].some((x) => x.textContent.includes('.pr-sheet')))), 'zurück: Titel und Druckregeln wieder weg');
  });
  await part('Link', async () => {
    // Von Hand gewählter Bereich überlebt das Drucken, auch wenn der Link «alle» sagt
    await go('#local=s1&mode=write&sel=all&range=0');
    await button(/Blatt einrichten/).waitFor();
    await page.getByText('nur einen Bereich').click();
    await page.locator('input[type=number]').nth(1).fill('7');
    await button(/Blatt einrichten.*7/).click();
    await button(/Zum Set/).click();
    check(await button(/Blatt einrichten.*7 /).count() === 1, 'zurück vom Drucken: der gewählte Bereich bleibt');
  });
  await part('Druck-Link', async () => {
    // Wie der Druckknopf in MyPath: `print=1` öffnet die Druckseite, auch vor `go=1`
    const own = { sel: 'all', range: true, from: 1, to: 3, forms: true, level: 'strict' };
    await go('#local=s1&hints=0&go=1&print=1', {}, own);
    await page.locator('.pr-sheet').first().waitFor();
    check((await rows()).length === 45, 'Druck-Link: ganzes Set trotz gemerktem Bereich, geht vor go=1');
    await button(/Zum Set/).click();
    check(await button(/Blatt einrichten.*45 /).count() === 1 && await button(/Üben starten/).count() === 1, 'Druck-Link: «Zum Set» führt auf die Set-Seite, keine Runde startet');
    check(await page.evaluate(() => JSON.parse(localStorage.getItem('myvoci_practice')).to) === 3, 'Druck-Link: die gemerkte Wahl bleibt');
    await go('#local=s1&mode=write&sel=all&range=1&from=2&to=6&print=1');
    await page.locator('.pr-sheet').first().waitFor();
    check((await rows()).length === 5, 'Druck-Link mit Übung: ihre Auswahl');
    await go('#local=s2&sel=all&range=0&forms=1&print=1');
    await page.locator('.pr-sheet .pr-tab').first().waitFor();
    check(await page.locator('.pr-sheet .pr-tab').count() === 3, 'Druck-Link mit Wortformen: Tabellen');
    await go('#local=s1&sel=wrong&range=0&go=1&print=1');
    await button(/Blatt einrichten/).waitFor();
    check(!(await sheets()), 'Druck-Link ohne passende Wörter: Set-Seite');
  });
  check(errors.length === 0, `keine Fehler in der Konsole${errors.length ? ': ' + errors.join(' | ') : ''}`);

  await part('Laden', async () => {
    // Datei lädt langsam bzw. nicht: es gibt einen Weg zurück, danach springt nichts mehr um
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.route('**/drucken.jsx', async (route) => { await wait(600); await route.continue(); });
    await page.reload();
    await setPage('s1', {});
    await button(/Blatt einrichten/).click();
    await button(/Zum Set/).click();
    await button(/Üben starten/).click();
    await page.getByPlaceholder('Antwort eintippen').waitFor();
    await wait(1000);
    check((await page.getByPlaceholder('Antwort eintippen').count()) === 1 && !(await sheets()), 'langsam geladen: die inzwischen gestartete Runde bleibt');
    await page.unroute('**/drucken.jsx');
    await page.route('**/drucken.jsx', (route) => route.abort());
    await page.reload();
    await setPage('s1', {});
    await button(/Blatt einrichten/).click();
    await page.getByText('liess sich nicht laden').waitFor();
    await button(/Zum Set/).click();
    check(await button(/Üben starten/).count() === 1, 'nicht geladen: Meldung und Weg zurück');
  });

  await browser.close();
  const ok = results.every(Boolean);
  console.log(ok ? 'ALLES OK' : 'FEHLGESCHLAGEN');
  process.exit(ok ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(1); });
