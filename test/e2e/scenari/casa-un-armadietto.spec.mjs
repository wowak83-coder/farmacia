// Un account, un armadietto (1.0.9): chi entra in una casa porta i suoi farmaci nell'armadietto di casa (i doppioni
// si chiedono), tutti vedono i profili di tutti, le scorte contano le dosi di tutti; chi esce riparte con i farmaci
// delle sue terapie.
import { scenario, T, ok, utente, E, testo, aggiungiFarmaco, nuovoProfilo, leggi, ids } from './compat.mjs';

const fsx = 'http://127.0.0.1:8080/v1/projects/demo-cerottino/databases/(default)/documents';
const crea = (path, fields) => fetch(`${fsx}/${path}`, { method: 'PATCH', headers: { authorization: 'Bearer owner', 'content-type': 'application/json' }, body: JSON.stringify({ fields }) }).then(r => r.json());
const nomeDi = d => d.fields?.nome?.stringValue;
const idDi = d => d.name.split('/').pop();
const casaDi = async u => (await leggi(`users/${u}/armadietto`)).documents || [];

scenario('casa-un-armadietto [CASA-23] [CASA-24] [CASA-25] [CASA-26]', async () => {
  const SUF = Date.now().toString(36).slice(-5);
  const A = await utente(`alba.${SUF}@example.test`, { nome: 'Alba' });
  await A.waitForTimeout(1500);
  await nuovoProfilo(A, 'Figlio');
  await aggiungiFarmaco(A, 'Sciroppo tosse', '100');
  const M = await utente(`mario.${SUF}@example.test`, { nome: 'Mario' });
  await M.waitForTimeout(1500);
  await aggiungiFarmaco(M, 'Sciroppo tosse', '50');
  await aggiungiFarmaco(M, 'Pomata', '1');
  const pM = (await ids(`users/${M.uid}/profili`))[0];
  const sciroppoM = idDi((await casaDi(M.uid)).find(d => nomeDi(d) === 'Sciroppo tosse'));
  const sciroppoA = idDi((await casaDi(A.uid)).find(d => nomeDi(d) === 'Sciroppo tosse'));
  // Mario prende lo sciroppo tutti i giorni alle 8 (terapia sul suo profilo, col suo farmaco).
  await crea(`users/${M.uid}/profili/${pM}/terapie/terMario`, { nome: { stringValue: 'Tosse' }, attiva: { booleanValue: true }, inizio: { stringValue: new Date(Date.now() - 86400000).toISOString().slice(0, 10) }, createdAt: { integerValue: String(Date.now()) },
    medicinali: { arrayValue: { values: [{ mapValue: { fields: { medId: { stringValue: sciroppoM }, alarms: { arrayValue: { values: [{ stringValue: '08:00' }] } }, posDosi: { integerValue: '1' }, posQxDose: { integerValue: '10' } } } }] } } });
  await M.waitForTimeout(1500);

  await T('CASA-23', async () => {
    await E(A, () => { openModal('modalProfili'); apriInvitoCasa(); }); await A.waitForTimeout(400);
    await E(A, () => creaInvito()); await A.waitForTimeout(1800);
    const codice = (await testo(A, '#invCodice')).replace(/\s/g, ''); await E(A, () => closeModal('modalInvito'));
    await E(M, () => apriCodice()); await M.waitForTimeout(300); await M.fill('#codInput', codice);
    await E(M, () => continuaCodice()); await M.waitForTimeout(1500); await E(M, () => continuaCodice());
    for (let i = 0; i < 40 && !/già in casa/.test(await testo(M, '#casaTitolo')); i++) await M.waitForTimeout(500);
    const domanda = await testo(M, '#modalCasa');
    await E(M, () => document.getElementById('casaContinua')?.click());
    for (let i = 0; i < 40 && (await casaDi(M.uid)).length; i++) await M.waitForTimeout(500);
    const casa = await casaDi(A.uid), mio = await casaDi(M.uid);
    const sciroppi = casa.filter(d => nomeDi(d) === 'Sciroppo tosse');
    const q = Number(sciroppi[0]?.fields.quantita?.integerValue ?? sciroppi[0]?.fields.quantita?.doubleValue);
    const ter = (await leggi(`users/${M.uid}/profili/${pM}/terapie/terMario`)).fields?.medicinali?.arrayValue?.values?.[0]?.mapValue?.fields?.medId?.stringValue;
    ok('CASA-23', /già in casa/.test(domanda) && /Sciroppo tosse/.test(domanda) && sciroppi.length === 1 && casa.some(d => nomeDi(d) === 'Pomata') && !mio.length
      && idDi(sciroppi[0]) === sciroppoA && ter === sciroppoA && q > 100 && q <= 150,
      `domanda: "${domanda.replace(/\n+/g, ' | ').slice(0, 200)}"; armadietto di casa: ${casa.map(nomeDi).join(', ')} (sciroppo ${q}); armadietto di Mario: ${mio.length}; terapia di Mario → ${ter === sciroppoA ? 'sciroppo di casa' : ter}`);
  });

  await T('CASA-24', async () => {
    await A.waitForTimeout(4000);
    const membriM = (await leggi(`users/${M.uid}/profili/${pM}`)).fields?.membri?.mapValue?.fields || {};
    await E(A, () => openModal('modalProfili')); await A.waitForTimeout(600);
    const tA = await testo(A, '#profiliCondivisiWrap'); await E(A, () => closeModal('modalProfili'));
    await E(M, () => openModal('modalProfili')); await M.waitForTimeout(600);
    const tM = await testo(M, '#profiliCondivisiWrap'); await E(M, () => closeModal('modalProfili'));
    ok('CASA-24', membriM[A.uid]?.stringValue === 'modifica' && /In casa con te/i.test(tA) && /Mario/.test(tA) && /Figlio/.test(tM) && /Casa di Alba/i.test(tM),
      `Alba nei membri del profilo di Mario: ${JSON.stringify(membriM[A.uid])}; Alba vede: "${tA.replace(/\n+/g, ' | ').slice(0, 140)}"; Mario vede: "${tM.replace(/\n+/g, ' | ').slice(0, 160)}"`);
  });

  await T('CASA-25', async () => {
    // Alba non ha terapie: lo sciroppo cala solo per le dosi di Mario, e la sua app lo sa.
    await E(A, () => showPage('Armadietto')); await A.waitForTimeout(3000);
    await E(A, i => apriDettaglio(i), sciroppoA); await A.waitForTimeout(600);
    const scheda = await testo(A, '#modalDettaglio'); await E(A, () => closeModal('modalDettaglio'));
    const f = (scheda.match(/Finisce[^\n]*/i) || [''])[0];
    ok('CASA-25', /Finisce tra 1[2-5] giorni/i.test(scheda) && /Mario/.test(scheda), `scheda dello sciroppo vista da Alba: "${f}" (attesi 13-14 giorni: 140 con 10 al giorno di Mario); in terapia per Mario: ${/Mario/.test(scheda)}`);
  });

  await T('CASA-26', async () => {
    await E(M, o => esciDaCasa(o), A.uid);
    for (let i = 0; i < 40 && !(await casaDi(M.uid)).length; i++) await M.waitForTimeout(500);
    const mio = await casaDi(M.uid);
    const membriM = (await leggi(`users/${M.uid}/profili/${pM}`)).fields?.membri?.mapValue?.fields || {};
    const inCasa = await ids(`users/${A.uid}/casa`);
    // Riparte con i farmaci dei suoi profili (quelli delle sue terapie e quelli che aveva aggiunto lui).
    ok('CASA-26', mio.some(d => nomeDi(d) === 'Sciroppo tosse') && mio.some(d => nomeDi(d) === 'Pomata') && !membriM[A.uid] && !inCasa.includes(M.uid),
      `armadietto di Mario dopo l'uscita: ${mio.map(nomeDi).join(', ') || 'vuoto'}; Alba ancora nel suo profilo: ${!!membriM[A.uid]}; Mario ancora in casa: ${inCasa.includes(M.uid)}`);
  });
  for (const [n, p] of Object.entries({ A, M })) { const l = p.log.filter(x => !/favicon|Failed to load|ERR_|net::/.test(x)); if (l.length) console.log('ERR', n, l.slice(0, 6)); }
});
