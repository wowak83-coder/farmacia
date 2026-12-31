#!/usr/bin/env node
// Lancia una suite di test intera, un blocco dopo l'altro, e alla fine stampa un riepilogo.
//
//   npm run test:small   prima di ogni rilascio piccolo (circa 5 minuti)
//   npm run test:full    test a tappeto prima di una versione importante (circa 1 ora)
//   npm run test:ios     solo i flussi Maestro sul simulatore iPhone e il test dell'Apple Watch
//
// I blocchi che non si possono fare su questo computer (per esempio Maestro non installato, o l'account
// di prova non impostato) vengono saltati con un messaggio, non fanno fallire tutto.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tipo = process.argv[2] || 'small';
const SIMULATORE = process.env.CEROTTINO_SIMULATORE || 'iPhone 17';
const esiti = [];

const c = { verde: s => `\x1b[32m${s}\x1b[0m`, rosso: s => `\x1b[31m${s}\x1b[0m`, giallo: s => `\x1b[33m${s}\x1b[0m`, grassetto: s => `\x1b[1m${s}\x1b[0m` };

function esegui(cmd, args, opz = {}) {
  const r = spawnSync(cmd, args, { cwd: ROOT, stdio: 'inherit', shell: false, ...opz });
  return r.status === 0;
}
function esiste(cmd) {
  return spawnSync('sh', ['-c', `command -v ${cmd}`], { stdio: 'ignore' }).status === 0;
}
function blocco(nome, fn) {
  console.log('\n' + c.grassetto(`▶ ${nome}`));
  const t0 = Date.now();
  let esito;
  try { esito = fn(); } catch (e) { console.error(e.message); esito = false; }
  const min = ((Date.now() - t0) / 60000).toFixed(1);
  esiti.push({ nome, esito, min });
}

// --- i blocchi ---------------------------------------------------------------------------------

const logica = () => blocco('Logica dell\'app (npm test)', () => esegui('npm', ['test']));

const regole = () => blocco('Regole di sicurezza del database', () => {
  const prove = [
    ['firestore,storage', 'test/regole-famiglia.emu.mjs'],
    ['firestore,storage', 'test/regole-spazio.emu.mjs'],
    ['firestore', 'test/regole-agenda.emu.mjs'],
    ['firestore', 'test/regole-armadietto.emu.mjs'],
    ['firestore', 'test/regole-casa.emu.mjs'],
    ['firestore', 'test/avvisi.emu.mjs'],
    ['firestore', 'test/push-web.emu.mjs'],
  ];
  // La prova degli avvisi carica la Cloud Function: le servono i file comuni e le sue dipendenze.
  for (const f of ['avvisi.js', 'calcoli.js', 'push-web.js']) fs.copyFileSync(path.join(ROOT, f), path.join(ROOT, 'functions', f));
  // web-push (promemoria del sito) è arrivato dopo: chi aveva già functions/node_modules lo reinstalla.
  if (!fs.existsSync(path.join(ROOT, 'functions/node_modules/web-push'))) esegui('npm', ['ci', '--prefix', 'functions', '--no-audit', '--no-fund']);
  let ok = true;
  for (const [servizi, file] of prove) {
    ok = esegui('npx', ['firebase', 'emulators:exec', '--only', servizi, '--project', 'demo-cerottino', `node ${file}`]) && ok;
  }
  return ok;
});

const web = (args = []) => blocco(args.length ? 'Sito web: test veloci' : 'Sito web: tutti i casi del test plan', () => esegui('npm', ['run', 'e2e', '--', ...args]));

const ios = ({ build = true, soloSmall = false } = {}) => blocco('App iPhone sul simulatore (Maestro)', () => {
  if (process.platform !== 'darwin') { console.log(c.giallo('Saltato: serve un Mac.')); return 'saltato'; }
  const maestro = esiste('maestro') ? 'maestro' : path.join(process.env.HOME || '', '.maestro/bin/maestro');
  if (!fs.existsSync(maestro) && maestro !== 'maestro') {
    console.log(c.giallo('Saltato: Maestro non è installato. Vedi test/ios/README.md, passo 2.'));
    return 'saltato';
  }
  const email = process.env.CEROTTINO_TEST_EMAIL, password = process.env.CEROTTINO_TEST_PASSWORD;
  if (!email || !password) {
    console.log(c.giallo('Saltato: manca l\'account di prova. Vedi test/ios/README.md, passo 3.'));
    return 'saltato';
  }
  if (build) {
    console.log('Preparo l\'app e la compilo per il simulatore (la prima volta ci vogliono alcuni minuti)…');
    const pronto = esegui('node', ['scripts/ios-setup.mjs'])
      && esegui('npm', ['run', 'build'])
      && esegui('npx', ['cap', 'sync', 'ios'])
      && esegui('xcodebuild', ['-project', 'ios/App/App.xcodeproj', '-scheme', 'App', '-configuration', 'Debug',
        // Niente -sdk: con -destination Xcode sceglie da solo il simulatore giusto per ogni parte
        // (iPhone per l'app e i widget, watchOS per l'app dell'Apple Watch inclusa).
        '-destination', `platform=iOS Simulator,name=${SIMULATORE}`,
        '-derivedDataPath', 'build/ios-simulatore', '-quiet', 'build']);
    if (!pronto) return false;
    spawnSync('xcrun', ['simctl', 'boot', SIMULATORE], { stdio: 'ignore' });
    spawnSync('open', ['-a', 'Simulator'], { stdio: 'ignore' });
    const cartella = path.join(ROOT, 'build/ios-simulatore/Build/Products/Debug-iphonesimulator');
    const nomeApp = fs.readdirSync(cartella).find(f => f.endsWith('.app'));
    if (!nomeApp) { console.error('Non trovo l\'app compilata in ' + cartella); return false; }
    const app = path.join(cartella, nomeApp);
    if (!esegui('xcrun', ['simctl', 'install', SIMULATORE, app])) return false;
  }
  return esegui(maestro, ['test', '-e', `EMAIL=${email}`, '-e', `PASSWORD=${password}`,
    ...(soloSmall ? ['--include-tags', 'small'] : []),
    '--format', 'junit', '--output', 'e2e-risultati/maestro.xml', 'test/ios']);
});

// Face ID sul simulatore: blocco dell'app attivato, riapertura bloccata, sblocco, blocco tolto.
// Maestro non sa simulare il volto: tra un flusso e l'altro la suite manda al simulatore le notifiche di Apple
// "volto registrato" e "volto riconosciuto" (notifyutil … BiometricKit). Si fa dopo i flussi Maestro, con l'app già installata.
const faceId = () => blocco('Face ID sul simulatore (Maestro)', () => {
  if (process.platform !== 'darwin') { console.log(c.giallo('Saltato: serve un Mac.')); return 'saltato'; }
  const maestro = esiste('maestro') ? 'maestro' : path.join(process.env.HOME || '', '.maestro/bin/maestro');
  const email = process.env.CEROTTINO_TEST_EMAIL, password = process.env.CEROTTINO_TEST_PASSWORD;
  if ((!fs.existsSync(maestro) && maestro !== 'maestro') || !email || !password) {
    console.log(c.giallo('Saltato: servono Maestro e l\'account di prova (come per i flussi iPhone).'));
    return 'saltato';
  }
  const notifica = (...a) => spawnSync('xcrun', ['simctl', 'spawn', SIMULATORE, 'notifyutil', ...a], { stdio: 'ignore' });
  // Il volto due volte: se la richiesta di Face ID compare tardi (Mac impegnato), il primo andrebbe perso.
  const volto = () => { for (const s of ['3', '4']) { spawnSync('sleep', [s]); notifica('-p', 'com.apple.BiometricKit_Sim.pearl.match'); } spawnSync('sleep', ['2']); };
  const flusso = f => esegui(maestro, ['test', '-e', `EMAIL=${email}`, '-e', `PASSWORD=${password}`, `test/ios/faceid/${f}`]);
  spawnSync('xcrun', ['simctl', 'boot', SIMULATORE], { stdio: 'ignore' });
  // Face ID "registrato" sul simulatore (Features › Face ID › Enrolled).
  notifica('-s', 'com.apple.BiometricKit.enrollmentChanged', '1');
  notifica('-p', 'com.apple.BiometricKit.enrollmentChanged');
  return flusso('1-attiva.yaml') && (volto(), flusso('2-riapri.yaml'))
    && (volto(), flusso('3-disattiva.yaml')) && (volto(), flusso('4-libera.yaml'));
});

// App per Apple Watch: test XCUITest sul simulatore watchOS (target CerottinoWatchUITests, vedi test/ios/README.md).
const watch = () => blocco('App Apple Watch sul simulatore (XCUITest)', () => {
  if (process.platform !== 'darwin') { console.log(c.giallo('Saltato: serve un Mac.')); return 'saltato'; }
  const progetto = fs.readFileSync(path.join(ROOT, 'ios/App/App.xcodeproj/project.pbxproj'), 'utf8');
  if (!progetto.includes('CerottinoWatchUITests')) {
    console.log(c.giallo('Saltato: manca il target CerottinoWatchUITests in Xcode. Vedi test/ios/README.md, "Apple Watch".'));
    return 'saltato';
  }
  let id = null;
  try {
    const elenco = JSON.parse(spawnSync('xcrun', ['simctl', 'list', 'devices', 'available', '-j'], { encoding: 'utf8' }).stdout);
    const orologi = Object.entries(elenco.devices).filter(([r]) => r.includes('watchOS')).flatMap(([, d]) => d);
    const voluto = process.env.CEROTTINO_WATCH_SIMULATORE;
    id = (orologi.find(d => voluto ? d.name === voluto : d.name.includes('Apple Watch')) || (voluto ? null : orologi[0]))?.udid;
  } catch { /* sotto il messaggio */ }
  if (!id) { console.log(c.giallo('Saltato: nessun simulatore Apple Watch. In Xcode: Window › Devices and Simulators › +.')); return 'saltato'; }
  // Il Mac ha un limite di processi: con il simulatore iPhone ancora acceso quello del Watch può non partire
  // ("Unable to boot device due to insufficient system resources"). Maestro ha finito: spengo tutto.
  spawnSync('xcrun', ['simctl', 'shutdown', 'all'], { stdio: 'ignore' });
  return esegui('xcodebuild', ['test', '-project', 'ios/App/App.xcodeproj', '-scheme', 'Cerottino Watch App',
    '-destination', `platform=watchOS Simulator,id=${id}`, '-derivedDataPath', 'build/watch-simulatore',
    '-only-testing:CerottinoWatchUITests', '-quiet']);
});

// --- le suite ------------------------------------------------------------------------------------

if (tipo === 'small') {
  logica();
  web(['base.spec.mjs', 'oggi.spec.mjs', 'versione-105.spec.mjs', 'versione-107.spec.mjs', 'versione-108.spec.mjs', 'scenari/frequenza.spec.mjs', 'scenari/prenotare.spec.mjs', 'scenari/casa-un-armadietto.spec.mjs', 'scenari/casa-incrociata.spec.mjs', 'scenari/promemoria-web.spec.mjs', 'scenari/blocco-sito.spec.mjs']);
  ios({ soloSmall: true });
} else if (tipo === 'full') {
  logica();
  regole();
  web();
  ios();
  faceId();
  watch();
} else if (tipo === 'ios') {
  ios({ build: !process.argv.includes('--senza-build') });
  faceId();
  watch();
} else {
  console.error('Uso: node scripts/suite.mjs small | full | ios');
  process.exit(2);
}

// --- riepilogo -----------------------------------------------------------------------------------

console.log('\n' + c.grassetto(`Riepilogo (${tipo})`));
for (const e of esiti) {
  const segno = e.esito === true ? c.verde('✓ ok      ') : e.esito === 'saltato' ? c.giallo('– saltato ') : c.rosso('✗ FALLITO ');
  console.log(`  ${segno} ${e.nome} (${e.min} min)`);
}
const falliti = esiti.filter(e => e.esito === false);
if (falliti.length) {
  console.log('\n' + c.rosso('Qualcosa è rosso.') + ' Resoconto del sito: npm run e2e:report. Flussi iPhone: ~/.maestro/tests (screenshot del passo fallito). Apple Watch: l\'errore è sopra, nell\'output di xcodebuild.');
} else if (esiti.some(e => e.esito === 'saltato')) {
  console.log('\n' + c.giallo('Tutto verde, ma qualche blocco è stato saltato: leggi sopra il motivo.'));
} else {
  console.log('\n' + c.verde('Tutto verde.') + (tipo === 'full' ? ' Restano solo le prove a mano dell\'elenco in test/ios/README.md.' : ''));
}
process.exit(falliti.length ? 1 : 0);
