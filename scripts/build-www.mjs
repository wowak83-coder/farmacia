// Copia i file della web app in www/, la cartella che Capacitor mette dentro l'app iOS.
import { rmSync, mkdirSync, copyFileSync, cpSync, readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';

// Tutti i moduli .js della radice (tranne il service worker, che nelle app non serve): un modulo
// nuovo dimenticato in un elenco scritto a mano bloccava l'intera app (build 19 senza dona.js).
const moduli = readdirSync('.').filter(f => f.endsWith('.js') && f !== 'sw.js').sort();
const files = ['index.html', 'login.html', 'privacy.html', 'termini.html', 'licenze.html', ...moduli,
  'manifest.json', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png', 'favicon.svg', 'favicon.png'];

rmSync('www', { recursive: true, force: true });
mkdirSync('www/vendor', { recursive: true });
for (const f of files) copyFileSync(f, `www/${f}`);
// Il core di Capacitor serve per registrare i plugin nativi senza un bundler.
copyFileSync('node_modules/@capacitor/core/dist/index.js', 'www/vendor/capacitor-core.js');
// Lettore di codici a barre / Data Matrix e catalogo AIFA (dentro l'app funzionano anche offline).
cpSync('lib/zxing', 'www/lib/zxing', { recursive: true });
// pdf.js: nelle app mostra tutte le pagine dei PDF (documenti allegati, foglietto illustrativo).
cpSync('lib/pdfjs', 'www/lib/pdfjs', { recursive: true });
cpSync('catalogo', 'www/catalogo', { recursive: true });
// Elenco delle farmacie del Ministero (una per provincia): le farmacie vicine funzionano anche offline.
cpSync('farmacie', 'www/farmacie', { recursive: true });
// Firebase dentro l'app (stessa versione del sito, copiata in lib/firebase): così l'app si apre
// anche senza rete, con i dati già scaricati, invece di restare bianca aspettando gstatic.com.
const CDN = 'https://www.gstatic.com/firebasejs/12.19.0/';
mkdirSync('www/vendor/firebase', { recursive: true });
for (const f of readdirSync('lib/firebase')) {
  writeFileSync(`www/vendor/firebase/${f}`, readFileSync(`lib/firebase/${f}`, 'utf8').replaceAll(CDN, './'));
}
let riscritti = 0;
for (const f of files.filter(f => /\.(html|js)$/.test(f))) {
  const s = readFileSync(`www/${f}`, 'utf8');
  if (s.includes(CDN)) { writeFileSync(`www/${f}`, s.replaceAll(CDN, './vendor/firebase/')); riscritti++; }
}
const resto = files.filter(f => /\.(html|js)$/.test(f)).filter(f => readFileSync(`www/${f}`, 'utf8').includes('gstatic.com/firebasejs'));
if (resto.length) throw new Error('Firebase da gstatic con un\'altra versione in: ' + resto.join(', '));
// Ogni modulo importato con un percorso relativo deve essere nella cartella: se ne manca uno l'app
// resta ferma sulla prima schermata (nessun tasto risponde), quindi meglio fermare la build.
const mancanti = [];
for (const f of files.filter(f => /\.(html|js)$/.test(f))) {
  const s = readFileSync(`www/${f}`, 'utf8');
  for (const m of s.matchAll(/(?:import|from)\s*\(?\s*['"](\.\/[^'"]+\.m?js)['"]/g)) {
    const percorso = m[1].replace(/^\.\//, '');
    if (!percorso.startsWith('vendor/') && !existsSync(`www/${percorso}`)) mancanti.push(`${f} → ${m[1]}`);
  }
}
if (mancanti.length) throw new Error('Moduli mancanti in www/: ' + mancanti.join(', '));
console.log('www/ pronta:', files.length + 1, 'file;', riscritti, 'usano Firebase incluso nell\'app');
