// F-16: lettura di appuntamenti e documenti da un testo (SMS, PDF, foto riconosciuta sul telefono).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { leggiAppuntamento, leggiDocumento, trovaDate, trovaOra, unisci, jsonDaRisposta } from '../lettura.js';

const oggi = new Date(2026, 11, 24);

test('date: formati numerici, mese a parole, senza anno (la prossima volta)', () => {
  assert.deepEqual(trovaDate('il 12/01/2027 e il 3-2-27 e il 5.3.2027', oggi).map(x => x.data), ['2027-01-12', '2027-02-03', '2027-03-05']);
  assert.deepEqual(trovaDate('lunedì 8 febbraio alle 8', oggi).map(x => x.data), ['2027-02-08']);
  assert.deepEqual(trovaDate('il 30 dicembre', oggi).map(x => x.data), ['2026-12-30']);
  assert.deepEqual(trovaDate('scade il 10/12', oggi).map(x => x.data), ['2027-12-10']);
  assert.deepEqual(trovaDate('31/02/2027', oggi), []);
});

test('ora: "ore", "alle", "h" o hh:mm', () => {
  assert.equal(trovaOra('ore 9.15'), '09:15');
  assert.equal(trovaOra('alle 10:30'), '10:30');
  assert.equal(trovaOra('h 08:00 prelievo'), '08:00');
  assert.equal(trovaOra('nessun orario'), '');
});

test('SMS di prenotazione con impegnativa, digiuno e codice', () => {
  const a = leggiAppuntamento("Gentile utente, le ricordiamo l'appuntamento per ECOGRAFIA ADDOME COMPLETO il 12/01/2027 alle ore 10:30 presso Ospedale San Paolo, Via A. di Rudinì 8, Milano. Portare impegnativa e tessera sanitaria. Presentarsi a digiuno. Cod. pren. 2027AB1234", oggi);
  assert.equal(a.tipo, 'esame');
  assert.equal(a.titolo, 'Ecografia addome completo');
  assert.equal(a.data, '2027-01-12');
  assert.equal(a.ora, '10:30');
  assert.equal(a.luogo, 'Ospedale San Paolo, Via A. di Rudinì 8, Milano');
  assert.deepEqual(a.portare, ['Impegnativa', 'Tessera sanitaria']);
  assert.equal(a.digiuno, true);
  assert.equal(a.note, 'Prenotazione 2027AB1234');
});

test('foglio del CUP: visita, medico, struttura', () => {
  const a = leggiAppuntamento('CUP Regione: prenotazione n. 99887766 Visita cardiologica Dott.ssa Maria Rossi 03/02/27 ore 9.15 Poliambulatorio ASST Fatebenefratelli, piano 2. Per disdire chiamare 800123456', oggi);
  assert.equal(a.tipo, 'visita');
  assert.equal(a.titolo, 'Visita cardiologica');
  assert.equal(a.medico, 'Dott.ssa Maria Rossi');
  assert.equal(a.data, '2027-02-03');
  assert.equal(a.ora, '09:15');
  assert.equal(a.luogo, 'Poliambulatorio ASST Fatebenefratelli, piano 2');
});

test('la data dell\'appuntamento è la prima da oggi in poi (non quella dell\'SMS)', () => {
  const a = leggiAppuntamento('Inviato il 20/12/2026. Visita oculistica il 15/01/2027 ore 11:00', oggi);
  assert.equal(a.data, '2027-01-15');
});

test('referto: esame, data dell\'esame, medico refertante', () => {
  const d = leggiDocumento('ASST Santi Paolo e Carlo - U.O. Radiologia\nPaziente: ROSSI MARIO\nData esame: 10/12/2026\nECOGRAFIA ADDOME SUPERIORE\nFegato di dimensioni regolari\nIl medico refertante Dott. Luigi Bianchi\nRefertato il 11/12/2026', oggi);
  assert.deepEqual([d.tipo, d.titolo, d.data, d.medico], ['referto', 'Ecografia addome superiore', '2026-12-10', 'Dott. Luigi Bianchi']);
});

test('ricetta elettronica: NRE anche con gli spazi', () => {
  const d = leggiDocumento("SERVIZIO SANITARIO NAZIONALE - RICETTA ELETTRONICA - PROMEMORIA PER L'ASSISTITO\nNRE 1200A 1234567890\nPrescrizione: EUTIROX 50 MCG\nData 20/12/2026 DOTT. PAOLO VERDI", oggi);
  assert.deepEqual([d.tipo, d.nre, d.data, d.medico], ['ricetta', '1200A1234567890', '2026-12-20', 'Dott. Paolo Verdi']);
});

test('esami del sangue: nessun valore interpretato, solo il titolo', () => {
  const d = leggiDocumento('Laboratorio Analisi\nAccettazione 15/11/2026\nEmocromo completo\nGlicemia 92 mg/dl', oggi);
  assert.deepEqual([d.tipo, d.titolo, d.data], ['referto', 'Esami del sangue', '2026-11-15']);
  assert.equal(Object.values(d).some(v => /92/.test(String(v))), false);
});

test('modello sul telefono: riempie solo i campi vuoti e solo con cose presenti nel testo', () => {
  const testo = 'Visita dermatologica presso Studio Medico Centrale, giovedì prossimo';
  const regole = leggiAppuntamento(testo, oggi);
  const modello = jsonDaRisposta('Ecco: {"titolo":"Visita oncologica","data":"2027-01-07","ora":"25:00","luogo":"Studio Medico Centrale","medico":"Dott. Inventato"}');
  const u = unisci({ ...regole, luogo: '' }, modello, testo, ['titolo', 'data', 'ora', 'luogo', 'medico']);
  assert.equal(u.titolo, 'Visita dermatologica');   // c'era già: resta
  assert.equal(u.data, '2027-01-07');               // data valida: accettata
  assert.equal(u.ora, '');                          // ora non valida: scartata
  assert.equal(u.luogo, 'Studio Medico Centrale');  // è nel testo: accettato
  assert.equal(u.medico, '');                       // non è nel testo: scartato
  assert.equal(jsonDaRisposta('niente json'), null);
});

test('referto senza la parola "referto": basta il nome dell\'esame', () => {
  const d = leggiDocumento('U.O. Radiologia\nData esame: 10/12/2026\nECOGRAFIA ADDOME SUPERIORE\nIl medico refertante Dott. Luigi Bianchi', oggi);
  assert.deepEqual([d.tipo, d.titolo], ['referto', 'Ecografia addome superiore']);
});
