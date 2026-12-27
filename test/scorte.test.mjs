import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pezziConfezione, sottoMinimo, isScorteBassa } from '../calcoli.js';
import { testoListaSpesa } from '../contatti.js';

test('pezzi per confezione (F-22)', () => {
  assert.equal(pezziConfezione({ perConfezione: 16 }), 16);
  assert.equal(pezziConfezione({ confezione: '500 mg 20 compresse' }), 20);
  assert.equal(pezziConfezione({ confezione: '"1000 MG COMPRESSE" 16 COMPRESSE IN BLISTER PVC/AL' }), 16);
  assert.equal(pezziConfezione({ confezione: '30 cps' }), 30);
  assert.equal(pezziConfezione({ confezione: 'sciroppo 1 flacone 150 ml' }), null);
  assert.equal(pezziConfezione({}), null);
});

test('farmaci senza terapia: soglia in pezzi (F-22)', () => {
  const m = { id: 'a', quantita: 3, minimo: 4 };
  assert.equal(sottoMinimo(m, []), true);
  assert.equal(isScorteBassa(m, []), true);
  assert.equal(isScorteBassa({ id: 'a', quantita: 10, minimo: 4 }, []), false);
  assert.equal(isScorteBassa({ id: 'a', quantita: 0 }, []), false);       // senza minimo non avvisa (come prima)
  assert.equal(isScorteBassa({ id: 'a', quantita: '', minimo: 4 }, []), false);
});

test('testo della lista per la farmacia (F-22)', () => {
  assert.equal(testoListaSpesa([{ nome: 'Tachipirina' }, { nome: 'Eutirox', ricetta: true }], 'Mamma'),
    'Da prendere in farmacia (per Mamma):\n• Tachipirina\n• Eutirox – serve la ricetta');
});
