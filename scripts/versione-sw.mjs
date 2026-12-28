// Alza di 1 la versione della cache del sito in sw.js (const CACHE = 'farmacia-vN').
// La usa l'azione .github/workflows/versione-sw.yml dopo ogni merge su main.
import { readFileSync, writeFileSync } from 'node:fs';

export function alzaVersione(testo) {
  const m = testo.match(/const CACHE = 'farmacia-v(\d+)';/);
  if (!m) throw new Error('Riga CACHE non trovata in sw.js');
  return testo.replace(m[0], `const CACHE = 'farmacia-v${Number(m[1]) + 1}';`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const f = new URL('../sw.js', import.meta.url);
  const nuovo = alzaVersione(readFileSync(f, 'utf8'));
  writeFileSync(f, nuovo);
  console.log(nuovo.match(/farmacia-v\d+/)[0]);
}
