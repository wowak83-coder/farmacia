// Server statico per i test e2e: serve la cartella del progetto su http://127.0.0.1:8765
// e cambia al volo quattro cose, solo per i test (i file nel repository restano come sono):
//  1. eventuali import rimasti da www.gstatic.com puntano alla copia di Firebase in lib/firebase (niente rete);
//  2. firebase-config.js punta al progetto finto "demo-cerottino";
//  3. firebase-init.js si collega agli emulatori (Auth 9099, Firestore 8080, Storage 9199);
//  4. push-web.js riceve una chiave VAPID di prova (i promemoria push si accendono).
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(process.env.E2E_ROOT || path.join(path.dirname(fileURLToPath(import.meta.url)), '../..'));
const PORT = Number(process.env.E2E_PORT || 8765);
const GSTATIC = /https:\/\/www\.gstatic\.com\/firebasejs\/[\d.]+\//g;

const TIPI = {
  '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.webp': 'image/webp', '.wasm': 'application/wasm', '.ico': 'image/x-icon', '.txt': 'text/plain', '.pdf': 'application/pdf',
};

const VAPID_PROVA = 'BLqti26Er8p0ewAe4cgAYQTDh8j9vBDYk063cgNQvhii7prHwTUPI8YQlnXeNp7UOUzaROpfKhatnK4SBCPk4kM';
const CONFIG = `export const firebaseConfig = { apiKey: 'fake', authDomain: '127.0.0.1', projectId: 'demo-cerottino', storageBucket: 'demo-cerottino.appspot.com', appId: '1:1:web:1' };\n`;

function initEmulatori(s) {
  s = s.replace('import { getFirestore', 'import { connectFirestoreEmulator, getFirestore')
    .replace('import { getStorage }', 'import { connectStorageEmulator, getStorage }')
    .replace('import { getAuth,', 'import { connectAuthEmulator, getAuth,');
  const aggancio = 'export const storage = getStorage(app);';
  if (!s.includes(aggancio)) throw new Error('firebase-init.js è cambiato: aggiorna test/e2e/server.mjs');
  return s.replace(aggancio, `${aggancio}
connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
connectFirestoreEmulator(db, '127.0.0.1', 8080);
connectStorageEmulator(storage, '127.0.0.1', 9199);`);
}

http.createServer((req, res) => {
  try {
    let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (p === '/') p = '/index.html';
    const file = path.join(ROOT, p);
    if (!file.startsWith(ROOT + path.sep) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
      res.writeHead(404, { 'content-type': 'text/plain' }); return res.end('404');
    }
    const ext = path.extname(file);
    const testo = ['.html', '.js', '.mjs'].includes(ext);
    let body = fs.readFileSync(file);
    if (p === '/firebase-config.js') body = CONFIG;
    else if (testo) {
      body = body.toString('utf8').replace(GSTATIC, '/lib/firebase/');
      if (p === '/firebase-init.js') body = initEmulatori(body);
      // Promemoria push (push-web.js): una chiave VAPID di prova, solo pubblica, per accendere la funzione nei test.
      if (p === '/push-web.js') body = body.replace("export const VAPID_PUBBLICA = '';", `export const VAPID_PUBBLICA = '${VAPID_PROVA}';`);
      // Per gli scenari: lo stato interno della pagina (variabili del modulo) si legge da window.__s().
      if (p === '/index.html') body = body.replace(/^let appForm = .*$/m, r => r + '\nwindow.__s = () => ({ appForm, terapiaForm, medicinali, terapie, chiediDosePresa });');
    }
    res.writeHead(200, { 'content-type': TIPI[ext] || 'application/octet-stream', 'cache-control': 'no-store' });
    res.end(body);
  } catch (e) {
    res.writeHead(500, { 'content-type': 'text/plain' }); res.end(String(e?.stack || e));
  }
}).listen(PORT, '127.0.0.1', () => console.log(`Cerottino e2e: http://127.0.0.1:${PORT} (cartella ${ROOT})`));
