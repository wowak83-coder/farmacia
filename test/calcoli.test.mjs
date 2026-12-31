// Prove dello storico dosi, dell'aderenza, del promemoria ricetta e del PDF.
// Uso: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { storico, dosiDelGiorno, aggiornaPrese, giornoAvvisoRicetta, terapiaPrevistaIl, aggiungiGiorni, GIORNI_STORICO } from '../calcoli.js';
import { creaRapportoPdf } from '../rapporto.js';
import { aCapo } from '../pdf.js';

const adesso = new Date(2026, 11, 11, 12, 0); // 11 dicembre 2026, ore 12
const med = { id: 'm1', nome: 'Amoxicillina', unita: 'compresse', quantita: 20, soglia: 5, ricetta: true };
const terapia = {
  id: 't1', nome: 'Antibiotico', attiva: true, cronica: false, inizio: '2026-12-08', fine: '2026-12-20',
  createdAt: new Date(2026, 11, 8, 9).getTime(),
  medicinali: [{ medId: 'm1', nome: 'Amoxicillina', posDosi: 2, posQxDose: 1, alarms: ['08:00', '20:00'] }],
  prese: { '2026-12-08': ['m1@08:00', 'm1@20:00'], '2026-12-09': ['m1@08:00'], '2026-12-11': ['m1@08:00'] }
};

test('storico: prese, saltate e dosi future di oggi', () => {
  const s = storico([terapia], [med], '2026-12-05', '2026-12-11', adesso);
  // 8: 2/2, 9: 1/2, 10: 0/2, 11: 1/1 (le 20:00 non è ancora passata)
  assert.equal(s.previste, 7);
  assert.equal(s.prese, 4);
  assert.equal(s.percentuale, 57);
  assert.equal(s.giorni.find(g => g.data === '2026-12-07').previste, 0);
  assert.deepEqual(s.perFarmaco.map(f => [f.nome, f.prese, f.previste]), [['Amoxicillina', 4, 7]]);
});

test('le pause non contano come dosi saltate', () => {
  const t = { ...terapia, pause: [{ dal: '2026-12-09', al: '2026-12-11' }] };
  assert.equal(terapiaPrevistaIl(t, '2026-12-09'), false);
  assert.equal(terapiaPrevistaIl(t, '2026-12-10'), false);
  assert.equal(terapiaPrevistaIl(t, '2026-12-11'), true);
  const inPausa = { ...terapia, attiva: false, pausaDal: '2026-12-10' };
  assert.equal(terapiaPrevistaIl(inPausa, '2026-12-09'), true);
  assert.equal(terapiaPrevistaIl(inPausa, '2026-12-10'), false);
});

test('una dose presa con un orario poi tolto resta nello storico', () => {
  const t = { ...terapia, medicinali: [{ ...terapia.medicinali[0], alarms: ['09:00'] }] };
  const d = dosiDelGiorno([t], [med], '2026-12-08');
  assert.deepEqual(d.map(x => [x.ora, x.presa]), [['08:00', true], ['09:00', false], ['20:00', true]]);
});

test('aggiornaPrese: segna, toglie e scarta i giorni troppo vecchi', () => {
  const vecchio = aggiungiGiorni('2026-12-11', -(GIORNI_STORICO + 1));
  let p = aggiornaPrese({ [vecchio]: ['x@08:00'], '2026-12-10': ['m1@08:00'] }, '2026-12-10', 'm1@20:00', '2026-12-11');
  assert.deepEqual(p, { '2026-12-10': ['m1@08:00', 'm1@20:00'] });
  p = aggiornaPrese({ '2026-12-10': ['m1@08:00'] }, '2026-12-10', 'm1@08:00', '2026-12-11');
  assert.deepEqual(p, {});
});

test('promemoria ricetta: giorno in cui le scorte scendono alla soglia', () => {
  const t = { ...terapia, fine: '2027-01-30' };
  // 20 compresse dall'8/12, 2 al giorno: all'11/12 ne restano 13 (14 meno la dose delle 8 già segnata) → 6 giorni, soglia 5 → avviso il 12/12
  assert.equal(giornoAvvisoRicetta(med, [t], adesso), '2026-12-12');
  assert.equal(giornoAvvisoRicetta({ ...med, ricetta: false }, [t], adesso), null);
  assert.equal(giornoAvvisoRicetta({ ...med, ricettaChiesta: '2026-12-10' }, [t], adesso), null);
  // Dopo un nuovo acquisto (scorte aggiornate) la ricetta chiesta prima non vale più.
  assert.equal(giornoAvvisoRicetta({ ...med, ricettaChiesta: '2026-12-01', dataAggiornaScorte: '2026-12-05' }, [t], adesso), '2026-12-12');
});

test('aCapo spezza le righe lunghe', () => {
  const righe = aCapo('Prendere a stomaco pieno con un bicchiere d\'acqua, mattina e sera', 100, 10);
  assert.ok(righe.length > 1);
});

test('il PDF per il medico è un PDF valido', () => {
  const bytes = creaRapportoPdf({ profilo: { nome: 'Mamma' }, terapie: [terapia], medicinali: [med], giorni: 30, adesso });
  const s = Buffer.from(bytes).toString('latin1');
  assert.ok(s.startsWith('%PDF-1.4'));
  assert.ok(s.trimEnd().endsWith('%%EOF'));
  const xref = Number(s.match(/startxref\n(\d+)/)[1]);
  assert.equal(s.slice(xref, xref + 4), 'xref');
  assert.ok(s.includes('Riepilogo terapie'));
});

import { creaRapportoFamigliaPdf, perSettimana, perMese } from '../rapporto.js';
test('report avanzati: settimane, mesi e PDF con più profili', () => {
  const giorni = Array.from({ length: 10 }, (_, i) => ({ data: aggiungiGiorni('2026-11-28', i), previste: 2, prese: i % 2 ? 2 : 1 }));
  const sett = perSettimana(giorni);
  assert.equal(sett.length, 2);
  assert.deepEqual([sett[0].previste, sett[0].prese, sett[1].previste], [14, 10, 6]);
  assert.deepEqual(perMese(giorni).map(m => [m.mese, m.previste]), [['2026-11', 6], ['2026-12', 14]]);
  const t2 = { ...terapia, id: 't2', inizio: '2026-06-01', fine: '2026-12-31' };
  for (const g of [182, 365]) {
    const bytes = creaRapportoFamigliaPdf({ giorni: g, adesso, profili: [
      { profilo: { nome: 'Mamma' }, terapie: [terapia], medicinali: [med] },
      { profilo: { nome: 'Fido', tipo: 'animale', specie: 'Cane' }, terapie: [t2], medicinali: [med] },
    ] });
    const s = Buffer.from(bytes).toString('latin1');
    assert.ok(s.startsWith('%PDF-1.4') && s.trimEnd().endsWith('%%EOF'));
    assert.ok(s.includes('Riepilogo terapie') && s.includes('Fido') && s.includes('Una barra per settimana'));
  }
});

test('scorte: la pausa e l\'archivio non restituiscono le dosi già prese', async () => {
  const { scorteReali } = await import('../calcoli.js');
  const m = { id: 'm1', quantita: 20 };
  const t = { ...terapia, fine: '2027-01-30' };
  // dall'8 al 10 dicembre: 3 giorni × 2 = 6, più la dose di oggi già segnata → 13
  assert.equal(scorteReali(m, [t], adesso), 13);
  // In pausa dal 10: contano 8 e 9 → 16 (prima tornava a 20)
  assert.equal(scorteReali(m, [{ ...t, attiva: false, pausaDal: '2026-12-10' }], adesso), 16);
  // Archiviata il 10: come sopra
  assert.equal(scorteReali(m, [{ ...t, attiva: false, archiviata: '2026-12-10', pausaDal: '2026-12-10' }], adesso), 16);
  // Ripresa dopo una pausa 9-10: il 9 non conta → 8 e 10 → 16, meno la dose di oggi già segnata → 15
  assert.equal(scorteReali(m, [{ ...t, pause: [{ dal: '2026-12-09', al: '2026-12-10' }] }], adesso), 15);
  // Quantità 0 è una quantità vera, non "non la seguo"
  assert.equal(scorteReali({ id: 'm1', quantita: 0 }, [], adesso), 0);
});

test('PDF per il medico con le visite dell\'agenda', () => {
  const adesso = new Date(2026, 11, 20, 10, 0);
  const bytes = creaRapportoPdf({ profilo: { nome: 'Mamma' }, terapie: [], medicinali: [], giorni: 30, adesso,
    appuntamenti: [{ tipo: 'visita', titolo: 'Ecografia', data: '2026-12-10', esito: 'Nella norma', domande: [{ testo: 'Sport', risposta: 'Si' }] },
      { tipo: 'visita', titolo: 'Dermatologo', data: '2027-01-15', ora: '10:00' }] });
  const s = Buffer.from(bytes).toString('latin1');
  for (const t of ['VISITE ED ESAMI NEL PERIODO', 'Ecografia', 'Nella norma', 'PROSSIMI APPUNTAMENTI', 'Dermatologo']) assert.ok(s.includes(t), t);
  const senza = Buffer.from(creaRapportoPdf({ profilo: { nome: 'Mamma' }, terapie: [], medicinali: [], giorni: 30, adesso })).toString('latin1');
  assert.ok(!senza.includes('PROSSIMI APPUNTAMENTI'));
});

test('scorte: le dosi di oggi segnate come prese calano subito', async () => {
  const { scorteReali } = await import('../calcoli.js');
  const ora = new Date(2026, 11, 31, 10, 0);
  const t = { id: 't1', attiva: true, inizio: '2026-12-31', medicinali: [{ medId: 'm1', alarms: ['08:00', '09:00'], posDosi: 2, posQxDose: 1 }] };
  const prima = new Date(2026, 11, 31, 7, 0).getTime();
  // Scorte scritte alle 7: ne resta 1; le due dosi segnate (8 e 9) la portano a 0 subito, non domani.
  assert.equal(scorteReali({ id: 'm1', quantita: 1, scorteTs: prima }, [t], ora), 1);
  assert.equal(scorteReali({ id: 'm1', quantita: 1, scorteTs: prima }, [{ ...t, prese: { '2026-12-31': ['m1@08:00'] } }], ora), 0);
  assert.equal(scorteReali({ id: 'm1', quantita: 3, scorteTs: prima }, [{ ...t, prese: { '2026-12-31': ['m1@08:00', 'm1@09:00'] } }], ora), 1);
  // Scorte riscritte alle 8.30: la dose delle 8 era già tolta, conta solo quella delle 9.
  assert.equal(scorteReali({ id: 'm1', quantita: 3, scorteTs: new Date(2026, 11, 31, 8, 30).getTime() }, [{ ...t, prese: { '2026-12-31': ['m1@08:00', 'm1@09:00'] } }], ora), 2);
  // Le dosi di un altro farmaco non contano; il giorno dopo la dose segnata non si conta due volte.
  assert.equal(scorteReali({ id: 'm1', quantita: 3, scorteTs: prima }, [{ ...t, prese: { '2026-12-31': ['m2@08:00'] } }], ora), 3);
  assert.equal(scorteReali({ id: 'm1', quantita: 5, scorteTs: prima }, [{ ...t, prese: { '2026-12-31': ['m1@08:00'] } }], new Date(2027, 0, 1, 7, 0)), 3);
});
