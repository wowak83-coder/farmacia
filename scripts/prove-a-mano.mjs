// Quali prove a mano servono per la prossima versione (test/ios/README.md, "Prove a mano").
// Guarda cosa è cambiato dall'ultima versione provata e uscita (test/ios/ultimo-rilascio.txt,
// oppure il commit passato come argomento) e propone solo le prove toccate dalle modifiche.
// Uso: npm run test:mano            (confronto con ultimo-rilascio.txt)
//      npm run test:mano -- abc1234 (confronto con un commit a scelta)
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const git = (...a) => execFileSync('git', a, { encoding: 'utf8', maxBuffer: 1 << 28 });
const [nome, commitFile] = readFileSync(new URL('../test/ios/ultimo-rilascio.txt', import.meta.url), 'utf8').trim().split(/\s+/);
const base = process.argv[2] || commitFile;
const daDove = process.argv[2] ? base : `${nome} (${base})`;

// Per ogni prova: file che la riguardano interamente, e parole che, se compaiono
// in righe cambiate di altri file (index.html, widget.js, WidgetPlugin.swift...), la rendono necessaria.
const PROVE = [
  { n: 1, titolo: 'Sveglia vera a telefono bloccato (meglio due profili alla stessa ora)',
    file: [/SvegliaLiveActivity/, /CerottinoWidget\//],
    parole: /sveglia|alarmkit|creaSveglie|vociPerProfilo|chiediDosePresa|modalDosePresa|RimandaDoseIntent|PresaDoseIntent|rimandi/i },
  { n: 2, titolo: 'Notifica tenuta premuta: Presa e Rimanda (modalità sveglia spenta)',
    file: [/ios\/App\/App\/AppDelegate\.swift$/],
    parole: /registerActionTypes|localNotificationActionPerformed|function azioneNotifica|actionTypeId|DOSE_RIMANDA|function segnaPrese/ },
  { n: 3, titolo: 'Scansione della confezione con la fotocamera',
    file: [/ScannerPlugin\.swift$/, /^scanner\.js$/, /RubricaPlugin|ScannerPlugin\.java/],
    parole: /Scanner\.|scansiona|apriScanner|farm_codici|webcam/i },
  { n: 4, titolo: 'Presa dall\'Apple Watch e complicazione che avanza',
    file: [/Cerottino Watch App\//, /Cerottino Complicazione\//],
    parole: /function creaDatiOrologio|function presaDaOrologio|class Orologio|WCSession|transferUserInfo|ORE_INDIETRO/ },
  { n: 6, titolo: 'Link d\'invito da WhatsApp su iPhone: si apre Cerottino con il codice già scritto',
    file: [/^\.well-known\//, /App\.entitlements$/],
    parole: /appUrlOpen|getLaunchUrl|associated-domains|applinks/ },
  { n: 8, titolo: 'Android, Chrome: notifica push a sito chiuso, "Presa" dalla notifica, sblocco con l\'impronta vera',
    file: [/^push-web\.js$/, /^functions\/push-web\.js$/, /^blocco\.js$/],
    parole: /pushManager|PushSubscription|webpush|VAPID|navigator\.credentials|PublicKeyCredential|addEventListener\(['"](push|notificationclick)/ },
  { n: 5, titolo: 'Prima apertura con i tuoi dati veri, dopo l\'export ZIP (una volta)',
    file: [/^armadietto\.js$/, /^firestore\.rules$/, /^protezione\.js$/],
    parole: /migra|operazioniMigrazione|allineaCasa|tornaAiProfili/ },
];

const cambiati = git('diff', '--name-only', `${base}..HEAD`).split('\n').filter(Boolean)
  .filter(f => !/^test\/|^scripts\/|\.md$|^sw\.js$/.test(f))
  // Le pagine di solo testo (privacy, login, termini...) non toccano le prove a mano.
  .filter(f => !/\.html$/.test(f) || f === 'index.html');
// (i file nascosti come .well-known/ contano: servono ai link che aprono l'app)
const righe = {};
for (const f of cambiati) {
  try {
    righe[f] = git('diff', '-U0', `${base}..HEAD`, '--', f).split('\n')
      .filter(r => /^[+-]/.test(r) && !/^(\+\+\+|---)/.test(r) && !/^[+-]\s*import\s/.test(r)).join('\n');
  } catch { righe[f] = ''; }
}

const servono = [];
for (const p of PROVE) {
  const motivi = new Set();
  for (const f of cambiati) {
    if (p.file.some(re => re.test(f))) motivi.add(f);
    else if (p.parole.test(righe[f])) motivi.add(f);
  }
  if (motivi.size) servono.push({ ...p, motivi: [...motivi].slice(0, 4) });
}

console.log(`\nProve a mano rispetto a ${daDove}:\n`);
if (!servono.length) console.log('  Nessuna: le parti che si provano a mano non sono cambiate. Bastano i test automatici.\n');
for (const p of servono) console.log(`  ${p.n}. ${p.titolo}\n     cambiati: ${p.motivi.join(', ')}\n`);
const saltate = PROVE.filter(p => !servono.includes(p) && !servono.some(s => s.n === p.n));
if (saltate.length) console.log('Si possono saltare (nessuna modifica):\n' + saltate.map(p => `  ${p.n}. ${p.titolo}`).join('\n') + '\n');
console.log('Dopo l\'uscita in App Store di una versione, aggiorna test/ios/ultimo-rilascio.txt (versione e commit).');
