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

test('casi limite del test del 24/12', () => {
  // AIT-02: titolo senza "è confermata", luogo senza il medico
  const a = leggiAppuntamento('Gentile utente, la prenotazione per VISITA CARDIOLOGICA è confermata per il 15/01/2027 alle ore 9:40 presso Poliambulatorio Centro, Via Garibaldi 12, ambulatorio Dott. Paolo Rossi. Grazie', oggi);
  assert.equal(a.titolo, 'Visita cardiologica');
  assert.equal(a.luogo, 'Poliambulatorio Centro, Via Garibaldi 12');
  assert.equal(a.medico, 'Dott. Paolo Rossi');
  // AIT-04: nome dell'esame dopo l'etichetta
  assert.equal(leggiDocumento('Laboratorio Analisi\nData: 15/11/2026\nEsame: Emocromo completo\nEmoglobina 14', oggi).titolo, 'Emocromo completo');
  // LIM-016: data di nascita e anno a 2 cifre lontano
  assert.equal(leggiAppuntamento('Paziente nato il 03/05/48. Visita oculistica', oggi).data, '');
  assert.equal(leggiAppuntamento('Visita oculistica il 03/05/48', oggi).data, '');
  // LIM-017: ora d'invio dell'SMS
  assert.equal(leggiAppuntamento('SMS inviato alle 08:12. Visita dermatologica il 20/01/2027 ore 10:30', oggi).ora, '10:30');
  // LIM-018: niente medici inventati da DR... e PROF...
  assert.equal(leggiAppuntamento('DRENAGGIO LINFATICO il 20/01/2027', oggi).medico, '');
  assert.equal(leggiDocumento('PROFILO LIPIDICO\nColesterolo 180\nData 01/12/2026', oggi).medico, '');
  // LIM-019: 29/02 senza anno va al prossimo anno bisestile
  assert.deepEqual(trovaDate('il 29/02', new Date(2027, 0, 10)).map(x => x.data), ['2028-02-29']);
  // LIM-022 e LIM-023: date incomplete o numeri di versione
  assert.deepEqual(trovaDate('12/01/202', oggi), []);
  assert.deepEqual(trovaDate('versione 2.1.10 del programma', oggi), []);
});

test('SMS CUP con data già passata: la usa e la segnala', () => {
  const oggi = new Date(2026, 11, 25);
  const a = leggiAppuntamento('CUP Liguria ricorda appuntamento n.47100087 del 25/11/25, 09:20. Mancata presenza senza comunicare disdetta è sanzionata. Annullare tramite canali prenotazione.', oggi);
  assert.equal(a.data, '2025-11-25');
  assert.equal(a.passata, true);
  assert.equal(a.ora, '09:20');
  const b = leggiAppuntamento('Visita il 12/01/2027 alle 10:30, prenotata il 20/12/2026', oggi);
  assert.equal(b.data, '2027-01-12'); assert.equal(b.passata, false);
  const c = leggiAppuntamento('Visita del 03/03/2024 ore 9:00', oggi);
  assert.equal(c.data, '');
  const d = leggiAppuntamento('Prenotato il 01/12/2026 per il 10/12/2026 ore 9:00', oggi);
  assert.equal(d.data, '');
});

test('numero di appuntamento nelle note', () => {
  const a = leggiAppuntamento('CUP Liguria ricorda appuntamento n.47100087 del 12/01/27, 09:20.', oggi);
  assert.equal(a.note, 'Appuntamento 47100087');
  assert.equal(a.data, '2027-01-12');
});

test('specialista, medico scritto a mano e campioni da portare', () => {
  const a = leggiAppuntamento('CUP Liguria ricorda appuntamento n.47100087 del 25/11/28, 09:20. Mancata presenza senza comunicare disdetta è sanzionata.\nospedale san martino di Genova, via San Martino, dott pivetta, urologo\nvenire digiuni e con le feci e referti precedenti', oggi);
  assert.equal(a.titolo, 'Visita urologica');
  assert.equal(a.tipo, 'visita');
  assert.equal(a.medico, 'Dott. Pivetta');
  assert.equal(a.data, '2028-11-25');
  assert.equal(a.digiuno, true);
  assert.ok(a.portare.includes('Campione di feci'));
  assert.ok(a.portare.includes('Esami precedenti'));
  assert.equal(leggiAppuntamento('Visita dalla cardiologa il 12/01/2027 alle 9:00', oggi).titolo, 'Visita cardiologica');
  assert.equal(leggiAppuntamento('Ecografia addome il 12/01/2027, ambulatorio di cardiologia', oggi).titolo, 'Ecografia addome');
  assert.equal(leggiAppuntamento('Visita il 12/01/2027 con dott.ssa bianchi', oggi).medico, 'Dott.ssa Bianchi');
  assert.equal(leggiAppuntamento('Esame urine il 12/01/2027', oggi).portare.includes('Campione di urine'), false);
});

test('promemoria della ricetta elettronica veterinaria (REV)', () => {
  const testo = `Ricetta Elettronica Veterinaria - Centro Servizi Nazionale
Promemoria per l'intestatario
Numero
1234567890123456
PIN
4821
Data emissione: 20/12/2026
La prescrizione è valida fino al 19/01/2027
Intestatario
Cognome e Nome ROSSI MARIO
Veterinario
Cognome e Nome BIANCHI LAURA
Struttura AMBULATORIO VETERINARIO SAN ROCCO
Farmaco: Interceptor`;
  const d = leggiDocumento(testo, oggi);
  assert.equal(d.tipo, 'ricetta');
  assert.equal(d.titolo, 'Ricetta veterinaria');
  assert.deepEqual(d.rev, { numero: '1234567890123456', pin: '4821' });
  assert.equal(d.medico, 'Dott. Bianchi Laura');
  assert.equal(d.data, '2026-12-20');
  assert.equal(d.nre, '');
  assert.equal(d.validoFino, '2027-01-19');
  const senza = leggiDocumento(testo.replace(/Cognome e Nome BIANCHI LAURA\n/, ''), oggi);
  assert.equal(senza.medico, 'AMBULATORIO VETERINARIO SAN ROCCO');
  const umana = leggiDocumento('Promemoria per l\'assistito, ricetta elettronica NRE 1200A1234567890 del 10/12/2026', oggi);
  assert.equal(umana.rev, null);
  assert.equal(umana.nre, '1200A1234567890');
});

test('impegnativa (F-20): si distingue dalla ricetta dei farmaci', () => {
  const imp = leggiDocumento(`SERVIZIO SANITARIO NAZIONALE Ricetta elettronica - Promemoria per l'assistito
Codice NRE 0300A1234567890  Priorità della prestazione: B
Quesito diagnostico: dolore toracico
Prestazioni: VISITA CARDIOLOGICA 89.7
Data 20/12/2026 Dott. Mario Rossi`, oggi);
  assert.equal(imp.tipo, 'impegnativa');
  assert.equal(imp.titolo, 'Visita cardiologica');
  assert.equal(imp.priorita, 'B');
  assert.equal(imp.nre, '0300A1234567890');
  const ric = leggiDocumento('Ricetta elettronica Promemoria per l\'assistito NRE 0300A1234567890 Farmaco: EUTIROX 50 confezioni 2 AIC 012345678 del 20/12/2026', oggi);
  assert.equal(ric.tipo, 'ricetta');
  assert.equal(ric.priorita, '');
  const esame = leggiDocumento('Impegnativa per ecografia addome completo, priorità D, del 18/12/2026', oggi);
  assert.equal(esame.tipo, 'impegnativa');
  assert.equal(esame.priorita, 'D');
  assert.match(esame.titolo, /^Ecografia addome completo/);
});

test('fattura (F-20b): tipo e importo', () => {
  const f = leggiDocumento('Centro Medico San Luca - FATTURA n. 123 del 20/12/2026 Visita cardiologica Dott. Rossi Totale documento € 120,00', oggi);
  assert.equal(f.tipo, 'fattura');
  assert.equal(f.importo, '120,00');
  assert.equal(f.titolo, 'Fattura visita cardiologica');
  const r = leggiDocumento('Ricevuta fiscale del 18/12/2026 prestazione sanitaria importo pagato 1.050,00', oggi);
  assert.equal(r.tipo, 'fattura');
  assert.equal(r.titolo, 'Ricevuta');
  assert.equal(r.importo, '1.050,00');
});
