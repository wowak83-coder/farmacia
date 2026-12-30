// F-28: appuntamenti ancora da prenotare (senza data), con la struttura o con il medico, e "Ho prenotato".
import { scenario, ok, utente, E, testo, toast, leggi, ids } from './compat.mjs';

scenario('prenotare [PRE-01] [PRE-02] [PRE-03]', async () => {
  const P = await utente('piero.prenota@example.test', { nome: 'Piero' });
  const iso = d => new Date(Date.now() - new Date().getTimezoneOffset() * 60000 + d * 864e5).toISOString().slice(0, 10);
  const prof = (await ids(`users/${P.uid}/profili`))[0];
  const val = v => v == null ? v : 'stringValue' in v ? v.stringValue : 'integerValue' in v ? +v.integerValue : v;
  const appDi = async t => ((await leggi(`users/${P.uid}/profili/${prof}/appuntamenti`)).documents || []).find(d => d.fields.titolo?.stringValue === t);

  // PRE-01: senza giorno e senza spunta il modulo chiede il giorno; con la spunta si salva da prenotare.
  await E(P, () => { showPage('Agenda'); apriNuovoAppuntamento(); document.getElementById('appTipo').value = 'esame'; document.getElementById('appTitolo').value = 'Ecografia addome'; salvaAppuntamento(); });
  await P.waitForTimeout(600);
  const avviso = await toast(P);
  await E(P, r => { const c = document.getElementById('appDaPren'); c.checked = true; aggiornaDaPrenotareForm(); scegliPrenotaCon('struttura'); document.getElementById('appRicordaPren').value = r; salvaAppuntamento(); }, iso(3));
  await P.waitForTimeout(2000);
  const a1 = await appDi('Ecografia addome');
  const lista = (await testo(P, '#listaAgenda')).replace(/\s+/g, ' ');
  ok('PRE-01', /Scegli il giorno/.test(avviso) && val(a1?.fields.data) === '' && val(a1?.fields.prenotaCon) === 'struttura' && val(a1?.fields.ricordaPrenotare) === iso(3)
    && /Da prenotare.*Ecografia addome.*Da prenotare con la struttura/i.test(lista),
    `avviso senza giorno "${avviso}"; salvato data="${val(a1?.fields.data)}", con=${val(a1?.fields.prenotaCon)}, promemoria=${val(a1?.fields.ricordaPrenotare)}; lista: ${lista.slice(0, 160)}`);

  // PRE-02: col medico senza contatti salvati, il dettaglio dice di salvarne il numero.
  await E(P, () => { apriNuovoAppuntamento(); document.getElementById('appTitolo').value = 'Visita di controllo'; const c = document.getElementById('appDaPren'); c.checked = true; aggiornaDaPrenotareForm(); scegliPrenotaCon('medico'); salvaAppuntamento(); });
  await P.waitForTimeout(2000);
  const a2 = await appDi('Visita di controllo');
  const det2 = await E(P, id => { apriAppuntamento(id); return document.getElementById('modalAppDettaglio').textContent.replace(/\s+/g, ' '); }, a2.name.split('/').pop());
  ok('PRE-02', /Da prenotare con il medico/.test(det2) && /Salva il numero/.test(det2) && /Ho prenotato/.test(det2), 'dettaglio: ' + det2.slice(0, 220));
  await E(P, () => closeModal('modalAppDettaglio'));

  // PRE-03: "Ho prenotato" → giorno e ora; diventa un appuntamento normale, senza i campi da prenotare.
  await E(P, id => hoPrenotato(id), a1.name.split('/').pop()); await P.waitForTimeout(400);
  const spunta = await E(P, () => document.getElementById('appDaPren').checked);
  await E(P, d => { document.getElementById('appData').value = d; document.getElementById('appOra').value = '10:30'; salvaAppuntamento(); }, iso(10));
  await P.waitForTimeout(2000);
  const msg = await toast(P);
  const a1b = await appDi('Ecografia addome');
  const lista2 = (await testo(P, '#listaAgenda')).replace(/\s+/g, ' ');
  ok('PRE-03', spunta === false && val(a1b.fields.data) === iso(10) && !a1b.fields.prenotaCon && !a1b.fields.ricordaPrenotare && /Prossimi.*Ecografia addome/i.test(lista2) && /fissato/i.test(msg),
    `spunta tolta: ${!spunta}; data ${val(a1b.fields.data)}, campi da prenotare tolti: ${!a1b.fields.prenotaCon && !a1b.fields.ricordaPrenotare}; toast "${msg}"; lista: ${lista2.slice(0, 160)}`);
});
