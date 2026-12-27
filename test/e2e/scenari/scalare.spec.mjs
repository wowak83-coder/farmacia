// Scenario portato dal banco di prova usato per il test plan: Prova web F-11 terapie a scalare con gli emulatori.
import { pdfProva, esportaZip, FILE, scenario, T, ok, RIS, browser, utente, E, toast, testo, aggiungiFarmaco, nuovoProfilo, vaiProfilo, nuovaPagina, leggi, ids, BASE, PW, oob, link, reset, fsx, fs, execSync, TMP, ROOT, expect } from './compat.mjs';

scenario('scalare ', async () => {

  // ================= A: al bisogno (F-10) =================
  const A = await utente('anna.prova@example.test', { nome: 'Anna' });
  const iso = d => new Date(Date.now() - new Date().getTimezoneOffset() * 60000 + d * 864e5).toISOString().slice(0, 10);
  const OGGI = iso(0);
  const S = await utente('sara.scalare@example.test', { nome: 'Sara' });
  await aggiungiFarmaco(S, 'Cortisone prova', 40);
  await aggiungiFarmaco(S, 'Futuro prova', 20);
  await aggiungiFarmaco(S, 'Concluso prova', 20);
  await aggiungiFarmaco(S, 'Senza orari prova', 20);
  const prof = (await ids(`users/${S.uid}/profili`))[0];
  const medDocs = (await leggi(`users/${S.uid}/profili/${prof}/medicinali`)).documents;
  const MID = n => medDocs.find(d => d.fields.nome.stringValue === n).name.split('/').pop();
  const terDocs = async () => ((await leggi(`users/${S.uid}/profili/${prof}/terapie`)).documents || []);
  const terDi = async nome => (await terDocs()).find(d => d.fields.nome?.stringValue === nome);
  const val = v => v == null ? v : 'stringValue' in v ? v.stringValue : 'integerValue' in v ? +v.integerValue : 'doubleValue' in v ? v.doubleValue : 'nullValue' in v ? null : 'booleanValue' in v ? v.booleanValue : 'arrayValue' in v ? (v.arrayValue.values || []).map(val) : 'mapValue' in v ? Object.fromEntries(Object.entries(v.mapValue.fields || {}).map(([k, x]) => [k, val(x)])) : v;
  async function nuovaTer(nome, med, { inizio, cronica = false } = {}) {
    await E(S, () => { showPage('Terapie'); apriNuovaTerapia(); }); await S.waitForTimeout(400);
    await E(S, ([n, id, ini, cr]) => {
      document.getElementById('tNome').value = n;
      if (cr) { document.getElementById('tCronica').checked = true; toggleCronica(); document.getElementById('tInizioCronica').value = ini; }
      else document.getElementById('tInizio').value = ini;
      toggleMedInForm(id); removeFormAlarm(id, 0); // si parte senza orari, come prima del 24/12
    }, [nome, med, inizio, cronica]); await S.waitForTimeout(300);
  }
  const dett = () => testo(S, '#tMedDetails');

  // --- T1: Cortisone, 2 compresse 08+20 per 5 gg, poi 1 compressa solo 08 per 5 gg; iniziata 6 giorni fa ---
  const M1 = MID('Cortisone prova');
  await nuovaTer('Scalare', M1, { inizio: iso(-6) });
  await E(S, id => { updateFormField(id, 'qxDose', 2); setScalareForm(id, true); }, M1); await S.waitForTimeout(200);
  const d0 = await dett();
  await E(S, id => addFormAlarm(id), M1); await S.waitForTimeout(200);
  await E(S, id => updateFormAlarm(id, 0, '20:00'), M1); await S.waitForTimeout(200);
  await E(S, id => addFormAlarm(id), M1); await S.waitForTimeout(200);
  const d1 = await dett();
  ok('SCA-01', /A scalare/.test(d0) && /Fase 1/.test(d0) && /Fase 2/.test(d0) && /Aggiungi prima gli orari/.test(d0),
    'interruttore A scalare: 2 fasi proposte; senza orari dice "Aggiungi prima gli orari"; testo fasi: ' + d0.replace(/\s+/g, ' ').slice(d0.indexOf('Fase 1') - 0, d0.indexOf('Fase 1') + 160));
  await E(S, id => toggleOrarioFase(id, 1, '20:00'), M1); await S.waitForTimeout(200);
  const d2 = await dett();
  const nascosto = await E(S, () => [...document.querySelectorAll('#tMedDetails .form-row')][0]?.style.display);
  ok('SCA-02', /dal /.test(d1) && /Ultima dose il/.test(d2) && /20:00/.test(d1) && nascosto === 'none',
    `orari 08:00 e 20:00 in tutte le fasi (rinomina 08→20 applicata), date delle fasi e "${(d2.match(/Ultima dose il[^.]*\./) || [''])[0]}"; campi "volte al giorno" nascosti: ${nascosto === 'none'}`);
  await E(S, () => salvaTerapia()); await S.waitForTimeout(1800);
  let T1 = await terDi('Scalare');
  const f1 = val(T1.fields.medicinali)[0];
  ok('SCA-03', val(T1.fields.fine) === iso(3) && JSON.stringify(f1.fasi) === JSON.stringify([{ giorni: 5, q: 2, orari: ['08:00', '20:00'] }, { giorni: 5, q: 1, orari: ['08:00'] }]),
    `salvata senza data di fine: fine = ${val(T1.fields.fine)} (atteso ${iso(3)}, ultimo giorno della fase 2); fasi ${JSON.stringify(f1.fasi)}; alarms ${JSON.stringify(f1.alarms)}`);
  await E(S, () => showPage('Terapie')); await S.waitForTimeout(2500);
  const card = await E(S, () => document.getElementById('pageTerapie').textContent);
  const riga = (card.match(/A scalare.{0,140}/) || [''])[0];
  ok('SCA-04', /2 → 1 compress\w* in 10 giorni/.test(riga) && /oggi fase 2 di 2, giorno 2 di 5/.test(riga) && /1 compressa alle 08:00/.test(riga), 'scheda: "' + riga + '"');
  await S.waitForTimeout(1000); const oggiTxt = await testo(S, '#oggiWrap');
  const dosiCort = (oggiTxt.match(/Cortisone prova/g) || []).length;
  ok('SCA-05', dosiCort === 1 && /08:00/.test(oggiTxt) && !/20:00/.test(oggiTxt), `Oggi (fase 2): ${dosiCort} dose di Cortisone; testo "${oggiTxt.replace(/\s+/g, ' ').slice(0, 160)}"`);
  await E(S, () => showPage('Armadietto')); await S.waitForTimeout(600);
  const arm = await testo(S, '#pageArmadietto');
  const sc = (arm.match(/Cortisone prova[\s\S]{0,80}?(\d+) compress/) || [])[1];
  ok('SCA-06', sc === '19', `scorte Cortisone: ${sc} (40 − 5 gg×2×2 − 1 gg×1 = 19)`);

  // --- Modifica T1: fasi ricaricate, aggiunta fase 3 ---
  await E(S, id => apriModificaTerapia(id), T1.name.split('/').pop()); await S.waitForTimeout(500);
  const d3 = await dett();
  const chipsF2 = await E(S, () => [...document.querySelectorAll('#tMedDetails .group')].map(g => [...g.querySelectorAll('.chip')].map(c => c.textContent + (c.classList.contains('active') ? '*' : '')).join(' ')));
  await E(S, id => aggiungiFase(id), M1); await S.waitForTimeout(200);
  const d4 = await dett();
  await E(S, () => salvaTerapia()); await S.waitForTimeout(1800);
  T1 = await terDi('Scalare');
  const f1b = val(T1.fields.medicinali)[0];
  ok('SCA-07', /Fase 2/.test(d3) && chipsF2.join('|').includes('20:00*') && /Fase 3/.test(d4) && f1b.fasi.length === 3,
    `in modifica le fasi tornano (chip: ${JSON.stringify(chipsF2)}); aggiunta fase 3 ${JSON.stringify(f1b.fasi[2])}; dopo il salvataggio fine = ${val(T1.fields.fine)} (le fasi ora finiscono il ${iso(8)})`);
  const card2 = (await testo(S, '#pageTerapie')).match(/A scalare[^\n]*/)?.[0] || '';
  await E(S, () => showPage('Armadietto')); await S.waitForTimeout(600);
  const sc2 = ((await testo(S, '#pageArmadietto')).match(/Cortisone prova[\s\S]{0,80}?(\d+) compress/) || [])[1];
  ok('SCA-08', sc2 === '19', `dopo la modifica delle fasi le scorte di oggi restano ${sc2} (attese 19); scheda "${card2}"`);

  // --- T2 futura, T3 conclusa (continuativa) ---
  const M2 = MID('Futuro prova'), M3 = MID('Concluso prova');
  await nuovaTer('Futura', M2, { inizio: iso(3) });
  await E(S, id => { setScalareForm(id, true); addFormAlarm(id); }, M2); await S.waitForTimeout(200);
  await E(S, () => salvaTerapia()); await S.waitForTimeout(1500);
  await nuovaTer('Conclusa', M3, { inizio: iso(-20), cronica: true });
  await E(S, id => { setScalareForm(id, true); addFormAlarm(id); }, M3); await S.waitForTimeout(200);
  await E(S, () => salvaTerapia()); await S.waitForTimeout(1500);
  await E(S, () => showPage('Terapie')); await S.waitForTimeout(2500);
  const tt = await E(S, () => document.getElementById('pageTerapie').textContent);
  const T3 = await terDi('Conclusa');
  const oggi2 = await testo(S, '#oggiWrap');
  ok('SCA-09', /non ancora iniziata/.test(tt) && /fasi concluse/.test(tt) && !/Futuro prova|Concluso prova/.test(oggi2),
    `inizio tra 3 giorni: "non ancora iniziata" ${/non ancora iniziata/.test(tt)}; continuativa iniziata 20 gg fa con 10 gg di fasi: "fasi concluse" ${/fasi concluse/.test(tt)}, fine ${JSON.stringify(val(T3.fields.fine))}; nessuna loro dose in Oggi: ${!/Futuro prova|Concluso prova/.test(oggi2)}`);

  // --- Validazione senza orari ---
  const M4 = MID('Senza orari prova');
  await nuovaTer('Senza orari', M4, { inizio: OGGI });
  await E(S, id => setScalareForm(id, true), M4); await S.waitForTimeout(200);
  await E(S, () => salvaTerapia()); const tv = await toast(S);
  const aperta = await E(S, () => document.getElementById('modalTerapia').style.display);
  // spegni A scalare: torna il modo normale
  await E(S, id => { setScalareForm(id, false); addFormAlarm(id); }, M4); await S.waitForTimeout(200);
  const vis = await E(S, () => [...document.querySelectorAll('#tMedDetails .form-row')][0]?.style.display);
  await E(S, () => salvaTerapia()); await S.waitForTimeout(1500);
  const T4 = await terDi('Senza orari');
  ok('SCA-10', /almeno un orario/.test(tv) && aperta === 'flex' && vis === '' && T4 && !val(T4.fields.medicinali)[0].fasi,
    `toast "${tv}", finestra resta aperta; spento A scalare tornano "volte al giorno" (${vis === '' ? 'visibili' : 'nascosti'}) e la terapia si salva senza fasi: ${!!T4 && !val(T4.fields.medicinali)[0].fasi}`);

  // --- Massimo fasi ---
  await nuovaTer('Tante fasi', M4, { inizio: OGGI });
  await E(S, id => { setScalareForm(id, true); addFormAlarm(id); }, M4); await S.waitForTimeout(300);
  for (let i = 0; i < 14; i++) { const b = await S.$('#tMedDetails button:has-text("Aggiungi fase")'); if (!b) break; await b.click(); await S.waitForTimeout(80); }
  const nf = await E(S, () => [...document.querySelectorAll('#tMedDetails b')].filter(b => /^Fase \d+$/.test(b.textContent)).length);
  const btnAgg = await E(S, () => /Aggiungi fase/.test(document.getElementById('tMedDetails').innerText));
  await E(S, () => closeModal('modalTerapia'));
  ok('SCA-11', nf <= 12 && !btnAgg, `dopo 16 tentativi: ${nf} fasi a schermo, "Aggiungi fase" ${btnAgg ? 'ancora presente' : 'sparito'} (massimo 12)`);

  // --- PDF per il medico ---
  const [dl] = await Promise.all([S.waitForEvent('download', { timeout: 15000 }).catch(() => null), E(S, () => esportaPdf()).catch(e => console.log('pdf', e.message))]);
  let pdfTxt = '';
  if (dl) {
    const path = '' + TMP + '/sca.pdf'; await dl.saveAs(path);
    const pdfjs = await import('' + ROOT + '/node_modules/pdfjs-dist/legacy/build/pdf.mjs');
    const doc = await pdfjs.getDocument({ data: new Uint8Array(fs.readFileSync(path)) }).promise;
    for (let i = 1; i <= doc.numPages; i++) pdfTxt += (await (await doc.getPage(i)).getTextContent()).items.map(x => x.str).join(' ') + '\n';
  }
  ok('SCA-12', /A scalare in 15 giorni/.test(pdfTxt.replace(/\s+/g, ' ')), dl ? 'PDF: ' + (pdfTxt.replace(/\s+/g, ' ').match(/A scalare in 15[^·]{0,220}/)?.[0] || '(testo non trovato)') : 'PDF non scaricato');

  console.log('ERRORI CONSOLE', JSON.stringify(S.log));
});
