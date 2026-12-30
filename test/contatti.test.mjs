// Prove di "La mia farmacia" / "Il mio medico" (numeri, link, messaggi già scritti) e della scheda di emergenza.
// Uso: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../contatti.js';

test('numeri di telefono italiani e internazionali', () => {
  assert.equal(C.normalizzaTelefono('333 123 4567'), '+393331234567');
  assert.equal(C.normalizzaTelefono('06/123.4567'), '+39061234567');
  assert.equal(C.normalizzaTelefono('0039 333-1234567'), '+393331234567');
  assert.equal(C.normalizzaTelefono('+41 79 123 45 67'), '+41791234567');
  assert.equal(C.normalizzaTelefono('ciao'), '');
  assert.equal(C.normalizzaTelefono(''), '');
  assert.equal(C.telefonoLeggibile('+393331234567'), '333 123 4567');
  assert.equal(C.telefonoLeggibile('06 1234567'), '061234567');
});

test('canali disponibili: WhatsApp solo con un cellulare o un numero WhatsApp', () => {
  assert.deepEqual(C.canali({ telefono: '06 1234567' }), ['chiama']);
  assert.deepEqual(C.canali({ telefono: '333 1234567' }), ['whatsapp', 'sms', 'chiama']);
  assert.deepEqual(C.canali({ telefono: '06 1234567', whatsapp: '347 0000000', email: 'a@b.it' }), ['whatsapp', 'email', 'chiama']);
  assert.deepEqual(C.canali({ email: 'sbagliata' }), []);
});

test('link: wa.me, sms, mailto e tel con il testo codificato', () => {
  const c = { telefono: '333 1234567', email: 'farmacia@esempio.it' };
  assert.equal(C.linkCanale('whatsapp', c, 'Ciao & grazie'), 'https://wa.me/393331234567?text=Ciao%20%26%20grazie');
  assert.equal(C.linkCanale('sms', c, 'a b'), 'sms:+393331234567?&body=a%20b');
  assert.equal(C.linkCanale('email', c, 'x', 'Oggetto'), 'mailto:farmacia@esempio.it?subject=Oggetto&body=x');
  assert.equal(C.linkCanale('chiama', c), 'tel:+393331234567');
  assert.equal(C.linkCanale('whatsapp', {}, 'x'), '');
});

test('contatto: pulizia e controlli', () => {
  assert.deepEqual(C.problemiContatto({ nome: '' }), ['Scrivi un nome']);
  assert.deepEqual(C.problemiContatto({ nome: 'F', telefono: 'abc', email: 'x' }), ['Il numero di telefono non sembra giusto', "L'email non sembra giusta"]);
  const p = C.pulisciContatto({ nome: '  Farmacia   Centrale ', telefono: '', orari: 'x'.repeat(500), codice: 123, lat: 41.9, lon: 12.5, altro: 'no' });
  assert.equal(p.nome, 'Farmacia Centrale');
  assert.equal(p.orari.length, 200);
  assert.equal(p.codice, 123);
  assert.equal(p.altro, undefined);
  assert.equal('telefono' in p, false);
  assert.ok(C.contattoVuoto({ nome: '  ' }));
});

test('codice NRE: dal campo e dalle note', () => {
  assert.equal(C.normalizzaNre('1200a 12345 67890'), '1200A1234567890');
  assert.equal(C.normalizzaNre('123'), '');
  assert.equal(C.trovaNre('Ricetta NRE: 1200A 1234567890, da ritirare'), '1200A1234567890');
  assert.equal(C.trovaNre('niente codice qui'), '');
});

test('messaggi già scritti', () => {
  const m = C.messaggio({ destinatario: 'farmacia', scopo: 'prenota', farmaci: ['Eutirox 50', 'Tachipirina'], nre: '1200A1234567890', paziente: 'Mamma' });
  assert.match(m, /^Buongiorno,\nvorrei prenotare Eutirox 50 e Tachipirina per Mamma \(ricetta elettronica, NRE 1200A1234567890\)/);
  assert.match(C.messaggio({ destinatario: 'farmacia', scopo: 'disponibile', farmaci: ['Aspirina'] }), /avete disponibile Aspirina\?/);
  assert.match(C.messaggio({ destinatario: 'farmacia', scopo: 'ricetta', nre: 'xx' }), /vi mando la ricetta elettronica\. Me la potete/);
  const med = C.messaggio({ destinatario: 'medico', scopo: 'ricetta', farmaci: ['Eutirox'] });
  assert.match(med, /^Buongiorno dottore,\navrei bisogno della ricetta per Eutirox\. Può mandarmi il codice NRE/);
  assert.doesNotMatch(C.messaggio({ destinatario: 'medico', scopo: 'ricetta', animale: true, paziente: 'Fido' }), /NRE/);
  assert.equal(C.oggettoEmail({ destinatario: 'medico', scopo: 'ricetta', farmaci: ['A'] }), 'Richiesta ricetta: A');
});

test('scheda di emergenza: pulizia, età, terapie in corso, righe', () => {
  const e = C.pulisciEmergenza({ gruppo: 'A-', allergie: ' penicillina ', nascita: '1950-06-15', contatti: [{ nome: 'Laura', relazione: 'figlia', telefono: '333 1234567' }, {}, {}, {}], terapie: true, extra: 'no' });
  assert.deepEqual(e, { gruppo: 'A−', allergie: 'penicillina', nascita: '1950-06-15', contatti: [{ nome: 'Laura', relazione: 'figlia', telefono: '333 1234567' }] });
  assert.ok(C.emergenzaVuota({}));
  assert.equal(C.eta('1950-06-15', new Date(2026, 11, 12)), 76);
  assert.equal(C.eta('1950-12-13', new Date(2026, 11, 12)), 75);
  const meds = [{ id: 'm1', nome: 'Eutirox 50', unita: 'compresse' }];
  const ter = [
    { nome: 'Tiroide', attiva: true, medicinali: [{ medId: 'm1', posDosi: 1, posQxDose: 1 }] },
    { nome: 'Vecchia', attiva: true, fine: '2026-01-01', medicinali: [{ medId: 'x', nome: 'Antibiotico' }] },
    { nome: 'Pausa', attiva: false, medicinali: [{ medId: 'y', nome: 'Altro' }] },
  ];
  const t = C.terapieInCorso(ter, meds, '2026-12-12');
  assert.deepEqual(t, [{ nome: 'Eutirox 50', dettaglio: '1 compressa, 1 volta al giorno' }]);
  const r = C.righeEmergenza({ nome: 'Io' }, e, t);
  assert.deepEqual(r.map(x => x.k), ['Allergie', 'Gruppo sanguigno', 'Terapie in corso', 'Età', 'Chiamare: figlia']);
  assert.equal(r.at(-1).tel, '+393331234567');
  assert.equal(C.righeEmergenza({}, { ...e, terapie: false }, t).some(x => x.k === 'Terapie in corso'), false);
});

test('più farmacie e medici: chiavi, elenco, posto libero, compattazione', () => {
  assert.deepEqual(C.chiaviContatto('farmacia'), ['farmacia', 'farmacia2', 'farmacia3']);
  assert.equal(C.chiaviContatto('medico').length, 5);
  assert.equal(C.tipoContatto('medico3'), 'medico');
  assert.equal(C.tipoContatto('farmacia'), 'farmacia');
  const ct = { farmacia: { nome: 'A' }, farmacia3: { nome: 'C' }, medico: { nome: 'Rossi', ruolo: 'di base' } };
  assert.deepEqual(C.contattiDi(ct, 'farmacia').map(x => x.chi), ['farmacia', 'farmacia3']);
  assert.equal(C.chiaveLibera(ct, 'farmacia'), 'farmacia2');
  assert.equal(C.chiaveLibera({ farmacia: { nome: 'A' }, farmacia2: { nome: 'B' }, farmacia3: { nome: 'C' } }, 'farmacia'), null);
  const senzaPrima = C.compattaContatti({ farmacia2: { nome: 'B' }, farmacia3: { nome: 'C' }, medico: { nome: 'Rossi' } }, 'farmacia');
  assert.deepEqual(senzaPrima, { farmacia: { nome: 'B' }, farmacia2: { nome: 'C' }, medico: { nome: 'Rossi' } });
  assert.equal(C.pulisciContatto({ nome: 'Bianchi', ruolo: '  Cardiologo ' }).ruolo, 'Cardiologo');
});

// ---- F-27: dalla rubrica ----
test('dalla rubrica: fisso in Telefono, cellulare in WhatsApp, prima email valida', async () => {
  const { contattoDaRubrica } = await import('../contatti.js');
  const c = contattoDaRubrica({ nome: 'Dott. Rossi', organizzazione: 'Studio Rossi',
    telefoni: [{ numero: '333 1234567', mobile: true }, { numero: '02 1234567', mobile: false }], email: ['nonvalida', 'rossi@studio.it'], indirizzo: 'Via Roma 1, 20100 Milano' });
  assert.deepEqual(c, { nome: 'Dott. Rossi', telefono: '02 1234567', whatsapp: '333 1234567', email: 'rossi@studio.it', indirizzo: 'Via Roma 1, 20100 Milano' });
});
test('dalla rubrica: solo cellulare va in Telefono; per la farmacia vale il nome dell\'azienda', async () => {
  const { contattoDaRubrica } = await import('../contatti.js');
  assert.deepEqual(contattoDaRubrica({ nome: 'Mario', organizzazione: 'Farmacia Centrale', telefoni: [{ numero: '+39 333 1234567', mobile: true }] }, 'farmacia'),
    { nome: 'Farmacia Centrale', telefono: '+39 333 1234567' });
  assert.deepEqual(contattoDaRubrica({ nome: 'Anna', telefoni: ['abc'] }), { nome: 'Anna' });
  assert.deepEqual(contattoDaRubrica(null), {});
});
