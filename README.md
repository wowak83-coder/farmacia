# farmacia
## Versione della cache del sito (sw.js)
Non alzare a mano la riga `const CACHE = 'farmacia-vN'` in `sw.js` nelle PR: dopo ogni merge su main la alza da sola
l'azione **Versione cache sito** (`.github/workflows/versione-sw.yml`), con un commit di github-actions[bot] su main.
Dopo un merge, prima di lavorare in locale, fai `git pull`.
