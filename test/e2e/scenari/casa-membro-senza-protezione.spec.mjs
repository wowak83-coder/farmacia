// Casa protetta e un familiare che toglie la SUA protezione avanzata: viene avvisato, smette di leggere la casa
// (senza vedere al suo posto il proprio armadietto), la sua chiave di casa sparisce; se la riattiva, gli arriva di nuovo.
import { scenario, T, ok, utente, E, testo, toast, aggiungiFarmaco, leggi, ids } from './compat.mjs';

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
  return { toast: await toast(P) };
}
const campi = d => d?.fields || {};

scenario('casa-membro-senza-protezione [CASA-19] [CASA-20] [CASA-21]', async () => {
  const SUF = Date.now().toString(36).slice(-5);
  const A = await utente(`anna.${SUF}@example.test`, { nome: 'Anna' });
  await A.waitForTimeout(1500);
  await aggiungiFarmaco(A, 'Collirio di casa', '1');
  const M = await utente(`marco.${SUF}@example.test`, { nome: 'Marco' });
  await M.waitForTimeout(1500);
  await aggiungiFarmaco(M, 'Pomata di Marco', '1');
  await E(A, () => { openModal('modalProfili'); apriInvitoCasa(); }); await A.waitForTimeout(400);
  await E(A, () => creaInvito()); await A.waitForTimeout(1800);
  const codice = (await testo(A, '#invCodice')).replace(/\s/g, ''); await E(A, () => closeModal('modalInvito'));
  await E(M, () => apriCodice()); await M.waitForTimeout(300); await M.fill('#codInput', codice);
  await E(M, () => continuaCodice()); await M.waitForTimeout(1500); await E(M, () => continuaCodice()); await M.waitForTimeout(5000);
  // Mario ha già dei farmaci: li porta nell'armadietto di casa (Aggiungili), poi si va avanti.
  for (let i = 0; i < 20 && !(await M.$('#casaAzioni [data-scelta="0"]')); i++) await M.waitForTimeout(500);
  await E(M, () => document.querySelector('#casaAzioni [data-scelta="0"]')?.click()); await M.waitForTimeout(500);
  await E(M, () => document.getElementById('casaContinua')?.click()); await M.waitForTimeout(4000);
  await attiva(M); await attiva(A);
  let casaM = {};
  for (let i = 0; i < 20 && !casaM.chiave; i++) { casaM = campi(await leggi(`users/${A.uid}/casa/${M.uid}`)); if (!casaM.chiave) await A.waitForTimeout(500); }
  const per1 = casaM.chiave?.mapValue?.fields?.per?.stringValue;
  const pA = (await ids(`users/${A.uid}/profili`))[0];

  await T('CASA-19', async () => {
    // Marco toglie la sua protezione: l'avviso nomina la casa di Anna.
    await M.reload(); await M.waitForTimeout(6000);
    await E(M, () => { apriProtezione(); protGestisci('disattiva'); }); await M.waitForTimeout(400);
    const avviso = await testo(M, '#protCorpo');
    await M.fill('#protVecchia', PASS); await E(M, () => protEsegui());
    await M.waitForFunction(() => document.getElementById('modalProtezione').style.display === 'none', { timeout: 90000 }).catch(() => {}); await M.waitForTimeout(2500);
    ok('CASA-19', !!per1 && /casa di Anna/i.test(avviso) && /riattivi/.test(avviso), `pacco con impronta ${!!per1}; avviso "${avviso.replace(/\s+/g, ' ').slice(0, 260)}"`);
  });

  await T('CASA-20', async () => {
    // Anna apre l'app: la chiave di Marco sparisce. Marco nella casa non vede né l'armadietto di casa né il suo.
    await A.reload(); await A.waitForTimeout(8000);
    const c = campi(await leggi(`users/${A.uid}/casa/${M.uid}`));
    await M.reload(); await M.waitForTimeout(6000);
    await E(M, ([i, o]) => { switchProfilo(i, o, true); showPage('Armadietto'); }, [pA, A.uid]); await M.waitForTimeout(3000);
    const pag = await testo(M, '#pageArmadietto');
    ok('CASA-20', !c.chiave && !pag.includes('Collirio di casa') && !pag.includes('Pomata di Marco') && /protezione/i.test(pag),
      `chiave di Marco ancora in casa: ${!!c.chiave}; armadietto visto da Marco: "${pag.replace(/\s+/g, ' ').slice(0, 220)}"`);
  });

  await T('CASA-21', async () => {
    // Marco la riattiva (coppia nuova): Anna gli rifà il pacco e Marco legge di nuovo l'armadietto di casa.
    await E(M, () => showPage('Oggi'));
    const r = await attiva(M);
    await A.reload(); await A.waitForTimeout(8000);
    const c = campi(await leggi(`users/${A.uid}/casa/${M.uid}`));
    const per2 = c.chiave?.mapValue?.fields?.per?.stringValue;
    await M.reload(); await M.waitForTimeout(7000);
    await E(M, ([i, o]) => { switchProfilo(i, o, true); showPage('Armadietto'); }, [pA, A.uid]); await M.waitForTimeout(3000);
    const vede = (await testo(M, '#pageArmadietto')).includes('Collirio di casa');
    ok('CASA-21', /attiva/.test(r.toast || '') && !!per2 && per2 !== per1 && vede,
      `"${r.toast}"; nuovo pacco ${!!per2} (impronta diversa ${per2 !== per1}); Marco vede il collirio ${vede}`);
  });
});
