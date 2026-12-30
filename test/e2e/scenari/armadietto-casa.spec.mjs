// Armadietto di casa (F-32 parte 3): passaggio alla prima apertura della 1.0.8, doppioni, messaggio di novità,
// farmaci condivisi da tutti i profili, copie nei profili per le app vecchie, allineamento con quello che scrivono.
import { scenario, T, ok, utente, E, testo, aggiungiFarmaco, nuovoProfilo, vaiProfilo, leggi, ids, fsx } from './compat.mjs';

const richiesta = (path, metodo, corpo, query = '') => fetch(`${fsx}/${path}${query}`, { method: metodo, headers: { authorization: 'Bearer owner', 'content-type': 'application/json' }, body: corpo ? JSON.stringify(corpo) : undefined }).then(r => r.json());
const togliCampo = (path, campo) => richiesta(path, 'PATCH', { fields: {} }, `?updateMask.fieldPaths=${campo}`);
const cancella = path => richiesta(path, 'DELETE');
const crea = (path, fields) => richiesta(path, 'PATCH', { fields });
const nomeDi = d => d.fields?.nome?.stringValue;
const num = v => v ? Number(v.integerValue ?? v.doubleValue) : null;

scenario('armadietto-casa [CASA-01] [CASA-02] [CASA-03] [CASA-04] [CASA-05]', async () => {
  const SUF = Date.now().toString(36).slice(-5);
  const U = await utente(`casa.${SUF}@example.test`, { nome: 'Carla' });
  const P0 = (await ids(`users/${U.uid}/profili`))[0];

  await T('CASA-01', async () => {
    // Account nuovo: il passaggio si fa da solo, senza messaggi.
    let segno = null;
    for (let i = 0; i < 20 && !segno; i++) { segno = (await leggi(`users/${U.uid}`)).fields?.armadietto; if (!segno) await U.waitForTimeout(500); }
    const finestra = await E(U, () => document.getElementById('modalCasa').style.display);
    await aggiungiFarmaco(U, 'Antidolorifico casa', '20');
    const casa = (await leggi(`users/${U.uid}/armadietto`)).documents || [];
    const copia = ((await leggi(`users/${U.uid}/profili/${P0}/medicinali`)).documents || []).find(d => nomeDi(d) === 'Antidolorifico casa');
    const c = casa.find(d => nomeDi(d) === 'Antidolorifico casa');
    ok('CASA-01', !!segno && finestra === 'none' && !!c && !!copia && c.name.split('/').pop() === copia.name.split('/').pop()
      && c.fields.sezione?.stringValue === 'farmaco' && c.fields.copie?.arrayValue?.values?.[0]?.stringValue === P0 && !copia.fields.sezione,
      `segno ${JSON.stringify(segno)}; messaggio ${finestra}; nell'armadietto ${!!c} (sezione ${c?.fields.sezione?.stringValue}, copie ${JSON.stringify(c?.fields.copie)}); copia nel profilo ${!!copia} senza sezione ${!copia?.fields.sezione}`);
  });

  // Il "mondo di prima": due profili, ognuno con i suoi farmaci, un doppione; niente armadietto di casa.
  await nuovoProfilo(U, 'Nonno');
  const P1 = (await ids(`users/${U.uid}/profili`)).find(x => x !== P0);
  await vaiProfilo(U, P1);
  await aggiungiFarmaco(U, 'Antidolorifico casa', '10');
  await aggiungiFarmaco(U, 'Pressione nonno', '30');
  const vecchi = {};
  for (const p of [P0, P1]) vecchi[p] = ((await leggi(`users/${U.uid}/profili/${p}/medicinali`)).documents || []).map(d => ({ id: d.name.split('/').pop(), nome: nomeDi(d) }));
  for (const id of await ids(`users/${U.uid}/armadietto`)) await cancella(`users/${U.uid}/armadietto/${id}`);
  await togliCampo(`users/${U.uid}`, 'armadietto');
  // Una terapia del nonno con il suo antidolorifico: dopo l'unione deve puntare al farmaco unito.
  const antiNonno = vecchi[P1].find(m => m.nome === 'Antidolorifico casa').id, antiIo = vecchi[P0].find(m => m.nome === 'Antidolorifico casa').id;
  await crea(`users/${U.uid}/profili/${P1}/terapie/terNonno`, { nome: { stringValue: 'Dolori' }, attiva: { booleanValue: true }, inizio: { stringValue: new Date().toISOString().slice(0, 10) }, createdAt: { integerValue: String(Date.now()) },
    medicinali: { arrayValue: { values: [{ mapValue: { fields: { medId: { stringValue: antiNonno }, alarms: { arrayValue: { values: [{ stringValue: '08:00' }] } }, posDosi: { integerValue: '1' }, posQxDose: { integerValue: '1' } } } }] } } });

  await T('CASA-02', async () => {
    // Prima apertura della 1.0.8: si chiede dei doppioni, poi il messaggio di novità.
    await U.reload(); await U.waitForTimeout(4000);
    for (let i = 0; i < 20 && !/Farmaci uguali/.test(await testo(U, '#casaTitolo')); i++) await U.waitForTimeout(500);
    const domanda = await testo(U, '#modalCasa');
    const spunte = await E(U, () => document.querySelectorAll('#casaBody input[data-casa]').length);
    await E(U, () => document.getElementById('casaContinua').click());
    for (let i = 0; i < 30 && !/Vai all'armadietto/.test(await testo(U, '#casaAzioni')); i++) await U.waitForTimeout(500);
    const novita = await testo(U, '#casaBody');
    ok('CASA-02', /Farmaci uguali in più profili/.test(domanda) && /Antidolorifico casa/.test(domanda) && /Io/.test(domanda) && /Nonno/.test(domanda) && spunte === 1
      && /un solo armadietto/i.test(novita) && /2 profili/.test(novita) && /unito/.test(novita),
      `domanda: "${domanda.replace(/\n/g, ' / ').slice(0, 220)}"; spunte ${spunte}; novità: "${novita.replace(/\n/g, ' / ').slice(0, 260)}"`);
    await E(U, () => document.querySelector('#casaAzioni button').click()); await U.waitForTimeout(800);
  });

  await T('CASA-03', async () => {
    // Nell'armadietto: un antidolorifico solo (20 + 10), il farmaco del nonno; copie nei profili; terapia ricollegata.
    const casa = (await leggi(`users/${U.uid}/armadietto`)).documents || [];
    const anti = casa.filter(d => nomeDi(d) === 'Antidolorifico casa');
    const idAnti = anti[0]?.name.split('/').pop();
    const copie = (anti[0]?.fields.copie?.arrayValue?.values || []).map(v => v.stringValue).sort();
    const copiaNonno = ((await leggi(`users/${U.uid}/profili/${P1}/medicinali`)).documents || []).filter(d => nomeDi(d) === 'Antidolorifico casa').map(d => d.name.split('/').pop());
    const ter = (await leggi(`users/${U.uid}/profili/${P1}/terapie/terNonno`)).fields?.medicinali?.arrayValue?.values?.[0]?.mapValue?.fields?.medId?.stringValue;
    const segno = (await leggi(`users/${U.uid}`)).fields?.armadietto?.mapValue?.fields;
    await vaiProfilo(U, P0); await E(U, () => showPage('Armadietto')); await U.waitForTimeout(800);
    const armIo = await testo(U, '#pageArmadietto');
    ok('CASA-03', casa.length === 2 && anti.length === 1 && idAnti === antiIo && num(anti[0].fields.quantita) >= 29 && num(anti[0].fields.quantita) <= 30 && JSON.stringify(copie) === JSON.stringify([P0, P1].sort())
      && JSON.stringify(copiaNonno) === JSON.stringify([idAnti]) && ter === idAnti && num(segno?.uniti) === 1 && /Pressione nonno/.test(armIo),
      `armadietto ${casa.map(nomeDi).join(', ')}; antidolorifico ${idAnti} (era ${antiIo}/${antiNonno}) scorte ${num(anti[0]?.fields.quantita)}, copie ${copie}; copia del nonno ${copiaNonno}; terapia → ${ter}; segno ${JSON.stringify(segno)}; armadietto di Io mostra il farmaco del nonno ${/Pressione nonno/.test(armIo)}`);
  });

  await T('CASA-04', async () => {
    // Le scorte cambiate dall'app si ripetono nelle copie; le dosi del nonno fanno calare le scorte viste da Io.
    const casa = (await leggi(`users/${U.uid}/armadietto`)).documents || [];
    const id = casa.find(d => nomeDi(d) === 'Antidolorifico casa').name.split('/').pop();
    await E(U, i => apriAggiornaScorte(i, 'compra'), id); await U.waitForTimeout(400);
    await E(U, () => { document.getElementById('scortePerConf').value = '10'; salvaComprato(); }); await U.waitForTimeout(2500);
    const qCasa = num((await leggi(`users/${U.uid}/armadietto/${id}`)).fields.quantita);
    const qIo = num((await leggi(`users/${U.uid}/profili/${P0}/medicinali/${id}`)).fields.quantita);
    const qNonno = num((await leggi(`users/${U.uid}/profili/${P1}/medicinali/${id}`)).fields.quantita);
    // Io non ha terapie: la scheda del farmaco dice quando finisce solo se conta le dosi del nonno.
    await E(U, i => apriDettaglio(i), id); await U.waitForTimeout(500);
    const scheda = await testo(U, '#modalDettaglio'); await E(U, () => closeModal('modalDettaglio'));
    const consumo = /Finisce tra \d+ giorni/.test(scheda);
    ok('CASA-04', qCasa != null && qCasa === qIo && qCasa === qNonno && consumo === true,
      `scorte armadietto ${qCasa}, copia Io ${qIo}, copia nonno ${qNonno}; scheda di Io con le dosi del nonno: ${consumo} ("${(scheda.match(/Finisce[^\n]*/) || [''])[0]}")`);
  });

  await T('CASA-05', async () => {
    // Un'app vecchia aggiunge un farmaco nel profilo del nonno: alla prossima apertura entra nell'armadietto.
    await crea(`users/${U.uid}/profili/${P1}/medicinali/vecchiaApp`, { nome: { stringValue: 'Sciroppo app vecchia' }, quantita: { integerValue: '5' }, createdAt: { integerValue: String(Date.now()) } });
    await U.reload(); await U.waitForTimeout(6000);
    const c = (await leggi(`users/${U.uid}/armadietto/vecchiaApp`)).fields;
    const finestra = await E(U, () => document.getElementById('modalCasa').style.display);
    ok('CASA-05', c?.nome?.stringValue === 'Sciroppo app vecchia' && c?.copie?.arrayValue?.values?.[0]?.stringValue === P1 && finestra === 'none',
      `nell'armadietto ${c?.nome?.stringValue}, copie ${JSON.stringify(c?.copie)}; nessun messaggio ${finestra}`);
  });
});
