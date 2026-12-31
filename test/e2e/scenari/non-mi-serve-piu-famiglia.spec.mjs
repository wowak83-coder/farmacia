// Scenario portato dal banco di prova usato per il test plan: F-14 "Non mi serve più" + ricontrollo BUG-46/47/48/50 su main ca8e3e4.
import { pdfProva, esportaZip, FILE, scenario, T, ok, RIS, browser, utente, E, toast, testo, aggiungiFarmaco, nuovoProfilo, vaiProfilo, nuovaPagina, leggi, ids, BASE, PW, oob, link, reset, fsx, fs, execSync, TMP, ROOT, expect } from './compat.mjs';

scenario('non-mi-serve-piu-famiglia [CNT-07] [DON-01] [DON-02] [DON-03] [DON-04] [DON-05] [DON-06] [DON-07] [DON-08] [DON-09] [FAM-14] [IMP-08] [NOT-27]', async () => {
  const txt = (p, sel) => E(p, s => (document.querySelector(s)?.innerText || '').replace(/\s+/g, ' ').trim(), sel);
  const iso = d => new Date(Date.now() - new Date().getTimezoneOffset() * 60000 + d * 864e5).toISOString().slice(0, 10);
  const mese = m => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() + m); return d.toISOString().slice(0, 7); };
  const val = v => v == null ? v : 'stringValue' in v ? v.stringValue : 'integerValue' in v ? +v.integerValue : 'doubleValue' in v ? v.doubleValue : 'nullValue' in v ? null : 'booleanValue' in v ? v.booleanValue : 'arrayValue' in v ? (v.arrayValue.values || []).map(val) : 'mapValue' in v ? Object.fromEntries(Object.entries(v.mapValue.fields || {}).map(([k, x]) => [k, val(x)])) : v;
  const patch = (name, fields) => fetch(`http://127.0.0.1:8080/v1/${name}?${Object.keys(fields).map(k => 'updateMask.fieldPaths=' + k).join('&')}`, { method: 'PATCH', headers: { authorization: 'Bearer owner', 'content-type': 'application/json' }, body: JSON.stringify({ fields }) }).then(r => r.json());
  const D = await utente('dora.prova@example.test', { nome: 'Dora' });
  const pD = (await ids(`users/${D.uid}/profili`))[0];
  const meds = { 'Valido prova': mese(24), 'Scaduto prova': '2024-01', 'Breve prova': mese(3), 'Senza scadenza prova': null, 'Vaccino prova': mese(24) };
  for (const n of Object.keys(meds)) await aggiungiFarmaco(D, n, 10);
  const docs = (await leggi(`users/${D.uid}/profili/${pD}/medicinali`)).documents;
  const id = n => docs.find(d => d.fields.nome.stringValue === n).name.split('/').pop();
  for (const [n, s] of Object.entries(meds)) { const f = { scadenza: s ? { stringValue: s } : { stringValue: '' } }; if (n === 'Vaccino prova') f.categoria = { stringValue: 'Vaccino' }; const nm = docs.find(d => d.fields.nome.stringValue === n).name; await patch(nm, f); await patch(nm.replace(`/profili/${pD}/medicinali/`, '/armadietto/'), f); }
  await D.waitForTimeout(2000);
  const valuta = async n => { await E(D, i => { apriDettaglio(i); }, id(n)); await D.waitForTimeout(300); const det = await txt(D, '#modalDettaglio'); await E(D, i => apriNonServe(i), id(n)); await D.waitForTimeout(400); const t = await txt(D, '#modalNonServe'); const link = await E(D, () => document.querySelector('#modalNonServe a[href*="bancofarmaceutico"]')?.href || ''); await E(D, () => closeModal('modalNonServe')); return { det, t, link }; };
  await T('DON-01', async () => { const r = await valuta('Valido prova');
    ok('DON-01', /Non mi serve più/.test(r.det) && /Si può donare/.test(r.t) && /chiusa e integra/.test(r.t) && /frigorifero/.test(r.t) && /stupefacente/.test(r.t) && /bancofarmaceutico/.test(r.link), `"${r.t.slice(0, 260)}"; link ${r.link}`); });
  await T('DON-02', async () => { const r = await valuta('Scaduto prova'); ok('DON-02', /Da smaltire/.test(r.t) && /scaduto/i.test(r.t) && /contenitori/.test(r.t), r.t.slice(0, 200)); });
  await T('DON-03', async () => { const a = await valuta('Breve prova'), b = await valuta('Senza scadenza prova');
    ok('DON-03', /Da controllare/.test(a.t) && /entro 6 mesi/.test(a.t) && /Da controllare/.test(b.t) && /Manca la scadenza/.test(b.t), `fra 3 mesi: "${a.t.slice(0, 120)}"; senza scadenza: "${b.t.slice(0, 120)}"`); });
  await T('DON-04', async () => { const a = await valuta('Vaccino prova');
    await nuovoProfilo(D, 'Fido'); const aId = (await leggi(`users/${D.uid}/profili`)).documents.find(d => d.fields.nome.stringValue === 'Fido').name.split('/').pop();
    await E(D, i => { apriProfilo(i); setTipoProfilo('animale'); setSpecie('Cane'); salvaProfiloNuovo(); }, aId); await D.waitForTimeout(1500); await vaiProfilo(D, aId);
    await E(D, async () => { apriAggiungi(); document.getElementById('aifaQ').value = 'frontline'; cercaAifa(); await new Promise(r => setTimeout(r, 2500)); });
    await E(D, () => document.querySelector('#aifaRisultati button.row')?.click()); await D.waitForTimeout(900);
    await E(D, () => document.querySelector('#aifaRisultati button.row:not(:first-child)')?.click()); await D.waitForTimeout(1200);
    await E(D, () => { document.getElementById('mQuantita').value = 1; salvaMedicinale(); }); await D.waitForTimeout(1500);
    const vId = (await leggi(`users/${D.uid}/profili/${aId}/medicinali`)).documents[0].name.split('/').pop();
    await E(D, i => apriNonServe(i), vId); await D.waitForTimeout(400); const v = await txt(D, '#modalNonServe'); await E(D, () => closeModal('modalNonServe'));
    await vaiProfilo(D, pD);
    ok('DON-04', /Da smaltire/.test(a.t) && /frigorifero/.test(a.t) && /Da controllare/.test(v) && /veterinario/i.test(v), `vaccino: "${a.t.slice(0, 120)}"; veterinario: "${v.slice(0, 160)}"`); });
  await T('DON-06', async () => {
    await E(D, i => apriProfilo(i), pD); await D.waitForTimeout(400);
    const vis = await E(D, () => getComputedStyle(document.getElementById('pNonServe')).display !== 'none');
    await E(D, () => apriNonServeProfilo()); await D.waitForTimeout(1200);
    const t = (await txt(D, '#modalNonServe')).toLowerCase();
    const iD = t.indexOf('si possono donare'), iC = t.indexOf('da controllare con il farmacista'), iS = t.indexOf('da smaltire');
    const ok1 = iD >= 0 && iC > iD && iS > iC && t.slice(iD, iC).includes('valido prova') && t.slice(iC, iS).includes('breve prova') && t.slice(iC, iS).includes('senza scadenza prova') && t.slice(iS).includes('scaduto prova') && t.slice(iS).includes('vaccino prova');
    ok('DON-06', vis && ok1, `pulsante in Modifica profilo: ${vis}; gruppi: "${t.slice(0, 420)}"`);
  });
  await T('DON-07', async () => {
    await E(D, () => condividiNonServe()); await D.waitForTimeout(800);
    const clip = await D.evaluate(() => navigator.clipboard.readText()).catch(() => ''); const t = await toast(D);
    await E(D, () => closeModal('modalNonServe'));
    ok('DON-07', /Elenco copiato/.test(t) && /Da donare/.test(clip) && /Valido prova/.test(clip) && !/\bIo\b/.test(clip), `Chrome desktop senza navigator.share: toast "${t}"; testo copiato: "${clip.replace(/\n+/g, ' ⏎ ').slice(0, 300)}"`);
  });
  await T('DON-05', async () => {
    D.dialogs.length = 0; D.rifiuta = true; await E(D, i => apriNonServe(i), id('Valido prova')); await D.waitForTimeout(300);
    await D.click('#modalNonServe button:has-text("L\'ho consegnato")'); await D.waitForTimeout(1200);
    const resta = (await ids(`users/${D.uid}/profili/${pD}/medicinali`)).includes(id('Valido prova'));
    await E(D, i => apriNonServe(i), id('Valido prova')); await D.waitForTimeout(300);
    await D.click('#modalNonServe button:has-text("L\'ho consegnato")'); await D.waitForTimeout(2000);
    const via = !(await ids(`users/${D.uid}/profili/${pD}/medicinali`)).includes(id('Valido prova'));
    ok('DON-05', D.dialogs.length >= 1 && resta && via, `conferma "${(D.dialogs[0] || '').slice(0, 80)}"; annullando resta: ${resta}; confermando sparisce: ${via}`);
  });
  await T('DON-08', async () => {
    const altro = (await ids(`users/${D.uid}/profili`)).find(x => x !== pD); await vaiProfilo(D, altro);
    D.dialogs.length = 0; D.rifiuta = true; await E(D, i => eliminaProfilo(i), pD).catch(() => {}); await D.waitForTimeout(800);
    const resta = (await ids(`users/${D.uid}/profili`)).includes(pD);
    ok('DON-08', /Farmaci che non servono più/.test(D.dialogs[0] || '') && resta, `conferma: "${(D.dialogs[0] || '').replace(/\n+/g, ' ')}"; annullando il profilo resta: ${resta}`);
  });
  // ---------- famiglia: DON-09, FAM-14, IMP-08 ----------
  const A = await utente('alma4.prova@example.test', { nome: 'Alma' });
  await nuovoProfilo(A, 'Mamma'); const pM = (await leggi(`users/${A.uid}/profili`)).documents.find(d => d.fields.nome.stringValue === 'Mamma').name.split('/').pop();
  await vaiProfilo(A, pM); await aggiungiFarmaco(A, 'Gocce prova', 30);
  const MA = (await leggi(`users/${A.uid}/profili/${pM}/medicinali`)).documents[0].name.split('/').pop();
  await E(A, ([i, ini]) => { showPage('Terapie'); apriNuovaTerapia(); document.getElementById('tNome').value = 'Al bisogno mamma'; document.getElementById('tInizio').value = ini; toggleMedInForm(i); setBisognoForm(i, true); }, [MA, iso(0)]);
  await A.waitForTimeout(300); await E(A, () => salvaTerapia()); await A.waitForTimeout(1800);
  const tA = (await leggi(`users/${A.uid}/profili/${pM}/terapie`)).documents[0].name.split('/').pop();
  const invito = async ruolo => { await E(A, i => apriProfilo(i), pM); await A.waitForTimeout(400); await E(A, () => apriInvito()); await A.waitForTimeout(300); if (ruolo) await E(A, r => setRuoloInvito(r), ruolo); await E(A, () => creaInvito()); await A.waitForTimeout(1800); const c = (await testo(A, '#invCodice')).replace(/\s/g, ''); await E(A, () => { closeModal('modalInvito'); closeModal('modalNuovoProfilo'); }); return c; };
  const unisci = async (P, c) => { await E(P, () => apriCodice()); await P.waitForTimeout(300); await P.fill('#codInput', c); await E(P, () => continuaCodice()); await P.waitForTimeout(1200); await E(P, () => continuaCodice()); await P.waitForTimeout(3500); };
  const B = await utente('bea4.prova@example.test', { nome: 'Bea' }); await unisci(B, await invito());
  const L = await utente('luca.prova@example.test', { nome: 'Luca' }); await unisci(L, await invito('lettura'));
  await T('FAM-14', async () => {
    await E(B, () => showPage('Terapie'));
    let tot = 0;
    for (let i = 0; i < 3; i++) {
      await Promise.all([E(A, ([t, m]) => apriBisogno(t, m), [tA, MA]), E(B, ([t, m]) => apriBisogno(t, m), [tA, MA])]); await A.waitForTimeout(400);
      await Promise.all([E(A, () => salvaBisogno()), E(B, () => salvaBisogno())]); await A.waitForTimeout(2500);
    }
    const n = Object.values(val((await leggi(`users/${A.uid}/profili/${pM}/terapie/${tA}`)).fields.bisogno) || {}).flat().length;
    ok('FAM-14', n === 6, `3 volte A e B segnano una presa nello stesso momento: prese salvate ${n} su 6 (BUG-46, PR 57)`);
  });
  await T('DON-09', async () => {
    const t = await E(L, async ([m]) => { apriNonServe(m); await new Promise(r => setTimeout(r, 400)); const s = document.getElementById('modalNonServe').innerText; closeModal('modalNonServe'); return s; }, [MA]);
    ok('DON-09', /Si può donare|Da controllare|Da smaltire/.test(t) && !/L'ho consegnato/.test(t), `familiare in sola lettura: "${t.replace(/\s+/g, ' ').slice(0, 160)}"; tasto "L'ho consegnato" ${/L'ho consegnato/.test(t) ? 'PRESENTE' : 'assente'}`);
  });
  await T('IMP-08', async () => {
    const [dl] = await Promise.all([A.waitForEvent('download', { timeout: 30000 }), esportaZip(A)]); await dl.saveAs('' + TMP + '/fam2.zip');
    const { execSync } = await import('child_process');
    const nelZip = execSync('cd ' + TMP + ' && rm -rf fz && mkdir fz && cd fz && unzip -q ../fam2.zip && grep -c "membri\\|invito" cerottino-dati.json || true').toString().trim();
    const C = await utente('carlo2.prova@example.test', { nome: 'Carlo' });
    await C.setInputFiles('#fileImport', '' + TMP + '/fam2.zip'); await C.waitForTimeout(10000);
    const m = (await leggi(`users/${C.uid}/profili`)).documents.find(d => d.fields.nome.stringValue === 'Mamma');
    const f = m ? Object.keys(m.fields).filter(k => /membri|invito/.test(k)) : 'profilo non importato';
    ok('IMP-08', m && f.length === 0, `campi famiglia nel JSON esportato: ${nelZip} righe; profilo "Mamma" importato da un altro account con campi famiglia: ${JSON.stringify(f)} (BUG-47, PR 57)`);
  });
  await T('NOT-27', async () => {
    const sw = fs.readFileSync('' + ROOT + '/sw.js', 'utf8');
    // Il vecchio "✓ Preso" non faceva niente (BUG-48). Dal 31/12 le notifiche push hanno "Presa", che funziona:
    // ogni tasto deve avere la sua gestione nel click (PSH-08/09 provano che segna la dose).
    const azioni = [...sw.matchAll(/action:\s*'(\w+)'/g)].map(x => x[1]);
    const gestite = azioni.every(a => new RegExp(`e\\.action === '${a}'`).test(sw));
    ok('NOT-27', gestite && !azioni.includes('preso'), `sw.js: tasti nelle notifiche ${JSON.stringify(azioni)}, gestiti nel click: ${gestite}; vecchio "✓ Preso": ${azioni.includes('preso')} (BUG-48, PR 57)`);
  });
  await T('CNT-07', async () => {
    const { execSync } = await import('child_process');
    const n = execSync('grep -l "¿" ' + ROOT + '/farmacie/*.json | wc -l').toString().trim();
    ok('CNT-07', n === '0', `file farmacie con "¿": ${n} (BUG-50, PR 59). La ricerca per posizione è provata nel giro del 19/12.`);
  });
});
