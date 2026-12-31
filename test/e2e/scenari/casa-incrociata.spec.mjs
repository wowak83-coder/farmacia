// Chi vive in casa invita nella stessa casa. Case incrociate (trovato da Fabrizio con due telefoni sulla 1.0.8): A invita B in casa, poi B invita A e A accetta.
// Ognuno viveva nella casa dell'altro e gli armadietti si svuotavano. Ora l'invito non si può fare né accettare,
// e chi è già in quella situazione la vede sistemata da sola: vale l'entrata più vecchia, l'armadietto torna dalle copie.
import { scenario, T, ok, utente, E, testo, aggiungiFarmaco, leggi, ids } from './compat.mjs';

const fsx = 'http://127.0.0.1:8080/v1/projects/demo-cerottino/databases/(default)/documents';
const scrivi = (path, fields) => fetch(`${fsx}/${path}`, { method: 'PATCH', headers: { authorization: 'Bearer owner', 'content-type': 'application/json' }, body: JSON.stringify({ fields }) }).then(r => r.json());
const togli = path => fetch(`${fsx}/${path}`, { method: 'DELETE', headers: { authorization: 'Bearer owner' } });
const nomeDi = d => d.fields?.nome?.stringValue;
const casaDi = async u => (await leggi(`users/${u}/armadietto`)).documents || [];

scenario('casa-incrociata [CASA-29] [CASA-32] [CASA-30] [CASA-31]', async () => {
  const SUF = Date.now().toString(36).slice(-5);
  const W = await utente(`wowak.${SUF}@example.test`, { nome: 'Wowak' });
  await W.waitForTimeout(1500);
  await aggiungiFarmaco(W, 'Sciroppo', '100');
  await aggiungiFarmaco(W, 'Garze', '10');
  const C = await utente(`ciccio.${SUF}@example.test`, { nome: 'Ciccio' });
  await C.waitForTimeout(1500);
  await E(W, () => { openModal('modalProfili'); apriInvitoCasa(); }); await W.waitForTimeout(400);
  await E(W, () => creaInvito()); await W.waitForTimeout(1800);
  const codice = (await testo(W, '#invCodice')).replace(/\s/g, ''); await E(W, () => closeModal('modalInvito'));
  await E(C, () => apriCodice()); await C.waitForTimeout(300); await C.fill('#codInput', codice);
  await E(C, () => continuaCodice()); await C.waitForTimeout(1500); await E(C, () => continuaCodice()); await C.waitForTimeout(5000);

  await T('CASA-29', async () => {
    // Ciccio vive da Wowak e invita Dora: l'invito porta nella casa di Wowak (lo stesso armadietto), non in quella di Ciccio.
    await E(C, () => { openModal('modalProfili'); apriChiInviti(); }); await C.waitForTimeout(400);
    const titolo = await testo(C, '#invTitolo');
    await E(C, () => creaInvito()); await C.waitForTimeout(1800);
    const cod = (await testo(C, '#invCodice')).replace(/\s/g, ''); await E(C, () => closeModal('modalInvito'));
    const D = await utente(`dora.${SUF}@example.test`, { nome: 'Dora' });
    await D.waitForTimeout(1500);
    await E(D, () => apriCodice()); await D.waitForTimeout(300); await D.fill('#codInput', cod);
    await E(D, () => continuaCodice()); await D.waitForTimeout(1500);
    const riep = await testo(D, '#codRiepilogo');
    await E(D, () => continuaCodice()); await D.waitForTimeout(5000);
    const casaW = await ids(`users/${W.uid}/casa`), casaC = await ids(`users/${C.uid}/casa`);
    await E(D, () => showPage('Armadietto')); await D.waitForTimeout(2000);
    const arm = await testo(D, '#pageArmadietto');
    ok('CASA-29', /casa di Wowak/i.test(titolo) && /Ciccio/.test(riep) && /casa di Wowak/.test(riep) && casaW.includes(D.uid) && !casaC.length && /Sciroppo/.test(arm),
      `titolo "${titolo}"; riepilogo "${riep.slice(0, 120)}"; Dora da Wowak: ${casaW.includes(D.uid)}; casa di Ciccio: ${casaC.length}; Dora vede lo sciroppo: ${/Sciroppo/.test(arm)}`);
  });

  await T('CASA-32', async () => {
    // La prova a mano 7 con due telefoni: B (Ciccio, entrato da Wowak) invita A (Wowak, chi ha creato la casa)
    // e A inserisce il codice. Non deve nascere nessuna casa incrociata e nessun armadietto si svuota.
    await E(C, () => { openModal('modalProfili'); apriInvitoCasa(); }); await C.waitForTimeout(400);
    await E(C, () => creaInvito()); await C.waitForTimeout(1800);
    const cod = (await testo(C, '#invCodice')).replace(/\s/g, ''); await E(C, () => closeModal('modalInvito'));
    await E(W, () => apriCodice()); await W.waitForTimeout(300); await W.fill('#codInput', cod);
    await E(W, () => continuaCodice()); await W.waitForTimeout(2000);
    // Se l'app chiede conferma, si conferma: anche così non deve succedere niente di male.
    if (await W.locator('#modalCodice').isVisible()) { await E(W, () => continuaCodice()).catch(() => {}); await W.waitForTimeout(3000); }
    const err = await testo(W, '#codErr').catch(() => '');
    await E(W, () => closeModal('modalCodice')).catch(() => {});
    await W.reload(); await W.waitForTimeout(3000);
    const mio = await casaDi(W.uid);
    const caseW = await ids(`users/${W.uid}/case`), casaC = await ids(`users/${C.uid}/casa`), casaW = await ids(`users/${W.uid}/casa`);
    ok('CASA-32', mio.some(d => nomeDi(d) === 'Sciroppo') && mio.some(d => nomeDi(d) === 'Garze') && !caseW.length && !casaC.length && casaW.includes(C.uid),
      `messaggio: "${err}"; armadietto di Wowak: ${mio.map(nomeDi).join(', ') || 'vuoto'}; Wowak in case: ${caseW.length}; casa di Ciccio: ${casaC.length}; Ciccio da Wowak: ${casaW.includes(C.uid)}`);
  });

  await T('CASA-30', async () => {
    // Wowak (con Ciccio in casa) prova un invito in casa di qualcun altro: rifiutato.
    const D = await utente(`elio.${SUF}@example.test`, { nome: 'Elio' });
    await D.waitForTimeout(1500);
    await E(D, () => { openModal('modalProfili'); apriInvitoCasa(); }); await D.waitForTimeout(400);
    await E(D, () => creaInvito()); await D.waitForTimeout(1800);
    const cod = (await testo(D, '#invCodice')).replace(/\s/g, ''); await E(D, () => closeModal('modalInvito'));
    await E(W, () => apriCodice()); await W.waitForTimeout(300); await W.fill('#codInput', cod);
    await E(W, () => continuaCodice()); await W.waitForTimeout(2000);
    const err = await testo(W, '#codErr'); await E(W, () => closeModal('modalCodice'));
    const case_ = await ids(`users/${W.uid}/case`);
    ok('CASA-30', /vivono già altre persone/.test(err) && !case_.length, `errore: "${err}"; case di Wowak: ${case_.length}`);
  });

  await T('CASA-31', async () => {
    // Situazione già incrociata (app senza controlli): Wowak risulta anche nella casa di Ciccio, entrato dopo,
    // e il suo armadietto è vuoto. Alla riapertura esce da casa di Ciccio e l'armadietto torna dalle copie.
    const dopo = Date.now() + 60000;
    await scrivi(`users/${C.uid}/casa/${W.uid}`, { invito: { stringValue: 'XXXX2345' }, nome: { stringValue: 'Wowak' }, dal: { integerValue: String(dopo) } });
    await scrivi(`users/${W.uid}/case/${C.uid}`, { owner: { stringValue: C.uid }, daNome: { stringValue: 'Ciccio' }, aggiunto: { integerValue: String(dopo) } });
    for (const d of await casaDi(W.uid)) await togli(d.name.split('/documents/')[1]);
    await W.reload(); await W.waitForTimeout(3000);
    for (let i = 0; i < 40 && (await casaDi(W.uid)).length < 2; i++) await W.waitForTimeout(500);
    const mio = await casaDi(W.uid);
    const caseW = await ids(`users/${W.uid}/case`), casaC = await ids(`users/${C.uid}/casa`), casaW = await ids(`users/${W.uid}/casa`);
    ok('CASA-31', mio.some(d => nomeDi(d) === 'Sciroppo') && mio.some(d => nomeDi(d) === 'Garze') && !caseW.length && !casaC.length && casaW.includes(C.uid),
      `armadietto di Wowak: ${mio.map(nomeDi).join(', ') || 'vuoto'}; Wowak in case: ${caseW.length}; casa di Ciccio: ${casaC.length}; Ciccio ancora da Wowak: ${casaW.includes(C.uid)}`);
  });
});
