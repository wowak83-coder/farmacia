// Versione di Cerottino per il Play Store, senza passare dai menu di Android Studio.
//
//   npm run android:chiave    crea (una volta sola) la "chiave di caricamento" fuori dal progetto
//                             e android/keystore.properties; stampa le impronte SHA.
//   npm run android:release   prepara i file dell'app e crea il file .aab firmato da caricare
//                             nella Play Console, con il numero di versione successivo.
//       -- --nome 1.1         cambia il nome della versione mostrato agli utenti (predefinito: quello di prima, o 1.0)
//       -- --codice 7         forza il numero di versione (se la Play Console dice che è già usato)
//
// Niente di quello che crea questo script va su GitHub: chiave, password e numeri restano sul Mac.
import { existsSync, mkdirSync, readFileSync, writeFileSync, copyFileSync, chmodSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';

const PROPS = 'android/keystore.properties';
const VERSIONE = 'android/versione-play.properties';
const CARTELLA_CHIAVE = join(homedir(), 'Documents', 'Cerottino-chiave-Play');
const ALIAS = 'cerottino-upload';
const args = process.argv.slice(2);
const opzione = nome => { const i = args.indexOf(nome); return i >= 0 ? args[i + 1] : undefined; };

// Java: quello di Android Studio sul Mac, se JAVA_HOME non è impostato.
function javaHome() {
  if (process.env.JAVA_HOME && existsSync(join(process.env.JAVA_HOME, 'bin', 'java'))) return process.env.JAVA_HOME;
  for (const h of ['/Applications/Android Studio.app/Contents/jbr/Contents/Home',
    join(homedir(), 'Applications/Android Studio.app/Contents/jbr/Contents/Home')]) {
    if (existsSync(join(h, 'bin', 'java'))) return h;
  }
  return null;
}
function keytool() {
  const h = javaHome();
  const candidati = h ? [join(h, 'bin', 'keytool'), 'keytool'] : ['keytool'];
  for (const k of candidati) {
    try { execFileSync(k, ['-help'], { stdio: 'ignore' }); return k; } catch { /* prossimo */ }
  }
  console.error('\n✗ Non trovo keytool (arriva con Android Studio): installa Android Studio e riprova.\n');
  process.exit(1);
}
function leggiProps(file) {
  if (!existsSync(file)) return {};
  return Object.fromEntries(readFileSync(file, 'utf8').split('\n')
    .map(r => r.trim()).filter(r => r && !r.startsWith('#') && r.includes('='))
    .map(r => [r.slice(0, r.indexOf('=')).trim(), r.slice(r.indexOf('=') + 1).trim()]));
}
function impronte(p) {
  const out = execFileSync(keytool(), ['-list', '-v', '-keystore', p.storeFile, '-alias', p.keyAlias,
    '-storepass', p.storePassword], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  return { sha1: out.match(/SHA1:\s*([0-9A-F:]+)/i)?.[1], sha256: out.match(/SHA256:\s*([0-9A-F:]+)/i)?.[1] };
}

function creaChiave() {
  const esistenti = leggiProps(PROPS);
  if (esistenti.storeFile && existsSync(esistenti.storeFile)) {
    console.log(`\n✓ La chiave di caricamento c'è già: ${esistenti.storeFile}`);
    const d = impronte(esistenti);
    console.log(`  SHA-1:   ${d.sha1}\n  SHA-256: ${d.sha256}\n`);
    return;
  }
  if (esistenti.storeFile) {
    console.error(`\n✗ ${PROPS} indica la chiave ${esistenti.storeFile}, ma il file non c'è più.` +
      '\n  Se hai un backup rimettilo lì. Non crearne una nuova se hai già caricato versioni sul Play Store:' +
      '\n  in quel caso la chiave si sostituisce dalla Play Console (Integrità dell\'app → Richiedi reimpostazione).\n');
    process.exit(1);
  }
  mkdirSync(CARTELLA_CHIAVE, { recursive: true });
  const storeFile = join(CARTELLA_CHIAVE, 'cerottino-upload.jks');
  if (existsSync(storeFile)) {
    console.error(`\n✗ Esiste già ${storeFile} ma manca ${PROPS}.` +
      `\n  Ricrea ${PROPS} con la password che hai salvato (vedi ANDROID.md), non serve una chiave nuova.\n`);
    process.exit(1);
  }
  // Password lunga e casuale: la stampiamo una volta, va salvata in Password (portachiavi) del Mac.
  const password = randomBytes(18).toString('base64url');
  execFileSync(keytool(), ['-genkeypair', '-keystore', storeFile, '-storetype', 'PKCS12', '-alias', ALIAS,
    '-keyalg', 'RSA', '-keysize', '4096', '-validity', '10000', '-storepass', password, '-keypass', password,
    '-dname', 'CN=Cerottino, O=Cerottino, C=IT'], { stdio: 'ignore' });
  const p = { storeFile, storePassword: password, keyAlias: ALIAS, keyPassword: password };
  writeFileSync(PROPS, '# Chiave di caricamento del Play Store. NON va su GitHub (è nel .gitignore).\n' +
    Object.entries(p).map(([k, v]) => `${k}=${v}`).join('\n') + '\n');
  chmodSync(PROPS, 0o600);
  const d = impronte(p);
  console.log(`
✓ Creata la chiave di caricamento:
    ${storeFile}
  Password: ${password}

  ADESSO, prima di tutto:
  1. Salva la password nell'app Password del Mac (nuova password, nome "Cerottino chiave Play").
  2. Fai un backup della cartella ${CARTELLA_CHIAVE}
     (chiavetta USB o iCloud Drive). Senza chiave e password non puoi caricare aggiornamenti
     finché Google non te ne approva una nuova.

  Impronte della chiave di caricamento (per Firebase → app Android → Aggiungi impronta digitale):
    SHA-1:   ${d.sha1}
    SHA-256: ${d.sha256}
`);
}

function release() {
  if (!existsSync('android/app/google-services.json')) {
    console.error('\n✗ Manca android/app/google-services.json (vedi ANDROID.md, punto 2).\n'); process.exit(1);
  }
  const p = leggiProps(PROPS);
  if (!p.storeFile || !existsSync(p.storeFile)) {
    console.error('\n✗ Manca la chiave di caricamento: lancia prima  npm run android:chiave\n'); process.exit(1);
  }
  const v = leggiProps(VERSIONE);
  const codice = Number(opzione('--codice') || (Number(v.versionCode || 0) + 1));
  const nome = opzione('--nome') || v.versionName || '1.0';
  if (!Number.isInteger(codice) || codice < 1) { console.error('\n✗ --codice deve essere un numero intero.\n'); process.exit(1); }

  const env = { ...process.env };
  const jh = javaHome();
  if (jh) env.JAVA_HOME = jh;
  const sdk = join(homedir(), 'Library', 'Android', 'sdk');
  if (!env.ANDROID_HOME && !existsSync('android/local.properties') && existsSync(sdk)) env.ANDROID_HOME = sdk;

  console.log(`\n→ Preparo Cerottino ${nome} (versione n. ${codice}) per il Play Store…\n`);
  const npx = process.platform === 'win32' ? 'npx.cmd' : 'npx';
  execFileSync(process.execPath, ['scripts/build-www.mjs'], { stdio: 'inherit' });
  execFileSync(npx, ['cap', 'sync', 'android'], { stdio: 'inherit' });
  execFileSync('./gradlew', ['bundleRelease', `-PcerottinoVersionCode=${codice}`, `-PcerottinoVersionName=${nome}`],
    { cwd: 'android', stdio: 'inherit', env });

  const aab = 'android/app/build/outputs/bundle/release/app-release.aab';
  const copia = join(homedir(), 'Desktop', `Cerottino-${nome}-${codice}.aab`);
  try { copyFileSync(aab, copia); } catch { /* il Desktop potrebbe non esserci */ }
  writeFileSync(VERSIONE, `versionCode=${codice}\nversionName=${nome}\n`);
  console.log(`
✓ Pronto: ${existsSync(copia) ? copia : resolve(aab)}
  Caricalo nella Play Console (Test → Test chiuso → Crea nuova release).
  La prossima volta il numero sarà ${codice + 1}.
`);
}

if (args.includes('--chiave')) creaChiave(); else release();
