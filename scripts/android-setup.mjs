// Prepara il progetto Android prima di aprirlo in Android Studio:
// 1. controlla che ci sia google-services.json (scaricato dalla Console Firebase) e che sia quello giusto;
// 2. avvisa se in Firebase mancano le impronte SHA (senza, l'accesso con Google su Android non funziona);
// 3. mostra le impronte SHA-1 e SHA-256 della chiave di debug di questo Mac, da copiare in Firebase.
import { readFileSync, existsSync, mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { homedir } from 'node:os';
import { join } from 'node:path';

const PACCHETTO = 'com.wowak83.farmaciadicasa';
const gsPath = 'android/app/google-services.json';
const soloImpronte = process.argv.includes('--impronte');

// keytool arriva con Java; sul Mac di solito è dentro Android Studio.
function keytool() {
  const candidati = ['keytool',
    '/Applications/Android Studio.app/Contents/jbr/Contents/Home/bin/keytool',
    join(homedir(), 'Applications/Android Studio.app/Contents/jbr/Contents/Home/bin/keytool')];
  if (process.env.JAVA_HOME) candidati.unshift(join(process.env.JAVA_HOME, 'bin', 'keytool'));
  for (const k of candidati) {
    try { execFileSync(k, ['-help'], { stdio: 'ignore' }); return k; } catch { /* prova il prossimo */ }
  }
  return null;
}

// Chiave di debug: la crea Android Studio al primo avvio; se non c'è ancora la creiamo noi,
// identica (stessi nome e password standard), così le impronte si possono mettere in Firebase subito.
function improntaDebug() {
  const kt = keytool();
  if (!kt) return null;
  const ks = join(homedir(), '.android', 'debug.keystore');
  if (!existsSync(ks)) {
    try {
      mkdirSync(join(homedir(), '.android'), { recursive: true });
      execFileSync(kt, ['-genkeypair', '-v', '-keystore', ks, '-storepass', 'android', '-alias', 'androiddebugkey',
        '-keypass', 'android', '-keyalg', 'RSA', '-keysize', '2048', '-validity', '10000',
        '-dname', 'CN=Android Debug,O=Android,C=US'], { stdio: 'ignore' });
      console.log('✓ Creata la chiave di debug di Android in ' + ks);
    } catch { return null; }
  }
  try {
    const out = execFileSync(kt, ['-list', '-v', '-alias', 'androiddebugkey', '-keystore', ks,
      '-storepass', 'android', '-keypass', 'android'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
    const sha1 = out.match(/SHA1:\s*([0-9A-F:]+)/i)?.[1];
    const sha256 = out.match(/SHA256:\s*([0-9A-F:]+)/i)?.[1];
    return sha1 ? { sha1, sha256 } : null;
  } catch { return null; }
}

function stampaImpronte() {
  const d = improntaDebug();
  if (!d) {
    console.log('\nℹ Non trovo keytool (arriva con Android Studio): installa Android Studio e rilancia' +
      '\n  npm run android:impronte\n');
    return;
  }
  console.log('\nImpronte della chiave di DEBUG di questo computer (da aggiungere in Firebase →' +
    '\nImpostazioni progetto → app Android → "Aggiungi impronta digitale"):');
  console.log('  SHA-1:   ' + d.sha1);
  if (d.sha256) console.log('  SHA-256: ' + d.sha256);
  console.log('Per l\'app sul Play Store servono anche quelle di "Firma dell\'app" della Play Console (vedi ANDROID.md).\n');
}

if (soloImpronte) { stampaImpronte(); process.exit(0); }

if (!existsSync(gsPath)) {
  console.error(`\n✗ Manca ${gsPath}\n  Scaricalo dalla Console Firebase (Impostazioni progetto → app Android ${PACCHETTO})` +
    `\n  e copialo in quella cartella, poi rilancia: npm run android\n  Le istruzioni sono in ANDROID.md.`);
  stampaImpronte();
  process.exit(1);
}

let gs;
try { gs = JSON.parse(readFileSync(gsPath, 'utf8')); }
catch { console.error(`\n✗ ${gsPath} non è un file JSON valido: riscaricalo dalla Console Firebase.\n`); process.exit(1); }

const client = (gs.client || []).find(c => c.client_info?.android_client_info?.package_name === PACCHETTO);
if (!client) {
  console.error(`\n✗ ${gsPath} non contiene l'app ${PACCHETTO}.` +
    '\n  In Firebase aggiungi un\'app Android con quel nome pacchetto e riscarica il file.\n');
  process.exit(1);
}
const progetto = gs.project_info?.project_id;
if (progetto && progetto !== 'farmacia-di-casa-eu') {
  console.warn(`\n⚠ google-services.json è del progetto "${progetto}", non di farmacia-di-casa-eu (quello in UE).`);
}
const oauth = client.oauth_client || [];
const web = oauth.some(o => o.client_type === 3) ||
  (client.services?.appinvite_service?.other_platform_oauth_client || []).some(o => o.client_type === 3);
const android = oauth.some(o => o.client_type === 1 && o.android_info?.package_name === PACCHETTO);
if (!web) {
  console.error('\n✗ Nel file manca il "client web" di Google: attiva l\'accesso Google in Firebase' +
    '\n  (Authentication → Metodo di accesso → Google) e riscarica google-services.json.\n');
  process.exit(1);
}
if (!android) {
  console.warn('\n⚠ In Firebase non c\'è ancora nessuna impronta SHA per l\'app Android:' +
    '\n  l\'app parte, ma "Continua con Google" darà errore. Aggiungi le impronte e riscarica il file.');
  stampaImpronte();
} else {
  console.log('✓ google-services.json a posto (progetto ' + (progetto || '?') + ')');
}
