// Inviti più chiari (1.0.9): un solo "Invita un familiare" in Profili che chiede chi è (vive con te / segue una persona),
// il primo profilo prende il nome dell'account, un profilo "Io" condiviso si vede col nome di chi lo condivide.
import { scenario, T, ok, utente, E, testo, nuovoProfilo, leggi, ids } from './compat.mjs';

const fsx = 'http://127.0.0.1:8080/v1/projects/demo-cerottino/databases/(default)/documents';
const rinomina = (path, nome) => fetch(`${fsx}/${path}?updateMask.fieldPaths=nome`, { method: 'PATCH', headers: { authorization: 'Bearer owner', 'content-type': 'application/json' }, body: JSON.stringify({ fields: { nome: { stringValue: nome } } }) });
const nomeDi = d => d.fields?.nome?.stringValue;

scenario('inviti-chiari [INV-01] [INV-02] [INV-03] [INV-04] [AVZ-01] [AVZ-02] [AVZ-03]', async () => {
  const SUF = Date.now().toString(36).slice(-5);
  const A = await utente(`ines.${SUF}@example.test`, { nome: 'Ines Rossi' });
  await A.waitForTimeout(1500);

  await T('INV-01', async () => {
    const nomi = ((await leggi(`users/${A.uid}/profili`)).documents || []).map(nomeDi);
    ok('INV-01', nomi.length === 1 && nomi[0] === 'Ines', `primo profilo di "Ines Rossi": ${nomi.join(', ')}`);
  });

  await T('INV-04', async () => {
    // Nessuno vive in casa: in Profili niente sezione "La tua casa", solo "Invita un familiare".
    await E(A, () => openModal('modalProfili')); await A.waitForTimeout(400);
    const t = await testo(A, '#modalProfili');
    await E(A, () => closeModal('modalProfili'));
    ok('INV-04', !/la tua casa/i.test(t) && /Invita un familiare/i.test(t) && /Ho un codice di invito/i.test(t), `Profili: "${t.replace(/\n+/g, ' | ').slice(0, 220)}"`);
  });

  await nuovoProfilo(A, 'Nonna');
  const pIo = ((await leggi(`users/${A.uid}/profili`)).documents || []).find(d => nomeDi(d) !== 'Nonna').name.split('/').pop();

  await T('AVZ-01', async () => {
    // Funzioni avanzate spente di serie: niente Protezione avanzata in Sicurezza, "Invita un familiare" va dritto in casa,
    // e nel profilo non c'è "Condividi questo profilo".
    await E(A, () => openModal('modalImpostazioni')); await A.waitForTimeout(400);
    const st = await A.evaluate(() => ({ prot: getComputedStyle(document.getElementById('rigaProtezione')).display, seg: document.getElementById('swAvzSeguire').checked, pr: document.getElementById('swAvzProtezione').checked }));
    await E(A, () => closeModal('modalImpostazioni'));
    await E(A, () => { openModal('modalProfili'); apriChiInviti(); }); await A.waitForTimeout(400);
    const diretto = await A.evaluate(() => ({ invito: document.getElementById('modalInvito').style.display, chi: document.getElementById('modalChiInviti').style.display, casa: /casa/i.test(document.getElementById('invTitolo')?.textContent || '') }));
    await E(A, () => closeModal('modalInvito'));
    await E(A, id => apriProfilo(id), pIo); await A.waitForTimeout(400);
    const btn = await A.evaluate(() => getComputedStyle(document.getElementById('btnCondividiProfilo')).display);
    await E(A, () => closeModal('modalNuovoProfilo'));
    ok('AVZ-01', st.prot === 'none' && !st.seg && !st.pr && diretto.invito === 'flex' && diretto.chi !== 'flex' && diretto.casa === true && btn === 'none',
      `riga protezione ${st.prot}, interruttori ${st.seg}/${st.pr}, invito diretto ${JSON.stringify(diretto)}, bottone profilo ${btn}`);
  });

  await T('AVZ-03', async () => {
    // Accesa una volta, resta accesa (anche su un altro telefono: è nel documento dell'utente).
    await E(A, () => { openModal('modalImpostazioni'); const sw = document.getElementById('swAvzSeguire'); sw.checked = true; return cambiaAvanzata('seguire', sw); }); await A.waitForTimeout(800);
    await E(A, () => { const sw = document.getElementById('swAvzProtezione'); sw.checked = true; return cambiaAvanzata('protezione', sw); }); await A.waitForTimeout(800);
    const prot = await A.evaluate(() => getComputedStyle(document.getElementById('rigaProtezione')).display);
    await E(A, () => closeModal('modalImpostazioni'));
    const u = await leggi(`users/${A.uid}`);
    const av = u.fields?.avanzate?.mapValue?.fields || {};
    ok('AVZ-03', av.seguire?.booleanValue === true && av.protezione?.booleanValue === true && prot !== 'none', `salvato ${JSON.stringify(av)}, riga protezione ${prot}`);
  });

  await T('INV-02', async () => {
    await E(A, () => { openModal('modalProfili'); apriChiInviti(); }); await A.waitForTimeout(400);
    const scelta = await testo(A, '#modalChiInviti');
    await E(A, () => sceltaProfiloDaSeguire()); await A.waitForTimeout(300);
    const quale = await testo(A, '#modalChiInviti');
    await E(A, () => [...document.querySelectorAll('#ciBody button')].find(b => /Nonna/.test(b.textContent))?.click()); await A.waitForTimeout(400);
    const titolo = await testo(A, '#invTitolo');
    await E(A, () => closeModal('modalInvito'));
    ok('INV-02', /Vive con te/.test(scelta) && /Segue una persona/.test(scelta) && /Quale profilo/.test(quale) && /Nonna/.test(quale) && /Invita a seguire Nonna/.test(titolo),
      `scelta: "${scelta.replace(/\n+/g, ' | ').slice(0, 200)}"; poi: "${quale.replace(/\n+/g, ' | ').slice(0, 120)}"; invito: "${titolo}"`);
  });

  await T('INV-03', async () => {
    // Ines chiama il suo profilo "Io": il papà che lo segue lo vede come "Ines".
    await rinomina(`users/${A.uid}/profili/${pIo}`, 'Io'); await A.waitForTimeout(1500);
    await E(A, id => invitaASeguire(id), pIo); await A.waitForTimeout(400);
    await E(A, () => creaInvito()); await A.waitForTimeout(1800);
    const codice = (await testo(A, '#invCodice')).replace(/\s/g, ''); await E(A, () => closeModal('modalInvito'));
    const B = await utente(`papa.${SUF}@example.test`, { nome: 'Piero' });
    await E(B, () => apriCodice()); await B.waitForTimeout(300); await B.fill('#codInput', codice);
    await E(B, () => continuaCodice()); await B.waitForTimeout(1500); await E(B, () => continuaCodice()); await B.waitForTimeout(5000);
    await E(B, () => openModal('modalProfili')); await B.waitForTimeout(600);
    const t = await testo(B, '#profiliCondivisiWrap');
    const proprio = ((await leggi(`users/${B.uid}/profili`)).documents || []).map(nomeDi);
    const nomeVero = nomeDi(await leggi(`users/${A.uid}/profili/${pIo}`));
    ok('INV-03', /Ines/.test(t) && !/^\s*Io\s*$/m.test(t) && nomeVero === 'Io' && proprio.includes('Piero'),
      `condivisi visti dal papà: "${t.replace(/\n+/g, ' | ').slice(0, 160)}"; nome salvato da Ines: ${nomeVero}; profilo del papà: ${proprio.join(', ')}`);
  });

  await T('AVZ-02', async () => {
    // Ines spegne "Seguire una persona" ma il papà segue già un suo profilo: resta accesa e non si spegne.
    await E(A, () => { openModal('modalImpostazioni'); const sw = document.getElementById('swAvzSeguire'); sw.checked = false; return cambiaAvanzata('seguire', sw); }); await A.waitForTimeout(800);
    const st = await A.evaluate(() => ({ c: document.getElementById('swAvzSeguire').checked, d: document.getElementById('swAvzSeguire').disabled, sub: document.getElementById('subAvzSeguire').textContent }));
    await E(A, () => closeModal('modalImpostazioni'));
    await E(A, () => { openModal('modalProfili'); apriChiInviti(); }); await A.waitForTimeout(400);
    const scelta = await testo(A, '#modalChiInviti'); await E(A, () => closeModal('modalChiInviti'));
    ok('AVZ-02', st.c && st.d && /In uso/.test(st.sub) && /Segue una persona/.test(scelta), `interruttore ${JSON.stringify(st)}; scelta "${scelta.replace(/\n+/g, ' | ').slice(0, 120)}"`);
  });
});
