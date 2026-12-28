// Webserver für die Headless-Tests: `python3 -m http.server` auf einem freien Port.
// Mit festem Port antwortete einmal der Server eines gleichzeitig laufenden Tests
// aus einem anderen Repo (MyMemory, MyTafelfussball) — geprüft wurde die fremde App.
//   const base = await require('./server.js')();   → http://127.0.0.1:<Port>/
// Endet mit dem Prozess. WURZEL=<Ordner> prüft einen anderen Stand (alte Kopie).
const net = require('net');
const path = require('path');
const { spawn } = require('child_process');

const freePort = () => new Promise((resolve, reject) => {
  const s = net.createServer().on('error', reject).listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => resolve(port)); });
});

module.exports = async () => {
  const port = await freePort(), base = `http://127.0.0.1:${port}/`;
  const server = spawn('python3', ['-m', 'http.server', String(port), '--bind', '127.0.0.1'],
    { cwd: process.env.WURZEL || path.join(__dirname, '..'), stdio: 'ignore' });
  let ended = false;
  server.on('exit', () => { ended = true; }).on('error', () => { ended = true; });
  process.on('exit', () => server.kill());
  for (let i = 0; i < 100 && !ended; i++) {
    try { await fetch(base); return base; } catch { await new Promise((r) => setTimeout(r, 50)); }
  }
  throw new Error('Webserver startet nicht (python3 -m http.server)');
};
