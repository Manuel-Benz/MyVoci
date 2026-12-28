// Headless-Prüfung von Fehlerfällen aus der Durchsicht vom 28.12.2026: Handschrift
// (verspätete Erkennung, Handballen, Punkt), Zuordnen und Multiple Choice mit
// doppelten Seiten, Sicherung einlesen, Schlüssel, Adresse, zwei Tabs. Nach
// Änderungen an diesen Stellen laufen lassen:
//   node tools/test-uebung.js
// Braucht Playwright samt Chromium (PLAYWRIGHT=<Pfad zum Paket>, falls nicht
// installiert) und Internet (React, Babel, Tailwind kommen vom CDN).
// MyScript wird nachgestellt: keine echte Anfrage, keine echten Schlüssel.
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const results = [];
const check = (ok, msg) => { results.push(!!ok); console.log(`${ok ? '✅' : '❌'} ${msg}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const SETS = [{ id: 's1', title: 'Farben', dir: '', langs: ['de', 'fr'], words: [
  { a: 'das Haus', b: 'la maison' }, { a: 'der Hund', b: 'le chien' }, { a: 'die Katze', b: 'le chat' },
] }];
const OPTS = { mode: 'write', input: 'write', forms: false, dir: 'ab', sel: 'all', range: false, order: 'file', level: 'normal', hints: true, copy: false, exam: false, penOnly: false, timer: 0 };
const KEYS = { app: 'test-app', hmac: 'test-hmac' };
// Nachgestelltes iink: `export` und (mit __hold) `load` warten, bis der Test sie auflöst
const IINK = `window.iink = { Canvas: { load: async () => {
  if (window.__hold) await new Promise((r) => { window.__release = r; });
  return { tool: 'write', clear() {}, destroy() { window.__destroyed = (window.__destroyed || 0) + 1; },
    export: () => new Promise((res) => { window.__ink = (text) => res({ 'text/plain': text }); }) };
} } };`;

(async () => {
  const base = await require('./server.js')();
  const browser = await chromium.launch();
  const context = await browser.newContext();
  await context.route('**/iink.min.js', (route) => route.fulfill({ contentType: 'text/javascript', body: IINK }));
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  // Ein Abschnitt, der hängen bleibt, ist ein Fehler, hält die übrigen aber nicht auf
  const part = async (name, fn) => { try { await fn(); } catch (e) { check(false, `${name}: ${e.message.split('\n')[0]}`); } };

  const seed = (opts = {}, { sets = SETS, folders = [], keys = null } = {}) => page.evaluate(([sets, folders, opts, keys]) => {
    localStorage.clear();
    localStorage.setItem('myvoci', JSON.stringify({ sets, folders }));
    localStorage.setItem('myvoci_practice', JSON.stringify(opts));
    if (keys) localStorage.setItem('myvoci_myscript', JSON.stringify(keys));
  }, [sets, folders, { ...OPTS, ...opts }, keys]);
  const fresh = async (hash = '') => { await page.goto('about:blank'); await page.goto(base + hash); };
  const read = (key, p = page) => p.evaluate((key) => JSON.parse(localStorage.getItem(key)), key);
  const button = (name, p = page) => p.getByRole('button', { name });
  const start = async (p = page) => button(/Üben starten/, p).click();
  const shows = (text, p = page) => p.getByText(text, { exact: true }).first().waitFor();

  await page.goto(base);
  await page.getByText('MyVoci').first().waitFor();

  // ---- reine Funktionen ----
  await part('Funktionen', async () => {
    const pure = await page.evaluate(() => {
      const set = { langs: ['de', 'fr'], words: [{ a: 'die Bank', b: 'la banque' }, { a: 'die Bank', b: 'le banc' }, { a: 'rot', b: 'rouge' }, { a: 'blau', b: 'bleu' }] };
      const head = (line) => parseFile(`# T\nSprachen: de → fr\n${line}\nF: das Haus\nA: la maison\n---\n`, 'T.txt');
      return {
        options: distractors(set, { word: set.words[0], dir: 'ab' }).sort().join(),
        empty: head('Fach:').subject, subject: head('Fach: Biologie').subject,
        langs: parseFile('# T\nSprachen:\nde, fr\nF: das Haus\nA: la maison\n---\n', 'T.txt').langs,
      };
    });
    check(pure.options === 'bleu,rouge', `Multiple Choice: keine zweite richtige Antwort unter den falschen (${pure.options})`);
    check(pure.empty === undefined && pure.subject === 'Biologie', `leere Zeile «Fach:» nimmt nicht die nächste Zeile (${pure.empty})`);
    check(pure.langs === undefined, 'leere Zeile «Sprachen:» nimmt nicht die nächste Zeile');
  });

  // ---- Handschrift mit Kontrolle: die Erkennung kommt erst beim nächsten Wort ----
  await part('Handschrift', async () => {
    await seed({ mode: 'ink', input: 'ink' }, { keys: KEYS });
    await fresh('#local=s1');
    await start();
    await shows('das Haus');
    // Bis die Fläche steht, tut «Prüfen» nichts
    for (let i = 0; i < 50 && !(await page.evaluate(() => !!window.__ink)); i++) { await button(/^Prüfen|Erkenn/).click(); await wait(50); }
    await button('Aufdecken').click();
    await page.getByRole('button', { name: 'Gewusst', exact: true }).click();
    await shows('der Hund');
    await page.evaluate(() => window.__ink('la maison'));
    await wait(300);
    check(await button('Aufdecken').count() === 1 && (await read('myvoci_runde')).pos === 1,
      'verspätete Erkennung trifft nicht das nächste Wort');
    check(await button('Prüfen').isEnabled(), '«Prüfen» ist beim nächsten Wort wieder frei');
    await page.evaluate(() => { window.__ink = null; });
    await button('Prüfen').click();
    await page.evaluate(() => window.__ink('le chien'));
    await shows('Richtig!');
    check((await read('myvoci_runde')).log.join() === '1,1', 'das nächste Wort wird normal erkannt und gewertet');
    // Runde verlassen, solange die Fläche lädt
    await fresh('#local=s1');
    await page.evaluate(() => { window.__hold = true; localStorage.removeItem('myvoci_runde'); });
    await start();
    await page.waitForFunction(() => !!window.__release);
    await button('Beenden').click();
    await button('Beenden').last().click();
    await button(/Üben starten|Runde fortsetzen/).first().waitFor();
    await page.evaluate(() => window.__release());
    await wait(200);
    check(await page.evaluate(() => window.__destroyed) === 1, 'Fläche, die erst nach dem Verlassen fertig lädt, wird abgebaut');
  });

  // ---- Schreibfläche ohne Kontrolle: ein Zeiger aufs Mal, Tippen macht einen Punkt ----
  await part('Schreibfläche', async () => {
    await seed({ mode: 'pen', input: 'pen' });
    await fresh('#local=s1');
    await start();
    const canvas = page.locator('.sketch canvas');
    await canvas.waitFor();
    const ink = await canvas.evaluate((c) => {
      const r = c.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
      const fire = (type, id, kind, x, y) => c.dispatchEvent(new PointerEvent(type, { pointerId: id, pointerType: kind, clientX: r.left + x, clientY: r.top + y, bubbles: true, cancelable: true }));
      const at = (x, y) => c.getContext('2d').getImageData(Math.round(x * dpr), Math.round(y * dpr), 1, 1).data[3] > 0;
      fire('pointerdown', 1, 'pen', 40, 40); fire('pointerup', 1, 'pen', 40, 40);
      const dot = at(40, 40);
      fire('pointerdown', 1, 'pen', 100, 60); fire('pointermove', 1, 'pen', 140, 60);
      fire('pointerdown', 2, 'touch', 240, 160); fire('pointermove', 2, 'touch', 240, 164); // Handballen
      const palm = at(190, 111) || at(190, 112) || at(240, 162);
      fire('pointerup', 2, 'touch', 240, 164);
      fire('pointermove', 1, 'pen', 180, 60);
      const goesOn = at(160, 60);
      fire('pointerup', 1, 'pen', 180, 60);
      fire('pointerdown', 3, 'touch', 40, 120); fire('pointerdown', 1, 'pen', 100, 120); fire('pointermove', 1, 'pen', 140, 120);
      return { dot, palm, goesOn, takesOver: at(120, 120) && !at(70, 120) };
    });
    check(ink.dot, 'Tippen macht einen Punkt (i, ä)');
    check(!ink.palm, 'aufgelegte Hand zieht keine Linie');
    check(ink.goesOn, 'hebt die Hand ab, schreibt der Stift weiter');
    check(ink.takesOver, 'der Stift übernimmt von der Hand, die zuerst lag');
  });

  // ---- Zuordnen mit doppelten Seiten ----
  await part('Zuordnen', async () => {
    const twin = [{ ...SETS[0], words: [{ a: 'gehen', b: 'aller' }, { a: 'laufen', b: 'aller' }, { a: 'rot', b: 'rouge' }] }];
    await seed({ mode: 'match' }, { sets: twin });
    await fresh('#local=s1');
    await start();
    await button('gehen').waitFor();
    // Rechts die obere der beiden gleichen Kacheln, links das jeweils andere Wort
    const { right } = await read('myvoci_runde');
    const other = right.find((i) => i < 2) === 0 ? 'laufen' : 'gehen';
    await button(other).click();
    await button('aller').first().click();
    await wait(100);
    const known = Object.keys((await read('myvoci_progress')).s1);
    check(await button(other).isDisabled() && known.length === 1 && known[0].startsWith(other), 'gleiche Rückseite: gewertet wird das angetippte Wort');
    check(await button('aller').first().isDisabled() && !(await button('aller').last().isDisabled()), 'gleiche Rückseite: grün wird die angetippte Kachel');
    const same = [{ ...SETS[0], words: [{ a: 'die Bank', b: 'la banque' }, { a: 'die Bank', b: 'le banc' }, { a: 'rot', b: 'rouge' }] }];
    await seed({ mode: 'match' }, { sets: same });
    await fresh('#local=s1');
    await start();
    await button('die Bank').first().click();
    await button('le banc').click();
    await wait(100);
    const r = await read('myvoci_runde');
    check(r.matched.length === 1 && !r.errored.length, 'gleiche Vorderseite: jede ihrer Übersetzungen passt');
  });

  // ---- Sicherung einlesen ----
  await part('Sicherung', async () => {
    const word = (a, b) => ({ a, b });
    await seed({}, { sets: [
      { id: 'x1', title: 'Unité 3', dir: '', langs: ['de', 'fr'], subject: 'Neu', words: [word('das Haus', 'la maison')] },
      { id: 'x2', title: 'Verschoben', dir: 'Neu', langs: ['de', 'fr'], words: [word('rot', 'rouge')] },
    ] });
    await fresh();
    await page.getByText('Meine Voci').first().waitFor();
    const file = JSON.stringify({ app: 'myvoci', version: 1, folders: [], sets: [
      { id: 'b1', title: 'Unite 3', dir: '', langs: ['de', 'fr'], subject: 'Alt', disk: true, words: [word('das Haus', 'la maison'), word('der Hund', 'le chien')] },
      { id: 'x2', title: 'Verschoben', dir: 'Alt', langs: ['de', 'fr'], disk: true, file: 'Fremd.txt', words: [word('blau', 'bleu')] },
    ], progress: { b1: {}, x2: { k: { ok: 1, bad: 0, box: 2, last: 5, lastOk: true } } } });
    await page.evaluate((text) => {
      const dt = new DataTransfer();
      dt.items.add(new File([text], 'MyVoci-Sicherung.json', { type: 'application/json' }));
      document.body.dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true }));
    }, file);
    await page.getByText(/Sicherung eingelesen/).waitFor();
    const { sets } = await read('myvoci');
    const u = sets.filter((s) => /^Unit/.test(s.title));
    check(u.length === 1 && u[0].id === 'x1' && u[0].words.length === 2 && u[0].subject === 'Neu', 'gleicher Dateiname = dasselbe Set: Wörter ergänzt, Angaben von heute bleiben');
    check(sets.length === 3 && new Set(sets.map((s) => s.id)).size === 3, 'seither verschobenes Set: jedes Set behält eine eigene id');
    const old = sets.find((s) => s.dir === 'Alt');
    check(old && !old.disk && !old.file, 'Ordner-Buchführung einer alten Sicherung gilt nicht');
    check(old && (await read('myvoci_progress'))[old.id], 'der Lernstand hängt am eingelesenen Set');
  });

  // ---- Editor: von Hand benannte Datei ----
  await part('Editor', async () => {
    const w = [{ a: 'rot', b: 'rouge' }];
    await seed({}, { sets: [{ id: 'e1', title: 'Eins', dir: 'A', file: 'Fremd.txt', words: w }, { id: 'e2', title: 'Zwei', dir: '', file: 'Fremd.txt', words: w }], folders: ['A'] });
    await fresh('#edit=e2');
    await page.locator('select').first().selectOption('A');
    await button('Speichern').first().click();
    await wait(200);
    check((await read('myvoci')).sets.find((s) => s.id === 'e2').dir === '' && await page.getByText('In diesem Ordner gibt es schon').count() === 1,
      'Verschieben auf eine gleichnamige Datei wird abgelehnt, nicht überschrieben');
  });

  // ---- Adresse und Schlüssel ----
  await part('Adresse', async () => {
    await seed();
    await fresh('#local=s1&mode=choice&l=de');
    await button('Einstellungen').click();
    await button('English').click();
    const hash = await page.evaluate(() => location.hash);
    check(hash.includes('mode=choice') && hash.includes('l=en') && !hash.includes('l=de'), `Sprache umstellen behält die Optionen des Links (${hash})`);
  });
  await part('Schlüssel', async () => {
    await seed();
    await fresh();
    await page.getByText('Meine Voci').first().waitFor();
    await page.evaluate((k) => { location.hash = keysLink(k).split('#')[1]; }, KEYS);
    await wait(300);
    check((await read('myvoci_myscript') || {}).app === KEYS.app && !(await page.evaluate(() => location.hash)).includes('k='),
      'Schlüssel-Link bei offener App: übernommen und aus der Adresse weg');
    check(await page.getByText(/MyScript-Schlüssel übernommen/).count() === 1, 'und gemeldet');
    for (const [how, close] of [['Klick daneben', () => page.mouse.click(5, 500)], ['Esc', () => page.keyboard.press('Escape')]]) {
      await seed();
      await fresh('#local=s1');
      await button('Einstellungen').click();
      const field = page.getByLabel('Application Key');
      await field.pressSequentially('abc');
      await close();
      await field.waitFor({ state: 'detached' });
      check((await read('myvoci_myscript') || {}).app === 'abc', `Schlüsselfeld: Eingabe gilt auch, wenn das Kästchen zugeht (${how})`);
    }
  });

  // ---- zwei Tabs ----
  await part('Zwei Tabs', async () => {
    await seed();
    await fresh('#local=s1');
    const two = await context.newPage();
    two.setDefaultTimeout(15000);
    await two.goto(base + '#local=s1');
    await button(/Üben starten/, two).waitFor();
    const answer = async (p, text) => { await p.locator('input[placeholder="Antwort eintippen"]').fill(text); await button('Prüfen', p).click(); await shows('Richtig!', p); };
    await start();
    await answer(page, 'la maison');
    await wait(200);
    await start(two).catch(() => {});
    await shows('das Haus', two);
    await answer(two, 'la maison');
    const p = Object.values((await read('myvoci_progress')).s1);
    check(p.length === 1 && p[0].ok === 2, `Lernstand aus dem anderen Tab geht nicht verloren (${p[0] && p[0].ok} richtige)`);
    await two.close();
  });

  check(errors.length === 0, `keine Fehler in der Konsole${errors.length ? ': ' + errors.join(' | ') : ''}`);
  await browser.close();
  const ok = results.every(Boolean);
  console.log(ok ? 'ALLES OK' : 'FEHLGESCHLAGEN');
  process.exit(ok ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(1); });
