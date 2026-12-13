// Prove della lettura dei codici, con i codici veri delle confezioni fotografate.
// Uso: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { leggiCodice } from '../codici.js';

test('farmaco veterinario, GS1 Data Matrix (formato leggibile)', () => {
  const r = leggiCodice('(01)05420036924678(17)271000(10)LE2096981');
  assert.equal(r.tipo, 'gs1');
  assert.equal(r.gtin, '05420036924678');
  assert.equal(r.scadenza, '2027-10');
  assert.equal(r.lotto, 'LE2096981');
});

test('stesso codice senza parentesi', () => {
  const r = leggiCodice('01054200369246781727100010LE2096981');
  assert.equal(r.scadenza, '2027-10');
  assert.equal(r.lotto, 'LE2096981');
});

test('dispositivo medico UDI senza separatori: lotto prima della scadenza', () => {
  const r = leggiCodice('010800214012301610DD118917310331');
  assert.equal(r.gtin, '08002140123016');
  assert.equal(r.lotto, 'DD1189');
  assert.equal(r.scadenza, '2031-03');
});

test('Data Matrix italiano con AIC (AI 716) e separatori GS', () => {
  const r = leggiCodice('0108002140123016716041273018\u001d211234567890\u001d17280531\u001d10ABC12');
  assert.equal(r.aic, '041273018');
  assert.equal(r.seriale, '1234567890');
  assert.equal(r.scadenza, '2028-05');
  assert.equal(r.lotto, 'ABC12');
});

test('codice AIC del bollino (Code 39)', () => {
  assert.equal(leggiCodice('A041273018').aic, '041273018');
  assert.equal(leggiCodice('041273018').tipo, 'aic');
});

test('EAN-13 valido e non valido', () => {
  assert.equal(leggiCodice('8001234567897').tipo, 'ean');
  assert.equal(leggiCodice('8001234567890').tipo, 'sconosciuto');
});

test('codice interno della boccetta (non serve)', () => {
  assert.equal(leggiCodice('49836E744/4-IT').tipo, 'sconosciuto');
});

import { scadenzaDaTesti, lottoDaTesti, nreDa } from '../codici.js';

test('scadenza dal testo stampato', () => {
  assert.equal(scadenzaDaTesti(['EXP 10.2027', 'Lot 815']), '2027-10');
  assert.equal(scadenzaDaTesti(['SCAD. 03/2026']), '2026-03');
  assert.equal(scadenzaDaTesti(['Scad 03 2026']), '2026-03');
  assert.equal(scadenzaDaTesti(['EXP', '10 2027']), '2027-10');            // su due righe
  assert.equal(scadenzaDaTesti(['PROD 01/2024', 'EXP 01/2027']), '2027-01');
  assert.equal(scadenzaDaTesti(['01/2024', '01/2027']), '2027-01');         // la più lontana
  assert.equal(scadenzaDaTesti(['SCAD OTT 2027']), '2027-10');
  assert.equal(scadenzaDaTesti(['EXP 2028-05']), '2028-05');
  assert.equal(scadenzaDaTesti(['ScAD 31/05/28']), '2028-05');
  assert.equal(scadenzaDaTesti(['TACHIPIRINA 500 mg', '20 compresse']), '');
  assert.equal(scadenzaDaTesti(['Prezzo al pubblico: € 48,50']), '');
});

test('scadenza dal testo: formati delle scatole italiane ed errori di lettura', () => {
  assert.equal(scadenzaDaTesti(['SCAD.03/2027']), '2027-03');
  assert.equal(scadenzaDaTesti(['SCAD03/2027']), '2027-03');               // senza spazio
  assert.equal(scadenzaDaTesti(['EXP2027-03']), '2027-03');
  assert.equal(scadenzaDaTesti(['EXP 2027 03']), '2027-03');               // anno prima del mese, spazio
  assert.equal(scadenzaDaTesti(['Scad. 03 27']), '2027-03');
  assert.equal(scadenzaDaTesti(['EXP 032027']), '2027-03');
  assert.equal(scadenzaDaTesti(['Scad./Exp. 03/2027']), '2027-03');
  assert.equal(scadenzaDaTesti(['SCAD. O3/2O27']), '2027-03');             // O al posto di 0 (rilievo)
  assert.equal(scadenzaDaTesti(['l0/2027']), '2027-10');
  assert.equal(scadenzaDaTesti(['LOTTO 23A456\n03 2027']), '2027-03');     // blocco su due righe, senza parola
  assert.equal(scadenzaDaTesti(['L 23A456 03/2027']), '2027-03');          // data in rilievo senza parola
  assert.equal(scadenzaDaTesti(['PROD 01/2024 L 12345', 'L 12345 01/2027']), '2027-01');
  assert.equal(scadenzaDaTesti(['SCAD DIC 2027']), '2027-12');
  assert.equal(scadenzaDaTesti(['EXPIRES 2028-05']), '2028-05');
  assert.equal(scadenzaDaTesti(['EXPECTORANT 10 ml']), '');
  assert.equal(scadenzaDaTesti(['20 compresse 500 mg']), '');
});

test('lotto dal testo stampato', () => {
  assert.equal(lottoDaTesti(['Lot.: LE2096981', 'Exp.: 10/2027']), 'LE2096981');
  assert.equal(lottoDaTesti(['20 compresse']), '');
});

test('codice NRE dal promemoria', () => {
  assert.equal(nreDa(['1200A', '1234567890', 'RSSMRA80A01H501U'], []), '1200A1234567890');   // in due parti
  assert.equal(nreDa(['1200A1234567890'], []), '1200A1234567890');
  assert.equal(nreDa([], ['CODICE NRE 1200A 1234567890']), '1200A1234567890');              // dal testo
  assert.equal(nreDa(['RSSMRA80A01H501U'], []), '');                                          // il codice fiscale no
});

test('bollino: codice a barre Code 32 (Aspirina C 20 cpr, A004763330)', () => {
  const r = leggiCodice('04KCQ2');
  assert.equal(r.tipo, 'aic');
  assert.equal(r.aic, '004763330');
  assert.equal(leggiCodice('*04KCQ2*').aic, '004763330');
  assert.equal(leggiCodice('04KCQ3').tipo, 'sconosciuto');   // cifra di controllo sbagliata
});
