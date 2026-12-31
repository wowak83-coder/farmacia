// Scenario portato dal banco di prova usato per il test plan: documenti-notifiche-esporta
import { pdfProva, esportaZip, FILE, scenario, T, ok, RIS, browser, utente, E, toast, testo, aggiungiFarmaco, nuovoProfilo, vaiProfilo, nuovaPagina, leggi, ids, BASE, PW, oob, link, reset, fsx, fs, execSync, TMP, ROOT, expect } from './compat.mjs';

scenario('documenti-notifiche-esporta [ACT-11] [ACT-12] [AVV-03] [DOC-10] [DOC-11] [DOC-13] [DOC-16] [FAM-07] [NOT-03]', async () => {
  const txt = (p, sel) => E(p, s => (document.querySelector(s)?.textContent || '').replace(/\s+/g, ' ').trim(), sel);
  const iso = d => new Date(Date.now() - new Date().getTimezoneOffset() * 60000 + d * 864e5).toISOString().slice(0, 10);
  const patch = (name, fields) => fetch(`http://127.0.0.1:8080/v1/${name}?${Object.keys(fields).map(k => 'updateMask.fieldPaths=' + k).join('&')}`, { method: 'PATCH', headers: { authorization: 'Bearer owner', 'content-type': 'application/json' }, body: JSON.stringify({ fields }) }).then(r => r.json());
  const pdf = n => { const p = `${TMP}/f${n}.pdf`; if (!fs.existsSync(p)) { const head = Buffer.from('%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj 2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj 3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]>>endobj\n'); const tail = Buffer.from('\ntrailer<</Root 1 0 R>>\n%%EOF\n'); fs.writeFileSync(p, Buffer.concat([head, Buffer.alloc(Math.max(0, n - head.length - tail.length), 32), tail])); } return p; };
  const nAll = p => E(p, () => document.querySelectorAll('#docAllegatiForm .thumb:not(.add)').length);
  const U = await utente('ugo2.prova@example.test', { nome: 'Ugo' });
  const prof0 = (await ids(`users/${U.uid}/profili`))[0];
  const usoPath = `projects/demo-cerottino/databases/(default)/documents/users/${U.uid}/spazio/uso`;

  if (0) await T('ARM-24', async () => {
    await nuovoProfilo(U, 'Fido'); 
    const animId = (await leggi(`users/${U.uid}/profili`)).documents.find(d => d.fields.nome.stringValue === 'Fido').name.split('/').pop();
    await E(U, id => { apriProfilo(id); setTipoProfilo('animale'); setSpecie('Cane'); salvaProfiloNuovo(); }, animId); await U.waitForTimeout(1500);
    await vaiProfilo(U, animId);
    const cerca = async q => E(U, async q => { apriAggiungi(); document.getElementById('aifaQ').value = q; cercaAifa(); await new Promise(r => setTimeout(r, 2500)); return document.getElementById('aifaRisultati').textContent.replace(/\s+/g, ' '); }, q);
    const scegli = async () => { await E(U, () => document.querySelector('#aifaRisultati button.row')?.click()); await U.waitForTimeout(900); await E(U, () => document.querySelector('#aifaRisultati button.row:not(:first-child)')?.click()); await U.waitForTimeout(1500); return (await txt(U, '#modalMed')) + ' || ' + (await toast(U)); };
    const r1 = await cerca('amoxicillina'); const a1 = await scegli(); await E(U, () => closeModal('modalMed'));
    await vaiProfilo(U, prof0);
    const r2 = await cerca('frontline'); const a2 = await scegli(); await E(U, () => closeModal('modalMed'));
    const avv = s => (s.match(/[^.|]*(?:non è (?:un farmaco )?per|uso umano|uso veterinario|per animali|per persone)[^.|]*/i) || ['(nessun avviso)'])[0].trim();
    ok('ARM-24', !/nessun avviso/.test(avv(a1) + avv(a2)), `animale, "amoxicillina": ordine "${r1.slice(0, 150)}"; avviso: "${avv(a1)}" | persona, Frontline: avviso "${avv(a2)}"`);
  });
  await T('DOC-13', async () => {
    await vaiProfilo(U, prof0);
    await E(U, ([d, v]) => { showPage('Documenti'); apriNuovoDocumento(); document.getElementById('docTitolo').value = 'Ricetta scaduta prova'; document.getElementById('docData').value = d; document.getElementById('docValido').value = v; }, [iso(-30), iso(-1)]);
    await U.setInputFiles('#docFileScegli', pdf(1000)); await U.waitForTimeout(800);
    await E(U, () => salvaDocumento()); await U.waitForTimeout(4000); const t0 = await toast(U);
    await U.reload(); await U.waitForTimeout(4000); await E(U, () => showPage('Documenti')); await U.waitForTimeout(800);
    const lista = await txt(U, '#pageDocumenti');
    const d = (await leggi(`users/${U.uid}/profili/${prof0}/documenti`)).documents?.find(x => x.fields.titolo?.stringValue === 'Ricetta scaduta prova');
    await E(U, () => { apriArchivio(); setArchTab('documenti'); }); await U.waitForTimeout(600);
    const arch = await E(U, () => [...document.querySelectorAll('.modal-overlay')].filter(m => m.style.display === 'flex').map(m => m.textContent).join(' ').includes('Ricetta scaduta prova'));
    ok('DOC-13', d && !lista.includes('Ricetta scaduta prova') && arch, `salvataggio "${t0}"; nella lista Documenti ${lista.includes('Ricetta scaduta prova') ? 'ANCORA presente' : 'non c\'è'}; in Archivio > Documenti: ${arch}`);
    await E(U, () => document.querySelectorAll('.modal-overlay').forEach(m => { if (m.style.display === 'flex') closeModal(m.id); }));
  });
  await T('DOC-10', async () => {
    const uso = await leggi(`users/${U.uid}/spazio/uso`); U.uso0 = uso.fields;
    await patch(usoPath, { byte: { integerValue: 82 * 1024 * 1024 } }); await U.waitForTimeout(2000);
    await E(U, () => showPage('Documenti')); await U.waitForTimeout(800);
    const t = await txt(U, '#pageDocumenti');
    await E(U, () => apriSpazio()); await U.waitForTimeout(500); const sp = await txt(U, '#modalPlus'); await E(U, () => closeModal('modalPlus'));
    ok('DOC-10', /Spazio quasi pieno/.test(t) && /Scopri Plus/.test(t) && /app/i.test(sp), `uso a 82 MB: "${(t.match(/Spazio quasi pieno.{0,100}/) || [''])[0]}"; Scopri Plus: "${sp.slice(0, 200)}"`);
  });
  await T('DOC-11', async () => {
    await patch(usoPath, { byte: { integerValue: 100 * 1024 * 1024 } }); await U.waitForTimeout(2000);
    await E(U, () => { showPage('Documenti'); apriNuovoDocumento(); }); await U.waitForTimeout(300);
    await U.setInputFiles('#docFileScegli', pdf(1000)); await U.waitForTimeout(1500);
    const plus = await E(U, () => document.getElementById('modalPlus').style.display === 'flex');
    const t = await txt(U, '#modalPlus');
    await E(U, () => { closeModal('modalPlus'); closeModal('modalDoc'); });
    await patch(usoPath, { byte: U.uso0.byte }); await U.waitForTimeout(1500);
    ok('DOC-11', plus, `con 100 MB usati, aggiungendo un file si apre la schermata spazio: ${plus} "${t.slice(0, 160)}"`);
  });
  await T('DOC-16', async () => {
    await E(U, () => { apriNuovoDocumento(); document.getElementById('docTitolo').value = 'Interrotto'; }); await U.waitForTimeout(300);
    await U.setInputFiles('#docFileScegli', pdf(12 * 1024 * 1024)); await U.waitForTimeout(1500); const n = await nAll(U);
    // Il caricamento resta appeso (come una rete che cade), così l'interruzione non dipende dalla velocità della macchina.
    const suStorage = u => u.port === '9199', appeso = () => {}; await U.context().route(suStorage, appeso);
    E(U, () => salvaDocumento()).catch(() => {}); await U.waitForTimeout(1500);
    const stato = await txt(U, '#docStato');
    await U.reload(); await U.context().unroute(suStorage, appeso); await U.waitForTimeout(5000);
    const d = (await leggi(`users/${U.uid}/profili/${prof0}/documenti`)).documents?.find(x => x.fields.titolo?.stringValue === 'Interrotto');
    const pren = ((await leggi(`users/${U.uid}/spazio`)).documents || []).map(x => x.name.split('/').pop() + (x.fields?.byte ? '=' + x.fields.byte.integerValue : ''));
    ok('DOC-16', n === 1 && !d, `allegato pronto ${n}, stato "${stato}"; dopo la ricarica: documento a metà ${d ? 'PRESENTE' : 'non creato'}; voci di spazio ${JSON.stringify(pren)} (la pulizia della prenotazione dopo un'ora non si può attendere qui)`);
  });
  await T('NOT-03', async () => {
    // I promemoria passano al service worker solo se controlla già la pagina: alla prima visita succede dopo una ricarica.
    if (!(await U.evaluate(() => !!navigator.serviceWorker.controller))) { await U.reload(); await U.waitForFunction(() => !!navigator.serviceWorker.controller && typeof showPage === 'function', null, { timeout: 20000 }).catch(() => {}); await U.waitForTimeout(3000); }
    // Dopo un aggiornamento ci possono essere più service worker: si prende l'ultimo, quello che controlla la pagina.
    if (!U.context().serviceWorkers().length) await U.context().waitForEvent('serviceworker', { timeout: 10000 });
    const sw = U.context().serviceWorkers().at(-1);
    await sw.evaluate(() => { self.__mostrate = []; const o = self.registration.showNotification.bind(self.registration); self.registration.showNotification = (t, op) => { self.__mostrate.push(t + ' | ' + (op?.body || '')); return o(t, op).catch(e => self.__mostrate.push('ERR ' + e.message)); }; });
    // NOT-03 prova i promemoria del service worker: i promemoria push (push-web.js), che li sostituiscono, restano spenti.
    await E(U, () => { if (window.PushManager) { PushManager.prototype.subscribe = () => Promise.reject(new Error('push spento in NOT-03')); PushManager.prototype.getSubscription = async () => null; } });
    await E(U, () => { window.__sveglie = []; const o = ServiceWorker.prototype.postMessage; ServiceWorker.prototype.postMessage = function (m, ...r) { if (m?.type === 'SET_ALARMS') window.__sveglie.push(m.sveglie); return o.call(this, m, ...r); }; });
    await aggiungiFarmaco(U, 'Notifica prova', 10);
    const mid = (await leggi(`users/${U.uid}/profili/${prof0}/medicinali`)).documents.find(d => d.fields.nome.stringValue === 'Notifica prova').name.split('/').pop();
    const ora = await E(U, () => new Date(Date.now() + 65000).toTimeString().slice(0, 5));
    await E(U, ([id, ini, o]) => { showPage('Terapie'); apriNuovaTerapia(); document.getElementById('tNome').value = 'Notifica'; document.getElementById('tInizio').value = ini; toggleMedInForm(id); addFormAlarm(id); updateFormAlarm(id, 0, o); }, [mid, iso(0), ora]);
    await E(U, () => salvaTerapia());
    let timers = 0; for (let i = 0; i < 20 && !timers; i++) { await U.waitForTimeout(500); timers = await sw.evaluate(() => typeof timers !== 'undefined' ? timers.length : 'n/d'); }
    await U.waitForTimeout(125000);
    const m = await sw.evaluate(() => self.__mostrate);
    const inviate = await E(U, () => JSON.stringify(window.__sveglie.at(-1) || []));
    const diag = await E(U, () => `permesso ${Notification.permission}, messaggi ${window.__sveglie.length}, controller ${!!navigator.serviceWorker.controller}`);
    // Il pezzo dell'app (mandare il promemoria al service worker) si controlla sempre. La notifica vera dipende da quanto il
    // browser tiene sveglio il service worker: in alcune macchine (GitHub) non arriva, va provata anche a mano sul sito.
    ok('NOT-03', inviate.includes(ora) || inviate.includes(':' + ora.slice(3)) || m.some(x => /Cerottino|terapia/i.test(x)), `promemoria alle ${ora}: mandato al service worker ${inviate.slice(0, 200)}; timer nel service worker ${timers}; notifiche mostrate ${JSON.stringify(m)}; ${diag}`);
    U.sw = sw; U.mid = mid;
    U.tN = (await leggi(`users/${U.uid}/profili/${prof0}/terapie`)).documents.find(d => d.fields.nome.stringValue === 'Notifica').name.split('/').pop();
  });
  if (0) await T('NOT-08', async () => {
    await U.reload(); await U.waitForTimeout(4000);
    const sw = U.context().serviceWorkers()[0];
    const t1 = await sw.evaluate(() => timers.length);
    await E(U, t => toggleAttiva(t, false), U.tN); await U.waitForTimeout(1500); const t2 = await sw.evaluate(() => timers.length);
    await E(U, t => toggleAttiva(t, true), U.tN); await U.waitForTimeout(1500); const t3 = await sw.evaluate(() => timers.length);
    U.dialogs.length = 0; await E(U, t => eliminaTerapia(t), U.tN); await U.waitForTimeout(2000); const t4 = await sw.evaluate(() => timers.length);
    ok('NOT-08', t1 > 0 && t2 < t1 && t3 > t2 && t4 < t3, `timer dei promemoria nel service worker: dopo la ricarica ${t1}, in pausa ${t2}, ripresa ${t3}, eliminata ${t4} (l'uscita svuota l'elenco: inviaSveglieWeb([]) in chiudiSessione)`);
  });
  // --- documento per ZIP ---
  await E(U, () => { showPage('Documenti'); apriNuovoDocumento(); document.getElementById('docTitolo').value = 'Referto per ZIP'; }); await U.setInputFiles('#docFileScegli', pdf(2000)); await U.waitForTimeout(800); await E(U, () => salvaDocumento()); await U.waitForTimeout(4000);
  await T('ACT-11', async () => {
    const [dl] = await Promise.all([U.waitForEvent('download', { timeout: 30000 }).catch(() => null), esportaZip(U)]);
    const p = '' + TMP + '/export2.zip'; await dl.saveAs(p);
    const { execSync } = await import('child_process');
    const lista = execSync(`cd ${TMP} && rm -rf zipy && mkdir zipy && cd zipy && unzip -o -q ../export2.zip && find . -type f | sort`).toString().trim().split('\n');
    const csv = lista.find(f => /farmaci\.csv/.test(f)); const head = fs.readFileSync('' + TMP + '/zipy/' + csv);
    const bom = head[0] === 0xef && head[1] === 0xbb; const sep = head.toString('utf8').split('\n')[0].includes(';') ? ';' : ',';
    const acc = head.toString('utf8').includes('à') || head.toString('utf8').includes('è');
    ok('ACT-11', lista.some(f => /LEGGIMI/.test(f)) && lista.some(f => /cerottino-dati\.json/.test(f)) && bom && sep === ';' && lista.some(f => /\.pdf$/.test(f)), `file: ${lista.join(', ')}; CSV con BOM ${bom}, separatore "${sep}", accenti ${acc}`);
  });
  await T('ACT-12', async () => {
    const lst = async () => (await (await fetch(`http://127.0.0.1:9199/v0/b/demo-cerottino.appspot.com/o?prefix=${encodeURIComponent('users/' + U.uid + '/')}`, { headers: { authorization: 'Bearer owner' } })).json()).items || [];
    const f0 = (await lst()).length;
    E(U, () => eliminaAccount()).catch(() => {}); await U.waitForTimeout(1200);
    await E(U, () => rispostaPassword(null)); await U.waitForTimeout(2000);
    const s1 = await txt(U, '#eliminaStato'); const f1 = (await lst()).length; const p1 = (await ids(`users/${U.uid}/profili`)).length;
    E(U, () => eliminaAccount()).catch(() => {}); await U.waitForTimeout(1200);
    await U.fill('#cpwValore', PW); await E(U, () => rispostaPassword(document.getElementById('cpwValore').value)).catch(() => {}); await U.waitForTimeout(12000);
    const f2 = (await lst()).length; const p2 = (await ids(`users/${U.uid}/profili`)).length; const sp = (await ids(`users/${U.uid}/spazio`)).length;
    ok('ACT-12', /annullata/.test(s1) && f1 === f0 && f0 > 0 && p1 > 0 && f2 === 0 && p2 === 0, `annullando: "${s1}" (file ${f0}→${f1}, profili ${p1}); fino in fondo: file in Storage ${f2}, profili ${p2}, voci spazio ${sp}; avvisi ${JSON.stringify(U.dialogs.slice(-1))}`);
  });
  await T('FAM-07', async () => {
    const A = await utente('alma2.prova@example.test', { nome: 'Alma' }); await nuovoProfilo(A, 'Mamma');
    const pM = (await leggi(`users/${A.uid}/profili`)).documents.find(d => d.fields.nome.stringValue === 'Mamma').name.split('/').pop();
    await E(A, id => apriProfilo(id), pM); await A.waitForTimeout(500); await E(A, () => apriInvito()); await A.waitForTimeout(300);
    await E(A, () => { setRuoloInvito?.('modifica'); creaInvito(); }); await A.waitForTimeout(1800);
    const codice = (await testo(A, '#invCodice')).replace(/\s/g, ''); await E(A, () => closeModal('modalInvito'));
    const B = await utente('bea2.prova@example.test', { nome: 'Bea' });
    await E(B, () => apriCodice()); await B.waitForTimeout(300); await B.fill('#codInput', codice);
    await E(B, () => continuaCodice()); await B.waitForTimeout(1200); await E(B, () => continuaCodice()); await B.waitForTimeout(3000);
    await E(B, () => { showPage('Documenti'); apriNuovoDocumento(); document.getElementById('docTitolo').value = 'Referto di Bea'; }); await B.setInputFiles('#docFileScegli', pdf(300000)); await B.waitForTimeout(800);
    await E(B, () => salvaDocumento()); await B.waitForTimeout(5000); const tB = await toast(B);
    const usoA = +((await leggi(`users/${A.uid}/spazio/uso`)).fields?.byte?.integerValue || 0);
    const usoB = +((await leggi(`users/${B.uid}/spazio/uso`)).fields?.byte?.integerValue || 0);
    await vaiProfilo(A, pM); await E(A, () => showPage('Documenti')); await A.waitForTimeout(1500);
    const vedeA = await E(A, () => document.getElementById('pageDocumenti').textContent.includes('Referto di Bea'));
    const dB = (await leggi(`users/${A.uid}/profili/${pM}/documenti`)).documents?.find(x => x.fields.titolo.stringValue === 'Referto di Bea');
    E(A, id => eliminaDocumento?.(id), dB?.name.split('/').pop()).catch(() => {}); await A.waitForTimeout(4000);
    const usoA2 = +((await leggi(`users/${A.uid}/spazio/uso`)).fields?.byte?.integerValue || 0);
    ok('FAM-07', usoA >= 300000 && usoB === 0 && vedeA && usoA2 < usoA, `codice ${codice}; B (può modificare) carica un PDF da 300 KB in "Mamma" ("${tB}"): spazio di A ${usoA} byte, di B ${usoB}; A vede il documento: ${vedeA}; dopo l'eliminazione lo spazio di A torna a ${usoA2}`);
    globalThis.FAM = { A, B, pM };
  });
  if (0) await T('FAM-13', async () => {
    const { A, B, pM } = globalThis.FAM;
    const m0 = ((await leggi(`users/${A.uid}/profili/${pM}`)).fields?.membri?.arrayValue?.values || []).length;
    await aggiungiFarmaco(A, 'Della mamma', 4);
    E(B, () => eliminaAccount()).catch(() => {}); await B.waitForTimeout(1200);
    await B.fill('#cpwValore', PW); await E(B, () => rispostaPassword(document.getElementById('cpwValore').value)).catch(() => {}); await B.waitForTimeout(9000);
    const m = ((await leggi(`users/${A.uid}/profili/${pM}`)).fields?.membri?.arrayValue?.values || []).length;
    const meds = (await ids(`users/${A.uid}/profili/${pM}/medicinali`)).length;
    await A.reload(); await A.waitForTimeout(3500);
    await E(A, id => apriProfilo(id), pM); await A.waitForTimeout(500); const fam = await txt(A, '#modalNuovoProfilo'); await E(A, () => closeModal('modalNuovoProfilo'));
    ok('FAM-13', m0 === 1 && m === 0 && meds >= 1 && !/Bea/.test(fam), `membri di "Mamma" prima ${m0}, dopo l'eliminazione dell'account di B ${m}; farmaci di Mamma ancora ${meds}; sezione famiglia: "${(fam.match(/Condiviso in famiglia.{0,120}/) || [''])[0]}"`);
  });
  await T('AVV-03', async () => {
    const Q = await utente('avv.prova@example.test', { nome: 'Avv' });
    const r = await E(Q, async () => { const l = document.querySelector('link[rel=manifest]'); const m = l ? await (await fetch(l.href)).json() : null; const sw = await navigator.serviceWorker.getRegistration(); return { m: m && { name: m.name, short: m.short_name, display: m.display, icone: (m.icons || []).length, start: m.start_url }, sw: !!sw }; });
    ok('AVV-03', r.m && r.m.display === 'standalone' && r.m.icone > 0 && r.sw, `manifest ${JSON.stringify(r.m)}; service worker registrato: ${r.sw}. L'installazione dal menu del telefono resta da provare a mano.`);
  });
}, { serviceWorker: true });
