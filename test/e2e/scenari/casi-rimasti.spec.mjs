// Scenario portato dal banco di prova usato per il test plan: Casi rimasti: SCA-16, SCA-17, FAM-15, IMP-09 su main ca8e3e4.
import { pdfProva, esportaZip, FILE, scenario, T, ok, RIS, browser, utente, E, toast, testo, aggiungiFarmaco, nuovoProfilo, vaiProfilo, nuovaPagina, leggi, ids, BASE, PW, oob, link, reset, fsx, fs, execSync, TMP, ROOT, expect } from './compat.mjs';

scenario('casi-rimasti [FAM-15] [IMP-09] [SCA-16] [SCA-17]', async () => {
  const iso = d => new Date(Date.now() - new Date().getTimezoneOffset() * 60000 + d * 864e5).toISOString().slice(0, 10);
  const S = await utente('sofia.prova@example.test', { nome: 'Sofia' });
  await aggiungiFarmaco(S, 'Scalare prova', 40); await aggiungiFarmaco(S, 'Fisso prova', 40);
  const prof = (await ids(`users/${S.uid}/profili`))[0];
  const md = (await leggi(`users/${S.uid}/profili/${prof}/medicinali`)).documents;
  const MID = n => md.find(d => d.fields.nome.stringValue === n).name.split('/').pop();
  const nuova = async (nome, meds, cronica) => {
    await E(S, () => { showPage('Terapie'); apriNuovaTerapia(); }); await S.waitForTimeout(400);
    await E(S, ([n, ms, ini, cr]) => { document.getElementById('tNome').value = n;
      if (cr) { document.getElementById('tCronica').checked = true; toggleCronica(); document.getElementById('tInizioCronica').value = ini; } else document.getElementById('tInizio').value = ini;
      ms.forEach(m => toggleMedInForm(m)); }, [nome, meds, iso(0), cronica]); await S.waitForTimeout(300);
  };
  const terDi = async n => ((await leggi(`users/${S.uid}/profili/${prof}/terapie`)).documents || []).find(d => d.fields.nome?.stringValue === n);
  await T('SCA-16', async () => {
    await nuova('Fase vuota', [MID('Scalare prova')], false);
    await E(S, id => { setScalareForm(id, true); addFormAlarm(id); }, MID('Scalare prova')); await S.waitForTimeout(300);
    const orari = (await testo(S, '#tMedDetails')).match(/\b\d\d:\d\d\b/g).filter((x, i, a) => a.indexOf(x) === i);
    for (const o of orari) await E(S, ([id, o]) => toggleOrarioFase(id, 1, o), [MID('Scalare prova'), o]);
    await S.waitForTimeout(200);
    await E(S, () => salvaTerapia()); const t = await toast(S); await S.waitForTimeout(1200);
    const salvata = !!(await terDi('Fase vuota'));
    await E(S, () => closeModal('modalTerapia'));
    ok('SCA-16', /almeno un orario/.test(t) && !salvata, `fase 2 senza orari (spenti ${orari.join(', ')}): toast "${t}"; terapia salvata: ${salvata}`);
  });
  await T('SCA-17', async () => {
    await nuova('Mista', [MID('Scalare prova'), MID('Fisso prova')], true);
    await E(S, id => { setScalareForm(id, true); addFormAlarm(id); }, MID('Scalare prova'));
    await E(S, id => addFormAlarm(id), MID('Fisso prova')); await S.waitForTimeout(300);
    await E(S, () => salvaTerapia()); await S.waitForTimeout(2000);
    const t = await terDi('Mista'); const fine = t?.fields.fine;
    const fineV = fine ? (fine.stringValue ?? (fine.nullValue === null ? null : JSON.stringify(fine))) : undefined;
    const pag = (await testo(S, '#pageTerapie')).replace(/\s+/g, ' ');
    const r = (pag.match(/Mista.{0,260}/) || [''])[0];
    ok('SCA-17', !!t && !fineV, `terapia mista salvata: ${!!t}; fine: ${JSON.stringify(fineV)} (attesa nessuna); scheda "${r}"`);
  });
  await T('IMP-09', async () => {
    await E(S, () => showPage('Account')).catch(() => {}); await S.waitForTimeout(300);
    const prima = (await ids(`users/${S.uid}/profili`)).length;
    S.dialogs.length = 0; await S.setInputFiles('#fileImport', FILE + '/senza-json.zip'); await S.waitForTimeout(2500);
    const a = (S.dialogs[0] || '') + ' ' + await testo(S, '#importaStato');
    S.dialogs.length = 0; await S.setInputFiles('#fileImport', FILE + '/futura.zip'); await S.waitForTimeout(2500);
    const b = (S.dialogs[0] || '') + ' ' + await testo(S, '#importaStato');
    const dopo = (await ids(`users/${S.uid}/profili`)).length;
    ok('IMP-09', /cerottino-dati\.json/.test(a) && /versione più nuova/.test(b) && dopo === prima, `ZIP qualsiasi: "${a.trim().replace(/\n+/g, ' ')}"; versione futura: "${b.trim().replace(/\n+/g, ' ')}"; profili ${prima} → ${dopo}`);
  });
  await T('FAM-15', async () => {
    const A = await utente('anna5.prova@example.test', { nome: 'Anna' });
    await nuovoProfilo(A, 'Mamma'); const pM = (await leggi(`users/${A.uid}/profili`)).documents.find(d => d.fields.nome.stringValue === 'Mamma').name.split('/').pop();
    const invito = async () => { await E(A, i => apriProfilo(i), pM); await A.waitForTimeout(400); await E(A, () => apriInvito()); await A.waitForTimeout(300); await E(A, () => creaInvito()); await A.waitForTimeout(1800); const c = (await testo(A, '#invCodice')).replace(/\s/g, ''); await E(A, () => { closeModal('modalInvito'); closeModal('modalNuovoProfilo'); }); return c; };
    const prova = async (P, c) => { await E(P, () => apriCodice()); await P.waitForTimeout(300); await P.fill('#codInput', c); await E(P, () => continuaCodice()); await P.waitForTimeout(1500); const e = await testo(P, '#codErr'); return e; };
    const segui = async (P, c) => { await prova(P, c); await E(P, () => continuaCodice()); await P.waitForTimeout(3500); };
    const c1 = await invito(); const tuo = await prova(A, c1); await E(A, () => closeModal('modalCodice'));
    const B = await utente('bruno5.prova@example.test', { nome: 'Bruno' });
    await segui(B, c1);
    const c2 = await invito(); const gia = await prova(B, c2); await E(B, () => closeModal('modalCodice'));
    
    const c3 = await invito();
    await fetch(`http://127.0.0.1:8080/v1/projects/demo-cerottino/databases/(default)/documents/inviti/${c3}?updateMask.fieldPaths=scade`, { method: 'PATCH', headers: { authorization: 'Bearer owner', 'content-type': 'application/json' }, body: JSON.stringify({ fields: { scade: { integerValue: String(Date.now() - 1000) } } }) });
    const C = await utente('carla5.prova@example.test', { nome: 'Carla' });
    const usato = await prova(C, c1); await E(C, () => closeModal('modalCodice')); const scad = await prova(C, c3); const inesist = await prova(C, 'ZZZZ2345');
    ok('FAM-15', /creato tu/.test(tuo) && /Segui già/.test(gia) && /scaduto/.test(scad) && /già stato usato/.test(usato) && /non trovato/.test(inesist),
      `proprio codice: "${tuo}"; profilo già seguito: "${gia}"; codice usato: "${usato}"; scaduto: "${scad}"; inesistente: "${inesist}"`);
  });
});
