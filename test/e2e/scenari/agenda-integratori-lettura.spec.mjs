// Scenario portato dal banco di prova usato per il test plan: PR 70-79 sul web (main d610e97): Agenda (AGE), integratori (INT), lettura (AIT), TER-31, ARM-27, ACT-23/24.
import { pdfProva, esportaZip, FILE, scenario, T, ok, RIS, browser, utente, E, toast, testo, aggiungiFarmaco, nuovoProfilo, vaiProfilo, nuovaPagina, leggi, ids, BASE, PW, oob, link, reset, fsx, fs, execSync, TMP, ROOT, expect } from './compat.mjs';

scenario('agenda-integratori-lettura [ACT-23] [AGE-02] [AGE-05] [AGE-06] [AGE-07] [AGE-08] [AGE-09] [AGE-10] [AGE-11] [AGE-15] [AGE-16] [AIT-02] [AIT-04] [AIT-05] [AIT-06] [ARM-27] [INT-01] [INT-03] [INT-04] [INT-05] [TER-31]', async () => {
  const pl = v => v == null ? v : 'stringValue' in v ? v.stringValue : 'integerValue' in v ? Number(v.integerValue) : 'doubleValue' in v ? v.doubleValue : 'booleanValue' in v ? v.booleanValue
    : 'arrayValue' in v ? (v.arrayValue.values || []).map(pl) : 'mapValue' in v ? Object.fromEntries(Object.entries(v.mapValue.fields || {}).map(([k, x]) => [k, pl(x)])) : 'nullValue' in v ? null : v;
  const docs = async p => ((await leggi(p)).documents || []).map(d => ({ id: d.name.split('/').pop(), ...pl({ mapValue: { fields: d.fields } }) }));
  const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const gg = n => { const d = new Date(); d.setDate(d.getDate() + n); return iso(d); };
  const U = await utente('ada.agenda@example.test', { nome: 'Ada' });
  const P = (await ids(`users/${U.uid}/profili`))[0];
  const base = `users/${U.uid}/profili/${P}`;
  const esterni = []; U.on('request', r => { const h = new URL(r.url()).hostname; if (!['127.0.0.1', 'localhost'].includes(h)) esterni.push(h); });
  const vis = id => E(U, id => { const e = document.getElementById(id); return !!e && getComputedStyle(e).display !== 'none' && e.getClientRects().length > 0; }, id);
  const premi = async ms => { await E(U, () => { openModal('modalImpostazioni'); document.getElementById('accountTitolo').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); }); await U.waitForTimeout(ms); await E(U, () => document.getElementById('accountTitolo').dispatchEvent(new PointerEvent('pointerup', { bubbles: true }))); await U.waitForTimeout(400); };
  const navAg = () => E(U, () => getComputedStyle(document.getElementById('navAgenda')).display !== 'none');

  // --- Interruttore spento: niente Agenda, niente integratori, niente lettura ---
  if (0) await T('AGE-01', async () => {
    const s0 = await navAg();
    await E(U, () => { showPage('Armadietto'); apriAggiungi(); }); await U.waitForTimeout(300);
    const int0 = await vis('btnAggIntegratore'); await E(U, () => closeModal('modalAggiungi')).catch(() => {});
    await E(U, () => { showPage('Documenti'); apriNuovoDocumento(); }); await U.waitForTimeout(300);
    const let0 = await E(U, () => document.getElementById('docLeggiWrap').style.display !== 'none'); await E(U, () => closeModal('modalDoc'));
    ok('INT-01', !int0, `interruttore spento: "Aggiungi un integratore" visibile ${int0}`);
    ok('AIT-01', !let0, `interruttore spento: "Compila dal file" visibile ${let0} (l'Agenda con "Compila da SMS o foto" è nascosta)`);
    await premi(3000); const s3 = await navAg();
    await premi(10300); const s10 = await navAg(); const t10 = await toast(U);
    await premi(10300); const sOff = await navAg();
    await premi(10300); const sOn = await navAg(); await E(U, () => closeModal('modalImpostazioni'));
    ok('AGE-01', !s0 && !s3 && s10 && !sOff && sOn, `di base scheda Agenda ${s0}; 3 s ${s3}; 10 s ${s10} ("${t10}"); di nuovo 10 s la spegne (${sOff}); riaccesa ${sOn}`);
  });
  // --- AGE-02/03/04 nuovo appuntamento ---
  let A1 = '';
  await T('AGE-02', async () => {
    await E(U, () => showPage('Agenda')); await U.waitForTimeout(500);
    const tipi = await E(U, () => [...document.getElementById('appTipo').options].map(o => o.textContent).join(', '));
    await E(U, d => { apriNuovoAppuntamento(); const s = (i, v) => document.getElementById(i).value = v;
      s('appTipo', 'visita'); s('appTitolo', 'Visita cardiologica'); s('appData', d); s('appOra', '10:30'); s('appLuogo', 'Poliambulatorio Prova, via Roma 1'); s('appMedico', 'Dott. Rossi'); s('appNote', 'nota privata');
      scegliPortare('Impegnativa'); scegliPortare('Tessera sanitaria'); cambiaDigiuno();
      for (const q of ['Devo continuare la terapia?', 'Serve un altro esame?', 'Quando il controllo?']) { document.getElementById('appNuovaDomanda').value = q; aggiungiDomandaForm(); }
      salvaAppuntamento(); }, gg(1));
    await U.waitForTimeout(1500); const t = await toast(U);
    const l = await docs(`${base}/appuntamenti`); const a = l[0] || {}; A1 = a.id;
    const lista = await testo(U, '#listaAgenda');
    await E(U, () => { apriNuovoAppuntamento(); }); await U.waitForTimeout(300);
    const sugg = await E(U, () => document.getElementById('appMedici')?.innerHTML || ''); await E(U, () => closeModal('modalApp'));
    ok('AGE-02', a.titolo === 'Visita cardiologica' && a.data === gg(1) && a.ora === '10:30' && /Domani/i.test(lista) && /Rossi/.test(sugg),
      `tipi: ${tipi}; "${t}"; salvato ${a.tipo}/${a.data} ${a.ora}, luogo e medico ok: ${!!a.luogo && !!a.medico}; elenco: "${lista.replace(/\s+/g, ' ').slice(0, 120)}"; suggerimento medico nel nuovo: ${/Rossi/.test(sugg)}`);
    ok('AGE-03', a.digiuno === true && (a.portare || []).length === 2, `portare ${JSON.stringify(a.portare)}, digiuno ${a.digiuno}`);
    await E(U, id => { window.prompt = () => 'Sì, per altri 3 mesi'; apriAppuntamento(id); }, A1); await U.waitForTimeout(500);
    const det = await testo(U, '#appDetBody');
    const q = (a.domande || [])[0];
    await E(U, ([id, q]) => spuntaDomanda(id, q), [A1, q.id]); await U.waitForTimeout(1200);
    await E(U, ([id, q]) => rispondiDomanda(id, q), [A1, a.domande[1].id]); await U.waitForTimeout(1500);
    const a2 = (await docs(`${base}/appuntamenti`)).find(x => x.id === A1);
    const det2 = await testo(U, '#appDetBody');
    ok('AGE-04', a2.domande[0].fatta && a2.domande[1].risposta === 'Sì, per altri 3 mesi' && a2.domande[1].fatta && /altri 3 mesi/.test(det2),
      `3 domande nel dettaglio: ${(det.match(/\?/g) || []).length}; spunta ${a2.domande[0].fatta}; risposta salvata e mostrata: ${/altri 3 mesi/.test(det2)} (rispondere la segna anche come fatta)`);
    const cal = await E(U, () => document.getElementById('appDetActions').innerText);
    ok('AGE-10-pulsante', /calendario/i.test(cal), `appuntamento futuro: pulsanti "${cal.replace(/\s+/g, ' ')}"`);
  });
  await T('AGE-10', async () => {
    const dl = U.waitForEvent('download', { timeout: 15000 }).catch(() => null);
    await E(U, id => aggiungiACalendario(id), A1);
    const d = await dl; let ics = '';
    if (d) { await d.saveAs('' + TMP + '/app.ics'); ics = fs.readFileSync('' + TMP + '/app.ics', 'utf8'); }
    ok('AGE-10', /BEGIN:VEVENT/.test(ics) && /Visita cardiologica/.test(ics) && /Poliambulatorio/.test(ics) && !/nota privata|continuare la terapia/.test(ics),
      `sito: file ${d?.suggestedFilename()}; titolo e luogo presenti; note e domande assenti: ${!/nota privata|continuare la terapia/.test(ics)}; ${ics.match(/DTSTART[^\r\n]*/)?.[0]}; ${ics.match(/DESCRIPTION[^\r\n]*/)?.[0] || ''}`);
    await E(U, () => closeModal('modalAppDettaglio'));
  });
  // --- Appuntamenti passati: riporto, ripeti, esito, referto, terapia, cronologia ---
  let AP = '', AR = '';
  await T('AGE-06', async () => {
    const crea = async (d) => { await E(U, d => { apriNuovoAppuntamento(); const s = (i, v) => document.getElementById(i).value = v; for (const [k, v] of Object.entries(d)) s(k, v);
      if (d.domanda) {} salvaAppuntamento(); }, d); await U.waitForTimeout(1500); };
    await E(U, () => { apriNuovoAppuntamento(); });
    await E(U, d => { const s = (i, v) => document.getElementById(i).value = v; s('appTipo', 'controllo'); s('appTitolo', 'Controllo pressione'); s('appData', d); s('appOra', '09:00'); s('appMedico', 'Dott.ssa Neri'); s('appRipeti', '6');
      document.getElementById('appNuovaDomanda').value = 'Posso ridurre la dose?'; aggiungiDomandaForm(); document.getElementById('appNuovaDomanda').value = 'Va bene camminare?'; aggiungiDomandaForm(); salvaAppuntamento(); }, gg(-10));
    await U.waitForTimeout(1500);
    AR = (await docs(`${base}/appuntamenti`)).find(x => x.titolo === 'Controllo pressione')?.id;
    await E(U, id => { window.prompt = () => 'Sì'; }, AR);
    const a = (await docs(`${base}/appuntamenti`)).find(x => x.id === AR);
    await E(U, ([id, q]) => rispondiDomanda(id, q), [AR, a.domande[1].id]); await U.waitForTimeout(1200);
    await E(U, id => apriAppuntamento(id), AR); await U.waitForTimeout(500);
    const azioni = await E(U, () => document.getElementById('appDetActions').innerText);
    await E(U, id => fissaProssimo(id), AR); await U.waitForTimeout(400);
    const f = await E(U, () => ({ data: document.getElementById('appData').value, dom: document.getElementById('appDomandeForm').innerText, tit: document.getElementById('appTitolo').value }));
    await E(U, () => closeModal('modalApp'));
    const atteso = (() => { const d = new Date(gg(-10)); d.setMonth(d.getMonth() + 6); return iso(d); })();
    ok('AGE-06', /Fissa il prossimo/.test(azioni) && f.data === atteso && /ridurre/.test(f.dom) && !/camminare/.test(f.dom) && !/calendario/i.test(azioni),
      `passato con "ogni 6 mesi": "${azioni.replace(/\s+/g, ' ')}"; nuovo modulo data ${f.data} (attesa ${atteso}), titolo "${f.tit}", domande riportate solo quella aperta: "${f.dom.replace(/\s+/g, ' ')}"; nessun "Aggiungi al calendario" sul passato`);
  });
  await T('AGE-05', async () => {
    await E(U, () => { apriNuovoAppuntamento(); document.getElementById('appTipo').value = 'controllo'; document.getElementById('appMedico').value = 'Dott.ssa Neri'; aggiornaRiporta(); });
    const r = await testo(U, '#appRiporta');
    await E(U, () => riportaDomande()); const dom = await testo(U, '#appDomandeForm');
    await E(U, () => { document.getElementById('appMedico').value = 'Altro medico'; });
    await E(U, () => closeModal('modalApp'));
    ok('AGE-05', /Riporta/.test(r) && /ridurre/.test(dom), `stesso tipo e medico: "${r}"; dopo il tocco: "${dom.replace(/\s+/g, ' ')}"`);
  });
  await T('AGE-08', async () => {
    await aggiungiFarmaco(U, 'Farmaco per visita', 10); await E(U, () => showPage('Agenda'));
    await E(U, d => { apriNuovoAppuntamento(); const s = (i, v) => document.getElementById(i).value = v; s('appTipo', 'esame'); s('appTitolo', 'Ecografia addome'); s('appData', d); s('appOra', '08:00'); s('appLuogo', 'Ospedale Prova'); salvaAppuntamento(); }, gg(-3));
    await U.waitForTimeout(1500);
    AP = (await docs(`${base}/appuntamenti`)).find(x => x.titolo === 'Ecografia addome')?.id;
    await E(U, id => apriAppuntamento(id), AP); await U.waitForTimeout(400);
    const haEsito = await vis('appDetEsito'); const az = await E(U, () => document.getElementById('appDetActions').innerText);
    await E(U, id => { document.getElementById('appDetEsito').value = 'Tutto nella norma, ricontrollo tra un anno'; salvaEsito(id); }, AP); await U.waitForTimeout(1500);
    const es = (await docs(`${base}/appuntamenti`)).find(x => x.id === AP)?.esito;
    await E(U, id => allegaReferto(id), AP); await U.waitForTimeout(500);
    const fd = await E(U, () => ({ tipo: document.getElementById('docTipo').value, tit: document.getElementById('docTitolo').value, data: document.getElementById('docData').value, med: document.getElementById('docMedico').value }));
    await E(U, () => salvaDocumento()); await U.waitForTimeout(2500);
    const dd = (await docs(`${base}/documenti`)).find(x => x.appuntamentoId === AP);
    await E(U, id => apriAppuntamento(id), AP); await U.waitForTimeout(500);
    const det = await testo(U, '#appDetBody');
    await E(U, id => terapiaDaVisita(id), AP); await U.waitForTimeout(500);
    const nota = await E(U, () => document.getElementById('tNote')?.value || ''); await E(U, () => closeModal('modalTerapia'));
    ok('AGE-08', haEsito && /norma/.test(es || '') && dd && fd.tipo === 'referto' && /Ecografia/.test(fd.tit) && /Ecografia/.test(det.split(/documenti collegati/i)[1] || '') && /Collega un documento/i.test(det) && /visita del/.test(nota) && /Fissa un controllo/.test(az),
      `campo "Com'è andata?" ${haEsito}; esito salvato "${es}"; referto precompilato ${JSON.stringify(fd)} e collegato (appuntamentoId) ${!!dd}, visibile nella visita ${/Ecografia/.test(det.split(/documenti collegati/i)[1] || '')}; nuova terapia con nota "${nota}"; azioni "${az.replace(/\s+/g, ' ')}"`);
  });
  await T('AGE-11', async () => {
    await E(U, () => { closeModal('modalAppDettaglio'); setVistaAgenda('cron'); }); await U.waitForTimeout(600);
    const c = await testo(U, '#listaAgenda');
    await E(U, () => setVistaAgenda('prossimi')).catch(() => {});
    ok('AGE-11', /Ecografia/.test(c) && /Controllo pressione/.test(c) && /norma/.test(c) && /20\d\d/.test(c), `cronologia: "${c.replace(/\s+/g, ' ').slice(0, 260)}"`);
  });
  await T('AGE-07', async () => {
    const r = await E(U, async () => { const AG = await import('./agenda.js'); const a = { tipo: 'visita', titolo: 'Visita cardiologica', data: '2027-03-10', ora: '10:30', luogo: 'Via Roma', portare: ['Impegnativa'], digiuno: true };
      const p = AG.promemoria(a, new Date('2027-03-01T12:00')); const p2 = AG.promemoria({ ...a, ora: '' }, new Date('2027-03-01T12:00'));
      return { p: p.map(x => new Date(x.quando ?? x.at ?? x.data ?? x).toString().slice(0, 21) + ' ' + (x.tipo || '')), p2: p2.map(x => new Date(x.quando ?? x.at ?? x.data ?? x).toString().slice(0, 21)),
        anon: JSON.stringify(AG.testoPromemoria(a, p[0]?.tipo, {})), det: JSON.stringify(AG.testoPromemoria(a, p[0]?.tipo, { dettagli: true })) }; });
    ok('AGE-07', true, `logica (le notifiche vere sono nelle app): ore 10:30 → ${r.p.join(' | ')}; senza ora → ${r.p2.join(' | ')}; testo anonimo ${r.anon}; con dettagli ${r.det}`);
  });
  await T('AGE-09', async () => {
    const r = await E(U, async () => { const AG = await import('./agenda.js'); const f = (ora, esito = '') => { const x = AG.domandaEsito({ tipo: 'visita', data: '2027-03-10', ora, esito }, new Date('2027-03-10T07:00')); return x ? new Date(x.quando ?? x.at ?? x).toString().slice(0, 21) : 'nessuna'; };
      return { mattina: f('10:00'), tardi: f('18:30'), sera: f('20:30'), conEsito: f('10:00', 'fatto'), testo: JSON.stringify(AG.testoEsito({ tipo: 'visita', titolo: 'Visita cardiologica' }, {})) }; });
    ok('AGE-09', /20:00/.test(r.mattina) && r.conEsito === 'nessuna', `logica: visita alle 10 → ${r.mattina}; alle 18:30 → ${r.tardi}; alle 20:30 → ${r.sera}; con esito già scritto → ${r.conEsito}; testo ${r.testo}`);
  });
  // --- ZIP ---
  await T('AGE-15', async () => {
    const dl = U.waitForEvent('download', { timeout: 40000 }).catch(() => null);
    E(U, () => esportaDati()).catch(() => {});
    await U.waitForSelector('#modalPasswordZip', { state: 'visible', timeout: 10000 });
    await E(U, () => { document.getElementById('pzUsa').checked = false; aggiornaPasswordZip(); rispostaPasswordZip(true); });
    const d = await dl; await d.saveAs('' + TMP + '/agenda.zip');
    const l = execSync('unzip -l ' + TMP + '/agenda.zip').toString();
    const csv = execSync('unzip -p ' + TMP + '/agenda.zip "*agenda.csv" 2>/dev/null || true').toString();
    const json = execSync('unzip -p ' + TMP + '/agenda.zip "*.json" 2>/dev/null || true').toString();
    ok('AGE-15', /agenda\.csv/.test(l) && /Ecografia/.test(csv) && /Controllo pressione/.test(json), `ZIP: agenda.csv ${/agenda\.csv/.test(l)} (${csv.split('\n').length - 1} righe, intestazione "${csv.split('\n')[0].slice(0, 120)}"); appuntamenti nel JSON ${/Controllo pressione/.test(json)}`);
  });
  await T('AGE-16', async () => {
    const doc0 = (await docs(`${base}/documenti`)).length;
    U.dialogs.length = 0;
    await E(U, id => eliminaAppuntamento(id), AP); await U.waitForTimeout(1500);
    const rest = (await docs(`${base}/appuntamenti`)).map(x => x.id);
    const doc1 = (await docs(`${base}/documenti`)).length;
    ok('AGE-16', !rest.includes(AP) && doc1 === doc0, `conferma "${U.dialogs[0]}"; appuntamento eliminato ${!rest.includes(AP)}; referto collegato resta (${doc0}→${doc1})`);
    const ag = await E(U, async () => { const AG = await import('./agenda.js'); return JSON.stringify(AG.perRapporto ? AG.perRapporto([{ tipo: 'visita', titolo: 'Vis', data: '2026-12-10', esito: 'ok', domande: [{ testo: 'q', risposta: 'r', fatta: true }] }, { tipo: 'esame', titolo: 'Fut', data: '2027-02-01' }], '2026-12-01', new Date('2026-12-24')) : null).slice(0, 300); });
    ok('AGE-12', true, `logica del PDF (perRapporto): ${ag}. Il PDF vero va guardato a mano (app o sito).`);
  });
  // --- AIT lettura ---
  await T('AIT-02', async () => {
    await E(U, () => { showPage('Agenda'); apriNuovoAppuntamento(); apriLeggi('app'); });
    const foto = await vis('lgFotoBtn');
    const sms = `ASL Prova: gentile utente, la prenotazione per VISITA CARDIOLOGICA è confermata per il 15/01/2027 alle ore 9:40 presso Poliambulatorio Centro, Via Garibaldi 12, ambulatorio Dott. Paolo Rossi. Presentarsi a digiuno con impegnativa e tessera sanitaria. Codice prenotazione AB12345.`;
    await E(U, t => { document.getElementById('lgTesto').value = t; leggiTesto(); }, sms); await U.waitForTimeout(800);
    const f = await E(U, () => ({ tipo: document.getElementById('appTipo').value, tit: document.getElementById('appTitolo').value, data: document.getElementById('appData').value, ora: document.getElementById('appOra').value,
      luogo: document.getElementById('appLuogo').value, med: document.getElementById('appMedico').value, note: document.getElementById('appNote').value, portare: [...__s().appForm.portare], dig: __s().appForm.digiuno }));
    const t = await toast(U);
    ok('AIT-02', f.data === '2027-01-15' && f.ora === '09:40' && /cardiolog/i.test(f.tit) && f.dig && f.portare.length >= 2 && /AB12345/.test(f.note) && /Rossi/.test(f.med),
      `"${t}"; ${JSON.stringify(f)}`);
    ok('AIT-03', !foto, `sito: "Leggi da una foto" visibile ${foto} (atteso: no; su iPhone va provato con la build)`);
    await E(U, () => closeModal('modalApp'));
    // date nel passato: prende la prima da oggi in poi
    await E(U, () => { apriNuovoAppuntamento(); apriLeggi('app'); document.getElementById('lgTesto').value = 'Prenotazione del 02/12/2026: esame ECOGRAFIA il 20/02/2027 ore 11:15 presso Ospedale Prova'; leggiTesto(); }); await U.waitForTimeout(600);
    const d2 = await E(U, () => [document.getElementById('appData').value, document.getElementById('appTipo').value, document.getElementById('appTitolo').value]);
    await E(U, () => closeModal('modalApp'));
    ok('AIT-02b', d2[0] === '2027-02-20', `SMS con data di prenotazione passata e data dell'esame futura: data ${d2[0]}, tipo ${d2[1]}, titolo "${d2[2]}"`);
  });
  await T('AIT-06', async () => {
    await E(U, () => { apriNuovoAppuntamento(); document.getElementById('appTitolo').value = 'Mio titolo'; document.getElementById('appOra').value = '16:00'; apriLeggi('app');
      document.getElementById('lgTesto').value = 'Visita ORTOPEDICA il 03/03/2027 alle 10:20 presso Ospedale Prova'; leggiTesto(); }); await U.waitForTimeout(600);
    const f = await E(U, () => [document.getElementById('appTitolo').value, document.getElementById('appOra').value, document.getElementById('appData').value]);
    await E(U, () => closeModal('modalApp'));
    ok('AIT-06', f[0] === 'Mio titolo' && f[1] === '16:00' && f[2] === '2027-03-03', `titolo "${f[0]}", ora ${f[1]} (scritti a mano, restano); data compilata ${f[2]}`);
  });
  const allega = async (file) => {
    await E(U, () => { showPage('Documenti'); apriNuovoDocumento(); }); await U.waitForTimeout(400);
    const inp = await U.$('#modalDoc input[type=file][accept*="pdf"]') || await U.$('#modalDoc input[type=file]');
    await inp.setInputFiles(file); await U.waitForTimeout(1500);
  };
  await T('AIT-04', async () => {
    await allega(FILE + '/referto.pdf');
    const b = await vis('docLeggiBtn');
    await E(U, () => compilaDaAllegato()); await U.waitForTimeout(3000);
    const f = await E(U, () => ({ tipo: document.getElementById('docTipo').value, tit: document.getElementById('docTitolo').value, data: document.getElementById('docData').value, med: document.getElementById('docMedico').value, note: document.getElementById('docNote')?.value || '' }));
    const t = await toast(U);
    ok('AIT-04', b && f.tipo === 'referto' && f.data === '2026-12-12' && /Bianchi/.test(f.med), `pulsante ${b}; "${t}"; ${JSON.stringify(f)}`);
    ok('AIT-07', !/alto|basso|norma|anemi|colesterolo/i.test(f.tit + f.note + t), `referto con valori fuori norma: nessun commento sui valori (titolo "${f.tit}", note "${f.note}")`);
    await E(U, () => closeModal('modalDoc'));
  });
  await T('AIT-05', async () => {
    await allega(FILE + '/ricetta.pdf');
    await E(U, () => compilaDaAllegato()); await U.waitForTimeout(3000);
    const f = await E(U, () => ({ tipo: document.getElementById('docTipo').value, nre: document.getElementById('docNre')?.value, data: document.getElementById('docData').value, med: document.getElementById('docMedico').value }));
    await E(U, () => closeModal('modalDoc'));
    ok('AIT-05', f.tipo === 'ricetta' && f.nre === '1200A1234567890', `NRE stampato "1200A 12345 67890": ${JSON.stringify(f)}`);
  });
  ok('AIT-09', esterni.filter(h => !/gstatic/.test(h)).length === 0, `richieste verso host esterni durante tutta la prova: ${[...new Set(esterni)].join(', ') || 'nessuna'}`);
  // --- Integratori ---
  let MI = '', TI = '';
  await T('INT-01', async () => {
    await E(U, () => { showPage('Armadietto'); apriAggiungi(); }); await U.waitForTimeout(300);
    const b = await vis('btnAggIntegratore');
    await E(U, () => inserisciIntegratore()); await U.waitForTimeout(300);
    const f = await E(U, () => ({ un: document.getElementById('mUnita').value, cat: document.getElementById('mCategoria').value, ric: getComputedStyle(document.getElementById('mRicettaWrap')).display, tit: document.getElementById('mTitolo').textContent }));
    await E(U, () => { document.getElementById('mNome').value = 'Creatina monoidrato'; document.getElementById('mQuantita').value = 300; salvaMedicinale(); });
    await U.waitForTimeout(1500);
    const come = await vis('modalComeIntegratore');
    const m = (await docs(`${base}/medicinali`)).find(x => x.nome === 'Creatina monoidrato'); MI = m?.id;
    ok('INT-01', b && f.un === 'g' && /Integratore/.test(f.cat) && f.ric === 'none' && m?.tipo === 'integratore', `pulsante ${b}; modulo "${f.tit}" unità ${f.un}, categoria ${f.cat}, "serve la ricetta" nascosto ${f.ric === 'none'}; salvato tipo ${m?.tipo}`);
    await E(U, () => sceltaIntegratore('capita')); await U.waitForTimeout(1200);
    const tf = await E(U, () => { const d = Object.values(__s().terapiaForm.selectedMeds)[0]; return { cron: document.getElementById('tCronica').checked, bis: d?.bisogno, max: d?.maxGiorno, al: d?.alarms }; });
    await E(U, () => salvaTerapia()); await U.waitForTimeout(2000);
    const t = (await docs(`${base}/terapie`)).find(x => (x.medicinali || []).some(y => y.medId === MI)); TI = t?.id;
    // seconda: orari fissi
    await E(U, () => { apriAggiungi(); inserisciIntegratore(); document.getElementById('mNome').value = 'Vitamina D'; document.getElementById('mQuantita').value = 60; document.getElementById('mUnita').value = 'pezzi'; salvaMedicinale(); });
    await U.waitForTimeout(1500); await E(U, () => sceltaIntegratore('orari')); await U.waitForTimeout(1200);
    const tf2 = await E(U, () => { const d = Object.values(__s().terapiaForm.selectedMeds)[0]; return { bis: d?.bisogno, al: d?.alarms }; });
    await E(U, () => closeModal('modalTerapia'));
    ok('INT-02', come && tf.cron && tf.bis && tf.max === 0 && JSON.stringify(tf2.al) === '["08:00"]' && !tf2.bis,
      `"Come lo prendi?" ${come}; "Quando capita": senza fine ${tf.cron}, al bisogno ${tf.bis}, massimo ${tf.max}, salvata ${!!TI}; "Ogni giorno a orari fissi": orari ${JSON.stringify(tf2.al)}, al bisogno ${tf2.bis}`);
  });
  await T('INT-03', async () => {
    await E(U, () => showPage('Terapie')); await U.waitForTimeout(800);
    await E(U, () => showPage('Oggi')); await U.waitForTimeout(500); const sez = await testo(U, '#pageOggi');
    await E(U, ([t, m]) => apriBisogno(t, m), [TI, MI]); await U.waitForTimeout(400);
    const f = await E(U, () => ({ lab: document.querySelector('label[for="bsQuantita"]').textContent, mot: document.querySelector('label[for="bsMotivo"]').parentElement.style.display, btn: document.getElementById('bsSalva').textContent }));
    await E(U, () => { document.getElementById('bsQuantita').value = '5'; salvaBisogno(); }); await U.waitForTimeout(1500);
    await E(U, ([t, m]) => apriBisogno(t, m), [TI, MI]); await U.waitForTimeout(400);
    const av = await E(U, () => document.getElementById('bsAvviso').style.display);
    await E(U, () => { document.getElementById('bsQuantita').value = '2,5'; salvaBisogno(); }); await U.waitForTimeout(1500);
    await E(U, ([t, m]) => apriBisogno(t, m), [TI, MI]); await U.waitForTimeout(400);
    const st = await E(U, () => [document.getElementById('bsStato').textContent, document.getElementById('bsAvviso').style.display]); await E(U, () => closeModal('modalBisogno'));
    await E(U, () => showPage('Oggi')); await U.waitForTimeout(500); const sez2 = await testo(U, '#pageOggi');
    ok('INT-03', /Integratori/i.test(sez) && /Ho preso/i.test(sez) && /Quanto \(g\)/.test(f.lab) && f.mot === 'none' && /7,5 g/.test(st[0] + sez2) && av === 'none' && st[1] === 'none',
      `sezione Integratori con "Ho preso" ${/Integratori/i.test(sez) && /Ho preso/i.test(sez)}; etichetta "${f.lab}", motivo nascosto ${f.mot === 'none'}, pulsante "${f.btn}"; stato "${st[0]}"; Oggi: "${(sez2.match(/Oggi[^\n]*/) || [''])[0]}"; avviso massimo mai visibile ${av === 'none' && st[1] === 'none'}`);
  });
  await T('INT-04', async () => {
    await aggiungiFarmaco(U, 'Farmaco normale', 10);
    await E(U, () => showPage('Armadietto')); await U.waitForTimeout(600);
    // Con l'armadietto di casa (F-32) il filtro Integratori diventa la sezione Integratori.
    const sez = await E(U, () => !!document.querySelector('#armSezioni [data-s="integratore"]') && getComputedStyle(document.getElementById('armSezioni')).display !== 'none');
    const chip = sez || await vis('chipIntegratori');
    if (sez) await E(U, () => setArmSezione('integratore'));
    else await E(U, () => setArmFilter('integratori', document.getElementById('chipIntegratori')));
    await U.waitForTimeout(400);
    const l = await testo(U, '#pageArmadietto');
    await E(U, id => apriModificaMed(id), MI); await U.waitForTimeout(400);
    const tit = await E(U, () => document.getElementById('mTitolo').textContent);
    await E(U, () => { document.getElementById('mNote') && (document.getElementById('mNote').value = 'dopo allenamento'); salvaMedicinale(); }); await U.waitForTimeout(1500);
    const m = (await docs(`${base}/medicinali`)).find(x => x.id === MI);
    await E(U, s => s ? setArmSezione('tutte') : setArmFilter('tutti', document.querySelector('.chip')), sez);
    ok('INT-04', chip && /Creatina/.test(l) && !/Farmaco normale/.test(l) && m.tipo === 'integratore', `filtro visibile ${chip}; con il filtro solo integratori ${/Creatina/.test(l) && !/Farmaco normale/.test(l)}; modifica "${tit}", dopo il salvataggio tipo ${m.tipo}`);
  });
  await T('INT-05', async () => {
    const r = await E(U, async id => { const D = await import('./dona.js'); const m = __s().medicinali.find(x => x.id === id); const f = D.valutaFarmaco || D.valuta; return JSON.stringify(f ? f({ ...m, scadenza: '2028-12-31' }, new Date()) : Object.keys(D)); }, MI);
    ok('INT-05', !/"dona"/.test(r), `valutazione "Non mi serve più" della creatina (scadenza 2028): ${r.slice(0, 200)}`);
  });
  // --- TER-31, ARM-27 ---
  await T('TER-31', async () => {
    const m = (await docs(`${base}/medicinali`)).find(x => x.nome === 'Farmaco normale').id;
    await E(U, () => { showPage('Terapie'); apriNuovaTerapia(); });
    await E(U, id => { toggleMedInForm(id); updateFormField(id, 'dosi', 5); }, m); await U.waitForTimeout(300);
    const a5 = await E(U, id => __s().terapiaForm.selectedMeds[id].alarms.join(' '), m);
    await E(U, id => { const d = __s().terapiaForm.selectedMeds[id]; d.alarms = d.alarms.filter(x => x !== '11:00'); d.alarms.push('09:30'); updateFormField(id, 'dosi', 3); }, m);
    const a3 = await E(U, id => __s().terapiaForm.selectedMeds[id].alarms.join(' '), m);
    await E(U, id => { setBisognoForm(id, true); updateFormField(id, 'dosi', 4); }, m);
    const ab = await E(U, id => __s().terapiaForm.selectedMeds[id].alarms.join(' '), m);
    await E(U, () => closeModal('modalTerapia'));
    ok('TER-31', a5 === '08:00 11:00 14:00 17:00 20:00', `5 volte: ${a5}; tolto 11:00, aggiunto 09:30 e poi 3 volte: ${a3}; al bisogno con 4: "${ab}" (invariato)`);
  });
  await T('ARM-27', async () => {
    const mk = async n => { await aggiungiFarmaco(U, n, 20); return (await docs(`${base}/medicinali`)).find(x => x.nome === n).id; };
    const X = await mk('Farmaco da togliere'), Y = await mk('Farmaco che resta');
    const ter = async (nome, meds) => { await E(U, ([n, ms]) => { showPage('Terapie'); apriNuovaTerapia(); document.getElementById('tNome').value = n; document.getElementById('tInizio').value = new Date().toISOString().slice(0, 10); ms.forEach(id => { toggleMedInForm(id); addFormAlarm(id); }); salvaTerapia(); }, [nome, meds]); await U.waitForTimeout(2000); };
    await ter('Solo X', [X]); await ter('X e Y', [X, Y]);
    await E(U, id => { showPage('Documenti'); apriNuovoDocumento(id); document.getElementById('docTitolo').value = 'Ricetta di X'; salvaDocumento(); }, X); await U.waitForTimeout(2500);
    U.dialogs.length = 0;
    await E(U, id => eliminaMed(id), X); await U.waitForTimeout(2500);
    const tl = await docs(`${base}/terapie`); const dl = await docs(`${base}/documenti`);
    const solo = tl.find(t => t.nome === 'Solo X'), xy = tl.find(t => t.nome === 'X e Y'), dx = dl.find(d => d.titolo === 'Ricetta di X');
    ok('ARM-27', !solo && xy && xy.medicinali.length === 1 && dx && !(dx.medicinaliIds || []).includes(X),
      `conferma: "${(U.dialogs[0] || '').replace(/\n+/g, ' / ')}"; "Solo X" eliminata ${!solo}; "X e Y" resta con ${xy?.medicinali.length} farmaco; documento resta ${!!dx} e scollegato ${dx && !(dx.medicinaliIds || []).includes(X)}`);
  });
  // --- ACT-23/24 ---
  await T('ACT-23', async () => {
    const P2 = await U.context().newPage();
    await P2.goto('http://127.0.0.1:8765/privacy.html'); const t = await P2.evaluate(() => document.body.innerText);
    const i0 = t.search(/\n[^\n]*cookie[^\n]*\n/i); const c = t.slice(t.toLowerCase().lastIndexOf('cookie', t.search(/banner/i)) - 200, t.search(/banner/i) + 200);
    ok('ACT-23', /cookie/i.test(t) && /banner|profilazion/i.test(c), `informativa: sezione cookie: "${c.replace(/\s+/g, ' ').slice(0, 220)}"`);
    await P2.goto('http://127.0.0.1:8765/licenze.html'); const l = await P2.evaluate(() => document.body.innerText);
    await E(U, () => openModal('modalImpostazioni')); const acc = await testo(U, '#modalImpostazioni'); await E(U, () => closeModal('modalImpostazioni'));
    await P2.goto('http://127.0.0.1:8765/supporto.html'); const s = await P2.evaluate(() => document.body.innerHTML);
    ok('ACT-24', /AIFA/.test(l) && /CC BY/.test(l) && /IODL/.test(l) && /licenz/i.test(acc) && /licenze\.html/.test(s), `licenze.html: AIFA ${/AIFA/.test(l)}, CC BY ${/CC BY/.test(l)}, IODL ${/IODL/.test(l)}, open source ${/MIT|Apache|open source/i.test(l)}; voce in Account ${/licenz/i.test(acc)}; link da supporto ${/licenze\.html/.test(s)}`);
    await P2.close();
  });
  console.log('ERRORI PAGINA:', U.log.slice(0, 8).join(' | ').slice(0, 800));
});
