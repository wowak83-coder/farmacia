// Trova il codice di una farmacia da mettere in partner-farmacie.json (F-25).
//   npm run farmacia:cerca -- "castoldi abbiategrasso"
// Cerca tutte le parole nel nome, nell'indirizzo, nel CAP e nel comune.
import { readFileSync, readdirSync } from 'node:fs';
import { daRiga, nomeFarmacia, indirizzoCompleto, normalizza } from '../farmacie.js';

const parole = normalizza(process.argv.slice(2).join(' ')).split(/\s+/).filter(Boolean);
if (!parole.length) { console.log('Scrivi nome e comune della farmacia, per esempio: npm run farmacia:cerca -- "castoldi abbiategrasso"'); process.exit(1); }
const trovate = [];
for (const file of readdirSync('farmacie').filter(f => /^[A-Z]{2}\.json$/.test(f))) {
  const sigla = file.slice(0, 2);
  for (const r of JSON.parse(readFileSync(`farmacie/${file}`, 'utf8'))) {
    const f = daRiga(r, sigla);
    const testo = normalizza(`${f.nomeRaw} ${f.indirizzo} ${f.cap} ${f.comune} ${f.frazione} ${sigla}`);
    if (parole.every(p => testo.includes(p))) trovate.push(f);
  }
}
for (const f of trovate.slice(0, 30)) console.log(`${String(f.codice).padEnd(8)} ${nomeFarmacia(f)} · ${indirizzoCompleto(f)}`);
console.log(trovate.length ? `\n${trovate.length} trovate${trovate.length > 30 ? ' (mostro le prime 30: aggiungi parole)' : ''}. Il codice è il primo numero.` : 'Nessuna farmacia trovata.');
