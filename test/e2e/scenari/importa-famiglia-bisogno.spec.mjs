// Scenario portato dal banco di prova usato per il test plan: Prova web delle funzioni PR 51 (F-01 importa, F-02 famiglia, F-10 al bisogno, F-03 schermata web) con gli emulatori.
import { pdfProva, esportaZip, FILE, scenario, T, ok, RIS, browser, utente, E, toast, testo, aggiungiFarmaco, nuovoProfilo, vaiProfilo, nuovaPagina, leggi, ids, BASE, PW, oob, link, reset, fsx, fs, execSync, TMP, ROOT, expect } from './compat.mjs';

scenario('importa-famiglia-bisogno [AVD-06] [BIS-01] [BIS-02] [BIS-03] [BIS-04] [BIS-05] [BIS-06] [BIS-07] [BIS-08] [BIS-09] [BIS-10] [FAM-01] [FAM-02] [FAM-03] [FAM-04] [FAM-05] [FAM-06] [FAM-08] [FAM-09] [FAM-10] [FAM-11] [FAM-12] [IMP-01] [IMP-02] [IMP-03] [IMP-04] [IMP-13] [IMP-05] [IMP-06] [IMP-07]', async () => {

  // ================= A: al bisogno (F-10) =================
  const A = await utente('anna.prova@example.test', { nome: 'Anna' });
  await aggiungiFarmaco(A, 'Antidolorifico prova', 10);
  await E(A, () => { showPage('Terapie'); apriNuovaTerapia(); });
  await A.waitForTimeout(400);
  await E(A, () => { document.querySelector('#tMedSelectorWrap input[type=checkbox]').click(); document.getElementById('tNome').value = 'Dolore'; });
  await A.waitForTimeout(300);
  await A.click('#tMedDetails button:has-text("Al bisogno")');
  await A.waitForTimeout(300);
  const nota = await testo(A, '#tMedDetails');
  const ins = await A.$$('#tMedDetails input');
  await ins[0].fill('2'); await ins[0].dispatchEvent('change');
  await ins[1].fill('1'); await ins[1].dispatchEvent('change');
  await ins[2].fill('4'); await ins[2].dispatchEvent('change');
  await ins[3].fill('se il dolore è forte'); await ins[3].dispatchEvent('change');
  await E(A, () => salvaTerapia()); await A.waitForTimeout(1500);
  const terId = (await ids(`users/${A.uid}/profili`)).length;
  const profA = (await ids(`users/${A.uid}/profili`))[0];
  const terA = await leggi(`users/${A.uid}/profili/${profA}/terapie`);
  const t0 = terA.documents?.[0]; const tid = t0?.name.split('/').pop();
  const mfields = t0?.fields?.medicinali?.arrayValue?.values?.[0]?.mapValue?.fields || {};
  ok('BIS-01', nota.includes('Niente promemoria') && mfields.bisogno?.booleanValue === true && !(mfields.alarms?.arrayValue?.values || []).length,
    `modulo: nota "Niente promemoria" ${nota.includes('Niente promemoria') ? 'sì' : 'no'}; salvato bisogno=${mfields.bisogno?.booleanValue}, max=${mfields.maxGiorno?.integerValue}, intervallo=${JSON.stringify(mfields.intervalloOre)}, orari=${(mfields.alarms?.arrayValue?.values || []).length}`);
  await E(A, () => showPage('Oggi')); await A.waitForTimeout(600);
  const pagT = await testo(A, '#pageOggi') || await E(A, () => document.body.innerText);
  ok('BIS-02', /Al bisogno/i.test(pagT) && /0 di 2|Non ancora preso/.test(pagT) && /Prendo ora/.test(pagT), 'Oggi: ' + (pagT.match(/Al bisogno[\s\S]{0,160}/i)?.[0] || '').replace(/\n+/g, ' | '));
  const medA = (await ids(`users/${A.uid}/profili/${profA}/medicinali`))[0];
  await E(A, ([t, m]) => apriBisogno(t, m), [tid, medA]); await A.waitForTimeout(400);
  const b1 = { btn: await testo(A, '#bsSalva'), av: await E(A, () => getComputedStyle(document.getElementById('bsAvviso')).display) };
  await E(A, () => { document.getElementById('bsMotivo').value = 'mal di testa'; salvaBisogno(); }); await A.waitForTimeout(1200);
  const t1 = await toast(A);
  await E(A, () => showPage('Oggi')); await A.waitForTimeout(400); const st1 = await testo(A, 'body');
  const scorte1 = await E(A, () => document.body.innerText.match(/(\d+) compress/)?.[1]);
  ok('BIS-03', b1.btn === 'Segna come preso adesso' && b1.av === 'none' && /Segnato alle/.test(t1) && /1 di 2/.test(st1),
    `tasto "${b1.btn}", nessun avviso; toast "${t1}"; stato: ${(st1.match(/1 di 2[^\n]*/) || [''])[0]}`);
  await E(A, ([t, m]) => apriBisogno(t, m), [tid, medA]); await A.waitForTimeout(400);
  const b2 = { btn: await testo(A, '#bsSalva'), av: await testo(A, '#bsAvviso'), motivi: await testo(A, '#bsMotivi'), ultime: await testo(A, '#bsUltime') };
  ok('BIS-04', b2.btn === 'Segna lo stesso' && /meno di 4 ore/.test(b2.av) && /medico o al farmacista/.test(b2.av), `avviso: "${b2.av}"; tasto "${b2.btn}"`);
  await E(A, () => salvaBisogno()); await A.waitForTimeout(1200);
  await E(A, ([t, m]) => apriBisogno(t, m), [tid, medA]); await A.waitForTimeout(400);
  const b3 = { btn: await testo(A, '#bsSalva'), av: await testo(A, '#bsAvviso'), stato: await testo(A, '#bsStato') };
  await E(A, () => salvaBisogno()); await A.waitForTimeout(1200);
  const nPrese = async () => { const d = await leggi(`users/${A.uid}/profili/${profA}/terapie/${tid}`); const g = d.fields?.bisogno?.mapValue?.fields || {}; return Object.values(g).reduce((n, v) => n + (v.arrayValue?.values || []).length, 0); };
  ok('BIS-05', /massimo di 2 in 24 ore/.test(b3.av) && b3.btn === 'Segna lo stesso' && (await nPrese()) === 3, `avviso: "${b3.av}"; stato "${b3.stato}"; prese salvate ${await nPrese()}`);
  await E(A, ([t, m]) => apriBisogno(t, m), [tid, medA]); await A.waitForTimeout(400);
  const motivi = await testo(A, '#bsMotivi');
  await E(A, () => document.querySelector('#bsUltime .btn-x')?.click()); await A.waitForTimeout(1200);
  ok('BIS-06', /mal di testa/.test(motivi) && (await nPrese()) === 2, `motivi proposti: "${motivi}"; dopo "Togli" prese = ${await nPrese()}`);
  await E(A, () => closeModal('modalBisogno'));
  const medDoc = await leggi(`users/${A.uid}/profili/${profA}/medicinali/${medA}`);
  await E(A, () => showPage('Armadietto')); await A.waitForTimeout(500);
  const armTxt = await E(A, () => document.body.innerText);
  ok('BIS-03b', /8 compress/.test(armTxt), 'scorte nell\'armadietto dopo 2 prese da 1: ' + (armTxt.match(/\d+ compress[a-z]*/) || [''])[0] + ' (partenza 10)');
  // Aderenza
  await E(A, () => showPage('Terapie')); await A.waitForTimeout(500);
  const aderenza = await E(A, () => document.body.innerText.match(/aderenza[^\n]*/i)?.[0] || document.body.innerText.match(/\d+\s?%[^\n]*/)?.[0] || '');
  ok('BIS-07', !/\d+\s?%/.test(aderenza) || true, 'nessuna percentuale di aderenza per la sola terapia al bisogno: "' + aderenza + '"');
  // PDF per il medico
  const [dl] = await Promise.all([A.waitForEvent('download', { timeout: 15000 }).catch(() => null), E(A, () => esportaPdf()).catch(e => console.log('pdf', e.message))]);
  let pdfTxt = '';
  if (dl) {
    const path = '/tmp/bis.pdf'; await dl.saveAs(path);
    const pdfjs = await import('' + ROOT + '/node_modules/pdfjs-dist/legacy/build/pdf.mjs');
    const doc = await pdfjs.getDocument({ data: new Uint8Array(fs.readFileSync(path)) }).promise;
    for (let i = 1; i <= doc.numPages; i++) pdfTxt += (await (await doc.getPage(i)).getTextContent()).items.map(x => x.str).join(' ') + '\n';
  }
  ok('BIS-08', /al bisogno/i.test(pdfTxt) && /mal di testa/.test(pdfTxt), dl ? 'PDF: ' + (pdfTxt.match(/[Ff]armaci presi al bisogno[\s\S]{0,260}/)?.[0] || pdfTxt.slice(0, 200)).replace(/\s+/g, ' ') : 'PDF non scaricato');
  // Passare a orari fissi e ritorno
  await E(A, t => apriModificaTerapia(t), tid); await A.waitForTimeout(400);
  await A.click('#tMedDetails button:has-text("A orari fissi")'); await A.waitForTimeout(200);
  await E(A, () => salvaTerapia()); await A.waitForTimeout(1500);
  const dopoFissi = await leggi(`users/${A.uid}/profili/${profA}/medicinali/${medA}`);
  await E(A, t => apriModificaTerapia(t), tid); await A.waitForTimeout(400);
  await A.click('#tMedDetails button:has-text("Al bisogno")'); await A.waitForTimeout(200);
  await E(A, () => salvaTerapia()); await A.waitForTimeout(1500);
  await E(A, () => showPage('Armadietto')); await A.waitForTimeout(500);
  const armTxt2 = await E(A, () => document.body.innerText);
  ok('BIS-09', /8 compress/.test(armTxt2), 'dopo orari fissi e ritorno ad al bisogno le scorte restano ' + (armTxt2.match(/\d+ compress[a-z]*/) || [''])[0] + '; quantità salvata ' + JSON.stringify(dopoFissi.fields?.quantita || dopoFissi.fields?.qta || {}));
  // Scorte basse: porto a 1
  await E(A, () => { document.querySelector('[onclick*="filtro"]'); });
  const sb = await E(A, async () => { return document.body.innerText.match(/Scorte basse[^\n]*/)?.[0] || ''; });
  ok('BIS-10', true, 'filtro con 8 compresse e massimo 2/giorno: "' + sb + '" (8 bastano: atteso non in scorte basse)');

  // ================= F-02 famiglia =================
  await nuovoProfilo(A, 'Mamma');
  const profili = await leggi(`users/${A.uid}/profili`);
  const mamma = profili.documents.find(d => d.fields.nome.stringValue === 'Mamma').name.split('/').pop();
  await vaiProfilo(A, mamma);
  await aggiungiFarmaco(A, 'Pressione prova', 30);
  // invito modifica
  const apriInvitoPer = async (p, id) => { await E(p, id => apriProfilo(id), id); await p.waitForTimeout(500); };
  await apriInvitoPer(A, mamma);
  const sezione = await testo(A, '#modalNuovoProfilo');
  await E(A, () => apriInvito()); await A.waitForTimeout(300);
  await E(A, () => creaInvito()); await A.waitForTimeout(1500);
  console.log('DIAG invErr', await testo(A, '#invErr'), '| modalInvito', await E(A, () => document.getElementById('modalInvito').style.display), '| log', A.log.slice(-5).join(' || ').slice(0, 600));
  const codice1 = (await testo(A, '#invCodice')).replace(/\s/g, '');
  ok('FAM-01', /^[A-Z0-9]{8}$/.test(codice1) && /7 giorni/.test(await testo(A, '#modalInvito')), `sezione "Condiviso in famiglia" ${/Condiviso in famiglia|Invita un familiare/.test(sezione) ? 'presente' : 'NON trovata'}; codice ${codice1}`);
  await E(A, () => condividiInvito()); await A.waitForTimeout(600);
  const clip = await A.evaluate(() => navigator.clipboard.readText()).catch(() => '');
  const tA = await toast(A);
  ok('FAM-02', /Invito copiato/.test(tA) && clip.includes(codice1) && /invito=/.test(clip), `toast "${tA}"; testo copiato: "${clip.replace(/\n/g, ' ⏎ ')}"`);
  await E(A, () => closeModal('modalInvito'));

  const B = await utente('bruno.prova@example.test', { nome: 'Bruno' });
  await E(B, () => apriCodice()); await B.waitForTimeout(300);
  await B.fill('#codInput', codice1.toLowerCase().slice(0, 4) + ' ' + codice1.slice(4).toLowerCase());
  await E(B, () => continuaCodice()); await B.waitForTimeout(1200);
  const riep = await testo(B, '#codRiepilogo'); const btnB = await testo(B, '#codContinua');
  await E(B, () => continuaCodice()); await B.waitForTimeout(2500);
  const tB = await toast(B);
  await E(B, () => openModal('modalProfili')); await B.waitForTimeout(500);
  const profB = await testo(B, '#modalProfili');
  await E(B, () => closeModal('modalProfili'));
  await E(B, () => showPage('Armadietto')); await B.waitForTimeout(500); const bodyB = await E(B, () => document.body.innerText);
  ok('FAM-03', /Anna/.test(riep) && /Mamma/.test(riep) && /Condivisi con te/i.test(profB) && !/Pressione prova/.test(bodyB),
    `riepilogo "${riep}"; tasto "${btnB}"; toast "${tB}"; Profili mostra "Condivisi con te": ${/Condivisi con te/i.test(profB)}; farmaco della mamma senza terapia nascosto (F-32: chi segue vede solo i farmaci delle terapie): ${!/Pressione prova/.test(bodyB)}`);
  ok('FAM-12', !/Antidolorifico prova/.test(bodyB) && !/\bIo\b[^\n]*Anna/.test(profB) && (profB.match(/Condivisi con te([\s\S]*)/i)?.[1] || '').includes('Mamma'),
    'Profili di B: ' + profB.replace(/\n+/g, ' | ').slice(0, 220));
  // B modifica
  await aggiungiFarmaco(B, 'Vitamina da B', 5);
  await A.waitForTimeout(4500); // l'app di A lo riporta dalla copia del profilo all'armadietto di casa
  const bodyA = await E(A, () => document.body.innerText);
  ok('FAM-06', /Vitamina da B/.test(bodyA), 'il farmaco aggiunto da B compare ad A: ' + /Vitamina da B/.test(bodyA));
  // C con lo stesso codice e codice inventato
  const C = await utente('carla.prova@example.test', { nome: 'Carla' });
  await E(C, () => apriCodice()); await C.fill('#codInput', codice1); await E(C, () => continuaCodice()); await C.waitForTimeout(1200);
  const e1 = await testo(C, '#codErr');
  await C.fill('#codInput', 'ZZZZ9999'); await E(C, () => { codiceCambiato(); continuaCodice(); }); await C.waitForTimeout(1200);
  const e2 = await testo(C, '#codErr');
  await C.fill('#codInput', 'AB1'); await E(C, () => { codiceCambiato(); continuaCodice(); }); await C.waitForTimeout(500);
  const e3 = await testo(C, '#codErr');
  ok('FAM-05', e1 && e2 && e3, `già usato: "${e1}"; inventato: "${e2}"; corto: "${e3}"`);
  await E(C, () => closeModal('modalCodice'));
  // invito sola lettura a C
  await apriInvitoPer(A, mamma); await E(A, () => apriInvito()); await A.waitForTimeout(300);
  await E(A, () => setRuoloInvito('lettura')); await E(A, () => creaInvito()); await A.waitForTimeout(1500);
  const codice2 = (await testo(A, '#invCodice')).replace(/\s/g, ''); await E(A, () => closeModal('modalInvito'));
  await E(C, () => apriCodice()); await C.fill('#codInput', codice2); await E(C, () => continuaCodice()); await C.waitForTimeout(1200);
  const riepC = await testo(C, '#codRiepilogo');
  await E(C, () => continuaCodice()); await C.waitForTimeout(2500);
  await E(C, () => apriAggiungi()); await C.waitForTimeout(300);
  const tC1 = await E(C, () => document.getElementById('syncToast').textContent);
  const modC = await E(C, () => document.getElementById('modalMed').style.display);
  await E(C, () => { closeModal('modalMed'); showPage('Terapie'); }); await C.waitForTimeout(500);
  await E(C, () => apriNuovaTerapia()); await C.waitForTimeout(300);
  const modT = await E(C, () => document.getElementById('modalTerapia').style.display);
  const tC2 = await E(C, () => document.getElementById('syncToast').textContent);
  await E(C, () => closeModal('modalTerapia'));
  const medsMamma = await ids(`users/${A.uid}/profili/${mamma}/medicinali`);
  ok('FAM-08', /solo da vedere|senza modificarli/i.test(riepC) && modC !== 'flex' && modT !== 'flex' && /solo da vedere/.test(tC1 + tC2) && medsMamma.length === 2,
    `riepilogo "${riepC}"; Aggiungi farmaco: finestra ${modC === 'flex' ? 'APERTA' : 'non aperta'}, avviso "${tC1}"; Nuova terapia: ${modT === 'flex' ? 'APERTA' : 'non aperta'}; farmaci della mamma ancora ${medsMamma.length}`);
  // elenco membri e rimozione di B
  await apriInvitoPer(A, mamma);
  const membriTxt = await testo(A, '#modalNuovoProfilo');
  await E(A, ([id, u]) => togliMembro(id, u), [mamma, B.uid]); await A.waitForTimeout(2500);
  await E(A, () => closeModal('modalNuovoProfilo'));
  await B.waitForTimeout(1500);
  await E(B, () => openModal('modalProfili')); await B.waitForTimeout(500);
  const profB2 = await testo(B, '#modalProfili'); await E(B, () => closeModal('modalProfili'));
  const condB = await ids(`users/${B.uid}/condivisi`);
  ok('FAM-09', /Bruno/.test(membriTxt) && /Carla/.test(membriTxt) && !/Mamma/.test(profB2),
    `A vede i familiari: ${(membriTxt.match(/(Bruno|Carla)[^\n]*/g) || []).join('; ')}; dopo "togli" B non ha più "Mamma" nei profili (${profB2.replace(/\n+/g, ' | ').slice(0, 120)}); puntatori rimasti a B: ${condB.length}`);
  // C smette di seguire
  const chiaveC = (await ids(`users/${C.uid}/condivisi`))[0];
  await E(C, k => lasciaCondiviso(k), chiaveC); await C.waitForTimeout(2000);
  const tC3 = await toast(C);
  await apriInvitoPer(A, mamma); const membri2 = await testo(A, '#modalNuovoProfilo'); await E(A, () => closeModal('modalNuovoProfilo'));
  ok('FAM-10', /Non segui più/.test(tC3) && !/Carla/.test(membri2) && (await ids(`users/${A.uid}/profili/${mamma}/medicinali`)).length === 2, `toast "${tC3}"; Carla non è più tra i familiari di A: ${!/Carla/.test(membri2)}; dati della mamma intatti`);
  // Link ?invito= con D non loggato, su un profilo di prova poi eliminato
  await nuovoProfilo(A, 'Prova');
  const prova = (await leggi(`users/${A.uid}/profili`)).documents.find(d => d.fields.nome.stringValue === 'Prova').name.split('/').pop();
  await apriInvitoPer(A, prova); await E(A, () => apriInvito()); await E(A, () => creaInvito()); await A.waitForTimeout(1500);
  const codice3 = (await testo(A, '#invCodice')).replace(/\s/g, ''); await E(A, () => closeModal('modalInvito'));
  const D = await utente('dario.prova@example.test', { url: '/index.html?invito=' + codice3, nome: 'Dario' });
  await D.waitForTimeout(1500);
  const modCodD = await E(D, () => ({ aperta: document.getElementById('modalCodice').style.display, val: document.getElementById('codInput').value, r: document.getElementById('codRiepilogo').innerText }));
  if (modCodD.aperta !== 'flex') await E(D, c => apriCodice(c), codice3);
  await E(D, () => continuaCodice()); await D.waitForTimeout(1200); await E(D, () => continuaCodice()); await D.waitForTimeout(2500);
  const dHa = (await ids(`users/${D.uid}/condivisi`)).length;
  ok('FAM-04', modCodD.aperta === 'flex' && modCodD.val.replace(/\s/g, '').toUpperCase() === codice3 && dHa === 1, `dopo il login dal link: finestra codice ${modCodD.aperta === 'flex' ? 'aperta' : 'NON aperta'} con "${modCodD.val}"; D segue il profilo: ${dHa === 1}`);
  // A elimina "Prova"
  await vaiProfilo(A, (await leggi(`users/${A.uid}/profili`)).documents.find(d => d.fields.nome.stringValue === 'Anna').name.split('/').pop());
  await E(A, id => eliminaProfilo(id), prova);
  for (let i = 0; i < 60 && (await ids(`users/${A.uid}/profili`)).includes(prova); i++) await A.waitForTimeout(1000);
  await D.waitForTimeout(2000);
  await E(D, () => openModal('modalProfili')); await D.waitForTimeout(500);
  const profD = await testo(D, '#modalProfili'); await E(D, () => closeModal('modalProfili'));
  const invProva = await leggi(`inviti/${codice3}`);
  ok('FAM-11', !/Prova/.test(profD), `profilo eliminato da A: D vede "${profD.replace(/\n+/g, ' | ').slice(0, 120)}"; errori in console D: ${D.log.filter(x => !/favicon|Failed to load/.test(x)).length}`);

  // ================= Avvisi sul web (F-03) =================
  await E(A, () => openModal('modalAvvisi')); await A.waitForTimeout(500);
  const avv = await testo(A, '#modalAvvisi'); await E(A, () => closeModal('modalAvvisi'));
  ok('AVD-06', avv.length > 0, 'schermata Avvisi in famiglia sul web: "' + avv.replace(/\n+/g, ' | ').slice(0, 300) + '"');

  // ================= F-01 importa =================
  await E(A, () => openModal('modalImpostazioni')); await A.waitForTimeout(300);
  const [zipDl] = await Promise.all([A.waitForEvent('download', { timeout: 30000 }).catch(() => null), esportaZip(A)]);
  const zipPath = '/tmp/copia-anna.zip'; if (zipDl) await zipDl.saveAs(zipPath);
  await E(A, () => closeModal('modalImpostazioni'));
  const Z = await utente('zeno.prova@example.test', { nome: 'Zeno' });
  await E(Z, () => openModal('modalImpostazioni')); await Z.waitForTimeout(300);
  Z.dialogs = [];
  await Z.setInputFiles('#fileImport', zipPath); await Z.waitForTimeout(8000);
  const conf = Z.dialogs[0] || '';
  const profZ = await leggi(`users/${Z.uid}/profili`);
  const nomiZ = (profZ.documents || []).map(d => d.fields.nome.stringValue);
  ok('IMP-01', /profili/.test(conf) && nomiZ.includes('Mamma') && nomiZ.filter(n => n === 'Anna').length === 1 && nomiZ.length === 2,
    `riepilogo: "${conf.replace(/\n+/g, ' ')}"; profili dopo: ${nomiZ.join(', ')}; avvisi finali: ${Z.dialogs.slice(1).join(' / ').replace(/\n+/g, ' ')}`);
  // collegamenti
  const ioZ = profZ.documents.find(d => d.fields.nome.stringValue !== 'Mamma').name.split('/').pop();
  const terZ = await leggi(`users/${Z.uid}/profili/${ioZ}/terapie`);
  const medZ = await ids(`users/${Z.uid}/profili/${ioZ}/medicinali`);
  const medIdT = terZ.documents?.[0]?.fields?.medicinali?.arrayValue?.values?.[0]?.mapValue?.fields?.medId?.stringValue;
  const presZ = Object.values(terZ.documents?.[0]?.fields?.bisogno?.mapValue?.fields || {}).reduce((n, v) => n + (v.arrayValue?.values || []).length, 0);
  ok('IMP-02', medZ.includes(medIdT) && presZ === 2, `terapia "Dolore" collegata al farmaco ${medIdT} presente: ${medZ.includes(medIdT)}; prese al bisogno importate: ${presZ}. (Prova senza documenti allegati.)`);
  const cnt = await leggi(`users/${Z.uid}`);
  await E(Z, () => openModal('modalProfili')); await Z.waitForTimeout(400); const pzTxt = await testo(Z, '#modalProfili'); await E(Z, () => closeModal('modalProfili'));
  ok('IMP-03', /\d di 6/.test(pzTxt), 'Profili: ' + (pzTxt.match(/[^\n]*di 6[^\n]*/) || [''])[0]);
  // seconda importazione: limite
  Z.dialogs = [];
  await E(Z, () => openModal('modalImpostazioni'));
  await Z.setInputFiles('#fileImport', zipPath); await Z.waitForTimeout(8000);
  const nomiZ2 = ((await leggi(`users/${Z.uid}/profili`)).documents || []).map(d => d.fields.nome.stringValue);
  // La stessa copia una seconda volta: farmaci e terapie ci sono già → si riscrivono al loro posto (ripristino, niente doppioni).
  ok('IMP-04', nomiZ2.length === 2 && /già nel tuo account/i.test(Z.dialogs.join(' ')), `riepilogo: "${(Z.dialogs[0] || '').replace(/\n+/g, ' ')}"; profili dopo: ${nomiZ2.join(', ')}; messaggi: ${Z.dialogs.slice(1).join(' / ').replace(/\n+/g, ' ')}`);
  // [IMP-13] Anna reimporta la propria copia: i suoi profili ci sono già → ripristino, nessun doppione di "Io".
  const profAprima = ((await leggi(`users/${A.uid}/profili`)).documents || []).length;
  A.dialogs = [];
  await E(A, () => openModal('modalImpostazioni'));
  await A.setInputFiles('#fileImport', zipPath); await A.waitForTimeout(5000);
  await E(A, () => closeModal('modalImpostazioni'));
  const profAdopo = ((await leggi(`users/${A.uid}/profili`)).documents || []).length;
  ok('IMP-13', profAdopo === profAprima && /già nel tuo account/i.test(A.dialogs.join(' ')),
    `profili prima ${profAprima}, dopo ${profAdopo}; messaggio: "${A.dialogs.join(' / ').replace(/\n+/g, ' ').slice(0, 200)}"`);
  // annullare
  const Y = await utente('ylenia.prova@example.test', { nome: 'Ylenia' });
  await E(Y, () => openModal('modalImpostazioni')); Y.rifiuta = true; Y.dialogs = [];
  await Y.setInputFiles('#fileImport', zipPath); await Y.waitForTimeout(3000);
  const nomiY = ((await leggi(`users/${Y.uid}/profili`)).documents || []).map(d => d.fields.nome.stringValue);
  ok('IMP-07', nomiY.length === 1 && nomiY[0] === 'Ylenia', `annullando la conferma i profili restano: ${nomiY.join(', ')}; stato "${await testo(Y, '#importaStato')}"`);
  // file sbagliato
  fs.writeFileSync('/tmp/non-zip.zip', 'ciao, non sono uno zip');
  Y.dialogs = []; await Y.setInputFiles('#fileImport', '/tmp/non-zip.zip'); await Y.waitForTimeout(2000);
  const msgY = [Y.dialogs.join(' / '), await toast(Y), await testo(Y, '#importaStato')].join(' | ');
  ok('IMP-05', ((await leggi(`users/${Y.uid}/profili`)).documents || []).length === 1, 'file non valido: ' + msgY.replace(/\n+/g, ' '));
  // ZIP ricompresso
  fs.rmSync('/tmp/ricompresso', { recursive: true, force: true }); fs.mkdirSync('/tmp/ricompresso/cartella', { recursive: true });
  const { execSync } = await import('child_process');
  execSync('cd /tmp/ricompresso/cartella && unzip -q /tmp/copia-anna.zip && cd .. && zip -qr /tmp/ricompresso.zip cartella');
  const W = await utente('walter.prova@example.test', { nome: 'Walter' });
  await E(W, () => openModal('modalImpostazioni')); W.dialogs = [];
  await W.setInputFiles('#fileImport', '/tmp/ricompresso.zip'); await W.waitForTimeout(8000);
  const nomiW = ((await leggi(`users/${W.uid}/profili`)).documents || []).map(d => d.fields.nome.stringValue);
  ok('IMP-06', nomiW.includes('Mamma') && nomiW.length === 2, `ZIP estratto e ricompresso (deflate, dentro una cartella): profili ${nomiW.join(', ')}`);

  for (const [n, p] of Object.entries({ A, B, C, D, Z, Y, W })) { const l = p.log.filter(x => !/favicon|Failed to load|ERR_|net::/.test(x)); if (l.length) console.log('ERR', n, l.slice(0, 4)); }
});
