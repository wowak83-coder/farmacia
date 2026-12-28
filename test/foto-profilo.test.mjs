import test from 'node:test';
import assert from 'node:assert/strict';
import { fotoValida, ritaglioQuadrato, MAX_CARATTERI } from '../foto-profilo.js';

test('foto valida: solo data URL JPEG/PNG in base64, non enorme', () => {
  assert.ok(fotoValida('data:image/jpeg;base64,/9j/4AAQ=='));
  assert.ok(fotoValida('data:image/png;base64,iVBORw0KGgo='));
  assert.ok(!fotoValida('data:image/svg+xml;base64,PHN2Zz4='));
  assert.ok(!fotoValida('https://example.test/a.jpg'));
  assert.ok(!fotoValida('data:image/jpeg;base64,abc" onerror="x'));
  assert.ok(!fotoValida('data:image/jpeg;base64,' + 'A'.repeat(MAX_CARATTERI)));
  assert.ok(!fotoValida(null));
});

test('ritaglio quadrato centrale', () => {
  assert.deepEqual(ritaglioQuadrato(400, 300), [50, 0, 300]);
  assert.deepEqual(ritaglioQuadrato(300, 500), [0, 100, 300]);
  assert.deepEqual(ritaglioQuadrato(200, 200), [0, 0, 200]);
});
