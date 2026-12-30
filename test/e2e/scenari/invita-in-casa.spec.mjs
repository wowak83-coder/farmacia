// Invita in casa (F-32 parte 4): chi entra in casa usa lo stesso armadietto e vede tutti i profili di casa;
// chi segue un solo profilo ("Condividi il profilo") vede solo i farmaci delle sue terapie.
import { scenario, T, ok, utente, E, testo, aggiungiFarmaco, nuovoProfilo, vaiProfilo, leggi, ids } from './compat.mjs';

const fsx = 'http://127.0.0.1:8080/v1/projects/demo-cerottino/databases/(default)/documents';
const crea = (path, fields) => fetch(`${fsx}/${path}`, { method: 'PATCH', headers: { authorization: 'Bearer owner', 'content-type': 'application/json' }, body: JSON.stringify({ fields }) }).then(r => r.json());
const nomeDi = d => d.fields?.nome?.stringValue;
const num = v => v ? Number(v.integerValue ?? v.doubleValue) : null;

scenario('invita-in-casa [CASA-09] [CASA-10] [CASA-11] [CASA-12] [CASA-13]', async () => {
  const SUF = Date.now().toString(36).slice(-5);
  const A = await utente(`anna.${SUF}@example.test`, { nome: 'Anna' });
  await A.waitForTimeout(1500);
  await nuovoProfilo(A, 'Figlio');
  await aggiungiFarmaco(A, 'Sciroppo di casa', '100');
  const profiliA = (await leggi(`users/${A.uid}/profili`)).documents;
  const pIo = profiliA.find(d => nomeDi(d) !== 'Figlio').name.split('/').pop();
  const pFiglio = profiliA.find(d => nomeDi(d) === 'Figlio').name.split('/').pop();
  const M = await utente(`marco.${SUF}@example.test`, { nome: 'Marco' });
  await M.waitForTimeout(1500);

  await T('CASA-09', async () => {
    await E(A, () => { openModal('modalProfili'); apriInvitoCasa(); }); await A.waitForTimeout(400);
    const testoInvito = await testo(A, '#modalInvito');
    await E(A, () => creaInvito()); await A.waitForTimeout(1800);
    const codice = (await testo(A, '#invCodice')).replace(/\s/g, ''); await E(A, () => closeModal('modalInvito'));
    globalThis.CODICE = codice;
    await E(M, () => apriCodice()); await M.waitForTimeout(300); await M.fill('#codInput', codice);
    await E(M, () => continuaCodice()); await M.waitForTimeout(1500);
    const bottone = await E(M, () => [...document.querySelectorAll('#modalCodice button')].map(b => b.textContent).join('|'));
    await E(M, () => continuaCodice()); await M.waitForTimeout(5000);
    const casa = (await ids(`users/${A.uid}/casa`));
    const pFiglioDoc = await leggi(`users/${A.uid}/profili/${pFiglio}`);
    await A.waitForTimeout(3000);
    const pFiglioDoc2 = await leggi(`users/${A.uid}/profili/${pFiglio}`);
    const membriFiglio = pFiglioDoc2.fields?.membri?.mapValue?.fields || {};
    ok('CASA-09', /casa/i.test(testoInvito) && /Entra nella casa/.test(bottone) && casa.includes(M.uid) && membriFiglio[M.uid]?.stringValue === 'modifica',
      `invito: "${testoInvito.slice(0, 120)}"; bottone "${bottone}"; in casa ${JSON.stringify(casa)}; Marco nel profilo Figlio: ${JSON.stringify(membriFiglio[M.uid])}`);
  });

  await T('CASA-10', async () => {
    await M.reload(); await M.waitForTimeout(5000);
    await E(M, ([i, o]) => { switchProfilo(i, o, true); showPage('Armadietto'); }, [pFiglio, A.uid]); await M.waitForTimeout(3000);
    const vede = await E(M, () => document.getElementById('pageArmadietto').textContent.includes('Sciroppo di casa'));
    const profiliVisti = await E(M, () => { openModal('modalProfili'); const t = document.getElementById('modalProfili').textContent; closeModal('modalProfili'); return t; });
    ok('CASA-10', vede && /Figlio/.test(profiliVisti) && /Casa di Anna/i.test(profiliVisti),
      `Marco vede lo sciroppo nell'armadietto: ${vede}; profili: "${profiliVisti.replace(/\s+/g, " ").slice(0, 200)}"; casi ${JSON.stringify(await ids(`users/${M.uid}/case`))}; log ${M.log.slice(-6).join(" / ")}`);
  });

  await T('CASA-11', async () => {
    // Marco aggiunge un farmaco: finisce nell'armadietto di Anna, che lo vede.
    await aggiungiFarmaco(M, 'Cerotti di Marco', '10');
    await M.waitForTimeout(1500);
    const casa = (await leggi(`users/${A.uid}/armadietto`)).documents || [];
    const suo = (await leggi(`users/${M.uid}/armadietto`)).documents || [];
    await E(A, () => showPage('Armadietto')); await A.waitForTimeout(2000);
    const vedeA = await E(A, () => document.getElementById('pageArmadietto').textContent.includes('Cerotti di Marco'));
    ok('CASA-11', casa.some(d => nomeDi(d) === 'Cerotti di Marco') && !suo.some(d => nomeDi(d) === 'Cerotti di Marco') && vedeA,
      `nell'armadietto di Anna ${casa.map(nomeDi).join(', ')}; in quello di Marco ${suo.map(nomeDi).join(', ') || 'niente'}; Anna lo vede: ${vedeA}`);
  });

  await T('CASA-12', async () => {
    // Anna toglie Marco dalla casa: non vede più l'armadietto.
    await E(A, id => togliDaCasa(id), M.uid); await A.waitForTimeout(4000);
    const casa = await ids(`users/${A.uid}/casa`);
    const membri = (await leggi(`users/${A.uid}/profili/${pFiglio}`)).fields?.membri?.mapValue?.fields || {};
    await M.reload(); await M.waitForTimeout(6000);
    const caseM = await ids(`users/${M.uid}/case`);
    await E(M, () => showPage('Armadietto')); await M.waitForTimeout(1000);
    const vede = await E(M, () => document.getElementById('pageArmadietto').textContent.includes('Sciroppo di casa'));
    ok('CASA-12', !casa.includes(M.uid) && !membri[M.uid] && !vede && !caseM.includes(A.uid),
      `in casa ${JSON.stringify(casa)}; membri Figlio ${JSON.stringify(Object.keys(membri))}; Marco vede ancora lo sciroppo: ${vede}; puntatore case ${JSON.stringify(caseM)}`);
  });
  await T('CASA-13', async () => {
    // Chi segue solo il profilo "Io" di Anna vede solo i farmaci delle terapie di Io, non il resto dell'armadietto.
    await vaiProfilo(A, pIo); await aggiungiFarmaco(A, 'Pomata non in terapia', '1'); await A.waitForTimeout(1500);
    const sciroppo = ((await leggi(`users/${A.uid}/armadietto`)).documents || []).find(d => nomeDi(d) === 'Sciroppo di casa')?.name.split('/').pop();
    await crea(`users/${A.uid}/profili/${pIo}/terapie/terTosse`, { nome: { stringValue: 'Tosse' }, attiva: { booleanValue: true }, inizio: { stringValue: new Date().toISOString().slice(0, 10) }, createdAt: { integerValue: String(Date.now()) },
      medicinali: { arrayValue: { values: [{ mapValue: { fields: { medId: { stringValue: sciroppo }, nome: { stringValue: 'Sciroppo di casa' }, quantita: { integerValue: '5' }, orari: { arrayValue: { values: [{ stringValue: '20:00' }] } } } } }] } } });
    await A.waitForTimeout(3000); // l'app di Anna mette la copia dello sciroppo nel profilo Io (per chi segue e per le app vecchie)
    const copie = (await leggi(`users/${A.uid}/profili/${pIo}/medicinali`)).documents || [];
    await E(A, i => apriProfilo(i), pIo); await A.waitForTimeout(400); await E(A, () => apriInvito()); await A.waitForTimeout(300);
    await E(A, () => creaInvito()); await A.waitForTimeout(2500);
    const codice = (await testo(A, '#invCodice')).replace(/\s/g, ''); await E(A, () => { closeModal('modalInvito'); closeModal('modalNuovoProfilo'); });
    const S = await utente(`sara.${SUF}@example.test`, { nome: 'Sara' }); await S.waitForTimeout(1500);
    await E(S, () => apriCodice()); await S.waitForTimeout(300); await S.fill('#codInput', codice);
    await E(S, () => continuaCodice()); await S.waitForTimeout(2000); await E(S, () => continuaCodice()); await S.waitForTimeout(4000);
    await E(S, ([i, o]) => { switchProfilo(i, o, true); showPage('Armadietto'); }, [pIo, A.uid]); await S.waitForTimeout(3000);
    const t = await E(S, () => document.getElementById('pageArmadietto').textContent);
    ok('CASA-13', !!sciroppo && t.includes('Sciroppo di casa') && !t.includes('Pomata non in terapia') && !t.includes('Cerotti di Marco'),
      `copie in Io: ${copie.map(nomeDi).join(', ')}; Sara vede lo sciroppo in terapia: ${t.includes('Sciroppo di casa')}, la pomata: ${t.includes('Pomata non in terapia')}`);
  });
});
