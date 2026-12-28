// Headless-Prüfung des Ordner-Wegs (design/js/my-ablage.js + Set-Format von MyVoci):
// die OPFS-Wurzel gilt als verbundener Ordner (Handle in IndexedDB myvoci → kv →
// dir), dann Spiegeln, Nachlesen, Löschen im «Finder», Link. Nach jedem
// ./sync.sh voci laufen lassen:
//   node tools/test-ordner.js
// Braucht Playwright samt Chromium (PLAYWRIGHT=<Pfad zum Paket>, falls nicht
// installiert) und Internet (React, Babel, Tailwind kommen vom CDN).
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const A = require('../design/js/my-ablage.js');
const results = [];
const check = (ok, msg) => { results.push(ok); console.log(`${ok ? '✅' : '❌'} ${msg}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const base = await require('./server.js')();
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(base);
  // Ausgangslage: zwei Sets nur im Browser, OPFS leer und als Ordner verbunden
  await page.evaluate(async () => {
    const root = await navigator.storage.getDirectory();
    for await (const name of root.keys()) await root.removeEntry(name, { recursive: true });
    localStorage.setItem('myvoci', JSON.stringify({
      sets: [
        { id: 's1', title: 'Unité 3 – La maison', dir: 'Französisch/Klasse 2', langs: ['de', 'fr'], words: [{ a: 'das Haus', b: 'la maison' }] },
        { id: 's2', title: 'Lektion 12', dir: '', langs: ['de', 'la'], words: [{ a: 'lieben', b: 'amare' }] },
        { id: 's3', title: 'Lektion 2', dir: '', langs: ['de', 'la'], words: [{ a: 'sein', b: 'esse' }] },
      ],
      folders: ['Leer'],
    }));
    await MyAblage.handleStore('myvoci').save(root); // derselbe Weg wie die App
  });
  const files = () => page.evaluate(async () => {
    const out = [];
    const walk = async (h, p) => { for await (const [n, e] of h.entries()) { if (e.kind === 'directory') { out.push(p + n + '/'); await walk(e, p + n + '/'); } else out.push(p + n); } };
    await walk(await navigator.storage.getDirectory(), '');
    return out.sort();
  });
  const store = () => page.evaluate(() => JSON.parse(localStorage.getItem('myvoci')));
  // Warten auf den Zustand statt fester Pausen: `fn` läuft im Browser, bis es
  // wahr liefert. Selbst abgefragt, weil page.waitForFunction eine async-Funktion
  // sofort als erfüllt nimmt (ein Promise ist «wahr»).
  const until = async (fn, arg, ms = 15000) => {
    for (const end = Date.now() + ms; Date.now() < end; await wait(100)) if (await page.evaluate(fn, arg)) return true;
    throw new Error('Zeitlimit');
  };
  // fertig geschrieben = vorhanden und nicht leer
  const hasFiles = (...paths) => until(async (paths) => {
    const root = await navigator.storage.getDirectory();
    for (const p of paths) {
      let h = root;
      const parts = p.split('/');
      try {
        for (const d of parts.slice(0, -1)) h = await h.getDirectoryHandle(d);
        if (!(await (await h.getFileHandle(parts.at(-1))).getFile()).size) return false;
      } catch { return false; }
    }
    return true;
  }, paths);
  const readFile = (p) => page.evaluate(async (p) => {
    let h = await navigator.storage.getDirectory();
    const parts = p.split('/');
    for (const d of parts.slice(0, -1)) h = await h.getDirectoryHandle(d);
    return (await (await h.getFileHandle(parts.at(-1))).getFile()).text();
  }, p);
  const storeHas = (title, want = true) => until(([t, w]) => (JSON.parse(localStorage.getItem('myvoci')).sets.some((s) => s.title === t)) === w, [title, want]);
  const refocus = () => page.evaluate(() => window.dispatchEvent(new Event('focus')));

  await page.reload();
  // Chromium listet eine Datei, solange sie geschrieben wird, nicht in entries():
  // darum auf das fertige Schreiben warten statt eine Momentaufnahme zu prüfen
  const written = await hasFiles('Französisch/Klasse 2/Unite 3 - La maison.txt', 'Lektion 12.txt', 'Lektion 2.txt').then(() => true, () => false);
  const f = await files();
  check(written, `Sets aus dem Browser landen im Ordner, Namen ohne Umlaute (${f.join(', ')})`);
  const text = await page.evaluate(async () => {
    const r = await navigator.storage.getDirectory();
    const fh = await r.getFileHandle('Lektion 12.txt');
    return (await fh.getFile()).text();
  });
  check(text.startsWith('# Lektion 12\n') && text.includes('F: lieben\nA: amare'), 'Dateiinhalt im Voci-Format');

  const order = (await store()).sets.filter((s) => s.title.startsWith('Lektion')).map((s) => s.title);
  check(order.join() === 'Lektion 2,Lektion 12', `natürlich sortiert (${order.join(' · ')})`);

  // Von Hand angelegte Datei kommt beim Fokus in die Liste und behält ihren Namen
  await page.evaluate(async () => {
    const r = await navigator.storage.getDirectory();
    const w = await (await r.getFileHandle('Fremd.txt', { create: true })).createWritable();
    await w.write('# Von Hand\nSprachen: de → en\n\nF: Hund\nA: dog\n---\n');
    await w.close();
  });
  await refocus();
  await storeHas('Von Hand');
  let st = await store();
  const hand = st.sets.find((s) => s.title === 'Von Hand');
  check(!!hand && hand.file === 'Fremd.txt', 'Datei von Hand erscheint als Set, `file` gemerkt');

  // Im Finder gelöscht → beim Fokus weg
  await page.evaluate(async () => (await navigator.storage.getDirectory()).removeEntry('Lektion 12.txt'));
  await refocus();
  await storeHas('Lektion 12', false);
  st = await store();
  check(!st.sets.some((s) => s.title === 'Lektion 12'), 'im Ordner gelöschtes Set verschwindet');

  // Link: Voci-Format [Titel, Sprachen, Wörter], wird ein eigenes Set und landet im Ordner
  const data = await A.packLink(['Im Restaurant', ['de', 'fr'], [['die Rechnung', "l'addition"]]]);
  await page.goto(`${base}#v=${data}`);
  await storeHas('Im Restaurant');
  st = await store();
  const linked = st.sets.find((s) => s.title === 'Im Restaurant');
  check(!!linked, 'Link wird als eigenes Set übernommen');
  check(await hasFiles(`${linked ? linked.dir + '/' : ''}Im Restaurant.txt`).then(() => true, () => false),
    `Link-Set liegt im Ordner (${linked && linked.dir})`);

  // Erstellen: ein Feld, Vorschau, Titel aus «# Titel»; eine eigene Eingabe bleibt beim Weitertippen
  await page.goto(base);
  await page.click('#create > button');
  const box = page.locator('#create textarea');
  const words = '# Unité 4 – Les vêtements\nSprachen: de → fr\n\nF: das Hemd\nA: la chemise\n---\nKatze\n';
  await box.fill(words);
  const title = page.locator('#previewTitle');
  check(await title.inputValue() === 'Unité 4 – Les vêtements', 'Vorschau übernimmt den Titel aus «# Titel»');
  check((await page.locator('#create .vorschau').innerText()).includes('Katze'), 'Vorschau meldet die unverstandene Zeile');
  await title.fill('Unité 4 – Kleider');
  await box.fill(words + 'F: der Rock\nA: la jupe\n---\n');
  check(await title.inputValue() === 'Unité 4 – Kleider', 'eigener Titel bleibt beim Weitertippen');
  check((await page.locator('#create .vorschau ol li').count()) === 2, 'Vorschau zeigt beide Wörter');
  // eine ganz andere KI-Antwort bringt ihren eigenen Titel mit
  await box.fill('# Lektion 9\nSprachen: de → la\n\nF: Hund\nA: canis\n---\n');
  check(await title.inputValue() === 'Lektion 9', 'neuer Text mit anderem «# Titel»: der eigene Titel weicht');
  await box.fill(words + 'F: der Rock\nA: la jupe\n---\n');
  await title.fill('Unité 4 – Kleider');
  await page.click('#create .vorschau .knopf-1');
  await storeHas('Unité 4 – Kleider');
  check(await hasFiles('Französisch/Klasse 2/Unite 4 - Kleider.txt').then(() => true, () => false),
    'gespeichert nach Sprache abgelegt, Dateiname nach der Namensregel');
  check(!(await page.locator('#create .vorschau').count()) && !(await box.inputValue()), 'nach dem Speichern ist der Kasten leer');
  // Fachbegriffe (`de → de`, `Fach:`) kommen in den Ordner des Fachs, die Datei behält das Fach
  await box.fill('# Kapitel 3 – Die Zelle\nSprachen: de → de\nFach: Biologie\n\nF: Steuerzentrale der Zelle\nA: der Zellkern\n---\n');
  await page.click('#create .vorschau .knopf-1');
  await storeHas('Kapitel 3 – Die Zelle');
  check(await hasFiles('Biologie/Kapitel 3 - Die Zelle.txt').then(() => true, () => false), 'Fachbegriffe nach Fach abgelegt');
  check((await readFile('Biologie/Kapitel 3 - Die Zelle.txt')).includes('Fach: Biologie\n'), 'Datei trägt «Fach: Biologie»');
  // ohne «# Titel» fragt die Vorschau danach, statt ein «Voci» anzulegen
  await box.fill('F: rot\nA: rouge\n---\n');
  check(await title.inputValue() === '', 'ohne «# Titel» bleibt das Titelfeld leer');
  const before = (await store()).sets.length;
  await page.click('#create .vorschau .knopf-1');
  await wait(300);
  check((await store()).sets.length === before && await page.evaluate(() => document.activeElement.id) === 'previewTitle',
    'ohne Titel wird nichts gespeichert, das Titelfeld hat den Fokus');
  check(!(await page.locator('#create input[type=file]').count()), 'ein Feld für Text und Datei, kein «Datei wählen»');
  // Eine Datei ins Feld oder aufs Fenster gezogen: Text sichtbar im Feld, Vorschau
  const dropFile = (sel, name, text) => page.evaluate(([sel, name, text]) => {
    const dt = new DataTransfer();
    dt.items.add(new File([text], name, { type: 'text/plain' }));
    document.querySelector(sel).dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true }));
  }, [sel, name, text]);
  await box.fill('');
  await dropFile('#create textarea', 'Feld.txt', '# Ins Feld\n\nF: blau\nA: bleu\n---\n');
  await page.locator('#create .vorschau').waitFor();
  check(await title.inputValue() === 'Ins Feld' && (await box.inputValue()).includes('F: blau'), 'Datei ins Feld gezogen: Text im Feld, Vorschau');
  await box.fill('');
  await page.evaluate(() => document.querySelector('#create button').click()); // Kasten zu
  await dropFile('body', 'Fenster.txt', 'F: grün\nA: vert\n---\n');
  await page.locator('#create .vorschau').waitFor();
  check(await title.inputValue() === 'Fenster' && (await box.inputValue()).includes('F: grün'), 'Datei aufs Fenster gezogen: Kasten geht auf, Titel aus dem Dateinamen');

  // ---- Freigabe fehlt noch (Chrome fragt nach einem Neustart): was bis dahin im
  // Browser geändert wird, kommt mit «Ordner freigeben» in den Ordner ----
  const write = (p, text) => page.evaluate(async ([p, text]) => {
    const w = await (await (await navigator.storage.getDirectory()).getFileHandle(p, { create: true })).createWritable();
    await w.write(text);
    await w.close();
  }, [p, text]);
  const gone = (p) => readFile(p).then(() => false, () => true);
  const voci = (title, b) => `# ${title}\nSprachen: de → fr\n\nF: rot\nA: ${b}\n---\n`;
  for (const n of ['Alpha', 'Beta', 'Gamma', 'Delta']) await write(`${n}.txt`, voci(n, 'rouge'));
  await page.goto('about:blank');
  await page.goto(base);
  await storeHas('Delta');
  // Knopf «Freigeben» nachstellen: OPFS kennt keine Rückfrage
  await page.addInitScript(() => {
    if (!window.name.startsWith('frei:')) return;
    FileSystemDirectoryHandle.prototype.queryPermission = async () => 'prompt';
    FileSystemDirectoryHandle.prototype.requestPermission = async () => 'granted';
  });
  await page.evaluate(() => { window.name = 'frei:'; });
  const idOf = async (title) => ((await store()).sets.find((s) => s.title === title) || {}).id;
  const edit = async (title, change) => {
    const id = await idOf(title);
    await page.evaluate((id) => { location.hash = '#edit=' + id; }, id);
    await page.locator('input[value="' + title + '"]').waitFor();
    await change();
    await page.getByRole('button', { name: 'Speichern' }).first().click();
    await page.getByText('Meine Voci').first().waitFor();
  };
  await page.reload();
  await page.getByRole('button', { name: 'Ordner freigeben' }).first().waitFor();
  const setAnswer = async (v) => {
    for (const el of await page.locator('textarea, input').filter({ visible: true }).all()) if (await el.inputValue() === 'rouge') { await el.fill(v); return; }
    throw new Error('Feld mit «rouge» nicht gefunden');
  };
  const alphaId = await idOf('Alpha');
  await edit('Alpha', () => setAnswer('rouge vif'));
  await edit('Beta', () => page.locator('input[value="Beta"]').fill('Beta neu'));
  await edit('Gamma', () => setAnswer('rouge ici'));
  await write('Gamma.txt', voci('Gamma', 'rouge ailleurs')); // inzwischen auf dem anderen Mac geändert
  check(!(await readFile('Alpha.txt')).includes('vif'), 'ohne Freigabe bleibt der Ordner unberührt');
  await page.getByRole('button', { name: 'Ordner freigeben' }).first().click();
  await page.getByRole('button', { name: 'Ordner freigeben' }).first().waitFor({ state: 'detached' });
  await wait(300);
  st = await store();
  const first = (title) => ((st.sets.find((s) => s.title === title) || { words: [{}] }).words[0] || {}).b;
  check(first('Alpha') === 'rouge vif' && (await readFile('Alpha.txt')).includes('rouge vif') && await idOf('Alpha') === alphaId,
    'vor der Freigabe bearbeitet: Änderung bleibt und liegt danach im Ordner');
  check(!!(await idOf('Beta neu')) && !(await idOf('Beta')) && await gone('Beta.txt') && !(await gone('Beta neu.txt')), 'vor der Freigabe umbenannt: gilt auch im Ordner');
  check(first('Gamma') === 'rouge ailleurs' && (await readFile('Gamma.txt')).includes('ailleurs'), 'Datei inzwischen auch geändert: der Ordner gilt');
  check(first('Delta') === 'rouge', 'unberührtes Set bleibt');

  // ---- Ordner beim Start nicht lesbar: «Neu laden» muss ihn danach wieder finden ----
  await page.addInitScript(() => {
    if (window.name !== 'kaputt') return;
    const { entries } = FileSystemDirectoryHandle.prototype;
    window.__broken = true;
    FileSystemDirectoryHandle.prototype.entries = function () { if (window.__broken) throw new Error('nicht erreichbar (Test)'); return entries.call(this); };
  });
  await page.evaluate(() => { window.name = 'kaputt'; });
  await page.reload();
  const again = page.getByRole('button', { name: 'Neu laden' }).first();
  await again.waitFor();
  await page.evaluate(() => { window.__broken = false; });
  await again.click();
  check(await again.waitFor({ state: 'detached', timeout: 5000 }).then(() => true, () => false), 'Ordner beim Start nicht erreichbar: «Neu laden» verbindet wieder');

  // ---- Neuer Ordner, dessen erstes Lesen scheitert: «Neu laden» nimmt trotzdem alles mit ----
  await page.evaluate(async () => {
    await MyAblage.handleStore('myvoci').save(null);
    localStorage.setItem('myvoci', JSON.stringify({ sets: [{ id: 'alt', title: 'Aus dem alten Ordner', dir: '', disk: true, words: [{ a: 'rot', b: 'rouge' }] }], folders: [] }));
  });
  await page.reload();
  await page.evaluate(async () => {
    const root = await navigator.storage.getDirectory();
    const fresh = await root.getDirectoryHandle('NeuerOrdner', { create: true });
    window.showDirectoryPicker = async () => fresh;
  });
  await page.getByRole('button', { name: 'Ordner wählen' }).first().click();
  await again.waitFor();
  await page.evaluate(() => { window.__broken = false; });
  await again.click();
  await again.waitFor({ state: 'detached' });
  check(await hasFiles('NeuerOrdner/Aus dem alten Ordner.txt').then(() => true, () => false) && !!(await idOf('Aus dem alten Ordner')),
    'neuer Ordner erst nicht lesbar: Sets aus dem alten bleiben und wandern mit');
  errors.splice(0, errors.length, ...errors.filter((e) => !e.includes('nicht erreichbar (Test)')));

  check(errors.length === 0, `keine Fehler in der Konsole${errors.length ? ': ' + errors.join(' | ') : ''}`);
  await browser.close();
  const ok = results.every(Boolean);
  console.log(ok ? 'ALLES OK' : 'FEHLGESCHLAGEN');
  process.exit(ok ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(1); });
