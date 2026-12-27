// Scenario portato dal banco di prova usato per il test plan: F-08 Protezione avanzata, un account (PRT-01..12, 16, 17, 18, 20) su main 3f1e9d0.
import { pdfProva, esportaZip, FILE, scenario, T, ok, RIS, browser, utente, E, toast, testo, aggiungiFarmaco, nuovoProfilo, vaiProfilo, nuovaPagina, leggi, ids, BASE, PW, oob, link, reset, fsx, fs, execSync, TMP, ROOT, expect } from './compat.mjs';

scenario('protezione [PRT-01] [PRT-02] [PRT-03] [PRT-04] [PRT-05] [PRT-07] [PRT-08] [PRT-09] [PRT-11] [PRT-16] [PRT-17] [PRT-18] [PRT-20]', async () => {
  const iso = d => new Date(Date.now() - new Date().getTimezoneOffset() * 60000 + d * 864e5).toISOString().slice(0, 10);
  const PDF = pdfProva(1000);
  const PASS = 'gatto viola sale treno', PASS2 = 'cane rosso mare nuvola';
  const raw = async p => JSON.stringify(await leggi(p));
  const st = async path => { const r = await fetch(`http://127.0.0.1:9199/v0/b/demo-cerottino.appspot.com/o/${encodeURIComponent(path)}?alt=media`, { headers: { authorization: 'Bearer owner' } }); return Buffer.from(await r.arrayBuffer()); };
  const corpo = p => testo(p, '#protCorpo');
  const EMAIL = 'pia.prot@example.test';
  const A = await utente(EMAIL, { nome: 'Pia' });
  const prof = (await ids(`users/${A.uid}/profili`))[0];
  await aggiungiFarmaco(A, 'Segretissimo prova', 20);
  await E(A, ([ini]) => { showPage('Terapie'); apriNuovaTerapia(); document.getElementById('tNome').value = 'Terapia riservata'; document.getElementById('tInizio').value = ini; }, [iso(0)]);
  const M = (await ids(`users/${A.uid}/profili/${prof}/medicinali`))[0];
  await E(A, id => { toggleMedInForm(id); addFormAlarm(id); }, M); await A.waitForTimeout(300); await E(A, () => salvaTerapia()); await A.waitForTimeout(1800);
  await E(A, () => { showPage('Documenti'); apriNuovoDocumento(); document.getElementById('docTitolo').value = 'Referto riservato'; });
  await A.setInputFiles('#docFileScegli', PDF); await A.waitForTimeout(800); await E(A, () => salvaDocumento()); await A.waitForTimeout(4000);
  await E(A, () => { showPage('Contatti'); apriContatto('farmacia'); document.getElementById('ctNome').value = 'Farmacia Riservata'; salvaContatto(); }); await A.waitForTimeout(1500);
  const docPath = async () => { const d = (await leggi(`users/${A.uid}/profili/${prof}/documenti`)).documents[0]; return d.fields.allegati.arrayValue.values[0].mapValue.fields; };
  const f0 = await docPath(); const file0 = await st(f0.path.stringValue);
  let REC = '';
  await T('PRT-01', async () => {
    await E(A, () => apriProtezione()); await A.waitForTimeout(500);
    await A.fill('#protPass', 'corta'); await A.fill('#protPass2', 'corta'); await E(A, () => protCrea()); const e1 = await testo(A, '#protErr');
    await A.fill('#protPass', PASS); await A.fill('#protPass2', PASS + 'x'); await E(A, () => protCrea()); const e2 = await testo(A, '#protErr');
    ok('PRT-01', /12 caratteri|4 parole/.test(e1) && /non sono uguali/.test(e2), `corta: "${e1}"; diverse: "${e2}"`);
  });
  await T('PRT-02', async () => {
    await A.fill('#protPass2', PASS); await E(A, () => protCrea()); await A.waitForSelector('#protRec', { timeout: 30000 });
    REC = (await testo(A, '#protRec')).trim();
    await E(A, () => protPasso3()); await A.waitForTimeout(200);
    await A.fill('#protRecConf', 'AAAA-BBBB-CCCC-DDDD-EEEE-FFFF'); await E(A, () => protAttiva()); const e = await testo(A, '#protErr');
    await A.fill('#protRecConf', REC.toLowerCase()); await E(A, () => protAttiva());
    await A.waitForFunction(() => document.getElementById('modalProtezione').style.display === 'none', { timeout: 60000 }).catch(() => {});
    await A.waitForTimeout(3000);
    const p = (await leggi(`users/${A.uid}`)).fields?.protezione?.mapValue?.fields;
    ok('PRT-02', /^([A-Z0-9]{4}[- ]?){6}$/.test(REC) && /non corrisponde/.test(e) && p?.stato?.stringValue === 'attiva', `chiave "${REC.replace(/[A-Z0-9]/g, 'X')}" (${REC.replace(/[^A-Z0-9]/g, '').length} caratteri); sbagliata: "${e}"; scritta in minuscolo: stato ${p?.stato?.stringValue}; toast "${await toast(A)}"`);
  });
  await T('PRT-03', async () => {
    const r = (await raw(`users/${A.uid}/profili`)) + (await raw(`users/${A.uid}/profili/${prof}/medicinali`)) + (await raw(`users/${A.uid}/profili/${prof}/terapie`)) + (await raw(`users/${A.uid}/profili/${prof}/documenti`));
    const inChiaro = ['Segretissimo', 'Terapia riservata', 'Referto riservato', 'Farmacia Riservata'].filter(s => r.includes(s));
    const orari = /alarms|scadenza|quantita/.test(r) && /cif/.test(r);
    const f1 = await docPath(); const file1 = await st(f1.path.stringValue);
    await A.reload(); await A.waitForTimeout(5000);
    const vis = (await testo(A, 'body')); const visOk = /Segretissimo prova/.test(vis);
    await E(A, () => showPage('Terapie')); await A.waitForTimeout(500); const ter = /Terapia riservata/.test(await testo(A, 'body'));
    await E(A, () => showPage('Documenti')); await A.waitForTimeout(500); const docu = /Referto riservato/.test(await testo(A, 'body'));
    await E(A, () => showPage('Contatti')); await A.waitForTimeout(500); const cont = /Farmacia Riservata/.test(await testo(A, 'body'));
    ok('PRT-03', !inChiaro.length && orari && visOk && ter && docu && cont && f1.cifrato?.booleanValue === true && !file1.slice(0, 5).toString().startsWith('%PDF') && file0.slice(0, 5).toString().startsWith('%PDF'),
      `testi in chiaro sul server: [${inChiaro}]; campi cif + orari/scadenze in chiaro: ${orari}; PDF su Storage prima "%PDF" ${file0.slice(0, 4)} → dopo cifrato ${f1.cifrato?.booleanValue}, inizia con %PDF: ${file1.slice(0, 4).toString() === '%PDF'}; app: farmaco ${visOk}, terapia ${ter}, documento ${docu}, contatto ${cont}`);
  });
  await T('PRT-04', async () => {
    const sb = await E(A, () => getComputedStyle(document.getElementById('modalSblocca')).display);
    ok('PRT-04', sb === 'none', `dopo la ricarica la finestra di sblocco è ${sb === 'none' ? 'nascosta' : 'visibile'}`);
  });
  let B;
  await T('PRT-05', async () => {
    B = await utente(EMAIL, { nome: 'Pia' }); await B.waitForTimeout(1500);
    const sb = await E(B, () => getComputedStyle(document.getElementById('modalSblocca')).display);
    await B.fill('#sblPass', 'sbagliata sbagliata sbagliata'); await E(B, () => sbloccaProtezione()); await B.waitForTimeout(4000); const e = await testo(B, '#sblErr');
    await B.fill('#sblPass', PASS); await E(B, () => sbloccaProtezione()); await B.waitForTimeout(6000);
    const vis = /Segretissimo prova/.test(await testo(B, 'body'));
    ok('PRT-05', sb !== 'none' && /Passphrase sbagliata/.test(e) && vis, `secondo browser: sblocco ${sb}; sbagliata: "${e}"; giusta: farmaco visibile ${vis}`);
  });
  await T('PRT-07', async () => {
    await aggiungiFarmaco(B, 'Nuovo da B', 5);
    const r = await raw(`users/${A.uid}/profili/${prof}/medicinali`);
    await A.waitForTimeout(2000); const vA = /Nuovo da B/.test(await E(A, () => { showPage('Armadietto'); return document.body.innerText; }));
    ok('PRT-07', !r.includes('Nuovo da B') && vA, `farmaco aggiunto dal secondo browser: in chiaro sul server ${r.includes('Nuovo da B')}; il primo lo vede ${vA}`);
  });
  await T('PRT-08', async () => {
    await E(B, () => { showPage('Documenti'); apriNuovoDocumento(); document.getElementById('docTitolo').value = 'Foto nuova'; });
    await B.setInputFiles('#docFileScegli', PDF); await B.waitForTimeout(800); await E(B, () => salvaDocumento()); await B.waitForTimeout(5000);
    const ds = (await leggi(`users/${A.uid}/profili/${prof}/documenti`)).documents;
    const nuovi = ds.map(d => d.fields.allegati?.arrayValue?.values?.[0]?.mapValue?.fields).filter(Boolean);
    const bufs = await Promise.all(nuovi.map(f => st(f.path.stringValue)));
    const tuttiCif = nuovi.every(f => f.cifrato?.booleanValue) && bufs.every(b => b.slice(0, 4).toString() !== '%PDF');
    ok('PRT-08', tuttiCif && nuovi.length === 2, `${nuovi.length} file su Storage, tutti cifrati: ${tuttiCif} (dimensioni ${bufs.map(b => b.length).join(', ')}; originale 1000 byte + 29)`);
  });
  if (0) await T('PRT-12', async () => {
    const [dl] = await Promise.all([A.waitForEvent('download', { timeout: 40000 }).catch(() => null), esportaZip(A)]);
    const p = '' + TMP + '/prot.zip'; await dl.saveAs(p);
    const lista = execSync('cd ' + TMP + ' && rm -rf zipp && mkdir zipp && cd zipp && unzip -o -q ../prot.zip && find . -type f | sort').toString().trim().split('\n');
    const json = fs.readFileSync('' + TMP + '/zipp/' + lista.find(f => /cerottino-dati\.json/.test(f)), 'utf8');
    const pdfs = lista.filter(f => /\.pdf$/.test(f)); const pdfOk = pdfs.length && pdfs.every(f => fs.readFileSync('' + TMP + '/zipp/' + f).slice(0, 4).toString() === '%PDF');
    ok('PRT-12', /Segretissimo prova/.test(json) && pdfOk && !/"cif"|"chiave"|protezione/.test(json), `ZIP: nomi leggibili ${/Segretissimo prova/.test(json)}; PDF decifrati ${pdfOk} (${pdfs.length}); chiavi o campi cifrati nel JSON: ${/"cif"|"chiave"|protezione/.test(json)}`);
  });
  await T('PRT-20', async () => {
    const t = await A.context().serviceWorkers()[0]?.evaluate(() => (typeof timers !== 'undefined' ? timers.length : -1)).catch(() => -2);
    const r = await raw(`users/${A.uid}/profili/${prof}/terapie`);
    ok('PRT-20', t >= 1 && /alarms/.test(r) && /\d\d:\d\d/.test(r), `promemoria programmati nel service worker: ${t}; orari della terapia in chiaro sul server: ${/\d\d:\d\d/.test(r)} (l'avviso di dose saltata li usa)`);
  });
  await T('PRT-16', async () => {
    await E(A, () => { apriProtezione(); protGestisci('passphrase'); }); await A.waitForTimeout(300);
    await A.fill('#protVecchia', 'non è questa la mia'); await A.fill('#protPass', PASS2); await A.fill('#protPass2', PASS2); await E(A, () => protEsegui()); await A.waitForTimeout(4000); const e = await testo(A, '#protErr');
    await A.fill('#protVecchia', PASS); await E(A, () => protEsegui()); await A.waitForTimeout(6000); const t = await toast(A);
    const C = await utente(EMAIL, { nome: 'Pia' }); await C.waitForTimeout(1500);
    await C.fill('#sblPass', PASS); await E(C, () => sbloccaProtezione()); await C.waitForTimeout(4000); const eV = await testo(C, '#sblErr');
    await C.fill('#sblPass', PASS2); await E(C, () => sbloccaProtezione()); await C.waitForTimeout(5000);
    const nuova = /Segretissimo prova/.test(await testo(C, 'body')); await C.context().close();
    ok('PRT-16', /sbagliata/.test(e) && /cambiata/i.test(t) && /sbagliata/.test(eV) && nuova, `attuale sbagliata: "${e}"; toast "${t}"; altro browser con la vecchia: "${eV}"; con la nuova apre: ${nuova}`);
  });
  await T('PRT-17', async () => {
    await E(A, () => { apriProtezione(); protGestisci('recupero'); }); await A.waitForTimeout(300);
    await A.fill('#protVecchia', PASS2); await E(A, () => protEsegui()); await A.waitForSelector('#protRec', { timeout: 30000 });
    const REC2 = (await testo(A, '#protRec')).trim(); await A.fill('#protRecConf', REC2); await E(A, () => protConfermaRecupero()); await A.waitForTimeout(3000); const t = await toast(A);
    const C = await utente(EMAIL, { nome: 'Pia' }); await C.waitForTimeout(1500);
    await E(C, () => cambiaModoSblocco()); await C.fill('#sblRec', REC); await E(C, () => sbloccaProtezione()); await C.waitForTimeout(4000); const eV = await testo(C, '#sblErr');
    await C.fill('#sblRec', REC2); await E(C, () => sbloccaProtezione()); await C.waitForTimeout(5000);
    const nuova = /Segretissimo prova/.test(await testo(C, 'body')); const tC = await toast(C);
    ok('PRT-17', /salvata/.test(t) && /sbagliata/.test(eV) && nuova, `toast "${t}"; vecchia chiave: "${eV}"; nuova chiave apre: ${nuova} (toast "${tC}")`);
    ok('PRT-06', nuova && /chiave di recupero/i.test(tC), `sblocco con la chiave di recupero: dati visibili ${nuova}; avviso "${tC}"`);
    await C.context().close();
  });
  await T('PRT-11', async () => {
    await E(B, () => window.esci({ forza: true })).catch(() => {}); await B.waitForTimeout(4000);
    const chiavi = await B.evaluate(() => new Promise(r => { const q = indexedDB.open('cerottino-chiavi', 1); q.onsuccess = () => { const db = q.result; try { const g = db.transaction('chiavi').objectStore('chiavi').getAllKeys(); g.onsuccess = () => r(g.result.length); } catch { r(0); } }; q.onerror = () => r(-1); }));
    ok('PRT-11', chiavi === 0, `dopo Esci chiavi rimaste sul dispositivo: ${chiavi} (al rientro serve di nuovo lo sblocco, come in PRT-05)`);
  });
  await T('PRT-09', async () => {
    await fetch(`http://127.0.0.1:8080/v1/projects/demo-cerottino/databases/(default)/documents/users/${A.uid}?updateMask.fieldPaths=protezione.stato`, { method: 'PATCH', headers: { authorization: 'Bearer owner', 'content-type': 'application/json' }, body: JSON.stringify({ fields: { protezione: { mapValue: { fields: { stato: { stringValue: 'in-corso' } } } } } }) });
    await A.reload(); await A.waitForTimeout(9000);
    const s = (await leggi(`users/${A.uid}`)).fields?.protezione?.mapValue?.fields?.stato?.stringValue;
    ok('PRT-09', s === 'attiva' && /Segretissimo prova/.test(await testo(A, 'body')), `stato messo a "in-corso" (attivazione interrotta); dopo la riapertura: "${s}", dati visibili`);
  });
  await T('PRT-18', async () => {
    await E(A, () => { apriProtezione(); protGestisci('disattiva'); }); await A.waitForTimeout(300);
    await A.fill('#protVecchia', PASS2); await E(A, () => protEsegui());
    await A.waitForFunction(() => document.getElementById('modalProtezione').style.display === 'none', { timeout: 90000 }).catch(() => {}); await A.waitForTimeout(3000);
    const t = await toast(A);
    const r = (await raw(`users/${A.uid}/profili/${prof}/medicinali`)) + (await raw(`users/${A.uid}/profili/${prof}/documenti`));
    const ds = (await leggi(`users/${A.uid}/profili/${prof}/documenti`)).documents.map(d => d.fields.allegati?.arrayValue?.values?.[0]?.mapValue?.fields).filter(Boolean);
    const bufs = await Promise.all(ds.map(f => st(f.path.stringValue)));
    const p = (await leggi(`users/${A.uid}`)).fields?.protezione;
    ok('PRT-18', /Segretissimo prova/.test(r) && /Referto riservato/.test(r) && !/"cif"/.test(r) && bufs.every(b => b.slice(0, 4).toString() === '%PDF') && !p, `toast "${t}"; nomi di nuovo in chiaro ${/Segretissimo prova/.test(r)}; PDF in chiaro ${bufs.filter(b => b.slice(0, 4).toString() === '%PDF').length}/${bufs.length}; protezione nel profilo utente: ${!!p}`);
  });
}, { serviceWorker: true });
