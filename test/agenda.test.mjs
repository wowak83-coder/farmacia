import test from 'node:test';
import assert from 'node:assert/strict';
import * as G from '../agenda.js';

const adesso = new Date(2026, 11, 22, 10, 0);   // 22/12/2026 10:00

test('prossimi e passati', () => {
  const l = [
    { id: 'a', data: '2026-12-22', ora: '08:00' },   // finito alle 9: passato
    { id: 'b', data: '2026-12-22', ora: '' },        // tutto il giorno: non ancora passato
    { id: 'c', data: '2027-01-10', ora: '09:30' },
    { id: 'd', data: '2026-11-02', ora: '' },
    { id: 'e', data: '2026-12-23', ora: '15:00' },
  ];
  const { prossimi, passati } = G.dividi(l, adesso);
  assert.deepEqual(prossimi.map(x => x.id), ['b', 'e', 'c']);
  assert.deepEqual(passati.map(x => x.id), ['a', 'd']);
});

test('promemoria: giorno prima alle 18 e 2 ore prima', () => {
  const p = G.promemoria({ data: '2026-12-24', ora: '11:00' }, adesso);
  assert.deepEqual(p.map(x => [x.tipo, x.quando.getDate(), x.quando.getHours()]), [['vigilia', 23, 18], ['prima', 24, 9]]);
  // senza ora: la mattina alle 8
  const s = G.promemoria({ data: '2026-12-24', ora: '' }, adesso);
  assert.deepEqual(s.map(x => [x.tipo, x.quando.getHours()]), [['vigilia', 18], ['prima', 8]]);
  // domani alle 19: niente "2 ore prima" prima della vigilia… la vigilia è oggi alle 18, ancora futura
  const d = G.promemoria({ data: '2026-12-23', ora: '07:00' }, adesso);
  assert.deepEqual(d.map(x => x.tipo), ['vigilia', 'prima']);
  // oggi tra un'ora: solo nulla (2 ore prima è già passato)
  assert.deepEqual(G.promemoria({ data: '2026-12-22', ora: '11:00' }, adesso), []);
  assert.deepEqual(G.promemoria({ data: 'x' }, adesso), []);
});

test('testo: anonimo di base, dettagli su richiesta', () => {
  const a = { tipo: 'esame', titolo: 'Esami del sangue', data: '2026-12-24', ora: '07:30', luogo: 'Ospedale', digiuno: true, portare: ['Impegnativa'] };
  const anon = G.testoPromemoria(a, 'vigilia');
  assert.equal(anon.title, 'Cerottino');
  assert.equal(anon.body, 'Hai un appuntamento domani. Ricorda il digiuno.');
  assert.doesNotMatch(JSON.stringify(anon), /sangue|Ospedale/);
  const det = G.testoPromemoria(a, 'vigilia', { dettagli: true, profilo: 'Io' });
  assert.equal(det.title, 'Esami del sangue · Io');
  assert.equal(det.body, 'Domani alle 07:30, Ospedale. Ricorda il digiuno. Porta: impegnativa.');
  assert.equal(G.testoPromemoria(a, 'prima', { dettagli: true }).body, 'Oggi alle 07:30, Ospedale.');
});

test('ripetizione: mesi con fine mese', () => {
  assert.equal(G.aggiungiMesi('2026-01-31', 1), '2026-02-28');
  assert.equal(G.aggiungiMesi('2026-08-15', 6), '2027-02-15');
  assert.equal(G.aggiungiMesi('2026-12-10', 12), '2027-12-10');
  assert.equal(G.prossimaData({ data: '2026-06-30', ripeti: 6 }), '2026-12-30');
  assert.equal(G.prossimaData({ data: '2026-06-30', ripeti: 0 }), '');
});

test('domande da riportare dal precedente con lo stesso medico', () => {
  const l = [
    { tipo: 'visita', medico: 'Dr. Rossi', data: '2026-10-01', domande: [{ testo: 'Posso fare sport?', fatta: false }, { testo: 'Dose?', fatta: true }] },
    { tipo: 'visita', medico: 'Dr. Bianchi', data: '2026-12-01', domande: [{ testo: 'Altro', fatta: false }] },
  ];
  assert.deepEqual(G.domandeDaRiportare(l, { tipo: 'visita', medico: 'Dr. Rossi' }, adesso).map(q => q.testo), ['Posso fare sport?']);
  assert.deepEqual(G.domandeDaRiportare(l, { tipo: 'esame' }, adesso).map(q => q.testo), ['Altro']);
  assert.deepEqual(G.domandeDaRiportare([], {}, adesso), []);
});

test('normalizza', () => {
  const n = G.normalizza({ tipo: 'boh', titolo: '  ', data: '2026-13', ora: '25:00', portare: ['A', 'A', ' '], ripeti: 5,
    domande: [{ testo: ' Q ' }, { testo: '' }] });
  assert.equal(n.tipo, 'visita');
  assert.equal(n.titolo, 'Visita');
  assert.equal(n.data, '');
  assert.equal(n.ora, '');
  assert.deepEqual(n.portare, ['A']);
  assert.equal(n.ripeti, 0);
  assert.equal(n.domande.length, 1);
  assert.equal(n.domande[0].testo, 'Q');
  assert.ok(n.domande[0].id);
});

test('cronologia del profilo: visite passate, documenti, terapie', () => {
  const v = G.cronologia({
    appuntamenti: [
      { id: 'a1', tipo: 'visita', titolo: 'Cardiologo', data: '2026-11-10', ora: '09:00', medico: 'Dr. Rossi', esito: 'Tutto bene' },
      { id: 'a2', tipo: 'esame', titolo: 'Futuro', data: '2027-03-01' },
    ],
    documenti: [{ id: 'd1', titolo: 'Referto ECG', data: '2026-11-10', appuntamentoId: 'a1' }, { id: 'd2', titolo: 'Futuro', data: '2027-01-01' }],
    terapie: [{ id: 't1', nome: 'Cardioaspirina', inizio: '2026-11-10', cronica: true },
      { id: 't2', nome: 'Antibiotico', inizio: '2026-09-01', fine: '2026-09-07' }],
  }, adesso);
  assert.deepEqual(v.map(x => x.tipo + ':' + x.id), ['app:a1', 'doc:d1', 'inizio:t1', 'fine:t2', 'inizio:t2']);
  assert.equal(v[0].esito, 'Tutto bene');
  assert.match(v[1].sub, /dalla visita/);
  assert.deepEqual(G.perMese(v).map(m => m.mese + ':' + m.voci.length), ['2026-11:3', '2026-09:2']);
});

test('per il PDF: visite del periodo e prossimi', () => {
  const l = [{ data: '2026-12-01' }, { data: '2026-10-01' }, { data: '2027-01-10' }, { data: '2027-02-10' }];
  const r = G.perRapporto(l, '2026-11-01', adesso);
  assert.deepEqual(r.visite.map(a => a.data), ['2026-12-01']);
  assert.deepEqual(r.prossimi.map(a => a.data), ['2027-01-10', '2027-02-10']);
  assert.equal(G.normalizza({ esito: '  ok  ' }).esito, 'ok');
});

test('"com\'è andata?" la sera della visita', () => {
  const a = { data: '2026-12-22', ora: '10:00' };
  assert.equal(+G.domandaEsito(a, adesso), +new Date(2026, 11, 22, 20, 0));
  assert.equal(+G.domandaEsito({ data: '2026-12-22', ora: '18:30' }, adesso), +new Date(2026, 11, 22, 21, 30));
  assert.equal(+G.domandaEsito({ data: '2026-12-22', ora: '19:30' }, adesso), +new Date(2026, 11, 22, 22, 0));
  assert.equal(+G.domandaEsito({ data: '2026-12-23' }, adesso), +new Date(2026, 11, 23, 20, 0));
  assert.equal(G.domandaEsito({ ...a, esito: 'fatto' }, adesso), null);
  assert.equal(G.domandaEsito({ data: '2026-12-21' }, adesso), null);
  assert.doesNotMatch(JSON.stringify(G.testoEsito({ titolo: 'Cardiologo' })), /Cardiologo/);
  assert.match(G.testoEsito({ titolo: 'Cardiologo' }, { dettagli: true }).title, /Cardiologo/);
});

test('evento per il calendario e file .ics', () => {
  const ev = G.eventoCalendario({ titolo: 'Cardiologo; controllo', data: '2027-01-10', ora: '09:30', luogo: 'Ospedale', medico: 'Dott. Rossi', digiuno: true, portare: ['Impegnativa'],
    domande: [{ testo: 'segreto' }], note: 'privata' });
  assert.equal(ev.fine - ev.inizio, 3600000);
  assert.equal(ev.note, 'A digiuno\nDa portare: Impegnativa');
  assert.equal(ev.luogo, 'Ospedale');
  const ics = G.fileIcs(ev, 'x1');
  assert.match(ics, /DTSTART:20270110T093000\r\n/);
  assert.match(ics, /SUMMARY:Cardiologo\\; controllo/);
  assert.doesNotMatch(ics, /segreto|privata/);
  const tutto = G.fileIcs(G.eventoCalendario({ data: '2027-01-31', tipo: 'esame' }), 'x2');
  assert.match(tutto, /DTSTART;VALUE=DATE:20270131\r\nDTEND;VALUE=DATE:20270201/);
});

test('ripeti ogni mese dal 31: 28/02 e poi di nuovo 31/03 (LIM-004)', async () => {
  const AG = await import('../agenda.js');
  const a1 = AG.normalizza({ titolo: 'Controllo', data: '2027-01-31', ripeti: 1 });
  const d2 = AG.prossimaData(a1);
  assert.equal(d2, '2027-02-28');
  const a2 = AG.normalizza({ ...a1, data: d2, giorno: 31 });
  assert.equal(a2.giorno, 31);
  assert.equal(AG.prossimaData(a2), '2027-03-31');
  // giorno tenuto solo se la data è stata accorciata a fine mese
  assert.equal(AG.normalizza({ titolo: 'x', data: '2027-02-15', ripeti: 1, giorno: 31 }).giorno, undefined);
  assert.equal(AG.normalizza({ titolo: 'x', data: '2027-02-28', ripeti: 0, giorno: 31 }).giorno, undefined);
});

test('promemoria e "com\'è andata" ai bordi (LIM-001, LIM-008)', () => {
  const a = { data: '2027-03-10', ora: '00:00', titolo: 'Prelievo' };
  assert.equal(G.testoPromemoria(a, 'prima').body, 'Hai un appuntamento tra 2 ore.');
  assert.equal(G.testoPromemoria(a, 'prima', { dettagli: true }).body, 'Stanotte alle 00:00.');
  const adesso = new Date(2027, 2, 1);
  assert.equal(G.domandaEsito({ data: '2027-03-10', ora: '19:00' }, adesso).getHours(), 22);
  assert.equal(G.domandaEsito({ data: '2027-03-10', ora: '19:01' }, adesso).getHours(), 22);
  assert.equal(G.domandaEsito({ data: '2027-03-10', ora: '21:30' }, adesso).getHours(), 9);
  assert.equal(G.domandaEsito({ data: '2027-03-10', ora: '10:00' }, adesso).getHours(), 20);
});

test('domande cambiate da due persone insieme (LIM-011)', () => {
  const q = (id, testo, fatta = false) => ({ id, testo, fatta, risposta: '' });
  const base = [q('a', 'Uno'), q('b', 'Due')];
  const attuali = [q('a', 'Uno', true), q('b', 'Due'), q('c', 'Di A')];   // A ha spuntato a e aggiunto c
  // B non ha toccato le domande: restano quelle di A
  assert.deepEqual(G.unisciDomande(base, base, attuali), attuali);
  // B ha tolto b e aggiunto d
  assert.deepEqual(G.unisciDomande(base, [q('a', 'Uno'), q('d', 'Di B')], attuali).map(x => x.id + x.fatta), ['atrue', 'cfalse', 'dfalse']);
});

test('antiparassitario: niente "com\'è andata?" e promemoria anonimo giusto', () => {
  const a = { tipo: 'antiparassitario', titolo: 'Antiparassitario', data: '2027-01-10', ora: '10:00' };
  assert.equal(G.trattamento(a), true);
  assert.equal(G.domandaEsito(a, new Date(2027, 0, 9)), null);
  assert.equal(G.testoPromemoria(a, 'vigilia').body, 'Hai un promemoria per domani.');
  assert.notEqual(G.domandaEsito({ ...a, tipo: 'vaccino' }, new Date(2027, 0, 9)), null);
});

test('promemoria personalizzabili (F-21)', () => {
  const ora = x => x.map(p => `${p.tipo}${p.ore || ''} ${p.quando.getDate()}/${p.quando.getHours()}:${String(p.quando.getMinutes()).padStart(2, '0')}`);
  const a = { data: '2027-01-10', ora: '11:00' };
  // predefiniti: il giorno prima alle 18 + 2 ore prima
  assert.deepEqual(ora(G.promemoria(a, adesso)), ['vigilia 9/18:00', 'prima2 10/9:00']);
  // scelti nell'appuntamento, con ora della vigilia
  assert.deepEqual(ora(G.promemoria({ ...a, avvisi: ['settimana', 'mattina', 'ore1', 'vigilia'], oraVigilia: '20:30' }, adesso)),
    ['settimana 3/20:30', 'vigilia 9/20:30', 'mattina 10/8:00', 'prima1 10/10:00']);
  // nessun avviso
  assert.deepEqual(G.promemoria({ ...a, avvisi: [] }, adesso), []);
  // predefiniti di Account
  assert.deepEqual(ora(G.promemoria(a, adesso, { avvisi: ['ore3'], oraVigilia: '19:00' })), ['prima3 10/8:00']);
  // senza ora: "N ore prima" alla mattina, e non doppio con "la mattina stessa"
  assert.deepEqual(ora(G.promemoria({ data: '2027-01-10', avvisi: ['mattina', 'ore2'] }, adesso)), ['mattina 10/8:00']);
  // solo quelli nel futuro
  assert.deepEqual(ora(G.promemoria({ data: '2026-12-25', ora: '11:00', avvisi: ['settimana', 'vigilia'] }, adesso)), ['vigilia 24/18:00']);
  // testi
  assert.match(G.testoPromemoria({ ...a, ora: '02:00' }, 'prima', { ore: 3 }).body, /tra 3 ore/);
  assert.match(G.testoPromemoria(a, 'settimana', {}).body, /settimana/i);
  assert.equal(G.descriviAvvisi([], '18:00'), 'Nessun avviso');
  assert.equal(G.descriviAvvisi(['vigilia', 'ore2'], '18:00'), 'Il giorno prima alle 18:00, 2 ore prima');
  assert.deepEqual(G.normalizza({ data: '2027-01-10', avvisi: ['ore1', 'x'], oraVigilia: '19:15' }).avvisi, ['ore1']);
});

// ---- F-28: da prenotare ----
test('da prenotare: senza data, a parte in dividi', () => {
  const adesso = new Date(2027, 0, 10, 12);
  const l = [{ id: 'a', data: '2027-01-12' }, { id: 'p', data: '', prenotaCon: 'medico', createdAt: 2 }, { id: 'b', data: '2027-01-02' }];
  const { prossimi, passati, daFissare } = G.dividi(l, adesso);
  assert.deepEqual(prossimi.map(x => x.id), ['a']);
  assert.deepEqual(passati.map(x => x.id), ['b']);
  assert.deepEqual(daFissare.map(x => x.id), ['p']);
  assert.equal(G.daPrenotare(l[1]), true);
  assert.equal(G.descriviPrenotaCon(l[1]), 'Da prenotare con il medico');
  assert.equal(G.descriviPrenotaCon(l[1], true), 'Da prenotare con il veterinario');
  assert.deepEqual(G.promemoria(l[1], adesso), []);
});
test('da prenotare: normalizza tiene con chi e il promemoria solo senza data', () => {
  const n = G.normalizza({ titolo: 'Ecografia', data: '', prenotaCon: 'struttura', ricordaPrenotare: '2027-01-15' });
  assert.equal(n.prenotaCon, 'struttura'); assert.equal(n.ricordaPrenotare, '2027-01-15');
  const fissato = G.normalizza({ titolo: 'Ecografia', data: '2027-02-01', prenotaCon: 'struttura', ricordaPrenotare: '2027-01-15' });
  assert.equal(fissato.prenotaCon, undefined); assert.equal(fissato.ricordaPrenotare, undefined);
  assert.equal(G.normalizza({ data: '', prenotaCon: 'boh' }).prenotaCon, undefined);
});
test('da prenotare: promemoria alle 9 del giorno scelto, solo nel futuro', () => {
  const a = { titolo: 'Ecografia', data: '', ricordaPrenotare: '2027-01-15', prenotaCon: 'struttura' };
  assert.deepEqual(G.promemoriaPrenotare(a, new Date(2027, 0, 10)), new Date(2027, 0, 15, 9, 0));
  assert.equal(G.promemoriaPrenotare(a, new Date(2027, 0, 15, 10)), null);
  assert.equal(G.promemoriaPrenotare({ ...a, data: '2027-02-01' }, new Date(2027, 0, 10)), null);
  assert.deepEqual(G.testoPrenotare(a), { title: 'Cerottino', body: 'Hai un appuntamento da prenotare.' });
  assert.deepEqual(G.testoPrenotare(a, { dettagli: true }), { title: 'Prenota: Ecografia', body: 'Ricordati di prenotare con la struttura.' });
});
