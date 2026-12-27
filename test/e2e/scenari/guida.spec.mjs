// Scenario portato dal banco di prova usato per il test plan: guida
import { pdfProva, esportaZip, FILE, scenario, T, ok, RIS, browser, utente, E, toast, testo, aggiungiFarmaco, nuovoProfilo, vaiProfilo, nuovaPagina, leggi, ids, BASE, PW, oob, link, reset, fsx, fs, execSync, TMP, ROOT, expect } from './compat.mjs';

scenario('guida [CNT-15] [CNT-16] [GUI-01] [GUI-03]', async () => {
  const SUF = Date.now().toString(36).slice(-5);
  const U = await utente(`gui.${SUF}@example.test`, { nome: 'Gina' });
  const titoli = P => E(P, () => { const out = []; apriGuida(window.__breve); for (let i = 0; i < 30; i++) { out.push(document.querySelector('#guidaBody h2').textContent); if (/^(\d+) di \1$/.test(document.getElementById('guidaConta').textContent)) break; guidaAvanti(); } return out; });
  await T('GUI-01', async () => {
    const auto = U.guida;
    await E(U, () => { window.__breve = true; }); const b = await titoli(U);
    const link = await E(U, () => !!document.querySelector('#guidaBody button[onclick="apriGuida(false)"]'));
    await E(U, () => document.querySelector('#guidaBody button[onclick="apriGuida(false)"]').click());
    const dopo = await testo(U, '#guidaConta'); await E(U, () => chiudiGuida());
    ok('GUI-01', auto && /di 6$/.test(auto) && b.length === 6 && link && /di 1[0-9]$/.test(dopo), `aperta da sola: "${auto}"; passi brevi (sito): ${b.join(' | ')}; link alla guida completa ${link} → "${dopo}"`);
  });
  await T('GUI-03', async () => {
    await E(U, () => { openModal('modalImpostazioni'); }); await U.waitForTimeout(300);
    await E(U, () => [...document.querySelectorAll('#modalImpostazioni button.row')].find(b => /Come funziona Cerottino/.test(b.textContent)).click()); await U.waitForTimeout(300);
    const c = await testo(U, '#guidaConta'); const t = await testo(U, '#guidaBody h2'); await E(U, () => chiudiGuida());
    ok('GUI-03', /^1 di 1[0-9]$/.test(c), `da Account: "${c}", primo passo "${t}" (guida completa)`);
  });
  if (0) await T('GUI-05', async () => {
    const P = await nuovaPagina(); await P.goto(BASE + '/index.html'); await P.waitForTimeout(4000);
    const btn = await P.evaluate(() => { const b = [...document.querySelectorAll('button')].find(b => /Scopri come funziona Cerottino/.test(b.textContent)); if (b) b.click(); return !!b; }); await P.waitForTimeout(500);
    const c = await P.evaluate(() => document.getElementById('guidaConta')?.textContent || ''); await P.close();
    ok('GUI-05', !!btn && /^1 di 6$/.test(c), `non loggato: pulsante ${!!btn}, guida "${c}"`);
  });
  // libretto (PR 83)
  await E(U, () => { apriProfilo(); setTipoProfilo('animale'); setSpecie('Cane'); document.getElementById('pNome').value = 'Fido'; salvaProfiloNuovo(); });
  await U.waitForTimeout(4000);
  const PA = (await leggi(`users/${U.uid}/profili`)).documents.find(d => d.fields.nome?.stringValue === 'Fido').name.split('/').pop();
  await vaiProfilo(U, PA);
  await T('CNT-15', async () => {
    await E(U, () => { showPage('Contatti'); apriLibretto(); }); await U.waitForTimeout(300);
    await E(U, () => { document.getElementById('libMicrochip').value = '38026A'; salvaMicrochip(); }); await U.waitForTimeout(400); const e1 = await testo(U, '#libErr');
    await E(U, () => { document.getElementById('libMicrochip').value = '380 2600 1234 5678'; salvaMicrochip(); }); await U.waitForTimeout(1500); const e2 = await testo(U, '#libErr');
    ok('CNT-15', /solo di cifre/.test(e1) && e2 === '', `con lettere "${e1}"; dopo il salvataggio giusto messaggio "${e2}"`);
  });
  await T('CNT-16', async () => {
    await E(U, () => { document.getElementById('libPeso').value = 'abc'; aggiungiPesoLibretto(); }); await U.waitForTimeout(400); const e1 = await testo(U, '#libErr');
    await E(U, () => { document.getElementById('libPeso').value = '12,4'; document.getElementById('libData').value = new Date().toISOString().slice(0, 10); aggiungiPesoLibretto(); }); await U.waitForTimeout(1500); const e2 = await testo(U, '#libErr');
    await E(U, () => { window.__m = []; window.confirm = m => { window.__m.push(m); return window.__m.length > 1; }; });
    const togli = async () => { await E(U, () => document.querySelector('#libPesi .btn-x').click()); await U.waitForTimeout(1500); return ((await leggi(`users/${U.uid}/profili/${PA}`)).fields?.libretto?.mapValue?.fields?.pesi?.arrayValue?.values || []).length; };
    const n1 = await togli(); const n2 = await togli(); const msgs = await E(U, () => window.__m);
    ok('CNT-16', /kg/.test(e1) && e2 === '' && /Togliere il peso di 12,4 kg/.test(msgs[0] || '') && n1 === 1 && n2 === 0, `peso "abc": "${e1}", poi salvato e messaggio "${e2}"; conferma: "${msgs[0]}"; annullando restano ${n1} pesi, confermando ${n2}`);
  });
});
