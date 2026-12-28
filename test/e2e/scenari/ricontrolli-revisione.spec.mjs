// Scenario portato dal banco di prova usato per il test plan: Ricontrolli dopo la revisione indipendente, main a728ee9.
import { pdfProva, esportaZip, FILE, scenario, T, ok, RIS, browser, utente, E, toast, testo, aggiungiFarmaco, nuovoProfilo, vaiProfilo, nuovaPagina, leggi, ids, BASE, PW, oob, link, reset, fsx, fs, execSync, TMP, ROOT, expect } from './compat.mjs';

scenario('ricontrolli-revisione [ARM-24] [BIS-10] [FAM-13] [FAM-14] [IMP-01] [IMP-08] [NOT-08] [SCA-02] [SCA-07] [SCA-15]', async () => {
  const txt = (p, sel) => E(p, s => (document.querySelector(s)?.textContent || '').replace(/\s+/g, ' ').trim(), sel);
  const iso = d => new Date(Date.now() - new Date().getTimezoneOffset() * 60000 + d * 864e5).toISOString().slice(0, 10);
  const pdf = n => { const p = `${TMP}/f${n}.pdf`; if (!fs.existsSync(p)) { const head = Buffer.from('%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj 2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj 3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]>>endobj\n'); const tail = Buffer.from('\ntrailer<</Root 1 0 R>>\n%%EOF\n'); fs.writeFileSync(p, Buffer.concat([head, Buffer.alloc(Math.max(0, n - head.length - tail.length), 32), tail])); } return p; };
  const val = v => v == null ? v : 'stringValue' in v ? v.stringValue : 'integerValue' in v ? +v.integerValue : 'doubleValue' in v ? v.doubleValue : 'nullValue' in v ? null : 'booleanValue' in v ? v.booleanValue : 'arrayValue' in v ? (v.arrayValue.values || []).map(val) : 'mapValue' in v ? Object.fromEntries(Object.entries(v.mapValue.fields || {}).map(([k, x]) => [k, val(x)])) : v;
  const medId = async (p, prof, nome) => (await leggi(`users/${p.uid}/profili/${prof}/medicinali`)).documents.find(d => d.fields.nome.stringValue === nome).name.split('/').pop();
  const terId = async (p, prof, nome) => (await leggi(`users/${p.uid}/profili/${prof}/terapie`)).documents.find(d => d.fields.nome.stringValue === nome).name.split('/').pop();

  // ---------- NOT-08 corretto + uscita ----------
  const U = await utente('ugo4.prova@example.test', { nome: 'Ugo' });
  const pU = (await ids(`users/${U.uid}/profili`))[0];
  await T('NOT-08', async () => {
    await aggiungiFarmaco(U, 'Notifica prova', 10); const mid = await medId(U, pU, 'Notifica prova');
    await E(U, ([id, ini]) => { showPage('Terapie'); apriNuovaTerapia(); document.getElementById('tNome').value = 'Notifica'; document.getElementById('tInizio').value = ini; toggleMedInForm(id); updateFormAlarm(id, 0, '23:59'); }, [mid, iso(0)]);
    await E(U, () => salvaTerapia()); await U.waitForTimeout(3000);
    const tN = await terId(U, pU, 'Notifica');
    const sw = U.context().serviceWorkers()[0];
    const c = async () => { await U.waitForTimeout(4000); return sw.evaluate(() => timers.length); };
    const t0 = await c(); await U.reload(); await U.waitForTimeout(3000); const t1 = await c();
    await E(U, t => toggleAttiva(t, true), tN); const t2 = await c();   // attiva → pausa
    await E(U, t => toggleAttiva(t, false), tN); const t3 = await c();  // pausa → attiva
    await E(U, () => { chiediEsci(); }); await U.waitForTimeout(300); await E(U, () => confermaEsci()); await U.waitForTimeout(4000);
    const sw2 = U.context().serviceWorkers()[0]; const t4 = await sw2.evaluate(() => timers.length);
    ok('NOT-08', t0 === 1 && t1 === 1 && t2 === 0 && t3 === 1 && t4 === 0, `timer dei promemoria nel service worker: salvata ${t0}, dopo la ricarica ${t1}, in pausa ${t2}, ripresa ${t3}, dopo Esci ${t4}. Primo giro (BUG-44) era un errore dello script: toggleAttiva vuole lo stato attuale.`);
  });
  // ---------- A scalare con PR 53 ----------
  const S = await utente('sara2.prova@example.test', { nome: 'Sara' });
  const pS = (await ids(`users/${S.uid}/profili`))[0];
  await T('SCA-02', async () => {
    await aggiungiFarmaco(S, 'Cortisone prova', 40); const M = await medId(S, pS, 'Cortisone prova');
    await E(S, ([id, ini]) => { showPage('Terapie'); apriNuovaTerapia(); document.getElementById('tNome').value = 'Scalare'; document.getElementById('tInizio').value = ini; toggleMedInForm(id); updateFormField(id, 'qxDose', 2); setScalareForm(id, true); }, [M, iso(-6)]);
    await S.click('#tMedDetails button:has-text("Aggiungi orario")'); await S.waitForTimeout(150);
    const orari = await E(S, () => [...document.querySelectorAll('#tMedDetails input[type=time]')].map(i => i.value));
    const ins = await S.$$('#tMedDetails input[type=time]'); await ins[1].fill('20:00'); await ins[1].dispatchEvent('change'); await S.waitForTimeout(200);
    const chips = await E(S, () => [...document.querySelectorAll('#tMedDetails .group')].map(g => [...g.querySelectorAll('.chip')].map(c => c.textContent + (c.classList.contains('active') ? '*' : '')).join(' ')));
    await E(S, id => toggleOrarioFase(id, 1, '20:00'), M); await S.waitForTimeout(150);
    await E(S, () => salvaTerapia()); await S.waitForTimeout(2000);
    const t = val((await leggi(`users/${S.uid}/profili/${pS}/terapie`)).documents[0].fields.medicinali)[0];
    S.tid = await terId(S, pS, 'Scalare'); S.M = M;
    ok('SCA-02', chips.every(x => /08:00\*/.test(x) && /20:00\*/.test(x)) && JSON.stringify(t.fasi.map(f => f.orari)) === '[["08:00","20:00"],["08:00"]]', `con "A scalare" già acceso, con l'orario iniziale e un "Aggiungi orario": ${JSON.stringify(orari)}; dopo aver cambiato il secondo in 20:00 i chip delle fasi sono ${JSON.stringify(chips)}; salvato ${JSON.stringify(t.fasi.map(f => f.orari))} (BUG-42 corretto in PR 53)`);
  });
  await T('SCA-07', async () => {
    const f0 = val((await leggi(`users/${S.uid}/profili/${pS}/terapie/${S.tid}`)).fields.fine);
    await E(S, t => apriModificaTerapia(t), S.tid); await S.waitForTimeout(400);
    await E(S, id => aggiungiFase(id), S.M); await S.waitForTimeout(200);
    await E(S, () => salvaTerapia()); await S.waitForTimeout(2000);
    const f1 = val((await leggi(`users/${S.uid}/profili/${pS}/terapie/${S.tid}`)).fields.fine);
    // fine scritta a mano: resta
    await E(S, t => apriModificaTerapia(t), S.tid); await S.waitForTimeout(300);
    await E(S, d => { document.getElementById('tFine').value = d; }, iso(20)); await E(S, () => salvaTerapia()); await S.waitForTimeout(1500);
    await E(S, t => apriModificaTerapia(t), S.tid); await S.waitForTimeout(300); await E(S, id => togliFase(id, 2), S.M); await E(S, () => salvaTerapia()); await S.waitForTimeout(1500);
    const f2 = val((await leggi(`users/${S.uid}/profili/${pS}/terapie/${S.tid}`)).fields.fine);
    ok('SCA-07', f0 === iso(3) && f1 === iso(8) && f2 === iso(20), `fine calcolata ${f0}; aggiunta una fase da 5 giorni → ${f1} (attesa ${iso(8)}); fine scritta a mano ${iso(20)} resta dopo aver tolto una fase: ${f2} (BUG-43 corretto in PR 53)`);
  });
  await T('SCA-15', async () => {
    // pausa: le fasi non si spostano
    await E(S, t => toggleAttiva(t, true), S.tid); await S.waitForTimeout(1500);
    const p = val((await leggi(`users/${S.uid}/profili/${pS}/terapie/${S.tid}`)).fields);
    const pause = [{ dal: iso(-3), al: iso(-1) }];
    await fetch(`http://127.0.0.1:8080/v1/projects/demo-cerottino/databases/(default)/documents/users/${S.uid}/profili/${pS}/terapie/${S.tid}?updateMask.fieldPaths=pause&updateMask.fieldPaths=attiva&updateMask.fieldPaths=pausaDal`, { method: 'PATCH', headers: { authorization: 'Bearer owner', 'content-type': 'application/json' }, body: JSON.stringify({ fields: { attiva: { booleanValue: true }, pausaDal: { nullValue: null }, pause: { arrayValue: { values: pause.map(x => ({ mapValue: { fields: { dal: { stringValue: x.dal }, al: { stringValue: x.al } } } })) } } } }) });
    await S.waitForTimeout(2000); await E(S, () => showPage('Terapie')); await S.waitForTimeout(1500);
    const card = await E(S, () => (document.getElementById('pageTerapie').textContent.match(/A scalare.{0,140}/) || [''])[0]);
    ok('SCA-15', /oggi fase 2 di \d, giorno 2 di 5/.test(card), `dopo una pausa di 3 giorni nel passato la scheda dice "${card}" (le fasi contano dall'inizio, non si spostano)`);
  });
  // ---------- ARM-24 animale + farmaco umano ----------
  await T('ARM-24', async () => {
    await nuovoProfilo(S, 'Fido'); const aId = (await leggi(`users/${S.uid}/profili`)).documents.find(d => d.fields.nome.stringValue === 'Fido').name.split('/').pop();
    await E(S, id => { apriProfilo(id); setTipoProfilo('animale'); setSpecie('Cane'); salvaProfiloNuovo(); }, aId); await S.waitForTimeout(1500); await vaiProfilo(S, aId);
    const scegli = async q => { const r = await E(S, async q => { apriAggiungi(); document.getElementById('aifaQ').value = q; cercaAifa(); await new Promise(r => setTimeout(r, 2500)); return document.getElementById('aifaRisultati').innerText.replace(/\s+/g, ' '); }, q);
      await E(S, () => { const b = [...document.querySelectorAll('#aifaRisultati button.row')].find(b => !/veterinario/i.test(b.textContent)); b?.click(); }); await S.waitForTimeout(900);
      await E(S, () => document.querySelector('#aifaRisultati button.row:not(:first-child)')?.click()); await S.waitForTimeout(1500);
      const m = await E(S, () => document.getElementById('modalMed').innerText.replace(/\s+/g, ' ')); await E(S, () => closeModal('modalMed')); return { r, m }; };
    const a = await scegli('tachipirina');
    await vaiProfilo(S, pS);
    const b = await E(S, async () => { apriAggiungi(); document.getElementById('aifaQ').value = 'frontline'; cercaAifa(); await new Promise(r => setTimeout(r, 2500)); return document.getElementById('aifaRisultati').innerText.replace(/\s+/g, ' '); });
    await E(S, () => document.querySelector('#aifaRisultati button.row')?.click()); await S.waitForTimeout(900);
    await E(S, () => document.querySelector('#aifaRisultati button.row:not(:first-child)')?.click()); await S.waitForTimeout(1500);
    const bm = await E(S, () => document.getElementById('modalMed').innerText.replace(/\s+/g, ' ')); await E(S, () => closeModal('modalMed'));
    const avvA = (a.m.match(/[^.]*(?:uso umano|per persone|non è un farmaco veterinario|profilo Persona)[^.]*/i) || [''])[0];
    const avvB = (bm.match(/È un farmaco veterinario[^.]*/) || [''])[0];
    ok('ARM-24', !!avvA && !!avvB, `persona + Frontline: "${avvB}"; animale + Tachipirina: ${avvA ? '"' + avvA + '"' : 'NESSUN avviso (modulo: "' + a.m.slice(0, 140) + '")'}`);
  });
  // ---------- BIS-10 / BIS-03 su main nuova ----------
  await T('BIS-10', async () => {
    await aggiungiFarmaco(S, 'Antidolorifico prova', 2); const M = await medId(S, pS, 'Antidolorifico prova');
    await E(S, ([id, ini]) => { showPage('Terapie'); apriNuovaTerapia(); document.getElementById('tNome').value = 'Dolore'; document.getElementById('tInizio').value = ini; toggleMedInForm(id); setBisognoForm(id, true); }, [M, iso(0)]);
    await S.waitForTimeout(300);
    const ins = await S.$$('#tMedDetails input'); await ins[0].fill('2'); await ins[0].dispatchEvent('change'); await ins[1].fill('1'); await ins[1].dispatchEvent('change');
    await E(S, () => salvaTerapia()); await S.waitForTimeout(1800);
    await E(S, () => showPage('Armadietto')); await S.waitForTimeout(600);
    const n = await E(S, () => document.getElementById('cntScorte').textContent);
    const riga = await E(S, () => [...document.querySelectorAll('#pageArmadietto .row, #pageArmadietto [onclick^="apriDettaglio"]')].map(e => e.textContent.replace(/\s+/g, ' ')).find(t => t.includes('Antidolorifico prova')) || '');
    ok('BIS-10', /\d/.test(n) && /finendo|finito|basse|scorte/i.test(riga), `al bisogno con massimo 2 al giorno e 2 compresse: filtro "Scorte basse" ${n}; riga "${riga.slice(0, 120)}"`);
    S.Mb = M; S.tb = await terId(S, pS, 'Dolore');
  });
  // ---------- FAM-14 prese contemporanee + FAM-13 + IMP-08 ----------
  const A = await utente('alma3.prova@example.test', { nome: 'Alma' });
  await nuovoProfilo(A, 'Mamma'); const pM = (await leggi(`users/${A.uid}/profili`)).documents.find(d => d.fields.nome.stringValue === 'Mamma').name.split('/').pop();
  await vaiProfilo(A, pM); await aggiungiFarmaco(A, 'Gocce prova', 30); const MA = await medId(A, pM, 'Gocce prova');
  await E(A, ([id, ini]) => { showPage('Terapie'); apriNuovaTerapia(); document.getElementById('tNome').value = 'Al bisogno mamma'; document.getElementById('tInizio').value = ini; toggleMedInForm(id); setBisognoForm(id, true); }, [MA, iso(0)]);
  await A.waitForTimeout(300); await E(A, () => salvaTerapia()); await A.waitForTimeout(1800);
  const tA = await terId(A, pM, 'Al bisogno mamma');
  await E(A, id => apriProfilo(id), pM); await A.waitForTimeout(400); await E(A, () => apriInvito()); await A.waitForTimeout(300); await E(A, () => creaInvito()); await A.waitForTimeout(1800);
  const codice = (await testo(A, '#invCodice')).replace(/\s/g, ''); await E(A, () => { closeModal('modalInvito'); closeModal('modalNuovoProfilo'); });
  const B = await utente('bea3.prova@example.test', { nome: 'Bea' });
  await E(B, () => apriCodice()); await B.waitForTimeout(300); await B.fill('#codInput', codice); await E(B, () => continuaCodice()); await B.waitForTimeout(1200); await E(B, () => continuaCodice()); await B.waitForTimeout(3500);
  await T('FAM-14', async () => {
    await E(B, () => showPage('Terapie')); await A.waitForTimeout(500);
    await Promise.all([E(A, ([t, m]) => apriBisogno(t, m), [tA, MA]), E(B, ([t, m]) => apriBisogno(t, m), [tA, MA])]); await A.waitForTimeout(500);
    await Promise.all([E(A, () => salvaBisogno()), E(B, () => salvaBisogno())]); await A.waitForTimeout(3000);
    const bis = val((await leggi(`users/${A.uid}/profili/${pM}/terapie/${tA}`)).fields.bisogno || { mapValue: {} });
    const n = Object.values(bis || {}).flat().length;
    ok('FAM-14', n === 2, `A e B toccano "Segna come preso adesso" nello stesso momento sullo stesso farmaco: prese salvate ${n} (attese 2)`);
  });
  await T('IMP-08', async () => {
    const [dl] = await Promise.all([A.waitForEvent('download', { timeout: 30000 }), esportaZip(A)]);
    await dl.saveAs('' + TMP + '/fam.zip');
    A.dialogs.length = 0; await A.setInputFiles('#fileImport', '' + TMP + '/fam.zip'); await A.waitForTimeout(9000);
    const profs = (await leggi(`users/${A.uid}/profili`)).documents.filter(d => d.fields.nome.stringValue === 'Mamma');
    const copia = profs.find(d => d.name.split('/').pop() !== pM);
    const membri = copia ? val(copia.fields.membri || { mapValue: {} }) : null;
    let letto = 'n/d';
    if (copia) letto = await E(B, async path => { const { db } = await import('./firebase-init.js'); const f = await import('/lib/firebase/firebase-firestore.js'); try { const s = await f.getDoc(f.doc(db, path)); return s.exists() ? 'LETTO: ' + s.data().nome : 'non esiste'; } catch (e) { return e.code; } }, copia.name.split('/documents/')[1]);
    ok('IMP-08', copia && Object.keys(membri || {}).length === 0 && letto === 'permission-denied', `copia importata di "Mamma" (condivisa con B): membri nella copia ${JSON.stringify(membri)}; B prova a leggerla: ${letto}; avvisi ${JSON.stringify(A.dialogs.map(d => d.slice(0, 60)))}`);
  });
  await T('FAM-13', async () => {
    const m0 = Object.keys(val((await leggi(`users/${A.uid}/profili/${pM}`)).fields.membri || { mapValue: {} }) || {}).length;
    E(B, () => eliminaAccount()).catch(() => {}); await B.waitForTimeout(1200);
    await B.fill('#cpwValore', PW); await E(B, () => rispostaPassword(document.getElementById('cpwValore').value)).catch(() => {}); await B.waitForTimeout(9000);
    const m1 = Object.keys(val((await leggi(`users/${A.uid}/profili/${pM}`)).fields.membri || { mapValue: {} }) || {}).length;
    const coll = (await ids(`users/${A.uid}/membri`)).length;
    const meds = (await ids(`users/${A.uid}/profili/${pM}/medicinali`)).length;
    await A.reload(); await A.waitForTimeout(3500); await E(A, id => apriProfilo(id), pM); await A.waitForTimeout(500); const fam = await txt(A, '#modalNuovoProfilo'); await E(A, () => closeModal('modalNuovoProfilo'));
    ok('FAM-13', m0 === 1 && m1 === 0 && coll === 0 && meds >= 1 && !/Bea/.test(fam), `membri di "Mamma": prima ${m0}, dopo l'eliminazione dell'account di B ${m1}; users/A/membri ${coll}; farmaci di Mamma ancora ${meds}; sezione famiglia senza Bea: ${!/Bea/.test(fam)}`);
  });
  // ---------- IMP-01 con un documento ----------
  await T('IMP-01', async () => {
    const Z = await utente('zoe.prova@example.test', { nome: 'Zoe' }); const pZ = (await ids(`users/${Z.uid}/profili`))[0];
    await aggiungiFarmaco(Z, 'Da importare', 7);
    await E(Z, () => { showPage('Documenti'); apriNuovoDocumento(); document.getElementById('docTitolo').value = 'Referto da importare'; }); await Z.setInputFiles('#docFileScegli', pdf(5000)); await Z.waitForTimeout(800); await E(Z, () => salvaDocumento()); await Z.waitForTimeout(4000);
    const [dl] = await Promise.all([Z.waitForEvent('download', { timeout: 30000 }), esportaZip(Z)]); await dl.saveAs('' + TMP + '/zoe.zip');
    const Y = await utente('yuri.prova@example.test', { nome: 'Yuri' });
    Y.dialogs.length = 0; await Y.setInputFiles('#fileImport', '' + TMP + '/zoe.zip'); await Y.waitForTimeout(25000);
    const pY = (await ids(`users/${Y.uid}/profili`))[0];
    const meds = (await leggi(`users/${Y.uid}/profili/${pY}/medicinali`)).documents?.map(d => d.fields.nome.stringValue) || [];
    const docs = (await leggi(`users/${Y.uid}/profili/${pY}/documenti`)).documents || [];
    const all = docs[0] ? val(docs[0].fields.allegati) : [];
    const f = await (await fetch(`http://127.0.0.1:9199/v0/b/demo-cerottino.appspot.com/o?prefix=${encodeURIComponent('users/' + Y.uid + '/')}`, { headers: { authorization: 'Bearer owner' } })).json();
    const uso = val((await leggi(`users/${Y.uid}/spazio/uso`)).fields?.byte);
    ok('IMP-01', meds.includes('Da importare') && docs.length === 1 && all.length === 1 && (f.items || []).length === 1 && uso >= 5000, `riepilogo "${(Y.dialogs[0] || '').replace(/\n+/g, ' ').slice(0, 150)}"; importati: farmaci ${JSON.stringify(meds)}, documenti ${docs.length} con ${all.length} allegato, file in Storage ${(f.items || []).length}, spazio usato ${uso} byte`);
  });
}, { serviceWorker: true });
