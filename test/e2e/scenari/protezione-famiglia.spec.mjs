// Scenario portato dal banco di prova usato per il test plan: F-08 famiglia (PRT-13, 14, 15, 18 famiglia) e spazio pieno (PRT-10), main 3f1e9d0.
import { pdfProva, esportaZip, FILE, scenario, T, ok, RIS, browser, utente, E, toast, testo, aggiungiFarmaco, nuovoProfilo, vaiProfilo, nuovaPagina, leggi, ids, BASE, PW, oob, link, reset, fsx, fs, execSync, TMP, ROOT, expect } from './compat.mjs';

scenario('protezione-famiglia [PRT-10] [PRT-13] [PRT-14] [PRT-15] [PRT-18]', async () => {
  const raw = async p => JSON.stringify(await leggi(p));
  const st = async path => { const r = await fetch(`http://127.0.0.1:9199/v0/b/demo-cerottino.appspot.com/o/${encodeURIComponent(path)}?alt=media`, { headers: { authorization: 'Bearer owner' } }); return Buffer.from(await r.arrayBuffer()); };
  const patch = (name, fields) => fetch(`http://127.0.0.1:8080/v1/projects/demo-cerottino/databases/(default)/documents/${name}?${Object.keys(fields).map(k => 'updateMask.fieldPaths=' + k).join('&')}`, { method: 'PATCH', headers: { authorization: 'Bearer owner', 'content-type': 'application/json' }, body: JSON.stringify({ fields }) }).then(r => r.json());
  const PASS = 'gatto viola sale treno';
  async function attiva(P) {
    await E(P, () => apriProtezione());
    // Prima di mostrare il modulo l'app controlla i familiari che seguono i profili ("Controllo i familiari…"):
    // su GitHub può durare più di 1,5 s, quindi si aspetta che il controllo finisca.
    await P.waitForFunction(() => !/Controllo i familiari/.test(document.getElementById('protCorpo')?.textContent || ''), null, { timeout: 20000 }).catch(() => {});
    await P.waitForTimeout(500);
    if (!(await P.$('#protPass'))) return { bloccato: (await testo(P, '#protCorpo')) };
    await P.fill('#protPass', PASS); await P.fill('#protPass2', PASS); await E(P, () => protCrea()); await P.waitForSelector('#protRec', { timeout: 30000 });
    const rec = (await testo(P, '#protRec')).trim(); await E(P, () => protPasso3()); await P.fill('#protRecConf', rec); await E(P, () => protAttiva());
    await P.waitForFunction(() => document.getElementById('modalProtezione').style.display === 'none', { timeout: 90000 }).catch(() => {});
    await P.waitForTimeout(2500); return { toast: await toast(P), rec };
  }
  const A = await utente('alba.fam@example.test', { nome: 'Alba' });
  await nuovoProfilo(A, 'Mamma'); const pM = (await leggi(`users/${A.uid}/profili`)).documents.find(d => d.fields.nome.stringValue === 'Mamma').name.split('/').pop();
  await vaiProfilo(A, pM); await aggiungiFarmaco(A, 'Pillola mamma', 30);
  // Chi segue un profilo vede solo i farmaci delle sue terapie (F-32): la pillola è in una terapia della mamma.
  { const idP = (await leggi(`users/${A.uid}/profili/${pM}/medicinali`)).documents.find(d => d.fields.nome?.stringValue === 'Pillola mamma').name.split('/').pop();
    await patch(`users/${A.uid}/profili/${pM}/terapie/terPillola`, { nome: { stringValue: 'Pressione' }, attiva: { booleanValue: true }, inizio: { stringValue: new Date().toISOString().slice(0, 10) }, createdAt: { integerValue: String(Date.now()) },
      medicinali: { arrayValue: { values: [{ mapValue: { fields: { medId: { stringValue: idP }, nome: { stringValue: 'Pillola mamma' }, quantita: { integerValue: '1' }, orari: { arrayValue: { values: [{ stringValue: '08:00' }] } } } } }] } } });
    await A.waitForTimeout(1500); }
  const invito = async () => { await E(A, i => apriProfilo(i), pM); await A.waitForTimeout(400); await E(A, () => apriInvito()); await A.waitForTimeout(300); await E(A, () => creaInvito()); await A.waitForTimeout(2500); const c = (await testo(A, '#invCodice')).replace(/\s/g, ''); await E(A, () => { closeModal('modalInvito'); closeModal('modalNuovoProfilo'); }); return c; };
  const prova = async (P, c) => { await E(P, () => apriCodice()); await P.waitForTimeout(300); await P.fill('#codInput', c); await E(P, () => continuaCodice()); await P.waitForTimeout(2000); return { err: await testo(P, '#codErr'), riep: await testo(P, '#codRiepilogo') }; };
  const segui = async (P, c) => { const r = await prova(P, c); await E(P, () => continuaCodice()); await P.waitForTimeout(4000); return r; };
  const B = await utente('bruno.fam@example.test', { nome: 'Bruno' });
  await segui(B, await invito());
  await T('PRT-15', async () => {
    const r = await attiva(A);
    await E(A, () => closeModal('modalProtezione'));
    const p = (await leggi(`users/${A.uid}`)).fields?.protezione;
    ok('PRT-15', r.bloccato && /Prima deve attivarla anche chi segue/.test(r.bloccato) && /Bruno/.test(r.bloccato) && !p, `A con Mamma seguita da Bruno (senza protezione): "${(r.bloccato || '').replace(/\s+/g, ' ').slice(0, 260)}"; protezione attivata: ${!!p}`);
  });
  await T('PRT-14', async () => {
    const rb = await attiva(B); const ra = await attiva(A);
    const r = await raw(`users/${A.uid}/profili/${pM}/medicinali`) + await raw(`users/${A.uid}/profili`);
    const pk = /chiaviMembri/.test(r);
    await B.reload(); await B.waitForTimeout(6000);
    const sb = await E(B, () => getComputedStyle(document.getElementById('modalSblocca')).display);
    await E(B, ([i, o]) => { switchProfilo(i, o, true); showPage('Armadietto'); }, [pM, A.uid]); await B.waitForTimeout(3000);
    const legge = /Pillola mamma/.test(await testo(B, 'body'));
    await aggiungiFarmaco(B, 'Sciroppo da Bruno', 5); await B.waitForTimeout(1500);
    const r2 = await raw(`users/${A.uid}/profili/${pM}/medicinali`);
    await vaiProfilo(A, pM); await E(A, () => showPage('Armadietto')); await A.waitForTimeout(2500); const aLegge = /Sciroppo da Bruno/.test(await testo(A, 'body'));
    ok('PRT-14', /attiva/.test(rb.toast) && /attiva/.test(ra.toast) && !/Pillola mamma/.test(r) && pk && legge && !r2.includes('Sciroppo da Bruno') && aLegge,
      `Bruno attiva ("${rb.toast}"), poi Alba ("${ra.toast}"); nomi in chiaro sul server ${/Pillola mamma/.test(r)}; chiave per Bruno nel profilo ${pk}; Bruno dopo la ricarica (sblocco ${sb}) legge Mamma ${legge}; il suo nuovo farmaco è cifrato ${!r2.includes('Sciroppo da Bruno')}; Alba lo legge ${aLegge}`);
  });
  await T('PRT-13', async () => {
    const c = await invito();
    const inv = await raw(`inviti/${c}`);
    const C = await utente('carlo.fam@example.test', { nome: 'Carlo' });
    const r = await prova(C, c); await E(C, () => closeModal('modalCodice'));
    const segue = (await ids(`users/${C.uid}/condivisi`)).length;
    ok('PRT-13', /protetto/.test(inv) && !/Mamma/.test(inv) && /protezione avanzata/.test(r.err) && segue === 0, `invito sul server: protetto ${/protetto/.test(inv)}, nome "Mamma" presente ${/Mamma/.test(inv)}; Carlo senza protezione: "${r.err}"; profili seguiti da Carlo: ${segue}`);
    await C.context().close();
  });
  await T('PRT-18', async () => {
    await E(A, () => { apriProtezione(); protGestisci('disattiva'); }); await A.waitForTimeout(300);
    await A.fill('#protVecchia', PASS); await E(A, () => protEsegui());
    await A.waitForFunction(() => document.getElementById('modalProtezione').style.display === 'none', { timeout: 90000 }).catch(() => {}); await A.waitForTimeout(3000);
    const r = await raw(`users/${A.uid}/profili/${pM}/medicinali`);
    await B.reload(); await B.waitForTimeout(6000); await E(B, ([i, o]) => { switchProfilo(i, o, true); showPage('Armadietto'); }, [pM, A.uid]); await B.waitForTimeout(3000);
    // Chi segue vede solo i farmaci delle terapie (F-32): lo sciroppo senza terapia, dopo la ricarica, non si vede più.
    const legge = /Pillola mamma/.test(await testo(B, 'body'));
    ok('PRT-18', /Pillola mamma/.test(r) && /Sciroppo da Bruno/.test(r) && legge, `Alba disattiva ("${await toast(A)}"): dati di Mamma in chiaro ${/Pillola mamma/.test(r)}; Bruno (ancora protetto) continua a leggere Mamma: ${legge}`);
  });
  await T('PRT-10', async () => {
    const D = await utente('dina.spazio@example.test', { nome: 'Dina' });
    const pD = (await ids(`users/${D.uid}/profili`))[0];
    await E(D, () => { showPage('Documenti'); apriNuovoDocumento(); document.getElementById('docTitolo').value = 'Foto lastra'; });
    await D.setInputFiles('#docFileScegli', pdfProva(1000)); await D.waitForTimeout(800); await E(D, () => salvaDocumento()); await D.waitForTimeout(4000);
    await patch(`users/${D.uid}/spazio/uso`, { byte: { integerValue: String(100 * 1024 * 1024) } }); await D.waitForTimeout(1500);
    const r = await attiva(D);
    const s1 = (await leggi(`users/${D.uid}`)).fields?.protezione?.mapValue?.fields?.stato?.stringValue;
    const a1 = (await leggi(`users/${D.uid}/profili/${pD}/documenti`)).documents[0].fields.allegati.arrayValue.values[0].mapValue.fields;
    const b1 = await st(a1.path.stringValue);
    const titolo1 = (await raw(`users/${D.uid}/profili/${pD}/documenti`)).includes('Foto lastra');
    await E(D, () => apriProtezione()); await D.waitForTimeout(500); const corpo = await testo(D, '#protCorpo');
    await patch(`users/${D.uid}/spazio/uso`, { byte: { integerValue: '1000' } }); await D.waitForTimeout(1500);
    await E(D, () => riprendiCifratura()); await D.waitForTimeout(8000);
    const s2 = (await leggi(`users/${D.uid}`)).fields?.protezione?.mapValue?.fields?.stato?.stringValue;
    const a2 = (await leggi(`users/${D.uid}/profili/${pD}/documenti`)).documents[0].fields.allegati.arrayValue.values[0].mapValue.fields;
    const b2 = await st(a2.path.stringValue);
    ok('PRT-10', s1 === 'in-corso' && /spazio/.test(r.toast) && b1.slice(0, 4).toString() === '%PDF' && !titolo1 && /Completa ora/.test(corpo) && s2 === 'attiva' && a2.cifrato?.booleanValue && b2.slice(0, 4).toString() !== '%PDF',
      `spazio al 100%: toast "${r.toast}", stato "${s1}", titolo cifrato ${!titolo1}, file ancora in chiaro e intatto ${b1.slice(0, 4).toString() === '%PDF'}, "Completa ora" presente ${/Completa ora/.test(corpo)}; liberato spazio + Completa ora: stato "${s2}", file cifrato ${!!a2.cifrato?.booleanValue}`);
  });
});
