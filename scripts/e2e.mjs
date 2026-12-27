// npm run e2e [-- opzioni di Playwright]: avvia gli emulatori Firebase (Auth, Firestore, Storage),
// lancia i test di test/e2e e spegne tutto alla fine. Esempio: npm run e2e -- -g "OGG" --headed
import { spawnSync } from 'node:child_process';

const extra = process.argv.slice(2).map(a => `'${a.replace(/'/g, `'\\''`)}'`).join(' ');
const r = spawnSync('npx', ['firebase', 'emulators:exec', '--project', 'demo-cerottino', '--only', 'auth,firestore,storage',
  `npx playwright test -c test/e2e ${extra}`.trim()], { stdio: 'inherit' });
process.exit(r.status ?? 1);
