import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { alzaVersione } from '../scripts/versione-sw.mjs';

test('alza di 1 la versione della cache', () => {
  assert.equal(alzaVersione("const CACHE = 'farmacia-v109';\nx"), "const CACHE = 'farmacia-v110';\nx");
});
test('sw.js ha la riga che l\'azione sa cambiare', () => {
  assert.match(alzaVersione(readFileSync(new URL('../sw.js', import.meta.url), 'utf8')), /farmacia-v\d+/);
});
test('senza riga CACHE: errore', () => {
  assert.throws(() => alzaVersione('niente'));
});
