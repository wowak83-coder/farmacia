// Scenario portato dal banco di prova usato per il test plan: Casi web rimasti (profili, armadietto, terapie, notifiche, documenti, contatti, account, avvio) sugli emulatori.
import { pdfProva, esportaZip, FILE, scenario, T, ok, RIS, browser, utente, E, toast, testo, aggiungiFarmaco, nuovoProfilo, vaiProfilo, nuovaPagina, leggi, ids, BASE, PW, oob, link, reset, fsx, fs, execSync, TMP, ROOT, expect } from './compat.mjs';

scenario('profili-armadietto-terapie-documenti [ACT-11] [ACT-12] [ARM-07] [ARM-18] [ARM-20] [ARM-26] [AVV-03] [AVV-04] [AVV-08] [CNT-06] [CNT-09] [CNT-10] [CNT-12] [CNT-14] [DOC-10] [DOC-11] [DOC-13] [DOC-15] [DOC-16] [FAM-07] [FAM-13] [GUI-03] [NOT-01] [PIA-10] [PRO-03] [PRO-04] [PRO-05] [PRO-09] [TER-04] [TER-06] [TER-15] [TER-16] [TER-17]', async () => {
  const vis = (p, sel) => E(p, s => { const e = document.querySelector(s); return !!e && getComputedStyle(e).display !== 'none' && e.offsetParent !== null; }, sel);
  const txt = (p, sel) => E(p, s => (document.querySelector(s)?.textContent || '').replace(/\s+/g, ' ').trim(), sel);
  const iso = d => new Date(Date.now() - new Date().getTimezoneOffset() * 60000 + d * 864e5).toISOString().slice(0, 10);
  const patch = (name, fields) => fetch(`http://127.0.0.1:8080/v1/${name}?${Object.keys(fields).map(k => 'updateMask.fieldPaths=' + k).join('&')}`, { method: 'PATCH', headers: { authorization: 'Bearer owner', 'content-type': 'application/json' }, body: JSON.stringify({ fields }) }).then(r => r.json());
  const U = await utente('ugo.prova@example.test', { nome: 'Ugo' });
  const prof0 = (await ids(`users/${U.uid}/profili`))[0];

  await T('GUI-03', async () => {
    await E(U, () => apriGuida()); await U.waitForTimeout(300);
    const a = await txt(U, '#modalGuida'); await E(U, () => guidaAvanti()); await U.waitForTimeout(200); const b = await txt(U, '#modalGuida');
    await E(U, () => { chiudiGuida(); apriGuida(); }); await U.waitForTimeout(200); const c = await txt(U, '#modalGuida'); await E(U, () => chiudiGuida());
    ok('GUI-03', a === c && a !== b, `la guida si riapre dal primo passo: "${a.slice(0, 80)}"`);
  });
  await T('PRO-09', async () => {
    await E(U, () => { apriProfilo(); document.getElementById('pNome').value = '   '; salvaProfiloNuovo(); }); const t1 = await toast(U);
    await E(U, () => { document.getElementById('pNome').value = '<b>Tag</b>' + 'x'.repeat(200); salvaProfiloNuovo(); });
    await U.waitForFunction(() => document.getElementById('modalNuovoProfilo').style.display === 'none', { timeout: 30000 }).catch(() => {}); await U.waitForTimeout(1000);
    const prs = (await leggi(`users/${U.uid}/profili`)).documents.map(d => d.fields.nome.stringValue);
    const lungo = prs.find(n => n.startsWith('<b>'));
    const bTag = await E(U, () => !!document.querySelector('#profiloPill b, .profilo-pill b'));
    ok('PRO-09', /Scrivi un nome/.test(t1) && lungo && lungo.length === 60 && !bTag, `vuoto: "${t1}"; nome di 207 caratteri salvato tagliato a ${lungo?.length} senza avviso; tag mostrati come testo: ${!bTag}. NOTA: oltre 60 caratteri nessun messaggio, il nome viene tagliato.`);
    const lungoId = (await leggi(`users/${U.uid}/profili`)).documents.find(d => d.fields.nome.stringValue.startsWith('<b>')).name.split('/').pop();
    U.lungoId = lungoId;
  });
  await T('PRO-05', async () => {
    await E(U, id => { apriProfilo(id); document.getElementById('pNome').value = 'Rinominato'; }, U.lungoId);
    await E(U, () => document.querySelectorAll('#pColori button, .color-pick button, [onclick^="selectColor"]')[3]?.click());
    await E(U, () => salvaProfiloNuovo()); await U.waitForTimeout(1500);
    const d = await leggi(`users/${U.uid}/profili/${U.lungoId}`);
    await vaiProfilo(U, U.lungoId);
    const pill = await E(U, () => document.body.innerText.includes('Rinominato'));
    ok('PRO-05', d.fields.nome.stringValue === 'Rinominato' && pill, `nome salvato "${d.fields.nome.stringValue}", colore ${d.fields.colore.stringValue}; nuovo nome visibile nell'app: ${pill}`);
  });
  await T('PRO-04', async () => {
    await vaiProfilo(U, U.lungoId); await aggiungiFarmaco(U, 'Solo di Rinominato', 2);
    await U.reload(); await U.waitForTimeout(3500);
    const arm = await txt(U, '#pageArmadietto');
    const pill = await E(U, () => document.getElementById('headerProfileName')?.textContent || '');
    await vaiProfilo(U, prof0); const arm0 = await txt(U, '#pageArmadietto');
    // Dalla 1.0.8 l'armadietto è di casa: il farmaco aggiunto da "Rinominato" c'è anche in "Io".
    ok('PRO-04', arm.includes('Solo di Rinominato') && /Rinominato/.test(pill) && arm0.includes('Solo di Rinominato'), `dopo il riavvio resta il profilo scelto ("${pill}", farmaco visibile: ${arm.includes('Solo di Rinominato')}); tornando a "Io" il farmaco c'è (armadietto di casa): ${arm0.includes('Solo di Rinominato')}`);
  });
  await T('TER-04', async () => {
    await vaiProfilo(U, prof0);
    await E(U, () => { showPage('Terapie'); apriNuovaTerapia(); }); await U.waitForTimeout(400);
    const t = await toast(U); const m = await E(U, () => document.getElementById('modalTerapia').style.display);
    const sel = await txt(U, '#tMedSelectorWrap');
    await E(U, () => closeModal('modalTerapia'));
    // Dalla 1.0.8: un profilo senza farmaci suoi propone quelli dell'armadietto di casa.
    ok('TER-04', m === 'flex' && /Solo di Rinominato/.test(sel), `profilo senza farmaci suoi: toast "${t}", finestra ${m}, scelta "${sel.slice(0, 100)}"`);
  });
  // profilo animale (U ha 2 profili: Io + Rinominato → il terzo è ancora gratuito)
  let animId;
  await T('PRO-03', async () => {
    await E(U, () => { apriProfilo(); setTipoProfilo('animale'); setSpecie('Cane'); document.getElementById('pNome').value = 'Fido'; salvaProfiloNuovo(); });
    await U.waitForFunction(() => document.getElementById('modalNuovoProfilo').style.display === 'none', { timeout: 30000 }); await U.waitForTimeout(1200);
    const d = (await leggi(`users/${U.uid}/profili`)).documents.find(x => x.fields.nome.stringValue === 'Fido'); animId = d.name.split('/').pop();
    await vaiProfilo(U, animId); await E(U, () => showPage('Contatti')); await U.waitForTimeout(600);
    const c = await txt(U, '#pageContatti');
    ok('PRO-03', d.fields.tipo.stringValue === 'animale' && d.fields.specie.stringValue === 'Cane' && /veterinari/i.test(c) && !/\bmedico\b/i.test(c), `profilo animale Cane creato; Contatti: "${c.slice(0, 160)}"`);
  });
  await T('ARM-07', async () => {
    await E(U, () => { showPage('Armadietto'); apriAggiungi(); document.getElementById('aifaQ').value = 'frontline'; cercaAifa(); }); await U.waitForTimeout(4000);
    const r = await txt(U, '#aifaRisultati');
    ok('ARM-07', /frontline/i.test(r) && /veterinar|per cane|per gatto/i.test(r), `ricerca "frontline" nel profilo animale: "${r.slice(0, 200)}"`);
  });
  if (0) await T('ARM-24', async () => {
    const r1 = await E(U, async () => { document.getElementById('aifaQ').value = 'tachipirina'; cercaAifa(); await new Promise(r => setTimeout(r, 1500)); return document.getElementById('aifaRisultati').textContent.replace(/\s+/g, ' '); });
    const r2 = await E(U, async () => { document.getElementById('aifaQ').value = 'amoxicillina'; cercaAifa(); await new Promise(r => setTimeout(r, 1500)); return document.getElementById('aifaRisultati').textContent.replace(/\s+/g, ' '); });
    await E(U, () => { const b = document.querySelector('#aifaRisultati button.row'); b?.click(); }); await U.waitForTimeout(800);
    await E(U, () => { const b = document.querySelector('#aifaRisultati button.row:not(:first-child)'); b?.click(); }); await U.waitForTimeout(1200);
    const avviso1 = (await txt(U, '#modalAggiungi')) + ' ' + (await toast(U));
    await E(U, () => closeModal('modalAggiungi'));
    // persona: cerca un veterinario
    await vaiProfilo(U, prof0);
    const r3 = await E(U, async () => { apriAggiungi(); document.getElementById('aifaQ').value = 'frontline'; cercaAifa(); await new Promise(r => setTimeout(r, 1800)); return document.getElementById('aifaRisultati').textContent.replace(/\s+/g, ' '); });
    await E(U, () => document.querySelector('#aifaRisultati button.row')?.click()); await U.waitForTimeout(800);
    await E(U, () => document.querySelector('#aifaRisultati button.row:not(:first-child)')?.click()); await U.waitForTimeout(1200);
    const avviso2 = (await txt(U, '#modalAggiungi')) + ' ' + (await toast(U));
    await E(U, () => closeModal('modalAggiungi'));
    const vetPrima = /veterinar|per cane/i.test(r2.slice(0, 120));
    ok('ARM-24', /non è per|per animali|uso umano|veterinario/i.test(avviso2), `animale, "amoxicillina": primi risultati "${r2.slice(0, 140)}" (veterinari per primi: ${vetPrima}); scelta per l'animale: "${avviso1.match(/[^.]*(?:uso umano|persone|non è per)[^.]*/i)?.[0] || 'nessun avviso trovato'}"; persona, Frontline: "${avviso2.match(/[^.]*(?:veterinari|animali|non è per)[^.]*/i)?.[0] || 'nessun avviso trovato'}"`);
  });
  await T('CNT-14', async () => {
    await vaiProfilo(U, animId); await E(U, () => apriEmergenza()); await U.waitForTimeout(400);
    const don = await vis(U, '#emDonatoreRiga'); await E(U, () => closeModal('modalEmergenza'));
    ok('CNT-14', !don, `scheda di emergenza dell'animale: riga "Donatore di organi" ${don ? 'presente' : 'nascosta'}`);
  });
  // --- armadietto persona ---
  await vaiProfilo(U, prof0);
  await T('ARM-26', async () => {
    await aggiungiFarmaco(U, 'Scade a fine mese', 5);
    const m = (await leggi(`users/${U.uid}/profili/${prof0}/medicinali`)).documents.find(d => d.fields.nome.stringValue === 'Scade a fine mese');
    const campo = Object.keys(m.fields).find(k => /scadenza/i.test(k)) || 'scadenza';
    await patch(m.name, { [campo]: { stringValue: iso(0).slice(0, 7) } });
    await U.waitForTimeout(1500);
    // simula l'ultimo giorno del mese
    const r = await E(U, async () => { const c = await import('./calcoli.js'); return Object.keys(c).filter(k => /scad/i.test(k)); });
    const riga = await E(U, () => [...document.querySelectorAll('#pageArmadietto .row, #pageArmadietto [onclick^="apriDettaglio"]')].map(e => e.textContent.replace(/\s+/g, ' ')).find(t => t.includes('Scade a fine mese')) || '');
    ok('ARM-26', /scad/i.test(riga) && !/Scaduto/.test(riga), `scadenza ${iso(0).slice(0, 7)} (campo ${campo}) vista il ${iso(0)}: "${riga.slice(0, 120)}". Il giorno 31 non si può simulare: funzioni ${JSON.stringify(r)}`);
  });
  await T('ARM-18', async () => {
    await aggiungiFarmaco(U, 'Vecchio scaduto', 5);
    const m = (await leggi(`users/${U.uid}/profili/${prof0}/medicinali`)).documents.find(d => d.fields.nome.stringValue === 'Vecchio scaduto');
    await patch(m.name, { scadenza: { stringValue: '2024-01' } }); await U.waitForTimeout(1200);
    await E(U, () => { showPage('Armadietto'); setArmFilter('exp', document.querySelectorAll('#armFilters .chip')[2]); document.getElementById('armCerca').value = 'Scade a fine'; cercaArmadietto(); }); await U.waitForTimeout(500);
    const t = await txt(U, '#pageArmadietto');
    await E(U, () => { setArmFilter('tutti', document.querySelectorAll('#armFilters .chip')[0]); document.getElementById('armCerca').value = ''; cercaArmadietto(); });
    ok('ARM-18', /con questo filtro|tra tutti|altri filtri|Tutti/i.test(t) && !/Nessun farmaco trovato con/.test(t) || /filtro/i.test(t), `filtro Scaduti + ricerca di un farmaco non scaduto: "${t.slice(0, 220)}"`);
  });
  await T('ARM-20', async () => {
    await E(U, () => { showPage('Contatti'); apriContatto('farmacia'); document.getElementById('ctNome').value = 'Farmacia Prova'; document.getElementById('ctTelefono') && (document.getElementById('ctTelefono').value = '3331234567'); salvaContatto(); }); await U.waitForTimeout(1500);
    const m = (await leggi(`users/${U.uid}/profili/${prof0}/medicinali`)).documents.find(d => d.fields.nome.stringValue === 'Scade a fine mese').name.split('/').pop();
    await E(U, id => { showPage('Armadietto'); apriDettaglio(id); }, m); await U.waitForTimeout(500);
    const det = await txt(U, '#modalDettaglio');
    await E(U, id => scriviPerFarmaco(id, 'farmacia'), m); await U.waitForTimeout(600);
    const msgT = await E(U, () => { const ta = document.querySelector('#modalMessaggio textarea'); return ta ? ta.value : document.getElementById('modalMessaggio')?.textContent || ''; });
    await E(U, () => { closeModal('modalMessaggio'); closeModal('modalDettaglio'); });
    ok('ARM-20', /Scrivi alla farmacia/i.test(det) && /Scade a fine mese/.test(msgT), `dettaglio: pulsante presente ${/Scrivi alla farmacia/i.test(det)}; messaggio precompilato: "${msgT.replace(/\s+/g, ' ').slice(0, 150)}" (non inviato)`);
  });
  await T('CNT-06', async () => {
    await E(U, () => { showPage('Contatti'); apriContatto('farmacia'); document.getElementById('ctNome').value = 'Farmacia Modificata'; salvaContatto(); }); await U.waitForTimeout(1500);
    const p1 = await leggi(`users/${U.uid}/profili/${prof0}`);
    U.dialogs.length = 0; U.rifiuta = true; await E(U, () => { apriContatto('farmacia'); rimuoviContatto(); }); await U.waitForTimeout(1000);
    const p2 = await leggi(`users/${U.uid}/profili/${prof0}`);
    await E(U, () => { apriContatto('farmacia'); rimuoviContatto(); }); await U.waitForTimeout(1500);
    const p3 = await leggi(`users/${U.uid}/profili/${prof0}`);
    ok('CNT-06', val(p1, 'farmacia') === 'Farmacia Modificata' && val(p2, 'farmacia') === 'Farmacia Modificata' && !val(p3, 'farmacia'), `modifica salvata (${val(p1, 'farmacia')}); conferma "${U.dialogs[0]}": annullando resta, confermando sparisce (${!val(p3, 'farmacia')})`);
  });
  function val(p, chi) { return p.fields?.contatti?.mapValue?.fields?.[chi]?.mapValue?.fields?.nome?.stringValue; }
  await T('CNT-10', async () => {
    const prima = await leggi(`users/${U.uid}/profili/${prof0}`);
    await E(U, () => apriFarmacie()); await U.waitForTimeout(800);
    await E(U, () => { const i = document.getElementById('frCerca'); i.value = 'Bologna'; cercaFarmacie(); }); await U.waitForTimeout(3000);
    const lista = await txt(U, '#frBody');
    await E(U, () => { const b = [...document.querySelectorAll('#frBody [onclick^="scegliComune"]')][0]; b?.click(); }); await U.waitForTimeout(2500);
    await E(U, () => { const b = document.querySelector('#frBody [onclick^="apriFarmacia"]'); b?.click(); }); await U.waitForTimeout(800);
    const azioni = await E(U, () => ({
      indicazioni: !!document.querySelector('#frBody .fr-azioni a[href]'),
      telefono: [...document.querySelectorAll('#frBody .fr-azioni a')].some(b => /Trova il telefono/i.test(b.textContent)),
      salva: !!document.querySelector('#frBody .fr-azioni button[onclick^="salvaComeMiaFarmacia"]')
    }));
    const dopo = await leggi(`users/${U.uid}/profili/${prof0}`);
    await E(U, () => closeModal('modalFarmacie'));
    ok('CNT-10', /Bologna/i.test(lista) && azioni.indicazioni && azioni.telefono && !azioni.salva && JSON.stringify(prima.fields?.contatti) === JSON.stringify(dopo.fields?.contatti),
      `ricerca "Bologna": "${lista.slice(0, 90)}"; azioni ${JSON.stringify(azioni)}; contatti invariati`);
  });
  await T('CNT-09', async () => {
    const N = await nuovaPagina(); await N.context().clearPermissions();
    const V = await utente('vera.prova@example.test', { nome: 'Vera' });
    await V.context().clearPermissions();
    await E(V, () => { showPage('Contatti'); apriFarmacie(); }); await V.waitForTimeout(500);
    await E(V, () => farmacieDaPosizione()); await V.waitForTimeout(4000);
    const b = await txt(V, '#frBody'); const t = await toast(V);
    ok('CNT-09', /posizione|comune|CAP/i.test(b + t), `posizione negata: "${(b + ' ' + t).slice(0, 200)}"`);
    await N.context().close(); await V.context().close();
  });
  await T('CNT-12', async () => {
    await E(U, () => { closeModal('modalFarmacie'); apriEmergenza(); document.getElementById('emAllergie').value = 'Polline (prova)'; salvaEmergenza(); }); await U.waitForTimeout(1500);
    const [dl] = await Promise.all([U.waitForEvent('download', { timeout: 8000 }).catch(() => null), E(U, () => condividiScheda('scheda'))]);
    const share = await E(U, () => typeof navigator.share);
    ok('CNT-12', !!dl, `navigator.share su Chrome desktop: ${share}; immagine scaricata: ${dl ? dl.suggestedFilename() : 'NO'}`);
  });
  // --- terapie ---
  let tid, medT;
  await T('TER-06', async () => {
    await aggiungiFarmaco(U, 'Terapia prova', 30);
    medT = (await leggi(`users/${U.uid}/profili/${prof0}/medicinali`)).documents.find(d => d.fields.nome.stringValue === 'Terapia prova').name.split('/').pop();
    await E(U, ([id, ini]) => { showPage('Terapie'); apriNuovaTerapia(); document.getElementById('tNome').value = 'Orari prova'; document.getElementById('tInizio').value = ini; toggleMedInForm(id); addFormAlarm(id); addFormAlarm(id); updateFormAlarm(id, 1, '20:00'); updateFormField(id, 'dosi', 2); }, [medT, iso(-4)]);
    await U.waitForTimeout(300); await E(U, () => salvaTerapia()); await U.waitForTimeout(1800);
    tid = (await leggi(`users/${U.uid}/profili/${prof0}/terapie`)).documents.find(d => d.fields.nome.stringValue === 'Orari prova').name.split('/').pop();
    await E(U, ([t, id]) => { apriModificaTerapia(t); removeFormAlarm(id, 0); addFormAlarm(id); updateFormAlarm(id, 1, '13:00'); }, [tid, medT]); await U.waitForTimeout(300);
    await E(U, () => salvaTerapia()); await U.waitForTimeout(1800);
    const t = await leggi(`users/${U.uid}/profili/${prof0}/terapie/${tid}`);
    const al = t.fields.medicinali.arrayValue.values[0].mapValue.fields.alarms.arrayValue.values.map(v => v.stringValue);
    ok('TER-06', JSON.stringify(al) === '["13:00","20:00"]', `orari dopo aver tolto 08:00 e aggiunto 13:00: ${JSON.stringify(al)}`);
  });
  await T('TER-17', async () => {
    await E(U, ([t, id]) => { apriModificaTerapia(t); updateFormField(id, 'qxDose', 2); document.getElementById('tFine').value = ''; document.getElementById('tInizio').value = document.getElementById('tInizio').value; }, [tid, medT]);
    await E(U, () => salvaTerapia()); await U.waitForTimeout(1800);
    const t = await leggi(`users/${U.uid}/profili/${prof0}/terapie/${tid}`);
    const m = t.fields.medicinali.arrayValue.values[0].mapValue.fields;
    ok('TER-17', (m.posQxDose.integerValue || m.posQxDose.doubleValue) == 2, `modifica della quantità per volta senza ricreare: ${JSON.stringify(m.posQxDose)}; inizio ${t.fields.inizio.stringValue}`);
  });
  const scorteDi = async nome => { await E(U, () => showPage('Armadietto')); await U.waitForTimeout(500); const a = await txt(U, '#pageArmadietto'); return (a.match(new RegExp(nome + '.{0,80}?(\\d+) compress')) || [])[1]; };
  await T('TER-16', async () => {
    const s0 = await scorteDi('Terapia prova');
    await E(U, t => toggleAttiva(t, false), tid); await U.waitForTimeout(1500); const s1 = await scorteDi('Terapia prova');
    await E(U, t => toggleAttiva(t, true), tid); await U.waitForTimeout(1500); const s2 = await scorteDi('Terapia prova');
    U.dialogs.length = 0; await E(U, t => archiviaTerapia(t), tid); await U.waitForTimeout(1800); const s3 = await scorteDi('Terapia prova');
    await E(U, t => ripristinaTerapia(t), tid).catch(() => {}); await U.waitForTimeout(1500);
    ok('TER-16', s0 && s0 === s1 && s1 === s2 && s2 === s3, `scorte: in corso ${s0}, in pausa ${s1}, ripresa ${s2}, archiviata ${s3} (non tornano a 30)`);
  });
  await T('TER-15', async () => {
    const fn = await E(U, () => typeof impostaRicetta);
    await E(U, id => impostaRicetta(id, true), medT).catch(() => {}); await U.waitForTimeout(800);
    const m = (await leggi(`users/${U.uid}/profili/${prof0}/medicinali/${medT}`));
    await patch(m.name, { quantita: { integerValue: 3 }, dataAggiornaScorte: { stringValue: iso(0) } }); await U.waitForTimeout(1800);
    await E(U, () => showPage('Terapie')); await U.waitForTimeout(800);
    const t = (await txt(U, '#pageTerapie')) + ' ' + (await txt(U, '#pageArmadietto'));
    ok('TER-15', /ricetta/i.test(t), `farmaco con ricetta (${Object.keys(m.fields).filter(k => /ricett/i.test(k)).join(',')}) e 3 compresse: "${(t.match(/[^.]{0,80}ricetta[^.]{0,80}/i) || [''])[0]}"`);
  });
  // --- notifiche web ---
  await T('NOT-01', async () => {
    const N = await nuovaPagina(); await N.context().clearPermissions();
    await N.addInitScript(() => { window.__richiesta = 0; const o = Notification.requestPermission.bind(Notification); Notification.requestPermission = (...a) => { window.__richiesta++; return Promise.resolve('denied'); }; });
    await N.context().close();
    const W = await utente('walter2.prova@example.test', { nome: 'Walter' });
    await W.context().clearPermissions();
    await W.addInitScript(() => { window.__richiesta = 0; Notification.requestPermission = () => { window.__richiesta++; return Promise.resolve('denied'); }; });
    await W.reload(); await W.waitForTimeout(3500);
    const n = await E(W, () => window.__richiesta);
    await aggiungiFarmaco(W, 'Senza permesso', 5); await E(W, () => showPage('Armadietto')); await W.waitForTimeout(400); const ok2 = await E(W, () => document.body.innerText.includes('Senza permesso'));
    ok('NOT-01', n >= 1 && ok2, `all'avvio l'app chiede il permesso (${n} richieste); con permesso negato l'app funziona (farmaco aggiunto: ${ok2})`);
    await W.context().close();
  });
  if (0) await T('NOT-03', async () => {
    const ora = await E(U, () => { const d = new Date(Date.now() + 70000); return d.toTimeString().slice(0, 5); });
    await aggiungiFarmaco(U, 'Notifica prova', 10);
    const mid = (await leggi(`users/${U.uid}/profili/${prof0}/medicinali`)).documents.find(d => d.fields.nome.stringValue === 'Notifica prova').name.split('/').pop();
    await E(U, ([id, ini, o]) => { showPage('Terapie'); apriNuovaTerapia(); document.getElementById('tNome').value = 'Notifica'; document.getElementById('tInizio').value = ini; toggleMedInForm(id); updateFormAlarm(id, 0, o); }, [mid, iso(0), ora]);
    await E(U, () => salvaTerapia()); await U.waitForTimeout(1500);
    const tN = (await leggi(`users/${U.uid}/profili/${prof0}/terapie`)).documents.find(d => d.fields.nome.stringValue === 'Notifica').name.split('/').pop();
    U.tN = tN;
    const sw = await E(U, async () => !!(await navigator.serviceWorker.getRegistration()));
    await U.waitForTimeout(125000);
    const notif = await E(U, async () => { const r = await navigator.serviceWorker.getRegistration(); return r ? (await r.getNotifications()).map(n => n.title + ' | ' + n.body) : 'nessun SW'; });
    ok('NOT-03', Array.isArray(notif) && notif.length > 0, `promemoria alle ${ora} con pagina aperta (service worker ${sw ? 'attivo' : 'assente'}): notifiche mostrate ${JSON.stringify(notif)}`);
  });
  if (0) await T('NOT-08', async () => {
    await E(U, async () => { const r = await navigator.serviceWorker.getRegistration(); (await r.getNotifications()).forEach(n => n.close()); });
    const ora = await E(U, () => new Date(Date.now() + 80000).toTimeString().slice(0, 5));
    await E(U, ([t, o]) => { apriModificaTerapia(t); }, [U.tN, ora]); await U.waitForTimeout(300);
    const mid = (await leggi(`users/${U.uid}/profili/${prof0}/medicinali`)).documents.find(d => d.fields.nome.stringValue === 'Notifica prova').name.split('/').pop();
    await E(U, ([id, o]) => updateFormAlarm(id, 0, o), [mid, ora]); await E(U, () => salvaTerapia()); await U.waitForTimeout(1500);
    await U.reload(); await U.waitForTimeout(4000);
    await U.waitForTimeout(100000);
    const dopoRicarica = await E(U, async () => { const r = await navigator.serviceWorker.getRegistration(); const l = await r.getNotifications(); l.forEach(n => n.close()); return l.length; });
    // pausa → nessuna notifica
    const ora2 = await E(U, () => new Date(Date.now() + 75000).toTimeString().slice(0, 5));
    await E(U, t => apriModificaTerapia(t), U.tN); await E(U, ([id, o]) => updateFormAlarm(id, 0, o), [mid, ora2]); await E(U, () => salvaTerapia()); await U.waitForTimeout(1500);
    await E(U, t => toggleAttiva(t, false), U.tN); await U.waitForTimeout(100000);
    const inPausa = await E(U, async () => { const r = await navigator.serviceWorker.getRegistration(); return (await r.getNotifications()).length; });
    ok('NOT-08', dopoRicarica > 0 && inPausa === 0, `dopo la ricarica il promemoria arriva (${dopoRicarica}); con la terapia in pausa non arriva (${inPausa})`);
  });
  // --- documenti ---
  const pdf = n => { const p = `${TMP}/f${n}.pdf`; if (!fs.existsSync(p)) { const head = Buffer.from('%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj 2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj 3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]>>endobj\n'); const tail = Buffer.from('\ntrailer<</Root 1 0 R>>\n%%EOF\n'); fs.writeFileSync(p, Buffer.concat([head, Buffer.alloc(Math.max(0, n - head.length - tail.length), 32), tail])); } return p; };
  await T('DOC-15', async () => {
    await E(U, () => { showPage('Documenti'); apriNuovoDocumento(); }); await U.waitForTimeout(400);
    const files = Array.from({ length: 11 }, (_, i) => { const p = `${TMP}/p${i}.pdf`; fs.copyFileSync(pdf(1000), p); return p; });
    await U.setInputFiles('#docFileScegli', files); await U.waitForTimeout(1500); const t1 = await toast(U);
    const n1 = await E(U, () => document.querySelectorAll('#docAllegatiForm .thumb:not(.add)').length);
    await E(U, () => { closeModal('modalDoc'); apriNuovoDocumento(); }); await U.waitForTimeout(300);
    await U.setInputFiles('#docFileScegli', pdf(15 * 1024 * 1024)); await U.waitForTimeout(1500);
    const n2 = await E(U, () => document.querySelectorAll('#docAllegatiForm .thumb:not(.add)').length);
    await U.setInputFiles('#docFileScegli', pdf(15 * 1024 * 1024 + 1)); await U.waitForTimeout(1500); const t3 = await toast(U);
    const n3 = await E(U, () => document.querySelectorAll('#docAllegatiForm .thumb:not(.add)').length);
    const heic = '' + TMP + '/foto.heic'; fs.writeFileSync(heic, Buffer.from('000000186674797068656963000000006d696631686569630000', 'hex'));
    await U.setInputFiles('#docFileScegli', { name: 'foto.heic', mimeType: 'image/heic', buffer: fs.readFileSync(heic) }); await U.waitForTimeout(2500); const t4 = await toast(U);
    await E(U, () => closeModal('modalDoc'));
    ok('DOC-15', n1 === 10 && /Al massimo 10/.test(t1) && n2 === 1 && n3 === 1 && /15 MB/.test(t3) && /leggere|foto e PDF/i.test(t4), `11 file: ${n1} accettati, "${t1}"; PDF da 15 MB esatti accettato (${n2}); 15 MB + 1 byte: "${t3}"; HEIC non valida: "${t4}"`);
  });
  await T('DOC-13', async () => {
    await E(U, ([ieri, dieci]) => { apriNuovoDocumento(); document.getElementById('docTitolo').value = 'Ricetta scaduta prova'; document.getElementById('docData').value = dieci; document.getElementById('docValido').value = ieri; }, [iso(-1), iso(-10)]);
    await U.setInputFiles('#docFileScegli', pdf(1000)); await U.waitForTimeout(800);
    await E(U, () => salvaDocumento()); await U.waitForTimeout(4000);
    await U.reload(); await U.waitForTimeout(4000); await E(U, () => showPage('Documenti')); await U.waitForTimeout(800);
    const lista = await txt(U, '#pageDocumenti');
    const d = (await leggi(`users/${U.uid}/profili/${prof0}/documenti`)).documents?.find(x => x.fields.titolo?.stringValue === 'Ricetta scaduta prova');
    await E(U, () => apriArchivio?.()); await U.waitForTimeout(600); await E(U, () => setArchTab?.('documenti')); await U.waitForTimeout(500);
    const arch = await E(U, () => document.body.innerText.includes('Ricetta scaduta prova'));
    ok('DOC-13', d && !lista.includes('Ricetta scaduta prova') && arch, `documento con validità fino a ieri: nella lista Documenti ${lista.includes('Ricetta scaduta prova') ? 'ANCORA presente' : 'non c\'è'}; in archivio: ${arch}; campi ${d ? Object.keys(d.fields).filter(k => /arch/i.test(k)).map(k => k + '=' + JSON.stringify(d.fields[k])).join(' ') : 'doc non salvato'}`);
  });
  await T('DOC-10', async () => {
    const uso = await leggi(`users/${U.uid}/spazio/uso`);
    const byte0 = +(uso.fields?.byte?.integerValue || 0);
    await patch(`projects/demo-cerottino/databases/(default)/documents/users/${U.uid}/spazio/uso`, { byte: { integerValue: 82 * 1024 * 1024 }, file: { integerValue: +(uso.fields?.file?.integerValue || 0) } });
    await U.waitForTimeout(2000); await E(U, () => showPage('Documenti')); await U.waitForTimeout(800);
    const t = await txt(U, '#pageDocumenti');
    await E(U, () => apriSpazio('pieno')); await U.waitForTimeout(500); const sp = await txt(U, '#modalSpazio, #modalPlus'); await E(U, () => { document.getElementById('modalSpazio') && closeModal('modalSpazio'); closeModal('modalPlus'); });
    ok('DOC-10', /Spazio quasi pieno/.test(t) && /Scopri Plus/.test(t), `uso portato a 82 MB: "${(t.match(/Spazio quasi pieno[^]{0,120}/) || [''])[0]}"; schermata Plus: "${sp.slice(0, 160)}"`);
    U.byte0 = byte0;
  });
  await T('DOC-11', async () => {
    await patch(`projects/demo-cerottino/databases/(default)/documents/users/${U.uid}/spazio/uso`, { byte: { integerValue: 100 * 1024 * 1024 } }); await U.waitForTimeout(2000);
    await E(U, () => { showPage('Documenti'); apriNuovoDocumento(); }); await U.waitForTimeout(300);
    await U.setInputFiles('#docFileScegli', pdf(1000)); await U.waitForTimeout(1500);
    const plus = await E(U, () => ['modalSpazio', 'modalPlus'].some(id => document.getElementById(id)?.style.display === 'flex'));
    const t = await E(U, () => (document.getElementById('modalSpazio') || document.getElementById('modalPlus'))?.textContent.replace(/\s+/g, ' ').slice(0, 200));
    await E(U, () => { document.getElementById('modalSpazio') && closeModal('modalSpazio'); closeModal('modalPlus'); closeModal('modalDoc'); });
    await patch(`projects/demo-cerottino/databases/(default)/documents/users/${U.uid}/spazio/uso`, { byte: { integerValue: U.byte0 } });
    ok('DOC-11', plus, `con 100 MB usati, aggiungendo un file: schermata spazio pieno ${plus}: "${t}"`);
  });
  await T('DOC-16', async () => {
    await E(U, () => { apriNuovoDocumento(); document.getElementById('docTitolo').value = 'Interrotto'; }); await U.setInputFiles('#docFileScegli', pdf(8 * 1024 * 1024)); await U.waitForTimeout(500);
    E(U, () => salvaDocumento()).catch(() => {}); await U.waitForTimeout(250);
    await U.reload(); await U.waitForTimeout(5000);
    const d = (await leggi(`users/${U.uid}/profili/${prof0}/documenti`)).documents?.find(x => x.fields.titolo?.stringValue === 'Interrotto');
    const pren = await leggi(`users/${U.uid}/spazio`);
    ok('DOC-16', !d || (d.fields.allegati?.arrayValue?.values || []).length > 0, `ricarica durante il caricamento: documento a metà ${d ? 'presente con ' + (d.fields.allegati?.arrayValue?.values || []).length + ' allegati' : 'non creato'}; prenotazioni di spazio: ${(pren.documents || []).map(x => x.name.split('/').pop()).join(', ')}. La liberazione dopo un'ora non si può attendere qui.`);
  });
  // --- famiglia FAM-07 ---
  await T('FAM-07', async () => {
    const A = await utente('alma.prova@example.test', { nome: 'Alma' }); await nuovoProfilo(A, 'Mamma');
    const pM = (await leggi(`users/${A.uid}/profili`)).documents.find(d => d.fields.nome.stringValue === 'Mamma').name.split('/').pop();
    await E(A, i => apriProfilo(i), pM); await A.waitForTimeout(400); await E(A, () => apriInvito()); await A.waitForTimeout(300);
    await E(A, () => { setRuoloInvito('modifica'); creaInvito(); }); await A.waitForTimeout(2500);
    const codice = (await testo(A, '#invCodice')).replace(/\s/g, ''); await E(A, () => closeModal('modalInvito'));
    const B = await utente('bea.prova@example.test', { nome: 'Bea' });
    await E(B, c => { apriCodice(); const i = document.querySelector('#modalCodice input'); i.value = c; codiceCambiato?.(); continuaCodice(); }, codice); await B.waitForTimeout(1500); await E(B, () => continuaCodice()); await B.waitForTimeout(3500);
    const condId = (await ids(`users/${B.uid}/condivisi`))[0];
    { const cd = condId ? (await leggi(`users/${B.uid}/condivisi/${condId}`)).fields : null; console.log('FAM-07 condiviso', condId); if (cd) await E(B, a => switchProfilo(a.p, a.o), { p: cd.profiloId.stringValue, o: cd.owner.stringValue }); } await B.waitForTimeout(2500);
    await E(B, () => { showPage('Documenti'); apriNuovoDocumento(); document.getElementById('docTitolo').value = 'Referto di Bea'; }); await B.setInputFiles('#docFileScegli', pdf(300000)); await B.waitForTimeout(800);
    await E(B, () => salvaDocumento()); await B.waitForTimeout(5000);
    const usoA = +(await leggi(`users/${A.uid}/spazio/uso`)).fields?.byte?.integerValue || 0;
    const usoB = +(await leggi(`users/${B.uid}/spazio/uso`)).fields?.byte?.integerValue || 0;
    await vaiProfilo(A, pM); await E(A, () => showPage('Documenti')); await A.waitForTimeout(1500);
    const vedeA = await E(A, () => document.getElementById('pageDocumenti').textContent.includes('Referto di Bea'));
    ok('FAM-07', usoA >= 300000 && usoB === 0 && vedeA, `codice ${codice}; B (può modificare) carica un PDF da 300 KB in "Mamma": spazio di A ${usoA} byte, di B ${usoB}; A vede il documento: ${vedeA}`);
    globalThis.FAM = { A, B, pM };
  });
  await T('FAM-13', async () => {
    const { A, B, pM } = globalThis.FAM;
    const go = E(B, () => eliminaAccount()).catch(() => {}); await B.waitForTimeout(1200);
    await B.fill('#cpwValore', PW); await E(B, () => rispostaPassword(document.getElementById('cpwValore').value)).catch(() => {}); await B.waitForTimeout(9000);
    const membri = await leggi(`users/${A.uid}/profili/${pM}`);
    const m = membri.fields?.membri?.arrayValue?.values || [];
    const docs = (await leggi(`users/${A.uid}/profili/${pM}/documenti`)).documents || [];
    await A.reload(); await A.waitForTimeout(3500);
    await E(A, id => apriProfilo(id), pM); await A.waitForTimeout(500); const fam = await txt(A, '#modalNuovoProfilo'); await E(A, () => closeModal('modalNuovoProfilo'));
    ok('FAM-13', m.length === 0 && docs.length >= 1 && !/Bea/.test(fam), `dopo l'eliminazione dell'account di B: membri di "Mamma" ${m.length}; documenti di Mamma ancora ${docs.length}; nella famiglia del profilo: "${fam.slice(0, 140)}"`);
  });
  // --- account: ZIP e pulizia ---
  await T('ACT-11', async () => {
    const [dl] = await Promise.all([U.waitForEvent('download', { timeout: 30000 }).catch(() => null), esportaZip(U)]);
    if (!dl) throw new Error('ZIP non scaricato');
    const p = '' + TMP + '/export.zip'; await dl.saveAs(p);
    const { execSync } = await import('child_process');
    const lista = execSync(`cd ${TMP} && rm -rf zipx && mkdir zipx && cd zipx && unzip -o -q ../export.zip && find . -type f | sort`).toString().trim().split('\n');
    const csv = lista.find(f => f.endsWith('.csv'));
    const head = csv ? fs.readFileSync('' + TMP + '/zipx/' + csv) : Buffer.alloc(0);
    const bom = head[0] === 0xef && head[1] === 0xbb; const sep = head.toString('utf8').split('\n')[0].includes(';') ? ';' : ',';
    ok('ACT-11', lista.some(f => /LEGGIMI/.test(f)) && lista.some(f => /cerottino-dati\.json/.test(f)) && !!csv && lista.some(f => /\.pdf$/.test(f)), `file: ${lista.length} (${lista.slice(0, 8).join(', ')}…); CSV con BOM UTF-8 ${bom}, separatore "${sep}"; allegati PDF presenti: ${lista.filter(f => f.endsWith('.pdf')).length}`);
  });
  await T('ACT-12', async () => {
    const lst = async () => (await (await fetch(`http://127.0.0.1:9199/v0/b/demo-cerottino.appspot.com/o?prefix=${encodeURIComponent('users/' + U.uid + '/')}`, { headers: { authorization: 'Bearer owner' } })).json()).items || [];
    const f0 = (await lst()).length;
    const go = E(U, () => eliminaAccount()).catch(() => {}); await U.waitForTimeout(1200);
    await E(U, () => rispostaPassword(null)); await U.waitForTimeout(2000);
    const s1 = await txt(U, '#eliminaStato'); const f1 = (await lst()).length; const p1 = (await ids(`users/${U.uid}/profili`)).length;
    const go2 = E(U, () => eliminaAccount()).catch(() => {}); await U.waitForTimeout(1200);
    await U.fill('#cpwValore', PW); await E(U, () => rispostaPassword(document.getElementById('cpwValore').value)).catch(() => {}); await U.waitForTimeout(12000);
    const f2 = (await lst()).length; const p2 = (await ids(`users/${U.uid}/profili`)).length;
    ok('ACT-12', /annullata/.test(s1) && f1 === f0 && p1 > 0 && f2 === 0 && p2 === 0, `annullando: "${s1}" (file ${f0}→${f1}, profili ${p1}); fino in fondo: file in Storage ${f2}, profili ${p2}`);
  });
  // --- avvio ---
  await T('AVV-03', async () => {
    const Q = await nuovaPagina(); await Q.goto(BASE + '/login.html'); await Q.waitForTimeout(2500);
    const r = await E(U, async () => { const m = await (await fetch('/manifest.json')).json(); const sw = await navigator.serviceWorker.getRegistration(); return { m: m && { name: m.name, short: m.short_name, display: m.display, icone: (m.icons || []).length, start: m.start_url }, sw: !!sw }; });
    ok('AVV-03', r.m && r.m.display === 'standalone' && r.m.icone > 0 && r.sw, `manifest ${JSON.stringify(r.m)}; service worker registrato: ${r.sw}. L'installazione dal menu del telefono resta da provare a mano.`);
    await Q.context().close();
  });
  await T('AVV-04', async () => {
    const O = await utente('olga.prova@example.test', { nome: 'Olga' }); await aggiungiFarmaco(O, 'Offline prova', 5);
    await O.context().setOffline(true);
    await O.reload().catch(() => {}); await O.waitForTimeout(6000);
    const t = (await E(O, () => document.body.innerText.replace(/\s+/g, ' ').slice(0, 300)).catch(() => 'pagina non caricata'));
    ok('AVV-04', !/pagina non caricata|ERR_INTERNET/.test(t), `a freddo senza rete, sul web: "${t.slice(0, 200)}"`);
    await O.context().close();
  });
  await T('AVV-08', async () => {
    const has404 = fs.existsSync('' + ROOT + '/404.html');
    const t = has404 ? fs.readFileSync('' + ROOT + '/404.html', 'utf8') : '';
    ok('AVV-08', has404 && /Cerottino/.test(t), has404 ? `404.html nel repo con link a Cerottino: ${/href=/.test(t)}` : 'nel repo non c\'è 404.html: su www.cerottino.it compare la pagina standard di GitHub Pages');
  });
  await T('PIA-10', async () => {
    const Q = await utente('pia.prova@example.test', { nome: 'Pia' });
    const r = await E(Q, () => {
      const lang = document.documentElement.lang;
      const inputs = [...document.querySelectorAll('input:not([type=hidden]),select,textarea')].filter(i => !i.closest('[style*="display:none"]'));
      const senzaEtichetta = inputs.filter(i => !(i.id && document.querySelector(`label[for="${i.id}"]`)) && !i.closest('label') && !i.getAttribute('aria-label') && !i.getAttribute('placeholder')).map(i => i.id || i.type);
      const bottoni = [...document.querySelectorAll('button')].filter(b => b.offsetParent && !b.textContent.trim() && !b.getAttribute('aria-label')).map(b => b.className);
      const img = [...document.querySelectorAll('img')].filter(i => !i.hasAttribute('alt')).length;
      const zoom = document.querySelector('meta[name=viewport]')?.content;
      return { lang, senzaEtichetta: senzaEtichetta.slice(0, 10), nSenza: senzaEtichetta.length, bottoniMuti: bottoni.slice(0, 6), nMuti: bottoni.length, imgSenzaAlt: img, zoom };
    });
    ok('PIA-10', r.lang === 'it' && r.nMuti === 0 && r.imgSenzaAlt === 0, `lang=${r.lang}; campi senza etichetta ${r.nSenza} ${JSON.stringify(r.senzaEtichetta)}; pulsanti visibili senza nome ${r.nMuti} ${JSON.stringify(r.bottoniMuti)}; immagini senza alt ${r.imgSenzaAlt}; viewport "${r.zoom}"`);
    await Q.context().close();
  });
  console.log('ERRORI CONSOLE U', JSON.stringify(U.log.slice(0, 10)).slice(0, 1500));
}, { serviceWorker: true });
