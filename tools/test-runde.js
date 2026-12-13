// Headless-Prüfung von «Runde fortsetzen» (`myvoci_runde`) und der Pause aus
// MyPath: Runde starten, antworten, neu laden, fortsetzen, beenden — in
// Schreiben, Prüfung, Zuordnen und Tabelle; dazu die reinen Funktionen
// (`packRound`/`unpackRound`) und eingebettet der Speicher über MyPath samt
// `pause`/`weiter`. Nach Änderungen an den Runden laufen lassen:
//   node tools/test-runde.js
// Braucht Playwright samt Chromium (PLAYWRIGHT=<Pfad zum Paket>, falls nicht
// installiert) und Internet (React, Babel, Tailwind kommen vom CDN).
const path = require('path');
const { spawn } = require('child_process');
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const PORT = 8772;
const base = `http://127.0.0.1:${PORT}/`;
const results = [];
const check = (ok, msg) => { results.push(!!ok); console.log(`${ok ? '✅' : '❌'} ${msg}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const STORE = {
  sets: [
    { id: 's1', title: 'Farben und Tiere', dir: '', langs: ['de', 'fr'], words: [
      { a: 'das Haus', b: 'la maison' }, { a: 'der Hund', b: 'le chien' }, { a: 'die Katze', b: 'le chat' },
      { a: 'blau', b: 'bleu' }, { a: 'rot', b: 'rouge' }, { a: 'grün', b: 'vert' },
    ] },
    { id: 's2', title: 'Verben', dir: '', langs: ['de', 'la'], words: [
      { a: 'lieben', b: 'amare', f: { r: ['1. Sg.', '2. Sg.'], c: [], t: [['amo'], ['amas']] } },
      { a: 'loben', b: 'laudare', f: { r: ['1. Sg.', '2. Sg.'], c: [], t: [['laudo'], ['laudas']] } },
    ] },
  ],
  folders: [],
};
const OPTS = { mode: 'write', input: 'write', forms: false, dir: 'ab', sel: 'all', range: false, order: 'file', level: 'normal', hints: true, copy: false, exam: false, timer: 0 };

(async () => {
  const server = spawn('python3', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1'],
    { cwd: path.join(__dirname, '..'), stdio: 'ignore' });
  process.on('exit', () => server.kill());
  for (let i = 0; i < 100; i++) { try { await fetch(base); break; } catch { await wait(50); } }
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  // Wie oft die Runde geschrieben wird, zählt pro Seitenaufbau
  await page.addInitScript(() => {
    window.__writes = 0;
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) { if (k === 'myvoci_runde') window.__writes++; return set.call(this, k, v); };
  });

  const seed = (opts = {}, keep = false) => page.evaluate(([store, opts, keep]) => {
    if (!keep) localStorage.clear();
    localStorage.setItem('myvoci', JSON.stringify(store));
    localStorage.setItem('myvoci_practice', JSON.stringify(opts));
  }, [STORE, { ...OPTS, ...opts }, keep]);
  // Ganz neu laden: ein blosser Wechsel des Fragments baute die Seite nicht neu
  const fresh = async (hash) => { await page.goto('about:blank'); await page.goto(base + hash); };
  const saved = (p = page) => p.evaluate(() => JSON.parse(localStorage.getItem('myvoci_runde')));
  const progress = () => page.evaluate(() => JSON.parse(localStorage.getItem('myvoci_progress') || '{}'));
  const button = (name, p = page) => p.getByRole('button', { name });
  const start = () => button(/Üben starten/).click();
  const resume = async () => { await button('Runde fortsetzen').click(); };
  const offer = () => button('Runde fortsetzen');
  const hint = () => page.locator('h2:has-text("Angefangene Runde") + p').innerText();
  const answer = async (text, p = page) => { await p.locator('input[placeholder="Antwort eintippen"]').fill(text); await button('Prüfen', p).click(); };
  const next = (p = page) => button(/^Weiter/, p).click();
  const shows = (text, p = page) => p.getByText(text, { exact: true }).first().waitFor();

  await page.goto(base);
  await page.getByText('MyVoci').first().waitFor();

  // ---- reine Funktionen ----
  const pure = await page.evaluate((store) => {
    const set = store.sets[0], forms = store.sets[1];
    const opts = normOpts({ ...DEFAULT_OPTS, mode: 'write', order: 'file' });
    const w = set.words, item = (i, dir = 'ab', retry = false) => ({ word: w[i], dir, retry });
    const queue = [item(0), item(1, 'ba'), item(2), item(1, 'ba', true)];
    const state = { queue, pos: 2, log: [{ item: queue[0], ok: true, input: 'la maison', solution: 'la maison' }, { item: queue[1], ok: false, input: 'x', solution: 'der Hund' }], leaves: 0, watched: false, secs: 42 };
    const raw = JSON.parse(JSON.stringify(packRound('s1', set, opts, w.slice(0, 3), state, 1000)));
    const back = unpackRound(raw, 's1', set, 2000);
    const exam = { ...opts, exam: true };
    const rawExam = JSON.parse(JSON.stringify(packRound('s1', set, exam, w.slice(0, 3), { ...state, leaves: 2, watched: true }, 1000)));
    const backExam = unpackRound(rawExam, 's1', set, 2000);
    const changed = { ...set, words: [{ a: 'das Haus', b: 'la maisonnette' }, ...w.slice(1)] };
    const copy = JSON.parse(JSON.stringify(set));
    // Zuordnen
    const mOpts = { ...opts, mode: 'match' };
    const mState = { groups: [[w[2], w[0], w[1]], [w[3], w[4], w[5]]], g: 0, right: [w[1], w[2], w[0]], matched: [w[2]], errored: [w[0]], log: [{ item: { word: w[2], dir: 'ab' }, ok: true }], secs: 7 };
    const mBack = unpackRound(JSON.parse(JSON.stringify(packRound('s1', set, mOpts, w, mState, 1000))), 's1', set, 2000);
    // Tabelle (Wortformen)
    const fw = formSet(forms).words, tOpts = { ...opts, mode: 'table', forms: true };
    const tState = { tabs: [1, 0], g: 1, log: [{ item: { word: fw[2], dir: 'ab' }, ok: true }, { item: { word: fw[3], dir: 'ab' }, ok: false }], secs: 3 };
    const tRaw = JSON.parse(JSON.stringify(packRound('s2', forms, tOpts, fw, tState, 1000)));
    const tBack = unpackRound(tRaw, 's2', forms, 2000);
    // Gross: 400 Wörter, alle einmal falsch
    const big = { id: 'b', title: 'Gross', langs: ['de', 'fr'], words: Array.from({ length: 400 }, (_, i) => ({ a: `Wort ${i}`, b: `mot ${i}` })) };
    const bq = [...big.words.map((word) => ({ word, dir: 'ab', retry: false })), ...big.words.map((word) => ({ word, dir: 'ab', retry: true }))];
    const bigRaw = packRound('b', big, opts, big.words, { queue: bq, pos: 400, log: bq.slice(0, 400).map((it) => ({ item: it, ok: false })), secs: 900 }, 1000);
    const no = (patch, s = set, key = 's1', now = 2000) => unpackRound({ ...raw, ...patch }, key, s, now) === null;
    return {
      raw, rawExam,
      roundTrip: back && back.state.pos === 2 && back.state.queue.length === 4 && back.state.queue[1].word === w[1] && back.state.queue[1].dir === 'ba'
        && back.state.queue[3].retry && back.state.log.length === 2 && back.state.log[0].ok && !back.state.log[1].ok && back.state.log[1].item === back.state.queue[1]
        && back.state.secs === 42 && back.words.length === 3 && back.words[2] === w[2] && back.opts.mode === 'write' && !back.done,
      spot: back && back.spot.join(' '),
      exam: backExam && backExam.state.leaves === 2 && backExam.state.watched && backExam.state.log[1].input === 'x' && backExam.state.log[1].solution === 'der Hund',
      noInput: !JSON.stringify(raw).includes('la maison'),
      samePrint: roundPrint(copy) === roundPrint(set) && roundPrint(changed) !== roundPrint(set),
      rejects: {
        version: no({ v: 2 }), old: no({}, set, 's1', 1000 + 15 * 864e5), fresh: !no({}, set, 's1', 1000 + 13 * 864e5),
        otherSet: no({}, set, 's9'), changed: no({}, changed), pos: no({ pos: 9 }), index: no({ words: [0, 1, 99] }),
        log: no({ log: [1] }), noAt: no({ at: undefined }), mode: no({ opts: { ...raw.opts, mode: 'defense' } }),
        formsOnly: no({ opts: { ...raw.opts, mode: 'parse' } }), junk: unpackRound('x', 's1', set) === null && unpackRound(null, 's1', set) === null,
      },
      match: mBack && mBack.state.g === 0 && mBack.state.groups[1][2] === w[5] && mBack.state.right[0] === w[1] && mBack.state.matched[0] === w[2]
        && mBack.state.errored[0] === w[0] && mBack.state.log[0].item.word === w[2] && mBack.spot.join(' ') === 'resumePairs 1 6',
      table: tBack && tBack.state.tabs.join() === '1,0' && tBack.state.g === 1 && tBack.state.log[0].item.word === fw[2] && tBack.spot.join(' ') === 'resumeTable 2 2',
      tableBad: unpackRound({ ...tRaw, tabs: [1, 1] }, 's2', forms, 2000) === null,
      bigSize: JSON.stringify(bigRaw).length,
      gone: packRound('s1', set, opts, [{ a: 'fremd', b: 'étranger' }], { ...state, queue: [] }, 1000) === null,
      key: ROUND_KEY,
    };
  }, STORE);
  check(pure.roundTrip, 'Schreiben: packen und auspacken ergibt denselben Stand (Reihenfolge, Stelle, Wiederholung, Protokoll, Zeit)');
  check(pure.spot === 'resumeAt 3 3', `Hinweis zur Stelle: ${pure.spot}`);
  check(pure.raw.v === 1 && pure.raw.at === 1000 && pure.raw.set === 's1' && typeof pure.raw.print === 'string' && pure.noInput,
    'Wert trägt Fassung, Zeit, Set und Fingerabdruck; ohne Prüfung keine Eingaben');
  check(pure.exam, 'Prüfung: Eingaben, Lösungen und «verlassen» gehen mit');
  check(pure.samePrint, 'Fingerabdruck: gleicher Inhalt gleich, ein geändertes Wort anders');
  for (const [name, ok] of Object.entries(pure.rejects)) check(ok, `überlesen/angenommen: ${name}`);
  check(pure.match, 'Zuordnen: Gruppen, rechte Spalte, Zugeordnetes und Fehlgriffe');
  check(pure.table && pure.tableBad, 'Tabelle: Reihenfolge und Stelle; doppelte Tabelle wird überlesen');
  check(pure.bigSize < 20000, `400 Wörter samt Wiederholungen: ${pure.bigSize} Zeichen (unter 50 kB)`);
  check(pure.gone, 'ein Wort, das nicht im Set steht: nichts zu merken');
  check(pure.key === 'myvoci_runde' && /^[a-z0-9_]+$/.test(pure.key) && pure.key.length <= 40, 'Schlüssel passt für MyPath');

  // ---- Schreiben: starten, antworten, neu laden, fortsetzen, beenden ----
  await seed();
  await fresh('#local=s1');
  check(!(await offer().count()), 'ohne gemerkte Runde kein Angebot');
  await start();
  await shows('das Haus');
  let r = await saved();
  check(r && r.v === 1 && r.set === 's1' && r.pos === 0 && r.q.length === 6 && r.words.join() === '0,1,2,3,4,5' && r.opts.mode === 'write', 'Start merkt die Runde');
  await page.locator('input[placeholder="Antwort eintippen"]').pressSequentially('la mai');
  check(await page.evaluate(() => window.__writes) === 1, 'Tippen schreibt nichts');
  await answer('la maison');
  await shows('Richtig!');
  r = await saved();
  check(r.pos === 1 && r.log.join() === '1' && await page.evaluate(() => window.__writes) === 2, 'eine Antwort, ein Schreiben: nächste Stelle gemerkt');
  await page.reload();
  await offer().waitFor();
  check(/Schreiben · Frage 2 von 6/.test(await hint()), `Set-Seite bietet die Runde an: ${await hint()}`);
  check(/knopf-1/.test(await offer().getAttribute('class')) && /knopf-2/.test(await button(/Üben starten/).getAttribute('class')), '«Runde fortsetzen» ist die Hauptaktion');
  await resume();
  await shows('der Hund');
  check(await page.getByText('2 / 6').count() === 1 && await page.evaluate(() => window.__writes) === 0, 'weiter bei Frage 2, ohne neu zu schreiben');
  let p = (await progress()).s1;
  check(Object.keys(p).length === 1 && Object.values(p)[0].ok === 1, 'Lernstand: das gewertete Wort zählt einmal');
  await answer('xxx');
  await shows('Leider falsch');
  r = await saved();
  check(r.pos === 2 && r.q.length === 7 && r.q[6].join() === '1,0,1' && r.log.join() === '1,0', 'Fehler: Wiederholung hängt hinten an der gemerkten Runde');
  await next();
  await shows('die Katze');
  await page.reload(); // mitten in der Frage
  await offer().waitFor();
  await resume();
  await shows('die Katze');
  check(await page.getByText('3 / 6').count() === 1, 'unterbrochen in der Frage: dasselbe Wort kommt von vorn');
  for (const text of ['le chat', 'bleu', 'rouge', 'vert']) { await answer(text); await next(); }
  await shows('Wiederholung');
  await page.reload();
  await offer().waitFor();
  check(/Fehler wiederholen: noch 1/.test(await hint()), `Hinweis in der Wiederholung: ${await hint()}`);
  await resume();
  await shows('der Hund');
  await answer('le chien');
  await shows('Richtig!');
  await page.reload(); // alles beantwortet, das Ergebnis fehlt noch
  await offer().waitFor();
  check(/alles beantwortet/.test(await hint()), `Hinweis am Ende: ${await hint()}`);
  await resume();
  await shows('Fertig!');
  check(await page.getByText('5 von 6 beim ersten Versuch richtig').count() === 1, 'Ergebnis zählt über alle Unterbrüche: 5 von 6');
  check(await saved() === null, 'mit dem Ergebnis ist die gemerkte Runde weg');
  p = (await progress()).s1;
  check(Object.keys(p).length === 6 && Object.values(p).every((x) => x.ok + x.bad === 1), 'Lernstand: jedes Wort genau einmal gezählt');
  await button(/Zum Set/).first().click();
  await button(/Üben starten/).waitFor();
  check(!(await offer().count()), 'zurück auf der Set-Seite: kein Angebot mehr');

  // ---- Beenden mitten in der Runde behält sie; go=1 startet nicht darüber ----
  await start();
  await answer('la maison');
  await next();
  await button('Beenden').click();
  await button('Beenden').last().click(); // Rückfrage
  await offer().waitFor();
  check((await saved()).pos === 1, '«Beenden» mitten in der Runde behält sie');
  const goLink = '#local=s1&mode=choice&forms=0&dir=ab&sel=all&range=0&order=file&go=1';
  await fresh(goLink);
  await offer().waitFor();
  check(!(await button('Beenden').count()) && (await saved()).opts.mode === 'write', 'Link mit go=1: erst das Angebot, die Runde bleibt');
  await button(/^Neue Runde/).click();
  await button('Beenden').waitFor();
  r = await saved();
  check(r.opts.mode === 'choice' && r.pos === 0, '«Neue Runde» ersetzt die gemerkte (Multiple Choice aus dem Link)');
  await page.evaluate(() => localStorage.removeItem('myvoci_runde'));
  await fresh(goLink);
  await button('Beenden').waitFor();
  check(!(await offer().count()), 'go=1 ohne gemerkte Runde startet wie bisher');

  // ---- veraltet: geändertes Set, zu alt, anderes Set ----
  await seed();
  await fresh('#local=s1');
  await start();
  await answer('la maison');
  r = await saved();
  await fresh('#local=s2');
  await button(/Üben starten/).waitFor();
  check(!(await offer().count()) && (await saved()).set === 's1', 'anderes Set: kein Angebot, die Runde bleibt gemerkt');
  await page.evaluate((r) => localStorage.setItem('myvoci_runde', JSON.stringify({ ...r, at: Date.now() - 15 * 864e5 })), r);
  await fresh('#local=s1');
  await button(/Üben starten/).waitFor();
  check(!(await offer().count()), 'älter als 14 Tage: kein Angebot');
  await page.evaluate(([r, store]) => {
    localStorage.setItem('myvoci_runde', JSON.stringify(r));
    store.sets[0].words[3].b = 'bleue';
    localStorage.setItem('myvoci', JSON.stringify(store));
  }, [r, STORE]);
  await fresh('#local=s1');
  await button(/Üben starten/).waitFor();
  check(!(await offer().count()), 'Wörter geändert: kein Angebot');

  // ---- Prüfung ----
  await seed({ exam: true });
  await fresh('#local=s1');
  await start();
  await shows('das Haus');
  await answer('la maison');
  await shows('der Hund');
  r = await saved();
  check(r.pos === 1 && r.log[0].join() === '1,la maison,la maison' && r.leaves === 0, 'Prüfung merkt Eingabe und Lösung');
  await page.reload();
  await offer().waitFor();
  check(/Prüfungsmodus/.test(await hint()), `Angebot nennt die Prüfung: ${await hint()}`);
  await resume();
  await shows('der Hund');
  check((await saved()).leaves === 1, 'fortgesetzte Prüfung: der Unterbruch ist sofort gemerkt (ein zweiter ginge sonst verloren)');
  await answer('x');
  check((await saved()).leaves === 1, 'fortgesetzte Prüfung: der Unterbruch zählt als Verlassen');
  for (let i = 0; i < 4; i++) await answer('x');
  await shows('Fertig!');
  check(await page.locator('td', { hasText: 'la maison' }).count() >= 1 && await page.getByText('1 von 6 beim ersten Versuch richtig').count() === 1,
    'Prüfungstabelle zeigt auch die Antwort von vor dem Unterbruch');
  check(await saved() === null, 'Prüfung beendet: gemerkte Runde weg');

  // ---- Zuordnen ----
  await seed({ mode: 'match' });
  await fresh('#local=s1');
  await start();
  const tile = (text) => page.getByRole('button', { name: text, exact: true });
  await tile('das Haus').click();
  await tile('la maison').click();
  await tile('der Hund').click();
  await tile('le chat').click(); // daneben
  await wait(900);
  r = await saved();
  check(r.matched.join() === '0' && r.errored.join() === '1' && r.log.length === 1 && r.right.length === 6, 'Zuordnen merkt Paar und Fehlgriff');
  await page.reload();
  await offer().waitFor();
  check(/Zuordnen · 1 von 6 Paaren zugeordnet/.test(await hint()), `Hinweis: ${await hint()}`);
  const order = r.right.join();
  await resume();
  await tile('der Hund').waitFor();
  check(await tile('das Haus').isDisabled() && await tile('la maison').isDisabled(), 'fortgesetzt: das Paar steht schon');
  check(await page.evaluate(() => [...document.querySelectorAll('.grid > div:nth-child(2) button')].map((b) => b.textContent).join('|'))
    === order.split(',').map((i) => STORE.sets[0].words[i].b).join('|'), 'rechte Spalte in derselben Reihenfolge');
  for (const [a, b] of [['der Hund', 'le chien'], ['die Katze', 'le chat'], ['blau', 'bleu'], ['rot', 'rouge'], ['grün', 'vert']]) { await tile(a).click(); await tile(b).click(); }
  await shows('Fertig!');
  check(await page.getByText('5 von 6 beim ersten Versuch richtig').count() === 1, 'Zuordnen: der Fehlgriff von vor dem Unterbruch zählt');
  check(await saved() === null, 'Zuordnen beendet: gemerkte Runde weg');

  // ---- Tabelle (Wortformen) ----
  await seed({ mode: 'table', forms: true });
  await fresh('#local=s2');
  await start();
  await page.locator('[data-cell]').first().waitFor();
  r = await saved();
  check(r.tabs.join() === '0,1' && r.g === 0 && r.opts.forms === true, 'Tabelle: Start gemerkt');
  for (const el of await page.locator('[data-cell]').all()) await el.fill('x');
  await button('Prüfen').click();
  r = await saved();
  check(r.g === 1 && r.log.length === 2, 'Tabelle geprüft: gemerkt ist schon die nächste');
  await page.reload();
  await offer().waitFor();
  check(/Tabelle · 2 von 2/.test(await hint()), `Hinweis: ${await hint()}`);
  await resume();
  await page.locator('[data-cell]').first().waitFor();
  check(await page.getByText('laudare').count() >= 1 && Object.keys((await progress()).s2).length === 2, 'fortgesetzt bei der zweiten Tabelle, die erste zählt einmal');
  for (const el of await page.locator('[data-cell]').all()) await el.fill('x');
  await button('Prüfen').click();
  await next();
  await shows('Fertig!');
  check(await saved() === null && Object.keys((await progress()).s2).length === 4, 'Tabelle beendet: gemerkte Runde weg');

  // ---- Verteidigen merkt nichts und räumt die alte Runde weg ----
  await seed();
  await fresh('#local=s1');
  await start();
  await answer('la maison');
  await seed({ mode: 'defense' }, true);
  await fresh('#local=s1');
  await offer().waitFor();
  await start();
  await button('Beenden').waitFor();
  check(await saved() === null, 'Verteidigen gestartet: keine gemerkte Runde bleibt liegen');
  await page.getByText(/Welle/).first().waitFor();
  check(!(await page.getByText('neu laden').count()), 'Verteidigen lädt (GAME_API passt)');
  check(await page.evaluate(() => { window.postMessage({ mypath: 1, art: 'pause' }, '*'); return new Promise((res) => setTimeout(() => res(paused), 100)); }) === false,
    'ohne MyPath hält keine Nachricht die App an');

  // ---- eingebettet: Speicher bei MyPath, pause/weiter ----
  await page.route(base + 'eltern.html', (route) => route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>Eltern</title><body></body>' }));
  await page.goto(base + 'eltern.html');
  // Wie MyPath: der Stand reist im Namen des Rahmens mit
  const embed = (opts) => page.evaluate(([store, opts, src]) => {
    window.msgs = [];
    if (!window.listening) window.addEventListener('message', (e) => { if (e.data && e.data.mypath === 1) window.msgs.push(e.data); });
    window.listening = true;
    document.querySelectorAll('iframe').forEach((f) => f.remove());
    const f = document.createElement('iframe');
    f.name = JSON.stringify({ mypath: 1, daten: { myvoci: JSON.stringify(store), myvoci_practice: JSON.stringify(opts) } });
    f.src = src;
    f.style.cssText = 'width:900px;height:700px';
    document.body.appendChild(f);
  }, [STORE, { ...OPTS, ...opts }, base + '#local=s1']);
  await embed({ timer: 5 });
  const frame = page.frameLocator('iframe');
  const inner = () => page.frames().find((f) => f !== page.mainFrame());
  const say = (art) => page.evaluate((art) => document.querySelector('iframe').contentWindow.postMessage({ mypath: 1, art }, '*'), art);
  const rounds = () => page.evaluate(() => window.msgs.filter((m) => m.art === 'schreibe' && m.schluessel === 'myvoci_runde').map((m) => m.wert && JSON.parse(m.wert)));
  await frame.getByRole('button', { name: /Üben starten/ }).click();
  await frame.getByText('das Haus', { exact: true }).first().waitFor();
  const t0 = Date.now();
  check((await rounds()).length === 1 && (await rounds())[0].pos === 0, 'eingebettet: die Runde geht als Nachricht an MyPath');
  check(await inner().evaluate(() => localStorage.getItem('myvoci_runde')) === null, 'eingebettet: nichts im Browser-Speicher');
  await inner().evaluate(() => window.postMessage({ mypath: 1, art: 'pause' }, '*'));
  await wait(100);
  check(await inner().evaluate(() => paused) === false, 'pause zählt nur vom Fenster darüber');
  await inner().evaluate(() => {
    window.__cancels = 0;
    const cancel = speechSynthesis.cancel.bind(speechSynthesis);
    speechSynthesis.cancel = () => { window.__cancels++; cancel(); };
  });
  await wait(1400);
  await say('pause');
  await wait(200);
  check(await inner().evaluate(() => paused) === true, 'pause von MyPath kommt an');
  check(await inner().evaluate(() => { speak('la maison', 'fr'); return window.__cancels; }) === 1, 'pause bricht das Vorlesen ab, in der Pause wird nichts vorgelesen');
  await wait(5500); // länger als die fünf Sekunden der Blitzrunde
  check(!(await frame.getByText('Zeit abgelaufen').count()) && (await rounds()).length === 1, 'in der Pause läuft der Wecker der Blitzrunde nicht ab');
  await say('weiter');
  const t1 = Date.now();
  await frame.getByText('Zeit abgelaufen').waitFor();
  const rest = Date.now() - t1;
  check(rest > 2500 && rest < 4500, `nach «weiter» läuft die Restzeit (${rest} ms von rund 3400)`);
  const versuche = () => page.evaluate(() => window.msgs.filter(m => m.art === 'versuch').map(m => m.richtig));
  check((await versuche()).length === 0, 'Start und leerer Timerablauf zählen nicht als Antwort im Fokus');
  const last = (await rounds()).at(-1);
  check(last.pos === 1 && last.secs >= 4 && last.secs <= 6, `die Zeit der Runde zählt die Pause nicht mit (${last.secs} s, Wanduhr ${Math.round((Date.now() - t0) / 1000)} s)`);
  // Fertig spielen: am Ende löscht die App die Runde auch bei MyPath
  await say('pause');
  await frame.getByRole('button', { name: /^Weiter/ }).click();
  await frame.getByText('der Hund', { exact: true }).first().waitFor();
  await wait(5500);
  check(!(await frame.getByText('Zeit abgelaufen').count()), 'eine neue Frage in der Pause startet den Wecker nicht');
  await say('weiter');
  for (let i = 0; i < 5; i++) {
    await frame.locator('input[placeholder="Antwort eintippen"]').fill('x');
    await frame.getByRole('button', { name: 'Prüfen' }).click();
    await frame.getByRole('button', { name: /^Weiter/ }).click();
  }
  // sechs Fehler: sechs Wiederholungen
  for (let i = 0; i < 6; i++) {
    await frame.locator('input[placeholder="Antwort eintippen"]').fill('x');
    await frame.getByRole('button', { name: 'Prüfen' }).click();
    await frame.getByRole('button', { name: /^Weiter/ }).click();
  }
  await frame.getByText('Fertig!').waitFor();
  check((await rounds()).at(-1) === null, 'eingebettet: am Ende geht das Löschen an MyPath');
  const answers = await versuche();
  check(answers.length === 11 && answers.every(v => v === false), 'Fokus zählt fünf Antworten und sechs Wiederholungen je einmal');

  // Verteidigen: in der Pause steht das Spiel, auch mit dem Fokus im Feld
  await embed({ mode: 'defense' });
  await frame.getByRole('button', { name: /Üben starten/ }).click();
  await frame.getByRole('button', { name: 'Los' }).click();
  await wait(600);
  const away = () => frame.getByText('Pause — tippe ins Feld').count();
  const gameOn = !(await away());
  await say('pause');
  await wait(300);
  const gameHalted = await away();
  await say('weiter');
  await wait(300);
  check(gameOn && gameHalted === 1 && !(await away()), 'Verteidigen ruht in der Pause und läuft mit «weiter» wieder');

  check(errors.length === 0, `keine Fehler in der Konsole${errors.length ? ': ' + errors.join(' | ') : ''}`);
  await browser.close();
  const ok = results.every(Boolean);
  console.log(ok ? 'ALLES OK' : 'FEHLGESCHLAGEN');
  process.exit(ok ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(1); });
