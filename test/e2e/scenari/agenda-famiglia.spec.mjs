// Scenario portato dal banco di prova usato per il test plan: Agenda e integratori con famiglia e Protezione avanzata (AGE-13, AGE-14, INT-07), main d610e97.
import { pdfProva, esportaZip, FILE, scenario, T, ok, RIS, browser, utente, E, toast, testo, aggiungiFarmaco, nuovoProfilo, vaiProfilo, nuovaPagina, leggi, ids, BASE, PW, oob, link, reset, fsx, fs, execSync, TMP, ROOT, expect } from './compat.mjs';

scenario('agenda-famiglia [AGE-13] [AGE-14] [INT-07]', async () => {
  const raw = async p => JSON.stringify(await leggi(p));
  const PASS = 'gatto viola sale treno';
  async function attiva(P) {
    await E(P, () => apriProtezione()); await P.waitForTimeout(1500);
    if (!(await P.$('#protPass'))) return { bloccato: (await testo(P, '#protCorpo')) };
    await P.fill('#protPass', PASS); await P.fill('#protPass2', PASS); await E(P, () => protCrea()); await P.waitForSelector('#protRec', { timeout: 30000 });
    const rec = (await testo(P, '#protRec')).trim(); await E(P, () => protPasso3()); await P.fill('#protRecConf', rec); await E(P, () => protAttiva());
    await P.waitForFunction(() => document.getElementById('modalProtezione').style.display === 'none', { timeout: 90000 }).catch(() => {});
    await P.waitForTimeout(2500); return { toast: await toast(P), rec };
  }
  const gg = n => { const d = new Date(); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };
  const opt = { url: '/index.html?agenda=1' };
  const A = await utente('alba.ag@example.test', { nome: 'Alba', ...opt });
  await nuovoProfilo(A, 'Mamma'); const pM = (await leggi(`users/${A.uid}/profili`)).documents.find(d => d.fields.nome.stringValue === 'Mamma').name.split('/').pop();
  await vaiProfilo(A, pM);
  const base = `users/${A.uid}/profili/${pM}`;
  const invito = async (ruolo) => { await E(A, i => apriProfilo(i), pM); await A.waitForTimeout(400); await E(A, () => apriInvito()); await A.waitForTimeout(300); if (ruolo) await E(A, r => setRuoloInvito(r), ruolo); await E(A, () => creaInvito()); await A.waitForTimeout(2500); const c = (await testo(A, '#invCodice')).replace(/\s/g, ''); await E(A, () => { closeModal('modalInvito'); closeModal('modalNuovoProfilo'); }); return c; };
  const segui = async (P, c) => { await E(P, () => apriCodice()); await P.waitForTimeout(300); await P.fill('#codInput', c); await E(P, () => continuaCodice()); await P.waitForTimeout(2000); await E(P, () => continuaCodice()); await P.waitForTimeout(4000); };
  const nuovoApp = async (P, titolo, d) => { await E(P, ([t, d]) => { showPage('Agenda'); apriNuovoAppuntamento(); document.getElementById('appTipo').value = 'visita'; document.getElementById('appTitolo').value = t; document.getElementById('appData').value = d; document.getElementById('appOra').value = '11:00'; document.getElementById('appLuogo').value = 'Studio segreto'; document.getElementById('appNote').value = 'nota riservata'; salvaAppuntamento(); }, [titolo, d]); await P.waitForTimeout(2000); return toast(P); };
  await nuovoApp(A, 'Visita geriatrica', gg(5));
  // integratore della mamma
  await E(A, () => { showPage('Armadietto'); apriAggiungi(); inserisciIntegratore(); document.getElementById('mNome').value = 'Magnesio prova'; document.getElementById('mQuantita').value = 200; salvaMedicinale(); });
  await A.waitForTimeout(1500); await E(A, () => sceltaIntegratore('capita')); await A.waitForTimeout(1200); await E(A, () => salvaTerapia()); await A.waitForTimeout(2000);
  const MI = (await ids(`${base}/medicinali`))[0]; const TI = (await ids(`${base}/terapie`))[0];
  const B = await utente('bruno.ag@example.test', { nome: 'Bruno', ...opt });
  await segui(B, await invito());
  const C = await utente('carla.ag@example.test', { nome: 'Carla', ...opt });
  await segui(C, await invito('lettura'));
  await T('AGE-13', async () => {
    await E(B, ([i, o]) => { switchProfilo(i, o, true); showPage('Agenda'); }, [pM, A.uid]); await B.waitForTimeout(3000);
    const vede = /Visita geriatrica/.test(await testo(B, '#listaAgenda'));
    const t = await nuovoApp(B, 'Esame da Bruno', gg(8));
    const tit = (await raw(`${base}/appuntamenti`));
    await E(C, ([i, o]) => { switchProfilo(i, o, true); showPage('Agenda'); }, [pM, A.uid]); await C.waitForTimeout(3000);
    const vedeC = await testo(C, '#listaAgenda');
    await E(C, () => apriNuovoAppuntamento()); await C.waitForTimeout(300);
    const tc = await toast(C); const mod = await E(C, () => document.getElementById('modalApp').style.display);
    ok('AGE-13', vede && /Esame da Bruno/.test(tit) && /Esame da Bruno/.test(vedeC) && /solo da vedere/i.test(tc) && mod !== 'flex',
      `Bruno (può modificare) vede l'appuntamento di Alba ${vede} e ne aggiunge uno ("${t}", salvato nel profilo di Alba ${/Esame da Bruno/.test(tit)}); Carla (solo da vedere) vede entrambi ${/Visita geriatrica/.test(vedeC) && /Esame da Bruno/.test(vedeC)}, "+" → "${tc}"`);
  });
  await T('INT-07', async () => {
    await E(B, ([t, m]) => { showPage('Terapie'); apriBisogno(t, m); document.getElementById('bsQuantita').value = '1,5'; salvaBisogno(); }, [TI, MI]); await B.waitForTimeout(2000);
    const t = (await raw(`${base}/terapie/${TI}`));
    const vedeA = await E(A, () => { showPage('Oggi'); return document.getElementById('pageOggi').innerText; });
    const sezC = await E(C, () => { showPage('Oggi'); return document.getElementById('pageOggi').innerText; });
    const btnC = /Ho preso/i.test(sezC);
    // ZIP di Alba
    const dl = A.waitForEvent('download', { timeout: 40000 }).catch(() => null);
    E(A, () => esportaDati()).catch(() => {}); await A.waitForSelector('#modalPasswordZip', { state: 'visible', timeout: 10000 });
    await E(A, () => { document.getElementById('pzUsa').checked = false; aggiornaPasswordZip(); rispostaPasswordZip(true); });
    const d = await dl; await d.saveAs('' + TMP + '/int.zip');
    const json = execSync('unzip -p ' + TMP + '/int.zip "*.json" 2>/dev/null || true').toString();
    ok('INT-07', /"q":\s*\{?"?(doubleValue)?"?:?\s*1\.5|1\.5/.test(t) && /1,5/.test(vedeA) && /Magnesio prova/.test(json) && /integratore/.test(json),
      `Bruno segna 1,5 g: salvato ${/1\.5/.test(t)}, Alba lo vede ${/1,5/.test(vedeA)} ("${(vedeA.match(/Oggi[^\n]*g[^\n]*/) || [''])[0]}"); Carla vede "Ho preso" ${btnC}; ZIP con l'integratore e il tipo ${/Magnesio prova/.test(json) && /integratore/.test(json)}`);
  });
  await T('AGE-14', async () => {
    const rb = await attiva(B); const rc = await attiva(C); const ra = await attiva(A);
    await E(A, () => closeModal('modalProtezione')).catch(() => {});
    await A.waitForTimeout(3000);
    const r = await raw(`${base}/appuntamenti`); const m = await raw(`${base}/medicinali`);
    await nuovoApp(A, 'Visita dopo protezione', gg(10)); await A.waitForTimeout(1500);
    const r2 = await raw(`${base}/appuntamenti`);
    const plain = ['Visita geriatrica', 'Esame da Bruno', 'Studio segreto', 'nota riservata', 'Visita dopo protezione'].filter(x => r2.includes(x));
    const campi = [...new Set([...r2.matchAll(/"(\w+)":\s*\{\s*"(stringValue|integerValue|nullValue|booleanValue|mapValue|arrayValue|bytesValue)"/g)].map(x => x[1]))].join(',');
    await A.reload(); await A.waitForTimeout(6000);
    const sb = await E(A, () => getComputedStyle(document.getElementById('modalSblocca')).display);
    await E(A, () => showPage('Agenda')); await A.waitForTimeout(1500);
    const l = await testo(A, '#listaAgenda');
    await E(B, ([i, o]) => { switchProfilo(i, o, true); showPage('Agenda'); }, [pM, A.uid]); await B.waitForTimeout(3000);
    const lb = await testo(B, '#listaAgenda');
    ok('AGE-14', ra.toast && !plain.length && !m.includes('Magnesio prova') && /Visita dopo protezione/.test(l + lb),
      `attivata (A: "${ra.toast}"); nel server in chiaro: ${plain.join(', ') || 'nessun titolo, luogo o nota'}; nome integratore in chiaro ${m.includes('Magnesio prova')}; campi visibili negli appuntamenti: ${campi}; sblocco richiesto al ricaricamento: ${sb}; Alba legge "${l.replace(/\s+/g, ' ').slice(0, 120)}"; Bruno legge ${/Visita dopo protezione/.test(lb)}`);
  });
  console.log('ERRORI PAGINA:', [...A.log, ...B.log].slice(0, 6).join(' | ').slice(0, 600));
});
