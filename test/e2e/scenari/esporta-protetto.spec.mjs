// Scenario portato dal banco di prova usato per il test plan: PR 68/69: export protetto da password (ACT-21/22, IMP-11, PRT-12) + BUG-56 (TER-30), main db2428e.
import { pdfProva, esportaZip, FILE, scenario, T, ok, RIS, browser, utente, E, toast, testo, aggiungiFarmaco, nuovoProfilo, vaiProfilo, nuovaPagina, leggi, ids, BASE, PW, oob, link, reset, fsx, fs, execSync, TMP, ROOT, expect } from './compat.mjs';

scenario('esporta-protetto [ACT-21] [ACT-22] [IMP-11] [PRT-12] [TER-30]', async () => {
  const PW1 = 'ombrello verde 42';
  const U = await utente('zara.zip@example.test', { nome: 'Zara' });
  const prof = (await ids(`users/${U.uid}/profili`))[0];
  await aggiungiFarmaco(U, 'Farmaco zip prova', 12);
  // Nomi dei file nello ZIP (con python: "head -n -2" non esiste sul Mac e la lista usciva vuota).
  const lista = p => execSync(`python3 -c "import zipfile,sys;print('\\n'.join(zipfile.ZipFile(sys.argv[1]).namelist()))" ${p}`).toString().trim().split('\n');
  // Apre l'export e aspetta la finestra della password appena preparata da esportaDati (titolo "Proteggi la copia",
  // campi vuoti): se si scrive prima, chiediPasswordZip svuota i campi e la seconda password "non coincide".
  const esporta = async (P, fn, attesa = 40000) => {
    await P.waitForFunction(() => document.getElementById('modalPasswordZip').style.display !== 'flex', null, { timeout: 10000 }).catch(() => {});
    const dl = P.waitForEvent('download', { timeout: attesa }).catch(() => null);
    E(P, () => esportaDati()).catch(() => {});
    await P.waitForFunction(() => document.getElementById('modalPasswordZip').style.display === 'flex' && /Proteggi la copia/.test(document.getElementById('pzTitolo').textContent), null, { timeout: 20000 });
    await P.waitForTimeout(300);
    await fn(); return await dl;
  };
  // Scrive la password nei due campi e controlla che ci sia rimasta (fino a 5 tentativi).
  const scriviPassword = async (P, pw) => {
    for (let i = 0; i < 5; i++) {
      await P.fill('#pzPass', pw); await P.fill('#pzPass2', pw);
      if (await P.inputValue('#pzPass') === pw && await P.inputValue('#pzPass2') === pw) return;
      await P.waitForTimeout(500);
    }
  };
  await T('TER-30', async () => {
    const m = (await ids(`users/${U.uid}/profili/${prof}/medicinali`))[0];
    await E(U, () => { showPage('Terapie'); apriNuovaTerapia(); document.getElementById('tNome').value = 'Tre orari'; document.getElementById('tInizio').value = new Date().toISOString().slice(0, 10); });
    await E(U, id => { toggleMedInForm(id); addFormAlarm(id); addFormAlarm(id); }, m); await U.waitForTimeout(400);
    await E(U, () => salvaTerapia()); await U.waitForTimeout(2000);
    const f = (await leggi(`users/${U.uid}/profili/${prof}/terapie`)).documents[0].fields.medicinali.arrayValue.values[0].mapValue.fields;
    await E(U, () => showPage('Armadietto')); await U.waitForTimeout(800);
    const fin = (await testo(U, '#pageArmadietto')).match(/Finisce[^\n]*/)?.[0] || '';
    ok('TER-30', f.posDosi?.integerValue === '3', `3 orari con "Volte al giorno" lasciato a 1: posDosi salvato ${f.posDosi?.integerValue}; armadietto: "${fin}" (12 compresse, 3 al giorno) (BUG-56, PR 68)`);
  });
  let zipProt = '';
  await T('ACT-22', async () => {
    const msgs = [];
    const d = await esporta(U, async () => {
      const vis = await E(U, () => getComputedStyle(document.getElementById('pzScelta')).display);
      msgs.push('scelta ' + vis);
      await U.fill('#pzPass', 'corta'); await U.fill('#pzPass2', 'corta'); await E(U, () => rispostaPasswordZip(true)); msgs.push(await testo(U, '#pzErrore'));
      await U.fill('#pzPass', PW1); await U.fill('#pzPass2', PW1 + 'x'); await E(U, () => rispostaPasswordZip(true)); msgs.push(await testo(U, '#pzErrore'));
      await E(U, () => rispostaPasswordZip(null));
    });
    ok('ACT-22', /8 caratteri/.test(msgs[1]) && /non coincidono/.test(msgs[2]) && !d, `${msgs[0]}; corta: "${msgs[1]}"; diverse: "${msgs[2]}"; annullando nessun download: ${!d}`);
  });
  await T('ACT-21', async () => {
    const d1 = await esporta(U, async () => { await E(U, () => { document.getElementById('pzUsa').checked = false; aggiornaPasswordZip(); rispostaPasswordZip(true); }); });
    const p1 = '' + TMP + '/libero.zip'; await d1.saveAs(p1); const l1 = lista(p1);
    const d2 = await esporta(U, async () => { await scriviPassword(U, PW1); await E(U, () => rispostaPasswordZip(true)); });
    zipProt = '' + TMP + '/protetto.zip'; await d2.saveAs(zipProt); const l2 = lista(zipProt);
    const enc = execSync(`python3 -c "import zipfile;z=zipfile.ZipFile('${zipProt}');print([(i.filename,i.flag_bits&1,i.compress_type) for i in z.infolist()])"`).toString().trim();
    const strings = execSync(`strings ${zipProt} | grep -c "Farmaco zip prova" || true`).toString().trim();
    ok('ACT-21', l1.includes('cerottino-dati.json') && l2.length === 1 && l2[0] === 'cerottino-dati.zip' && /, 1, 99\)/.test(enc) && strings === '0',
      `senza password: ${l1.length} voci (cerottino-dati.json presente); con password: voci ${JSON.stringify(l2)}, cifratura ${enc} (99 = AES), nome del farmaco leggibile nel file: ${strings !== '0'}`);
  });
  await T('IMP-11', async () => {
    const V = await utente('vito.zip@example.test', { nome: 'Vito' });
    await V.setInputFiles('#fileImport', zipProt); await V.waitForSelector('#modalPasswordZip', { state: 'visible', timeout: 15000 });
    const t0 = await testo(V, '#pzTesto');
    await V.fill('#pzPass', 'sbagliata123'); await E(V, () => rispostaPasswordZip(true)); await V.waitForTimeout(2500);
    const vis = await E(V, () => getComputedStyle(document.getElementById('modalPasswordZip')).display); const e = await testo(V, '#pzErrore');
    const prima = (await ids(`users/${V.uid}/profili`)).length;
    await V.fill('#pzPass', PW1); await E(V, () => rispostaPasswordZip(true)); await V.waitForTimeout(8000);
    const meds = [];
    for (const p of await ids(`users/${V.uid}/profili`)) meds.push(...((await leggi(`users/${V.uid}/profili/${p}/medicinali`)).documents || []).map(d => d.fields.nome?.stringValue));
    ok('IMP-11', vis === 'flex' && /sbagliata/.test(e) && meds.includes('Farmaco zip prova'), `"${t0}"; password sbagliata: "${e}", finestra di nuovo aperta, profili ${prima}; con quella giusta importato: ${JSON.stringify(meds)}; conferme ${JSON.stringify(V.dialogs.map(x => x.slice(0, 60)))}`);
    await V.context().close();
  });
  await T('PRT-12', async () => {
    const PASS = 'gatto viola sale treno';
    await E(U, () => apriProtezione()); await U.waitForTimeout(800);
    await U.fill('#protPass', PASS); await U.fill('#protPass2', PASS); await E(U, () => protCrea()); await U.waitForSelector('#protRec', { timeout: 30000 });
    const rec = (await testo(U, '#protRec')).trim(); await E(U, () => protPasso3()); await U.fill('#protRecConf', rec); await E(U, () => protAttiva());
    // Aspetta che la protezione sia davvero attiva (finestra chiusa e stato "attiva" sul database) prima di esportare:
    // su GitHub l'attivazione può durare di più e l'export partito a metà non arrivava.
    await U.waitForFunction(() => document.getElementById('modalProtezione').style.display === 'none', { timeout: 90000 });
    const statoProt = async () => (await leggi(`users/${U.uid}`)).fields?.protezione?.mapValue?.fields?.stato?.stringValue;
    for (let i = 0; i < 60 && await statoProt() !== 'attiva'; i++) await U.waitForTimeout(1000);
    const stato = await statoProt(); if (stato !== 'attiva') throw new Error(`protezione non attiva dopo 60 s (stato ${stato})`);
    await U.waitForTimeout(1000);
    let scelta, testoP;
    const d = await esporta(U, async () => { scelta = await E(U, () => getComputedStyle(document.getElementById('pzScelta')).display); testoP = await testo(U, '#pzTesto'); await scriviPassword(U, PW1); await E(U, () => rispostaPasswordZip(true)); }, 90000);
    if (!d) throw new Error(`ZIP non scaricato entro 90 s; messaggi: ${JSON.stringify((U.dialogs || []).slice(-3))}; errore finestra: "${await testo(U, '#pzErrore').catch(() => '')}"`);
    const p = '' + TMP + '/prot2.zip'; await d.saveAs(p); const l = lista(p);
    ok('PRT-12', scelta === 'none' && /protezione avanzata/.test(testoP) && l.length === 1 && l[0] === 'cerottino-dati.zip', `con protezione attiva: opzione "senza password" ${scelta === 'none' ? 'assente' : 'presente'}; testo "${testoP.slice(0, 90)}"; ZIP con la sola voce ${JSON.stringify(l)}`);
  });
});
