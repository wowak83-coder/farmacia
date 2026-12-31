// Chiave di casa (F-32 + Protezione avanzata): l'armadietto di casa resta con la protezione, cifrato con una sua
// chiave che ricevono solo le persone di casa con la protezione attiva; disattivando torna in chiaro.
import { scenario, T, ok, utente, E, testo, toast, aggiungiFarmaco, nuovoProfilo, leggi, ids } from './compat.mjs';

const PASS = 'gatto viola sale treno';
async function attiva(P) {
  await E(P, () => apriProtezione());
  await P.waitForFunction(() => !/Controllo i familiari/.test(document.getElementById('protCorpo')?.textContent || ''), null, { timeout: 20000 }).catch(() => {});
  await P.waitForTimeout(500);
  if (!(await P.$('#protPass'))) return { bloccato: await testo(P, '#protCorpo') };
  await P.fill('#protPass', PASS); await P.fill('#protPass2', PASS); await E(P, () => protCrea()); await P.waitForSelector('#protRec', { timeout: 30000 });
  const rec = (await testo(P, '#protRec')).trim(); await E(P, () => protPasso3()); await P.fill('#protRecConf', rec); await E(P, () => protAttiva());
  await P.waitForFunction(() => document.getElementById('modalProtezione').style.display === 'none', { timeout: 90000 }).catch(() => {});
  await P.waitForTimeout(2500);
  const bloccato = await E(P, () => document.getElementById('modalProtezione').style.display !== 'none' ? document.getElementById('protCorpo').textContent : '');
  return { toast: await toast(P), bloccato };
}
const campi = d => d.fields || {};
const nomeChiaro = d => campi(d).nome?.stringValue;

scenario('chiave-casa [CASA-14] [CASA-15] [CASA-16] [CASA-17] [CASA-18]', async () => {
  const SUF = Date.now().toString(36).slice(-5);
  const A = await utente(`alma.${SUF}@example.test`, { nome: 'Alma' });
  await A.waitForTimeout(1500);
  await aggiungiFarmaco(A, 'Sciroppo protetto', '100');
  const M = await utente(`mario.${SUF}@example.test`, { nome: 'Mario' });
  await M.waitForTimeout(1500);
  // Mario entra in casa prima della protezione.
  await E(A, () => { openModal('modalProfili'); apriInvitoCasa(); }); await A.waitForTimeout(400);
  await E(A, () => creaInvito()); await A.waitForTimeout(1800);
  const codice = (await testo(A, '#invCodice')).replace(/\s/g, ''); await E(A, () => closeModal('modalInvito'));
  await E(M, () => apriCodice()); await M.waitForTimeout(300); await M.fill('#codInput', codice);
  await E(M, () => continuaCodice()); await M.waitForTimeout(1500); await E(M, () => continuaCodice()); await M.waitForTimeout(5000);
  // Mario ha già dei farmaci: li porta nell'armadietto di casa (Aggiungili), poi si va avanti.
  for (let i = 0; i < 20 && !(await M.$('#casaAzioni [data-scelta="0"]')); i++) await M.waitForTimeout(500);
  await E(M, () => document.querySelector('#casaAzioni [data-scelta="0"]')?.click()); await M.waitForTimeout(500);
  await E(M, () => document.getElementById('casaContinua')?.click()); await M.waitForTimeout(4000);

  await T('CASA-14', async () => {
    // Con qualcuno in casa senza protezione non si attiva: prima tocca a lui.
    const r = await attiva(A);
    await E(A, () => closeModal('modalProtezione'));
    const p = (await leggi(`users/${A.uid}`)).fields?.protezione;
    ok('CASA-14', /Prima deve attivarla/.test(r.bloccato || '') && /Mario/.test(r.bloccato || '') && !p,
      `in casa: ${JSON.stringify(await ids(`users/${A.uid}/casa`))}; messaggio "${(r.bloccato || '').replace(/\s+/g, ' ').slice(0, 200)}"; protezione attivata: ${!!p}`);
  });

  await T('CASA-15', async () => {
    const rm = await attiva(M); const ra = await attiva(A);
    let casaM = null;
    for (let i = 0; i < 20 && !casaM?.chiave; i++) { casaM = campi(await leggi(`users/${A.uid}/casa/${M.uid}`)); if (!casaM.chiave) await A.waitForTimeout(500); }
    const segno = campi(await leggi(`users/${A.uid}`)).armadietto?.mapValue?.fields || {};
    const armadio = (await leggi(`users/${A.uid}/armadietto`)).documents || [];
    await E(A, () => showPage('Armadietto')); await A.waitForTimeout(1500);
    const vedeA = await E(A, () => document.getElementById('pageArmadietto').textContent.includes('Sciroppo protetto'));
    ok('CASA-15', /attiva/.test(rm.toast) && /attiva/.test(ra.toast) && !!segno.chiave && armadio.length > 0
      && armadio.every(d => typeof campi(d).cif?.stringValue === 'string' && !nomeChiaro(d) && campi(d).sezione) && !!casaM?.chiave && vedeA,
      `Mario "${rm.toast}", Alma "${ra.toast}"; chiave di casa nel segno ${!!segno.chiave}; farmaci cifrati ${armadio.filter(d => campi(d).cif).length}/${armadio.length}, nomi in chiaro ${armadio.filter(nomeChiaro).length}; chiave consegnata a Mario ${!!casaM?.chiave}; Alma vede lo sciroppo ${vedeA}`);
  });

  await T('CASA-16', async () => {
    await M.reload(); await M.waitForTimeout(6000);
    const pA = (await ids(`users/${A.uid}/profili`))[0];
    await E(M, ([i, o]) => { switchProfilo(i, o, true); showPage('Armadietto'); }, [pA, A.uid]); await M.waitForTimeout(3000);
    const vede = await E(M, () => document.getElementById('pageArmadietto').textContent.includes('Sciroppo protetto'));
    await aggiungiFarmaco(M, 'Garze di Mario', '10'); await M.waitForTimeout(2000);
    const armadio = (await leggi(`users/${A.uid}/armadietto`)).documents || [];
    await E(A, () => showPage('Armadietto')); await A.waitForTimeout(2500);
    const vedeA = await E(A, () => document.getElementById('pageArmadietto').textContent.includes('Garze di Mario'));
    ok('CASA-16', vede && armadio.length >= 2 && armadio.every(d => !nomeChiaro(d)) && vedeA,
      `Mario legge l'armadietto protetto: ${vede}; farmaci ${armadio.length}, nomi in chiaro ${armadio.filter(nomeChiaro).length}; Alma vede le garze di Mario: ${vedeA}`);
  });

  await T('CASA-17', async () => {
    await E(A, () => { apriProtezione(); protGestisci('disattiva'); }); await A.waitForTimeout(300);
    await A.fill('#protVecchia', PASS); await E(A, () => protEsegui());
    await A.waitForFunction(() => document.getElementById('modalProtezione').style.display === 'none', { timeout: 90000 }).catch(() => {}); await A.waitForTimeout(3000);
    const armadio = (await leggi(`users/${A.uid}/armadietto`)).documents || [];
    const segno = campi(await leggi(`users/${A.uid}`)).armadietto?.mapValue?.fields || {};
    const casaM = campi(await leggi(`users/${A.uid}/casa/${M.uid}`));
    await E(A, () => showPage('Armadietto')); await A.waitForTimeout(1500);
    const vedeA = await E(A, () => document.getElementById('pageArmadietto').textContent.includes('Sciroppo protetto'));
    ok('CASA-17', armadio.length >= 2 && armadio.every(d => nomeChiaro(d) && !campi(d).cif) && !segno.chiave && !casaM.chiave && !!segno.v && vedeA,
      `"${await toast(A)}"; farmaci in chiaro ${armadio.filter(nomeChiaro).length}/${armadio.length}; chiave nel segno ${!!segno.chiave}, a Mario ${!!casaM.chiave}; armadietto di casa ancora attivo ${!!segno.v}; Alma vede lo sciroppo ${vedeA}`);
  });
  await T('CASA-18', async () => {
    // La casa si vede: profili raggruppati per casa, titolo dell'armadietto, chi vede il farmaco, armadietto della terapia.
    await E(A, () => { closeModal('modalProtezione'); showPage('Armadietto'); }); await A.waitForTimeout(800);
    const titA = await testo(A, '#armTitolo'), sottoA = await testo(A, '#armCasa');
    await E(A, () => apriAggiungi()); await A.waitForTimeout(300); const notaA = await testo(A, '#mCasaNota'); await E(A, () => closeModal('modalMed'));
    await E(A, () => openModal('modalProfili')); await A.waitForTimeout(400); const profA = await testo(A, '#modalProfili'); await E(A, () => closeModal('modalProfili'));
    await E(M, () => openModal('modalProfili')); await M.waitForTimeout(400); const profM = await testo(M, '#modalProfili'); await E(M, () => closeModal('modalProfili'));
    await E(M, () => showPage('Armadietto')); await M.waitForTimeout(800);
    const titM = await testo(M, '#armTitolo');
    await E(M, () => apriNuovaTerapia()); await M.waitForTimeout(500); const terM = await testo(M, '#tMedSelectorWrap'); await E(M, () => closeModal('modalTerapia'));
    ok('CASA-18', /Armadietto · Casa mia/i.test(titA) && /Mario/.test(sottoA) && /Lo vedranno anche Mario/.test(notaA)
      && /Casa mia/i.test(profA) && /Casa di Alma/i.test(profM) && /Casa mia/i.test(profM) && /Casa di Alma/i.test(titM) && /armadietto di Casa di Alma/i.test(terM),
      `Alma: "${titA}" / "${sottoA}" / "${notaA}"; profili di Mario: "${profM.replace(/\s+/g, ' ').slice(0, 160)}"; armadietto di Mario "${titM}"; terapia "${terM.slice(0, 60)}"`);
  });
});
