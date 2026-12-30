// F-29: terapie a giorni alterni, in certi giorni della settimana, ogni N settimane o una volta al mese.
import { scenario, ok, utente, E, testo, aggiungiFarmaco, leggi, ids } from './compat.mjs';

scenario('frequenza [FRQ-01] [FRQ-02] [FRQ-03] [FRQ-04] [FRQ-05]', async () => {
  const S = await utente('franca.frequenza@example.test', { nome: 'Franca' });
  const iso = d => new Date(Date.now() - new Date().getTimezoneOffset() * 60000 + d * 864e5).toISOString().slice(0, 10);
  const gSett = d => { const [y, m, g] = iso(d).split('-').map(Number); return new Date(y, m - 1, g).getDay() || 7; };
  await aggiungiFarmaco(S, 'Settimanale prova', 10);
  await aggiungiFarmaco(S, 'Alterni prova', 20);
  const prof = (await ids(`users/${S.uid}/profili`))[0];
  const medDocs = (await leggi(`users/${S.uid}/profili/${prof}/medicinali`)).documents;
  const MID = n => medDocs.find(d => d.fields.nome.stringValue === n).name.split('/').pop();
  const val = v => v == null ? v : 'stringValue' in v ? v.stringValue : 'integerValue' in v ? +v.integerValue : 'doubleValue' in v ? v.doubleValue : 'booleanValue' in v ? v.booleanValue : 'arrayValue' in v ? (v.arrayValue.values || []).map(val) : 'mapValue' in v ? Object.fromEntries(Object.entries(v.mapValue.fields || {}).map(([k, x]) => [k, val(x)])) : v;
  const terDi = async nome => ((await leggi(`users/${S.uid}/profili/${prof}/terapie`)).documents || []).find(d => d.fields.nome?.stringValue === nome);
  async function nuovaTer(nome, med, inizio) {
    await E(S, () => { showPage('Terapie'); apriNuovaTerapia(); }); await S.waitForTimeout(400);
    await E(S, ([n, id, ini]) => {
      document.getElementById('tNome').value = n;
      document.getElementById('tCronica').checked = true; toggleCronica(); document.getElementById('tInizioCronica').value = ini;
      toggleMedInForm(id);
    }, [nome, med, inizio]); await S.waitForTimeout(300);
  }

  // FRQ-01: certi giorni della settimana; proposto il giorno dell'inizio, poi se ne aggiunge un altro.
  const oggiG = gSett(0), altro = oggiG <= 5 ? oggiG + 2 : oggiG - 2;
  await nuovaTer('Settimanale', MID('Settimanale prova'), iso(0));
  await E(S, () => { document.getElementById('tFreq').value = 'settimana'; aggiornaFrequenzaForm(); }); await S.waitForTimeout(200);
  const proposto = await E(S, () => [...document.querySelectorAll('#tFreqGiorni .chip.active')].map(b => b.textContent));
  await E(S, g => toggleFreqGiorno(g), altro); await S.waitForTimeout(200);
  await E(S, () => salvaTerapia()); await S.waitForTimeout(1800);
  const T1 = await terDi('Settimanale');
  const f1 = val(T1?.fields.frequenza);
  ok('FRQ-01', proposto.length === 1 && f1?.tipo === 'settimana' && JSON.stringify(f1.giorni) === JSON.stringify([oggiG, altro].sort()),
    `giorno proposto ${JSON.stringify(proposto)}; salvata frequenza ${JSON.stringify(f1)}`);
  await E(S, () => showPage('Terapie')); await S.waitForTimeout(1500);
  const card = await testo(S, '#pageTerapie');
  ok('FRQ-02', /Continuativa, dal [^·]+· il \S+ e (il|la) \S+/.test(card.replace(/\s+/g, ' ')), 'scheda: ' + (card.replace(/\s+/g, ' ').match(/Continuativa[^·]*·[^A-Z]{0,40}/) || [''])[0]);

  // FRQ-03: a giorni alterni iniziata ieri → oggi nessuna dose; consumo medio leggibile nel dettaglio.
  await nuovaTer('Alterni', MID('Alterni prova'), iso(-1));
  await E(S, () => { document.getElementById('tFreq').value = 'alterni'; aggiornaFrequenzaForm(); });
  await E(S, () => salvaTerapia()); await S.waitForTimeout(1800);
  await E(S, () => showPage('Oggi')); await S.waitForTimeout(1500);
  const oggiTxt = await testo(S, '#oggiWrap');
  ok('FRQ-03', !/Alterni prova/.test(oggiTxt) && /Settimanale prova/.test(oggiTxt), 'Oggi: ' + oggiTxt.replace(/\s+/g, ' ').slice(0, 160));
  const det = await E(S, id => { apriDettaglio(id); return document.getElementById('modalDettaglio').textContent; }, MID('Settimanale prova'));
  ok('FRQ-04', /2 \S+ alla settimana/.test(det.replace(/\s+/g, ' ')), 'dettaglio: ' + (det.replace(/\s+/g, ' ').match(/Consumo.{0,40}/) || [''])[0]);
  await E(S, () => closeModal('modalDettaglio'));

  // FRQ-05: di nuovo "Ogni giorno" → il campo frequenza sparisce.
  await E(S, id => apriModificaTerapia(id), T1.name.split('/').pop()); await S.waitForTimeout(400);
  const modo = await E(S, () => document.getElementById('tFreq').value);
  await E(S, () => { document.getElementById('tFreq').value = 'giorno'; aggiornaFrequenzaForm(); salvaTerapia(); }); await S.waitForTimeout(1800);
  const T1b = await terDi('Settimanale');
  ok('FRQ-05', modo === 'settimana' && !T1b.fields.frequenza, `in modifica il modulo mostra "${modo}"; dopo Ogni giorno: ${JSON.stringify(T1b.fields.frequenza || null)}`);
});
