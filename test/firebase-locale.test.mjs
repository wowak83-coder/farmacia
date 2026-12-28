// Il sito e le app caricano Firebase dalla copia in lib/firebase, mai da gstatic.com (server Google):
// così aprire una pagina non manda l'indirizzo IP dei visitatori a Google. Uso: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';

const CDN = /https?:\/\/www\.gstatic\.com\/firebasejs\//;

test('nessuna pagina o modulo del sito importa Firebase da gstatic.com', () => {
  const pagine = readdirSync('.').filter(f => /\.(html|js)$/.test(f) && f !== 'sw.js');
  const colpevoli = pagine.filter(f => CDN.test(readFileSync(f, 'utf8')));
  assert.deepEqual(colpevoli, []);
});

test('la copia di Firebase in lib/firebase si importa solo da sé', () => {
  for (const f of readdirSync('lib/firebase')) {
    const s = readFileSync(`lib/firebase/${f}`, 'utf8');
    assert.ok(!/from\s*["']https?:/.test(s), `${f} importa da un altro sito`);
    for (const m of s.matchAll(/from\s*["'](\.\/[^"']+)["']/g)) {
      assert.ok(readdirSync('lib/firebase').includes(m[1].slice(2)), `${f} importa ${m[1]} che non c'è`);
    }
  }
});
