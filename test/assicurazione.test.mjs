// F-20b: PDF unico della visita per l'assicurazione. Uso: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { creaPdfVisita, ordinaPerAssicurazione } from '../assicurazione.js';

// Un JPEG finto: per il PDF conta solo che i byte passino intatti.
const jpeg = new Uint8Array([0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x10, 0x4A, 0x46, 0x49, 0x46, 0x00, 0x80, 0xFE, 0xFF, 0xD9]);
const testo = b => Array.from(b, c => String.fromCharCode(c)).join('');

test('ordine: impegnativa, referti, fatture', () => {
  const o = ordinaPerAssicurazione([{ tipo: 'fattura', data: '2026-12-20' }, { tipo: 'referto', data: '2026-12-21' }, { tipo: 'impegnativa', data: '2026-11-01' }]);
  assert.deepEqual(o.map(d => d.tipo), ['impegnativa', 'referto', 'fattura']);
});

test('PDF: copertina con elenco e totale, poi una pagina per foto', () => {
  const bytes = creaPdfVisita({
    profilo: { nome: 'Mario' },
    visita: { titolo: 'Visita cardiologica', tipoNome: 'Visita', data: '2026-12-20', ora: '09:30', medico: 'Dott. Rossi', luogo: 'Ospedale' },
    documenti: [
      { tipo: 'referto', titolo: 'Referto cardiologico', data: '2026-12-20', pagine: [{ bytes: jpeg, w: 800, h: 1100 }] },
      { tipo: 'fattura', titolo: 'Fattura', data: '2026-12-20', importo: 120, pagine: [{ bytes: jpeg, w: 1100, h: 800 }, { bytes: jpeg, w: 800, h: 1100 }] },
    ],
    adesso: new Date(2026, 11, 27),
  });
  const t = testo(bytes);
  assert.ok(t.startsWith('%PDF-1.4'));
  assert.equal((t.match(/\/Type \/Page /g) || []).length, 4);
  assert.equal((t.match(/\/Filter \/DCTDecode/g) || []).length, 3);
  assert.ok(t.includes('Documentazione della visita'));
  assert.ok(t.includes('Totale delle fatture: \x80 120,00') || t.includes('Totale delle fatture: \\200 120,00'));
  assert.ok(t.includes('pagine 3-4'));
  // I byte del JPEG sono nel file così come sono.
  assert.ok(t.includes(testo(jpeg)));
  // L'offset nella tabella xref punta davvero agli oggetti (il file non è rotto dai byte binari).
  const xref = Number(t.match(/startxref\n(\d+)/)[1]);
  assert.ok(t.slice(xref).startsWith('xref'));
});
