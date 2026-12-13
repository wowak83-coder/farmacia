// Prove di Sessione: quando la scansione è completa, unendo codici e testi visti in più inquadrature.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Sessione } from '../scanner.js';

const catalogo = { '041273018': 'Yellox', '104293042': 'Interceptor Flavor' };
const riconosci = l => catalogo[l.aic] ? { nome: catalogo[l.aic] } : null;
const orologio = () => { let t = 0; const f = () => t; f.avanti = ms => { t += ms; }; return f; };

test('bollino AIC + testo EXP (lettore nativo): la scadenza letta dal testo si conferma col pulsante', () => {
  const s = new Sessione({ riconosci, testo: true });
  let st = s.aggiungi(['A041273018']);
  assert.equal(st.fine, undefined);
  assert.match(st.suggerimento, /scadenza/);
  assert.equal(st.salta, 'Continua senza scadenza');
  st = s.aggiungi([], ['EXP 10.2027']);
  assert.equal(st.fine, undefined);
  assert.equal(st.salta, 'Conferma scadenza 10/2027');
  // data letta male? si ri-inquadra e vince la nuova
  st = s.aggiungi([], ['EXP 11.2027']);
  assert.equal(st.salta, 'Conferma scadenza 11/2027');
  const r = s.risultato();   // quello che si ottiene toccando il pulsante
  assert.equal(r.aic, '041273018');
  assert.equal(r.scadenza, '2027-11');
  assert.equal(r.scadenzaDaTesto, true);
});

test('veterinario: Data Matrix (solo GTIN) + codice AIC della scatola vengono uniti', () => {
  const s = new Sessione({ riconosci, testo: false, ora: orologio() });
  let st = s.aggiungi(['(01)05420036924678(17)271000(10)LE2096981']);
  assert.equal(st.fine, undefined);
  assert.match(st.suggerimento, /codice a barre lungo/);
  st = s.aggiungi(['A104293042']);
  assert.deepEqual([st.fine.aic, st.fine.gtin, st.fine.scadenza, st.fine.lotto], ['104293042', '05420036924678', '2027-10', 'LE2096981']);
});

test('web: dopo il codice AIC aspetta un po\' il Data Matrix, poi si ferma lo stesso', () => {
  const ora = orologio();
  const s = new Sessione({ riconosci, testo: false, ora });
  assert.equal(s.aggiungi(['A041273018']).fine, undefined);
  ora.avanti(2500);
  const st = s.aggiungi();
  assert.equal(st.fine.aic, '041273018');
  assert.equal(st.fine.scadenza, '');
});

test('prodotto fuori catalogo: scadenza letta, si ferma dopo qualche secondo', () => {
  const ora = orologio();
  const s = new Sessione({ riconosci, ora });
  s.aggiungi(['010800214012301610DD118917310331']);
  ora.avanti(4500);
  const st = s.aggiungi();
  assert.equal(st.fine.scadenza, '2031-03');
  assert.equal(st.fine.lotto, 'DD1189');
});

test('NRE in due codici a barre', () => {
  const s = new Sessione({ modo: 'nre' });
  assert.equal(s.aggiungi(['1200A']).fine, undefined);
  assert.equal(s.aggiungi(['1234567890']).fine.nre, '1200A1234567890');
});

test('bollino con più codici: vince il codice AIC che il catalogo conosce, senza fermarsi sugli altri', () => {
  const cat = { '004763330': 'Aspirina C' };
  const ora = orologio();
  const s = new Sessione({ riconosci: l => cat[l.aic] ? { nome: cat[l.aic] } : null, testo: true, ora });
  // numero progressivo (9 cifre, non nel catalogo) e Data Matrix sconosciuto: non deve fermarsi
  let st = s.aggiungi(['050920632', 'XK29-ABC']);
  ora.avanti(10000);
  st = s.aggiungi();
  assert.equal(st.fine, undefined);
  // poi legge il Code 32 dell'AIC
  st = s.aggiungi(['04KCQ2']);
  assert.match(st.suggerimento, /Aspirina C/);
  st = s.aggiungi([], ['Scad. 05/2028']);
  assert.equal(st.salta, 'Conferma scadenza 05/2028');
  assert.equal(s.risultato().aic, '004763330');
  assert.equal(s.risultato().scadenza, '2028-05');
});

test('bollino con barre illeggibili: AIC preso dal testo stampato "A004763330"', () => {
  const cat = { '004763330': 'Aspirina C' };
  const s = new Sessione({ riconosci: l => cat[l.aic] ? { nome: cat[l.aic] } : null, testo: true });
  let st = s.aggiungi([{ testo: 'XK29-ABC', formato: 'VNBarcodeSymbologyDataMatrix' }], ['ASPIRINA C', 'A0O4763330']);
  assert.match(st.suggerimento, /Aspirina C/);
  assert.match(s.dettagli(), /DataMatrix: XK29-ABC/);
  st = s.aggiungi([], ['Scad. 05/2028']);
  assert.equal(s.risultato().aic, '004763330');
});

test('Data Matrix con scadenza dopo una data letta dal testo: chiude da solo con quella del Data Matrix', () => {
  const s = new Sessione({ riconosci, testo: true });
  s.aggiungi(['A104293042'], ['EXP 01/2026']);
  const st = s.aggiungi(['(01)05420036924678(17)271000(10)LE2096981']);
  assert.equal(st.fine.scadenza, '2027-10');
  assert.equal(st.fine.scadenzaDaTesto, false);
});
